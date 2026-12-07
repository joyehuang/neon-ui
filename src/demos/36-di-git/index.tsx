"use client"

import { createAgent, type AgentComponent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import {
  BRANCH_LIST,
  CONSOLE_KEYS,
  createInitialRepo,
  DEFAULT_BRANCH,
  getBranchSpec,
  PLAY_DEMO_STEPS,
  type BranchId,
  type GitRepoSnapshot,
} from "./data"
import {
  createGitIslandController,
  type GitIslandReason,
} from "./git-island"
import {
  GitIslandBranch,
  GitIslandCompressor,
  GitIslandPill,
  GitIslandRoot,
  GitIslandShell,
  GitIslandWorkbench,
} from "./parts"
import "./styles.css"

export type GalleryAgent = ReturnType<typeof createAgent>

export const meta = {
  id: "36-di-git",
  number: "I14",
  title: "Dynamic Island · Git Squash Morph",
  subtitle:
    "Jet-black obsidian Git Dynamic Island with live commit pips, instant branch switching, physical drag-to-compress commit fusion (3 → 1 atomic SHA), createUndoStack rollback, and human-gated push confirmation.",
  inspiredBy: "GitHub Desktop · Linear · Dynamic Island",
  uiSdkBehaviors: [
    "definePrimitive (git-island)",
    "createUndoStack",
    "createRovingFocus",
    "bindDrag",
    "animateIn",
    "Button",
    "data-agent-confirm",
    "createAgent",
  ],
  agentHighlight:
    "1 agent.act() sequence expands the Git island, switches branches, squashes 3 commits into atomic SHA e8c401, and triggers data-agent-confirm before pushing to origin.",
} as const

type MissionRecord = {
  readonly name: string
  readonly ok: boolean
  readonly elapsedMs: number
  readonly summary: string
  readonly result: unknown
}

type PendingApproval = {
  readonly control: string
  readonly confirm: string
  readonly resolve: (approved: boolean) => void
}

const formatTime = () => {
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, "0")
  const mm = String(now.getMinutes()).padStart(2, "0")
  const ss = String(now.getSeconds()).padStart(2, "0")
  return `${hh}:${mm}:${ss}`
}

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [controller] = useState(() => createGitIslandController())
  const [expanded, setExpanded] = useState<boolean>(false)
  const [branch, setBranch] = useState<BranchId>(DEFAULT_BRANCH)
  const [repo, setRepo] = useState<GitRepoSnapshot>(() => createInitialRepo())
  const [playing, setPlaying] = useState<boolean>(false)
  const [demoStepIndex, setDemoStepIndex] = useState<number>(-1)
  const [lastEvent, setLastEvent] = useState<string>("3 commits ready on feat/island-kit")
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false)
  const [lastMission, setLastMission] = useState<MissionRecord | null>(null)
  const [pendingApproval, setPendingApproval] =
    useState<PendingApproval | null>(null)
  const [snapshotTick, setSnapshotTick] = useState<number>(0)

  const timersRef = useRef<Set<number>>(new Set())
  const rafRef = useRef<number | null>(null)
  const runTokenRef = useRef<number>(0)
  const mountedRef = useRef<boolean>(true)
  const branchRef = useRef<BranchId>(branch)
  const repoRef = useRef<GitRepoSnapshot>(repo)
  branchRef.current = branch
  repoRef.current = repo

  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent
      ? null
      : createAgent({
          allow: (step, { signal }) => {
            if (!step.confirm) return true
            return new Promise<boolean>((resolve) => {
              const finish = (decision: boolean) => {
                setPendingApproval(null)
                resolve(decision)
              }
              const onAbort = () => finish(false)
              signal.addEventListener("abort", onAbort, { once: true })
              setPendingApproval({
                control: step.ref,
                confirm: step.confirm ?? "Confirm Git push",
                resolve: (decision) => {
                  signal.removeEventListener("abort", onAbort)
                  finish(decision)
                },
              })
            })
          },
        })
  )

  const activeAgent = externalAgent ?? localAgent

  const clearScheduledWork = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id)
    }
    timersRef.current.clear()
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id)
      fn()
    }, ms)
    timersRef.current.add(id)
    return id
  }, [])

  const cancelPlayback = useCallback(
    (notifyPrimitive = true) => {
      runTokenRef.current += 1
      clearScheduledWork()
      setDemoStepIndex(-1)
      setPlaying(false)
      const isSquashed = repoRef.current[branchRef.current].squashed
      controller.setCompressPct(isSquashed ? 1 : 0)
      if (notifyPrimitive) {
        controller.stopDemo({ reason: "demo-stop" })
      }
    },
    [clearScheduledWork, controller]
  )

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      runTokenRef.current += 1
      clearScheduledWork()
    }
  }, [clearScheduledWork])

  const animateCompressionSweep = useCallback(
    (durationMs: number, token: number, onComplete: () => void) => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      const start = performance.now()
      const step = (now: number) => {
        if (!mountedRef.current || runTokenRef.current !== token) {
          rafRef.current = null
          return
        }
        const elapsed = now - start
        const raw = durationMs <= 0 ? 1 : Math.min(1, elapsed / durationMs)
        controller.setCompressPct(easeInOutCubic(raw))
        if (raw < 1) {
          rafRef.current = window.requestAnimationFrame(step)
        } else {
          rafRef.current = null
          onComplete()
        }
      }
      rafRef.current = window.requestAnimationFrame(step)
    },
    [controller]
  )

  const startDemoChoreography = useCallback(() => {
    clearScheduledWork()
    const token = ++runTokenRef.current

    controller.resetRepo({ reason: "demo-play" })
    controller.switchBranch("feat/island-kit", { reason: "demo-play" })
    controller.setExpanded(false, { reason: "demo-play" })
    setPlaying(true)
    setDemoStepIndex(0)
    setLastEvent("Demo · 1/5 Compact Branch Pill")

    scheduleTimeout(() => {
      if (!mountedRef.current || runTokenRef.current !== token) return
      setDemoStepIndex(1)
      controller.setExpanded(true, { reason: "demo-play" })
      setLastEvent("Demo · 2/5 Expanded 3 commits")
    }, 650)

    scheduleTimeout(() => {
      if (!mountedRef.current || runTokenRef.current !== token) return
      setDemoStepIndex(2)
      setLastEvent("Demo · 3/5 Compressing 3 nodes → 1 atomic SHA")
      animateCompressionSweep(880, token, () => {
        if (!mountedRef.current || runTokenRef.current !== token) return
        controller.squashCommits({ reason: "demo-play" })
        setLastEvent("Demo · Fused into e8c401")
      })
    }, 1500)

    scheduleTimeout(() => {
      if (!mountedRef.current || runTokenRef.current !== token) return
      setDemoStepIndex(3)
      controller.switchBranch("main", { reason: "demo-play" })
      setLastEvent("Demo · 4/5 Switched to protected main")
    }, 3550)

    scheduleTimeout(() => {
      if (!mountedRef.current || runTokenRef.current !== token) return
      setDemoStepIndex(4)
      controller.switchBranch("feat/island-kit", { reason: "demo-play" })
      setLastEvent("Demo · 5/5 Returned to feat/island-kit")
    }, 4650)

    scheduleTimeout(() => {
      if (!mountedRef.current || runTokenRef.current !== token) return
      controller.setExpanded(false, { reason: "demo-play" })
      setDemoStepIndex(-1)
      setPlaying(false)
      controller.stopDemo({ reason: "demo-stop" })
      setLastEvent("Demo complete · e8c401 ready in compact pill")
    }, 5450)
  }, [animateCompressionSweep, clearScheduledWork, controller, scheduleTimeout])

  const triggerAnimatedSquash = useCallback(
    (targetBranch?: BranchId) => {
      if (playing) cancelPlayback(true)
      const activeBranch = targetBranch ?? branch
      const spec = getBranchSpec(activeBranch)
      const state = repo[activeBranch]
      if (spec.protected || !spec.squashedCommit || state.squashed) return

      if (!expanded) {
        controller.setExpanded(true, { reason: "squash-click" })
      }
      const token = ++runTokenRef.current
      clearScheduledWork()
      setLastEvent(`Compressing ${spec.commits.length} commits → ${spec.squashedCommit.sha}`)
      animateCompressionSweep(320, token, () => {
        if (!mountedRef.current || runTokenRef.current !== token) return
        controller.squashCommits({ reason: "squash-click" })
      })
    },
    [
      animateCompressionSweep,
      branch,
      cancelPlayback,
      clearScheduledWork,
      controller,
      expanded,
      playing,
      repo,
    ]
  )

  const handleExpandedChange = useCallback(
    (next: boolean, details: { reason: GitIslandReason; source: string }) => {
      if (details.source === "agent") {
        try {
          flushSync(() => setExpanded(next))
        } catch {
          setExpanded(next)
        }
      } else {
        setExpanded(next)
      }
      setSnapshotTick((t) => t + 1)
      if (details.reason === "escape-key") {
        setLastEvent("Collapsed via Escape")
      } else if (details.reason === "outside-press") {
        setLastEvent("Collapsed on outside tap")
      } else if (details.reason === "trigger-press") {
        setLastEvent(next ? "Expanded Git workbench" : "Collapsed to branch pill")
      }
    },
    []
  )

  const handleBranchChange = useCallback(
    (next: BranchId, details: { reason: GitIslandReason; source: string }) => {
      if (details.reason !== "demo-play" && playing) {
        cancelPlayback(true)
      }
      if (details.source === "agent") {
        try {
          flushSync(() => setBranch(next))
        } catch {
          setBranch(next)
        }
      } else {
        setBranch(next)
      }
      setSnapshotTick((t) => t + 1)
      if (details.reason !== "demo-play") {
        setLastEvent(`Switched branch → ${next}`)
      }
    },
    [cancelPlayback, playing]
  )

  const handleRepoChange = useCallback(
    (
      next: GitRepoSnapshot,
      details: { reason: GitIslandReason; source: string }
    ) => {
      if (details.source === "agent") {
        try {
          flushSync(() => setRepo(next))
        } catch {
          setRepo(next)
        }
      } else {
        setRepo(next)
      }
      setSnapshotTick((t) => t + 1)
      if (details.reason === "squash-drag") {
        setLastEvent("Drag-compressed 3 commits → 1 verified SHA")
      } else if (details.reason === "squash-click") {
        setLastEvent("Squashed 3 commits → 1 verified SHA")
      } else if (details.reason === "squash-key") {
        setLastEvent("Keyboard-compressed 3 commits → 1 verified SHA")
      } else if (details.reason === "undo-squash") {
        setLastEvent("Undid squash via createUndoStack")
      } else if (details.reason === "push-commit") {
        setLastEvent("Pushed verified atomic commit to origin")
      } else if (details.reason === "reset") {
        setLastEvent("Reset repository to 3 un-squashed commits")
      }
    },
    []
  )

  const handlePlayingChange = useCallback(
    (next: boolean, details: { reason: GitIslandReason; source: string }) => {
      if (next) {
        if (details.source === "agent") {
          try {
            flushSync(() => setPlaying(true))
          } catch {
            setPlaying(true)
          }
        }
        startDemoChoreography()
      } else {
        if (details.source === "agent") {
          try {
            flushSync(() => cancelPlayback(false))
          } catch {
            cancelPlayback(false)
          }
        } else {
          cancelPlayback(false)
        }
        setLastEvent("Playback stopped")
      }
      setSnapshotTick((t) => t + 1)
    },
    [cancelPlayback, startDemoChoreography]
  )

  const activeSpec = useMemo(() => getBranchSpec(branch), [branch])
  const activeState = repo[branch]
  const commitCount = activeState.squashed ? 1 : activeSpec.commits.length
  const canUndoNow = Object.values(repo).some((entry) => entry.squashed)

  const handlePushSquashed = useCallback(() => {
    if (playing) cancelPlayback(true)
    controller.pushSquashed({
      reason: "push-commit",
      timestamp: formatTime(),
    })
  }, [cancelPlayback, controller, playing])

  const runAgentMission = useCallback(async () => {
    if (!activeAgent) return
    if (playing) cancelPlayback(true)
    const startedAt = performance.now()
    const result = await activeAgent.act({
      steps: [
        { ref: "Git Dynamic Island", action: "setExpanded", args: [true] },
        {
          ref: "Git Dynamic Island",
          action: "switchBranch",
          args: ["feat/island-kit"],
        },
        { ref: "Git Dynamic Island", action: "squashCommits" },
        { ref: "Push Squashed Commit", action: "press" },
      ],
    })
    const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))
    setLastMission({
      name: "Squash & Confirm Push",
      ok: result.ok,
      elapsedMs,
      summary: result.ok
        ? "Squashed e8c401 + human-approved push"
        : result.error?.message ?? "Blocked by data-agent-confirm",
      result,
    })
    setLastEvent(
      result.ok
        ? `Agent squashed & pushed e8c401 (${elapsedMs}ms)`
        : "Agent push gated by data-agent-confirm"
    )
    setSnapshotTick((t) => t + 1)
  }, [activeAgent, cancelPlayback, playing])

  const handleConsoleKey = useCallback(
    (action: (typeof CONSOLE_KEYS)[number]["action"]) => {
      if (action === "toggle-expand") {
        if (playing) cancelPlayback(true)
        controller.setExpanded(!expanded, { reason: "trigger-press" })
      } else if (action === "squash") {
        if (activeSpec.protected) {
          controller.switchBranch("feat/island-kit", { reason: "branch-select" })
          triggerAnimatedSquash("feat/island-kit")
        } else {
          triggerAnimatedSquash()
        }
      } else if (action === "undo") {
        if (playing) cancelPlayback(true)
        if (!expanded) controller.setExpanded(true, { reason: "undo-squash" })
        controller.undoSquash({ reason: "undo-squash" })
      } else if (action === "cycle-branch") {
        if (playing) cancelPlayback(true)
        const idx = BRANCH_LIST.findIndex((b) => b.id === branch)
        const next = BRANCH_LIST[(idx + 1) % BRANCH_LIST.length].id
        controller.switchBranch(next, { reason: "branch-select" })
      } else if (action === "agent-mission") {
        void runAgentMission()
      }
    },
    [
      activeSpec.protected,
      branch,
      cancelPlayback,
      controller,
      expanded,
      playing,
      runAgentMission,
      triggerAnimatedSquash,
    ]
  )

  const [mountedControls, setMountedControls] = useState<AgentComponent[]>([])

  const refreshMountedControls = useCallback(() => {
    if (!activeAgent) {
      setMountedControls([])
      return
    }
    setMountedControls(
      activeAgent
        .snapshot()
        .filter((entry) => !entry.offPage && entry.component !== "more")
    )
  }, [activeAgent])

  useEffect(() => {
    refreshMountedControls()
  }, [refreshMountedControls, expanded, branch, repo, playing, drawerOpen, snapshotTick])

  useEffect(() => {
    if (!activeAgent) return
    let rafId = 0
    const schedule = () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        refreshMountedControls()
      })
    }
    const unsub = activeAgent.subscribe(schedule)
    return () => {
      unsub()
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [activeAgent, refreshMountedControls])

  const statusTone = playing
    ? "orange"
    : activeState.squashed || activeSpec.protected
      ? "emerald"
      : "amber"

  const statusLabel =
    playing && demoStepIndex >= 0
      ? PLAY_DEMO_STEPS[demoStepIndex]
      : activeSpec.protected
        ? "main · clean"
        : activeState.pushed
          ? `${activeSpec.squashedCommit?.sha} · pushed`
          : activeState.squashed
            ? `${activeSpec.squashedCommit?.sha} · fused`
            : `${branch} · ↑${commitCount}`

  const confirmMessage = activeSpec.squashedCommit
    ? `Force-push squashed atomic commit ${activeSpec.squashedCommit.sha} (${activeSpec.squashedCommit.message}) to origin/${branch}`
    : `Push branch ${branch} to origin`

  return (
    <div
      className="demo-di-git"
      data-expanded={expanded ? "" : undefined}
      data-branch={branch}
      data-squashed={activeState.squashed ? "" : undefined}
      data-playing={playing ? "" : undefined}
    >
      <div className="dg-studio-frame">
        <header
          className="dg-studio-bar"
          data-island-keep-open=""
          data-agent-hidden=""
        >
          <div className="dg-studio-brand">
            <span className="dg-studio-code">I14</span>
            <h1 className="dg-studio-title">Dynamic Island · Git Squash Morph</h1>
          </div>

          <div className="dg-studio-actions">
            <span className="dg-status-pill" data-tone={statusTone}>
              <span className="dg-status-dot" aria-hidden="true" />
              {statusLabel}
            </span>

            <button
              type="button"
              className="dg-play-btn"
              data-playing={playing ? "" : undefined}
              aria-pressed={playing}
              onClick={() => {
                if (playing) {
                  cancelPlayback(true)
                } else {
                  controller.playDemo({ reason: "demo-play" })
                }
              }}
            >
              {playing ? "■ Stop" : "▶ Play Demo"}
            </button>

            <button
              type="button"
              className="dg-micro-btn"
              onClick={() => {
                if (playing) cancelPlayback(true)
                controller.resetRepo({ reason: "reset" })
                controller.switchBranch(DEFAULT_BRANCH, { reason: "reset" })
              }}
            >
              Reset
            </button>

            <button
              type="button"
              className="dg-micro-btn"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              {drawerOpen ? "Hide Bridge" : `Bridge · ${mountedControls.length}`}
            </button>
          </div>
        </header>

        <section className="dg-stage" aria-label="Git Dynamic Island Stage">
          <div className="dg-bezel-surface">
            <div className="dg-device-frame">
              <div className="dg-status-rail" aria-hidden="true">
                <span className="dg-status-time">09:41</span>
                <div className="dg-status-icons">
                  <span className="dg-signal-bars">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="dg-status-badge">
                    {activeState.pushed
                      ? "SYNCED"
                      : activeState.squashed
                        ? "ATOMIC"
                        : activeSpec.protected
                          ? "CLEAN"
                          : `GIT ↑${commitCount}`}
                  </span>
                  <span className="dg-battery">
                    <span className="dg-battery-fill" />
                  </span>
                </div>
              </div>

              <div className="dg-notch-zone">
                <GitIslandRoot
                  aria-label="Git Dynamic Island"
                  className="dg-island-root"
                  controller={controller}
                  expanded={expanded}
                  onExpandedChange={handleExpandedChange}
                  branch={branch}
                  onBranchChange={handleBranchChange}
                  repo={repo}
                  onRepoChange={handleRepoChange}
                  playing={playing}
                  onPlayingChange={handlePlayingChange}
                >
                  <GitIslandShell className="dg-shell">
                    <GitIslandPill
                      className="dg-pill"
                      aria-label={`Expand Git Dynamic Island (${branch})`}
                    >
                      <span className="dg-pill-left">
                        <svg
                          className="dg-branch-glyph"
                          viewBox="0 0 16 16"
                          fill="none"
                          aria-hidden="true"
                        >
                          <circle
                            cx="4.5"
                            cy="3.5"
                            r="2"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx="4.5"
                            cy="12.5"
                            r="2"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx="11.5"
                            cy="6"
                            r="2"
                            stroke="currentColor"
                            strokeWidth="1.5"
                          />
                          <path
                            d="M4.5 5.5V10.5M11.5 8C11.5 10 9.5 10.5 6.5 11.8"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                        </svg>
                        <span className="dg-pill-branch">{branch}</span>
                      </span>

                      <span className="dg-pill-right">
                        <span className="dg-pip-cluster" aria-hidden="true">
                          {activeSpec.protected || activeState.squashed ? (
                            <span className="dg-pip" data-tone="emerald" />
                          ) : (
                            activeSpec.commits.map((commit) => (
                              <span key={commit.id} className="dg-pip" />
                            ))
                          )}
                        </span>
                        <span className="dg-pill-count">
                          {activeSpec.protected
                            ? "clean"
                            : activeState.pushed
                              ? `${activeSpec.squashedCommit?.sha} ✓`
                              : activeState.squashed
                                ? `${activeSpec.squashedCommit?.sha} ↑1`
                                : `↑${commitCount}`}
                        </span>
                      </span>
                    </GitIslandPill>

                    <GitIslandWorkbench className="dg-workbench">
                      <div className="dg-wb-header">
                        <div
                          className="dg-branch-tabs"
                          role="group"
                          aria-label="Git branches"
                        >
                          {BRANCH_LIST.map((item) => (
                            <GitIslandBranch
                              key={item.id}
                              value={item.id}
                              className="dg-branch-pill"
                            >
                              <span
                                className="dg-branch-dot"
                                aria-hidden="true"
                              />
                              <span>{item.id}</span>
                            </GitIslandBranch>
                          ))}
                        </div>

                        <Button
                          className="dg-collapse-btn"
                          aria-label="Collapse Island"
                          onClick={() => {
                            if (playing) cancelPlayback(true)
                            controller.setExpanded(false, {
                              reason: "trigger-press",
                            })
                          }}
                        >
                          ×
                        </Button>
                      </div>

                      <div key={branch} className="dg-track-card">
                        {activeSpec.protected ? (
                          <>
                            <div className="dg-track-head">
                              <span className="dg-track-eyebrow">
                                Protected Base Branch
                              </span>
                              <span className="dg-track-meter">UP TO DATE</span>
                            </div>
                            <div className="dg-atomic-card">
                              <div className="dg-atomic-left">
                                <span
                                  className="dg-atomic-badge"
                                  aria-hidden="true"
                                >
                                  ✓
                                </span>
                                <div className="dg-atomic-copy">
                                  <div className="dg-atomic-top">
                                    <span className="dg-atomic-sha">
                                      {activeSpec.commits[0].sha}
                                    </span>
                                    <span className="dg-atomic-tag">
                                      PROTECTED · CLEAN
                                    </span>
                                  </div>
                                  <span className="dg-atomic-msg">
                                    {activeSpec.commits[0].message}
                                  </span>
                                  <span className="dg-atomic-meta">
                                    origin/main · synced {activeSpec.commits[0].timeAgo} ago
                                  </span>
                                </div>
                              </div>
                            </div>
                          </>
                        ) : activeState.squashed && activeSpec.squashedCommit ? (
                          <>
                            <div className="dg-track-head">
                              <span className="dg-track-eyebrow">
                                Verified Atomic Commit
                              </span>
                              <span className="dg-track-meter">3 → 1 FUSED</span>
                            </div>
                            <div className="dg-atomic-card">
                              <span
                                className="dg-burst-ring"
                                aria-hidden="true"
                              />
                              <div className="dg-atomic-left">
                                <span
                                  className="dg-atomic-badge"
                                  aria-hidden="true"
                                >
                                  ✓
                                </span>
                                <div className="dg-atomic-copy">
                                  <div className="dg-atomic-top">
                                    <span className="dg-atomic-sha">
                                      {activeSpec.squashedCommit.sha}
                                    </span>
                                    <span className="dg-atomic-tag">
                                      {activeState.pushed
                                        ? "PUSHED ✓"
                                        : "ATOMIC · 3→1"}
                                    </span>
                                  </div>
                                  <span className="dg-atomic-msg">
                                    {activeSpec.squashedCommit.message}
                                  </span>
                                  <span className="dg-atomic-meta">
                                    +{activeSpec.squashedCommit.additions} -
                                    {activeSpec.squashedCommit.deletions} ·{" "}
                                    {activeSpec.squashedCommit.files} files ·{" "}
                                    {activeState.pushed
                                      ? `pushed ${activeState.pushedAt ?? "now"}`
                                      : "ready to push"}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="dg-track-head">
                              <span className="dg-track-eyebrow">
                                {activeSpec.commits.length} Un-Squashed Commits
                              </span>
                              <span className="dg-track-meter">
                                TARGET → {activeSpec.squashedCommit?.sha}
                              </span>
                            </div>

                            <div
                              className="dg-node-rail"
                              aria-label="Un-squashed commits track"
                            >
                              <span
                                className="dg-rail-spine"
                                aria-hidden="true"
                              />
                              <span
                                className="dg-rail-spark dg-rail-spark-left"
                                aria-hidden="true"
                              />
                              <span
                                className="dg-rail-spark dg-rail-spark-right"
                                aria-hidden="true"
                              />
                              <span
                                className="dg-fusion-core"
                                aria-hidden="true"
                              />

                              {activeSpec.commits.map((commit, index) => (
                                <div
                                  key={commit.id}
                                  className="dg-commit-node"
                                  data-node-index={String(index)}
                                >
                                  <span
                                    className="dg-node-dot"
                                    aria-hidden="true"
                                  />
                                  <span className="dg-node-sha">
                                    {commit.sha}
                                  </span>
                                  <span className="dg-node-msg">
                                    {commit.message}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </>
                        )}
                      </div>

                      <div className="dg-wb-footer">
                        {activeSpec.protected ? (
                          <div className="dg-action-row">
                            <span className="dg-head-meta">
                              HEAD → origin/main · fast-forward only
                            </span>
                            <Button
                              className="dg-island-btn"
                              onClick={() => {
                                if (playing) cancelPlayback(true)
                                controller.switchBranch("feat/island-kit", {
                                  reason: "branch-select",
                                })
                              }}
                            >
                              Switch to feat/island-kit
                            </Button>
                          </div>
                        ) : activeState.squashed && activeSpec.squashedCommit ? (
                          <div className="dg-action-row">
                            <Button
                              className="dg-island-btn"
                              disabled={!canUndoNow}
                              onClick={() => {
                                if (playing) cancelPlayback(true)
                                controller.undoSquash({
                                  reason: "undo-squash",
                                })
                              }}
                            >
                              Undo Squash
                            </Button>

                            {activeState.pushed ? (
                              <span className="dg-pushed-pill" role="status">
                                Pushed · {activeSpec.squashedCommit.sha} ✓
                              </span>
                            ) : (
                              <Button
                                className="dg-island-btn"
                                data-tone="emerald"
                                data-agent-confirm={confirmMessage}
                                onClick={handlePushSquashed}
                              >
                                Push Squashed Commit
                              </Button>
                            )}
                          </div>
                        ) : (
                          <>
                            <GitIslandCompressor
                              className="dg-compressor"
                              aria-label="Commit Squash Compressor"
                            >
                              <span
                                className="dg-compressor-fill"
                                aria-hidden="true"
                              />
                              <span
                                className="dg-compressor-handle"
                                aria-hidden="true"
                              >
                                »
                              </span>
                              <span
                                className="dg-compressor-label dg-compressor-prompt"
                                aria-hidden="true"
                              >
                                Drag handle right to squash 3 → 1
                              </span>
                              <span
                                className="dg-compressor-label dg-compressor-ready"
                                aria-hidden="true"
                              >
                                Release to fuse → {activeSpec.squashedCommit?.sha}
                              </span>
                            </GitIslandCompressor>

                            <div className="dg-action-row">
                              <span className="dg-head-meta">
                                HEAD → origin/{branch}
                              </span>
                              <Button
                                className="dg-island-btn"
                                data-tone="orange"
                                onClick={() => triggerAnimatedSquash()}
                              >
                                Squash 3 Commits
                              </Button>
                            </div>
                          </>
                        )}
                      </div>
                    </GitIslandWorkbench>
                  </GitIslandShell>
                </GitIslandRoot>
              </div>
            </div>

            <div className="dg-stage-caption">
              <p className="dg-gesture-hint">
                {expanded
                  ? activeState.squashed
                    ? "Atomic SHA ready — click Push Squashed Commit or Undo Squash."
                    : activeSpec.protected
                      ? "Switch to feat/island-kit or fix/drag-capture to squash commits."
                      : "Drag the compressor handle across the track or click Squash 3 Commits."
                  : "Click the compact branch pill to morph open the Git Squash Workbench."}
              </p>

              <div className="dg-telemetry-strip">
                <span>
                  BRANCH <strong>{branch}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  COMMITS <strong>{commitCount}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>{lastEvent}</span>
              </div>
            </div>
          </div>
        </section>

        {pendingApproval && (
          <div
            className="dg-approval-banner"
            role="alert"
            data-island-keep-open=""
            data-agent-hidden=""
          >
            <div className="dg-approval-copy">
              <span className="dg-approval-title">
                data-agent-confirm Gate · {pendingApproval.control}
              </span>
              <span className="dg-approval-desc">
                {pendingApproval.confirm}
              </span>
            </div>
            <div className="dg-approval-actions">
              <button
                type="button"
                className="dg-micro-btn"
                onClick={() => pendingApproval.resolve(false)}
              >
                Deny Push
              </button>
              <button
                type="button"
                className="dg-micro-btn"
                data-tone="orange"
                onClick={() => pendingApproval.resolve(true)}
              >
                Approve Push
              </button>
            </div>
          </div>
        )}

        <section
          className="dg-console"
          aria-label="Git Squash Hardware Trigger Deck"
          data-island-keep-open=""
          data-agent-hidden=""
        >
          <div className="dg-console-head">
            <span className="dg-console-model">TE · GIT-14 SQUASH DECK</span>
            {lastMission && (
              <span
                className="dg-mission-pill"
                data-ok={lastMission.ok ? "" : undefined}
              >
                {lastMission.ok
                  ? `${lastMission.summary} · ${lastMission.elapsedMs}ms`
                  : lastMission.summary}
              </span>
            )}
          </div>

          <div className="dg-key-grid">
            {CONSOLE_KEYS.map((keyItem) => {
              const isActive =
                (keyItem.action === "toggle-expand" && expanded) ||
                (keyItem.action === "squash" && activeState.squashed)
              return (
                <button
                  key={keyItem.code}
                  type="button"
                  aria-label={keyItem.ariaLabel}
                  className="dg-keycap"
                  data-tone={keyItem.tone}
                  data-active={isActive ? "" : undefined}
                  onClick={() => handleConsoleKey(keyItem.action)}
                >
                  <span className="dg-keycap-top">
                    <span className="dg-keycap-code">{keyItem.code}</span>
                    <span className="dg-keycap-led" aria-hidden="true" />
                  </span>
                  <span className="dg-keycap-label">{keyItem.label}</span>
                  <span className="dg-keycap-sub">{keyItem.sublabel}</span>
                </button>
              )
            })}
          </div>
        </section>

        {drawerOpen && (
          <aside
            className="dg-bridge-drawer"
            aria-label="Agent Bridge Telemetry"
            data-island-keep-open=""
            data-agent-hidden=""
          >
            <div className="dg-bridge-bar">
              <span className="dg-bridge-heading">
                ui-sdk Agent Bridge · git-island + createUndoStack + data-agent-confirm
              </span>
              <button
                type="button"
                className="dg-micro-btn"
                data-tone="orange"
                onClick={() => void runAgentMission()}
              >
                Run Agent Squash &amp; Push
              </button>
            </div>
            <div className="dg-bridge-panels">
              <div className="dg-bridge-card">
                <div className="dg-bridge-card-title">
                  Last ActResult{" "}
                  {lastMission ? `· ${lastMission.name}` : "(press Key 05)"}
                </div>
                <pre className="dg-bridge-pre">
                  {JSON.stringify(
                    lastMission?.result ?? {
                      hint: "Press Key 05 to expand, squash 3 commits into e8c401, and trigger data-agent-confirm on Push Squashed Commit.",
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
              <div className="dg-bridge-card">
                <div className="dg-bridge-card-title">
                  agent.snapshot() ({mountedControls.length} mounted controls)
                </div>
                <pre className="dg-bridge-pre">
                  {JSON.stringify(mountedControls, null, 2)}
                </pre>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}
