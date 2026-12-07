"use client"

import type { ChangeSource, TransferLists } from "@ui-sdk/core"
import {
  createAgent,
  type AgentComponent,
  type AgentStep,
} from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  createHistory,
  describeEntry,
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
  createSwitchController,
  Switch,
  SwitchThumb,
  type SwitchController,
} from "@ui-sdk/react/switch"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  LiquidKanban,
  LiquidKanbanAction,
  LiquidKanbanActions,
  LiquidKanbanCard,
  LiquidKanbanContent,
  LiquidKanbanHandle,
  LiquidKanbanLane,
} from "./liquid-kanban-parts"
import "./styles.css"
import {
  CARD_BY_ID,
  CARDS,
  cloneLists,
  findCardLane,
  INITIAL_BOOSTED,
  INITIAL_LISTS,
  LANES,
  moveCardInLists,
  removeCardFromLists,
  ROSTER_LANE_OPTIONS,
  type RosterLaneId,
} from "./types"

export const meta = {
  id: "05-liquid-kanban",
  number: "05",
  title: "Kinetic Fluid Transfer & Swipe Board",
  subtitle:
    "Archival paper flow board with cross-lane drag & keyboard transfer, tactile pigment swipe trays, deterministic focus recovery, and surgical AI-only undo.",
  inspiredBy: "Things 3 · Apple Mail · Craft",
  uiSdkBehaviors: [
    "createTransfer",
    "createSwipeActions",
    "createFocusRecovery",
    "createHistory",
    "undoSource",
  ],
  agentHighlight:
    "Run a multi-card Auto-Triage macro in 1 agent.act() call, edit more cards manually, then click Undo ONLY Agent Moves (undoSource('agent')) to surgically revert AI changes while preserving every human edit.",
} as const

