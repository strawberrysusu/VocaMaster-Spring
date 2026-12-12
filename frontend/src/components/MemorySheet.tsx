import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { t } from '../i18n'
import { SpeakWord } from './SpeakButton'

interface SheetCard {
  id: number
  front: string
  reading?: string | null
  back: string
}

type Column = 'reading' | 'back'
const PAGE_SIZE = 6

export function SheetSwitch({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="sheet-switch" aria-pressed={active} onClick={onToggle}>
      {t('가림판')}
    </button>
  )
}

/** 학습 기록을 바꾸지 않는 임시 연습지. 별표 필터·덱·쪽이 바뀌면 가린 답도 초기화한다. */
export function MemorySheet({ cards }: { cards: SheetCard[] }) {
  const [page, setPage] = useState(0)
  const [column, setColumn] = useState<Column>('back')
  const total = Math.ceil(cards.length / PAGE_SIZE)
  const index = Math.min(page, total - 1)
  const slice = cards.slice(index * PAGE_SIZE, (index + 1) * PAGE_SIZE)
  const reading = slice.some((c) => c.reading?.trim())
  const field = reading ? column : 'back'
  return (
    <section className="memory-sheet" aria-label={t('가림판 단어장')}>
      <div className="memory-heading">
        <h3>{t('가림판 단어장')}</h3>
        {reading && (
          <div role="group" aria-label={t('가릴 항목')}>
            <button type="button" aria-pressed={field === 'reading'} onClick={() => setColumn('reading')}>{t('읽기')}</button>
            <button type="button" aria-pressed={field === 'back'} onClick={() => setColumn('back')}>{t('뜻')}</button>
          </div>
        )}
      </div>
      <p className="memory-hint">{t('가려진 칸을 누르거나 손잡이를 아래로 끌어 보세요.')}</p>
      <SheetPage key={field + slice.map((c) => c.id).join(',')} cards={slice} column={field} reading={reading} />
      {total > 1 && (
        <div className="memory-pager">
          <button type="button" disabled={index === 0} onClick={() => setPage(index - 1)}>{t('← 이전')}</button>
          <span aria-live="polite">{index + 1} / {total}</span>
          <button type="button" disabled={index === total - 1} onClick={() => setPage(index + 1)}>{t('다음 →')}</button>
        </div>
      )}
    </section>
  )
}

function SheetPage({ cards, column, reading }: { cards: SheetCard[]; column: Column; reading: boolean }) {
  const [edge, setEdge] = useState(0)
  const [shown, setShown] = useState(() => cards.map(() => false))
  const grid = useRef<HTMLDivElement>(null)
  const rows = cards.length
  const fieldNumber = column === 'reading' || !reading ? 2 : 3

  function slide(n: number) {
    setEdge(Math.max(0, Math.min(rows, n)))
    setShown(cards.map((_, i) => i < n))
  }

  // 줄마다 길이가 다를 수 있어 실제 행의 중점을 기준으로 움직인다.
  function drag(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId) || !grid.current) return
    const cells = grid.current.querySelectorAll('.memory-word')
    let n = 0
    for (const cell of cells) {
      const rect = cell.getBoundingClientRect()
      if (event.clientY <= rect.top + rect.height / 2) break
      n++
    }
    if (n !== edge) slide(n)
  }

  function moveByKey(event: KeyboardEvent<HTMLDivElement>) {
    const targets: Record<string, number> = {
      ArrowUp: edge - 1, ArrowDown: edge + 1, ArrowLeft: edge - 1, ArrowRight: edge + 1,
      Home: 0, End: rows,
    }
    if (!Object.hasOwn(targets, event.key)) return
    event.preventDefault()
    slide(targets[event.key])
  }

  function peek(i: number) {
    setShown((prev) => prev.map((v, j) => i === j ? !v : v))
  }

  function cell(c: SheetCard, i: number, key: Column) {
    const answer = c[key]?.trim()
    if (column !== key || !answer) return <span className="memory-cell">{answer || '—'}</span>
    const sealed = !shown[i]
    const label = key === 'reading' ? t('읽기') : t('뜻')
    return (
      <button type="button" className={`memory-cell${sealed ? ' sealed' : ''}`}
        aria-expanded={!sealed} aria-label={`${c.front} · ${label}${sealed ? '' : ' · ' + answer}`} onClick={() => peek(i)}>
        {/* 높이를 보존해야 공개한 뒤에도 다음 칸과 손잡이가 움직이지 않는다. */}
        <span aria-hidden={sealed}>{answer}</span>
      </button>
    )
  }

  const canReveal = (n: number) => !!cards[n][column]?.trim()
  const hidden = cards.map((_, i) => i).filter((i) => canReveal(i) && !shown[i])
  const total = cards.filter((_, i) => canReveal(i)).length
  return (
    <>
      <div className={`memory-grid${reading ? '' : ' two-fields'}`} ref={grid}>
        <span className="memory-label">{t('단어')}</span>
        {reading && <span className="memory-label">{t('읽기')}</span>}
        <span className="memory-label">{t('뜻')}</span>
        {cards.map((card, i) => (
          <div key={card.id} className="memory-row">
            <span className="memory-word">
              <span><SpeakWord word={card.front} text={card.reading || card.front}>{card.front}</SpeakWord></span>
            </span>
            {reading && cell(card, i, 'reading')}
            {cell(card, i, 'back')}
          </div>
        ))}
        <div className="memory-handle" role="slider" tabIndex={0}
          style={{ gridColumn: `${fieldNumber} / span 1`, gridRow: `${Math.min(edge + 2, rows + 1)} / span 1`, top: edge === rows ? '100%' : '0%' }}
          aria-label={t('공개할 줄 수')} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={rows} aria-valuenow={edge}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={drag} onKeyDown={moveByKey}
        />
      </div>
      <div className="memory-foot">
        <button type="button" onClick={() => slide(0)} disabled={!edge && hidden.length === total}>{t('다 가리기')}</button>
        <span aria-live="polite">{t('{n} / {total} 공개', { n: total - hidden.length, total })}</span>
        <button type="button" disabled={!hidden.length}
          onClick={() => { peek(hidden[0]); setEdge(hidden[1] ?? rows) }}>{t('한 줄씩')}</button>
      </div>
    </>
  )
}
