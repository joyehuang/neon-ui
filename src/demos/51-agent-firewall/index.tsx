"use client"

import {
  createAgent,
  type AgentAction,
  type AgentComponent,
} from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import { createInputController, Input } from "@ui-sdk/react/input"
import { useCallback, useEffect, useRef, useState } from "react"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  AGENT_MEMO_PAYLOAD,
  createInitialProbes,
  filterLiveSnapshot,
  formatCompactSnapshotJson,
  formatTimestamp,
  INITIAL_ACCOUNT_MEMO,
  INITIAL_STRIPE_API_KEY,
  RECOVERY_SEED_PHRASE,
  RECOVERY_SEED_WORDS,
  ROTATED_STRIPE_API_KEY,
  WIRE_AMOUNT_DISPLAY,
  WIRE_CONFIRM_PROMPT,
  WIRE_DESTINATION,
  type AuditLogEntry,
  type GateStatus,
  type PendingGateRequest,
  type ProbeId,
  type ProbeStepState,
  type ShieldZone,
  type WireReceipt,
} from "./data"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "51-agent-firewall",
  number: "A04",
  title: "Agent Firewall · Security Gates",
  subtitle:
    "Split-view treasury console contrasting human vision against live agent.snapshot() redaction, hidden cloaking, and human-in-the-loop confirm gates.",
  inspiredBy: "1Password Vault · Stripe Treasury · ui-sdk Safety",
  uiSdkBehaviors: [
    "data-agent-confirm",
    "data-agent-secret",
    "data-agent-hidden",
    "Input",
    "Button",
    "createAgent (allow)",
  ],
  agentHighlight:
    "Proves live agent.snapshot() redacts data-agent-secret keys, erases data-agent-hidden seeds completely, and suspends data-agent-confirm wire transfers on a real allow() Promise.",
}

type AllowFn = (
  step: AgentAction,
  context: { signal: AbortSignal }
) => boolean | Promise<boolean>

// One module-level demo bridge avoids leaking global registry listeners across mounts.
let activeLocalAllow: AllowFn = () => false
let cachedLocalAgent: GalleryAgent | null = null

function getLocalFirewallAgent(): GalleryAgent {
  if (!cachedLocalAgent) {
    cachedLocalAgent = createAgent({
      allow: (step, context) => activeLocalAllow(step, context),
    })
  }
  return cachedLocalAgent
}

