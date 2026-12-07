"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { useEffect, useRef, useState } from "react"
import {
  getVoicePreset,
  parseTranscriptTokens,
  PHASE_LABELS,
  VOICE_PRESETS,
  type VoicePhase,
  type VoicePreset,
  type VoicePresetId,
} from "./data"
import {
  VoiceIslandPreset,
  VoiceIslandPresets,
  VoiceIslandReceipt,
  VoiceIslandRoot,
  VoiceIslandShell,
  VoiceIslandTokens,
  VoiceIslandTranscript,
  VoiceIslandTrigger,
  VoiceIslandWave,
} from "./parts"
import "./styles.css"
import {
  createVoiceIslandController,
  type VoiceIslandReason,
} from "./voice-island"

export const meta = {
  id: "37-di-voice",
  number: "I15",
  title: "Dynamic Island · Fluid Voice Ribbon",
  subtitle:
    "Obsidian acoustic Dynamic Island driven by a Canvas 2D 3-harmonic pearl, amber, and emerald wave that streams live word-by-word voice transcripts into executable DevOps command chips.",
  inspiredBy: "Apple Siri Ribbon · Wispr Flow · Dynamic Island",
  uiSdkBehaviors: [
    "definePrimitive",
    "bindHold",
    "createRovingFocus",
    "createController",
    "Button",
    "createAgent",
    "data-agent-confirm",
  ],
  agentHighlight:
    "Drives the Fluid Voice Island primitive through startListening, selectPreset, playDemo, stopDemo, and reset while gating Execute Command behind data-agent-confirm before dispatching DevOps operations.",
} as const

type RibbonLayer = {
  readonly stroke: string
  readonly fill: string
  readonly freqA: number
  readonly freqB: number
  readonly speed: number
  readonly ampScale: number
  readonly lineWidth: number
  readonly phaseOffset: number
}

const HARMONIC_RIBBONS: readonly RibbonLayer[] = [
  {
    stroke: "rgba(34, 197, 94, 0.45)",
    fill: "rgba(34, 197, 94, 0.08)",
    freqA: 1.75,
    freqB: 3.35,
    speed: 1.45,
    ampScale: 0.72,
    lineWidth: 1.4,
    phaseOffset: -1.1,
  },
  {
    stroke: "rgba(245, 158, 11, 0.55)",
    fill: "rgba(245, 158, 11, 0.09)",
    freqA: 2.25,
    freqB: 4.15,
    speed: 1.85,
    ampScale: 0.86,
    lineWidth: 1.6,
    phaseOffset: 0.85,
  },
  {
    stroke: "rgba(255, 255, 255, 0.88)",
    fill: "rgba(255, 255, 255, 0.11)",
    freqA: 2.65,
    freqB: 4.9,
    speed: 2.25,
    ampScale: 1,
    lineWidth: 1.9,
    phaseOffset: 0,
  },
]

function targetAmplitudeForPhase(phase: VoicePhase, holding: boolean): number {
  if (holding) return 0.92
  switch (phase) {
    case "dormant":
      return 0.1
    case "listening":
      return 0.78
    case "transcribing":
      return 0.82
    case "parsed":
      return 0.28
    case "dispatched":
      return 0.18
  }
}

function drawHarmonicFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  amplitude: number,
  phase: VoicePhase
) {
  ctx.clearRect(0, 0, width, height)
  const midY = height * 0.5
  const maxSwing = Math.max(4, height * 0.38)
  const samples = Math.max(48, Math.min(120, Math.round(width / 6)))

  ctx.beginPath()
  ctx.moveTo(0, midY)
  ctx.lineTo(width, midY)
  ctx.strokeStyle =
    phase === "dispatched"
      ? "rgba(34, 197, 94, 0.22)"
      : "rgba(255, 255, 255, 0.09)"
  ctx.lineWidth = 1
  ctx.stroke()

  for (const ribbon of HARMONIC_RIBBONS) {
    const isEmeraldDispatched =
      phase === "dispatched" && ribbon.stroke.startsWith("rgba(34,")
    const effectiveScale = isEmeraldDispatched
      ? ribbon.ampScale * 1.45
      : ribbon.ampScale
    const ribbonAmp = maxSwing * amplitude * effectiveScale

    ctx.beginPath()
    ctx.moveTo(0, midY)
    for (let i = 0; i <= samples; i++) {
      const t = i / samples
      const x = t * width
      const envelope = Math.pow(Math.sin(Math.PI * t), 1.85)
      const w1 = Math.sin(
        t * Math.PI * 2 * ribbon.freqA - time * ribbon.speed + ribbon.phaseOffset
      )
      const w2 =
        0.48 *
        Math.sin(
          t * Math.PI * 2 * ribbon.freqB +
            time * (ribbon.speed * 0.72) +
            ribbon.phaseOffset * 1.6
        )
      const y = midY + (w1 + w2) * 0.68 * ribbonAmp * envelope
      ctx.lineTo(x, y)
    }
    ctx.lineTo(width, midY)
    ctx.closePath()
    ctx.fillStyle = ribbon.fill
    ctx.fill()

    ctx.beginPath()
    for (let i = 0; i <= samples; i++) {
      const t = i / samples
      const x = t * width
      const envelope = Math.pow(Math.sin(Math.PI * t), 1.85)
      const w1 = Math.sin(
        t * Math.PI * 2 * ribbon.freqA - time * ribbon.speed + ribbon.phaseOffset
      )
      const w2 =
        0.48 *
        Math.sin(
          t * Math.PI * 2 * ribbon.freqB +
            time * (ribbon.speed * 0.72) +
            ribbon.phaseOffset * 1.6
        )
      const y = midY + (w1 + w2) * 0.68 * ribbonAmp * envelope
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = isEmeraldDispatched
      ? "rgba(34, 197, 94, 0.82)"
      : ribbon.stroke
    ctx.lineWidth = ribbon.lineWidth
    ctx.lineJoin = "round"
    ctx.lineCap = "round"
    ctx.stroke()
  }

  // Secondary counter-phase pearl filament keeps the ribbon legible at low amplitude.
  ctx.beginPath()
  for (let i = 0; i <= samples; i++) {
    const t = i / samples
    const x = t * width
    const envelope = Math.pow(Math.sin(Math.PI * t), 2.1)
    const y =
      midY -
      Math.sin(t * Math.PI * 5.2 + time * 1.9) *
        maxSwing *
        amplitude *
        0.34 *
        envelope
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.strokeStyle = "rgba(255, 255, 255, 0.28)"
  ctx.lineWidth = 1
  ctx.stroke()
}

function AcousticRibbonCanvas({
  phase,
  visibleWords,
  holding,
}: {
  phase: VoicePhase
  visibleWords: number
  holding: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const liveRef = useRef({
    phase,
    holding,
    wordPulse: 0,
    lastWords: visibleWords,
  })

  useEffect(() => {
    const state = liveRef.current
    if (visibleWords > state.lastWords) {
      state.wordPulse = 0.42
    }
    state.lastWords = visibleWords
    state.phase = phase
    state.holding = holding
  }, [phase, visibleWords, holding])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    // jsdom returns null from getContext("2d"); exit cleanly without scheduling rAF.
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    let rafId = 0
    let disposed = false
    let currentAmp = targetAmplitudeForPhase(
      liveRef.current.phase,
      liveRef.current.holding
    )
    let elapsed = 0
    let lastStamp = performance.now()

    const syncSize = () => {
      const cssWidth = Math.max(160, Math.round(canvas.clientWidth || 540))
      const cssHeight = Math.max(16, Math.round(canvas.clientHeight || 56))
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const backingWidth = Math.round(cssWidth * dpr)
      const backingHeight = Math.round(cssHeight * dpr)
      if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
        canvas.width = backingWidth
        canvas.height = backingHeight
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      return { width: cssWidth, height: cssHeight }
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    if (reducedMotion) {
      const { width, height } = syncSize()
      drawHarmonicFrame(
        ctx,
        width,
        height,
        1.2,
        targetAmplitudeForPhase(liveRef.current.phase, liveRef.current.holding),
        liveRef.current.phase
      )
      return
    }

    const renderFrame = (now: number) => {
      if (disposed) return
      const dt = Math.min(0.05, Math.max(0.004, (now - lastStamp) / 1000))
      lastStamp = now
      elapsed += dt

      const live = liveRef.current
      const cadence =
        live.phase === "listening" || live.phase === "transcribing" || live.holding
          ? 0.14 * Math.sin(elapsed * 7.4) + 0.08 * Math.sin(elapsed * 13.2)
          : 0
      live.wordPulse *= 0.9
      const target = Math.min(
        1.15,
        Math.max(
          0.08,
          targetAmplitudeForPhase(live.phase, live.holding) +
            cadence +
            live.wordPulse
        )
      )
      currentAmp += (target - currentAmp) * 0.16

      const { width, height } = syncSize()
      drawHarmonicFrame(ctx, width, height, elapsed, currentAmp, live.phase)
      rafId = requestAnimationFrame(renderFrame)
    }

    rafId = requestAnimationFrame(renderFrame)
    return () => {
      disposed = true
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="dv-wave-canvas"
      width={540}
      height={56}
      aria-hidden="true"
    />
  )
}

function MicIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="7" y="2.75" width="6" height="9.5" rx="3" />
      <path d="M4.5 9.75a5.5 5.5 0 0 0 11 0" />
      <path d="M10 15.25v2.25M7.25 17.5h5.5" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
    </svg>
  )
}

function statusHeadingForPhase(phase: VoicePhase, holding: boolean): string {
  if (holding) return "Hold Active · Capturing"
  switch (phase) {
    case "dormant":
      return "Acoustic Orb"
    case "listening":
      return "Listening · 48 kHz"
    case "transcribing":
      return "Live Transcript"
    case "parsed":
      return "Command Ready"
    case "dispatched":
      return "Receipt Confirmed"
  }
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [controller] = useState(() => createVoiceIslandController())
  const [lastSource, setLastSource] = useState("ready")
  const [lastReceipt, setLastReceipt] = useState<string>(
    "Awaiting voice command"
  )

  void agent

  const handlePhaseChange = (
    _nextPhase: VoicePhase,
    details: ChangeDetails<VoiceIslandReason>
  ) => {
    setLastSource(details.source)
  }

  const handlePresetChange = (
    _nextPreset: VoicePresetId,
    details: ChangeDetails<VoiceIslandReason>
  ) => {
    setLastSource(details.source)
  }

  const handleExecute = (
    preset: VoicePreset,
    details: ChangeDetails<VoiceIslandReason>
  ) => {
    setLastSource(details.source)
    setLastReceipt(`${preset.runId} · ${preset.receiptDetail}`)
  }

  return (
    <div className="demo-di-voice">
      <VoiceIslandRoot
        aria-label="Fluid Voice Island"
        controller={controller}
        defaultPresetId="deploy-canary"
        onPhaseChange={handlePhaseChange}
        onPresetChange={handlePresetChange}
        onExecute={handleExecute}
        className="dv-stage"
      >
        {(state) => {
          const activePreset = getVoicePreset(state.presetId)
          const streamedWords =
            state.phase === "parsed" || state.phase === "dispatched"
              ? activePreset.words
              : activePreset.words.slice(0, state.visibleWords)
          const parsedTokens = parseTranscriptTokens(
            activePreset,
            state.visibleWords,
            state.phase
          )
          const showBody =
            state.phase === "listening" ||
            state.phase === "transcribing" ||
            state.phase === "parsed"
          const isDispatched = state.phase === "dispatched"

          return (
            <>
              <header className="dv-topbar">
                <div className="dv-title-block">
                  <p className="dv-eyebrow">
                    I15 · Fluid Acoustic Wave &amp; Command Parser
                  </p>
                  <p className="dv-hint">
                    Hold mic trigger or pick a phrase to stream voice tokens ·
                    Esc to reset
                  </p>
                </div>

                <div className="dv-transport">
                  <span className="dv-phase-badge">
                    <span className="dv-phase-dot" aria-hidden="true" />
                    {PHASE_LABELS[state.phase]}
                  </span>

                  <Button
                    className="dv-play-btn"
                    data-playing={state.demoPlaying ? "" : undefined}
                    onClick={() => {
                      if (state.demoPlaying) {
                        controller.stopDemo()
                      } else {
                        controller.playDemo()
                      }
                    }}
                  >
                    <span aria-hidden="true">
                      {state.demoPlaying ? "■" : "▶"}
                    </span>
                    {state.demoPlaying ? "Stop Demo" : "Play Demo"}
                  </Button>

                  <Button
                    className="dv-reset-btn"
                    disabled={state.phase === "dormant" && !state.demoPlaying}
                    focusableWhenDisabled
                    onClick={() => controller.reset()}
                  >
                    Reset Session
                  </Button>
                </div>
              </header>

              <section
                className="dv-hardware-frame"
                aria-label="Acoustic Island Studio Frame"
              >
                <div className="dv-status-rail" aria-hidden="true">
                  <span className="dv-status-time">09:41</span>
                  <span className="dv-status-center">
                    DYNAMIC ISLAND · 3-HARMONIC DSP
                  </span>
                  <span className="dv-status-right">
                    <span className="dv-mic-indicator">
                      <span className="dv-mic-led" />
                      <span>PCM 48kHz</span>
                    </span>
                    <span>100%</span>
                  </span>
                </div>

                <div className="dv-island-well">
                  <VoiceIslandShell className="dv-island">
                    <div className="dv-island-head">
                      <div className="dv-island-id">
                        <span className="dv-orb-dot" aria-hidden="true" />
                        <span className="dv-island-label">
                          {statusHeadingForPhase(state.phase, state.holding)}
                        </span>
                      </div>
                      <span className="dv-island-meta">
                        {state.phase === "dormant"
                          ? "Hold / Tap"
                          : isDispatched
                            ? `${activePreset.runId} · ${activePreset.latencyMs}ms`
                            : activePreset.confidence}
                      </span>
                    </div>

                    <VoiceIslandWave className="dv-wave-slot">
                      <AcousticRibbonCanvas
                        phase={state.phase}
                        visibleWords={state.visibleWords}
                        holding={state.holding}
                      />
                    </VoiceIslandWave>

                    {showBody ? (
                      <>
                        <VoiceIslandTranscript className="dv-transcript">
                          {streamedWords.length > 0 ? (
                            <>
                              {streamedWords.map((word, index) => (
                                <span
                                  key={`${activePreset.id}-${index}-${word}`}
                                  className="dv-word"
                                >
                                  {word}
                                </span>
                              ))}
                              {state.phase === "transcribing" ? (
                                <span className="dv-caret" aria-hidden="true" />
                              ) : null}
                            </>
                          ) : (
                            <span className="dv-transcript-placeholder">
                              Listening for DevOps intent…
                            </span>
                          )}
                        </VoiceIslandTranscript>

                        {parsedTokens.length > 0 ? (
                          <VoiceIslandTokens
                            className="dv-tokens"
                            aria-label="Parsed Command Tokens"
                          >
                            {parsedTokens.map((token) => (
                              <span
                                key={`${activePreset.id}-${token.id}`}
                                className="dv-token-chip"
                                data-tone={token.tone}
                              >
                                <span className="dv-token-key">
                                  {token.key}:
                                </span>
                                <span className="dv-token-val">
                                  {token.value}
                                </span>
                              </span>
                            ))}
                          </VoiceIslandTokens>
                        ) : null}

                        <div className="dv-command-footer">
                          <span className="dv-cli-preview">
                            <span
                              className="dv-cli-prompt"
                              aria-hidden="true"
                            >
                              $
                            </span>
                            <code>{activePreset.cli}</code>
                          </span>
                          <div className="dv-footer-actions">
                            <Button
                              className="dv-ghost-btn"
                              onClick={() => controller.reset()}
                            >
                              Discard Draft
                            </Button>
                            <Button
                              className="dv-exec-btn"
                              data-agent-confirm={activePreset.confirmMessage}
                              onClick={() => controller.executeCommand()}
                            >
                              Execute Command
                            </Button>
                          </div>
                        </div>
                      </>
                    ) : null}

                    <VoiceIslandReceipt className="dv-receipt">
                      <div className="dv-receipt-main">
                        <span
                          className="dv-receipt-badge"
                          aria-hidden="true"
                        >
                          <CheckIcon />
                        </span>
                        <div className="dv-receipt-copy">
                          <p className="dv-receipt-title">
                            {activePreset.receiptTitle}
                          </p>
                          <p className="dv-receipt-detail">
                            {activePreset.receiptDetail}
                          </p>
                        </div>
                      </div>
                      <Button
                        className="dv-ghost-btn"
                        onClick={() => controller.reset()}
                      >
                        Clear Receipt
                      </Button>
                    </VoiceIslandReceipt>
                  </VoiceIslandShell>
                </div>

                <div className="dv-deck">
                  <VoiceIslandTrigger
                    className="dv-mic-trigger"
                    aria-label="Hold to Speak Microphone"
                  >
                    <span className="dv-mic-icon-wrap" aria-hidden="true">
                      <MicIcon />
                    </span>
                    <span className="dv-mic-copy">
                      <span className="dv-mic-title">
                        {state.holding
                          ? "Keep Holding…"
                          : state.phase === "listening" ||
                              state.phase === "transcribing"
                            ? "Listening Live"
                            : "Hold to Speak"}
                      </span>
                      <span className="dv-mic-sub">
                        Hold or tap · Space / Enter
                      </span>
                    </span>
                  </VoiceIslandTrigger>

                  <VoiceIslandPresets
                    className="dv-presets"
                    aria-label="Voice Command Presets"
                  >
                    {VOICE_PRESETS.map((preset) => (
                      <VoiceIslandPreset
                        key={preset.id}
                        value={preset.id}
                        className="dv-preset-btn"
                      >
                        <span className="dv-preset-quote">
                          &ldquo;{preset.utterance}&rdquo;
                        </span>
                        <span className="dv-preset-tag">{preset.tag}</span>
                      </VoiceIslandPreset>
                    ))}
                  </VoiceIslandPresets>
                </div>
              </section>

              <footer className="dv-bottombar">
                <div className="dv-telemetry-group">
                  <span className="dv-telemetry-pill">
                    Harmonics: <strong>Pearl · Amber · Emerald</strong>
                  </span>
                  <span className="dv-telemetry-pill">
                    Source: <strong>{lastSource}</strong>
                  </span>
                  <span className="dv-telemetry-pill">
                    Dispatches: <strong>{state.dispatchCount}</strong>
                  </span>
                </div>
                <span>{lastReceipt}</span>
              </footer>
            </>
          )
        }}
      </VoiceIslandRoot>
    </div>
  )
}
