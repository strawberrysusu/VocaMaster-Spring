// 브라우저 내장 TTS (ADR-017 개정, 2026-08-23): 서버·Redis·외부 API 없음 — "기기 의존" 음성.
// Chrome은 "Google US English"(구글 네트워크 음성), Edge는 "Microsoft … Online (Natural)"(Azure 신경망)을 내장 —
// 비용 0·약관 문제 0. 단 기기마다 목소리가 다르고 동일 음성은 보장 안 됨. 공개 서비스로 커지면 speak() 한 곳만 공식 API로 교체.

import { voicePreference } from './settings'
import { detectLang, speechText } from './detectLang'

const VOICE_PRIORITY = ['Google', 'Natural', 'Microsoft'] // 이름에 포함되면 우선 (앞일수록 우선) — 설정에서 고른 음성이 최우선

let voicesCache: SpeechSynthesisVoice[] = []

function loadVoices(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === 'undefined') return []
  const v = speechSynthesis.getVoices()
  if (v.length) voicesCache = v
  return voicesCache
}

if (typeof speechSynthesis !== 'undefined') {
  loadVoices()
  speechSynthesis.onvoiceschanged = loadVoices // Chrome은 목록을 비동기로 채움
}

export function isTtsSupported(): boolean {
  return typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'
}

// 언어 코드 정확 매칭 — startsWith('ko')는 콘칸어(kok-IN)까지 잡는다 (8/31 폰 Chrome 실측:
// 한국어 목록에 '코카니어 인도'가 떴음). 'ko' 그 자체이거나 'ko-'로 이어질 때만 같은 언어.
// 일부 안드로이드는 ko_KR 언더스코어 표기라 '-'로 정규화 후 비교.
function langMatches(voiceLang: string, base: string): boolean {
  const l = voiceLang.toLowerCase().replace('_', '-')
  return l === base || l.startsWith(base + '-')
}

// 설정 화면용 — 언어별 사용 가능한 음성 목록
export function voicesFor(lang: string): SpeechSynthesisVoice[] {
  const base = lang.slice(0, 2)
  return loadVoices().filter((v) => langMatches(v.lang, base))
}

function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const base = lang.slice(0, 2)
  const candidates = loadVoices().filter((v) => langMatches(v.lang, base))
  const preferred = voicePreference(lang)                       // 설정에서 고른 음성이 있으면 그것부터
  if (preferred) {
    const hit = candidates.find((v) => v.name === preferred)
    if (hit) return hit
  }
  for (const key of VOICE_PRIORITY) {
    const hit = candidates.find((v) => v.name.includes(key))
    if (hit) return hit
  }
  return candidates[0]
}

// 카드를 넘기거나 화면을 떠날 때 — 이전 단어를 끝까지 읽는 '늦은 재생'을 끊는다
export function stopSpeaking(): void {
  if (isTtsSupported()) speechSynthesis.cancel()
}

// 괄호 속 메모(한글 발음·발음 기호)는 읽지 않는다 — 언어도 뺀 글자로 고른다 (ADR-069)
export function speak(rawText: string, langOverride?: string): void {
  if (!isTtsSupported() || !rawText.trim()) return
  const text = speechText(rawText)
  const lang = langOverride ?? detectLang(text)
  speechSynthesis.cancel() // 연타 시 겹침 방지
  const u = new SpeechSynthesisUtterance(text)
  u.lang = lang
  const voice = pickVoice(lang)
  if (voice) u.voice = voice
  u.rate = 0.95
  speechSynthesis.speak(u)
}

// 듣기 받아쓰기용 (백로그 ⑭): 같은 텍스트를 N회, 간격을 두고 재생.
// speak()의 cancel 방식은 연속 재생을 끊으므로 onend 체인으로 잇는다 (⑬에서 예고한 방식).
// 반환: 중단 함수 — 문제를 넘기거나 화면을 떠날 때 호출해 "늦은 재생"을 막는다
export function speakTimes(
  rawText: string,
  opts: { times: number; gapMs: number; rate?: number },
  onAllDone?: () => void,
): () => void {
  const { times, gapMs, rate = 0.92 } = opts
  if (!isTtsSupported() || !rawText.trim() || times < 1) return () => {}
  const text = speechText(rawText) // speak()와 같이 괄호 속은 읽지 않는다 (ADR-069)
  let cancelled = false
  let timer: ReturnType<typeof setTimeout> | null = null
  const lang = detectLang(text)
  const voice = pickVoice(lang)

  const playOnce = (remain: number) => {
    if (cancelled) return
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang
    if (voice) u.voice = voice
    u.rate = rate
    u.onend = () => {
      if (cancelled) return
      if (remain > 1) timer = setTimeout(() => playOnce(remain - 1), gapMs)
      else onAllDone?.()
    }
    speechSynthesis.speak(u)
  }

  speechSynthesis.cancel()
  playOnce(times)
  return () => {
    cancelled = true
    if (timer) clearTimeout(timer)
    speechSynthesis.cancel()
  }
}
