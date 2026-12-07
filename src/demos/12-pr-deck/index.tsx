"use client"

import type { ChangeSource } from "@ui-sdk/core"
import {
  createAgent,
  type AgentStep,
} from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  createHistory,
  type HistoryEntry,
} from "@ui-sdk/react/history"
import { withSource } from "@ui-sdk/react/observe"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import {
  createSelectController,
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  type SelectController,
} from "@ui-sdk/react/select"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react"
import {
  DECISION_OPTIONS,
  PR_BY_ID,
  PR_CARDS,
  applyReviewDecision,
  createInitialDeckValue,
  type DeckLayout,
  type DragIntent,
  type PrDecision,
  type PrDeckValue,
  type PrItem,
} from "./data"
import { PrDeck, PrDeckCard, PrDeckStage } from "./parts"
import type { PrDeckController } from "./pr-deck"
import "./styles.css"

export const meta = {
  id: "12-pr-deck",
  number: "S2",
  title: "Stacked PR · 3D Card Deck",
  subtitle:
    "Tactile 3D perspective PR review deck with peeking card lips, Fan Out comparison mode, 60fps directional drag stamps, and selective AI-only undo.",
  inspiredBy: "Apple Wallet · Arc Peek · Linear",
  uiSdkBehaviors: [
    "definePrimitive",
    "createRovingFocus",
    "createFocusRecovery",
    "createUndoStack",
    "createHistory",
    "undoSource",
  ],
  agentHighlight:
    "Agent: Pre-Review Safe PRs approves low-risk PRs and pulls high-risk security PR #216 straight to front in 1 agent.act() call; Undo ONLY Agent reverts AI approvals while preserving every human swipe.",
} as const

type StatusBanner = {
  text: string
  kind: "idle" | "agent" | "undo" | "error"
}

type ExitingCard = {
  pr: PrItem
  intent: "approve" | "changes"
  x: number
  y: number
  rot: number
}

type ActiveDrag = {
  pointerId: number
  pointerType: string
  prId: string
  el: HTMLElement
  startX: number
  startY: number
  dx: number
  dy: number
  rot: number
  intent: DragIntent
  cleanup: () => void
}

const HORIZONTAL_THRESHOLD = 95
const VERTICAL_THRESHOLD = 85

function resolveDragIntent(dx: number, dy: number): DragIntent {
  if (dy > VERTICAL_THRESHOLD && dy > Math.abs(dx) * 1.15) return "defer"
  if (dx > HORIZONTAL_THRESHOLD) return "approve"
  if (dx < -HORIZONTAL_THRESHOLD) return "changes"
  if (dy > VERTICAL_THRESHOLD) return "defer"
  return null
}

function sourceFromPointer(pointerType: string): ChangeSource {
  if (pointerType === "touch") return "touch"
  if (pointerType === "pen") return "pen"
  return "mouse"
}

