"use client"

import { createAgent, type AgentComponent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react"
import { flushSync } from "react-dom"
import {
  CONSOLE_KEYS,
  DEMO_CHOREOGRAPHY,
  getFaceIdStateMeta,
  PASSKEY_PAYLOAD,
  type ConsoleKeyAction,
  type FaceIdState,
} from "./data"
import {
  createFaceIdController,
  type FaceIdChangeReason,
} from "./faceid-island"
import {
  FaceIdHousing,
  FaceIdPanel,
  FaceIdRoot,
  FaceIdTrigger,
} from "./parts"
import "./styles.css"

export type GalleryAgent = ReturnType<typeof createAgent>

export const meta = {
  id: "24-di-faceid",
  number: "I02",
  title: "Dynamic Island · FaceID Squircle",
  subtitle:
    "Apple-inspired Dynamic Island morph from a 126×36 obsidian pill into a 156×156 biometric FaceID squircle with 3D cursor-gaze vector parallax, sweeping emerald laser, SVG checkmark morph, spring-damped head-shake failure, and a 360×132 Passkey receipt gated by data-agent-confirm.",
  inspiredBy: "Apple FaceID · Passkey Hardware Auth",
  uiSdkBehaviors: [
    "definePrimitive (faceid-island)",
    "createController",
    "animateIn / animateOut",
    "announce",
    "Button",
    "data-agent-confirm",
    "createAgent",
  ],
  agentHighlight:
    "Drives startScan, simulateFail, verify, reset, playDemo, and stopDemo directly on Dynamic Island FaceID via agent.act(), while gating Sign with Passkey and its 360×132 signed receipt behind data-agent-confirm.",
} as const

type PendingApproval = {
  readonly control: string
  readonly confirm: string
  readonly resolve: (approved: boolean) => void
}

type MissionRecord = {
  readonly name: string
  readonly ok: boolean
  readonly elapsedMs: number
  readonly summary: string
  readonly result: unknown
}

type ReceiptInfo = {
  readonly actor: string
  readonly timestamp: string
}

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))

const formatClockTime = () => {
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, "0")
  const mm = String(now.getMinutes()).padStart(2, "0")
  const ss = String(now.getSeconds()).padStart(2, "0")
  return `${hh}:${mm}:${ss}`
}

function PasskeyHardwareIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="7.5" cy="8.5" r="3.4" />
      <path d="M10.4 10.6 16.8 17M14.2 14.4l2.1-2.1" />
    </svg>
  )
}

function FaceBrackets({ className }: { className: string }) {
  return (
    <g className={className}>
      <path d="M 14 29 V 20 C 14 16.7 16.7 14 20 14 H 29" />
      <path d="M 59 14 H 68 C 71.3 14 74 16.7 74 20 V 29" />
      <path d="M 74 59 V 68 C 74 71.3 71.3 74 68 74 H 59" />
      <path d="M 29 74 H 20 C 16.7 74 14 71.3 14 68 V 59" />
    </g>
  )
}

