"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  createHistory,
  describeEntry,
  stageChanges,
  type HistoryEntry,
} from "@ui-sdk/react/history"
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@ui-sdk/react/progress"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  CONFLICT_HUNKS,
  HUNK_BY_ID,
  HUNK_IDS,
  HUNK_KEY_TO_ID,
  HUNK_KEYS,
  INITIAL_RESOLUTIONS,
  buildMergedOutput,
  countResolvedHunks,
  resolutionToDisplayMode,
  resolutionToLabel,
  resolutionToOrder,
  type HunkId,
  type HunkKey,
  type HunkResolution,
  type HunkResolutions,
  type ZipperPosition,
} from "./data"
import type { MergeZipperChangeReason } from "./merge-zipper"
import {
  MergeZipper,
  MergeZipperHunk,
  MergeZipperOrderRow,
  MergeZipperOrderToggle,
  MergeZipperThumb,
  MergeZipperTrack,
  MergeZipperZone,
} from "./parts"
import "./styles.css"

export const meta = {
  id: "21-merge-zipper",
  number: "X4",
  title: "3-Way Merge · Interactive Zipper",
  subtitle:
    "Tactile monochrome 3-way conflict studio with draggable physical zipper sliders, dual-block order flipping, live unified output, staged AI semantic previews, and agent-only undo.",
  inspiredBy: "Kaleidoscope · Zed Diff · Teenage Engineering",
  uiSdkBehaviors: [
    "definePrimitive",
    "createRovingFocus",
    "createHistory",
    "undoSource",
    "stageChanges",
    "data-agent-confirm",
  ],
  agentHighlight:
    "Stages AI-synthesized semantic merges on unresolved hunks via stageChanges() for live preview (Commit AI Merge / Discard), reverts only agent hunks via undoSource('agent') while keeping human picks, and gates Commit Merge with data-agent-confirm.",
} as const

type StagedPreview = {
  hunkIds: HunkId[]
  appliedCount: number
  elapsedMs: number
  revert: () => Promise<unknown>
}

type StatusBanner = {
  tone: "idle" | "agent" | "staged" | "undo" | "committed" | "warning"
  text: string
  meta?: string
}

type HunkAuthor = "human" | "agent" | null

const ZIPPER_STATIONS: readonly {
  target: ZipperPosition
  label: string
  keyHint: string
}[] = [
  { target: "current", label: "Current", keyHint: "1" },
  { target: "both", label: "Both", keyHint: "2" },
  { target: "incoming", label: "Incoming", keyHint: "3" },
]

function countUndoableAgentHunks(entries: readonly HistoryEntry[]): number {
  let count = 0
  for (const key of HUNK_KEYS) {
    const keyEntries = entries.filter(
      (entry) => entry.key === key && !entry.reverted
    )
    if (keyEntries.length === 0) continue
    const hasAgent = keyEntries.some((entry) => entry.source === "agent")
    if (!hasAgent) continue

    const initialValue = keyEntries[0].previous
    const lastNonAgent = [...keyEntries]
      .reverse()
      .find((entry) => entry.source !== "agent")
    const baseline = lastNonAgent ? lastNonAgent.value : initialValue
    const latest = keyEntries[keyEntries.length - 1].value
    if (latest !== baseline) count += 1
  }
  return count
}

