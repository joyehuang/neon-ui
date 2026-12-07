"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import { createHistory } from "@ui-sdk/core/history"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { useEffect, useRef, useState } from "react"
import {
  CONTEXT_SCOPES,
  EDGE_SPECS,
  getEdgeSpec,
  getScopeSpec,
  WORKSPACE_CODE_LINES,
  type ContextScope,
  type EdgePosition,
} from "./data"
import type { EdgeIslandChangeReason } from "./edge-island"
import {
  EdgeIslandAnchor,
  EdgeIslandDockbar,
  EdgeIslandGrip,
  EdgeIslandPanel,
  EdgeIslandRoot,
  EdgeIslandShell,
  EdgeIslandStage,
  EdgeIslandZone,
} from "./parts"
import "./styles.css"

export const meta = {
  id: "16-island-notch",
  number: "D2",
  title: "Dynamic Island · Magnetic Edge",
  subtitle:
    "Draggable obsidian AI companion that detaches from the top notch, illuminates live magnetic edge rails across all four sides, and morphs geometry between Top Notch, Side Rail, and Bottom Command Bar.",
  inspiredBy: "Apple AssistiveTouch · Dynamic Island · Raycast",
  uiSdkBehaviors: [
    "definePrimitive",
    "createMove",
    "createRovingFocus",
    "createUndoStack",
    "createHistory",
    "reveals",
    "data-agent-confirm",
  ],
  agentHighlight:
    "Docks the Dynamic Island to any screen edge and penetrates its collapsed Agent Companion panel to toggle Watch Mode or change Context Scope in one agent.act() call via reveals: true, while gating Reset Workspace behind data-agent-confirm.",
}

function GripDotsIcon() {
  return (
    <svg
      className="island-grip-dots"
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="5" cy="4" r="1.2" />
      <circle cx="11" cy="4" r="1.2" />
      <circle cx="5" cy="8" r="1.2" />
      <circle cx="11" cy="8" r="1.2" />
      <circle cx="5" cy="12" r="1.2" />
      <circle cx="11" cy="12" r="1.2" />
    </svg>
  )
}

function ChevronIcon() {
  return (
    <svg
      className="island-chevron"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m4.25 6.25 3.75 3.75 3.75-3.75" />
    </svg>
  )
}

function EyeIcon() {
  return (
    <svg
      className="island-rail-svg"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path d="M2.2 10s2.9-4.8 7.8-4.8 7.8 4.8 7.8 4.8-2.9 4.8-7.8 4.8S2.2 10 2.2 10Z" />
      <circle cx="10" cy="10" r="2.2" />
    </svg>
  )
}

function LayersIcon() {
  return (
    <svg
      className="island-rail-svg"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m10 3.2 6.8 3.6L10 10.4 3.2 6.8 10 3.2Z" />
      <path d="m3.2 10.2 6.8 3.6 6.8-3.6" />
      <path d="m3.2 13.6 6.8 3.6 6.8-3.6" />
    </svg>
  )
}

