// 사용자 설정 — 브라우저 저장(localStorage). 서버 저장은 "기기 간 동기화"가 필요해질 때 (백로그).
// 목업의 스위치(accent·deckColumns·quizAutoAdvance·showReading)를 실물로 만든 것 (2026-08-23).
import { t } from '../i18n'

export type AccentKey = 'ink' | 'teal' | 'navy' | 'purple'

// 기본은 DESIGN.md의 잉크(ADR-068). 예전 기본 '인디고'를 저장해 둔 사람도 아래 ?? ACCENTS.ink로 잉크가 된다.
// 나머지 셋을 남길지는 DESIGN.md에 결정 전(unresolved)으로 적혀 있다
export const ACCENTS: Record<AccentKey, { label: string; a: string; soft: string }> = {
  ink: { label: t('잉크'), a: 'var(--color-ink)', soft: 'var(--color-surface-tint)' },
  teal: { label: t('틸'), a: '#2f8f83', soft: '#e6f3f1' },
  navy: { label: t('네이비'), a: '#2b4a8a', soft: '#e8edf6' },
  purple: { label: t('퍼플'), a: '#6b46a8', soft: '#efe9f7' },
}

export interface Settings {
  accent: AccentKey
  deckColumns: 2 | 3 | 4
  quizAutoAdvance: boolean
  quizChoices: 4 | 5 | 6         // 퀴즈 선택지 수 (한국 시험 스타일 5지, 최대 6지)
  voices: Partial<Record<'en' | 'ja' | 'ko', string>>   // 언어별 선호 음성 이름 (없으면 tts.ts 우선순위 규칙)
  autoSpeak: boolean             // 복습에서 카드를 뒤집으면 발음 자동 재생 (9/17, 복습 화면의 🔊 스위치와 같은 값)
}

const KEY = 'vm.settings'

const DEFAULTS: Settings = { accent: 'ink', deckColumns: 3, quizAutoAdvance: false, quizChoices: 4, voices: {}, autoSpeak: true }

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : { ...DEFAULTS }
  } catch {
    return { ...DEFAULTS }
  }
}

export function saveSettings(next: Settings): void {
  localStorage.setItem(KEY, JSON.stringify(next))
  applySettings(next)
}

// CSS 변수로 적용 — 디자인 토큰이 --a 하나로 모여 있어 색 교체가 변수 2개로 끝난다
export function applySettings(s: Settings = loadSettings()): void {
  const root = document.documentElement
  const accent = ACCENTS[s.accent] ?? ACCENTS.ink
  root.style.setProperty('--a', accent.a)
  root.style.setProperty('--a-soft', accent.soft)
  root.style.setProperty('--deck-cols', String(s.deckColumns))
}

export function voicePreference(lang: string): string | undefined {
  const base = lang.slice(0, 2) as 'en' | 'ja' | 'ko'
  return loadSettings().voices[base]
}
