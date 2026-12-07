"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import {
  computeTelemetry,
  DEMO_STEPS,
  RELEASE_ACTIVE,
  RELEASE_ROLLBACK,
  TRAFFIC_SPLITS,
  type DemoStepId,
  type FlipFace,
  type TrafficSplit,
} from "./data"
import {
  createFlipIslandController,
  type FlipIslandReason,
} from "./flip-island"
import {
  FlipIslandBack,
  FlipIslandCard,
  FlipIslandFront,
  FlipIslandPanel,
  FlipIslandPill,
  FlipIslandRoot,
} from "./parts"
import "./styles.css"

export const meta = {
  id: "27-di-flip",
  number: "I05",
  title: "Dynamic Island · 3D Origami Flip",
  subtitle:
    "Dual-sided obsidian Dynamic Island that expands into a perspective(1100px) 3D Y-axis origami card with diagonal bevel sheen sweep, live horizontal drag-to-flip rotation, production telemetry front face, and rollback controls back face.",
  inspiredBy: "Apple Passbook Flip · Rauno 3D Micro-UI",
  uiSdkBehaviors: [
    "definePrimitive",
    "reveals: true",
    "Switch",
    "SegmentedControl",
    "Button",
    "data-agent-confirm",
    "createAgent",
  ],
  agentHighlight:
    "Penetrates the collapsed or front-facing 3D Dynamic Island via reveals: true to flip to Back Controls, arm Canary Lock, and set Traffic Split in one agent.act() call, while gating Instant Rollback behind data-agent-confirm.",
} as const

function FlipIcon() {
  return (
    <svg
      className="df-btn-icon"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12.5 5.2A5.2 5.2 0 0 0 3.4 6" />
      <path d="M12.8 2.6v2.9h-2.9" />
      <path d="M3.5 10.8a5.2 5.2 0 0 0 9.1-.8" />
      <path d="M3.2 13.4v-2.9h2.9" />
    </svg>
  )
}

function ChevronIcon() {
  return (
    <svg
      className="df-pill-chevron"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m4.25 6.25 3.75 3.75 3.75-3.75" />
    </svg>
  )
}

