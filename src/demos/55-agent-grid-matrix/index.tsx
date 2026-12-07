"use client"

import type {
  CellBounds,
  CellRange,
  ChangeDetails,
  GridCell,
} from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  GPU_LANES,
  GRID_COLS,
  INITIAL_GRID,
  TIME_SLOTS,
  WORKLOAD_META,
  cloneGrid,
  computeClusterTelemetry,
  countBoundsCells,
  formatBoundsLabel,
  serializeBoundsToTsv,
  type ActiveWorkloadKind,
  type WorkloadKind,
} from "./data"
import {
  cellId,
  createGridMatrixController,
  type GridMatrixValueReason,
} from "./grid-matrix"
import {
  GridMatrixCell,
  GridMatrixColHeader,
  GridMatrixCornerHeader,
  GridMatrixHeaderRow,
  GridMatrixRoot,
  GridMatrixRow,
  GridMatrixRowHeader,
} from "./parts"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "55-agent-grid-matrix",
  number: "A08",
  title: "2D Grid Matrix · Range & Defrag",
  subtitle:
    "Luminous 6×12 obsidian GPU compute matrix with pointer and keyboard 2D range drag, live TSV serialization, sweeping playhead beam, and atomic agent auto-defrag.",
  inspiredBy: "Ableton Push · Teenage Engineering · GPU Scheduler",
  uiSdkBehaviors: [
    "definePrimitive (grid)",
    "createGridFocus",
    "createCellRange",
    "cellsToText",
    "createAgent",
  ],
  agentHighlight:
    "Invokes agent.act() to defragment and left-pack all 6 GPU lanes in one atomic call, dropping cluster fragmentation from 68% to 0%.",
}

type DemoPhase = "idle" | "sweep" | "drag" | "paint" | "defrag"

type AgentRunLog = {
  readonly source: string
  readonly reason: string
  readonly message: string
  readonly ms?: number
}

const SWEEP_INTERVAL_MS = 260
const DEFRAG_FLASH_MS = 650
const LED_PIPS = [
  { id: "pip-01", slot: 0 },
  { id: "pip-02", slot: 1 },
  { id: "pip-03", slot: 2 },
  { id: "pip-04", slot: 3 },
  { id: "pip-05", slot: 4 },
  { id: "pip-06", slot: 5 },
  { id: "pip-07", slot: 6 },
  { id: "pip-08", slot: 7 },
  { id: "pip-09", slot: 8 },
  { id: "pip-10", slot: 9 },
  { id: "pip-11", slot: 10 },
  { id: "pip-12", slot: 11 },
] as const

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

function resolveBounds(
  range: CellRange | null,
  active: GridCell | null
): CellBounds {
  if (range) {
    return {
      top: Math.min(range.anchor.row, range.end.row),
      left: Math.min(range.anchor.col, range.end.col),
      bottom: Math.max(range.anchor.row, range.end.row),
      right: Math.max(range.anchor.col, range.end.col),
    }
  }
  const cell = active ?? { row: 0, col: 0 }
  return {
    top: cell.row,
    left: cell.col,
    bottom: cell.row,
    right: cell.col,
  }
}

