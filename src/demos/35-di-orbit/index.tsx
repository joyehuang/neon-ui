"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import { createAgent, type AgentAction } from "@ui-sdk/react/agent"
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog"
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
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import {
  COMPACT_ARC,
  DEFAULT_PROGRESS,
  DEFAULT_REGION,
  DEPLOYMENT_META,
  EDGE_REGIONS,
  EXPANDED_ARC,
  curvePath,
  getCompactRegionPoint,
  getFrontierRegionId,
  getGlobalLatencyMs,
  getLiveRegionCount,
  getRegionById,
  getRegionPoint,
  getRegionReplicaCount,
  getRegionStatus,
  sampleCompactArc,
  sampleExpandedArc,
  type DemoPhase,
  type RegionDeployStatus,
  type RegionId,
} from "./data"
import {
  createOrbitIslandController,
  type OrbitIslandReason,
} from "./orbit-island"
import {
  OrbitNode,
  OrbitNodeList,
  OrbitPanel,
  OrbitPill,
  OrbitRoot,
  OrbitShell,
} from "./parts"
import "./styles.css"

export type GalleryAgent = ReturnType<typeof createAgent>

export const meta = {
  id: "35-di-orbit",
  number: "I13",
  title: "Dynamic Island · Orbital Arc",
  subtitle:
    "Obsidian Dynamic Island charting a live 5-region global edge rollout (SFO → IAD → FRA → HND → SYD) along a monochrome parabolic orbital flight path with roving POP pins, live latency telemetry, and a confirmed Halt Rollout gate.",
  inspiredBy: "Flighty Live Activity · Vercel Global Edge",
  uiSdkBehaviors: [
    "definePrimitive (orbit-island)",
    "createRovingFocus",
    "Slider",
    "Button",
    "AlertDialog",
    "data-agent-confirm",
    "createAgent",
  ],
  agentHighlight:
    "Exposes orbit-island actions (setExpanded, selectRegion, advanceRollout, resetRollout, playDemo, stopDemo) to agent.act() while gating Halt Global Rollout behind data-agent-confirm.",
} as const

type PendingApproval = {
  readonly control: string
  readonly confirm: string
  readonly resolve: (approved: boolean) => void
}

type GateSummary = {
  readonly ok: boolean
  readonly message: string
}

const EXPANDED_ARC_PATH = curvePath(EXPANDED_ARC)
const COMPACT_ARC_PATH = curvePath(COMPACT_ARC)
const EXPANDED_REGION_POINTS = EDGE_REGIONS.map((region) => ({
  region,
  point: getRegionPoint(region),
}))
const COMPACT_REGION_POINTS = EDGE_REGIONS.map((region) => ({
  region,
  point: getCompactRegionPoint(region),
}))

const DEMO_IGNITION_MS = 520
const DEMO_SWEEP_TICK_MS = 26
const DEMO_LIVE_HOLD_MS = 980
const DEMO_COMPACT_SETTLE_MS = 550

function syncStateUpdate<T>(
  source: string,
  setter: (value: T) => void,
  next: T
) {
  if (source === "agent") {
    try {
      flushSync(() => setter(next))
    } catch {
      setter(next)
    }
  } else {
    setter(next)
  }
}

function statusLabel(status: RegionDeployStatus): string {
  switch (status) {
    case "live":
      return "LIVE"
    case "propagating":
      return "PROPAGATING"
    case "queued":
      return "QUEUED"
    case "halted":
      return "HALTED"
  }
}

