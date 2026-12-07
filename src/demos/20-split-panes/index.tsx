"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { useCallback, useId, useMemo, useState, type JSX } from "react"
import {
  DROP_ZONE_LABELS,
  INITIAL_LAYOUT,
  PRESET_LABELS,
  TAB_BY_ID,
  collectGroups,
  collectSplits,
  computeBlueprintRects,
  countPanes,
  detectPreset,
  maxSplitDepth,
  type LayoutNode,
  type PresetId,
} from "./layout-tree"
import {
  SplitWorkbench,
  SplitWorkbenchDropzone,
  SplitWorkbenchGhost,
  SplitWorkbenchGutter,
  SplitWorkbenchPane,
  SplitWorkbenchPanel,
  SplitWorkbenchSplit,
  SplitWorkbenchTab,
  SplitWorkbenchTablist,
} from "./parts"
import {
  createSplitWorkbenchController,
  type DragState,
  type SplitWorkbenchChangeDetails,
} from "./split-workbench"
import "./styles.css"

export const meta = {
  id: "20-split-panes",
  number: "X3",
  title: "IDE · Magnetic Split Panes",
  subtitle:
    "Recursive binary split-pane IDE engine with detachable pointer-drag tabs, frosted quadrant magnetic drop zones, drift-free split gutters, and single-call agent layout orchestration.",
  inspiredBy: "Zed · VS Code · Arc Splits",
  uiSdkBehaviors: [
    "definePrimitive",
    "createRovingFocus",
    "createUndoStack",
    "createFocusRecovery",
    "createAgent",
  ],
  agentHighlight:
    "One agent.act() call rearranges the IDE into a 3-pane Code + Preview + Terminal debug workspace via dockTab, setSplitRatio, and applyPreset — cleanly reversible with Undo.",
}

type TraceEntry = {
  readonly seq: number
  readonly source: string
  readonly summary: string
  readonly topology: string
}

const CODE_LINES: readonly {
  readonly num: number
  readonly current?: boolean
  readonly parts: readonly [string, "kw" | "id" | "str" | "cmt" | "plain"][]
}[] = [
  {
    num: 1,
    parts: [
      ["// Pure recursive binary layout tree — zero dead panes", "cmt"],
    ],
  },
  {
    num: 2,
    parts: [
      ["import", "kw"],
      [" { ", "plain"],
      ["dockTab", "id"],
      [", ", "plain"],
      ["clampRatio", "id"],
      [" } ", "plain"],
      ["from", "kw"],
      [' "./layout-tree"', "str"],
    ],
  },
  { num: 3, parts: [] },
  {
    num: 4,
    parts: [
      ["export function ", "kw"],
      ["arrangeWorkbench", "id"],
      ["(tree: ", "plain"],
      ["LayoutNode", "id"],
      [") {", "plain"],
    ],
  },
  {
    num: 5,
    parts: [
      ["  const ", "kw"],
      ["withPreview", "id"],
      [" = ", "plain"],
      ["dockTab", "id"],
      ["(tree, ", "plain"],
      ['"preview"', "str"],
      [", ", "plain"],
      ['"pane-editor"', "str"],
      [", ", "plain"],
      ['"right"', "str"],
      [")", "plain"],
    ],
  },
  {
    num: 6,
    parts: [
      ["  const ", "kw"],
      ["withTerm", "id"],
      [" = ", "plain"],
      ["dockTab", "id"],
      ["(withPreview, ", "plain"],
      ['"terminal"', "str"],
      [", ", "plain"],
      ['"pane-1"', "str"],
      [", ", "plain"],
      ['"bottom"', "str"],
      [")", "plain"],
    ],
  },
  {
    num: 7,
    current: true,
    parts: [
      ["  return ", "kw"],
      ["setSplitRatio", "id"],
      ["(withTerm, ", "plain"],
      ['"split-main"', "str"],
      [", ", "plain"],
      ["clampRatio", "id"],
      ["(0.54))", "plain"],
    ],
  },
  { num: 8, parts: [["}", "plain"]] },
  { num: 9, parts: [] },
  {
    num: 10,
    parts: [
      ["// Drop-zone hit-test: 28% edges split, center merges group", "cmt"],
    ],
  },
  {
    num: 11,
    parts: [
      ["const ", "kw"],
      ["zone", "id"],
      [" = ", "plain"],
      ["hitTestDropZone", "id"],
      ["(event.clientX, event.clientY, rect)", "plain"],
    ],
  },
  {
    num: 12,
    parts: [
      ["if ", "kw"],
      ["(zone && ", "plain"],
      ["canDockTab", "id"],
      ["(layout, tabId, paneId, zone)) {", "plain"],
    ],
  },
  {
    num: 13,
    parts: [
      ["  workbench.", "plain"],
      ["dockTab", "id"],
      ["(tabId, paneId, zone)", "plain"],
    ],
  },
  { num: 14, parts: [["}", "plain"]] },
]

