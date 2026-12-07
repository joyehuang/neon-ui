"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  createHistory,
  describeEntry,
  type HistoryEntry,
} from "@ui-sdk/react/history"
import { useEffect, useRef, useState, type JSX } from "react"
import {
  computeCheckoutState,
  computeFrameDiff,
  DEFAULT_FRAME_INDEX,
  formatFrameNumber,
  INITIAL_FRAMES,
  REGRESSION_FRAME_ID,
  type CheckoutCardState,
  type TimelineFrame,
} from "./data"
import {
  TimeScrubberMarker,
  TimeScrubberPlayhead,
  TimeScrubberRoot,
  TimeScrubberRuler,
} from "./parts"
import "./styles.css"
import {
  createTimeScrubberController,
  type TimelineBranchStatus,
} from "./time-scrubber"

export const meta = {
  id: "22-time-scrub",
  number: "X5",
  title: "Agent Time-Travel · Scrubber",
  subtitle:
    "Precision horizontal tape-deck scrubber across 12 Human & Agent revisions of a live Checkout Card, with frame-by-frame UI preview, exact code diffs, surgical agent-only cherry-undo, and playhead forking.",
  inspiredBy: "Teenage Engineering TP-7 · Final Cut Pro · Loom",
  uiSdkBehaviors: [
    "definePrimitive",
    "bindDrag",
    "createUndoStack",
    "createHistory",
    "createAgent",
  ],
  agentHighlight:
    "In 1 agent.act() call, seek straight to Frame 08 where a padding & validation regression landed, synthesize a verified patch frame (Frame 13), and land the playhead on the restored green state.",
} as const

type AgentRunStatus = {
  busy: boolean
  message: string
  tone: "idle" | "agent" | "error"
}

function CheckoutPreview({ state }: { state: CheckoutCardState }): JSX.Element {
  return (
    <div
      className="ts-checkout"
      data-tone={state.themeTone}
      data-density={state.density}
      data-focus-ring={state.focusRingStyle}
      data-regression={state.regressionActive ? "" : undefined}
      aria-label="Live Checkout Card Preview"
    >
      {state.regressionActive ? (
        <div className="ts-regression-ribbon" role="status">
          <span className="ts-regression-dot" aria-hidden="true" />
          <span>REGRESSION · 0px PADDING &amp; BROKEN VALIDATION</span>
        </div>
      ) : null}

      <div className="ts-checkout-head">
        <div className="ts-checkout-plan">
          <span className="ts-checkout-eyebrow">{state.title}</span>
          <strong className="ts-checkout-plan-name">{state.planName}</strong>
          <span className="ts-checkout-cycle">{state.billingCycle}</span>
        </div>
        <div className="ts-checkout-price">{state.priceLabel}</div>
      </div>

      {state.showValidationBadge ? (
        <div
          className="ts-validation-pill"
          data-status={state.validationStatus}
        >
          <span className="ts-validation-glyph" aria-hidden="true">
            {state.validationStatus === "verified" ? "✓" : "!"}
          </span>
          <span>{state.validationLabel}</span>
        </div>
      ) : null}

      {state.showExpressPay ? (
        <div className="ts-express-rail" aria-hidden="true">
          <span className="ts-express-glyph">⌘</span>
          <span>{state.expressLabel}</span>
        </div>
      ) : null}

      <div className="ts-card-fields" data-focus-ring={state.focusRingStyle}>
        <div className="ts-card-field ts-card-number">
          <span className="ts-field-cap">CARD NUMBER</span>
          <span className="ts-field-val">•••• •••• •••• 4242</span>
        </div>
        <div className="ts-card-split">
          <div className="ts-card-field">
            <span className="ts-field-cap">EXP</span>
            <span className="ts-field-val">09 / 29</span>
          </div>
          <div className="ts-card-field">
            <span className="ts-field-cap">CVC</span>
            <span className="ts-field-val">842</span>
          </div>
        </div>
      </div>

      {state.showCouponRow ? (
        <div className="ts-promo-row">
          <span className="ts-promo-code">{state.couponCode}</span>
          <span className="ts-promo-savings">{state.discountLabel}</span>
        </div>
      ) : null}

      <div className="ts-checkout-cta" data-accent={state.ctaAccent}>
        {state.ctaLabel}
      </div>

      {state.showSecuritySeal ? (
        <div className="ts-security-seal">
          <span className="ts-seal-dot" aria-hidden="true" />
          <span>256-bit TLS · PCI-DSS L1 · Focus Ring: {state.focusRingStyle}</span>
        </div>
      ) : null}
    </div>
  )
}

