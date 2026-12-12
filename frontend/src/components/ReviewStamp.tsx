import { useState } from 'react'
import { Link } from 'react-router-dom'
import { t } from '../i18n'
import { playFeedback } from '../lib/feedback'

const places = ['富士山', '日本橋', '江ノ島', '京都']

function Landmark({ index }: { index: number }) {
  switch (index) {
    case 0:
      return <>
        <circle cx="141" cy="79" r="12" fill="currentColor" />
        <path d="M22 117 53 108 75 91 92 67H108L128 94 147 109 176 120 M26 76H69 M26 83H61 M29 90H50" />
        <path fill="currentColor" d="M25 123 81 86 77 100 93 85 91 95 104 81 116 95 113 86 132 100 129 93 150 109 178 124Z" />
      </>
    case 1:
      return <>
        <path d="M28 103 Q100 25 172 103 M26 108 Q98 33 174 108 M43 113H130 M53 120H145" />
        <path d="M29 113 Q100 51 171 113" strokeWidth="6" />
        {Array.from({ length: 11 }, (_, i) => {
          const x = i * 13 - 65
          const y = 81 + x * x / 160
          return <path key={i} d={`M${100 + x} ${y}v-20`} />
        })}
      </>
    case 2:
      return <>
        <path d="M84 83H116L100 63Z M89 84H111L112 95H87Z M86 101H114L118 117H82Z" fill="currentColor" />
        <path d="m39 69 33 9m-33 3 33 1m-33 8 33-4m89-17-33 9m33 3-33 1m33 8-33-4" />
        {[110, 117].map(y => <path key={y} d={`M30 ${y}` + 'q10 15 20 0'.repeat(7)} />)}
      </>
    default:
      return <>
        <path fill="currentColor" d="M66 89 64 61 86 74 Q99 70 113 74 L135 61 133 89 C151 140 48 140 66 89Z" />
        <path d="m67 96-24-6m24 12H43m24 6-24 6m90-18 24-6m-24 12h24m-24 6 24 6" />
        <path stroke="#fcf6e7" d="M79 98q6-10 12 0m18 0q6-10 12 0m-25 5 4 3 4-3" />
      </>
  }
}

// 학습이 기록된 날짜별로 같은 도장을 사용한다. 별도 저장이나 중복 집계는 없다.
function Seal({ date }: { date: string }) {
  const index = Number(date.slice(-2)) % places.length
  const label = date.slice(5).replace('-', '. ')
  return (
    <svg className={`review-seal print-${index}`} viewBox="0 0 200 200" role="img" aria-label={date}>
      <g stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3">
        <circle cx="100" cy="100" r="91" strokeWidth="4" />
        <circle cx="100" cy="100" r="85" strokeWidth="1.5" />
        <circle cx="100" cy="100" r="79" strokeDasharray=".6 5.5" strokeWidth="1.6" />
        <Landmark index={index} />
        <path strokeWidth="1.8" d="M43 131H157" />
      </g>
      <g fill="currentColor" textAnchor="middle" fontWeight="bold">
        <text x="100" y="55" fontSize="18" letterSpacing="3" lang="ja">{places[index]}</text>
        <text x="100" y="152" fontSize="19">{label}</text>
        <text x="100" y="166" fontSize="10">VocaMaster</text>
      </g>
    </svg>
  )
}

export function StampBook({ days }: { days: { date: string; studyCount: number }[] }) {
  const recent = days.filter(day => day.studyCount > 0).slice(-4)
  return (
    <section className="stamp-book">
      <div><h2>{t('복습 도장첩')}</h2><p>{t('최근 28일 활동')}</p></div>
      <div className="stamp-dates">
        {recent.map(day => <Seal key={day.date} date={day.date} />)}
        {Array.from({ length: 4 - recent.length }, (_, i) => <span key={i} aria-hidden="true" />)}
      </div>
    </section>
  )
}

export function ReviewStamp() {
  const [stamped, setStamped] = useState(false)
  const [today] = useState(() => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }))
  return (
    <div className="stamp-receipt">
      {stamped
        ? <Link to="/stats"><Seal date={today} />{t('복습 도장첩')} →</Link>
        : <button type="button" onClick={() => { setStamped(true); playFeedback('stamp') }}>
            {t('오늘의 도장 찍기')}
          </button>}
    </div>
  )
}
