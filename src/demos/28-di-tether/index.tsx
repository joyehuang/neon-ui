"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Toggle } from "@ui-sdk/react/toggle"
import { useCallback, useMemo, useState } from "react"
import {
  computeTetherGeometry,
  DETENT_GUIDES,
  PEEK_METRICS,
  QUICK_ACTIONS,
  REST_PULL_Y,
  SVG_HEIGHT,
  SVG_WIDTH,
  TETHER_DETENTS,
  type TetherDetent,
} from "./data"
import {
  TetherGuide,
  TetherHandle,
  TetherIsland,
  TetherNeck,
  TetherPanel,
  TetherRoot,
  TetherStage,
} from "./parts"
import "./styles.css"
import {
  createTetherIslandController,
  type TetherChangeReason,
} from "./tether-island"

export type GalleryAgent = ReturnType<typeof createAgent>

export const meta = {
  id: "28-di-tether",
  number: "I06",
  title: "Dynamic Island · Elastic Tether",
  subtitle:
    "Slingshot-tethered obsidian Dynamic Island with a live SVG Bezier neck, 3 tactile detent zones (Peek → Sheet → Snap Detach), haptic visual ticks, and one-click rAF choreography.",
  inspiredBy: "Apple Rubber-Band Physics · Springs",
  uiSdkBehaviors: [
    "definePrimitive (tether-island)",
    "Elastic Pointer Slingshot",
    "animateIn / animateOut",
    "Button",
    "Toggle",
    "Switch",
    "Field",
    "createAgent",
  ],
  agentHighlight:
    "agent.act() directly steps setDetent across Docked, Quick Peek, Full Sheet, and Detached Floating Card, triggers Play Demo / Stop Demo, and invokes Re-Dock to Notch.",
} as const