function formatTraceSummary(details: SplitWorkbenchChangeDetails): string {
  if (details.reason === "undo") return "undoLayout()"
  if (details.reason === "redo") return "redoLayout()"
  if (details.preset) return `applyPreset("${details.preset}")`
  if (details.zone && details.tabId && details.paneId) {
    return `dockTab("${details.tabId}", "${details.paneId}", "${details.zone}")`
  }
  if (details.splitId && details.ratio !== undefined) {
    return `setSplitRatio("${details.splitId}", ${Math.round(details.ratio * 100)}%)`
  }
  if (details.tabId) {
    return `focusTab("${details.tabId}")`
  }
  return `layout(${details.reason})`
}

function normalizeSourceTag(source?: string): string {
  if (source === "agent") return "agent"
  if (source === "keyboard") return "key"
  if (source === "mouse" || source === "touch" || source === "pen") return "human"
  return "sys"
}

function CodePaneContent(): JSX.Element {
  return (
    <div className="sp-code-view">
      <div className="sp-code-lines">
        {CODE_LINES.map((line) => (
          <div
            key={line.num}
            className="sp-code-row"
            data-current={line.current ? "" : undefined}
          >
            <span className="sp-line-num">
              {String(line.num).padStart(2, "0")}
            </span>
            <code>
              {line.parts.map(([text, kind], idx) =>
                kind === "plain" ? (
                  <span key={idx}>{text}</span>
                ) : (
                  <span key={idx} className={`sp-tok-${kind}`}>
                    {text}
                  </span>
                )
              )}
            </code>
          </div>
        ))}
      </div>
      <div className="sp-pane-footer">
        <span>TypeScript JSX · UTF-8</span>
        <span>Ln 07, Col 42 · LF</span>
      </div>
    </div>
  )
}

function TerminalPaneContent({
  traces,
}: {
  traces: readonly TraceEntry[]
}): JSX.Element {
  const recent = traces.slice(0, 5).reverse()
  return (
    <div className="sp-terminal">
      <div className="sp-term-scroll">
        <div className="sp-term-line" data-tone="muted">
          <span className="sp-term-prefix">$</span>
          <span>pnpm vitest run src/demos/20-split-panes/</span>
        </div>
        <div className="sp-term-line" data-tone="strong">
          <span className="sp-term-prefix">✓</span>
          <span>layout-tree · magnetic drag · gutter resize · agent.act</span>
        </div>
        <div className="sp-term-line" data-tone="muted">
          <span className="sp-term-prefix">·</span>
          <span>vite v6.2.0 workbench ready in 84ms</span>
        </div>
        {recent.map((entry) => (
          <div key={entry.seq} className="sp-term-line">
            <span className="sp-term-prefix">
              [{entry.source.toUpperCase()}]
            </span>
            <span>
              {entry.summary} → {entry.topology}
            </span>
          </div>
        ))}
        <div className="sp-term-prompt">
          <span className="sp-term-prefix">~/neon-ui main ❯</span>
          <span className="sp-cursor" aria-hidden="true" />
        </div>
      </div>
      <div className="sp-pane-footer">
        <span>zsh · 120×34</span>
        <span>0 errors</span>
      </div>
    </div>
  )
}

function fitBlueprintLabel(title: string, rectWidth: number): string {
  const maxChars = Math.max(2, Math.floor((rectWidth - 14) / 5.4))
  if (title.length <= maxChars) return title
  return `${title.slice(0, Math.max(1, maxChars - 1))}…`
}

