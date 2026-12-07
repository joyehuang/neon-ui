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
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react"
import { flushSync } from "react-dom"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  buildDetentGuideY,
  buildSpringGraphPaths,
  computeScaleBack,
  DEMO_PHASE_LABELS,
  DETENT_ORDER,
  DETENT_SPECS,
  detentHeightPct,
  detentRank,
  FLIGHT_INFO,
  getSeatOption,
  SEAT_OPTIONS,
  TRACE_CAPACITY,
  type DemoCueId,
  type DetentId,
  type SeatPreference,
  type SheetTelemetry,
} from "./data"
import {
  SnapDrawerBackdrop,
  SnapDrawerContent,
  SnapDrawerHandle,
  SnapDrawerRoot,
  SnapDrawerSheet,
  SnapDrawerViewport,
} from "./parts"
import {
  createSnapDrawerController,
  type SnapDrawerReason,
} from "./snap-drawer"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "45-viral-snap-drawer",
  number: "V08",
  title: "Physics Snap Sheet · 3D Scale-Back",
  subtitle:
    "Multi-detent iOS and Vaul physics drawer with velocity-projected snapping, rubber-band over-drag resistance, and real-time 3D viewport scale-back driven purely by CSS custom properties.",
  inspiredBy: "Apple Maps · Emil Kowalski Vaul",
  uiSdkBehaviors: [
    "definePrimitive (reveals: true)",
    "bindDrag",
    "Switch",
    "SegmentedControl",
    "createAgent",
  ],
  agentHighlight:
    "One agent.act() call penetrates a Closed or Peek sheet via reveals: true to toggle Cabin Quiet Mode or switch Seat Assignment to Window, while data-agent-confirm gates Upgrade to First.",
}

function PlayIcon() {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M2.5 1.8 10.2 6 2.5 10.2V1.8Z" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.4" />
    </svg>
  )
}

function FlightMapGraphic() {
  return (
    <svg
      className="sd-map-svg"
      viewBox="0 0 420 500"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id="sd-topo-grid"
          width="28"
          height="28"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 28 0 L 0 0 0 28"
            stroke="#111111"
            strokeOpacity="0.06"
            strokeWidth="0.8"
          />
        </pattern>
      </defs>
      <rect width="420" height="500" fill="url(#sd-topo-grid)" />
      <circle
        cx="210"
        cy="230"
        r="175"
        stroke="#111111"
        strokeOpacity="0.08"
        strokeDasharray="3 5"
      />
      <circle
        cx="210"
        cy="230"
        r="116"
        stroke="#111111"
        strokeOpacity="0.07"
      />
      <path
        d="M 30 338 Q 168 148 386 196"
        stroke="#111111"
        strokeOpacity="0.12"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M 30 338 Q 168 148 386 196"
        stroke="#ff4d00"
        strokeOpacity="0.28"
        strokeWidth="2"
        strokeDasharray="5 5"
        strokeLinecap="round"
      />
      <path
        d="M 30 338 Q 140 186 276 190"
        stroke="#ff4d00"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="30" cy="338" r="5" fill="#111111" />
      <circle cx="30" cy="338" r="9.5" stroke="#111111" strokeOpacity="0.22" />
      <circle cx="386" cy="196" r="5" fill="#111111" />
      <circle
        cx="386"
        cy="196"
        r="9.5"
        stroke="#ff4d00"
        strokeOpacity="0.35"
      />
      <circle cx="276" cy="190" r="11" fill="#ff4d00" fillOpacity="0.16" />
      <circle cx="276" cy="190" r="4.8" fill="#ff4d00" />
      <text
        x="38"
        y="356"
        fill="#54524c"
        fontSize="9"
        fontWeight="700"
        fontFamily="monospace"
      >
        SFO 37.6°N
      </text>
      <text
        x="324"
        y="182"
        fill="#54524c"
        fontSize="9"
        fontWeight="700"
        fontFamily="monospace"
      >
        NRT 35.8°N
      </text>
      <text
        x="246"
        y="170"
        fill="#c23800"
        fontSize="9"
        fontWeight="700"
        fontFamily="monospace"
      >
        FL380 · 64%
      </text>
    </svg>
  )
}

