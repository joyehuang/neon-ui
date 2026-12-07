"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { useMemo, useState, type JSX } from "react"
import {
  CANONICAL_STACK_ORDER,
  DEFAULT_ACTIVE_PR,
  PR_BY_ID,
  evaluateStackOrder,
  type PrId,
} from "./data"
import { PrDockItem, PrDockRoot } from "./parts"
import {
  createPrDockController,
  type PrDockActivePrReason,
  type PrDockOrderReason,
  type PrDockResolvedReason,
  type PrDockShipReason,
} from "./pr-dock"
import "./styles.css"

export const meta = {
  id: "14-pr-dock",
  number: "S4",
  title: "Stacked PR · Floating Stack Bar",
  subtitle:
    "Monochrome unified diff studio controlled by a floating liquid-glass PR stack capsule with proximity magnification, horizontal drag reorder, live rebase conflict hunks, and 1-call Agent Auto-Resolve.",
  inspiredBy: "Cursor ADE · Zed · macOS Dock",
  uiSdkBehaviors: [
    "createReorder",
    "createRovingFocus",
    "createUndoStack",
    "createAgent",
  ],
  agentHighlight:
    "Single agent.act() call restores dependency order and flips red conflict hunks to emerald resolved, while Ship Stack is protected by data-agent-confirm.",
} as const

type TokenPart = {
  readonly text: string
  readonly kind: "plain" | "keyword" | "type" | "string" | "comment" | "number"
}

const TS_KEYWORDS = new Set([
  "export",
  "import",
  "from",
  "type",
  "interface",
  "class",
  "function",
  "const",
  "let",
  "return",
  "if",
  "async",
  "readonly",
  "private",
  "constructor",
  "implements",
  "new",
  "as",
  "typeof",
])

const TOKEN_REGEX =
  /(\/\/.*$|`[^`]*`|"[^"]*"|\b(?:export|import|from|type|interface|class|function|const|let|return|if|async|readonly|private|constructor|implements|new|as|typeof)\b|\b[A-Z][A-Za-z0-9_]*\b|\b\d+(?:\.\d+)?\b)/g

function tokenizeCode(line: string): TokenPart[] {
  if (!line) return [{ text: " ", kind: "plain" }]
  const parts: TokenPart[] = []
  let lastIndex = 0
  for (const match of line.matchAll(TOKEN_REGEX)) {
    const start = match.index ?? 0
    if (start > lastIndex) {
      parts.push({ text: line.slice(lastIndex, start), kind: "plain" })
    }
    const text = match[0]
    let kind: TokenPart["kind"] = "plain"
    if (text.startsWith("//")) {
      kind = "comment"
    } else if (text.startsWith("\"") || text.startsWith("`")) {
      kind = "string"
    } else if (TS_KEYWORDS.has(text)) {
      kind = "keyword"
    } else if (/^\d/.test(text)) {
      kind = "number"
    } else {
      kind = "type"
    }
    parts.push({ text, kind })
    lastIndex = start + text.length
  }
  if (lastIndex < line.length) {
    parts.push({ text: line.slice(lastIndex), kind: "plain" })
  }
  return parts
}

