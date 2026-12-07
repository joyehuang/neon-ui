"use client"

import {
  agentTools,
  createAgent,
  type AgentComponent,
  type AgentStep,
} from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxItemText,
  ComboboxLabel,
  ComboboxList,
  ComboboxTrigger,
  type ListData,
} from "@ui-sdk/react/combobox"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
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
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
} from "react"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  ACT_DEMO_STEPS,
  computeCompressionMetrics,
  computeSnapshotDiff,
  DEFAULT_CLUSTER_STATE,
  EDGE_POPS,
  formatClockNow,
  formatCompactValue,
  formatToolSchemaBadges,
  getPopByValue,
  getPopLabel,
  getTierSpec,
  LABEL_TO_CONTROL_KEY,
  RUNTIME_TIERS,
  tokenizeJson,
  type ControlKey,
  type EdgePopId,
  type InspectorMode,
  type PacketDirection,
  type RuntimeTier,
  type SnapshotDiffRow,
  type WiretapPacketEntry,
  type WiretapPhase,
  type WiretapToolName,
} from "./data"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "53-agent-webmcp-studio",
  number: "A06",
  title: "WebMCP Wiretap · 3-Tool Protocol",
  subtitle:
    "Dual-pane WebMCP developer studio inspecting real snapshot, query, and act protocol packets live against an edge cluster control deck at ~70× smaller token payload than raw DOM HTML.",
  inspiredBy: "WebMCP · Model Context Protocol · Raycast",
  uiSdkBehaviors: [
    "agentTools",
    "agent.snapshot()",
    "agent.query()",
    "agent.act()",
    "Combobox",
    "Slider",
    "Switch",
  ],
  agentHighlight:
    "Exposes all six cluster controls through real agentTools (snapshot, query, act) while keeping the wiretap inspector inside data-agent-hidden for clean JSON-RPC inspection and multi-step mutations.",
}

const TOOL_ORDER: readonly WiretapToolName[] = ["snapshot", "query", "act"]

const CONTROL_KEYS: readonly ControlKey[] = [
  "region",
  "tier",
  "nodes",
  "drain",
  "canary",
  "apply",
]

type ControlWireState = "idle" | "queried" | "targeted" | "mutated"

type ControlTelemetry = {
  readonly state: ControlWireState
  readonly source: string
  readonly delta: string
}

type PacketEnvelope = {
  readonly tool: WiretapToolName
  readonly method: string
  readonly request: unknown
  readonly response: unknown
  readonly latencyMs: number
  readonly ok: boolean
}

function createInitialTelemetry(): Record<ControlKey, ControlTelemetry> {
  return {
    region: { state: "idle", source: "default", delta: "" },
    nodes: { state: "idle", source: "default", delta: "" },
    drain: { state: "idle", source: "default", delta: "" },
    tier: { state: "idle", source: "default", delta: "" },
    canary: { state: "idle", source: "default", delta: "" },
    apply: { state: "idle", source: "default", delta: "" },
  }
}

function readActiveSnapshot(agent: GalleryAgent): AgentComponent[] {
  return agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more")
}

