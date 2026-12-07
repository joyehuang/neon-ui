"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog"
import { createAgent, type AgentAction } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider"
import { useCallback, useEffect, useRef, useState } from "react"
import {
  ACOUSTIC_BAR_IDS,
  INITIAL_PROMPT_HISTORY,
  STREAM_SCENARIOS,
  resolveScenarioForPrompt,
  type StreamPhase,
  type StreamScenario,
  type ToolCallSpec,
} from "./data"
import {
  StreamIslandCapsule,
  StreamIslandComposer,
  StreamIslandHoldApprove,
  StreamIslandPauseToggle,
  StreamIslandReject,
  StreamIslandRoot,
  StreamIslandToolDetail,
  StreamIslandToolList,
  StreamIslandToolRow,
} from "./parts"
import type { StreamIslandReason } from "./stream-island"
import "./styles.css"

export const meta = {
  id: "17-island-stream",
  number: "D3",
  title: "Dynamic Island · Agent Stream",
  subtitle:
    "Kinetic obsidian Dynamic Island morphing a live coding agent from acoustic fluid wave to expandable tool-call diffs and Hold-to-Ship approval gates.",
  inspiredBy: "Apple Siri Morph · Claude Code · Linear",
  uiSdkBehaviors: [
    "definePrimitive",
    "createInputHistory",
    "bindHold",
    "createRovingFocus",
    "data-agent-confirm",
  ],
  agentHighlight:
    "Choreographs setSpeed, Command prompt, and runPrompt in a single agent.act() plan while enforcing data-agent-confirm on Production Hotfix sign-off.",
}

type ToolRuntimeEntry = {
  readonly spec: ToolCallSpec
  readonly status: "running" | "done"
  readonly elapsedMs: number
}

type SyncReceipt = {
  readonly ok: boolean
  readonly steps: number
  readonly elapsedMs: number
  readonly summary: string
}

type PendingApproval = {
  readonly control: string
  readonly confirm: string
  readonly resolve: (approved: boolean) => void
}

const TICK_MS = 40
const LISTENING_MS = 480
const THINKING_MS = 600

function formatSpeed(value: number): string {
  return `${value.toFixed(2).replace(/0$/, "")}x`
}

function formatMs(ms: number): string {
  const rounded = Math.max(0, Math.round(ms))
  if (rounded >= 1000) {
    return `${(rounded / 1000).toFixed(2)}s`
  }
  return `${rounded}ms`
}