type LastActivity = {
  readonly label: string
  readonly source: string
  readonly reason: string
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
} = {}): JSX.Element {
  const [localAgent] = useState(() => (externalAgent ? null : createAgent()))
  const activeAgent = externalAgent ?? localAgent!
  const [dockController] = useState(() => createPrDockController())

  const [order, setOrder] = useState<PrId[]>(() => [...CANONICAL_STACK_ORDER])
  const [activePr, setActivePr] = useState<PrId>(DEFAULT_ACTIVE_PR)
  const [resolvedPrs, setResolvedPrs] = useState<PrId[]>([])
  const [shipped, setShipped] = useState(false)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [activity, setActivity] = useState<LastActivity>({
    label: "Stack clean",
    source: "ready",
    reason: "init",
  })

  const evaluation = useMemo(() => evaluateStackOrder(order), [order])
  const activeLayer = PR_BY_ID[activePr]
  const activeStackIndex = Math.max(0, order.indexOf(activePr))
  const activeBase = evaluation.baseById[activePr] ?? "main"
  const activeConflict = evaluation.conflictsById[activePr]
  const activeResolved =
    evaluation.isClean && resolvedPrs.includes(activePr)
  const totalAdditions = useMemo(
    () => order.reduce((sum, id) => sum + PR_BY_ID[id].additions, 0),
    [order]
  )
  const totalDeletions = useMemo(
    () => order.reduce((sum, id) => sum + PR_BY_ID[id].deletions, 0),
    [order]
  )

  const handleOrderChange = (
    nextOrder: PrId[],
    details: ChangeDetails<PrDockOrderReason>
  ) => {
    setOrder(nextOrder)
    const nextEval = evaluateStackOrder(nextOrder)
    setActivity({
      label: nextEval.isClean
        ? details.reason === "resolve-conflict"
          ? "Agent resolved conflicts"
          : "Reordered stack"
        : `${nextEval.conflictCount} rebase conflict${nextEval.conflictCount > 1 ? "s" : ""}`,
      source: details.source,
      reason: details.reason,
    })
  }

  const handleActivePrChange = (
    nextPr: PrId,
    details: ChangeDetails<PrDockActivePrReason>
  ) => {
    setActivePr(nextPr)
    if (details.reason === "item-press" || details.reason === "imperative") {
      setActivity({
        label: `Inspecting ${PR_BY_ID[nextPr].tag}`,
        source: details.source,
        reason: details.reason,
      })
    }
  }

  const handleResolvedPrsChange = (
    nextResolved: PrId[],
    _details: ChangeDetails<PrDockResolvedReason>
  ) => {
    setResolvedPrs(nextResolved)
  }

  const handleShippedChange = (
    nextShipped: boolean,
    details: ChangeDetails<PrDockShipReason>
  ) => {
    setShipped(nextShipped)
    if (nextShipped) {
      setActivity({
        label: "Shipped 5 PRs to main",
        source: details.source,
        reason: details.reason,
      })
    }
  }

  const handleAgentResolve = async () => {
    if (evaluation.isClean || resolving) return
    setResolving(true)
    try {
      await activeAgent.act({
        steps: [{ ref: "PR Stack Dock", action: "resolveConflict" }],
      })
    } finally {
      setResolving(false)
    }
  }

  const handleShipClick = () => {
    if (!evaluation.isClean || shipped) return
    dockController.shipStack()
  }

  const handleResetStack = () => {
    setOrder([...CANONICAL_STACK_ORDER])
    setActivePr(DEFAULT_ACTIVE_PR)
    setResolvedPrs([])
    setShipped(false)
    dockController.resetHistory([...CANONICAL_STACK_ORDER])
    setActivity({
      label: "Stack reset",
      source: "mouse",
      reason: "reset",
    })
  }

  const diffStatus = activeConflict
    ? "conflict"
    : activeResolved
      ? "resolved"
      : shipped
        ? "shipped"
        : "clean"

  return (
    <section
      className="pr-dock-studio"
      aria-label="Stacked PR Diff Studio"
      data-status={diffStatus}
      data-conflicted={!evaluation.isClean ? "" : undefined}
      data-shipped={shipped ? "" : undefined}
    >
      <header className="pr-studio-header">
        <div className="pr-breadcrumb" aria-live="polite">
          <span className="pr-crumb-pos">
            Stack {activeStackIndex + 1}/{order.length}
          </span>
          <span className="pr-crumb-sep" aria-hidden="true">
            ·
          </span>
          <span className="pr-crumb-branch">
            {activeLayer.tag} {activeLayer.slug}
          </span>
          <span className="pr-crumb-sep" aria-hidden="true">
            ·
          </span>
          <span className="pr-crumb-stat">
            <span className="pr-stat-add">+{activeLayer.additions}</span>{" "}
            <span className="pr-stat-del">-{activeLayer.deletions}</span>
          </span>
          <span
            className="pr-crumb-base"
            data-conflicted={activeConflict ? "" : undefined}
          >
            base ← {activeBase}
          </span>
        </div>

        <div className="pr-studio-actions">
          <div className="pr-history-group">
            <Button
              className="pr-ghost-btn"
              aria-label="Undo stack change"
              aria-disabled={!canUndo ? "true" : undefined}
              onClick={() => {
                if (canUndo) dockController.undo()
              }}
            >
              Undo
            </Button>
            <Button
              className="pr-ghost-btn"
              aria-label="Redo stack change"
              aria-disabled={!canRedo ? "true" : undefined}
              onClick={() => {
                if (canRedo) dockController.redo()
              }}
            >
              Redo
            </Button>
          </div>

          <Button
            className="pr-agent-fix-btn"
            data-conflict-ready={!evaluation.isClean ? "" : undefined}
            aria-disabled={evaluation.isClean || resolving ? "true" : undefined}
            onClick={handleAgentResolve}
          >
            <span className="pr-btn-dot" aria-hidden="true" />
            <span>Agent: Auto-Fix Conflicts</span>
            {!evaluation.isClean && (
              <span className="pr-btn-count">{evaluation.conflictCount}</span>
            )}
          </Button>

          <Button
            className="pr-ship-btn"
            data-agent-confirm="Push and merge all 5 stacked PRs to main?"
            data-shipped={shipped ? "" : undefined}
            aria-disabled={!evaluation.isClean || shipped ? "true" : undefined}
            onClick={handleShipClick}
          >
            {shipped ? "Shipped to main" : "Ship Stack"}
          </Button>
        </div>
      </header>

      <div className="pr-diff-canvas">
        <div className="pr-diff-filebar">
          <div className="pr-filebar-left">
            <svg
              className="pr-file-icon"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              aria-hidden="true"
            >
              <path d="M4 2.25h5.25L12.5 5.5v8.25H4V2.25Z" />
              <path d="M9 2.25V5.75h3.5" />
            </svg>
            <span className="pr-filepath">{activeLayer.filePath}</span>
            <span className="pr-file-meta">{activeLayer.commitSha}</span>
            <span className="pr-file-meta">{activeLayer.author}</span>
            <span className="pr-file-title">{activeLayer.title}</span>
          </div>

          <div className="pr-filebar-right">
            <span className="pr-provenance" data-source={activity.source}>
              {activity.label}
            </span>
            <span className="pr-health-pill" data-state={diffStatus}>
              {activeConflict
                ? `Conflict · ${evaluation.conflictCount} affected`
                : activeResolved
                  ? "Resolved by Agent"
                  : shipped
                    ? "Merged · main"
                    : `${activeLayer.language} · Clean`}
            </span>
          </div>
        </div>

        <div className="pr-diff-scroll" role="region" aria-label="Unified Code Diff">
          {shipped && (
            <div className="pr-shipped-banner" role="status">
              <div className="pr-shipped-copy">
                <span className="pr-shipped-dot" aria-hidden="true" />
                <strong>Stack merged to main</strong>
                <span>
                  5 PRs (#401 → #405) · +{totalAdditions} -{totalDeletions} lines
                  fast-forwarded cleanly.
                </span>
              </div>
              <Button className="pr-reset-btn" onClick={handleResetStack}>
                Reset Stack
              </Button>
            </div>
          )}

          {activeConflict && (
            <div
              className="pr-conflict-hunk"
              data-hunk-state="conflict"
              role="alert"
            >
              <div className="pr-conflict-head">
                <div className="pr-conflict-meta">
                  <span className="pr-conflict-tag">CONFLICT</span>
                  <span className="pr-conflict-range">
                    {activeConflict.lineHeader}
                  </span>
                  <span className="pr-conflict-summary">
                    {activeConflict.summary}
                  </span>
                </div>
                <Button
                  className="pr-resolve-pill"
                  onClick={handleAgentResolve}
                >
                  Resolve with Agent
                </Button>
              </div>
              <div className="pr-conflict-code">
                <div className="pr-conflict-line" data-marker="head">
                  <span className="pr-conflict-gutter">!</span>
                  <code>
                    {"<<<<<<< "}
                    {activeConflict.currentBranch}
                  </code>
                </div>
                {activeConflict.currentLines.map((line, i) => (
                  <div
                    key={`cur-${i}`}
                    className="pr-conflict-line"
                    data-marker="current"
                  >
                    <span className="pr-conflict-gutter">-</span>
                    <code>{line}</code>
                  </div>
                ))}
                <div className="pr-conflict-line" data-marker="sep">
                  <span className="pr-conflict-gutter">=</span>
                  <code>=======</code>
                </div>
                {activeConflict.incomingLines.map((line, i) => (
                  <div
                    key={`inc-${i}`}
                    className="pr-conflict-line"
                    data-marker="incoming"
                  >
                    <span className="pr-conflict-gutter">+</span>
                    <code>{line}</code>
                  </div>
                ))}
                <div className="pr-conflict-line" data-marker="tail">
                  <span className="pr-conflict-gutter">!</span>
                  <code>
                    {">>>>>>> "}
                    {activeConflict.incomingBranch}
                  </code>
                </div>
              </div>
            </div>
          )}

          {!activeConflict && activeResolved && (
            <div
              className="pr-conflict-hunk"
              data-hunk-state="resolved"
              role="status"
            >
              <div className="pr-conflict-head">
                <div className="pr-conflict-meta">
                  <span className="pr-resolved-tag">RESOLVED BY AGENT</span>
                  <span className="pr-conflict-range">
                    {activeLayer.conflict.lineHeader}
                  </span>
                  <span className="pr-conflict-summary">
                    {activeLayer.conflict.resolvedSummary}
                  </span>
                </div>
                <span className="pr-resolved-chip">1 agent.act() patch</span>
              </div>
              <div className="pr-conflict-code">
                {activeLayer.conflict.resolvedLines.map((line, i) => (
                  <div
                    key={`res-${i}`}
                    className="pr-conflict-line"
                    data-marker="resolved"
                  >
                    <span className="pr-conflict-gutter">+</span>
                    <code>{line}</code>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pr-diff-table" role="presentation">
            {activeLayer.diffLines.map((line) => {
              const tokens =
                line.kind === "hunk" ? null : tokenizeCode(line.code)
              return (
                <div
                  key={line.id}
                  className="pr-diff-row"
                  data-kind={line.kind}
                >
                  <span className="pr-line-num" aria-hidden="true">
                    {line.oldLine ?? ""}
                  </span>
                  <span className="pr-line-num" aria-hidden="true">
                    {line.newLine ?? ""}
                  </span>
                  <span className="pr-line-sigil" aria-hidden="true">
                    {line.kind === "add"
                      ? "+"
                      : line.kind === "del"
                        ? "-"
                        : line.kind === "hunk"
                          ? "⋮"
                          : " "}
                  </span>
                  <code className="pr-line-code">
                    {tokens
                      ? tokens.map((part, idx) => (
                          <span key={idx} className={`pr-tok-${part.kind}`}>
                            {part.text}
                          </span>
                        ))
                      : line.code}
                  </code>
                </div>
              )
            })}
          </div>
        </div>

        <div className="pr-dock-float-wrap">
          <PrDockRoot
            className="pr-dock-capsule"
            aria-label="PR Stack Dock"
            controller={dockController}
            activePr={activePr}
            onActivePrChange={handleActivePrChange}
            order={order}
            onOrderChange={handleOrderChange}
            resolvedPrs={resolvedPrs}
            onResolvedPrsChange={handleResolvedPrsChange}
            shipped={shipped}
            onShippedChange={handleShippedChange}
            onHistoryChange={({ canUndo: nextUndo, canRedo: nextRedo }) => {
              setCanUndo(nextUndo)
              setCanRedo(nextRedo)
            }}
          >
            {(dockState) =>
              dockState.order.map((prId, index) => {
                const pr = PR_BY_ID[prId]
                const isConflicted = Boolean(evaluation.conflictsById[prId])
                const isResolved =
                  evaluation.isClean && resolvedPrs.includes(prId)
                const dotState = isConflicted
                  ? "conflict"
                  : shipped
                    ? "shipped"
                    : isResolved
                      ? "resolved"
                      : "passing"
                return (
                  <PrDockItem key={prId} value={prId} className="pr-dock-pill">
                    <div className="pr-pill-surface">
                      <div className="pr-pill-top">
                        <span
                          className="pr-pill-ci"
                          data-ci={dotState}
                          aria-hidden="true"
                        />
                        <span className="pr-pill-num">{pr.tag}</span>
                        <span className="pr-pill-pos">{index + 1}</span>
                      </div>
                      <span className="pr-pill-slug">{pr.shortSlug}</span>
                      <div className="pr-pill-metrics">
                        <span className="pr-pill-diffbar" aria-hidden="true">
                          <span className="pr-pill-diffbar-add" />
                        </span>
                        <span className="pr-pill-counts">
                          +{pr.additions} -{pr.deletions}
                        </span>
                      </div>
                    </div>
                  </PrDockItem>
                )
              })
            }
          </PrDockRoot>
          <p className="pr-dock-hint">
            Drag PR layers horizontally to reorder · Click to inspect diff ·
            Space to move with arrows · ⌘Z undo
          </p>
        </div>
      </div>
    </section>
  )
}
