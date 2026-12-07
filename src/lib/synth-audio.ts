import type { SynthVoice } from "../types"

type OscShape = OscillatorType

const VOICE_SHAPE: Record<SynthVoice, OscShape> = {
  "cyber-saw": "sawtooth",
  "dream-pad": "triangle",
  "acid-303": "square",
  "sub-pulse": "sine",
}

class SynthAudioEngine {
  private ctx: AudioContext | null = null
  private shaperCurve: Float32Array<ArrayBuffer> | null = null

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null
    const Ctor = window.AudioContext
    if (!Ctor) return null
    if (!this.ctx) {
      this.ctx = new Ctor()
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  private getCurve(amount: number): Float32Array<ArrayBuffer> {
    if (this.shaperCurve && amount === 0) return this.shaperCurve
    const samples = 256
    const curve = new Float32Array(new ArrayBuffer(samples * 4))
    const k = amount
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1
      curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x))
    }
    this.shaperCurve = curve
    return curve
  }

  triggerNote(params: {
    freq: number
    voice: SynthVoice
    cutoff: number
    overdrive: boolean
    durationSec?: number
  }): void {
    const ctx = this.ensureContext()
    if (!ctx) return

    const now = ctx.currentTime
    const dur = params.durationSec ?? 0.22
    const osc = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()

    osc.type = VOICE_SHAPE[params.voice]
    osc.frequency.setValueAtTime(params.freq, now)

    const minHz = 180
    const maxHz = 9000
    const normalized = Math.max(0, Math.min(100, params.cutoff)) / 100
    filter.type = "lowpass"
    filter.frequency.setValueAtTime(minHz * Math.pow(maxHz / minHz, normalized), now)
    filter.Q.setValueAtTime(params.voice === "acid-303" ? 9 : 2.5, now)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(params.overdrive ? 0.2 : 0.14, now + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)

    osc.connect(filter)
    if (params.overdrive) {
      const shaper = ctx.createWaveShaper()
      shaper.curve = this.getCurve(28)
      filter.connect(shaper)
      shaper.connect(gain)
    } else {
      filter.connect(gain)
    }
    gain.connect(ctx.destination)

    osc.start(now)
    osc.stop(now + dur + 0.02)
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {})
      this.ctx = null
    }
  }
}

export const synthAudio = new SynthAudioEngine()