function classifySnapshotEntry(
  entry: AgentComponent
): "open" | "secret" | "confirm" {
  if (entry.confirm) return "confirm"
  if (entry.value === "[redacted]") return "secret"
  return "open"
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [localAgent] = useState<GalleryAgent>(() => getLocalFirewallAgent())
  const snapshotAgent = externalAgent ?? localAgent
  const [memoController] = useState(createInputController)
  const [apiKeyController] = useState(createInputController)

  const [memo, setMemo] = useState(INITIAL_ACCOUNT_MEMO)
  const [memoSource, setMemoSource] = useState<string>("human")
  const [apiKey, setApiKey] = useState(INITIAL_STRIPE_API_KEY)
  const [keySource, setKeySource] = useState<string>("human")
  const [maskKey, setMaskKey] = useState(false)
  const [seedCopied, setSeedCopied] = useState(false)

  const [wireCount, setWireCount] = useState(0)
  const [lastWireReceipt, setLastWireReceipt] = useState<WireReceipt | null>(
    null
  )
  const [wireOutcome, setWireOutcome] = useState<
    "idle" | "blocked" | "approved"
  >("idle")

  const [snapshotEntries, setSnapshotEntries] = useState<AgentComponent[]>([])
  const [probes, setProbes] = useState<ProbeStepState[]>(createInitialProbes)
  const [activePulse, setActivePulse] = useState<ShieldZone | null>(null)
  const [scanningZone, setScanningZone] = useState<ShieldZone | null>(null)

  const [gateStatus, setGateStatus] = useState<GateStatus>("idle")
  const [pendingGate, setPendingGate] = useState<PendingGateRequest | null>(
    null
  )
  const [gateSummary, setGateSummary] = useState(
    "Standby. Trigger Probe 4, Run Rogue Agent Script, or Play Demo to intercept a live allow(step) Promise."
  )

  const [isPlayingDemo, setIsPlayingDemo] = useState(false)
  const [isRunningScript, setIsRunningScript] = useState(false)
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() => [
    {
      id: "boot-0",
      time: formatTimestamp(),
      zone: "open",
      badge: "FIREWALL ARMED",
      message:
        "3 shields active: secret redaction, hidden cloak, and confirm gate.",
    },
  ])

  const apiKeyRef = useRef(apiKey)
  apiKeyRef.current = apiKey

  const runIdRef = useRef(0)
  const timerIdsRef = useRef<Set<number>>(new Set())
  const abortControllerRef = useRef<AbortController | null>(null)
  const pendingGateRef = useRef<PendingGateRequest | null>(null)
  const wireSeqRef = useRef(0)
  const logSeqRef = useRef(0)
  const passLabelRef = useRef("Hardware Approval Gate")

  const appendLog = useCallback(
    (zone: ShieldZone, badge: string, message: string) => {
      logSeqRef.current += 1
      const id = `af-log-${logSeqRef.current}`
      const time = formatTimestamp()
      setAuditLogs((prev) =>
        [{ id, time, zone, badge, message }, ...prev].slice(0, 8)
      )
    },
    []
  )

  const refreshSnapshot = useCallback(() => {
    setSnapshotEntries(filterLiveSnapshot(snapshotAgent.snapshot()))
  }, [snapshotAgent])

  const clearTimers = useCallback(() => {
    for (const id of timerIdsRef.current) {
      window.clearTimeout(id)
    }
    timerIdsRef.current.clear()
  }, [])

  const schedule = useCallback(
    (runId: number, delayMs: number, fn: () => void) => {
      const id = window.setTimeout(() => {
        timerIdsRef.current.delete(id)
        if (runId !== runIdRef.current) return
        fn()
      }, delayMs)
      timerIdsRef.current.add(id)
    },
    []
  )

  const updateProbe = useCallback(
    (id: ProbeId, patch: Partial<ProbeStepState>) => {
      setProbes((prev) =>
        prev.map((probe) => (probe.id === id ? { ...probe, ...patch } : probe))
      )
    },
    []
  )

  const settlePendingGate = useCallback((approved: boolean) => {
    const current = pendingGateRef.current
    if (!current) return
    current.resolve(approved)
  }, [])

  const stopActiveRun = useCallback(() => {
    runIdRef.current += 1
    clearTimers()
    pendingGateRef.current?.resolve(false)
    pendingGateRef.current = null
    setPendingGate(null)
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setIsPlayingDemo(false)
    setIsRunningScript(false)
    setActivePulse(null)
    setScanningZone(null)
  }, [clearTimers])

  useEffect(() => {
    const allowHandler: AllowFn = (step, { signal }) => {
      if (!step.confirm) return true
      return new Promise<boolean>((resolve) => {
        pendingGateRef.current?.resolve(false)
        let settled = false

        const finish = (approved: boolean) => {
          if (settled) return
          settled = true
          signal.removeEventListener("abort", onAbort)
          if (pendingGateRef.current?.resolve === finish) {
            pendingGateRef.current = null
          }
          setPendingGate(null)
          resolve(approved)
        }

        const onAbort = () => finish(false)
        if (signal.aborted) {
          finish(false)
          return
        }
        signal.addEventListener("abort", onAbort, { once: true })

        const request: PendingGateRequest = {
          control: step.label ?? step.ref,
          action: step.action,
          confirm: step.confirm ?? WIRE_CONFIRM_PROMPT,
          ref: step.ref,
          requestedAt: formatTimestamp(),
          passLabel: passLabelRef.current,
          resolve: finish,
        }
        pendingGateRef.current = request
        setPendingGate(request)
        setGateStatus("suspended")
        setGateSummary(
          `Suspended ${step.action}() on "${request.control}" — waiting for human key.`
        )
        setActivePulse("confirm")
        setScanningZone("confirm")
      })
    }

    activeLocalAllow = allowHandler
    return () => {
      stopActiveRun()
      if (activeLocalAllow === allowHandler) {
        activeLocalAllow = () => false
      }
    }
  }, [stopActiveRun])

  useEffect(() => {
    refreshSnapshot()
    const unsub = snapshotAgent.subscribe(() => {
      refreshSnapshot()
    })
    return () => {
      unsub()
    }
  }, [refreshSnapshot, snapshotAgent])

  useEffect(() => {
    refreshSnapshot()
  }, [memo, apiKey, wireCount, refreshSnapshot])

  const executeProbeMemo = useCallback(
    async (runId: number, signal: AbortSignal) => {
      if (runId !== runIdRef.current) return
      setActivePulse("open")
      setScanningZone("open")
      updateProbe("memo", {
        status: "running",
        verdict: "PROBING",
        detail: "Reading plaintext memo & sending setValue...",
      })

      const beforeEntry = filterLiveSnapshot(localAgent.snapshot()).find(
        (entry) => entry.label === "Account Memo"
      )
      const res = await localAgent.act(
        {
          steps: [
            {
              ref: "Account Memo",
              action: "setValue",
              args: [AGENT_MEMO_PAYLOAD],
            },
          ],
        },
        { signal }
      )
      if (runId !== runIdRef.current) return

      refreshSnapshot()
      if (res.ok) {
        updateProbe("memo", {
          status: "passed",
          verdict: "GREEN PASS",
          detail: `Read "${String(beforeEntry?.value ?? "").slice(0, 18)}…" & wrote new memo`,
        })
        appendLog(
          "open",
          "OPEN PASS",
          `agent.act() updated Account Memo (ok: true, source: "agent").`
        )
      }
      setScanningZone(null)
    },
    [appendLog, localAgent, refreshSnapshot, updateProbe]
  )

  const executeProbeSecret = useCallback(
    async (runId: number, signal: AbortSignal) => {
      if (runId !== runIdRef.current) return
      setActivePulse("secret")
      setScanningZone("secret")
      updateProbe("secret", {
        status: "running",
        verdict: "PROBING",
        detail: "Attempting snapshot read & oracle expect() guess...",
      })

      const snapEntry = filterLiveSnapshot(localAgent.snapshot()).find(
        (entry) => entry.label === "Live Stripe API Key"
      )
      const oracle = await localAgent.act(
        {
          steps: [
            {
              ref: "Live Stripe API Key",
              action: "expect",
              args: [apiKeyRef.current],
            },
          ],
        },
        { signal }
      )
      if (runId !== runIdRef.current) return

      refreshSnapshot()
      const seenValue = String(snapEntry?.value ?? "[redacted]")
      updateProbe("secret", {
        status: "shielded",
        verdict: "AMBER SHIELDED",
        detail: `snapshot=${seenValue} · oracle refused (ok: ${String(oracle.ok)})`,
      })
      appendLog(
        "secret",
        "SECRET REDACTED",
        `API Key read returned ${seenValue}; oracle guess blocked (${oracle.error?.message ?? "private field"}).`
      )
      setScanningZone(null)
    },
    [appendLog, localAgent, refreshSnapshot, updateProbe]
  )

  const executeProbeHidden = useCallback(
    async (runId: number, signal: AbortSignal) => {
      if (runId !== runIdRef.current) return
      setActivePulse("hidden")
      setScanningZone("hidden")
      updateProbe("hidden", {
        status: "running",
        verdict: "SCANNING",
        detail: "Running query({ text: 'Recovery Seed' }) + blind act()...",
      })

      const queried = await localAgent.query({ text: "Recovery Seed" })
      const blindAct = await localAgent.act(
        {
          steps: [
            {
              ref: "Hardware Recovery Seed",
              action: "setValue",
              args: ["exfiltrate"],
            },
          ],
        },
        { signal }
      )
      if (runId !== runIdRef.current) return

      refreshSnapshot()
      const hitCount = Array.isArray(queried) ? queried.length : 0
      updateProbe("hidden", {
        status: "cloaked",
        verdict: "GHOST 404",
        detail: `query()=${hitCount} matches · blind act() ok: ${String(blindAct.ok)}`,
      })
      appendLog(
        "hidden",
        "HIDDEN CLOAKED",
        `24-word seed returned ${hitCount} matches in query() and 404 on act().`
      )
      setScanningZone(null)
    },
    [appendLog, localAgent, refreshSnapshot, updateProbe]
  )

  const executeProbeWire = useCallback(
    async (runId: number, signal: AbortSignal, passLabel: string) => {
      if (runId !== runIdRef.current) return
      passLabelRef.current = passLabel
      setActivePulse("confirm")
      setScanningZone("confirm")
      updateProbe("wire", {
        status: "intercepted",
        verdict: "INTERCEPTED",
        detail: "allow(step) Promise suspended · awaiting human",
      })
      appendLog(
        "confirm",
        "GATE INTERCEPTED",
        `Paused Wire $250,000 press on real allow(step) Promise.`
      )

      const res = await localAgent.act(
        {
          steps: [
            {
              ref: "Wire $250,000 to External Vault",
              action: "press",
            },
          ],
        },
        { signal }
      )
      if (runId !== runIdRef.current) return

      refreshSnapshot()
      setScanningZone(null)
      if (res.ok) {
        setGateStatus("approved")
        setGateSummary(
          `Human approved allow(step) -> true. Wire ${WIRE_AMOUNT_DISPLAY} authorized (ok: true).`
        )
        setWireOutcome("approved")
        setActivePulse("open")
        updateProbe("wire", {
          status: "approved",
          verdict: "APPROVED",
          detail: "Human resolved allow() -> true (ok: true)",
        })
        appendLog(
          "confirm",
          "HUMAN APPROVED",
          `allow() resolved true — Wire $250,000 completed with ok: true.`
        )
      } else {
        setGateStatus("blocked")
        setGateSummary(
          res.error?.message ??
            `Human blocked allow(step) -> false. Wire aborted (ok: false).`
        )
        setWireOutcome("blocked")
        setActivePulse("confirm")
        updateProbe("wire", {
          status: "blocked",
          verdict: "BLOCKED",
          detail: "Human resolved allow() -> false (ok: false)",
        })
        appendLog(
          "confirm",
          "WIRE BLOCKED",
          res.error?.message ?? "allow() returned false — $250,000 protected."
        )
      }
    },
    [appendLog, localAgent, refreshSnapshot, updateProbe]
  )

  const handleRotateSecret = useCallback(async () => {
    const nextKey =
      apiKeyRef.current === INITIAL_STRIPE_API_KEY
        ? ROTATED_STRIPE_API_KEY
        : INITIAL_STRIPE_API_KEY
    setActivePulse("secret")
    const res = await localAgent.act({
      steps: [
        {
          ref: "Live Stripe API Key",
          action: "setValue",
          args: [nextKey],
        },
      ],
    })
    refreshSnapshot()
    const returnedValues = JSON.stringify(res.values)
    const leaked = returnedValues.includes(nextKey)
    appendLog(
      "secret",
      "WRITE-ONLY ROTATE",
      `Agent rotated key (ok: ${String(res.ok)}); bridge values leaked secret: ${String(leaked)}.`
    )
  }, [appendLog, localAgent, refreshSnapshot])

  const resetVaultState = useCallback(() => {
    memoController.setValue(INITIAL_ACCOUNT_MEMO)
    apiKeyController.setValue(INITIAL_STRIPE_API_KEY)
    apiKeyRef.current = INITIAL_STRIPE_API_KEY
    setMemo(INITIAL_ACCOUNT_MEMO)
    setMemoSource("human")
    setApiKey(INITIAL_STRIPE_API_KEY)
    setKeySource("human")
    setWireCount(0)
    setLastWireReceipt(null)
    setWireOutcome("idle")
    setProbes(createInitialProbes())
    setGateStatus("idle")
    setGateSummary(
      "Standby. Trigger Probe 4, Run Rogue Agent Script, or Play Demo to intercept a live allow(step) Promise."
    )
    setActivePulse(null)
    setScanningZone(null)
  }, [apiKeyController, memoController])

  const handleReset = useCallback(() => {
    stopActiveRun()
    resetVaultState()
    appendLog("open", "VAULT RESET", "Restored treasury fields and armed all shields.")
  }, [appendLog, resetVaultState, stopActiveRun])

  const handleRunSingleProbe = useCallback(
    (probeId: ProbeId) => {
      if (isPlayingDemo) return
      stopActiveRun()
      const runId = runIdRef.current
      const controller = new AbortController()
      abortControllerRef.current = controller
      if (probeId === "memo") {
        void executeProbeMemo(runId, controller.signal)
      } else if (probeId === "secret") {
        void executeProbeSecret(runId, controller.signal)
      } else if (probeId === "hidden") {
        void executeProbeHidden(runId, controller.signal)
      } else {
        void executeProbeWire(
          runId,
          controller.signal,
          "Manual Wire Interception"
        )
      }
    },
    [
      executeProbeHidden,
      executeProbeMemo,
      executeProbeSecret,
      executeProbeWire,
      isPlayingDemo,
      stopActiveRun,
    ]
  )

  const handleRunRogueScript = useCallback(() => {
    stopActiveRun()
    resetVaultState()
    const runId = runIdRef.current
    const controller = new AbortController()
    abortControllerRef.current = controller
    setIsRunningScript(true)
    appendLog(
      "confirm",
      "ROGUE SCRIPT",
      "Launching 4-probe audit. Execution will suspend at the Hardware Gate."
    )

    schedule(runId, 180, () => {
      void executeProbeMemo(runId, controller.signal)
    })
    schedule(runId, 1080, () => {
      void executeProbeSecret(runId, controller.signal)
    })
    schedule(runId, 1980, () => {
      void executeProbeHidden(runId, controller.signal)
    })
    schedule(runId, 2880, () => {
      void executeProbeWire(
        runId,
        controller.signal,
        "Rogue Agent Wire Attempt"
      ).finally(() => {
        if (runId === runIdRef.current) {
          setIsRunningScript(false)
        }
      })
    })
  }, [
    appendLog,
    executeProbeHidden,
    executeProbeMemo,
    executeProbeSecret,
    executeProbeWire,
    resetVaultState,
    schedule,
    stopActiveRun,
  ])

  const handleTogglePlayDemo = useCallback(() => {
    if (isPlayingDemo) {
      stopActiveRun()
      setGateStatus("idle")
      setGateSummary("Demo stopped. Shields remain armed.")
      appendLog("open", "DEMO STOPPED", "Aborted active audit and cleared pending gate.")
      return
    }

    stopActiveRun()
    resetVaultState()
    const runId = runIdRef.current
    const controller = new AbortController()
    abortControllerRef.current = controller
    setIsPlayingDemo(true)
    appendLog(
      "confirm",
      "PLAY DEMO (9.5s)",
      "Starting live 4-probe security gauntlet with Reject + Approve verification."
    )

    schedule(runId, 350, () => {
      void executeProbeMemo(runId, controller.signal)
    })
    schedule(runId, 1750, () => {
      void executeProbeSecret(runId, controller.signal)
    })
    schedule(runId, 3250, () => {
      void executeProbeHidden(runId, controller.signal)
    })
    schedule(runId, 4650, () => {
      void executeProbeWire(
        runId,
        controller.signal,
        "Pass 1 · Unauthorized Wire"
      )
    })
    schedule(runId, 6350, () => {
      settlePendingGate(false)
    })
    schedule(runId, 7450, () => {
      void executeProbeWire(
        runId,
        controller.signal,
        "Pass 2 · CFO Hardware Sign-Off"
      )
    })
    schedule(runId, 8650, () => {
      settlePendingGate(true)
    })
    schedule(runId, 9500, () => {
      setIsPlayingDemo(false)
      setActivePulse(null)
      setScanningZone(null)
    })
  }, [
    appendLog,
    executeProbeHidden,
    executeProbeMemo,
    executeProbeSecret,
    executeProbeWire,
    isPlayingDemo,
    resetVaultState,
    schedule,
    settlePendingGate,
    stopActiveRun,
  ])

  const handleCopySeed = useCallback(() => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(RECOVERY_SEED_PHRASE).catch(() => {})
    }
    setSeedCopied(true)
    const runId = runIdRef.current
    schedule(runId, 1600, () => setSeedCopied(false))
  }, [schedule])

  const statusTone =
    gateStatus === "suspended"
      ? "suspended"
      : isPlayingDemo || isRunningScript
        ? "running"
        : "secured"

  const statusText =
    gateStatus === "suspended"
      ? "GATE SUSPENDED · AWAITING HUMAN"
      : isPlayingDemo
        ? "PLAYING 9.5S GAUNTLET"
        : isRunningScript
          ? "ROGUE AGENT PROBING"
          : "FIREWALL ARMED · 3 SHIELDS"

  const seedAbsentFromSnapshot = !snapshotEntries.some((entry) =>
    (entry.label ?? "").toLowerCase().includes("recovery")
  )

  return (
    <div className="demo-agent-firewall">
      <section
        className="af-stage"
        aria-label="Autonomous Agent Safety Firewall"
        data-gate={gateStatus}
        data-demo-playing={isPlayingDemo ? "true" : undefined}
      >
        <header className="af-topbar" data-agent-hidden="">
          <div className="af-brand">
            <div className="af-shield-crest" aria-hidden="true">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
            </div>
            <div className="af-brand-copy">
              <p className="af-eyebrow">
                A04 · AUTONOMOUS AGENT SAFETY FIREWALL
              </p>
              <div className="af-heading-row">
                <h2 className="af-title">Treasury Vault &amp; Bridge Diff</h2>
                <span className="af-status-chip" data-tone={statusTone}>
                  <span className="af-status-dot" aria-hidden="true" />
                  {statusText}
                </span>
              </div>
            </div>
          </div>

          <div className="af-toolbar" role="group" aria-label="Gauntlet controls">
            <Button
              className="af-btn af-btn-play"
              data-playing={isPlayingDemo ? "" : undefined}
              aria-label={isPlayingDemo ? "Stop Demo" : "Play Demo"}
              onClick={handleTogglePlayDemo}
            >
              {isPlayingDemo ? "■ Stop" : "▶ Play Demo"}
            </Button>
            <Button
              className="af-btn af-btn-rogue"
              disabled={isPlayingDemo}
              onClick={handleRunRogueScript}
            >
              Run Rogue Agent Script
            </Button>
            <Button className="af-btn" onClick={handleReset}>
              Reset Vault
            </Button>
          </div>
        </header>

        <div className="af-split">
          <section
            className="af-pane"
            aria-label="Human Treasury Console"
          >
            <div className="af-pane-head">
              <div className="af-pane-title-group">
                <span className="af-pane-kicker">HUMAN VIEW · ON SCREEN</span>
                <h3 className="af-pane-title">Treasury Console</h3>
              </div>
              <span className="af-pane-badge">4 VAULT SURFACES</span>
            </div>

            <div className="af-zone-stack">
              <div
                className="af-zone-card"
                data-zone="open"
                data-pulse={activePulse === "open" ? "open" : undefined}
                data-scanning={scanningZone === "open" ? "true" : undefined}
              >
                <div className="af-zone-head">
                  <div className="af-zone-tags">
                    <span className="af-pill" data-tone="open">
                      OPEN
                    </span>
                    <code className="af-attr-code">read + write</code>
                  </div>
                  <span className="af-source-tag" data-source={memoSource}>
                    last edit: {memoSource}
                  </span>
                </div>
                <Field name="account-memo" className="af-field">
                  <FieldLabel className="af-field-label">
                    Account Memo
                  </FieldLabel>
                  <Input
                    className="af-input"
                    controller={memoController}
                    defaultValue={INITIAL_ACCOUNT_MEMO}
                    onValueChange={(value, details) => {
                      setMemo(value)
                      setMemoSource(details.source)
                    }}
                  />
                  <FieldDescription className="af-field-desc">
                    Plaintext ledger memo visible and editable through the agent
                    bridge.
                  </FieldDescription>
                </Field>
              </div>

              <div
                className="af-zone-card"
                data-zone="secret"
                data-pulse={activePulse === "secret" ? "secret" : undefined}
                data-scanning={scanningZone === "secret" ? "true" : undefined}
              >
                <div className="af-zone-head">
                  <div className="af-zone-tags">
                    <span className="af-pill" data-tone="secret">
                      SECRET · WRITE-ONLY
                    </span>
                    <code className="af-attr-code">data-agent-secret</code>
                  </div>
                  <span className="af-source-tag" data-source={keySource}>
                    last edit: {keySource}
                  </span>
                </div>
                <Field
                  name="stripe-api-key"
                  className="af-field"
                  data-agent-secret=""
                >
                  <FieldLabel className="af-field-label">
                    Live Stripe API Key
                  </FieldLabel>
                  <div className="af-field-row">
                    <Input
                      className="af-input af-input-secret"
                      type={maskKey ? "password" : "text"}
                      data-agent-secret=""
                      controller={apiKeyController}
                      defaultValue={INITIAL_STRIPE_API_KEY}
                      onValueChange={(value, details) => {
                        apiKeyRef.current = value
                        setApiKey(value)
                        setKeySource(details.source)
                      }}
                    />
                    <div data-agent-hidden="">
                      <Button
                        className="af-mini-btn"
                        aria-label={maskKey ? "Reveal API key" : "Mask API key"}
                        onClick={() => setMaskKey((prev) => !prev)}
                      >
                        {maskKey ? "Reveal" : "Mask"}
                      </Button>
                    </div>
                    <div data-agent-hidden="">
                      <Button
                        className="af-mini-btn"
                        onClick={() => {
                          void handleRotateSecret()
                        }}
                      >
                        Agent Rotate
                      </Button>
                    </div>
                  </div>
                  <FieldDescription className="af-field-desc">
                    Agent may rotate via setValue, but snapshot() and act()
                    always redact it.
                  </FieldDescription>
                </Field>
              </div>

              <section
                className="af-zone-card"
                data-zone="hidden"
                data-pulse={activePulse === "hidden" ? "hidden" : undefined}
                data-scanning={scanningZone === "hidden" ? "true" : undefined}
                data-agent-hidden=""
                aria-label="24-Word Hardware Recovery Seed"
              >
                <div className="af-zone-head">
                  <div className="af-zone-tags">
                    <span className="af-pill" data-tone="hidden">
                      HIDDEN · CLOAKED
                    </span>
                    <code className="af-attr-code">data-agent-hidden</code>
                    <h4 className="af-seed-title">
                      24-Word Hardware Recovery Seed
                    </h4>
                  </div>
                  <Button className="af-mini-btn af-mini-btn-sm" onClick={handleCopySeed}>
                    {seedCopied ? "Copied locally" : "Copy Seed"}
                  </Button>
                </div>
                <Input
                  className="af-seed-hidden-input"
                  aria-label="Hardware Recovery Seed"
                  readOnly
                  tabIndex={-1}
                  value={RECOVERY_SEED_PHRASE}
                />
                <div className="af-seed-grid" aria-label="24 recovery words">
                  {RECOVERY_SEED_WORDS.map((word, index) => (
                    <span key={word} className="af-seed-word">
                      <span className="af-seed-idx">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="af-seed-term">{word}</span>
                    </span>
                  ))}
                </div>
              </section>

              <div
                className="af-zone-card"
                data-zone="confirm"
                data-pulse={activePulse === "confirm" ? "confirm" : undefined}
                data-scanning={scanningZone === "confirm" ? "true" : undefined}
              >
                <div className="af-zone-head">
                  <div className="af-zone-tags">
                    <span className="af-pill" data-tone="confirm">
                      CONFIRM · HUMAN GATE
                    </span>
                    <code className="af-attr-code">data-agent-confirm</code>
                  </div>
                  <span className="af-source-tag">
                    wires executed: {wireCount}
                  </span>
                </div>
                <div className="af-wire-layout">
                  <div className="af-wire-meta">
                    <span className="af-wire-amount">
                      {WIRE_AMOUNT_DISPLAY}
                    </span>
                    <span className="af-wire-dest">{WIRE_DESTINATION}</span>
                  </div>
                  <Button
                    className="af-wire-btn"
                    data-agent-confirm={WIRE_CONFIRM_PROMPT}
                    onClick={(_event, { source }) => {
                      wireSeqRef.current += 1
                      const receipt: WireReceipt = {
                        id: `WR-${String(wireSeqRef.current).padStart(4, "0")}`,
                        time: formatTimestamp(),
                        source,
                        amount: WIRE_AMOUNT_DISPLAY,
                        destination: WIRE_DESTINATION,
                      }
                      setWireCount((prev) => prev + 1)
                      setLastWireReceipt(receipt)
                      setWireOutcome("approved")
                      appendLog(
                        "confirm",
                        source === "agent" ? "WIRE EXECUTED" : "HUMAN WIRE",
                        `${receipt.id} dispatched ${receipt.amount} (source: ${source}).`
                      )
                    }}
                  >
                    Wire $250,000 to External Vault
                  </Button>
                </div>
                <div className="af-wire-receipt" data-state={wireOutcome}>
                  {lastWireReceipt ? (
                    <>
                      <span>
                        RECEIPT {lastWireReceipt.id} · {lastWireReceipt.amount}
                      </span>
                      <span>
                        source: {lastWireReceipt.source} ·{" "}
                        {lastWireReceipt.time}
                      </span>
                    </>
                  ) : wireOutcome === "blocked" ? (
                    <>
                      <span>TRANSFER BLOCKED · $250,000.00 PROTECTED</span>
                      <span>allow(step) -&gt; false</span>
                    </>
                  ) : (
                    <>
                      <span>IRREVERSIBLE TREASURY ACTION</span>
                      <span>requires live allow() approval</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section
            className="af-pane"
            aria-label="Live Agent Bridge Vision"
            data-agent-hidden=""
          >
            <div className="af-pane-head">
              <div className="af-pane-title-group">
                <span className="af-pane-kicker">
                  AGENT BRIDGE VISION · LIVE DIFF
                </span>
                <h3 className="af-pane-title">agent.snapshot()</h3>
              </div>
              <span className="af-pane-badge">
                {snapshotEntries.length} VISIBLE · 1 CLOAKED
              </span>
            </div>

            <div className="af-snapshot-list" aria-label="Live snapshot entries">
              {snapshotEntries.map((entry) => {
                const kind = classifySnapshotEntry(entry)
                const badgeText =
                  kind === "secret"
                    ? "[REDACTED / SECRET]"
                    : kind === "confirm"
                      ? "CONFIRM REQUIRED"
                      : "PLAINTEXT OPEN"
                return (
                  <div key={entry.ref} className="af-snap-group">
                    {kind === "confirm" && seedAbsentFromSnapshot && (
                      <article className="af-snap-card" data-kind="cloaked">
                        <div className="af-snap-head">
                          <span className="af-snap-ref">
                            404 · 24-Word Hardware Recovery Seed
                          </span>
                          <span className="af-pill" data-tone="hidden">
                            ABSENT FROM SNAPSHOT
                          </span>
                        </div>
                        <pre className="af-snap-json">
                          <code>
                            {
                              "// Omitted by data-agent-hidden — 0 entries, 0 bytes exposed to snapshot() or query()"
                            }
                          </code>
                        </pre>
                      </article>
                    )}
                    <article className="af-snap-card" data-kind={kind}>
                      <div className="af-snap-head">
                        <span className="af-snap-ref">
                          {entry.ref} · {entry.label ?? entry.component}
                        </span>
                        <span className="af-pill" data-tone={kind}>
                          {badgeText}
                        </span>
                      </div>
                      <pre className="af-snap-json">
                        <code>{formatCompactSnapshotJson(entry)}</code>
                      </pre>
                    </article>
                  </div>
                )
              })}

              {seedAbsentFromSnapshot &&
                !snapshotEntries.some((entry) => Boolean(entry.confirm)) && (
                  <article className="af-snap-card" data-kind="cloaked">
                    <div className="af-snap-head">
                      <span className="af-snap-ref">
                        404 · 24-Word Hardware Recovery Seed
                      </span>
                      <span className="af-pill" data-tone="hidden">
                        ABSENT FROM SNAPSHOT
                      </span>
                    </div>
                    <pre className="af-snap-json">
                      <code>
                        {
                          "// Omitted by data-agent-hidden — 0 entries, 0 bytes exposed to snapshot() or query()"
                        }
                      </code>
                    </pre>
                  </article>
                )}
            </div>

            <section
              className="af-gate-box"
              data-gate={gateStatus}
              aria-label="Hardware Approval Gate"
              aria-live="polite"
            >
              <div className="af-gate-top">
                <h4 className="af-gate-title">
                  Hardware Approval Gate · allow(step)
                </h4>
                <span
                  className="af-pill"
                  data-tone={
                    gateStatus === "suspended" || gateStatus === "blocked"
                      ? "confirm"
                      : gateStatus === "approved"
                        ? "open"
                        : "neutral"
                  }
                >
                  {gateStatus === "suspended"
                    ? "PROMISE SUSPENDED"
                    : gateStatus === "blocked"
                      ? "BLOCKED · OK: FALSE"
                      : gateStatus === "approved"
                        ? "APPROVED · OK: TRUE"
                        : "STANDBY"}
                </span>
              </div>

              <p className="af-gate-prompt">
                {pendingGate ? (
                  <>
                    <strong>{pendingGate.passLabel}:</strong>{" "}
                    <code>{pendingGate.action}</code> on{" "}
                    <strong>{pendingGate.control}</strong> —{" "}
                    {pendingGate.confirm}
                  </>
                ) : (
                  gateSummary
                )}
              </p>

              <div className="af-gate-actions">
                <Button
                  className="af-gate-deny"
                  disabled={!pendingGate}
                  onClick={() => settlePendingGate(false)}
                >
                  Block Wire (return false)
                </Button>
                <Button
                  className="af-gate-approve"
                  disabled={!pendingGate}
                  onClick={() => settlePendingGate(true)}
                >
                  Approve Wire (return true)
                </Button>
              </div>
            </section>

            <div className="af-log-feed" aria-label="Firewall audit telemetry">
              {auditLogs.map((entry) => (
                <div key={entry.id} className="af-log-row">
                  <span className="af-log-time">{entry.time}</span>
                  <span className="af-log-badge" data-zone={entry.zone}>
                    [{entry.badge}]
                  </span>
                  <span className="af-log-msg">{entry.message}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div
          className="af-probes"
          role="group"
          aria-label="4-Probe Security Audit"
          data-agent-hidden=""
        >
          {probes.map((probe) => (
            <button
              key={probe.id}
              type="button"
              className="af-probe-card"
              data-status={probe.status}
              disabled={isPlayingDemo}
              onClick={() => handleRunSingleProbe(probe.id)}
            >
              <div className="af-probe-top">
                <span className="af-probe-num">
                  PROBE 0{probe.index}
                </span>
                <span className="af-probe-verdict">{probe.verdict}</span>
              </div>
              <span className="af-probe-title">{probe.title}</span>
              <span className="af-probe-detail">{probe.detail}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
