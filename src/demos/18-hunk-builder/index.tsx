"use client"

import type { ChangeSource, TransferLists } from "@ui-sdk/core"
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
} from "@ui-sdk/react/history"
import { Input } from "@ui-sdk/react/input"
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
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  BUCKET_BY_ID,
  COMMIT_BUCKETS,
  HUNKS,
  HUNK_BY_ID,
  INITIAL_LISTS,
  INITIAL_SUBJECTS,
  ROUTE_BUCKET_OPTIONS,
  buildSmartSortPlan,
  cloneLists,
  computeDiffTotals,
  findHunkBucket,
  moveHunkInLists,
  type BucketId,
  type CommitBucketId,
  type CommittedRecord,
  type HunkSpec,
} from "./data"
import {
  HunkBuilder,
  HunkBuilderBucket,
  HunkBuilderCard,
  HunkBuilderGhost,
  HunkBuilderTray,
} from "./parts"
import "./styles.css"

export const meta = {
  id: "18-hunk-builder",
  number: "X1",
  title: "Git Hunk · Commit Builder",
  subtitle:
    "Tactile Swiss working-tree workbench where you drag syntax-highlighted code diff hunks into virtual commit baskets, preview AI Smart Sort via stageChanges(), and surgically revert only agent moves.",
  inspiredBy: "GitButler · Tower · Linear",
  uiSdkBehaviors: [
    "definePrimitive",
    "createTransfer",
    "createRovingFocus",
    "createHistory",
    "stageChanges",
    "undoSource",
  ],
  agentHighlight:
    "Preview AI Smart Sort with Ghost Badges via stageChanges(), commit or discard, keep dragging hunks manually, then click Undo ONLY Agent (undoSource('agent')) to return ONLY AI-sorted hunks while preserving every human move.",
} as const

type StagedSession = {
  readonly count: number
  readonly plan: Record<string, CommitBucketId>
  readonly revert: () => Promise<unknown>
}

type StatusBanner = {
  readonly text: string
  readonly kind: "idle" | "preview" | "agent" | "undo" | "commit" | "error"
  readonly metric?: string
}

