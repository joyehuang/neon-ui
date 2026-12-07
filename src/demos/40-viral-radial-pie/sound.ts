type AudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext
}

let sharedCtx: AudioContext | null = null
let soundEnabled = true

function isMotionReduced(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

function getAudioContext(): AudioContext | null {
  if (!soundEnabled || typeof window === "undefined" || isMotionReduced()) {
    return null
  }
  const Ctor =
    window.AudioContext ?? (window as AudioWindow).webkitAudioContext
  if (!Ctor) return null
  try {
    if (!sharedCtx) {
      sharedCtx = new Ctor()
    }
    if (sharedCtx.state === "suspended") {
      void sharedCtx.resume().catch(() => {})
    }
    return sharedCtx
  } catch {
    return null
  }
}

export function setPieSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled
}

export function isPieSoundEnabled(): boolean {
  return soundEnabled
}

export function playBloomSound(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = "triangle"
    osc.frequency.setValueAtTime(160, now)
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.048)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.058)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.062)
  } catch {}
}

const DETENT_FREQS = [587.3, 659.3, 740.0, 880.0, 987.8, 880.0, 740.0, 659.3] as const

export function playDetentSound(wedgeIndex: number): void {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const freq = DETENT_FREQS[((wedgeIndex % 8) + 8) % 8]

    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = "sine"
    osc.frequency.setValueAtTime(freq * 1.45, now)
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.018)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.048, now + 0.002)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.026)
  } catch {}
}

export function playCommitSound(source: "user" | "agent"): void {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const notes = source === "agent" ? [523.25, 659.25, 1046.5] : [330, 660]
    const step = source === "agent" ? 0.036 : 0.022

    notes.forEach((hz, i) => {
      const t = now + i * step
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = source === "agent" ? "sine" : "triangle"
      osc.frequency.setValueAtTime(hz, t)
      osc.frequency.exponentialRampToValueAtTime(hz * 1.03, t + 0.055)

      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(source === "agent" ? 0.045 : 0.06, t + 0.004)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.08)
    })
  } catch {}
}

export function playRewindSound(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const notes = [880, 622.25, 440]
    notes.forEach((hz, i) => {
      const t = now + i * 0.042
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = "sine"
      osc.frequency.setValueAtTime(hz, t)
      osc.frequency.exponentialRampToValueAtTime(hz * 0.86, t + 0.06)

      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(0.052, t + 0.005)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.085)
    })
  } catch {}
}

export function playCancelSound(): void {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = "sine"
    osc.frequency.setValueAtTime(240, now)
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.032)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.032, now + 0.004)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.04)
  } catch {}
}
