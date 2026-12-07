"use client"

import { useEffect, useRef } from "react"
import {
  DEFAULT_WAVE_COLOR,
  deriveOpticalFinish,
  type OpticalFinish,
} from "./color-finish"
import type { ShaderNode, ShaderPipelineReport } from "./graph"

export type ShaderStats = {
  backend: "OPTICAL 2D"
  fps: number
}

type ShaderPreviewCanvasProps = {
  pipeline: ShaderPipelineReport
  waveColor: string
  pulseSpeed: number
  aberration: number
  nodes?: ShaderNode[]
  onStats?: (stats: ShaderStats) => void
}

const cloneRgb = (rgb: [number, number, number]): [number, number, number] => [
  rgb[0],
  rgb[1],
  rgb[2],
]

const lerpRgb = (
  current: [number, number, number],
  target: [number, number, number],
  rate: number
) => {
  current[0] += (target[0] - current[0]) * rate
  current[1] += (target[1] - current[1]) * rate
  current[2] += (target[2] - current[2]) * rate
}

const rgba = (rgb: [number, number, number], alpha: number): string =>
  `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`

function applyVortexTwist(
  px: number,
  py: number,
  cx: number,
  cy: number,
  minDim: number,
  vortexAmount: number,
  phase: number
): [number, number] {
  if (vortexAmount <= 0.01) return [px, py]
  const dx = px - cx
  const dy = py - cy
  const dist = Math.hypot(dx, dy)
  const decay = Math.exp(-dist / (minDim * 0.52))
  const twistAngle =
    vortexAmount * 3.65 * decay * (0.78 + 0.22 * Math.sin(phase * 0.8))
  const cosA = Math.cos(twistAngle)
  const sinA = Math.sin(twistAngle)
  return [cx + dx * cosA - dy * sinA, cy + dx * sinA + dy * cosA]
}

function applyQuantize(
  px: number,
  py: number,
  quantizeAmount: number
): [number, number] {
  if (quantizeAmount <= 0.02) return [px, py]
  const grid = 4 + quantizeAmount * 22
  return [Math.round(px / grid) * grid, Math.round(py / grid) * grid]
}

