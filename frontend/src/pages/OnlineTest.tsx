import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { fetchAllCards, setStarred, trackStarWrite, type CardDto, type SetStarredResult } from '../api/cards'
import TopNav from '../components/TopNav'
import { buildSheet, type SheetRow, type SheetScope } from '../lib/testSheet'
import { foldKana, isNearMiss, matchesAnswer, matchesReading } from '../lib/answerMatch'
import { isPlainEnter } from '../lib/keys'
import { playFeedback } from '../lib/feedback'
import { t } from '../i18n'
import Mark from '../components/Mark'

// 온라인 시험지 (3단계, 11/14) — 종이 시험지와 같은 문항을 화면에서 풀고 한 번에 채점.
//  · 읽기(한자가 있는 단어만): 자동 채점, 가타카나로 써도 정답, 읽기가 두 가지면 하나만
//  · 뜻: 타이핑 모드와 같은 규칙(ADR-051·062 — 띄어쓰기가 달라도, 뜻을 순서 바꿔 여러 개 적어도 정답) + 비슷하게 쓴 답은 '맞음으로'
//  · 채점하면 틀리거나 비워 둔 단어는 ⭐를 켜고, 맞힌 단어는 ⭐를 끈다 — 예전부터 켜져 있던 ⭐도 끈다
//    (ADR-063, 11/18 사용자 결정 "시험으로 맞춰야만 정답으로 인정". 그 전에는 이 시험이 켠 ⭐만 껐다 — ADR-053).
//    '맞음으로'도 ⭐를 끄고, '다시 오답으로'는 다시 켠다
//  · 복습 일정(라이트너)은 건드리지 않는다. 답은 새로고침해도 남는다(sessionStorage, 채점하면 지움)

interface Answer {
  reading: string
  meaning: string
}

interface RowResult {
  /** null = 읽기는 묻지 않은 문항 */
  readingOk: boolean | null
  meaningOk: boolean
  /** '맞음으로' 눌러 정답 처리 */
  override: boolean
}

interface Draft {
  v: 1
  optsKey: string
  order: number[]
  answers: Answer[]
  /** 이 시험이 이미 켠 ⭐ — '다시 풀기' 중에 새로고침해도 '맞음으로'가 끌 수 있게 (11/14 검토). 첫 풀이엔 빈 배열 */
  added?: number[]
}

const rowOk = (r: RowResult) => r.override || ((r.readingOk ?? true) && r.meaningOk)
const askReading = (r: SheetRow) => r.needsReading && r.reading !== ''
const emptyAnswer = (): Answer => ({ reading: '', meaning: '' })
const withIds = (prev: Set<number>, ids: number[]) => (ids.length ? new Set([...prev, ...ids]) : prev)
const withoutId = (prev: Set<number>, id: number) => {
  const next = new Set(prev)
  next.delete(id)
  return next
}
/** 별표 요청 결과를 '이 시험이 켠 ⭐'에 반영 — 실제로 켜진 카드는 넣고, 서버가 건너뛴(지워진) 카드는 뺀다 */
const mergeStarResult = (prev: Set<number>, r: { changedIds: number[]; skippedIds: number[] }) => {
  const skipped = new Set(r.skippedIds)
  return new Set([...withIds(prev, r.changedIds)].filter((id) => !skipped.has(id)))
}

const WRONG_ONLY_KEY = 'vm.onlineTest.wrongOnly'
/** '틀린 것만 보기'를 켜 둔 적이 있으면 다음 시험에도 켠다 — 이 브라우저에만 (ADR-066) */
function readWrongOnly(): boolean {
  try {
    return localStorage.getItem(WRONG_ONLY_KEY) === '1'
  } catch {
    return false
  }
}

function readDraft(key: string): Draft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    return d && d.v === 1 && Array.isArray(d.order) && Array.isArray(d.answers) ? (d as Draft) : null
  } catch {
    return null
  }
}