function demoPhaseText(phase: DemoPhase, fragPercent: number): string {
  switch (phase) {
    case "sweep":
      return "STAGE 1/4 · PLAYHEAD SWEEP LIVE"
    case "drag":
      return "STAGE 2/4 · 2D RANGE DRAG · H100-B..D × T04..T07"
    case "paint":
      return `STAGE 3/4 · BURST PAINTED · ${fragPercent}% FRAG`
    case "defrag":
      return "STAGE 4/4 · AGENT DEFRAG · 0% FRAG"
    case "idle":
      return ""
  }
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent } = {}) {
  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent!
  const [controller] = useState(() => createGridMatrixController())

  const [grid, setGrid] = useState<WorkloadKind[][]>(() =>
    cloneGrid(INITIAL_GRID)
  )
  const [brush, setBrush] = useState<ActiveWorkloadKind>("infer")
  const [activeCell, setActiveCell] = useState<GridCell | null>(null)
  const [range, setRange] = useState<CellRange | null>(null)
  const [sweeping, setSweeping] = useState(false)
  const [playheadCol, setPlayheadCol] = useState<number | null>(null)
  const [defragFlash, setDefragFlash] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [demoPhase, setDemoPhase] = useState<DemoPhase>("idle")
  const [lastLog, setLastLog] = useState<AgentRunLog>({
    source: "ready",
    reason: "baseline",
    message: "68% cluster fragmentation · drag a 2D block or run Agent Defrag",
  })

  const demoTimeoutsRef = useRef<number[]>([])
  const flashTimeoutRef = useRef<number | null>(null)
  const gridRef = useRef(grid)
  gridRef.current = grid

  const telemetry = useMemo(() => computeClusterTelemetry(grid), [grid])
  const bounds = useMemo(
    () => resolveBounds(range, activeCell),
    [range, activeCell]
  )
  const tsvPreview = useMemo(
    () => serializeBoundsToTsv(grid, bounds),
    [grid, bounds]
  )
  const rangeLabel = useMemo(() => formatBoundsLabel(bounds), [bounds])
  const selectedCellCount = useMemo(() => countBoundsCells(bounds), [bounds])
  const isMultiRange = selectedCellCount > 1

  const clearDemoTimers = useCallback(() => {
    for (const id of demoTimeoutsRef.current) {
      window.clearTimeout(id)
    }
    demoTimeoutsRef.current = []
  }, [])

  const triggerDefragFlash = useCallback(() => {
    if (flashTimeoutRef.current !== null) {
      window.clearTimeout(flashTimeoutRef.current)
    }
    setDefragFlash(true)
    flashTimeoutRef.current = window.setTimeout(() => {
      setDefragFlash(false)
      flashTimeoutRef.current = null
    }, DEFRAG_FLASH_MS)
  }, [])

  useEffect(() => {
    return () => {
      clearDemoTimers()
      if (flashTimeoutRef.current !== null) {
        window.clearTimeout(flashTimeoutRef.current)
      }
    }
  }, [clearDemoTimers])

  useEffect(() => {
    if (!sweeping) return
    setPlayheadCol((prev) => (prev === null ? 0 : prev))
    const interval = window.setInterval(() => {
      setPlayheadCol((prev) => ((prev ?? -1) + 1) % GRID_COLS)
    }, SWEEP_INTERVAL_MS)
    return () => window.clearInterval(interval)
  }, [sweeping])

  const handleGridChange = useCallback(
    (
      next: WorkloadKind[][],
      details: ChangeDetails<GridMatrixValueReason>
    ) => {
      const before = computeClusterTelemetry(gridRef.current)
      const after = computeClusterTelemetry(next)
      gridRef.current = next
      syncStateUpdate(details.source, setGrid, next)
      if (details.reason === "defrag") {
        triggerDefragFlash()
      }
      const message =
        details.reason === "defrag"
          ? `Defragmented 6 lanes: ${before.fragmentationPercent}% → ${after.fragmentationPercent}% (${before.bubbles} bubbles reclaimed)`
          : details.reason === "paint-block"
            ? `Painted block · ${after.occupied}/72 slots active (${after.fragmentationPercent}% frag)`
            : details.reason === "clear-block"
              ? `Cleared block · ${after.occupied}/72 slots active (${after.fragmentationPercent}% frag)`
              : details.reason === "duplicate-block"
                ? `Duplicated 2D range · ${after.occupied}/72 slots active`
                : details.reason === "reset"
                  ? `Restored fragmented ${after.fragmentationPercent}% baseline`
                  : `Updated grid (${details.reason}) · ${after.fragmentationPercent}% frag`
      syncStateUpdate(details.source, setLastLog, {
        source: details.source,
        reason: details.reason,
        message,
      })
    },
    [triggerDefragFlash]
  )

  const handleBrushChange = useCallback(
    (next: ActiveWorkloadKind, details: ChangeDetails<string>) => {
      syncStateUpdate(details.source, setBrush, next)
    },
    []
  )

  const handleRangeChange = useCallback(
    (nextRange: CellRange | null, details: ChangeDetails<string>) => {
      syncStateUpdate(details.source, setRange, nextRange)
    },
    []
  )

  const runAgentDefrag = useCallback(async () => {
    const before = computeClusterTelemetry(gridRef.current)
    const started = performance.now()
    const result = await activeAgent.act({
      steps: [{ ref: "GPU Compute Matrix", action: "defragCluster" }],
    })
    const ms = Math.max(0.1, Number((performance.now() - started).toFixed(1)))
    if (result.ok) {
      setLastLog({
        source: "agent",
        reason: "defrag",
        ms,
        message: `1 atomic act() call packed 6 lanes: ${before.fragmentationPercent}% → 0% (${before.bubbles} bubbles reclaimed)`,
      })
    } else {
      setLastLog({
        source: "agent",
        reason: "error",
        ms,
        message: result.error?.message ?? "Agent defrag failed",
      })
    }
    return result
  }, [activeAgent])

  const stopDemo = useCallback(() => {
    clearDemoTimers()
    setPlaying(false)
    setSweeping(false)
    setDemoPhase("idle")
  }, [clearDemoTimers])

  const startDemo = useCallback(() => {
    clearDemoTimers()
    setPlaying(true)
    setDemoPhase("sweep")
    controller.resetCluster()
    setBrush("infer")
    setPlayheadCol(0)
    setSweeping(true)

    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms)
      demoTimeoutsRef.current.push(id)
    }

    schedule(() => {
      setDemoPhase("drag")
      controller.selectRange(1, 3, 1, 3)
    }, 1200)

    schedule(() => {
      controller.selectRange(1, 3, 1, 5)
    }, 1520)

    schedule(() => {
      controller.selectRange(1, 3, 2, 5)
    }, 1840)

    schedule(() => {
      controller.selectRange(1, 3, 2, 6)
    }, 2160)

    schedule(() => {
      controller.selectRange(1, 3, 3, 6)
    }, 2480)

    schedule(() => {
      setDemoPhase("paint")
      controller.setBrush("infer")
      controller.paintRange("infer")
    }, 3400)

    schedule(() => {
      setDemoPhase("defrag")
      void runAgentDefrag()
    }, 5200)

    schedule(() => {
      setPlaying(false)
      setSweeping(false)
      setDemoPhase("idle")
    }, 8500)
  }, [clearDemoTimers, controller, runAgentDefrag])

  const toggleSweep = useCallback(() => {
    setSweeping((prev) => {
      const next = !prev
      if (!next) {
        setPlayheadCol(null)
      } else {
        setPlayheadCol((col) => col ?? 0)
      }
      return next
    })
  }, [])

  const isPacked = telemetry.fragmentationPercent === 0
  const litFragPips = Math.round((telemetry.fragmentationPercent / 100) * 12)
  const litUtilPips = Math.round((telemetry.utilizationPercent / 100) * 12)

  return (
    <section
      className="demo-agent-grid-matrix"
      aria-label="2D GPU Compute Matrix Workspace"
    >
      <div className="gm-shell">
        <header className="gm-topbar">
          <div className="gm-brand">
            <span className="gm-badge">{meta.number}</span>
            <div className="gm-title-group">
              <h2 className="gm-title">Compute Grid Matrix</h2>
              <span className="gm-spec">
                6×12 H100 CLUSTER · 72 SLOTS · 2D RANGE &amp; DEFRAG
              </span>
            </div>
          </div>

          <div className="gm-topbar-right">
            {demoPhase !== "idle" && (
              <span
                className="gm-phase-pill"
                role="status"
                aria-label="Demo choreography stage"
              >
                <span className="gm-phase-dot" aria-hidden="true" />
                {demoPhaseText(demoPhase, telemetry.fragmentationPercent)}
              </span>
            )}

            <div
              className="gm-metric-pill"
              data-tone={isPacked ? "packed" : "fragmented"}
            >
              <span className="gm-metric-k">FRAG</span>
              <span className="gm-metric-v" data-testid="frag-readout">
                {telemetry.fragmentationPercent}%
              </span>
            </div>

            <div className="gm-metric-pill">
              <span className="gm-metric-k">LOAD</span>
              <span className="gm-metric-v">
                {telemetry.occupied}/{telemetry.totalCells}
              </span>
            </div>

            <div className="gm-metric-pill">
              <span className="gm-metric-k">HEAD</span>
              <span className="gm-metric-v">
                {playheadCol === null ? "IDLE" : TIME_SLOTS[playheadCol]}
              </span>
            </div>

            <Button
              className="gm-btn-demo"
              data-playing={playing ? "true" : "false"}
              onClick={playing ? stopDemo : startDemo}
            >
              <span aria-hidden="true">{playing ? "■" : "▶"}</span>
              {playing ? "Stop Demo" : "Play Demo"}
            </Button>
          </div>
        </header>

        <div className="gm-control-bar">
          <div className="gm-control-group">
            <Button
              className="gm-btn-sweep"
              data-active={sweeping ? "true" : "false"}
              onClick={toggleSweep}
            >
              <span aria-hidden="true">{sweeping ? "❚❚" : "▶"}</span>
              {sweeping ? "Pause Sweep" : "Start Sweep"}
            </Button>

            <span className="gm-group-sep" aria-hidden="true" />

            <SegmentedControl
              className="gm-brush-control"
              aria-label="Workload Brush"
              value={brush}
              onValueChange={(next, details) => {
                if (next === "train" || next === "infer" || next === "eval") {
                  syncStateUpdate(details.source, setBrush, next)
                }
              }}
            >
              <SegmentedControlIndicator className="gm-brush-indicator" />
              <SegmentedControlItem className="gm-brush-item" value="train">
                <span
                  className="gm-swatch"
                  data-kind="train"
                  aria-hidden="true"
                />
                TRAIN
              </SegmentedControlItem>
              <SegmentedControlItem className="gm-brush-item" value="infer">
                <span
                  className="gm-swatch"
                  data-kind="infer"
                  aria-hidden="true"
                />
                INFER
              </SegmentedControlItem>
              <SegmentedControlItem className="gm-brush-item" value="eval">
                <span
                  className="gm-swatch"
                  data-kind="eval"
                  aria-hidden="true"
                />
                EVAL
              </SegmentedControlItem>
            </SegmentedControl>

            <span className="gm-group-sep" aria-hidden="true" />

            <Button onClick={() => controller.paintRange(brush)}>
              Paint Block
            </Button>
            <Button onClick={() => controller.clearRange()}>
              Clear Block
            </Button>
            <Button onClick={() => controller.duplicateRange()}>
              Duplicate Selection
            </Button>
          </div>

          <div className="gm-control-group">
            <span
              className="gm-range-chip"
              data-multi={isMultiRange ? "true" : "false"}
              data-testid="range-chip"
            >
              <span>{rangeLabel}</span>
              <span>·</span>
              <span>
                {selectedCellCount} {selectedCellCount === 1 ? "slot" : "slots"}
              </span>
            </span>

            <Button
              className="gm-btn-defrag"
              data-packed={isPacked ? "true" : "false"}
              onClick={() => void runAgentDefrag()}
            >
              Agent: Defrag &amp; Pack Cluster
            </Button>

            <Button onClick={() => controller.resetCluster()}>
              Restore Fragmented
            </Button>
          </div>
        </div>

        <div className="gm-matrix-deck">
          <GridMatrixRoot
            aria-label="GPU Compute Matrix"
            value={grid}
            onValueChange={handleGridChange}
            brush={brush}
            onBrushChange={handleBrushChange}
            onRangeChange={handleRangeChange}
            onActiveChange={setActiveCell}
            playheadCol={playheadCol}
            defragFlash={defragFlash}
            controller={controller}
          >
            <GridMatrixHeaderRow>
              <GridMatrixCornerHeader>
                <span>LANE</span>
                <span>SLOT</span>
              </GridMatrixCornerHeader>
              {TIME_SLOTS.map((slotLabel, col) => (
                <GridMatrixColHeader key={slotLabel} id={slotLabel} col={col}>
                  <span className="gm-slot-led" aria-hidden="true" />
                  <span>{slotLabel}</span>
                </GridMatrixColHeader>
              ))}
            </GridMatrixHeaderRow>

            {GPU_LANES.map((lane, row) => {
              const stat = telemetry.lanes[row]
              return (
                <GridMatrixRow key={lane.id} id={lane.id} rowIndex={row}>
                  <GridMatrixRowHeader id={`rh-${lane.id}`} row={row}>
                    <div className="gm-lane-top">
                      <span className="gm-lane-name">{lane.label}</span>
                      <span className="gm-lane-load">
                        {stat.occupied}/{GRID_COLS}
                      </span>
                    </div>
                    <div className="gm-lane-bottom">
                      <span className="gm-lane-rack">{lane.rack}</span>
                      <span
                        className="gm-lane-state"
                        data-packed={stat.packed ? "true" : "false"}
                      >
                        {stat.packed ? "PACKED" : `${stat.bubbles} GAPS`}
                      </span>
                    </div>
                  </GridMatrixRowHeader>

                  {TIME_SLOTS.map((slotLabel, col) => {
                    const kind = grid[row]?.[col] ?? "empty"
                    const id = cellId(row, col)
                    return (
                      <GridMatrixCell
                        key={`${lane.id}-${slotLabel}`}
                        id={id}
                        row={row}
                        col={col}
                      >
                        <span className="gm-pad-bar" aria-hidden="true" />
                        <span className="gm-pad-code">
                          {WORKLOAD_META[kind].code}
                        </span>
                      </GridMatrixCell>
                    )
                  })}
                </GridMatrixRow>
              )
            })}
          </GridMatrixRoot>
        </div>

        <div className="gm-bottom-deck">
          <div className="gm-card">
            <div className="gm-card-head">
              <h3 className="gm-card-title">
                TSV Range Serialization · cellsToText()
              </h3>
              <span className="gm-card-sub">
                {rangeLabel} ({bounds.bottom - bounds.top + 1}×
                {bounds.right - bounds.left + 1}) · READ-ONLY
              </span>
            </div>
            <pre className="gm-tsv-well" data-testid="tsv-preview">
              <code>{tsvPreview}</code>
            </pre>
            <div className="gm-kbd-strip">
              <span className="gm-kbd-item">
                <kbd>↑↓←→</kbd> Focus
              </span>
              <span className="gm-kbd-item">
                <kbd>Shift+Arrows</kbd> 2D Range
              </span>
              <span className="gm-kbd-item">
                <kbd>Space</kbd>/<kbd>Enter</kbd> Toggle Pad
              </span>
              <span className="gm-kbd-item">
                <kbd>Home</kbd>/<kbd>End</kbd> Row Ends
              </span>
              <span className="gm-kbd-item">
                <kbd>Esc</kbd> Clear Range
              </span>
            </div>
          </div>

          <div className="gm-card">
            <div className="gm-card-head">
              <h3 className="gm-card-title">
                Cluster Telemetry &amp; Agent Bridge
              </h3>
              <span className="gm-card-sub">
                TRAIN {telemetry.counts.train} · INFER {telemetry.counts.infer}{" "}
                · EVAL {telemetry.counts.eval}
              </span>
            </div>

            <div className="gm-telemetry-grid">
              <div className="gm-stat-box">
                <span className="gm-stat-label">Fragmentation</span>
                <span
                  className="gm-stat-val"
                  data-tone={isPacked ? "packed" : "fragmented"}
                >
                  {telemetry.fragmentationPercent}%
                </span>
              </div>
              <div className="gm-stat-box">
                <span className="gm-stat-label">Idle Bubbles</span>
                <span
                  className="gm-stat-val"
                  data-tone={telemetry.bubbles === 0 ? "packed" : "fragmented"}
                >
                  {telemetry.bubbles}
                </span>
              </div>
              <div className="gm-stat-box">
                <span className="gm-stat-label">Utilization</span>
                <span className="gm-stat-val">
                  {telemetry.utilizationPercent}%
                </span>
              </div>
            </div>

            <div className="gm-led-meter-row">
              <span className="gm-stat-label">
                {isPacked ? "PACK DENSITY" : "FRAG INDEX"}
              </span>
              <div className="gm-led-strip" aria-hidden="true">
                {LED_PIPS.map((pip) => {
                  const lit = isPacked
                    ? pip.slot < litUtilPips
                      ? "packed"
                      : undefined
                    : pip.slot < litFragPips
                      ? "fragmented"
                      : undefined
                  return (
                    <span key={pip.id} className="gm-led-pip" data-lit={lit} />
                  )
                })}
              </div>
            </div>

            <div
              className="gm-agent-log"
              data-source={lastLog.source}
              data-testid="agent-log"
            >
              <span>
                {lastLog.message}
                {lastLog.ms !== undefined ? ` (${lastLog.ms}ms)` : ""}
              </span>
              <span className="gm-agent-source">{lastLog.source}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
