"use client"

import { useEffect, useRef } from "react"
import type { HarmonicScale, ShaderMode } from "./data"

type PlasmaCanvasProps = {
  shader: ShaderMode
  scale: HarmonicScale
  point: { x: number; y: number }
  overdriveActive: boolean
  ignitionPulse: number
  orbitDrift: boolean
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "")
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function PlasmaCanvas({
  shader,
  scale,
  point,
  overdriveActive,
  ignitionPulse,
  orbitDrift,
}: PlasmaCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const shockRef = useRef(0)
  const prevPulseRef = useRef(ignitionPulse)
  const redrawRef = useRef<(() => void) | null>(null)
  const stateRef = useRef({
    shader,
    scale,
    point,
    overdriveActive,
    orbitDrift,
  })

  stateRef.current = { shader, scale, point, overdriveActive, orbitDrift }

  useEffect(() => {
    if (ignitionPulse !== prevPulseRef.current) {
      prevPulseRef.current = ignitionPulse
      shockRef.current = 1
    }
    redrawRef.current?.()
  }, [shader, scale, point, overdriveActive, ignitionPulse, orbitDrift])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    let width = 720
    let height = 276
    let rafId = 0
    let phase = 0
    let lastTime = performance.now()
    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(300, Math.round(rect.width || 720))
      height = Math.max(200, Math.round(rect.height || 276))
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now

      const {
        shader: activeShader,
        scale: activeScale,
        point: activePoint,
        overdriveActive: isOverdrive,
        orbitDrift: isDrifting,
      } = stateRef.current

      const distortion = activePoint.x / 100
      const gravity = activePoint.y / 100
      const boost = isOverdrive ? 1.95 : 1

      if (!reducedMotion && isDrifting) {
        phase += dt * activeShader.speed * boost * (0.72 + distortion * 0.85)
      }
      if (shockRef.current > 0.005) {
        shockRef.current = Math.max(0, shockRef.current - dt * 1.15)
      } else {
        shockRef.current = 0
      }

      const cx = width * (0.22 + distortion * 0.56)
      const cy = height * (0.78 - gravity * 0.56)
      const minDim = Math.min(width, height)

      ctx.globalCompositeOperation = "source-over"
      ctx.fillStyle = "#0b0b0c"
      ctx.fillRect(0, 0, width, height)

      ctx.fillStyle = "rgba(255, 255, 255, 0.09)"
      const stepX = 28
      const stepY = 28
      for (let gx = 16; gx < width - 12; gx += stepX) {
        for (let gy = 16; gy < height - 12; gy += stepY) {
          ctx.fillRect(gx, gy, 1, 1)
        }
      }

      ctx.strokeStyle = "rgba(255, 255, 255, 0.1)"
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(20, cy)
      ctx.lineTo(width - 20, cy)
      ctx.moveTo(cx, 16)
      ctx.lineTo(cx, height - 16)
      ctx.stroke()

      ctx.strokeStyle = "rgba(255, 255, 255, 0.075)"
      ctx.setLineDash([2, 4])
      for (let g = 1; g <= 3; g++) {
        ctx.beginPath()
        ctx.arc(cx, cy, minDim * 0.145 * g, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.setLineDash([])

      const barX = width - 26
      const ratios = activeScale.ratios
      for (let r = 0; r < ratios.length; r++) {
        const yPos = 42 + r * 14
        const ampBar = Math.round(6 + ((ratios[r] * 9 + Math.sin(phase * 1.6 + r) * 4) % 14))
        ctx.fillStyle =
          r === 0 || isOverdrive ? "#ff4d00" : "rgba(245, 244, 240, 0.42)"
        ctx.fillRect(barX - ampBar, yPos, ampBar, 2)
      }

      ctx.beginPath()
      const waveSpan = Math.min(188, width * 0.25)
      const waveLeft = 18
      const waveY = height - 48
      const freqRatio = ratios[1 % ratios.length]
      for (let i = 0; i <= 48; i++) {
        const t = i / 48
        const wx = waveLeft + t * waveSpan
        const wy =
          waveY +
          Math.sin(t * Math.PI * (3 + distortion * 5) + phase * 1.4) *
            Math.cos(t * Math.PI * freqRatio) *
            (4.5 + gravity * 4.5)
        if (i === 0) ctx.moveTo(wx, wy)
        else ctx.lineTo(wx, wy)
      }
      ctx.strokeStyle = isOverdrive ? "#ff4d00" : "rgba(245, 244, 240, 0.52)"
      ctx.lineWidth = 1.15
      ctx.stroke()

      const ringCount = activeShader.rings
      for (let i = 0; i < ringCount; i++) {
        const ratio = ratios[i % ratios.length]
        const norm = (i + 1) / ringCount
        const baseR = minDim * (0.11 + norm * (0.41 - gravity * 0.1))
        const freq = Math.round(2 + ratio * 3 + distortion * 4)
        const amp = (4 + distortion * 20 + (isOverdrive ? 9 : 0)) * norm
        const segments = activeShader.pattern === "lattice" ? 6 + (i % 4) * 2 : 112
        const spin = phase * (i % 2 === 0 ? 1 : -0.82) * ratio

        ctx.beginPath()
        for (let s = 0; s <= segments; s++) {
          const theta = (s / segments) * Math.PI * 2
          let wave = Math.sin(theta * freq + spin) * amp

          if (activeShader.pattern === "corona") {
            wave +=
              Math.abs(Math.sin(theta * (freq + 2) - spin * 1.35)) * amp * 0.72
          } else if (activeShader.pattern === "singularity") {
            wave *= 0.58
          } else if (activeShader.pattern === "aurora") {
            wave += Math.cos(theta * 2 + phase * 1.25 + i) * amp * 0.85
          } else if (activeShader.pattern === "tachyon") {
            wave += Math.sin(theta * (freq * 2) + spin * 2.1) * amp * 0.42
          } else if (activeShader.pattern === "forge") {
            wave += Math.sign(Math.sin(theta * freq + spin)) * amp * 0.34
          }

          const rx = baseR + wave
          const ry =
            activeShader.pattern === "singularity"
              ? (baseR + wave) * (0.5 + gravity * 0.36)
              : baseR + wave * (0.76 + distortion * 0.36)
          const tilt =
            activeShader.pattern === "prism"
              ? i * 0.24 + phase * 0.16
              : activeShader.pattern === "singularity"
                ? -0.32 + distortion * 0.64
                : 0
          const px = Math.cos(theta) * rx
          const py = Math.sin(theta) * ry
          const x = cx + px * Math.cos(tilt) - py * Math.sin(tilt)
          const y = cy + px * Math.sin(tilt) + py * Math.cos(tilt)

          if (s === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.closePath()

        const isHeroRing = i === ringCount - 1 || i === Math.floor(ringCount / 2)
        const strokeHex = isOverdrive
          ? i % 2 === 0
            ? "#ff4d00"
            : "#f5f4f0"
          : isHeroRing
            ? "#ff4d00"
            : i % 2 === 0
              ? activeShader.primary
              : activeShader.secondary

        ctx.strokeStyle = hexToRgba(
          strokeHex,
          isHeroRing ? 0.94 : 0.28 + (1 - norm) * 0.46
        )
        ctx.lineWidth = isHeroRing ? (isOverdrive ? 1.85 : 1.55) : 1.05
        ctx.stroke()

        const orbAngle = spin * 1.35 + i * 1.08
        const orbX = cx + Math.cos(orbAngle) * baseR
        const orbY =
          cy +
          Math.sin(orbAngle) *
            baseR *
            (activeShader.pattern === "singularity" ? 0.58 : 1)
        ctx.beginPath()
        ctx.arc(orbX, orbY, isHeroRing ? 3 : 2, 0, Math.PI * 2)
        ctx.fillStyle = isHeroRing || isOverdrive ? "#ff4d00" : "#f5f4f0"
        ctx.fill()
      }

      ctx.beginPath()
      const lxR = minDim * (0.13 + distortion * 0.12)
      const lyR = minDim * (0.11 + gravity * 0.1)
      const aFreq = Math.max(1, Math.round(ratios[2 % ratios.length] * 2))
      const bFreq = Math.max(2, Math.round(ratios[4 % ratios.length] * 2))
      for (let k = 0; k <= 90; k++) {
        const t = (k / 90) * Math.PI * 2
        const lx = cx + Math.sin(aFreq * t + phase * 0.9) * lxR
        const ly = cy + Math.sin(bFreq * t) * lyR
        if (k === 0) ctx.moveTo(lx, ly)
        else ctx.lineTo(lx, ly)
      }
      ctx.strokeStyle = isOverdrive
        ? "rgba(255, 77, 0, 0.85)"
        : "rgba(255, 77, 0, 0.55)"
      ctx.lineWidth = 1.15
      ctx.stroke()

      if (activeShader.pattern === "singularity") {
        ctx.beginPath()
        ctx.arc(cx, cy, minDim * 0.08, 0, Math.PI * 2)
        ctx.fillStyle = "#0b0b0c"
        ctx.fill()
        ctx.strokeStyle = "#ff4d00"
        ctx.lineWidth = 1.6
        ctx.stroke()
      } else {
        ctx.beginPath()
        ctx.arc(cx, cy, isOverdrive ? 6.5 : 4.2, 0, Math.PI * 2)
        ctx.fillStyle = "#ff4d00"
        ctx.fill()

        ctx.beginPath()
        ctx.arc(cx, cy, isOverdrive ? 12 : 9, 0, Math.PI * 2)
        ctx.strokeStyle = "rgba(245, 244, 240, 0.55)"
        ctx.lineWidth = 1
        ctx.stroke()
      }

      if (shockRef.current > 0) {
        const progress = 1 - shockRef.current
        const shockRadius = progress * Math.max(width, height) * 0.68
        ctx.beginPath()
        ctx.arc(cx, cy, shockRadius, 0, Math.PI * 2)
        ctx.strokeStyle = hexToRgba("#ff4d00", shockRef.current * 0.95)
        ctx.lineWidth = 1.5 + shockRef.current * 4
        ctx.stroke()

        ctx.beginPath()
        ctx.arc(cx, cy, shockRadius * 0.76, 0, Math.PI * 2)
        ctx.strokeStyle = hexToRgba("#f5f4f0", shockRef.current * 0.65)
        ctx.lineWidth = 1 + shockRef.current * 2
        ctx.stroke()
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame)
      }
    }

    if (reducedMotion) {
      redrawRef.current = () => renderFrame(performance.now())
    }
    rafId = requestAnimationFrame(renderFrame)

    return () => {
      redrawRef.current = null
      observer.disconnect()
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="orbital-canvas"
      aria-hidden="true"
    />
  )
}
