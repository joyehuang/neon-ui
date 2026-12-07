"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import { createAgent, type AgentComponent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import {
  createOTPInputController,
  OTPInput,
  OTPInputGroup,
  OTPInputSeparator,
  OTPInputSlot,
} from "@ui-sdk/react/otp-input"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react"
import { flushSync } from "react-dom"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  CARD_SPEC,
  CHOREOGRAPHY_STEPS,
  type CardFace,
  type DemoPhaseId,
  type TiltMetrics,
} from "./data"
import {
  createMetalCardController,
  type MetalCardReason,
} from "./metal-card"
import {
  MetalCardBack,
  MetalCardBody,
  MetalCardFront,
  MetalCardRoot,
  MetalCardTilt,
  MetalCardViewport,
} from "./parts"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "38-viral-metal-card",
  number: "V01",
  title: "Titanium Card · Secret Vault",
  subtitle:
    "Brushed titanium 3D payment card with live holographic diffraction, secret OTP passkey vault, and agent-penetrated security controls.",
  inspiredBy: "Apple Card · Stripe Founders · Linear",
  uiSdkBehaviors: [
    "OtpInput (secret)",
    "definePrimitive (reveals: true)",
    "Switch",
    "data-agent-confirm",
    "createAgent",
  ],
  agentHighlight:
    "Fills the secret OTP vault without ever reading back its digits, flips the 3D card via reveals: true to toggle International Spend in one call, and gates Freeze Titanium Card behind data-agent-confirm.",
}

type PendingApproval = {
  readonly control: string
  readonly confirm: string
  readonly resolve: (approved: boolean) => void
}

type MissionOutcome = {
  readonly ok: boolean
  readonly message: string
}

function EmvChipSvg({ gradientId }: { gradientId: string }) {
  return (
    <svg
      className="mc-emv-svg"
      viewBox="0 0 48 36"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="48" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ebd6a7" />
          <stop offset="35%" stopColor="#d6b87c" />
          <stop offset="70%" stopColor="#b89452" />
          <stop offset="100%" stopColor="#e4cb96" />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="46"
        height="34"
        rx="6.5"
        fill={`url(#${gradientId})`}
        stroke="#8f6f36"
        strokeWidth="1.1"
      />
      <path
        d="M16 1v34M32 1v34M1 12h15M32 12h15M1 24h15M32 24h15M16 18h16"
        stroke="#705424"
        strokeWidth="1"
        strokeOpacity="0.72"
      />
      <rect
        x="19"
        y="11"
        width="10"
        height="14"
        rx="2.5"
        stroke="#705424"
        strokeWidth="1"
        strokeOpacity="0.78"
      />
    </svg>
  )
}

function ContactlessSvg({ enabled }: { enabled: boolean }) {
  return (
    <svg
      className="mc-nfc-svg"
      data-off={enabled ? undefined : ""}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M8.5 15.5a5 5 0 0 0 0-7" />
      <path d="M12 18a8.5 8.5 0 0 0 0-12" />
      <path d="M15.5 20.5a12 12 0 0 0 0-17" />
    </svg>
  )
}

function NetworkEmblemSvg() {
  return (
    <svg
      className="mc-network-svg"
      viewBox="0 0 44 28"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="16" cy="14" r="10" fill="#e4e4e7" fillOpacity="0.24" stroke="#d4d4d8" strokeOpacity="0.55" strokeWidth="1" />
      <circle cx="28" cy="14" r="10" fill="#a1a1aa" fillOpacity="0.28" stroke="#fafafa" strokeOpacity="0.65" strokeWidth="1" />
    </svg>
  )
}

function FlipGlyph() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12.5 5.2A5.2 5.2 0 0 0 3.4 6" />
      <path d="M12.8 2.6v2.9h-2.9" />
      <path d="M3.5 10.8a5.2 5.2 0 0 0 9.1-.8" />
      <path d="M3.2 13.4v-2.9h2.9" />
    </svg>
  )
}

const SNAPSHOT_PRIORITY = new Map<string, number>([
  ["Vault Passkey", 0],
  ["Titanium Payment Card", 1],
  ["International Spend", 2],
  ["Contactless", 3],
  ["Freeze Titanium Card", 4],
  ["Reveal CVV", 5],
  ["Hide CVV", 5],
])

