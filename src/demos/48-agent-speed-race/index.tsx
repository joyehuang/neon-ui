"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select"
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@ui-sdk/react/tabs"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
} from "react"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  buildAgentMissionSteps,
  buildVisionTimeline,
  estimateJsonTokens,
  formatLatencyMs,
  formatSpeedup,
  getRegionCode,
  getRegionLabel,
  getScenarioById,
  getTierLabel,
  isSameDeployConfig,
  RACE_SCENARIOS,
  REGIONS,
  TIERS,
  UI_SDK_BASELINE_TOKENS,
  VISION_TOTAL_CALLS,
  VISION_TOTAL_MS,
  VISION_TOTAL_TOKENS,
  type ConfigTabId,
  type CursorTarget,
  type DeployConfig,
  type RaceScenario,
  type RaceStatus,
  type RegionId,
  type ScenarioId,
  type TierId,
  type VisionCallStep,
} from "./data"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "48-agent-speed-race",
  number: "A01",
  title: "Speed Race · ui-sdk vs Browser-Use",
  subtitle:
    "Live split-screen deployment showdown pitting single-call ui-sdk Agent Bridge execution against screenshot-driven Vision Browser-Use.",
  inspiredBy: "Vercel Speed Benchmarks · F1 Telemetry",
  uiSdkBehaviors: [
    "createAgent (act)",
    "Tabs (reveals)",
    "Select",
    "SegmentedControl",
    "Slider",
    "Switch",
  ],
  agentHighlight:
    "Runs a live 5-step agent.act() call that penetrates the closed Advanced tab natively in milliseconds with zero screenshots.",
}

type ActResult = Awaited<ReturnType<GalleryAgent["act"]>>

const REGION_SELECT_ITEMS = REGIONS.map((item) => ({
  value: item.value,
  label: item.label,
}))

function ChevronIcon(): JSX.Element {
  return (
    <svg
      className="sr-chevron-icon"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4.5 6.5 8 10l3.5-3.5" />
    </svg>
  )
}

function CheckIcon(): JSX.Element {
  return (
    <svg
      className="sr-check-icon"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
    </svg>
  )
}