function initialTrace(heightPct: number): number[] {
  return Array.from({ length: TRACE_CAPACITY }, () => heightPct)
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [controller] = useState(() => createSnapDrawerController())
  const mountedRef = useRef(true)

  const [detent, setDetent] = useState<DetentId>("peek")
  const [demoPlaying, setDemoPlaying] = useState(false)
  const [priorityBoarding, setPriorityBoarding] = useState(true)
  const [cabinQuiet, setCabinQuiet] = useState(false)
  const [seatPref, setSeatPref] = useState<SeatPreference>("aisle")
  const [upgradedFirst, setUpgradedFirst] = useState(false)
  const [agentReceipt, setAgentReceipt] = useState(
    "Ready · collapse to Closed/Peek and test reveals: true penetration"
  )

  const initialGeom = useMemo(() => computeScaleBack(detentHeightPct("peek")), [])
  const [telemetry, setTelemetry] = useState<SheetTelemetry>({
    detent: "peek",
    heightPct: initialGeom.sheetHeightPct,
    velocityPx: 0,
    bgScale: initialGeom.bgScale,
    bgRadiusPx: initialGeom.bgRadiusPx,
    overDragPct: 0,
    dragging: false,
    demoPhase: "idle",
  })
  const [trace, setTrace] = useState<number[]>(() =>
    initialTrace(initialGeom.sheetHeightPct)
  )

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const syncImmediate = useCallback((apply: () => void) => {
    if (!mountedRef.current) return
    // Flush synchronously so reveals: true queries and rAF demo beats stay in lockstep with controlled state.
    try {
      flushSync(apply)
    } catch {
      apply()
    }
  }, [])

  const handleDetentChange = useCallback(
    (next: DetentId, details: ChangeDetails<SnapDrawerReason>) => {
      const update = () => {
        setDetent(next)
        if (
          details.source === "agent" &&
          details.reason !== "demo-sequence" &&
          details.reason !== "demo-stop"
        ) {
          setAgentReceipt(
            `Agent snapped sheet → ${DETENT_SPECS[next].label} (${DETENT_SPECS[next].heightPct}%)`
          )
        }
      }
      if (details.source === "agent" || details.reason === "demo-sequence") {
        syncImmediate(update)
        return
      }
      if (mountedRef.current) update()
    },
    [syncImmediate]
  )

  const handleDemoPlayingChange = useCallback(
    (playing: boolean, details: ChangeDetails<SnapDrawerReason>) => {
      const update = () => setDemoPlaying(playing)
      if (
        details.source === "agent" ||
        details.reason === "demo-sequence" ||
        details.reason === "demo-stop"
      ) {
        syncImmediate(update)
        return
      }
      if (mountedRef.current) update()
    },
    [syncImmediate]
  )

  const handleDemoCue = useCallback((cue: DemoCueId) => {
    if (!mountedRef.current) return
    if (cue === "reset-demo") {
      setCabinQuiet(false)
      setAgentReceipt("Demo reel · animating Closed → Peek → Half → Full")
    } else if (cue === "toggle-quiet-on") {
      setCabinQuiet(true)
      setAgentReceipt("Demo reel · toggled Cabin Quiet Mode ON at Full (88%)")
    }
  }, [])

  const handleTelemetryChange = useCallback((next: SheetTelemetry) => {
    if (!mountedRef.current) return
    setTelemetry(next)
    setTrace((prev) => {
      const updated = prev.slice(1)
      updated.push(next.heightPct)
      return updated
    })
  }, [])

  const handleTogglePlay = (event: MouseEvent<HTMLElement>) => {
    if (demoPlaying) {
      controller.stopDemo({ reason: "demo-stop", event: event.nativeEvent })
      setAgentReceipt("Demo reel stopped")
    } else {
      controller.playDemo({ reason: "demo-sequence", event: event.nativeEvent })
    }
  }

  const handleAgentPenetrate = async () => {
    if (demoPlaying) {
      controller.stopDemo({ reason: "demo-stop" })
    }
    try {
      flushSync(() => {
        controller.setDetent("peek", { reason: "imperative" })
      })
    } catch {
      controller.setDetent("peek", { reason: "imperative" })
    }
    const started = performance.now()
    const result = await agent.act({
      steps: [
        { ref: "Cabin Quiet Mode", action: "setChecked", args: [true] },
        { ref: "Seat Assignment", action: "setValue", args: ["Window"] },
      ],
    })
    if (!mountedRef.current) return
    const elapsed = Math.max(1, Math.round(performance.now() - started))
    if (result.ok) {
      setAgentReceipt(
        `OK (${elapsed}ms) · reveals: true penetrated Peek → Quiet Mode ON + Seat Window`
      )
    } else {
      setAgentReceipt(`Blocked · ${result.error?.message ?? "Action refused"}`)
    }
  }

  const rank = detentRank(detent)
  const seatOption = getSeatOption(seatPref)
  const activeSeatCode = upgradedFirst
    ? FLIGHT_INFO.firstSuiteCode
    : seatOption.seatCode
  const activeSeatLabel = upgradedFirst
    ? "FIRST · SUITE 1A"
    : `${seatOption.seatCode} · ${seatOption.label.toUpperCase()}`

  const graph = useMemo(() => buildSpringGraphPaths(trace, 320, 112), [trace])
  const guideFullY = buildDetentGuideY(88, 112)
  const guideHalfY = buildDetentGuideY(56, 112)
  const guidePeekY = buildDetentGuideY(22, 112)

  const velocityLabel =
    telemetry.velocityPx > 0
      ? `+${telemetry.velocityPx} px/s`
      : `${telemetry.velocityPx} px/s`

  return (
    <section
      className="demo-snap-drawer"
      aria-label="Physics Snap Sheet Studio"
    >
      <div className="sd-shell">
        <header className="sd-topbar">
          <div className="sd-brand">
            <span className="sd-code-badge">V08</span>
            <h2 className="sd-title">Physics Snap Sheet · 3D Scale-Back</h2>
          </div>

          <div className="sd-topbar-actions">
            <span className="sd-status-pill" data-detent={detent}>
              <span className="sd-status-dot" aria-hidden="true" />
              {DETENT_SPECS[detent].label.toUpperCase()} ·{" "}
              {Math.round(telemetry.heightPct)}%
            </span>

            <Button
              className="sd-agent-btn"
              onClick={handleAgentPenetrate}
            >
              Run Agent Penetration
            </Button>

            <Button
              className="sd-play-btn"
              data-playing={demoPlaying ? "" : undefined}
              onClick={handleTogglePlay}
            >
              {demoPlaying ? <StopIcon /> : <PlayIcon />}
              {demoPlaying ? "Stop" : "Play Demo"}
            </Button>
          </div>
        </header>

        <div className="sd-stage-grid">
          <div className="sd-device-col">
            <div className="sd-device-bezel">
              <SnapDrawerRoot
                className="sd-device-cavity"
                aria-label="Flight Boarding Sheet"
                controller={controller}
                value={detent}
                onValueChange={handleDetentChange}
                onDemoPlayingChange={handleDemoPlayingChange}
                onDemoCue={handleDemoCue}
                onTelemetryChange={handleTelemetryChange}
              >
                <SnapDrawerViewport className="sd-viewport-bg">
                  <div className="sd-ios-bar">
                    <span>09:41</span>
                    <span className="sd-ios-pill">
                      {FLIGHT_INFO.flightNumber} · {FLIGHT_INFO.aircraft}
                    </span>
                    <span className="sd-ios-signal">5G · 94%</span>
                  </div>

                  <div className="sd-map-stage">
                    <FlightMapGraphic />

                    <div className="sd-map-header">
                      <div className="sd-route-card">
                        <div className="sd-route-eyebrow">
                          Live Flight Telemetry · Gate {FLIGHT_INFO.gate}
                        </div>
                        <div className="sd-route-codes">
                          <span>{FLIGHT_INFO.origin}</span>
                          <span className="sd-route-arrow" aria-hidden="true">
                            →
                          </span>
                          <span>{FLIGHT_INFO.destination}</span>
                        </div>
                        <div className="sd-route-sub">
                          {activeSeatLabel} · {FLIGHT_INFO.terminal}
                        </div>
                      </div>

                      <div className="sd-map-badges">
                        <span className="sd-live-chip">ON TIME · G14</span>
                        {cabinQuiet && (
                          <span className="sd-live-chip" data-tone="quiet">
                            QUIET CABIN
                          </span>
                        )}
                        {upgradedFirst && (
                          <span className="sd-live-chip" data-tone="first">
                            FIRST SUITE 1A
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="sd-map-metrics">
                      <div className="sd-map-stat">
                        <span className="sd-map-stat-k">Live Altitude</span>
                        <span className="sd-map-stat-v">
                          {FLIGHT_INFO.altitudeFt}
                        </span>
                        <span className="sd-map-stat-s">
                          {FLIGHT_INFO.flightLevel}
                        </span>
                      </div>
                      <div className="sd-map-stat">
                        <span className="sd-map-stat-k">Ground Spd</span>
                        <span className="sd-map-stat-v">
                          {FLIGHT_INFO.groundSpeed}
                        </span>
                        <span className="sd-map-stat-s">{FLIGHT_INFO.mach}</span>
                      </div>
                      <div className="sd-map-stat">
                        <span className="sd-map-stat-k">ETA NRT</span>
                        <span className="sd-map-stat-v">
                          {FLIGHT_INFO.etaRemaining}
                        </span>
                        <span className="sd-map-stat-s">
                          {FLIGHT_INFO.etaLocal}
                        </span>
                      </div>
                    </div>
                  </div>
                </SnapDrawerViewport>

                {detent === "closed" && (
                  <div className="sd-closed-dock">
                    <Button
                      className="sd-reopen-btn"
                      onClick={() =>
                        controller.setDetent("peek", { reason: "detent-button" })
                      }
                    >
                      Open Pass
                    </Button>
                  </div>
                )}

                <SnapDrawerBackdrop className="sd-backdrop" />

                <SnapDrawerSheet className="sd-sheet">
                  <SnapDrawerHandle
                    className="sd-handle"
                    aria-label="Sheet Height Handle"
                  >
                    <span className="sd-grab-bar" aria-hidden="true" />
                    <div className="sd-handle-meta">
                      <span className="sd-handle-detent">
                        {DETENT_SPECS[detent].label.toUpperCase()} ·{" "}
                        {Math.round(telemetry.heightPct)}%
                      </span>
                      <span className="sd-handle-tag">
                        {telemetry.overDragPct > 0.25
                          ? `RUBBER +${telemetry.overDragPct.toFixed(1)}%`
                          : `SCALE ${telemetry.bgScale.toFixed(2)}×`}
                      </span>
                    </div>
                  </SnapDrawerHandle>

                  <SnapDrawerContent className="sd-sheet-content">
                    {rank >= 1 && (
                      <div className="sd-peek-strip" data-tier="peek">
                        <span className="sd-boarding-pill">
                          <span
                            className="sd-boarding-pulse"
                            aria-hidden="true"
                          />
                          BOARDING · {FLIGHT_INFO.boardingGroup.toUpperCase()} ·
                          GATE {FLIGHT_INFO.gate}
                        </span>
                        <span className="sd-swipe-hint">
                          {rank === 1
                            ? "Drag handle ↑ for controls"
                            : "Esc or pull ↓ to peek"}
                        </span>
                      </div>
                    )}

                    {rank >= 2 && (
                      <div className="sd-tier-section" data-tier="half">
                        <div className="sd-gate-grid">
                          <div className="sd-gate-card">
                            <span className="sd-gate-k">Gate</span>
                            <span className="sd-gate-v">{FLIGHT_INFO.gate}</span>
                          </div>
                          <div className="sd-gate-card">
                            <span className="sd-gate-k">Seat</span>
                            <span className="sd-gate-v">{activeSeatCode}</span>
                          </div>
                          <div className="sd-gate-card">
                            <span className="sd-gate-k">Cabin</span>
                            <span className="sd-gate-v">
                              {upgradedFirst ? "First" : "Business"}
                            </span>
                          </div>
                        </div>

                        <div className="sd-switch-stack">
                          <Field className="sd-switch-field">
                            <div className="sd-field-copy">
                              <FieldLabel className="sd-field-label">
                                Priority Boarding
                              </FieldLabel>
                              <FieldDescription className="sd-field-desc">
                                Lane 1 biometric gate express
                              </FieldDescription>
                            </div>
                            <Switch
                              className="sd-switch"
                              checked={priorityBoarding}
                              onCheckedChange={(checked, details) => {
                                setPriorityBoarding(checked)
                                if (details.source === "agent") {
                                  setAgentReceipt(
                                    `Agent set Priority Boarding → ${checked ? "ON" : "OFF"}`
                                  )
                                }
                              }}
                            >
                              <SwitchThumb className="sd-switch-thumb" />
                            </Switch>
                          </Field>

                          <Field className="sd-switch-field">
                            <div className="sd-field-copy">
                              <FieldLabel className="sd-field-label">
                                Cabin Quiet Mode
                              </FieldLabel>
                              <FieldDescription className="sd-field-desc">
                                Mute chimes &amp; dim overhead reading lamp
                              </FieldDescription>
                            </div>
                            <Switch
                              className="sd-switch"
                              checked={cabinQuiet}
                              onCheckedChange={(checked, details) => {
                                setCabinQuiet(checked)
                                if (details.source === "agent") {
                                  setAgentReceipt(
                                    `Agent penetrated drawer → Cabin Quiet Mode ${checked ? "ON" : "OFF"}`
                                  )
                                }
                              }}
                            >
                              <SwitchThumb className="sd-switch-thumb" />
                            </Switch>
                          </Field>
                        </div>
                      </div>
                    )}

                    {rank >= 3 && (
                      <div className="sd-tier-section" data-tier="full">
                        <div className="sd-telemetry-strip">
                          <div className="sd-tele-cell">
                            <span className="sd-tele-k">Cruising</span>
                            <span className="sd-tele-v">
                              {FLIGHT_INFO.flightLevel}
                            </span>
                          </div>
                          <div className="sd-tele-cell">
                            <span className="sd-tele-k">Outside Air</span>
                            <span className="sd-tele-v">
                              {FLIGHT_INFO.outsideTemp}
                            </span>
                          </div>
                          <div className="sd-tele-cell">
                            <span className="sd-tele-k">Tailwind</span>
                            <span className="sd-tele-v">
                              {FLIGHT_INFO.tailwind}
                            </span>
                          </div>
                        </div>

                        <Field className="sd-seat-field">
                          <div className="sd-seat-head">
                            <FieldLabel className="sd-field-label">
                              Seat Assignment
                            </FieldLabel>
                            <span className="sd-seat-code">
                              {seatOption.seatCode} · {seatOption.detail}
                            </span>
                          </div>
                          <SegmentedControl
                            className="sd-seat-control"
                            value={seatPref}
                            onValueChange={(next, details) => {
                              if (
                                next === "window" ||
                                next === "middle" ||
                                next === "aisle"
                              ) {
                                setSeatPref(next)
                                if (details.source === "agent") {
                                  setAgentReceipt(
                                    `Agent penetrated Full detent → Seat Assignment: ${next}`
                                  )
                                }
                              }
                            }}
                          >
                            <SegmentedControlIndicator className="sd-seat-indicator" />
                            {SEAT_OPTIONS.map((option) => (
                              <SegmentedControlItem
                                key={option.value}
                                value={option.value}
                                className="sd-seat-item"
                              >
                                {option.label}
                              </SegmentedControlItem>
                            ))}
                          </SegmentedControl>
                        </Field>

                        <div className="sd-upgrade-row">
                          <div className="sd-upgrade-copy">
                            <span className="sd-upgrade-title">
                              {upgradedFirst
                                ? "First Class Confirmed · Suite 1A"
                                : "First Class Suite 1A Available"}
                            </span>
                            <span className="sd-upgrade-sub">
                              {upgradedFirst
                                ? "Priority lounge & chauffeur synced"
                                : `${FLIGHT_INFO.upgradeMiles} · requires confirmation`}
                            </span>
                          </div>
                          <Button
                            className="sd-upgrade-btn"
                            data-upgraded={upgradedFirst ? "" : undefined}
                            data-agent-confirm="Upgrades seat to First Class Suite 1A for 45,000 miles"
                            onClick={() => {
                              setUpgradedFirst(true)
                              setAgentReceipt(
                                "Upgraded to First Class Suite 1A (confirmed)"
                              )
                            }}
                          >
                            Upgrade to First
                          </Button>
                        </div>
                      </div>
                    )}
                  </SnapDrawerContent>
                </SnapDrawerSheet>
              </SnapDrawerRoot>
            </div>

            <span className="sd-device-caption">
              Drag the obsidian handle ↑↓ · Arrow keys / Home / End / Esc
            </span>
          </div>

          <aside
            className="sd-deck"
            aria-label="Live Detent Telemetry Deck"
          >
            <div className="sd-deck-card">
              <div className="sd-deck-head">
                <h3 className="sd-deck-eyebrow">Live Detent Spring Graph</h3>
                <span className="sd-deck-pill">
                  {DEMO_PHASE_LABELS[telemetry.demoPhase]}
                </span>
              </div>

              <div className="sd-metrics-row">
                <div className="sd-metric-box">
                  <span className="sd-metric-label">Height</span>
                  <span className="sd-metric-value" data-testid="metric-height">
                    {Math.round(telemetry.heightPct)}%
                  </span>
                  <span className="sd-metric-sub">
                    {telemetry.overDragPct > 0.25
                      ? `rubber +${telemetry.overDragPct.toFixed(1)}%`
                      : DETENT_SPECS[detent].label}
                  </span>
                </div>

                <div className="sd-metric-box">
                  <span className="sd-metric-label">Velocity</span>
                  <span
                    className="sd-metric-value"
                    data-testid="metric-velocity"
                  >
                    {velocityLabel}
                  </span>
                  <span className="sd-metric-sub">
                    {telemetry.dragging ? "pointer active" : "projected snap"}
                  </span>
                </div>

                <div className="sd-metric-box">
                  <span className="sd-metric-label">BG Scale</span>
                  <span className="sd-metric-value" data-testid="metric-scale">
                    {telemetry.bgScale.toFixed(2)}×
                  </span>
                  <span className="sd-metric-sub">
                    radius {telemetry.bgRadiusPx.toFixed(0)}px
                  </span>
                </div>
              </div>

              <div className="sd-graph-well">
                <div className="sd-graph-head">
                  <span>SPRING DETENT TRACE</span>
                  <span>
                    <code>--bg-scale</code> {telemetry.bgScale.toFixed(3)} ·{" "}
                    <code>--bg-radius</code> {telemetry.bgRadiusPx.toFixed(1)}px
                  </span>
                </div>

                <svg
                  className="sd-graph-svg"
                  viewBox="0 0 320 112"
                  fill="none"
                  aria-label="Live sheet height spring graph"
                >
                  <defs>
                    <linearGradient
                      id="sd-trace-fill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#ff4d00" stopOpacity="0.4" />
                      <stop
                        offset="100%"
                        stopColor="#ff4d00"
                        stopOpacity="0.02"
                      />
                    </linearGradient>
                  </defs>

                  <line
                    x1="8"
                    y1={guideFullY}
                    x2="312"
                    y2={guideFullY}
                    stroke="#ffffff"
                    strokeOpacity="0.16"
                    strokeDasharray="3 4"
                  />
                  <line
                    x1="8"
                    y1={guideHalfY}
                    x2="312"
                    y2={guideHalfY}
                    stroke="#ffffff"
                    strokeOpacity="0.14"
                    strokeDasharray="3 4"
                  />
                  <line
                    x1="8"
                    y1={guidePeekY}
                    x2="312"
                    y2={guidePeekY}
                    stroke="#ffffff"
                    strokeOpacity="0.14"
                    strokeDasharray="3 4"
                  />

                  <text
                    x="10"
                    y={guideFullY - 3}
                    fill="#a8a8b0"
                    fontSize="8"
                    fontFamily="monospace"
                  >
                    FULL 88%
                  </text>
                  <text
                    x="10"
                    y={guideHalfY - 3}
                    fill="#a8a8b0"
                    fontSize="8"
                    fontFamily="monospace"
                  >
                    HALF 56%
                  </text>
                  <text
                    x="10"
                    y={guidePeekY - 3}
                    fill="#a8a8b0"
                    fontSize="8"
                    fontFamily="monospace"
                  >
                    PEEK 22%
                  </text>

                  <path d={graph.areaPath} fill="url(#sd-trace-fill)" />
                  <path
                    d={graph.linePath}
                    stroke="#ff4d00"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle
                    cx={graph.lastX}
                    cy={graph.lastY}
                    r="4.5"
                    fill="#ffffff"
                    stroke="#ff4d00"
                    strokeWidth="2"
                  />
                </svg>

                <div className="sd-graph-foot">
                  <span>0% CLOSED</span>
                  <span>
                    <code>--sheet-progress</code>{" "}
                    {computeScaleBack(telemetry.heightPct).progress.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="sd-detent-bar" role="group" aria-label="Quick Detent Controls">
                {DETENT_ORDER.map((id) => {
                  const spec = DETENT_SPECS[id]
                  const active = detent === id
                  return (
                    <Button
                      key={id}
                      className="sd-detent-btn"
                      data-active={active ? "" : undefined}
                      aria-pressed={active}
                      onClick={() =>
                        controller.setDetent(id, { reason: "detent-button" })
                      }
                    >
                      <span>{spec.label}</span>
                      <span className="sd-detent-pct" aria-hidden="true">
                        {spec.heightPct}%
                      </span>
                    </Button>
                  )
                })}
              </div>
            </div>

            <div className="sd-agent-card">
              <div className="sd-agent-row">
                <h3 className="sd-deck-eyebrow">
                  ui-sdk Superpower · reveals: true
                </h3>
                <span className="sd-deck-pill">1-Call Penetration</span>
              </div>
              <p className="sd-agent-desc">
                {DETENT_SPECS[detent].summary}. Calling{" "}
                <strong>agent.act()</strong> on Cabin Quiet Mode or Seat
                Assignment penetrates Closed/Peek detents automatically, while
                Upgrade to First waits for human confirmation.
              </p>
              <div className="sd-vars-readout">
                <span className="sd-var-chip">
                  Quiet: <strong>{cabinQuiet ? "ON" : "OFF"}</strong>
                </span>
                <span className="sd-var-chip">
                  Priority: <strong>{priorityBoarding ? "ON" : "OFF"}</strong>
                </span>
                <span className="sd-var-chip">
                  Seat: <strong>{seatOption.label} ({activeSeatCode})</strong>
                </span>
                <span className="sd-var-chip">
                  Cabin: <strong>{upgradedFirst ? "First 1A" : "Business"}</strong>
                </span>
              </div>
              <p
                className="sd-agent-log"
                role="status"
                aria-live="polite"
                aria-label="Agent penetration status"
              >
                {agentReceipt}
              </p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
