"use client"

import { createAgent, type AgentComponent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Toggle } from "@ui-sdk/react/toggle"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import {
  CI_PIPELINE,
  CONSOLE_KEYS,
  DIFF_FILES,
  FORCE_PUSH_GATE,
  ISLAND_STATES,
  type FocusView,
  type IslandState,
} from "./data"
import {
  createIslandLiveController,
  type HoldConfirmSource,
  type IslandChangeReason,
} from "./island-live"
import {
  HoldConfirmButton,
  IslandPanel,
  IslandPrimary,
  IslandRoot,
  IslandSecondary,
} from "./parts"
import "./styles.css"

export type GalleryAgent = ReturnType<typeof createAgent>

export const meta = {
  id: "15-island-live",
  number: "D1",
  title: "Dynamic Island · Dual-Pill Live",
  subtitle:
    "Liquid-morphing obsidian Dynamic Island with Dual-Pill Split, pull-down & swipe-dismiss physics, 0.8s radial bindHold confirmation, and a Teenage Engineering tactile trigger console.",
  inspiredBy: "Apple iOS Dynamic Island · Teenage Engineering",
  uiSdkBehaviors: [
    "definePrimitive (reveals: true)",
    "bindHold (0.8s radial)",
    "animateIn / animateOut",
    "Switch",
    "Toggle",
    "Button",
    "data-agent-confirm",
    "createAgent",
  ],
  agentHighlight:
    "1 agent.act() call penetrates the collapsed Dynamic Island via reveals: true to toggle Auto-Merge, while data-agent-confirm gates the destructive Force-Push action.",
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

type ReceiptRecord = {
  readonly sha: string
  readonly actor: string
  readonly timestamp: string
}

type DemoStepInfo = {
  readonly index: number
  readonly total: number
  readonly label: string
}

const formatTime = () => {
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, "0")
  const mm = String(now.getMinutes()).padStart(2, "0")
  const ss = String(now.getSeconds()).padStart(2, "0")
  return `${hh}:${mm}:${ss}`
}