function GhostPointerSvg(): JSX.Element {
  return (
    <svg
      className="sr-ghost-svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 3.5L19 11.2L12.6 13.4L10.4 19.8L5 3.5Z"
        fill="#fafafa"
        stroke="#09090b"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function isRegionId(value: string | null): value is RegionId {
  return (
    value === "iad1" ||
    value === "fra1" ||
    value === "hnd1" ||
    value === "syd1"
  )
}

function isTierId(value: string | null): value is TierId {
  return value === "hobby" || value === "pro" || value === "enterprise"
}

function isConfigTabId(value: string | null): value is ConfigTabId {
  return value === "general" || value === "advanced"
}

function applyVisionMutation(
  prev: DeployConfig,
  scenario: RaceScenario,
  mutates: VisionCallStep["mutates"]
): DeployConfig {
  switch (mutates) {
    case "region":
      return { ...prev, region: scenario.target.region }
    case "tier":
      return { ...prev, tier: scenario.target.tier }
    case "replicas":
      return { ...prev, replicas: scenario.target.replicas }
    case "tab":
      return { ...prev, tab: "advanced" }
    case "canary":
      return { ...prev, canary: scenario.target.canary }
    case "deploy":
      return { ...prev, deployed: true }
    default:
      return prev
  }
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: GalleryAgent
}): JSX.Element {
  const [agent] = useState<GalleryAgent>(() => externalAgent ?? createAgent())
  const [scenarioId, setScenarioId] = useState<ScenarioId>("edge-canary")
  const scenario = useMemo(() => getScenarioById(scenarioId), [scenarioId])
  const visionTimeline = useMemo(
    () => buildVisionTimeline(scenario),
    [scenario]
  )

  const [leftConfig, setLeftConfig] = useState<DeployConfig>(scenario.baseline)
  const [rightConfig, setRightConfig] = useState<DeployConfig>(
    scenario.baseline
  )
  const leftConfigRef = useRef<DeployConfig>(scenario.baseline)
  leftConfigRef.current = leftConfig

  const [isDemoPlaying, setIsDemoPlaying] = useState(false)
  const [uiStatus, setUiStatus] = useState<RaceStatus>("idle")
  const [uiLatencyMs, setUiLatencyMs] = useState(0)
  const [uiCalls, setUiCalls] = useState(0)
  const [uiTokens, setUiTokens] = useState(0)
  const [uiLastSource, setUiLastSource] = useState<"idle" | "agent" | "user">(
    "idle"
  )
  const [lastActResult, setLastActResult] = useState<ActResult | null>(null)
  const [showJson, setShowJson] = useState(false)

  const [visionStatus, setVisionStatus] = useState<RaceStatus>("idle")
  const [visionElapsedMs, setVisionElapsedMs] = useState(0)
  const [visionCalls, setVisionCalls] = useState(0)
  const [visionTokens, setVisionTokens] = useState(0)
  const [visionStepIndex, setVisionStepIndex] = useState(0)
  const [visionCursor, setVisionCursor] = useState<CursorTarget>("idle")
  const [visionCoords, setVisionCoords] = useState("(0, 0)")
  const [visionOverlay, setVisionOverlay] = useState("")
  const [visionPhase, setVisionPhase] = useState<
    "idle" | "capture" | "vlm" | "click" | "misclick"
  >("idle")
  const [visionShutter, setVisionShutter] = useState(false)
  const [visionClickState, setVisionClickState] = useState<
    "none" | "hit" | "miss"
  >("none")

  const raceRunIdRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const timeoutsRef = useRef<Set<number>>(new Set())
  const intervalRef = useRef<number | null>(null)

  const clearAllTimers = useCallback(() => {
    for (const id of timeoutsRef.current) {
      window.clearTimeout(id)
    }
    timeoutsRef.current.clear()
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const scheduleTimeout = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      timeoutsRef.current.delete(id)
      fn()
    }, delayMs)
    timeoutsRef.current.add(id)
    return id
  }, [])

  const resetToScenario = useCallback(
    (nextScenario: RaceScenario) => {
      raceRunIdRef.current += 1
      abortRef.current?.abort()
      abortRef.current = null
      clearAllTimers()

      setIsDemoPlaying(false)
      setLeftConfig(nextScenario.baseline)
      setRightConfig(nextScenario.baseline)
      setUiStatus("idle")
      setUiLatencyMs(0)
      setUiCalls(0)
      setUiTokens(0)
      setUiLastSource("idle")
      setLastActResult(null)

      setVisionStatus("idle")
      setVisionElapsedMs(0)
      setVisionCalls(0)
      setVisionTokens(0)
      setVisionStepIndex(0)
      setVisionCursor("idle")
      setVisionCoords("(0, 0)")
      setVisionOverlay("")
      setVisionPhase("idle")
      setVisionShutter(false)
      setVisionClickState("none")
    },
    [clearAllTimers]
  )

  useEffect(() => {
    return () => {
      raceRunIdRef.current += 1
      abortRef.current?.abort()
      clearAllTimers()
    }
  }, [clearAllTimers])

  const executeUiSdkMission = useCallback(
    async (activeScenario: RaceScenario, runId: number) => {
      const steps = buildAgentMissionSteps(activeScenario)
      const controller = new AbortController()
      abortRef.current = controller

      setUiStatus("running")
      const snapshotBefore = agent.snapshot().filter((entry) => !entry.offPage)
      const startedAt = performance.now()

      try {
        const result = await agent.act(
          { steps },
          { signal: controller.signal }
        )
        const elapsedMs = Math.max(0.4, performance.now() - startedAt)
        if (raceRunIdRef.current !== runId) return

        const measuredTokens = estimateJsonTokens({
          snapshot: snapshotBefore,
          steps,
        })
        setUiLatencyMs(elapsedMs)
        setUiCalls(1)
        setUiTokens(measuredTokens)
        setLastActResult(result)
        setUiLastSource("agent")
        setUiStatus("finished")
      } catch {
        if (raceRunIdRef.current !== runId) return
        setUiStatus("idle")
      }
    },
    [agent]
  )

  const startVisionLane = useCallback(
    (activeScenario: RaceScenario, runId: number) => {
      const timeline = buildVisionTimeline(activeScenario)
      setRightConfig(activeScenario.baseline)
      setVisionStatus("running")
      setVisionElapsedMs(0)
      setVisionCalls(0)
      setVisionTokens(0)
      setVisionStepIndex(0)
      setVisionCursor("idle")
      setVisionShutter(false)
      setVisionClickState("none")

      const startedAt = Date.now()
      intervalRef.current = window.setInterval(() => {
        if (raceRunIdRef.current !== runId) return
        const elapsed = Math.min(VISION_TOTAL_MS, Date.now() - startedAt)
        setVisionElapsedMs(elapsed)
        const progress = elapsed / VISION_TOTAL_MS
        setVisionTokens(Math.round(VISION_TOTAL_TOKENS * progress))
      }, 50)

      let cursorStartMs = 0
      for (const step of timeline) {
        const stepStart = cursorStartMs
        scheduleTimeout(() => {
          if (raceRunIdRef.current !== runId) return
          setVisionStepIndex(step.index)
          setVisionCalls(step.index)
          setVisionCursor(step.cursor)
          setVisionCoords(step.coords)
          setVisionOverlay(step.overlayLabel)
          setVisionPhase(step.phase)

          if (step.phase === "capture" || step.phase === "click") {
            setVisionShutter(true)
            scheduleTimeout(() => {
              if (raceRunIdRef.current !== runId) return
              setVisionShutter(false)
            }, 240)
          } else {
            setVisionShutter(false)
          }

          if (step.phase === "misclick") {
            scheduleTimeout(() => {
              if (raceRunIdRef.current !== runId) return
              setVisionClickState("miss")
              scheduleTimeout(() => {
                if (raceRunIdRef.current !== runId) return
                setVisionClickState("none")
              }, 460)
            }, 340)
          } else if (step.mutates) {
            scheduleTimeout(() => {
              if (raceRunIdRef.current !== runId) return
              setVisionClickState("hit")
              setRightConfig((prev) =>
                applyVisionMutation(prev, activeScenario, step.mutates)
              )
              scheduleTimeout(() => {
                if (raceRunIdRef.current !== runId) return
                setVisionClickState("none")
              }, 260)
            }, Math.round(step.durationMs * 0.55))
          }
        }, stepStart)

        cursorStartMs += step.durationMs
      }

      scheduleTimeout(() => {
        if (raceRunIdRef.current !== runId) return
        if (intervalRef.current !== null) {
          window.clearInterval(intervalRef.current)
          intervalRef.current = null
        }
        setVisionElapsedMs(VISION_TOTAL_MS)
        setVisionCalls(VISION_TOTAL_CALLS)
        setVisionTokens(VISION_TOTAL_TOKENS)
        setVisionStepIndex(VISION_TOTAL_CALLS)
        setVisionPhase("idle")
        setVisionOverlay("Completed in 9 calls · 9 PNG screenshots")
        setVisionShutter(false)
        setVisionClickState("none")
        setVisionStatus("finished")
        setIsDemoPlaying(false)
      }, VISION_TOTAL_MS)
    },
    [scheduleTimeout]
  )

  const handleStartRace = useCallback(() => {
    raceRunIdRef.current += 1
    const runId = raceRunIdRef.current
    abortRef.current?.abort()
    abortRef.current = null
    clearAllTimers()

    const needsBaselineReset = !isSameDeployConfig(
      leftConfigRef.current,
      scenario.baseline
    )

    setIsDemoPlaying(true)
    setUiStatus("running")
    setUiLatencyMs(0)
    setUiCalls(0)
    setUiTokens(0)
    setLastActResult(null)
    startVisionLane(scenario, runId)

    if (needsBaselineReset) {
      setLeftConfig(scenario.baseline)
      scheduleTimeout(() => {
        if (raceRunIdRef.current !== runId) return
        void executeUiSdkMission(scenario, runId)
      }, 0)
    } else {
      void executeUiSdkMission(scenario, runId)
    }
  }, [
    clearAllTimers,
    executeUiSdkMission,
    scenario,
    scheduleTimeout,
    startVisionLane,
  ])

  const handleStopDemo = useCallback(() => {
    resetToScenario(scenario)
  }, [resetToScenario, scenario])

  const handleRunUiSdkOnly = useCallback(() => {
    raceRunIdRef.current += 1
    const runId = raceRunIdRef.current
    abortRef.current?.abort()
    abortRef.current = null
    clearAllTimers()

    setIsDemoPlaying(false)
    setVisionStatus("idle")
    setVisionElapsedMs(0)
    setVisionCalls(0)
    setVisionTokens(0)
    setVisionStepIndex(0)
    setVisionCursor("idle")
    setVisionOverlay("")
    setVisionPhase("idle")
    setVisionShutter(false)
    setVisionClickState("none")
    setRightConfig(scenario.baseline)

    const needsBaselineReset = !isSameDeployConfig(
      leftConfigRef.current,
      scenario.baseline
    )

    if (needsBaselineReset) {
      setLeftConfig(scenario.baseline)
      scheduleTimeout(() => {
        if (raceRunIdRef.current !== runId) return
        void executeUiSdkMission(scenario, runId)
      }, 0)
    } else {
      void executeUiSdkMission(scenario, runId)
    }
  }, [clearAllTimers, executeUiSdkMission, scenario, scheduleTimeout])

  const handleScenarioChange = useCallback(
    (nextId: ScenarioId) => {
      setScenarioId(nextId)
      resetToScenario(getScenarioById(nextId))
    },
    [resetToScenario]
  )

  const handleLeftDeploy = useCallback(() => {
    setLeftConfig((prev) => ({ ...prev, deployed: true }))
  }, [])

  const uiMatchesRegion = leftConfig.region === scenario.target.region
  const uiMatchesTier = leftConfig.tier === scenario.target.tier
  const uiMatchesReplicas = leftConfig.replicas === scenario.target.replicas
  const uiMatchesCanary = leftConfig.canary === scenario.target.canary
  const uiMatchesDeploy = leftConfig.deployed

  const displayUiLatency =
    uiStatus === "finished" ? formatLatencyMs(uiLatencyMs) : "—"
  const displayVisionLatency =
    visionStatus === "idle" ? "—" : formatLatencyMs(visionElapsedMs)
  const displayUiTokens =
    uiStatus === "finished"
      ? uiTokens.toLocaleString("en-US")
      : `~${UI_SDK_BASELINE_TOKENS}`
  const displayVisionTokens =
    visionStatus === "idle"
      ? "—"
      : visionTokens.toLocaleString("en-US")
  const displaySpeedup =
    uiStatus === "finished" && visionElapsedMs > 0
      ? formatSpeedup(uiLatencyMs, visionElapsedMs)
      : uiStatus === "finished"
        ? formatSpeedup(uiLatencyMs, VISION_TOTAL_MS)
        : "—"

  const visionActiveStep =
    visionStepIndex > 0 ? visionTimeline[visionStepIndex - 1] ?? null : null

  return (
    <section
      className="demo-speed-race"
      aria-label="Speed Race: ui-sdk vs Vision Browser-Use"
      data-demo-playing={isDemoPlaying ? "true" : undefined}
      data-ui-status={uiStatus}
      data-vision-status={visionStatus}
    >
      <header className="sr-director-bar" data-agent-hidden="">
        <div className="sr-brand">
          <div className="sr-eyebrow-row">
            <span className="sr-kicker">A01 · MOTORSPORT TELEMETRY</span>
            <span className="sr-mission-chip">{scenario.badge}</span>
          </div>
          <h2 className="sr-title">
            <code>@ui-sdk</code> vs Vision Browser-Use
          </h2>
        </div>

        <div
          className="sr-scenarios"
          role="group"
          aria-label="Race scenarios"
        >
          {RACE_SCENARIOS.map((item) => {
            const active = item.id === scenarioId
            return (
              <Button
                key={item.id}
                className="sr-scenario-btn"
                aria-pressed={active}
                data-active={active ? "" : undefined}
                onClick={() => handleScenarioChange(item.id)}
              >
                {item.label}
              </Button>
            )
          })}
        </div>

        <div className="sr-transport">
          {isDemoPlaying ? (
            <Button
              className="sr-play-btn"
              data-playing=""
              onClick={handleStopDemo}
            >
              <span className="sr-btn-glyph" aria-hidden="true">
                ■
              </span>
              Stop
            </Button>
          ) : (
            <Button
              className="sr-play-btn"
              onClick={handleStartRace}
            >
              <span className="sr-btn-glyph" aria-hidden="true">
                ▶
              </span>
              Play Demo
            </Button>
          )}
          <Button
            className="sr-ghost-btn"
            onClick={handleRunUiSdkOnly}
          >
            Run ui-sdk Only
          </Button>
          <Button
            className="sr-ghost-btn"
            onClick={() => resetToScenario(scenario)}
          >
            Reset Race
          </Button>
        </div>
      </header>

      <div
        className="sr-telemetry-strip"
        aria-label="Live telemetry comparison"
        data-agent-hidden=""
      >
        <div className="sr-metric-cell">
          <span className="sr-metric-label">LATENCY</span>
          <div className="sr-metric-pair">
            <span className="sr-metric-win">{displayUiLatency}</span>
            <span className="sr-metric-vs">vs</span>
            <span className="sr-metric-slow">{displayVisionLatency}</span>
          </div>
          <span className="sr-metric-sub">real performance.now() vs VLM</span>
        </div>

        <div className="sr-metric-cell">
          <span className="sr-metric-label">TOOL CALLS</span>
          <div className="sr-metric-pair">
            <span className="sr-metric-win">
              {uiStatus === "finished" ? uiCalls : "0"}
            </span>
            <span className="sr-metric-vs">vs</span>
            <span className="sr-metric-slow">
              {visionStatus === "idle" ? "0" : visionCalls}
            </span>
          </div>
          <span className="sr-metric-sub">
            1 atomic act() vs 9 visual hops
          </span>
        </div>

        <div className="sr-metric-cell">
          <span className="sr-metric-label">TOKENS</span>
          <div className="sr-metric-pair">
            <span className="sr-metric-win">{displayUiTokens}</span>
            <span className="sr-metric-vs">vs</span>
            <span className="sr-metric-slow">{displayVisionTokens}</span>
          </div>
          <span className="sr-metric-sub">
            structured JSON vs 9× 1440×900 PNG
          </span>
        </div>

        <div className="sr-metric-cell" data-highlight="speedup">
          <span className="sr-metric-label">SPEEDUP</span>
          <div className="sr-metric-pair">
            <span className="sr-metric-speedup">{displaySpeedup}</span>
          </div>
          <span className="sr-metric-sub">{scenario.summary}</span>
        </div>
      </div>

      <div className="sr-split-grid">
        <article
          className="sr-lane"
          data-lane="ui-sdk"
          data-status={uiStatus}
          aria-label="ui-sdk Agent Bridge lane"
        >
          <div className="sr-lane-head" data-agent-hidden="">
            <div className="sr-lane-id">
              <span className="sr-lane-tag" data-tone="emerald">
                LANE 01
              </span>
              <h3 className="sr-lane-name">
                <code>@ui-sdk</code> · createAgent
              </h3>
            </div>
            <span className="sr-lane-pill" data-tone="emerald">
              {uiStatus === "finished"
                ? `FINISHED · 1 CALL · 0 SCREENSHOTS · ${formatLatencyMs(uiLatencyMs)}`
                : uiStatus === "running"
                  ? "EXECUTING agent.act()..."
                  : "READY · 0 SCREENSHOTS · SEMANTIC API"}
            </span>
          </div>

          <div
            className="sr-finish-banner"
            data-visible={uiStatus === "finished" ? "true" : undefined}
            data-agent-hidden=""
            aria-live="polite"
          >
            <div className="sr-finish-left">
              <span className="sr-finish-dot" aria-hidden="true" />
              <strong>FINISHED · 1 CALL · 0 SCREENSHOTS</strong>
            </div>
            <span className="sr-finish-meta">
              {formatLatencyMs(uiLatencyMs)} · {uiTokens} JSON tokens · closed
              Advanced tab penetrated natively
            </span>
          </div>

          <div className="sr-panel-body">
            <div className="sr-form-row">
              <Field className="sr-field">
                <FieldLabel className="sr-label">Target Region</FieldLabel>
                <Select
                  items={REGION_SELECT_ITEMS}
                  value={leftConfig.region}
                  onValueChange={(next, details) => {
                    if (!isRegionId(next)) return
                    setUiLastSource(
                      details.source === "agent" ? "agent" : "user"
                    )
                    setLeftConfig((prev) => ({
                      ...prev,
                      region: next,
                      deployed: false,
                    }))
                  }}
                >
                  <SelectTrigger className="sr-select-trigger">
                    <SelectValue />
                    <ChevronIcon />
                  </SelectTrigger>
                  <SelectContent className="sr-select-content">
                    {REGIONS.map((item) => (
                      <SelectItem
                        key={item.value}
                        value={item.value}
                        label={item.label}
                        className="sr-select-item"
                      >
                        <span className="sr-select-item-text">
                          <span>{item.label}</span>
                          <span className="sr-select-latency">
                            {item.latency}
                          </span>
                        </span>
                        <SelectItemIndicator className="sr-select-indicator">
                          <CheckIcon />
                        </SelectItemIndicator>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field className="sr-field">
                <FieldLabel className="sr-label">Compute Tier</FieldLabel>
                <SegmentedControl
                  className="sr-segmented"
                  value={leftConfig.tier}
                  onValueChange={(next, details) => {
                    if (!isTierId(next)) return
                    setUiLastSource(
                      details.source === "agent" ? "agent" : "user"
                    )
                    setLeftConfig((prev) => ({
                      ...prev,
                      tier: next,
                      deployed: false,
                    }))
                  }}
                >
                  <SegmentedControlIndicator className="sr-segmented-indicator" />
                  {TIERS.map((tier) => (
                    <SegmentedControlItem
                      key={tier.value}
                      value={tier.value}
                      className="sr-segmented-item"
                    >
                      {tier.label}
                    </SegmentedControlItem>
                  ))}
                </SegmentedControl>
              </Field>
            </div>

            <Field className="sr-field sr-slider-field">
              <Slider
                className="sr-slider"
                value={leftConfig.replicas}
                min={1}
                max={32}
                step={1}
                onValueChange={(next, details) => {
                  const numeric = Array.isArray(next) ? next[0] : next
                  setUiLastSource(details.source === "agent" ? "agent" : "user")
                  setLeftConfig((prev) => ({
                    ...prev,
                    replicas: numeric,
                    deployed: false,
                  }))
                }}
              >
                <div className="sr-slider-head">
                  <FieldLabel className="sr-label">Replica Count</FieldLabel>
                  <div className="sr-slider-readout">
                    <SliderValue className="sr-slider-value" />
                    <span className="sr-slider-unit" aria-hidden="true">
                      edge pods
                    </span>
                  </div>
                </div>
                <SliderControl className="sr-slider-control">
                  <SliderTrack className="sr-slider-track">
                    <SliderIndicator className="sr-slider-indicator" />
                    <SliderThumb className="sr-slider-thumb" />
                  </SliderTrack>
                </SliderControl>
              </Slider>
            </Field>

            <Tabs
              className="sr-tabs"
              value={leftConfig.tab}
              onValueChange={(next, details) => {
                if (!isConfigTabId(next)) return
                setUiLastSource(details.source === "agent" ? "agent" : "user")
                setLeftConfig((prev) => ({ ...prev, tab: next }))
              }}
            >
              <TabsList aria-label="Config Panels" className="sr-tabs-list">
                <TabsTab value="general" className="sr-tabs-tab">
                  General
                </TabsTab>
                <TabsTab
                  value="advanced"
                  className="sr-tabs-tab"
                  data-canary-state={leftConfig.canary ? "on" : "off"}
                >
                  Advanced
                </TabsTab>
                <TabsIndicator className="sr-tabs-indicator" />
              </TabsList>

              <TabsPanel value="general" className="sr-tabs-panel">
                <div className="sr-manifest-card">
                  <div className="sr-manifest-row">
                    <span className="sr-manifest-key">ACTIVE MANIFEST</span>
                    <code className="sr-manifest-code">
                      {getRegionCode(leftConfig.region)} ·{" "}
                      {getTierLabel(leftConfig.tier).toUpperCase()} ·{" "}
                      {leftConfig.replicas}×
                    </code>
                  </div>
                  <p className="sr-manifest-note">
                    Canary Gate sits inside the closed <code>Advanced</code>{" "}
                    tab. <code>agent.act()</code> resolves it via{" "}
                    <code>Tabs (reveals)</code> in the same single call.
                  </p>
                </div>
              </TabsPanel>

              <TabsPanel value="advanced" className="sr-tabs-panel">
                <Field className="sr-switch-field">
                  <div className="sr-switch-copy">
                    <FieldLabel className="sr-label">Canary Gate</FieldLabel>
                    <span className="sr-switch-desc">
                      Route 10% edge traffic to canary ring before global
                      cutover
                    </span>
                  </div>
                  <Switch
                    className="sr-switch"
                    checked={leftConfig.canary}
                    onCheckedChange={(checked, details) => {
                      setUiLastSource(
                        details.source === "agent" ? "agent" : "user"
                      )
                      setLeftConfig((prev) => ({
                        ...prev,
                        canary: checked,
                        deployed: false,
                      }))
                    }}
                  >
                    <SwitchThumb className="sr-switch-thumb" />
                  </Switch>
                </Field>
              </TabsPanel>
            </Tabs>

            <div className="sr-deploy-footer">
              <div className="sr-receipt" data-deployed={leftConfig.deployed ? "true" : undefined}>
                <span className="sr-receipt-dot" aria-hidden="true" />
                {leftConfig.deployed ? (
                  <code>
                    DEPLOYED · {scenario.deployTag} ·{" "}
                    {getRegionCode(leftConfig.region)} ·{" "}
                    {leftConfig.replicas}× · CANARY{" "}
                    {leftConfig.canary ? "ON" : "OFF"}
                  </code>
                ) : (
                  <span>
                    Awaiting deployment trigger ({uiLastSource === "user" ? "edited manually" : "ready"})
                  </span>
                )}
              </div>
              <Button
                className="sr-deploy-btn"
                data-deployed={leftConfig.deployed ? "true" : undefined}
                onClick={handleLeftDeploy}
              >
                Trigger Deploy
              </Button>
            </div>
          </div>

          <div className="sr-trace-box" data-agent-hidden="">
            <div className="sr-trace-head">
              <span className="sr-trace-title">
                SEMANTIC CALL PROOF · 5 STEPS IN 1 PAYLOAD
              </span>
              <Button
                className="sr-inspect-btn"
                aria-expanded={showJson}
                onClick={() => setShowJson((prev) => !prev)}
              >
                {showJson ? "Hide ActResult" : "Inspect ActResult"}
              </Button>
            </div>
            <div className="sr-step-chips">
              <span className="sr-chip" data-done={uiMatchesRegion ? "true" : undefined}>
                1 Region
              </span>
              <span className="sr-chip" data-done={uiMatchesTier ? "true" : undefined}>
                2 Tier
              </span>
              <span className="sr-chip" data-done={uiMatchesReplicas ? "true" : undefined}>
                3 Replicas
              </span>
              <span className="sr-chip" data-done={uiMatchesCanary && leftConfig.tab === "advanced" ? "true" : undefined}>
                4 Tab→Canary
              </span>
              <span className="sr-chip" data-done={uiMatchesDeploy ? "true" : undefined}>
                5 Deploy
              </span>
            </div>
            {showJson && (
              <pre className="sr-json-pre">
                {lastActResult
                  ? JSON.stringify(lastActResult, null, 2)
                  : JSON.stringify(
                      { steps: buildAgentMissionSteps(scenario) },
                      null,
                      2
                    )}
              </pre>
            )}
          </div>
        </article>

        <article
          className="sr-lane"
          data-lane="vision"
          data-status={visionStatus}
          data-phase={visionPhase}
          data-shutter={visionShutter ? "on" : undefined}
          data-agent-hidden=""
          aria-label="Traditional Vision Browser-Use lane"
        >
          <div className="sr-lane-head">
            <div className="sr-lane-id">
              <span className="sr-lane-tag" data-tone="crimson">
                LANE 02
              </span>
              <h3 className="sr-lane-name">Traditional Vision Browser-Use</h3>
            </div>
            <span
              className="sr-lane-pill"
              data-tone={visionPhase === "misclick" ? "crimson" : "amber"}
            >
              {visionStatus === "finished"
                ? `FINISHED · 9 CALLS · 9 SCREENSHOTS · ${(VISION_TOTAL_MS / 1000).toFixed(2)}s`
                : visionStatus === "running"
                  ? `CALL ${Math.max(1, visionCalls)}/${VISION_TOTAL_CALLS} · ${visionOverlay || "CAPTURING..."}`
                  : "READY · 1440×900 PNG + VLM LOOP"}
            </span>
          </div>

          <div
            className="sr-vlm-banner"
            data-status={visionStatus}
            data-phase={visionPhase}
            aria-live="polite"
          >
            <div className="sr-vlm-row">
              <span className="sr-vlm-status-text">
                {visionStatus === "running"
                  ? visionOverlay || "Capturing 1440×900 PNG..."
                  : visionStatus === "finished"
                    ? "9 screenshots · 1 misclick retry · 42,800 vision tokens burned"
                    : "Awaiting race start · captures 1440×900 PNG on every turn"}
              </span>
              <span className="sr-vlm-clock">
                {formatLatencyMs(visionElapsedMs)} /{" "}
                {formatLatencyMs(VISION_TOTAL_MS)}
              </span>
            </div>
            <div className="sr-vlm-track" aria-hidden="true">
              <div
                className="sr-vlm-fill"
                data-step-progress={String(visionStepIndex)}
                data-running={visionStatus === "running" ? "true" : undefined}
              />
            </div>
          </div>

          <div className="sr-panel-body sr-mirror-surface" aria-hidden="true">
            <div
              className="sr-shutter-overlay"
              data-shutter={visionShutter ? "on" : undefined}
            >
              <span className="sr-shutter-frame">
                Capturing 1440×900 PNG · 412 KB
              </span>
            </div>

            <div
              className="sr-scanline"
              data-active={visionStatus === "running" ? "true" : undefined}
            />

            <div
              className="sr-ghost-cursor"
              data-target={visionCursor}
              data-visible={visionStatus === "running" ? "true" : undefined}
              data-click={visionClickState}
            >
              <GhostPointerSvg />
              <span className="sr-ghost-ripple" />
              <span className="sr-ghost-coords">
                {visionClickState === "miss"
                  ? `MISS ${visionCoords}`
                  : visionCoords}
              </span>
            </div>

            <div className="sr-form-row">
              <div
                className="sr-mirror-field"
                data-focused={visionCursor === "region" ? "true" : undefined}
              >
                <span className="sr-label">Target Region</span>
                <div className="sr-mirror-select">
                  <span>{getRegionLabel(rightConfig.region)}</span>
                  <ChevronIcon />
                </div>
              </div>

              <div
                className="sr-mirror-field"
                data-focused={visionCursor === "tier" ? "true" : undefined}
              >
                <span className="sr-label">Compute Tier</span>
                <div className="sr-mirror-segmented">
                  {TIERS.map((tier) => (
                    <span
                      key={tier.value}
                      className="sr-mirror-seg-item"
                      data-checked={
                        rightConfig.tier === tier.value ? "true" : undefined
                      }
                    >
                      {tier.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div
              className="sr-mirror-field sr-slider-field"
              data-focused={visionCursor === "replicas" ? "true" : undefined}
            >
              <div className="sr-slider-head">
                <span className="sr-label">Replica Count</span>
                <div className="sr-slider-readout">
                  <span className="sr-slider-value">{rightConfig.replicas}</span>
                  <span className="sr-slider-unit">edge pods</span>
                </div>
              </div>
              <div className="sr-mirror-slider-track">
                <div
                  className="sr-mirror-slider-fill"
                  data-replicas={String(rightConfig.replicas)}
                />
                <div
                  className="sr-mirror-slider-thumb"
                  data-replicas={String(rightConfig.replicas)}
                />
              </div>
            </div>

            <div className="sr-mirror-tabs">
              <div
                className="sr-mirror-tabs-list"
                data-focused={
                  visionCursor === "advanced-tab" || visionCursor === "misclick"
                    ? "true"
                    : undefined
                }
              >
                <span
                  className="sr-mirror-tab"
                  data-selected={
                    rightConfig.tab === "general" ? "true" : undefined
                  }
                >
                  General
                </span>
                <span
                  className="sr-mirror-tab"
                  data-selected={
                    rightConfig.tab === "advanced" ? "true" : undefined
                  }
                >
                  Advanced
                </span>
              </div>

              {rightConfig.tab === "general" ? (
                <div
                  className="sr-manifest-card"
                  data-misclick={
                    visionClickState === "miss" ? "true" : undefined
                  }
                >
                  <div className="sr-manifest-row">
                    <span className="sr-manifest-key">ACTIVE MANIFEST</span>
                    <code className="sr-manifest-code">
                      {getRegionCode(rightConfig.region)} ·{" "}
                      {getTierLabel(rightConfig.tier).toUpperCase()} ·{" "}
                      {rightConfig.replicas}×
                    </code>
                  </div>
                  <p className="sr-manifest-note">
                    Vision agent cannot see <code>Canary Gate</code> until it
                    clicks <code>Advanced</code> and takes another screenshot.
                  </p>
                </div>
              ) : (
                <div
                  className="sr-switch-field"
                  data-focused={visionCursor === "canary" ? "true" : undefined}
                >
                  <div className="sr-switch-copy">
                    <span className="sr-label">Canary Gate</span>
                    <span className="sr-switch-desc">
                      Route 10% edge traffic to canary ring before global
                      cutover
                    </span>
                  </div>
                  <div
                    className="sr-mirror-switch"
                    data-checked={rightConfig.canary ? "true" : undefined}
                  >
                    <span className="sr-mirror-switch-thumb" />
                  </div>
                </div>
              )}
            </div>

            <div className="sr-deploy-footer">
              <div
                className="sr-receipt"
                data-deployed={rightConfig.deployed ? "true" : undefined}
                data-tone="amber"
              >
                <span className="sr-receipt-dot" />
                {rightConfig.deployed ? (
                  <code>
                    DEPLOYED · {scenario.deployTag} ·{" "}
                    {getRegionCode(rightConfig.region)} · {rightConfig.replicas}
                    × · CANARY {rightConfig.canary ? "ON" : "OFF"}
                  </code>
                ) : (
                  <span>
                    {visionActiveStep
                      ? `Step ${visionActiveStep.index}/9: ${visionActiveStep.tool}`
                      : "Waiting for 9 screenshot + VLM turns"}
                  </span>
                )}
              </div>
              <span
                className="sr-mirror-deploy-btn"
                data-deployed={rightConfig.deployed ? "true" : undefined}
                data-focused={visionCursor === "deploy" ? "true" : undefined}
              >
                Trigger Deploy
              </span>
            </div>
          </div>

          <div className="sr-trace-box">
            <div className="sr-trace-head">
              <span className="sr-trace-title">
                VISION LOOP LOG · 9 PNG CAPTURES + 1 MISCLICK RETRY
              </span>
              <span className="sr-trace-tok">
                {visionTokens.toLocaleString("en-US")} / 42,800 tok
              </span>
            </div>
            <div className="sr-vision-rail">
              {visionTimeline.map((step) => {
                const state =
                  visionStatus === "finished" || visionStepIndex > step.index
                    ? step.phase === "misclick"
                      ? "warn-done"
                      : "done"
                    : visionStepIndex === step.index &&
                        visionStatus === "running"
                      ? step.phase === "misclick"
                        ? "error"
                        : "active"
                      : "pending"
                return (
                  <span
                    key={step.index}
                    className="sr-vision-pip"
                    data-state={state}
                    title={`#${step.index}: ${step.tool}`}
                  >
                    #{step.index}
                    {step.phase === "misclick" ? " ⚠" : ""}
                  </span>
                )
              })}
            </div>
          </div>
        </article>
      </div>
    </section>
  )
}
