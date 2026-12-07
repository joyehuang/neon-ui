"use client"

import type { ChangeSource } from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  createHistory,
  type HistoryEntry,
} from "@ui-sdk/react/history"
import { withSource } from "@ui-sdk/react/observe"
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
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import {
  CARD_BY_ID,
  cloneDeckValue,
  createInitialDeckValue,
  getPendingCards,
  REVIEW_CARDS,
  type CardDecision,
  type DeckValue,
  type ReviewCard,
} from "./data"
import {
  ReviewDeck,
  ReviewDeckCard,
  ReviewDeckDrawer,
  ReviewDeckEmpty,
  ReviewDeckStack,
} from "./parts"
import {
  createReviewDeckController,
  type ReviewDeckChangeDetails,
} from "./review-deck"
import "./styles.css"

export const meta = {
  id: "19-review-deck",
  number: "X2",
  title: "AI Code Review · Swipe Deck",
  subtitle:
    "Physical letterpress index-card stack for blazing through AI code review patches with 60fps drag physics, ink stamps, keyboard blitzing, deterministic focus recovery, and surgical agent-only undo.",
  inspiredBy: "Tinder Physics · Linear · Craft Index Cards",
  uiSdkBehaviors: [
    "definePrimitive",
    "createFocusRecovery",
    "createUndoStack",
    "createHistory",
    "undoSource",
  ],
  agentHighlight:
    "Agent: Auto-Apply Safe sweeps low-risk patches in 1 agent.act() call and halts cleanly on high-risk SECURITY patches for human review; Undo Agent Only uses undoSource('agent') to restore only AI patches while preserving every human swipe.",
} as const

type FlyingGhost = {
  key: number
  card: ReviewCard
  decision: "applied" | "dismissed"
  fromX: number
  fromY: number
  fromRot: number
  byAgent: boolean
}

type StatusTone = "idle" | "apply" | "dismiss" | "ask" | "agent" | "halt" | "undo"

type DeckBanner = {
  text: string
  tone: StatusTone
}

