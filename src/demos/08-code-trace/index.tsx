"use client"

import type { ChangeDetails, TreeReorderRow } from "@ui-sdk/core"
import {
  createAgent,
  type AgentComponent,
  type AgentStep,
} from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@ui-sdk/react/meter"
import {
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from "@ui-sdk/react/resizable"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import {
  createWaterfallController,
  visibleWaterfallRows,
  Waterfall,
  WaterfallAxis,
  WaterfallBar,
  WaterfallCell,
  WaterfallColumnHeader,
  WaterfallHeaderRow,
  WaterfallIndicator,
  WaterfallMark,
  WaterfallRow,
  WaterfallRowHeader,
  WaterfallTick,
} from "@ui-sdk/react/waterfall"
import { useCallback, useEffect, useMemo, useState, type JSX } from "react"
import {
  findSpanById,
  INITIAL_PIPELINE_EXPANDED,
  INITIAL_PIPELINE_ROWS,
  PIPELINE_GROUPS,
  PIPELINE_LABELS,
  PIPELINE_LOCKED,
  PIPELINE_NODE_META,
  SHARED_COMPARE_MAX_MS,
  SLOWEST_TELEMETRY_SPAN,
  TELEMETRY_SPANS,
  TRACE_RUNS,
  type TraceRunId,
} from "./data"
import {
  createPipelineTreeController,
  type PipelineTreeRowsReason,
} from "./pipeline-tree"
import {
  PipelineTree,
  PipelineTreeRow,
  PipelineTreeToggle,
} from "./pipeline-tree-parts"
import {
  createTelemetryStreamController,
  type TelemetryFilter,
} from "./telemetry-stream"
import {
  TelemetryStream,
  TelemetryStreamRow,
  TelemetryStreamSpacer,
} from "./telemetry-stream-parts"
import "./styles.css"

export const meta = {
  id: "08-code-trace",
  number: "08",
  title: "Trace Waterfall & Reorderable Pipeline Tree",
  subtitle:
    "Live Browser-Use (56s, 17 calls, 291k tok) vs ui-sdk Agent Bridge (13s, 2 calls, 21.8k tok) trace waterfall, drag/keyboard reorderable pipeline tree, and 1,000-span virtualized telemetry stream.",
  inspiredBy: "Vercel Geist Observability",
  uiSdkBehaviors: [
    "Waterfall",
    "createTreeReorder",
    "createVirtualizer",
    "Resizable",
  ],
  agentHighlight:
    "Single batched agent.act() switches runs, focuses the slowest bottleneck span, jumps across 1,000 virtualized telemetry rows, and nests pipeline tree nodes via createTreeReorder without a single coordinate click.",
}

function formatAxisTime(ms: number): string {
  if (ms === 0) return "0s"
  if (Math.abs(ms) >= 1000) {
    const secs = ms / 1000
    return Number.isInteger(secs) ? `${secs}s` : `${Number(secs.toFixed(1))}s`
  }
  return `${Math.round(ms)}ms`
}

function formatTokens(tokens: number): string {
  return tokens >= 1000 ? `${(tokens / 1000).toFixed(1)}k` : String(tokens)
}

function formatMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms}ms`
}

function estimatePipelineCriticalPath(rows: readonly TreeReorderRow[]): {
  criticalMs: number
  parallelCount: number
  serialCount: number
} {
  let criticalMs = 0
  let parallelCount = 0
  let serialCount = 0
  let activeParallelMax = 0
  let inParallelGroup = false

  for (const row of rows) {
    const info = PIPELINE_NODE_META[row.key]
    if (!info) continue
    if (row.depth === 0) {
      if (inParallelGroup) {
        criticalMs += activeParallelMax
        activeParallelMax = 0
      }
      inParallelGroup = info.mode === "parallel"
      if (info.kind === "step") {
        criticalMs += info.avgMs
        serialCount += 1
      }
    } else if (inParallelGroup) {
      parallelCount += 1
      activeParallelMax = Math.max(activeParallelMax, info.avgMs)
    } else {
      serialCount += 1
      criticalMs += info.avgMs
    }
  }

  if (inParallelGroup) {
    criticalMs += activeParallelMax
  }

  return { criticalMs, parallelCount, serialCount }
}

function zoomRange(
  current: [number, number],
  full: [number, number],
  factor: number
): [number, number] {
  const span = Math.max(400, (current[1] - current[0]) * factor)
  const clampedSpan = Math.min(full[1] - full[0], span)
  const center = (current[0] + current[1]) / 2
  const start = Math.max(
    full[0],
    Math.min(full[1] - clampedSpan, Math.round(center - clampedSpan / 2))
  )
  return [start, Math.round(start + clampedSpan)]
}

function panRange(
  current: [number, number],
  full: [number, number],
  direction: -1 | 1
): [number, number] {
  const width = current[1] - current[0]
  const delta = Math.round(width * 0.25) * direction
  const start = Math.max(
    full[0],
    Math.min(full[1] - width, current[0] + delta)
  )
  return [start, start + width]
}

type MacroRunReport = {
  title: string
  elapsedMs: number
  stepsCount: number
  ok: boolean
  output: unknown
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
} = {}): JSX.Element {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [waterfallController] = useState(() => createWaterfallController())
  const [pipelineController] = useState(() => createPipelineTreeController())
  const [streamController] = useState(() => createTelemetryStreamController())

  const [traceId, setTraceId] = useState<TraceRunId>("browser-use")
  const [sharedScale, setSharedScale] = useState(false)
  const [waterfallExpanded, setWaterfallExpanded] = useState<string[]>(
    TRACE_RUNS["browser-use"].defaultExpanded
  )
  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(
    "bu-loc-retry"
  )
  const [customRange, setCustomRange] = useState<[number, number] | null>(null)

  const [pipelineRows, setPipelineRows] = useState<TreeReorderRow[]>(
    INITIAL_PIPELINE_ROWS
  )
  const [pipelineExpanded, setPipelineExpanded] = useState<string[]>(
    INITIAL_PIPELINE_EXPANDED
  )
  const [selectedPipelineKey, setSelectedPipelineKey] = useState<string | null>(
    "policy-guard"
  )

  const [streamFilter, setStreamFilter] = useState<TelemetryFilter>("all")
  const [selectedStreamSpanId, setSelectedStreamSpanId] = useState<
    string | null
  >(TELEMETRY_SPANS[0].id)

  const [lastProvenance, setLastProvenance] = useState({
    control: "Observatory Ready",
    source: "system",
    reason: "init",
  })
  const [snapshot, setSnapshot] = useState<AgentComponent[]>([])
  const [showSnapshot, setShowSnapshot] = useState(false)
  const [macroReport, setMacroReport] = useState<MacroRunReport | null>(null)

  const activeRun = TRACE_RUNS[traceId]
  const fullRange: [number, number] = useMemo(
    () => [0, sharedScale ? SHARED_COMPARE_MAX_MS : activeRun.totalMs],
    [sharedScale, activeRun.totalMs]
  )
  const effectiveRange = customRange ?? fullRange
  const axisTicks = useMemo(() => {
    const [start, end] = effectiveRange
    const span = end - start
    if (span <= 0) return [start]
    return [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(start + span * t))
  }, [effectiveRange])
  const zoomFactor =
    (fullRange[1] - fullRange[0]) /
    Math.max(1, effectiveRange[1] - effectiveRange[0])

  const visibleSpans = useMemo(
    () => visibleWaterfallRows(activeRun.items, waterfallExpanded),
    [activeRun.items, waterfallExpanded]
  )

  const selectedSpanItem = useMemo(
    () =>
      selectedSpanId
        ? findSpanById(activeRun.items, selectedSpanId)
        : undefined,
    [activeRun.items, selectedSpanId]
  )
  const selectedSpanMeta = selectedSpanId
    ? activeRun.metaById[selectedSpanId]
    : undefined

  const pipelineStats = useMemo(
    () => estimatePipelineCriticalPath(pipelineRows),
    [pipelineRows]
  )

  const selectedStreamSpan = useMemo(
    () =>
      TELEMETRY_SPANS.find((span) => span.id === selectedStreamSpanId) ??
      TELEMETRY_SPANS[0],
    [selectedStreamSpanId]
  )

  const recordProvenance = useCallback(
    (control: string, details?: ChangeDetails<string>) => {
      setLastProvenance({
        control,
        source: details?.source ?? "human",
        reason: details?.reason ?? "imperative",
      })
    },
    []
  )

  const refreshSnapshot = useCallback(() => {
    setSnapshot(agent.snapshot())
  }, [agent])

  useEffect(() => {
    refreshSnapshot()
  }, [
    refreshSnapshot,
    traceId,
    sharedScale,
    waterfallExpanded,
    selectedSpanId,
    pipelineRows,
    pipelineExpanded,
    selectedPipelineKey,
    streamFilter,
    selectedStreamSpanId,
  ])

  const handleTraceSwitch = (
    next: string | null,
    details: ChangeDetails<string>
  ) => {
    if (next !== "browser-use" && next !== "ui-sdk") return
    setTraceId(next)
    setWaterfallExpanded(TRACE_RUNS[next].defaultExpanded)
    setSelectedSpanId(TRACE_RUNS[next].slowestSpanId)
    setCustomRange(null)
    recordProvenance("Trace Run", details)
  }

  const handleFocusSlowest = () => {
    const slowest = findSpanById(activeRun.items, activeRun.slowestSpanId)
    if (!slowest) return
    waterfallController.expandAll()
    setSelectedSpanId(slowest.value)
    const pad = Math.max(800, Math.round(slowest.duration * 0.25))
    const start = Math.max(0, slowest.start - pad)
    const end = Math.min(fullRange[1], slowest.start + slowest.duration + pad)
    setCustomRange([start, end])
    setLastProvenance({
      control: "Focus Slowest Bottleneck",
      source: "imperative",
      reason: "zoom-bottleneck",
    })
  }

  const handlePipelineRowsChange = (
    next: TreeReorderRow[],
    details: ChangeDetails<PipelineTreeRowsReason>
  ) => {
    setPipelineRows(next)
    recordProvenance("Execution Pipeline Tree", details)
  }

  const runAgentMacro = async (title: string, steps: AgentStep[]) => {
    const start = performance.now()
    const result = await agent.act({ steps })
    const elapsedMs = Math.max(0.1, Number((performance.now() - start).toFixed(1)))
    setMacroReport({
      title,
      elapsedMs,
      stepsCount: steps.length,
      ok: result.ok,
      output: result,
    })
    setLastProvenance({
      control: title,
      source: "agent",
      reason: "agent.act",
    })
    refreshSnapshot()
  }

  const macroDiagnoseBottleneck = () =>
    void runAgentMacro("Diagnose Browser-Use Bottleneck", [
      { ref: "Trace Run", action: "setValue", args: ["Browser-Use Run"] },
      { ref: "Execution Trace Waterfall", action: "expandAll" },
      { ref: "Focus Slowest Bottleneck", action: "press" },
      { ref: "Live Telemetry Stream", action: "jumpToSlowest" },
    ])

  const macroCompareUiSdk = () =>
    void runAgentMacro("Compare ui-sdk Bridge on 56s Clock", [
      { ref: "Trace Run", action: "setValue", args: ["ui-sdk Bridge Run"] },
      { ref: "Shared 56s Axis Scale", action: "setChecked", args: [true] },
      { ref: "Execution Trace Waterfall", action: "expandAll" },
    ])

  const macroParallelizePipeline = () =>
    void runAgentMacro("Parallelize policy-guard in Pipeline Tree", [
      {
        ref: "Execution Pipeline Tree",
        action: "moveRow",
        args: ["policy-guard", "bottleneck-rank", 1],
      },
      {
        ref: "Execution Pipeline Tree",
        action: "select",
        args: ["policy-guard"],
      },
    ])

  const selectedLocked =
    selectedPipelineKey !== null &&
    PIPELINE_LOCKED.includes(selectedPipelineKey)

  const mountedCount = snapshot.filter((c) => !c.offPage).length

  return (
    <section className="demo-code-trace" aria-label="Trace Waterfall Observatory">
      <header className="ct-header">
        <div className="ct-brand">
          <h2 className="ct-title">Trace Observatory</h2>
          <span className="ct-delta-readout">
            <span className="ct-delta-dot" aria-hidden="true" />
            4.3× faster · −88% calls · −92.5% tokens
          </span>
        </div>

        <div className="ct-header-controls">
          <SegmentedControl
            aria-label="Trace Run"
            value={traceId}
            onValueChange={handleTraceSwitch}
          >
            <SegmentedControlIndicator />
            <SegmentedControlItem value="browser-use">
              Browser-Use Run
            </SegmentedControlItem>
            <SegmentedControlItem value="ui-sdk">
              ui-sdk Bridge Run
            </SegmentedControlItem>
          </SegmentedControl>

          <Field className="ct-scale-field">
            <Switch
              checked={sharedScale}
              onCheckedChange={(checked, details) => {
                setSharedScale(checked)
                setCustomRange(null)
                recordProvenance("Shared 56s Axis Scale", details)
              }}
            >
              <SwitchThumb />
            </Switch>
            <FieldLabel>Shared 56s Axis Scale</FieldLabel>
          </Field>
        </div>
      </header>

      <div className="ct-kpi-strip">
        <div
          className="ct-kpi-cell"
          data-heat={traceId === "browser-use" ? "critical" : "optimal"}
        >
          <Meter
            value={activeRun.totalMs}
            min={0}
            max={SHARED_COMPARE_MAX_MS}
            format={() => `${activeRun.totalMs.toLocaleString()} ms`}
          >
            <div className="ct-kpi-top">
              <MeterLabel>Latency</MeterLabel>
              <MeterValue />
            </div>
            <MeterTrack>
              <MeterIndicator />
            </MeterTrack>
          </Meter>
          <span className="ct-kpi-foot">
            {traceId === "browser-use"
              ? "56.0s wall-clock baseline"
              : "13.0s · −76.8% vs Browser-Use"}
          </span>
        </div>

        <div
          className="ct-kpi-cell"
          data-heat={traceId === "browser-use" ? "critical" : "optimal"}
        >
          <Meter
            value={activeRun.toolCalls}
            min={0}
            max={17}
            format={() => `${activeRun.toolCalls} calls`}
          >
            <div className="ct-kpi-top">
              <MeterLabel>Tool Calls</MeterLabel>
              <MeterValue />
            </div>
            <MeterTrack>
              <MeterIndicator />
            </MeterTrack>
          </Meter>
          <span className="ct-kpi-foot">
            {traceId === "browser-use"
              ? "17 sequential click/capture loops"
              : "2 structured bridge calls"}
          </span>
        </div>

        <div
          className="ct-kpi-cell"
          data-heat={traceId === "browser-use" ? "warm" : "optimal"}
        >
          <Meter
            value={activeRun.tokens}
            min={0}
            max={291000}
            format={() => `${formatTokens(activeRun.tokens)} tok`}
          >
            <div className="ct-kpi-top">
              <MeterLabel>Token Budget</MeterLabel>
              <MeterValue />
            </div>
            <MeterTrack>
              <MeterIndicator />
            </MeterTrack>
          </Meter>
          <span className="ct-kpi-foot">
            {traceId === "browser-use"
              ? `$${activeRun.costUsd.toFixed(2)} est. per run`
              : `$${activeRun.costUsd.toFixed(2)} · −92.5% tokens`}
          </span>
        </div>

        <div
          className="ct-kpi-cell"
          data-heat={traceId === "browser-use" ? "warm" : "optimal"}
        >
          <Meter
            value={activeRun.visionTokens}
            min={0}
            max={240000}
            format={() => `${formatTokens(activeRun.visionTokens)} px-tok`}
          >
            <div className="ct-kpi-top">
              <MeterLabel>Vision Overhead</MeterLabel>
              <MeterValue />
            </div>
            <MeterTrack>
              <MeterIndicator />
            </MeterTrack>
          </Meter>
          <span className="ct-kpi-foot">
            {activeRun.retries > 0
              ? `${activeRun.retries} coord/drag retries`
              : "0 screenshots · 0 retries"}
          </span>
        </div>
      </div>

      <div className="ct-workspace">
        <Resizable
          aria-label="Observatory Vertical Split"
          orientation="vertical"
          defaultLayout={[64, 36]}
        >
          <ResizablePanel minSize={35}>
            <Resizable
              aria-label="Observatory Main Split"
              orientation="horizontal"
              defaultLayout={[65, 35]}
            >
              <ResizablePanel minSize={40}>
                <div className="ct-pane">
                  <div className="ct-pane-header">
                    <div className="ct-pane-title-group">
                      <h3 className="ct-pane-title">Trace Waterfall</h3>
                      <span
                        className="ct-badge"
                        data-heat={
                          traceId === "browser-use" ? "critical" : "optimal"
                        }
                      >
                        {formatMs(effectiveRange[0])} –{" "}
                        {formatMs(effectiveRange[1])} ({zoomFactor.toFixed(1)}x)
                      </span>
                      {sharedScale && (
                        <span className="ct-badge" data-heat="optimal">
                          56s Scale Lock
                        </span>
                      )}
                    </div>

                    <div className="ct-btn-row">
                      <Button
                        aria-label="Zoom In Timeline"
                        onClick={() =>
                          setCustomRange(
                            zoomRange(effectiveRange, fullRange, 0.5)
                          )
                        }
                      >
                        +
                      </Button>
                      <Button
                        aria-label="Zoom Out Timeline"
                        onClick={() =>
                          setCustomRange(
                            zoomRange(effectiveRange, fullRange, 2)
                          )
                        }
                      >
                        −
                      </Button>
                      <Button
                        aria-label="Pan Timeline Earlier"
                        onClick={() =>
                          setCustomRange(
                            panRange(effectiveRange, fullRange, -1)
                          )
                        }
                      >
                        ←
                      </Button>
                      <Button
                        aria-label="Pan Timeline Later"
                        onClick={() =>
                          setCustomRange(panRange(effectiveRange, fullRange, 1))
                        }
                      >
                        →
                      </Button>
                      <Button
                        aria-label="Reset Timeline Range"
                        onClick={() => setCustomRange(null)}
                      >
                        Reset
                      </Button>
                      <Button
                        aria-label="Expand All Spans"
                        onClick={() => waterfallController.expandAll()}
                      >
                        Expand
                      </Button>
                      <Button
                        aria-label="Collapse All Spans"
                        onClick={() => waterfallController.collapseAll()}
                      >
                        Collapse
                      </Button>
                      <Button
                        aria-label="Focus Slowest Bottleneck"
                        data-variant="alert"
                        onClick={handleFocusSlowest}
                      >
                        Slowest
                      </Button>
                    </div>
                  </div>

                  <div className="ct-waterfall-scroll">
                    <Waterfall
                      aria-label="Execution Trace Waterfall"
                      items={activeRun.items}
                      controller={waterfallController}
                      range={effectiveRange}
                      expanded={waterfallExpanded}
                      onExpandedChange={(next, details) => {
                        setWaterfallExpanded(next)
                        recordProvenance("Execution Trace Waterfall", details)
                      }}
                      value={selectedSpanId}
                      onValueChange={(next, details) => {
                        setSelectedSpanId(next)
                        recordProvenance("Execution Trace Waterfall", details)
                      }}
                      format={formatAxisTime}
                      getBarLabel={(item, { start, duration }) => {
                        const info = activeRun.metaById[item.value]
                        const tok = info ? `, ${formatTokens(info.tokens)} tokens` : ""
                        return `${item.label}, starts at ${start}, takes ${duration}${tok}`
                      }}
                    >
                      <WaterfallHeaderRow>
                        <WaterfallColumnHeader>Span</WaterfallColumnHeader>
                        <WaterfallColumnHeader>
                          Duration / Tok
                        </WaterfallColumnHeader>
                        <WaterfallColumnHeader aria-label="Timeline">
                          <WaterfallAxis>
                            {axisTicks.map((time) => (
                              <WaterfallTick key={time} time={time} />
                            ))}
                          </WaterfallAxis>
                          {activeRun.marks.map((mark) => {
                            const span = Math.max(
                              1,
                              effectiveRange[1] - effectiveRange[0]
                            )
                            const ratio = (mark.time - effectiveRange[0]) / span
                            return (
                              <WaterfallMark
                                key={`${activeRun.id}-${mark.time}`}
                                time={mark.time}
                                data-heat={mark.heat}
                                data-align={ratio >= 0.78 ? "end" : "start"}
                              >
                                <span className="ct-mark-flag">
                                  {mark.label}
                                </span>
                              </WaterfallMark>
                            )
                          })}
                        </WaterfallColumnHeader>
                      </WaterfallHeaderRow>

                      {visibleSpans.map(({ item }) => {
                        const info = activeRun.metaById[item.value]
                        const heat = info?.heat ?? "normal"
                        return (
                          <WaterfallRow
                            key={item.value}
                            value={item.value}
                            data-heat={heat}
                            data-status={info?.status}
                          >
                            <WaterfallRowHeader>
                              {item.children ? (
                                <WaterfallIndicator>
                                  <span aria-hidden="true">&#9656;</span>
                                </WaterfallIndicator>
                              ) : (
                                <span
                                  className="ct-leaf-dot"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="ct-span-label">{item.label}</span>
                            </WaterfallRowHeader>
                            <WaterfallCell>
                              <span className="ct-cell-metrics">
                                <span className="ct-cell-ms">
                                  {formatMs(item.duration)}
                                </span>
                                <span className="ct-cell-tok">
                                  {info ? formatTokens(info.tokens) : "-"}
                                </span>
                              </span>
                            </WaterfallCell>
                            <WaterfallBar />
                          </WaterfallRow>
                        )
                      })}
                    </Waterfall>
                  </div>

                  {selectedSpanItem && selectedSpanMeta && (
                    <div className="ct-span-inspector">
                      <div className="ct-inspector-main">
                        <div className="ct-inspector-title">
                          <span
                            className="ct-badge"
                            data-heat={selectedSpanMeta.heat}
                          >
                            {selectedSpanMeta.status.toUpperCase()}
                          </span>
                          <span>{selectedSpanItem.label}</span>
                          <span className="ct-inspector-time">
                            {selectedSpanItem.start}ms →{" "}
                            {selectedSpanItem.start + selectedSpanItem.duration}
                            ms
                          </span>
                        </div>
                        <span className="ct-inspector-copy">
                          {selectedSpanMeta.summary}
                        </span>
                      </div>
                      <code className="ct-inspector-payload">
                        {selectedSpanMeta.payload}
                      </code>
                    </div>
                  )}
                </div>
              </ResizablePanel>

              <ResizableHandle aria-label="Resize waterfall and pipeline split">
                <div className="ct-handle-grip" />
              </ResizableHandle>

              <ResizablePanel minSize={26}>
                <div className="ct-pane">
                  <div className="ct-pane-header">
                    <div className="ct-pane-title-group">
                      <h3 className="ct-pane-title">Pipeline Tree</h3>
                      <span className="ct-badge" data-heat="optimal">
                        {pipelineStats.criticalMs}ms
                      </span>
                    </div>

                    <div className="ct-btn-row">
                      <Button
                        aria-label="Indent Selected Step"
                        focusableWhenDisabled
                        disabled={!selectedPipelineKey || selectedLocked}
                        onClick={() => {
                          if (selectedPipelineKey) {
                            pipelineController.indent(selectedPipelineKey)
                          }
                        }}
                      >
                        →
                      </Button>
                      <Button
                        aria-label="Outdent Selected Step"
                        focusableWhenDisabled
                        disabled={!selectedPipelineKey || selectedLocked}
                        onClick={() => {
                          if (selectedPipelineKey) {
                            pipelineController.outdent(selectedPipelineKey)
                          }
                        }}
                      >
                        ←
                      </Button>
                      <Button
                        aria-label="Raise Selected Step"
                        focusableWhenDisabled
                        disabled={!selectedPipelineKey || selectedLocked}
                        onClick={() => {
                          if (selectedPipelineKey) {
                            pipelineController.moveUp(selectedPipelineKey)
                          }
                        }}
                      >
                        ↑
                      </Button>
                      <Button
                        aria-label="Lower Selected Step"
                        focusableWhenDisabled
                        disabled={!selectedPipelineKey || selectedLocked}
                        onClick={() => {
                          if (selectedPipelineKey) {
                            pipelineController.moveDown(selectedPipelineKey)
                          }
                        }}
                      >
                        ↓
                      </Button>
                      <Button
                        aria-label="Restore Pipeline Order"
                        onClick={() => pipelineController.resetRows()}
                      >
                        Reset
                      </Button>
                    </div>
                  </div>

                  <div className="ct-tree-scroll">
                    <PipelineTree
                      aria-label="Execution Pipeline Tree"
                      controller={pipelineController}
                      rows={pipelineRows}
                      onRowsChange={handlePipelineRowsChange}
                      expanded={pipelineExpanded}
                      onExpandedChange={(next, details) => {
                        setPipelineExpanded(next)
                        recordProvenance("Execution Pipeline Tree", details)
                      }}
                      value={selectedPipelineKey}
                      onValueChange={(next, details) => {
                        setSelectedPipelineKey(next)
                        recordProvenance("Execution Pipeline Tree", details)
                      }}
                      labels={PIPELINE_LABELS}
                      groups={PIPELINE_GROUPS}
                      locked={PIPELINE_LOCKED}
                      maxDepth={2}
                      indentPx={22}
                    >
                      {({ rows }) =>
                        rows.map((row) => {
                          const info = PIPELINE_NODE_META[row.key]
                          return (
                            <PipelineTreeRow key={row.key} value={row.key}>
                              {row.branch ? (
                                <PipelineTreeToggle value={row.key}>
                                  &#9656;
                                </PipelineTreeToggle>
                              ) : (
                                <span
                                  className="ct-tree-grip"
                                  aria-hidden="true"
                                >
                                  &#8942;&#8942;
                                </span>
                              )}
                              <span className="ct-tree-name">
                                {info?.label ?? row.key}
                              </span>
                              {info && (
                                <span
                                  className="ct-mode-chip"
                                  data-mode={info.mode}
                                >
                                  {info.locked ? "locked" : info.mode}
                                </span>
                              )}
                              {info && (
                                <span className="ct-tree-ms">
                                  {info.avgMs}ms
                                </span>
                              )}
                            </PipelineTreeRow>
                          )
                        })
                      }
                    </PipelineTree>
                  </div>

                  <div className="ct-tree-summary">
                    <span>
                      Parallel: <strong>{pipelineStats.parallelCount}</strong> ·
                      Serial: <strong>{pipelineStats.serialCount}</strong>
                    </span>
                    <span>
                      {selectedPipelineKey
                        ? (PIPELINE_LABELS[selectedPipelineKey] ??
                          selectedPipelineKey)
                        : "None"}
                    </span>
                  </div>
                </div>
              </ResizablePanel>
            </Resizable>
          </ResizablePanel>

          <ResizableHandle aria-label="Resize telemetry stream drawer">
            <div className="ct-handle-grip" />
          </ResizableHandle>

          <ResizablePanel minSize={24}>
            <div className="ct-pane">
              <div className="ct-pane-header">
                <div className="ct-pane-title-group">
                  <h3 className="ct-pane-title">Telemetry Stream</h3>
                  <span className="ct-badge">1,000 spans</span>
                  <span className="ct-badge" data-heat="optimal">
                    Selected: {selectedStreamSpan.id} (
                    {selectedStreamSpan.durationMs}ms)
                  </span>
                </div>

                <div className="ct-btn-row">
                  <SegmentedControl
                    aria-label="Telemetry Severity Filter"
                    value={streamFilter}
                    onValueChange={(next, details) => {
                      if (
                        next === "all" ||
                        next === "critical" ||
                        next === "warm" ||
                        next === "optimal"
                      ) {
                        setStreamFilter(next)
                        recordProvenance("Telemetry Severity Filter", details)
                      }
                    }}
                  >
                    <SegmentedControlIndicator />
                    <SegmentedControlItem value="all">All</SegmentedControlItem>
                    <SegmentedControlItem value="critical">
                      Critical
                    </SegmentedControlItem>
                    <SegmentedControlItem value="warm">
                      Warm+
                    </SegmentedControlItem>
                    <SegmentedControlItem value="optimal">
                      Optimal
                    </SegmentedControlItem>
                  </SegmentedControl>

                  <Button
                    aria-label="Jump to Slowest Stream Span"
                    data-variant="alert"
                    onClick={() => streamController.jumpToSlowest()}
                  >
                    Slowest
                  </Button>
                  <Button
                    aria-label="Jump to Midpoint Span"
                    onClick={() => streamController.jumpToIndex(500)}
                  >
                    #500
                  </Button>
                  <Button
                    aria-label="Jump to Latest Span"
                    onClick={() => streamController.jumpToIndex(1000)}
                  >
                    #1000
                  </Button>
                </div>
              </div>

              <div className="ct-stream-head" aria-hidden="true">
                <span>#</span>
                <span>Span ID</span>
                <span>Service</span>
                <span>Operation</span>
                <span>Runner</span>
                <span>Latency</span>
                <span>Tokens</span>
                <span>Status</span>
              </div>

              <TelemetryStream
                aria-label="Live Telemetry Stream"
                controller={streamController}
                items={TELEMETRY_SPANS}
                rowHeight={36}
                overscan={6}
                filter={streamFilter}
                onFilterChange={(next, details) => {
                  setStreamFilter(next)
                  recordProvenance("Live Telemetry Stream", details)
                }}
                value={selectedStreamSpanId}
                onValueChange={(next, details) => {
                  setSelectedStreamSpanId(next)
                  recordProvenance("Live Telemetry Stream", details)
                }}
              >
                {({ visibleItems, filtered, totalCount }) => (
                  <TelemetryStreamSpacer
                    data-rendered-rows={String(visibleItems.length)}
                    data-total-rows={String(totalCount)}
                  >
                    {visibleItems.map((vItem) => {
                      const span = filtered[vItem.index]
                      if (!span) return null
                      return (
                        <TelemetryStreamRow
                          key={span.id}
                          value={span.id}
                          index={vItem.index}
                          start={vItem.start}
                          size={vItem.size}
                        >
                          <span>{vItem.index + 1}</span>
                          <span>{span.id}</span>
                          <span>{span.service}</span>
                          <span className="ct-stream-op">{span.operation}</span>
                          <span>{span.source}</span>
                          <span
                            className="ct-stream-lat"
                            data-heat={span.heat}
                          >
                            {span.durationMs}ms
                          </span>
                          <span>{formatTokens(span.tokens)}</span>
                          <span>{span.statusCode}</span>
                        </TelemetryStreamRow>
                      )
                    })}
                  </TelemetryStreamSpacer>
                )}
              </TelemetryStream>
            </div>
          </ResizablePanel>
        </Resizable>
      </div>

      {/* Keep Agent drawer hidden from agent.snapshot() so macros target observatory controls cleanly. */}
      <aside
        data-agent-hidden=""
        className="ct-agent-drawer"
        aria-label="Agent Arena Controls"
      >
        <div className="ct-drawer-bar">
          <div className="ct-arena-macros">
            <span className="ct-drawer-eyebrow">Agent Bridge</span>
            <Button
              aria-label="Agent Macro: Diagnose Slowest Bottleneck (4 steps)"
              data-variant="primary"
              onClick={macroDiagnoseBottleneck}
            >
              Diagnose Bottleneck
            </Button>
            <Button
              aria-label="Agent Macro: Switch to ui-sdk Bridge + 56s Scale"
              onClick={macroCompareUiSdk}
            >
              Compare ui-sdk
            </Button>
            <Button
              aria-label="Agent Macro: Nest policy-guard into Parallel Stage"
              onClick={macroParallelizePipeline}
            >
              Nest policy-guard
            </Button>
          </div>

          <div className="ct-arena-metrics">
            <span
              className="ct-badge"
              data-heat={
                lastProvenance.source === "agent" ? "optimal" : "normal"
              }
            >
              last source: {lastProvenance.source}
            </span>
            {macroReport && (
              <span
                className="ct-badge"
                data-heat={macroReport.ok ? "optimal" : "critical"}
              >
                {macroReport.ok ? "ACT OK" : "ACT FAILED"}
              </span>
            )}
            <Button
              aria-label={
                showSnapshot ? "Hide Live Snapshot" : "Inspect Live Snapshot"
              }
              aria-expanded={showSnapshot}
              onClick={() => {
                refreshSnapshot()
                setShowSnapshot((prev) => !prev)
              }}
            >
              {showSnapshot
                ? "Hide Snapshot"
                : `Agent Logs · ${mountedCount}`}
            </Button>
          </div>
        </div>

        {showSnapshot && (
          <div className="ct-drawer-body">
            <div className="ct-drawer-status-row">
              <span>
                Peak spike:{" "}
                <strong>
                  {SLOWEST_TELEMETRY_SPAN.id} (
                  {SLOWEST_TELEMETRY_SPAN.durationMs}ms)
                </strong>
              </span>
              {macroReport && (
                <span>
                  <strong>{macroReport.title}</strong> ·{" "}
                  {macroReport.stepsCount} steps in {macroReport.elapsedMs}ms
                </span>
              )}
            </div>

            <div className="ct-arena-json-grid">
              <div className="ct-code-panel">
                <div className="ct-code-header">
                  <span>agent.snapshot() ({snapshot.length})</span>
                  <Button onClick={refreshSnapshot}>Refresh</Button>
                </div>
                <pre>{JSON.stringify(snapshot, null, 2)}</pre>
              </div>
              <div className="ct-code-panel">
                <div className="ct-code-header">
                  <span>Last agent.act() result</span>
                </div>
                <pre>
                  {macroReport
                    ? JSON.stringify(macroReport.output, null, 2)
                    : "Run any macro above to inspect structured agent.act() output."}
                </pre>
              </div>
            </div>
          </div>
        )}
      </aside>
    </section>
  )
}
