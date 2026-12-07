"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  Progress,
  ProgressIndicator,
  ProgressTrack,
} from "@ui-sdk/react/progress"
import { useState } from "react"
import {
  createAirDropIslandController,
  type AirDropChangeReason,
} from "./airdrop-island"
import {
  AIRDROP_FILES,
  DEMO_STEPS,
  INCOMING_PEER,
  RING_RADIUS,
  type AirDropFileKind,
  type AirDropPhase,
  type DemoStage,
} from "./data"
import {
  AirDropIslandCard,
  AirDropIslandDropzone,
  AirDropIslandGhost,
  AirDropIslandRoot,
  AirDropIslandShell,
  AirDropIslandStage,
  AirDropIslandTray,
} from "./parts"
import "./styles.css"

export const meta = {
  id: "25-di-airdrop",
  number: "I03",
  title: "Dynamic Island · AirDrop Beam",
  subtitle:
    "Monochrome AirDrop proximity radar Dynamic Island where physical developer file cards drag upward into the drop halo, charge a circular radial progress ring from 0% to 100%, and handle incoming Accept/Decline prompts.",
  inspiredBy: "Apple AirDrop · NameDrop Proximity",
  uiSdkBehaviors: [
    "definePrimitive",
    "createChange",
    "createRovingFocus",
    "announce",
    "Button",
    "Progress",
    "data-agent-confirm",
  ],
  agentHighlight:
    "Exposes sendFile, receiveIncoming, acceptTransfer, declineTransfer, playDemo, and stopDemo directly on the airdrop-island primitive while gating the incoming Accept button behind data-agent-confirm.",
}

function RadarIcon() {
  return (
    <svg
      className="airdrop-radar-glyph"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none" />
      <path d="M8.4 15.6a5.1 5.1 0 1 1 7.2 0" />
      <path d="M5.6 18.4a9.1 9.1 0 1 1 12.8 0" />
    </svg>
  )
}

function UploadBeamIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10 15V4.5" />
      <path d="M5.75 8.75 10 4.5l4.25 4.25" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg
      className="airdrop-ring-check"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m4.5 10.5 3.6 3.6 7.4-7.8" />
    </svg>
  )
}

function FileKindIcon({ kind }: { kind: AirDropFileKind }) {
  if (kind === "figma") {
    return (
      <svg
        width="15"
        height="15"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        aria-hidden="true"
      >
        <rect x="3" y="2" width="4.5" height="4" rx="1.5" />
        <rect x="8.5" y="2" width="4.5" height="4" rx="1.5" />
        <rect x="3" y="6" width="4.5" height="4" rx="1.5" />
        <circle cx="10.75" cy="8" r="2" />
        <path d="M3 10h4.5v2a2 2 0 1 1-4.5 0v-2Z" />
      </svg>
    )
  }
  if (kind === "trace") {
    return (
      <svg
        width="15"
        height="15"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M2 10.5h2.6l1.7-5 2.6 7.2 1.7-4.2H14" />
      </svg>
    )
  }
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 2 13.5 5.2v5.6L8 14l-5.5-3.2V5.2L8 2Z" />
      <path d="M8 14V8.4m0 0L13.5 5.2M8 8.4 2.5 5.2" />
    </svg>
  )
}

const PHASE_LABELS: Record<AirDropPhase, string> = {
  idle: "STANDBY",
  pinging: "RADAR PING",
  incoming: "INCOMING REQUEST",
  sending: "BEAMING FILE",
  receiving: "RECEIVING FILE",
  verified: "TRANSFER VERIFIED ✓",
  declined: "DECLINED",
}