type ArenaMetrics = {
  durationMs: number
  stepCount: number
  status: string
  kind: "idle" | "agent" | "undo" | "error"
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [lists, setLists] = useState<TransferLists>(() =>
    cloneLists(INITIAL_LISTS)
  )
  const [boosted, setBoosted] = useState<string[]>(() => [...INITIAL_BOOSTED])
  const [historyEntries, setHistoryEntries] = useState<readonly HistoryEntry[]>(
    []
  )
  const [historyPref, setHistoryPref] = useState<"auto" | "open" | "closed">(
    "auto"
  )
  const [snapshotOpen, setSnapshotOpen] = useState(false)
  const [snapshotData, setSnapshotData] = useState<AgentComponent[]>([])
  const [metrics, setMetrics] = useState<ArenaMetrics>({
    durationMs: 0,
    stepCount: 0,
    status: "Ready — drag or Space+Arrows to transfer, swipe cards for trays.",
    kind: "idle",
  })

  const listsRef = useRef(lists)
  listsRef.current = lists
  const boostedRef = useRef(boosted)
  boostedRef.current = boosted
  const rosterRef = useRef<HTMLDivElement | null>(null)
  const syncingRef = useRef(false)

  const laneControllers = useMemo(
    () =>
      Object.fromEntries(
        CARDS.map((card) => [card.id, createSelectController<RosterLaneId>()])
      ) as Record<string, SelectController<RosterLaneId>>,
    []
  )

  const boostControllers = useMemo(
    () =>
      Object.fromEntries(
        CARDS.map((card) => [card.id, createSwitchController()])
      ) as Record<string, SwitchController>,
    []
  )

  const historyRef = useRef<ReturnType<typeof createHistory> | null>(null)

  useEffect(() => {
    const history = createHistory(agent, {
      within: () => rosterRef.current,
      keys: ["value", "checked"],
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

  const refreshSnapshot = useCallback(() => {
    setSnapshotData(
      agent
        .snapshot()
        .filter((entry) => !entry.offPage && entry.component !== "more")
    )
  }, [agent])

  useEffect(() => {
    if (snapshotOpen) refreshSnapshot()
  }, [snapshotOpen, lists, boosted, refreshSnapshot])

  const handleBoardListsChange = useCallback(
    (nextLists: TransferLists, details: { source: ChangeSource }) => {
      const prev = listsRef.current
      listsRef.current = nextLists
      setLists(nextLists)

      syncingRef.current = true
      try {
        for (const card of CARDS) {
          const prevLane = findCardLane(prev, card.id)
          const nextLane = findCardLane(nextLists, card.id)
          if (prevLane !== nextLane) {
            const reason =
              details.source === "agent" ? "imperative" : "item-press"
            withSource(details.source, () => {
              laneControllers[card.id].setValue(nextLane, { reason })
            })
          }
        }
      } finally {
        syncingRef.current = false
      }
    },
    [laneControllers]
  )

  const handleBoardBoostChange = useCallback(
    (nextBoosted: string[], details: { source: ChangeSource }) => {
      const prev = boostedRef.current
      boostedRef.current = nextBoosted
      setBoosted(nextBoosted)

      syncingRef.current = true
      try {
        for (const card of CARDS) {
          const wasBoosted = prev.includes(card.id)
          const isBoosted = nextBoosted.includes(card.id)
          if (wasBoosted !== isBoosted) {
            const reason = details.source === "agent" ? "imperative" : "press"
            withSource(details.source, () => {
              boostControllers[card.id].setChecked(isBoosted, { reason })
            })
          }
        }
      } finally {
        syncingRef.current = false
      }
    },
    [boostControllers]
  )

  const handleQuickBoost = useCallback(
    (cardId: string, source: ChangeSource) => {
      const current = boostedRef.current
      const isBoosted = current.includes(cardId)
      const next = isBoosted
        ? current.filter((id) => id !== cardId)
        : [...current, cardId]
      handleBoardBoostChange(next, { source })
    },
    [handleBoardBoostChange]
  )

  const handleQuickArchive = useCallback(
    (cardId: string, source: ChangeSource) => {
      const next = removeCardFromLists(listsRef.current, cardId)
      handleBoardListsChange(next, { source })
    },
    [handleBoardListsChange]
  )

  const handleRosterLaneChange = useCallback(
    (cardId: string, nextLane: RosterLaneId | null) => {
      if (syncingRef.current || !nextLane) return
      const updated = moveCardInLists(listsRef.current, cardId, nextLane, 0)
      listsRef.current = updated
      setLists(updated)
    },
    []
  )

  const handleRosterBoostChange = useCallback(
    (cardId: string, checked: boolean) => {
      if (syncingRef.current) return
      const current = boostedRef.current
      const has = current.includes(cardId)
      if (checked === has) return
      const updated = checked
        ? [...current, cardId]
        : current.filter((id) => id !== cardId)
      boostedRef.current = updated
      setBoosted(updated)
    },
    []
  )

  const runAgentAutoTriage = useCallback(async () => {
    const start = performance.now()
    const current = listsRef.current
    const steps: AgentStep[] = []

    if (findCardLane(current, "token-lattice") !== "orbit") {
      steps.push({
        ref: "Kinetic Sprint Board",
        action: "moveCard",
        args: ["token-lattice", "orbit", 0],
      })
    } else {
      steps.push({
        ref: "Kinetic Sprint Board",
        action: "moveCard",
        args: ["token-lattice", "shipped", 0],
      })
    }

    if (findCardLane(current, "edge-cache") !== "shipped") {
      steps.push({
        ref: "Kinetic Sprint Board",
        action: "moveCard",
        args: ["edge-cache", "shipped", 0],
      })
    } else {
      steps.push({
        ref: "Kinetic Sprint Board",
        action: "moveCard",
        args: ["gpu-blur", "orbit", 0],
      })
    }

    steps.push({
      ref: "Kinetic Sprint Board",
      action: "boostCard",
      args: ["token-lattice", !boostedRef.current.includes("token-lattice")],
    })

    const result = await agent.act({ steps })
    const durationMs = Math.max(1, Math.round(performance.now() - start))

    if (result.ok) {
      setMetrics({
        durationMs,
        stepCount: result.steps.length,
        status: `Auto-Triage ran ${result.steps.length} moves in ${durationMs}ms (source: agent).`,
        kind: "agent",
      })
    } else {
      setMetrics({
        durationMs,
        stepCount: result.steps.length,
        status: result.error?.message ?? "Agent triage step failed.",
        kind: "error",
      })
    }
    if (snapshotOpen) refreshSnapshot()
  }, [agent, refreshSnapshot, snapshotOpen])

  const runUndoAgentOnly = useCallback(async () => {
    const history = historyRef.current
    if (!history) return
    const beforeAgentCount = history
      .entries()
      .filter((entry) => entry.source === "agent" && !entry.reverted).length
    const start = performance.now()
    const failed = await history.undoSource("agent")
    const durationMs = Math.max(1, Math.round(performance.now() - start))
    const humanKept = history
      .entries()
      .filter((entry) => entry.source !== "agent" && !entry.reverted).length

    setMetrics({
      durationMs,
      stepCount: beforeAgentCount,
      status:
        failed.length === 0
          ? `Reverted ${beforeAgentCount} agent change${beforeAgentCount === 1 ? "" : "s"} in ${durationMs}ms · ${humanKept} human edit${humanKept === 1 ? "" : "s"} preserved.`
          : `Reverted with ${failed.length} skipped item(s).`,
      kind: failed.length === 0 ? "undo" : "error",
    })
    if (snapshotOpen) refreshSnapshot()
  }, [refreshSnapshot, snapshotOpen])

  const resetBoard = useCallback(() => {
    const initial = cloneLists(INITIAL_LISTS)
    const initialBoosts = [...INITIAL_BOOSTED]
    listsRef.current = initial
    boostedRef.current = initialBoosts
    setLists(initial)
    setBoosted(initialBoosts)
    historyRef.current?.clear()
    setHistoryEntries([])
    setHistoryPref("auto")
    setSnapshotOpen(false)
    setMetrics({
      durationMs: 0,
      stepCount: 0,
      status: "Board & history reset to archival baseline.",
      kind: "idle",
    })
  }, [])

  const activeAgentEntries = historyEntries.filter(
    (entry) => entry.source === "agent" && !entry.reverted
  ).length
  const activeHumanEntries = historyEntries.filter(
    (entry) => entry.source !== "agent" && !entry.reverted
  ).length
  const archivedCount = CARDS.filter(
    (card) => findCardLane(lists, card.id) === "archived"
  ).length

  const historyOpen =
    historyPref === "open" ||
    (historyPref === "auto" && historyEntries.length > 0)
  const drawerVisible = historyOpen || snapshotOpen || metrics.kind !== "idle"

  return (
    <div className="demo-liquid-kanban">
      <header className="lk-masthead">
        <div className="lk-masthead-title">
          <span className="lk-masthead-index">{meta.number}</span>
          <h2 className="lk-heading">Paper &amp; Ink Flow</h2>
          <span className="lk-masthead-cue" aria-label="Interaction hints">
            Drag card · Space + Arrows · Quick pills / Touch swipe
          </span>
        </div>

        <div className="lk-telemetry-strip" aria-label="Board telemetry summary">
          <span className="lk-metric">
            <span className="lk-metric-label">Intake</span>
            <strong className="lk-metric-val">
              {String(lists.intake?.length ?? 0).padStart(2, "0")}
            </strong>
          </span>
          <span className="lk-metric-sep" aria-hidden="true" />
          <span className="lk-metric">
            <span className="lk-metric-label">Orbit</span>
            <strong className="lk-metric-val">
              {String(lists.orbit?.length ?? 0).padStart(2, "0")}
            </strong>
          </span>
          <span className="lk-metric-sep" aria-hidden="true" />
          <span className="lk-metric">
            <span className="lk-metric-label">Shipped</span>
            <strong className="lk-metric-val">
              {String(lists.shipped?.length ?? 0).padStart(2, "0")}
            </strong>
          </span>
          <span className="lk-metric-sep" aria-hidden="true" />
          <span className="lk-metric" data-highlight="boost">
            <span className="lk-metric-label">Boosted</span>
            <strong className="lk-metric-val">
              {String(boosted.length).padStart(2, "0")}
            </strong>
          </span>
          {archivedCount > 0 ? (
            <>
              <span className="lk-metric-sep" aria-hidden="true" />
              <span className="lk-metric" data-highlight="archived">
                <span className="lk-metric-label">Archived</span>
                <strong className="lk-metric-val">
                  {String(archivedCount).padStart(2, "0")}
                </strong>
              </span>
            </>
          ) : null}
        </div>
      </header>

      <LiquidKanban
        aria-label="Kinetic Sprint Board"
        value={lists}
        boosted={boosted}
        lanes={LANES}
        cards={CARDS}
        onValueChange={handleBoardListsChange}
        onBoostedChange={handleBoardBoostChange}
        className="lk-board"
      >
        {({ lists: liveLists, boosted: liveBoosted, moving }) => (
          <>
            {LANES.map((lane) => {
              const cardIds = liveLists[lane.id] ?? []
              const isOver =
                moving !== null &&
                (moving.lists[lane.id]?.includes(moving.key) ?? false)

              return (
                <section
                  key={lane.id}
                  className="lk-lane-shell"
                  data-accent={lane.accent}
                  data-over={isOver ? "" : undefined}
                >
                  <header className="lk-lane-header">
                    <span className="lk-lane-numeral" aria-hidden="true">
                      {lane.numeral}
                    </span>
                    <div className="lk-lane-meta">
                      <div className="lk-lane-title-row">
                        <span className="lk-lane-dot" aria-hidden="true" />
                        <h3 className="lk-lane-name">{lane.label}</h3>
                      </div>
                      <p className="lk-lane-caption">{lane.caption}</p>
                    </div>
                    <span className="lk-lane-count">{cardIds.length}</span>
                  </header>

                  <LiquidKanbanLane
                    value={lane.id}
                    aria-label={lane.label}
                    className="lk-lane"
                  >
                    {cardIds.length === 0 ? (
                      <li className="lk-lane-placeholder" aria-hidden="true">
                        Drop card here or transfer with Space + Arrows
                      </li>
                    ) : null}

                    {cardIds.map((cardId, index) => {
                      const card = CARD_BY_ID[cardId]
                      if (!card) return null
                      const isBoosted = liveBoosted.includes(cardId)

                      return (
                        <LiquidKanbanCard
                          key={cardId}
                          value={cardId}
                          lane={lane.id}
                          index={index}
                          aria-label={`${card.title}, ${lane.label}${isBoosted ? ", boosted" : ""}`}
                          className="lk-card"
                        >
                          <LiquidKanbanActions
                            id={`${cardId}-start`}
                            card={cardId}
                            side="start"
                            className="lk-swipe-tray lk-swipe-start"
                          >
                            <LiquidKanbanAction
                              id={`${cardId}-boost`}
                              card={cardId}
                              kind="boost"
                              aria-label={`${isBoosted ? "Unboost" : "Boost"} ${card.title}`}
                              className="lk-swipe-btn"
                            >
                              <span className="lk-swipe-icon" aria-hidden="true">
                                {isBoosted ? "−" : "↑"}
                              </span>
                              <span>{isBoosted ? "Calm" : "Boost"}</span>
                            </LiquidKanbanAction>
                          </LiquidKanbanActions>

                          <LiquidKanbanActions
                            id={`${cardId}-end`}
                            card={cardId}
                            side="end"
                            className="lk-swipe-tray lk-swipe-end"
                          >
                            <LiquidKanbanAction
                              id={`${cardId}-archive`}
                              card={cardId}
                              kind="archive"
                              aria-label={`Archive ${card.title}`}
                              className="lk-swipe-btn"
                            >
                              <span className="lk-swipe-icon" aria-hidden="true">
                                ✕
                              </span>
                              <span>Archive</span>
                            </LiquidKanbanAction>
                          </LiquidKanbanActions>

                          <LiquidKanbanContent
                            value={cardId}
                            className="lk-card-surface"
                          >
                            <LiquidKanbanHandle
                              value={cardId}
                              className="lk-card-handle"
                            >
                              <div className="lk-handle-left">
                                <span
                                  className="lk-grip-dots"
                                  aria-hidden="true"
                                >
                                  ⋮⋮
                                </span>
                                <span className="lk-card-code">{card.code}</span>
                                <span
                                  className="lk-priority-pill"
                                  data-priority={card.priority}
                                >
                                  <span
                                    className="lk-priority-dot"
                                    aria-hidden="true"
                                  />
                                  {card.priority}
                                </span>
                              </div>
                              <div className="lk-handle-right">
                                {isBoosted ? (
                                  <span className="lk-boost-badge">BOOSTED</span>
                                ) : null}
                                <div
                                  className="lk-quick-actions"
                                  data-agent-hidden=""
                                  data-no-drag=""
                                >
                                  <button
                                    type="button"
                                    className="lk-quick-pill"
                                    data-kind="boost"
                                    data-active={isBoosted ? "" : undefined}
                                    data-no-drag=""
                                    aria-label={`Quick ${isBoosted ? "unboost" : "boost"} ${card.title}`}
                                    onPointerDown={(event) => event.stopPropagation()}
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      handleQuickBoost(
                                        cardId,
                                        event.detail === 0 ? "keyboard" : "mouse"
                                      )
                                    }}
                                  >
                                    {isBoosted ? "Calm" : "Boost"}
                                  </button>
                                  <button
                                    type="button"
                                    className="lk-quick-pill"
                                    data-kind="archive"
                                    data-no-drag=""
                                    aria-label={`Quick archive ${card.title}`}
                                    onPointerDown={(event) => event.stopPropagation()}
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      handleQuickArchive(
                                        cardId,
                                        event.detail === 0 ? "keyboard" : "mouse"
                                      )
                                    }}
                                  >
                                    Archive
                                  </button>
                                </div>
                              </div>
                            </LiquidKanbanHandle>

                            <div className="lk-card-body">
                              <h4 className="lk-card-title">{card.title}</h4>
                              <p className="lk-card-summary">{card.summary}</p>
                            </div>

                            <div className="lk-card-footer">
                              <span className="lk-tag-chip">{card.tag}</span>
                              <div className="lk-footer-right">
                                <span className="lk-points">
                                  {card.points} pt
                                </span>
                                <span
                                  className="lk-owner-chip"
                                  aria-label={`Owner ${card.owner}`}
                                >
                                  {card.owner}
                                </span>
                              </div>
                            </div>
                          </LiquidKanbanContent>
                        </LiquidKanbanCard>
                      )
                    })}
                  </LiquidKanbanLane>
                </section>
              )
            })}
          </>
        )}
      </LiquidKanban>

      <section
        className="lk-dock-wrap"
        data-agent-hidden=""
        aria-label="Agent Action Dock and Selective Undo"
      >
        <div className="lk-dock-capsule">
          <Button
            className="lk-dock-btn lk-dock-primary"
            aria-label="Agent: Auto-Triage Sprint Board"
            onClick={() => runAgentAutoTriage()}
          >
            Auto-Triage
          </Button>
          <Button
            className="lk-dock-btn lk-dock-undo"
            disabled={activeAgentEntries === 0}
            onClick={() => runUndoAgentOnly()}
          >
            Undo ONLY Agent<span className="lk-sr-only"> Moves</span> (
            {activeAgentEntries})
          </Button>
          <span className="lk-dock-sep" aria-hidden="true" />
          <Button
            className="lk-dock-btn lk-dock-ghost"
            aria-expanded={historyOpen}
            onClick={() =>
              setHistoryPref((prev) => {
                const currentlyOpen =
                  prev === "open" ||
                  (prev === "auto" && historyEntries.length > 0)
                return currentlyOpen ? "closed" : "open"
              })
            }
          >
            History ({historyEntries.length})
          </Button>
          <Button
            className="lk-dock-btn lk-dock-ghost"
            aria-label={snapshotOpen ? "Hide Snapshot" : "Inspect Snapshot"}
            onClick={() => {
              setSnapshotOpen((prev) => {
                const next = !prev
                if (next) refreshSnapshot()
                return next
              })
            }}
          >
            {snapshotOpen ? "Hide JSON" : "Snapshot"}
          </Button>
          <Button
            className="lk-dock-btn lk-dock-ghost"
            aria-label="Reset Board"
            onClick={resetBoard}
          >
            Reset
          </Button>
        </div>

        {drawerVisible ? (
          <div className="lk-drawer">
            <div className="lk-drawer-status" data-kind={metrics.kind} role="status">
              <span className="lk-status-dot" aria-hidden="true" />
              <span className="lk-status-text">{metrics.status}</span>
              {metrics.durationMs > 0 ? (
                <span className="lk-status-metric">
                  {metrics.stepCount} step{metrics.stepCount === 1 ? "" : "s"} ·{" "}
                  {metrics.durationMs}ms
                </span>
              ) : null}
              <Button
                className="lk-drawer-close"
                aria-label="Collapse drawer"
                onClick={() => {
                  setHistoryPref("closed")
                  setSnapshotOpen(false)
                  setMetrics((prev) => ({ ...prev, kind: "idle" }))
                }}
              >
                ×
              </Button>
            </div>

            {historyOpen ? (
              <div className="lk-history-panel">
                <div className="lk-history-head">
                  <span className="lk-history-title">
                    <code>createHistory(agent)</code> · Selective Provenance Log
                  </span>
                  <div className="lk-history-counters">
                    <span className="lk-counter-tag" data-source="human">
                      Human {activeHumanEntries}
                    </span>
                    <span className="lk-counter-tag" data-source="agent">
                      Agent {activeAgentEntries}
                    </span>
                  </div>
                </div>
                {historyEntries.length === 0 ? (
                  <p className="lk-history-empty">
                    Move a card manually, trigger <strong>Auto-Triage</strong>,
                    edit another card, then click{" "}
                    <strong>Undo ONLY Agent</strong>.
                  </p>
                ) : (
                  <ol className="lk-history-list">
                    {[...historyEntries].reverse().map((entry) => (
                      <li
                        key={entry.id}
                        className="lk-history-row"
                        data-source={entry.source === "agent" ? "agent" : "human"}
                        data-reverted={entry.reverted ? "" : undefined}
                      >
                        <span className="lk-history-source">
                          {entry.source === "agent" ? "AGENT" : "HUMAN"}
                        </span>
                        <span className="lk-history-desc">
                          {describeEntry(entry)}
                        </span>
                        {entry.reverted ? (
                          <span className="lk-history-reverted">REVERTED</span>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ) : null}

            {snapshotOpen ? (
              <pre className="lk-snapshot-pre">
                {JSON.stringify(snapshotData, null, 2)}
              </pre>
            ) : null}
          </div>
        ) : null}
      </section>

      <section
        ref={rosterRef}
        className="lk-roster"
        aria-label="Mission Card Quick Controls"
      >
        <div className="lk-roster-head">
          <h3 className="lk-roster-title">Archival Index · Route &amp; Boost</h3>
          <span className="lk-roster-note">
            Synced live with drag transfer, swipe gestures &amp; createHistory
          </span>
        </div>

        <div className="lk-roster-grid">
          {CARDS.map((card) => {
            const currentLane = findCardLane(lists, card.id)
            const isBoosted = boosted.includes(card.id)

            return (
              <div
                key={card.id}
                className="lk-roster-item"
                data-lane={currentLane}
                data-boosted={isBoosted ? "" : undefined}
              >
                <div className="lk-roster-meta">
                  <span className="lk-roster-code">{card.code}</span>
                  <span className="lk-roster-name">{card.title}</span>
                </div>

                <div className="lk-roster-controls">
                  <Select<RosterLaneId>
                    controller={laneControllers[card.id]}
                    value={currentLane}
                    items={ROSTER_LANE_OPTIONS}
                    onValueChange={(nextLane) =>
                      handleRosterLaneChange(card.id, nextLane)
                    }
                  >
                    <SelectLabel className="lk-sr-only">
                      Route {card.title}
                    </SelectLabel>
                    <SelectTrigger className="lk-roster-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="lk-roster-popover">
                      {ROSTER_LANE_OPTIONS.map((option) => (
                        <SelectItem
                          key={option.value}
                          value={option.value}
                          className="lk-roster-option"
                        >
                          <SelectItemText>{option.label}</SelectItemText>
                          <SelectItemIndicator />
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <label className="lk-boost-toggle">
                    <span className="lk-boost-toggle-label">Boost</span>
                    <Switch
                      controller={boostControllers[card.id]}
                      checked={isBoosted}
                      aria-label={`Boost ${card.title}`}
                      onCheckedChange={(checked) =>
                        handleRosterBoostChange(card.id, checked)
                      }
                      className="lk-switch"
                    >
                      <SwitchThumb className="lk-switch-thumb" />
                    </Switch>
                  </label>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