function DragArrowsIcon() {
  return (
    <svg
      className="df-drag-icon"
      viewBox="0 0 20 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 2.5 1.5 6 5 9.5" />
      <path d="M15 2.5 18.5 6 15 9.5" />
      <path d="M2.5 6h15" />
    </svg>
  )
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [controller] = useState(() => createFlipIslandController())
  const stageRef = useRef<HTMLDivElement | null>(null)
  const mountedRef = useRef(true)

  const [expanded, setExpanded] = useState(false)
  const [face, setFace] = useState<FlipFace>("front")
  const [demoPlaying, setDemoPlaying] = useState(false)
  const [demoStep, setDemoStep] = useState<DemoStepId>("idle")
  const [canaryLock, setCanaryLock] = useState(false)
  const [trafficSplit, setTrafficSplit] = useState<TrafficSplit>("10%")
  const [rolledBack, setRolledBack] = useState(false)
  const [lastEvent, setLastEvent] = useState("Ready · v2.14.0 nominal on fra1")
  const [lastSource, setLastSource] = useState("ready")

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const telemetry = useMemo(
    () => computeTelemetry({ split: trafficSplit, canaryLock, rolledBack }),
    [trafficSplit, canaryLock, rolledBack]
  )

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    el.style.setProperty("--throughput-pct", `${telemetry.throughputPct}%`)
  }, [telemetry.throughputPct])

  const syncFromAgent = useCallback(
    (source: string, apply: () => void) => {
      if (!mountedRef.current) return
      if (source === "agent") {
        // Flush synchronously so reveals: true can immediately query controls on the flipped face.
        try {
          flushSync(apply)
        } catch {
          apply()
        }
        return
      }
      apply()
    },
    []
  )

  const handleExpandedChange = useCallback(
    (next: boolean, details: ChangeDetails<FlipIslandReason>) => {
      syncFromAgent(details.source, () => {
        setExpanded(next)
        setLastSource(details.source)
        if (details.reason === "escape-key") {
          setLastEvent("Collapsed via Escape")
        } else if (details.reason !== "demo-sequence") {
          setLastEvent(
            next
              ? "Expanded 3D Origami Flip Card"
              : "Collapsed to Compact Pill"
          )
        }
      })
    },
    [syncFromAgent]
  )

  const handleFaceChange = useCallback(
    (next: FlipFace, details: ChangeDetails<FlipIslandReason>) => {
      syncFromAgent(details.source, () => {
        setFace(next)
        setLastSource(details.source)
        if (details.reason === "drag-flip") {
          setLastEvent(
            next === "back"
              ? "Swiped 3D card → Back Controls (180°)"
              : "Swiped 3D card → Front Telemetry (0°)"
          )
        } else if (details.reason !== "demo-sequence") {
          setLastEvent(
            next === "back"
              ? "Flipped to Back Controls (180°)"
              : "Flipped to Front Telemetry (0°)"
          )
        }
      })
    },
    [syncFromAgent]
  )

  const handleDemoPlayingChange = useCallback(
    (playing: boolean, details: ChangeDetails<FlipIslandReason>) => {
      syncFromAgent(details.source, () => {
        setDemoPlaying(playing)
        setLastSource(details.source)
        if (!playing && details.reason === "demo-stop") {
          setLastEvent("Choreography stopped")
        }
      })
    },
    [syncFromAgent]
  )

  const handleDemoStep = useCallback((step: DemoStepId) => {
    if (!mountedRef.current) return
    setDemoStep(step)
    if (step === "compact") {
      setRolledBack(false)
      setCanaryLock(false)
      setTrafficSplit("10%")
      setLastEvent("Demo 1/6 · Compact Pill standby")
    } else if (step === "expand") {
      setLastEvent("Demo 2/6 · Expanded Front Telemetry")
    } else if (step === "flip-back") {
      setLastEvent("Demo 3/6 · 3D Y-axis flip to Back Controls")
    } else if (step === "configure") {
      setCanaryLock(true)
      setTrafficSplit("50%")
      setLastEvent("Demo 4/6 · Armed Canary Lock & 50% Split")
    } else if (step === "flip-front") {
      setLastEvent("Demo 5/6 · 3D flip back to Front (Updated!)")
    } else if (step === "collapse") {
      setLastEvent("Demo 6/6 · Settled back to Compact Pill")
    }
  }, [])

  const handleToggleDemo = () => {
    if (demoPlaying) {
      controller.stopDemo({ reason: "demo-stop" })
    } else {
      controller.playDemo({ reason: "demo-sequence" })
    }
  }

  const handleFlipClick = () => {
    if (demoPlaying) {
      controller.stopDemo({ reason: "demo-stop" })
    }
    controller.flip({ reason: "flip-button" })
  }

  const handleCanaryChange = (
    checked: boolean,
    details: { source: string }
  ) => {
    setCanaryLock(checked)
    setLastSource(details.source)
    setLastEvent(
      checked
        ? "Canary Lock armed · auto-promote frozen"
        : "Canary Lock released"
    )
  }

  const handleSplitChange = (
    next: string | null,
    details: { source: string }
  ) => {
    if (next === "10%" || next === "50%" || next === "100%") {
      setRolledBack(false)
      setTrafficSplit(next)
      setLastSource(details.source)
      setLastEvent(`Traffic Split shifted to ${next}`)
    }
  }

  const handleRollback = (_event: unknown, info?: { source: string }) => {
    setRolledBack(true)
    setCanaryLock(false)
    setTrafficSplit("100%")
    setLastSource(info?.source ?? "mouse")
    setLastEvent(
      `Instant Rollback executed · ${RELEASE_ROLLBACK.version} live on ${RELEASE_ROLLBACK.region}`
    )
  }

  const handleRestoreRelease = (_event: unknown, info?: { source: string }) => {
    setRolledBack(false)
    setTrafficSplit("10%")
    setLastSource(info?.source ?? "mouse")
    setLastEvent(`Restored ${RELEASE_ACTIVE.version} canary on ${RELEASE_ACTIVE.region}`)
  }

  const angleLabel = !expanded ? "0°" : face === "back" ? "180°" : "0°"

  return (
    <div
      ref={stageRef}
      className="demo-di-flip"
      data-tone={telemetry.tone}
      data-expanded={expanded ? "" : undefined}
      data-face={face}
      data-agent-ready={agent ? "" : undefined}
    >
      <FlipIslandRoot
        aria-label="3D Origami Flip Island"
        className="df-stage"
        controller={controller}
        expanded={expanded}
        onExpandedChange={handleExpandedChange}
        face={face}
        onFaceChange={handleFaceChange}
        demoPlaying={demoPlaying}
        onDemoPlayingChange={handleDemoPlayingChange}
        onDemoStep={handleDemoStep}
      >
        <header className="df-topbar">
          <div className="df-brand">
            <span className="df-code">I05</span>
            <div className="df-brand-copy">
              <p className="df-title">Dynamic Island · 3D Origami Flip</p>
              <p className="df-hint">
                Click pill to expand · Click Flip or drag horizontally (&gt;65px) to rotate in 3D
              </p>
            </div>
          </div>

          <div className="df-controls">
            <span className="df-angle-chip" data-source={lastSource}>
              <span className="df-angle-dot" aria-hidden="true" />
              {expanded ? (face === "back" ? "BACK" : "FRONT") : "COMPACT"} · {angleLabel}
            </span>
            <Button
              className="df-demo-btn"
              data-playing={demoPlaying ? "" : undefined}
              onClick={handleToggleDemo}
            >
              <span className="df-demo-glyph" aria-hidden="true">
                {demoPlaying ? "■" : "▶"}
              </span>
              {demoPlaying ? "Stop" : "Play Demo"}
            </Button>
          </div>
        </header>

        <div className="df-arena">
          <div className="df-axis-guides" aria-hidden="true">
            <span className="df-axis-line df-axis-h" />
            <span className="df-axis-line df-axis-v" />
            <span className="df-axis-tag">perspective(1100px) · rotateY</span>
          </div>

          <div className="df-island-stack">
            <FlipIslandPill
              className="df-pill"
              aria-label="Toggle 3D Flip Island"
            >
              <span className="df-pill-lead">
                <span className="df-status-beacon" aria-hidden="true" />
                <span className="df-pill-release">
                  {telemetry.version} · {telemetry.region}
                </span>
              </span>

              <span className="df-pill-metrics">
                <span className="df-pill-latency">{telemetry.latencyText}</span>
                <span className="df-pill-sep" aria-hidden="true">
                  ·
                </span>
                <span className="df-pill-split">{telemetry.splitBadge}</span>
              </span>

              <ChevronIcon />
            </FlipIslandPill>

            <FlipIslandPanel
              className="df-panel"
              aria-label="3D Flip Island Card"
            >
              <FlipIslandCard className="df-card">
                <FlipIslandFront className="df-face df-face-front">
                  <div className="df-sheen" aria-hidden="true" />

                  <div className="df-face-head">
                    <div className="df-release-meta">
                      <span className="df-status-beacon" aria-hidden="true" />
                      <div className="df-release-titles">
                        <span className="df-release-id">
                          {telemetry.version} · {telemetry.region}
                        </span>
                        <span className="df-release-sha">
                          {telemetry.sha} · {telemetry.commit}
                        </span>
                      </div>
                    </div>

                    <Button
                      className="df-flip-btn"
                      onClick={handleFlipClick}
                    >
                      Flip to Controls
                      <FlipIcon />
                    </Button>
                  </div>

                  <div className="df-badge-row">
                    <span className="df-status-pill" data-tone={telemetry.tone}>
                      {telemetry.statusLabel}
                    </span>
                    <span className="df-split-chip">{telemetry.splitBadge}</span>
                  </div>

                  <div className="df-metrics-grid">
                    <div className="df-metric-tile">
                      <span className="df-metric-label">Latency p99</span>
                      <span className="df-metric-value">
                        {telemetry.latencyText}
                      </span>
                    </div>
                    <div className="df-metric-tile">
                      <span className="df-metric-label">Error Rate</span>
                      <span className="df-metric-value">
                        {telemetry.errorRateText}
                      </span>
                    </div>
                    <div className="df-metric-tile">
                      <span className="df-metric-label">Ingress</span>
                      <span className="df-metric-value">
                        {telemetry.rpsText}
                      </span>
                    </div>
                  </div>

                  <div className="df-throughput">
                    <div className="df-throughput-head">
                      <span className="df-throughput-label">
                        Edge Throughput
                      </span>
                      <span className="df-throughput-pct">
                        {telemetry.throughputPct}%
                      </span>
                    </div>
                    <div
                      className="df-bar-track"
                      role="meter"
                      aria-label="Edge Throughput"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={telemetry.throughputPct}
                    >
                      <div className="df-bar-fill" />
                    </div>
                  </div>

                  <div className="df-swipe-rail">
                    <DragArrowsIcon />
                    <span>Drag horizontally (&gt;65px) to flip 3D</span>
                  </div>
                </FlipIslandFront>

                <FlipIslandBack className="df-face df-face-back">
                  <div className="df-sheen" aria-hidden="true" />

                  <div className="df-face-head">
                    <div className="df-release-meta">
                      <span className="df-back-beacon" aria-hidden="true" />
                      <div className="df-release-titles">
                        <span className="df-release-id">
                          Control Plane · {telemetry.region}
                        </span>
                        <span className="df-release-sha">
                          Switches &amp; rollback · {telemetry.version}
                        </span>
                      </div>
                    </div>

                    <Button
                      className="df-flip-btn"
                      onClick={handleFlipClick}
                    >
                      Flip to Telemetry
                      <FlipIcon />
                    </Button>
                  </div>

                  <Field className="df-switch-field">
                    <div className="df-field-copy">
                      <FieldLabel className="df-field-label">
                        Canary Lock
                      </FieldLabel>
                      <FieldDescription className="df-field-desc">
                        Freeze auto-promotion &amp; guard error budget
                      </FieldDescription>
                    </div>
                    <Switch
                      className="df-switch"
                      checked={canaryLock}
                      onCheckedChange={handleCanaryChange}
                    >
                      <SwitchThumb className="df-switch-thumb" />
                    </Switch>
                  </Field>

                  <Field className="df-split-field">
                    <div className="df-split-head">
                      <FieldLabel className="df-field-label">
                        Traffic Split
                      </FieldLabel>
                      <span className="df-split-readout">
                        {telemetry.rpsText}
                      </span>
                    </div>
                    <SegmentedControl
                      className="df-split-control"
                      value={trafficSplit}
                      onValueChange={handleSplitChange}
                    >
                      <SegmentedControlIndicator className="df-split-indicator" />
                      {TRAFFIC_SPLITS.map((item) => (
                        <SegmentedControlItem
                          key={item.value}
                          value={item.value}
                          className="df-split-item"
                        >
                          {item.label}
                        </SegmentedControlItem>
                      ))}
                    </SegmentedControl>
                  </Field>

                  <div className="df-rollback-row">
                    <div className="df-rollback-meta">
                      <span className="df-rollback-note">
                        {rolledBack
                          ? `Active fallback: ${RELEASE_ROLLBACK.version}`
                          : `Fallback target: ${RELEASE_ROLLBACK.version}`}
                      </span>
                      {rolledBack && (
                        <Button
                          className="df-restore-btn"
                          onClick={handleRestoreRelease}
                        >
                          Restore v2.14.0
                        </Button>
                      )}
                    </div>

                    <Button
                      className="df-rollback-btn"
                      data-agent-confirm="Rolls back production fra1 deployment from v2.14.0 to v2.13.9 and restores 100% baseline traffic."
                      onClick={handleRollback}
                    >
                      Instant Rollback
                    </Button>
                  </div>
                </FlipIslandBack>
              </FlipIslandCard>

              <div className="df-card-shadow" aria-hidden="true" />
            </FlipIslandPanel>
          </div>
        </div>

        <footer className="df-footer">
          <ol className="df-choreography" aria-label="Demo choreography steps">
            {DEMO_STEPS.map((step, index) => (
              <li
                key={step.id}
                className="df-step-pill"
                data-active={demoStep === step.id ? "" : undefined}
              >
                <span className="df-step-index">{index + 1}</span>
                <span>{step.label}</span>
              </li>
            ))}
          </ol>

          <p className="df-event-readout" role="status">
            {lastEvent}
          </p>
        </footer>
      </FlipIslandRoot>
    </div>
  )
}
