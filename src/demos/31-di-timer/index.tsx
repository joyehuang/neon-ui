"use client"

import { createAgent, type AgentComponent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Toggle } from "@ui-sdk/react/toggle"
import { useCallback, useEffect, useMemo, useState } from "react"
import { flushSync } from "react-dom"
import {
  DEFAULT_TIMER_SECONDS,
  DEMO_STEPS,
  DIAL_TICKS,
  SPRINT_SECONDS,
  TIMER_PRESETS,
  deriveTimerPhase,
  formatClock,
  isUrgentRemaining,
  type DemoStage,
} from "./data"
import {
  TimerIslandCompact,
  TimerIslandCompactTrigger,
  TimerIslandExpanded,
  TimerIslandPill,
  TimerIslandRoot,
  TimerIslandScrub,
} from "./parts"
import {
  createTimerIslandController,
  type TimerIslandReason,
} from "./timer-island"
import "./styles.css"

export type GalleryAgent = ReturnType<typeof createAgent>

export const meta = {
  id: "31-di-timer",
  number: "I09",
  title: "Dynamic Island · Perimeter Timer",
  subtitle:
    "Kinetic Braun × Apple Timer Dynamic Island with an SVG rounded-stadium perimeter ring sweeping around the black pill, draggable duration dial, Play/Pause morph, and International Orange final-5-second pulse.",
  inspiredBy: "Apple Timer Live Activity · Braun Clock",
  uiSdkBehaviors: [
    "definePrimitive (timer-island)",
    "createController",
    "slider slot (pointer + keyboard scrub)",
    "Button",
    "Toggle",
    "createAgent",
  ],
  agentHighlight:
    "An agent drives the entire timer-island primitive directly via setExpanded, setSeconds, start, pause, reset, triggerUrgent, playDemo, and stopDemo — or presses controls inside the expanded dial.",
} as const