function PulseIcon() {
  return (
    <svg
      className="island-rail-svg"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 10.5h3.2l2-4.8 3.6 8.6 2-3.8h4.2" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  )
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const containerRef = useRef<HTMLDivElement | null>(null)
  const historyRef = useRef<ReturnType<typeof createHistory> | null>(null)

  const [edge, setEdge] = useState<EdgePosition>("top")
  const [open, setOpen] = useState(false)
  const [watchMode, setWatchMode] = useState(false)
  const [contextScope, setContextScope] = useState<ContextScope>("git-diff")
  const [revision, setRevision] = useState(4)
  const [diagnosticsText, setDiagnosticsText] = useState("0 warnings · nominal")
  const [lastSource, setLastSource] = useState("ready")
  const [historyPosition, setHistoryPosition] = useState(0)
  const [runningAgentDemo, setRunningAgentDemo] = useState(false)

  useEffect(() => {
    const history = createHistory(agent, {
      within: () => containerRef.current,
      keys: ["edge", "open", "checked", "value"],
    })
    historyRef.current = history
    const unsub = history.subscribe(() => {
      setHistoryPosition(history.position())
    })
    return () => {
      unsub()
      history.destroy()
      historyRef.current = null
    }
  }, [agent])

  const edgeSpec = getEdgeSpec(edge)
  const scopeSpec = getScopeSpec(contextScope)

  const handleEdgeChange = (
    nextEdge: EdgePosition,
    details: ChangeDetails<EdgeIslandChangeReason>
  ) => {
    setEdge(nextEdge)
    setLastSource(details.source)
  }

  const handleOpenChange = (
    nextOpen: boolean,
    details: ChangeDetails<EdgeIslandChangeReason>
  ) => {
    setOpen(nextOpen)
    setLastSource(details.source)
  }

  const handleScanDiagnostics = (_event: unknown, info?: { source: string }) => {
    setRevision((prev) => prev + 1)
    setDiagnosticsText(
      `0 errors · ${scopeSpec.label} verified (${scopeSpec.tokens})`
    )
    setLastSource(info?.source ?? "mouse")
  }

  const handleCaptureCheckpoint = (
    _event: unknown,
    info?: { source: string }
  ) => {
    setRevision((prev) => prev + 1)
    setDiagnosticsText(`Checkpoint #${revision + 1} saved on ${edgeSpec.zoneLabel}`)
    setLastSource(info?.source ?? "mouse")
  }

  const handleResetWorkspace = (_event: unknown, info?: { source: string }) => {
    setEdge("top")
    setOpen(false)
    setWatchMode(false)
    setContextScope("git-diff")
    setRevision(1)
    setDiagnosticsText("Workspace reset · clean state")
    setLastSource(info?.source ?? "mouse")
  }

  const handleUndoHistory = async () => {
    const history = historyRef.current
    if (!history) return
    const pos = history.position()
    if (pos <= 0) return
    await history.seek(pos - 1)
    setHistoryPosition(history.position())
  }

  const handleRunAgentShowcase = async () => {
    if (runningAgentDemo) return
    setRunningAgentDemo(true)
    try {
      await agent.act({
        steps: [
          {
            ref: "Magnetic Edge Island",
            action: "dockEdge",
            args: [edge === "right" ? "bottom" : "right"],
          },
          { ref: "Watch Mode", action: "setChecked", args: [!watchMode] },
        ],
      })
    } finally {
      setRunningAgentDemo(false)
    }
  }

  return (
    <div
      ref={containerRef}
      className="demo-island-notch"
      data-edge={edge}
      data-watching={watchMode ? "" : undefined}
    >
      <EdgeIslandRoot
        aria-label="Magnetic Edge Island"
        edge={edge}
        onEdgeChange={handleEdgeChange}
        open={open}
        onOpenChange={handleOpenChange}
      >
        <EdgeIslandStage className="island-stage">
          <div className="stage-corner-tl">
            <p className="stage-eyebrow">D2 · Magnetic Edge Canvas</p>
            <p className="stage-hint">
              Drag the black pill to any edge · Alt+Arrows to snap
            </p>
          </div>

          <div className="stage-corner-tr">
            <Button
              className="stage-micro-btn stage-agent-btn"
              data-agent-hidden=""
              disabled={runningAgentDemo}
              onClick={handleRunAgentShowcase}
            >
              Agent: Dock &amp; Watch
            </Button>
            <Button
              className="stage-micro-btn"
              disabled={historyPosition === 0}
              focusableWhenDisabled
              onClick={handleUndoHistory}
            >
              Undo Change
            </Button>
          </div>

          <div className="stage-corner-bl">
            <EdgeIslandDockbar
              className="edge-dockbar"
              aria-label="Edge Snap Positions"
            >
              {EDGE_SPECS.map((spec) => (
                <EdgeIslandAnchor
                  key={spec.value}
                  value={spec.value}
                  className="edge-dock-btn"
                >
                  {spec.label}
                </EdgeIslandAnchor>
              ))}
            </EdgeIslandDockbar>
          </div>

          <div className="stage-corner-br">
            <span className="stage-telemetry-chip" data-source={lastSource}>
              {edgeSpec.zoneLabel} · {edgeSpec.layoutName}
            </span>
          </div>

          {EDGE_SPECS.map((spec) => (
            <EdgeIslandZone
              key={spec.value}
              value={spec.value}
              className="magnetic-zone"
            >
              <span className="magnetic-zone-dot" />
              <span className="magnetic-zone-label">{spec.zoneLabel}</span>
            </EdgeIslandZone>
          ))}

          <article
            className="workspace-backdrop"
            aria-label="Workspace Preview"
          >
            <header className="workspace-card-head">
              <div className="workspace-file-group">
                <span className="workspace-dots" aria-hidden="true">
                  <span className="workspace-dot" />
                  <span className="workspace-dot" />
                  <span className="workspace-dot" />
                </span>
                <span className="workspace-filename">edge-daemon.ts</span>
              </div>
              <div className="workspace-card-meta">
                <span>{scopeSpec.label}</span>
                <span
                  className="workspace-watch-pill"
                  data-watching={watchMode ? "" : undefined}
                >
                  {watchMode ? "Watch Live" : "Standby"}
                </span>
              </div>
            </header>

            <pre className="workspace-code">
              <code>
                {WORKSPACE_CODE_LINES.map((entry) => (
                  <span
                    key={entry.id}
                    className="workspace-code-line"
                    data-tone={entry.tone}
                  >
                    <span className="workspace-line-num">{entry.line}</span>
                    <span>{entry.text || " "}</span>
                  </span>
                ))}
              </code>
            </pre>

            <footer className="workspace-card-foot">
              <span className="workspace-foot-status">{diagnosticsText}</span>
              <span>
                Rev {String(revision).padStart(2, "0")} · {scopeSpec.tokens}
              </span>
            </footer>
          </article>

          <EdgeIslandShell className="island-shell">
            <EdgeIslandGrip
              className="island-grip"
              aria-label="Dynamic Island Companion"
            >
              {(gripState) => {
                const previewSpec = getEdgeSpec(
                  gripState.snapPreview ?? gripState.edge
                )
                return (
                  <>
                    <span className="island-grip-lead">
                      <GripDotsIcon />
                      <span className="island-orb" aria-hidden="true" />
                    </span>

                    <span className="island-top-copy">
                      <span className="island-title-text">
                        {watchMode ? "Watching · Live" : "Agent Companion"}
                      </span>
                      <span className="island-scope-badge">
                        {scopeSpec.label}
                      </span>
                    </span>

                    <span className="island-bottom-copy">
                      <span className="island-command-prompt">
                        {watchMode ? "Watch active" : "Companion ready"}{" "}
                        <span className="island-command-prompt-dim">
                          · {scopeSpec.summary}
                        </span>
                      </span>
                      <span className="island-kbd">⌘K</span>
                    </span>

                    <span className="island-rail-icons" aria-hidden="true">
                      <span
                        className="island-rail-icon-badge"
                        data-active={watchMode ? "" : undefined}
                      >
                        <EyeIcon />
                      </span>
                      <span className="island-rail-icon-badge">
                        <LayersIcon />
                      </span>
                      <span className="island-rail-icon-badge">
                        <PulseIcon />
                      </span>
                    </span>

                    <span className="island-drag-copy">
                      <span className="island-drag-target">
                        SNAP · {previewSpec.zoneLabel}
                      </span>
                    </span>

                    <ChevronIcon />
                  </>
                )
              }}
            </EdgeIslandGrip>

            <EdgeIslandPanel
              className="companion-panel"
              aria-label="Agent Companion"
            >
              <div className="companion-head">
                <div className="companion-head-title">
                  <span className="island-orb" aria-hidden="true" />
                  <h2 className="companion-heading">Agent Companion</h2>
                  <span className="companion-edge-tag">{edgeSpec.zoneLabel}</span>
                </div>
                <Button
                  className="companion-close-btn"
                  aria-label="Collapse Companion"
                  onClick={() => setOpen(false)}
                >
                  <CloseIcon />
                </Button>
              </div>

              <div className="companion-status-card" role="status">
                <div className="companion-status-copy">
                  <span className="companion-status-primary">
                    {watchMode
                      ? "Live Watch · Monitoring changes"
                      : "Standby · Ready for inspection"}
                  </span>
                  <span className="companion-status-sub">
                    {diagnosticsText}
                  </span>
                </div>
                <span className="companion-status-metric">
                  Rev {String(revision).padStart(2, "0")}
                </span>
              </div>

              <Field className="companion-switch-field">
                <div className="companion-field-copy">
                  <FieldLabel className="companion-field-label">
                    Watch Mode
                  </FieldLabel>
                  <FieldDescription className="companion-field-desc">
                    Stream file and edge diagnostics continuously
                  </FieldDescription>
                </div>
                <Switch
                  className="companion-switch"
                  checked={watchMode}
                  onCheckedChange={(checked, details) => {
                    setWatchMode(checked)
                    setLastSource(details.source)
                  }}
                >
                  <SwitchThumb />
                </Switch>
              </Field>

              <Field className="companion-scope-field">
                <FieldLabel className="companion-field-label">
                  Context Scope
                </FieldLabel>
                <SegmentedControl
                  className="companion-scope-control"
                  value={contextScope}
                  onValueChange={(next, details) => {
                    if (next) {
                      setContextScope(next as ContextScope)
                      setLastSource(details.source)
                    }
                  }}
                >
                  <SegmentedControlIndicator className="companion-scope-indicator" />
                  {CONTEXT_SCOPES.map((scope) => (
                    <SegmentedControlItem
                      key={scope.value}
                      value={scope.value}
                      className="companion-scope-item"
                    >
                      {scope.label}
                    </SegmentedControlItem>
                  ))}
                </SegmentedControl>
              </Field>

              <div className="companion-actions">
                <Button
                  className="companion-action-btn"
                  onClick={handleScanDiagnostics}
                >
                  Scan Diagnostics
                </Button>
                <Button
                  className="companion-action-btn"
                  onClick={handleCaptureCheckpoint}
                >
                  Capture Checkpoint
                </Button>
              </div>

              <div className="companion-footer">
                <span className="companion-gate-note">
                  Human confirm gate · {edgeSpec.shortcut}
                </span>
                <Button
                  className="companion-reset-btn"
                  data-agent-confirm="Resets watch mode, context scope, diagnostics, and returns the island to Top Notch."
                  onClick={handleResetWorkspace}
                >
                  Reset Workspace
                </Button>
              </div>
            </EdgeIslandPanel>
          </EdgeIslandShell>
        </EdgeIslandStage>
      </EdgeIslandRoot>
    </div>
  )
}