type MissionSummary = {
  readonly label: string
  readonly ok: boolean
  readonly detail: string
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [controller] = useState(() => createTetherIslandController())
  const [detent, setDetent] = useState<TetherDetent>("docked")
  const [demoPlaying, setDemoPlaying] = useState<boolean>(false)
  const [tickCount, setTickCount] = useState<number>(0)
  const [focusMode, setFocusMode] = useState<boolean>(false)
  const [acousticTicks, setAcousticTicks] = useState<boolean>(true)
  const [highTension, setHighTension] = useState<boolean>(false)
  const [liveTelemetry, setLiveTelemetry] = useState<boolean>(true)
  const [snapshotCount, setSnapshotCount] = useState<number>(0)
  const [lastEvent, setLastEvent] = useState<string>("Anchored in top bezel")
  const [bridgeOpen, setBridgeOpen] = useState<boolean>(false)
  const [lastMission, setLastMission] = useState<MissionSummary | null>(null)

  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent

  const activeDetentInfo = useMemo(
    () =>
      TETHER_DETENTS.find((item) => item.value === detent) ?? TETHER_DETENTS[0],
    [detent]
  )

  const restingGeometry = useMemo(
    () =>
      computeTetherGeometry(0, REST_PULL_Y[detent], {
        snapped: detent === "detached",
      }),
    [detent]
  )

  const handleDetentChange = useCallback(
    (
      next: TetherDetent,
      details: { reason: TetherChangeReason; source: string }
    ) => {
      setDetent(next)
      const label =
        TETHER_DETENTS.find((d) => d.value === next)?.label ?? next
      setLastEvent(`${label} (${details.reason} · ${details.source})`)
    },
    []
  )

  const handleDemoPlayingChange = useCallback(
    (
      playing: boolean,
      details: { reason: TetherChangeReason; source: string }
    ) => {
      setDemoPlaying(playing)
      setLastEvent(
        playing
          ? `Playing rAF choreography (${details.source})`
          : `Demo stopped (${details.reason})`
      )
    },
    []
  )

  const handleTick = useCallback((zone: TetherDetent, count: number) => {
    setTickCount(count)
    setLastEvent(`Haptic tick #${count} · ${zone}`)
  }, [])

  const handleTogglePlay = useCallback(() => {
    if (demoPlaying) {
      controller.stopDemo({ reason: "imperative" })
    } else {
      controller.playDemo({ reason: "demo" })
    }
  }, [controller, demoPlaying])

  const runAgentTour = useCallback(async () => {
    if (!activeAgent) return
    const result = await activeAgent.act({
      steps: [
        {
          ref: "Dynamic Island Tether",
          action: "setDetent",
          args: ["sheet"],
        },
        { ref: "Focus Mode", action: "toggle" },
        {
          ref: "Dynamic Island Tether",
          action: "setDetent",
          args: ["detached"],
        },
      ],
    })
    setLastMission({
      label: "Sheet → Focus Mode → Detach",
      ok: result.ok,
      detail: result.ok
        ? "Stepped into Zone 2, toggled Focus Mode, and snapped to Detached Floating Card."
        : (result.error?.message ?? "Mission failed"),
    })
  }, [activeAgent])

  const runAgentRedock = useCallback(async () => {
    if (!activeAgent) return
    const result = await activeAgent.act({
      steps: [{ ref: "Dynamic Island Tether", action: "reDock" }],
    })
    setLastMission({
      label: "Re-Dock to Notch",
      ok: result.ok,
      detail: result.ok
        ? "Re-docked Dynamic Island cleanly into top bezel."
        : (result.error?.message ?? "Re-dock failed"),
    })
  }, [activeAgent])

  const getQuickToggleState = (id: "focus" | "ticks" | "tension") => {
    if (id === "focus") return focusMode
    if (id === "ticks") return acousticTicks
    return highTension
  }

  const setQuickToggleState = (
    id: "focus" | "ticks" | "tension",
    pressed: boolean
  ) => {
    if (id === "focus") setFocusMode(pressed)
    else if (id === "ticks") setAcousticTicks(pressed)
    else setHighTension(pressed)
  }

  const mountedSnapshot = useMemo(() => {
    if (!bridgeOpen || !activeAgent) return []
    return activeAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
  }, [activeAgent, bridgeOpen, detent, demoPlaying, focusMode, acousticTicks, highTension, liveTelemetry])

  return (
    <div className="demo-di-tether">
      <div className="dt-frame">
        <header className="dt-header">
          <div className="dt-brand">
            <span className="dt-code">{meta.number}</span>
            <h1 className="dt-title">{meta.title}</h1>
          </div>

          <div className="dt-header-actions">
            <span className="dt-state-pill" data-detent={detent}>
              <span className="dt-state-dot" aria-hidden="true" />
              <span>
                {activeDetentInfo.zoneCode} ·{" "}
                {activeDetentInfo.shortLabel.toUpperCase()}
              </span>
            </span>

            <Button
              className="dt-play-btn"
              data-playing={demoPlaying ? "" : undefined}
              onClick={handleTogglePlay}
            >
              <span aria-hidden="true">{demoPlaying ? "■" : "▶"}</span>
              <span>{demoPlaying ? "Stop" : "Play Demo"}</span>
            </Button>

            <Button
              className="dt-micro-btn"
              data-active={bridgeOpen ? "" : undefined}
              aria-expanded={bridgeOpen}
              onClick={() => setBridgeOpen((prev) => !prev)}
            >
              {bridgeOpen ? "Hide Agent Bridge" : "Agent Bridge"}
            </Button>
          </div>
        </header>

        <TetherRoot
          aria-label="Dynamic Island Tether"
          className="dt-root"
          controller={controller}
          detent={detent}
          onDetentChange={handleDetentChange}
          demoPlaying={demoPlaying}
          onDemoPlayingChange={handleDemoPlayingChange}
          onTick={handleTick}
        >
          <TetherStage className="dt-stage">
            <div className="dt-viewport">
              <div className="dt-bezel-rail" aria-hidden="true">
                <span className="dt-bezel-meta">BEZEL ANCHOR · 0px</span>
                <span className="dt-bezel-meta">
                  {highTension ? "SPRING 520 N/m" : "SPRING 340 N/m"} ·{" "}
                  {focusMode ? "FOCUS" : "STUDIO"}
                </span>
              </div>

              <div className="dt-notch-cap" aria-hidden="true">
                <span className="dt-notch-label">
                  {detent === "detached"
                    ? "TETHER SNAPPED"
                    : "MAGNETIC ANCHOR"}
                </span>
              </div>

              <div className="dt-guides" aria-hidden="true">
                {DETENT_GUIDES.map((guide) => (
                  <TetherGuide
                    key={guide.zone}
                    value={guide.zone}
                    className="dt-guide"
                  >
                    <span className="dt-guide-tag">
                      <span className="dt-guide-tick" />
                      <span>
                        {guide.code} · {guide.label}
                      </span>
                    </span>
                    <span className="dt-guide-line" />
                    <span className="dt-guide-range">{guide.rangeLabel}</span>
                  </TetherGuide>
                ))}
              </div>

              <TetherNeck className="dt-tether-layer">
                <svg
                  className="dt-tether-svg"
                  viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
                  width={SVG_WIDTH}
                  height={SVG_HEIGHT}
                >
                  <path
                    data-tether-neck=""
                    className="dt-tether-neck"
                    d={restingGeometry.neckPath}
                  />
                  <path
                    data-tether-filament=""
                    className="dt-tether-filament"
                    d={restingGeometry.filamentPath}
                  />
                  <path
                    data-tether-magnet=""
                    className="dt-tether-magnet"
                    d={restingGeometry.magnetPath}
                  />
                </svg>
              </TetherNeck>

              <div className="dt-island-anchor">
                <TetherIsland className="dt-island">
                  <TetherHandle
                    className="dt-handle"
                    aria-label="Pull Dynamic Island Tether"
                  >
                    <span className="dt-grip-bar" aria-hidden="true" />
                  </TetherHandle>

                  <TetherPanel
                    value="docked"
                    className="dt-panel dt-panel-docked"
                  >
                    <div className="dt-docked-left">
                      <span className="dt-camera-dot" aria-hidden="true" />
                      <span className="dt-live-dot" aria-hidden="true" />
                      <span className="dt-docked-text">
                        {focusMode ? "FOCUS · ARMED" : "PULL TO TETHER"}
                      </span>
                    </div>
                  </TetherPanel>

                  <TetherPanel value="peek" className="dt-panel dt-panel-peek">
                    <div className="dt-card-top">
                      <span className="dt-card-kicker">
                        <span className="dt-kicker-dot" aria-hidden="true" />
                        <span>ZONE 1 · QUICK PEEK</span>
                      </span>
                      <Button
                        className="dt-island-btn"
                        onClick={() =>
                          controller.setDetent("sheet", {
                            reason: "imperative",
                          })
                        }
                      >
                        Open Full Sheet
                      </Button>
                    </div>

                    <div className="dt-peek-grid">
                      {PEEK_METRICS.map((metric) => (
                        <div key={metric.id} className="dt-metric-cell">
                          <span className="dt-metric-label">
                            {metric.label}
                          </span>
                          <span className="dt-metric-val">
                            {highTension
                              ? metric.highTensionValue
                              : metric.value}
                            <span className="dt-metric-unit">
                              {metric.unit}
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </TetherPanel>

                  <TetherPanel
                    value="sheet"
                    className="dt-panel dt-panel-sheet"
                  >
                    <div className="dt-card-top">
                      <span className="dt-card-kicker">
                        <span
                          className="dt-kicker-dot"
                          data-tone="amber"
                          aria-hidden="true"
                        />
                        <span>ZONE 2 · FULL SHEET</span>
                      </span>
                      <Button
                        className="dt-island-btn"
                        onClick={() =>
                          controller.reDock({
                            reason: "redock-action",
                          })
                        }
                      >
                        Return to Bezel
                      </Button>
                    </div>

                    <div className="dt-sheet-toggles">
                      {QUICK_ACTIONS.map((action) => (
                        <Toggle
                          key={action.id}
                          className="dt-tile-toggle"
                          pressed={getQuickToggleState(action.id)}
                          onPressedChange={(pressed) =>
                            setQuickToggleState(action.id, pressed)
                          }
                        >
                          <span className="dt-tile-code" aria-hidden="true">
                            {action.shortCode}
                          </span>
                          <span className="dt-tile-name">{action.label}</span>
                        </Toggle>
                      ))}
                    </div>

                    <Field className="dt-switch-row">
                      <FieldLabel className="dt-switch-label">
                        Live Telemetry
                      </FieldLabel>
                      <Switch
                        className="dt-switch"
                        checked={liveTelemetry}
                        onCheckedChange={setLiveTelemetry}
                      >
                        <SwitchThumb className="dt-switch-thumb" />
                      </Switch>
                    </Field>

                    <div className="dt-card-actions">
                      <span className="dt-detached-sub">
                        Pull past 175px to snap free
                      </span>
                      <Button
                        className="dt-island-btn"
                        data-tone="orange"
                        onClick={() =>
                          controller.setDetent("detached", {
                            reason: "pull-detach",
                          })
                        }
                      >
                        Detach Floating Card
                      </Button>
                    </div>
                  </TetherPanel>

                  <TetherPanel
                    value="detached"
                    className="dt-panel dt-panel-detached"
                  >
                    <div className="dt-card-top">
                      <span className="dt-card-kicker">
                        <span
                          className="dt-kicker-dot"
                          data-tone="orange"
                          aria-hidden="true"
                        />
                        <span>ZONE 3 · FLOATING CARD</span>
                      </span>
                      <span className="dt-detached-sub">
                        ↑ Drag up to re-attach
                      </span>
                    </div>

                    <div className="dt-detached-banner">
                      <div className="dt-detached-copy">
                        <span className="dt-detached-title">
                          Pinned Off-Bezel Studio Card
                        </span>
                        <span className="dt-detached-sub">
                          {snapshotCount > 0
                            ? `Captured ${snapshotCount} telemetry snapshot${snapshotCount > 1 ? "s" : ""}`
                            : "Tether snapped cleanly past 175px breakpoint"}
                        </span>
                      </div>
                    </div>

                    <div className="dt-detached-chips">
                      <span
                        className="dt-status-chip"
                        data-on={focusMode ? "" : undefined}
                      >
                        FOCUS: {focusMode ? "ON" : "OFF"}
                      </span>
                      <span
                        className="dt-status-chip"
                        data-on={acousticTicks ? "" : undefined}
                      >
                        TICKS: {acousticTicks ? "ON" : "OFF"}
                      </span>
                      <span
                        className="dt-status-chip"
                        data-on={highTension ? "" : undefined}
                      >
                        SPRING: {highTension ? "520 N/m" : "340 N/m"}
                      </span>
                      <span
                        className="dt-status-chip"
                        data-on={liveTelemetry ? "" : undefined}
                      >
                        STREAM: {liveTelemetry ? "LIVE" : "PAUSED"}
                      </span>
                    </div>

                    <div className="dt-card-actions">
                      <Button
                        className="dt-island-btn"
                        onClick={() => {
                          setSnapshotCount((c) => c + 1)
                          setLastEvent(
                            `Captured detached snapshot #${snapshotCount + 1}`
                          )
                        }}
                      >
                        Capture Snapshot
                      </Button>
                      <Button
                        className="dt-island-btn"
                        data-tone="primary"
                        onClick={() =>
                          controller.reDock({
                            reason: "redock-action",
                          })
                        }
                      >
                        Re-Dock to Notch
                      </Button>
                    </div>
                  </TetherPanel>
                </TetherIsland>
              </div>

              <div className="dt-stage-hint" aria-live="polite">
                {detent === "detached"
                  ? "Card detached · Pull upward or press Re-Dock to Notch"
                  : lastEvent}
              </div>
            </div>

            <footer className="dt-dock-bar">
              <div className="dt-detent-buttons">
                {TETHER_DETENTS.map((item) => (
                  <Button
                    key={item.value}
                    className="dt-micro-btn"
                    data-active={detent === item.value ? "" : undefined}
                    onClick={() =>
                      controller.setDetent(item.value, {
                        reason: "imperative",
                      })
                    }
                  >
                    {item.zoneCode === "HOME"
                      ? "Docked Pill"
                      : `${item.zoneCode} · ${item.shortLabel}`}
                  </Button>
                ))}
              </div>

              <div className="dt-telemetry">
                <span className="dt-tension-meter">
                  <span>TENSION</span>
                  <span className="dt-tension-track" aria-hidden="true">
                    <span className="dt-tension-fill" />
                  </span>
                  <span
                    className="dt-readout-strong"
                    data-live-pull-readout=""
                  >
                    {detent === "detached"
                      ? "SNAPPED · FREE"
                      : `${REST_PULL_Y[detent]}px · ${Math.round(restingGeometry.tension * 100)}%`}
                  </span>
                </span>
                <span>
                  TICKS:{" "}
                  <strong className="dt-readout-strong">{tickCount}</strong>
                </span>
                <span className="dt-kbd-hint">↓ ↑ Detents · Esc Re-Dock</span>
              </div>
            </footer>
          </TetherStage>
        </TetherRoot>

        {bridgeOpen && (
          <section
            className="dt-bridge-drawer"
            aria-label="Agent Bridge Inspector"
          >
            <div className="dt-bridge-head">
              <span className="dt-bridge-title">
                AGENT BRIDGE · {mountedSnapshot.length} CONTROLS
              </span>
              <div className="dt-bridge-actions">
                <Button
                  className="dt-micro-btn"
                  onClick={() => void runAgentTour()}
                >
                  Run Sheet to Detach Mission
                </Button>
                <Button
                  className="dt-micro-btn"
                  onClick={() => void runAgentRedock()}
                >
                  Run Re-Dock Mission
                </Button>
              </div>
            </div>
            <pre className="dt-bridge-log">
              {lastMission
                ? `${lastMission.label} [${lastMission.ok ? "OK" : "ERR"}]: ${lastMission.detail}`
                : JSON.stringify(
                    mountedSnapshot.map((c) => ({
                      label: c.label,
                      component: c.component,
                      actions: c.actions,
                    })),
                    null,
                    2
                  )}
            </pre>
          </section>
        )}
      </div>
    </div>
  )
}