const DECISION_OPTIONS: readonly { value: CardDecision; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "applied", label: "Applied" },
  { value: "dismissed", label: "Dismissed" },
]

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [deckController] = useState(() => createReviewDeckController())

  const [decisions, setDecisions] = useState<DeckValue>(() =>
    createInitialDeckValue()
  )
  const [askedId, setAskedId] = useState<string | null>(null)
  const [decisionSources, setDecisionSources] = useState<
    Record<string, "human" | "agent">
  >({})
  const [historyEntries, setHistoryEntries] = useState<readonly HistoryEntry[]>(
    []
  )
  const [haltedCardId, setHaltedCardId] = useState<string | null>(null)
  const [restoredCardId, setRestoredCardId] = useState<string | null>(null)
  const [ghost, setGhost] = useState<FlyingGhost | null>(null)
  const [banner, setBanner] = useState<DeckBanner>({
    text: "Drag the top card or press → Apply · ← Dismiss · ↑ Ask · Z Undo",
    tone: "idle",
  })

  const decisionsRef = useRef(decisions)
  decisionsRef.current = decisions
  const ledgerRef = useRef<HTMLDivElement | null>(null)
  const ghostRef = useRef<HTMLDivElement | null>(null)
  const ghostSeqRef = useRef(0)
  const ghostTimerRef = useRef<number | null>(null)
  const restoreTimerRef = useRef<number | null>(null)
  const syncingRef = useRef(false)
  const historyRef = useRef<ReturnType<typeof createHistory> | null>(null)

  const ledgerControllers = useMemo(
    () =>
      Object.fromEntries(
        REVIEW_CARDS.map((card) => [
          card.id,
          createSelectController<CardDecision>(),
        ])
      ) as Record<string, SelectController<CardDecision>>,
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
      if (ghostTimerRef.current !== null) {
        window.clearTimeout(ghostTimerRef.current)
      }
      if (restoreTimerRef.current !== null) {
        window.clearTimeout(restoreTimerRef.current)
      }
    }
  }, [])

  useLayoutEffect(() => {
    const el = ghostRef.current
    if (!el || !ghost) return
    el.style.setProperty("--fly-from-x", `${ghost.fromX}px`)
    el.style.setProperty("--fly-from-y", `${ghost.fromY}px`)
    el.style.setProperty("--fly-from-rot", `${ghost.fromRot.toFixed(2)}deg`)
  }, [ghost])

  const launchGhost = useCallback(
    (
      card: ReviewCard,
      decision: "applied" | "dismissed",
      fromX: number,
      fromY: number,
      fromRot: number,
      byAgent: boolean
    ) => {
      if (ghostTimerRef.current !== null) {
        window.clearTimeout(ghostTimerRef.current)
      }
      ghostSeqRef.current += 1
      setGhost({
        key: ghostSeqRef.current,
        card,
        decision,
        fromX,
        fromY,
        fromRot,
        byAgent,
      })
      ghostTimerRef.current = window.setTimeout(() => {
        setGhost(null)
        ghostTimerRef.current = null
      }, 360)
    },
    []
  )

  const markRestored = useCallback((cardId: string | null) => {
    if (restoreTimerRef.current !== null) {
      window.clearTimeout(restoreTimerRef.current)
    }
    setRestoredCardId(cardId)
    if (cardId) {
      restoreTimerRef.current = window.setTimeout(() => {
        setRestoredCardId(null)
        restoreTimerRef.current = null
      }, 360)
    }
  }, [])

  const syncLedgerControllers = useCallback(
    (prev: DeckValue, next: DeckValue, source: ChangeSource) => {
      syncingRef.current = true
      try {
        for (const card of REVIEW_CARDS) {
          const prevVal = prev[card.id] ?? "pending"
          const nextVal = next[card.id] ?? "pending"
          if (prevVal !== nextVal) {
            const reason = source === "agent" ? "imperative" : "item-press"
            withSource(source, () => {
              ledgerControllers[card.id].setValue(nextVal, { reason })
            })
          }
        }
      } finally {
        syncingRef.current = false
      }
    },
    [ledgerControllers]
  )

  const handleDeckValueChange = useCallback(
    (nextValue: DeckValue, details: ReviewDeckChangeDetails) => {
      const prev = decisionsRef.current
      const cloned = cloneDeckValue(nextValue)
      decisionsRef.current = cloned
      setDecisions(cloned)

      if (details.reason === "reset") {
        syncLedgerControllers(prev, cloned, details.source)
        historyRef.current?.clear()
        setHistoryEntries([])
        setDecisionSources({})
        setHaltedCardId(null)
        setGhost(null)
        markRestored(null)
        setBanner({
          text: "Deck reset · all 8 code review patches back on the table.",
          tone: "idle",
        })
        return
      }

      syncLedgerControllers(prev, cloned, details.source)

      setDecisionSources((prevSources) => {
        const updated = { ...prevSources }
        const tag: "human" | "agent" =
          details.source === "agent" ? "agent" : "human"
        for (const card of REVIEW_CARDS) {
          const oldD = prev[card.id] ?? "pending"
          const newD = cloned[card.id] ?? "pending"
          if (oldD !== newD) {
            if (newD === "pending") {
              delete updated[card.id]
            } else {
              updated[card.id] = tag
            }
          }
        }
        return updated
      })

      if (details.reason === "auto-apply") {
        const appliedIds = details.appliedIds ?? []
        const firstApplied = appliedIds[0] ? CARD_BY_ID[appliedIds[0]] : null
        if (firstApplied) {
          launchGhost(firstApplied, "applied", 36, -6, 3, true)
        }
        const haltedCard = details.haltedOn ? CARD_BY_ID[details.haltedOn] : null
        setHaltedCardId(details.haltedOn ?? null)
        if (haltedCard) {
          setBanner({
            text: `Agent applied ${appliedIds.length} safe patch${appliedIds.length === 1 ? "" : "es"} · halted on SECURITY ${haltedCard.filePath}:${haltedCard.line}`,
            tone: "halt",
          })
        } else {
          setBanner({
            text: `Agent auto-applied ${appliedIds.length} low-risk patch${appliedIds.length === 1 ? "" : "es"}.`,
            tone: "agent",
          })
        }
        return
      }

      if (details.reason === "undo") {
        setHaltedCardId(null)
        markRestored(details.restoredId ?? null)
        const restored = details.restoredId ? CARD_BY_ID[details.restoredId] : null
        setBanner({
          text: restored
            ? `Undid last swipe · ${restored.code} back on top of deck.`
            : "Undid last deck change.",
          tone: "undo",
        })
        return
      }

      const changedCard = details.cardId ? CARD_BY_ID[details.cardId] : null
      if (
        changedCard &&
        (details.decision === "applied" || details.decision === "dismissed")
      ) {
        if (haltedCardId === changedCard.id) {
          setHaltedCardId(null)
        }
        const offset = details.dragOffset
        launchGhost(
          changedCard,
          details.decision,
          offset?.x ?? (details.decision === "applied" ? 28 : -28),
          offset?.y ?? -4,
          offset?.rot ?? (details.decision === "applied" ? 3 : -3),
          details.source === "agent"
        )
        setBanner({
          text:
            details.decision === "applied"
              ? `Applied ${changedCard.code} (${changedCard.filePath}:${changedCard.line})`
              : `Dismissed ${changedCard.code} (${changedCard.filePath}:${changedCard.line})`,
          tone: details.decision === "applied" ? "apply" : "dismiss",
        })
      }
    },
    [haltedCardId, launchGhost, markRestored, syncLedgerControllers]
  )

  const handleAskedIdChange = useCallback((nextAsked: string | null) => {
    setAskedId(nextAsked)
    if (nextAsked) {
      const card = CARD_BY_ID[nextAsked]
      if (card) {
        setBanner({
          text: `Inspecting AI rationale for ${card.code} · press Esc or ArrowDown to close.`,
          tone: "ask",
        })
      }
    }
  }, [])

  const handleLedgerDecisionChange = useCallback(
    (
      cardId: string,
      nextDecision: CardDecision | null,
      details: { source: ChangeSource }
    ) => {
      if (syncingRef.current || !nextDecision) return
      const current = decisionsRef.current
      if ((current[cardId] ?? "pending") === nextDecision) return
      const updated = cloneDeckValue(current)
      updated[cardId] = nextDecision
      decisionsRef.current = updated
      setDecisions(updated)
      setDecisionSources((prev) => {
        const next = { ...prev }
        if (nextDecision === "pending") {
          delete next[cardId]
        } else {
          next[cardId] = details.source === "agent" ? "agent" : "human"
        }
        return next
      })
      if (nextDecision === "pending") {
        setAskedId(null)
        markRestored(cardId)
      }
    },
    [markRestored]
  )

  const pendingCards = useMemo(
    () => getPendingCards(decisions, REVIEW_CARDS),
    [decisions]
  )
  const visibleStack = pendingCards.slice(0, 4)
  const topCard = pendingCards[0] ?? null

  const appliedCount = useMemo(
    () => REVIEW_CARDS.filter((c) => decisions[c.id] === "applied").length,
    [decisions]
  )
  const dismissedCount = useMemo(
    () => REVIEW_CARDS.filter((c) => decisions[c.id] === "dismissed").length,
    [decisions]
  )
  const triagedCount = appliedCount + dismissedCount

  const activeAgentEntries = useMemo(
    () =>
      historyEntries.filter(
        (entry) => entry.source === "agent" && !entry.reverted
      ).length,
    [historyEntries]
  )

  const runAgentAutoApply = useCallback(async () => {
    const start = performance.now()
    const result = await agent.act({
      steps: [{ ref: "AI Code Review Deck", action: "autoApplySafe" }],
    })
    const durationMs = Math.max(1, Math.round(performance.now() - start))
    const stepResult = result.steps[0]?.result as
      | { applied: string[]; haltedOn: string | null }
      | undefined

    if (result.ok && stepResult) {
      const haltedCard = stepResult.haltedOn
        ? CARD_BY_ID[stepResult.haltedOn]
        : null
      if (stepResult.applied.length === 0 && haltedCard) {
        setHaltedCardId(haltedCard.id)
        setBanner({
          text: `Halted in ${durationMs}ms · top card ${haltedCard.code} is SECURITY (human sign-off required).`,
          tone: "halt",
        })
      } else if (haltedCard) {
        setHaltedCardId(haltedCard.id)
        setBanner({
          text: `Agent applied ${stepResult.applied.length} safe patch${stepResult.applied.length === 1 ? "" : "es"} in ${durationMs}ms · halted at ${haltedCard.code} SECURITY.`,
          tone: "halt",
        })
      } else if (stepResult.applied.length === 0) {
        setBanner({
          text: "No remaining low-risk patches to auto-apply.",
          tone: "idle",
        })
      }
    }
  }, [agent])

  const runUndoAgentOnly = useCallback(async () => {
    const history = historyRef.current
    if (!history) return
    const agentCountBefore = history
      .entries()
      .filter((entry) => entry.source === "agent" && !entry.reverted).length
    if (agentCountBefore === 0) {
      setBanner({
        text: "No agent patches to revert.",
        tone: "idle",
      })
      return
    }
    const start = performance.now()
    const failed = await history.undoSource("agent")
    const durationMs = Math.max(1, Math.round(performance.now() - start))
    setHaltedCardId(null)
    const humanKept = Object.values(decisionsRef.current).filter(
      (d) => d !== "pending"
    ).length
    setBanner({
      text:
        failed.length === 0
          ? `Restored ${agentCountBefore} agent patch${agentCountBefore === 1 ? "" : "es"} in ${durationMs}ms · preserved ${humanKept} human swipe${humanKept === 1 ? "" : "s"}.`
          : `Reverted with ${failed.length} skipped item(s).`,
      tone: "undo",
    })
  }, [])

  const canUndo = triagedCount > 0 || historyEntries.some((e) => !e.reverted)

  return (
    <div className="demo-review-deck">
      <header className="rd-masthead">
        <div className="rd-masthead-left">
          <span className="rd-index-tag">SPECIMEN X2</span>
          <h1 className="rd-title">AI Code Review · Swipe Deck</h1>
          <span className="rd-hint-line">
            Drag cards directly or blitz with ← / ↑ / → / Z
          </span>
        </div>

        <div className="rd-metrics" aria-label="Deck triage metrics">
          <div className="rd-metric">
            <span className="rd-metric-label">Deck</span>
            <span className="rd-metric-value">
              {pendingCards.length} / {REVIEW_CARDS.length}
            </span>
          </div>
          <span className="rd-metric-sep" aria-hidden="true" />
          <div className="rd-metric" data-tone="apply">
            <span className="rd-metric-label">Applied</span>
            <span className="rd-metric-value">{appliedCount}</span>
          </div>
          <span className="rd-metric-sep" aria-hidden="true" />
          <div className="rd-metric" data-tone="dismiss">
            <span className="rd-metric-label">Dismissed</span>
            <span className="rd-metric-value">{dismissedCount}</span>
          </div>
        </div>
      </header>

      <div
        className="rd-status-strip"
        role="status"
        aria-label="Deck status"
        data-tone={banner.tone}
      >
        <span className="rd-status-dot" aria-hidden="true" />
        <span className="rd-status-text">{banner.text}</span>
      </div>

      <ReviewDeck
        className="rd-deck-region"
        aria-label="AI Code Review Deck"
        controller={deckController}
        value={decisions}
        onValueChange={handleDeckValueChange}
        askedId={askedId}
        onAskedIdChange={handleAskedIdChange}
      >
        <div className="rd-table-stage">
          <div className="rd-cue-top" aria-hidden="true">
            <span className="rd-cue-pill" data-cue="ask">
              ↑ Ask Follow-up
            </span>
          </div>

          <div className="rd-stage-row">
            <div className="rd-cue-side rd-cue-left" aria-hidden="true">
              <span className="rd-cue-arrow">←</span>
              <span className="rd-cue-label">Dismiss</span>
            </div>

            <div className="rd-stack-shell">
              <ReviewDeckStack
                className="rd-stack"
                aria-label="Pending review patches"
              >
                {visibleStack.map((card, depth) => {
                  const isTop = depth === 0
                  const cardIndex =
                    REVIEW_CARDS.findIndex((c) => c.id === card.id) + 1
                  const isHalted = haltedCardId === card.id
                  const isRestored = isTop && restoredCardId === card.id

                  return (
                    <ReviewDeckCard
                      key={card.id}
                      value={card.id}
                      depth={depth}
                      className="rd-card"
                      aria-label={`${card.code}: ${card.title} (${card.severity})`}
                      data-severity={card.severity}
                      data-halted={isHalted ? "" : undefined}
                      data-restored={isRestored ? "" : undefined}
                    >
                      <div className="rd-card-top-rule" aria-hidden="true" />

                      <div
                        className="rd-stamp rd-stamp-apply"
                        aria-hidden="true"
                      >
                        APPLY PATCH
                      </div>
                      <div
                        className="rd-stamp rd-stamp-dismiss"
                        aria-hidden="true"
                      >
                        DISMISS
                      </div>
                      <div className="rd-stamp rd-stamp-ask" aria-hidden="true">
                        ASK AGENT
                      </div>

                      <div className="rd-card-head">
                        <div className="rd-card-badges">
                          <span className="rd-card-code">{card.code}</span>
                          <span
                            className="rd-severity-tag"
                            data-severity={card.severity}
                          >
                            {card.severity}
                          </span>
                          {isHalted && (
                            <span className="rd-halted-chip">
                              HALTED · HUMAN REVIEW
                            </span>
                          )}
                        </div>
                        <span className="rd-card-counter">
                          {String(cardIndex).padStart(2, "0")} /{" "}
                          {String(REVIEW_CARDS.length).padStart(2, "0")}
                        </span>
                      </div>

                      <div className="rd-card-title-block">
                        <h2 className="rd-card-title">{card.title}</h2>
                        <div className="rd-file-row">
                          <code className="rd-file-path">
                            {card.filePath}
                            <span className="rd-file-line">:{card.line}</span>
                          </code>
                          <span className="rd-confidence">{card.confidence}</span>
                        </div>
                      </div>

                      <div
                        className="rd-diff-block"
                        aria-label={`Code diff for ${card.filePath}`}
                      >
                        {card.diff.map((line, lineIdx) => (
                          <div
                            key={`${card.id}-${lineIdx}`}
                            className="rd-diff-line"
                            data-kind={line.kind}
                          >
                            <span className="rd-diff-ln" aria-hidden="true">
                              {line.lineNo}
                            </span>
                            <span className="rd-diff-sigil" aria-hidden="true">
                              {line.kind === "add"
                                ? "+"
                                : line.kind === "del"
                                  ? "−"
                                  : " "}
                            </span>
                            <code className="rd-diff-code">{line.text}</code>
                          </div>
                        ))}
                      </div>

                      <p className="rd-card-summary">{card.summary}</p>

                      <ReviewDeckDrawer value={card.id} className="rd-drawer">
                        <div className="rd-drawer-head">
                          <span className="rd-drawer-eyebrow">
                            AI FOLLOW-UP RATIONALE
                          </span>
                          <Button
                            className="rd-drawer-close"
                            data-no-drag=""
                            aria-label={`Close follow-up for ${card.code}`}
                            onClick={() =>
                              deckController.askCard(null, {
                                reason: "item-press",
                              })
                            }
                          >
                            Close
                          </Button>
                        </div>
                        <p className="rd-drawer-body">{card.followUp.rationale}</p>
                        <div className="rd-drawer-meta">
                          <span>
                            <strong>Risk:</strong> {card.followUp.riskNote}
                          </span>
                          <span>
                            <strong>Check:</strong> {card.followUp.verification}
                          </span>
                        </div>
                      </ReviewDeckDrawer>

                      <div className="rd-card-foot" aria-hidden="true">
                        <span className="rd-grip-dots" />
                        <span className="rd-card-foot-note">
                          {isTop
                            ? "Grab anywhere to swipe · ↑ rationale"
                            : `Queued · #${depth + 1} in stack`}
                        </span>
                      </div>
                    </ReviewDeckCard>
                  )
                })}
              </ReviewDeckStack>

              {ghost && (
                <div
                  key={ghost.key}
                  ref={ghostRef}
                  className="rd-ghost-card"
                  data-decision={ghost.decision}
                  aria-hidden="true"
                  data-agent-hidden=""
                >
                  <div className="rd-card-top-rule" />
                  <div
                    className={
                      ghost.decision === "applied"
                        ? "rd-ghost-stamp rd-stamp-apply"
                        : "rd-ghost-stamp rd-stamp-dismiss"
                    }
                  >
                    {ghost.byAgent
                      ? "AGENT APPLIED"
                      : ghost.decision === "applied"
                        ? "APPLY PATCH"
                        : "DISMISS"}
                  </div>
                  <div className="rd-card-head">
                    <div className="rd-card-badges">
                      <span className="rd-card-code">{ghost.card.code}</span>
                      <span
                        className="rd-severity-tag"
                        data-severity={ghost.card.severity}
                      >
                        {ghost.card.severity}
                      </span>
                    </div>
                  </div>
                  <div className="rd-card-title-block">
                    <div className="rd-card-title">{ghost.card.title}</div>
                    <code className="rd-file-path">
                      {ghost.card.filePath}:{ghost.card.line}
                    </code>
                  </div>
                </div>
              )}

              <ReviewDeckEmpty className="rd-empty-summary">
                <span className="rd-empty-eyebrow">DECK TRIAGE COMPLETE</span>
                <h2 className="rd-empty-title">
                  All {REVIEW_CARDS.length} code review patches triaged
                </h2>
                <p className="rd-empty-copy">
                  {appliedCount} patch{appliedCount === 1 ? "" : "es"} queued for
                  merge and {dismissedCount} dismissed. Press{" "}
                  <kbd className="rd-kbd">Z</kbd> to pull back the last card or
                  reset the full stack.
                </p>
                <div className="rd-empty-stats">
                  <div className="rd-empty-stat" data-tone="apply">
                    <span className="rd-empty-stat-num">{appliedCount}</span>
                    <span className="rd-empty-stat-label">Applied</span>
                  </div>
                  <div className="rd-empty-stat" data-tone="dismiss">
                    <span className="rd-empty-stat-num">{dismissedCount}</span>
                    <span className="rd-empty-stat-label">Dismissed</span>
                  </div>
                  <div className="rd-empty-stat" data-tone="agent">
                    <span className="rd-empty-stat-num">
                      {
                        Object.values(decisionSources).filter(
                          (s) => s === "agent"
                        ).length
                      }
                    </span>
                    <span className="rd-empty-stat-label">By Agent</span>
                  </div>
                </div>
                <Button
                  className="rd-reset-primary"
                  onClick={() => deckController.resetDeck()}
                >
                  Reset Deck
                </Button>
              </ReviewDeckEmpty>
            </div>

            <div className="rd-cue-side rd-cue-right" aria-hidden="true">
              <span className="rd-cue-label">Apply</span>
              <span className="rd-cue-arrow">→</span>
            </div>
          </div>
        </div>

        <div className="rd-action-bar" role="group" aria-label="Deck actions">
          <div className="rd-action-group">
            <Button
              className="rd-btn rd-btn-dismiss"
              aria-disabled={!topCard ? "true" : undefined}
              onClick={() => {
                if (!topCard) return
                deckController.decideCard(topCard.id, "dismissed", {
                  reason: "item-press",
                })
              }}
            >
              <span className="rd-btn-key" aria-hidden="true">
                ←
              </span>
              Dismiss
            </Button>

            <Button
              className="rd-btn rd-btn-ask"
              aria-disabled={!topCard ? "true" : undefined}
              data-active={topCard && askedId === topCard.id ? "" : undefined}
              onClick={() => {
                if (!topCard) return
                deckController.askCard(
                  askedId === topCard.id ? null : topCard.id,
                  { reason: "item-press" }
                )
              }}
            >
              <span className="rd-btn-key" aria-hidden="true">
                ↑
              </span>
              Ask
            </Button>

            <Button
              className="rd-btn rd-btn-apply"
              aria-disabled={!topCard ? "true" : undefined}
              onClick={() => {
                if (!topCard) return
                deckController.decideCard(topCard.id, "applied", {
                  reason: "item-press",
                })
              }}
            >
              Apply
              <span className="rd-btn-key" aria-hidden="true">
                →
              </span>
            </Button>

            <Button
              className="rd-btn rd-btn-undo"
              aria-disabled={!canUndo ? "true" : undefined}
              onClick={() => {
                if (!canUndo) return
                deckController.undoLast()
              }}
            >
              Undo (Z)
            </Button>
          </div>

          <span className="rd-bar-divider" aria-hidden="true" />

          <div className="rd-action-group rd-agent-group" data-agent-hidden="">
            <Button
              className="rd-btn rd-btn-agent"
              onClick={runAgentAutoApply}
            >
              Agent: Auto-Apply Safe
            </Button>

            <Button
              className="rd-btn rd-btn-undo-agent"
              aria-disabled={activeAgentEntries === 0 ? "true" : undefined}
              onClick={runUndoAgentOnly}
            >
              Undo Agent Only
              {activeAgentEntries > 0 ? ` (${activeAgentEntries})` : ""}
            </Button>
          </div>
        </div>
      </ReviewDeck>

      <section
        className="rd-ledger-section"
        aria-label="Patch triage ledger"
        ref={ledgerRef}
      >
        <div className="rd-ledger-head">
          <div className="rd-ledger-title-group">
            <span className="rd-ledger-eyebrow">ARCHIVAL PATCH LEDGER</span>
            <span className="rd-ledger-caption">
              Per-patch decision audit tracked by createHistory · Undo Agent Only
              reverts only AGENT rows
            </span>
          </div>
          <div className="rd-ledger-actions" data-agent-hidden="">
            <Button
              className="rd-ledger-reset"
              onClick={() => deckController.resetDeck()}
            >
              Reset All
            </Button>
          </div>
        </div>

        <div className="rd-ledger-grid">
          {REVIEW_CARDS.map((card) => {
            const decision = decisions[card.id] ?? "pending"
            const actor = decisionSources[card.id]
            return (
              <div
                key={card.id}
                className="rd-ledger-row"
                data-decision={decision}
                data-actor={actor ?? "none"}
              >
                <div className="rd-ledger-meta">
                  <div className="rd-ledger-top">
                    <span className="rd-ledger-code">{card.code}</span>
                    <span
                      className="rd-ledger-sev"
                      data-severity={card.severity}
                    >
                      {card.severity}
                    </span>
                    {actor && (
                      <span className="rd-actor-pill" data-actor={actor}>
                        {actor === "agent" ? "AGENT" : "HUMAN"}
                      </span>
                    )}
                  </div>
                  <div className="rd-ledger-name">{card.title}</div>
                  <code className="rd-ledger-file">
                    {card.filePath}:{card.line}
                  </code>
                </div>

                <Select
                  controller={ledgerControllers[card.id]}
                  value={decision}
                  onValueChange={(nextVal, details) =>
                    handleLedgerDecisionChange(card.id, nextVal, details)
                  }
                >
                  <SelectLabel className="rd-sr-only">
                    {card.code} Status
                  </SelectLabel>
                  <SelectTrigger
                    className="rd-ledger-select"
                    data-decision={decision}
                  >
                    <SelectValue placeholder="Pending" />
                  </SelectTrigger>
                  <SelectContent className="rd-ledger-popover">
                    {DECISION_OPTIONS.map((opt) => (
                      <SelectItem
                        key={opt.value}
                        value={opt.value}
                        className="rd-ledger-option"
                      >
                        <SelectItemText>{opt.label}</SelectItemText>
                        <SelectItemIndicator />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
