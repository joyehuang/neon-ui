"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Toggle } from "@ui-sdk/react/toggle"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  DEFAULT_POSITION_SEC,
  DEFAULT_VOLUME,
  DEMO_CHOREOGRAPHY_STEPS,
  MAX_VOLUME,
  MIN_VOLUME,
  VINYL_TRACKS,
  VOLUME_STEP,
  formatSeconds,
  type DemoStep,
  type VinylTrack,
} from "./data"
import {
  RepeatStepButton,
  VinylCompactPanel,
  VinylExpandedPanel,
  VinylIdlePanel,
  VinylIslandChassis,
  VinylIslandRoot,
  VinylPillTrigger,
  VinylScrubber,
} from "./parts"
import "./styles.css"
import {
  createVinylIslandController,
  type VinylChangeReason,
  type VinylIslandMode,
  type VinylNudgeDirection,
} from "./vinyl-island"

export type GalleryAgent = ReturnType<typeof createAgent>

export const meta = {
  id: "26-di-vinyl",
  number: "I04",
  title: "Dynamic Island · Vinyl Spectrum",
  subtitle:
    "Tactile Teenage Engineering TP-7 × Apple Music Dynamic Island with a spinning micro vinyl disc, live 2D Canvas 6-bar spectrum, pointer-draggable scrub waveform, track-skip horizontal spring recoil, and bindRepeat hold-to-step volume.",
  inspiredBy: "Apple Music Island · Teenage Engineering TP-7",
  uiSdkBehaviors: [
    "definePrimitive (reveals: true)",
    "bindRepeat (hold-to-step volume)",
    "animateIn / animateOut",
    "Button",
    "Toggle",
    "createAgent",
  ],
  agentHighlight:
    "agent.act() penetrates the collapsed vinyl pill via reveals: true to switch tracks, seek playback, or step volume directly on the mini-turntable.",
} as const

type SpectrumProps = {
  readonly variant: "compact" | "expanded"
  readonly playing: boolean
  readonly volume: number
  readonly scrubbing: boolean
  readonly track: VinylTrack
}

function SpectrumCanvas({
  variant,
  playing,
  volume,
  scrubbing,
  track,
}: SpectrumProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const liveRef = useRef({ playing, volume, scrubbing, track })

  useEffect(() => {
    liveRef.current = { playing, volume, scrubbing, track }
  }, [playing, volume, scrubbing, track])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const cssWidth = variant === "compact" ? 42 : 46
    const cssHeight = variant === "compact" ? 20 : 22
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(cssWidth * dpr)
    canvas.height = Math.round(cssHeight * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const barCount = 6
    const gap = 3
    const barWidth = (cssWidth - gap * (barCount - 1)) / barCount
    const levels = new Float32Array(barCount).fill(0.14)
    let rafId = 0

    const draw = (now: number) => {
      const { playing: isPlaying, volume: vol, scrubbing: isScrub, track: active } =
        liveRef.current
      ctx.clearRect(0, 0, cssWidth, cssHeight)

      const t = now * 0.0048
      const gain = isPlaying ? 0.24 + (vol / 100) * 0.76 : 0

      for (let i = 0; i < barCount; i++) {
        let target = 0.12
        if (isPlaying || isScrub) {
          const w = active.spectrumWeights[i]
          const phase = active.spectrumPhase + i * 1.17
          const primary = Math.sin(t * (1.25 + i * 0.22) + phase) * 0.5 + 0.5
          const harmonic =
            Math.cos(t * (2.35 - i * 0.14) + phase * 1.7) * 0.5 + 0.5
          const energy = (primary * 0.62 + harmonic * 0.38) * w
          const boost = isScrub ? 0.85 : gain
          target = Math.max(0.16, Math.min(1, 0.18 + energy * boost * 0.88))
        }

        const ease = target > levels[i] ? 0.34 : 0.16
        levels[i] += (target - levels[i]) * ease

        const h = Math.max(2.2, levels[i] * (cssHeight - 2))
        const x = i * (barWidth + gap)
        const y = cssHeight - h
        const radius = Math.min(barWidth / 2, h / 2)

        const gradient = ctx.createLinearGradient(0, y, 0, cssHeight)
        if (isPlaying || isScrub) {
          gradient.addColorStop(0, i % 2 === 0 ? "#34d399" : "#ffffff")
          gradient.addColorStop(0.55, "#e4e4e7")
          gradient.addColorStop(1, "rgba(255, 255, 255, 0.68)")
        } else {
          gradient.addColorStop(0, "rgba(255, 255, 255, 0.45)")
          gradient.addColorStop(1, "rgba(255, 255, 255, 0.25)")
        }

        ctx.fillStyle = gradient
        ctx.beginPath()
        if (typeof ctx.roundRect === "function") {
          ctx.roundRect(x, y, barWidth, h, radius)
        } else {
          ctx.rect(x, y, barWidth, h)
        }
        ctx.fill()
      }

      rafId = window.requestAnimationFrame(draw)
    }

    rafId = window.requestAnimationFrame(draw)
    return () => {
      window.cancelAnimationFrame(rafId)
    }
  }, [variant])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={
        variant === "compact"
          ? "dv-spectrum-canvas dv-spectrum-canvas-compact"
          : "dv-spectrum-canvas dv-spectrum-canvas-expanded"
      }
    />
  )
}