function branchLabel(status: TimelineBranchStatus): string {
  switch (status) {
    case "cherry-pruned":
      return "HUMAN-ONLY"
    case "forked":
      return "FORK BRANCH"
    case "patched":
      return "PATCHED · F13"
    default:
      return "MAIN TAPE"
  }
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}): JSX.Element {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [controller] = useState(() => createTimeScrubberController())
  const deckRef = useRef<HTMLDivElement | null>(null)
  const [playingState, setPlayingState] = useState(false)
  const [historyEntries, setHistoryEntries] = useState<readonly HistoryEntry[]>([])
  const [agentStatus, setAgentStatus] = useState<AgentRunStatus>({
    busy: false,
    message: "",
    tone: "idle",
  })

  useEffect(() => {
    const history = createHistory(agent, {
      within: () => deckRef.current,
      keys: ["frames", "currentIndex", "playing"],
      coalesce: true,
    })
    const sync = () => {
      setHistoryEntries([...history.entries()])
    }
    const unsub = history.subscribe(sync)
    sync()
    return () => {
      unsub()
      history.destroy()
    }
  }, [agent])

  useEffect(() => {
    if (!playingState) return
    const timer = window.setInterval(() => {
      const moved = controller.stepFrame(1)
      if (!moved) {
        controller.togglePlayback()
      }
    }, 520)
    return () => window.clearInterval(timer)
  }, [playingState, controller])

  const handleJumpAndPatch = async () => {
    if (agentStatus.busy) return
    setAgentStatus({
      busy: true,
      message: "Agent seeking Frame 08 & synthesizing Patch 13...",
      tone: "agent",
    })
    const result = await agent.act({
      steps: [
        {
          ref: "Time-Travel Scrubber",
          action: "seekFrame",
          args: [REGRESSION_FRAME_ID],
        },
        {
          ref: "Time-Travel Scrubber",
          action: "patchRegression",
          args: [],
        },
      ],
    })
    if (result.ok) {
      setAgentStatus({
        busy: false,
        message: "1 agent.act() call: audited Frame 08 -> committed Frame 13 (fix: restore validation).",
        tone: "agent",
      })
    } else {
      setAgentStatus({
        busy: false,
        message: result.error?.message ?? "Agent patch failed.",
        tone: "error",
      })
    }
  }

  return (
    <div className="demo-time-scrub" ref={deckRef}>
      <TimeScrubberRoot
        className="ts-chassis"
        aria-label="Time-Travel Scrubber"
        controller={controller}
        defaultFrames={INITIAL_FRAMES as TimelineFrame[]}
        defaultCurrentIndex={DEFAULT_FRAME_INDEX}
        defaultPlaying={false}
        onPlayingChange={(nextPlaying) => {
          setPlayingState(nextPlaying)
        }}
      >
        {(scrubber) => {
          const frames = scrubber.frames
          const currentIndex = scrubber.currentIndex
          const currentFrame = frames[currentIndex] ?? frames[0]
          const prevFrame = currentIndex > 0 ? frames[currentIndex - 1] : null
          const checkoutState = computeCheckoutState(frames, currentIndex)
          const diff = computeFrameDiff(frames, currentIndex)
          const activeAgentCount = frames.filter((f) => f.source === "agent").length
          const activeHumanCount = frames.filter((f) => f.source === "human").length
          const ledTone = checkoutState.regressionActive
            ? "error"
            : currentFrame?.kind === "patch"
              ? "patched"
              : scrubber.playing || scrubber.scrubbing
                ? "active"
                : "idle"

          const latestHistory = historyEntries[historyEntries.length - 1]

          return (
            <>
              <header className="ts-fascia">
                <div className="ts-fascia-brand">
                  <span
                    className="ts-led"
                    data-tone={ledTone}
                    aria-hidden="true"
                  />
                  <span className="ts-model-badge">TP-7 // X5</span>
                  <h2 className="ts-title">AGENT TIME-TRAVEL · TAPE DECK</h2>
                </div>

                <div className="ts-oled-strip" role="status" aria-label="Playhead Telemetry">
                  <span className="ts-oled-frame">
                    F{currentFrame ? formatFrameNumber(currentFrame.indexNumber) : "00"}
                    <span className="ts-oled-dim">
                      /{String(frames.length).padStart(2, "0")}
                    </span>
                  </span>
                  <span className="ts-oled-sep" aria-hidden="true">·</span>
                  <span className="ts-oled-tc">
                    {currentFrame?.timecode ?? "00:00:00"}
                  </span>
                  <span className="ts-oled-sep" aria-hidden="true">·</span>
                  <span
                    className="ts-oled-source"
                    data-source={currentFrame?.source ?? "human"}
                  >
                    {currentFrame?.source === "agent" ? "AGENT" : "HUMAN"}
                  </span>
                  <span className="ts-oled-branch" data-branch={scrubber.branchStatus}>
                    {branchLabel(scrubber.branchStatus)}
                  </span>
                </div>

                <div className="ts-fascia-actions">
                  <Button
                    className="ts-btn-agent"
                    onClick={handleJumpAndPatch}
                    disabled={agentStatus.busy}
                    focusableWhenDisabled
                  >
                    Agent: Jump to Regression &amp; Patch
                  </Button>
                </div>
              </header>

              <section className="ts-stage" aria-label="Revision Preview and Code Diff">
                <article className="ts-stage-card ts-preview-card">
                  <div className="ts-card-bar">
                    <div className="ts-card-bar-left">
                      <span className="ts-card-kicker">LIVE PREVIEW</span>
                      <span className="ts-card-file">CheckoutCard.tsx</span>
                    </div>
                    <div className="ts-card-bar-right">
                      <span
                        className="ts-health-chip"
                        data-health={
                          checkoutState.regressionActive
                            ? "broken"
                            : currentFrame?.kind === "patch"
                              ? "patched"
                              : "healthy"
                        }
                      >
                        {checkoutState.regressionActive
                          ? "REGRESSION · F08"
                          : currentFrame?.kind === "patch"
                            ? "VERIFIED · PATCH 13"
                            : "HEALTHY"}
                      </span>
                      <span
                        className="ts-author-chip"
                        data-source={currentFrame?.source ?? "human"}
                      >
                        {currentFrame?.source === "agent" ? "AGENT" : "HUMAN"} ·{" "}
                        {currentFrame?.author ?? "Unknown"}
                      </span>
                    </div>
                  </div>

                  <div className="ts-preview-canvas">
                    <CheckoutPreview state={checkoutState} />
                  </div>

                  <div className="ts-card-footer">
                    <span
                      className="ts-commit-badge"
                      data-source={currentFrame?.source ?? "human"}
                      data-kind={currentFrame?.kind ?? "normal"}
                    >
                      F{currentFrame ? formatFrameNumber(currentFrame.indexNumber) : "00"}
                    </span>
                    <div className="ts-commit-copy">
                      <strong className="ts-commit-title">
                        {currentFrame?.commitLabel ?? "No frame"}
                      </strong>
                      <span className="ts-commit-summary">
                        {currentFrame?.summary ?? ""}
                      </span>
                    </div>
                  </div>
                </article>

                <article className="ts-stage-card ts-diff-card">
                  <div className="ts-card-bar">
                    <div className="ts-card-bar-left">
                      <span className="ts-card-kicker">LIVE FRAME DIFF</span>
                      <span className="ts-card-file">
                        {prevFrame
                          ? `F${formatFrameNumber(prevFrame.indexNumber)} → F${formatFrameNumber(currentFrame.indexNumber)}`
                          : `BASE → F${currentFrame ? formatFrameNumber(currentFrame.indexNumber) : "01"}`}
                      </span>
                    </div>
                    <div className="ts-card-bar-right">
                      <span className="ts-diff-stat ts-diff-add">
                        +{diff.addedCount}
                      </span>
                      <span className="ts-diff-stat ts-diff-del">
                        -{diff.removedCount}
                      </span>
                      <span className="ts-tape-counts">
                        {activeHumanCount}H · {activeAgentCount}A
                      </span>
                    </div>
                  </div>

                  <div
                    className="ts-diff-viewport"
                    role="region"
                    aria-label="CheckoutCard Frame Diff"
                  >
                    {diff.lines.map((line) => (
                      <div
                        key={line.id}
                        className="ts-diff-line"
                        data-kind={line.kind}
                      >
                        <span className="ts-diff-ln" aria-hidden="true">
                          {line.lineNumber ?? ""}
                        </span>
                        <span className="ts-diff-sign" aria-hidden="true">
                          {line.kind === "added"
                            ? "+"
                            : line.kind === "removed"
                              ? "−"
                              : " "}
                        </span>
                        <code className="ts-diff-code">{line.text}</code>
                      </div>
                    ))}
                  </div>

                  <div className="ts-card-footer ts-telemetry-footer">
                    <span className="ts-telemetry-note" data-tone={agentStatus.tone}>
                      {agentStatus.message || scrubber.lastActionNote}
                    </span>
                    <span className="ts-history-pill" title={latestHistory ? describeEntry(latestHistory) : undefined}>
                      History {historyEntries.length}
                    </span>
                  </div>
                </article>
              </section>

              <section className="ts-deck" aria-label="Precision Tape Scrubber Console">
                <div className="ts-controls">
                  <div className="ts-transport-group">
                    <Button
                      className="ts-keycap ts-keycap-icon"
                      aria-label="Step Back"
                      onClick={() => controller.stepFrame(-1)}
                      disabled={currentIndex <= 0}
                      focusableWhenDisabled
                    >
                      ◀
                    </Button>
                    <Button
                      className="ts-keycap ts-keycap-play"
                      aria-label="Playback Toggle"
                      data-playing={scrubber.playing ? "" : undefined}
                      onClick={() => controller.togglePlayback()}
                    >
                      {scrubber.playing ? "❚❚ Pause" : "▶ Replay"}
                    </Button>
                    <Button
                      className="ts-keycap ts-keycap-icon"
                      aria-label="Step Forward"
                      onClick={() => controller.stepFrame(1)}
                      disabled={currentIndex >= frames.length - 1}
                      focusableWhenDisabled
                    >
                      ▶
                    </Button>
                    <span
                      className="ts-scrub-state"
                      data-scrubbing={scrubber.scrubbing ? "" : undefined}
                    >
                      {scrubber.scrubbing
                        ? `SCRUB ${Math.round(scrubber.scrubPct)}%`
                        : scrubber.playing
                          ? "REPLAYING TAPE"
                          : `FRAME ${currentFrame ? formatFrameNumber(currentFrame.indexNumber) : "00"}`}
                    </span>
                  </div>

                  <div className="ts-ops-group">
                    <Button
                      className="ts-keycap ts-keycap-surgical"
                      onClick={() => {
                        setAgentStatus({ busy: false, message: "", tone: "idle" })
                        controller.cherryUndoAgent()
                      }}
                      disabled={activeAgentCount === 0}
                      focusableWhenDisabled
                    >
                      Cherry-Undo Agent Steps ({activeAgentCount})
                    </Button>
                    <Button
                      className="ts-keycap"
                      onClick={() => {
                        setAgentStatus({ busy: false, message: "", tone: "idle" })
                        controller.forkFromFrame()
                      }}
                    >
                      Fork from Frame
                    </Button>
                    <Button
                      className="ts-keycap"
                      onClick={() => {
                        setAgentStatus({ busy: false, message: "", tone: "idle" })
                        controller.undo()
                      }}
                      disabled={!scrubber.canUndo}
                      focusableWhenDisabled
                    >
                      Undo Timeline Edit
                    </Button>
                    <Button
                      className="ts-keycap"
                      onClick={() => {
                        setAgentStatus({ busy: false, message: "", tone: "idle" })
                        controller.resetTimeline()
                      }}
                    >
                      Reset Tape Deck
                    </Button>
                  </div>
                </div>

                <div className="ts-ruler-bay">
                  <TimeScrubberRuler className="ts-ruler">
                    <div className="ts-ruler-ticks" aria-hidden="true" />
                    <div className="ts-tape-groove" aria-hidden="true">
                      <div className="ts-tape-fill" />
                    </div>

                    <TimeScrubberPlayhead
                      className="ts-playhead"
                      aria-label="Timeline Playhead"
                    >
                      <span className="ts-playhead-cap" aria-hidden="true">
                        <span className="ts-playhead-grip" />
                        <span className="ts-playhead-num">
                          {currentFrame
                            ? formatFrameNumber(currentFrame.indexNumber)
                            : "00"}
                        </span>
                      </span>
                      <span className="ts-playhead-needle" aria-hidden="true" />
                    </TimeScrubberPlayhead>

                    <div className="ts-pins-layer">
                      {frames.map((frame) => (
                        <TimeScrubberMarker
                          key={frame.id}
                          value={frame.id}
                          className="ts-pin"
                        >
                          <span className="ts-pin-flag" aria-hidden="true">
                            {frame.kind === "regression"
                              ? "!"
                              : frame.kind === "patch"
                                ? "✓"
                                : frame.kind === "fork"
                                  ? "⑂"
                                  : ""}
                          </span>
                          <span className="ts-pin-head" aria-hidden="true" />
                          <span className="ts-pin-stem" aria-hidden="true" />
                          <span className="ts-pin-num">
                            {formatFrameNumber(frame.indexNumber)}
                          </span>
                        </TimeScrubberMarker>
                      ))}
                    </div>
                  </TimeScrubberRuler>
                </div>

                <div className="ts-legend">
                  <div className="ts-legend-items">
                    <span className="ts-legend-item">
                      <span className="ts-swatch ts-swatch-human" aria-hidden="true" />
                      Human ({activeHumanCount})
                    </span>
                    <span className="ts-legend-item">
                      <span className="ts-swatch ts-swatch-agent" aria-hidden="true" />
                      Agent ({activeAgentCount})
                    </span>
                    <span className="ts-legend-item">
                      <span className="ts-swatch ts-swatch-regression" aria-hidden="true" />
                      Regression (F08)
                    </span>
                    <span className="ts-legend-item">
                      <span className="ts-swatch ts-swatch-patch" aria-hidden="true" />
                      Verified Patch
                    </span>
                    {scrubber.revertedAgentCount > 0 ? (
                      <span className="ts-reverted-pill">
                        {scrubber.revertedAgentCount} agent edits cherry-reverted
                      </span>
                    ) : null}
                  </div>
                  <span className="ts-key-hint">
                    Drag ruler · Wheel scrub · ←/→ Arrows · Home/End · Space Replay
                  </span>
                </div>
              </section>
            </>
          )
        }}
      </TimeScrubberRoot>
    </div>
  )
}