function deriveAuthorsFromHistory(
  entries: readonly HistoryEntry[],
  resolutions: HunkResolutions
): Record<HunkId, HunkAuthor> {
  const authors: Record<HunkId, HunkAuthor> = {
    "session-ttl": null,
    "token-refresh-guard": null,
    "error-telemetry": null,
    "export-surface": null,
  }
  for (const key of HUNK_KEYS) {
    const hunkId = HUNK_KEY_TO_ID[key]
    if (resolutions[hunkId] === "unresolved") {
      authors[hunkId] = null
      continue
    }
    const latest = [...entries]
      .reverse()
      .find((entry) => entry.key === key && !entry.reverted)
    if (latest) {
      authors[hunkId] = latest.source === "agent" ? "agent" : "human"
    } else {
      authors[hunkId] = resolutions[hunkId] === "semantic" ? "agent" : "human"
    }
  }
  return authors
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [localAgent] = useState(() => (externalAgent ? null : createAgent()))
  const activeAgent = externalAgent ?? localAgent!

  const [resolutions, setResolutions] = useState<HunkResolutions>(() => ({
    ...INITIAL_RESOLUTIONS,
  }))
  const [committed, setCommitted] = useState(false)
  const [staged, setStaged] = useState<StagedPreview | null>(null)
  const [historyEntries, setHistoryEntries] = useState<readonly HistoryEntry[]>(
    []
  )
  const [historyOpen, setHistoryOpen] = useState(false)
  const [status, setStatus] = useState<StatusBanner>({
    tone: "idle",
    text: "Slide any zipper handle left, center, or right — or let the agent stage semantic merges.",
  })

  const zipperRegionRef = useRef<HTMLDivElement | null>(null)
  const historyRef = useRef<ReturnType<typeof createHistory> | null>(null)
  const resolutionsRef = useRef(resolutions)
  resolutionsRef.current = resolutions
  const stagedRef = useRef<StagedPreview | null>(null)
  stagedRef.current = staged

  useEffect(() => {
    const history = createHistory(activeAgent, {
      within: () => zipperRegionRef.current,
      keys: [...HUNK_KEYS],
      coalesce: false,
    })
    historyRef.current = history
    const sync = () => setHistoryEntries([...history.entries()])
    sync()
    const unsubscribe = history.subscribe(sync)
    return () => {
      unsubscribe()
      history.destroy()
      historyRef.current = null
    }
  }, [activeAgent])

  const handleHunkChange = useCallback(
    (
      hunkId: HunkId,
      next: HunkResolution,
      details: ChangeDetails<MergeZipperChangeReason>
    ) => {
      const updated = { ...resolutionsRef.current, [hunkId]: next }
      resolutionsRef.current = updated
      setResolutions(updated)
      if (next === "unresolved") {
        setCommitted(false)
      }
      if (details.source !== "agent" && stagedRef.current) {
        const remaining = stagedRef.current.hunkIds.filter(
          (id) => id !== hunkId
        )
        if (remaining.length === 0) {
          stagedRef.current = null
          setStaged(null)
        } else if (remaining.length !== stagedRef.current.hunkIds.length) {
          const nextStaged = { ...stagedRef.current, hunkIds: remaining }
          stagedRef.current = nextStaged
          setStaged(nextStaged)
        }
      }
      if (details.source !== "agent" && details.reason !== "reset") {
        setStatus({
          tone: "idle",
          text: `${HUNK_BY_ID[hunkId].title} -> ${resolutionToLabel(next)}`,
          meta: details.source,
        })
      }
    },
    []
  )

  const handleSessionTtlChange = useCallback(
    (val: HunkResolution, details: ChangeDetails<MergeZipperChangeReason>) =>
      handleHunkChange("session-ttl", val, details),
    [handleHunkChange]
  )
  const handleTokenRefreshGuardChange = useCallback(
    (val: HunkResolution, details: ChangeDetails<MergeZipperChangeReason>) =>
      handleHunkChange("token-refresh-guard", val, details),
    [handleHunkChange]
  )
  const handleErrorTelemetryChange = useCallback(
    (val: HunkResolution, details: ChangeDetails<MergeZipperChangeReason>) =>
      handleHunkChange("error-telemetry", val, details),
    [handleHunkChange]
  )
  const handleExportSurfaceChange = useCallback(
    (val: HunkResolution, details: ChangeDetails<MergeZipperChangeReason>) =>
      handleHunkChange("export-surface", val, details),
    [handleHunkChange]
  )

  const handleCommittedChange = useCallback((next: boolean) => {
    setCommitted(next)
    if (next) {
      stagedRef.current = null
      setStaged(null)
      setStatus({
        tone: "committed",
        text: "Merged auth-session.ts committed cleanly to branch (4 / 4 conflicts resolved).",
        meta: "merge 8f4c2a1",
      })
    }
  }, [])

  const runSemanticStage = useCallback(async () => {
    if (stagedRef.current) return
    const unresolved = CONFLICT_HUNKS.filter(
      (hunk) => resolutionsRef.current[hunk.id] === "unresolved"
    )
    if (unresolved.length === 0) {
      setStatus({
        tone: "idle",
        text: "All 4 conflicts are already resolved — ready to Commit Merge.",
      })
      return
    }

    const startedAt = performance.now()
    const result = await stageChanges(
      activeAgent,
      unresolved.map((hunk) => ({
        ref: "3-Way Merge Zipper",
        key: hunk.key,
        value: "semantic",
      }))
    )
    const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))

    if (result.applied.length === 0) {
      setStatus({
        tone: "warning",
        text: "Unable to stage AI semantic merge on unresolved hunks.",
      })
      return
    }

    const appliedIds = result.applied
      .map((entry) => HUNK_KEY_TO_ID[entry.key as HunkKey])
      .filter((id): id is HunkId => Boolean(id))

    const session: StagedPreview = {
      hunkIds: appliedIds,
      appliedCount: result.applied.length,
      elapsedMs,
      revert: result.revert,
    }
    stagedRef.current = session
    setStaged(session)
    setStatus({
      tone: "staged",
      text: `Staged AI semantic merge on ${appliedIds.length} unresolved hunk${
        appliedIds.length === 1 ? "" : "s"
      } via stageChanges(). Review output, then Commit AI Merge or Discard.`,
      meta: `${elapsedMs}ms`,
    })
  }, [activeAgent])

  const commitStagedAi = useCallback(() => {
    const current = stagedRef.current
    if (!current) return
    stagedRef.current = null
    setStaged(null)
    setStatus({
      tone: "agent",
      text: `Accepted AI semantic merge on ${current.hunkIds.length} hunk${
        current.hunkIds.length === 1 ? "" : "s"
      }. Use Undo ONLY Agent anytime to roll back AI hunks.`,
      meta: "source: agent",
    })
  }, [])

  const discardStagedAi = useCallback(async () => {
    const current = stagedRef.current
    if (!current) return
    const startedAt = performance.now()
    await current.revert()
    const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))
    stagedRef.current = null
    setStaged(null)
    setStatus({
      tone: "undo",
      text: `Discarded staged AI semantic preview (${current.hunkIds.length} hunk${
        current.hunkIds.length === 1 ? "" : "s"
      } reverted cleanly).`,
      meta: `${elapsedMs}ms`,
    })
  }, [])

  const runUndoAgentOnly = useCallback(async () => {
    const history = historyRef.current
    if (!history) return
    const beforeCount = countUndoableAgentHunks(history.entries())
    if (stagedRef.current) {
      stagedRef.current = null
      setStaged(null)
    }
    const startedAt = performance.now()
    const failed = await history.undoSource("agent")
    const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))
    setCommitted(false)

    const keptHuman = HUNK_IDS.filter(
      (id) => resolutionsRef.current[id] !== "unresolved"
    ).length

    setStatus({
      tone: failed.length === 0 ? "undo" : "warning",
      text:
        failed.length === 0
          ? `Reverted ${beforeCount} AI hunk${
              beforeCount === 1 ? "" : "s"
            } via undoSource("agent") · ${keptHuman} human pick${
              keptHuman === 1 ? "" : "s"
            } preserved.`
          : `Reverted with ${failed.length} skipped change(s).`,
      meta: `${elapsedMs}ms`,
    })
  }, [])

  const handleCommitMergeClick = useCallback(() => {
    const resolved = countResolvedHunks(resolutionsRef.current)
    if (resolved < CONFLICT_HUNKS.length) {
      setStatus({
        tone: "warning",
        text: `Resolve all ${CONFLICT_HUNKS.length} conflicts before committing (${resolved} / ${CONFLICT_HUNKS.length} resolved).`,
      })
      return
    }
    stagedRef.current = null
    setStaged(null)
    setCommitted(true)
    setStatus({
      tone: "committed",
      text: "Committed resolved auth-session.ts merge to branch (4 / 4 conflicts resolved).",
      meta: "merge 8f4c2a1",
    })
  }, [])

  const handleResetConflicts = useCallback(() => {
    stagedRef.current = null
    setStaged(null)
    const fresh = { ...INITIAL_RESOLUTIONS }
    resolutionsRef.current = fresh
    setResolutions(fresh)
    setCommitted(false)
    historyRef.current?.clear()
    setHistoryEntries([])
    setStatus({
      tone: "idle",
      text: "Reset all 4 conflict hunks in auth-session.ts to unresolved.",
    })
  }, [])

  const resolvedCount = countResolvedHunks(resolutions)
  const unresolvedCount = CONFLICT_HUNKS.length - resolvedCount
  const allResolved = resolvedCount === CONFLICT_HUNKS.length
  const undoableAgentCount = useMemo(
    () => countUndoableAgentHunks(historyEntries),
    [historyEntries]
  )
  const stagedSet = useMemo(
    () => new Set<HunkId>(staged?.hunkIds ?? []),
    [staged]
  )
  const hunkAuthors = useMemo(
    () => deriveAuthorsFromHistory(historyEntries, resolutions),
    [historyEntries, resolutions]
  )
  const mergedLines = useMemo(
    () => buildMergedOutput(resolutions, stagedSet),
    [resolutions, stagedSet]
  )

  return (
    <div
      className="demo-merge-zipper"
      data-committed={committed ? "" : undefined}
      data-staging={staged ? "" : undefined}
    >
      <header className="mz-header">
        <div className="mz-header-left">
          <div className="mz-title-row">
            <span className="mz-spec-code">{meta.number}</span>
            <h2 className="mz-title">src/auth/auth-session.ts</h2>
          </div>
          <div className="mz-branch-strip" aria-label="Merge branches">
            <span className="mz-branch-pill" data-branch="current">
              <span className="mz-dot" aria-hidden="true" />
              HEAD · Current
            </span>
            <span className="mz-branch-arrow" aria-hidden="true">
              ⇄
            </span>
            <span className="mz-branch-pill" data-branch="incoming">
              <span className="mz-dot" aria-hidden="true" />
              feature/auth · Incoming
            </span>
          </div>
        </div>

        <div className="mz-progress-wrap">
          <Progress
            value={resolvedCount}
            min={0}
            max={CONFLICT_HUNKS.length}
            getValueLabel={(value, details) =>
              `${value ?? 0} of ${details.max} conflicts resolved`
            }
            className="mz-progress"
          >
            <div className="mz-progress-head">
              <ProgressLabel className="mz-progress-label">
                Merge Resolution Progress
              </ProgressLabel>
              <ProgressValue className="mz-progress-value">
                {`${resolvedCount} / ${CONFLICT_HUNKS.length} Resolved`}
              </ProgressValue>
            </div>
            <ProgressTrack className="mz-progress-track">
              <ProgressIndicator className="mz-progress-indicator" />
            </ProgressTrack>
          </Progress>
        </div>

        <div className="mz-actions">
          <div className="mz-agent-controls" data-agent-hidden="">
            <Button
              className="mz-btn mz-btn-ai"
              disabled={unresolvedCount === 0 || staged !== null}
              onClick={() => void runSemanticStage()}
            >
              <span className="mz-ai-diamond" aria-hidden="true" />
              Agent: Semantic Resolve Remaining
            </Button>
            <Button
              className="mz-btn mz-btn-undo"
              disabled={undoableAgentCount === 0}
              onClick={() => void runUndoAgentOnly()}
            >
              Undo ONLY Agent ({undoableAgentCount})
            </Button>
            <Button
              className="mz-btn mz-btn-ghost"
              aria-expanded={historyOpen}
              onClick={() => setHistoryOpen((prev) => !prev)}
            >
              History ({historyEntries.length})
            </Button>
          </div>

          <Button
            className="mz-btn mz-btn-ghost"
            onClick={handleResetConflicts}
          >
            Reset Conflicts
          </Button>

          <Button
            className="mz-btn mz-btn-commit"
            data-ready={allResolved ? "true" : "false"}
            data-committed={committed ? "true" : "false"}
            data-agent-confirm="Commit resolved auth-session.ts merge to branch?"
            onClick={handleCommitMergeClick}
          >
            {committed ? "Merge Committed" : "Commit Merge"}
          </Button>
        </div>
      </header>

      {staged ? (
        <section
          className="mz-stage-banner"
          aria-label="Staged AI Semantic Merge Preview"
          data-agent-hidden=""
        >
          <div className="mz-stage-info">
            <span className="mz-ai-badge">AI SEMANTIC MERGE</span>
            <p className="mz-stage-text">
              Previewing AI-synthesized merges on{" "}
              <strong>
                {staged.hunkIds.length} hunk
                {staged.hunkIds.length === 1 ? "" : "s"}
              </strong>{" "}
              via <code>stageChanges()</code> ({staged.elapsedMs}ms).
            </p>
          </div>
          <div className="mz-stage-actions">
            <Button className="mz-btn mz-btn-stage-accept" onClick={commitStagedAi}>
              Commit AI Merge
            </Button>
            <Button
              className="mz-btn mz-btn-ghost"
              onClick={() => void discardStagedAi()}
            >
              Discard
            </Button>
          </div>
        </section>
      ) : null}

      <div className="mz-status-bar" data-tone={status.tone} role="status">
        <span className="mz-status-dot" aria-hidden="true" />
        <span className="mz-status-text">{status.text}</span>
        {status.meta ? (
          <span className="mz-status-meta">{status.meta}</span>
        ) : null}
      </div>

      {historyOpen ? (
        <section
          className="mz-history-drawer"
          aria-label="Merge Provenance History"
          data-agent-hidden=""
        >
          <div className="mz-history-head">
            <span className="mz-history-title">
              <code>createHistory(agent)</code> · Per-Hunk Provenance Ledger
            </span>
            <span className="mz-history-summary">
              Active AI hunks: {undoableAgentCount}
            </span>
          </div>
          {historyEntries.length === 0 ? (
            <p className="mz-history-empty">
              Drag a zipper or run <strong>Agent: Semantic Resolve Remaining</strong>{" "}
              to record provenance entries.
            </p>
          ) : (
            <ol className="mz-history-list">
              {[...historyEntries].reverse().map((entry) => (
                <li
                  key={entry.id}
                  className="mz-history-item"
                  data-source={entry.source === "agent" ? "agent" : "human"}
                  data-reverted={entry.reverted ? "" : undefined}
                >
                  <span className="mz-history-tag">
                    {entry.source === "agent" ? "AGENT" : "HUMAN"}
                  </span>
                  <span className="mz-history-desc">
                    {describeEntry(entry)}
                  </span>
                  {entry.reverted ? (
                    <span className="mz-history-reverted">REVERTED</span>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </section>
      ) : null}

      <div className="mz-workspace">
        <div ref={zipperRegionRef} className="mz-hunks-column">
          <MergeZipper
            aria-label="3-Way Merge Zipper"
            sessionTtl={resolutions["session-ttl"]}
            onSessionTtlChange={handleSessionTtlChange}
            tokenRefreshGuard={resolutions["token-refresh-guard"]}
            onTokenRefreshGuardChange={handleTokenRefreshGuardChange}
            errorTelemetry={resolutions["error-telemetry"]}
            onErrorTelemetryChange={handleErrorTelemetryChange}
            exportSurface={resolutions["export-surface"]}
            onExportSurfaceChange={handleExportSurfaceChange}
            committed={committed}
            onCommittedChange={handleCommittedChange}
            className="mz-hunk-stack"
          >
            {CONFLICT_HUNKS.map((hunk) => {
              const resolution = resolutions[hunk.id]
              const mode = resolutionToDisplayMode(resolution)
              const order = resolutionToOrder(resolution)
              const isStaged = stagedSet.has(hunk.id)
              const author = hunkAuthors[hunk.id]
              const currentChosen = mode === "current" || mode === "both"
              const incomingChosen = mode === "incoming" || mode === "both"

              const orderedSides: readonly ("current" | "incoming")[] =
                order === "incoming-first"
                  ? ["incoming", "current"]
                  : ["current", "incoming"]

              return (
                <MergeZipperHunk
                  key={hunk.id}
                  value={hunk.id}
                  data-staged={isStaged ? "" : undefined}
                  className="mz-card"
                >
                  <header className="mz-card-head">
                    <div className="mz-card-title-group">
                      <span className="mz-hunk-index">
                        {String(hunk.index).padStart(2, "0")}
                      </span>
                      <div className="mz-card-titles">
                        <h3 className="mz-card-title">{hunk.title}</h3>
                        <p className="mz-card-summary">{hunk.summary}</p>
                      </div>
                    </div>
                    <div className="mz-card-badges">
                      <span className="mz-range-chip">{hunk.range}</span>
                      {author ? (
                        <span className="mz-author-pill" data-author={author}>
                          {isStaged
                            ? "AI PREVIEW"
                            : author === "agent"
                              ? "AGENT"
                              : "HUMAN"}
                        </span>
                      ) : null}
                      <span className="mz-state-badge" data-mode={mode}>
                        {mode === "unresolved"
                          ? "CONFLICT"
                          : mode === "current"
                            ? "CURRENT"
                            : mode === "both"
                              ? "BOTH"
                              : mode === "incoming"
                                ? "INCOMING"
                                : "AI SEMANTIC"}
                      </span>
                    </div>
                  </header>

                  <div className="mz-wings">
                    <div
                      className="mz-wing mz-wing-current"
                      data-chosen={currentChosen ? "true" : "false"}
                      data-dimmed={mode === "incoming" ? "true" : "false"}
                    >
                      <div className="mz-wing-head">
                        <span className="mz-wing-dot" aria-hidden="true" />
                        <span className="mz-wing-label">HEAD · Current</span>
                        <span className="mz-wing-count">
                          {hunk.currentLines.length}L
                        </span>
                      </div>
                      <pre className="mz-wing-code">
                        <code>
                          {hunk.currentLines.map((line, idx) => (
                            <span key={`${hunk.id}-c-${idx}`} className="mz-wing-line">
                              {line}
                            </span>
                          ))}
                        </code>
                      </pre>
                    </div>

                    <div
                      className="mz-wing mz-wing-incoming"
                      data-chosen={incomingChosen ? "true" : "false"}
                      data-dimmed={mode === "current" ? "true" : "false"}
                    >
                      <div className="mz-wing-head">
                        <span className="mz-wing-dot" aria-hidden="true" />
                        <span className="mz-wing-label">
                          feature/auth · Incoming
                        </span>
                        <span className="mz-wing-count">
                          {hunk.incomingLines.length}L
                        </span>
                      </div>
                      <pre className="mz-wing-code">
                        <code>
                          {hunk.incomingLines.map((line, idx) => (
                            <span key={`${hunk.id}-i-${idx}`} className="mz-wing-line">
                              {line}
                            </span>
                          ))}
                        </code>
                      </pre>
                    </div>
                  </div>

                  {mode === "semantic" ? (
                    <div
                      className="mz-semantic-note"
                      data-staged={isStaged ? "true" : "false"}
                    >
                      <span className="mz-ai-badge">
                        {isStaged ? "STAGED AI SEMANTIC" : "AI SEMANTIC MERGE"}
                      </span>
                      <span className="mz-semantic-copy">{hunk.semanticNote}</span>
                    </div>
                  ) : null}

                  <MergeZipperTrack value={hunk.id} className="mz-zipper-track">
                    <div className="mz-zipper-zones">
                      {ZIPPER_STATIONS.map((station) => (
                        <MergeZipperZone
                          key={`${hunk.id}-${station.target}`}
                          id={`${hunk.id}-${station.target}`}
                          hunk={hunk.id}
                          target={station.target}
                          aria-label={`${hunk.title}: choose ${station.label}`}
                          className="mz-zone-btn"
                        >
                          <span
                            className="mz-zone-dot"
                            data-target={station.target}
                            aria-hidden="true"
                          />
                          <span className="mz-zone-label">{station.label}</span>
                          <kbd className="mz-zone-kbd">{station.keyHint}</kbd>
                        </MergeZipperZone>
                      ))}
                    </div>

                    <div className="mz-zipper-groove">
                      <div className="mz-zipper-teeth" aria-hidden="true" />
                      <div className="mz-zipper-rail">
                        <MergeZipperThumb
                          value={hunk.id}
                          aria-label={`${hunk.title} zipper slider`}
                          className="mz-zipper-thumb"
                        >
                          <span className="mz-thumb-grip" aria-hidden="true">
                            <span />
                            <span />
                            <span />
                          </span>
                          <span className="mz-thumb-readout">
                            {mode === "unresolved"
                              ? "ZIP"
                              : mode === "current"
                                ? "HEAD"
                                : mode === "both"
                                  ? "BOTH"
                                  : mode === "incoming"
                                    ? "INCOMING"
                                    : "AI"}
                          </span>
                        </MergeZipperThumb>
                      </div>
                    </div>
                  </MergeZipperTrack>

                  {mode === "both" ? (
                    <div className="mz-order-panel">
                      <div className="mz-order-head">
                        <span className="mz-order-caption">
                          BOTH BLOCK ORDER · DRAG ROW OR FLIP
                        </span>
                        <MergeZipperOrderToggle
                          id={`${hunk.id}-order-toggle`}
                          hunk={hunk.id}
                          aria-label={`Flip block order for ${hunk.title}`}
                          className="mz-order-flip-btn"
                        >
                          {order === "current-first"
                            ? "Current first ⇅ Incoming second"
                            : "Incoming first ⇅ Current second"}
                        </MergeZipperOrderToggle>
                      </div>

                      <div className="mz-order-rows">
                        {orderedSides.map((side, rankIndex) => {
                          const previewLine =
                            side === "current"
                              ? hunk.currentLines[0].trim()
                              : hunk.incomingLines[0].trim()
                          return (
                            <MergeZipperOrderRow
                              key={`${hunk.id}-order-${side}`}
                              id={`${hunk.id}-order-${side}`}
                              hunk={hunk.id}
                              side={side}
                              className="mz-order-row"
                            >
                              <span className="mz-order-grip" aria-hidden="true">
                                ⋮⋮
                              </span>
                              <span className="mz-order-rank">
                                {String(rankIndex + 1).padStart(2, "0")}
                              </span>
                              <span className="mz-order-side-tag" data-side={side}>
                                {side === "current"
                                  ? "HEAD · Current"
                                  : "feature/auth · Incoming"}
                              </span>
                              <code className="mz-order-preview">
                                {previewLine}
                              </code>
                            </MergeZipperOrderRow>
                          )
                        })}
                      </div>
                    </div>
                  ) : null}
                </MergeZipperHunk>
              )
            })}
          </MergeZipper>
        </div>

        <aside
          className="mz-output-panel"
          aria-label="Merged Output for auth-session.ts"
        >
          <header className="mz-output-head">
            <div className="mz-output-title-group">
              <span
                className="mz-output-led"
                data-ready={allResolved ? "true" : "false"}
                data-staged={staged ? "true" : "false"}
                aria-hidden="true"
              />
              <span className="mz-output-eyebrow">MERGED OUTPUT</span>
              <code className="mz-output-filename">auth-session.ts</code>
            </div>
            <div className="mz-output-meta">
              {staged ? (
                <span className="mz-ai-badge">PREVIEW</span>
              ) : null}
              <span className="mz-output-stat">
                {mergedLines.length} lines
              </span>
              <span
                className="mz-output-stat"
                data-complete={allResolved ? "" : undefined}
              >
                {resolvedCount} / {CONFLICT_HUNKS.length}
              </span>
            </div>
          </header>

          <div className="mz-code-scroll">
            <ol className="mz-code-lines" aria-label="Unified merged source lines">
              {mergedLines.map((line) => (
                <li
                  key={line.id}
                  className="mz-code-row"
                  data-origin={line.origin}
                  data-hunk={line.hunkId}
                  data-staged={line.staged ? "true" : undefined}
                >
                  <span className="mz-line-num" aria-hidden="true">
                    {line.lineNumber}
                  </span>
                  <span className="mz-line-origin" aria-hidden="true">
                    {line.origin === "current"
                      ? "C"
                      : line.origin === "incoming"
                        ? "I"
                        : line.origin === "semantic"
                          ? "AI"
                          : line.origin === "unresolved"
                            ? "!"
                            : "·"}
                  </span>
                  <code className="mz-line-text">
                    {line.text.length > 0 ? line.text : " "}
                  </code>
                </li>
              ))}
            </ol>
          </div>

          <footer className="mz-output-footer">
            <span className="mz-legend-item" data-origin="current">
              <span className="mz-legend-swatch" aria-hidden="true" />
              Current
            </span>
            <span className="mz-legend-item" data-origin="incoming">
              <span className="mz-legend-swatch" aria-hidden="true" />
              Incoming
            </span>
            <span className="mz-legend-item" data-origin="semantic">
              <span className="mz-legend-swatch" aria-hidden="true" />
              AI Semantic
            </span>
            <span className="mz-output-footer-right">
              {unresolvedCount === 0
                ? "0 conflicts remaining"
                : `${unresolvedCount} conflict${
                    unresolvedCount === 1 ? "" : "s"
                  } pending`}
            </span>
          </footer>
        </aside>
      </div>
    </div>
  )
}