function PreviewPaneContent({
  layout,
  activePaneId,
}: {
  layout: LayoutNode
  activePaneId: string
}): JSX.Element {
  const clipPrefix = useId()
  const rects = useMemo(() => computeBlueprintRects(layout), [layout])
  const splits = useMemo(() => collectSplits(layout), [layout])
  const preset = detectPreset(layout)
  const ratioSummary =
    splits.length > 0
      ? splits.map((s) => `${Math.round(s.ratio * 100)}%`).join(" · ")
      : "100%"

  return (
    <div className="sp-preview">
      <div className="sp-preview-stage">
        <svg
          className="sp-blueprint-svg"
          viewBox="0 0 240 132"
          role="img"
          aria-label="Live split topology blueprint"
        >
          <defs>
            {rects.map((rect) => (
              <clipPath key={rect.id} id={`${clipPrefix}-${rect.id}`}>
                <rect
                  x={rect.x + 2}
                  y={rect.y + 2}
                  width={Math.max(4, rect.width - 5)}
                  height={Math.max(4, rect.height - 4)}
                  rx={2}
                />
              </clipPath>
            ))}
          </defs>
          {rects.map((rect) => (
            <g key={rect.id}>
              <rect
                className="sp-bp-pane"
                x={rect.x}
                y={rect.y}
                width={rect.width}
                height={rect.height}
                rx={3}
                data-active={rect.id === activePaneId ? "" : undefined}
              />
              <g clipPath={`url(#${clipPrefix}-${rect.id})`}>
                {rect.width >= 36 && rect.height >= 26 && (
                  <text
                    className="sp-bp-label"
                    x={rect.x + 6}
                    y={rect.y + 15}
                  >
                    {fitBlueprintLabel(TAB_BY_ID[rect.activeTab].title, rect.width)}
                  </text>
                )}
                {rect.width >= 48 && rect.height >= 40 && (
                  <text
                    className="sp-bp-sub"
                    x={rect.x + 6}
                    y={rect.y + 27}
                  >
                    {rect.tabCount} {rect.tabCount === 1 ? "tab" : "tabs"}
                  </text>
                )}
              </g>
            </g>
          ))}
        </svg>
        <span className="sp-preview-caption">
          Live Binary Tree · Split Ratios {ratioSummary}
        </span>
      </div>

      <div className="sp-kpi-grid">
        <div className="sp-kpi-card">
          <span className="sp-kpi-label">Panes</span>
          <span className="sp-kpi-value">{rects.length}</span>
        </div>
        <div className="sp-kpi-card">
          <span className="sp-kpi-label">Depth</span>
          <span className="sp-kpi-value">{maxSplitDepth(layout)}</span>
        </div>
        <div className="sp-kpi-card">
          <span className="sp-kpi-label">Layout</span>
          <span className="sp-kpi-value">
            {preset === "custom" ? "Custom" : PRESET_LABELS[preset]}
          </span>
        </div>
      </div>
    </div>
  )
}

function TracePaneContent({
  traces,
}: {
  traces: readonly TraceEntry[]
}): JSX.Element {
  return (
    <div className="sp-trace">
      <div className="sp-trace-list">
        {traces.map((entry) => (
          <div key={entry.seq} className="sp-trace-row">
            <span className="sp-trace-seq">
              #{String(entry.seq).padStart(2, "0")}
            </span>
            <span className="sp-trace-src" data-source={entry.source}>
              {entry.source}
            </span>
            <span className="sp-trace-action">{entry.summary}</span>
            <span className="sp-trace-meta">{entry.topology}</span>
          </div>
        ))}
      </div>
      <div className="sp-pane-footer">
        <span>actions: dockTab · setSplitRatio · applyPreset · focusTab · undoLayout</span>
      </div>
    </div>
  )
}

type LayoutBranchProps = {
  node: LayoutNode
  fullLayout: LayoutNode
  activePaneId: string
  drag: DragState | null
  traces: readonly TraceEntry[]
}