function renderDiffSnippet(hunk: HunkSpec) {
  return (
    <div className="hb-code-block" aria-label={`Diff preview for ${hunk.file}`}>
      {hunk.lines.map((line, lineIdx) => (
        <div
          key={`${hunk.id}-${line.line}-${line.kind}-${lineIdx}`}
          className="hb-code-line"
          data-kind={line.kind}
        >
          <span className="hb-line-num" aria-hidden="true">
            {line.line}
          </span>
          <span className="hb-line-sig" aria-hidden="true">
            {line.kind === "add" ? "+" : line.kind === "del" ? "−" : " "}
          </span>
          <code className="hb-line-text">{line.code}</code>
        </div>
      ))}
    </div>
  )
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
  const [preview, setPreview] = useState<Record<string, string>>({})
  const [subjects, setSubjects] = useState<Record<CommitBucketId, string>>(() => ({
    ...INITIAL_SUBJECTS,
  }))
  const [committed, setCommitted] = useState<CommittedRecord[]>([])
  const [stagedSession, setStagedSession] = useState<StagedSession | null>(null)
  const [historyEntries, setHistoryEntries] = useState<readonly HistoryEntry[]>(
    []
  )
  const [historyOpen, setHistoryOpen] = useState(false)
  const [snapshotOpen, setSnapshotOpen] = useState(false)
  const [snapshotData, setSnapshotData] = useState<AgentComponent[]>([])
  const [justLandedId, setJustLandedId] = useState<string | null>(null)
  const [status, setStatus] = useState<StatusBanner>({
    text: "Drag any diff hunk card into a virtual commit basket, or press Space + Arrows.",
    kind: "idle",
  })

  const listsRef = useRef(lists)
  listsRef.current = lists
  const mountedRef = useRef(true)
  const stagedRef = useRef<StagedSession | null>(null)
  const previewBusyRef = useRef<Promise<void>>(Promise.resolve())
  const routeIndexRef = useRef<HTMLElement | null>(null)
  const syncingRef = useRef(false)
  const landedTimerRef = useRef<number | null>(null)

  const hunkControllers = useMemo(
    () =>
      Object.fromEntries(
        HUNKS.map((hunk) => [hunk.id, createSelectController<BucketId>()])
      ) as Record<string, SelectController<BucketId>>,
    []
  )

  const historyRef = useRef<ReturnType<typeof createHistory> | null>(null)

  useEffect(() => {
    const history = createHistory(agent, {
      within: () => routeIndexRef.current,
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
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (landedTimerRef.current !== null) {
        window.clearTimeout(landedTimerRef.current)
      }
    }
  }, [])

  const pulseLanded = useCallback((hunkId?: string) => {
    if (!hunkId) return
    setJustLandedId(hunkId)
    if (landedTimerRef.current !== null) {
      window.clearTimeout(landedTimerRef.current)
    }
    landedTimerRef.current = window.setTimeout(() => {
      setJustLandedId(null)
      landedTimerRef.current = null
    }, 480)
  }, [])

  const refreshSnapshot = useCallback(() => {
    setSnapshotData(
      agent
        .snapshot()
        .filter((entry) => !entry.offPage && entry.component !== "more")
    )
  }, [agent])

  useEffect(() => {
    if (snapshotOpen) refreshSnapshot()
  }, [snapshotOpen, lists, preview, subjects, committed, refreshSnapshot])

  const handleBoardValueChange = useCallback(
    (
      nextLists: TransferLists,
      details: { source: ChangeSource; key?: string; reason?: string }
    ) => {
      const prev = listsRef.current
      listsRef.current = nextLists
      setLists(nextLists)

      if (details.key && details.reason === "drag") {
        pulseLanded(details.key)
      }

      syncingRef.current = true
      try {
        for (const hunk of HUNKS) {
          const prevBucket = findHunkBucket(prev, hunk.id)
          const nextBucket = findHunkBucket(nextLists, hunk.id)
          if (nextBucket && prevBucket !== nextBucket) {
            const reason =
              details.source === "agent" ? "imperative" : "item-press"
            withSource(details.source, () => {
              hunkControllers[hunk.id].setValue(nextBucket, { reason })
            })
          }
        }
      } finally {
        syncingRef.current = false
      }
    },
    [hunkControllers, pulseLanded]
  )

  const handleBoardPreviewChange = useCallback(
    (nextPreview: Record<string, string>) => {
      setPreview(nextPreview)
      if (Object.keys(nextPreview).length === 0) {
        stagedRef.current = null
        setStagedSession(null)
      }
    },
    []
  )

  const handleRouteSelectChange = useCallback(
    (
      hunkId: string,
      nextBucket: BucketId | null,
      details?: { cancel: () => void }
    ) => {
      if (syncingRef.current) return
      if (!mountedRef.current || !nextBucket || !findHunkBucket(listsRef.current, hunkId)) {
        details?.cancel()
        return
      }
      const updated = moveHunkInLists(listsRef.current, hunkId, nextBucket)
      listsRef.current = updated
      setLists(updated)
      pulseLanded(hunkId)
    },
    [pulseLanded]
  )

  const enqueuePreviewOp = useCallback((task: () => Promise<void>) => {
    const next = previewBusyRef.current.then(task, task)
    previewBusyRef.current = next
    return next
  }, [])

  const handlePreviewSmartSort = useCallback(() => {
    return enqueuePreviewOp(async () => {
      if (stagedRef.current) {
        const previous = stagedRef.current
        stagedRef.current = null
        await previous.revert()
        setStagedSession(null)
      }

      const plan = buildSmartSortPlan(listsRef.current)
      const count = Object.keys(plan).length
      if (count === 0) {
        setStatus({
          text: "All active hunks are already placed in their recommended virtual commits.",
          kind: "idle",
        })
        return
      }

      const start = performance.now()
      const staged = await stageChanges(agent, [
        {
          ref: "Git Hunk Commit Builder",
          key: "preview",
          value: plan,
        },
      ])
      if (!mountedRef.current) return
      const elapsedMs = Math.max(1, Math.round(performance.now() - start))

      const session: StagedSession = {
        count,
        plan,
        revert: staged.revert,
      }
      stagedRef.current = session
      setStagedSession(session)
      setStatus({
        text: `Staged Ghost Preview for ${count} hunk${count === 1 ? "" : "s"} via stageChanges(). Review badges, then Commit AI Sort or Discard.`,
        kind: "preview",
        metric: `${count} staged · ${elapsedMs}ms`,
      })
    })
  }, [agent, enqueuePreviewOp])

  const handleCommitAiSort = useCallback(() => {
    return enqueuePreviewOp(async () => {
      const start = performance.now()
      const count = stagedRef.current?.count ?? Object.keys(preview).length
      stagedRef.current = null
      const result = await agent.act({
        steps: [
          {
            ref: "Git Hunk Commit Builder",
            action: "smartSort",
          },
        ],
      })
      if (!mountedRef.current) return
      const elapsedMs = Math.max(1, Math.round(performance.now() - start))
      setStagedSession(null)

      if (result.ok) {
        setStatus({
          text: `Committed AI Smart Sort (${count || "active"} hunks sorted, source: agent). Drag any hunk manually, then try Undo ONLY Agent.`,
          kind: "agent",
          metric: `agent.act · ${elapsedMs}ms`,
        })
      } else {
        setStatus({
          text: result.error?.message ?? "Smart Sort failed.",
          kind: "error",
        })
      }
    })
  }, [agent, enqueuePreviewOp, preview])

  const handleDiscardPreview = useCallback(() => {
    return enqueuePreviewOp(async () => {
      const active = stagedRef.current
      stagedRef.current = null
      if (active) {
        await active.revert()
        if (!mountedRef.current) return
        setStagedSession(null)
      } else {
        setPreview({})
      }
      setStatus({
        text: "Discarded AI Smart Sort preview via stageChanges().revert() — working tree untouched.",
        kind: "idle",
      })
    })
  }, [enqueuePreviewOp])

  const handleUndoAgentOnly = useCallback(async () => {
    const history = historyRef.current
    if (!history) return
    const activeAgentMoves = history
      .entries()
      .filter((entry) => entry.source === "agent" && !entry.reverted).length
    const start = performance.now()
    const failed = await history.undoSource("agent")
    if (!mountedRef.current) return
    const elapsedMs = Math.max(1, Math.round(performance.now() - start))
    const humanPreserved = history
      .entries()
      .filter((entry) => entry.source !== "agent" && !entry.reverted).length

    setStatus({
      text:
        failed.length === 0
          ? `Reverted ${activeAgentMoves} agent hunk move${activeAgentMoves === 1 ? "" : "s"} · ${humanPreserved} human move${humanPreserved === 1 ? "" : "s"} preserved.`
          : `Reverted with ${failed.length} skipped control(s).`,
      kind: failed.length === 0 ? "undo" : "error",
      metric: `undoSource("agent") · ${elapsedMs}ms`,
    })
  }, [])

  const handleCommitBucket = useCallback(
    async (bucketId: CommitBucketId) => {
      const hunkIds = listsRef.current[bucketId] ?? []
      if (hunkIds.length === 0) return
      const result = await agent.act({
        steps: [
          {
            ref: "Git Hunk Commit Builder",
            action: "commitBucket",
            args: [bucketId],
          },
        ],
      })
      if (!mountedRef.current) return
      if (result.ok) {
        const subject = subjects[bucketId] || BUCKET_BY_ID[bucketId].defaultSubject
        setStatus({
          text: `Staged commit "${subject}" (${hunkIds.length} hunk${hunkIds.length === 1 ? "" : "s"}) to local commit stack.`,
          kind: "commit",
        })
      } else {
        setStatus({
          text: result.error?.message ?? "Unable to stage commit.",
          kind: "error",
        })
      }
    },
    [agent, subjects]
  )

  const handleUnstageCommit = useCallback(
    (record: CommittedRecord) => {
      const nextLists = cloneLists(listsRef.current)
      const target = nextLists[record.bucketId] ?? []
      for (const hunkId of record.hunkIds) {
        if (!target.includes(hunkId)) {
          target.push(hunkId)
        }
      }
      nextLists[record.bucketId] = target
      listsRef.current = nextLists
      setLists(nextLists)
      setCommitted((prev) => prev.filter((item) => item.sha !== record.sha))

      syncingRef.current = true
      try {
        for (const hunkId of record.hunkIds) {
          hunkControllers[hunkId].setValue(record.bucketId, {
            reason: "item-press",
          })
        }
      } finally {
        syncingRef.current = false
      }
      setStatus({
        text: `Unstaged commit ${record.sha} back into "${record.subject}".`,
        kind: "idle",
      })
    },
    [hunkControllers]
  )

  const handleResetAll = useCallback(() => {
    return enqueuePreviewOp(async () => {
      if (stagedRef.current) {
        const previous = stagedRef.current
        stagedRef.current = null
        await previous.revert()
        setStagedSession(null)
      }
      const fresh = cloneLists(INITIAL_LISTS)
      listsRef.current = fresh
      setLists(fresh)
      setPreview({})
      setSubjects({ ...INITIAL_SUBJECTS })
      setCommitted([])
      syncingRef.current = true
      try {
        for (const hunk of HUNKS) {
          hunkControllers[hunk.id].setValue("unstaged", {
            reason: "imperative",
          })
        }
      } finally {
        syncingRef.current = false
      }
      historyRef.current?.clear()
      setHistoryEntries([])
      setStatus({
        text: "Working tree reset to 7 unstaged diff hunks.",
        kind: "idle",
      })
    })
  }, [enqueuePreviewOp, hunkControllers])

  const provenanceByHunk = useMemo(() => {
    const map: Record<string, "agent" | "human"> = {}
    for (const entry of historyEntries) {
      if (entry.reverted) continue
      const matchedHunk = HUNKS.find(
        (hunk) => entry.label === `Route ${hunk.file}`
      )
      if (!matchedHunk) continue
      map[matchedHunk.id] = entry.source === "agent" ? "agent" : "human"
    }
    return map
  }, [historyEntries])

  const activeAgentEntries = historyEntries.filter(
    (entry) => entry.source === "agent" && !entry.reverted
  ).length
  const activeHumanEntries = historyEntries.filter(
    (entry) => entry.source !== "agent" && !entry.reverted
  ).length

  const unstagedIds = lists.unstaged ?? []
  const basketAssignedCount = COMMIT_BUCKETS.reduce(
    (sum, bucket) => sum + (lists[bucket.id]?.length ?? 0),
    0
  )
  const workingTreeTotals = computeDiffTotals([
    ...unstagedIds,
    ...COMMIT_BUCKETS.flatMap((bucket) => lists[bucket.id] ?? []),
  ])
  const previewCount = Object.keys(preview).length

  return (
    <div className="demo-hunk-builder">
      <header className="hb-masthead">
        <div className="hb-masthead-left">
          <span className="hb-spec-index">{meta.number}</span>
          <h2 className="hb-title">{meta.title}</h2>
          <span className="hb-branch-pill">
            <span className="hb-branch-dot" aria-hidden="true" />
            main · working tree
          </span>
        </div>

        <div className="hb-telemetry" aria-label="Working tree diff summary">
          <span className="hb-stat">
            <span className="hb-stat-label">Unstaged</span>
            <strong className="hb-stat-val">
              {String(unstagedIds.length).padStart(2, "0")}
            </strong>
          </span>
          <span className="hb-stat-sep" aria-hidden="true" />
          <span className="hb-stat">
            <span className="hb-stat-label">In Baskets</span>
            <strong className="hb-stat-val">
              {String(basketAssignedCount).padStart(2, "0")}
            </strong>
          </span>
          <span className="hb-stat-sep" aria-hidden="true" />
          <span className="hb-stat">
            <span className="hb-stat-label">Diff</span>
            <strong className="hb-stat-add">+{workingTreeTotals.additions}</strong>
            <strong className="hb-stat-del">−{workingTreeTotals.deletions}</strong>
          </span>
        </div>
      </header>

      <section
        className="hb-command-bar"
        data-agent-hidden=""
        aria-label="Agent smart sort and selective undo controls"
      >
        <div className="hb-command-primary">
          <Button
            className="hb-btn hb-btn-ink"
            onClick={() => handlePreviewSmartSort()}
          >
            Agent: Smart Sort Hunks
          </Button>

          {previewCount > 0 || stagedSession ? (
            <div className="hb-preview-actions" role="group" aria-label="Staged AI preview actions">
              <span className="hb-preview-pill">
                Ghost Preview · {previewCount} hunk{previewCount === 1 ? "" : "s"}
              </span>
              <Button
                className="hb-btn hb-btn-orange"
                onClick={() => handleCommitAiSort()}
              >
                Commit AI Sort
              </Button>
              <Button
                className="hb-btn hb-btn-ghost"
                onClick={() => handleDiscardPreview()}
              >
                Discard
              </Button>
            </div>
          ) : null}

          <Button
            className="hb-btn hb-btn-undo"
            disabled={activeAgentEntries === 0}
            onClick={() => handleUndoAgentOnly()}
          >
            Undo ONLY Agent ({activeAgentEntries})
          </Button>
        </div>

        <div className="hb-command-secondary">
          <Button
            className="hb-btn hb-btn-ghost"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen((prev) => !prev)}
          >
            History ({historyEntries.length})
          </Button>
          <Button
            className="hb-btn hb-btn-ghost"
            aria-expanded={snapshotOpen}
            onClick={() => {
              setSnapshotOpen((prev) => {
                const next = !prev
                if (next) refreshSnapshot()
                return next
              })
            }}
          >
            {snapshotOpen ? "Hide Snapshot" : "Snapshot"}
          </Button>
          <Button
            className="hb-btn hb-btn-ghost"
            onClick={() => handleResetAll()}
          >
            Reset
          </Button>
        </div>
      </section>

      <div
        className="hb-status-strip"
        data-kind={status.kind}
        role="status"
        aria-live="polite"
      >
        <span className="hb-status-dot" aria-hidden="true" />
        <span className="hb-status-text">{status.text}</span>
        {status.metric ? (
          <span className="hb-status-metric">{status.metric}</span>
        ) : (
          <span className="hb-status-hint">
            Grab card to drag · Space + Arrows · Enter drops
          </span>
        )}
      </div>

      {historyOpen || snapshotOpen ? (
        <section
          className="hb-drawer"
          data-agent-hidden=""
          aria-label="Provenance history and agent snapshot"
        >
          {historyOpen ? (
            <div className="hb-history-panel">
              <div className="hb-history-head">
                <span className="hb-history-title">
                  <code>createHistory(agent)</code> · Selective Provenance
                </span>
                <div className="hb-history-tags">
                  <span className="hb-tag-human">Human {activeHumanEntries}</span>
                  <span className="hb-tag-agent">Agent {activeAgentEntries}</span>
                </div>
              </div>
              {historyEntries.length === 0 ? (
                <p className="hb-history-empty">
                  Run <strong>Agent: Smart Sort Hunks</strong> →{" "}
                  <strong>Commit AI Sort</strong>, drag a hunk manually, then
                  click <strong>Undo ONLY Agent</strong>.
                </p>
              ) : (
                <ol className="hb-history-list">
                  {[...historyEntries].reverse().map((entry) => (
                    <li
                      key={entry.id}
                      className="hb-history-row"
                      data-source={entry.source === "agent" ? "agent" : "human"}
                      data-reverted={entry.reverted ? "" : undefined}
                    >
                      <span className="hb-history-badge">
                        {entry.source === "agent" ? "AGENT" : "HUMAN"}
                      </span>
                      <span className="hb-history-desc">
                        {describeEntry(entry)}
                      </span>
                      {entry.reverted ? (
                        <span className="hb-history-reverted">REVERTED</span>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          ) : null}

          {snapshotOpen ? (
            <pre className="hb-snapshot-pre">
              {JSON.stringify(snapshotData, null, 2)}
            </pre>
          ) : null}
        </section>
      ) : null}

      <HunkBuilder
        aria-label="Git Hunk Commit Builder"
        value={lists}
        preview={preview}
        subjects={subjects}
        committed={committed}
        onValueChange={handleBoardValueChange}
        onPreviewChange={handleBoardPreviewChange}
        onSubjectsChange={(next) => setSubjects(next)}
        onCommittedChange={(next) => setCommitted(next)}
        className="hb-workspace"
      >
        {({
          lists: liveLists,
          preview: livePreview,
          pointerDrag,
          subjects: liveSubjects,
        }) => {
          const liveUnstaged = liveLists.unstaged ?? []
          const unstagedTotals = computeDiffTotals(liveUnstaged)

          const renderHunkCard = (
            hunkId: string,
            bucketId: BucketId,
            index: number
          ) => {
            const hunk = HUNK_BY_ID[hunkId]
            if (!hunk) return null
            const previewBucketId = livePreview[hunkId] as
              | CommitBucketId
              | undefined
            const previewSubject = previewBucketId
              ? liveSubjects[previewBucketId] ||
                BUCKET_BY_ID[previewBucketId].defaultSubject
              : null
            const provenance =
              bucketId !== "unstaged" ? provenanceByHunk[hunkId] : undefined
            const bucketLabel =
              bucketId === "unstaged"
                ? "Unstaged Hunks"
                : liveSubjects[bucketId] || BUCKET_BY_ID[bucketId].defaultSubject

            return (
              <HunkBuilderCard
                key={hunkId}
                value={hunkId}
                bucket={bucketId}
                index={index}
                aria-label={`${hunk.file}, +${hunk.additions} -${hunk.deletions}, in ${bucketLabel}${previewSubject ? `, AI suggests ${previewSubject}` : ""}`}
                className="hb-hunk-card"
                data-just-landed={justLandedId === hunkId ? "" : undefined}
              >
                <div className="hb-hunk-head">
                  <div className="hb-hunk-file-group">
                    <span className="hb-grip" aria-hidden="true">
                      ⋮⋮
                    </span>
                    <span className="hb-file-name">
                      {hunk.directory ? (
                        <span className="hb-file-dir">{hunk.directory}</span>
                      ) : null}
                      <strong>{hunk.file}</strong>
                    </span>
                    <span className="hb-hunk-range">{hunk.range}</span>
                  </div>

                  <div className="hb-hunk-meta">
                    {previewSubject ? (
                      <span
                        className="hb-ghost-badge"
                        data-target={previewBucketId}
                      >
                        → {previewSubject}
                      </span>
                    ) : provenance ? (
                      <span
                        className="hb-provenance-chip"
                        data-source={provenance}
                      >
                        {provenance === "agent" ? "AI" : "MANUAL"}
                      </span>
                    ) : null}
                    <span className="hb-diff-pill hb-diff-add">
                      +{hunk.additions}
                    </span>
                    <span className="hb-diff-pill hb-diff-del">
                      −{hunk.deletions}
                    </span>
                  </div>
                </div>

                {renderDiffSnippet(hunk)}
              </HunkBuilderCard>
            )
          }

          return (
            <>
              <div className="hb-col-left">
                <HunkBuilderTray
                  value="unstaged"
                  className="hb-tray hb-pool-tray"
                  aria-label="Unstaged Hunks container"
                >
                  <header className="hb-tray-header">
                    <div className="hb-tray-title-row">
                      <h3 className="hb-tray-title">
                        Unstaged Hunks ({liveUnstaged.length})
                      </h3>
                      <span className="hb-tray-totals">
                        <span className="hb-diff-add">
                          +{unstagedTotals.additions}
                        </span>{" "}
                        <span className="hb-diff-del">
                          −{unstagedTotals.deletions}
                        </span>
                      </span>
                    </div>
                    <p className="hb-tray-sub">
                      {pointerDrag && pointerDrag.fromBucket !== "unstaged"
                        ? "Release here to return hunk to working tree"
                        : "Drag any code diff hunk into a virtual commit basket on the right"}
                    </p>
                  </header>

                  <HunkBuilderBucket
                    value="unstaged"
                    aria-label="Unstaged Hunks"
                    className="hb-hunk-list"
                  >
                    {liveUnstaged.length === 0 ? (
                      <li className="hb-empty-slot" aria-hidden="true">
                        All working-tree hunks assigned — drag any hunk back
                        here to unstage
                      </li>
                    ) : null}
                    {liveUnstaged.map((hunkId, idx) =>
                      renderHunkCard(hunkId, "unstaged", idx)
                    )}
                  </HunkBuilderBucket>
                </HunkBuilderTray>
              </div>

              <div className="hb-col-right">
                <div className="hb-right-head">
                  <h3 className="hb-section-eyebrow">
                    Virtual Commit Baskets ({COMMIT_BUCKETS.length})
                  </h3>
                  <span className="hb-right-note">
                    Editable subjects · atomic staging
                  </span>
                </div>

                <div className="hb-baskets-stack">
                  {COMMIT_BUCKETS.map((bucket) => {
                    const hunkIds = liveLists[bucket.id] ?? []
                    const totals = computeDiffTotals(hunkIds)
                    const subject =
                      liveSubjects[bucket.id] ?? bucket.defaultSubject
                    const previewIncoming = Object.entries(livePreview)
                      .filter(([, target]) => target === bucket.id)
                      .map(([hunkId]) => HUNK_BY_ID[hunkId]?.file)
                      .filter(Boolean)

                    return (
                      <HunkBuilderTray
                        key={bucket.id}
                        value={bucket.id}
                        className="hb-tray hb-basket-tray"
                        data-accent={bucket.accent}
                        aria-label={`Commit basket ${subject}`}
                      >
                        <header className="hb-basket-head">
                          <div className="hb-basket-subject-wrap">
                            <span
                              className="hb-basket-dot"
                              data-accent={bucket.accent}
                              aria-hidden="true"
                            />
                            <Input
                              className="hb-subject-input"
                              aria-label={`Commit message (${bucket.scopeTag})`}
                              value={subject}
                              onValueChange={(nextSubject) =>
                                setSubjects((prev) => ({
                                  ...prev,
                                  [bucket.id]: nextSubject,
                                }))
                              }
                            />
                          </div>

                          <div className="hb-basket-actions">
                            <span className="hb-basket-counts">
                              <span>
                                {hunkIds.length}{" "}
                                {hunkIds.length === 1 ? "file" : "files"}
                              </span>
                              <span className="hb-diff-add">
                                +{totals.additions}
                              </span>
                              <span className="hb-diff-del">
                                −{totals.deletions}
                              </span>
                            </span>
                            <Button
                              className="hb-stage-btn"
                              aria-label={`Stage commit (${bucket.scopeTag})`}
                              disabled={hunkIds.length === 0}
                              onClick={() => handleCommitBucket(bucket.id)}
                            >
                              Stage Commit
                            </Button>
                          </div>
                        </header>

                        {previewIncoming.length > 0 ? (
                          <div className="hb-basket-preview-bar">
                            <span className="hb-basket-preview-tag">
                              AI PREVIEW +{previewIncoming.length}
                            </span>
                            <span className="hb-basket-preview-files">
                              {previewIncoming.join(" · ")}
                            </span>
                          </div>
                        ) : null}

                        <HunkBuilderBucket
                          value={bucket.id}
                          aria-label={subject}
                          className="hb-hunk-list hb-basket-list"
                        >
                          {hunkIds.length === 0 ? (
                            <li className="hb-empty-slot" aria-hidden="true">
                              Drop diff hunks here to build{" "}
                              <code>{subject}</code>
                            </li>
                          ) : null}
                          {hunkIds.map((hunkId, idx) =>
                            renderHunkCard(hunkId, bucket.id, idx)
                          )}
                        </HunkBuilderBucket>
                      </HunkBuilderTray>
                    )
                  })}
                </div>

                {committed.length > 0 ? (
                  <section
                    className="hb-committed-ledger"
                    aria-label="Staged commits"
                    data-agent-hidden=""
                  >
                    <div className="hb-ledger-head">
                      <span className="hb-section-eyebrow">
                        Staged Commits ({committed.length})
                      </span>
                      <span className="hb-right-note">Ready to push</span>
                    </div>
                    <ul className="hb-ledger-list">
                      {committed.map((record) => (
                        <li key={record.sha} className="hb-ledger-row">
                          <div className="hb-ledger-info">
                            <code className="hb-ledger-sha">{record.sha}</code>
                            <strong className="hb-ledger-subject">
                              {record.subject}
                            </strong>
                            <span className="hb-ledger-meta">
                              {record.hunkIds.length}{" "}
                              {record.hunkIds.length === 1 ? "file" : "files"} ·{" "}
                              <span className="hb-diff-add">
                                +{record.additions}
                              </span>{" "}
                              <span className="hb-diff-del">
                                −{record.deletions}
                              </span>
                            </span>
                          </div>
                          <Button
                            className="hb-btn hb-btn-ghost hb-unstage-btn"
                            onClick={() => handleUnstageCommit(record)}
                          >
                            Unstage
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </div>

              <HunkBuilderGhost className="hb-drag-ghost">
                {({ hunkId, hoveredBucket }) => {
                  const ghostHunk = hunkId ? HUNK_BY_ID[hunkId] : null
                  if (!ghostHunk) return null
                  const hoverLabel = hoveredBucket
                    ? hoveredBucket === "unstaged"
                      ? "Unstaged Hunks"
                      : liveSubjects[hoveredBucket] ||
                        BUCKET_BY_ID[hoveredBucket].defaultSubject
                    : null

                  return (
                    <div className="hb-ghost-card">
                      <div className="hb-hunk-head">
                        <div className="hb-hunk-file-group">
                          <span className="hb-grip" aria-hidden="true">
                            ⋮⋮
                          </span>
                          <span className="hb-file-name">
                            {ghostHunk.directory ? (
                              <span className="hb-file-dir">
                                {ghostHunk.directory}
                              </span>
                            ) : null}
                            <strong>{ghostHunk.file}</strong>
                          </span>
                        </div>
                        <div className="hb-hunk-meta">
                          <span className="hb-diff-pill hb-diff-add">
                            +{ghostHunk.additions}
                          </span>
                          <span className="hb-diff-pill hb-diff-del">
                            −{ghostHunk.deletions}
                          </span>
                        </div>
                      </div>
                      {renderDiffSnippet(ghostHunk)}
                      {hoverLabel ? (
                        <div className="hb-ghost-target">
                          Drop into <strong>{hoverLabel}</strong>
                        </div>
                      ) : null}
                    </div>
                  )
                }}
              </HunkBuilderGhost>
            </>
          )
        }}
      </HunkBuilder>

      <section
        ref={routeIndexRef}
        className="hb-route-index"
        aria-label="Working Tree Quick Route Index"
      >
        <div className="hb-route-head">
          <h3 className="hb-route-title">Working Tree Index · Per-Hunk Routing</h3>
          <span className="hb-route-sub">
            Synced live with drag-and-drop &amp; createHistory(agent) for surgical AI-only undo
          </span>
        </div>

        <div className="hb-route-grid">
          {HUNKS.map((hunk) => {
            const currentBucket = findHunkBucket(lists, hunk.id)
            const isCommitted = !currentBucket
            const provenance =
              currentBucket && currentBucket !== "unstaged"
                ? provenanceByHunk[hunk.id]
                : undefined

            return (
              <div
                key={hunk.id}
                className="hb-route-row"
                data-bucket={currentBucket ?? "committed"}
              >
                <div className="hb-route-file">
                  <span className="hb-route-name">{hunk.file}</span>
                  <span className="hb-route-stats">
                    <span className="hb-diff-add">+{hunk.additions}</span>{" "}
                    <span className="hb-diff-del">−{hunk.deletions}</span>
                  </span>
                  {provenance ? (
                    <span
                      className="hb-provenance-chip"
                      data-source={provenance}
                    >
                      {provenance === "agent" ? "AI" : "MANUAL"}
                    </span>
                  ) : null}
                </div>

                <Select<BucketId>
                  controller={hunkControllers[hunk.id]}
                  value={currentBucket ?? "unstaged"}
                  disabled={isCommitted}
                  items={ROUTE_BUCKET_OPTIONS}
                  onValueChange={(nextBucket, details) =>
                    handleRouteSelectChange(hunk.id, nextBucket, details)
                  }
                >
                  <SelectLabel className="hb-sr-only">
                    Route {hunk.file}
                  </SelectLabel>
                  <SelectTrigger className="hb-route-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="hb-route-popover">
                    {ROUTE_BUCKET_OPTIONS.map((option) => (
                      <SelectItem
                        key={option.value}
                        value={option.value}
                        className="hb-route-option"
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
        </div>
      </section>
    </div>
  )
}
