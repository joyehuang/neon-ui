"use client"

import { useEffect, useRef } from "react"
import {
  clipProgressAt,
  DEFAULT_TRACKS,
  formatTimecode,
  isClipActiveAt,
  TIMELINE_DURATION,
  type TimelineClip,
} from "./types"

type KineticStageProps = {
  clips: TimelineClip[]
  playhead: number
  playing: boolean
  lastSource: string
  stagedActive: boolean
}

export function KineticStage({
  clips,
  playhead,
  playing,
  lastSource,
  stagedActive,
}: KineticStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)

  const activeClips = clips.filter((clip) => isClipActiveAt(clip, playhead))
  const activeTypo = activeClips.find((clip) => clip.track === "typography")
  const activeShader = activeClips.find((clip) => clip.track === "shader")
  const activeCamera = activeClips.find((clip) => clip.track === "camera")
  const activeBass = activeClips.find((clip) => clip.track === "audio")

  const typoProgress = activeTypo ? clipProgressAt(activeTypo, playhead) : 0
  const shaderProgress = activeShader ? clipProgressAt(activeShader, playhead) : 0
  const cameraProgress = activeCamera ? clipProgressAt(activeCamera, playhead) : 0
  const bassProgress = activeBass ? clipProgressAt(activeBass, playhead) : 0

  const zoomFactor = activeCamera
    ? activeCamera.effect === "camera-zoom"
      ? 1 + Math.sin(cameraProgress * Math.PI) * 0.16 * activeCamera.intensity
      : 1 + 0.06 * activeCamera.intensity
    : 1

  const tiltDeg = activeCamera
    ? activeCamera.effect === "dutch-tilt"
      ? Math.sin(cameraProgress * Math.PI * 2) * 3.8 * activeCamera.intensity
      : Math.cos(cameraProgress * Math.PI) * 1.1
    : 0

  const bassPulse = activeBass
    ? activeBass.effect === "sub-bass-drop"
      ? Math.abs(Math.sin(bassProgress * Math.PI * 6)) * activeBass.intensity
      : Math.abs(Math.sin(bassProgress * Math.PI * 14)) *
        0.65 *
        activeBass.intensity
    : 0

  const headline = activeTypo?.headline ?? "STANDBY // TIMELINE"
  const subline = activeTypo
    ? `${activeTypo.title} · ${(typoProgress * 100).toFixed(0)}%`
    : "Scrub timeline or trigger an agent cut"

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    el.style.setProperty("--stage-zoom", zoomFactor.toFixed(3))
    el.style.setProperty("--stage-tilt", `${tiltDeg.toFixed(2)}deg`)
    el.style.setProperty("--stage-progress", typoProgress.toFixed(3))
    el.style.setProperty("--stage-pulse", bassPulse.toFixed(3))
    el.style.setProperty(
      "--stage-letter-spacing",
      `${(0.02 + typoProgress * 0.1).toFixed(3)}em`
    )
  }, [zoomFactor, tiltDeg, typoProgress, bassPulse])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    let frameId = 0
    let phase = playhead * 0.18

    const renderFrame = () => {
      const width = canvas.width
      const height = canvas.height
      const cx = width / 2
      const cy = height / 2

      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = "#09090b"
      ctx.fillRect(0, 0, width, height)

      ctx.fillStyle = "rgba(255, 255, 255, 0.018)"
      for (let y = 0; y < height; y += 4) {
        ctx.fillRect(0, y, width, 1)
      }

      ctx.strokeStyle = "rgba(245, 240, 230, 0.05)"
      ctx.lineWidth = 1
      ctx.beginPath()
      const ruleStep = 64 * zoomFactor
      const ruleOffset = (((phase * 8) % ruleStep) + ruleStep) % ruleStep
      for (let x = ruleOffset; x < width; x += ruleStep) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, height)
      }
      ctx.stroke()

      ctx.strokeStyle = "rgba(245, 240, 230, 0.08)"
      ctx.beginPath()
      ctx.moveTo(32, cy)
      ctx.lineTo(width - 32, cy)
      ctx.stroke()

      if (activeShader) {
        const isPrism = activeShader.effect === "chromatic-prism"
        const strands = isPrism ? 8 : 6
        for (let s = 0; s < strands; s++) {
          const norm = s / Math.max(1, strands - 1)
          const offset = (norm - 0.5) * 44
          const isAccent = isPrism && s === Math.floor(strands / 2)
          ctx.strokeStyle = isAccent
            ? "rgba(255, 59, 48, 0.58)"
            : s % 2 === 0
              ? `rgba(245, 240, 230, ${(0.12 + (1 - Math.abs(norm - 0.5)) * 0.24).toFixed(3)})`
              : `rgba(161, 161, 170, ${(0.1 + norm * 0.16).toFixed(3)})`
          ctx.lineWidth = isAccent ? 1.5 : 1
          ctx.beginPath()
          for (let x = 28; x <= width - 28; x += 6) {
            const t = (x - 28) / (width - 56)
            const env = Math.sin(t * Math.PI)
            const primary =
              Math.sin(
                t * Math.PI * (2.5 + (isPrism ? 1.6 : 0.8)) +
                  phase * (1.1 + norm * 0.4) +
                  shaderProgress * 4.2 +
                  s * 0.65
              ) *
              (28 + bassPulse * 26) *
              env
            const secondary =
              Math.cos(t * Math.PI * 5 - phase * 1.4 + s) *
              (isPrism ? 14 : 7) *
              env
            const y = cy + offset * env + primary + secondary
            if (x === 28) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          }
          ctx.stroke()
        }

        const count = isPrism ? 34 : 22
        for (let p = 0; p < count; p++) {
          const seed = p * 1.6180339
          const px =
            ((seed * 217 + phase * (18 + (p % 5) * 6)) % (width - 64)) + 32
          const t = (px - 32) / (width - 64)
          const env = Math.sin(t * Math.PI)
          const py =
            cy +
            Math.sin(t * Math.PI * 3.2 + phase + seed) * 58 * env +
            Math.cos(phase * 0.7 + seed * 2) * 18
          const r = p % 7 === 0 ? 2.1 : 1.25
          ctx.fillStyle =
            isPrism && p % 6 === 0
              ? "rgba(255, 59, 48, 0.78)"
              : "rgba(245, 240, 230, 0.45)"
          ctx.beginPath()
          ctx.arc(px, py, r, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      if (activeBass) {
        const ringCount = activeBass.effect === "sub-bass-drop" ? 4 : 5
        for (let r = 0; r < ringCount; r++) {
          const progress = (bassProgress * 2.2 + r / ringCount) % 1
          const radius = 34 + progress * Math.min(width, height) * 0.64
          const alpha = (1 - progress) * (0.42 + bassPulse * 0.34)
          ctx.strokeStyle =
            r === 0
              ? `rgba(255, 59, 48, ${alpha.toFixed(3)})`
              : `rgba(245, 240, 230, ${(alpha * 0.55).toFixed(3)})`
          ctx.lineWidth = r === 0 ? 1.5 : 1
          ctx.beginPath()
          ctx.arc(cx, cy, radius, 0, Math.PI * 2)
          ctx.stroke()
        }

        const tickCount = 64
        const tickGap = (width - 64) / tickCount
        for (let b = 0; b < tickCount; b++) {
          const norm = b / tickCount
          const env = Math.sin(norm * Math.PI)
          const amp =
            Math.abs(Math.sin(phase * 3.1 + b * 0.42)) *
            (14 + bassPulse * 34) *
            env
          ctx.fillStyle =
            b % 8 === 0
              ? "rgba(255, 59, 48, 0.72)"
              : "rgba(245, 240, 230, 0.28)"
          ctx.fillRect(32 + b * tickGap, height - 10 - amp, 1.5, amp)
        }
      }

      if (activeCamera) {
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate((tiltDeg * Math.PI) / 180)
        const boxW = (width * 0.72) / zoomFactor
        const boxH = (height * 0.66) / zoomFactor
        const arm = 18
        ctx.strokeStyle = "rgba(214, 194, 159, 0.52)"
        ctx.lineWidth = 1.25
        ctx.beginPath()
        ctx.moveTo(-boxW / 2, -boxH / 2 + arm)
        ctx.lineTo(-boxW / 2, -boxH / 2)
        ctx.lineTo(-boxW / 2 + arm, -boxH / 2)

        ctx.moveTo(boxW / 2 - arm, -boxH / 2)
        ctx.lineTo(boxW / 2, -boxH / 2)
        ctx.lineTo(boxW / 2, -boxH / 2 + arm)

        ctx.moveTo(-boxW / 2, boxH / 2 - arm)
        ctx.lineTo(-boxW / 2, boxH / 2)
        ctx.lineTo(-boxW / 2 + arm, boxH / 2)

        ctx.moveTo(boxW / 2 - arm, boxH / 2)
        ctx.lineTo(boxW / 2, boxH / 2)
        ctx.lineTo(boxW / 2, boxH / 2 - arm)
        ctx.stroke()

        ctx.strokeStyle = "rgba(255, 59, 48, 0.48)"
        ctx.beginPath()
        ctx.moveTo(-7, 0)
        ctx.lineTo(7, 0)
        ctx.moveTo(0, -7)
        ctx.lineTo(0, 7)
        ctx.stroke()
        ctx.restore()
      }

      if (activeTypo) {
        const sweepX = typoProgress * width
        const scanGrad = ctx.createLinearGradient(sweepX - 72, 0, sweepX + 72, 0)
        scanGrad.addColorStop(0, "rgba(245, 240, 230, 0)")
        scanGrad.addColorStop(0.5, "rgba(245, 240, 230, 0.085)")
        scanGrad.addColorStop(1, "rgba(245, 240, 230, 0)")
        ctx.fillStyle = scanGrad
        ctx.fillRect(sweepX - 72, 0, 144, height)

        ctx.strokeStyle = "rgba(255, 59, 48, 0.35)"
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(sweepX, 0)
        ctx.lineTo(sweepX, height)
        ctx.stroke()
      }

      if (playing) {
        phase += 0.038
        frameId = requestAnimationFrame(renderFrame)
      }
    }

    renderFrame()
    return () => {
      if (frameId) cancelAnimationFrame(frameId)
    }
  }, [
    playhead,
    playing,
    activeTypo,
    activeShader,
    activeCamera,
    activeBass,
    typoProgress,
    shaderProgress,
    cameraProgress,
    bassProgress,
    zoomFactor,
    tiltDeg,
    bassPulse,
  ])

  return (
    <section
      ref={stageRef}
      className="kt-stage"
      aria-label="Kinetic Motion Preview Stage"
      data-playing={playing ? "" : undefined}
      data-typo-effect={activeTypo?.effect ?? "idle"}
      data-shader-effect={activeShader?.effect ?? "idle"}
      data-camera-effect={activeCamera?.effect ?? "idle"}
      data-bass-effect={activeBass?.effect ?? "idle"}
      data-staged={stagedActive ? "" : undefined}
    >
      <canvas
        ref={canvasRef}
        className="kt-stage-canvas"
        width={1120}
        height={320}
        aria-hidden="true"
      />

      <div className="kt-stage-hud">
        <div className="kt-stage-hud-left">
          <span className="kt-hud-badge" data-live={playing ? "" : undefined}>
            <span className="kt-rec-dot" aria-hidden="true" />
            {playing ? "LIVE RENDER" : "SCRUB PREVIEW"}
          </span>
          <span className="kt-hud-timecode">
            {formatTimecode(playhead)} / {formatTimecode(TIMELINE_DURATION)}
          </span>
          {stagedActive && (
            <span className="kt-hud-badge" data-staged-pill="">
              AI CUT PREVIEW
            </span>
          )}
        </div>

        <div className="kt-stage-hud-right">
          <span className="kt-source-badge" data-source={lastSource}>
            source: {lastSource}
          </span>
        </div>
      </div>

      <div className="kt-stage-typo-viewport">
        <div className="kt-stage-typo-rig">
          <p className="kt-stage-kicker">
            {activeClips.length > 0
              ? `0${activeClips.length} ACTIVE TRACK${activeClips.length > 1 ? "S" : ""}`
              : "00 ACTIVE CUES"}
          </p>
          <h2 className="kt-stage-headline" data-text={headline}>
            {headline}
          </h2>
          <p className="kt-stage-subline">{subline}</p>
        </div>
      </div>

      <div className="kt-stage-cue-bar">
        {DEFAULT_TRACKS.map((track) => {
          const hit = activeClips.find((clip) => clip.track === track.id)
          return (
            <span
              key={track.id}
              className="kt-cue-pill"
              data-tone={track.tone}
              data-active={hit ? "" : undefined}
            >
              <span className="kt-cue-dot" aria-hidden="true" />
              <strong>{track.shortLabel}</strong>
              <span className="kt-cue-title">{hit ? hit.title : "Idle"}</span>
            </span>
          )
        })}
      </div>
    </section>
  )
}