function LayoutBranch({
  node,
  fullLayout,
  activePaneId,
  drag,
  traces,
}: LayoutBranchProps): JSX.Element {
  if (node.type === "split") {
    return (
      <SplitWorkbenchSplit
        key={node.id}
        value={node.id}
        direction={node.direction}
        ratio={node.ratio}
        className="sp-split"
      >
        <div className="sp-split-first">
          <LayoutBranch
            node={node.first}
            fullLayout={fullLayout}
            activePaneId={activePaneId}
            drag={drag}
            traces={traces}
          />
        </div>
        <SplitWorkbenchGutter
          value={`gutter-${node.id}`}
          splitId={node.id}
          direction={node.direction}
          ratio={node.ratio}
          className="sp-gutter"
          aria-label={
            node.direction === "horizontal"
              ? `Resize horizontal split ${node.id}`
              : `Resize vertical split ${node.id}`
          }
        >
          <span className="sp-gutter-grip" aria-hidden="true" />
        </SplitWorkbenchGutter>
        <div className="sp-split-second">
          <LayoutBranch
            node={node.second}
            fullLayout={fullLayout}
            activePaneId={activePaneId}
            drag={drag}
            traces={traces}
          />
        </div>
      </SplitWorkbenchSplit>
    )
  }

  const activeSpec = TAB_BY_ID[node.activeTab]
  const dropLabel =
    drag?.active && drag.validDrop && drag.targetPaneId === node.id && drag.dropZone
      ? DROP_ZONE_LABELS[drag.dropZone]
      : ""

  return (
    <SplitWorkbenchPane
      key={node.id}
      value={node.id}
      className="sp-pane"
      aria-label={`Pane ${node.id}`}
    >
      <div className="sp-tabbar">
        <SplitWorkbenchTablist
          value={`tablist-${node.id}`}
          paneId={node.id}
          className="sp-tablist"
          aria-label={`Tabs in ${node.id}`}
        >
          {node.tabs.map((tabId) => {
            const spec = TAB_BY_ID[tabId]
            return (
              <SplitWorkbenchTab
                key={tabId}
                value={tabId}
                paneId={node.id}
                label={spec.title}
                className="sp-tab"
              >
                <span className="sp-tab-glyph" aria-hidden="true">
                  {spec.glyph}
                </span>
                <span className="sp-tab-title">{spec.title}</span>
              </SplitWorkbenchTab>
            )
          })}
        </SplitWorkbenchTablist>
        <span className="sp-pane-meta" aria-hidden="true">
          {activeSpec.path}
        </span>
      </div>

      <SplitWorkbenchPanel
        value={`panel-${node.id}`}
        paneId={node.id}
        className="sp-panel"
      >
        {node.activeTab === "app" && <CodePaneContent />}
        {node.activeTab === "terminal" && (
          <TerminalPaneContent traces={traces} />
        )}
        {node.activeTab === "preview" && (
          <PreviewPaneContent
            layout={fullLayout}
            activePaneId={activePaneId}
          />
        )}
        {node.activeTab === "trace" && <TracePaneContent traces={traces} />}
      </SplitWorkbenchPanel>

      <SplitWorkbenchDropzone
        value={`drop-${node.id}`}
        paneId={node.id}
        className="sp-dropzone"
      >
        <span className="sp-dropzone-label">{dropLabel}</span>
      </SplitWorkbenchDropzone>
    </SplitWorkbenchPane>
  )
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
} = {}): JSX.Element {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [controller] = useState(() => createSplitWorkbenchController())
  const [layout, setLayout] = useState<LayoutNode>(INITIAL_LAYOUT)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [canUndo, setCanUndo] = useState(false)
  const [traces, setTraces] = useState<TraceEntry[]>([
    {
      seq: 1,
      source: "sys",
      summary: 'applyPreset("two-col")',
      topology: "2 panes · 1 split",
    },
  ])

  const activePreset = detectPreset(layout)
  const paneCount = countPanes(layout)
  const splitCount = collectSplits(layout).length
  const firstPaneId = collectGroups(layout)[0]?.id ?? "pane-editor"
  const [activePaneId, setActivePaneId] = useState<string>(firstPaneId)

  const handleLayoutChange = useCallback(
    (next: LayoutNode, details: SplitWorkbenchChangeDetails) => {
      setLayout(next)
      if (details.paneId) {
        setActivePaneId(details.paneId)
      } else {
        const groups = collectGroups(next)
        setActivePaneId((prev) =>
          groups.some((g) => g.id === prev) ? prev : (groups[0]?.id ?? prev)
        )
      }
      // Coalesce live pointer-drag ratio ticks into a single trace row.
      if (details.reason === "drag" && details.splitId && !details.zone) {
        setTraces((prev) => {
          const topology = `${countPanes(next)} panes · ${collectSplits(next).length} splits`
          const summary = formatTraceSummary(details)
          const source = normalizeSourceTag(details.source)
          if (
            prev[0] &&
            prev[0].summary.startsWith(`setSplitRatio("${details.splitId}"`) &&
            prev[0].source === source
          ) {
            return [{ ...prev[0], summary, topology }, ...prev.slice(1)]
          }
          return [
            { seq: (prev[0]?.seq ?? 0) + 1, source, summary, topology },
            ...prev.slice(0, 13),
          ]
        })
        return
      }
      setTraces((prev) => {
        const panes = countPanes(next)
        const splits = collectSplits(next).length
        const topology = `${panes} ${panes === 1 ? "pane" : "panes"} · ${splits} ${splits === 1 ? "split" : "splits"}`
        return [
          {
            seq: (prev[0]?.seq ?? 0) + 1,
            source: normalizeSourceTag(details.source),
            summary: formatTraceSummary(details),
            topology,
          },
          ...prev.slice(0, 13),
        ]
      })
    },
    []
  )

  const handlePresetClick = (preset: PresetId) => {
    controller.applyPreset(preset, "preset")
  }

  const handleAgentArrangeDebug = () => {
    void agent.act({
      steps: [
        {
          ref: "IDE Split Workbench",
          action: "applyPreset",
          args: ["debug-3"],
        },
      ],
    })
  }

  const handleUndoClick = () => {
    controller.undoLayout()
  }

  const draggedTabSpec = drag?.active ? TAB_BY_ID[drag.tabId] : null
  const ghostActionText =
    drag?.active && drag.validDrop && drag.dropZone
      ? DROP_ZONE_LABELS[drag.dropZone]
      : "DRAG TO EDGE"

  return (
    <section
      className="demo-split-panes"
      aria-label="IDE Magnetic Split Panes Studio"
    >
      <header className="sp-microbar">
        <div className="sp-brand">
          <span className="sp-brand-mark" aria-hidden="true">
            X3
          </span>
          <h2 className="sp-brand-title">Magnetic Split Workbench</h2>
          <span className="sp-metric-pill">
            {paneCount} {paneCount === 1 ? "pane" : "panes"} · {splitCount}{" "}
            {splitCount === 1 ? "split" : "splits"}
          </span>
          <span className="sp-drag-hint">
            Drag any tab to a pane edge to split
          </span>
        </div>

        <div className="sp-controls">
          <div className="sp-preset-group" role="group" aria-label="Layout presets">
            <Button
              className="sp-btn"
              data-active={activePreset === "single" ? "" : undefined}
              onClick={() => handlePresetClick("single")}
            >
              Single
            </Button>
            <Button
              className="sp-btn"
              data-active={activePreset === "two-col" ? "" : undefined}
              onClick={() => handlePresetClick("two-col")}
            >
              2-Col Review
            </Button>
            <Button
              className="sp-btn"
              data-active={activePreset === "debug-3" ? "" : undefined}
              onClick={() => handlePresetClick("debug-3")}
            >
              Debug 3-Pane
            </Button>
          </div>

          <span className="sp-bar-sep" aria-hidden="true" />

          <Button
            className="sp-btn sp-btn-agent"
            onClick={handleAgentArrangeDebug}
          >
            Agent: Arrange Debug Layout
          </Button>

          <Button
            className="sp-btn sp-btn-undo"
            disabled={!canUndo}
            focusableWhenDisabled
            onClick={handleUndoClick}
          >
            Undo
          </Button>
        </div>
      </header>

      <SplitWorkbench
        aria-label="IDE Split Workbench"
        className="sp-workbench"
        controller={controller}
        layout={layout}
        onLayoutChange={handleLayoutChange}
        onDragChange={setDrag}
        onHistoryChange={({ canUndo: nextUndo }) => setCanUndo(nextUndo)}
      >
        <LayoutBranch
          node={layout}
          fullLayout={layout}
          activePaneId={activePaneId}
          drag={drag}
          traces={traces}
        />

        <SplitWorkbenchGhost className="sp-ghost">
          {draggedTabSpec && (
            <>
              <span className="sp-tab-glyph" aria-hidden="true">
                {draggedTabSpec.glyph}
              </span>
              <span>{draggedTabSpec.title}</span>
              <span className="sp-ghost-action">{ghostActionText}</span>
            </>
          )}
        </SplitWorkbenchGhost>
      </SplitWorkbench>
    </section>
  )
}
