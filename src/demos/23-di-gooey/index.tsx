"use client"

import { createAgent, type AgentComponent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import {
  computeViscosityPhysics,
  DEFAULT_TENSION,
  GOOEY_MODES,
  LIVE_SESSION,
  VISCOSITY_PRESETS,
  type GooeyMode,
} from "./data"
import {
  createGooeyIslandController,
  type GooeyChangeReason,
} from "./gooey-island"
import {
  GooeyPanel,
  GooeyPrimary,
  GooeyRoot,
  GooeySatellite,
  GooeyTrigger,
} from "./parts"
import "./styles.css"

export type GalleryAgent = ReturnType<typeof createAgent>

export const meta = {
  id: "23-di-gooey",
  number: "I01",
  title: "Dynamic Island · Gooey Metaball",
  subtitle:
    "Viscous black-liquid metaball Dynamic Island driven by a live SVG feGaussianBlur + feColorMatrix alpha threshold where a draggable satellite drop stretches a liquid bridge, snaps cleanly apart, and magnetically re-absorbs.",
  inspiredBy: "Apple Dynamic Island · SVG Gooey Physics",
  uiSdkBehaviors: [
    "definePrimitive (reveals: true)",
    "Slider",
    "Switch",
    "Button",
    "createAgent",
  ],
  agentHighlight:
    "1 agent.act() call can drive setMode, setOffset, playDemo/stopDemo, or penetrate the collapsed metaball island via reveals: true to toggle Auto-Reabsorb inside the expanded liquid card.",
} as const

type MissionRecord = {
  readonly ok: boolean
  readonly elapsedMs: number
  readonly summary: string
  readonly result: unknown
}

function PlayIcon() {
  return (
    <svg
      className="dg-btn-icon"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M2.5 1.8v8.4L10 6 2.5 1.8Z" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg
      className="dg-btn-icon"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.2" />
    </svg>
  )
}

function DropletIcon() {
  return (
    <svg
      className="dg-drop-svg"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 2.4C6.1 5.1 4.2 7.2 4.2 9.5a3.8 3.8 0 0 0 7.6 0c0-2.3-1.9-4.4-3.8-7.1Z" />
    </svg>
  )
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const rawId = useId()
  const filterId = useMemo(
    () => `di-goo-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`,
    [rawId]
  )

  const stageRef = useRef<HTMLDivElement | null>(null)
  const backdropRef = useRef<HTMLDivElement | null>(null)
  const rulerRef = useRef<HTMLDivElement | null>(null)

  const [controller] = useState(() => createGooeyIslandController())
  const [mode, setMode] = useState<GooeyMode>("merged")
  const [tension, setTension] = useState<number>(DEFAULT_TENSION)
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [playing, setPlaying] = useState<boolean>(false)
  const [demoPhase, setDemoPhase] = useState<string>("Ready")
  const [autoReabsorb, setAutoReabsorb] = useState<boolean>(true)
  const [orbitFloat, setOrbitFloat] = useState<boolean>(true)
  const [lastEvent, setLastEvent] = useState<string>(
    "Drag the right droplet outward past 56px to snap the liquid bridge"
  )
  const [penetratedFlash, setPenetratedFlash] = useState<boolean>(false)
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false)
  const [lastMission, setLastMission] = useState<MissionRecord | null>(null)
  const [snapshotTick, setSnapshotTick] = useState<number>(0)

  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent

  const physics = useMemo(() => computeViscosityPhysics(tension), [tension])

  const modeMeta = useMemo(
    () => GOOEY_MODES.find((item) => item.value === mode) ?? GOOEY_MODES[0],
    [mode]
  )

  // Apply the unique useId SVG filter URL through a CSS variable to avoid inline style props.
  useEffect(() => {
    const backdropEl = backdropRef.current
    if (!backdropEl) return
    backdropEl.style.setProperty("--goo-filter", `url(#${filterId})`)
    return () => {
      backdropEl.style.removeProperty("--goo-filter")
    }
  }, [filterId])

  useEffect(() => {
    const rulerEl = rulerRef.current
    if (!rulerEl) return
    const max = physics.maxOffset
    rulerEl.style.setProperty(
      "--ruler-reabsorb",
      `${((physics.reabsorbDistance / max) * 100).toFixed(2)}%`
    )
    rulerEl.style.setProperty(
      "--ruler-snap",
      `${((physics.snapDistance / max) * 100).toFixed(2)}%`
    )
    rulerEl.style.setProperty(
      "--ruler-current",
      `${((Math.min(max, Math.max(0, offset.x)) / max) * 100).toFixed(2)}%`
    )
  }, [offset.x, physics.maxOffset, physics.reabsorbDistance, physics.snapDistance])

  useEffect(() => {
    if (!penetratedFlash) return
    const timer = window.setTimeout(() => setPenetratedFlash(false), 1400)
    return () => window.clearTimeout(timer)
  }, [penetratedFlash])

  const handleModeChange = useCallback(
    (next: GooeyMode, details: { reason: GooeyChangeReason; source: string }) => {
      if (details.source === "agent") {
        try {
          flushSync(() => setMode(next))
        } catch {
          setMode(next)
        }
      } else {
        setMode(next)
      }
      setSnapshotTick((tick) => tick + 1)
      if (details.reason === "drag-snap") {
        setLastEvent(`Liquid neck snapped clean at ${physics.snapDistance}px`)
      } else if (details.reason === "drag-reabsorb") {
        setLastEvent(
          `Surface tension re-absorbed droplet (<${physics.reabsorbDistance}px)`
        )
      } else if (details.reason === "drag-cancel") {
        setLastEvent("Drag canceled · droplet restored")
      } else if (details.reason === "escape-key") {
        setLastEvent("Returned via Escape")
      } else if (details.reason === "outside-press") {
        setLastEvent("Collapsed expanded liquid card")
      } else if (details.reason === "trigger-press") {
        setLastEvent(`Transitioned to ${next}`)
      }
    },
    [physics.reabsorbDistance, physics.snapDistance]
  )

  const handleTensionChange = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(next)))
      setTension(clamped)
      controller.setTension(clamped, { reason: "imperative" })
      const nextPhysics = computeViscosityPhysics(clamped)
      setLastEvent(
        `${nextPhysics.presetLabel} viscosity · σ=${nextPhysics.stdDeviation.toFixed(1)} · snap ${nextPhysics.snapDistance}px`
      )
      setSnapshotTick((tick) => tick + 1)
    },
    [controller]
  )

  const handleOffsetChange = useCallback(
    (next: { x: number; y: number }) => {
      setOffset(next)
    },
    []
  )

  const handlePlayingChange = useCallback((nextPlaying: boolean) => {
    setPlaying(nextPlaying)
    if (nextPlaying) {
      setLastEvent("Playing metaball choreography")
    }
    setSnapshotTick((tick) => tick + 1)
  }, [])

  const handleTogglePlay = useCallback(() => {
    if (playing) {
      controller.stopDemo({ reason: "demo-stop" })
      setLastEvent("Choreography stopped")
    } else {
      controller.playDemo({ reason: "demo-start" })
    }
  }, [controller, playing])

  const runAgentPenetrate = useCallback(async () => {
    if (!activeAgent) return
    const targetValue = !autoReabsorb
    if (mode === "expanded") {
      controller.setMode("merged", { reason: "imperative" })
      await new Promise<void>((resolve) => window.setTimeout(resolve, 140))
    }
    const startedAt = performance.now()
    const result = await activeAgent.act({
      steps: [
        {
          ref: "Auto-Reabsorb",
          action: "setChecked",
          args: [targetValue],
        },
      ],
    })
    const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))
    setLastMission({
      ok: result.ok,
      elapsedMs,
      summary: result.ok
        ? `1 act() · Auto-Reabsorb ${targetValue ? "ON" : "OFF"}`
        : result.error?.message ?? "Failed",
      result,
    })
    if (result.ok) {
      setPenetratedFlash(true)
      setLastEvent(`Agent penetrated island via reveals: true (${elapsedMs}ms)`)
    }
    setSnapshotTick((tick) => tick + 1)
  }, [activeAgent, autoReabsorb, controller, mode])

  const [mountedControls, setMountedControls] = useState<AgentComponent[]>([])

  const refreshMountedControls = useCallback(() => {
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
    refreshMountedControls()
  }, [
    refreshMountedControls,
    mode,
    tension,
    playing,
    autoReabsorb,
    orbitFloat,
    drawerOpen,
    snapshotTick,
  ])

  useEffect(() => {
    if (!activeAgent) return
    let rafId = 0
    const schedule = () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        refreshMountedControls()
      })
    }
    const unsub = activeAgent.subscribe(schedule)
    return () => {
      unsub()
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [activeAgent, refreshMountedControls])

  const tensionSliderFormat = useCallback((value: number) => {
    const p = computeViscosityPhysics(value)
    return `${p.presetLabel} (${value})`
  }, [])

  return (
    <div
      ref={stageRef}
      className="demo-di-gooey"
      data-mode={mode}
      data-playing={playing ? "" : undefined}
      data-orbit={orbitFloat ? "" : undefined}
      data-penetrated={penetratedFlash ? "" : undefined}
    >
      <svg className="dg-svg-defs" aria-hidden="true" focusable="false">
        <defs>
          <filter
            id={filterId}
            colorInterpolationFilters="sRGB"
            x="-30%"
            y="-40%"
            width="160%"
            height="180%"
          >
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation={physics.stdDeviation}
              result="gooBlur"
            />
            <feColorMatrix
              in="gooBlur"
              mode="matrix"
              values={physics.colorMatrixValues}
              result="gooThreshold"
            />
          </filter>
        </defs>
      </svg>

      <div className="dg-studio-frame">
        <header className="dg-studio-bar" data-gooey-keep-open="">
          <div className="dg-studio-brand">
            <span className="dg-studio-code">I01</span>
            <h1 className="dg-studio-title">
              Dynamic Island · Gooey Metaball
            </h1>
          </div>

          <div className="dg-studio-actions">
            <span className="dg-mode-readout" data-mode={mode}>
              <span className="dg-mode-dot" aria-hidden="true" />
              {playing ? demoPhase : modeMeta.shortLabel}
            </span>

            <Button
              className="dg-play-btn"
              data-playing={playing ? "" : undefined}
              onClick={handleTogglePlay}
            >
              {playing ? <StopIcon /> : <PlayIcon />}
              <span>{playing ? "Stop" : "Play Demo"}</span>
            </Button>

            <button
              type="button"
              className="dg-micro-btn"
              data-agent-hidden=""
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              {drawerOpen
                ? "Hide Bridge"
                : `Bridge · ${mountedControls.length}`}
            </button>
          </div>
        </header>

        <section
          className="dg-stage"
          aria-label="Dynamic Island Metaball Studio"
        >
          <div className="dg-bezel-surface">
            <div className="dg-device-frame">
              <div className="dg-status-rail" aria-hidden="true">
                <span className="dg-status-time">09:41</span>
                <div className="dg-status-icons">
                  <span className="dg-signal-bars">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="dg-status-badge">
                    σ{physics.stdDeviation.toFixed(1)}
                  </span>
                  <span className="dg-battery">
                    <span className="dg-battery-fill" />
                  </span>
                </div>
              </div>

              <GooeyRoot
                aria-label="Gooey Dynamic Island"
                className="dg-island-root"
                controller={controller}
                mode={mode}
                onModeChange={handleModeChange}
                tension={tension}
                onTensionChange={setTension}
                onOffsetChange={handleOffsetChange}
                onPlayingChange={handlePlayingChange}
                onDemoPhaseChange={setDemoPhase}
                autoReabsorb={autoReabsorb}
              >
                <div className="dg-island-arena">
                  <div
                    ref={backdropRef}
                    className="dg-goo-backdrop"
                    data-goo-filter={filterId}
                    aria-hidden="true"
                  >
                    <div className="dg-goo-pill" />
                    <div className="dg-goo-bridge" />
                    <div className="dg-goo-drop" />
                  </div>

                  <div className="dg-foreground-layer">
                    <GooeyPrimary className="dg-fg-primary">
                      {mode !== "expanded" && (
                        <GooeyTrigger
                          className="dg-fg-trigger"
                          aria-label="Expand Gooey Dynamic Island"
                        >
                          <span className="dg-waveform" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                            <i />
                            <i />
                          </span>
                          <span className="dg-compact-title">
                            {mode === "stretching"
                              ? `Pull ${Math.round(offset.x)}px`
                              : mode === "split"
                                ? LIVE_SESSION.compactLabel
                                : LIVE_SESSION.compactLabel}
                          </span>
                          <span
                            className="dg-compact-status"
                            data-mode={mode}
                            aria-hidden="true"
                          >
                            {mode === "split"
                              ? "SPLIT"
                              : mode === "stretching"
                                ? `${Math.round((offset.x / physics.snapDistance) * 100)}%`
                                : "LIVE"}
                          </span>
                        </GooeyTrigger>
                      )}

                      <GooeyPanel
                        className="dg-fg-panel"
                        aria-label="Gooey Liquid Controls"
                      >
                        <div className="dg-card-grip" aria-hidden="true">
                          <span className="dg-grip-pill" />
                        </div>

                        <div className="dg-card-header">
                          <div className="dg-card-heading">
                            <span className="dg-live-led" aria-hidden="true" />
                            <span className="dg-card-title">
                              {LIVE_SESSION.track}
                            </span>
                          </div>
                          <span className="dg-filter-chip">
                            σ {physics.stdDeviation.toFixed(1)} · 24/-10
                          </span>
                        </div>

                        <div className="dg-card-metrics">
                          <div className="dg-metric-box">
                            <span className="dg-metric-k">Primary Stream</span>
                            <span className="dg-metric-v">
                              {LIVE_SESSION.sampleRate}
                            </span>
                          </div>
                          <div className="dg-metric-box">
                            <span className="dg-metric-k">
                              {LIVE_SESSION.dropTitle}
                            </span>
                            <span className="dg-metric-v">
                              {LIVE_SESSION.dropDetail}
                            </span>
                          </div>
                        </div>

                        <div className="dg-card-switches">
                          <Field
                            className="dg-switch-field"
                            data-penetrated={penetratedFlash ? "" : undefined}
                          >
                            <FieldLabel className="dg-switch-label">
                              Auto-Reabsorb
                            </FieldLabel>
                            <Switch
                              className="dg-switch"
                              checked={autoReabsorb}
                              onCheckedChange={(checked, details) => {
                                setAutoReabsorb(checked)
                                setLastEvent(
                                  `Auto-Reabsorb ${checked ? "ON" : "OFF"} (${details.source})`
                                )
                                setSnapshotTick((tick) => tick + 1)
                              }}
                            >
                              <SwitchThumb />
                            </Switch>
                          </Field>

                          <Field className="dg-switch-field">
                            <FieldLabel className="dg-switch-label">
                              Orbit Float
                            </FieldLabel>
                            <Switch
                              className="dg-switch"
                              checked={orbitFloat}
                              onCheckedChange={(checked) => {
                                setOrbitFloat(checked)
                                setLastEvent(
                                  `Orbit Float ${checked ? "ON" : "OFF"}`
                                )
                                setSnapshotTick((tick) => tick + 1)
                              }}
                            >
                              <SwitchThumb />
                            </Switch>
                          </Field>
                        </div>

                        <div className="dg-card-footer">
                          <Button
                            className="dg-island-btn"
                            data-tone="accent"
                            onClick={() => {
                              controller.setMode("split", {
                                reason: "trigger-press",
                              })
                            }}
                          >
                            Detach Satellite
                          </Button>
                          <Button
                            className="dg-island-btn"
                            onClick={() => {
                              controller.setMode("merged", {
                                reason: "trigger-press",
                              })
                            }}
                          >
                            Collapse Island
                          </Button>
                        </div>
                      </GooeyPanel>
                    </GooeyPrimary>

                    <GooeySatellite
                      className="dg-fg-satellite"
                      aria-label="Satellite Droplet"
                    >
                      {mode === "split" ? (
                        <span className="dg-sat-badge">
                          {LIVE_SESSION.dropBadge}
                        </span>
                      ) : (
                        <span className="dg-sat-glyph">
                          <DropletIcon />
                        </span>
                      )}
                    </GooeySatellite>
                  </div>
                </div>
              </GooeyRoot>

              <div
                ref={rulerRef}
                className="dg-caliper"
                data-mode={mode}
                aria-hidden="true"
              >
                <div className="dg-caliper-track">
                  <span className="dg-caliper-zone-reabsorb" />
                  <span className="dg-caliper-tick-reabsorb" />
                  <span className="dg-caliper-tick-snap" />
                  <span className="dg-caliper-needle" />
                </div>
                <div className="dg-caliper-labels">
                  <span>0px Fused</span>
                  <span>&lt;{physics.reabsorbDistance}px Absorb</span>
                  <span className="dg-caliper-snap-label">
                    {physics.snapDistance}px Snap
                  </span>
                  <span>{physics.maxOffset}px</span>
                </div>
              </div>

              <div className="dg-stage-caption" role="status">
                <span className="dg-caption-event">{lastEvent}</span>
                <span className="dg-caption-hint">{modeMeta.hint}</span>
              </div>
            </div>
          </div>
        </section>

        <section
          className="dg-console"
          data-gooey-keep-open=""
          aria-label="Metaball Physics Controls"
        >
          <div className="dg-console-viscosity">
            <Field className="dg-slider-field">
              <Slider
                value={tension}
                onValueChange={(next) => handleTensionChange(next)}
                min={0}
                max={100}
                step={1}
                format={tensionSliderFormat}
                className="dg-slider"
              >
                <div className="dg-slider-head">
                  <FieldLabel className="dg-slider-label">
                    Surface Tension
                  </FieldLabel>
                  <SliderValue className="dg-slider-val" />
                </div>
                <SliderControl className="dg-slider-control">
                  <SliderTrack className="dg-slider-track">
                    <SliderIndicator className="dg-slider-indicator" />
                    <SliderThumb className="dg-slider-thumb" />
                  </SliderTrack>
                </SliderControl>
              </Slider>
            </Field>

            <div className="dg-preset-row">
              {VISCOSITY_PRESETS.map((preset) => {
                const active = physics.preset === preset.key
                return (
                  <Button
                    key={preset.key}
                    className="dg-keycap-btn"
                    data-active={active ? "" : undefined}
                    onClick={() => handleTensionChange(preset.tension)}
                  >
                    {preset.label}
                  </Button>
                )
              })}
            </div>
          </div>

          <div className="dg-console-modes">
            <div className="dg-console-row-head">
              <span className="dg-console-label">Island State &amp; Agent</span>
              <span className="dg-telemetry-inline">
                Δx {Math.round(offset.x)}px · σ {physics.stdDeviation.toFixed(1)}{" "}
                · snap {physics.snapDistance}px
              </span>
            </div>

            <div className="dg-mode-keys">
              <Button
                className="dg-keycap-btn"
                data-active={mode === "merged" ? "" : undefined}
                onClick={() =>
                  controller.setMode("merged", { reason: "trigger-press" })
                }
              >
                Merged
              </Button>
              <Button
                className="dg-keycap-btn"
                data-active={mode === "split" ? "" : undefined}
                onClick={() =>
                  controller.setMode("split", { reason: "trigger-press" })
                }
              >
                Split
              </Button>
              <Button
                className="dg-keycap-btn"
                data-active={mode === "expanded" ? "" : undefined}
                onClick={() =>
                  controller.setMode("expanded", { reason: "trigger-press" })
                }
              >
                Expanded
              </Button>
              <Button
                className="dg-keycap-btn"
                data-tone="orange"
                onClick={() => void runAgentPenetrate()}
              >
                Run Agent Mission
              </Button>
            </div>
          </div>
        </section>

        {drawerOpen && (
          <aside
            className="dg-bridge-drawer"
            data-gooey-keep-open=""
            data-agent-hidden=""
            aria-label="Live Agent Bridge Telemetry"
          >
            <div className="dg-bridge-head">
              <span className="dg-bridge-title">
                createAgent() Snapshot · {mountedControls.length} controls
              </span>
              {lastMission && (
                <span
                  className="dg-bridge-mission"
                  data-ok={lastMission.ok ? "" : undefined}
                >
                  {lastMission.summary} ({lastMission.elapsedMs}ms)
                </span>
              )}
            </div>
            <pre className="dg-bridge-code">
              <code>
                {JSON.stringify(
                  mountedControls.map((entry) => ({
                    ref: entry.ref,
                    component: entry.component,
                    label: entry.label,
                    actions: entry.actions,
                  })),
                  null,
                  2
                )}
              </code>
            </pre>
          </aside>
        )}
      </div>
    </div>
  )
}
