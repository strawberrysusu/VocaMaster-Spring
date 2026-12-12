import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { recordRecentStudy } from '../lib/recent'
import { fetchAllCards, setStarred, type CardDto } from '../api/cards'
import TopNav from '../components/TopNav'
import { isTtsSupported, speakTimes } from '../lib/tts'
import { playFeedback } from '../lib/feedback'
import { matchesAnswer, normalizeAnswer } from '../lib/answerMatch'
import { t } from '../i18n'
import { ICON } from '../components/icons'
import Mark from '../components/Mark'

// 듣기 받아쓰기 (백로그 ⑭, 8/28 시험지 개편) — 어학원 시험 그대로:
// 문제 N개가 세로로 쭉 깔리고, "전체 재생"이 1번부터 순서대로 불러준다.
// 학생은 Tab으로 내려가며 받아쓰고 → 마지막에 "채점하기" 한 방.
//  · 스펠링: 단어(front) 또는 읽기(reading) 어느 쪽을 쳐도 정답
//  · 뜻: 여러 뜻 중 하나면 정답, 괄호 설명·품사 표시는 안 쳐도 됨 (타이핑 모드와 같은 규칙, ADR-051)
// v1 = 연습 모드 (기록 저장 없음 — 세션 저장은 백로그)
// 틀린 단어는 채점하면 자동 ⭐ (11/15 사용자 결정 — 온라인 시험지와 같은 규칙). 듣기는 서버가 아니라 이 화면이 채점하니
// 별표도 이 화면이 켠다: 값을 지정하는 일괄 별표 API라 두 번 보내도 같다

interface Item {
  card: CardDto
  spelling: string
  meaning: string
  spellingOk?: boolean
  meaningOk?: boolean
}

/** 틀린 단어 자동 ⭐의 진행 상태 */
type StarStatus =
  | { state: 'idle' }
  | { state: 'saving' }
  | { state: 'done'; wrong: number; added: number; skipped: number }
  | { state: 'error' }

/** 틀린 문항 = 스펠링이나 뜻 중 하나라도 틀렸거나 비워 둔 것 */
function isWrong(it: Item): boolean {
  return !(it.spellingOk && it.meaningOk)
}

function meaningMatch(typed: string, back: string): boolean {
  return matchesAnswer(typed, back)
}

function spellingMatch(typed: string, card: CardDto): boolean {
  const typedNorm = normalizeAnswer(typed)
  if (!typedNorm) return false
  // 예전 규칙(단어·읽기 통째로) + 공통 규칙(예문 괄호 문맥 "(開催が)危ぶまれる", 표기 두 가지 "器械/機械" 등)
  return (
    typedNorm === normalizeAnswer(card.front) ||
    (!!card.reading && typedNorm === normalizeAnswer(card.reading)) ||
    matchesAnswer(typed, card.front, card.reading)
  )
}

// 재생 전에 카드 원문이나 읽기는 노출하지 않고 현재 문제 번호만 테이프에 표시한다.
function Cassette({ track, total }: { track: number | null; total: number }) {
  return (
    <div className={`cassette${track !== null ? ' spinning' : ''}`} aria-hidden="true">
      <div className="cassette-label">
        <span>VocaMaster</span>
        <span>{track === null ? '—' : track + 1} / {total}</span>
      </div>
      <div className="cassette-window">
        <span className="cassette-hub" />
        <span className="cassette-gauge" />
        <span className="cassette-hub" />
      </div>
    </div>
  )
}

