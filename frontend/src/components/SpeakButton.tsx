import { useId, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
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

// label은 일반 텍스트처럼 선택되고, 클릭하면 연결된 버튼을 실행한다 (ADR-070).
export function SpeakWord({ text, word, children }: { text: string; word: string; children: ReactNode }) {
  const buttonId = useId()
  const previousSelection = useRef<Range | null>(null)
  if (!isTtsSupported()) return <>{children}</>

  function onPointerDown(e: PointerEvent<HTMLLabelElement>) {
    const selection = window.getSelection()
    previousSelection.current = e.pointerType === 'mouse' && selection && !selection.isCollapsed
      ? selection.getRangeAt(0).cloneRange()
      : null
  }

  function onLabelClick(e: MouseEvent<HTMLLabelElement>) {
    const previous = previousSelection.current
    previousSelection.current = null
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed || !selection.containsNode(e.currentTarget, true)) return

    // WebKit은 드래그로 선택한 뒤에도 label의 클릭을 버튼에 전달한다.
    // 이미 선택된 글자를 한 번 더 클릭하면 기존 선택이 click이 끝날 때까지 남을 수 있다.
    const current = selection.getRangeAt(0)
    const sameSelection = previous
      && current.compareBoundaryPoints(Range.START_TO_START, previous) === 0
      && current.compareBoundaryPoints(Range.END_TO_END, previous) === 0
    if (!sameSelection || e.detail > 1) e.preventDefault()
  }
  return (
    <>
      <label
        htmlFor={buttonId} className="speak-word" title={t('발음 듣기')}
        onPointerDown={onPointerDown}
        onClick={onLabelClick}
      >{children}</label>
      <button
        id={buttonId} type="button" className="speak-word-icon"
        aria-label={t('{word} 발음 듣기', { word })} title={t('발음 듣기')}
        onClick={() => speak(text)}
      >{ICON.speaker}</button>
    </>
  )
}