function FaceVectorSvg({ mode }: { mode: "scanning" | "verified" | "failed" }) {
  return (
    <svg
      className="fi-face-svg"
      viewBox="0 0 88 88"
      aria-hidden="true"
    >
      {mode === "scanning" && (
        <>
          <g className="fi-mesh">
            <path d="M 26 30 L 44 24 L 62 30 L 58 54 L 44 65 L 30 54 Z" />
            <path d="M 26 30 L 44 44 L 62 30 M 30 54 L 44 44 L 58 54 M 44 24 V 65" />
          </g>
          <g className="fi-mesh-dots">
            <circle cx="26" cy="30" r="1.4" />
            <circle cx="44" cy="24" r="1.4" />
            <circle cx="62" cy="30" r="1.4" />
            <circle cx="30" cy="54" r="1.4" />
            <circle cx="58" cy="54" r="1.4" />
            <circle cx="44" cy="65" r="1.4" />
          </g>
        </>
      )}

      {mode === "failed" && (
        <circle className="fi-failed-ring" cx="44" cy="44" r="34" />
      )}

      <FaceBrackets
        className={
          mode === "scanning"
            ? "fi-brackets fi-brackets-scan"
            : mode === "verified"
              ? "fi-brackets fi-brackets-verified"
              : "fi-brackets fi-brackets-failed"
        }
      />

      <g
        className={
          mode === "scanning"
            ? "fi-face-features"
            : mode === "verified"
              ? "fi-face-features fi-face-features-verified"
              : "fi-face-features fi-face-features-failed"
        }
      >
        <path d="M 33 34 V 40" />
        <path d="M 55 34 V 40" />
        <path d="M 44 33 V 46.5 C 44 48.5 42.7 49.8 40.8 49.8 H 39.2" />
        {mode === "failed" ? (
          <path d="M 33.5 60 C 37 56.2 40.5 55 44 55 C 47.5 55 51 56.2 54.5 60" />
        ) : (
          <path d="M 33.5 56 C 36.8 60.4 40.3 62 44 62 C 47.7 62 51.2 60.4 54.5 56" />
        )}
      </g>

      {mode === "verified" && (
        <g className="fi-verified-group">
          <circle className="fi-verified-aura" cx="44" cy="44" r="30" />
          <circle className="fi-verified-ring" cx="44" cy="44" r="30" />
          <path className="fi-verified-check" d="M 31 45 L 40 54 L 58 35" />
        </g>
      )}
    </svg>
  )
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const bezelRef = useRef<HTMLDivElement | null>(null)
  const gazeReadoutRef = useRef<HTMLSpanElement | null>(null)
  const [controller] = useState(() => createFaceIdController())
  const [islandState, setIslandState] = useState<FaceIdState>("idle")
  const [demoPlaying, setDemoPlaying] = useState<boolean>(false)
  const [demoStepIndex, setDemoStepIndex] = useState<number>(-1)
  const [lastEvent, setLastEvent] = useState<string>(
    "TrueDepth enclave ready · 126×36 pill"
  )
  const [receipt, setReceipt] = useState<ReceiptInfo | null>(null)
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false)
  const [lastMission, setLastMission] = useState<MissionRecord | null>(null)
  const [pendingApproval, setPendingApproval] =
    useState<PendingApproval | null>(null)
  const [snapshotTick, setSnapshotTick] = useState<number>(0)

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
                control: step.label ?? step.ref,
                confirm: step.confirm ?? "Approve hardware passkey signature?",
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

  const stateMeta = useMemo(
    () => getFaceIdStateMeta(islandState),
    [islandState]
  )

  const activeDemoStep =
    demoStepIndex >= 0 ? DEMO_CHOREOGRAPHY[demoStepIndex] ?? null : null

  const applyGazeVars = useCallback((nx: number, ny: number) => {
    const el = bezelRef.current
    if (!el) return
    const gazeXNum = nx === 0 ? 0 : nx * 14
    const gazeYNum = ny === 0 ? 0 : -ny * 14
    const gazeX = gazeXNum.toFixed(2)
    const gazeY = gazeYNum.toFixed(2)
    el.style.setProperty("--gaze-x", `${gazeX}deg`)
    el.style.setProperty("--gaze-y", `${gazeY}deg`)
    el.style.setProperty("--gaze-tx", `${(nx * 4.5).toFixed(2)}px`)
    el.style.setProperty("--gaze-ty", `${(ny * 4.5).toFixed(2)}px`)
    el.style.setProperty("--gaze-eye-x", `${(nx * 2.2).toFixed(2)}px`)
    el.style.setProperty("--gaze-eye-y", `${(ny * 1.8).toFixed(2)}px`)
    if (gazeReadoutRef.current) {
      const signX = gazeXNum >= 0 ? "+" : ""
      const signY = gazeYNum >= 0 ? "+" : ""
      gazeReadoutRef.current.textContent = `${signX}${gazeXNum.toFixed(1)}° / ${signY}${gazeYNum.toFixed(1)}°`
    }
  }, [])

  const handleBezelPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const el = bezelRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const width = rect.width || 600
      const height = rect.height || 400
      const nx = clamp(((event.clientX - rect.left) / width - 0.5) * 2, -1, 1)
      const ny = clamp(((event.clientY - rect.top) / height - 0.5) * 2, -1, 1)
      applyGazeVars(nx, ny)
    },
    [applyGazeVars]
  )

  const handleBezelPointerLeave = useCallback(() => {
    applyGazeVars(0, 0)
  }, [applyGazeVars])

  const handleValueChange = useCallback(
    (
      next: FaceIdState,
      details: { reason: FaceIdChangeReason; source: string }
    ) => {
      if (
        details.source === "agent" ||
        details.reason === "demo-step" ||
        details.reason === "scan-complete"
      ) {
        try {
          flushSync(() => setIslandState(next))
        } catch {
          setIslandState(next)
        }
      } else {
        setIslandState(next)
      }
      setSnapshotTick((t) => t + 1)

      if (details.reason === "scan-start" || details.reason === "trigger-press") {
        setLastEvent("Scanning biometric mesh · 156×156 squircle")
      } else if (
        details.reason === "scan-complete" ||
        details.reason === "auth-verify"
      ) {
        setLastEvent("FaceID verified · SVG checkmark morphed")
      } else if (details.reason === "auth-fail") {
        setLastEvent("Biometric mismatch · damped horizontal head-shake")
      } else if (details.reason === "passkey-sign") {
        setLastEvent("Passkey signed · expanded to 360×132 receipt")
      } else if (details.reason === "escape-key") {
        setLastEvent("Returned to 126×36 idle pill via Escape")
      } else if (details.reason === "reset") {
        setLastEvent("Notch reset · 126×36 idle pill")
      }
    },
    []
  )

  const handleDemoPlayingChange = useCallback(
    (
      playing: boolean,
      details: { reason: FaceIdChangeReason; source: string }
    ) => {
      if (details.source === "agent" || details.reason === "demo-stop") {
        try {
          flushSync(() => setDemoPlaying(playing))
        } catch {
          setDemoPlaying(playing)
        }
      } else {
        setDemoPlaying(playing)
      }
      setSnapshotTick((t) => t + 1)
      if (playing) {
        setLastEvent("Playing 6-step FaceID choreography")
      } else if (details.reason === "demo-stop") {
        setLastEvent("Demo choreography stopped")
      }
    },
    []
  )

  const handleSignPasskey = useCallback(
    (_event: unknown, info?: { source?: string }) => {
      const actor =
        info?.source === "agent"
          ? "Agent · human-approved confirm gate"
          : info?.source === "keyboard"
            ? "Keyboard · Hardware Passkey"
            : "Biometric · Hardware Passkey"
      setReceipt({
        actor,
        timestamp: formatClockTime(),
      })
      const ok = controller.openApprovedSheet({ reason: "passkey-sign" })
      if (ok === undefined) {
        setIslandState("approved-sheet")
      }
      setSnapshotTick((t) => t + 1)
    },
    [controller]
  )

  const handleToggleDemo = useCallback(() => {
    if (demoPlaying) {
      controller.stopDemo({ reason: "demo-stop" })
    } else {
      controller.playDemo({ reason: "demo-start" })
    }
  }, [controller, demoPlaying])

  const runProtectedSignMission = useCallback(async () => {
    if (!activeAgent) return
    const startedAt = performance.now()
    const result = await activeAgent.act({
      steps: [{ ref: "Sign with Passkey", action: "press" }],
    })
    const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))
    setLastMission({
      name: "Protected Passkey Sign",
      ok: result.ok,
      elapsedMs,
      summary: result.ok
        ? `Signed · ${PASSKEY_PAYLOAD.signatureHash}`
        : result.error?.message ?? "Refused by data-agent-confirm",
      result,
    })
    setLastEvent(
      result.ok
        ? "Agent signed passkey after human confirmation"
        : "Agent sign blocked by data-agent-confirm"
    )
    setSnapshotTick((t) => t + 1)
  }, [activeAgent])

  const handleConsoleKey = useCallback(
    (action: ConsoleKeyAction) => {
      if (action === "scan") {
        controller.startScan({ reason: "scan-start" })
      } else if (action === "fail") {
        controller.simulateFail({ reason: "auth-fail" })
      } else if (action === "reset") {
        controller.reset({ reason: "reset" })
      } else if (action === "agent-sign") {
        void runProtectedSignMission()
      }
    },
    [controller, runProtectedSignMission]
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
    demoPlaying,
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

  const passkeyBadge = useMemo(() => {
    if (islandState === "approved-sheet") {
      return { text: `Signed · ${PASSKEY_PAYLOAD.signatureHash}`, tone: "emerald" }
    }
    if (islandState === "verified") {
      return { text: "FaceID Verified", tone: "emerald" }
    }
    if (islandState === "failed") {
      return { text: "Mismatch · Retry", tone: "crimson" }
    }
    if (islandState === "scanning") {
      return { text: "Scanning Biometrics…", tone: "emerald" }
    }
    return { text: "Awaiting Passkey", tone: "neutral" }
  }, [islandState])

  return (
    <div
      className="demo-di-faceid"
      data-island-state={islandState}
      data-demo-playing={demoPlaying ? "" : undefined}
    >
      <div className="fi-studio-frame">
        <header className="fi-studio-bar">
          <div className="fi-studio-brand">
            <span className="fi-studio-code">I02</span>
            <h1 className="fi-studio-title">Dynamic Island · FaceID Squircle</h1>
          </div>

          <div className="fi-studio-actions">
            <span
              className="fi-state-readout"
              data-state={islandState}
              role="status"
              aria-label="FaceID Island Status"
            >
              <span className="fi-state-dot" aria-hidden="true" />
              {activeDemoStep
                ? `${activeDemoStep.stepNumber}/6 · ${activeDemoStep.label}`
                : `${stateMeta.shortLabel} · ${stateMeta.dimensions}`}
            </span>

            <Button
              className="fi-demo-btn"
              data-playing={demoPlaying ? "" : undefined}
              onClick={handleToggleDemo}
            >
              <span aria-hidden="true">{demoPlaying ? "■" : "▶"}</span>
              <span>{demoPlaying ? "Stop" : "Play Demo"}</span>
            </Button>

            <button
              type="button"
              className="fi-micro-btn"
              data-agent-hidden=""
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              {drawerOpen
                ? "Hide Bridge"
                : `Bridge · ${mountedControls.length}`}
            </button>
          </div>
        </header>

        <section
          className="fi-stage"
          aria-label="FaceID Hardware Bezel Stage"
        >
          <div
            ref={bezelRef}
            className="fi-bezel-surface"
            data-gaze-surface=""
            onPointerMove={handleBezelPointerMove}
            onPointerLeave={handleBezelPointerLeave}
          >
            <div className="fi-device-frame">
              <div className="fi-status-rail" aria-hidden="true">
                <span className="fi-status-time">09:41</span>
                <div className="fi-status-icons">
                  <span className="fi-signal-bars">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="fi-status-model">PASSKEY · SE</span>
                  <span className="fi-battery">
                    <span className="fi-battery-fill" />
                  </span>
                </div>
              </div>

              <div className="fi-notch-zone">
                <FaceIdRoot
                  aria-label="Dynamic Island FaceID"
                  className="fi-island-root"
                  controller={controller}
                  value={islandState}
                  onValueChange={handleValueChange}
                  demoPlaying={demoPlaying}
                  onDemoPlayingChange={handleDemoPlayingChange}
                  onDemoStepChange={setDemoStepIndex}
                >
                  <FaceIdHousing className="fi-housing">
                    <FaceIdPanel value="idle" className="fi-panel">
                      <FaceIdTrigger
                        aria-label="Wake FaceID Notch"
                        className="fi-idle-trigger"
                      >
                        <span className="fi-ir-sensor" aria-hidden="true" />
                        <span className="fi-idle-label">FACE ID</span>
                        <span
                          className="fi-camera-housing"
                          aria-hidden="true"
                        >
                          <span className="fi-camera-lens" />
                        </span>
                      </FaceIdTrigger>
                    </FaceIdPanel>

                    <FaceIdPanel
                      value="scanning"
                      className="fi-panel fi-squircle-panel"
                    >
                      <div className="fi-gaze-stage">
                        <FaceVectorSvg mode="scanning" />
                        <div className="fi-laser-track" aria-hidden="true">
                          <span className="fi-laser-beam" />
                        </div>
                      </div>
                      <span className="fi-squircle-caption">Face ID</span>
                    </FaceIdPanel>

                    <FaceIdPanel
                      value="verified"
                      className="fi-panel fi-squircle-panel"
                    >
                      <div className="fi-gaze-stage">
                        <FaceVectorSvg mode="verified" />
                      </div>
                      <span className="fi-verified-badge">
                        <span aria-hidden="true">✓</span>
                        Passkey Verified
                      </span>
                    </FaceIdPanel>

                    <FaceIdPanel
                      value="failed"
                      className="fi-panel fi-squircle-panel"
                    >
                      <div className="fi-gaze-stage">
                        <FaceVectorSvg mode="failed" />
                      </div>
                      <div className="fi-failed-footer">
                        <span className="fi-failed-label">No Match</span>
                        <Button
                          className="fi-retry-btn"
                          onClick={() =>
                            controller.startScan({ reason: "scan-start" })
                          }
                        >
                          Retry
                        </Button>
                      </div>
                    </FaceIdPanel>

                    <FaceIdPanel
                      value="approved-sheet"
                      className="fi-panel fi-sheet-panel"
                    >
                      <div className="fi-sheet-top">
                        <div className="fi-sheet-lead">
                          <span
                            className="fi-sheet-check"
                            aria-hidden="true"
                          >
                            ✓
                          </span>
                          <div className="fi-sheet-titles">
                            <span className="fi-sheet-title">
                              {PASSKEY_PAYLOAD.title}
                            </span>
                            <span className="fi-sheet-sub">
                              {PASSKEY_PAYLOAD.enclave}
                            </span>
                          </div>
                        </div>
                        <span className="fi-sheet-amount">
                          {PASSKEY_PAYLOAD.amount}
                        </span>
                      </div>

                      <div className="fi-sheet-bottom">
                        <div className="fi-sheet-meta">
                          <span className="fi-sheet-hash">
                            Sig {PASSKEY_PAYLOAD.signatureHash}
                          </span>
                          <span className="fi-sheet-actor">
                            {receipt
                              ? `${receipt.actor} · ${receipt.timestamp}`
                              : PASSKEY_PAYLOAD.origin}
                          </span>
                        </div>

                        <Button
                          className="fi-sheet-dismiss"
                          onClick={() => controller.reset({ reason: "reset" })}
                        >
                          Dismiss Receipt
                        </Button>
                      </div>
                    </FaceIdPanel>
                  </FaceIdHousing>
                </FaceIdRoot>
              </div>

              <div
                className="fi-step-strip"
                aria-label="Choreography Sequence"
              >
                {DEMO_CHOREOGRAPHY.map((step, index) => {
                  const isActive = demoPlaying && demoStepIndex === index
                  const isComplete = demoPlaying && demoStepIndex > index
                  return (
                    <span
                      key={step.id}
                      className="fi-step-chip"
                      data-active={isActive ? "" : undefined}
                      data-complete={isComplete ? "" : undefined}
                    >
                      {step.stepNumber}. {step.shortLabel}
                    </span>
                  )
                })}
              </div>

              <article
                className="fi-passkey-card"
                aria-label="Hardware Passkey Transaction Request"
              >
                <div className="fi-passkey-info">
                  <span className="fi-passkey-icon" aria-hidden="true">
                    <PasskeyHardwareIcon />
                  </span>
                  <div className="fi-passkey-copy">
                    <div className="fi-passkey-row">
                      <span className="fi-passkey-title">
                        {PASSKEY_PAYLOAD.title} · {PASSKEY_PAYLOAD.amount}
                      </span>
                      <span
                        className="fi-passkey-pill"
                        data-tone={passkeyBadge.tone}
                      >
                        {passkeyBadge.text}
                      </span>
                    </div>
                    <span className="fi-passkey-meta">
                      {PASSKEY_PAYLOAD.keyId} · {PASSKEY_PAYLOAD.origin}
                    </span>
                  </div>
                </div>

                <div className="fi-passkey-actions">
                  <Button
                    className="fi-sign-btn"
                    data-verified={
                      islandState === "verified" ||
                      islandState === "approved-sheet"
                        ? ""
                        : undefined
                    }
                    data-agent-confirm={PASSKEY_PAYLOAD.confirmPrompt}
                    onClick={handleSignPasskey}
                  >
                    Sign with Passkey
                  </Button>
                </div>
              </article>
            </div>

            <div className="fi-stage-caption">
              <p className="fi-gesture-hint">{stateMeta.hint}</p>
              <div className="fi-telemetry-strip">
                <span>
                  GAZE <strong ref={gazeReadoutRef}>+0.0° / +0.0°</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  GEOMETRY <strong>{stateMeta.dimensions}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>{lastEvent}</span>
              </div>
            </div>
          </div>
        </section>

        {pendingApproval && (
          <div
            className="fi-approval-banner"
            role="alert"
            data-agent-hidden=""
          >
            <div className="fi-approval-copy">
              <span className="fi-approval-title">
                data-agent-confirm Gate · {pendingApproval.control}
              </span>
              <span className="fi-approval-desc">
                {pendingApproval.confirm}
              </span>
            </div>
            <div className="fi-approval-actions">
              <button
                type="button"
                className="fi-micro-btn"
                onClick={() => pendingApproval.resolve(false)}
              >
                Deny Agent
              </button>
              <button
                type="button"
                className="fi-micro-btn"
                data-tone="orange"
                onClick={() => pendingApproval.resolve(true)}
              >
                Approve Passkey Sign
              </button>
            </div>
          </div>
        )}

        <section
          className="fi-console"
          aria-label="FaceID Tactile Trigger Deck"
        >
          <div className="fi-console-head">
            <span className="fi-console-model">TE · FI-02 BIOMETRIC DECK</span>
            {lastMission && (
              <span
                className="fi-mission-pill"
                data-ok={lastMission.ok ? "" : undefined}
              >
                {lastMission.ok
                  ? `${lastMission.summary} · ${lastMission.elapsedMs}ms`
                  : lastMission.summary}
              </span>
            )}
          </div>

          <div className="fi-key-grid">
            {CONSOLE_KEYS.map((keyItem) => {
              const isActive =
                (keyItem.action === "scan" &&
                  (islandState === "scanning" || islandState === "verified")) ||
                (keyItem.action === "fail" && islandState === "failed") ||
                (keyItem.action === "reset" && islandState === "idle")

              if (keyItem.action === "agent-sign") {
                return (
                  <button
                    key={keyItem.code}
                    type="button"
                    data-agent-hidden=""
                    className="fi-keycap"
                    data-tone={keyItem.tone}
                    onClick={() => handleConsoleKey(keyItem.action)}
                  >
                    <span className="fi-keycap-top">
                      <span className="fi-keycap-code">{keyItem.code}</span>
                      <span className="fi-keycap-led" aria-hidden="true" />
                    </span>
                    <span className="fi-keycap-label">{keyItem.label}</span>
                    <span className="fi-keycap-sub">{keyItem.sublabel}</span>
                  </button>
                )
              }

              return (
                <Button
                  key={keyItem.code}
                  aria-label={keyItem.label}
                  className="fi-keycap"
                  data-tone={keyItem.tone}
                  data-active={isActive ? "" : undefined}
                  onClick={() => handleConsoleKey(keyItem.action)}
                >
                  <span className="fi-keycap-top" aria-hidden="true">
                    <span className="fi-keycap-code">{keyItem.code}</span>
                    <span className="fi-keycap-led" />
                  </span>
                  <span className="fi-keycap-label">{keyItem.label}</span>
                  <span className="fi-keycap-sub" aria-hidden="true">
                    {keyItem.sublabel}
                  </span>
                </Button>
              )
            })}
          </div>
        </section>

        {drawerOpen && (
          <aside
            className="fi-bridge-drawer"
            aria-label="Agent Bridge Telemetry"
            data-agent-hidden=""
          >
            <div className="fi-bridge-bar">
              <span className="fi-bridge-heading">
                ui-sdk Agent Bridge · faceid-island + data-agent-confirm
              </span>
              <button
                type="button"
                className="fi-micro-btn"
                data-tone="orange"
                onClick={() => void runProtectedSignMission()}
              >
                Run Protected Sign Gate
              </button>
            </div>
            <div className="fi-bridge-panels">
              <div className="fi-bridge-card">
                <div className="fi-bridge-card-title">
                  Last ActResult{" "}
                  {lastMission ? `· ${lastMission.name}` : "(press Key 04)"}
                </div>
                <pre className="fi-bridge-pre">
                  {JSON.stringify(
                    lastMission?.result ?? {
                      hint: "Press Key 04 to test agent.act() against data-agent-confirm.",
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
              <div className="fi-bridge-card">
                <div className="fi-bridge-card-title">
                  agent.snapshot() ({mountedControls.length} mounted controls)
                </div>
                <pre className="fi-bridge-pre">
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
