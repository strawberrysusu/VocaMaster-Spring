import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api/client'
import TopNav from '../components/TopNav'
import SpeakButton from '../components/SpeakButton'
import { loadSettings, saveSettings } from '../lib/settings'
import { playFeedback, primeFeedback } from '../lib/feedback'
import { recordRecentStudy } from '../lib/recent'
import { t } from '../i18n'

// 백엔드(Phase 2 퀴즈 세션 API) 계약 — direction은 소문자 'front_to_back' | 'back_to_front' (Direction.from)
type Direction = 'front_to_back' | 'back_to_front'

// 답 비교 기준 = 서버 QuizService.normalizeAnswer와 동일 (trim + lowercase)
const norm = (s: string) => s.trim().toLowerCase()

interface Question {
  questionId: number
  questionOrder: number
  question: string
  reading?: string | null   // 단어가 문제일 때 읽기(요미가나), 없으면 null
  choices: string[]
}

interface StartResp {
  sessionId: number
  direction: string
  total: number
  questions: Question[]
}

interface AnswerResp {
  correct: boolean
  correctAnswer: string
  selectedAnswer: string
  sessionEnded: boolean
}

interface Summary {
  total: number
  answered: number
  correct: number
  wrong: number
  accuracy: number
  questions: { questionId: number; question: string; correctAnswer: string | null; selectedAnswer: string | null; correct: boolean | null }[]
}

/**
 * 4지선다 퀴즈 — 세션 시작 → 문제마다 답 제출(즉시 정오 공개) → 요약.
 * 오답은 출석과 함께 서버가 기록하므로 '오답만 다시'가 가능 (wrongOnly).
 */
