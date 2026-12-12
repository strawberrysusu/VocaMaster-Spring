// 사용자 설정 — 브라우저 저장(localStorage). 서버 저장은 "기기 간 동기화"가 필요해질 때 (백로그).
// 목업의 스위치(deckColumns·quizAutoAdvance·showReading)를 실물로 만든 것 (2026-08-23).
// 테마색 고르기(accent)는 뺐다 — 공통 색은 DESIGN.md를 따른다 (ADR-068, 12/8 사용자 결정)

export interface Settings {
  deckColumns: 2 | 3 | 4
  quizAutoAdvance: boolean
  quizChoices: 4 | 5 | 6         // 퀴즈 선택지 수 (한국 시험 스타일 5지, 최대 6지)
  voices: Partial<Record<'en' | 'ja' | 'ko', string>>   // 언어별 선호 음성 이름 (없으면 tts.ts 우선순위 규칙)
  autoSpeak: boolean             // 복습에서 카드를 뒤집으면 발음 자동 재생 (9/17, 복습 화면의 🔊 스위치와 같은 값)
  paper: 'canary' | 'plain' | 'forest' | 'dark'
  flipSpeed: 'fast' | 'normal' | 'slow' | 'off'
  feedbackTone: 'bell' | 'wood' | 'off'
  feedbackVolume: number
  answerEffects: boolean
}

const KEY = 'vm.settings'

const DEFAULTS: Settings = {
  deckColumns: 3, quizAutoAdvance: false, quizChoices: 4, voices: {}, autoSpeak: true,
  paper: 'canary', flipSpeed: 'normal', feedbackTone: 'bell', feedbackVolume: 40, answerEffects: true,
}

const FLIP_MS = { fast: 120, normal: 180, slow: 320, off: 0 }
let temporary: Settings | null = null

export function loadSettings(): Settings {
  if (temporary) return { ...temporary }
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...DEFAULTS }
    // 언어 등 다른 화면이 함께 쓰는 값도 보존한다. 잘못 저장된 음량은 기본값으로 복원한다.
    const s: Settings = { ...DEFAULTS, ...JSON.parse(raw) }
    if (!['canary', 'plain', 'forest', 'dark'].includes(s.paper)) s.paper = DEFAULTS.paper
    if (typeof s.flipSpeed !== 'string' || !Object.hasOwn(FLIP_MS, s.flipSpeed)) s.flipSpeed = DEFAULTS.flipSpeed
    if (typeof s.answerEffects !== 'boolean') s.answerEffects = DEFAULTS.answerEffects
    if (!['bell', 'wood', 'off'].includes(s.feedbackTone)) s.feedbackTone = DEFAULTS.feedbackTone
    if (!Number.isFinite(s.feedbackVolume) || s.feedbackVolume < 0 || s.feedbackVolume > 100) {
      s.feedbackVolume = DEFAULTS.feedbackVolume
    }
    return s
  } catch {
    return { ...DEFAULTS }
  }
}

export function saveSettings(next: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
    temporary = null
  } catch {
    // 저장소가 막혀도 이 탭에서 효과음을 끄거나 배경을 바꿀 수 있게 한다.
    temporary = next
  }
  applySettings(next)
}

// CSS 변수로 적용 — 덱 열 수. 예전 브라우저에 남은 accent 값은 읽기만 하고 쓰지 않는다(ADR-068)
export function applySettings(s: Settings = loadSettings()): void {
  const root = document.documentElement
  root.style.setProperty('--deck-cols', String(s.deckColumns))
  root.dataset.studyPaper = s.paper
  root.dataset.effects = s.answerEffects ? 'on' : 'off'
  root.style.setProperty('--study-flip', `${FLIP_MS[s.flipSpeed]}ms`)
}

export function voicePreference(lang: string): string | undefined {
  const base = lang.slice(0, 2) as 'en' | 'ja' | 'ko'
  return loadSettings().voices[base]
}
