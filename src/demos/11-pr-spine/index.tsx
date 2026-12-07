"use client"

import {
  createAgent,
  type AgentComponent,
} from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  createHistory,
  describeEntry,
  stageChanges,
  type HistoryEntry,
  type StagedChange,
} from "@ui-sdk/react/history"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  BASE_BRANCH,
  INITIAL_PR_ORDER,
  PR_BY_ID,
  computeActiveOrder,
  computeAutoRestackPlan,
  computeResolvedPrView,
  computeStackHealth,
  computeTopologicalOrder,
  getEffectiveParent,
  type AutoRestackPlan,
} from "./data"
import {
  PrSpine,
  PrSpineCard,
  PrSpineDiff,
  PrSpineList,
  PrSpineSquashAction,
  PrSpineToggle,
} from "./parts"
import "./styles.css"

export const meta = {
  id: "11-pr-spine",
  number: "S1",
  title: "Stacked PR · Vertical Spine",
  subtitle:
    "Graphite-style vertical Pull Request dependency stack with whole-card pointer drag reorder, drop-center squash merging, live Needs Rebase cascades, and staged AI restacking.",
  inspiredBy: "Graphite · Linear · GitHub",
  uiSdkBehaviors: [
    "createReorder",
    "createRovingFocus",
    "createFocusRecovery",
    "createUndoStack",
    "createHistory",
    "stageChanges",
    "undoSource",
  ],
  agentHighlight:
    "Preview topological restacking and docs squashing through stageChanges(), commit or discard the ghost diff, surgically revert only AI edits via undoSource('agent'), and gate Merge Stack behind data-agent-confirm.",
} as const

type StagedPreview = {
  readonly plan: AutoRestackPlan
  readonly beforePosition: number
  readonly revert: () => Promise<unknown>
}

type StatusNotice = {
  readonly tone: "clean" | "staged" | "amber"
  readonly text: string
}