export default function Quiz() {
  const { deckId } = useParams()
  const [direction, setDirection] = useState<Direction>('front_to_back')
  const [count, setCount] = useState(10)
  const [wrongOnly, setWrongOnly] = useState(false)
  const [starredOnly, setStarredOnly] = useState(false)   // 별표만 — wrongOnly와 상호 배타 (백엔드 else-if 순서와 일치)
  const [choices, setChoices] = useState<4 | 5 | 6>(() => loadSettings().quizChoices)   // 선택지 수 — 설정에 기억
  const [cardCount, setCardCount] = useState<number | null>(null)   // 문제 수 상한 = 덱 카드 수

  useEffect(() => {
    api<{ cardCount: number }>(`/decks/${deckId}`).then(({ cardCount }) => {
      setCardCount(cardCount)
      if (cardCount > 0) setCount((value) => Math.min(value, cardCount))
    }).catch(() => {})
  }, [deckId])

  const [session, setSession] = useState<StartResp | null>(null)
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState<AnswerResp | null>(null)   // 현재 문제의 제출 결과
  const [pendingChoice, setPendingChoice] = useState<string | null>(null)
  const [correctCount, setCorrectCount] = useState(0)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // 두 가지 '오답'을 분리 (Codex 검산 2026-08-23):
  //  - 설정 화면의 '오답만'      = 누적 오답 (서버가 세션 장부 + 구형 장부를 합쳐 봄)
  //  - 결과 화면의 '이번 오답 다시' = 방금 끝난 세션(sourceSessionId)에서 틀린 카드만
  async function start(opts?: { sourceSessionId?: number }) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const body = opts?.sourceSessionId
        ? { direction, total: count, choiceCount: choices, sourceSessionId: opts.sourceSessionId }
        : { direction, total: count, choiceCount: choices, wrongOnly, starredOnly }
      const res = await api<StartResp>(`/decks/${deckId}/quiz-sessions`, { method: 'POST', body: JSON.stringify(body) })
      if (deckId) recordRecentStudy(deckId, 'quiz') // 홈 '최근 학습 덱' 재료
      setSummary(null)   // 성공한 뒤에만 요약을 치운다 — 실패하면 결과 화면 유지
      setSession(res)
      setIdx(0)
      setPicked(null)
      setCorrectCount(0)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function choose(choice: string) {
    if (!session || picked || busy) return   // 이미 답한 문제는 잠금 (더블클릭·연타 방어)
    primeFeedback()
    setBusy(true)
    setPendingChoice(choice)
    setError('')
    try {
      const q = session.questions[idx]
      const res = await api<AnswerResp>(`/decks/${deckId}/quiz-sessions/${session.sessionId}/answers`, {
        method: 'POST',
        body: JSON.stringify({ questionId: q.questionId, selectedAnswer: choice }),
      })
      setPicked(res)
      if (res.correct) setCorrectCount((n) => n + 1)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPendingChoice(null)
      setBusy(false)
    }
  }

  async function next() {
    if (!session || !picked || busy) return
    if (advanceTimer.current) { window.clearTimeout(advanceTimer.current); advanceTimer.current = null }
    setError('')
    if (idx + 1 < session.questions.length) {
      setIdx(idx + 1)
      setPicked(null)
      return
    }
    setBusy(true)
    try {
      setSummary(await api<Summary>(`/decks/${deckId}/quiz-sessions/${session.sessionId}/summary`))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const advanceTimer = useRef<number | null>(null)
  const nextRef = useRef(next)
  nextRef.current = next

  // 서버가 채점한 한 문제에 한 번만. 제출 중 화면을 떠나면 소리나 자동 넘김도 생기지 않는다.
  useEffect(() => {
    if (!picked) return
    playFeedback(picked.correct ? 'correct' : 'incorrect')
    if (!loadSettings().quizAutoAdvance) return
    const timer = window.setTimeout(() => nextRef.current(), 1000)
    advanceTimer.current = timer
    return () => window.clearTimeout(timer)
  }, [picked])

  // 키보드: 1~6 선택, Enter/Space 다음
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!session || summary || e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.target instanceof Element && e.target.closest('a, input, textarea, select, [contenteditable]')) return
      const q = session.questions[idx]
      if (!picked && /^[1-6]$/.test(e.key) && q.choices[Number(e.key) - 1] !== undefined) {
        choose(q.choices[Number(e.key) - 1])
      } else if (picked && (e.key === 'Enter' || e.key === ' ')) {
        if (e.target instanceof Element && e.target.closest('button:not(:disabled)')) return
        e.preventDefault()
        next()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const q = session?.questions[idx]
  const total = session?.questions.length ?? 0

  return (
    <>
      <TopNav />
      <main className="shell study-shell practice-paper paper-quiz">
        <div className="study-top">
          <Link to={`/decks/${deckId}`} className="hero-secondary">{t('← 덱으로')}</Link>
          {session && !summary && (
            <span className="muted" style={{ fontSize: 13.5 }}>
              {idx + 1} / {total} · {t('정답 {n}', { n: correctCount })}
            </span>
          )}
        </div>

        {error && <p className="error" role="alert">{error}</p>}

        {/* 설정 — 세션 전 */}
        {!session && (
          <div className="quiz-setup">
            <h2>{t('퀴즈')}</h2>
            <p className="muted">{t('4~6지선다 · 틀린 문제는 기록돼서 나중에 오답만 다시 풀 수 있어요')}</p>
            <div className="setup-row">
              <span className="setup-label">{t('방향')}</span>
              <div className="sort-tabs">
                <button className={direction === 'front_to_back' ? 'active' : ''} disabled={busy} onClick={() => setDirection('front_to_back')}>
                  {t('단어 → 뜻')}
                </button>
                <button className={direction === 'back_to_front' ? 'active' : ''} disabled={busy} onClick={() => setDirection('back_to_front')}>
                  {t('뜻 → 단어')}
                </button>
              </div>
            </div>
            <div className="setup-row">
              <span className="setup-label">{t('문제 수')}</span>
              <div className="sort-tabs">
                <input
                  type="number"
                  className="count-input"
                  aria-label={t('문제 수')}
                  min={1}
                  max={cardCount ?? undefined}
                  value={count}
                  disabled={busy}
                  onChange={(e) => setCount(Number(e.target.value) || 0)}
                  onBlur={() => setCount((c) => Math.min(Math.max(1, c), cardCount ?? Math.max(1, c)))}
                />
                {[10, 20].filter((n) => cardCount === null || n < cardCount).map((n) => (
                  <button key={n} className={count === n ? 'active' : ''} disabled={busy} onClick={() => setCount(n)}>
                    {n}
                  </button>
                ))}
                {cardCount !== null && cardCount > 0 && (
                  <button className={count === cardCount ? 'active' : ''} disabled={busy} onClick={() => setCount(cardCount)}>
                    {t('전체 {n}', { n: cardCount })}
                  </button>
                )}
              </div>
            </div>
            <div className="setup-row">
              <span className="setup-label">{t('선택지')}</span>
              <div className="sort-tabs">
                {([4, 5, 6] as const).map((n) => (
                  <button
                    key={n}
                    className={choices === n ? 'active' : ''}
                    disabled={busy}
                    onClick={() => {
                      setChoices(n)
                      saveSettings({ ...loadSettings(), quizChoices: n })   // 다음에도 기억
                    }}
                  >
                    {t('{n}지선다', { n })}
                  </button>
                ))}
              </div>
            </div>
            <div className="setup-row">
              <span className="setup-label">{t('범위')}</span>
              <div className="sort-tabs">
                <button className={!wrongOnly && !starredOnly ? 'active' : ''} disabled={busy} onClick={() => { setWrongOnly(false); setStarredOnly(false) }}>{t('전체')}</button>
                <button className={wrongOnly ? 'active' : ''} disabled={busy} onClick={() => { setWrongOnly(true); setStarredOnly(false) }}>{t('오답만')}</button>
                <button className={starredOnly ? 'active' : ''} disabled={busy} onClick={() => { setStarredOnly(true); setWrongOnly(false) }}>{t('★ 별표만')}</button>
              </div>
            </div>
            <button className="cta" style={{ marginTop: 8 }} disabled={busy} onClick={() => start()}>
              {busy ? t('준비 중...') : t('시작')}
            </button>
            <p className="muted" style={{ fontSize: 12.5 }}>{t("덱의 서로 다른 답이 모자라면 선택지가 그만큼만 나와요 (최소 2). '오답만'은 지금까지 틀린 카드, '별표만'은 ★ 표시한 카드예요")}</p>
            <p className="muted" style={{ fontSize: 12.5 }}>{t('틀린 단어는 자동으로 ★ 돼요')}</p>
          </div>
        )}

        {/* 문제 */}
        {session && q && !summary && (
          <>
            <div className="progress-track" role="progressbar" aria-label={t('퀴즈')} aria-valuemin={0} aria-valuemax={total} aria-valuenow={idx + Number(!!picked)}>
              <div className="progress-fill" style={{ width: `${((idx + (picked ? 1 : 0)) / total) * 100}%` }} />
            </div>
            <div className="quiz-card">
              <h1 className="practice-title">{t('쪽지시험')}</h1>
              <p className="quiz-kicker">{direction === 'front_to_back' ? t('이 단어의 뜻은?') : t('이 뜻의 단어는?')}</p>
              <p className="quiz-question">
                {/* 읽기는 답의 절반(한자→읽기 회상) — 채점 후에만 공개. 복습 카드(8/28)와 같은 규칙 */}
                {picked !== null && q.reading && <span className="reading">{q.reading}</span>}
                {q.question} <SpeakButton text={q.reading || q.question} />
              </p>
              <div className="choice-grid" aria-busy={pendingChoice !== null}>
                {q.choices.map((c, i) => {
                  // 답보다 먼저 오는 클릭은 선택만 표시하고 정오답은 서버의 비교 기준에 맞춘다.
                  const correct = picked && norm(c) === norm(picked.correctAnswer)
                  const selected = picked && norm(c) === norm(picked.selectedAnswer)
                  const state = picked ? (correct ? 'correct' : selected ? 'wrong' : 'dim') : pendingChoice === c ? 'pending' : ''
                  return (
                    <button key={c} className={`choice ${state}${selected ? ' paper-burst' : ''}`} disabled={!!picked || busy} onClick={() => choose(c)}>
                      <span className="choice-num">{i + 1}</span>
                      <span className="choice-text">{c}</span>
                      {(correct || selected) && (
                        <span className="choice-mark" role="img" aria-label={correct ? t('맞음') : t('틀림')}>{correct ? '✓' : '×'}</span>
                      )}
                    </button>
                  )
                })}
              </div>
              {picked && (
                <div className="quiz-feedback">
                  <p className={picked.correct ? 'ok' : 'ng'} role="status">
                    {picked.correct ? t('정답') : t('오답 — 정답은 "{answer}"', { answer: picked.correctAnswer })}
                  </p>
                  <button className="btn-primary" disabled={busy} onClick={next}>
                    {idx + 1 < total ? t('다음 (Enter)') : t('결과 보기')}
                  </button>
                </div>
              )}
            </div>
            <p className="muted" style={{ textAlign: 'center', fontSize: 12.5 }}>{t('숫자 키 1~6으로 고를 수 있어요')}</p>
          </>
        )}

        {/* 요약 */}
        {summary && (
          <div className="result-panel">
            <h2>{t('퀴즈 완료')}</h2>
            <p className="result-line">
              {t('{n}문제 중', { n: summary.total })} <b>{t('정답 {n}', { n: summary.correct })}</b> · <b>{t('오답 {n}', { n: summary.wrong })}</b> · {t('정답률 {n}%', { n: summary.accuracy })}
            </p>
            {summary.wrong > 0 && (
              <p className="muted" style={{ fontSize: 13.5 }}>
                {t('틀린 단어는 자동으로 ★ 했어요')}
                <Link to={`/study?deckId=${deckId}&starredOnly=1`} className="link" style={{ marginLeft: 8 }}>{t('★ 별표만 복습 하러 가기')}</Link>
              </p>
            )}
            {summary.wrong > 0 && (
              <div className="word-list" style={{ marginTop: 18, textAlign: 'left' }}>
                {summary.questions.filter((x) => x.correct === false).map((x) => (
                  <div key={x.questionId} className="word-row">
                    <span className="word-front">{x.question}</span>
                    <span className="word-back">
                      <s style={{ color: '#b0485c' }}>{x.selectedAnswer}</s> → {x.correctAnswer}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="answer-buttons" style={{ marginTop: 26 }}>
              <Link to={`/decks/${deckId}`} className="answer-no" style={{ textDecoration: 'none', textAlign: 'center' }}>
                {t('덱으로')}
              </Link>
              {summary.wrong > 0 && session ? (
                <button className="answer-yes" disabled={busy} onClick={() => start({ sourceSessionId: session.sessionId })}>
                  {t('이번 오답 다시 ({n})', { n: summary.wrong })}
                </button>
              ) : (
                <button className="answer-yes" disabled={busy} onClick={() => start()}>{t('한 번 더')}</button>
              )}
            </div>
          </div>
        )}
      </main>
    </>
  )
}