const VOLUME_LED_THRESHOLDS = [12, 24, 36, 48, 60, 72, 84, 96] as const

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [controller] = useState(() => createVinylIslandController())
  const [mode, setMode] = useState<VinylIslandMode>("compact")
  const [playing, setPlaying] = useState<boolean>(true)
  const [trackIndex, setTrackIndex] = useState<number>(0)
  const [position, setPosition] = useState<number>(DEFAULT_POSITION_SEC)
  const [volume, setVolume] = useState<number>(DEFAULT_VOLUME)
  const [nudge, setNudge] = useState<VinylNudgeDirection>(null)
  const [scrubbing, setScrubbing] = useState<boolean>(false)
  const [volumeHolding, setVolumeHolding] = useState<boolean>(false)
  const [demoRunning, setDemoRunning] = useState<boolean>(false)
  const [demoStepIndex, setDemoStepIndex] = useState<number>(-1)
  const [agentFlash, setAgentFlash] = useState<boolean>(false)
  const [lastEvent, setLastEvent] = useState<string>(
    "Click pill to expand · Drag waveform to scrub · Hold −/+ volume"
  )
  const [agentLog, setAgentLog] = useState<string>(
    "Ready · collapse pill & run agent.act() via reveals: true"
  )
  const [agentOk, setAgentOk] = useState<boolean>(false)

  const demoTimersRef = useRef<number[]>([])
  const demoRafRef = useRef<number | null>(null)
  const positionRef = useRef<number>(DEFAULT_POSITION_SEC)

  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent

  const activeTrack = VINYL_TRACKS[trackIndex] ?? VINYL_TRACKS[0]
  const currentDemoStep: DemoStep | null =
    demoStepIndex >= 0 ? (DEMO_CHOREOGRAPHY_STEPS[demoStepIndex] ?? null) : null

  const clearDemoSchedulers = useCallback(() => {
    for (const id of demoTimersRef.current) {
      window.clearTimeout(id)
    }
    demoTimersRef.current = []
    if (demoRafRef.current !== null) {
      window.cancelAnimationFrame(demoRafRef.current)
      demoRafRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      clearDemoSchedulers()
    }
  }, [clearDemoSchedulers])

  useEffect(() => {
    positionRef.current = position
  }, [position])

  useEffect(() => {
    if (!playing || mode === "idle" || demoRunning || scrubbing) return
    const timer = window.setInterval(() => {
      const next = positionRef.current + 0.5
      controller.seek(next >= activeTrack.durationSec ? 0 : next, {
        reason: "imperative",
      })
    }, 500)
    return () => window.clearInterval(timer)
  }, [playing, mode, demoRunning, scrubbing, activeTrack.durationSec, controller])

  useEffect(() => {
    if (!agentFlash) return
    const timer = window.setTimeout(() => setAgentFlash(false), 1200)
    return () => window.clearTimeout(timer)
  }, [agentFlash])

  const startDemoChoreography = useCallback(() => {
    clearDemoSchedulers()
    setDemoStepIndex(0)
    setLastEvent("Demo · Idle sleep notch")

    controller.selectTrack(0, { reason: "demo-step" })
    controller.setPlaying(false, { reason: "demo-step" })
    controller.setMode("idle", { reason: "demo-step" })

    const schedule = (delayMs: number, fn: () => void) => {
      const id = window.setTimeout(fn, delayMs)
      demoTimersRef.current.push(id)
    }

    schedule(900, () => {
      setDemoStepIndex(1)
      setLastEvent("Demo · Compact Spin · 6-bar 2D Canvas spectrum")
      controller.setMode("compact", { reason: "demo-step" })
      controller.seek(43, { reason: "demo-step" })
      controller.setPlaying(true, { reason: "demo-step" })
    })

    schedule(2100, () => {
      setDemoStepIndex(2)
      setLastEvent("Demo · Expand Turntable · 460×218")
      controller.setExpanded(true, { reason: "demo-step" })
    })

    schedule(3200, () => {
      setDemoStepIndex(3)
      setLastEvent("Demo · Scrubbing waveform 18% → 64%")
      const duration = VINYL_TRACKS[0].durationSec
      const startSec = Math.round(duration * 0.18)
      const endSec = Math.round(duration * 0.64)
      let startTs: number | null = null
      const sweepMs = 1350

      const stepSweep = (now: number) => {
        if (startTs === null) startTs = now
        const progress = Math.min(1, Math.max(0, (now - startTs) / sweepMs))
        const eased = 1 - (1 - progress) * (1 - progress)
        const sec = startSec + (endSec - startSec) * eased
        controller.seek(sec, { reason: "demo-step" })
        if (progress < 1) {
          demoRafRef.current = window.requestAnimationFrame(stepSweep)
        } else {
          demoRafRef.current = null
        }
      }
      demoRafRef.current = window.requestAnimationFrame(stepSweep)
    })

    schedule(4850, () => {
      if (demoRafRef.current !== null) {
        window.cancelAnimationFrame(demoRafRef.current)
        demoRafRef.current = null
      }
      setDemoStepIndex(4)
      setLastEvent("Demo · Next Track · horizontal spring nudge recoil!")
      controller.nextTrack({ reason: "demo-step" })
      controller.seek(62, { reason: "demo-step" })
    })

    schedule(6150, () => {
      setDemoStepIndex(5)
      setLastEvent("Demo · Pause spin-down · platter angle held")
      controller.setPlaying(false, { reason: "demo-step" })
    })

    schedule(7450, () => {
      setDemoStepIndex(6)
      setLastEvent("Demo · Resume spin & collapse to compact pill")
      controller.setPlaying(true, { reason: "demo-step" })
      controller.setExpanded(false, { reason: "demo-step" })
    })

    schedule(8600, () => {
      clearDemoSchedulers()
      setDemoStepIndex(-1)
      controller.stopDemo({ reason: "demo-stop" })
      setLastEvent("Choreography complete · click pill or scrub live")
    })
  }, [clearDemoSchedulers, controller])

  const handleDemoRunningChange = useCallback(
    (next: boolean, details: { reason: VinylChangeReason }) => {
      setDemoRunning(next)
      if (!next) {
        clearDemoSchedulers()
        setDemoStepIndex(-1)
        if (details.reason === "demo-stop") {
          setLastEvent("Demo stopped · interactive control restored")
        }
      } else {
        startDemoChoreography()
      }
    },
    [clearDemoSchedulers, startDemoChoreography]
  )

  const handleToggleDemo = useCallback(() => {
    if (demoRunning) {
      controller.stopDemo({ reason: "demo-stop" })
    } else {
      controller.playDemo({ reason: "demo-step" })
    }
  }, [controller, demoRunning])

  const handleModeChange = useCallback(
    (next: VinylIslandMode, details: { reason: VinylChangeReason }) => {
      setMode(next)
      if (details.reason === "trigger-press") {
        setLastEvent(
          next === "expanded"
            ? "Expanded mini-turntable (460×218)"
            : "Collapsed to compact vinyl pill (272×44)"
        )
      } else if (details.reason === "escape-key") {
        setLastEvent("Collapsed via Escape")
      }
    },
    []
  )

  const handlePlayingChange = useCallback(
    (next: boolean, details: { reason: VinylChangeReason }) => {
      setPlaying(next)
      if (details.reason !== "demo-step") {
        setLastEvent(
          next
            ? "Platter spinning · 33⅓ RPM"
            : "Platter paused · angle locked via animation-play-state"
        )
      }
    },
    []
  )

  const handleTrackIndexChange = useCallback(
    (next: number, details: { reason: VinylChangeReason }) => {
      const target = VINYL_TRACKS[next] ?? VINYL_TRACKS[0]
      setTrackIndex(next)
      if (details.reason === "track-next") {
        setLastEvent(`Spring nudge → ${target.artist} · ${target.title}`)
      } else if (details.reason === "track-prev") {
        setLastEvent(`Spring nudge ← ${target.artist} · ${target.title}`)
      } else if (details.reason === "track-select") {
        setLastEvent(`Loaded sleeve ${target.indexLabel} · ${target.title}`)
      }
    },
    []
  )

  const handlePositionChange = useCallback(
    (next: number, details: { reason: VinylChangeReason }) => {
      positionRef.current = next
      setPosition(next)
      if (details.reason === "scrub-drag") {
        setLastEvent(`Scrubbed waveform → ${formatSeconds(next)}`)
      } else if (details.reason === "scrub-key") {
        setLastEvent(`Keyboard seek → ${formatSeconds(next)}`)
      }
    },
    []
  )

  const handleVolumeChange = useCallback(
    (next: number, details: { reason: VinylChangeReason }) => {
      setVolume(next)
      if (details.reason === "volume-step") {
        setLastEvent(`Volume ${next}% (bindRepeat)`)
      }
    },
    []
  )

  const handleStepVolume = useCallback(
    (delta: number) => {
      const changed = controller.stepVolume(delta, { reason: "volume-step" })
      return changed !== false
    },
    [controller]
  )

  const runAgentMission = useCallback(async () => {
    if (!activeAgent) return
    if (demoRunning) {
      controller.stopDemo({ reason: "demo-stop" })
    }
    if (mode !== "compact") {
      controller.setMode("compact", { reason: "imperative" })
    }
    const started = performance.now()
    const result = await activeAgent.act({
      steps: [
        { ref: "Next Track", action: "press" },
        { ref: "Volume Up", action: "press" },
      ],
    })
    const elapsed = Math.max(1, Math.round(performance.now() - started))
    if (result.ok) {
      setAgentOk(true)
      setAgentFlash(true)
      setAgentLog(
        `OK (${elapsed}ms) · reveals: true expanded pill → Next Track + Volume Up`
      )
      setLastEvent("Agent penetrated collapsed pill via reveals: true")
    } else {
      setAgentOk(false)
      setAgentLog(`Refused: ${result.error?.message ?? "Unknown error"}`)
    }
  }, [activeAgent, controller, demoRunning, mode])

  const statusText = useMemo(() => {
    if (demoRunning && currentDemoStep) {
      return `DEMO ${currentDemoStep.index}/${DEMO_CHOREOGRAPHY_STEPS.length}`
    }
    if (mode === "idle") return "IDLE · PARKED"
    return `${mode.toUpperCase()} · ${playing ? "33⅓ RPM" : "PAUSED"}`
  }, [demoRunning, currentDemoStep, mode, playing])

  const remainingSec = Math.max(0, activeTrack.durationSec - position)

  return (
    <div
      className="demo-di-vinyl"
      data-mode={mode}
      data-agent-flash={agentFlash ? "" : undefined}
    >
      <div className="dv-studio">
        <header className="dv-header">
          <div className="dv-brand">
            <span className="dv-badge">{meta.number}</span>
            <div className="dv-title-block">
              <h2 className="dv-title">{meta.title}</h2>
              <p className="dv-sub">{meta.inspiredBy}</p>
            </div>
          </div>

          <div className="dv-header-actions">
            <span
              className="dv-status-chip"
              data-playing={playing && mode !== "idle" ? "" : undefined}
              data-demo={demoRunning ? "" : undefined}
            >
              <span className="dv-status-dot" aria-hidden="true" />
              {statusText}
            </span>

            <Button
              className="dv-keycap-btn dv-demo-btn"
              data-running={demoRunning ? "" : undefined}
              onClick={handleToggleDemo}
            >
              {demoRunning ? "■ Stop" : "▶ Play Demo"}
            </Button>

            <Button
              className="dv-keycap-btn"
              onClick={runAgentMission}
            >
              Agent: Switch &amp; Boost
            </Button>
          </div>
        </header>

        <section className="dv-stage-card" aria-label="Dynamic Island Hardware Stage">
          <div className="dv-bezel-surface">
            <div className="dv-device-frame">
              <div className="dv-status-rail" aria-hidden="true">
                <span className="dv-status-time">09:41</span>
                <div className="dv-status-icons">
                  <span className="dv-status-tag">TP-7</span>
                  <span className="dv-signal-bars">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="dv-battery">
                    <span className="dv-battery-fill" />
                  </span>
                </div>
              </div>

              <div className="dv-notch-zone">
                <VinylIslandRoot
                  aria-label="Vinyl Dynamic Island"
                  className="dv-island-root"
                  controller={controller}
                  defaultMode="compact"
                  defaultPlaying={true}
                  defaultTrackIndex={0}
                  defaultPosition={DEFAULT_POSITION_SEC}
                  defaultVolume={DEFAULT_VOLUME}
                  defaultDemoRunning={false}
                  onModeChange={handleModeChange}
                  onPlayingChange={handlePlayingChange}
                  onTrackIndexChange={handleTrackIndexChange}
                  onPositionChange={handlePositionChange}
                  onVolumeChange={handleVolumeChange}
                  onDemoRunningChange={handleDemoRunningChange}
                  onNudgeChange={setNudge}
                  onScrubbingChange={setScrubbing}
                >
                  <VinylIslandChassis className="dv-chassis">
                    <VinylIdlePanel className="dv-idle-panel">
                      <span className="dv-idle-lens" aria-hidden="true" />
                      <span className="dv-idle-dot" aria-hidden="true" />
                    </VinylIdlePanel>

                    <VinylCompactPanel className="dv-compact-panel">
                      <VinylPillTrigger
                        className="dv-pill-trigger"
                        aria-label="Expand Vinyl Turntable"
                      >
                        <span className="dv-compact-left">
                          <span
                            className="dv-disc dv-disc-mini"
                            data-playing={playing ? "" : undefined}
                            data-sleeve={activeTrack.sleeveTone}
                            aria-hidden="true"
                          >
                            <span className="dv-disc-label">
                              <span className="dv-disc-spindle" />
                            </span>
                          </span>
                          <span className="dv-compact-copy">
                            <span className="dv-compact-title">
                              {activeTrack.title}
                            </span>
                            <span className="dv-compact-artist">
                              {activeTrack.artist}
                            </span>
                          </span>
                        </span>

                        <SpectrumCanvas
                          variant="compact"
                          playing={playing}
                          volume={volume}
                          scrubbing={false}
                          track={activeTrack}
                        />
                      </VinylPillTrigger>
                    </VinylCompactPanel>

                    <VinylExpandedPanel
                      className="dv-expanded-panel"
                      data-playing={playing ? "" : undefined}
                    >
                      <div className="dv-deck-top">
                        <div
                          className="dv-platter-bay"
                          data-playing={playing ? "" : undefined}
                          aria-hidden="true"
                        >
                          <div
                            className="dv-disc dv-disc-full"
                            data-playing={playing ? "" : undefined}
                            data-sleeve={activeTrack.sleeveTone}
                          >
                            <div className="dv-disc-label">
                              <span className="dv-disc-spindle" />
                            </div>
                          </div>
                          <div className="dv-tonearm">
                            <span className="dv-tonearm-pivot" />
                            <span className="dv-tonearm-stem" />
                            <span className="dv-tonearm-head" />
                          </div>
                        </div>

                        <div className="dv-track-meta">
                          <span className="dv-track-eyebrow">
                            <span className="dv-rpm-dot" aria-hidden="true" />
                            {playing ? "33⅓ RPM" : "PAUSED"} · {activeTrack.bpm} BPM ·{" "}
                            {activeTrack.catalog}
                          </span>
                          <h3 className="dv-track-title">{activeTrack.title}</h3>
                          <p className="dv-track-artist">
                            {activeTrack.artist} · {activeTrack.label}
                          </p>
                        </div>

                        <div className="dv-top-right">
                          <SpectrumCanvas
                            variant="expanded"
                            playing={playing}
                            volume={volume}
                            scrubbing={scrubbing}
                            track={activeTrack}
                          />
                          <Button
                            className="dv-collapse-btn"
                            aria-label="Collapse Turntable"
                            onClick={() =>
                              controller.setExpanded(false, {
                                reason: "trigger-press",
                              })
                            }
                          >
                            ▴
                          </Button>
                        </div>
                      </div>

                      <div className="dv-scrub-row">
                        <span className="dv-timecode">
                          {formatSeconds(position)}
                        </span>
                        <VinylScrubber
                          className="dv-scrubber"
                          aria-label="Track Playback Position"
                        >
                          <div
                            className="dv-waveform-layer dv-waveform-base"
                            aria-hidden="true"
                          >
                            {activeTrack.waveform.map((amp, idx) => (
                              <span
                                key={`${activeTrack.id}-base-${idx}`}
                                className="dv-wave-bar"
                                data-amp={amp}
                              />
                            ))}
                          </div>
                          <div
                            className="dv-waveform-layer dv-waveform-fill"
                            aria-hidden="true"
                          >
                            {activeTrack.waveform.map((amp, idx) => (
                              <span
                                key={`${activeTrack.id}-fill-${idx}`}
                                className="dv-wave-bar"
                                data-amp={amp}
                              />
                            ))}
                          </div>
                          <span className="dv-scrub-needle-track" aria-hidden="true">
                            <span className="dv-scrub-needle" />
                          </span>
                        </VinylScrubber>
                        <span className="dv-timecode dv-timecode-end">
                          -{formatSeconds(remainingSec)}
                        </span>
                      </div>

                      <div className="dv-controls-row">
                        <div className="dv-transport">
                          <Button
                            className="dv-transport-btn"
                            aria-label="Previous Track"
                            onClick={() =>
                              controller.prevTrack({ reason: "track-prev" })
                            }
                          >
                            ⏮
                          </Button>

                          <Toggle
                            className="dv-play-toggle"
                            aria-label="Play / Pause"
                            pressed={playing}
                            onPressedChange={(next) =>
                              controller.setPlaying(next, {
                                reason: "toggle-play",
                              })
                            }
                          >
                            {playing ? "❚❚" : "▶"}
                          </Toggle>

                          <Button
                            className="dv-transport-btn"
                            aria-label="Next Track"
                            onClick={() =>
                              controller.nextTrack({ reason: "track-next" })
                            }
                          >
                            ⏭
                          </Button>
                        </div>

                        <div className="dv-volume-rig">
                          <RepeatStepButton
                            className="dv-vol-btn"
                            aria-label="Volume Down"
                            disabled={volume <= MIN_VOLUME}
                            onStep={() => handleStepVolume(-VOLUME_STEP)}
                            onHoldChange={setVolumeHolding}
                          >
                            −
                          </RepeatStepButton>

                          <div className="dv-vol-meter" aria-hidden="true">
                            <span className="dv-vol-leds">
                              {VOLUME_LED_THRESHOLDS.map((threshold) => (
                                <span
                                  key={threshold}
                                  className="dv-vol-led"
                                  data-lit={volume >= threshold ? "" : undefined}
                                  data-peak={threshold >= 84 ? "" : undefined}
                                />
                              ))}
                            </span>
                            <span className="dv-vol-value">{volume}%</span>
                          </div>

                          <RepeatStepButton
                            className="dv-vol-btn"
                            aria-label="Volume Up"
                            disabled={volume >= MAX_VOLUME}
                            onStep={() => handleStepVolume(VOLUME_STEP)}
                            onHoldChange={setVolumeHolding}
                          >
                            +
                          </RepeatStepButton>
                        </div>
                      </div>
                    </VinylExpandedPanel>
                  </VinylIslandChassis>
                </VinylIslandRoot>
              </div>
            </div>

            <div className="dv-stage-footer">
              <div
                className="dv-caption-pill"
                data-demo={demoRunning ? "" : undefined}
              >
                {currentDemoStep ? (
                  <>
                    <span className="dv-caption-step">
                      {currentDemoStep.index}/{DEMO_CHOREOGRAPHY_STEPS.length} ·{" "}
                      {currentDemoStep.label}
                    </span>
                    <span>— {currentDemoStep.detail}</span>
                  </>
                ) : (
                  <span>{lastEvent}</span>
                )}
              </div>

              <div className="dv-mode-bar" role="group" aria-label="Island Mode">
                <Button
                  className="dv-mode-btn"
                  data-active={mode === "idle" ? "" : undefined}
                  onClick={() =>
                    controller.setMode("idle", { reason: "trigger-press" })
                  }
                >
                  Mode: Idle
                </Button>
                <Button
                  className="dv-mode-btn"
                  data-active={mode === "compact" ? "" : undefined}
                  onClick={() =>
                    controller.setMode("compact", { reason: "trigger-press" })
                  }
                >
                  Mode: Compact
                </Button>
                <Button
                  className="dv-mode-btn"
                  data-active={mode === "expanded" ? "" : undefined}
                  onClick={() =>
                    controller.setMode("expanded", { reason: "trigger-press" })
                  }
                >
                  Mode: Deck
                </Button>
              </div>
            </div>
          </div>
        </section>

        <section className="dv-deck-grid" aria-label="Turntable Hardware Console">
          <div className="dv-panel-card">
            <div className="dv-panel-head">
              <h3 className="dv-panel-eyebrow">Archival Sleeves</h3>
              <span className="dv-panel-tag">
                {activeTrack.indexLabel} / 03
              </span>
            </div>
            <div className="dv-track-list">
              {VINYL_TRACKS.map((track, idx) => (
                <Button
                  key={track.id}
                  className="dv-track-btn"
                  data-active={idx === trackIndex ? "" : undefined}
                  aria-label={`Load ${track.title} by ${track.artist}`}
                  onClick={() => {
                    const nudgeDir =
                      idx > trackIndex
                        ? "next"
                        : idx < trackIndex
                          ? "prev"
                          : undefined
                    controller.selectTrack(idx, {
                      reason:
                        nudgeDir === "next"
                          ? "track-next"
                          : nudgeDir === "prev"
                            ? "track-prev"
                            : "track-select",
                    })
                  }}
                >
                  <span className="dv-track-btn-left">
                    <span
                      className="dv-sleeve-swatch"
                      data-sleeve={track.sleeveTone}
                      aria-hidden="true"
                    />
                    <span className="dv-track-btn-copy">
                      <span className="dv-track-btn-title">
                        {track.indexLabel} · {track.title}
                      </span>
                      <span className="dv-track-btn-artist">
                        {track.artist} · {track.catalog}
                      </span>
                    </span>
                  </span>
                  <span className="dv-track-btn-dur">
                    {formatSeconds(track.durationSec)}
                  </span>
                </Button>
              ))}
            </div>
          </div>

          <div className="dv-panel-card">
            <div className="dv-panel-head">
              <h3 className="dv-panel-eyebrow">Platter Telemetry</h3>
              <span className="dv-panel-tag">
                {volumeHolding ? "REPEAT HOLD" : "LIVE"}
              </span>
            </div>
            <div className="dv-telemetry-grid">
              <div className="dv-metric">
                <span className="dv-metric-label">Platter RPM</span>
                <span className="dv-metric-val">
                  {playing && mode !== "idle" ? "33.3 RPM" : "0.0 RPM"}
                </span>
              </div>
              <div className="dv-metric">
                <span className="dv-metric-label">Timecode</span>
                <span className="dv-metric-val">
                  {formatSeconds(position)} / {formatSeconds(activeTrack.durationSec)}
                </span>
              </div>
              <div className="dv-metric" data-hot={volumeHolding ? "" : undefined}>
                <span className="dv-metric-label">Output Gain</span>
                <span className="dv-metric-val">{volume}%</span>
              </div>
              <div className="dv-metric" data-hot={nudge ? "" : undefined}>
                <span className="dv-metric-label">Spring Nudge</span>
                <span className="dv-metric-val">
                  {nudge === "next"
                    ? "NEXT +13px"
                    : nudge === "prev"
                      ? "PREV −13px"
                      : "CENTER"}
                </span>
              </div>
            </div>
            <div className="dv-choreo-strip" aria-hidden="true">
              {DEMO_CHOREOGRAPHY_STEPS.map((step, idx) => (
                <span
                  key={step.id}
                  className="dv-choreo-pill"
                  data-current={idx === demoStepIndex ? "" : undefined}
                >
                  {step.index}. {step.label}
                </span>
              ))}
            </div>
          </div>

          <div className="dv-panel-card">
            <div className="dv-panel-head">
              <h3 className="dv-panel-eyebrow">ui-sdk Agent Bridge</h3>
              <span className="dv-panel-tag">reveals: true</span>
            </div>
            <p className="dv-agent-desc">
              {meta.agentHighlight}
            </p>
            <div
              className="dv-agent-log"
              role="status"
              aria-label="Agent Bridge Status"
              data-ok={agentOk ? "" : undefined}
            >
              {agentLog}
            </div>
            <div className="dv-agent-btn-row">
              <Button
                className="dv-keycap-btn"
                onClick={runAgentMission}
              >
                Run Collapsed Penetration
              </Button>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