type DemoStepInfo = {
  readonly index: number
  readonly total: number
  readonly label: string
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [order, setOrder] = useState<string[]>(() => [...INITIAL_PR_ORDER])
  const [squashed, setSquashed] = useState<Record<string, string>>({})
  const [expanded, setExpanded] = useState<string[]>([])
  const [merged, setMerged] = useState(false)
  const [stagedPreview, setStagedPreview] = useState<StagedPreview | null>(null)
  const [stagingBusy, setStagingBusy] = useState(false)
  const [inspectorOpen, setInspectorOpen] = useState(false)
  const [historyEntries, setHistoryEntries] = useState<readonly HistoryEntry[]>(
    []
  )
  const [historyPosition, setHistoryPosition] = useState(0)
  const [snapshotData, setSnapshotData] = useState<AgentComponent[]>([])
  const [notice, setNotice] = useState<StatusNotice>({
    tone: "clean",
    text: "Drag any card to reorder, drop on card center to squash, or click to inspect diff.",
  })
  const [isPlaying, setIsPlaying] = useState(false)
  const [demoStep, setDemoStep] = useState<DemoStepInfo | null>(null)
  const [demoActivePrId, setDemoActivePrId] = useState<string | null>(null)
  const [demoLandedPrId, setDemoLandedPrId] = useState<string | null>(null)

  const orderRef = useRef(order)
  orderRef.current = order
  const squashedRef = useRef(squashed)
  squashedRef.current = squashed
  const mergedRef = useRef(merged)
  mergedRef.current = merged
  const stagedPreviewRef = useRef<StagedPreview | null>(stagedPreview)
  stagedPreviewRef.current = stagedPreview
  const stagingBusyRef = useRef(false)
  const spineRegionRef = useRef<HTMLDivElement | null>(null)
  const historyRef = useRef<ReturnType<typeof createHistory> | null>(null)
  const demoAbortRef = useRef<AbortController | null>(null)
  const demoTimersRef = useRef<Set<number>>(new Set())

  useEffect(() => {
    const history = createHistory(agent, {
      within: () => spineRegionRef.current,
      keys: ["value", "squashed", "expanded", "merged"],
      coalesce: false,
    })
    historyRef.current = history
    const syncHistory = () => {
      setHistoryEntries([...history.entries()])
      setHistoryPosition(history.position())
    }
    syncHistory()
    const unsubscribe = history.subscribe(syncHistory)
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
    if (inspectorOpen) refreshSnapshot()
  }, [inspectorOpen, order, squashed, expanded, merged, refreshSnapshot])

  const activeOrder = useMemo(
    () => computeActiveOrder(order, squashed),
    [order, squashed]
  )
  const health = useMemo(
    () => computeStackHealth(order, squashed),
    [order, squashed]
  )
  const needsRebaseCount = useMemo(
    () => Object.values(health).filter((item) => item.needsRebase).length,
    [health]
  )
  const totalStats = useMemo(() => {
    return activeOrder.reduce(
      (acc, id) => {
        const view = computeResolvedPrView(id, squashed)
        return {
          additions: acc.additions + view.additions,
          deletions: acc.deletions + view.deletions,
        }
      },
      { additions: 0, deletions: 0 }
    )
  }, [activeOrder, squashed])

  const appliedEntries = useMemo(
    () => historyEntries.slice(0, historyPosition),
    [historyEntries, historyPosition]
  )
  const activeAgentEntries = useMemo(
    () =>
      appliedEntries.filter(
        (entry) => entry.source === "agent" && !entry.reverted
      ).length,
    [appliedEntries]
  )
  const activeHumanEntries = useMemo(
    () =>
      appliedEntries.filter(
        (entry) => entry.source !== "agent" && !entry.reverted
      ).length,
    [appliedEntries]
  )

  const handleOrderChange = useCallback(
    (nextOrder: string[]) => {
      orderRef.current = nextOrder
      setOrder(nextOrder)
      const nextHealth = computeStackHealth(nextOrder, squashedRef.current)
      const rebaseNeeded = Object.values(nextHealth).filter(
        (item) => item.needsRebase
      ).length
      if (rebaseNeeded > 0) {
        setNotice({
          tone: "amber",
          text: `${rebaseNeeded} downstream PR${rebaseNeeded === 1 ? "" : "s"} marked Needs Rebase — click Rebase Stack or run Agent Auto-Restack.`,
        })
      } else {
        setNotice({
          tone: "clean",
          text: "Dependency spine is in clean topological order.",
        })
      }
    },
    []
  )

  const handleSquashedChange = useCallback(
    (nextSquashed: Record<string, string>) => {
      squashedRef.current = nextSquashed
      setSquashed(nextSquashed)
      const count = Object.keys(nextSquashed).length
      setNotice({
        tone: "clean",
        text:
          count > 0
            ? `${count} PR${count === 1 ? "" : "s"} squashed into parent branch.`
            : "All squashed PRs restored to independent branches.",
      })
    },
    []
  )

  const stopDemoPlayback = useCallback((noticeText?: string) => {
    const activeController = demoAbortRef.current
    demoAbortRef.current = null
    if (activeController && !activeController.signal.aborted) {
      activeController.abort()
    }
    for (const timerId of demoTimersRef.current) {
      window.clearTimeout(timerId)
    }
    demoTimersRef.current.clear()
    setIsPlaying(false)
    setDemoStep(null)
    setDemoActivePrId(null)
    setDemoLandedPrId(null)
    if (noticeText) {
      setNotice({ tone: "clean", text: noticeText })
    }
  }, [])

  useEffect(() => {
    return () => {
      stopDemoPlayback()
    }
  }, [stopDemoPlayback])

  const waitDemoMs = useCallback((ms: number, signal: AbortSignal) => {
    return new Promise<boolean>((resolve) => {
      if (signal.aborted) {
        resolve(false)
        return
      }
      const onAbort = () => {
        window.clearTimeout(timerId)
        demoTimersRef.current.delete(timerId)
        resolve(false)
      }
      const timerId = window.setTimeout(() => {
        demoTimersRef.current.delete(timerId)
        signal.removeEventListener("abort", onAbort)
        resolve(!signal.aborted)
      }, ms)
      demoTimersRef.current.add(timerId)
      signal.addEventListener("abort", onAbort, { once: true })
    })
  }, [])

  const runRebaseStack = useCallback(() => {
    if (demoAbortRef.current) stopDemoPlayback()
    if (mergedRef.current) return
    const nextOrder = computeTopologicalOrder(
      orderRef.current,
      squashedRef.current
    )
    orderRef.current = nextOrder
    setOrder(nextOrder)
    setNotice({
      tone: "clean",
      text: "Stack rebased cleanly onto origin/main.",
    })
  }, [stopDemoPlayback])

  const stageAutoRestackPreview = useCallback(async (): Promise<boolean> => {
    if (
      mergedRef.current ||
      stagedPreviewRef.current ||
      stagingBusyRef.current
    ) {
      return false
    }
    const plan = computeAutoRestackPlan(orderRef.current, squashedRef.current)
    if (!plan.hasChanges) {
      setNotice({
        tone: "clean",
        text: "Stack is already topologically clean and squashed.",
      })
      return false
    }

    stagingBusyRef.current = true
    setStagingBusy(true)
    try {
      const beforePosition = historyRef.current?.position() ?? 0
      const changes: StagedChange[] = []
      if (plan.orderChanged) {
        changes.push({
          ref: "PR Stack Spine",
          key: "value",
          value: plan.nextOrder,
        })
      }
      if (plan.squashAdded) {
        changes.push({
          ref: "PR Stack Spine",
          key: "squashed",
          value: plan.nextSquashed,
        })
      }

      const staged = await stageChanges(agent, changes)
      if (staged.applied.length === 0) {
        setNotice({
          tone: "amber",
          text: "No changes could be staged onto PR Stack Spine.",
        })
        return false
      }

      const nextPreview: StagedPreview = {
        plan,
        beforePosition,
        revert: staged.revert,
      }
      stagedPreviewRef.current = nextPreview
      setStagedPreview(nextPreview)

      const parts: string[] = []
      if (plan.orderChanged) {
        parts.push("topological restack")
      }
      if (plan.squashAdded) {
        const src = PR_BY_ID[plan.squashAdded.sourceId]
        const dst = PR_BY_ID[plan.squashAdded.targetId]
        parts.push(`squash #${src.number} ${src.branch} → #${dst.number}`)
      }
      setNotice({
        tone: "staged",
        text: `Ghost Preview staged via stageChanges(): ${parts.join(" + ")}. Commit or Discard below.`,
      })
      return true
    } finally {
      stagingBusyRef.current = false
      setStagingBusy(false)
    }
  }, [agent])

  const runAgentAutoRestackPreview = useCallback(async () => {
    if (demoAbortRef.current) stopDemoPlayback()
    await stageAutoRestackPreview()
  }, [stageAutoRestackPreview, stopDemoPlayback])

  const commitStagedInternal = useCallback(() => {
    if (!stagedPreviewRef.current || stagingBusyRef.current) return false
    stagedPreviewRef.current = null
    setStagedPreview(null)
    setNotice({
      tone: "clean",
      text: "Committed agent restack to spine (recorded as source: agent).",
    })
    return true
  }, [])

  const commitStaged = useCallback(() => {
    if (demoAbortRef.current) stopDemoPlayback()
    commitStagedInternal()
  }, [commitStagedInternal, stopDemoPlayback])

  const discardStaged = useCallback(async () => {
    if (demoAbortRef.current) stopDemoPlayback()
    const preview = stagedPreviewRef.current
    if (!preview || stagingBusyRef.current) return
    stagingBusyRef.current = true
    setStagingBusy(true)
    try {
      await preview.revert()
      if (historyRef.current) {
        await historyRef.current.seek(preview.beforePosition)
      }
      stagedPreviewRef.current = null
      setStagedPreview(null)
      setNotice({
        tone: "clean",
        text: "Discarded staged preview — stack restored to previous state.",
      })
    } finally {
      stagingBusyRef.current = false
      setStagingBusy(false)
    }
  }, [stopDemoPlayback])

  const runUndoAgentOnly = useCallback(async () => {
    if (demoAbortRef.current) stopDemoPlayback()
    const history = historyRef.current
    if (!history || stagingBusyRef.current) return
    stagingBusyRef.current = true
    setStagingBusy(true)
    try {
      if (stagedPreviewRef.current) {
        stagedPreviewRef.current = null
        setStagedPreview(null)
      }
      const beforeCount = history
        .entries()
        .slice(0, history.position())
        .filter((entry) => entry.source === "agent" && !entry.reverted).length
      const failed = await history.undoSource("agent")
      const humanKept = history
        .entries()
        .slice(0, history.position())
        .filter((entry) => entry.source !== "agent" && !entry.reverted).length

      setNotice({
        tone: failed.length === 0 ? "clean" : "amber",
        text:
          failed.length === 0
            ? `Reverted ${beforeCount} agent change${beforeCount === 1 ? "" : "s"} via undoSource('agent') · ${humanKept} human edit${humanKept === 1 ? "" : "s"} preserved.`
            : `Reverted agent edits with ${failed.length} skipped item(s).`,
      })
    } finally {
      stagingBusyRef.current = false
      setStagingBusy(false)
    }
  }, [stopDemoPlayback])

  const handleMergeStack = useCallback(() => {
    if (demoAbortRef.current) stopDemoPlayback()
    if (merged || needsRebaseCount > 0) return
    stagedPreviewRef.current = null
    setStagedPreview(null)
    mergedRef.current = true
    setMerged(true)
    setNotice({
      tone: "clean",
      text: `Merged ${activeOrder.length} stacked PRs into ${BASE_BRANCH.name}.`,
    })
  }, [activeOrder.length, merged, needsRebaseCount, stopDemoPlayback])

  const resetToBaseline = useCallback(() => {
    const initial = [...INITIAL_PR_ORDER]
    orderRef.current = initial
    squashedRef.current = {}
    mergedRef.current = false
    stagedPreviewRef.current = null
    setOrder(initial)
    setSquashed({})
    setExpanded([])
    setMerged(false)
    setStagedPreview(null)
    historyRef.current?.clear()
    setHistoryEntries([])
    setHistoryPosition(0)
  }, [])

  const handleReset = useCallback(() => {
    if (demoAbortRef.current) stopDemoPlayback()
    resetToBaseline()
    setNotice({
      tone: "clean",
      text: "Reset stack and provenance history to clean baseline.",
    })
  }, [resetToBaseline, stopDemoPlayback])

  const startDemoPlayback = useCallback(async () => {
    stopDemoPlayback()
    const controller = new AbortController()
    const { signal } = controller
    demoAbortRef.current = controller
    setIsPlaying(true)

    const needsReset =
      mergedRef.current ||
      stagedPreviewRef.current !== null ||
      Object.keys(squashedRef.current).length > 0 ||
      orderRef.current.some((id, idx) => INITIAL_PR_ORDER[idx] !== id)
    if (needsReset) {
      resetToBaseline()
    } else {
      setExpanded([])
    }

    setDemoStep({
      index: 1,
      total: 5,
      label: "Highlight #104 test/e2e-auth",
    })
    setDemoActivePrId("pr-104")
    setNotice({
      tone: "staged",
      text: "Demo 1/5 · Lifting #104 test/e2e-auth for dependency reorder…",
    })
    if (!(await waitDemoMs(700, signal))) return

    setDemoStep({
      index: 2,
      total: 5,
      label: "Reorder #104 above #102 → Needs Rebase",
    })
    handleOrderChange(["pr-101", "pr-104", "pr-102", "pr-103", "pr-105"])
    setDemoLandedPrId("pr-104")
    if (!(await waitDemoMs(550, signal))) return
    setDemoActivePrId(null)
    setDemoLandedPrId(null)
    if (!(await waitDemoMs(700, signal))) return

    setDemoStep({
      index: 3,
      total: 5,
      label: "Inspect #102 feat/auth-api Diff & CI",
    })
    setDemoActivePrId("pr-102")
    setExpanded(["pr-102"])
    setNotice({
      tone: "clean",
      text: "Demo 3/5 · Reviewing inline diff and CI checks on #102 feat/auth-api…",
    })
    if (!(await waitDemoMs(1300, signal))) return
    setExpanded([])
    setDemoActivePrId(null)

    setDemoStep({
      index: 4,
      total: 5,
      label: "Agent: Auto-Restack (Ghost Diff Preview)",
    })
    await stageAutoRestackPreview()
    if (signal.aborted) return
    if (!(await waitDemoMs(1450, signal))) return

    setDemoStep({
      index: 5,
      total: 5,
      label: "Commit Staged → Stack Clean",
    })
    commitStagedInternal()
    if (!(await waitDemoMs(1100, signal))) return

    if (demoAbortRef.current === controller) {
      demoAbortRef.current = null
      setIsPlaying(false)
      setDemoStep(null)
      setDemoActivePrId(null)
      setDemoLandedPrId(null)
      setNotice({
        tone: "clean",
        text: "Demo complete · Stack cleanly restacked and docs squashed into #104.",
      })
    }
  }, [
    commitStagedInternal,
    handleOrderChange,
    resetToBaseline,
    stageAutoRestackPreview,
    stopDemoPlayback,
    waitDemoMs,
  ])

  const ghostSquashInfo = useMemo(() => {
    const added = stagedPreview?.plan.squashAdded
    if (!added) return null
    return {
      source: PR_BY_ID[added.sourceId],
      target: PR_BY_ID[added.targetId],
    }
  }, [stagedPreview])

  return (
    <div className="demo-pr-spine">
      <header className="ps-header">
        <div className="ps-header-left">
          <span className="ps-index">{meta.number}</span>
          <h2 className="ps-title">{meta.title}</h2>
          <span className="ps-cue">
            Drag to reorder · Drop center to squash · Click for diff
          </span>
        </div>

        <div className="ps-header-right">
          <button
            type="button"
            className="ps-play-btn"
            data-playing={isPlaying ? "" : undefined}
            data-agent-hidden=""
            aria-pressed={isPlaying}
            onClick={() => {
              if (isPlaying) {
                stopDemoPlayback("Demo playback stopped.")
              } else {
                void startDemoPlayback()
              }
            }}
          >
            <span className="ps-play-icon" aria-hidden="true">
              {isPlaying ? "■" : "▶"}
            </span>
            <span>{isPlaying ? "Stop" : "Play Demo"}</span>
          </button>

          <div className="ps-telemetry" aria-label="Stack summary">
            <span>{activeOrder.length} PRs</span>
            <span className="ps-telemetry-sep" aria-hidden="true" />
            {merged ? (
              <span className="ps-stat-clean">Merged to main</span>
            ) : needsRebaseCount > 0 ? (
              <span className="ps-stat-rebase">
                {needsRebaseCount} Needs Rebase
              </span>
            ) : (
              <span className="ps-stat-clean">Stack Clean</span>
            )}
            <span className="ps-telemetry-sep" aria-hidden="true" />
            <span className="ps-stat-add">+{totalStats.additions}</span>
            <span className="ps-stat-del">-{totalStats.deletions}</span>
          </div>

          <Button
            className="ps-rebase-btn"
            data-urgent={needsRebaseCount > 0 && !merged ? "" : undefined}
            disabled={needsRebaseCount === 0 || merged}
            onClick={runRebaseStack}
          >
            Rebase Stack
          </Button>
        </div>
      </header>

      <section className="ps-stage" aria-label="Vertical pull request stack">
        {demoStep ? (
          <div
            className="ps-demo-banner"
            role="status"
            aria-live="polite"
            data-agent-hidden=""
          >
            <div className="ps-demo-banner-main">
              <span className="ps-demo-dot" aria-hidden="true" />
              <span className="ps-demo-step-count">
                {demoStep.index}/{demoStep.total}
              </span>
              <span className="ps-demo-step-label">{demoStep.label}…</span>
            </div>
            <div className="ps-demo-pips" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((stepNum) => (
                <span
                  key={stepNum}
                  className="ps-demo-pip"
                  data-state={
                    stepNum < demoStep.index
                      ? "done"
                      : stepNum === demoStep.index
                        ? "active"
                        : "idle"
                  }
                />
              ))}
            </div>
          </div>
        ) : null}

        {stagedPreview ? (
          <div className="ps-ghost-banner" role="status">
            <div className="ps-ghost-banner-main">
              <span className="ps-ghost-tag">GHOST PREVIEW</span>
              <span>
                Staged via <code>stageChanges()</code>:{" "}
                {stagedPreview.plan.orderChanged
                  ? "Restore topological order"
                  : null}
                {stagedPreview.plan.orderChanged && ghostSquashInfo
                  ? " · "
                  : null}
                {ghostSquashInfo
                  ? `Squash #${ghostSquashInfo.source.number} ${ghostSquashInfo.source.branch} into #${ghostSquashInfo.target.number}`
                  : null}
              </span>
            </div>
            <span className="ps-ghost-hint">
              Review diff below · Commit Staged or Discard
            </span>
          </div>
        ) : null}

        {merged ? (
          <div className="ps-merged-banner" role="status">
            <span>
              ✓ Stack merged into {BASE_BRANCH.remote} ({activeOrder.length} PRs
              landed cleanly)
            </span>
          </div>
        ) : null}

        <div
          ref={spineRegionRef}
          onPointerDownCapture={() => {
            if (demoAbortRef.current) {
              stopDemoPlayback("Demo paused by manual interaction.")
            }
          }}
        >
          <PrSpine
            aria-label="PR Stack Spine"
            className="ps-spine-root"
            value={order}
            squashed={squashed}
            expanded={expanded}
            merged={merged}
            onValueChange={handleOrderChange}
            onSquashedChange={handleSquashedChange}
            onExpandedChange={setExpanded}
            onMergedChange={setMerged}
          >
            {(rootState) => (
              <>
                <div className="ps-base-row">
                  <div className="ps-base-rail" aria-hidden="true">
                    <span className="ps-base-node" />
                  </div>
                  <div className="ps-base-pill">
                    <span className="ps-base-branch">{BASE_BRANCH.name}</span>
                    <span className="ps-base-sha">{BASE_BRANCH.sha}</span>
                    <span className="ps-base-summary">
                      {BASE_BRANCH.summary}
                    </span>
                  </div>
                </div>

                <PrSpineList
                  aria-label="Pull request dependency stack"
                  className="ps-list"
                >
                  {rootState.activeOrder.map((prId, index) => {
                    const resolved = computeResolvedPrView(
                      prId,
                      rootState.squashed
                    )
                    const pr = resolved.spec
                    const prHealth = rootState.health[prId] ?? {
                      status: "clean",
                      needsRebase: false,
                      conflict: false,
                      effectiveParent: getEffectiveParent(
                        prId,
                        rootState.squashed
                      ),
                      reason: null,
                    }
                    const parentPr = prHealth.effectiveParent
                      ? PR_BY_ID[prHealth.effectiveParent]
                      : null
                    const isSquashTarget =
                      rootState.pointerDrag?.squashTarget === prId
                    const isStagedMoved = Boolean(
                      stagedPreview?.plan.movedIds.includes(prId)
                    )
                    const isStagedReceiver =
                      ghostSquashInfo?.target.id === prId
                    const squashTargetAboveId =
                      index > 0 ? rootState.activeOrder[index - 1] : null
                    const squashTargetAbove = squashTargetAboveId
                      ? PR_BY_ID[squashTargetAboveId]
                      : null

                    return (
                      <PrSpineCard
                        key={prId}
                        value={prId}
                        index={index}
                        aria-label={`PR #${pr.number} ${pr.branch}: ${pr.title}`}
                        className="ps-card-row"
                        data-demo-active={
                          demoActivePrId === prId ? "" : undefined
                        }
                        data-demo-landed={
                          demoLandedPrId === prId ? "" : undefined
                        }
                      >
                        <div className="ps-rail-cell" aria-hidden="true">
                          <span className="ps-rail-line-top" />
                          <span className="ps-rail-line-bottom" />
                          <span className="ps-rail-branch" />
                          <span className="ps-rail-node" />
                        </div>

                        <div
                          className="ps-card-surface"
                          data-staged={
                            isStagedReceiver
                              ? "squash-receiver"
                              : isStagedMoved
                                ? "moved"
                                : undefined
                          }
                        >
                          {isSquashTarget ? (
                            <span className="ps-squash-pill" role="status">
                              Drop to Squash into #{pr.number}
                            </span>
                          ) : null}

                          <div className="ps-card-main">
                            <div className="ps-card-left">
                              <span className="ps-grip" aria-hidden="true">
                                ⋮⋮
                              </span>
                              <div className="ps-card-identity">
                                <div className="ps-card-topline">
                                  <span className="ps-pr-num">#{pr.number}</span>
                                  <code className="ps-branch">{pr.branch}</code>
                                  <span className="ps-parent-chip">
                                    ↳{" "}
                                    {parentPr
                                      ? `#${parentPr.number} ${parentPr.branch}`
                                      : BASE_BRANCH.name}
                                  </span>
                                  {resolved.squashedChildren.length > 0 ? (
                                    <span className="ps-squashed-chip">
                                      Squashed{" "}
                                      {resolved.squashedChildren
                                        .map((c) => `#${c.number}`)
                                        .join(", ")}
                                    </span>
                                  ) : null}
                                  {isStagedReceiver && ghostSquashInfo ? (
                                    <span className="ps-staged-chip">
                                      +{ghostSquashInfo.source.additions} -
                                      {ghostSquashInfo.source.deletions} staged
                                    </span>
                                  ) : isStagedMoved ? (
                                    <span className="ps-staged-chip">
                                      Staged Reorder
                                    </span>
                                  ) : null}
                                </div>
                                <h3 className="ps-card-title">{pr.title}</h3>
                              </div>
                            </div>

                            <div className="ps-card-right">
                              {rootState.merged ? (
                                <span
                                  className="ps-badge"
                                  data-tone="emerald"
                                >
                                  Merged
                                </span>
                              ) : prHealth.conflict ? (
                                <span
                                  className="ps-badge"
                                  data-tone="crimson"
                                >
                                  {prHealth.reason} · Needs Rebase
                                </span>
                              ) : prHealth.needsRebase ? (
                                <span className="ps-badge" data-tone="amber">
                                  Needs Rebase
                                </span>
                              ) : (
                                <span
                                  className="ps-badge"
                                  data-tone="emerald"
                                >
                                  CI {resolved.checks.length}/
                                  {resolved.checks.length} ·{" "}
                                  {pr.review === "approved"
                                    ? "Approved"
                                    : "Review"}
                                </span>
                              )}

                              <span className="ps-diff-stat">
                                <span className="ps-stat-add">
                                  +{resolved.additions}
                                </span>
                                <span className="ps-stat-del">
                                  -{resolved.deletions}
                                </span>
                              </span>

                              <span
                                className="ps-avatar"
                                title={pr.author}
                                aria-label={`Author ${pr.author}`}
                              >
                                {pr.initials}
                              </span>

                              <PrSpineToggle
                                value={prId}
                                aria-label={`Toggle diff for #${pr.number} ${pr.branch}`}
                                className="ps-expand-btn"
                              >
                                <span
                                  className="ps-expand-chevron"
                                  aria-hidden="true"
                                >
                                  ▾
                                </span>
                              </PrSpineToggle>
                            </div>
                          </div>

                          <PrSpineDiff
                            value={prId}
                            className="ps-diff-panel"
                            data-no-drag=""
                          >
                            <div className="ps-diff-meta">
                              <div className="ps-checks-list">
                                {resolved.checks.map((check) => (
                                  <span
                                    key={`${prId}-${check.name}`}
                                    className="ps-check-chip"
                                  >
                                    <span
                                      className="ps-check-dot"
                                      aria-hidden="true"
                                    >
                                      ✓
                                    </span>
                                    {check.name} · {check.duration}
                                  </span>
                                ))}
                              </div>

                              {squashTargetAbove ? (
                                <PrSpineSquashAction
                                  id={`${prId}-squash`}
                                  source={prId}
                                  target={squashTargetAbove.id}
                                  aria-label={`Squash #${pr.number} into #${squashTargetAbove.number}`}
                                  className="ps-inline-squash-btn"
                                >
                                  Squash into #{squashTargetAbove.number}
                                </PrSpineSquashAction>
                              ) : null}
                            </div>

                            <div className="ps-files-grid">
                              {resolved.files.map((file) => (
                                <div
                                  key={`${prId}-${file.path}`}
                                  className="ps-file-block"
                                >
                                  <div className="ps-file-head">
                                    <span className="ps-file-path">
                                      <span>{file.path}</span>
                                      {file.fromPr ? (
                                        <span className="ps-file-from">
                                          from #{file.fromPr}
                                        </span>
                                      ) : null}
                                    </span>
                                    <span className="ps-diff-stat">
                                      <span className="ps-stat-add">
                                        +{file.additions}
                                      </span>
                                      <span className="ps-stat-del">
                                        -{file.deletions}
                                      </span>
                                    </span>
                                  </div>
                                  <pre className="ps-code">
                                    {file.lines.map((line, lineIdx) => (
                                      <span
                                        key={`${file.path}-${lineIdx}`}
                                        className="ps-code-line"
                                        data-kind={line.kind}
                                      >
                                        {line.kind === "add"
                                          ? "+"
                                          : line.kind === "del"
                                            ? "-"
                                            : " "}{" "}
                                        {line.text}
                                      </span>
                                    ))}
                                  </pre>
                                </div>
                              ))}
                            </div>
                          </PrSpineDiff>
                        </div>
                      </PrSpineCard>
                    )
                  })}
                </PrSpineList>

                {ghostSquashInfo ? (
                  <div className="ps-ghost-card-row" aria-live="polite">
                    <div className="ps-ghost-rail" aria-hidden="true">
                      <span className="ps-ghost-node" />
                    </div>
                    <div className="ps-ghost-card">
                      <div className="ps-ghost-card-left">
                        <span className="ps-ghost-tag">GHOST SQUASH</span>
                        <span className="ps-ghost-strike">
                          #{ghostSquashInfo.source.number}{" "}
                          {ghostSquashInfo.source.branch}
                        </span>
                        <span>
                          → folding into #{ghostSquashInfo.target.number}{" "}
                          {ghostSquashInfo.target.branch} (+
                          {ghostSquashInfo.source.additions} -
                          {ghostSquashInfo.source.deletions})
                        </span>
                      </div>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </PrSpine>
        </div>
      </section>

      <section className="ps-dock-section" aria-label="Stack actions">
        <div className="ps-status-line" data-tone={notice.tone} role="status">
          <span className="ps-status-dot" aria-hidden="true" />
          <span>{notice.text}</span>
        </div>

        <div className="ps-dock">
          <div className="ps-dock-group" data-agent-hidden="">
            <Button
              className="ps-dock-btn"
              data-tone="primary"
              disabled={merged || stagedPreview !== null || stagingBusy}
              onClick={() => {
                void runAgentAutoRestackPreview()
              }}
            >
              Agent: Auto-Restack (Preview)
            </Button>

            {stagedPreview ? (
              <>
                <Button
                  className="ps-dock-btn"
                  data-tone="emerald"
                  disabled={stagingBusy}
                  onClick={commitStaged}
                >
                  Commit Staged
                </Button>
                <Button
                  className="ps-dock-btn"
                  data-tone="ghost"
                  disabled={stagingBusy}
                  onClick={() => {
                    void discardStaged()
                  }}
                >
                  Discard
                </Button>
              </>
            ) : null}

            <Button
              className="ps-dock-btn"
              disabled={activeAgentEntries === 0 || stagingBusy}
              onClick={() => {
                void runUndoAgentOnly()
              }}
            >
              Undo Agent Only ({activeAgentEntries})
            </Button>
          </div>

          <span className="ps-dock-sep" aria-hidden="true" />

          <Button
            className="ps-dock-btn"
            data-tone="emerald"
            data-agent-confirm="Merge all ready PRs in this stack into main?"
            disabled={merged || needsRebaseCount > 0}
            onClick={handleMergeStack}
          >
            Merge Stack to main
          </Button>

          <span className="ps-dock-sep" aria-hidden="true" />

          <div className="ps-dock-group" data-agent-hidden="">
            <Button
              className="ps-dock-btn"
              data-tone="ghost"
              onClick={handleReset}
            >
              Reset
            </Button>

            <Button
              className="ps-dock-btn"
              data-tone="ghost"
              aria-expanded={inspectorOpen}
              onClick={() => {
                setInspectorOpen((prev) => {
                  const next = !prev
                  if (next) refreshSnapshot()
                  return next
                })
              }}
            >
              Inspector
            </Button>
          </div>
        </div>

        {inspectorOpen ? (
          <div className="ps-inspector" data-agent-hidden="">
            <div className="ps-inspector-col">
              <div className="ps-inspector-head">
                <span>Provenance · createHistory(agent)</span>
                <span className="ps-inspector-counts">
                  <span className="ps-count-pill">
                    Human {activeHumanEntries}
                  </span>
                  <span className="ps-count-pill" data-source="agent">
                    Agent {activeAgentEntries}
                  </span>
                </span>
              </div>
              {appliedEntries.length === 0 ? (
                <p className="ps-inspector-empty">
                  Drag a card, click a card diff, or run Agent Auto-Restack to
                  record source-tagged history entries.
                </p>
              ) : (
                <ol className="ps-history-list">
                  {[...appliedEntries].reverse().map((entry) => (
                    <li
                      key={entry.id}
                      className="ps-history-item"
                      data-source={entry.source === "agent" ? "agent" : "human"}
                      data-reverted={entry.reverted ? "" : undefined}
                    >
                      <span className="ps-history-badge">
                        {entry.source === "agent" ? "AGENT" : "HUMAN"}
                      </span>
                      <span>{describeEntry(entry)}</span>
                      {entry.reverted ? (
                        <span className="ps-history-reverted">REVERTED</span>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="ps-inspector-col">
              <div className="ps-inspector-head">
                <span>Agent Snapshot ({snapshotData.length} controls)</span>
              </div>
              <pre className="ps-snapshot-pre">
                {JSON.stringify(snapshotData, null, 2)}
              </pre>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  )
}
