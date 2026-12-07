"use client"

import { createAgent, type AgentComponent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import {
  createHistory,
  describeEntry,
  stageChanges,
  type HistoryEntry,
} from "@ui-sdk/react/history"
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "@ui-sdk/react/password-input"
import {
  Progress,
  ProgressIndicator,
  ProgressTrack,
} from "@ui-sdk/react/progress"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select"
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import {
  createTokenInputController,
  TokenInput,
  TokenInputEditor,
  TokenInputToken,
  TokenInputTokenRemove,
  type TokenInputValue,
} from "@ui-sdk/react/token-input"
import {
  TriggerMenu,
  TriggerMenuContent,
  TriggerMenuEmpty,
  TriggerMenuItem,
  TriggerMenuList,
  TriggerMenuStatus,
  type TriggerDefinition,
  type TriggerMenuDataItem,
} from "@ui-sdk/react/trigger-menu"
import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from "react"
import {
  CommandConsoleComposer,
  CommandConsoleJump,
  CommandConsoleRoot,
  CommandConsoleStream,
} from "./command-console-parts"
import {
  RoutingMatrixCell,
  RoutingMatrixRoot,
  RoutingMatrixRow,
} from "./routing-matrix-parts"
import {
  buildBrowserUseSteps,
  compilePromptToMission,
  CONTROL_TRIGGERS,
  DEFAULT_TARGET_STATE,
  EXECUTION_MODES,
  INITIAL_PROMPT_HISTORY,
  MISSION_TRIGGERS,
  MODEL_OPTIONS,
  parsePromptTextToTokens,
  PRESET_TRIGGERS,
  ROUTING_NODES,
  ROUTING_ROWS,
  serializePromptValue,
  type BrowserUseCursorTarget,
  type BrowserUseSimStep,
  type ExecutionMode,
  type ModelId,
  type RoutingNodeId,
  type TargetPanelState,
  type TelemetryEntry,
} from "./types"
import "./styles.css"

export const meta = {
  id: "10-agent-terminal",
  number: "10",
  title: "Agent Terminal & Browser-Use Live Race",
  subtitle:
    "Monochrome Raycast command composer & split-screen speed arena comparing 17-call Browser-Use against 1-call ui-sdk Agent Bridge",
  inspiredBy: "Raycast · Linear · Vercel Geist",
  uiSdkBehaviors: [
    "TriggerMenu",
    "TokenInput",
    "createInputHistory",
    "createStickToBottom",
    "createHistory",
    "undoSource",
  ],
  agentHighlight:
    "Executes multi-control missions via real agent.act() in <50ms & 1 tool call vs 17 Browser-Use calls, with data-agent-secret redaction, stageChanges previews, and undoSource('agent') selective rollback.",
}

type StagedHandle = Awaited<ReturnType<typeof stageChanges>>
type ActResult = Awaited<ReturnType<ReturnType<typeof createAgent>["act"]>>

function formatClock(): string {
  const now = new Date()
  return now.toTimeString().slice(0, 8)
}

function formatMs(ms: number): string {
  return ms < 1 ? `${ms.toFixed(2)}ms` : `${ms.toFixed(1)}ms`
}

function formatHeroSeconds(ms: number): string {
  if (ms <= 0) return "0.4s"
  if (ms < 100) return `${ms.toFixed(1)}ms`
  return `${(ms / 1000).toFixed(2)}s`
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}): JSX.Element {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [tokenController] = useState(createTokenInputController)

  const recordedControlsRef = useRef<HTMLDivElement>(null)
  const historyRef = useRef<ReturnType<typeof createHistory> | null>(null)
  const stagedRef = useRef<StagedHandle | null>(null)
  const buTimerRef = useRef<number | null>(null)
  const telemetrySeq = useRef(0)

  const [promptText, setPromptText] = useState("")
  const [promptHistory, setPromptHistory] = useState<string[]>(
    INITIAL_PROMPT_HISTORY
  )
  const [triggerMenuOpen, setTriggerMenuOpen] = useState(false)

  const [model, setModel] = useState<ModelId>(DEFAULT_TARGET_STATE.model)
  const [mode, setMode] = useState<ExecutionMode>(DEFAULT_TARGET_STATE.mode)
  const [budget, setBudget] = useState<number>(DEFAULT_TARGET_STATE.budget)
  const [zeroTrust, setZeroTrust] = useState<boolean>(
    DEFAULT_TARGET_STATE.zeroTrust
  )
  const [nodes, setNodes] = useState<RoutingNodeId[]>(
    DEFAULT_TARGET_STATE.nodes
  )
  const [deploySecret, setDeploySecret] = useState<string>(
    DEFAULT_TARGET_STATE.secret
  )

  const [touchedControls, setTouchedControls] = useState<string[]>([])
  const [stagedLabels, setStagedLabels] = useState<string[]>([])

  const [raceMissionTitle, setRaceMissionTitle] = useState<string>("")
  const [uiRaceStatus, setUiRaceStatus] = useState<
    "idle" | "running" | "finished"
  >("idle")
  const [uiMetrics, setUiMetrics] = useState({
    toolCalls: 0,
    tokensK: 0,
    elapsedMs: 0,
  })
  const [lastActResult, setLastActResult] = useState<ActResult | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [inspectorView, setInspectorView] = useState<"act" | "snapshot">("act")
  const [snapshotView, setSnapshotView] = useState<AgentComponent[]>([])

  const [buStatus, setBuStatus] = useState<"idle" | "running" | "finished">(
    "idle"
  )
  const [buStepIndex, setBuStepIndex] = useState(0)
  const [buActiveStep, setBuActiveStep] = useState<BrowserUseSimStep | null>(
    null
  )
  const [buCursorTarget, setBuCursorTarget] =
    useState<BrowserUseCursorTarget>("idle")
  const [buMetrics, setBuMetrics] = useState({
    toolCalls: 0,
    tokensK: 0,
    simElapsedSec: 0,
  })
  const [buMirror, setBuMirror] = useState<TargetPanelState>(
    DEFAULT_TARGET_STATE
  )

  const [historyEntries, setHistoryEntries] = useState<readonly HistoryEntry[]>(
    []
  )
  const [historyPos, setHistoryPos] = useState(0)

  const [telemetry, setTelemetry] = useState<TelemetryEntry[]>(() => [
    {
      id: "boot-1",
      lane: "ui-sdk",
      timestamp: formatClock(),
      badge: "BRIDGE READY",
      message:
        "Live ui-sdk Agent Bridge attached. Type /, @, # or press ArrowUp to recall past missions.",
    },
  ])

  const appendTelemetry = useCallback(
    (lane: TelemetryEntry["lane"], badge: string, message: string) => {
      telemetrySeq.current += 1
      const entryId = `log-${telemetrySeq.current}`
      const timestamp = formatClock()
      setTelemetry((prev) =>
        [
          ...prev,
          {
            id: entryId,
            lane,
            timestamp,
            badge,
            message,
          },
        ].slice(-80)
      )
    },
    []
  )

  const refreshSnapshot = useCallback(() => {
    setSnapshotView(agent.snapshot())
  }, [agent])

  useEffect(() => {
    refreshSnapshot()
    const unsubAgent = agent.subscribe((change) => {
      refreshSnapshot()
      if (change.label === "Deploy API Secret") {
        appendTelemetry(
          "secret",
          "REDACTED",
          `${change.label} updated (${change.source}) -> value=${String(change.value)}`
        )
      }
    })

    const history = createHistory(agent, {
      within: () => recordedControlsRef.current,
      coalesce: false,
    })
    historyRef.current = history
    const syncHistory = () => {
      setHistoryEntries([...history.entries()])
      setHistoryPos(history.position())
    }
    syncHistory()
    const unsubHistory = history.subscribe(syncHistory)

    return () => {
      unsubAgent()
      unsubHistory()
      history.destroy()
      historyRef.current = null
      if (buTimerRef.current !== null) {
        window.clearInterval(buTimerRef.current)
        buTimerRef.current = null
      }
    }
  }, [agent, appendTelemetry, refreshSnapshot])

  useEffect(() => {
    refreshSnapshot()
  }, [model, mode, budget, zeroTrust, nodes, deploySecret, refreshSnapshot])

  const triggers = useMemo<TriggerDefinition[]>(
    () => [
      {
        char: "/",
        boundary: "start",
        type: "mission",
        items: MISSION_TRIGGERS.map((m) => ({
          value: m.value,
          label: m.label,
          keywords: m.keywords,
        })),
      },
      {
        char: "@",
        type: "control",
        items: CONTROL_TRIGGERS.map((c) => ({
          value: c.value,
          label: c.label,
          keywords: c.keywords,
        })),
      },
      {
        char: "#",
        type: "preset",
        items: PRESET_TRIGGERS.map((p) => ({
          value: p.value,
          label: p.label,
          keywords: p.keywords,
        })),
      },
    ],
    []
  )

  const triggerMetaLookup = useMemo(() => {
    const map = new Map<string, { summary: string; kind: string }>()
    for (const m of MISSION_TRIGGERS) {
      map.set(`/:${m.value}`, { summary: m.summary, kind: "mission" })
    }
    for (const c of CONTROL_TRIGGERS) {
      map.set(`@:${c.value}`, { summary: `Target ${c.label}`, kind: c.kind })
    }
    for (const p of PRESET_TRIGGERS) {
      map.set(`#:${p.value}`, { summary: p.summary, kind: "preset" })
    }
    return map
  }, [])

  const stopBrowserUseTimer = useCallback(() => {
    if (buTimerRef.current !== null) {
      window.clearInterval(buTimerRef.current)
      buTimerRef.current = null
    }
  }, [])

  const launchRace = useCallback(
    async (rawInput?: string) => {
      const text = (rawInput ?? promptText).trim() || "/deploy-turbo"
      stopBrowserUseTimer()

      const currentState: TargetPanelState = {
        model,
        mode,
        budget,
        zeroTrust,
        nodes,
        secret: deploySecret,
      }
      const mission = compilePromptToMission(text, currentState)
      const simSteps = buildBrowserUseSteps(mission)

      setPromptHistory((prev) =>
        prev[prev.length - 1] === text ? prev : [...prev.slice(-11), text]
      )
      setRaceMissionTitle(mission.title)
      setStagedLabels([])
      stagedRef.current = null

      setBuMirror(currentState)
      setBuStatus("running")
      setBuStepIndex(1)
      setBuActiveStep(simSteps[0])
      setBuCursorTarget(simSteps[0].target)
      setBuMetrics({
        toolCalls: simSteps[0].toolCalls,
        tokensK: simSteps[0].tokensK,
        simElapsedSec: simSteps[0].simElapsedSec,
      })

      setUiRaceStatus("running")
      setTouchedControls([])

      appendTelemetry(
        "ui-sdk",
        "RACE START",
        `Dispatching "${mission.promptLabel}" (${mission.steps.length} typed actions in 1 agent.act() call)`
      )
      appendTelemetry(
        "browser-use",
        "STEP 1/12",
        `${simSteps[0].tool} — ${simSteps[0].detail}`
      )

      const startedAt = performance.now()
      const actResult = await agent.act({ steps: mission.steps })
      const elapsedMs = Math.max(0.4, performance.now() - startedAt)

      setLastActResult(actResult)
      setUiRaceStatus("finished")
      setUiMetrics({
        toolCalls: 1,
        tokensK: mission.estimatedUiSdkTokensK,
        elapsedMs,
      })
      setTouchedControls(mission.steps.map((s) => s.ref))
      refreshSnapshot()

      appendTelemetry(
        "ui-sdk",
        actResult.ok ? "FINISHED" : "ERROR",
        actResult.ok
          ? `Completed ${actResult.steps.length} steps in ${formatMs(elapsedMs)} · 1 tool call · ${mission.estimatedUiSdkTokensK}k tokens`
          : `Failed at step ${actResult.error?.step}: ${actResult.error?.message}`
      )

      let idx = 1
      buTimerRef.current = window.setInterval(() => {
        if (idx >= simSteps.length) {
          stopBrowserUseTimer()
          setBuStatus("finished")
          setBuCursorTarget("idle")
          appendTelemetry(
            "browser-use",
            "FINISHED",
            "Browser-Use loop done after 17 tool calls & 291.4k tokens (56.0s simulated)."
          )
          return
        }
        const step = simSteps[idx]
        setBuStepIndex(idx + 1)
        setBuActiveStep(step)
        setBuCursorTarget(step.target)
        setBuMetrics({
          toolCalls: step.toolCalls,
          tokensK: step.tokensK,
          simElapsedSec: step.simElapsedSec,
        })
        if (step.applyPreview) {
          const apply = step.applyPreview
          setBuMirror((prev) => apply(prev, mission.targetState))
        }
        appendTelemetry(
          "browser-use",
          `STEP ${step.id}/12`,
          `${step.tool} (${step.toolCalls} calls · ${step.tokensK}k tok)${step.warning ? ` · ${step.warning}` : ""}`
        )
        idx += 1
      }, 420)
    },
    [
      agent,
      appendTelemetry,
      budget,
      deploySecret,
      mode,
      model,
      nodes,
      promptText,
      refreshSnapshot,
      stopBrowserUseTimer,
      zeroTrust,
    ]
  )

  const handleQuickMission = (command: string) => {
    setPromptText(command)
    tokenController.setValue(parsePromptTextToTokens(command))
    void launchRace(command)
  }

  const handleUndoAgent = async () => {
    const history = historyRef.current
    if (!history) return
    const unrestored = await history.undoSource("agent")
    stagedRef.current = null
    setStagedLabels([])
    setTouchedControls([])
    appendTelemetry(
      "history",
      "UNDO AGENT",
      unrestored.length === 0
        ? "Reverted all agent changes while keeping human edits intact."
        : `Reverted agent changes (${unrestored.length} redacted or skipped).`
    )
    refreshSnapshot()
  }

  const handleSeek = async (targetPosition: number) => {
    const history = historyRef.current
    if (!history) return
    await history.seek(targetPosition)
    stagedRef.current = null
    setStagedLabels([])
    appendTelemetry(
      "history",
      "TIME TRAVEL",
      `Seeked control timeline to position ${targetPosition}/${history.entries().length}.`
    )
    refreshSnapshot()
  }

  const handleStagePreview = async () => {
    if (stagedRef.current) return
    const staged = await stageChanges(agent, [
      { ref: "Model Engine", value: "o3-mini-fast" },
      { ref: "Execution Mode", value: "autonomous" },
      { ref: "Reasoning Budget", value: 85 },
      { ref: "Zero-Trust Sandbox", key: "checked", value: true },
      {
        ref: "Edge Routing Matrix",
        value: ["edge-cache", "canary-gate", "zero-trust"],
      },
    ])
    const activeSnapshot = agent.snapshot().filter((entry) => !entry.offPage)
    const appliedLabels = staged.applied.map(
      (item) =>
        activeSnapshot.find((entry) => entry.ref === item.ref)?.label ??
        item.ref
    )
    if (appliedLabels.length > 0) {
      stagedRef.current = staged
      setStagedLabels(appliedLabels)
    } else {
      stagedRef.current = null
      setStagedLabels([])
    }
    appendTelemetry(
      "history",
      "STAGED",
      `Staged ${appliedLabels.length} canary changes via stageChanges(). Keep or Revert anytime.`
    )
    refreshSnapshot()
  }

  const handleRevertStaged = async () => {
    const staged = stagedRef.current
    if (!staged) return
    await staged.revert()
    stagedRef.current = null
    setStagedLabels([])
    appendTelemetry(
      "history",
      "REVERTED",
      "Reverted staged canary preview back to exact pre-preview values."
    )
    refreshSnapshot()
  }

  const handleKeepStaged = () => {
    stagedRef.current = null
    setStagedLabels([])
    appendTelemetry(
      "history",
      "COMMITTED",
      "Kept staged canary values on live controls."
    )
  }

  const handleResetArena = () => {
    stopBrowserUseTimer()
    setModel(DEFAULT_TARGET_STATE.model)
    setMode(DEFAULT_TARGET_STATE.mode)
    setBudget(DEFAULT_TARGET_STATE.budget)
    setZeroTrust(DEFAULT_TARGET_STATE.zeroTrust)
    setNodes(DEFAULT_TARGET_STATE.nodes)
    setDeploySecret(DEFAULT_TARGET_STATE.secret)
    setBuMirror(DEFAULT_TARGET_STATE)
    setBuStatus("idle")
    setBuStepIndex(0)
    setBuActiveStep(null)
    setBuCursorTarget("idle")
    setBuMetrics({ toolCalls: 0, tokensK: 0, simElapsedSec: 0 })
    setUiRaceStatus("idle")
    setUiMetrics({ toolCalls: 0, tokensK: 0, elapsedMs: 0 })
    setLastActResult(null)
    setTouchedControls([])
    setStagedLabels([])
    stagedRef.current = null
    historyRef.current?.clear()
    setHistoryEntries([])
    setHistoryPos(0)
    setRaceMissionTitle("")
  }

  const secretSnapshotEntry = snapshotView.find(
    (entry) => !entry.offPage && entry.label === "Deploy API Secret"
  )
  const secretSnapshotText = secretSnapshotEntry?.value
    ? String(secretSnapshotEntry.value)
    : "(empty)"

  const activeAgentEntries = historyEntries.filter(
    (entry, index) =>
      index < historyPos && entry.source === "agent" && !entry.reverted
  ).length

  const speedupRatio =
    uiMetrics.elapsedMs > 0
      ? Math.max(1, Math.round(56000 / uiMetrics.elapsedMs))
      : 140

  const buProgressPct =
    buStatus === "finished"
      ? 100
      : buStatus === "idle"
        ? 0
        : Math.min(96, Math.round((buStepIndex / 12) * 100))

  const uiProgressPct =
    uiRaceStatus === "finished" ? 100 : uiRaceStatus === "running" ? 55 : 0

  return (
    <div className="demo-agent-terminal">
      <CommandConsoleRoot
        aria-label="Mission Terminal"
        value={promptText}
        history={promptHistory}
        menuOpen={triggerMenuOpen}
        onValueChange={(next, details) => {
          setPromptText(next)
          if (
            details.reason === "history-key" ||
            details.source === "agent" ||
            details.reason === "clear" ||
            details.reason === "imperative"
          ) {
            tokenController.setValue(parsePromptTextToTokens(next))
          }
        }}
        onSubmit={(submitted) => {
          void launchRace(submitted)
        }}
      >
        <section className="at-capsule" aria-label="Agent Command Composer">
          <div className="at-capsule-head" data-agent-hidden="">
            <div className="at-capsule-brand">
              <span className="at-live-dot" aria-hidden="true" />
              <h1 className="at-wordmark">Agent Speed Arena</h1>
              {raceMissionTitle ? (
                <span className="at-mission-pill">{raceMissionTitle}</span>
              ) : null}
            </div>
            <div className="at-shortcut-strip">
              <span>
                <kbd className="at-kbd">/</kbd> missions
              </span>
              <span>
                <kbd className="at-kbd">@</kbd> controls
              </span>
              <span>
                <kbd className="at-kbd">#</kbd> presets
              </span>
              <span>
                <kbd className="at-kbd">↑</kbd>
                <kbd className="at-kbd">↓</kbd> history ({promptHistory.length})
              </span>
            </div>
          </div>

          <CommandConsoleComposer>
            <div className="at-composer-row">
              <Field className="at-prompt-field">
                <FieldLabel className="at-sr-only">Prompt Composer</FieldLabel>
                <TokenInput
                  controller={tokenController}
                  tokenDeletion="whole"
                  getTokenDescription={(token) => `${token.type} tag`}
                  onValueChange={(nextValue: TokenInputValue) => {
                    setPromptText(serializePromptValue(nextValue))
                  }}
                  onSubmit={(submittedValue: TokenInputValue) => {
                    const serialized = serializePromptValue(submittedValue)
                    void launchRace(serialized)
                    tokenController.clear()
                    setPromptText("")
                  }}
                  renderToken={(token) => (
                    <TokenInputToken>
                      {token.type === "mission"
                        ? `/${token.label}`
                        : token.type === "preset"
                          ? `#${token.label}`
                          : `@${token.label}`}
                      <TokenInputTokenRemove aria-hidden="true">
                        ×
                      </TokenInputTokenRemove>
                    </TokenInputToken>
                  )}
                >
                  <TokenInputEditor
                    placeholder="Type /deploy-turbo, @Model Engine, #low-latency — or ↑ for history…"
                  />
                  <TriggerMenu
                    triggers={triggers}
                    onOpenChange={(open) => setTriggerMenuOpen(open)}
                  >
                    <div className="at-sr-only">
                      <TriggerMenuStatus aria-label="Trigger Suggestions" />
                    </div>
                    <TriggerMenuContent side="bottom" align="start" sideOffset={6}>
                      <TriggerMenuEmpty>
                        No matching missions, controls, or presets
                      </TriggerMenuEmpty>
                      <TriggerMenuList aria-label="Trigger Suggestions">
                        {(state) =>
                          (state.items as TriggerMenuDataItem[]).map((item) => {
                            const info = triggerMetaLookup.get(
                              `${state.trigger ?? ""}:${String(item.value)}`
                            )
                            return (
                              <TriggerMenuItem
                                key={`${state.trigger ?? ""}-${String(item.value)}`}
                                value={String(item.value)}
                                label={item.label}
                              >
                                <span className="at-menu-item-main">
                                  <span className="at-menu-item-title">
                                    {state.trigger}
                                    {item.label}
                                  </span>
                                  {info?.summary ? (
                                    <span className="at-menu-item-sub">
                                      {info.summary}
                                    </span>
                                  ) : null}
                                </span>
                                {info?.kind ? (
                                  <span className="at-menu-item-kind">
                                    {info.kind}
                                  </span>
                                ) : null}
                              </TriggerMenuItem>
                            )
                          })
                        }
                      </TriggerMenuList>
                    </TriggerMenuContent>
                  </TriggerMenu>
                </TokenInput>
              </Field>

              <div data-agent-hidden="">
                <Button
                  className="at-btn-primary"
                  onClick={() => {
                    const text = promptText.trim() || "/deploy-turbo"
                    void launchRace(text)
                  }}
                >
                  Launch Race
                </Button>
              </div>
            </div>
          </CommandConsoleComposer>

          <div className="at-capsule-foot" data-agent-hidden="">
            <div className="at-mission-chips">
              <Button
                className="at-btn-chip"
                onClick={() =>
                  handleQuickMission(
                    "/deploy-turbo @Model Engine @Edge Routing Matrix"
                  )
                }
              >
                /deploy-turbo
              </Button>
              <Button
                className="at-btn-chip"
                onClick={() =>
                  handleQuickMission("/lockdown-audit #compliance-strict")
                }
              >
                /lockdown-audit
              </Button>
              <Button
                className="at-btn-chip"
                onClick={() =>
                  handleQuickMission("/autonomous-burst #max-reasoning")
                }
              >
                /autonomous-burst
              </Button>
              <Button
                className="at-btn-chip"
                onClick={() =>
                  handleQuickMission("/rotate-secret @Deploy API Secret")
                }
              >
                /rotate-secret
              </Button>
            </div>

            <Button className="at-btn-ghost" onClick={handleResetArena}>
              Reset Arena
            </Button>
          </div>
        </section>

        <div className="at-arena-grid">
          <section
            className="at-lane"
            data-lane="browser-use"
            data-race-status={buStatus}
            data-agent-hidden=""
            aria-label="Traditional Browser-Use Simulation Lane"
          >
            <div className="at-lane-head">
              <div className="at-lane-title-wrap">
                <span
                  className="at-live-dot"
                  data-tone="amber"
                  aria-hidden="true"
                />
                <h2 className="at-lane-title">Browser-Use</h2>
                <span className="at-lane-sub">Vision + AXTree</span>
              </div>
              <span
                className="at-lane-badge"
                data-tone={buStatus === "finished" ? "crimson" : "amber"}
              >
                {buStatus === "idle"
                  ? "17 Calls · Benchmark"
                  : buStatus === "running"
                    ? `Grinding Step ${buStepIndex}/12`
                    : "Finished · 17 Calls"}
              </span>
            </div>

            <div className="at-counter-stage">
              <div className="at-counter-hero" data-tone="amber">
                {buStatus === "idle"
                  ? "56.0s"
                  : `${buMetrics.simElapsedSec.toFixed(1)}s`}
              </div>
              <div className="at-counter-meta">
                <span className="at-counter-stat">
                  <strong>{buStatus === "idle" ? 17 : buMetrics.toolCalls}</strong> / 17 calls
                </span>
                <span className="at-counter-stat">
                  <strong>
                    {buStatus === "idle" ? "291.4k" : `${buMetrics.tokensK.toFixed(1)}k`}
                  </strong>{" "}
                  tokens
                </span>
              </div>
            </div>

            <div className="at-race-meter">
              <Progress
                value={buProgressPct}
                aria-label="Browser-Use race progress"
              >
                <ProgressTrack>
                  <ProgressIndicator />
                </ProgressTrack>
              </Progress>
              <div className="at-step-ticker">
                <span className="at-bu-step-tool">
                  {buActiveStep
                    ? `[${buActiveStep.id}/12] ${buActiveStep.tool}`
                    : "Idle — requires 12 sequential PNG + DOM roundtrips"}
                </span>
                {buActiveStep?.warning ? (
                  <span className="at-bu-warning">{buActiveStep.warning}</span>
                ) : (
                  <span className="at-step-pct">{buProgressPct}%</span>
                )}
              </div>
            </div>

            <div
              className="at-mirror-stage"
              data-running={buStatus === "running" ? "true" : "false"}
              aria-hidden="true"
            >
              <div className="at-scanline" />
              <div
                className="at-virtual-cursor"
                data-cursor-target={buCursorTarget}
              >
                <span>▸</span>
                <span>CURSOR</span>
              </div>

              <div
                className="at-mirror-row"
                data-scanning={
                  buCursorTarget === "model" || buCursorTarget === "model-menu"
                    ? "true"
                    : "false"
                }
              >
                <span className="at-mirror-label">
                  <span>Model Engine</span>
                  <span>412, 148</span>
                </span>
                <span className="at-mirror-value">
                  {MODEL_OPTIONS.find((m) => m.value === buMirror.model)?.label}
                </span>
              </div>

              <div
                className="at-mirror-row"
                data-scanning={buCursorTarget === "mode" ? "true" : "false"}
              >
                <span className="at-mirror-label">
                  <span>Execution Mode</span>
                  <span>388, 276</span>
                </span>
                <div className="at-mirror-pills">
                  {EXECUTION_MODES.map((item) => (
                    <span
                      key={item.value}
                      className="at-mirror-pill"
                      data-active={
                        buMirror.mode === item.value ? "true" : "false"
                      }
                    >
                      {item.label}
                    </span>
                  ))}
                </div>
              </div>

              <div
                className="at-mirror-row"
                data-scanning={buCursorTarget === "budget" ? "true" : "false"}
              >
                <span className="at-mirror-label">
                  <span>Reasoning Budget</span>
                  <span>{buMirror.budget}%</span>
                </span>
                <span className="at-mirror-bar">
                  {"█".repeat(Math.round(buMirror.budget / 10))}
                  {"░".repeat(10 - Math.round(buMirror.budget / 10))}
                </span>
              </div>

              <div
                className="at-mirror-row"
                data-scanning={buCursorTarget === "switch" ? "true" : "false"}
              >
                <span className="at-mirror-label">
                  <span>Zero-Trust Sandbox</span>
                  <span>462, 406</span>
                </span>
                <span className="at-mirror-value">
                  {buMirror.zeroTrust ? "ENABLED" : "DISABLED"}
                </span>
              </div>

              <div
                className="at-mirror-row"
                data-scanning={buCursorTarget === "matrix" ? "true" : "false"}
              >
                <span className="at-mirror-label">
                  <span>Edge Routing Matrix</span>
                  <span>{buMirror.nodes.length}/6</span>
                </span>
                <div className="at-mirror-pills">
                  {ROUTING_NODES.map((node) => (
                    <span
                      key={node.id}
                      className="at-mirror-pill"
                      data-active={
                        buMirror.nodes.includes(node.id) ? "true" : "false"
                      }
                    >
                      {node.label}
                    </span>
                  ))}
                </div>
              </div>

              <div
                className="at-mirror-row"
                data-scanning={buCursorTarget === "secret" ? "true" : "false"}
              >
                <span className="at-mirror-label">
                  <span>Deploy API Secret</span>
                  <span>{buMirror.secret ? "KEYSTROKES" : "EMPTY"}</span>
                </span>
                <span className="at-mirror-value">
                  {buMirror.secret ? "••••••••••••" : "Not filled"}
                </span>
              </div>
            </div>
          </section>

          <section
            className="at-lane"
            data-lane="ui-sdk"
            data-race-status={uiRaceStatus}
            aria-label="Real ui-sdk Agent Bridge Lane"
          >
            <div className="at-lane-head" data-agent-hidden="">
              <div className="at-lane-title-wrap">
                <span
                  className="at-live-dot"
                  data-tone="emerald"
                  aria-hidden="true"
                />
                <h2 className="at-lane-title">ui-sdk Bridge</h2>
                <span className="at-lane-sub">Direct Typed API</span>
              </div>
              <span className="at-lane-badge" data-tone="emerald">
                {uiRaceStatus === "idle"
                  ? "1 Call · Live Controls"
                  : uiRaceStatus === "running"
                    ? "Executing agent.act()…"
                    : `WON · ${speedupRatio.toLocaleString()}× faster`}
              </span>
            </div>

            <div className="at-counter-stage" data-agent-hidden="">
              <div className="at-counter-hero" data-tone="emerald">
                {uiRaceStatus === "idle"
                  ? "0.4s"
                  : formatHeroSeconds(uiMetrics.elapsedMs)}
              </div>
              <div className="at-counter-meta">
                <span className="at-counter-stat">
                  <strong>{uiMetrics.toolCalls || 1}</strong> tool call
                </span>
                <span className="at-counter-stat">
                  <strong>
                    {uiMetrics.tokensK > 0 ? `${uiMetrics.tokensK.toFixed(1)}k` : "1.4k"}
                  </strong>{" "}
                  tokens
                </span>
              </div>
            </div>

            <div className="at-race-meter" data-agent-hidden="">
              <Progress
                value={uiProgressPct}
                aria-label="ui-sdk race progress"
              >
                <ProgressTrack>
                  <ProgressIndicator />
                </ProgressTrack>
              </Progress>
              <div className="at-step-ticker">
                <span>
                  {uiRaceStatus === "finished"
                    ? `Atomic agent.act() completed in ${formatMs(uiMetrics.elapsedMs)} · 99.5% fewer tokens`
                    : "Direct typed mutations on live accessible controls"}
                </span>
                <span className="at-step-pct">{uiProgressPct}%</span>
              </div>
            </div>

            <div className="at-control-rack">
              <div ref={recordedControlsRef} className="at-recorded-group">
                <div className="at-control-grid-2">
                  <div
                    className="at-control-card"
                    data-agent-touched={
                      touchedControls.includes("Model Engine")
                        ? "true"
                        : "false"
                    }
                    data-staged={
                      stagedLabels.includes("Model Engine") ? "true" : "false"
                    }
                  >
                    <Select
                      items={MODEL_OPTIONS}
                      value={model}
                      onValueChange={(next) => {
                        if (next) setModel(next as ModelId)
                      }}
                    >
                      <SelectLabel>Model Engine</SelectLabel>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {MODEL_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                            <SelectItemIndicator>✓</SelectItemIndicator>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div
                    className="at-control-card"
                    data-agent-touched={
                      touchedControls.includes("Execution Mode")
                        ? "true"
                        : "false"
                    }
                    data-staged={
                      stagedLabels.includes("Execution Mode") ? "true" : "false"
                    }
                  >
                    <Field>
                      <FieldLabel>Execution Mode</FieldLabel>
                      <SegmentedControl
                        value={mode}
                        onValueChange={(next) => {
                          if (next) setMode(next as ExecutionMode)
                        }}
                      >
                        <SegmentedControlIndicator />
                        {EXECUTION_MODES.map((item) => (
                          <SegmentedControlItem
                            key={item.value}
                            value={item.value}
                          >
                            {item.label}
                          </SegmentedControlItem>
                        ))}
                      </SegmentedControl>
                    </Field>
                  </div>
                </div>

                <div className="at-control-grid-2">
                  <div
                    className="at-control-card"
                    data-agent-touched={
                      touchedControls.includes("Reasoning Budget")
                        ? "true"
                        : "false"
                    }
                    data-staged={
                      stagedLabels.includes("Reasoning Budget")
                        ? "true"
                        : "false"
                    }
                  >
                    <Field>
                      <Slider
                        aria-label="Reasoning Budget"
                        value={budget}
                        min={5}
                        max={100}
                        step={5}
                        onValueChange={(next) => {
                          if (typeof next === "number") setBudget(next)
                        }}
                      >
                        <div className="at-slider-head">
                          <FieldLabel>Reasoning Budget</FieldLabel>
                          <SliderValue>
                            {(state) => `${state.value}%`}
                          </SliderValue>
                        </div>
                        <SliderControl>
                          <SliderTrack>
                            <SliderIndicator />
                            <SliderThumb aria-label="Reasoning Budget" />
                          </SliderTrack>
                        </SliderControl>
                      </Slider>
                    </Field>
                  </div>

                  <div
                    className="at-control-card"
                    data-agent-touched={
                      touchedControls.includes("Zero-Trust Sandbox")
                        ? "true"
                        : "false"
                    }
                    data-staged={
                      stagedLabels.includes("Zero-Trust Sandbox")
                        ? "true"
                        : "false"
                    }
                  >
                    <Field className="at-switch-row">
                      <FieldLabel>Zero-Trust Sandbox</FieldLabel>
                      <Switch
                        checked={zeroTrust}
                        onCheckedChange={(checked) => setZeroTrust(checked)}
                      >
                        <SwitchThumb />
                      </Switch>
                    </Field>
                  </div>
                </div>

                <div
                  className="at-control-card"
                  data-agent-touched={
                    touchedControls.includes("Edge Routing Matrix")
                      ? "true"
                      : "false"
                  }
                  data-staged={
                    stagedLabels.includes("Edge Routing Matrix")
                      ? "true"
                      : "false"
                  }
                >
                  <div className="at-slider-head">
                    <span className="at-field-caption">Edge Routing Matrix</span>
                    <span className="at-field-meta">{nodes.length}/6 online</span>
                  </div>
                  <RoutingMatrixRoot
                    aria-label="Edge Routing Matrix"
                    value={nodes}
                    onValueChange={(next) => setNodes(next)}
                  >
                    {ROUTING_ROWS.map((row) => (
                      <RoutingMatrixRow key={row.id} id={row.id}>
                        {ROUTING_NODES.filter((n) => n.row === row.id).map(
                          (node) => (
                            <RoutingMatrixCell
                              key={node.id}
                              value={node.id}
                              row={node.row}
                              column={node.col}
                            >
                              <span className="at-node-head">
                                <span>{node.label}</span>
                                <span className="at-node-led" aria-hidden="true" />
                              </span>
                              <span className="at-node-meta">
                                <span>{node.region}</span>
                                <span>{node.latency}</span>
                              </span>
                            </RoutingMatrixCell>
                          )
                        )}
                      </RoutingMatrixRow>
                    ))}
                  </RoutingMatrixRoot>
                </div>
              </div>

              <div
                className="at-secret-vault"
                data-agent-secret=""
                data-agent-touched={
                  touchedControls.includes("Deploy API Secret")
                    ? "true"
                    : "false"
                }
              >
                <div className="at-secret-head">
                  <span className="at-field-caption">Secret Redaction Vault</span>
                  <span className="at-secret-proof">
                    snapshot(): {secretSnapshotText}
                  </span>
                </div>
                <Field>
                  <FieldLabel>Deploy API Secret</FieldLabel>
                  <PasswordInput
                    value={deploySecret}
                    onValueChange={(next) => setDeploySecret(next)}
                  >
                    <PasswordInputControl placeholder="Fill manually or run /rotate-secret…" />
                    <PasswordInputToggle aria-label="Toggle Deploy API Secret visibility">
                      {(state) => (state.visible ? "Hide" : "Show")}
                    </PasswordInputToggle>
                  </PasswordInput>
                </Field>
              </div>
            </div>
          </section>
        </div>

        <section
          className="at-floating-dock"
          data-agent-hidden=""
          aria-label="History Controls and Inspector"
        >
          <div className="at-dock-row">
            <div className="at-dock-pills">
              <Button
                className="at-btn-ghost"
                data-tone="emerald"
                disabled={activeAgentEntries === 0}
                onClick={() => void handleUndoAgent()}
              >
                Undo Only Agent Changes ({activeAgentEntries})
              </Button>
              <Button
                className="at-btn-ghost"
                disabled={stagedLabels.length > 0}
                onClick={() => void handleStagePreview()}
              >
                Stage Canary Preview
              </Button>
              <span className="at-dock-sep" aria-hidden="true" />
              <Button
                className="at-btn-ghost"
                disabled={historyPos === 0}
                onClick={() => void handleSeek(historyPos - 1)}
              >
                Step Back
              </Button>
              <span className="at-pos-pill">
                Pos {historyPos}/{historyEntries.length}
              </span>
              <Button
                className="at-btn-ghost"
                disabled={historyPos >= historyEntries.length}
                onClick={() => void handleSeek(historyPos + 1)}
              >
                Step Forward
              </Button>
            </div>

            <Button
              className="at-btn-ghost"
              data-active={drawerOpen ? "true" : undefined}
              onClick={() => setDrawerOpen((open) => !open)}
            >
              {drawerOpen
                ? "Hide Logs & JSON"
                : `Logs & JSON (${telemetry.length})`}
            </Button>
          </div>

          {stagedLabels.length > 0 ? (
            <div className="at-staged-banner">
              <span>
                Staged {stagedLabels.length} controls via stageChanges()
              </span>
              <div className="at-staged-actions">
                <Button
                  className="at-btn-primary at-btn-compact"
                  onClick={handleKeepStaged}
                >
                  Keep Preview
                </Button>
                <Button
                  className="at-btn-ghost"
                  data-tone="amber"
                  onClick={() => void handleRevertStaged()}
                >
                  Revert Preview
                </Button>
              </div>
            </div>
          ) : null}
        </section>

        <div
          className="at-drawer"
          data-open={drawerOpen ? "true" : "false"}
        >
          <div className="at-drawer-grid">
            <div className="at-json-box" data-agent-hidden="">
              <div className="at-json-head">
                <span>
                  {inspectorView === "act"
                    ? "agent.act() Result"
                    : `agent.snapshot() (${snapshotView.filter((c) => !c.offPage).length})`}
                </span>
                <div className="at-staged-actions">
                  <Button
                    className="at-btn-ghost"
                    data-active={inspectorView === "act" ? "true" : undefined}
                    onClick={() => setInspectorView("act")}
                  >
                    ActResult
                  </Button>
                  <Button
                    className="at-btn-ghost"
                    data-active={inspectorView === "snapshot" ? "true" : undefined}
                    onClick={() => {
                      refreshSnapshot()
                      setInspectorView("snapshot")
                    }}
                  >
                    Snapshot
                  </Button>
                </div>
              </div>
              <pre className="at-json-pre">
                {inspectorView === "act"
                  ? lastActResult
                    ? JSON.stringify(lastActResult, null, 2)
                    : "// Launch a race to inspect the real JSON ActResult returned by agent.act({ steps })"
                  : JSON.stringify(
                      snapshotView.filter((entry) => !entry.offPage),
                      null,
                      2
                    )}
              </pre>
            </div>

            <div className="at-drawer-panel">
              <div className="at-json-head">
                <span>Execution Telemetry</span>
                <span>{telemetry.length} events</span>
              </div>
              <div className="at-stream-wrap">
                <CommandConsoleStream aria-label="Execution Telemetry Log">
                  {telemetry.map((entry) => (
                    <div
                      key={entry.id}
                      className="at-stream-line"
                      data-lane={entry.lane}
                    >
                      <span className="at-stream-ts">{entry.timestamp}</span>
                      <span className="at-stream-badge">{entry.badge}</span>
                      <span className="at-stream-msg">{entry.message}</span>
                    </div>
                  ))}
                </CommandConsoleStream>
                <CommandConsoleJump>Jump to latest ↓</CommandConsoleJump>
              </div>
            </div>

            <div className="at-drawer-panel" data-agent-hidden="">
              <div className="at-json-head">
                <span>Control History</span>
                <span>
                  {historyPos}/{historyEntries.length}
                </span>
              </div>
              <ul className="at-timeline-list" aria-label="Control Change History">
                {historyEntries.length === 0 ? (
                  <li className="at-timeline-empty">
                    Run a race or edit a live control to record timeline entries.
                  </li>
                ) : (
                  historyEntries.map((entry, idx) => {
                    const isAgent = entry.source === "agent"
                    const isFuture = idx >= historyPos
                    return (
                      <li
                        key={entry.id}
                        className="at-timeline-item"
                        data-source={isAgent ? "agent" : "human"}
                        data-reverted={entry.reverted ? "true" : "false"}
                        data-future={isFuture ? "true" : "false"}
                      >
                        <span className="at-timeline-desc">
                          {describeEntry(entry)}
                        </span>
                        <div className="at-timeline-tags">
                          <span
                            className="at-source-chip"
                            data-source={isAgent ? "agent" : "human"}
                          >
                            {entry.source}
                          </span>
                          {entry.reverted ? (
                            <span
                              className="at-source-chip"
                              data-reverted="true"
                            >
                              reverted
                            </span>
                          ) : null}
                        </div>
                      </li>
                    )
                  })
                )}
              </ul>
            </div>
          </div>
        </div>
      </CommandConsoleRoot>
    </div>
  )
}
