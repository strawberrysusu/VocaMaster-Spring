// 사용자 설정 — 브라우저 저장(localStorage). 서버 저장은 "기기 간 동기화"가 필요해질 때 (백로그).
// 목업의 스위치(deckColumns·quizAutoAdvance·showReading)를 실물로 만든 것 (2026-08-23).
// 테마색 고르기(accent)는 뺐다 — 색은 DESIGN.md '잉크와 민트' 하나 (ADR-068, 12/8 사용자 결정)

export interface Settings {
  deckColumns: 2 | 3 | 4
  quizAutoAdvance: boolean
  quizChoices: 4 | 5 | 6         // 퀴즈 선택지 수 (한국 시험 스타일 5지, 최대 6지)
  voices: Partial<Record<'en' | 'ja' | 'ko', string>>   // 언어별 선호 음성 이름 (없으면 tts.ts 우선순위 규칙)
  autoSpeak: boolean             // 복습에서 카드를 뒤집으면 발음 자동 재생 (9/17, 복습 화면의 🔊 스위치와 같은 값)
}

const KEY = 'vm.settings'

const DEFAULTS: Settings = { deckColumns: 3, quizAutoAdvance: false, quizChoices: 4, voices: {}, autoSpeak: true }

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

// CSS 변수로 적용 — 덱 열 수. 예전 브라우저에 남은 accent 값은 읽기만 하고 쓰지 않는다(ADR-068)
export function applySettings(s: Settings = loadSettings()): void {
  const root = document.documentElement
  root.style.setProperty('--deck-cols', String(s.deckColumns))
}

export function voicePreference(lang: string): string | undefined {
  const base = lang.slice(0, 2) as 'en' | 'ja' | 'ko'
  return loadSettings().voices[base]
}