function ChevronDownIcon(): JSX.Element {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 6l4 4 4-4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CheckIcon(): JSX.Element {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3.5 8.5 6.5 11.5 12.5 4.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function JsonHighlighter({
  value,
  ariaLabel,
}: {
  value: unknown
  ariaLabel: string
}): JSX.Element {
  const lines = useMemo(() => tokenizeJson(value), [value])
  return (
    <pre className="wm-json-pre" aria-label={ariaLabel}>
      <code className="wm-json-code">
        {lines.map((line) => (
          <span key={line.lineNumber} className="wm-json-line">
            <span className="wm-json-ln" aria-hidden="true">
              {String(line.lineNumber).padStart(2, "0")}
            </span>
            <span className="wm-json-content">
              {line.tokens.map((token, idx) => (
                <span
                  key={`${line.lineNumber}-${idx}`}
                  className="wm-json-tok"
                  data-tok={token.kind}
                >
                  {token.text}
                </span>
              ))}
            </span>
          </span>
        ))}
      </code>
    </pre>
  )
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: GalleryAgent
}): JSX.Element {
  const [agent] = useState<GalleryAgent>(() => externalAgent ?? createAgent())
  const leftPaneRef = useRef<HTMLElement | null>(null)
  const demoTimersRef = useRef<number[]>([])
  const pulseTimersRef = useRef<number[]>([])
  const actAbortRef = useRef<AbortController | null>(null)
  const runIdRef = useRef(0)
  const packetSeqRef = useRef(0)

  const [region, setRegion] = useState<EdgePopId>(DEFAULT_CLUSTER_STATE.region)
  const [nodes, setNodes] = useState<number>(DEFAULT_CLUSTER_STATE.nodes)
  const [zeroDowntimeDrain, setZeroDowntimeDrain] = useState<boolean>(
    DEFAULT_CLUSTER_STATE.zeroDowntimeDrain
  )
  const [tier, setTier] = useState<RuntimeTier>(DEFAULT_CLUSTER_STATE.tier)
  const [trafficCanary, setTrafficCanary] = useState<boolean>(
    DEFAULT_CLUSTER_STATE.trafficCanary
  )

  const [planRevision, setPlanRevision] = useState(41)
  const [lastAppliedSource, setLastAppliedSource] = useState<string>("boot")
  const [lastChangeSource, setLastChangeSource] = useState<string>("idle")

  const [liveSnapshot, setLiveSnapshot] = useState<AgentComponent[]>([])
  const [measuredDomChars, setMeasuredDomChars] = useState(0)
  const [baselineSnapshot, setBaselineSnapshot] = useState<AgentComponent[]>([])
  const [diffRows, setDiffRows] = useState<SnapshotDiffRow[]>([])

  const [activeTool, setActiveTool] = useState<WiretapToolName>("snapshot")
  const [selectedSchemaTool, setSelectedSchemaTool] =
    useState<WiretapToolName>("snapshot")
  const [inspectorMode, setInspectorMode] = useState<InspectorMode>("packet")
  const [wiretapPhase, setWiretapPhase] = useState<WiretapPhase>("idle")
  const [packetDir, setPacketDir] = useState<PacketDirection>("idle")
  const [pulseSeq, setPulseSeq] = useState(0)
  const [activePulseControl, setActivePulseControl] =
    useState<ControlKey | null>(null)

  const [isPlaying, setIsPlaying] = useState(false)
  const [controlTelemetry, setControlTelemetry] = useState<
    Record<ControlKey, ControlTelemetry>
  >(() => createInitialTelemetry())
  const [packetEnvelope, setPacketEnvelope] = useState<PacketEnvelope | null>(
    null
  )
  const [packetLog, setPacketLog] = useState<WiretapPacketEntry[]>([])

  const orderedTools = useMemo(() => {
    const byName = new Map(agentTools.map((tool) => [tool.name, tool]))
    return TOOL_ORDER.map((name) => byName.get(name)).filter(
      (tool): tool is (typeof agentTools)[number] => Boolean(tool)
    )
  }, [])

  const selectedToolDef = useMemo(
    () =>
      orderedTools.find((tool) => tool.name === selectedSchemaTool) ??
      orderedTools[0],
    [orderedTools, selectedSchemaTool]
  )

  const webMcpNative =
    typeof document !== "undefined" &&
    typeof (document as Document & { modelContext?: { registerTool?: unknown } })
      .modelContext?.registerTool === "function"

  const clearDemoTimers = useCallback(() => {
    for (const id of demoTimersRef.current) {
      window.clearTimeout(id)
    }
    demoTimersRef.current = []
  }, [])

  const clearPulseTimers = useCallback(() => {
    for (const id of pulseTimersRef.current) {
      window.clearTimeout(id)
    }
    pulseTimersRef.current = []
  }, [])

  const scheduleDemo = useCallback((ms: number, fn: () => void) => {
    const id = window.setTimeout(fn, ms)
    demoTimersRef.current.push(id)
    return id
  }, [])

  const schedulePulse = useCallback((ms: number, fn: () => void) => {
    const id = window.setTimeout(fn, ms)
    pulseTimersRef.current.push(id)
    return id
  }, [])

  const appendPacketLog = useCallback(
    (
      tool: WiretapPacketEntry["tool"],
      latencyMs: number,
      ok: boolean,
      summary: string
    ) => {
      packetSeqRef.current += 1
      const seq = packetSeqRef.current
      const entry: WiretapPacketEntry = {
        id: `pkt-${seq}`,
        seq,
        tool,
        timestamp: formatClockNow(),
        latencyMs,
        ok,
        summary,
      }
      setPacketLog((prev) => [entry, ...prev].slice(0, 5))
    },
    []
  )

  const triggerWirePulse = useCallback(
    (
      direction: PacketDirection,
      targetControl: ControlKey | null,
      durationMs = 900
    ) => {
      clearPulseTimers()
      setPacketDir(direction)
      setActivePulseControl(targetControl)
      setPulseSeq((prev) => prev + 1)
      schedulePulse(durationMs, () => {
        setPacketDir("idle")
        setActivePulseControl(null)
      })
    },
    [clearPulseTimers, schedulePulse]
  )

  const markControlTouch = useCallback(
    (key: ControlKey, source: string, delta: string) => {
      setLastChangeSource(source)
      setControlTelemetry((prev) => ({
        ...prev,
        [key]: {
          state: source === "agent" ? "mutated" : "idle",
          source,
          delta,
        },
      }))
    },
    []
  )

  const syncSnapshotMetrics = useCallback(() => {
    const active = readActiveSnapshot(agent)
    setLiveSnapshot(active)
    if (typeof document !== "undefined") {
      const domChars =
        leftPaneRef.current?.outerHTML.length ??
        document.documentElement.outerHTML.length
      setMeasuredDomChars(domChars)
    }
    return active
  }, [agent])

  useEffect(() => {
    const initial = syncSnapshotMetrics()
    setBaselineSnapshot(initial)
    setPacketEnvelope({
      tool: "snapshot",
      method: "tools/call",
      request: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "snapshot", arguments: {} },
      },
      response: initial,
      latencyMs: 0.3,
      ok: true,
    })

    const unsubscribe = agent.subscribe((change) => {
      const active = syncSnapshotMetrics()
      setLastChangeSource(change.source)
      const matchedKey = change.label
        ? LABEL_TO_CONTROL_KEY[change.label]
        : undefined
      if (
        matchedKey &&
        (change.key === "value" || change.key === "checked")
      ) {
        const deltaText =
          change.previous !== undefined
            ? `${formatCompactValue(change.previous)} → ${formatCompactValue(change.value)}`
            : formatCompactValue(change.value)
        setControlTelemetry((prev) => ({
          ...prev,
          [matchedKey]: {
            state: change.source === "agent" ? "mutated" : prev[matchedKey].state,
            source: change.source,
            delta: deltaText,
          },
        }))
      }
      if (active.length > 0) {
        setLiveSnapshot(active)
      }
    })

    return () => {
      unsubscribe()
      actAbortRef.current?.abort()
      clearDemoTimers()
      clearPulseTimers()
    }
  }, [agent, clearDemoTimers, clearPulseTimers, syncSnapshotMetrics])

  const handleApplyPlan = useCallback(
    (source: string) => {
      setPlanRevision((prev) => prev + 1)
      setLastAppliedSource(source)
      markControlTouch("apply", source, `rev #${planRevision + 1}`)
    },
    [markControlTouch, planRevision]
  )

  const runSnapshotCall = useCallback(
    (asBaseline = false) => {
      const start = performance.now()
      const result = readActiveSnapshot(agent)
      const latencyMs = Math.max(0.1, Number((performance.now() - start).toFixed(1)))

      setLiveSnapshot(result)
      if (asBaseline) {
        setBaselineSnapshot(result)
        setDiffRows([])
      }
      setActiveTool("snapshot")
      setWiretapPhase("snapshot")
      setInspectorMode("packet")
      setControlTelemetry((prev) => {
        const next = { ...prev }
        for (const key of CONTROL_KEYS) {
          if (next[key].state === "queried") {
            next[key] = { ...next[key], state: "idle" }
          }
        }
        return next
      })
      triggerWirePulse("read", null, 850)

      setPacketEnvelope({
        tool: "snapshot",
        method: "tools/call",
        request: {
          jsonrpc: "2.0",
          id: packetSeqRef.current + 1,
          method: "tools/call",
          params: { name: "snapshot", arguments: {} },
        },
        response: result,
        latencyMs,
        ok: true,
      })
      appendPacketLog(
        "snapshot",
        latencyMs,
        true,
        `${result.length} controls · ${Math.round(JSON.stringify(result).length / 4)} tok`
      )
      return result
    },
    [agent, appendPacketLog, triggerWirePulse]
  )

  const runQueryCall = useCallback(async () => {
    const start = performance.now()
    const input = { text: "Region" }
    const result = await agent.query(input)
    const latencyMs = Math.max(0.1, Number((performance.now() - start).toFixed(1)))
    const isError = !Array.isArray(result)
    const matched = Array.isArray(result)
      ? result.filter((entry) => !entry.offPage && entry.component !== "more")
      : []

    setActiveTool("query")
    setWiretapPhase("query")
    setInspectorMode("packet")

    const matchedKeys = new Set<ControlKey>()
    for (const item of matched) {
      if (item.label && LABEL_TO_CONTROL_KEY[item.label]) {
        matchedKeys.add(LABEL_TO_CONTROL_KEY[item.label])
      }
    }

    setControlTelemetry((prev) => {
      const next = { ...prev }
      for (const key of CONTROL_KEYS) {
        next[key] = {
          ...next[key],
          state: matchedKeys.has(key) ? "queried" : "idle",
        }
      }
      return next
    })
    triggerWirePulse("read", matchedKeys.has("region") ? "region" : null, 950)

    setPacketEnvelope({
      tool: "query",
      method: "tools/call",
      request: {
        jsonrpc: "2.0",
        id: packetSeqRef.current + 1,
        method: "tools/call",
        params: { name: "query", arguments: input },
      },
      response: isError ? result : matched,
      latencyMs,
      ok: !isError,
    })
    appendPacketLog(
      "query",
      latencyMs,
      !isError,
      isError
        ? result.error
        : `${matched.length} match · ${matched[0]?.items?.length ?? 8} POPs`
    )
    return matched
  }, [agent, appendPacketLog, triggerWirePulse])

  const runActCall = useCallback(
    async (steps: AgentStep[] = ACT_DEMO_STEPS) => {
      const before = readActiveSnapshot(agent)
      setBaselineSnapshot(before)
      setActiveTool("act")
      setWiretapPhase("act")
      setInspectorMode("packet")

      const targetOrder: ControlKey[] = steps
        .map((step) => LABEL_TO_CONTROL_KEY[step.ref])
        .filter((key): key is ControlKey => Boolean(key))

      setControlTelemetry((prev) => {
        const next = { ...prev }
        for (const key of CONTROL_KEYS) {
          next[key] = {
            ...next[key],
            state: targetOrder.includes(key) ? "targeted" : "idle",
          }
        }
        return next
      })
      triggerWirePulse("write", targetOrder[0] ?? "region", 1450)

      const controller = new AbortController()
      actAbortRef.current?.abort()
      actAbortRef.current = controller

      const start = performance.now()
      const result = await agent.act({ steps }, { signal: controller.signal })
      if (controller.signal.aborted) {
        return { result, before, after: before }
      }
      const latencyMs = Math.max(
        0.1,
        Number((performance.now() - start).toFixed(1))
      )

      const after = readActiveSnapshot(agent)
      setLiveSnapshot(after)
      const nextDiff = computeSnapshotDiff(before, after)
      setDiffRows(nextDiff)

      targetOrder.forEach((key, index) => {
        schedulePulse(index * 220, () => {
          setActivePulseControl(key)
          setPacketDir("write")
          setPulseSeq((prev) => prev + 1)
          setControlTelemetry((prev) => ({
            ...prev,
            [key]: {
              ...prev[key],
              state: "mutated",
              source: "agent",
            },
          }))
        })
      })
      schedulePulse(targetOrder.length * 220 + 550, () => {
        setPacketDir("idle")
        setActivePulseControl(null)
      })

      setPacketEnvelope({
        tool: "act",
        method: "tools/call",
        request: {
          jsonrpc: "2.0",
          id: packetSeqRef.current + 1,
          method: "tools/call",
          params: { name: "act", arguments: { steps } },
        },
        response: result,
        latencyMs,
        ok: result.ok,
      })

      const changedCount = nextDiff.filter((row) => row.changed).length
      appendPacketLog(
        "act",
        latencyMs,
        result.ok,
        result.ok
          ? `${steps.length} steps · ${changedCount || steps.length} applied`
          : result.error?.message ?? "step refused"
      )
      return { result, before, after }
    },
    [agent, appendPacketLog, schedulePulse, triggerWirePulse]
  )

  const runDiffVerification = useCallback(
    (baseline: AgentComponent[]) => {
      const start = performance.now()
      const current = readActiveSnapshot(agent)
      const latencyMs = Math.max(
        0.1,
        Number((performance.now() - start).toFixed(1))
      )
      const rows = computeSnapshotDiff(baseline, current)

      setLiveSnapshot(current)
      setDiffRows(rows)
      setActiveTool("snapshot")
      setWiretapPhase("diff")
      setInspectorMode("diff")
      triggerWirePulse("read", null, 900)

      const changedRows = rows.filter((row) => row.changed)
      setPacketEnvelope({
        tool: "snapshot",
        method: "tools/call",
        request: {
          jsonrpc: "2.0",
          id: packetSeqRef.current + 1,
          method: "tools/call",
          params: { name: "snapshot", arguments: {} },
        },
        response: current,
        latencyMs,
        ok: true,
      })
      appendPacketLog(
        "diff",
        latencyMs,
        true,
        `${changedRows.length} mutations verified · 0 drift`
      )
    },
    [agent, appendPacketLog, triggerWirePulse]
  )

  const resetCluster = useCallback(
    (stopPlayback = true) => {
      if (stopPlayback) {
        runIdRef.current += 1
        clearDemoTimers()
        clearPulseTimers()
        setIsPlaying(false)
      }
      setRegion(DEFAULT_CLUSTER_STATE.region)
      setNodes(DEFAULT_CLUSTER_STATE.nodes)
      setZeroDowntimeDrain(DEFAULT_CLUSTER_STATE.zeroDowntimeDrain)
      setTier(DEFAULT_CLUSTER_STATE.tier)
      setTrafficCanary(DEFAULT_CLUSTER_STATE.trafficCanary)
      setControlTelemetry(createInitialTelemetry())
      setLastChangeSource("reset")
      setWiretapPhase("idle")
      setPacketDir("idle")
      setActivePulseControl(null)
      setDiffRows([])
    },
    [clearDemoTimers, clearPulseTimers]
  )

  const stopDemo = useCallback(() => {
    runIdRef.current += 1
    actAbortRef.current?.abort()
    clearDemoTimers()
    clearPulseTimers()
    setIsPlaying(false)
    setPacketDir("idle")
    setActivePulseControl(null)
  }, [clearDemoTimers, clearPulseTimers])

  const startDemo = useCallback(() => {
    runIdRef.current += 1
    const runId = runIdRef.current
    clearDemoTimers()
    clearPulseTimers()
    setIsPlaying(true)

    resetCluster(false)
    setWiretapPhase("snapshot")

    let capturedBaseline: AgentComponent[] = []

    scheduleDemo(350, () => {
      if (runIdRef.current !== runId) return
      capturedBaseline = runSnapshotCall(true)
    })

    scheduleDemo(2250, () => {
      if (runIdRef.current !== runId) return
      void runQueryCall()
    })

    scheduleDemo(4150, () => {
      if (runIdRef.current !== runId) return
      void runActCall(ACT_DEMO_STEPS)
    })

    scheduleDemo(6650, () => {
      if (runIdRef.current !== runId) return
      runDiffVerification(
        capturedBaseline.length > 0 ? capturedBaseline : baselineSnapshot
      )
    })

    scheduleDemo(8500, () => {
      if (runIdRef.current !== runId) return
      setIsPlaying(false)
      setPacketDir("idle")
      setActivePulseControl(null)
    })
  }, [
    baselineSnapshot,
    clearDemoTimers,
    clearPulseTimers,
    resetCluster,
    runActCall,
    runDiffVerification,
    runQueryCall,
    runSnapshotCall,
    scheduleDemo,
  ])

  const activePop = getPopByValue(region)
  const activeTier = getTierSpec(tier)
  const compression = useMemo(
    () => computeCompressionMetrics(liveSnapshot, measuredDomChars),
    [liveSnapshot, measuredDomChars]
  )
  const changedDiffCount = useMemo(
    () => diffRows.filter((row) => row.changed).length,
    [diffRows]
  )

  const phaseLabel =
    wiretapPhase === "snapshot"
      ? "01 · SNAPSHOT"
      : wiretapPhase === "query"
        ? "02 · QUERY"
        : wiretapPhase === "act"
          ? "03 · ACT"
          : wiretapPhase === "diff"
            ? "04 · VERIFIED DIFF"
            : "STANDBY"

  const comboboxItems = EDGE_POPS as unknown as ListData<EdgePopId>

  return (
    <div className="demo-webmcp-studio" data-phase={wiretapPhase}>
      <header className="wm-topbar" data-agent-hidden="">
        <div className="wm-topbar-left">
          <span className="wm-eyebrow">A06 · WEBMCP WIRETAP STUDIO</span>
          <span className="wm-protocol-pill" data-phase={wiretapPhase}>
            <span className="wm-protocol-dot" aria-hidden="true" />
            {phaseLabel}
          </span>
          <span className="wm-env-pill" data-native={webMcpNative ? "" : undefined}>
            {webMcpNative ? "document.modelContext" : "3-Tool Bridge Live"}
          </span>
        </div>

        <div className="wm-topbar-actions">
          <Button
            className="wm-reset-btn"
            onClick={() => {
              resetCluster(true)
              schedulePulse(60, () => {
                runSnapshotCall(true)
              })
            }}
          >
            Reset
          </Button>
          <Button
            className="wm-play-btn"
            data-playing={isPlaying ? "" : undefined}
            onClick={() => {
              if (isPlaying) {
                stopDemo()
              } else {
                startDemo()
              }
            }}
          >
            {isPlaying ? "■ Stop" : "▶ Play Demo"}
          </Button>
        </div>
      </header>

      <div className="wm-split-grid">
        <section
          ref={leftPaneRef}
          className="wm-pane wm-left-pane"
          aria-label="Live Edge Cluster Control Deck"
        >
          <div className="wm-pane-head">
            <div className="wm-pane-title-group">
              <span className="wm-pane-kicker">LEFT PANE · EXPOSED TO WEBMCP</span>
              <h2 className="wm-pane-title">Edge Cluster Control Deck</h2>
            </div>
            <div className="wm-deck-badges">
              <span className="wm-deck-badge" data-source={lastChangeSource}>
                src: {lastChangeSource}
              </span>
              <span className="wm-deck-badge">rev #{planRevision}</span>
            </div>
          </div>

          <div className="wm-topology-strip">
            <div className="wm-topo-cell">
              <span className="wm-topo-label">ACTIVE POP</span>
              <span className="wm-topo-val">
                {activePop.value} · {activePop.city}
              </span>
            </div>
            <div className="wm-topo-cell">
              <span className="wm-topo-label">CAPACITY</span>
              <span className="wm-topo-val">
                {nodes} × {tier}
              </span>
            </div>
            <div className="wm-topo-cell">
              <span className="wm-topo-label">LATENCY</span>
              <span className="wm-topo-val">{activePop.latencyMs} ms p95</span>
            </div>
            <div className="wm-topo-cell">
              <span className="wm-topo-label">CANARY</span>
              <span
                className="wm-topo-val"
                data-canary={trafficCanary ? "on" : "off"}
              >
                {trafficCanary ? "10% LIVE" : "0% OFF"}
              </span>
            </div>
          </div>

          <div className="wm-controls-stack">
            <div
              className="wm-control-card"
              data-control="region"
              data-wiretap-state={controlTelemetry.region.state}
            >
              <Combobox<EdgePopId>
                items={comboboxItems}
                value={region}
                onValueChange={(next, details) => {
                  if (!next) return
                  setRegion(next)
                  markControlTouch("region", details.source, next)
                }}
                itemToLabel={getPopLabel}
                autoHighlight
              >
                <div className="wm-field-head">
                  <ComboboxLabel className="wm-label">
                    Primary Region
                  </ComboboxLabel>
                  <span
                    className="wm-state-chip"
                    data-wiretap-state={controlTelemetry.region.state}
                  >
                    {controlTelemetry.region.state === "queried"
                      ? "QUERY MATCH · 8 POPS"
                      : controlTelemetry.region.state === "mutated" &&
                          controlTelemetry.region.delta
                        ? `AGENT · ${controlTelemetry.region.delta}`
                        : `${activePop.zone} · ${activePop.latencyMs}ms`}
                  </span>
                </div>
                <div className="wm-combobox-row">
                  <ComboboxInput
                    className="wm-combobox-input"
                    placeholder="Search 8 global POPs…"
                  />
                  <ComboboxTrigger
                    className="wm-combobox-trigger"
                    aria-label="Toggle Primary Region options"
                  >
                    <ChevronDownIcon />
                  </ComboboxTrigger>
                </div>
                <ComboboxContent
                  className="wm-combobox-content"
                  sideOffset={6}
                >
                  <ComboboxEmpty className="wm-combobox-empty">
                    No matching POP found.
                  </ComboboxEmpty>
                  <ComboboxList className="wm-combobox-list">
                    {(state) =>
                      state.items.map((entry) => {
                        if (
                          typeof entry !== "object" ||
                          entry === null ||
                          !("value" in entry)
                        ) {
                          return null
                        }
                        const pop = getPopByValue(String(entry.value))
                        return (
                          <ComboboxItem
                            key={pop.value}
                            value={pop.value}
                            label={pop.label}
                            keywords={pop.keywords}
                            className="wm-combobox-item"
                          >
                            <span className="wm-pop-label">
                              <ComboboxItemText />
                            </span>
                            <span className="wm-pop-latency">
                              {pop.latencyMs}ms
                            </span>
                            <ComboboxItemIndicator className="wm-combobox-check">
                              <CheckIcon />
                            </ComboboxItemIndicator>
                          </ComboboxItem>
                        )
                      })
                    }
                  </ComboboxList>
                </ComboboxContent>
              </Combobox>
            </div>

            <div
              className="wm-control-card"
              data-control="tier"
              data-wiretap-state={controlTelemetry.tier.state}
            >
              <Field className="wm-field">
                <div className="wm-field-head">
                  <FieldLabel className="wm-label">Runtime Tier</FieldLabel>
                  <span
                    className="wm-state-chip"
                    data-wiretap-state={controlTelemetry.tier.state}
                  >
                    {controlTelemetry.tier.state === "mutated" &&
                    controlTelemetry.tier.delta
                      ? `AGENT · ${controlTelemetry.tier.delta}`
                      : activeTier.spec}
                  </span>
                </div>
                <SegmentedControl<RuntimeTier>
                  className="wm-segmented"
                  value={tier}
                  onValueChange={(next, details) => {
                    if (!next) return
                    setTier(next)
                    markControlTouch("tier", details.source, next)
                  }}
                >
                  <SegmentedControlIndicator className="wm-segmented-indicator" />
                  {RUNTIME_TIERS.map((item) => (
                    <SegmentedControlItem
                      key={item.value}
                      value={item.value}
                      className="wm-segmented-item"
                    >
                      {item.label}
                    </SegmentedControlItem>
                  ))}
                </SegmentedControl>
              </Field>
            </div>

            <div
              className="wm-control-card"
              data-control="nodes"
              data-wiretap-state={controlTelemetry.nodes.state}
            >
              <Field className="wm-field">
                <Slider
                  className="wm-slider"
                  min={2}
                  max={32}
                  step={1}
                  value={nodes}
                  onValueChange={(next, details) => {
                    const count = Array.isArray(next) ? next[0] : next
                    setNodes(count)
                    markControlTouch("nodes", details.source, `${count} nodes`)
                  }}
                >
                  <div className="wm-field-head">
                    <FieldLabel className="wm-label">
                      Autoscaler Nodes
                    </FieldLabel>
                    <div className="wm-slider-head-right">
                      {controlTelemetry.nodes.state === "mutated" &&
                      controlTelemetry.nodes.delta ? (
                        <span
                          className="wm-state-chip"
                          data-wiretap-state="mutated"
                        >
                          AGENT · {controlTelemetry.nodes.delta}
                        </span>
                      ) : null}
                      <span className="wm-slider-readout">
                        <SliderValue className="wm-slider-val" />
                        <span className="wm-slider-unit">nodes</span>
                      </span>
                    </div>
                  </div>
                  <SliderControl className="wm-slider-control">
                    <SliderTrack className="wm-slider-track">
                      <SliderIndicator className="wm-slider-indicator" />
                      <SliderThumb className="wm-slider-thumb" />
                    </SliderTrack>
                  </SliderControl>
                  <div className="wm-slider-ticks" aria-hidden="true">
                    <span>2</span>
                    <span>8</span>
                    <span>16</span>
                    <span>24</span>
                    <span>32</span>
                  </div>
                </Slider>
              </Field>
            </div>

            <div className="wm-switch-grid">
              <div
                className="wm-control-card wm-switch-card"
                data-control="drain"
                data-wiretap-state={controlTelemetry.drain.state}
              >
                <Field className="wm-switch-field">
                  <div className="wm-switch-copy">
                    <FieldLabel className="wm-label">
                      Zero-Downtime Drain
                    </FieldLabel>
                    <FieldDescription className="wm-desc">
                      Hold sockets until in-flight requests drain.
                    </FieldDescription>
                  </div>
                  <Switch
                    className="wm-switch"
                    checked={zeroDowntimeDrain}
                    onCheckedChange={(checked, details) => {
                      setZeroDowntimeDrain(checked)
                      markControlTouch(
                        "drain",
                        details.source,
                        checked ? "ON" : "OFF"
                      )
                    }}
                  >
                    <SwitchThumb className="wm-switch-thumb" />
                  </Switch>
                </Field>
              </div>

              <div
                className="wm-control-card wm-switch-card"
                data-control="canary"
                data-wiretap-state={controlTelemetry.canary.state}
              >
                <Field className="wm-switch-field">
                  <div className="wm-switch-copy">
                    <div className="wm-switch-title-row">
                      <FieldLabel className="wm-label">
                        Traffic Canary
                      </FieldLabel>
                      {controlTelemetry.canary.state === "mutated" ? (
                        <span
                          className="wm-state-chip"
                          data-wiretap-state="mutated"
                        >
                          AGENT
                        </span>
                      ) : null}
                    </div>
                    <FieldDescription className="wm-desc">
                      Route 10% ingress to staged cluster pool.
                    </FieldDescription>
                  </div>
                  <Switch
                    className="wm-switch"
                    checked={trafficCanary}
                    onCheckedChange={(checked, details) => {
                      setTrafficCanary(checked)
                      markControlTouch(
                        "canary",
                        details.source,
                        checked ? "ON" : "OFF"
                      )
                    }}
                  >
                    <SwitchThumb className="wm-switch-thumb" />
                  </Switch>
                </Field>
              </div>
            </div>

            <div
              className="wm-control-card wm-apply-card"
              data-control="apply"
              data-wiretap-state={controlTelemetry.apply.state}
            >
              <div className="wm-apply-meta">
                <span className="wm-apply-kicker">DEPLOYMENT COMMIT</span>
                <span className="wm-apply-summary">
                  {activePop.value} · {nodes}× {tier} ·{" "}
                  {zeroDowntimeDrain ? "drain" : "fast-swap"} ·{" "}
                  {trafficCanary ? "10% canary" : "full cutover"} (last:{" "}
                  {lastAppliedSource})
                </span>
              </div>
              <Button
                className="wm-apply-btn"
                onClick={(_event, { source }) => handleApplyPlan(source)}
              >
                Apply Cluster Plan
              </Button>
            </div>
          </div>
        </section>

        <div
          className="wm-wiretap-bus"
          aria-hidden="true"
          data-dir={packetDir}
          data-tool={activeTool}
          data-target={activePulseControl ?? "none"}
          data-agent-hidden=""
        >
          <div className="wm-bus-spine" />
          <div
            key={pulseSeq}
            className="wm-bus-pulse"
            data-dir={packetDir}
            data-tool={activeTool}
          />
          <div className="wm-bus-nodes">
            <span
              className="wm-bus-node"
              data-active={activeTool === "snapshot" ? "" : undefined}
            >
              SNP
            </span>
            <span
              className="wm-bus-node"
              data-active={activeTool === "query" ? "" : undefined}
            >
              QRY
            </span>
            <span
              className="wm-bus-node"
              data-active={activeTool === "act" ? "" : undefined}
            >
              ACT
            </span>
          </div>
          <div className="wm-bus-taps">
            <span
              className="wm-bus-tap"
              data-lit={
                activePulseControl === "region" ||
                controlTelemetry.region.state === "queried" ||
                controlTelemetry.region.state === "mutated"
                  ? ""
                  : undefined
              }
            />
            <span
              className="wm-bus-tap"
              data-lit={
                activePulseControl === "tier" ||
                controlTelemetry.tier.state === "mutated"
                  ? ""
                  : undefined
              }
            />
            <span
              className="wm-bus-tap"
              data-lit={
                activePulseControl === "nodes" ||
                controlTelemetry.nodes.state === "mutated"
                  ? ""
                  : undefined
              }
            />
            <span
              className="wm-bus-tap"
              data-lit={
                activePulseControl === "canary" ||
                controlTelemetry.canary.state === "mutated"
                  ? ""
                  : undefined
              }
            />
          </div>
        </div>

        <section
          className="wm-pane wm-right-pane"
          aria-label="Live WebMCP Wiretap Console"
          data-agent-hidden=""
        >
          <div className="wm-pane-head">
            <div className="wm-pane-title-group">
              <span className="wm-pane-kicker">
                RIGHT PANE · data-agent-hidden=&quot;&quot;
              </span>
              <h2 className="wm-pane-title">Live WebMCP Wiretap Console</h2>
            </div>
            <span className="wm-tool-count-pill">
              {orderedTools.length} WebMCP Tools
            </span>
          </div>

          <div className="wm-tools-strip" role="group" aria-label="Registered WebMCP agentTools">
            {orderedTools.map((tool, index) => {
              const badges = formatToolSchemaBadges(
                tool.inputSchema as Record<string, unknown>
              )
              const isSelected =
                inspectorMode === "schema" && selectedSchemaTool === tool.name
              const isActive = activeTool === tool.name
              return (
                <button
                  key={tool.name}
                  type="button"
                  className="wm-tool-card"
                  data-tool={tool.name}
                  data-active={isActive ? "" : undefined}
                  data-selected={isSelected ? "" : undefined}
                  onClick={() => {
                    setSelectedSchemaTool(tool.name as WiretapToolName)
                    setInspectorMode("schema")
                  }}
                >
                  <div className="wm-tool-card-head">
                    <span className="wm-tool-idx">0{index + 1}</span>
                    <code className="wm-tool-name">{tool.name}()</code>
                    <span className="wm-tool-schema-tag">JSON Schema</span>
                  </div>
                  <div className="wm-tool-badges">
                    {badges.slice(0, 4).map((badge) => (
                      <span key={badge} className="wm-schema-badge">
                        {badge}
                      </span>
                    ))}
                  </div>
                </button>
              )
            })}
          </div>

          <div
            className="wm-compression-card"
            aria-label="Live token compression meter"
          >
            <div className="wm-compression-head">
              <div className="wm-compression-titles">
                <span className="wm-compression-kicker">
                  LIVE TOKEN COMPRESSION METER
                </span>
                <span className="wm-compression-sub">
                  Real <code>agent.snapshot()</code> vs Raw DOM HTML
                </span>
              </div>
              <div className="wm-compression-hero">
                <span className="wm-multiplier-badge">
                  {compression.multiplier}× Smaller
                </span>
                <span className="wm-savings-note">
                  {compression.savingsPct}% fewer tokens
                </span>
              </div>
            </div>

            <div className="wm-compression-bars">
              <div className="wm-bar-row">
                <span className="wm-bar-label">WebMCP snapshot</span>
                <svg
                  className="wm-bar-svg"
                  viewBox="0 0 180 8"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <rect
                    className="wm-bar-track"
                    x="0"
                    y="0"
                    width="180"
                    height="8"
                    rx="4"
                  />
                  <rect
                    className="wm-bar-fill-mcp"
                    x="0"
                    y="0"
                    width={compression.ratioWidth}
                    height="8"
                    rx="4"
                  />
                </svg>
                <span className="wm-bar-stat wm-bar-stat-mcp">
                  ~{compression.snapshotTokens} tok ({compression.snapshotChars} B)
                </span>
              </div>
              <div className="wm-bar-row">
                <span className="wm-bar-label">Raw DOM HTML</span>
                <svg
                  className="wm-bar-svg"
                  viewBox="0 0 180 8"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <rect
                    className="wm-bar-fill-dom"
                    x="0"
                    y="0"
                    width="180"
                    height="8"
                    rx="4"
                  />
                </svg>
                <span className="wm-bar-stat">
                  ~{compression.rawDomTokens.toLocaleString()} tok (
                  {(compression.rawDomChars / 1000).toFixed(1)}k B)
                </span>
              </div>
            </div>
          </div>

          <div
            className="wm-launchers"
            role="group"
            aria-label="Interactive MCP packet launchers"
          >
            <Button
              className="wm-launcher-btn"
              data-tool="snapshot"
              data-active={activeTool === "snapshot" ? "" : undefined}
              onClick={() => {
                runSnapshotCall(true)
              }}
            >
              <span className="wm-launcher-num">1.</span>
              <span className="wm-launcher-text">
                Call <code>snapshot()</code>
              </span>
            </Button>

            <Button
              className="wm-launcher-btn"
              data-tool="query"
              data-active={activeTool === "query" ? "" : undefined}
              onClick={() => {
                void runQueryCall()
              }}
            >
              <span className="wm-launcher-num">2.</span>
              <span className="wm-launcher-text">
                Call <code>query({`{ text: "Region" }`})</code>
              </span>
            </Button>

            <Button
              className="wm-launcher-btn wm-launcher-act"
              data-tool="act"
              data-active={activeTool === "act" ? "" : undefined}
              onClick={() => {
                void runActCall(ACT_DEMO_STEPS)
              }}
            >
              <span className="wm-launcher-num">3.</span>
              <span className="wm-launcher-text">
                Call <code>act({`{ steps: [...] }`})</code>
              </span>
            </Button>
          </div>

          <div className="wm-inspector-card">
            <div className="wm-inspector-bar">
              <div className="wm-inspector-tabs" role="group" aria-label="Inspector view">
                <button
                  type="button"
                  className="wm-tab-btn"
                  data-active={inspectorMode === "packet" ? "" : undefined}
                  onClick={() => setInspectorMode("packet")}
                >
                  Wiretap Packet
                </button>
                <button
                  type="button"
                  className="wm-tab-btn"
                  data-active={inspectorMode === "diff" ? "" : undefined}
                  onClick={() => setInspectorMode("diff")}
                >
                  Diff ({changedDiffCount})
                </button>
                <button
                  type="button"
                  className="wm-tab-btn"
                  data-active={inspectorMode === "schema" ? "" : undefined}
                  onClick={() => setInspectorMode("schema")}
                >
                  Tool Schema
                </button>
              </div>
              <span
                className="wm-inspector-status"
                data-ok={packetEnvelope?.ok !== false ? "true" : "false"}
              >
                {inspectorMode === "schema"
                  ? `${selectedToolDef?.name ?? "snapshot"} schema`
                  : inspectorMode === "diff"
                    ? `${changedDiffCount} verified`
                    : `${packetEnvelope?.tool ?? "snapshot"} · ${packetEnvelope?.latencyMs ?? 0.3}ms`}
              </span>
            </div>

            <div className="wm-inspector-body">
              {inspectorMode === "packet" && packetEnvelope ? (
                <div className="wm-packet-view">
                  <div className="wm-rpc-header">
                    <span className="wm-rpc-dir">→ JSON-RPC 2.0</span>
                    <code className="wm-rpc-call">
                      {packetEnvelope.method} · {packetEnvelope.tool}
                    </code>
                    <span className="wm-rpc-badge">
                      {packetEnvelope.ok ? "200 OK" : "ERR"}
                    </span>
                  </div>
                  <JsonHighlighter
                    value={{
                      call: packetEnvelope.request,
                      result: packetEnvelope.response,
                    }}
                    ariaLabel="Live WebMCP packet payload"
                  />
                </div>
              ) : null}

              {inspectorMode === "diff" ? (
                <div className="wm-diff-view">
                  {diffRows.length === 0 ? (
                    <p className="wm-diff-empty">
                      Run <code>3. Call act()</code> or <code>▶ Play Demo</code>{" "}
                      to verify before/after snapshot mutations.
                    </p>
                  ) : (
                    <ul className="wm-diff-list" aria-label="Snapshot diff verification">
                      {diffRows.map((row) => (
                        <li
                          key={`${row.ref}-${row.key}`}
                          className="wm-diff-row"
                          data-changed={row.changed ? "" : undefined}
                        >
                          <span className="wm-diff-ref">{row.ref}</span>
                          <span className="wm-diff-label">{row.label}</span>
                          <span className="wm-diff-vals">
                            <code className="wm-diff-before">
                              {formatCompactValue(row.before)}
                            </code>
                            <span className="wm-diff-arrow" aria-hidden="true">
                              →
                            </span>
                            <code className="wm-diff-after">
                              {formatCompactValue(row.after)}
                            </code>
                          </span>
                          <span className="wm-diff-tag">
                            {row.changed ? "VERIFIED" : "UNCHANGED"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}

              {inspectorMode === "schema" && selectedToolDef ? (
                <div className="wm-schema-view">
                  <p className="wm-schema-desc">
                    {selectedToolDef.description}
                  </p>
                  <JsonHighlighter
                    value={selectedToolDef.inputSchema}
                    ariaLabel={`${selectedToolDef.name} JSON Schema`}
                  />
                </div>
              ) : null}
            </div>

            <div className="wm-packet-stream" aria-label="Wiretap packet stream">
              {packetLog.length === 0 ? (
                <span className="wm-stream-placeholder">
                  Wiretap armed · invoke snapshot(), query(), or act() to capture live MCP frames.
                </span>
              ) : (
                packetLog.map((pkt) => (
                  <div
                    key={pkt.id}
                    className="wm-stream-item"
                    data-tool={pkt.tool}
                  >
                    <span className="wm-stream-seq">
                      #{String(pkt.seq).padStart(2, "0")}
                    </span>
                    <span className="wm-stream-badge" data-tool={pkt.tool}>
                      {pkt.tool.toUpperCase()}
                    </span>
                    <span className="wm-stream-summary">{pkt.summary}</span>
                    <span className="wm-stream-ms">{pkt.latencyMs}ms</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