function phaseLabel(
  phase: StreamPhase,
  paused: boolean,
  doneCount: number,
  totalCount: number
): string {
  if (paused && (phase === "listening" || phase === "thinking" || phase === "streaming")) {
    return "Paused"
  }
  switch (phase) {
    case "dormant":
      return "Ready"
    case "listening":
      return "Listening"
    case "thinking":
      return "Reasoning"
    case "streaming":
      return `Streaming ${Math.min(doneCount + 1, totalCount)}/${totalCount}`
    case "approval":
      return "Approval Gate"
    case "complete":
      return "Verified"
    case "rejected":
      return "Rejected"
  }
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
} = {}) {
  const [pendingApproval, setPendingApproval] =
    useState<PendingApproval | null>(null)
  const pendingApprovalRef = useRef<PendingApproval | null>(null)

  const [agent] = useState(() => {
    if (externalAgent) return externalAgent
    return createAgent({
      allow: (step: AgentAction, { signal }) => {
        if (!step.confirm) return true
        return new Promise<boolean>((resolve) => {
          pendingApprovalRef.current?.resolve(false)
          let settled = false
          const finish = (approved: boolean) => {
            if (settled) return
            settled = true
            signal.removeEventListener("abort", onAbort)
            pendingApprovalRef.current = null
            setPendingApproval(null)
            resolve(approved)
          }
          const onAbort = () => finish(false)
          signal.addEventListener("abort", onAbort, { once: true })
          const next: PendingApproval = {
            control: step.label ?? step.ref,
            confirm: step.confirm ?? "Confirm this action?",
            resolve: finish,
          }
          pendingApprovalRef.current = next
          setPendingApproval(next)
        })
      },
    })
  })

  const [phase, setPhase] = useState<StreamPhase>("dormant")
  const [promptInput, setPromptInput] = useState("")
  const [promptHistory, setPromptHistory] = useState<readonly string[]>(
    INITIAL_PROMPT_HISTORY
  )
  const [activeScenario, setActiveScenario] = useState<StreamScenario>(
    STREAM_SCENARIOS[0]
  )
  const [activePromptText, setActivePromptText] = useState("")
  const [paused, setPaused] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [expandedToolId, setExpandedToolId] = useState<string | null>(null)
  const [toolEntries, setToolEntries] = useState<readonly ToolRuntimeEntry[]>([])
  const [totalElapsedMs, setTotalElapsedMs] = useState(0)
  const [lastSource, setLastSource] = useState<string>("idle")
  const [syncReceipt, setSyncReceipt] = useState<SyncReceipt | null>(null)
  const [syncBusy, setSyncBusy] = useState(false)
  const [gateNotice, setGateNotice] = useState<string | null>(null)

  const inputElRef = useRef<HTMLInputElement | null>(null)
  const stageElapsedRef = useRef(0)
  const toolCursorRef = useRef(0)
  const toolElapsedRef = useRef(0)
  const totalElapsedRef = useRef(0)
  const speedRef = useRef(speed)
  const phaseRef = useRef(phase)
  const scenarioRef = useRef(activeScenario)
  const mountedRef = useRef(true)

  speedRef.current = speed
  phaseRef.current = phase
  scenarioRef.current = activeScenario

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      pendingApprovalRef.current?.resolve(false)
    }
  }, [])

  const launchScenario = useCallback((rawPrompt: string, source: string) => {
    const trimmed = rawPrompt.trim()
    if (!trimmed) return
    const resolved = resolveScenarioForPrompt(trimmed)
    scenarioRef.current = resolved
    stageElapsedRef.current = 0
    toolCursorRef.current = 0
    toolElapsedRef.current = 0
    totalElapsedRef.current = 0
    phaseRef.current = "listening"

    setActiveScenario(resolved)
    setActivePromptText(resolved.prompt)
    setToolEntries([])
    setExpandedToolId(null)
    setTotalElapsedMs(0)
    setPaused(false)
    setGateNotice(null)
    setLastSource(source)
    setPhase("listening")
    setPromptInput("")
    setPromptHistory((prev) =>
      prev[prev.length - 1] === resolved.prompt ? prev : [...prev, resolved.prompt]
    )
  }, [])

  const resetStage = useCallback(() => {
    stageElapsedRef.current = 0
    toolCursorRef.current = 0
    toolElapsedRef.current = 0
    totalElapsedRef.current = 0
    phaseRef.current = "dormant"

    setPhase("dormant")
    setPaused(false)
    setExpandedToolId(null)
    setToolEntries([])
    setTotalElapsedMs(0)
    setActivePromptText("")
    setGateNotice(null)
    setLastSource("idle")
  }, [])

  const isRunningPhase =
    phase === "listening" || phase === "thinking" || phase === "streaming"

  useEffect(() => {
    if (!isRunningPhase || paused) return

    const timerId = window.setInterval(() => {
      if (!mountedRef.current) return
      const currentPhase = phaseRef.current
      const scenario = scenarioRef.current
      const dt = TICK_MS * speedRef.current
      totalElapsedRef.current += dt
      setTotalElapsedMs(totalElapsedRef.current)

      if (currentPhase === "listening") {
        stageElapsedRef.current += dt
        if (stageElapsedRef.current >= LISTENING_MS) {
          stageElapsedRef.current = 0
          phaseRef.current = "thinking"
          setPhase("thinking")
        }
        return
      }

      if (currentPhase === "thinking") {
        stageElapsedRef.current += dt
        if (stageElapsedRef.current >= THINKING_MS) {
          stageElapsedRef.current = 0
          toolCursorRef.current = 0
          toolElapsedRef.current = 0
          phaseRef.current = "streaming"
          const firstTool = scenario.tools[0]
          if (firstTool) {
            setToolEntries([
              { spec: firstTool, status: "running", elapsedMs: 0 },
            ])
          }
          setPhase("streaming")
        }
        return
      }

      if (currentPhase === "streaming") {
        const index = toolCursorRef.current
        const currentSpec = scenario.tools[index]
        if (!currentSpec) {
          const nextPhase: StreamPhase =
            scenario.approvalMode === "auto" ? "complete" : "approval"
          phaseRef.current = nextPhase
          setPhase(nextPhase)
          return
        }

        toolElapsedRef.current += dt
        const finished = toolElapsedRef.current >= currentSpec.durationMs
        const clampedMs = Math.min(currentSpec.durationMs, toolElapsedRef.current)

        if (!finished) {
          setToolEntries((prev) =>
            prev.map((entry, idx) =>
              idx === index
                ? { ...entry, status: "running", elapsedMs: clampedMs }
                : entry
            )
          )
          return
        }

        const nextIndex = index + 1
        const nextTool = scenario.tools[nextIndex]

        if (nextTool) {
          toolCursorRef.current = nextIndex
          toolElapsedRef.current = 0
          setToolEntries((prev) => [
            ...prev.map((entry, idx) =>
              idx === index
                ? { ...entry, status: "done" as const, elapsedMs: currentSpec.durationMs }
                : entry
            ),
            { spec: nextTool, status: "running" as const, elapsedMs: 0 },
          ])
        } else {
          setToolEntries((prev) =>
            prev.map((entry, idx) =>
              idx === index
                ? { ...entry, status: "done" as const, elapsedMs: currentSpec.durationMs }
                : entry
            )
          )
          const nextPhase: StreamPhase =
            scenario.approvalMode === "auto" ? "complete" : "approval"
          phaseRef.current = nextPhase
          setPhase(nextPhase)
        }
      }
    }, TICK_MS)

    return () => {
      window.clearInterval(timerId)
    }
  }, [isRunningPhase, paused])

  const handlePhaseChange = (
    nextPhase: StreamPhase,
    details: ChangeDetails<StreamIslandReason>
  ) => {
    if (
      nextPhase === "complete" &&
      details.source === "agent" &&
      activeScenario.approvalMode === "confirm-hold"
    ) {
      details.cancel()
      setGateNotice(
        "Blocked agent bypass · Production hotfix requires Confirm Production Ship."
      )
      return
    }
    phaseRef.current = nextPhase
    setPhase(nextPhase)
    setLastSource(details.source)
    setGateNotice(null)
  }

  const handleConfirmProductionShip = (
    _event: unknown,
    metaDetails?: { source?: string }
  ) => {
    if (phaseRef.current !== "approval") return
    phaseRef.current = "complete"
    setPhase("complete")
    setLastSource(metaDetails?.source ?? "human")
    setGateNotice(null)
  }

  const handleLiveAgentSync = async () => {
    if (syncBusy) return
    setSyncBusy(true)
    const startedAt = performance.now()
    try {
      const result = await agent.act({
        steps: [
          { ref: "Agent Stream Island", action: "setSpeed", args: [1.75] },
          {
            ref: "Command prompt",
            action: "setValue",
            args: ["Migrate OAuth to PKCE + Tests"],
          },
          {
            ref: "Agent Stream Island",
            action: "runPrompt",
            args: ["Migrate OAuth to PKCE + Tests"],
          },
        ],
      })
      if (!mountedRef.current) return
      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))
      setSyncReceipt({
        ok: result.ok,
        steps: 3,
        elapsedMs,
        summary: result.ok
          ? "3 steps synced -> 1.75x · OAuth PKCE stream live"
          : (result.error?.message ?? "Sync refused"),
      })
    } finally {
      if (mountedRef.current) setSyncBusy(false)
    }
  }

  const doneToolCount = toolEntries.filter((e) => e.status === "done").length
  const totalToolCount = activeScenario.tools.length
  const statusText = phaseLabel(phase, paused, doneToolCount, totalToolCount)
  const primaryDiffTool =
    activeScenario.tools.find((t) => t.outputKind === "diff") ??
    activeScenario.tools[0]

  return (
    <div className="demo-island-stream" data-phase={phase}>
      <StreamIslandRoot
        className="island-stage-frame"
        aria-label="Agent Stream Island"
        phase={phase}
        onPhaseChange={handlePhaseChange}
        prompt={promptInput}
        onPromptChange={(next) => setPromptInput(next)}
        paused={paused}
        onPausedChange={(next, details) => {
          setPaused(next)
          setLastSource(details.source)
        }}
        speed={speed}
        onSpeedChange={(next, details) => {
          setSpeed(next)
          setLastSource(details.source)
        }}
        expandedToolId={expandedToolId}
        onExpandedToolIdChange={(next) => setExpandedToolId(next)}
        history={promptHistory}
        holdDelay={650}
        requiresConfirm={activeScenario.approvalMode === "confirm-hold"}
        onRunPrompt={(submitted, details) => {
          launchScenario(submitted, details.source)
        }}
      >
        <div className="island-stage-ambient" aria-hidden="true" />

        <header className="island-top-bar">
          <div className="island-top-left">
            <span className="island-pulse-dot" data-phase={phase} aria-hidden="true" />
            <span className="island-eyebrow">AGENT STREAM</span>
            <span className="island-phase-pill" data-phase={phase}>
              {statusText}
            </span>
            {phase !== "dormant" && (
              <span className="island-clock" aria-label="Elapsed stream duration">
                {formatMs(totalElapsedMs)}
              </span>
            )}
          </div>

          <div className="island-top-actions">
            <Button
              className="island-sync-pill"
              onClick={handleLiveAgentSync}
              disabled={syncBusy}
            >
              <span className="island-sync-dot" aria-hidden="true" />
              Live agent.act() Sync
            </Button>
            {phase !== "dormant" && (
              <Button className="island-reset-btn" onClick={resetStage}>
                Reset stage
              </Button>
            )}
          </div>
        </header>

        <div className="island-center-stage">
          <StreamIslandCapsule
            className="obsidian-island"
            aria-label="Dynamic Island Stream Surface"
          >
            {phase === "dormant" ? (
              <div
                className="island-dormant-row"
                onClick={() => inputElRef.current?.focus()}
              >
                <span className="island-dormant-dot" aria-hidden="true" />
                <span className="island-dormant-title">Agent Ready</span>
                <div className="island-mini-bars" data-idle="" aria-hidden="true">
                  {ACOUSTIC_BAR_IDS.slice(0, 5).map((id) => (
                    <span key={id} className="island-mini-bar" />
                  ))}
                </div>
                <span className="island-dormant-tag">Idle</span>
              </div>
            ) : (
              <div className="island-expanded-body">
                <div className="island-header">
                  <div className="island-header-identity">
                    <div
                      className="island-mini-bars"
                      data-phase={phase}
                      data-paused={paused ? "" : undefined}
                      aria-hidden="true"
                    >
                      {ACOUSTIC_BAR_IDS.slice(0, 6).map((id) => (
                        <span key={id} className="island-mini-bar" />
                      ))}
                    </div>
                    <div className="island-header-copy">
                      <span className="island-prompt-title">
                        {activePromptText || activeScenario.prompt}
                      </span>
                      <span className="island-header-sub">
                        {statusText} · {formatMs(totalElapsedMs)}
                      </span>
                    </div>
                  </div>

                  <div className="island-header-controls">
                    <StreamIslandPauseToggle
                      className="island-pause-btn"
                      aria-label={paused ? "Resume stream" : "Pause stream"}
                    >
                      {paused ? "Resume" : "Pause"}
                    </StreamIslandPauseToggle>
                  </div>
                </div>

                <div className="island-speed-strip">
                  <Field className="island-speed-field">
                    <Slider
                      className="island-speed-slider"
                      min={0.5}
                      max={2.5}
                      step={0.25}
                      value={speed}
                      format={formatSpeed}
                      onValueChange={(next, details) => {
                        setSpeed(next)
                        setLastSource(details.source)
                      }}
                    >
                      <div className="island-speed-meta">
                        <FieldLabel className="island-speed-label">
                          Playback speed
                        </FieldLabel>
                        <SliderValue className="island-speed-value" />
                      </div>
                      <SliderControl className="island-speed-control">
                        <SliderTrack className="island-speed-track">
                          <SliderIndicator className="island-speed-indicator" />
                          <SliderThumb
                            className="island-speed-thumb"
                            aria-label="Playback speed"
                          />
                        </SliderTrack>
                      </SliderControl>
                    </Slider>
                  </Field>
                </div>

                {(phase === "listening" || phase === "thinking") && (
                  <div className="island-acoustic-panel" data-phase={phase}>
                    <div className="island-acoustic-visual" aria-hidden="true">
                      {phase === "thinking" && (
                        <svg
                          className="island-thinking-rings"
                          viewBox="0 0 64 64"
                          fill="none"
                        >
                          <circle cx="32" cy="32" r="11" className="ring-inner" />
                          <circle cx="32" cy="32" r="20" className="ring-mid" />
                          <circle cx="32" cy="32" r="29" className="ring-outer" />
                        </svg>
                      )}
                      <div
                        className="island-wave-bars"
                        data-phase={phase}
                        data-paused={paused ? "" : undefined}
                      >
                        {ACOUSTIC_BAR_IDS.map((id) => (
                          <span key={id} className="island-wave-bar" />
                        ))}
                      </div>
                    </div>
                    <p className="island-acoustic-caption">
                      {phase === "listening"
                        ? "Capturing prompt cadence & resolving workspace targets…"
                        : activeScenario.reasoning}
                    </p>
                  </div>
                )}

                {toolEntries.length > 0 && (
                  <StreamIslandToolList
                    className="island-tool-list"
                    aria-label="Tool call cascade"
                  >
                    {toolEntries.map((entry) => {
                      const isExpanded = expandedToolId === entry.spec.id
                      return (
                        <div
                          key={entry.spec.id}
                          className="island-tool-item"
                          data-status={entry.status}
                          data-expanded={isExpanded ? "" : undefined}
                        >
                          <StreamIslandToolRow
                            className="island-tool-row"
                            value={entry.spec.id}
                            status={entry.status}
                          >
                            <span
                              className="island-tool-glyph"
                              data-status={entry.status}
                              aria-hidden="true"
                            >
                              {entry.status === "done" ? (
                                <svg viewBox="0 0 16 16" fill="none">
                                  <path
                                    d="M3.5 8.5 6.5 11.5 12.5 5"
                                    stroke="currentColor"
                                    strokeWidth="1.75"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                              ) : (
                                <span className="island-tool-spinner" />
                              )}
                            </span>
                            <span className="island-tool-name">
                              {entry.spec.tool}
                            </span>
                            <span className="island-tool-target">
                              {entry.spec.target}
                            </span>
                            <span className="island-tool-badge">
                              {entry.spec.badge}
                            </span>
                            <span className="island-tool-ms">
                              {formatMs(entry.elapsedMs)}
                            </span>
                            <svg
                              className="island-tool-chevron"
                              viewBox="0 0 16 16"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M6 4.5 10 8 6 11.5"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </StreamIslandToolRow>

                          <StreamIslandToolDetail
                            className="island-tool-detail"
                            value={entry.spec.id}
                          >
                            <p className="island-detail-summary">
                              {entry.spec.summary}
                            </p>
                            <div
                              className="island-diff-block"
                              data-kind={entry.spec.outputKind}
                            >
                              {entry.spec.lines.map((line) => (
                                <div
                                  key={line.id}
                                  className="island-diff-line"
                                  data-line-kind={line.kind}
                                >
                                  <code>{line.text}</code>
                                </div>
                              ))}
                            </div>
                          </StreamIslandToolDetail>
                        </div>
                      )
                    })}
                  </StreamIslandToolList>
                )}

                {phase === "approval" && (
                  <div
                    className="island-approval-gate"
                    data-mode={activeScenario.approvalMode}
                  >
                    <div className="island-approval-header">
                      <span className="island-approval-eyebrow">
                        {activeScenario.approvalMode === "confirm-hold"
                          ? "PRODUCTION SIGN-OFF · data-agent-confirm"
                          : "HUMAN APPROVAL GATE"}
                      </span>
                      <strong className="island-approval-title">
                        {activeScenario.approvalTitle ?? "Approve Pending Patch"}
                      </strong>
                      <p className="island-approval-detail">
                        {activeScenario.approvalDetail}
                      </p>
                    </div>

                    {primaryDiffTool && (
                      <div className="island-approval-preview">
                        <span className="island-preview-path">
                          {primaryDiffTool.target}
                        </span>
                        <div className="island-diff-block" data-compact="">
                          {primaryDiffTool.lines.slice(0, 4).map((line) => (
                            <div
                              key={line.id}
                              className="island-diff-line"
                              data-line-kind={line.kind}
                            >
                              <code>{line.text}</code>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {gateNotice && (
                      <p className="island-gate-notice" role="status">
                        {gateNotice}
                      </p>
                    )}

                    <div className="island-approval-actions">
                      <StreamIslandHoldApprove className="island-hold-btn">
                        {(partState) => (
                          <>
                            <span
                              className="island-hold-fill"
                              aria-hidden="true"
                            />
                            <span className="island-hold-copy">
                              {partState.holding
                                ? "Keep holding…"
                                : partState.shortPressHint
                                  ? "Hold 0.65s to confirm"
                                  : (activeScenario.holdLabel ?? "Hold to Approve")}
                            </span>
                            <span className="island-hold-cue" aria-hidden="true">
                              HOLD
                            </span>
                          </>
                        )}
                      </StreamIslandHoldApprove>

                      {activeScenario.approvalMode === "confirm-hold" && (
                        <Button
                          className="island-confirm-btn"
                          data-agent-confirm={
                            activeScenario.confirmMessage ??
                            "Deploy hotfix to production cluster?"
                          }
                          onClick={handleConfirmProductionShip}
                        >
                          Confirm Production Ship
                        </Button>
                      )}

                      <StreamIslandReject className="island-reject-btn">
                        Reject
                      </StreamIslandReject>
                    </div>
                  </div>
                )}

                {phase === "complete" && (
                  <div className="island-complete-banner">
                    <div className="island-complete-left">
                      <span className="island-check-circle" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none">
                          <path
                            d="M6.5 12.5 10.3 16.3 17.8 8.5"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                      <div className="island-complete-copy">
                        <strong className="island-complete-title">
                          {activeScenario.completeHeadline}
                        </strong>
                        <span className="island-complete-meta">
                          {activeScenario.completeMeta}
                        </span>
                      </div>
                    </div>
                    <Button
                      className="island-settle-btn"
                      onClick={resetStage}
                    >
                      Collapse island
                    </Button>
                  </div>
                )}

                {phase === "rejected" && (
                  <div className="island-rejected-banner">
                    <div className="island-rejected-copy">
                      <strong className="island-rejected-title">
                        Gate Rejected · Staged Patch Reverted
                      </strong>
                      <span className="island-rejected-meta">
                        No changes were committed. Inspect tool rows or re-run.
                      </span>
                    </div>
                    <div className="island-rejected-actions">
                      <Button
                        className="island-retry-btn"
                        onClick={() =>
                          launchScenario(activeScenario.prompt, "human")
                        }
                      >
                        Retry run
                      </Button>
                      <Button
                        className="island-settle-btn"
                        onClick={resetStage}
                      >
                        Collapse island
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </StreamIslandCapsule>
        </div>

        <section className="island-prompt-dock" aria-label="Prompt capsule and scenarios">
          <StreamIslandComposer
            className="island-composer-capsule"
            aria-label="Prompt composer"
          >
            <span className="island-composer-sigil" aria-hidden="true">
              ›
            </span>
            <Input
              ref={inputElRef}
              className="island-composer-input"
              aria-label="Command prompt"
              placeholder="Ask the agent to patch, test, or deploy… (↑↓ recalls history)"
              value={promptInput}
              onValueChange={(next) => setPromptInput(next)}
            />
            <span className="island-history-hint" aria-hidden="true">
              ↑↓ {promptHistory.length}
            </span>
            <Button
              className="island-run-btn"
              onClick={() => launchScenario(promptInput, "human")}
              disabled={promptInput.trim().length === 0}
            >
              Execute prompt
            </Button>
          </StreamIslandComposer>

          <div className="island-scenario-chips" role="group" aria-label="Scenario presets">
            {STREAM_SCENARIOS.map((scenario) => {
              const isSelected =
                phase !== "dormant" && activeScenario.id === scenario.id
              return (
                <Button
                  key={scenario.id}
                  className="island-scenario-chip"
                  aria-label={scenario.chipLabel}
                  data-active={isSelected ? "" : undefined}
                  data-approval={scenario.approvalMode}
                  onClick={() => launchScenario(scenario.prompt, "human")}
                >
                  <span className="island-chip-label">{scenario.chipLabel}</span>
                  <span className="island-chip-tag" aria-hidden="true">
                    {scenario.chipTag}
                  </span>
                </Button>
              )
            })}
          </div>
        </section>

        <footer className="island-telemetry-strip">
          <span className="island-telemetry-item">
            Source: <strong>{lastSource}</strong>
          </span>
          <span className="island-telemetry-sep" aria-hidden="true">
            ·
          </span>
          <span className="island-telemetry-item">
            Speed: <strong>{formatSpeed(speed)}</strong>
          </span>
          <span className="island-telemetry-sep" aria-hidden="true">
            ·
          </span>
          <span className="island-telemetry-item">
            {syncReceipt ? (
              <>
                agent.act():{" "}
                <strong data-ok={syncReceipt.ok ? "" : undefined}>
                  {syncReceipt.summary} ({syncReceipt.elapsedMs}ms)
                </strong>
              </>
            ) : (
              "Click any scenario chip, press ↑↓ in prompt, or run Live agent.act() Sync"
            )}
          </span>
        </footer>
      </StreamIslandRoot>

      {pendingApproval && (
        <AlertDialog
          open
          onOpenChange={(open) => {
            if (!open) pendingApproval.resolve(false)
          }}
        >
          <AlertDialogBackdrop className="island-confirm-backdrop" />
          <AlertDialogContent className="island-confirm-dialog">
            <AlertDialogTitle>Authorize Production Release</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingApproval.confirm}
            </AlertDialogDescription>
            <div className="island-confirm-dialog-actions">
              <AlertDialogClose
                value="cancel"
                className="island-reject-btn"
                onClick={() => pendingApproval.resolve(false)}
              >
                Cancel release
              </AlertDialogClose>
              <AlertDialogClose
                value="confirm"
                className="island-confirm-btn"
                onClick={() => pendingApproval.resolve(true)}
              >
                Approve release
              </AlertDialogClose>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  )
}
