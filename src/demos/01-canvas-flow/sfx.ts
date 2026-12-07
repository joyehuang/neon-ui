export type SfxKind =
  | "click"
  | "wire"
  | "agent"
  | "undo"
  | "stage"
  | "finale"

let sharedAudioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext
  if (!Ctor) return null
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor()
    } catch {
      return null
    }
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume().catch(() => {})
  }
  return sharedAudioCtx
}

export function playStudioSfx(enabled: boolean, kind: SfxKind): void {
  if (!enabled) return
  const ctx = getAudioContext()
  if (!ctx) return

  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.connect(gain)
  gain.connect(ctx.destination)

  if (kind === "click") {
    osc.type = "triangle"
    osc.frequency.setValueAtTime(920, now)
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.045)
    gain.gain.setValueAtTime(0.05, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05)
    osc.start(now)
    osc.stop(now + 0.055)
    return
  }

  if (kind === "wire") {
    osc.type = "sine"
    osc.frequency.setValueAtTime(440, now)
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.085)
    gain.gain.setValueAtTime(0.055, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13)
    osc.start(now)
    osc.stop(now + 0.14)

    const harm = ctx.createOscillator()
    const harmGain = ctx.createGain()
    harm.type = "triangle"
    harm.frequency.setValueAtTime(660, now + 0.03)
    harm.frequency.exponentialRampToValueAtTime(1320, now + 0.11)
    harmGain.gain.setValueAtTime(0.028, now + 0.03)
    harmGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14)
    harm.connect(harmGain)
    harmGain.connect(ctx.destination)
    harm.start(now + 0.03)
    harm.stop(now + 0.15)
    return
  }

  if (kind === "agent") {
    osc.type = "sine"
    osc.frequency.setValueAtTime(523.25, now)
    osc.frequency.setValueAtTime(659.25, now + 0.045)
    osc.frequency.setValueAtTime(783.99, now + 0.09)
    gain.gain.setValueAtTime(0.06, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
    osc.start(now)
    osc.stop(now + 0.19)
    return
  }

  if (kind === "undo") {
    osc.type = "triangle"
    osc.frequency.setValueAtTime(660, now)
    osc.frequency.exponentialRampToValueAtTime(330, now + 0.12)
    gain.gain.setValueAtTime(0.05, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13)
    osc.start(now)
    osc.stop(now + 0.14)
    return
  }

  if (kind === "finale") {
    const notes = [523.25, 783.99, 1046.5]
    osc.disconnect()
    gain.disconnect()
    notes.forEach((freq, idx) => {
      const voice = ctx.createOscillator()
      const voiceGain = ctx.createGain()
      const start = now + idx * 0.055
      voice.type = idx === 2 ? "sine" : "triangle"
      voice.frequency.setValueAtTime(freq, start)
      voiceGain.gain.setValueAtTime(0.045, start)
      voiceGain.gain.exponentialRampToValueAtTime(0.001, start + 0.34)
      voice.connect(voiceGain)
      voiceGain.connect(ctx.destination)
      voice.start(start)
      voice.stop(start + 0.36)
    })
    return
  }

  osc.type = "sine"
  osc.frequency.setValueAtTime(392, now)
  osc.frequency.setValueAtTime(587.33, now + 0.055)
  gain.gain.setValueAtTime(0.045, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15)
  osc.start(now)
  osc.stop(now + 0.16)
}
