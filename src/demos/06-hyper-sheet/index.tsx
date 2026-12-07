import { useMemo, useRef, useState } from "react"
import {
  createController,
  type CellBounds,
  type CellRange,
  type GridCell,
} from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { stageChanges } from "@ui-sdk/react/history"
import { Input } from "@ui-sdk/react/input"
import {
  AI_WHAT_IF_MATRIX,
  INITIAL_MATRIX,
  Q4_HYPER_GROWTH_BLOCK,
  SAMPLE_TSV_PATCH,
  SHEET_COLS,
  SHEET_ROWS,
  cloneMatrix,
  computeRangeStats,
  coordToCellRef,
  diffMatrices,
  evaluateMatrix,
  sparklineGeometry,
} from "./formula"
import { cellId, type HyperSheetController } from "./hyper-sheet"
import {
  HyperSheetCell,
  HyperSheetColHeader,
  HyperSheetCornerHeader,
  HyperSheetHeaderRow,
  HyperSheetInput,
  HyperSheetRoot,
  HyperSheetRow,
  HyperSheetRowHeader,
} from "./hyper-sheet-parts"
import "./styles.css"

export const meta = {
  id: "06-hyper-sheet",
  number: "06",
  title: "Swiss Formula Matrix & Cell Range",
  subtitle:
    "Monochrome 2D formula ledger with block cell-range selection, TSV clipboard copy/paste, inline cell edit, and staged AI what-if projections.",
  inspiredBy: "Swiss Typography · Linear · Financial Monographs",
  uiSdkBehaviors: [
    "createGridFocus",
    "createCellRange",
    "cellsToText",
    "createInlineEdit",
    "stageChanges",
  ],
  agentHighlight:
    "Mutate a 10-cell forecast block in 1 agent.act() call and preview full AI projections on the live grid via stageChanges before accepting or reverting.",
}

type StagedHandle = Awaited<ReturnType<typeof stageChanges>>

type LastRunTelemetry = {
  calls: number
  ms: number
  source: string
  ok: boolean
  summary: string
  result: unknown
}

