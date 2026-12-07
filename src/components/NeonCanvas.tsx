import { useEffect, useRef } from "react"
import type { VisualMode } from "../types"

type NeonCanvasProps = {
  accentColor: string
  bpm: number
  cutoff: number
  glowIntensity: number
  overdrive: boolean
  visualMode: VisualMode
  activePadCount: number
  activeStep: number
  isPlaying: boolean
}

export function NeonCanvas({
  accentColor,
  bpm,
  cutoff,
  glowIntensity,
  overdrive,
  visualMode,
  activePadCount,
  activeStep,
  isPlaying,
}: NeonCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef({
    accentColor,
    bpm,
    cutoff,
    glowIntensity,
    overdrive,
    visualMode,
    activePadCount,
    activeStep,
    isPlaying,
  })
  stateRef.current = {
    accentColor,
    bpm,
    cutoff,
    glowIntensity,
    overdrive,
    visualMode,
    activePadCount,
    activeStep,
    isPlaying,
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let ctx: CanvasRenderingContext2D | null = null
    try {
      ctx = canvas.getContext("2d")
    } catch {
      ctx = null
    }
    if (!ctx) return

    let frameId = 0
    let phase = 0

    const draw = () => {
      const s = stateRef.current
      const width = canvas.width
      const height = canvas.height
      const speed = (s.bpm / 120) * (s.isPlaying ? 0.065 : 0.018)
      phase += speed

      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = "#050814"
      ctx.fillRect(0, 0, width, height)

      const energy = 0.25 + (s.activePadCount / 16) * 0.55 + (s.overdrive ? 0.35 : 0)
      const amp = (height * 0.22) * (0.4 + (s.cutoff / 100) * 0.8) * energy
      const glow = Math.round((s.glowIntensity / 100) * 26)

      ctx.save()
      ctx.strokeStyle = s.accentColor
      ctx.fillStyle = s.accentColor
      ctx.shadowColor = s.accentColor
      ctx.shadowBlur = glow
      ctx.lineWidth = s.overdrive ? 2.6 : 1.8

      if (s.visualMode === "waveform") {
        for (let layer = 0; layer < 3; layer++) {
          ctx.beginPath()
          ctx.globalAlpha = layer === 0 ? 0.95 : 0.32
          const freq = 0.018 + layer * 0.008
          for (let x = 0; x <= width; x += 6) {
            const harmonic = Math.sin(x * freq + phase * (1 + layer * 0.4))
            const ripple = Math.cos(x * 0.045 - phase * 1.6) * (s.overdrive ? 0.45 : 0.2)
            const y = height / 2 + (harmonic + ripple) * amp * (1 - layer * 0.22)
            if (x === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.stroke()
        }
      } else if (s.visualMode === "orbital") {
        const cx = width / 2
        const cy = height / 2
        const rings = 4
        for (let r = 1; r <= rings; r++) {
          ctx.beginPath()
          ctx.globalAlpha = 0.22 + r * 0.16
          const baseRadius = 18 + r * 18 + Math.sin(phase + r) * (s.isPlaying ? 6 : 2)
          ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2)
          ctx.stroke()

          const angle = phase * (r % 2 === 0 ? -1.2 : 1.4) + r * 1.1
          const px = cx + Math.cos(angle) * baseRadius
          const py = cy + Math.sin(angle) * baseRadius
          ctx.beginPath()
          ctx.globalAlpha = 0.95
          ctx.arc(px, py, s.activeStep === r - 1 ? 5.5 : 3.5, 0, Math.PI * 2)
          ctx.fill()
        }
      } else {
        const horizon = height * 0.42
        ctx.globalAlpha = 0.38
        for (let i = -8; i <= 8; i++) {
          ctx.beginPath()
          ctx.moveTo(width / 2 + i * 24, horizon)
          ctx.lineTo(width / 2 + i * 76, height)
          ctx.stroke()
        }
        const scroll = (phase * 18) % 24
        for (let row = 0; row < 6; row++) {
          const t = ((row * 24 + scroll) / 144)
          const y = horizon + Math.pow(t, 1.55) * (height - horizon)
          ctx.beginPath()
          ctx.moveTo(0, y)
          ctx.lineTo(width, y)
          ctx.stroke()
        }
        ctx.globalAlpha = 0.95
        const bars = 16
        const barW = width / bars
        for (let b = 0; b < bars; b++) {
          const h =
            10 +
            Math.abs(Math.sin(phase * 1.7 + b * 0.55)) *
              (height * 0.34) *
              (0.4 + (s.cutoff / 100) * 0.7)
          ctx.fillRect(b * barW + 4, horizon - h, barW - 8, h)
        }
      }

      ctx.restore()
      frameId = window.requestAnimationFrame(draw)
    }

    if (typeof window.requestAnimationFrame === "function") {
      frameId = window.requestAnimationFrame(draw)
    }

    return () => {
      if (frameId && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(frameId)
      }
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      width={640}
      height={176}
      aria-hidden="true"
      className="neon-canvas"
    />
  )
}