function demoPhaseBanner(
  phase: DemoPhase,
  selectedCode: string,
  progress: number
): string {
  switch (phase) {
    case "ignition":
      return "STAGE 1/4 · SFO IGNITION"
    case "sweeping":
      return `STAGE 2/4 · ORBITAL SWEEP → ${selectedCode} (${progress}%)`
    case "live":
      return "STAGE 3/4 · GLOBAL LIVE ✓"
    case "compact":
      return "STAGE 4/4 · COMPACT PILL"
    case "idle":
      return ""
  }
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent } = {}) {
  const [controller] = useState(() => createOrbitIslandController())
  const [expanded, setExpanded] = useState(false)
  const [selectedRegion, setSelectedRegion] = useState<RegionId>(DEFAULT_REGION)
  const [progress, setProgress] = useState(DEFAULT_PROGRESS)
  const [halted, setHalted] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [demoPhase, setDemoPhase] = useState<DemoPhase>("idle")
  const [gateSummary, setGateSummary] = useState<GateSummary | null>(null)
  const [pendingApproval, setPendingApproval] =
    useState<PendingApproval | null>(null)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const pendingApprovalRef = useRef<PendingApproval | null>(null)
  const haltAuthorizedRef = useRef(false)
  const demoTimeoutsRef = useRef<number[]>([])
  const demoIntervalRef = useRef<number | null>(null)

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    el.style.setProperty("--orbit-progress", (progress / 100).toFixed(4))
  }, [progress])

  const clearDemoTimers = useCallback(() => {
    for (const id of demoTimeoutsRef.current) {
      window.clearTimeout(id)
    }
    demoTimeoutsRef.current = []
    if (demoIntervalRef.current !== null) {
      window.clearInterval(demoIntervalRef.current)
      demoIntervalRef.current = null
    }
  }, [])

  const [localAgent] = useState<GalleryAgent | null>(() => {
    if (externalAgent) return null
    return createAgent({
      allow: (step: AgentAction, { signal }) => {
        if (!step.confirm) return true
        return new Promise<boolean>((resolve) => {
          pendingApprovalRef.current?.resolve(false)
          let settled = false
          const finish = (approved: boolean) => {
            if (settled) return
            settled = true
            signal.removeEventListener("abort", onAbort)
            pendingApprovalRef.current = null
            setPendingApproval(null)
            resolve(approved)
          }
          const onAbort = () => finish(false)
          signal.addEventListener("abort", onAbort, { once: true })
          const next: PendingApproval = {
            control: step.label ?? step.ref,
            confirm: step.confirm ?? "Confirm global rollout halt?",
            resolve: finish,
          }
          pendingApprovalRef.current = next
          setPendingApproval(next)
        })
      },
    })
  })

  const activeAgent = externalAgent ?? localAgent

  useEffect(() => {
    return () => {
      clearDemoTimers()
      pendingApprovalRef.current?.resolve(false)
    }
  }, [clearDemoTimers])

  useEffect(() => {
    if (!playing) {
      clearDemoTimers()
      return
    }

    clearDemoTimers()
    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms)
      demoTimeoutsRef.current.push(id)
    }

    let step = 0
    schedule(() => {
      setDemoPhase("sweeping")
      demoIntervalRef.current = window.setInterval(() => {
        step += 1
        setProgress(step)
        if (step === 25) setSelectedRegion("iad")
        else if (step === 50) setSelectedRegion("fra")
        else if (step === 75) setSelectedRegion("hnd")
        else if (step >= 100) {
          setSelectedRegion("syd")
          if (demoIntervalRef.current !== null) {
            window.clearInterval(demoIntervalRef.current)
            demoIntervalRef.current = null
          }
          setDemoPhase("live")
          schedule(() => {
            setDemoPhase("compact")
            setExpanded(false)
            schedule(() => {
              setDemoPhase("idle")
              setPlaying(false)
            }, DEMO_COMPACT_SETTLE_MS)
          }, DEMO_LIVE_HOLD_MS)
        }
      }, DEMO_SWEEP_TICK_MS)
    }, DEMO_IGNITION_MS)

    return clearDemoTimers
  }, [playing, clearDemoTimers])

  const handleExpandedChange = useCallback(
    (next: boolean, details: ChangeDetails<OrbitIslandReason>) => {
      syncStateUpdate(details.source, setExpanded, next)
    },
    []
  )

  const handleSelectedRegionChange = useCallback(
    (next: RegionId, details: ChangeDetails<OrbitIslandReason>) => {
      syncStateUpdate(details.source, setSelectedRegion, next)
    },
    []
  )

  const handleProgressChange = useCallback(
    (next: number, details: ChangeDetails<OrbitIslandReason>) => {
      if (details.reason === "scrub-progress") {
        clearDemoTimers()
        setPlaying(false)
        setDemoPhase("idle")
      }
      syncStateUpdate(details.source, setProgress, next)
    },
    [clearDemoTimers]
  )

  const handleHaltedChange = useCallback(
    (next: boolean, details: ChangeDetails<OrbitIslandReason>) => {
      if (next && details.source === "agent" && !haltAuthorizedRef.current) {
        details.cancel()
        setGateSummary({
          ok: false,
          message: "Blocked unconfirmed agent halt · use Halt Global Rollout gate",
        })
        return
      }
      if (next) {
        clearDemoTimers()
      }
      syncStateUpdate(details.source, setHalted, next)
    },
    [clearDemoTimers]
  )

  const handlePlayingChange = useCallback(
    (next: boolean, details: ChangeDetails<OrbitIslandReason>) => {
      if (!next) {
        clearDemoTimers()
      }
      syncStateUpdate(details.source, setPlaying, next)
    },
    [clearDemoTimers]
  )

  const handleDemoPhaseChange = useCallback(
    (next: DemoPhase, details: ChangeDetails<OrbitIslandReason>) => {
      syncStateUpdate(details.source, setDemoPhase, next)
    },
    []
  )

  const handleSliderChange = useCallback(
    (next: number, details: { source: string }) => {
      clearDemoTimers()
      setPlaying(false)
      setDemoPhase("idle")
      if (halted) {
        setHalted(false)
      }
      const frontier = getFrontierRegionId(next)
      syncStateUpdate(details.source, setProgress, next)
      syncStateUpdate(details.source, setSelectedRegion, frontier)
    },
    [clearDemoTimers, halted]
  )

  const handleHaltButtonPress = useCallback(() => {
    haltAuthorizedRef.current = true
    try {
      clearDemoTimers()
      controller.haltRollout({ reason: "halt-rollout" })
      setGateSummary({
        ok: true,
        message: "Global rollout halted · propagation frozen",
      })
    } finally {
      haltAuthorizedRef.current = false
    }
  }, [clearDemoTimers, controller])

  const handlePlayToggle = useCallback(() => {
    setGateSummary(null)
    if (playing) {
      controller.stopDemo({ reason: "stop-demo" })
    } else {
      controller.playDemo({ reason: "play-demo" })
    }
  }, [controller, playing])

  const handleAdvancePress = useCallback(() => {
    if (playing) {
      controller.stopDemo({ reason: "stop-demo" })
    }
    setGateSummary(null)
    controller.advanceRollout({ reason: "advance-rollout" })
  }, [controller, playing])

  const handleResetPress = useCallback(() => {
    setGateSummary(null)
    controller.resetRollout({ reason: "reset-rollout" })
  }, [controller])

  const handleToggleExpandPress = useCallback(() => {
    if (playing) {
      controller.stopDemo({ reason: "stop-demo" })
    }
    controller.toggleExpanded({ reason: "trigger-press" })
  }, [controller, playing])

  const handleRunAgentHaltCheck = useCallback(async () => {
    if (!activeAgent) return
    setGateSummary(null)
    const result = await activeAgent.act({
      steps: [
        {
          ref: "Orbital Rollout Island",
          action: "setExpanded",
          args: [true],
        },
        {
          ref: "Halt Global Rollout",
          action: "press",
        },
      ],
    })
    setGateSummary(
      result.ok
        ? {
            ok: true,
            message: "Agent halt approved by human gate · rollout frozen",
          }
        : {
            ok: false,
            message: result.error?.message ?? "Agent halt refused by human gate",
          }
    )
  }, [activeAgent])

  const activeRegion = useMemo(
    () => getRegionById(selectedRegion),
    [selectedRegion]
  )
  const activeRegionStatus = useMemo(
    () => getRegionStatus(activeRegion, progress, halted),
    [activeRegion, progress, halted]
  )
  const activeRegionReplicas = useMemo(
    () => getRegionReplicaCount(activeRegion, progress, halted),
    [activeRegion, progress, halted]
  )
  const liveCount = useMemo(
    () => getLiveRegionCount(progress, halted),
    [progress, halted]
  )
  const globalLatencyMs = useMemo(
    () => getGlobalLatencyMs(progress, halted),
    [progress, halted]
  )
  const isGlobalLive = !halted && progress >= 100
  const expandedSample = useMemo(() => sampleExpandedArc(progress), [progress])
  const compactSample = useMemo(() => sampleCompactArc(progress), [progress])
  const frontierRegionId = useMemo(
    () => getFrontierRegionId(progress),
    [progress]
  )

  const rolloutStatusText = halted
    ? "HALTED"
    : isGlobalLive
      ? "GLOBAL LIVE ✓"
      : `PROPAGATING ${progress}%`

  const phaseText = demoPhaseBanner(demoPhase, activeRegion.code, progress)

  return (
    <div
      ref={stageRef}
      className="demo-di-orbit"
      data-expanded={expanded ? "" : undefined}
      data-halted={halted ? "" : undefined}
      data-live={isGlobalLive ? "" : undefined}
      data-playing={playing ? "" : undefined}
    >
      <div className="orbit-studio">
        <header className="orbit-topbar">
          <div className="orbit-brand">
            <span className="orbit-badge">I13</span>
            <h2 className="orbit-title">Dynamic Island · Orbital Arc</h2>
            <span className="orbit-route-tag">SFO → SYD · 5 EDGE POPS</span>
          </div>
          <div className="orbit-topbar-meta">
            <span
              className="orbit-status-chip"
              data-tone={halted ? "halted" : isGlobalLive ? "live" : "active"}
            >
              <span className="orbit-status-dot" aria-hidden="true" />
              {rolloutStatusText}
            </span>
            <span className="orbit-latency-chip">
              <span className="orbit-chip-k">GLOBAL P99</span>
              <span className="orbit-chip-v">{globalLatencyMs}ms</span>
            </span>
          </div>
        </header>

        <section className="orbit-stage" aria-label="Dynamic Island showcase">
          <div className="orbit-stage-glow" aria-hidden="true" />

          <div className="orbit-device-frame">
            <div className="orbit-device-status" aria-hidden="true">
              <span className="orbit-device-time">09:41</span>
              <span className="orbit-device-signal">EDGE · 5G</span>
            </div>

            <OrbitRoot
              aria-label="Orbital Rollout Island"
              className="orbit-island-root"
              controller={controller}
              expanded={expanded}
              onExpandedChange={handleExpandedChange}
              selectedRegion={selectedRegion}
              onSelectedRegionChange={handleSelectedRegionChange}
              progress={progress}
              onProgressChange={handleProgressChange}
              halted={halted}
              onHaltedChange={handleHaltedChange}
              playing={playing}
              onPlayingChange={handlePlayingChange}
              demoPhase={demoPhase}
              onDemoPhaseChange={handleDemoPhaseChange}
            >
              <OrbitShell
                aria-label="Dynamic Island Surface"
                className="orbit-island-shell"
              >
                <OrbitPill
                  aria-label="Expand Orbital Island"
                  className="orbit-compact-pill"
                >
                  <span className="orbit-pill-endpoint">
                    <span
                      className="orbit-pill-dot"
                      data-tone={
                        halted ? "halted" : isGlobalLive ? "live" : "active"
                      }
                      aria-hidden="true"
                    />
                    <span className="orbit-pill-code">SFO</span>
                  </span>

                  <svg
                    className="orbit-compact-svg"
                    viewBox="0 0 116 24"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient
                        id="orbit-compact-grad"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="0%"
                      >
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
                        <stop offset="72%" stopColor="#ffffff" stopOpacity="0.95" />
                        <stop
                          offset="100%"
                          stopColor={halted ? "#f87171" : "#10b981"}
                          stopOpacity="1"
                        />
                      </linearGradient>
                    </defs>
                    <path
                      d={COMPACT_ARC_PATH}
                      className="orbit-compact-track"
                    />
                    <path
                      d={COMPACT_ARC_PATH}
                      className="orbit-compact-progress"
                      stroke="url(#orbit-compact-grad)"
                      strokeDasharray={compactSample.totalLength.toFixed(2)}
                      strokeDashoffset={(
                        compactSample.totalLength - compactSample.lengthAtT
                      ).toFixed(2)}
                    />
                    {COMPACT_REGION_POINTS.map(({ region, point }) => {
                      const status = getRegionStatus(region, progress, halted)
                      return (
                        <circle
                          key={region.id}
                          cx={point.x.toFixed(2)}
                          cy={point.y.toFixed(2)}
                          r={status === "live" ? "1.65" : "1.15"}
                          className="orbit-compact-tick"
                          data-status={status}
                        />
                      )
                    })}
                    <circle
                      cx={compactSample.x.toFixed(2)}
                      cy={compactSample.y.toFixed(2)}
                      r="5.2"
                      className="orbit-bead-halo"
                      data-tone={
                        halted ? "halted" : isGlobalLive ? "live" : "active"
                      }
                    />
                    <circle
                      cx={compactSample.x.toFixed(2)}
                      cy={compactSample.y.toFixed(2)}
                      r="2.3"
                      className="orbit-bead-core"
                    />
                  </svg>

                  <span className="orbit-pill-tail">
                    <span className="orbit-pill-code">SYD</span>
                    <span
                      className="orbit-pill-count"
                      data-tone={
                        halted ? "halted" : isGlobalLive ? "live" : "active"
                      }
                    >
                      {halted ? "HALT" : `${liveCount}/5`}
                    </span>
                  </span>
                </OrbitPill>

                <OrbitPanel
                  aria-label="Orbital Rollout Telemetry"
                  className="orbit-expanded-panel"
                >
                  <div className="orbit-panel-header">
                    <div className="orbit-panel-id">
                      <span
                        className="orbit-pill-dot"
                        data-tone={
                          halted ? "halted" : isGlobalLive ? "live" : "active"
                        }
                        aria-hidden="true"
                      />
                      <span className="orbit-panel-kicker">EDGE ROLLOUT</span>
                      <span className="orbit-panel-sha">
                        {DEPLOYMENT_META.id}
                      </span>
                      <span
                        className="orbit-panel-pill"
                        data-tone={
                          halted ? "halted" : isGlobalLive ? "live" : "active"
                        }
                      >
                        {rolloutStatusText}
                      </span>
                    </div>

                    <div className="orbit-panel-right">
                      <span className="orbit-panel-metric">
                        {globalLatencyMs}ms
                      </span>
                      <span className="orbit-panel-count">{liveCount}/5</span>
                      <Button
                        className="orbit-collapse-btn"
                        aria-label="Collapse Orbital Island"
                        onClick={() => {
                          if (playing) {
                            controller.stopDemo({ reason: "stop-demo" })
                          }
                          controller.setExpanded(false, {
                            reason: "trigger-press",
                          })
                        }}
                      >
                        <span aria-hidden="true">×</span>
                      </Button>
                    </div>
                  </div>

                  <div className="orbit-arc-stage">
                    <svg
                      className="orbit-arc-svg"
                      viewBox="0 0 456 108"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient
                          id="orbit-main-grad"
                          x1="0%"
                          y1="0%"
                          x2="100%"
                          y2="0%"
                        >
                          <stop
                            offset="0%"
                            stopColor="#ffffff"
                            stopOpacity="0.45"
                          />
                          <stop
                            offset="68%"
                            stopColor="#fafafa"
                            stopOpacity="0.96"
                          />
                          <stop
                            offset="100%"
                            stopColor={halted ? "#f87171" : "#10b981"}
                            stopOpacity="1"
                          />
                        </linearGradient>
                        <radialGradient id="orbit-bead-rad" cx="50%" cy="50%" r="50%">
                          <stop
                            offset="0%"
                            stopColor={halted ? "#f87171" : "#22c55e"}
                            stopOpacity="0.62"
                          />
                          <stop
                            offset="100%"
                            stopColor={halted ? "#f87171" : "#22c55e"}
                            stopOpacity="0"
                          />
                        </radialGradient>
                      </defs>

                      <path
                        d="M 16 92 Q 228 40 440 92"
                        className="orbit-horizon-line"
                      />
                      <path
                        d="M 54 84 Q 228 24 402 84"
                        className="orbit-horizon-line orbit-horizon-inner"
                      />

                      <path
                        d={EXPANDED_ARC_PATH}
                        className="orbit-arc-track"
                      />

                      <path
                        d={EXPANDED_ARC_PATH}
                        className="orbit-arc-glow"
                        data-tone={
                          halted ? "halted" : isGlobalLive ? "live" : "active"
                        }
                        strokeDasharray={expandedSample.totalLength.toFixed(2)}
                        strokeDashoffset={(
                          expandedSample.totalLength - expandedSample.lengthAtT
                        ).toFixed(2)}
                      />

                      <path
                        d={EXPANDED_ARC_PATH}
                        className="orbit-arc-progress"
                        stroke="url(#orbit-main-grad)"
                        strokeDasharray={expandedSample.totalLength.toFixed(2)}
                        strokeDashoffset={(
                          expandedSample.totalLength - expandedSample.lengthAtT
                        ).toFixed(2)}
                      />

                      {EXPANDED_REGION_POINTS.map(({ region, point }) => {
                        const status = getRegionStatus(region, progress, halted)
                        const isPulsing =
                          !halted &&
                          (status === "propagating" ||
                            region.id === frontierRegionId ||
                            region.id === selectedRegion)
                        return (
                          <g key={region.id}>
                            <line
                              x1={point.x.toFixed(2)}
                              y1={point.y.toFixed(2)}
                              x2={point.x.toFixed(2)}
                              y2="92"
                              className="orbit-drop-meridian"
                              data-selected={
                                selectedRegion === region.id ? "" : undefined
                              }
                            />
                            {isPulsing && (
                              <circle
                                cx={point.x.toFixed(2)}
                                cy={point.y.toFixed(2)}
                                r="11"
                                className="orbit-pulse-ring"
                                data-status={status}
                              />
                            )}
                          </g>
                        )
                      })}

                      <circle
                        cx={expandedSample.x.toFixed(2)}
                        cy={expandedSample.y.toFixed(2)}
                        r="11.5"
                        fill="url(#orbit-bead-rad)"
                        className="orbit-travel-halo"
                      />
                      <circle
                        cx={expandedSample.x.toFixed(2)}
                        cy={expandedSample.y.toFixed(2)}
                        r="3.2"
                        className="orbit-travel-core"
                        data-tone={
                          halted ? "halted" : isGlobalLive ? "live" : "active"
                        }
                      />
                    </svg>

                    <OrbitNodeList
                      aria-label="Global edge regions"
                      className="orbit-node-layer"
                    >
                      {EDGE_REGIONS.map((region) => (
                        <OrbitNode
                          key={region.id}
                          value={region.id}
                          className="orbit-region-node"
                        >
                          <span className="orbit-node-pin" aria-hidden="true" />
                          <span className="orbit-node-code">{region.code}</span>
                          <span className="orbit-sr-only">
                            {" "}
                            {region.city}
                          </span>
                        </OrbitNode>
                      ))}
                    </OrbitNodeList>
                  </div>

                  <div
                    className="orbit-telemetry-strip"
                    data-status={activeRegionStatus}
                  >
                    <div className="orbit-telemetry-region">
                      <span className="orbit-telemetry-code">
                        {activeRegion.code}
                      </span>
                      <div className="orbit-telemetry-place">
                        <span className="orbit-telemetry-city">
                          {activeRegion.city}
                        </span>
                        <span className="orbit-telemetry-zone">
                          {activeRegion.cdnPop} · {activeRegion.zone}
                        </span>
                      </div>
                      <span
                        className="orbit-region-badge"
                        data-status={activeRegionStatus}
                      >
                        {statusLabel(activeRegionStatus)}
                      </span>
                    </div>

                    <div className="orbit-telemetry-stats">
                      <div className="orbit-stat-cell">
                        <span className="orbit-stat-k">COLD</span>
                        <span className="orbit-stat-v">
                          {activeRegion.coldStartMs}ms
                        </span>
                      </div>
                      <div className="orbit-stat-cell">
                        <span className="orbit-stat-k">REPLICAS</span>
                        <span className="orbit-stat-v">
                          {activeRegionReplicas}/{activeRegion.replicas}
                        </span>
                      </div>
                      <div className="orbit-stat-cell">
                        <span className="orbit-stat-k">P99</span>
                        <span className="orbit-stat-v">
                          {activeRegion.p99Ms}ms
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="orbit-panel-footer">
                    <Field className="orbit-scrub-field">
                      <div className="orbit-scrub-meta">
                        <FieldLabel className="orbit-scrub-label">
                          Rollout progress
                        </FieldLabel>
                      </div>
                      <Slider
                        min={0}
                        max={100}
                        step={1}
                        value={progress}
                        onValueChange={handleSliderChange}
                        format={(val) => `${val}%`}
                        className="orbit-slider"
                      >
                        <SliderControl className="orbit-slider-control">
                          <SliderTrack className="orbit-slider-track">
                            <SliderIndicator className="orbit-slider-indicator" />
                            <SliderThumb className="orbit-slider-thumb" />
                          </SliderTrack>
                        </SliderControl>
                        <SliderValue className="orbit-slider-value" />
                      </Slider>
                    </Field>

                    <div className="orbit-panel-actions">
                      <Button
                        className="orbit-island-btn orbit-advance-btn"
                        disabled={halted || isGlobalLive}
                        focusableWhenDisabled
                        onClick={handleAdvancePress}
                      >
                        {isGlobalLive ? "Global Live ✓" : "Advance Stage"}
                      </Button>
                      <Button
                        className="orbit-island-btn orbit-halt-btn"
                        data-agent-confirm="Halt global edge rollout across all 5 POPs and freeze propagation?"
                        disabled={halted}
                        focusableWhenDisabled
                        onClick={handleHaltButtonPress}
                      >
                        Halt Global Rollout
                      </Button>
                    </div>
                  </div>
                </OrbitPanel>
              </OrbitShell>
            </OrbitRoot>

            <div className="orbit-backdrop-deck">
              <div className="orbit-backdrop-head">
                <div className="orbit-backdrop-title">
                  <span className="orbit-mono-dim">{DEPLOYMENT_META.bundle}</span>
                  <span className="orbit-mono-sep">·</span>
                  <span className="orbit-mono-dim">{DEPLOYMENT_META.commit}</span>
                  <span className="orbit-mono-sep">·</span>
                  <span className="orbit-mono-dim">{DEPLOYMENT_META.branch}</span>
                </div>
                <div className="orbit-phase-banner" data-active={phaseText ? "" : undefined}>
                  {phaseText || `${liveCount}/5 EDGE POPS SERVING · ${activeRegion.coords}`}
                </div>
              </div>

              <div className="orbit-progress-rail" aria-hidden="true">
                <div className="orbit-progress-fill" />
              </div>

              <div className="orbit-ledger-grid" aria-label="Edge POP rollout ledger">
                {EDGE_REGIONS.map((region) => {
                  const status = getRegionStatus(region, progress, halted)
                  const replicas = getRegionReplicaCount(region, progress, halted)
                  const isSelected = selectedRegion === region.id
                  return (
                    <div
                      key={region.id}
                      className="orbit-ledger-cell"
                      data-status={status}
                      data-selected={isSelected ? "" : undefined}
                    >
                      <div className="orbit-ledger-top">
                        <span className="orbit-ledger-code">{region.code}</span>
                        <span
                          className="orbit-ledger-dot"
                          data-status={status}
                          aria-hidden="true"
                        />
                      </div>
                      <span className="orbit-ledger-city">{region.city}</span>
                      <span className="orbit-ledger-metrics">
                        {region.coldStartMs}ms · {replicas}/{region.replicas}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        <footer className="orbit-dock">
          <div className="orbit-dock-primary">
            <Button
              className="orbit-play-btn"
              data-playing={playing ? "" : undefined}
              onClick={handlePlayToggle}
            >
              {playing ? "■ Stop" : "▶ Play Demo"}
            </Button>
            <Button
              className="orbit-dock-btn"
              onClick={handleToggleExpandPress}
            >
              {expanded ? "Collapse Pill" : "Expand Arc"}
            </Button>
            <Button
              className="orbit-dock-btn"
              disabled={halted || isGlobalLive}
              focusableWhenDisabled
              onClick={handleAdvancePress}
            >
              Next POP
            </Button>
            <Button className="orbit-dock-btn" onClick={handleResetPress}>
              Reset Rollout
            </Button>
          </div>

          <div className="orbit-dock-agent">
            {gateSummary && (
              <span
                className="orbit-gate-toast"
                data-ok={gateSummary.ok ? "" : undefined}
              >
                {gateSummary.message}
              </span>
            )}
            <Button
              className="orbit-dock-btn orbit-agent-btn"
              onClick={handleRunAgentHaltCheck}
            >
              Test Agent Halt Gate
            </Button>
          </div>
        </footer>
      </div>

      {pendingApproval && (
        <AlertDialog
          open
          onOpenChange={(open) => {
            if (!open) {
              pendingApproval.resolve(false)
            }
          }}
        >
          <AlertDialogBackdrop className="orbit-dialog-backdrop" />
          <AlertDialogContent className="orbit-dialog-content">
            <AlertDialogTitle className="orbit-dialog-title">
              Confirm Global Rollout Halt
            </AlertDialogTitle>
            <AlertDialogDescription className="orbit-dialog-desc">
              {pendingApproval.confirm}
            </AlertDialogDescription>
            <div className="orbit-dialog-actions">
              <AlertDialogClose
                value="cancel"
                className="orbit-dialog-cancel"
                onClick={() => pendingApproval.resolve(false)}
              >
                Keep Running
              </AlertDialogClose>
              <AlertDialogClose
                value="confirm"
                className="orbit-dialog-confirm"
                onClick={() => pendingApproval.resolve(true)}
              >
                Approve Halt
              </AlertDialogClose>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  )
}