function rangeToBounds(
  range: CellRange | null,
  active: GridCell | null
): CellBounds | null {
  if (range) {
    return {
      top: Math.min(range.anchor.row, range.end.row),
      left: Math.min(range.anchor.col, range.end.col),
      bottom: Math.max(range.anchor.row, range.end.row),
      right: Math.max(range.anchor.col, range.end.col),
    }
  }
  if (active) {
    return {
      top: active.row,
      left: active.col,
      bottom: active.row,
      right: active.col,
    }
  }
  return null
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [controller] = useState(() => createController<HyperSheetController>())

  const [matrix, setMatrix] = useState<string[][]>(() =>
    cloneMatrix(INITIAL_MATRIX)
  )
  const [active, setActive] = useState<GridCell | null>({ row: 0, col: 0 })
  const matrixRef = useRef(matrix)
  const activeRef = useRef(active)
  matrixRef.current = matrix
  activeRef.current = active
  const [range, setRange] = useState<CellRange | null>(null)
  const [formulaDraft, setFormulaDraft] = useState<string>(INITIAL_MATRIX[0][0])
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  const [lastEvent, setLastEvent] = useState<{ source: string; reason: string }>({
    source: "initial",
    reason: "ready",
  })
  const [clipboardNotice, setClipboardNotice] = useState<string>("")
  const [lastRun, setLastRun] = useState<LastRunTelemetry | null>(null)
  const [stagedPreview, setStagedPreview] = useState<{
    handle: StagedHandle
    baseline: string[][]
  } | null>(null)
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [snapshotJson, setSnapshotJson] = useState<string>("")

  const evaluated = useMemo(() => evaluateMatrix(matrix), [matrix])
  const baselineEvaluated = useMemo(
    () => (stagedPreview ? evaluateMatrix(stagedPreview.baseline) : null),
    [stagedPreview]
  )
  const stagedDiff = useMemo(
    () => (stagedPreview ? diffMatrices(stagedPreview.baseline, matrix) : null),
    [stagedPreview, matrix]
  )

  const bounds = useMemo(() => rangeToBounds(range, active), [range, active])
  const stats = useMemo(
    () => computeRangeStats(evaluated, bounds),
    [evaluated, bounds]
  )

  const activeCell = active ?? { row: 0, col: 0 }
  const activeCoordLabel = coordToCellRef(activeCell.row, activeCell.col)
  const activeEval = evaluated[activeCell.row]?.[activeCell.col]

  const colMax = useMemo(() => {
    return SHEET_COLS.map((col, c) => {
      if (col.kind === "delta") return 100
      let max = 1
      for (let r = 0; r < SHEET_ROWS.length - 1; r++) {
        const val = evaluated[r]?.[c]?.value ?? 0
        if (Math.abs(val) > max) max = Math.abs(val)
      }
      return max
    })
  }, [evaluated])

  const syncUndoState = () => {
    setCanUndo(Boolean(controller.canUndo()))
    setCanRedo(Boolean(controller.canRedo()))
  }

  const refreshSnapshot = () => {
    setSnapshotJson(JSON.stringify(agent.snapshot(), null, 2))
  }

  const handleValueChange = (
    next: string[][],
    details: { source: string; reason: string }
  ) => {
    matrixRef.current = next
    setMatrix(next)
    setLastEvent({ source: details.source, reason: details.reason })
    const cur = activeRef.current ?? { row: 0, col: 0 }
    setFormulaDraft(next[cur.row]?.[cur.col] ?? "")
    setCanUndo(Boolean(controller.canUndo()))
    setCanRedo(Boolean(controller.canRedo()))
  }

  const handleActiveChange = (cell: GridCell | null) => {
    activeRef.current = cell
    setActive(cell)
    if (cell) {
      setFormulaDraft(matrixRef.current[cell.row]?.[cell.col] ?? "")
    }
  }

  const commitFormulaBar = () => {
    controller.setCell(activeCell.row, activeCell.col, formulaDraft)
    syncUndoState()
  }

  const handleCopyTsv = async () => {
    const tsv = controller.copyText()
    if (!tsv) return
    try {
      await navigator.clipboard?.writeText(tsv)
    } catch {
      // Clipboard API may be unavailable in non-secure contexts.
    }
    const rows = tsv.split("\n").length
    setClipboardNotice(
      `Copied ${rows} row${rows === 1 ? "" : "s"} TSV (${tsv.length} chars)`
    )
  }

  const handlePasteSample = () => {
    controller.pasteText(SAMPLE_TSV_PATCH)
    syncUndoState()
    setClipboardNotice(`Pasted 2×2 TSV block at ${activeCoordLabel}`)
  }

  const handleRestoreBaseline = () => {
    setStagedPreview(null)
    controller.setValue(cloneMatrix(INITIAL_MATRIX))
    syncUndoState()
    setClipboardNotice("Restored baseline ledger")
  }

  const runHyperGrowthMacro = async () => {
    const started = performance.now()
    const result = await agent.act({
      steps: [
        {
          ref: "Hyper-Sheet Matrix",
          action: "setRange",
          args: [0, 2, Q4_HYPER_GROWTH_BLOCK],
        },
      ],
    })
    const ms = Math.max(0.1, Number((performance.now() - started).toFixed(1)))
    syncUndoState()
    setLastRun({
      calls: 1,
      ms,
      source: "agent",
      ok: result.ok,
      summary: result.ok
        ? "Updated 10 cells (C1:D5) & recalculated 22 formula cells in 1 act() call."
        : result.error?.message ?? "Macro failed",
      result,
    })
    refreshSnapshot()
  }

  const runAgentUndoMacro = async () => {
    const started = performance.now()
    const result = await agent.act({
      steps: [{ ref: "Hyper-Sheet Matrix", action: "undo" }],
    })
    const ms = Math.max(0.1, Number((performance.now() - started).toFixed(1)))
    syncUndoState()
    setLastRun({
      calls: 1,
      ms,
      source: "agent",
      ok: result.ok,
      summary: result.ok
        ? "Reverted sheet matrix via agent undo action."
        : result.error?.message ?? "Undo failed",
      result,
    })
    refreshSnapshot()
  }

  const previewAiWhatIf = async () => {
    if (stagedPreview) return
    const baseline = cloneMatrix(matrixRef.current)
    const started = performance.now()
    const handle = await stageChanges(agent, [
      { ref: "Hyper-Sheet Matrix", value: cloneMatrix(AI_WHAT_IF_MATRIX) },
    ])
    const ms = Math.max(0.1, Number((performance.now() - started).toFixed(1)))
    syncUndoState()
    if (handle.applied.length > 0) {
      setStagedPreview({ handle, baseline })
      setLastRun({
        calls: 1,
        ms,
        source: "agent",
        ok: true,
        summary: `Staged AI 2027 forecast via stageChanges (${handle.applied.length} control staged).`,
        result: { applied: handle.applied.length },
      })
    }
    refreshSnapshot()
  }

  const acceptStagedForecast = () => {
    setStagedPreview(null)
    setClipboardNotice("Accepted AI 2027 forecast")
    refreshSnapshot()
  }

  const revertStagedForecast = async () => {
    if (!stagedPreview) return
    const failed = await stagedPreview.handle.revert()
    setStagedPreview(null)
    syncUndoState()
    setClipboardNotice(
      failed.length === 0
        ? "Reverted AI preview to original matrix"
        : `Revert had ${failed.length} unresolved entry`
    )
    refreshSnapshot()
  }

  const fleetDelta =
    stagedPreview && baselineEvaluated
      ? (evaluated[5]?.[4]?.value ?? 0) -
        (baselineEvaluated[5]?.[4]?.value ?? 0)
      : 0

  return (
    <div className="demo-hyper-sheet">
      <header className="hs-masthead">
        <div className="hs-masthead-left">
          <span className="hs-masthead-num">{meta.number}</span>
          <h2 className="hs-heading">Financial Monograph</h2>
          <span className="hs-masthead-spec">
            6 × 7 COMPUTE LEDGER · $M USD
          </span>
        </div>

        <div className="hs-toolbar-actions">
          <Button
            className="hs-tool-btn"
            aria-label="Undo change"
            disabled={!canUndo}
            focusableWhenDisabled
            onClick={() => {
              controller.undo()
              syncUndoState()
            }}
          >
            Undo
          </Button>
          <Button
            className="hs-tool-btn"
            aria-label="Redo change"
            disabled={!canRedo}
            focusableWhenDisabled
            onClick={() => {
              controller.redo()
              syncUndoState()
            }}
          >
            Redo
          </Button>
          <span className="hs-tool-sep" aria-hidden="true" />
          <Button className="hs-tool-btn" onClick={handleCopyTsv}>
            Copy TSV
          </Button>
          <Button className="hs-tool-btn" onClick={handlePasteSample}>
            Paste TSV
          </Button>
          <Button
            className="hs-tool-btn"
            aria-label="Restore baseline"
            onClick={handleRestoreBaseline}
          >
            Restore
          </Button>
        </div>
      </header>

      <div className="hs-command-bar">
        <div className="hs-formula-group">
          <span className="hs-coord-badge" aria-label="Active cell coordinate">
            {activeCoordLabel}
          </span>
          <span className="hs-fx-glyph" aria-hidden="true">
            fx
          </span>
          <Input
            className="hs-formula-input"
            aria-label="Formula bar expression"
            value={formulaDraft}
            onValueChange={(val) => setFormulaDraft(val)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault()
                commitFormulaBar()
              }
            }}
          />
          <span className="hs-formula-preview">
            <span className="hs-eq-glyph">=</span>
            <strong>{activeEval?.text ?? "—"}</strong>
          </span>
          <Button
            className="hs-tool-btn"
            aria-label="Commit expression"
            onClick={commitFormulaBar}
          >
            Commit
          </Button>
        </div>

        <span className="hs-bar-divider" aria-hidden="true" />

        <div
          className="hs-agent-strip"
          data-agent-hidden=""
          aria-label="Agent What-If Controls"
        >
          <Button
            className="hs-btn-primary"
            aria-label="Agent: Run Q4 Hyper-Growth Scenario"
            onClick={runHyperGrowthMacro}
          >
            Q4 Hyper-Growth
          </Button>
          <Button
            className="hs-btn-stage"
            aria-label="Preview AI 2027 Forecast"
            disabled={stagedPreview !== null}
            focusableWhenDisabled
            onClick={previewAiWhatIf}
          >
            AI 2027 Forecast
          </Button>
          <Button
            className="hs-tool-btn"
            aria-label="Agent: Undo Last Macro"
            onClick={runAgentUndoMacro}
          >
            Undo Last Macro
          </Button>
          <Button
            className="hs-tool-btn"
            aria-expanded={inspectorOpen}
            onClick={() => {
              setInspectorOpen((prev) => {
                const next = !prev
                if (next) refreshSnapshot()
                return next
              })
            }}
          >
            {lastRun ? `${lastRun.calls} call · ${lastRun.ms}ms` : "Inspector"}
          </Button>
        </div>
      </div>

      {stagedPreview && (
        <div className="hs-staged-banner" role="status" aria-live="polite">
          <div className="hs-staged-copy">
            <span className="hs-staged-pill">AI WHAT-IF STAGED</span>
            <span>
              {stagedDiff?.changed ?? 0} input cells staged via{" "}
              <code>stageChanges</code> · Fleet Total{" "}
              <strong data-delta={fleetDelta >= 0 ? "pos" : "neg"}>
                {fleetDelta >= 0 ? "+" : ""}${fleetDelta.toFixed(1)}M
              </strong>
            </span>
          </div>
          <div className="hs-staged-actions" data-agent-hidden="">
            <Button className="hs-btn-accept" onClick={acceptStagedForecast}>
              Accept AI Forecast
            </Button>
            <Button className="hs-btn-revert" onClick={revertStagedForecast}>
              Revert to Original
            </Button>
          </div>
        </div>
      )}

      <div className="hs-grid-scroll">
        <HyperSheetRoot
          aria-label="Hyper-Sheet Matrix"
          value={matrix}
          onValueChange={handleValueChange}
          onRangeChange={(nextRange) => setRange(nextRange)}
          onActiveChange={handleActiveChange}
          onHistoryChange={(status) => {
            setCanUndo(status.canUndo)
            setCanRedo(status.canRedo)
          }}
          controller={controller}
        >
          <HyperSheetHeaderRow>
            <HyperSheetCornerHeader className="hs-corner-cell">
              <span>CLUSTER / SERIES</span>
              <span>Q1–Q4</span>
            </HyperSheetCornerHeader>
            {SHEET_COLS.map((col, colIndex) => (
              <HyperSheetColHeader key={col.id} id={col.id} col={colIndex}>
                <span className="hs-col-letter">{col.letter}</span>
                <span className="hs-col-label">
                  {col.label} <span className="hs-col-unit">{col.unit}</span>
                </span>
              </HyperSheetColHeader>
            ))}
          </HyperSheetHeaderRow>

          {SHEET_ROWS.map((rowMeta, rowIndex) => {
            const quarterNums = [0, 1, 2, 3].map(
              (c) => evaluated[rowIndex]?.[c]?.value ?? 0
            )
            const spark = sparklineGeometry(quarterNums)
            return (
              <HyperSheetRow
                key={rowMeta.id}
                id={rowMeta.id}
                rowIndex={rowIndex}
                data-row-kind={rowMeta.kind}
              >
                <HyperSheetRowHeader id={rowMeta.id} row={rowIndex}>
                  <div className="hs-row-meta">
                    <span className="hs-row-code">
                      <span className="hs-row-num">
                        {String(rowIndex + 1).padStart(2, "0")}
                      </span>
                      <span>{rowMeta.code}</span>
                    </span>
                    <span className="hs-row-sub">
                      {rowMeta.label} · {rowMeta.tier}
                    </span>
                  </div>
                  <svg
                    className="hs-sparkline"
                    viewBox="0 0 76 20"
                    aria-hidden="true"
                  >
                    <polygon className="hs-spark-area" points={spark.area} />
                    <polyline className="hs-spark-line" points={spark.line} />
                    <circle
                      className="hs-spark-dot"
                      cx={spark.lastX}
                      cy={spark.lastY}
                      r="1.9"
                    />
                  </svg>
                </HyperSheetRowHeader>

                {SHEET_COLS.map((colMeta, colIndex) => {
                  const id = cellId(rowIndex, colIndex)
                  const cellData = evaluated[rowIndex]?.[colIndex]
                  const isStagedChanged = stagedDiff?.cells.has(id)
                  const numericVal = cellData?.value ?? 0
                  const maxForCol =
                    rowMeta.kind === "total" && colMeta.kind !== "delta"
                      ? Math.max(Math.abs(numericVal), 1)
                      : colMax[colIndex]
                  const barWidth =
                    cellData?.value !== null && cellData?.kind !== "error"
                      ? Math.max(
                          4,
                          Math.min(
                            100,
                            Math.round((Math.abs(numericVal) / maxForCol) * 100)
                          )
                        )
                      : 0
                  const deltaDir =
                    colMeta.kind === "delta" && cellData?.value !== null
                      ? numericVal > 0
                        ? "pos"
                        : numericVal < 0
                          ? "neg"
                          : "flat"
                      : undefined

                  return (
                    <HyperSheetCell
                      key={id}
                      id={id}
                      row={rowIndex}
                      col={colIndex}
                      data-staged={isStagedChanged ? "changed" : undefined}
                      aria-label={`${rowMeta.code} ${colMeta.label} ${coordToCellRef(rowIndex, colIndex)}`}
                    >
                      {(cellState) =>
                        cellState.editing ? (
                          <HyperSheetInput id={id} />
                        ) : (
                          <>
                            <span className="hs-cell-head">
                              {cellData?.isFormula && (
                                <span className="hs-cell-fx" aria-hidden="true">
                                  fx
                                </span>
                              )}
                              <span
                                className="hs-cell-val"
                                data-kind={cellData?.kind}
                                data-col-kind={colMeta.kind}
                                data-delta={deltaDir}
                              >
                                {cellData?.text ?? "—"}
                              </span>
                            </span>
                            {barWidth > 0 && (
                              <svg
                                className="hs-microbar"
                                viewBox="0 0 100 2"
                                preserveAspectRatio="none"
                                aria-hidden="true"
                              >
                                <rect
                                  className="hs-microbar-track"
                                  x="0"
                                  y="0"
                                  width="100"
                                  height="2"
                                />
                                <rect
                                  className="hs-microbar-fill"
                                  data-col-kind={colMeta.kind}
                                  data-delta={deltaDir}
                                  x="0"
                                  y="0"
                                  width={barWidth}
                                  height="2"
                                />
                              </svg>
                            )}
                          </>
                        )
                      }
                    </HyperSheetCell>
                  )
                })}
              </HyperSheetRow>
            )
          })}
        </HyperSheetRoot>
      </div>

      <footer className="hs-summary-footer" aria-label="Selection summary">
        <div className="hs-stats-row">
          <span className="hs-stat">
            RANGE <strong data-highlight="range">{stats.refLabel}</strong>
          </span>
          <span className="hs-stat">
            CELLS <strong>{stats.count}</strong>
          </span>
          <span className="hs-stat">
            SUM{" "}
            <strong>
              {stats.numericCount > 0 ? stats.sum.toFixed(1) : "—"}
            </strong>
          </span>
          <span className="hs-stat">
            AVG{" "}
            <strong>
              {stats.numericCount > 0 ? stats.avg.toFixed(1) : "—"}
            </strong>
          </span>
          <span className="hs-stat">
            MIN{" "}
            <strong>
              {stats.numericCount > 0 ? stats.min.toFixed(1) : "—"}
            </strong>
          </span>
          <span className="hs-stat">
            MAX{" "}
            <strong>
              {stats.numericCount > 0 ? stats.max.toFixed(1) : "—"}
            </strong>
          </span>
        </div>

        <div className="hs-status-group">
          {clipboardNotice && (
            <span className="hs-meta-chip">{clipboardNotice}</span>
          )}
          <span className="hs-meta-chip" data-source={lastEvent.source}>
            source: {lastEvent.source}
          </span>
          <span className="hs-meta-chip">reason: {lastEvent.reason}</span>
        </div>
      </footer>

      <p className="hs-kbd-hint">
        Arrows move · Shift+Arrows or drag select range · Shift+Space row ·
        Ctrl+Space col · ⌘/Ctrl+C/V TSV · Enter/F2/type edit · ⌘/Ctrl+Z undo
      </p>

      {inspectorOpen && (
        <section
          className="hs-inspector-drawer"
          data-agent-hidden=""
          aria-label="Agent Bridge Telemetry Inspector"
        >
          <div className="hs-bench-grid">
            <div className="hs-bench-card" data-lane="uisdk">
              <span className="hs-bench-label">ui-sdk Agent Bridge (Live)</span>
              <div className="hs-bench-metrics">
                <span>Calls: {lastRun ? lastRun.calls : 1}</span>
                <span>Latency: {lastRun ? `${lastRun.ms}ms` : "< 5ms"}</span>
                <span>Source: {lastRun ? lastRun.source : "agent"}</span>
              </div>
              <p className="hs-bench-note">
                {lastRun
                  ? lastRun.summary
                  : "Calls setRange(0, 2, block) directly on Hyper-Sheet Matrix — zero coordinate drift, instant formula recalc."}
              </p>
            </div>

            <div className="hs-bench-card" data-lane="browser-use">
              <span className="hs-bench-label">
                Traditional Browser-Use (Estimated)
              </span>
              <div className="hs-bench-metrics">
                <span>Calls: ~22</span>
                <span>Latency: ~19.4s</span>
                <span>Tokens: ~284k</span>
              </div>
              <p className="hs-bench-note">
                Screenshots grid and clicks, double-clicks, selects, types, and
                submits across 10 cells sequentially.
              </p>
            </div>
          </div>

          <pre className="hs-snapshot-pre">
            {snapshotJson || JSON.stringify(agent.snapshot(), null, 2)}
            {lastRun
              ? `\n\n// Last ActResult\n${JSON.stringify(lastRun.result, null, 2)}`
              : ""}
          </pre>
        </section>
      )}
    </div>
  )
}
