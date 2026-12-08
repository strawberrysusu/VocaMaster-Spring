import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { isTtsSupported, speak } from '../lib/tts'
import { t } from '../i18n'
import { ICON } from './icons'

// 🔊 발음 듣기 — 진짜 <button>. 버튼 안에 중첩하면 HTML 규칙 위반 + Enter/Space가 부모로 전파되므로
// 호출자는 반드시 '형제'로 배치한다 (Study 카드는 카드 아래 액션 바에 형제로 놓는다)
export default function SpeakButton({
  text,
  size = 'sm',
  className = '',
  label,
}: {
  text: string
  size?: 'sm' | 'lg'
  className?: string
  label?: string // 주면 아이콘 옆에 글자가 붙는다 (학습 화면의 큰 '발음 듣기' 버튼용)
}) {
  if (!isTtsSupported()) return null
  function onClick(e: MouseEvent<HTMLButtonElement>) {
    e.stopPropagation()
    speak(text)
  }
  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    e.stopPropagation() // Enter/Space가 부모(카드 뒤집기 등)로 번지지 않게 — 실행은 button 기본 동작이 onClick으로
  }
  return (
    <button
      type="button"
      className={`speak-btn ${size} ${className}`}
      aria-label={t('{word} 발음 듣기', { word: text })}
      title={t('발음 듣기')}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      {ICON.speaker}
      {label && <span className="speak-btn-label">{label}</span>}
    </button>
  )
}

// 단어 글자를 눌러 발음 듣기 (ADR-070, 12/8 사용자 요청) — 덱 화면 단어 목록용.
// 누르는 범위는 단어 글자와 바로 옆 🔊 아이콘뿐이다(둘레 여백 없음 — 옆 칸을 잘못 누르지 않게).
// 음성을 못 쓰는 브라우저에서는 단어 글자만 그대로 보인다
export function SpeakWord({ text, word, children }: { text: string; word: string; children: ReactNode }) {
  if (!isTtsSupported()) return <>{children}</>
  function onClick(e: MouseEvent<HTMLButtonElement>) {
    e.stopPropagation()
    speak(text)
  }
  return (
    <button type="button" className="speak-word" aria-label={t('{word} 발음 듣기', { word })} title={t('발음 듣기')} onClick={onClick}>
      {children}
      <span className="speak-word-icon" aria-hidden="true">{ICON.speaker}</span>
    </button>
  )
}
