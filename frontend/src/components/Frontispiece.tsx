import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import type { CardDto } from '../api/cards'
import { t } from '../i18n'
import spring from '../assets/seasons/spring.webp'
import summer from '../assets/seasons/summer.webp'
import autumn from '../assets/seasons/autumn.webp'
import winter from '../assets/seasons/winter.webp'

const prints = [
  { src: spring, label: '春', place: '京都' },
  { src: summer, label: '夏', place: '湘南' },
  { src: autumn, label: '秋', place: '紅葉' },
  { src: winter, label: '冬', place: '雪夜' },
]

type Word = Pick<CardDto, 'front' | 'back' | 'reading'>
type Props = { due: number; minutes: number; deck?: { id: number; title: string }; onboarding?: boolean }

export function Frontispiece({ due, minutes, deck, onboarding }: Props) {
  const [season, setSeason] = useState(() => Math.floor(((new Date().getMonth() + 10) % 12) / 3))
  const print = prints[season]
  const [word, setWord] = useState<Word>()
  const [open, setOpen] = useState(false)
  const deckId = due ? undefined : deck?.id
  useEffect(() => {
    if (!due && !deckId) return
    let active = true
    // 복습할 카드가 없으면 최근 덱의 첫 장을 읽는다. 실패해도 학습 버튼은 계속 쓸 수 있다.
    const request = due
      ? api<Word[]>('/reviews/due/first')
      : api<{ content: Word[] }>(`/decks/${deckId}/cards?size=1&page=0`).then(r => r.content)
    request.then(cards => { if (active) setWord(cards[0]) }).catch(() => {})
    return () => { active = false }
  }, [due, deckId])

  const path = due ? '/study' : deckId ? `/study?deckId=${deckId}` : '/decks'
  const action = due ? t('오늘 복습 시작') : deckId ? t('학습하기') : onboarding ? t('첫 덱 만들기') : t('내 덱 보기')
  const length = word?.front.length ?? 0

  return (
    <section className="frontispiece">
      <div className="landscape">
        <img src={print.src} alt="" fetchPriority="high" />
        <button type="button" className="turn-print" onClick={() => setSeason((season + 1) % prints.length)}
          aria-label={t('다음 그림')} title={t('다음 그림')}>
          <span lang="ja">{print.label}　{print.place}</span><span aria-hidden="true">→</span>
        </button>
      </div>
      <div className="folio">
        <div className="folio-caption">
          <b>{due ? t('오늘의 복습') : deck?.title ?? 'VocaMaster'}</b>
          {due > 0 && <span>{t('카드 {n}장', { n: due })} · {t('약 {n}분 예상', { n: minutes })}</span>}
        </div>
        {word ? (
          <div className="entry">
            <h2 className={length > 13 ? 'phrase' : length > 4 ? 'long' : ''} title={word.front}>{word.front}</h2>
            {open && <div className="gloss" aria-live="polite">
              {word.reading && <span>{word.reading}</span>} {word.back}
            </div>}
          </div>
        ) : (
          <h2 className="folio-heading">{onboarding ? t('첫 단어장을 만들어볼까요?') :
            due ? t('복습 시간이 된 카드가 기다리고 있어요.') : t('지금은 복습할 카드가 없어요.')}</h2>
        )}
        <div className="folio-actions">
          <Link to={path} className="cta">{action}<span aria-hidden="true">→</span></Link>
          {word && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? t('뜻 가리기') : t('뜻 보기')}
          </button>}
        </div>
      </div>
    </section>
  )
}