export default function OnlineTest() {
  const { deckId } = useParams()
  const [params] = useSearchParams()
  const scope: SheetScope = params.get('scope') === 'starred' ? 'starred' : 'all'
  const countParam = params.get('count')
  const count: number | 'all' = countParam && /^\d+$/.test(countParam) ? Number(countParam) : 'all'
  const shuffle = params.get('shuffle') !== '0'
  const optsKey = `${scope}|${count}|${shuffle ? 1 : 0}`
  const draftKey = `vm.onlineTest.${deckId}`

  const [title, setTitle] = useState('')
  const [rows, setRows] = useState<SheetRow[]>([])
  const [japanese, setJapanese] = useState(false)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [results, setResults] = useState<RowResult[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // 별표: 이 시험이 켰거나 켜려고 보낸 카드 — '새로 켠 별표 N개'를 세는 재료.
  // 시험을 열 때 이미 ⭐였던 카드(starredAtLoad)는 넣지 않는다 (그 카드의 ⭐를 다시 켜도 '새로 켠' 것이 아니다).
  // 요청을 보내기 '전에' 넣는다: 서버엔 저장됐는데 응답만 끊기면, 다시 시도의 changedIds가 비어
  // 이 시험이 켠 ⭐인지 알 길이 없어진다 (Codex 검산 11/14). 실제로 안 켜졌다면 끄기 요청은 아무것도 안 바꾼다(멱등)
  const [addedStars, setAddedStars] = useState<Set<number>>(new Set())
  const starredAtLoad = useRef<Set<number>>(new Set())
  // 이 시험의 별표 요청이 성공해 서버에 ⭐가 켜진 것이 확인된 카드 — '새로 켠 별표 N개'는 addedStars 중 이것만 센다.
  // addedStars는 응답이 끊겨도 '맞음으로'가 끌 수 있게 요청 '전에' 넣어서, 실패한 요청의 카드도 들어 있다 (최종 검토 11/14)
  const [confirmedOn, setConfirmedOn] = useState<Set<number>>(new Set())
  // 이 시험이 끈 ⭐ — 맞힌 단어·'맞음으로' 한 단어 가운데 서버가 실제로 껐다고 답한 카드 (ADR-063). 풀이마다 새로 센다
  const [clearedStars, setClearedStars] = useState<Set<number>>(new Set())
  // 끄기 요청이 실패한 적 있는 카드 (끄기 전에 ⭐였던 것만). 실패로 보인 요청도 서버에는 반영됐을 수 있다 —
  // 500장씩 나눠 보내다 뒤 묶음만 실패했거나(앞 묶음은 이미 꺼짐), 응답만 끊겼거나. 그러면 다시 보낸 요청의
  // changedIds에는 그 카드가 없다("바뀐 것 없음"). 그래서 다시 시도가 성공하면 이 카드들도 '끈 별표'로 센다
  // (Codex 9차 검산 11/18: 501개를 껐는데 '1개 해제', 응답이 끊긴 뒤에는 해제 문구가 아예 없었다)
  const offUnsure = useRef<Set<number>>(new Set())
  const [starState, setStarState] = useState<'idle' | 'saving' | 'done' | 'error'>('idle')
  // 서버가 건너뛴 카드 수 — 시험 도중 지워진 카드 (11/14 검토: 예전엔 한 장만 지워져도 별표가 전부 실패했다)
  const [skippedCount, setSkippedCount] = useState(0)
  // '맞음으로'·'다시 오답으로' 요청 중인 카드 — 이 동안은 '다시 풀기'를 막는다
  const [busyCards, setBusyCards] = useState<Set<number>>(new Set())
  // 채점 뒤 '틀린 것만 보기' — 켜면 비슷하게 쓴 답을 위, 틀린 답을 아래로 묶는다 (ADR-066)
  const [wrongOnly, setWrongOnly] = useState(readWrongOnly)
  // 몇 번째 풀이인지 — 문항이 바뀐 뒤(다시 풀기·다른 덱) 늦게 온 응답이 새 결과를 건드리지 않게
  const attemptRef = useRef(0)
  const sheetRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    Promise.all([api<{ title: string }>(`/decks/${deckId}`), fetchAllCards(deckId!)])
      .then(([deck, { cards }]) => {
        if (cancelled) return
        setTitle(deck.title)
        let built: { rows: SheetRow[]; japanese: boolean } | null = null
        let restored: Answer[] | null = null
        let restoredAdded: number[] = []
        const draft = readDraft(draftKey)
        if (draft && draft.optsKey === optsKey) {
          const byId = new Map<number, CardDto>(cards.map((c) => [c.id, c]))
          const ordered = draft.order.map((id) => byId.get(id)).filter((c): c is CardDto => !!c)
          if (ordered.length === draft.order.length && draft.answers.length === ordered.length) {
            built = buildSheet(ordered, { scope: 'all', count: 'all', shuffle: false })
            restored = draft.answers
            restoredAdded = Array.isArray(draft.added) ? draft.added.filter((id) => byId.has(id)) : []
          }
        }
        // 시험을 열 때 이미 ⭐였던 카드 — 단, 이어 푸는 시험(다시 풀기 중 새로고침)이 앞서 켠 ⭐는 이 시험의 것
        const added = new Set(restoredAdded)
        starredAtLoad.current = new Set(cards.filter((c) => c.starred && !added.has(c.id)).map((c) => c.id))
        attemptRef.current += 1
        setAddedStars(added)
        setConfirmedOn(new Set(added)) // 이어 푸는 시험은 앞 풀이의 ⭐ 저장이 성공했을 때만 시작된다 (실패하면 다시 풀기를 막음)
        setClearedStars(new Set())
        offUnsure.current = new Set()
        setStarState('idle')
        setSkippedCount(0)
        if (!built) built = buildSheet(cards, { scope, count, shuffle })
        setRows(built.rows)
        setJapanese(built.japanese)
        setAnswers(restored ?? built.rows.map(emptyAnswer))
        setResults(null)
      })
      .catch((e) => !cancelled && setError((e as Error).message))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [deckId, draftKey, optsKey, scope, count, shuffle])

  // 채점 전 답안 임시 저장 — 새로고침·실수로 나가도 남는다
  useEffect(() => {
    if (results || rows.length === 0) return
    try {
      const draft: Draft = { v: 1, optsKey, order: rows.map((r) => r.cardId), answers, added: [...addedStars] }
      sessionStorage.setItem(draftKey, JSON.stringify(draft))
    } catch {
      /* 저장 공간이 막혀도 시험은 계속 */
    }
  }, [answers, rows, results, optsKey, draftKey, addedStars])

  const blanks = useMemo(
    () => rows.reduce((n, r, i) => n + ((askReading(r) && !answers[i]?.reading.trim()) || !answers[i]?.meaning.trim() ? 1 : 0), 0),
    [rows, answers],
  )
  const score = results ? results.filter(rowOk).length : 0
  const wrongCount = results ? results.length - score : 0

  function update(i: number, field: keyof Answer, value: string) {
    setAnswers((prev) => prev.map((a, j) => (j === i ? { ...a, [field]: value } : a)))
  }

  // 지금 ⭐인 것으로 아는 카드 — 시험을 열 때 ⭐였거나, 이 시험이 켠 것이 서버에서 확인된 카드
  const knownStarred = (id: number) => starredAtLoad.current.has(id) || confirmedOn.has(id)

  // Enter = 다음 칸 (입력기 변환을 확정하는 Enter는 건드리지 않는다 — lib/keys.ts)
  function onEnter(e: KeyboardEvent<HTMLInputElement>) {
    if (!isPlainEnter(e)) return
    e.preventDefault()
    const inputs = Array.from(sheetRef.current?.querySelectorAll<HTMLInputElement>('input.otest-input') ?? [])
    const next = inputs[inputs.indexOf(e.currentTarget) + 1]
    next?.focus()
  }

  // 채점 결과대로 별표를 맞춘다 — 틀리거나 비운 단어는 켜고, 맞힌 단어는 끈다 (ADR-063).
  // 둘 다 값 지정 요청이라 '별표 다시 시도'로 처음부터 다시 보내도 결과가 같다.
  // 켜기 → 끄기 두 요청을 한 작업으로 적어 둔다(trackStarWrite) — 이 작업이 끝나기 전에 복습·덱 화면이 카드 목록을
  // 읽으면 저장 전 별표가 그 화면에 남는다 (Codex 9차 검산 11/18). 요청마다 따로 적으면 두 요청 사이에 끼어들 수 있다
  const syncStars = (res: RowResult[]) => trackStarWrite(deckId!, runStarSync(res))

  async function runStarSync(res: RowResult[]) {
    const attempt = attemptRef.current
    const wrongIds = rows.filter((_, i) => !rowOk(res[i])).map((r) => r.cardId)
    const okIds = rows.filter((_, i) => rowOk(res[i])).map((r) => r.cardId)
    if (wrongIds.length === 0 && okIds.length === 0) {
      setStarState('done')
      return
    }
    setAddedStars((prev) => withIds(prev, wrongIds.filter((id) => !starredAtLoad.current.has(id))))
    setStarState('saving')
    let step: 'on' | 'off' = 'on'
    try {
      let skippedOn = 0
      if (wrongIds.length > 0) {
        // 500장씩 나눠 보낸다 (api/cards.ts) — '전체' 시험은 오답이 500개를 넘을 수 있다
        const r = await setStarred(deckId!, wrongIds, true)
        // 시험을 연 뒤 다른 곳에서 꺼진 ⭐를 다시 켠 경우까지 — changedIds는 서버가 실제로 바꾼 카드
        // 지워진 카드는 서버가 건너뛰었다 — '이 시험이 켠 ⭐'에서도 뺀다
        setAddedStars((prev) => mergeStarResult(prev, r))
        const skipped = new Set(r.skippedIds)
        setConfirmedOn((prev) => withIds(prev, wrongIds.filter((id) => !skipped.has(id))))
        skippedOn = r.skippedIds.length
      }
      step = 'off'
      if (okIds.length > 0) {
        // 맞힌 단어의 ⭐는 끈다 — 시험 전부터 켜져 있던 것도, 이 시험의 앞 풀이가 켠 것도 (다시 풀기에서 맞힌 단어)
        const wasOn = okIds.filter(knownStarred) // 끄기 전에 ⭐였던 카드
        let r: SetStarredResult
        try {
          r = await setStarred(deckId!, okIds, false)
        } catch (e) {
          if (attemptRef.current === attempt) for (const id of wasOn) offUnsure.current.add(id) // 실패로 보여도 꺼졌을 수 있다
          throw e
        }
        const ok = new Set(okIds)
        setAddedStars((prev) => new Set([...prev].filter((id) => !ok.has(id))))
        setConfirmedOn((prev) => new Set([...prev].filter((id) => !ok.has(id))))
        if (attemptRef.current === attempt) {
          // 실제로 꺼진 카드만 '끈 별표'로 센다 (이미 꺼져 있던 카드·지워진 카드는 changedIds에 없다).
          // 앞서 끄기에 실패한 적 있는 카드는 그때 이미 꺼졌을 수 있어 changedIds에 없어도 센다 (offUnsure)
          const skipped = new Set(r.skippedIds)
          const earlier = wasOn.filter((id) => offUnsure.current.has(id) && !skipped.has(id))
          setClearedStars((prev) => withIds(prev, [...r.changedIds, ...earlier]))
          for (const id of okIds) offUnsure.current.delete(id)
        }
      }
      if (attemptRef.current === attempt) {
        setSkippedCount(skippedOn)
        setStarState('done')
        setError('') // '별표 다시 시도'로 성공했으면 앞서 뜬 오류 문구도 지운다
      }
    } catch (e) {
      if (attemptRef.current !== attempt) return
      setStarState('error')
      const msg = (e as Error).message
      setError(step === 'on' ? t('틀린 단어 별표를 못 했어요 — {msg}', { msg }) : t('맞힌 단어의 별표를 끄지 못했어요 — {msg}', { msg }))
    }
  }

  function grade() {
    if (results || !rows.length) return
    const res: RowResult[] = rows.map((r, i) => ({
      readingOk: askReading(r) ? matchesReading(answers[i].reading, r.reading) : null,
      meaningOk: matchesAnswer(answers[i].meaning, r.meaning),
      override: false,
    }))
    setResults(res)
    setError('')
    try {
      sessionStorage.removeItem(draftKey)
    } catch {
      /* 무시 */
    }
    void syncStars(res)
    playFeedback(res.every(rowOk) ? 'correct' : 'incorrect')
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  // '맞음으로' ↔ '다시 오답으로' — 맞음으로는 ⭐를 끄고(시험 전부터 켜져 있던 것도, ADR-063), 되돌리면 다시 켠다
  async function toggleOverride(i: number) {
    if (!results) return
    const attempt = attemptRef.current
    const cardId = rows[i].cardId
    const turningOn = !results[i].override
    const wasCleared = clearedStars.has(cardId)
    setBusyCards((prev) => withIds(prev, [cardId]))
    setError('')
    try {
      if (turningOn) {
        const wasOn = knownStarred(cardId) // 끄기 전에 ⭐였던 카드인가
        let r: SetStarredResult
        try {
          r = await setStarred(deckId!, [cardId], false)
        } catch (e) {
          if (wasOn && attemptRef.current === attempt) offUnsure.current.add(cardId) // 실패로 보여도 꺼졌을 수 있다
          throw e
        }
        setAddedStars((prev) => withoutId(prev, cardId))
        setConfirmedOn((prev) => withoutId(prev, cardId))
        if (attemptRef.current === attempt) {
          // 앞서 끄기에 실패한 적 있으면 그때 이미 꺼졌을 수 있다 — changedIds에 없어도 센다 (지워진 카드는 빼고)
          const earlier = offUnsure.current.has(cardId) && !r.skippedIds.includes(cardId)
          if (r.changedIds.includes(cardId) || earlier) setClearedStars((prev) => withIds(prev, [cardId]))
          offUnsure.current.delete(cardId)
        }
      } else {
        if (!starredAtLoad.current.has(cardId)) setAddedStars((prev) => withIds(prev, [cardId]))
        const r = await setStarred(deckId!, [cardId], true)
        // 지워진 카드면 서버가 건너뛰니 세지 않는다. 이 시험이 껐던 '원래 ⭐'를 되돌린 것도 새로 켠 별표가 아니다
        const restored = wasCleared && starredAtLoad.current.has(cardId)
        setAddedStars((prev) => (restored ? withoutId(mergeStarResult(prev, r), cardId) : mergeStarResult(prev, r)))
        if (!r.skippedIds.includes(cardId)) setConfirmedOn((prev) => withIds(prev, [cardId]))
        if (attemptRef.current === attempt) {
          setClearedStars((prev) => withoutId(prev, cardId))
          offUnsure.current.delete(cardId)
        }
      }
      // 그사이 문항이 바뀌었으면(다른 덱 등) i번은 다른 단어다 — 결과 표시는 건드리지 않는다
      if (attemptRef.current !== attempt) return
      setResults((prev) => prev && prev.map((r, j) => (j === i ? { ...r, override: turningOn } : r)))
    } catch (e) {
      if (attemptRef.current === attempt) setError(t('별표를 바꾸지 못했어요 — {msg}', { msg: (e as Error).message }))
    } finally {
      setBusyCards((prev) => withoutId(prev, cardId))
    }
  }

  // 별표 저장이 끝나기 전·실패한 채로는 다시 풀 수 없다
  //  · 늦게 온 응답이 새 문항(같은 번호의 다른 단어)을 바꾸던 문제 (Codex 검산 11/14)
  //  · 실패한 ⭐를 다시 시도하지 않고 다음 풀이로 넘어가면 그 단어들은 끝내 ⭐가 안 켜졌다 (최종 검토 11/14)
  const starBusy = starState === 'saving' || starState === 'error' || busyCards.size > 0

  function retryWrong() {
    if (!results || starBusy) return
    attemptRef.current += 1
    const wrongRows = rows.filter((_, i) => !rowOk(results[i])).map((r, i) => ({ ...r, no: i + 1 }))
    setRows(wrongRows)
    setAnswers(wrongRows.map(emptyAnswer))
    setResults(null)
    setStarState('idle')
    setSkippedCount(0)
    setClearedStars(new Set()) // '끈 별표'는 풀이마다 새로 센다
    offUnsure.current = new Set()
    window.scrollTo({ top: 0 })
  }

  // 채점할 때 틀린 문항을 두 묶음으로 — 정답과 겹치는 데가 있는 답(확인할 것)과 없는 답 (ADR-066).
  // '맞음으로'를 눌러도 묶음에서 빼지 않는다 — 그 자리에서 '다시 오답으로'로 되돌릴 수 있게
  const review = useMemo(() => {
    if (!results) return null
    const near: number[] = []
    const far: number[] = []
    results.forEach((res, i) => {
      if ((res.readingOk ?? true) && res.meaningOk) return
      const a = answers[i] ?? emptyAnswer()
      const meaningNear = res.meaningOk || isNearMiss(a.meaning, rows[i].meaning)
      const readingNear = res.readingOk !== false || isNearMiss(foldKana(a.reading), foldKana(rows[i].reading))
      if (meaningNear && readingNear) near.push(i)
      else far.push(i)
    })
    return { near, far }
  }, [results, answers, rows])
  const wrongTotal = review ? review.near.length + review.far.length : 0
  // 화면에 그릴 순서 — '틀린 것만 보기'면 묶음 제목 + 비슷하게 쓴 답 + 틀린 답, 아니면 문항 순서 그대로
  const order: Array<number | 'near' | 'far'> =
    review && wrongOnly
      ? [...(review.near.length ? (['near'] as const) : []), ...review.near, ...(review.far.length ? (['far'] as const) : []), ...review.far]
      : rows.map((_, i) => i)

  function toggleWrongOnly(on: boolean) {
    setWrongOnly(on)
    try {
      localStorage.setItem(WRONG_ONLY_KEY, on ? '1' : '0')
    } catch {
      /* 저장이 막힌 브라우저 — 이번 화면에서만 켜진다 */
    }
  }

  const scopeLabel = scope === 'starred' ? t('★ 별표만') : t('전체')
  // 새로 켠 별표 = 이 시험이 켠 것 중 서버가 켰다고 확인한 것만
  const newlyStarred = [...addedStars].filter((id) => confirmedOn.has(id)).length
  const starDoneVars = { wrong: wrongCount, added: newlyStarred, skipped: skippedCount }

  return (
    <>
      <TopNav />
      <main className="shell practice-paper paper-exam">
        <p style={{ margin: '0 0 14px' }}>
          <Link to={`/decks/${deckId}`} className="hero-secondary">{t('← 덱으로')}</Link>
        </p>
        <div className="page-head">
          <div>
            <h1>{t('온라인 시험')}{title ? ` — ${title}` : ''}</h1>
            <p className="sub">
              {scopeLabel} · {t('{n}문항', { n: rows.length })} · {t('채점하면 틀리거나 비워 둔 단어는 ★가 켜지고, 맞힌 단어는 ★가 꺼져요 (복습 일정은 그대로)')}
            </p>
          </div>
        </div>

        {error && <p className="error" role="alert">{error}</p>}
        {loading && <p className="muted">{t('문제 만드는 중...')}</p>}
        {!loading && rows.length === 0 && !error && <p className="muted">{t('문항이 없어요 — 덱으로 돌아가 범위를 바꿔 보세요.')}</p>}

        {results && (
          <div className="otest-summary" role="status">
            <p className="result-line" style={{ margin: 0 }}>
              {t('점수')} <b>{score}/{rows.length}</b>
              {/* 전부 맞혀도 보인다 — 맞힌 단어의 ⭐를 끄는 요청이 있고, 실패하면 '별표 다시 시도'가 필요하다 (ADR-063) */}
              <span className="otest-star-note">
                {starState === 'saving' && ' · ' + t('★ 정리하는 중...')}
                {starState === 'done' &&
                  wrongCount > 0 &&
                  ' · ' +
                    (skippedCount > 0
                      ? t('틀린 {wrong}개 ★ 완료 (새로 켠 별표 {added}개, 지워진 카드 {skipped}개는 건너뜀)', starDoneVars)
                      : t('틀린 {wrong}개 ★ 완료 (새로 켠 별표 {added}개)', starDoneVars))}
                {starState === 'done' && clearedStars.size > 0 && ' · ' + t('맞힌 단어의 ★ {n}개 해제', { n: clearedStars.size })}
                {starState === 'error' && (
                  <>
                    {' · '}
                    {/* '맞음으로' 요청 중에는 막는다 — 그 단어가 아직 오답으로 보여 방금 맞음으로 한 단어에 ⭐가 다시 켜졌다 (최종 검토 11/14) */}
                    <button className="btn-ghost-link" disabled={busyCards.size > 0} onClick={() => void syncStars(results)}>
                      {t('별표 다시 시도')}
                    </button>
                  </>
                )}
              </span>
            </p>
          </div>
        )}

        {wrongTotal > 0 && (
          <label className="otest-filter">
            <input type="checkbox" checked={wrongOnly} onChange={(e) => toggleWrongOnly(e.target.checked)} />
            {t('틀린 것만 보기 ({n})', { n: wrongTotal })}
          </label>
        )}

        {rows.length > 0 && (
          <div className={`otest-sheet${japanese ? ' jp' : ''}`} ref={sheetRef}>
            <div className="otest-head" aria-hidden="true">
              <span>{t('번호')}</span>
              <span>{t('단어')}</span>
              {japanese && <span>{t('읽기')}</span>}
              <span>{t('뜻')}</span>
            </div>
            {order.map((item) => {
              if (item === 'near')
                return (
                  <h2 key="group-near" className="otest-group">
                    {t('비슷하게 썼어요 — 맞았는지 확인해 보세요 ({n})', { n: review?.near.length ?? 0 })}
                  </h2>
                )
              if (item === 'far')
                return (
                  <h2 key="group-far" className="otest-group">
                    {t('틀렸어요 ({n})', { n: review?.far.length ?? 0 })}
                  </h2>
                )
              const i = item
              const r = rows[i]
              const res = results?.[i]
              const ok = res ? rowOk(res) : null
              return (
                <div key={r.cardId} className={`otest-row${ok === true ? ' ok' : ok === false ? ' wrong' : ''}`}>
                  <span className="otest-no">{r.no}</span>
                  <span className={`otest-word${japanese ? ' jp' : ''}`}>{r.word}</span>
                  {japanese &&
                    (askReading(r) ? (
                      <input
                        className={`otest-input${res && res.readingOk === false && !res.override ? ' bad' : ''}`}
                        aria-label={t('{n}번 읽기', { n: r.no })}
                        placeholder={t('읽기')}
                        lang="ja"
                        autoComplete="off"
                        spellCheck={false}
                        value={answers[i]?.reading ?? ''}
                        disabled={!!results}
                        onChange={(e) => update(i, 'reading', e.target.value)}
                        onKeyDown={onEnter}
                      />
                    ) : (
                      <span className="otest-noread" title={t('한자가 없는 단어는 읽기를 쓰지 않아요')}>—</span>
                    ))}
                  <input
                    className={`otest-input${res && !res.meaningOk && !res.override ? ' bad' : ''}`}
                    aria-label={t('{n}번 뜻', { n: r.no })}
                    placeholder={t('뜻')}
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    value={answers[i]?.meaning ?? ''}
                    disabled={!!results}
                    onChange={(e) => update(i, 'meaning', e.target.value)}
                    onKeyDown={onEnter}
                  />
                  {res && (
                    <div className="otest-answer">
                      <Mark ok={ok} />
                      <span className="otest-correct">
                        {askReading(r) && <span lang="ja">{r.reading} · </span>}
                        {r.meaning}
                        {r.memo && <span className="otest-memo"> — {r.memo}</span>}
                      </span>
                      {(!((res.readingOk ?? true) && res.meaningOk) || res.override) && (
                        <button className="btn-ghost-link otest-override" disabled={busyCards.has(r.cardId) || starState === 'saving'} onClick={() => void toggleOverride(i)}>
                          {res.override ? t('다시 오답으로') : t('맞음으로')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {rows.length > 0 && (
          <div className={`answer-buttons${!results || wrongCount === 0 ? ' single' : ''}`} style={{ marginTop: 20 }}>
            {results ? (
              <>
                {wrongCount > 0 && (
                  <button
                    className="answer-no"
                    disabled={starBusy}
                    title={starState === 'error' ? t('별표를 먼저 다시 시도해 주세요') : starBusy ? t('별표 저장이 끝나면 누를 수 있어요') : undefined}
                    onClick={retryWrong}
                  >
                    {t('틀린 {n}개만 다시 풀기', { n: wrongCount })}
                  </button>
                )}
                {starBusy ? (
                  // 별표 저장이 끝나기 전·실패한 채로는 복습으로 가지 못한다 — 복습 화면은 들어갈 때의 별표로 목록을 만들어서,
                  // 저장 중에 가면 방금 맞힌 단어가 나오고 틀린 단어는 빠졌다 (Codex 9차 검산 11/18)
                  <button
                    className="answer-yes"
                    disabled
                    title={starState === 'error' ? t('별표를 먼저 다시 시도해 주세요') : t('별표 저장이 끝나면 누를 수 있어요')}
                  >
                    {t('★ 별표만 복습 하러 가기')}
                  </button>
                ) : (
                  <Link to={`/study?deckId=${deckId}&starredOnly=1`} className="answer-yes" style={{ textDecoration: 'none', textAlign: 'center' }}>
                    {t('★ 별표만 복습 하러 가기')}
                  </Link>
                )}
              </>
            ) : (
              <button className="answer-yes" onClick={grade}>
                {blanks > 0 ? t('채점하기 (빈칸 {n}문항은 모름으로)', { n: blanks }) : t('채점하기')}
              </button>
            )}
          </div>
        )}
      </main>
    </>
  )
}
