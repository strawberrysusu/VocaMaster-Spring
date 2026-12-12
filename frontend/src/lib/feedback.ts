import { loadSettings } from './settings'

type Cue = 'know' | 'again' | 'correct' | 'incorrect' | 'stamp'
type Note = [hz: number, delay: number, duration: number, level: number]

// 자기평가의 '몰라요'는 오답과 구분해 부드러운 한 음으로 둔다.
const NOTES: Record<Cue, Note[]> = {
  know: [[659.25, 0, .16, .76], [987.77, .067, .25, .64]],
  again: [[392, 0, .18, .72]],
  correct: [[783.99, 0, .15, .76], [1046.5, .07, .26, .68]],
  incorrect: [[440, 0, .13, .60], [349.23, .057, .15, .47]],
  stamp: [[155, 0, .1, .86], [231, .024, .072, .44]],
}

let context: AudioContext | undefined
const sounds = new Map<string, AudioBuffer>()

function makeSound(ctx: AudioContext, cue: Cue, wood: boolean): AudioBuffer {
  const rate = ctx.sampleRate
  const notes = NOTES[cue]
  const seconds = Math.max(...notes.map(([, delay, duration]) => delay + duration))
  const buffer = ctx.createBuffer(1, Math.ceil(rate * seconds), rate)
  const samples = buffer.getChannelData(0)
  for (const [hz, delay, duration, level] of notes) {
    const offset = Math.floor(delay * rate)
    const attack = wood || cue === 'stamp' ? .0016 : .005
    const speed = wood ? 8 : 5
    for (let i = 0; i < duration * rate; i++) {
      const t = i / rate
      const phase = 2 * Math.PI * t * hz * (wood ? .75 : 1)
      const envelope = Math.min(1, t / attack) * Math.exp(-speed * t / duration) * Math.min(1, (duration - t) / .014)
      const harmonic = wood ? 2.72 : 2.004
      samples[offset + i] += level * envelope * (
        .75 * Math.sin(phase)
        + .17 * Math.sin(harmonic * phase) * Math.exp(-32 * t)
        + .08 * Math.sin(3.02 * phase) * Math.exp(-54 * t)
      )
    }
  }
  return buffer
}

function getContext(): AudioContext | undefined {
  if (typeof AudioContext === 'undefined') return
  try {
    const ctx = context ??= new AudioContext({ latencyHint: 'interactive' })
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    return ctx
  } catch { return undefined }
}

/** 응답을 기다려 채점하는 화면은 최초 사용자 입력 시점에 장치를 열어 둔다. */
export function primeFeedback(): void {
  const { feedbackTone, feedbackVolume } = loadSettings()
  if (feedbackTone !== 'off' && feedbackVolume) getContext()
}

/** 발음(TTS)과 분리하고 효과음 실패는 답안 처리를 막지 않는다. */
export function playFeedback(cue: Cue): void {
  const { feedbackTone, feedbackVolume } = loadSettings()
  if (!feedbackVolume || feedbackTone === 'off') return
  const ctx = getContext()
  if (!ctx) return
  try {
    const key = feedbackTone + cue
    const buffer = sounds.get(key) ?? makeSound(ctx, cue, feedbackTone === 'wood')
    sounds.set(key, buffer)
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = buffer
    gain.gain.value = .35 * feedbackVolume / 100
    source.connect(gain).connect(ctx.destination)
    source.onended = () => { source.disconnect(); gain.disconnect() }
    source.start()
  } catch { /* 음향 장치가 없거나 브라우저에서 재생을 제한하면 조용히 진행한다. */ }
}