const shortFileName = (filePath: string) => {
  const idx = filePath.lastIndexOf("/")
  return idx >= 0 ? filePath.slice(idx + 1) : filePath
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const stageRootRef = useRef<HTMLDivElement | null>(null)
  const [islandController] = useState(() => createIslandLiveController())
  const [islandState, setIslandState] = useState<IslandState>("compact")
  const [focusView, setFocusView] = useState<FocusView>("diff")
  const [selectedFileId, setSelectedFileId] = useState<string>(DIFF_FILES[0].id)
  const [autoMerge, setAutoMerge] = useState<boolean>(false)
  const [paused, setPaused] = useState<boolean>(false)
  const [progress, setProgress] = useState<number>(68)
  const [ciAcknowledged, setCiAcknowledged] = useState<boolean>(false)
  const [holdHint, setHoldHint] = useState<string>("")
  const [penetratedFlash, setPenetratedFlash] = useState<boolean>(false)
  const [lastEvent, setLastEvent] = useState<string>("Stream ready · 68%")
  const [receipt, setReceipt] = useState<ReceiptRecord | null>(null)
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false)
  const [lastMission, setLastMission] = useState<MissionRecord | null>(null)
  const [pendingApproval, setPendingApproval] =
    useState<PendingApproval | null>(null)
  const [snapshotTick, setSnapshotTick] = useState<number>(0)
  const [isPlaying, setIsPlaying] = useState<boolean>(false)
  const [demoStep, setDemoStep] = useState<DemoStepInfo | null>(null)
  const [demoHolding, setDemoHolding] = useState<boolean>(false)

  const demoAbortRef = useRef<AbortController | null>(null)
  const demoTimersRef = useRef<Set<number>>(new Set())
  const demoRafRef = useRef<number | null>(null)
  const demoInternalTransitionRef = useRef<boolean>(false)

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
                confirm: step.confirm ?? "Confirm destructive action",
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

  useEffect(() => {
    const el = stageRootRef.current
    if (!el) return
    el.style.setProperty("--coding-progress", (progress / 100).toFixed(4))
  }, [progress])

  useEffect(() => {
    if (paused) return
    if (islandState === "idle" || islandState === "receipt") return
    const timer = window.setInterval(() => {
      setProgress((prev) => (prev >= 96 ? 68 : prev + 1))
    }, 1500)
    return () => window.clearInterval(timer)
  }, [paused, islandState])

  useEffect(() => {
    if (!holdHint) return
    const timer = window.setTimeout(() => setHoldHint(""), 2400)
    return () => window.clearTimeout(timer)
  }, [holdHint])

  useEffect(() => {
    if (!penetratedFlash) return
    const timer = window.setTimeout(() => setPenetratedFlash(false), 1400)
    return () => window.clearTimeout(timer)
  }, [penetratedFlash])

  const stopDemoPlayback = useCallback((eventNote?: string) => {
    const activeController = demoAbortRef.current
    demoAbortRef.current = null
    if (activeController && !activeController.signal.aborted) {
      activeController.abort()
    }
    for (const timerId of demoTimersRef.current) {
      window.clearTimeout(timerId)
    }
    demoTimersRef.current.clear()
    if (demoRafRef.current !== null) {
      window.cancelAnimationFrame(demoRafRef.current)
      demoRafRef.current = null
    }
    const holdBtn =
      stageRootRef.current?.querySelector<HTMLElement>(".il-hold-btn")
    if (holdBtn) {
      holdBtn.style.setProperty("--hold-progress", "0.0000")
    }
    setDemoHolding(false)
    setIsPlaying(false)
    setDemoStep(null)
    if (eventNote) {
      setLastEvent(eventNote)
    }
  }, [])

  useEffect(() => {
    return () => {
      stopDemoPlayback()
    }
  }, [stopDemoPlayback])

  const transitionIsland = useCallback(
    (next: IslandState, reason: IslandChangeReason = "imperative") => {
      const ok = islandController.setValue(next, { reason })
      if (ok === undefined) {
        setIslandState(next)
        setSnapshotTick((t) => t + 1)
      }
    },
    [islandController]
  )

  const demoTransitionIsland = useCallback(
    (next: IslandState, reason: IslandChangeReason = "imperative") => {
      demoInternalTransitionRef.current = true
      try {
        transitionIsland(next, reason)
      } finally {
        demoInternalTransitionRef.current = false
      }
    },
    [transitionIsland]
  )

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

  const animateDemoHold = useCallback(
    (durationMs: number, signal: AbortSignal) => {
      return new Promise<boolean>((resolve) => {
        if (signal.aborted) {
          resolve(false)
          return
        }
        let startTs: number | null = null
        let settled = false

        const finish = (completed: boolean) => {
          if (settled) return
          settled = true
          if (demoRafRef.current !== null) {
            window.cancelAnimationFrame(demoRafRef.current)
            demoRafRef.current = null
          }
          signal.removeEventListener("abort", onAbort)
          const btn =
            stageRootRef.current?.querySelector<HTMLElement>(".il-hold-btn")
          if (btn) {
            btn.style.setProperty(
              "--hold-progress",
              completed ? "1.0000" : "0.0000"
            )
          }
          resolve(completed)
        }

        const onAbort = () => finish(false)
        signal.addEventListener("abort", onAbort, { once: true })

        const tick = (ts: number) => {
          if (signal.aborted) {
            finish(false)
            return
          }
          if (startTs === null) startTs = ts
          const elapsed = Math.max(0, ts - startTs)
          const pct = Math.min(1, elapsed / Math.max(1, durationMs))
          const btn =
            stageRootRef.current?.querySelector<HTMLElement>(".il-hold-btn")
          if (btn) {
            btn.style.setProperty("--hold-progress", pct.toFixed(4))
          }
          if (pct >= 1) {
            finish(true)
          } else {
            demoRafRef.current = window.requestAnimationFrame(tick)
          }
        }

        const initialBtn =
          stageRootRef.current?.querySelector<HTMLElement>(".il-hold-btn")
        if (initialBtn) {
          initialBtn.style.setProperty("--hold-progress", "0.0000")
        }
        demoRafRef.current = window.requestAnimationFrame(tick)
      })
    },
    []
  )

  const startDemoPlayback = useCallback(async () => {
    stopDemoPlayback()
    const controller = new AbortController()
    const { signal } = controller
    demoAbortRef.current = controller
    setIsPlaying(true)

    setPaused(false)
    setAutoMerge(false)
    setSelectedFileId(DIFF_FILES[0].id)
    setFocusView("diff")
    setHoldHint("")
    setCiAcknowledged(false)

    setDemoStep({ index: 1, total: 6, label: "Idle Standby" })
    demoTransitionIsland("idle", "imperative")
    setLastEvent("Demo 1/6 · Hardware standby notch")
    if (!(await waitDemoMs(650, signal))) return

    setDemoStep({ index: 2, total: 6, label: "Live Coding" })
    demoTransitionIsland("compact", "imperative")
    setLastEvent("Demo 2/6 · Live coding waveform")
    if (!(await waitDemoMs(950, signal))) return

    setDemoStep({ index: 3, total: 6, label: "Dual-Pill Split" })
    demoTransitionIsland("split", "imperative")
    setLastEvent("Demo 3/6 · Secondary CI pill splits out")
    if (!(await waitDemoMs(1300, signal))) return

    setDemoStep({ index: 4, total: 6, label: "Expanded Live Diff" })
    setFocusView("diff")
    demoTransitionIsland("expanded", "imperative")
    setLastEvent("Demo 4/6 · Expanded live diff")
    if (!(await waitDemoMs(550, signal))) return

    setSelectedFileId("rate-limiter")
    setLastEvent("Demo 4/6 · Inspecting rate-limiter.ts")
    if (!(await waitDemoMs(550, signal))) return

    setAutoMerge(true)
    setPenetratedFlash(true)
    setLastEvent("Demo 4/6 · Auto-Merge enabled")
    if (!(await waitDemoMs(800, signal))) return

    setDemoStep({ index: 5, total: 6, label: "Force-Push Gate" })
    setHoldHint("Charging 0.8s radial force-push hold…")
    demoTransitionIsland("danger", "imperative")
    setLastEvent("Demo 5/6 · Charging 0.8s force-push gate")
    if (!(await waitDemoMs(260, signal))) return

    setDemoHolding(true)
    const heldOk = await animateDemoHold(FORCE_PUSH_GATE.holdMs, signal)
    setDemoHolding(false)
    if (!heldOk || signal.aborted) return

    setDemoStep({ index: 6, total: 6, label: "Execution Receipt" })
    setReceipt({
      sha: FORCE_PUSH_GATE.targetSha,
      actor: "Demo Playback · 0.8s hold",
      timestamp: formatTime(),
    })
    setHoldHint("")
    demoTransitionIsland("receipt", "hold-confirm")
    setLastEvent("Force-Push Executed ✓")
    if (!(await waitDemoMs(1350, signal))) return

    demoTransitionIsland("compact", "imperative")
    if (demoAbortRef.current === controller) {
      demoAbortRef.current = null
      setIsPlaying(false)
      setDemoStep(null)
      setLastEvent("Demo playback complete · Live stream")
    }
  }, [animateDemoHold, demoTransitionIsland, stopDemoPlayback, waitDemoMs])

  const selectedFile = useMemo(
    () => DIFF_FILES.find((f) => f.id === selectedFileId) ?? DIFF_FILES[0],
    [selectedFileId]
  )

  const currentMeta = useMemo(
    () =>
      ISLAND_STATES.find((item) => item.value === islandState) ??
      ISLAND_STATES[1],
    [islandState]
  )

  const handleStateChange = useCallback(
    (
      next: IslandState,
      details: { reason: IslandChangeReason; source: string }
    ) => {
      if (!demoInternalTransitionRef.current && demoAbortRef.current) {
        stopDemoPlayback()
      }
      if (details.source === "agent") {
        try {
          flushSync(() => setIslandState(next))
        } catch {
          setIslandState(next)
        }
      } else {
        setIslandState(next)
      }
      setSnapshotTick((t) => t + 1)
      if (details.reason === "pull-expand") {
        setLastEvent("Pull-down expanded live diff")
      } else if (details.reason === "pull-collapse") {
        setLastEvent("Pull-up collapsed island")
      } else if (details.reason === "pill-dismiss") {
        setLastEvent("Detached CI pill flung & dismissed")
      } else if (details.reason === "pill-focus") {
        setLastEvent("Detached CI pill focused")
      } else if (details.reason === "escape-key") {
        setLastEvent("Collapsed via Escape")
      } else if (details.reason === "outside-press") {
        setLastEvent("Collapsed on outside tap")
      }
    },
    [stopDemoPlayback]
  )

  const handleFocusViewChange = useCallback((next: FocusView) => {
    setFocusView(next)
  }, [])

  const handleForcePushConfirm = useCallback(
    ({ source }: { source: HoldConfirmSource }) => {
      const actor =
        source === "agent"
          ? "Agent · human-approved gate"
          : source === "keyboard"
            ? "Keyboard hold · 0.8s"
            : "Pointer hold · 0.8s"
      setReceipt({
        sha: FORCE_PUSH_GATE.targetSha,
        actor,
        timestamp: formatTime(),
      })
      setHoldHint("")
      transitionIsland("receipt", "hold-confirm")
      setLastEvent(`Force-push approved (${actor})`)
    },
    [transitionIsland]
  )

  const handleForcePushReject = useCallback(() => {
    setHoldHint("")
    transitionIsland("compact", "reject-action")
    setLastEvent("Force-push rejected · branch safe")
  }, [transitionIsland])

  const runPenetrateMission = useCallback(async () => {
    if (!activeAgent) return
    const targetAutoMerge = !autoMerge
    const wasCollapsed = islandState === "compact" || islandState === "split"
    setFocusView("diff")
    if (!wasCollapsed) {
      transitionIsland("compact", "imperative")
      await new Promise<void>((resolve) => window.setTimeout(resolve, 220))
    }

    const startedAt = performance.now()
    const result = await activeAgent.act({
      steps: [
        {
          ref: "Auto-Merge",
          action: "setChecked",
          args: [targetAutoMerge],
        },
      ],
    })
    const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))
    setLastMission({
      name: "Penetrate Collapsed Island",
      ok: result.ok,
      elapsedMs,
      summary: result.ok
        ? `1 act() · Auto-Merge ${targetAutoMerge ? "ON" : "OFF"}`
        : result.error?.message ?? "Failed",
      result,
    })
    if (result.ok) {
      setPenetratedFlash(true)
    }
    setLastEvent(
      result.ok
        ? `Agent penetrated collapsed island (${elapsedMs}ms)`
        : "Agent penetration failed"
    )
    setSnapshotTick((t) => t + 1)
  }, [activeAgent, autoMerge, islandState, transitionIsland])

  const runForcePushGateMission = useCallback(async () => {
    if (!activeAgent) return
    const startedAt = performance.now()
    const result = await activeAgent.act({
      steps: [
        {
          ref: "Hold to Approve Force-Push",
          action: "confirm",
        },
      ],
    })
    const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))
    setLastMission({
      name: "Force-Push Confirm Gate",
      ok: result.ok,
      elapsedMs,
      summary: result.ok
        ? "Approved by human gate"
        : result.error?.message ?? "Refused by gate",
      result,
    })
    setLastEvent(
      result.ok
        ? "Agent force-push approved by human"
        : "Agent force-push blocked by data-agent-confirm"
    )
    setSnapshotTick((t) => t + 1)
  }, [activeAgent])

  const handleConsoleKey = useCallback(
    (action: (typeof CONSOLE_KEYS)[number]["action"]) => {
      if (demoAbortRef.current) {
        stopDemoPlayback()
      }
      if (action === "coding") {
        setPaused(false)
        transitionIsland("compact", "trigger-press")
        setLastEvent("Agent coding stream active")
      } else if (action === "split") {
        setCiAcknowledged(false)
        transitionIsland("split", "trigger-press")
        setLastEvent("Dual-Pill Split · 2 CI warnings detached")
      } else if (action === "expanded") {
        setFocusView("diff")
        transitionIsland("expanded", "trigger-press")
        setLastEvent("Expanded live diff card")
      } else if (action === "danger") {
        setHoldHint("")
        transitionIsland("danger", "trigger-press")
        setLastEvent("Force-push confirmation gate armed")
      } else if (action === "penetrate") {
        void runPenetrateMission()
      }
    },
    [runPenetrateMission, stopDemoPlayback, transitionIsland]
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
  }, [
    refreshMountedControls,
    islandState,
    autoMerge,
    paused,
    focusView,
    drawerOpen,
    snapshotTick,
  ])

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

  return (
    <div
      ref={stageRootRef}
      className="demo-island-live"
      data-island-state={islandState}
      data-focus-view={focusView}
      data-paused={paused ? "" : undefined}
      data-penetrated={penetratedFlash ? "" : undefined}
    >
      <div className="il-studio-frame">
        <header
          className="il-studio-bar"
          data-island-keep-open=""
          data-agent-hidden=""
        >
          <div className="il-studio-brand">
            <span className="il-studio-code">D1</span>
            <h1 className="il-studio-title">Dynamic Island · Dual-Pill Live</h1>
          </div>

          <div className="il-studio-actions">
            <button
              type="button"
              className="il-play-btn"
              data-playing={isPlaying ? "" : undefined}
              data-island-keep-open=""
              data-agent-hidden=""
              aria-pressed={isPlaying}
              onClick={() => {
                if (isPlaying) {
                  stopDemoPlayback("Demo playback stopped")
                } else {
                  void startDemoPlayback()
                }
              }}
            >
              <span className="il-play-icon" aria-hidden="true">
                {isPlaying ? "■" : "▶"}
              </span>
              <span>{isPlaying ? "Stop" : "Play Demo"}</span>
            </button>
            <span className="il-state-readout" data-state={islandState}>
              <span className="il-state-dot" aria-hidden="true" />
              {currentMeta.shortLabel}
            </span>
            <button
              type="button"
              className="il-micro-btn"
              data-active={islandState === "idle" ? "" : undefined}
              onClick={() => {
                if (demoAbortRef.current) stopDemoPlayback()
                transitionIsland("idle", "trigger-press")
                setLastEvent("Hardware standby (idle)")
              }}
            >
              Idle
            </button>
            <button
              type="button"
              className="il-micro-btn"
              data-tone="orange"
              onClick={() => {
                if (demoAbortRef.current) stopDemoPlayback()
                void runForcePushGateMission()
              }}
            >
              Test Confirm Gate
            </button>
            <button
              type="button"
              className="il-micro-btn"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              {drawerOpen
                ? "Hide Bridge"
                : `Bridge · ${mountedControls.length}`}
            </button>
          </div>
        </header>

        <section className="il-stage" aria-label="Dynamic Island Studio Stage">
          <div className="il-bezel-surface">
            <div className="il-device-frame">
              <div className="il-status-rail" aria-hidden="true">
                <span className="il-status-time">09:41</span>
                <div className="il-status-icons">
                  <span className="il-signal-bars">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="il-status-model">
                    {autoMerge ? "AM ON" : "STREAM"}
                  </span>
                  <span className="il-battery">
                    <span className="il-battery-fill" />
                  </span>
                </div>
              </div>

              <div className="il-bezel-notch-zone">
                <IslandRoot
                  aria-label="Dynamic Island"
                  className="il-island-root"
                  controller={islandController}
                  value={islandState}
                  onValueChange={handleStateChange}
                  focusView={focusView}
                  onFocusViewChange={handleFocusViewChange}
                >
                  <div className="il-island-assembly">
                    <IslandPrimary className="il-primary">
                      <IslandPanel value="idle" className="il-panel il-panel-idle">
                        <span className="il-idle-dot" aria-hidden="true" />
                        <span className="il-camera-housing" aria-hidden="true">
                          <span className="il-camera-lens" />
                        </span>
                      </IslandPanel>

                      <IslandPanel
                        value="compact"
                        className="il-panel il-panel-compact"
                      >
                        <div className="il-compact-left">
                          <span className="il-waveform" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                            <i />
                            <i />
                          </span>
                          <span className="il-compact-label">
                            {paused ? "agent paused" : "patching auth"}
                          </span>
                        </div>

                        <div className="il-compact-right">
                          {autoMerge && (
                            <span
                              className="il-compact-am"
                              aria-label="Auto-Merge Armed"
                            >
                              AM
                            </span>
                          )}
                          <span className="il-compact-pct">{progress}%</span>
                          <svg
                            className="il-progress-ring"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                          >
                            <circle
                              className="il-ring-track"
                              cx="12"
                              cy="12"
                              r="10"
                            />
                            <circle
                              className="il-ring-arc"
                              cx="12"
                              cy="12"
                              r="10"
                            />
                          </svg>
                        </div>
                      </IslandPanel>

                      <IslandPanel
                        value="split"
                        className="il-panel il-panel-split"
                      >
                        <div className="il-compact-left">
                          <span className="il-waveform" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                            <i />
                            <i />
                          </span>
                          <span className="il-compact-label">
                            {paused ? "agent paused" : "patching auth"}
                          </span>
                        </div>

                        <div className="il-compact-right">
                          {autoMerge && (
                            <span
                              className="il-compact-am"
                              aria-label="Auto-Merge Armed"
                            >
                              AM
                            </span>
                          )}
                          <span className="il-compact-pct">{progress}%</span>
                          <svg
                            className="il-progress-ring"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                          >
                            <circle
                              className="il-ring-track"
                              cx="12"
                              cy="12"
                              r="10"
                            />
                            <circle
                              className="il-ring-arc"
                              cx="12"
                              cy="12"
                              r="10"
                            />
                          </svg>
                        </div>
                      </IslandPanel>

                      <IslandPanel
                        value="expanded"
                        className="il-panel il-panel-expanded"
                      >
                        <div className="il-card-grip" data-drag-handle="">
                          <span className="il-grip-pill" aria-hidden="true" />
                        </div>

                        <div className="il-card-header">
                          <div className="il-card-heading">
                            <span className="il-live-dot" aria-hidden="true" />
                            <span className="il-card-title">
                              {focusView === "ci"
                                ? CI_PIPELINE.name
                                : "Agent Patch Stream"}
                            </span>
                          </div>

                          <div className="il-view-switch">
                            <Button
                              className="il-view-btn"
                              data-active={focusView === "diff" ? "" : undefined}
                              onClick={() => setFocusView("diff")}
                            >
                              Show Live Diff
                            </Button>
                            <Button
                              className="il-view-btn"
                              data-active={focusView === "ci" ? "" : undefined}
                              data-tone="amber"
                              onClick={() => setFocusView("ci")}
                            >
                              Show CI Alerts
                            </Button>
                          </div>
                        </div>

                        {focusView === "diff" ? (
                          <div className="il-diff-body">
                            <div className="il-file-grid">
                              {DIFF_FILES.map((file) => {
                                const active = file.id === selectedFile.id
                                return (
                                  <button
                                    key={file.id}
                                    type="button"
                                    title={file.path}
                                    data-no-drag=""
                                    data-agent-hidden=""
                                    className="il-file-chip"
                                    data-active={active ? "" : undefined}
                                    onClick={() => setSelectedFileId(file.id)}
                                  >
                                    <span className="il-file-chip-main">
                                      <span
                                        className="il-file-dot"
                                        data-status={file.status}
                                        aria-hidden="true"
                                      />
                                      <span className="il-file-name">
                                        {shortFileName(file.path)}
                                      </span>
                                    </span>
                                    <span className="il-file-stats">
                                      <span className="il-stat-add">
                                        +{file.added}
                                      </span>
                                      <span className="il-stat-del">
                                        -{file.removed}
                                      </span>
                                    </span>
                                  </button>
                                )
                              })}
                            </div>

                            <div className="il-diff-preview">
                              <div className="il-diff-summary">
                                <span className="il-diff-file-title">
                                  {selectedFile.path} · {selectedFile.summary}
                                </span>
                                <span className="il-diff-pct">{progress}%</span>
                              </div>
                              <pre className="il-diff-code">
                                {selectedFile.hunk.map((line) => (
                                  <span
                                    key={`${selectedFile.id}-${line.kind}-${line.text}`}
                                    className="il-diff-line"
                                    data-kind={line.kind}
                                  >
                                    {line.text}
                                  </span>
                                ))}
                              </pre>
                            </div>
                          </div>
                        ) : (
                          <div className="il-ci-body">
                            <div className="il-ci-meta">
                              <span>Branch: {CI_PIPELINE.branch}</span>
                              <span className="il-ci-count">
                                {ciAcknowledged
                                  ? "Acknowledged"
                                  : `${CI_PIPELINE.warningCount} warnings`}
                              </span>
                            </div>
                            <div className="il-ci-list">
                              {CI_PIPELINE.checks.map((check) => (
                                <div
                                  key={check.id}
                                  className="il-ci-row"
                                  data-status={check.status}
                                >
                                  <div className="il-ci-row-main">
                                    <span className="il-ci-name">
                                      {check.name}
                                    </span>
                                    <span className="il-ci-detail">
                                      {check.detail}
                                    </span>
                                  </div>
                                  <span className="il-ci-duration">
                                    {check.duration}
                                  </span>
                                </div>
                              ))}
                            </div>
                            <div className="il-ci-actions">
                              <Button
                                className="il-island-btn"
                                data-tone="amber"
                                onClick={() => {
                                  setCiAcknowledged(true)
                                  setLastEvent("CI flake warnings acknowledged")
                                }}
                              >
                                Acknowledge CI
                              </Button>
                            </div>
                          </div>
                        )}

                        <div className="il-card-footer">
                          <Field
                            className="il-automerge-field"
                            data-penetrated={penetratedFlash ? "" : undefined}
                          >
                            <FieldLabel className="il-automerge-label">
                              Auto-Merge
                            </FieldLabel>
                            <Switch
                              className="il-switch"
                              checked={autoMerge}
                              onCheckedChange={(checked, details) => {
                                setAutoMerge(checked)
                                setLastEvent(
                                  `Auto-Merge ${checked ? "enabled" : "disabled"} (${details.source})`
                                )
                                setSnapshotTick((t) => t + 1)
                              }}
                            >
                              <SwitchThumb />
                            </Switch>
                          </Field>

                          <div className="il-footer-actions">
                            <Toggle
                              aria-label="Pause Agent"
                              className="il-island-btn"
                              pressed={paused}
                              onPressedChange={(next, details) => {
                                setPaused(next)
                                setLastEvent(
                                  `Stream ${next ? "paused" : "resumed"} (${details.source})`
                                )
                                setSnapshotTick((t) => t + 1)
                              }}
                            >
                              {(state) => (state.pressed ? "Resume" : "Pause")}
                            </Toggle>
                            <Button
                              className="il-island-btn"
                              onClick={() => {
                                transitionIsland("compact", "trigger-press")
                                setLastEvent("Collapsed island")
                              }}
                            >
                              Collapse Island
                            </Button>
                          </div>
                        </div>
                      </IslandPanel>

                      <IslandPanel
                        value="danger"
                        className="il-panel il-panel-danger"
                      >
                        <div className="il-card-grip" data-drag-handle="">
                          <span className="il-grip-pill" aria-hidden="true" />
                        </div>

                        <div className="il-danger-head">
                          <div className="il-danger-badge">
                            <span className="il-danger-icon" aria-hidden="true">
                              !
                            </span>
                            <span>High-Risk Git Operation</span>
                          </div>
                          <span className="il-danger-branch">
                            {FORCE_PUSH_GATE.branch}
                          </span>
                        </div>

                        <div className="il-danger-cmd">
                          <code>{FORCE_PUSH_GATE.command}</code>
                          <p className="il-danger-copy">
                            Rewrites {FORCE_PUSH_GATE.rewrittenCommits} remote
                            commits. Hold for 0.8s to authorize.
                          </p>
                        </div>

                        <div
                          className="il-hold-toast"
                          role="status"
                          data-visible={holdHint ? "" : undefined}
                        >
                          {holdHint || "Press & hold ring to charge confirmation"}
                        </div>

                        <div className="il-danger-actions">
                          <HoldConfirmButton
                            className="il-hold-btn"
                            delay={FORCE_PUSH_GATE.holdMs}
                            demoHolding={demoHolding}
                            data-agent-confirm={FORCE_PUSH_GATE.confirmPrompt}
                            onConfirm={handleForcePushConfirm}
                            onShortPress={() =>
                              setHoldHint("Keep holding for 0.8s to approve")
                            }
                          >
                            <svg
                              className="il-hold-ring"
                              viewBox="0 0 28 28"
                              aria-hidden="true"
                            >
                              <circle
                                className="il-hold-ring-track"
                                cx="14"
                                cy="14"
                                r="11"
                              />
                              <circle
                                className="il-hold-ring-fill"
                                cx="14"
                                cy="14"
                                r="11"
                              />
                            </svg>
                            <span className="il-hold-label">
                              Hold to Approve Force-Push
                            </span>
                            <span className="il-hold-timer" aria-hidden="true">
                              0.8s
                            </span>
                          </HoldConfirmButton>

                          <Button
                            className="il-reject-btn"
                            onClick={handleForcePushReject}
                          >
                            Reject Force-Push
                          </Button>
                        </div>
                      </IslandPanel>

                      <IslandPanel
                        value="receipt"
                        className="il-panel il-panel-receipt"
                      >
                        <div className="il-card-grip" data-drag-handle="">
                          <span className="il-grip-pill" aria-hidden="true" />
                        </div>

                        <div className="il-receipt-main">
                          <span className="il-receipt-check" aria-hidden="true">
                            ✓
                          </span>
                          <div className="il-receipt-copy">
                            <strong className="il-receipt-title">
                              Force-Push Executed ·{" "}
                              {receipt?.sha ?? FORCE_PUSH_GATE.targetSha}
                            </strong>
                            <span className="il-receipt-sub">
                              {receipt
                                ? `${receipt.actor} · ${receipt.timestamp}`
                                : "Verified on origin/main"}
                            </span>
                          </div>
                          <Button
                            className="il-island-btn"
                            onClick={() => {
                              transitionIsland("compact", "trigger-press")
                              setLastEvent("Returned to live coding stream")
                            }}
                          >
                            Return to Live
                          </Button>
                        </div>
                      </IslandPanel>
                    </IslandPrimary>

                    <IslandSecondary
                      aria-label="Parallel CI Alert — 2 warnings"
                      className="il-secondary"
                    >
                      <span className="il-secondary-pulse" aria-hidden="true" />
                      <span className="il-secondary-icon" aria-hidden="true">
                        !
                      </span>
                      <span className="il-secondary-count" aria-hidden="true">
                        {CI_PIPELINE.warningCount}
                      </span>
                    </IslandSecondary>
                  </div>
                </IslandRoot>
              </div>
            </div>

            <div className="il-stage-caption">
              <p className="il-gesture-hint">{currentMeta.hint}</p>
              <div className="il-telemetry-strip">
                {demoStep && (
                  <>
                    <span
                      className="il-demo-step-badge"
                      role="status"
                      aria-live="polite"
                    >
                      <span className="il-demo-step-dot" aria-hidden="true" />
                      {demoStep.index}/{demoStep.total} · {demoStep.label}…
                    </span>
                    <span className="il-sep" aria-hidden="true">
                      ·
                    </span>
                  </>
                )}
                <span>
                  AUTO-MERGE <strong>{autoMerge ? "ON" : "OFF"}</strong>
                </span>
                <span className="il-sep" aria-hidden="true">
                  ·
                </span>
                <span>
                  STREAM <strong>{paused ? "PAUSED" : "LIVE"}</strong>
                </span>
                <span className="il-sep" aria-hidden="true">
                  ·
                </span>
                <span className="il-telemetry-event">{lastEvent}</span>
              </div>
            </div>
          </div>
        </section>

        {pendingApproval && (
          <div
            className="il-approval-banner"
            role="alert"
            data-island-keep-open=""
            data-agent-hidden=""
          >
            <div className="il-approval-copy">
              <span className="il-approval-title">
                data-agent-confirm Gate · {pendingApproval.control}
              </span>
              <span className="il-approval-desc">
                {pendingApproval.confirm}
              </span>
            </div>
            <div className="il-approval-actions">
              <button
                type="button"
                className="il-micro-btn"
                onClick={() => pendingApproval.resolve(false)}
              >
                Deny Agent
              </button>
              <button
                type="button"
                className="il-micro-btn"
                data-tone="orange"
                onClick={() => pendingApproval.resolve(true)}
              >
                Approve Force-Push
              </button>
            </div>
          </div>
        )}

        <section
          className="il-console"
          aria-label="5-Key Event Trigger Console"
          data-island-keep-open=""
          data-agent-hidden=""
        >
          <div className="il-console-head">
            <span className="il-console-model">TE · DI-05 EVENT DECK</span>
            {lastMission && (
              <span
                className="il-mission-pill"
                data-ok={lastMission.ok ? "" : undefined}
              >
                {lastMission.ok
                  ? `${lastMission.summary} · ${lastMission.elapsedMs}ms`
                  : lastMission.summary}
              </span>
            )}
          </div>

          <div className="il-key-grid">
            {CONSOLE_KEYS.map((keyItem) => {
              const isActive =
                (keyItem.action === "coding" && islandState === "compact") ||
                (keyItem.action === "split" && islandState === "split") ||
                (keyItem.action === "expanded" && islandState === "expanded") ||
                (keyItem.action === "danger" && islandState === "danger")
              return (
                <button
                  key={keyItem.code}
                  type="button"
                  aria-label={keyItem.ariaLabel}
                  className="il-keycap"
                  data-tone={keyItem.tone}
                  data-active={isActive ? "" : undefined}
                  onClick={() => handleConsoleKey(keyItem.action)}
                >
                  <span className="il-keycap-top">
                    <span className="il-keycap-code">{keyItem.code}</span>
                    <span className="il-keycap-led" aria-hidden="true" />
                  </span>
                  <span className="il-keycap-label">{keyItem.label}</span>
                  <span className="il-keycap-sub">{keyItem.sublabel}</span>
                </button>
              )
            })}
          </div>
        </section>

        {drawerOpen && (
          <aside
            className="il-bridge-drawer"
            aria-label="Agent Bridge Telemetry"
            data-island-keep-open=""
            data-agent-hidden=""
          >
            <div className="il-bridge-bar">
              <span className="il-bridge-heading">
                ui-sdk Agent Bridge · reveals: true + data-agent-confirm
              </span>
              <button
                type="button"
                className="il-micro-btn"
                data-tone="orange"
                onClick={() => void runForcePushGateMission()}
              >
                Test Force-Push Confirm Gate
              </button>
            </div>
            <div className="il-bridge-panels">
              <div className="il-bridge-card">
                <div className="il-bridge-card-title">
                  Last ActResult{" "}
                  {lastMission ? `· ${lastMission.name}` : "(press Key 05)"}
                </div>
                <pre className="il-bridge-pre">
                  {JSON.stringify(
                    lastMission?.result ?? {
                      hint: "Press Key 05 to penetrate the collapsed Dynamic Island in 1 agent.act() call.",
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
              <div className="il-bridge-card">
                <div className="il-bridge-card-title">
                  agent.snapshot() ({mountedControls.length} mounted controls)
                </div>
                <pre className="il-bridge-pre">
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