function SandglassIcon() {
  return (
    <svg viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path
        d="M4.25 2.5h9.5M4.25 15.5h9.5M5.5 2.5v2.4c0 1.4 1.3 2.7 3.5 4.1 2.2-1.4 3.5-2.7 3.5-4.1V2.5M5.5 15.5v-2.4c0-1.4 1.3-2.7 3.5-4.1 2.2 1.4 3.5 2.7 3.5 4.1v2.4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [controller] = useState(() => createTimerIslandController())
  const [expanded, setExpanded] = useState<boolean>(false)
  const [seconds, setSeconds] = useState<number>(DEFAULT_TIMER_SECONDS)
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    DEFAULT_TIMER_SECONDS
  )
  const [running, setRunning] = useState<boolean>(false)
  const [completed, setCompleted] = useState<boolean>(false)
  const [demoActive, setDemoActive] = useState<boolean>(false)
  const [demoStage, setDemoStage] = useState<DemoStage>("idle")
  const [lastEvent, setLastEvent] = useState<string>("Ready · 25:00 Pomodoro")
  const [bridgeOpen, setBridgeOpen] = useState<boolean>(false)
  const [snapshotTick, setSnapshotTick] = useState<number>(0)

  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent

  const urgent = isUrgentRemaining(remainingSeconds, completed)
  const phase = deriveTimerPhase({
    running,
    completed,
    seconds,
    remainingSeconds,
  })

  const applySync = useCallback((source: string, update: () => void) => {
    if (source === "agent") {
      try {
        flushSync(update)
        return
      } catch {
        // Fall back to regular queued state update if already inside render.
      }
    }
    update()
  }, [])

  const handleExpandedChange = useCallback(
    (next: boolean, details: { reason: TimerIslandReason; source: string }) => {
      applySync(details.source, () => setExpanded(next))
      setSnapshotTick((tick) => tick + 1)
      if (details.reason === "escape-key") {
        setLastEvent("Collapsed via Escape")
      } else if (details.reason === "outside-press") {
        setLastEvent("Collapsed on outside tap")
      } else if (details.reason === "trigger-press") {
        setLastEvent(next ? "Expanded duration dial" : "Collapsed to perimeter pill")
      }
    },
    [applySync]
  )

  const handleSecondsChange = useCallback(
    (next: number, details: { reason: TimerIslandReason; source: string }) => {
      applySync(details.source, () => setSeconds(next))
      setSnapshotTick((tick) => tick + 1)
      if (details.reason === "pointer-scrub") {
        setLastEvent(`Dial scrubbed to ${formatClock(next)}`)
      } else if (details.reason === "keyboard-scrub") {
        setLastEvent(`Dial stepped to ${formatClock(next)}`)
      } else if (details.reason === "preset-select") {
        setLastEvent(`Preset selected · ${formatClock(next)}`)
      } else if (details.reason === "bump-minute") {
        setLastEvent(`Added +1m · ${formatClock(next)}`)
      }
    },
    [applySync]
  )

  const handleRemainingChange = useCallback(
    (next: number, details: { reason: TimerIslandReason; source: string }) => {
      applySync(details.source, () => setRemainingSeconds(next))
      if (details.reason === "urgent-trigger") {
        setLastEvent("Final 5s International Orange pulse armed")
      }
    },
    [applySync]
  )

  const handleRunningChange = useCallback(
    (next: boolean, details: { reason: TimerIslandReason; source: string }) => {
      applySync(details.source, () => setRunning(next))
      setSnapshotTick((tick) => tick + 1)
      if (details.reason === "timer-start") {
        setLastEvent("Countdown running")
      } else if (details.reason === "timer-pause") {
        setLastEvent("Countdown paused")
      }
    },
    [applySync]
  )

  const handleCompletedChange = useCallback(
    (next: boolean, details: { reason: TimerIslandReason; source: string }) => {
      applySync(details.source, () => setCompleted(next))
      setSnapshotTick((tick) => tick + 1)
      if (next) {
        setLastEvent("Completion chime ✓")
      }
    },
    [applySync]
  )

  const handleDemoActiveChange = useCallback(
    (next: boolean, details: { reason: TimerIslandReason; source: string }) => {
      applySync(details.source, () => setDemoActive(next))
      setSnapshotTick((tick) => tick + 1)
      setLastEvent(next ? "Choreographed sprint demo running" : "Demo stopped cleanly")
    },
    [applySync]
  )

  const handleDemoStageChange = useCallback(
    (next: DemoStage, details: { reason: TimerIslandReason; source: string }) => {
      applySync(details.source, () => setDemoStage(next))
    },
    [applySync]
  )

  const [mountedControls, setMountedControls] = useState<AgentComponent[]>([])

  const refreshControls = useCallback(() => {
    if (!activeAgent) {
      setMountedControls([])
      return
    }
    setMountedControls(
      activeAgent
        .snapshot()
        .filter((entry) => !entry.offPage && entry.component !== "more")
    )
  }, [activeAgent])

  useEffect(() => {
    refreshControls()
  }, [
    refreshControls,
    expanded,
    seconds,
    running,
    completed,
    demoActive,
    bridgeOpen,
    snapshotTick,
  ])

  useEffect(() => {
    if (!activeAgent) return
    const unsub = activeAgent.subscribe(refreshControls)
    return () => unsub()
  }, [activeAgent, refreshControls])

  const phaseLabel = useMemo(() => {
    if (completed) return "CHIME ✓"
    if (urgent) return "URGENT 5S"
    if (running) return "RUNNING"
    if (phase === "paused") return "PAUSED"
    return "STANDBY"
  }, [completed, urgent, running, phase])

  const compactStateText = useMemo(() => {
    if (completed) return "Complete ✓"
    if (urgent) return "Final 5s"
    if (running) return seconds <= 60 ? "Sprint Live" : "Focus Live"
    if (phase === "paused") return "Paused"
    return "Tap to Dial"
  }, [completed, urgent, running, seconds, phase])

  const readoutKicker = useMemo(() => {
    if (completed) return "Completion Chime ✓"
    if (urgent) return "Final 5s · Urgent Pulse"
    if (demoActive) return "Auto Choreography"
    if (running) return "Perimeter Ring Active"
    if (phase === "paused") return "Timer Paused"
    return "Braun Focus Dial"
  }, [completed, urgent, demoActive, running, phase])

  const stageHint = useMemo(() => {
    if (demoActive) {
      const currentStep = DEMO_STEPS.find((step) => step.id === demoStage)
      return currentStep
        ? `Demo ${currentStep.index}: ${currentStep.detail}`
        : "Playing choreographed perimeter sprint demo"
    }
    if (completed) return "Session complete ✓ · Press Start or Reset to run again"
    if (urgent) return "Final 5 seconds — International Orange perimeter alert pulsing"
    if (expanded) {
      return "Drag duration dial, pick a preset, or test Final 5s Urgent Pulse · Esc collapses"
    }
    return "Click compact pill to expand duration dial, or launch one-click Play Demo"
  }, [demoActive, demoStage, completed, urgent, expanded])

  const clockDisplay = formatClock(remainingSeconds)
  const progressPercent = Math.round(
    (completed ? 0 : remainingSeconds / Math.max(1, seconds)) * 100
  )

  return (
    <div
      className="demo-di-timer"
      data-expanded={expanded ? "" : undefined}
      data-phase={phase}
      data-urgent={urgent ? "" : undefined}
      data-completed={completed ? "" : undefined}
      data-demo={demoActive ? "" : undefined}
    >
      <div className="ti-studio-frame">
        <header
          className="ti-studio-bar"
          data-timer-keep-open=""
          data-agent-hidden=""
        >
          <div className="ti-studio-brand">
            <span className="ti-studio-code">{meta.number}</span>
            <h1 className="ti-studio-title">{meta.title}</h1>
          </div>

          <div className="ti-studio-actions">
            <span className="ti-phase-pill" data-phase={phase}>
              <span className="ti-phase-dot" aria-hidden="true" />
              {phaseLabel}
            </span>
            <button
              type="button"
              className="ti-micro-btn"
              aria-expanded={bridgeOpen}
              onClick={() => setBridgeOpen((open) => !open)}
            >
              {bridgeOpen
                ? "Hide Bridge"
                : `Bridge · ${mountedControls.length}`}
            </button>
          </div>
        </header>

        <section className="ti-stage" aria-label="Dynamic Island Timer Stage">
          <div className="ti-bezel-surface">
            <div className="ti-device-frame">
              <div className="ti-status-rail" aria-hidden="true">
                <span className="ti-status-time">09:41</span>
                <div className="ti-status-icons">
                  <span className="ti-signal-bars">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="ti-status-tag">
                    {urgent ? "ALERT" : running ? "LIVE" : "TIMER"}
                  </span>
                  <span className="ti-battery">
                    <span className="ti-battery-fill" />
                  </span>
                </div>
              </div>

              <div className="ti-notch-zone">
                <TimerIslandRoot
                  aria-label="Perimeter Timer Island"
                  className="ti-island-root"
                  controller={controller}
                  defaultSeconds={DEFAULT_TIMER_SECONDS}
                  onExpandedChange={handleExpandedChange}
                  onSecondsChange={handleSecondsChange}
                  onRemainingSecondsChange={handleRemainingChange}
                  onRunningChange={handleRunningChange}
                  onCompletedChange={handleCompletedChange}
                  onDemoActiveChange={handleDemoActiveChange}
                  onDemoStageChange={handleDemoStageChange}
                >
                  <TimerIslandPill className="ti-pill-shell">
                    {expanded ? (
                      <svg
                        className="ti-perimeter-svg"
                        viewBox="0 0 440 238"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <rect
                          className="ti-perimeter-track"
                          x="4"
                          y="4"
                          width="432"
                          height="230"
                          rx="30"
                          ry="30"
                          pathLength={100}
                        />
                        <rect
                          className="ti-perimeter-arc"
                          x="4"
                          y="4"
                          width="432"
                          height="230"
                          rx="30"
                          ry="30"
                          pathLength={100}
                        />
                      </svg>
                    ) : (
                      <svg
                        className="ti-perimeter-svg"
                        viewBox="0 0 256 52"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <rect
                          className="ti-perimeter-track"
                          x="4"
                          y="4"
                          width="248"
                          height="44"
                          rx="22"
                          ry="22"
                          pathLength={100}
                        />
                        <rect
                          className="ti-perimeter-arc"
                          x="4"
                          y="4"
                          width="248"
                          height="44"
                          rx="22"
                          ry="22"
                          pathLength={100}
                        />
                      </svg>
                    )}

                    <div className="ti-pill-inner">
                      <TimerIslandCompact className="ti-compact-panel">
                        <TimerIslandCompactTrigger
                          className="ti-compact-trigger"
                          aria-label="Expand Perimeter Timer"
                        >
                          <span className="ti-compact-left">
                            <span className="ti-sandglass" aria-hidden="true">
                              <SandglassIcon />
                            </span>
                            <span className="ti-compact-meta">
                              <span className="ti-compact-label">TIMER</span>
                              <span className="ti-compact-state">
                                {compactStateText}
                              </span>
                            </span>
                          </span>
                          <span className="ti-compact-clock" data-testid="compact-clock">
                            {clockDisplay}
                          </span>
                        </TimerIslandCompactTrigger>
                      </TimerIslandCompact>

                      <TimerIslandExpanded className="ti-expanded-panel">
                        <div className="ti-expanded-top">
                          <div className="ti-readout-block">
                            <span className="ti-readout-emblem" aria-hidden="true">
                              {completed ? (
                                <>
                                  <span className="ti-chime-rings" />
                                  <span className="ti-chime-check">✓</span>
                                </>
                              ) : (
                                <span className="ti-sandglass">
                                  <SandglassIcon />
                                </span>
                              )}
                            </span>
                            <div className="ti-readout-copy">
                              <span className="ti-readout-kicker">
                                {readoutKicker}
                              </span>
                              <output
                                className="ti-giant-clock"
                                aria-label="Timer Readout"
                                data-testid="expanded-clock"
                              >
                                {clockDisplay}
                              </output>
                            </div>
                          </div>

                          <div className="ti-top-actions">
                            <Button
                              className="ti-chip-btn"
                              onClick={() =>
                                controller.reset({ reason: "timer-reset" })
                              }
                            >
                              Reset
                            </Button>
                            <Button
                              className="ti-chip-btn"
                              onClick={() =>
                                controller.setExpanded(false, {
                                  reason: "trigger-press",
                                })
                              }
                            >
                              Collapse
                            </Button>
                          </div>
                        </div>

                        <div
                          className="ti-preset-row"
                          role="group"
                          aria-label="Timer Duration Presets"
                        >
                          {TIMER_PRESETS.map((preset) => (
                            <Button
                              key={preset.id}
                              className="ti-preset-btn"
                              data-active={
                                seconds === preset.seconds ? "" : undefined
                              }
                              onClick={() =>
                                controller.setSeconds(preset.seconds, {
                                  reason: "preset-select",
                                })
                              }
                            >
                              {preset.label}
                            </Button>
                          ))}
                        </div>

                        <div className="ti-scrub-zone">
                          <TimerIslandScrub
                            className="ti-scrub-bar"
                            aria-label="Duration Dial"
                          >
                            <div className="ti-scrub-track" aria-hidden="true">
                              <div className="ti-scrub-fill" />
                              <div className="ti-scrub-thumb" />
                            </div>
                          </TimerIslandScrub>
                          <div className="ti-scrub-ticks" aria-hidden="true">
                            {DIAL_TICKS.map((tick) => (
                              <span key={tick.seconds}>{tick.label}</span>
                            ))}
                          </div>
                        </div>

                        <div className="ti-controls-row">
                          <Toggle
                            aria-label="Start or Pause Timer"
                            className="ti-play-toggle"
                            pressed={running}
                            onPressedChange={(next) => {
                              if (next) {
                                controller.start({ reason: "timer-start" })
                              } else {
                                controller.pause({ reason: "timer-pause" })
                              }
                            }}
                          >
                            {(state) => (state.pressed ? "Pause" : "Start")}
                          </Toggle>

                          <Button
                            className="ti-bump-btn"
                            aria-label="Add 1 Minute (+1m)"
                            onClick={() =>
                              controller.bumpMinutes(1, {
                                reason: "bump-minute",
                              })
                            }
                          >
                            +1m
                          </Button>

                          <Button
                            className="ti-urgent-btn"
                            onClick={() =>
                              controller.triggerUrgent({
                                reason: "urgent-trigger",
                              })
                            }
                          >
                            Test Final 5s Urgent Pulse
                          </Button>
                        </div>
                      </TimerIslandExpanded>
                    </div>
                  </TimerIslandPill>
                </TimerIslandRoot>
              </div>
            </div>

            <div className="ti-stage-footer">
              <p className="ti-stage-hint">{stageHint}</p>
              <div className="ti-telemetry-line">
                <span>
                  RING <strong>{progressPercent}%</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  DIAL <strong>{formatClock(seconds)}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>{lastEvent}</span>
              </div>
            </div>
          </div>
        </section>

        <section
          className="ti-desk-bar"
          aria-label="Timer Choreography Controls"
          data-timer-keep-open=""
        >
          <div className="ti-desk-top">
            <div className="ti-demo-cta-group">
              <Button
                className="ti-play-demo-btn"
                data-active={demoActive ? "" : undefined}
                onClick={() => {
                  if (demoActive) {
                    controller.stopDemo({ reason: "demo-stop" })
                  } else {
                    controller.playDemo({ reason: "demo-play" })
                  }
                }}
              >
                <span aria-hidden="true">{demoActive ? "■" : "▶"}</span>
                {demoActive ? "Stop" : "Play Demo"}
              </Button>
              <span className="ti-desk-label" data-agent-hidden="">
                BRAUN DN-09 · PERIMETER CHOREOGRAPHY
              </span>
            </div>

            <div className="ti-quick-keys" data-agent-hidden="">
              <button
                type="button"
                className="ti-key-btn"
                data-active={!expanded ? "" : undefined}
                onClick={() =>
                  controller.setExpanded(false, { reason: "trigger-press" })
                }
              >
                Compact Pill
              </button>
              <button
                type="button"
                className="ti-key-btn"
                data-active={expanded ? "" : undefined}
                onClick={() =>
                  controller.setExpanded(true, { reason: "trigger-press" })
                }
              >
                Expanded Dial
              </button>
              <button
                type="button"
                className="ti-key-btn"
                onClick={() => {
                  controller.setSeconds(SPRINT_SECONDS, {
                    reason: "preset-select",
                  })
                  controller.setExpanded(false, { reason: "trigger-press" })
                  controller.start({ reason: "timer-start" })
                }}
              >
                Run 15s Sprint
              </button>
              <button
                type="button"
                className="ti-key-btn"
                data-tone="orange"
                onClick={() =>
                  controller.triggerUrgent({ reason: "urgent-trigger" })
                }
              >
                Final 5s Pulse
              </button>
              <button
                type="button"
                className="ti-key-btn"
                onClick={() => {
                  controller.setSeconds(DEFAULT_TIMER_SECONDS, {
                    reason: "timer-reset",
                  })
                  controller.reset({ reason: "timer-reset" })
                }}
              >
                Reset 25:00
              </button>
            </div>
          </div>

          <div className="ti-choreo-strip" data-agent-hidden="">
            {DEMO_STEPS.map((step) => (
              <div
                key={step.id}
                className="ti-choreo-step"
                data-active={demoStage === step.id ? "" : undefined}
              >
                <div className="ti-choreo-step-head">
                  <span className="ti-choreo-num">{step.index}</span>
                  <span>{step.label}</span>
                </div>
                <span className="ti-choreo-desc">{step.detail}</span>
              </div>
            ))}
          </div>
        </section>

        {bridgeOpen && (
          <aside
            className="ti-bridge-drawer"
            aria-label="Agent Bridge Telemetry"
            data-timer-keep-open=""
            data-agent-hidden=""
          >
            <div className="ti-bridge-head">
              <span className="ti-bridge-title">
                agent.snapshot() · {mountedControls.length} mounted controls
              </span>
            </div>
            <pre className="ti-bridge-pre">
              {JSON.stringify(mountedControls, null, 2)}
            </pre>
          </aside>
        )}
      </div>
    </div>
  )
}