export function ShaderPreviewCanvas({
  pipeline,
  waveColor = DEFAULT_WAVE_COLOR,
  pulseSpeed,
  aberration,
  nodes = [],
  onStats,
}: ShaderPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const targetFinish = deriveOpticalFinish(waveColor)
  const configRef = useRef({
    pipeline,
    finish: targetFinish,
    pulseSpeed,
    aberration,
    nodes,
    onStats,
  })
  configRef.current = {
    pipeline,
    finish: targetFinish,
    pulseSpeed,
    aberration,
    nodes,
    onStats,
  }
  const pointerRef = useRef({ x: 0.5, y: 0.5, active: 0 })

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

    const initialFinish = configRef.current.finish
    const finish: OpticalFinish = {
      hex: initialFinish.hex,
      rgbCss: initialFinish.rgbCss,
      oklchLabel: initialFinish.oklchLabel,
      core: cloneRgb(initialFinish.core),
      rim: cloneRgb(initialFinish.rim),
      caustic: cloneRgb(initialFinish.caustic),
      accent: cloneRgb(initialFinish.accent),
      prismCool: cloneRgb(initialFinish.prismCool),
      prismHot: cloneRgb(initialFinish.prismHot),
      ground: initialFinish.ground,
    }

    const smooth = {
      osc: configRef.current.pipeline.uniforms.oscillator,
      noise: configRef.current.pipeline.uniforms.noise,
      prism: configRef.current.pipeline.uniforms.prism,
      vortex: configRef.current.pipeline.uniforms.vortex,
      quantize: configRef.current.pipeline.uniforms.quantize,
      echo: configRef.current.pipeline.uniforms.echo,
      particles: configRef.current.pipeline.uniforms.particles,
      kaleido: configRef.current.pipeline.uniforms.kaleidoscope,
      feedback: configRef.current.pipeline.uniforms.feedback,
      bloom: configRef.current.pipeline.uniforms.bloom,
      ptrActive: 0,
      ptrX: 0.5,
      ptrY: 0.5,
    }

    let frameId = 0
    let phase = 0
    let lastPerf = typeof performance !== "undefined" ? performance.now() : 0
    let fpsFrames = 0
    let lastFpsReport = lastPerf
    configRef.current.onStats?.({ backend: "OPTICAL 2D", fps: 60 })

    const draw = () => {
      const {
        pipeline: report,
        finish: nextFinish,
        pulseSpeed: speed,
        aberration: shift,
        nodes: liveNodes,
        onStats: reportStats,
      } = configRef.current

      const now =
        typeof performance !== "undefined" ? performance.now() : lastPerf + 16.6
      const dt = Math.min(0.05, Math.max(0.004, (now - lastPerf) / 1000))
      lastPerf = now

      fpsFrames += 1
      if (now - lastFpsReport >= 480) {
        const fps = Math.max(
          1,
          Math.min(
            120,
            Math.round((fpsFrames * 1000) / Math.max(1, now - lastFpsReport))
          )
        )
        fpsFrames = 0
        lastFpsReport = now
        reportStats?.({ backend: "OPTICAL 2D", fps })
      }

      const colorRate = 1 - Math.exp(-dt * 11)
      lerpRgb(finish.core, nextFinish.core, colorRate)
      lerpRgb(finish.rim, nextFinish.rim, colorRate)
      lerpRgb(finish.caustic, nextFinish.caustic, colorRate)
      lerpRgb(finish.accent, nextFinish.accent, colorRate)
      lerpRgb(finish.prismCool, nextFinish.prismCool, colorRate)
      lerpRgb(finish.prismHot, nextFinish.prismHot, colorRate)
      finish.ground = nextFinish.ground
      finish.hex = nextFinish.hex
      finish.rgbCss = nextFinish.rgbCss
      finish.oklchLabel = nextFinish.oklchLabel
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const width = Math.max(240, canvas.clientWidth || 440)
      const height = Math.max(220, canvas.clientHeight || 380)
      const targetW = Math.round(width * dpr)
      const targetH = Math.round(height * dpr)
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW
        canvas.height = targetH
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const mixRate = Math.min(1, dt * 10)
      const mix = (a: number, b: number) => a + (b - a) * mixRate
      smooth.osc = mix(smooth.osc, report.uniforms.oscillator)
      smooth.noise = mix(smooth.noise, report.uniforms.noise)
      smooth.prism = mix(smooth.prism, report.uniforms.prism)
      smooth.vortex = mix(smooth.vortex, report.uniforms.vortex)
      smooth.quantize = mix(smooth.quantize, report.uniforms.quantize)
      smooth.echo = mix(smooth.echo, report.uniforms.echo)
      smooth.particles = mix(smooth.particles, report.uniforms.particles)
      smooth.kaleido = mix(smooth.kaleido, report.uniforms.kaleidoscope)
      smooth.feedback = mix(smooth.feedback, report.uniforms.feedback)
      smooth.bloom = mix(smooth.bloom, report.uniforms.bloom)
      smooth.ptrActive = mix(smooth.ptrActive, pointerRef.current.active)
      smooth.ptrX = mix(smooth.ptrX, pointerRef.current.x)
      smooth.ptrY = mix(smooth.ptrY, pointerRef.current.y)

      phase += dt * (0.48 + (speed / 100) * 2.1)

      ctx.fillStyle = finish.ground
      ctx.fillRect(0, 0, width, height)

      let shiftX = 0
      let shiftY = 0
      let spreadNorm = 0.55
      if (liveNodes.length > 0) {
        let sumX = 0
        let sumY = 0
        let minX = Infinity
        let maxX = -Infinity
        for (const node of liveNodes) {
          const nx = node.x + node.width * 0.5
          const ny = node.y + node.height * 0.5
          sumX += nx
          sumY += ny
          minX = Math.min(minX, nx)
          maxX = Math.max(maxX, nx)
        }
        shiftX =
          Math.max(-1, Math.min(1, (sumX / liveNodes.length - 420) / 360)) *
          width *
          0.075
        shiftY =
          Math.max(-1, Math.min(1, (sumY / liveNodes.length - 200) / 240)) *
          height *
          0.075
        spreadNorm = Math.max(0.28, Math.min(1.2, (maxX - minX) / 620))
      }

      if (smooth.ptrActive > 0.01) {
        shiftX += (smooth.ptrX - 0.5) * width * 0.1 * smooth.ptrActive
        shiftY += (smooth.ptrY - 0.5) * height * 0.1 * smooth.ptrActive
      }

      const cx = width * 0.5 + shiftX
      const cy = height * 0.5 + shiftY
      const minDim = Math.min(width, height)

      ctx.strokeStyle = "rgba(255, 255, 255, 0.05)"
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(cx - 12, cy)
      ctx.lineTo(cx + 12, cy)
      ctx.moveTo(cx, cy - 12)
      ctx.lineTo(cx, cy + 12)
      ctx.stroke()

      const corner = 12
      ctx.strokeStyle = "rgba(255, 255, 255, 0.09)"
      ctx.beginPath()
      ctx.moveTo(14, 14 + corner)
      ctx.lineTo(14, 14)
      ctx.lineTo(14 + corner, 14)
      ctx.moveTo(width - 14 - corner, 14)
      ctx.lineTo(width - 14, 14)
      ctx.lineTo(width - 14, 14 + corner)
      ctx.moveTo(14, height - 14 - corner)
      ctx.lineTo(14, height - 14)
      ctx.lineTo(14 + corner, height - 14)
      ctx.moveTo(width - 14 - corner, height - 14)
      ctx.lineTo(width - 14, height - 14)
      ctx.lineTo(width - 14, height - 14 - corner)
      ctx.stroke()

      if (!report.hasOutputSignal) {
        ctx.strokeStyle = "rgba(228, 228, 234, 0.34)"
        ctx.lineWidth = 1.25
        ctx.beginPath()
        for (let x = 24; x <= width - 24; x += 4) {
          const env = Math.sin(((x - 24) / (width - 48)) * Math.PI)
          const y = cy + Math.sin(x * 0.032 + phase) * 5 * env
          if (x === 24) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
        frameId = window.requestAnimationFrame(draw)
        return
      }

      const osc = smooth.osc
      const noise = smooth.noise
      const prism = smooth.prism
      const vortex = smooth.vortex
      const quantize = smooth.quantize
      const echo = smooth.echo
      const particles = smooth.particles
      const kaleido = smooth.kaleido
      const feedback = smooth.feedback
      const bloom = smooth.bloom

      const haloR = minDim * (0.36 + bloom * 0.28)
      const ambient = ctx.createRadialGradient(cx, cy, 2, cx, cy, haloR)
      ambient.addColorStop(0, rgba(finish.core, 0.2 + bloom * 0.16))
      ambient.addColorStop(0.36, rgba(finish.rim, 0.1 + prism * 0.1))
      ambient.addColorStop(0.75, rgba(finish.caustic, 0.04))
      ambient.addColorStop(1, "rgba(0, 0, 0, 0)")
      ctx.fillStyle = ambient
      ctx.fillRect(0, 0, width, height)

      ctx.save()
      ctx.globalCompositeOperation = "screen"

      if (echo > 0.02) {
        const echoLayers = 7
        for (let e = 0; e < echoLayers; e++) {
          const progress = (e / echoLayers + (phase * 0.26) % 1) % 1
          const scale = 0.22 + progress * (1.28 + echo * 0.45)
          const rx = minDim * 0.36 * scale
          const ry = rx * 0.62
          const rot = phase * 0.18 + progress * (0.6 + vortex * 1.4)
          const alpha =
            Math.sin(progress * Math.PI) * (0.16 + echo * 0.38)
          ctx.strokeStyle = rgba(
            e % 2 === 0 ? finish.caustic : finish.rim,
            alpha
          )
          ctx.lineWidth = 0.9 + (1 - progress) * 1.1
          ctx.beginPath()
          if (quantize > 0.05) {
            const segs = 28
            for (let k = 0; k <= segs; k++) {
              const a = (k / segs) * Math.PI * 2
              let px = cx + Math.cos(a) * rx * Math.cos(rot) - Math.sin(a) * ry * Math.sin(rot)
              let py = cy + Math.cos(a) * rx * Math.sin(rot) + Math.sin(a) * ry * Math.cos(rot)
              ;[px, py] = applyQuantize(px, py, quantize)
              if (k === 0) ctx.moveTo(px, py)
              else ctx.lineTo(px, py)
            }
            ctx.closePath()
          } else {
            ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2)
          }
          ctx.stroke()
        }
      }

      const dispersion = prism * 14.5 + (shift / 100) * 7.5 + feedback * 4
      const baseShellColor = finish.core

      const passes: Array<{
        rgb: [number, number, number]
        dx: number
        dy: number
        alpha: number
      }> =
        prism > 0.04 || shift > 26
          ? [
              {
                rgb: finish.prismCool,
                dx: -dispersion,
                dy: -dispersion * 0.24,
                alpha: 0.72,
              },
              {
                rgb: finish.core,
                dx: 0,
                dy: 0,
                alpha: 0.9,
              },
              {
                rgb: finish.prismHot,
                dx: dispersion,
                dy: dispersion * 0.24,
                alpha: 0.78,
              },
            ]
          : [{ rgb: baseShellColor, dx: 0, dy: 0, alpha: 0.88 }]

      const shellCount = 7 + Math.round(osc * 5 + noise * 3)
      const baseRadius = minDim * (0.18 + spreadNorm * 0.09)
      const steps = quantize > 0.1 ? 64 : 112

      for (const pass of passes) {
        for (let s = 0; s < shellCount; s++) {
          const norm = s / Math.max(1, shellCount - 1)
          const rBase = baseRadius * (0.42 + norm * 0.98)
          const wobble = 0.08 + osc * 0.16 + noise * 0.22
          const foldFreq = kaleido > 0.04 ? 4 + Math.round(kaleido * 6) : 3
          const lineAlpha =
            pass.alpha *
            (0.18 + Math.sin(norm * Math.PI) * 0.62) *
            (0.65 + bloom * 0.35)

          ctx.strokeStyle = rgba(pass.rgb, lineAlpha)
          ctx.lineWidth = s === Math.floor(shellCount * 0.55) ? 1.6 : 0.9
          ctx.beginPath()

          for (let i = 0; i <= steps; i++) {
            const theta = (i / steps) * Math.PI * 2
            const harmonicA =
              Math.sin(
                theta * foldFreq + phase * (1.18 + norm * 0.52) + s * 0.42
              ) *
              (rBase * wobble)
            const harmonicB =
              noise > 0.02
                ? Math.cos(theta * (foldFreq + 2) - phase * 1.7 + s * 0.7) *
                  (rBase * noise * 0.22)
                : 0
            const radial = rBase + harmonicA + harmonicB
            const stretchX = 1.2 + Math.sin(phase * 0.4 + norm) * 0.08
            const stretchY = 0.74 + Math.cos(phase * 0.35 + norm) * 0.08
            let px =
              cx + pass.dx + Math.cos(theta + phase * 0.12) * radial * stretchX
            let py =
              cy + pass.dy + Math.sin(theta + phase * 0.12) * radial * stretchY
            ;[px, py] = applyVortexTwist(px, py, cx, cy, minDim, vortex, phase)
            ;[px, py] = applyQuantize(px, py, quantize)

            if (i === 0) ctx.moveTo(px, py)
            else ctx.lineTo(px, py)
          }
          ctx.closePath()
          ctx.stroke()
        }
      }

      const silkCount = 6 + Math.round(osc * 4)
      for (const pass of passes) {
        const silkAlphaScale = pass.dx === 0 ? 1 : 0.58
        for (let r = 0; r < silkCount; r++) {
          const offset = (r - (silkCount - 1) / 2) * (9 + spreadNorm * 5)
          const alpha =
            (0.16 +
              (1 - Math.abs(r - (silkCount - 1) / 2) / silkCount) * 0.46) *
            silkAlphaScale
          ctx.strokeStyle = rgba(
            pass.dx === 0 && r % 2 === 1 ? finish.rim : pass.rgb,
            alpha
          )
          ctx.lineWidth =
            pass.dx === 0 && r === Math.floor(silkCount / 2) ? 1.55 : 0.85
          ctx.beginPath()

          const xStep = quantize > 0.15 ? 8 : 4
          for (let x = 18; x <= width - 18; x += xStep) {
            const t = (x - 18) / (width - 36)
            const envelope = Math.sin(t * Math.PI)
            const wave =
              Math.sin(
                t * Math.PI * (2.5 + osc * 2.8) +
                  phase * (1.05 + r * 0.09) +
                  r * 0.55
              ) *
              (16 + osc * 24) *
              envelope
            const warp =
              noise > 0.02
                ? Math.cos(t * Math.PI * 5.6 - phase * 1.5 + r) *
                  (noise * 24) *
                  envelope
                : 0
            const glitchBandShear =
              feedback > 0.03
                ? Math.sin(Math.floor(t * 14) * 3.1 + Math.floor(phase * 9)) >
                  0.62
                  ? Math.sin(phase * 11 + r) * (feedback * 28)
                  : 0
                : 0

            let px = x + pass.dx + glitchBandShear
            let py = cy + pass.dy + offset * envelope + wave + warp
            ;[px, py] = applyVortexTwist(px, py, cx, cy, minDim, vortex, phase)
            ;[px, py] = applyQuantize(px, py, quantize)

            if (x === 18) ctx.moveTo(px, py)
            else ctx.lineTo(px, py)
          }
          ctx.stroke()
        }
      }

      if (vortex > 0.03) {
        const arms = 6
        const armMaxR = minDim * (0.34 + vortex * 0.16)
        for (let a = 0; a < arms; a++) {
          const baseA = (a / arms) * Math.PI * 2 - phase * 0.55
          ctx.strokeStyle = rgba(
            a % 2 === 0 ? finish.caustic : finish.rim,
            0.22 + vortex * 0.44
          )
          ctx.lineWidth = 1.25
          ctx.beginPath()
          for (let s = 0; s <= 36; s++) {
            const t = s / 36
            const r = t * armMaxR
            const theta = baseA + t * (2.4 + vortex * 2.8)
            let px = cx + Math.cos(theta) * r * 1.15
            let py = cy + Math.sin(theta) * r * 0.78
            ;[px, py] = applyQuantize(px, py, quantize)
            if (s === 0) ctx.moveTo(px, py)
            else ctx.lineTo(px, py)
          }
          ctx.stroke()
        }
      }

      if (prism > 0.03) {
        const rings = 3 + Math.round(prism * 3)
        for (let i = 0; i < rings; i++) {
          const rx = minDim * (0.16 + i * 0.068)
          const ry = rx * 0.54
          const angle = phase * 0.24 + i * 0.52
          ctx.strokeStyle = rgba(
            i % 2 === 0 ? finish.prismHot : finish.prismCool,
            0.28 + prism * 0.34
          )
          ctx.lineWidth = 1.1
          ctx.beginPath()
          ctx.ellipse(
            cx + Math.cos(phase + i) * dispersion * 0.4,
            cy + Math.sin(phase + i) * dispersion * 0.3,
            rx,
            ry,
            angle,
            0,
            Math.PI * 2
          )
          ctx.stroke()
        }
      }

      if (kaleido > 0.03) {
        const folds = 6 + Math.round(kaleido * 6)
        const petalLen = minDim * (0.3 + kaleido * 0.18)
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(phase * 0.22)
        for (let f = 0; f < folds; f++) {
          ctx.rotate((Math.PI * 2) / folds)
          ctx.strokeStyle = rgba(
            f % 2 === 0 ? finish.core : finish.prismHot,
            0.3 + kaleido * 0.42
          )
          ctx.lineWidth = 1.15
          ctx.beginPath()
          ctx.moveTo(8, 0)
          ctx.bezierCurveTo(
            petalLen * 0.36,
            Math.sin(phase * 1.6 + f) * (16 + noise * 22),
            petalLen * 0.72,
            -Math.cos(phase * 1.3 + f) * (14 + osc * 18),
            petalLen,
            0
          )
          ctx.stroke()

          ctx.strokeStyle = rgba(finish.caustic, 0.14 + kaleido * 0.18)
          ctx.lineWidth = 0.7
          ctx.beginPath()
          ctx.moveTo(10, 0)
          ctx.lineTo(petalLen * 0.96, 0)
          ctx.stroke()
        }
        ctx.restore()
      }

      if (particles > 0.02) {
        const total = Math.round(18 + particles * 76)
        for (let i = 0; i < total; i++) {
          const orbitNorm = ((i * 0.6180339887) % 1) * 0.85 + 0.12
          const speedMult = 0.45 + (i % 5) * 0.18
          const theta =
            i * 1.732 +
            phase * speedMult * (vortex > 0.05 ? 1.6 : 0.9)
          const r = minDim * (0.14 + orbitNorm * 0.38)
          let px = cx + Math.cos(theta) * r * 1.2
          let py = cy + Math.sin(theta) * r * 0.74
          ;[px, py] = applyVortexTwist(px, py, cx, cy, minDim, vortex, phase)
          ;[px, py] = applyQuantize(px, py, quantize)

          const pPrevX = cx + Math.cos(theta - 0.12) * r * 1.2
          const pPrevY = cy + Math.sin(theta - 0.12) * r * 0.74
          const col =
            prism > 0.06
              ? i % 3 === 0
                ? finish.prismCool
                : i % 3 === 1
                  ? finish.prismHot
                  : finish.core
              : i % 2 === 0
                ? finish.accent
                : finish.core

          ctx.strokeStyle = rgba(col, 0.35 + particles * 0.45)
          ctx.lineWidth = 1.25
          ctx.beginPath()
          ctx.moveTo(pPrevX, pPrevY)
          ctx.lineTo(px, py)
          ctx.stroke()

          const radius = 1.4 + (i % 3) * 0.7
          ctx.fillStyle = rgba(col, 0.7 + particles * 0.3)
          ctx.beginPath()
          ctx.arc(px, py, radius, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      if (feedback > 0.03) {
        const streaks = 7 + Math.round(feedback * 8)
        for (let s = 0; s < streaks; s++) {
          const norm = (s + 0.5) / streaks
          const y = cy + (norm - 0.5) * height * 0.72
          const shear = Math.sin(phase * 2.8 + s * 1.9) * (28 + feedback * 52)
          const halfSpan = 44 + feedback * 96
          const streakGrad = ctx.createLinearGradient(
            cx + shear - halfSpan,
            y,
            cx + shear + halfSpan,
            y
          )
          streakGrad.addColorStop(0, "rgba(0, 0, 0, 0)")
          streakGrad.addColorStop(
            0.5,
            rgba(finish.accent, 0.48 + feedback * 0.36)
          )
          streakGrad.addColorStop(1, "rgba(0, 0, 0, 0)")
          ctx.fillStyle = streakGrad
          ctx.fillRect(cx + shear - halfSpan, y, halfSpan * 2, 1.8)
        }
      }

      const mercuryCore = ctx.createRadialGradient(
        cx,
        cy,
        1,
        cx,
        cy,
        minDim * (0.1 + bloom * 0.04)
      )
      mercuryCore.addColorStop(0, rgba(finish.core, 0.84 + bloom * 0.16))
      mercuryCore.addColorStop(0.45, rgba(finish.rim, 0.32 + bloom * 0.12))
      mercuryCore.addColorStop(1, "rgba(0, 0, 0, 0)")
      ctx.fillStyle = mercuryCore
      ctx.beginPath()
      ctx.arc(cx, cy, minDim * 0.13, 0, Math.PI * 2)
      ctx.fill()

      if (bloom > 0.55) {
        const starSpan = minDim * (0.14 + (bloom - 0.5) * 0.25)
        ctx.strokeStyle = rgba(finish.core, 0.34 + (bloom - 0.5) * 0.4)
        ctx.lineWidth = 1.1
        ctx.beginPath()
        ctx.moveTo(cx - starSpan, cy)
        ctx.lineTo(cx + starSpan, cy)
        ctx.moveTo(cx, cy - starSpan * 0.65)
        ctx.lineTo(cx, cy + starSpan * 0.65)
        ctx.stroke()
      }

      ctx.restore()
      frameId = window.requestAnimationFrame(draw)
    }

    draw()
    return () => {
      window.cancelAnimationFrame(frameId)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="shader-preview-canvas"
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return
        pointerRef.current.x = (event.clientX - rect.left) / rect.width
        pointerRef.current.y = (event.clientY - rect.top) / rect.height
        pointerRef.current.active = 1
      }}
      onPointerLeave={() => {
        pointerRef.current.active = 0
      }}
    />
  )
}