function renderCardInner(
  pr: PrItem,
  depth: number,
  decision: PrDecision,
  isGhost: boolean
) {
  return (
    <>
      <span className="pd-stamp pd-stamp-approve" aria-hidden="true">
        APPROVE
      </span>
      <span className="pd-stamp pd-stamp-changes" aria-hidden="true">
        REQUEST CHANGES
      </span>
      <span className="pd-stamp pd-stamp-defer" aria-hidden="true">
        SEND TO BACK
      </span>

      <header className="pd-card-lip">
        <div className="pd-lip-main">
          <span className="pd-pr-num">#{pr.number}</span>
          <h3 className="pd-pr-title">{pr.title}</h3>
        </div>
        <div className="pd-lip-meta">
          <span className="pd-delta" aria-label={`${pr.additions} additions, ${pr.deletions} deletions`}>
            <span className="pd-delta-add">+{pr.additions}</span>
            <span className="pd-delta-del">-{pr.deletions}</span>
          </span>
          <span className="pd-risk-badge" data-risk={pr.risk}>
            <span className="pd-risk-dot" aria-hidden="true" />
            {pr.risk === "high" ? "High Risk" : pr.risk === "medium" ? "Med" : "Low"}
          </span>
        </div>
      </header>

      <div className="pd-card-body">
        <div className="pd-meta-row">
          <div className="pd-author-branch">
            <span className="pd-avatar" aria-hidden="true">
              {pr.initials}
            </span>
            <span className="pd-branch">{pr.branch}</span>
          </div>
          <span className="pd-checks" data-risk={pr.risk}>
            {pr.checksLabel}
          </span>
        </div>

        <p className="pd-summary">{pr.summary}</p>

        <div className="pd-diff-box">
          <div className="pd-diff-file">
            <span>{pr.filePath}</span>
            <span>
              {pr.filesChanged} {pr.filesChanged === 1 ? "file" : "files"} · {pr.updatedAgo}
            </span>
          </div>
          <div className="pd-diff-lines" aria-label={`Diff preview for ${pr.filePath}`}>
            {pr.diff.map((line, index) => (
              <div
                key={`${pr.id}-line-${index}`}
                className="pd-diff-line"
                data-kind={line.kind}
              >
                {line.kind === "add" ? "+ " : line.kind === "del" ? "- " : "  "}
                {line.text}
              </div>
            ))}
          </div>
        </div>

        <footer className="pd-card-footer">
          <span>
            {isGhost
              ? "Committing review"
              : depth === 0
                ? "Drag ← Changes · ↓ Defer · → Approve"
                : "Click peeking lip to pull forward"}
          </span>
          {decision === "deferred" ? (
            <span className="pd-deferred-tag">Deferred</span>
          ) : (
            <span>@{pr.author}</span>
          )}
        </footer>
      </div>
    </>
  )
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [deckValue, setDeckValue] = useState<PrDeckValue>(() =>
    createInitialDeckValue()
  )
  const [layout, setLayout] = useState<DeckLayout>("stack")
  const [canUndo, setCanUndo] = useState(false)
  const [dragIntent, setDragIntent] = useState<DragIntent>(null)
  const [exitingCard, setExitingCard] = useState<ExitingCard | null>(null)
  const [historyEntries, setHistoryEntries] = useState<readonly HistoryEntry[]>(
    []
  )
  const [status, setStatus] = useState<StatusBanner>({
    text: "Drag the front card or click any peeking PR lip · F toggles Fan Out.",
    kind: "idle",
  })

  const deckValueRef = useRef(deckValue)
  deckValueRef.current = deckValue
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  const deckControllerRef = useRef<PrDeckController | null>(null)
  const ledgerRef = useRef<HTMLDivElement | null>(null)
  const syncingRef = useRef(false)
  const activeDragRef = useRef<ActiveDrag | null>(null)
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const historyRef = useRef<ReturnType<typeof createHistory> | null>(null)

  const decisionControllers = useMemo(
    () =>
      Object.fromEntries(
        PR_CARDS.map((card) => [card.id, createSelectController<PrDecision>()])
      ) as Record<string, SelectController<PrDecision>>,
    []
  )

  useEffect(() => {
    const history = createHistory(agent, {
      within: () => ledgerRef.current,
      keys: ["value"],
      coalesce: false,
    })
    historyRef.current = history
    const syncEntries = () => setHistoryEntries([...history.entries()])
    syncEntries()
    const unsubscribe = history.subscribe(syncEntries)
    return () => {
      unsubscribe()
      history.destroy()
      historyRef.current = null
    }
  }, [agent])

  useEffect(() => {
    return () => {
      activeDragRef.current?.cleanup()
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current)
    }
  }, [])

  const triggerExitGhost = useCallback(
    (
      prId: string,
      intent: "approve" | "changes",
      x = intent === "approve" ? 110 : -110,
      y = 0,
      rot = intent === "approve" ? 7 : -7
    ) => {
      const pr = PR_BY_ID[prId]
      if (!pr) return
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current)
      setExitingCard({ pr, intent, x, y, rot })
      exitTimerRef.current = setTimeout(() => {
        setExitingCard(null)
        exitTimerRef.current = null
      }, 320)
    },
    []
  )

  const syncExitGhostRef = useCallback(
    (el: HTMLElement | null) => {
      if (!el || !exitingCard) return
      el.style.setProperty("--exit-x", `${exitingCard.x.toFixed(1)}px`)
      el.style.setProperty("--exit-y", `${exitingCard.y.toFixed(1)}px`)
      el.style.setProperty("--exit-rot", `${exitingCard.rot.toFixed(2)}deg`)
    },
    [exitingCard]
  )

  const handleDeckValueChange = useCallback(
    (
      next: PrDeckValue,
      details: {
        source: ChangeSource
        reason: string
        prId?: string
        decision?: PrDecision
      }
    ) => {
      const prev = deckValueRef.current
      deckValueRef.current = next
      setDeckValue(next)
      setCanUndo(deckControllerRef.current?.canUndo() ?? false)

      syncingRef.current = true
      try {
        for (const card of PR_CARDS) {
          const prevDecision = prev.decisions[card.id]
          const nextDecision = next.decisions[card.id]
          if (prevDecision !== nextDecision) {
            const reason =
              details.source === "agent" ? "imperative" : "item-press"
            withSource(details.source, () => {
              decisionControllers[card.id].setValue(nextDecision, { reason })
            })
          }
        }
      } finally {
        syncingRef.current = false
      }

      if (details.reason === "undo") {
        setStatus({
          text: "Undid last PR review decision.",
          kind: "undo",
        })
      } else if (details.prId && details.decision) {
        const pr = PR_BY_ID[details.prId]
        if (pr && details.source !== "agent") {
          const verb =
            details.decision === "approved"
              ? "Approved"
              : details.decision === "changes"
                ? "Requested changes on"
                : details.decision === "deferred"
                  ? "Sent to back:"
                  : "Returned to stack:"
          setStatus({
            text: `${verb} #${pr.number} ${pr.title}.`,
            kind: "idle",
          })
        }
      }
    },
    [decisionControllers]
  )

  const handleDeckLayoutChange = useCallback((nextLayout: DeckLayout) => {
    layoutRef.current = nextLayout
    setLayout(nextLayout)
  }, [])

  const handleLedgerDecisionChange = useCallback(
    (prId: string, nextDecision: PrDecision | null) => {
      if (syncingRef.current || !nextDecision) return
      const updated = applyReviewDecision(deckValueRef.current, prId, nextDecision)
      deckValueRef.current = updated
      setDeckValue(updated)
      setCanUndo(true)
    },
    []
  )

  const reviewFrontCard = useCallback(
    (decision: PrDecision, source: ChangeSource) => {
      const frontId = deckValueRef.current.order[0]
      if (!frontId) return
      if (decision === "approved") {
        triggerExitGhost(frontId, "approve")
      } else if (decision === "changes") {
        triggerExitGhost(frontId, "changes")
      }
      withSource(source, () => {
        deckControllerRef.current?.reviewPR(frontId, decision)
      })
    },
    [triggerExitGhost]
  )

  const handleCardPointerDown = useCallback(
    (prId: string, depth: number, event: ReactPointerEvent<HTMLElement>) => {
      if (depth !== 0) return
      if (event.pointerType === "mouse" && event.button !== 0) return
      const target = event.target as Element | null
      if (target?.closest("button, a, input, select, [data-no-drag]")) return

      activeDragRef.current?.cleanup()

      const el = event.currentTarget
      const win = el.ownerDocument.defaultView ?? window
      const startX = event.clientX
      const startY = event.clientY
      const pointerId = event.pointerId
      const pointerType = event.pointerType || "mouse"

      try {
        el.setPointerCapture(pointerId)
      } catch {}

      const resetVisuals = () => {
        el.removeAttribute("data-dragging")
        el.removeAttribute("data-intent")
        el.style.setProperty("--drag-x", "0px")
        el.style.setProperty("--drag-y", "0px")
        el.style.setProperty("--drag-rot", "0deg")
        el.style.setProperty("--drag-progress", "0")
      }

      const detach = () => {
        win.removeEventListener("pointermove", onPointerMove)
        win.removeEventListener("pointerup", onPointerUp)
        win.removeEventListener("pointercancel", onPointerCancel)
        win.removeEventListener("keydown", onKeyDown)
        el.removeEventListener("lostpointercapture", onLostCapture)
        try {
          if (el.hasPointerCapture?.(pointerId)) {
            el.releasePointerCapture(pointerId)
          }
        } catch {}
      }

      const finish = (commit: boolean) => {
        const current = activeDragRef.current
        if (!current) return
        activeDragRef.current = null
        detach()
        const { intent, dx, dy, rot } = current
        resetVisuals()
        setDragIntent(null)

        if (!commit || !intent) return
        const source = sourceFromPointer(pointerType)
        if (intent === "approve") {
          triggerExitGhost(prId, "approve", dx, dy, rot)
          withSource(source, () => {
            deckControllerRef.current?.reviewPR(prId, "approved")
          })
        } else if (intent === "changes") {
          triggerExitGhost(prId, "changes", dx, dy, rot)
          withSource(source, () => {
            deckControllerRef.current?.reviewPR(prId, "changes")
          })
        } else {
          withSource(source, () => {
            deckControllerRef.current?.reviewPR(prId, "deferred")
          })
        }
      }

      const onPointerMove = (moveEvent: PointerEvent) => {
        const current = activeDragRef.current
        if (!current || moveEvent.pointerId !== current.pointerId) return
        const dx = moveEvent.clientX - current.startX
        const dy = moveEvent.clientY - current.startY
        if (Math.hypot(dx, dy) < 3) return

        const rot = Math.max(-18, Math.min(18, dx * 0.055))
        const intent = resolveDragIntent(dx, dy)
        const progress = Math.min(
          1,
          Math.max(
            Math.abs(dx) / HORIZONTAL_THRESHOLD,
            Math.max(0, dy) / VERTICAL_THRESHOLD
          )
        )

        current.dx = dx
        current.dy = dy
        current.rot = rot

        el.setAttribute("data-dragging", "")
        el.style.setProperty("--drag-x", `${dx.toFixed(1)}px`)
        el.style.setProperty("--drag-y", `${dy.toFixed(1)}px`)
        el.style.setProperty("--drag-rot", `${rot.toFixed(2)}deg`)
        el.style.setProperty("--drag-progress", progress.toFixed(3))

        if (intent) {
          el.setAttribute("data-intent", intent)
        } else {
          el.removeAttribute("data-intent")
        }

        if (intent !== current.intent) {
          current.intent = intent
          setDragIntent(intent)
        }
      }

      const onPointerUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return
        finish(true)
      }

      const onPointerCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return
        finish(false)
      }

      const onLostCapture = () => {
        finish(false)
      }

      const onKeyDown = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key !== "Escape") return
        keyEvent.preventDefault()
        keyEvent.stopPropagation()
        finish(false)
      }

      activeDragRef.current = {
        pointerId,
        pointerType,
        prId,
        el,
        startX,
        startY,
        dx: 0,
        dy: 0,
        rot: 0,
        intent: null,
        cleanup: () => finish(false),
      }

      win.addEventListener("pointermove", onPointerMove)
      win.addEventListener("pointerup", onPointerUp)
      win.addEventListener("pointercancel", onPointerCancel)
      win.addEventListener("keydown", onKeyDown)
      el.addEventListener("lostpointercapture", onLostCapture)
    },
    [triggerExitGhost]
  )

  const runAgentPreReview = useCallback(async () => {
    const start = performance.now()
    const current = deckValueRef.current
    const steps: AgentStep[] = []

    const safePrs = PR_CARDS.filter((card) => {
      const dec = current.decisions[card.id]
      return card.risk === "low" && (dec === "pending" || dec === "deferred")
    })

    for (const pr of safePrs) {
      steps.push({
        ref: "Stacked PR Deck",
        action: "reviewPR",
        args: [pr.id, "approved"],
      })
    }

    const highRiskPr = PR_CARDS.find((card) => card.risk === "high")
    if (highRiskPr) {
      const highDecision = current.decisions[highRiskPr.id]
      if (highDecision === "pending" || highDecision === "deferred") {
        steps.push({
          ref: "Stacked PR Deck",
          action: "bringToFront",
          args: [highRiskPr.id],
        })
      }
    }

    if (steps.length === 0) {
      setStatus({
        text: "All low-risk PRs are already reviewed · Reset deck to replay.",
        kind: "idle",
      })
      return
    }

    const result = await agent.act({ steps })
    const durationMs = Math.max(1, Math.round(performance.now() - start))

    if (result.ok) {
      setStatus({
        text: `Agent approved ${safePrs.length} safe PR${safePrs.length === 1 ? "" : "s"} in ${durationMs}ms · Surfaced #216 Migrate webhook signer for human security judgment.`,
        kind: "agent",
      })
    } else {
      setStatus({
        text: result.error?.message ?? "Agent pre-review failed.",
        kind: "error",
      })
    }
  }, [agent])

  const runUndoAgentOnly = useCallback(async () => {
    const history = historyRef.current
    if (!history) return
    const agentCount = history
      .entries()
      .filter((entry) => entry.source === "agent" && !entry.reverted).length
    const start = performance.now()
    const failed = await history.undoSource("agent")
    const durationMs = Math.max(1, Math.round(performance.now() - start))
    const humanKept = history
      .entries()
      .filter((entry) => entry.source !== "agent" && !entry.reverted).length

    setStatus({
      text:
        failed.length === 0
          ? `Reverted ${agentCount} agent review${agentCount === 1 ? "" : "s"} in ${durationMs}ms · ${humanKept} human review${humanKept === 1 ? "" : "s"} preserved.`
          : `Reverted with ${failed.length} skipped item(s).`,
      kind: failed.length === 0 ? "undo" : "error",
    })
  }, [])

  const resetDeck = useCallback(() => {
    activeDragRef.current?.cleanup()
    const initial = createInitialDeckValue()
    deckValueRef.current = initial
    setDeckValue(initial)
    setLayout("stack")
    layoutRef.current = "stack"
    setCanUndo(false)
    setExitingCard(null)

    syncingRef.current = true
    try {
      for (const card of PR_CARDS) {
        decisionControllers[card.id].setValue("pending", {
          reason: "imperative",
        })
      }
    } finally {
      syncingRef.current = false
    }

    deckControllerRef.current?.reset(initial)
    historyRef.current?.clear()
    setHistoryEntries([])
    setStatus({
      text: "Deck reset · 5 PR cards stacked and ready for review.",
      kind: "idle",
    })
  }, [decisionControllers])

  const handleWrapperKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
        return
      }
      const target = event.target as HTMLElement | null
      if (
        target?.closest(
          'input, textarea, select, [role="listbox"], [role="option"], [contenteditable="true"]'
        )
      ) {
        return
      }
      if (event.key === "f" || event.key === "F") {
        event.preventDefault()
        const nextLayout: DeckLayout =
          layoutRef.current === "stack" ? "fan" : "stack"
        withSource("keyboard", () => {
          deckControllerRef.current?.setLayout(nextLayout)
        })
        return
      }
      if (event.key === "z" || event.key === "Z") {
        if (!deckControllerRef.current?.canUndo()) return
        event.preventDefault()
        withSource("keyboard", () => {
          deckControllerRef.current?.undoReview()
        })
      }
    },
    []
  )

  const latestSourceByPr = useMemo(() => {
    const map: Record<string, "agent" | "human"> = {}
    for (const entry of historyEntries) {
      if (entry.reverted) continue
      const match = PR_CARDS.find(
        (pr) => entry.label === `Review #${pr.number} ${pr.title}`
      )
      if (match) {
        map[match.id] = entry.source === "agent" ? "agent" : "human"
      }
    }
    return map
  }, [historyEntries])

  const activeAgentEntries = historyEntries.filter(
    (entry) => entry.source === "agent" && !entry.reverted
  ).length
  const approvedCount = PR_CARDS.filter(
    (pr) => deckValue.decisions[pr.id] === "approved"
  ).length
  const changesCount = PR_CARDS.filter(
    (pr) => deckValue.decisions[pr.id] === "changes"
  ).length
  const frontId = deckValue.order[0] ?? null

  return (
    <div className="demo-pr-deck" onKeyDown={handleWrapperKeyDown}>
      <div className="pd-frame">
        <header className="pd-header">
          <div className="pd-title-group">
            <span className="pd-index">{meta.number}</span>
            <h2 className="pd-heading">{meta.title}</h2>
          </div>

          <div className="pd-counters" aria-label="Pull request review counters">
            <span className="pd-counter-pill">
              <strong>{deckValue.order.length}</strong> in stack
            </span>
            <span className="pd-counter-pill" data-tone="emerald">
              <strong>{approvedCount}</strong> approved
            </span>
            <span className="pd-counter-pill" data-tone="amber">
              <strong>{changesCount}</strong> changes
            </span>
          </div>
        </header>

        <div className="pd-layout-row">
          <SegmentedControl
            aria-label="Deck Layout"
            value={layout}
            onValueChange={(next, details) => {
              if (next !== "stack" && next !== "fan") return
              withSource(details.source, () => {
                deckControllerRef.current?.setLayout(next)
              })
            }}
            className="pd-layout-toggle"
          >
            <SegmentedControlIndicator className="pd-layout-indicator" />
            <SegmentedControlItem value="stack" className="pd-layout-pill">
              Stack View
            </SegmentedControlItem>
            <SegmentedControlItem value="fan" className="pd-layout-pill">
              Fan Out
            </SegmentedControlItem>
          </SegmentedControl>
        </div>

        <PrDeck
          aria-label="Stacked PR Deck"
          value={deckValue}
          layout={layout}
          items={PR_CARDS}
          deckRef={deckControllerRef}
          onValueChange={handleDeckValueChange}
          onLayoutChange={handleDeckLayoutChange}
          className="pd-deck-root"
        >
          {({ order, decisions, layout: activeLayout }) => (
            <div
              className="pd-stage-shell"
              data-drag-intent={dragIntent ?? undefined}
            >
              <span className="pd-edge-cue pd-edge-cue-left" aria-hidden="true">
                ← Changes
              </span>
              <span className="pd-edge-cue pd-edge-cue-right" aria-hidden="true">
                Approve →
              </span>
              <span className="pd-edge-cue pd-edge-cue-down" aria-hidden="true">
                ↓ Send to Back
              </span>

              <PrDeckStage
                aria-label="Active Pull Request Stack"
                className="pd-stage"
              >
                {order.length === 0 ? (
                  <div className="pd-empty-card" role="status">
                    <h3 className="pd-empty-title">All 5 Pull Requests Reviewed</h3>
                    <p className="pd-empty-desc">
                      {approvedCount} approved · {changesCount} requested changes.
                      Press Z to undo or reset the stack.
                    </p>
                  </div>
                ) : (
                  order.map((prId, depth) => {
                    const pr = PR_BY_ID[prId]
                    if (!pr) return null
                    const decision = decisions[prId] ?? "pending"

                    return (
                      <PrDeckCard
                        key={prId}
                        value={prId}
                        depth={depth}
                        data-risk={pr.risk}
                        aria-label={`PR #${pr.number} ${pr.title}, ${pr.riskLabel}${depth === 0 ? ", front card" : ""}`}
                        onPointerDown={(event) =>
                          handleCardPointerDown(prId, depth, event)
                        }
                        className="pd-card"
                      >
                        {renderCardInner(pr, depth, decision, false)}
                      </PrDeckCard>
                    )
                  })
                )}

                {exitingCard ? (
                  <div
                    ref={syncExitGhostRef}
                    className="pd-card-ghost"
                    data-risk={exitingCard.pr.risk}
                    data-exit-intent={exitingCard.intent}
                    data-layout={activeLayout}
                    aria-hidden="true"
                  >
                    {renderCardInner(exitingCard.pr, 0, "pending", true)}
                  </div>
                ) : null}
              </PrDeckStage>
            </div>
          )}
        </PrDeck>

        <div className="pd-dock" aria-label="Deck Review Controls">
          <div className="pd-dock-group">
            <Button
              className="pd-btn pd-btn-changes"
              aria-label="Request Changes"
              disabled={!frontId}
              focusableWhenDisabled
              onClick={(_event, { source }) =>
                reviewFrontCard("changes", source)
              }
            >
              <span className="pd-kbd" aria-hidden="true">
                ←
              </span>
              Changes
            </Button>

            <Button
              className="pd-btn"
              aria-label="Defer to Back"
              disabled={deckValue.order.length < 2}
              focusableWhenDisabled
              onClick={(_event, { source }) =>
                reviewFrontCard("deferred", source)
              }
            >
              <span className="pd-kbd" aria-hidden="true">
                ↓
              </span>
              Defer
            </Button>

            <Button
              className="pd-btn pd-btn-approve"
              aria-label="Approve Front PR"
              disabled={!frontId}
              focusableWhenDisabled
              onClick={(_event, { source }) =>
                reviewFrontCard("approved", source)
              }
            >
              <span className="pd-kbd" aria-hidden="true">
                →
              </span>
              Approve
            </Button>

            <Button
              className="pd-btn"
              aria-label="Undo Last Review"
              disabled={!canUndo}
              focusableWhenDisabled
              onClick={(_event, { source }) =>
                withSource(source, () => {
                  deckControllerRef.current?.undoReview()
                })
              }
            >
              <span className="pd-kbd" aria-hidden="true">
                Z
              </span>
              Undo
            </Button>
          </div>

          <span className="pd-dock-sep" aria-hidden="true" />

          <div className="pd-dock-group" data-agent-hidden="">
            <Button
              className="pd-btn pd-btn-agent"
              onClick={() => runAgentPreReview()}
            >
              Agent: Pre-Review Safe PRs
            </Button>

            <Button
              className="pd-btn pd-btn-undo-agent"
              disabled={activeAgentEntries === 0}
              focusableWhenDisabled
              onClick={() => runUndoAgentOnly()}
            >
              Undo ONLY Agent ({activeAgentEntries})
            </Button>

            <Button className="pd-btn" onClick={resetDeck}>
              Reset
            </Button>
          </div>
        </div>

        <div className="pd-status-bar">
          <div className="pd-status-msg" data-kind={status.kind} role="status">
            <span className="pd-status-dot" aria-hidden="true" />
            <span>{status.text}</span>
          </div>
          <span className="pd-shortcut-hint">
            ↑↓ cycle · ← changes · → approve · F fan · Z undo
          </span>
        </div>
      </div>

      <section
        ref={ledgerRef}
        className="pd-ledger"
        aria-label="Pull Request Review Queue"
      >
        {PR_CARDS.map((pr) => {
          const decision = deckValue.decisions[pr.id] ?? "pending"
          const isFront = frontId === pr.id
          const provenance =
            decision !== "pending" ? latestSourceByPr[pr.id] ?? "human" : null

          return (
            <div
              key={pr.id}
              className="pd-ledger-item"
              data-front={isFront ? "" : undefined}
              data-decision={decision}
              data-risk={pr.risk}
            >
              <div className="pd-ledger-top">
                <Button
                  className="pd-ledger-focus"
                  aria-label={`Focus PR #${pr.number}`}
                  onClick={(_event, { source }) =>
                    withSource(source, () => {
                      deckControllerRef.current?.bringToFront(pr.id)
                    })
                  }
                >
                  #{pr.number}
                </Button>
                {provenance ? (
                  <span className="pd-source-tag" data-source={provenance}>
                    {provenance === "agent" ? "AI" : "HUMAN"}
                  </span>
                ) : (
                  <span className="pd-risk-badge" data-risk={pr.risk}>
                    {pr.risk === "high" ? "SEC" : pr.risk}
                  </span>
                )}
              </div>

              <span className="pd-ledger-title">{pr.title}</span>

              <Select<PrDecision>
                controller={decisionControllers[pr.id]}
                value={decision}
                items={DECISION_OPTIONS}
                onValueChange={(nextDecision) =>
                  handleLedgerDecisionChange(pr.id, nextDecision)
                }
              >
                <SelectLabel className="pd-sr-only">
                  Review #{pr.number} {pr.title}
                </SelectLabel>
                <SelectTrigger className="pd-ledger-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="pd-ledger-popover">
                  {DECISION_OPTIONS.map((option) => (
                    <SelectItem
                      key={option.value}
                      value={option.value}
                      className="pd-ledger-option"
                    >
                      <SelectItemText>{option.label}</SelectItemText>
                      <SelectItemIndicator />
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )
        })}
      </section>
    </div>
  )
}
