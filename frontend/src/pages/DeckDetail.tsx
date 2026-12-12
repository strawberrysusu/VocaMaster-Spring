import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import { fetchAllCards, toggleCardStar, type CardDto, type LearningStatus } from '../api/cards'
import TopNav from '../components/TopNav'
import { SpeakWord } from '../components/SpeakButton'
import Ruby from '../components/Ruby'
import TestSheetDialog from '../components/TestSheetDialog'
import { MemorySheet, SheetSwitch } from '../components/MemorySheet'
import { ICON } from '../components/icons'
import { isPlainEnter } from '../lib/keys'
import { useDropdown } from '../lib/useDropdown'
import { t } from '../i18n'

interface Deck {
  id: number
  title: string
  description: string | null
  visibility: 'PRIVATE' | 'PUBLIC' | 'UNLISTED'
  cardCount: number
  starredCount: number
}

const STATUS_LABEL: Record<LearningStatus, string> = {
  UNKNOWN: t('몰라요'),
  KNOWN: t('알아요'),
}
const STATUS_GROUPS: LearningStatus[] = ['UNKNOWN', 'KNOWN']

// 덱이 바뀌면(위쪽 검색으로 덱 → 덱 이동, 뒤로·앞으로) 화면을 새로 만든다 — 같은 Route라 React가 화면을 그대로 쓰는데,
// 그러면 앞 덱의 '제목 수정' 칸·쓰다 만 카드가 남아 '저장'이 다른 덱을 덮어썼다 (11/15 점검). key가 바뀌면 상태가 전부 새로 시작한다
export default function DeckDetail() {
  const { id } = useParams()
  return <DeckDetailScreen key={id} />
}

function DeckDetailScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [deck, setDeck] = useState<Deck | null>(null)
  const [cards, setCards] = useState<CardDto[]>([])
  const [cardsLoading, setCardsLoading] = useState(true)
  const [cardsLoaded, setCardsLoaded] = useState(false)
  const loadRequest = useRef({ version: 0 })
  const starPending = useRef(new Set<number>())   // 별표 요청이 진행 중인 카드 — 응답 전에 또 누른 것은 보내지 않는다 (toggleStar)
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [reading, setReading] = useState('')   // 읽기(요미가나) — 선택
  const [memo, setMemo] = useState('')         // 설명 줄 — 선택 (11/14)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  // 덱 제목·설명 인라인 수정 (8/28, 동결 예외 — 기존 PATCH /decks/{id} 재사용)
  const [editingDeck, setEditingDeck] = useState(false)
  const [dTitle, setDTitle] = useState('')
  const [dDesc, setDDesc] = useState('')
  // 카드 인라인 수정 — 한 번에 한 행만 (기존 PATCH /cards/{id} 재사용)
  const [editingCardId, setEditingCardId] = useState<number | null>(null)
  const [eFront, setEFront] = useState('')
  const [eReading, setEReading] = useState('')
  const [eBack, setEBack] = useState('')
  const [eMemo, setEMemo] = useState('')
  const [saving, setSaving] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)   // 📝 종이 시험지 (Word) 설정 창
  const [masking, setMasking] = useState(false)
  // 단어 목록 보기 — 전체 / 별표만 (ADR-067, 11/30 사용자 요청: 퀴즐렛처럼 학습하기를 누르지 않고 덱 화면에서 별표 카드만 보기).
  // 주소(?view=starred)에 남겨 새로고침해도 같은 보기로 열린다
  const [searchParams, setSearchParams] = useSearchParams()
  const starredView = searchParams.get('view') === 'starred'
  // 별표 보기에서 별표를 끈 카드 — 바로 빼면 목록이 당겨져 다음 줄을 잘못 누르기 쉽고 잘못 끈 것을 되돌릴 수 없어서,
  // 보기 버튼을 누를 때까지 흐리게 남긴다
  const [keptIds, setKeptIds] = useState<ReadonlySet<number>>(() => new Set())
  const studyMenu = useDropdown()   // 낱말카드 → 전체 복습 / 별표만 복습 (11/14)
  // 메뉴는 버튼 왼쪽 끝에 맞춰 펴는데, 오른쪽에 자리가 모자라면 버튼 오른쪽 끝에 맞춰 왼쪽으로 편다.
  // 버튼 줄이 오른쪽 정렬이라 창이 좁거나 덱 제목·설명이 길면 메뉴 오른쪽이 화면 밖으로 나갔다 (11/15 점검).
  const studyMenuRef = useRef<HTMLDivElement>(null)
  const studyMenuOpen = studyMenu.open
  const studyMenuWrap = studyMenu.ref
  useLayoutEffect(() => {
    const wrap = studyMenuWrap.current
    const menu = studyMenuRef.current
    if (!studyMenuOpen || !wrap || !menu) return
    const alignMenu = () => {
      const edge = 8
      const box = wrap.getBoundingClientRect()
      const width = menu.offsetWidth
      const overRight = box.left + width - (document.documentElement.clientWidth - edge)
      const overLeft = edge - (box.right - width)
      menu.classList.toggle('menu-right', overRight > 0 && overLeft < overRight)
    }
    alignMenu()
    // 글꼴이 뒤늦게 적용되면 창 크기가 그대로여도 버튼들이 다음 줄로 이동할 수 있다.
    // 같은 줄의 다른 버튼 폭도 관찰해 화면에 그려지기 전에 방향을 바로잡는다.
    const observer = new ResizeObserver(alignMenu)
    observer.observe(menu)
    const row = wrap.parentElement
    if (row) {
      observer.observe(row)
      for (const button of Array.from(row.children)) observer.observe(button)
    }
    window.addEventListener('resize', alignMenu)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', alignMenu)
    }
  }, [studyMenuOpen, studyMenuWrap])

  const load = useCallback(() => {
    const requests = loadRequest.current
    const request = ++requests.version
    setCardsLoading(true)
    setCardsLoaded(false)
    setError('')
    Promise.all([api<Deck>(`/decks/${id}`), fetchAllCards(id!)])
      .then(([nextDeck, { cards: nextCards }]) => {
        if (request !== requests.version) return
        setDeck(nextDeck)
        setCards(nextCards)
        setCardsLoaded(true)
      })
      .catch((e) => {
        if (request === requests.version) setError(e.message)
      })
      .finally(() => {
        if (request === requests.version) setCardsLoading(false)
      })
  }, [id])

  useEffect(() => {
    const requests = loadRequest.current
    setDeck(null)
    setEditingCardId(null)
    load()
    return () => { requests.version++ }
  }, [load])

  // 별표 수는 화면의 카드 목록에서 센다 — 별표를 눌러도 덱을 다시 부르지 않으니 서버가 준 deck.starredCount는 낡는다
  const starredCount = cardsLoaded ? cards.filter((c) => c.starred).length : deck?.starredCount ?? 0

  // 번호는 별표 보기에서도 전체 목록의 번호 그대로 — 1부터 다시 매기면 전체 목록·시험지의 어느 카드인지 헷갈린다
  const visibleCards = cards.map((card, index) => ({ card, number: index + 1 }))
    .filter(({ card }) => !starredView || card.starred || (!masking && keptIds.has(card.id)))
  const cardGroups = STATUS_GROUPS.map((status) => {
    const groupCards = visibleCards.filter(({ card }) => card.learningStatus === status)
    // 별표 보기의 개수는 별표가 켜진 것만 센다 — 끈 줄은 흐리게 남아 있어도 빠진 것으로 친다
    const count = starredView ? groupCards.filter(({ card }) => card.starred).length : groupCards.length
    return { status, cards: groupCards, count }
  })

  function changeView(starred: boolean) {
    setKeptIds(new Set())   // 흐리게 남긴 줄은 보기를 바꾸면(같은 버튼을 다시 눌러도) 빠진다
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      if (starred) next.set('view', 'starred')
      else next.delete('view')
      return next
    }, { replace: true })   // 보기를 바꿀 때마다 방문 기록이 쌓이면 뒤로 가기가 덱을 못 떠난다
  }

  async function addCard() {
    if (adding || !front.trim() || !back.trim()) return // 더블클릭 중복 등록 방어
    setAdding(true)
    const sent = { front, reading, back, memo }
    try {
      await api(`/decks/${id}/cards`, { method: 'POST', body: JSON.stringify(sent) })
      // 보낸 값 그대로인 칸만 비운다 — 응답을 기다리는 동안 다음 카드를 치기 시작했으면 그 글자는 남긴다.
      // 예전엔 응답이 오면 네 칸을 통째로 비워서, 느린 망에서 응답 전에 친 다음 단어가 지워졌다
      // (닉네임 저장과 같은 종류 — Codex 5차 검산 11/16을 보고 같은 모양을 찾아 고침)
      setFront((now) => (now === sent.front ? '' : now))
      setReading((now) => (now === sent.reading ? '' : now))
      setBack((now) => (now === sent.back ? '' : now))
      setMemo((now) => (now === sent.memo ? '' : now))
      if (starredView) changeView(false)   // 새 카드는 별표가 없어 별표 보기엔 안 보인다 — 전체 보기로 돌아가 보여 준다
      load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setAdding(false)
    }
  }

  // 별표는 그 카드 한 줄만 바꾼다. 예전에는 목록 전체를 다시 불렀는데(load()), 그동안 목록이 '불러오는 중' 문구로 바뀌어
  // 긴 덱에서 스크롤이 맨 위로 돌아갔다 (11/18 별표 74개를 끄다가 확인 · Codex 8차 검산: 125장 중 110번째 카드에서 재현)
  //
  // 목록을 다시 부르지 않게 되면서 생긴 틈 세 가지를 막는다 (Codex 9차 검산 11/18):
  //  · 응답이 오기 전에 같은 별표를 또 누르면 보내지 않는다 — 누를 때마다 값이 뒤집히는 요청이라 둘이 겹치면 서버는
  //    '켜기 → 끄기'로 끝나는데, 첫 응답(켜짐)이 늦게 도착하면 화면만 켜진 채 남았다
  //  · 목록을 다시 읽을 때(카드 추가 등)는 진행 중인 별표 요청이 끝난 뒤에 읽는다 — toggleCardStar가 요청을 적어 두고
  //    fetchAllCards가 기다린다 (api/cards.ts). 먼저 읽으면 별표가 바뀌기 전 목록이 화면을 덮었다
  //  · 다시 눌러 성공하면 앞서 뜬 오류 문구를 지운다 — 예전에는 목록을 다시 부르면서(load) 지워졌다
  async function toggleStar(cardId: number) {
    if (starPending.current.has(cardId)) return
    starPending.current.add(cardId)
    if (starredView) setKeptIds((prev) => new Set(prev).add(cardId))   // 별표 보기에서 끈 줄은 흐리게 남는다 (keptIds)
    try {
      const updated = await toggleCardStar(id!, cardId)
      setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, starred: updated.starred } : c)))
      setError('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      starPending.current.delete(cardId)
    }
  }

  // 삭제 = 학습 이력까지 함께 사라짐 (ADR-040 CASCADE) — 되돌릴 수 없으니 확인창
  async function removeCard(cardId: number, frontText: string) {
    if (!window.confirm(t('"{word}" 카드를 삭제할까요?\n이 카드의 학습 기록도 함께 사라져요.', { word: frontText }))) return
    try {
      await api(`/cards/${cardId}`, { method: 'DELETE' })
      load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  // 공개 범위 변경 — 백엔드(updateVisibility)는 PUBLIC 전환 시 랭킹 등록/제거까지 처리 (ADR-032)
  async function changeVisibility(v: Deck['visibility']) {
    if (!deck || v === deck.visibility) return
    if (v === 'PUBLIC' && !window.confirm(t('전체 공개하면 탐색에 노출되고 누구나 검색·복사할 수 있어요.\n공개할까요?'))) {
      load()   // 셀렉트 표시값 원위치
      return
    }
    try {
      await api(`/decks/${id}/visibility`, { method: 'PATCH', body: JSON.stringify({ visibility: v }) })
      load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  function startDeckEdit() {
    if (!deck) return
    setDTitle(deck.title)
    setDDesc(deck.description ?? '')
    setEditingDeck(true)
  }

  async function saveDeck() {
    if (saving || !dTitle.trim()) return
    setSaving(true)
    try {
      await api(`/decks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: dTitle.trim(), description: dDesc.trim() }),
      })
      setEditingDeck(false)
      load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  function startCardEdit(c: CardDto) {
    setEditingCardId(c.id)
    setEFront(c.front)
    setEReading(c.reading ?? '')
    setEBack(c.back)
    setEMemo(c.memo ?? '')
  }

  async function saveCard() {
    if (saving || editingCardId === null || !eFront.trim() || !eBack.trim()) return
    setSaving(true)
    try {
      // reading·memo는 빈 문자열도 그대로 보낸다 — 백엔드가 ""를 "읽기·설명 삭제"로 처리
      await api(`/cards/${editingCardId}`, {
        method: 'PATCH',
        body: JSON.stringify({ front: eFront.trim(), reading: eReading.trim(), back: eBack.trim(), memo: eMemo.trim() }),
      })
      setEditingCardId(null)
      load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  async function removeDeck() {
    if (!deck) return
    if (!window.confirm(t('덱 "{title}"을(를) 삭제할까요?\n카드 {n}장과 학습·퀴즈·타이핑 기록이 전부 사라져요.', { title: deck.title, n: cards.length }))) return
    try {
      await api(`/decks/${id}`, { method: 'DELETE' })
      navigate('/decks', { replace: true })
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <>
      <TopNav />
      <main className="shell deck-paper">
        <p style={{ margin: '0 0 14px', display: 'flex', justifyContent: 'space-between' }}>
          <Link to="/decks" className="hero-secondary">{t('← 내 덱')}</Link>
          <button className="danger-link" onClick={removeDeck}>{t('덱 삭제')}</button>
        </p>

        <div className="page-head">
          <div>
            {editingDeck ? (
              <div className="deck-edit-form">
                <input
                  aria-label={t('덱 이름')}
                  value={dTitle}
                  onChange={(e) => setDTitle(e.target.value)}
                  onKeyDown={(e) => isPlainEnter(e) && saveDeck()}
                  maxLength={100}
                  autoFocus
                />
                <input
                  aria-label={t('덱 설명')}
                  placeholder={t('덱 설명 (선택)')}
                  value={dDesc}
                  onChange={(e) => setDDesc(e.target.value)}
                  onKeyDown={(e) => isPlainEnter(e) && saveDeck()}
                  maxLength={255}
                />
                <div className="edit-actions">
                  <button className="btn-primary" disabled={saving || !dTitle.trim()} onClick={saveDeck}>
                    {saving ? t('저장 중...') : t('저장')}
                  </button>
                  <button className="btn-ghost-link" disabled={saving} onClick={() => setEditingDeck(false)}>{t('취소')}</button>
                </div>
              </div>
            ) : (
              <h1>
                {deck?.title ?? '...'}
                {deck && (
                  <button className="edit-btn" title={t('제목·설명 수정')} aria-label={t('덱 제목·설명 수정')} onClick={startDeckEdit}>{t('수정')}</button>
                )}
              </h1>
            )}
            {!editingDeck && deck?.description && <p className="deck-desc">{deck.description}</p>}
            <p className="sub" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {cardsLoaded ? t('카드 {n}장 · 별표 {starred}장', { n: cards.length, starred: starredCount }) : cardsLoading ? t('카드 불러오는 중...') : t('카드를 불러오지 못했어요')}
              <select
                className="vis-select"
                value={deck?.visibility ?? 'PRIVATE'}
                disabled={!deck}
                onChange={(e) => changeVisibility(e.target.value as Deck['visibility'])}
                aria-label={t('공개 범위')}
              >
                <option value="PRIVATE">{t('비공개 — 나만')}</option>
                <option value="UNLISTED">{t('링크 공개 — 링크 아는 사람만')}</option>
                <option value="PUBLIC">{t('전체 공개 — 탐색 노출·복사 가능')}</option>
              </select>
            </p>
          </div>
          <div className="mode-buttons">
            {/* 낱말카드 = Leitner 복습 (11/14 사용자 요청: '복습 학습 (Leitner)'와 '⭐ 별표 복습' 두 버튼은 구분이 어려웠다).
                누르면 범위를 고른다 — 전체 복습 / 별표만 복습. 별표만 골라 '시작'하는 진입점은 여기 하나뿐이다
                (학습 화면엔 카드별 별표 토글만 있다, 9/3) */}
            {cardsLoaded && cards.length > 0 ? (
              <div className="menu-wrap mode-menu-wrap" ref={studyMenu.ref}>
                <button
                  type="button"
                  className="btn-primary mode-primary"
                  aria-haspopup="menu"
                  aria-expanded={studyMenu.open}
                  onClick={() => studyMenu.setOpen(!studyMenu.open)}
                >
                  {ICON.cards} {t('낱말카드')} {ICON.chevronDown}
                </button>
                {studyMenu.open && (
                  <div className="top-menu" role="menu" ref={studyMenuRef}>
                    {/* 카드 학습 = 채점 없이 넘겨 보기 (11/14 사용자: '순수하게 카드만 보고 싶을 때도 있다') */}
                    <Link role="menuitem" className="menu-2line" to={`/study?deckId=${id}&mode=browse`}>
                      {ICON.cards}
                      <span>{t('카드 학습')}<small>{t('뒤집어 보기만 · 기록 안 남음')}</small></span>
                    </Link>
                    <Link role="menuitem" className="menu-2line" to={`/study?deckId=${id}`}>
                      {ICON.review}
                      <span>{t('전체 복습')}<small>{t('알아요·몰라요로 복습 일정 관리')}</small></span>
                    </Link>
                    {deck !== null && starredCount > 0 ? (
                      <Link role="menuitem" className="menu-2line" to={`/study?deckId=${id}&starredOnly=1`}>
                        {ICON.star}
                        <span>{t('별표만 복습 ({n}장)', { n: starredCount })}<small>{t('★ 표시한 카드만')}</small></span>
                      </Link>
                    ) : (
                      <span role="menuitem" aria-disabled="true" className="menu-disabled menu-2line" title={t('별표한 카드가 없어요')}>
                        {ICON.star}
                        <span>{t('별표만 복습')}<small>{t('별표한 카드가 없어요')}</small></span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <button className="btn-primary mode-primary" disabled title={t('카드를 먼저 추가하세요')}>
                {ICON.cards} {t('낱말카드')}
              </button>
            )}
            {cardsLoaded && cards.length >= 2 ? (
              <Link to={`/quiz/${id}`} className="mode-btn">{ICON.quiz} {t('퀴즈')}</Link>
            ) : (
              <button className="mode-stub" disabled title={t('퀴즈는 카드 2장부터 (오답지가 필요해요)')}>{ICON.quiz} {t('퀴즈')}</button>
            )}
            {cardsLoaded && cards.length >= 1 ? (
              <Link to={`/typing/${id}`} className="mode-btn">{ICON.keyboard} {t('타이핑')}</Link>
            ) : (
              <button className="mode-stub" disabled title={t('카드를 먼저 추가하세요')}>{ICON.keyboard} {t('타이핑')}</button>
            )}
            {cardsLoaded && cards.length >= 1 ? (
              <Link to={`/listening/${id}`} className="mode-btn">{ICON.headphones} {t('듣기')}</Link>
            ) : (
              <button className="mode-stub" disabled title={t('카드를 먼저 추가하세요')}>{ICON.headphones} {t('듣기')}</button>
            )}
            {cardsLoaded && cards.length >= 1 ? (
              <button type="button" className="mode-btn" onClick={() => setSheetOpen(true)} title={t('종이(Word) 또는 온라인으로 푸는 쓰기 시험')}>
                {ICON.sheet} {t('시험지')}
              </button>
            ) : (
              <button className="mode-stub" disabled title={t('카드를 먼저 추가하세요')}>{ICON.sheet} {t('시험지')}</button>
            )}
          </div>
        </div>

        <div className="create-row">
          <input
            aria-label={t('단어')}
            placeholder={t('단어 (예: 会議)')}
            value={front}
            onChange={(e) => setFront(e.target.value)}
          />
          <input
            aria-label={t('읽기')}
            className="reading-input"
            placeholder={t('읽기 (예: かいぎ, 선택)')}
            value={reading}
            onChange={(e) => setReading(e.target.value)}
            maxLength={200}
          />
          <input
            aria-label={t('뜻')}
            placeholder={t('뜻 (예: 회의)')}
            value={back}
            onChange={(e) => setBack(e.target.value)}
            onKeyDown={(e) => isPlainEnter(e) && addCard()}
          />
          <input
            aria-label={t('설명')}
            className="memo-input"
            placeholder={t('설명 (선택)')}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            onKeyDown={(e) => isPlainEnter(e) && addCard()}
            maxLength={500}
          />
          <button className="btn-primary" disabled={adding || !front.trim() || !back.trim()} onClick={addCard}>
            {adding ? t('추가 중...') : t('추가')}
          </button>
        </div>
        <p className="muted" style={{ margin: '-8px 0 18px', fontSize: 12.5 }}>
          {t('여러 장을 한 번에?')} <Link to={`/decks/${id}/import`} className="link">{t('일괄 가져오기 →')}</Link>
        </p>

        {error && <p className="error" role="alert">{error}</p>}

        <section className="learning-summary" aria-labelledby="learning-title" aria-busy={cardsLoading}>
          <div className="learning-head">
            <div className="deck-section-label">
              <h2 id="learning-title">{t('이 덱의 단어')}{cardsLoaded ? ` (${cards.length})` : ''}</h2>
              {cardsLoaded && (masking || visibleCards.length > 0) && (
                <SheetSwitch active={masking} onToggle={() => setMasking(!masking)} />
              )}
            </div>
            {cardsLoaded && cards.length > 0 && (
              <div className="view-tabs" role="group" aria-label={t('보기')}>
                <button type="button" className="view-tab" aria-pressed={!starredView} onClick={() => changeView(false)}>
                  {t('전체 ({n})', { n: cards.length })}
                </button>
                <button type="button" className="view-tab" aria-pressed={starredView} onClick={() => changeView(true)}>
                  <span aria-hidden="true">★</span> {t('별표 ({n})', { n: starredCount })}
                </button>
              </div>
            )}
          </div>
          <p className="learning-rule" hidden={masking}>
            {t('3회 연속 맞히면 알아요, 한 번 틀리면 다시 몰라요. 처음 보는 단어도 몰라요에 포함돼요.')}
          </p>
        </section>

        <div aria-busy={cardsLoading}>
          {cardsLoading && <p className="word-list-message muted" role="status">{t('단어와 학습 상태를 불러오는 중...')}</p>}
          {!cardsLoading && !cardsLoaded && (
            <div className="word-list-message">
              <p className="muted">{t('단어와 학습 상태를 확인하지 못했어요.')}</p>
              <button className="btn-primary btn-sm" onClick={load}>{t('다시 시도')}</button>
            </div>
          )}
          {cardsLoaded && cards.length > 0 && starredView && visibleCards.length === 0 && (
            <p className="muted word-list-message">{t('별표한 단어가 없어요. 단어 옆 ★을 누르면 여기 모여요.')}</p>
          )}
          {cardsLoaded && visibleCards.length > 0 && masking && (
            <MemorySheet key={String(starredView)} cards={cardGroups.flatMap((g) => g.cards.map(({ card }) => card))} />
          )}
          {cardsLoaded && visibleCards.length > 0 && !masking && cardGroups.map((group) => (
            <section key={group.status} className="learning-group" aria-labelledby={`group-${group.status}`}>
              <h3 id={`group-${group.status}`} className={`learning-group-title status-${group.status.toLowerCase()}`}>
                {STATUS_LABEL[group.status]} ({group.count})
              </h3>
              {group.cards.length === 0 ? (
                <p className="muted learning-group-empty">
                  {starredView
                    ? t('별표한 단어 중 ‘{status}’ 상태인 단어는 없어요.', { status: STATUS_LABEL[group.status] })
                    : t('아직 ‘{status}’ 상태인 단어가 없어요.', { status: STATUS_LABEL[group.status] })}
                </p>
              ) : (
                <div className="word-list">
                  {group.cards.map(({ card: c, number }) =>
                    c.id === editingCardId ? (
                      <div key={c.id} className="word-row row-edit">
                        <span className="word-idx">{number}</span>
                        <input aria-label={t('단어')} value={eFront} onChange={(e) => setEFront(e.target.value)} maxLength={255} autoFocus />
                        <input aria-label={t('읽기')} className="reading-input" placeholder={t('읽기 (선택)')} value={eReading} onChange={(e) => setEReading(e.target.value)} maxLength={200} />
                        <input aria-label={t('뜻')} value={eBack} onChange={(e) => setEBack(e.target.value)} maxLength={255} onKeyDown={(e) => isPlainEnter(e) && saveCard()} />
                        <input aria-label={t('설명')} className="memo-input" placeholder={t('설명 (선택 — 뜻 아래 작은 글씨)')} value={eMemo} onChange={(e) => setEMemo(e.target.value)} maxLength={500} onKeyDown={(e) => isPlainEnter(e) && saveCard()} />
                        <div className="row-actions">
                          <button className="btn-primary btn-sm" disabled={saving || !eFront.trim() || !eBack.trim()} onClick={saveCard}>{t('저장')}</button>
                          <button className="btn-ghost-link" disabled={saving} onClick={() => setEditingCardId(null)}>{t('취소')}</button>
                        </div>
                      </div>
                    ) : (
                      <div key={c.id} className={`word-row owned-card-row${starredView && !c.starred ? ' star-cleared' : ''}`}>   {/* owned-card-row: 모바일 2줄 배치는 덱 상세 일반 행에만 (전역 .word-row 무변경) */}
                        <span className="word-idx">{number}</span>
                        <span className="word-front"><SpeakWord text={c.reading || c.front} word={c.front}><Ruby front={c.front} reading={c.reading} /></SpeakWord></span>
                        <span className="word-back">
                          {c.back}
                          {c.memo && <span className="word-memo">{c.memo}</span>}
                        </span>
                        <div className="row-actions">
                          <button className="edit-btn" title={t('카드 수정')} aria-label={t('{word} 수정', { word: c.front })} onClick={() => startCardEdit(c)}>
                            {t('수정')}
                          </button>
                          <button className={`star-btn ${c.starred ? 'on' : ''}`} title={c.starred ? t('별표 해제') : t('별표')} aria-pressed={c.starred} onClick={() => toggleStar(c.id)}>
                            ★
                          </button>
                          <button className="del-btn" title={t('카드 삭제')} aria-label={t('{word} 삭제', { word: c.front })} onClick={() => removeCard(c.id, c.front)}>
                            {ICON.trash}
                          </button>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}
            </section>
          ))}
          {cardsLoaded && cards.length === 0 && (
            <p className="muted word-list-message">
              {t('아직 카드가 없어요 — 위에서 첫 단어를 추가하면 학습을 시작할 수 있어요.')}
            </p>
          )}
        </div>
      </main>
      {sheetOpen && deck && (
        <TestSheetDialog deckId={id!} deckTitle={deck.title} cards={cards} onClose={() => setSheetOpen(false)} />
      )}
    </>
  )
}