export default function Listening() {
  const { deckId } = useParams()
  const [pool, setPool] = useState<CardDto[]>([])
  const [queue, setQueue] = useState<Item[]>([])
  const [phase, setPhase] = useState<'setup' | 'sheet'>('setup')
  const [graded, setGraded] = useState(false)
  const [playingIdx, setPlayingIdx] = useState<number | null>(null)
  const [count, setCount] = useState(10)
  const [ordered, setOrdered] = useState(false)   // true=1번부터 순서대로, false=무작위
  const [starredOnly, setStarredOnly] = useState(false)   // 별표만 — 듣기는 서버 세션이 없어 클라이언트에서 거른다
  const [rate, setRate] = useState(0.92)
  const [times, setTimes] = useState(3)
  const [gapSec, setGapSec] = useState(1.8)
  const [error, setError] = useState('')
  const [star, setStar] = useState<StarStatus>({ state: 'idle' })
  // 시험 회차 — 새 시험을 시작한 뒤에 도착한 지난 회차의 별표 응답은 화면 표시를 건드리지 않는다 (11/15 검토:
  // 안 가르면 다음 회차에 지난 회차의 '틀린 n개 ⭐ 완료'나 눌러도 아무 일 없는 '별표 다시 시도'가 떴다)
  const roundRef = useRef(0)
  const stopSpeakRef = useRef<() => void>(() => {})
  const interTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    fetchAllCards(deckId!)
      .then(({ cards }) => setPool(cards))
      .catch((e) => setError(e.message))
  }, [deckId])

  function stopAll() {
    stopSpeakRef.current()
    if (interTimerRef.current) clearTimeout(interTimerRef.current)
    setPlayingIdx(null)
  }

  // 화면을 떠나면 재생 즉시 중단 (늦은 재생 방지)
  useEffect(() => () => {
    stopSpeakRef.current()
    if (interTimerRef.current) clearTimeout(interTimerRef.current)
  }, [])

  // 듣기 설정은 브라우저에 기억
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('vm.listening') ?? '{}')
      if (typeof saved.ordered === 'boolean') setOrdered(saved.ordered)
      if (typeof saved.rate === 'number') setRate(saved.rate)
      if (typeof saved.times === 'number') setTimes(saved.times)
      if (typeof saved.gapSec === 'number') setGapSec(saved.gapSec)
    } catch { /* 저장값 손상 시 기본값 */ }
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem('vm.listening', JSON.stringify({ ordered, rate, times, gapSec }))
    } catch { /* 저장 불가 환경 무시 */ }
  }, [ordered, rate, times, gapSec])

  const wordOf = (it: Item) => it.card.reading || it.card.front

  // 한 문제만 재생 (행의 🔊)
  function playOne(q: Item[], i: number) {
    stopAll()
    setPlayingIdx(i)
    stopSpeakRef.current = speakTimes(wordOf(q[i]), { times, gapMs: gapSec * 1000, rate }, () =>
      setPlayingIdx(null),
    )
  }

  // 시험 방송: 1번부터 순서대로, 각 문제를 times회씩 — 문제 사이엔 받아쓸 여유 3초
  function playAll(q: Item[], from = 0) {
    stopAll()
    const step = (i: number) => {
      if (i >= q.length) {
        setPlayingIdx(null)
        return
      }
      setPlayingIdx(i)
      stopSpeakRef.current = speakTimes(wordOf(q[i]), { times, gapMs: gapSec * 1000, rate }, () => {
        interTimerRef.current = setTimeout(() => step(i + 1), 3000)
      })
    }
    step(from)
  }

  const activePool = starredOnly ? pool.filter((c) => c.starred) : pool
  const questionCount = Math.min(activePool.length, Math.max(1, Math.trunc(count)))

  function start() {
    if (deckId) recordRecentStudy(deckId, 'listening') // 홈 '최근 학습 덱' 재료
    const base = ordered ? [...activePool] : [...activePool].sort(() => Math.random() - 0.5)
    const q = base.slice(0, questionCount).map((card) => ({ card, spelling: '', meaning: '' }))
    roundRef.current++
    setQueue(q)
    setGraded(false)
    setStar({ state: 'idle' })
    setError('')   // 지난 회차의 별표 실패 문구가 새 시험 내내 남아 있었다
    setPhase('sheet')
    playAll(q, 0)
  }

  function updateItem(i: number, field: 'spelling' | 'meaning', v: string) {
    setQueue((q) => q.map((it, j) => (j === i ? { ...it, [field]: v } : it)))
  }

  const scoreRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (graded) scoreRef.current?.focus()
  }, [graded])

  function grade() {
    if (graded) return
    stopAll()
    const marked = queue.map((it) => ({
      ...it,
      spellingOk: spellingMatch(it.spelling, it.card),
      meaningOk: meaningMatch(it.meaning, it.card.back),
    }))
    setQueue(marked)
    setGraded(true)
    const wrongIds = marked.filter(isWrong).map((it) => it.card.id)
    void starWrong(wrongIds)
    playFeedback(wrongIds.length === 0 ? 'correct' : 'incorrect')
  }

  /** 틀린 카드에 ⭐ — 실패하면 '별표 다시 시도'가 같은 카드를 다시 보낸다 (이미 켜진 것은 서버가 그대로 둔다) */
  async function starWrong(wrongIds: number[]) {
    if (wrongIds.length === 0) return
    const round = roundRef.current
    setStar({ state: 'saving' })
    try {
      const r = await setStarred(deckId!, wrongIds, true)
      const skipped = new Set(r.skippedIds)   // 시험 도중 지워진 카드
      const on = new Set(wrongIds.filter((id) => !skipped.has(id)))
      // 별표는 실제로 켜졌으니 회차가 바뀌었어도 범위('⭐ 별표만')에는 반영한다
      setPool((p) => p.map((c) => (on.has(c.id) ? { ...c, starred: true } : c)))
      if (round !== roundRef.current) return   // 그사이 새 시험을 시작했다 — 지난 회차의 결과 표시는 버린다
      setError('')
      setStar({ state: 'done', wrong: wrongIds.length, added: r.changedIds.length, skipped: r.skippedIds.length })
    } catch (e) {
      if (round !== roundRef.current) return
      setError((e as Error).message)
      setStar({ state: 'error' })
    }
  }

  const spellScore = queue.filter((i) => i.spellingOk).length
  const meanScore = queue.filter((i) => i.meaningOk).length

  return (
    <>
      <TopNav />
      <main className="shell practice-paper paper-listen">
        <p style={{ margin: '0 0 14px' }}>
          <Link to={`/decks/${deckId}`} className="hero-secondary">{t('← 덱으로')}</Link>
        </p>
        <div className="page-head listen-head">
          <Cassette track={playingIdx} total={phase === 'setup' ? questionCount : queue.length} />
          <div>
            <h1>{t('듣기 받아쓰기')}</h1>
            <p className="sub">
              {t('시험지처럼 — 전체 재생이 1번부터 불러주면 Tab으로 내려가며 받아쓰고, 마지막에 채점 · 연습 모드(기록 저장 없음)')}
            </p>
          </div>
        </div>

        {error && <p className="error" role="alert">{error}</p>}
        {!isTtsSupported() && <p className="error">{t('이 브라우저는 음성 재생을 지원하지 않아요 — Chrome/Edge에서 열어주세요.')}</p>}

        {phase === 'setup' && (
          <div className="quiz-setup">
            <div className="setup-row">
              <span className="setup-label">{t('문제 수')}</span>
              <input
                type="number"
                aria-label={t('문제 수')}
                className="count-input"
                min={1}
                max={activePool.length || 1}
                value={activePool.length ? Math.min(count, activePool.length) : count}
                onChange={(e) => setCount(Number(e.target.value))}
                onBlur={() => setCount(questionCount || 1)}
              />
              <span className="muted" style={{ fontSize: 13 }}>{starredOnly ? t('/ 카드 {n}장 (별표)', { n: activePool.length }) : t('/ 카드 {n}장', { n: activePool.length })}</span>
            </div>
            <div className="setup-row">
              <span className="setup-label">{t('범위')}</span>
              <div className="sort-tabs">
                <button className={!starredOnly ? 'active' : ''} onClick={() => setStarredOnly(false)}>{t('전체')}</button>
                <button
                  className={starredOnly ? 'active' : ''}
                  disabled={pool.filter((c) => c.starred).length === 0}
                  title={pool.some((c) => c.starred) ? '' : t('★ 표시한 카드가 없어요')}
                  onClick={() => setStarredOnly(true)}
                >
                  {t('★ 별표만')}
                </button>
              </div>
            </div>
            <div className="setup-row">
              <span className="setup-label">{t('출제 순서')}</span>
              <div className="sort-tabs">
                <button className={!ordered ? 'active' : ''} onClick={() => setOrdered(false)}>{t('무작위')}</button>
                <button className={ordered ? 'active' : ''} onClick={() => setOrdered(true)}>{t('1번부터')}</button>
              </div>
            </div>
            <div className="setup-row">
              <span className="setup-label">{t('속도')}</span>
              <div className="sort-tabs">
                <button className={rate === 0.75 ? 'active' : ''} onClick={() => setRate(0.75)}>{t('느리게')}</button>
                <button className={rate === 0.92 ? 'active' : ''} onClick={() => setRate(0.92)}>{t('보통')}</button>
                <button className={rate === 1.15 ? 'active' : ''} onClick={() => setRate(1.15)}>{t('빠르게')}</button>
              </div>
            </div>
            <div className="setup-row">
              <span className="setup-label">{t('반복')}</span>
              <div className="sort-tabs">
                {[2, 3, 5].map((n) => (
                  <button key={n} className={times === n ? 'active' : ''} onClick={() => setTimes(n)}>{t('{n}회', { n })}</button>
                ))}
              </div>
            </div>
            <div className="setup-row">
              <span className="setup-label">{t('간격')}</span>
              <div className="sort-tabs">
                {[1, 1.8, 3].map((g) => (
                  <button key={g} className={gapSec === g ? 'active' : ''} onClick={() => setGapSec(g)}>{t('{n}초', { n: g })}</button>
                ))}
              </div>
            </div>
            <div className="answer-buttons single">
              <button className="answer-yes" disabled={activePool.length === 0 || !isTtsSupported()} onClick={start}>
                {t('시험 시작 (전체 재생)')}
              </button>
            </div>
            <p className="muted" style={{ fontSize: 12.5 }}>{t('틀린 단어는 자동으로 ★ 돼요')}</p>
          </div>
        )}

        {phase === 'sheet' && (
          <>
            <div className="listen-toolbar">
              {graded ? (
                <p ref={scoreRef} tabIndex={-1} className="result-line" role="status" style={{ margin: 0 }}>
                  {t('스펠링')} <b>{spellScore}/{queue.length}</b> · {t('뜻')} <b>{meanScore}/{queue.length}</b>
                  {star.state !== 'idle' && (
                    <span className="otest-star-note" role="status">
                      {star.state === 'saving' && ' · ' + t('틀린 단어 ★ 하는 중...')}
                      {star.state === 'done' &&
                        ' · ' +
                          (star.skipped > 0
                            ? t('틀린 {wrong}개 ★ 완료 (새로 켠 별표 {added}개, 지워진 카드 {skipped}개는 건너뜀)', { wrong: star.wrong, added: star.added, skipped: star.skipped })
                            : t('틀린 {wrong}개 ★ 완료 (새로 켠 별표 {added}개)', { wrong: star.wrong, added: star.added }))}
                      {star.state === 'error' && (
                        <>
                          {' · '}
                          <button className="btn-ghost-link" onClick={() => void starWrong(queue.filter(isWrong).map((it) => it.card.id))}>
                            {t('별표 다시 시도')}
                          </button>
                        </>
                      )}
                    </span>
                  )}
                </p>
              ) : (
                <>
                  <button className="answer-no" onClick={() => playAll(queue, 0)}>{t('▶ 전체 재생 (1번부터)')}</button>
                  <span className="muted" role="status" style={{ fontSize: 12.5 }}>
                    {playingIdx === null ? t('줄의 스피커 버튼 = 그 문제만 다시 듣기 ({n}회)', { n: times }) : t('{n}번 재생 중', { n: playingIdx + 1 })}
                  </span>
                </>
              )}
              {playingIdx !== null && <button className="listen-stop" onClick={stopAll}>{t('재생 중지')}</button>}
            </div>

            <div className="listen-sheet">
              {queue.map((it, i) => (
                <div key={i}>
                  <div className={`listen-row ${playingIdx === i ? 'playing' : ''}`}>
                    <span className="word-idx">{i + 1}</span>
                    <button className="listen-play" title={t('이 문제 다시 듣기')} aria-label={t('이 문제 다시 듣기')} onClick={() => playOne(queue, i)}>
                      {ICON.speaker}
                    </button>
                    <input
                      placeholder={t('스펠링 (단어 또는 읽기)')}
                      aria-label={t('{n}번 스펠링', { n: i + 1 })}
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      value={it.spelling}
                      disabled={graded}
                      onChange={(e) => updateItem(i, 'spelling', e.target.value)}
                    />
                    <input
                      placeholder={t('뜻')}
                      aria-label={t('{n}번 뜻', { n: i + 1 })}
                      autoComplete="off"
                      spellCheck={false}
                      value={it.meaning}
                      disabled={graded}
                      onChange={(e) => updateItem(i, 'meaning', e.target.value)}
                    />
                    {graded && (
                      <span className="listen-marks">
                        <Mark ok={it.spellingOk} /><Mark ok={it.meaningOk} />
                      </span>
                    )}
                  </div>
                  {graded && !(it.spellingOk && it.meaningOk) && (
                    <p className="listen-answer">
                      {t('정답:')} <b>{it.card.front}</b>
                      {it.card.reading && <span className="muted">（{it.card.reading}）</span>} — {it.card.back}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className={`answer-buttons${graded ? '' : ' single'}`} style={{ marginTop: 20 }}>
              {graded ? (
                <>
                  <button className="answer-no" onClick={() => { stopAll(); setPhase('setup') }}>{t('다시 설정')}</button>
                  <Link to={`/decks/${deckId}`} className="answer-yes" style={{ textDecoration: 'none', textAlign: 'center' }}>
                    {t('덱으로')}
                  </Link>
                </>
              ) : (
                <button className="answer-yes" onClick={grade}>{t('채점하기')}</button>
              )}
            </div>
          </>
        )}
      </main>
    </>
  )
}
