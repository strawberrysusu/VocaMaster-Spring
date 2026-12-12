// 덱 번호가 같으면 폴더·정렬이 달라도 같은 표지. 썸네일을 별도로 받지 않는다.
const prints = [
  // 산
  <g key="ridge">
    <circle cx="57" cy="46" r="10" fill="#ff9567" />
    <path d="M12 78 33 63 44 48H48L62 65 80 76 M31 64 42 57 39 64 47 58 53 63 52 58 64 68 M14 85H74 M29 90H67 M18 47H34 M24 42H38" />
  </g>,
  // 물결
  <g key="wave">
    <circle cx="47" cy="50" r="13" fill="currentColor" />
    {[0, 1, 2, 3].map((i) => <path key={i} transform={`translate(0 ${i * 6})`} d="M11 70Q20 61 29 70T47 70 65 70 83 70" />)}
  </g>,
  // 부채
  <g key="fan">
    <path d="M47 84 16 51Q47 22 78 51Z M26 62Q47 43 68 62 M47 94V39 M47 84 32 42 M47 84 62 42" />
    <circle cx="47" cy="84" r="3" fill="currentColor" />
  </g>,
  // 꽃
  <g key="bloom">
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <path key={i} d="M47 66Q30 46 47 37Q64 46 47 66Z" transform={`rotate(${i * 60} 47 66)`} />
    ))}
    <circle cx="47" cy="66" r="4" fill="currentColor" />
  </g>,
]

export function DeckCover({ id }: { id: number }) {
  const print = id % prints.length
  return (
    <span className="deck-cover" data-print={print} aria-hidden="true">
      <svg viewBox="0 0 86 120" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
        <path d="M18 18H75M18 22H75M18 103H75" strokeWidth=".9" />
        {prints[print]}
      </svg>
    </span>
  )
}