const STEP_INDEX: Record<Exclude<DemoStage, null>, number> = {
  "radar-ping": 0,
  "incoming-request": 1,
  beaming: 2,
  verified: 3,
  collapse: 4,
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [islandController] = useState(() => createAirDropIslandController())
  const [lastSource, setLastSource] = useState("ready")
  const [runningAgentBeam, setRunningAgentBeam] = useState(false)

  const handlePhaseChange = (
    _nextPhase: AirDropPhase,
    details: ChangeDetails<AirDropChangeReason>
  ) => {
    setLastSource(details.source)
  }

  const handleAgentBeamDemo = async () => {
    if (runningAgentBeam) return
    setRunningAgentBeam(true)
    try {
      await agent.act({
        steps: [
          {
            ref: "AirDrop Dynamic Island",
            action: "sendFile",
            args: ["design-tokens"],
          },
        ],
      })
    } finally {
      setRunningAgentBeam(false)
    }
  }

  return (
    <div className="demo-di-airdrop">
      <AirDropIslandRoot
        aria-label="AirDrop Dynamic Island"
        defaultPhase="idle"
        controller={islandController}
        onPhaseChange={handlePhaseChange}
      >
        {(rootState) => {
          const activeStepIdx = rootState.demoStage
            ? STEP_INDEX[rootState.demoStage]
            : -1
          return (
            <AirDropIslandStage className="airdrop-stage">
              <header className="airdrop-stage-header">
                <div className="airdrop-header-left">
                  <p className="airdrop-eyebrow">
                    I03 · AirDrop Radar &amp; File Beam
                  </p>
                  <p className="airdrop-hint">
                    Drag any file card upward into the Dynamic Island drop halo ·
                    or run the choreographed beam sequence
                  </p>
                </div>

                <div className="airdrop-header-right">
                  <Button
                    className="airdrop-secondary-btn airdrop-agent-btn"
                    data-agent-hidden=""
                    disabled={runningAgentBeam}
                    onClick={handleAgentBeamDemo}
                  >
                    Agent: Beam
                  </Button>
                  <span
                    className="airdrop-status-chip"
                    data-phase={rootState.phase}
                    data-source={lastSource}
                  >
                    <span className="airdrop-status-dot" aria-hidden="true" />
                    <span>{PHASE_LABELS[rootState.phase]}</span>
                    {rootState.transferCount > 0 ? (
                      <span>· {rootState.transferCount} ok</span>
                    ) : null}
                  </span>
                </div>
              </header>

              <div className="airdrop-arena">
                <AirDropIslandDropzone className="airdrop-dropzone">
                  <div className="airdrop-radar-field" aria-hidden="true">
                    <span className="airdrop-radar-ring" data-ring="1" />
                    <span className="airdrop-radar-ring" data-ring="2" />
                    <span className="airdrop-radar-ring" data-ring="3" />
                    <span className="airdrop-radar-ring" data-ring="4" />
                    <span className="airdrop-radar-pulse" data-wave="1" />
                    <span className="airdrop-radar-pulse" data-wave="2" />
                    <span className="airdrop-radar-pulse" data-wave="3" />
                    <span className="airdrop-radar-sweep" />
                    <span className="airdrop-drop-halo" />
                  </div>

                  <AirDropIslandShell className="airdrop-island">
                    {(islandState) => {
                      const draggedFile = islandState.draggingFileId
                        ? AIRDROP_FILES.find(
                            (f) => f.id === islandState.draggingFileId
                          )
                        : null

                      if (islandState.dropHot && draggedFile) {
                        return (
                          <div className="airdrop-drop-ready">
                            <span
                              className="airdrop-drop-icon-ring"
                              aria-hidden="true"
                            >
                              <UploadBeamIcon />
                            </span>
                            <div className="airdrop-drop-copy">
                              <span className="airdrop-drop-kicker">
                                Release to Beam
                              </span>
                              <span className="airdrop-drop-sub">
                                {draggedFile.name} · {draggedFile.size} →{" "}
                                {INCOMING_PEER.name}
                              </span>
                            </div>
                          </div>
                        )
                      }

                      if (islandState.phase === "incoming") {
                        const sender = islandState.senderName ?? INCOMING_PEER.name
                        return (
                          <div className="airdrop-incoming-card">
                            <div className="airdrop-incoming-top">
                              <span
                                className="airdrop-amber-badge"
                                aria-hidden="true"
                              >
                                {INCOMING_PEER.initials}
                              </span>
                              <div className="airdrop-incoming-copy">
                                <span className="airdrop-incoming-eyebrow">
                                  Incoming AirDrop
                                </span>
                                <span className="airdrop-incoming-sender">
                                  {sender}
                                </span>
                                <span className="airdrop-incoming-file">
                                  {islandState.activeFileName} ·{" "}
                                  {islandState.activeFileSize}
                                </span>
                              </div>
                            </div>

                            <div className="airdrop-incoming-actions">
                              <Button
                                className="airdrop-btn-decline"
                                onClick={(event) => {
                                  islandController.declineTransfer({
                                    event: event.nativeEvent,
                                    reason: "decline-press",
                                  })
                                }}
                              >
                                Decline
                              </Button>
                              <Button
                                className="airdrop-btn-accept"
                                data-agent-confirm={`Accept incoming AirDrop transfer from ${sender}`}
                                onClick={(event) => {
                                  islandController.acceptTransfer({
                                    event: event.nativeEvent,
                                    reason: "accept-press",
                                  })
                                }}
                              >
                                Accept
                              </Button>
                            </div>
                          </div>
                        )
                      }

                      if (
                        islandState.phase === "sending" ||
                        islandState.phase === "receiving" ||
                        islandState.phase === "verified"
                      ) {
                        const isVerified = islandState.phase === "verified"
                        const kicker = isVerified
                          ? "Transfer Complete"
                          : islandState.direction === "outbound"
                            ? `Sending · ${islandState.senderName ?? INCOMING_PEER.name}`
                            : `Receiving · ${islandState.senderName ?? INCOMING_PEER.name}`

                        return (
                          <>
                            <div className="airdrop-transfer-row">
                              <div className="airdrop-transfer-info">
                                <div className="airdrop-verified-head">
                                  <span className="airdrop-transfer-kicker">
                                    {kicker}
                                  </span>
                                  {isVerified ? (
                                    <span className="airdrop-verified-badge">
                                      Received ✓
                                    </span>
                                  ) : null}
                                </div>
                                <span className="airdrop-transfer-name">
                                  {islandState.activeFileName}
                                </span>
                                <span className="airdrop-transfer-sub">
                                  {islandState.activeFileSize} ·{" "}
                                  {isVerified
                                    ? (islandState.activeFileChecksum ??
                                      "Verified")
                                    : INCOMING_PEER.radio}
                                </span>
                              </div>

                              <div className="airdrop-ring-wrap">
                                <svg
                                  className="airdrop-ring-svg"
                                  viewBox="0 0 44 44"
                                  aria-hidden="true"
                                >
                                  <circle
                                    className="airdrop-ring-track"
                                    cx="22"
                                    cy="22"
                                    r={RING_RADIUS}
                                  />
                                  <circle
                                    className="airdrop-ring-fill"
                                    cx="22"
                                    cy="22"
                                    r={RING_RADIUS}
                                  />
                                </svg>
                                {isVerified ? (
                                  <CheckIcon />
                                ) : (
                                  <span className="airdrop-ring-pct">
                                    {islandState.progress}%
                                  </span>
                                )}
                              </div>
                            </div>

                            <Progress
                              className="airdrop-progress-bar"
                              aria-label="Transfer Progress"
                              value={islandState.progress}
                              min={0}
                              max={100}
                            >
                              <ProgressTrack className="airdrop-progress-track">
                                <ProgressIndicator className="airdrop-progress-indicator" />
                              </ProgressTrack>
                            </Progress>
                          </>
                        )
                      }

                      if (islandState.phase === "pinging") {
                        return (
                          <div className="airdrop-compact-row">
                            <span className="airdrop-compact-lead">
                              <RadarIcon />
                              <span className="airdrop-compact-title">
                                Radar Ping · Scanning
                              </span>
                            </span>
                            <span className="airdrop-peer-pill">
                              <span
                                className="airdrop-peer-dot"
                                aria-hidden="true"
                              />
                              <span>{INCOMING_PEER.radio}</span>
                            </span>
                          </div>
                        )
                      }

                      if (islandState.phase === "declined") {
                        return (
                          <div className="airdrop-compact-row">
                            <span className="airdrop-compact-lead">
                              <RadarIcon />
                              <span className="airdrop-compact-title">
                                Transfer Declined
                              </span>
                            </span>
                            <span className="airdrop-compact-meta">
                              Maya&apos;s MacBook Pro
                            </span>
                          </div>
                        )
                      }

                      return (
                        <div className="airdrop-compact-row">
                          <span className="airdrop-compact-lead">
                            <RadarIcon />
                            <span className="airdrop-compact-title">
                              AirDrop
                            </span>
                          </span>
                          <span className="airdrop-peer-pill">
                            <span
                              className="airdrop-peer-dot"
                              aria-hidden="true"
                            />
                            <span>
                              {islandState.draggingFileId
                                ? "Drop here ↑"
                                : `Maya · ${INCOMING_PEER.distance}`}
                            </span>
                          </span>
                        </div>
                      )
                    }}
                  </AirDropIslandShell>
                </AirDropIslandDropzone>

                <div className="airdrop-beam-guide" aria-hidden="true">
                  <span className="airdrop-beam-line" />
                </div>
              </div>

              <div className="airdrop-controls-bar">
                <Button
                  className="airdrop-play-btn"
                  data-running={rootState.demoRunning ? "" : undefined}
                  onClick={(event) => {
                    if (rootState.demoRunning) {
                      islandController.stopDemo({
                        event: event.nativeEvent,
                        reason: "demo-stop",
                      })
                    } else {
                      islandController.playDemo({
                        event: event.nativeEvent,
                        reason: "demo-step",
                      })
                    }
                  }}
                >
                  {rootState.demoRunning ? "■ Stop" : "▶ Play Demo"}
                </Button>

                <Button
                  className="airdrop-secondary-btn"
                  onClick={(event) => {
                    islandController.receiveIncoming(undefined, {
                      event: event.nativeEvent,
                      reason: "incoming-trigger",
                    })
                  }}
                >
                  Incoming AirDrop
                </Button>

                <div
                  className="airdrop-step-rail"
                  aria-label="Demo choreography sequence"
                >
                  {DEMO_STEPS.map((step, index) => (
                    <span
                      key={step.id}
                      className="airdrop-step-item"
                      data-active={
                        rootState.demoStage === step.id ? "" : undefined
                      }
                      data-done={
                        activeStepIdx > index ? "" : undefined
                      }
                    >
                      {step.label}
                    </span>
                  ))}
                </div>
              </div>

              <section className="airdrop-desk" aria-label="Developer File Desk">
                <div className="airdrop-desk-head">
                  <span className="airdrop-desk-label">
                    Beamable Assets · Grab &amp; Drag Upward
                  </span>
                  <span className="airdrop-desk-meta">
                    {rootState.lastReceipt
                      ? `Last verified: ${rootState.lastReceipt}`
                      : `Target: ${INCOMING_PEER.name} · ${INCOMING_PEER.distance}`}
                  </span>
                </div>

                <AirDropIslandTray
                  className="airdrop-tray"
                  aria-label="AirDrop File Cards"
                >
                  {AIRDROP_FILES.map((file) => (
                    <AirDropIslandCard
                      key={file.id}
                      value={file.id}
                      className="airdrop-card"
                    >
                      {(cardState) => (
                        <>
                          <div className="airdrop-card-top">
                            <span className="airdrop-file-badge">
                              <span className="airdrop-file-icon">
                                <FileKindIcon kind={file.kind} />
                              </span>
                              <span className="airdrop-file-ext">
                                {file.ext}
                              </span>
                            </span>
                            {cardState.sent ? (
                              <span className="airdrop-card-sent">Sent ✓</span>
                            ) : (
                              <span className="airdrop-card-drag-cue">
                                ↑ Beam
                              </span>
                            )}
                          </div>
                          <span className="airdrop-card-name">{file.name}</span>
                          <div className="airdrop-card-foot">
                            <span>{file.detail}</span>
                            <span className="airdrop-card-size">
                              {file.size}
                            </span>
                          </div>
                        </>
                      )}
                    </AirDropIslandCard>
                  ))}
                </AirDropIslandTray>
              </section>

              <AirDropIslandGhost className="airdrop-ghost">
                {(ghostState) =>
                  ghostState.draggingFile ? (
                    <>
                      <span className="airdrop-file-icon">
                        <FileKindIcon kind={ghostState.draggingFile.kind} />
                      </span>
                      <span className="airdrop-ghost-meta">
                        <span className="airdrop-ghost-name">
                          {ghostState.draggingFile.name}
                        </span>
                        <span className="airdrop-ghost-size">
                          {ghostState.dropHot
                            ? "Release to beam into Island"
                            : `${ghostState.draggingFile.size} · Drag to Island ↑`}
                        </span>
                      </span>
                    </>
                  ) : null
                }
              </AirDropIslandGhost>
            </AirDropIslandStage>
          )
        }}
      </AirDropIslandRoot>
    </div>
  )
}