function formatSnapshotPreview(entries: AgentComponent[]): string {
  const ordered = [...entries].sort((a, b) => {
    const pa = SNAPSHOT_PRIORITY.get(a.label ?? "") ?? 99
    const pb = SNAPSHOT_PRIORITY.get(b.label ?? "") ?? 99
    return pa - pb
  })
  const compact = ordered.slice(0, 6).map((entry) => {
    const out: Record<string, unknown> = {
      ref: entry.ref,
      component: entry.component,
      label: entry.label,
    }
    if (entry.value !== undefined) out.value = entry.value
    if (entry.checked !== undefined) out.checked = entry.checked
    if (entry.actions?.length) out.actions = entry.actions
    return out
  })
  return JSON.stringify(compact, null, 2)
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const chipGradientId = useId().replace(/:/g, "")
  const [cardController] = useState(() => createMetalCardController())
  const [otpController] = useState(() => createOTPInputController())

  const [face, setFace] = useState<CardFace>("front")
  const [passkey, setPasskey] = useState("")
  const [cvvRevealed, setCvvRevealed] = useState(false)
  const [intlSpend, setIntlSpend] = useState(false)
  const [contactless, setContactless] = useState(true)
  const [frozen, setFrozen] = useState(false)
  const [demoPlaying, setDemoPlaying] = useState(false)
  const [demoPhase, setDemoPhase] = useState<DemoPhaseId>("idle")
  const [auditPulse, setAuditPulse] = useState(false)
  const [lastSource, setLastSource] = useState("ready")
  const [lastEvent, setLastEvent] = useState(
    "Move pointer over titanium card · Enter 6-digit passkey to unlock"
  )
  const [penetrateOutcome, setPenetrateOutcome] =
    useState<MissionOutcome | null>(null)
  const [freezeOutcome, setFreezeOutcome] = useState<MissionOutcome | null>(
    null
  )
  const [pendingApproval, setPendingApproval] =
    useState<PendingApproval | null>(null)
  const [snapshotTick, setSnapshotTick] = useState(0)

  const mountedRef = useRef(true)
  const tiltReadoutRef = useRef<HTMLSpanElement | null>(null)
  const demoTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set())
  const demoRafRef = useRef<number | null>(null)
  const demoRunIdRef = useRef(0)
  const demoWritingRef = useRef(false)
  const pendingApprovalRef = useRef<PendingApproval | null>(null)

  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent
      ? null
      : createAgent({
          allow: (step, { signal }) => {
            if (!step.confirm) return true
            return new Promise<boolean>((resolve) => {
              pendingApprovalRef.current?.resolve(false)
              let settled = false
              const finish = (approved: boolean) => {
                if (settled) return
                settled = true
                signal.removeEventListener("abort", onAbort)
                pendingApprovalRef.current = null
                if (mountedRef.current) setPendingApproval(null)
                resolve(approved)
              }
              const onAbort = () => finish(false)
              signal.addEventListener("abort", onAbort, { once: true })
              const next: PendingApproval = {
                control: step.label ?? step.ref,
                confirm: step.confirm ?? CARD_SPEC.freezeConfirm,
                resolve: finish,
              }
              pendingApprovalRef.current = next
              if (mountedRef.current) setPendingApproval(next)
            })
          },
        })
  )

  const activeAgent = externalAgent ?? localAgent
  const vaultUnlocked = passkey.length === 6

  const clearDemoTimers = useCallback(() => {
    demoRunIdRef.current += 1
    for (const timer of demoTimersRef.current) {
      clearTimeout(timer)
    }
    demoTimersRef.current.clear()
    if (
      demoRafRef.current !== null &&
      typeof cancelAnimationFrame === "function"
    ) {
      cancelAnimationFrame(demoRafRef.current)
      demoRafRef.current = null
    }
  }, [])

  const stopDemo = useCallback(
    (quiet = false) => {
      clearDemoTimers()
      cardController.resetTilt()
      if (!mountedRef.current) return
      setDemoPlaying(false)
      setDemoPhase("idle")
      setAuditPulse(false)
      if (!quiet) {
        setLastEvent("Choreography stopped")
      }
    },
    [cardController, clearDemoTimers]
  )

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearDemoTimers()
      pendingApprovalRef.current?.resolve(false)
    }
  }, [clearDemoTimers])

  const flushWhenNeeded = useCallback((immediate: boolean, apply: () => void) => {
    if (!mountedRef.current) return
    if (immediate) {
      // Flush synchronously so reveals: true and timer-driven demo steps commit controlled props right away.
      try {
        flushSync(apply)
      } catch {
        apply()
      }
      return
    }
    apply()
  }, [])

  const handleTiltChange = useCallback((metrics: TiltMetrics) => {
    if (!tiltReadoutRef.current) return
    const sx = metrics.tiltX >= 0 ? "+" : ""
    const sy = metrics.tiltY >= 0 ? "+" : ""
    tiltReadoutRef.current.textContent = `${sx}${metrics.tiltX.toFixed(1)}° / ${sy}${metrics.tiltY.toFixed(1)}°`
  }, [])

  const handleFaceChange = useCallback(
    (next: CardFace, details: ChangeDetails<MetalCardReason>) => {
      if (details.reason !== "demo-sequence" && demoPlaying) {
        stopDemo(true)
      }
      flushWhenNeeded(
        details.source === "agent" || details.reason === "demo-sequence",
        () => {
          setFace(next)
          setLastSource(details.source)
          if (details.reason !== "demo-sequence") {
            setLastEvent(
              next === "back"
                ? "Flipped titanium card → Back Security Controls (180°)"
                : "Flipped titanium card → Front Face (0°)"
            )
          }
          setSnapshotTick((t) => t + 1)
        }
      )
    },
    [demoPlaying, flushWhenNeeded, stopDemo]
  )

  const handlePasskeyChange = useCallback(
    (next: string, details: { source: string; reason: string }) => {
      if (!demoWritingRef.current && demoPlaying) {
        stopDemo(true)
      }
      flushWhenNeeded(
        details.source === "agent" || demoWritingRef.current,
        () => {
          setPasskey(next)
          setLastSource(details.source)
          if (!demoWritingRef.current) {
            if (next.length === 6) {
              setLastEvent(
                'Vault unlocked · Card digits revealed · Snapshot keeps OTP "[redacted]"'
              )
            } else if (next.length === 0) {
              setLastEvent("Vault locked · Sensitive card digits masked")
            } else {
              setLastEvent(`Passkey entry ${next.length}/6 digits`)
            }
          }
          setSnapshotTick((t) => t + 1)
        }
      )
    },
    [demoPlaying, flushWhenNeeded, stopDemo]
  )

  const handlePasskeyCommit = useCallback(
    (_code: string, details: { source: string }) => {
      if (!mountedRef.current) return
      setLastSource(details.source)
      setSnapshotTick((t) => t + 1)
    },
    []
  )

  const handleLockVault = useCallback(() => {
    if (demoPlaying) stopDemo(true)
    otpController.clear()
    setPasskey("")
    setLastSource("mouse")
    setLastEvent("Vault locked · Titanium PAN digits re-masked")
    setSnapshotTick((t) => t + 1)
  }, [demoPlaying, otpController, stopDemo])

  const handleFlipButton = useCallback(() => {
    if (demoPlaying) stopDemo(true)
    cardController.flip({ reason: "flip-button" })
  }, [cardController, demoPlaying, stopDemo])

  const handleToggleCvv = useCallback(
    (_event: unknown, info?: { source?: string }) => {
      if (demoPlaying) stopDemo(true)
      const source = info?.source ?? "mouse"
      flushWhenNeeded(source === "agent", () => {
        setCvvRevealed((prev) => {
          const next = !prev
          setLastEvent(next ? "Virtual CVV revealed" : "Virtual CVV masked")
          return next
        })
        setLastSource(source)
        setSnapshotTick((t) => t + 1)
      })
    },
    [demoPlaying, flushWhenNeeded, stopDemo]
  )

  const handleIntlSpendChange = useCallback(
    (checked: boolean, details: { source: string }) => {
      if (!demoWritingRef.current && demoPlaying) stopDemo(true)
      flushWhenNeeded(details.source === "agent", () => {
        setIntlSpend(checked)
        setLastSource(details.source)
        setLastEvent(
          checked
            ? "International Spend enabled · 0% FX active"
            : "International Spend disabled"
        )
        setSnapshotTick((t) => t + 1)
      })
    },
    [demoPlaying, flushWhenNeeded, stopDemo]
  )

  const handleContactlessChange = useCallback(
    (checked: boolean, details: { source: string }) => {
      if (!demoWritingRef.current && demoPlaying) stopDemo(true)
      flushWhenNeeded(details.source === "agent", () => {
        setContactless(checked)
        setLastSource(details.source)
        setLastEvent(
          checked ? "Contactless NFC enabled" : "Contactless NFC disabled"
        )
        setSnapshotTick((t) => t + 1)
      })
    },
    [demoPlaying, flushWhenNeeded, stopDemo]
  )

  const handleFreezeCard = useCallback(
    (_event: unknown, info?: { source?: string }) => {
      if (demoPlaying) stopDemo(true)
      const source = info?.source ?? "mouse"
      flushWhenNeeded(source === "agent", () => {
        setFrozen(true)
        setLastSource(source)
        setLastEvent(
          source === "agent"
            ? "Titanium Card •••• 4829 frozen by agent after human approval"
            : "Titanium Card •••• 4829 frozen · All pending charges blocked"
        )
        setSnapshotTick((t) => t + 1)
      })
    },
    [demoPlaying, flushWhenNeeded, stopDemo]
  )

  const handleUnfreezeCard = useCallback(
    (_event: unknown, info?: { source?: string }) => {
      if (demoPlaying) stopDemo(true)
      const source = info?.source ?? "mouse"
      flushWhenNeeded(source === "agent", () => {
        setFrozen(false)
        setLastSource(source)
        setLastEvent("Titanium Card •••• 4829 unfrozen · Active")
        setSnapshotTick((t) => t + 1)
      })
    },
    [demoPlaying, flushWhenNeeded, stopDemo]
  )

  const startDemo = useCallback(() => {
    clearDemoTimers()
    const runId = demoRunIdRef.current

    const schedule = (delayMs: number, fn: () => void) => {
      const timer = setTimeout(() => {
        demoTimersRef.current.delete(timer)
        if (!mountedRef.current || demoRunIdRef.current !== runId) return
        fn()
      }, delayMs)
      demoTimersRef.current.add(timer)
    }

    demoWritingRef.current = true
    otpController.clear()
    demoWritingRef.current = false
    cardController.setFace("front", { reason: "demo-sequence" })

    setDemoPlaying(true)
    setDemoPhase("tilt")
    setPasskey("")
    setCvvRevealed(false)
    setIntlSpend(false)
    setFrozen(false)
    setAuditPulse(false)
    setLastSource("demo")
    setLastEvent("1/7 · Sweeping 3D brushed titanium tilt & holographic foil")

    // Smooth tilt sweep in real browsers + deterministic checkpoints for fake-timer tests.
    const sweepStart = performance.now()
    const sweepDuration = 1320
    const tickSweep = (now: number) => {
      if (!mountedRef.current || demoRunIdRef.current !== runId) return
      const progress = Math.min(1, (now - sweepStart) / sweepDuration)
      const theta = progress * Math.PI * 2
      cardController.setTilt(
        Math.sin(theta) * 0.86,
        Math.cos(theta * 0.75) * -0.58
      )
      if (progress < 1) {
        demoRafRef.current = requestAnimationFrame(tickSweep)
      } else {
        demoRafRef.current = null
      }
    }
    cardController.setTilt(0.75, -0.45)
    if (typeof requestAnimationFrame === "function") {
      demoRafRef.current = requestAnimationFrame(tickSweep)
    }

    schedule(480, () => {
      cardController.setTilt(-0.78, 0.42)
    })
    schedule(960, () => {
      cardController.setTilt(0.54, 0.36)
    })

    schedule(1400, () => {
      if (
        demoRafRef.current !== null &&
        typeof cancelAnimationFrame === "function"
      ) {
        cancelAnimationFrame(demoRafRef.current)
        demoRafRef.current = null
      }
      cardController.setTilt(-0.22, 0.14)
      setDemoPhase("otp")
      setLastEvent("2/7 · Typing 6-digit passkey into secret OTPInput vault")
    })

    const digits = CARD_SPEC.demoPasskey
    for (let i = 0; i < digits.length; i += 1) {
      const prefix = digits.slice(0, i + 1)
      schedule(1480 + i * 220, () => {
        demoWritingRef.current = true
        otpController.setValue(prefix)
        demoWritingRef.current = false
      })
    }

    schedule(2950, () => {
      setDemoPhase("unlock")
      cardController.setTilt(0.42, -0.26)
      setLastEvent("3/7 · Emerald vault ring unlocked · Card digits revealed")
      setSnapshotTick((t) => t + 1)
    })

    schedule(4250, () => {
      setDemoPhase("flip-back")
      cardController.resetTilt()
      cardController.setFace("back", { reason: "demo-sequence" })
      setLastEvent("4/7 · 180° flip to Back Security Controls")
      setSnapshotTick((t) => t + 1)
    })

    schedule(5500, () => {
      setDemoPhase("intl")
      setIntlSpend(true)
      setCvvRevealed(true)
      setLastEvent("5/7 · Enabled International Spend & checked Virtual CVV")
      setSnapshotTick((t) => t + 1)
    })

    schedule(6800, () => {
      setDemoPhase("redaction")
      setAuditPulse(true)
      setLastEvent(
        '6/7 · Auditing agent.snapshot(): OTP Vault stays "[redacted]"'
      )
      setSnapshotTick((t) => t + 1)
    })

    schedule(8150, () => {
      setDemoPhase("flip-front")
      setAuditPulse(false)
      setCvvRevealed(false)
      cardController.setFace("front", { reason: "demo-sequence" })
      cardController.setTilt(-0.28, -0.18)
      setLastEvent("7/7 · Settled smoothly back to Front Face")
      setSnapshotTick((t) => t + 1)
    })

    schedule(9000, () => {
      cardController.resetTilt()
      setDemoPlaying(false)
      setDemoPhase("idle")
      setLastEvent("Choreography complete · Titanium Card unlocked & INTL live")
      setSnapshotTick((t) => t + 1)
    })
  }, [cardController, clearDemoTimers, otpController])

  const handleToggleDemo = useCallback(() => {
    if (demoPlaying) {
      stopDemo()
    } else {
      startDemo()
    }
  }, [demoPlaying, startDemo, stopDemo])

  const runAgentPenetration = useCallback(async () => {
    if (!activeAgent) return
    if (demoPlaying) stopDemo(true)
    const target = !intlSpend
    const result = await activeAgent.act({
      steps: [
        { ref: "International Spend", action: "setChecked", args: [target] },
      ],
    })
    if (!mountedRef.current) return
    setPenetrateOutcome({
      ok: result.ok,
      message: result.ok
        ? `1-call flip + International Spend ${target ? "ON" : "OFF"}`
        : result.error?.message ?? "Agent step failed",
    })
    setSnapshotTick((t) => t + 1)
  }, [activeAgent, demoPlaying, intlSpend, stopDemo])

  const runFreezeGateTest = useCallback(async () => {
    if (!activeAgent) return
    if (demoPlaying) stopDemo(true)
    const result = await activeAgent.act({
      steps: [{ ref: "Freeze Titanium Card", action: "press" }],
    })
    if (!mountedRef.current) return
    setFreezeOutcome({
      ok: result.ok,
      message: result.ok
        ? "Approved · Agent froze Titanium Card •••• 4829"
        : result.error?.message ?? "Refused by data-agent-confirm",
    })
    setSnapshotTick((t) => t + 1)
  }, [activeAgent, demoPlaying, stopDemo])

  const [snapshotEntries, setSnapshotEntries] = useState<AgentComponent[]>([])

  const refreshSnapshot = useCallback(() => {
    if (!activeAgent || !mountedRef.current) return
    const visible = activeAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    setSnapshotEntries(visible)
  }, [activeAgent])

  useEffect(() => {
    refreshSnapshot()
  }, [
    refreshSnapshot,
    face,
    passkey,
    intlSpend,
    contactless,
    cvvRevealed,
    frozen,
    demoPlaying,
    snapshotTick,
  ])

  useEffect(() => {
    if (!activeAgent) return
    let rafId = 0
    const onSub = () => {
      if (typeof requestAnimationFrame !== "function") {
        refreshSnapshot()
        return
      }
      if (rafId) cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        rafId = 0
        refreshSnapshot()
      })
    }
    const unsub = activeAgent.subscribe(onSub)
    return () => {
      unsub()
      if (rafId && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId)
      }
    }
  }, [activeAgent, refreshSnapshot])

  const otpSnapshotEntry = useMemo(
    () =>
      snapshotEntries.find(
        (entry) =>
          entry.component === "otp-input" || entry.label === "Vault Passkey"
      ) ?? null,
    [snapshotEntries]
  )

  const snapshotJson = useMemo(
    () => formatSnapshotPreview(snapshotEntries),
    [snapshotEntries]
  )

  const activeStepIdx = CHOREOGRAPHY_STEPS.findIndex(
    (step) => step.id === demoPhase
  )

  return (
    <div
      className="demo-viral-metal-card"
      data-face={face}
      data-unlocked={vaultUnlocked ? "" : undefined}
      data-frozen={frozen ? "" : undefined}
      data-demo-playing={demoPlaying ? "" : undefined}
      data-demo-phase={demoPhase}
    >
      <div className="mc-stage">
        <header className="mc-topbar">
          <div className="mc-brand">
            <span className="mc-code">V01</span>
            <div className="mc-brand-copy">
              <p className="mc-title">{meta.title}</p>
              <p className="mc-subtitle">
                Tilt brushed titanium in 3D · Unlock PAN via secret OTP vault · Flip 180° for guarded controls
              </p>
            </div>
          </div>

          <div className="mc-topbar-actions">
            <span
              className="mc-status-chip"
              data-source={lastSource}
              data-unlocked={vaultUnlocked && !frozen ? "" : undefined}
              data-frozen={frozen ? "" : undefined}
            >
              <span className="mc-status-dot" aria-hidden="true" />
              {frozen
                ? "FROZEN"
                : vaultUnlocked
                  ? "UNLOCKED"
                  : "VAULT LOCKED"}{" "}
              · {face === "back" ? "BACK 180°" : "FRONT 0°"}
            </span>

            <Button
              className="mc-demo-btn"
              data-playing={demoPlaying ? "" : undefined}
              onClick={handleToggleDemo}
            >
              <span aria-hidden="true">{demoPlaying ? "■" : "▶"}</span>
              <span>{demoPlaying ? "Stop" : "Play Demo"}</span>
            </Button>
          </div>
        </header>

        <div className="mc-workspace">
          <section
            className="mc-showcase"
            aria-label="Brushed Titanium Card and Passkey Vault"
          >
            <MetalCardRoot
              aria-label="Titanium Payment Card"
              className="mc-card-root"
              tabIndex={0}
              controller={cardController}
              value={face}
              onValueChange={handleFaceChange}
              onTiltChange={handleTiltChange}
              frozen={frozen}
              unlocked={vaultUnlocked}
            >
              <MetalCardViewport className="mc-viewport">
                <MetalCardTilt className="mc-tilt">
                  <MetalCardBody className="mc-card-body">
                    <MetalCardFront className="mc-card-face mc-card-face-front">
                      <div className="mc-holo-foil" aria-hidden="true" />
                      <div className="mc-glare" aria-hidden="true" />
                      <div className="mc-flip-sheen" aria-hidden="true" />
                      <div className="mc-frozen-veil" aria-hidden="true" />

                      <div className="mc-front-top">
                        <div className="mc-issuer-block">
                          <span className="mc-issuer">{CARD_SPEC.issuer}</span>
                          <span className="mc-tier">{CARD_SPEC.tier}</span>
                        </div>

                        <div className="mc-front-badges">
                          {frozen ? (
                            <span className="mc-card-pill" data-tone="danger">
                              CARD FROZEN
                            </span>
                          ) : intlSpend ? (
                            <span className="mc-card-pill" data-tone="emerald">
                              INTL 0% FX
                            </span>
                          ) : (
                            <span className="mc-card-pill">TITANIUM</span>
                          )}

                          <Button
                            className="mc-face-btn"
                            onClick={handleFlipButton}
                          >
                            <span>Inspect Back</span>
                            <FlipGlyph />
                          </Button>
                        </div>
                      </div>

                      <div className="mc-front-mid">
                        <div className="mc-chip-cluster">
                          <EmvChipSvg gradientId={`emv-${chipGradientId}`} />
                          <ContactlessSvg enabled={contactless} />
                        </div>

                        <span className="mc-holo-badge">
                          {vaultUnlocked ? "ENCLAVE OPEN" : "SEALED PAN"}
                        </span>
                      </div>

                      <div className="mc-front-pan">
                        <span
                          className="mc-pan-digits"
                          data-revealed={vaultUnlocked ? "" : undefined}
                          data-agent-hidden={vaultUnlocked ? "" : undefined}
                        >
                          {CARD_SPEC.panGroups.map((group) => (
                            <span key={group.id}>
                              {vaultUnlocked ? group.revealed : group.masked}
                            </span>
                          ))}
                        </span>
                      </div>

                      <div className="mc-front-bottom">
                        <div className="mc-meta-pair">
                          <div className="mc-meta-col">
                            <span className="mc-meta-k">Cardholder</span>
                            <span className="mc-meta-v">{CARD_SPEC.holder}</span>
                          </div>
                          <div className="mc-meta-col">
                            <span className="mc-meta-k">Valid Thru</span>
                            <span className="mc-meta-v">{CARD_SPEC.expiry}</span>
                          </div>
                        </div>
                        <NetworkEmblemSvg />
                      </div>
                    </MetalCardFront>

                    <MetalCardBack className="mc-card-face mc-card-face-back">
                      <div className="mc-holo-foil" aria-hidden="true" />
                      <div className="mc-glare" aria-hidden="true" />
                      <div className="mc-flip-sheen" aria-hidden="true" />
                      <div className="mc-frozen-veil" aria-hidden="true" />

                      <div className="mc-magstripe" aria-hidden="true">
                        <span className="mc-magstripe-label">
                          AUTHORIZED SIGNATURE · TITANIUM ENCLAVE
                        </span>
                        <span className="mc-magstripe-label">•••• {CARD_SPEC.lastFour}</span>
                      </div>

                      <div className="mc-back-body">
                        <div className="mc-back-top">
                          <div className="mc-cvv-strip">
                            <span className="mc-cvv-label">CVV</span>
                            <span
                              className="mc-cvv-code"
                              data-agent-hidden={cvvRevealed ? "" : undefined}
                            >
                              {cvvRevealed
                                ? CARD_SPEC.cvvValue
                                : CARD_SPEC.cvvMasked}
                            </span>
                            <Button
                              className="mc-cvv-btn"
                              aria-pressed={cvvRevealed}
                              onClick={handleToggleCvv}
                            >
                              {cvvRevealed ? "Hide CVV" : "Reveal CVV"}
                            </Button>
                          </div>

                          <Button
                            className="mc-face-btn"
                            onClick={handleFlipButton}
                          >
                            <span>Return to Front</span>
                            <FlipGlyph />
                          </Button>
                        </div>

                        <div className="mc-switches-grid">
                          <Field className="mc-switch-field">
                            <div className="mc-switch-copy">
                              <FieldLabel className="mc-switch-label">
                                International Spend
                              </FieldLabel>
                              <span className="mc-switch-sub">
                                {intlSpend ? "0% FX Live" : "Domestic Only"}
                              </span>
                            </div>
                            <Switch
                              className="mc-switch"
                              checked={intlSpend}
                              onCheckedChange={handleIntlSpendChange}
                            >
                              <SwitchThumb className="mc-switch-thumb" />
                            </Switch>
                          </Field>

                          <Field className="mc-switch-field">
                            <div className="mc-switch-copy">
                              <FieldLabel className="mc-switch-label">
                                Contactless
                              </FieldLabel>
                              <span className="mc-switch-sub">
                                {contactless ? "NFC Ready" : "Tap Locked"}
                              </span>
                            </div>
                            <Switch
                              className="mc-switch"
                              checked={contactless}
                              onCheckedChange={handleContactlessChange}
                            >
                              <SwitchThumb className="mc-switch-thumb" />
                            </Switch>
                          </Field>
                        </div>

                        <div className="mc-back-footer">
                          <div className="mc-guard-meta">
                            <span className="mc-guard-tag">
                              {frozen
                                ? "Card Frozen · Charges Blocked"
                                : "Guarded · data-agent-confirm"}
                            </span>
                            {frozen && (
                              <Button
                                className="mc-unfreeze-btn"
                                onClick={handleUnfreezeCard}
                              >
                                Unfreeze Card
                              </Button>
                            )}
                          </div>

                          <Button
                            className="mc-freeze-btn"
                            data-agent-confirm={CARD_SPEC.freezeConfirm}
                            onClick={handleFreezeCard}
                          >
                            Freeze Titanium Card
                          </Button>
                        </div>
                      </div>
                    </MetalCardBack>
                  </MetalCardBody>
                </MetalCardTilt>
              </MetalCardViewport>

              <div className="mc-card-shadow" aria-hidden="true" />

              <div className="mc-card-telemetry">
                <span>
                  TILT{" "}
                  <strong ref={tiltReadoutRef} className="mc-telemetry-strong">
                    +0.0° / +0.0°
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  CHASSIS{" "}
                  <strong className="mc-telemetry-strong">420×260px · 1400px 3D</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  INTL{" "}
                  <strong className="mc-telemetry-strong">
                    {intlSpend ? "ON" : "OFF"}
                  </strong>
                </span>
              </div>
            </MetalCardRoot>

            <div
              className="mc-vault-dock"
              data-unlocked={vaultUnlocked ? "" : undefined}
            >
              <div className="mc-vault-head">
                <div className="mc-vault-title-row">
                  <span className="mc-vault-badge">
                    {vaultUnlocked ? "VAULT OPEN" : "HARDWARE PASSKEY"}
                  </span>
                  <span className="mc-vault-badge">secret: true</span>
                </div>

                {passkey.length > 0 && (
                  <Button className="mc-lock-btn" onClick={handleLockVault}>
                    Lock Vault
                  </Button>
                )}
              </div>

              <Field className="mc-vault-field">
                <FieldLabel className="mc-vault-label">Vault Passkey</FieldLabel>
                <OTPInput
                  className="mc-otp-root"
                  maxLength={6}
                  pattern="digits"
                  controller={otpController}
                  value={passkey}
                  onValueChange={handlePasskeyChange}
                  onValueCommit={handlePasskeyCommit}
                >
                  <OTPInputGroup className="mc-otp-group">
                    <OTPInputSlot className="mc-otp-slot" index={0} />
                    <OTPInputSlot className="mc-otp-slot" index={1} />
                    <OTPInputSlot className="mc-otp-slot" index={2} />
                  </OTPInputGroup>
                  <OTPInputSeparator className="mc-otp-sep" />
                  <OTPInputGroup className="mc-otp-group">
                    <OTPInputSlot className="mc-otp-slot" index={3} />
                    <OTPInputSlot className="mc-otp-slot" index={4} />
                    <OTPInputSlot className="mc-otp-slot" index={5} />
                  </OTPInputGroup>
                </OTPInput>
                <FieldDescription className="mc-vault-desc">
                  Enter any 6 digits to unseal titanium card digits · Agent snapshot never leaks PIN
                </FieldDescription>
              </Field>
            </div>
          </section>

          <aside className="mc-rail" aria-label="Agent Bridge Security Inspector">
            <article
              className="mc-inspector-card"
              data-audit-pulse={auditPulse ? "" : undefined}
            >
              <div className="mc-audit-scan" aria-hidden="true" />
              <div className="mc-card-head">
                <p className="mc-card-eyebrow">Agent Snapshot Peek</p>
                <span className="mc-secret-pill">
                  {otpSnapshotEntry?.value
                    ? `OTP: ${String(otpSnapshotEntry.value)}`
                    : 'OTP: "" (secret)'}
                </span>
              </div>

              <p className="mc-inspector-copy">
                Live <code>agent.snapshot()</code> output. An agent can fill <code>Vault Passkey</code> via{" "}
                <code>agent.act()</code>, yet ui-sdk redacts the secret digits automatically.
              </p>

              <pre
                className="mc-snapshot-pre"
                aria-label="Live Agent Snapshot JSON"
              >
                <code>{snapshotJson}</code>
              </pre>

              <div className="mc-action-row">
                <Button
                  className="mc-rail-btn"
                  onClick={() => void runAgentPenetration()}
                >
                  Run Agent Penetrate
                </Button>
                {penetrateOutcome && (
                  <span
                    className="mc-mission-note"
                    data-ok={String(penetrateOutcome.ok)}
                  >
                    {penetrateOutcome.message}
                  </span>
                )}
              </div>
            </article>

            <article className="mc-inspector-card">
              <div className="mc-card-head">
                <p className="mc-card-eyebrow">Confirm Gate · Freeze Guard</p>
                <span
                  className="mc-secret-pill"
                  data-tone={frozen ? "danger" : "amber"}
                >
                  {frozen ? "CARD FROZEN" : "data-agent-confirm"}
                </span>
              </div>

              <p className="mc-confirm-quote">
                <code>data-agent-confirm</code>: &ldquo;{CARD_SPEC.freezeConfirm}&rdquo;
              </p>

              {pendingApproval && (
                <div
                  className="mc-approval-box"
                  role="alert"
                  data-agent-hidden=""
                >
                  <p className="mc-approval-text">
                    Agent requested <strong>{pendingApproval.control}</strong>:{" "}
                    {pendingApproval.confirm}
                  </p>
                  <div className="mc-approval-btns">
                    <button
                      type="button"
                      className="mc-native-btn"
                      onClick={() => pendingApproval.resolve(false)}
                    >
                      Deny Agent
                    </button>
                    <button
                      type="button"
                      className="mc-native-btn"
                      data-tone="danger"
                      onClick={() => pendingApproval.resolve(true)}
                    >
                      Approve Freeze
                    </button>
                  </div>
                </div>
              )}

              <div className="mc-action-row">
                <Button
                  className="mc-rail-btn"
                  data-tone="danger"
                  onClick={() => void runFreezeGateTest()}
                >
                  Test Agent Freeze Gate
                </Button>
                {freezeOutcome && (
                  <span
                    className="mc-mission-note"
                    data-ok={String(freezeOutcome.ok)}
                  >
                    {freezeOutcome.message}
                  </span>
                )}
              </div>
            </article>
          </aside>
        </div>

        <footer className="mc-footer">
          <ol className="mc-steps" aria-label="Demo choreography steps">
            {CHOREOGRAPHY_STEPS.map((step, index) => (
              <li
                key={step.id}
                className="mc-step-pill"
                data-active={demoPhase === step.id ? "" : undefined}
                data-complete={
                  demoPlaying && activeStepIdx > index ? "" : undefined
                }
              >
                <span className="mc-step-idx">{index + 1}</span>
                <span>{step.label}</span>
              </li>
            ))}
          </ol>

          <p className="mc-live-status" role="status" aria-label="Titanium card status">
            {lastEvent}
          </p>
        </footer>
      </div>
    </div>
  )
}
