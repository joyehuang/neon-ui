"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Toggle } from "@ui-sdk/react/toggle"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import {
  ALL_MEMBER_IDS,
  DEMO_BEATS,
  DEMO_FINISH_MS,
  HUDDLE_MEMBERS,
  LEAVE_CONFIRM_MESSAGE,
  findMember,
  type HuddlePhase,
  type MemberId,
} from "./data"
import {
  PresenceIslandCapsule,
  PresenceIslandCollapse,
  PresenceIslandMember,
  PresenceIslandPanel,
  PresenceIslandRoot,
  PresenceIslandRoster,
  PresenceIslandTrigger,
} from "./parts"
import {
  createPresenceIslandController,
  type PresenceChangeReason,
} from "./presence-island"
import "./styles.css"

export type GalleryAgent = ReturnType<typeof createAgent>

export const meta = {
  id: "29-di-presence",
  number: "I07",
  title: "Dynamic Island · Live Huddle",
  subtitle:
    "Figma & Slack-inspired multiplayer Dynamic Island with stacked speaking avatars in a 254×44 pill that morphs into a 468×236 live huddle with follow-cursor spotlight, voice rings, mic mute, and screen share.",
  inspiredBy: "Figma Multiplayer · Slack Huddle · Dynamic Island",
  uiSdkBehaviors: [
    "definePrimitive (reveals: true)",
    "createRovingFocus",
    "Toggle",
    "Switch",
    "Button",
    "data-agent-confirm",
    "createAgent",
  ],
  agentHighlight:
    "1 agent.act() call penetrates the collapsed 254×44 Dynamic Island via reveals: true to toggle Share Screen or Mic Mute, while data-agent-confirm gates Leave Huddle.",
} as const

type PendingApproval = {
  readonly control: string
  readonly confirm: string
  readonly resolve: (approved: boolean) => void
}

const formatElapsed = (totalSeconds: number) => {
  const mm = String(Math.floor(totalSeconds / 60)).padStart(2, "0")
  const ss = String(totalSeconds % 60).padStart(2, "0")
  return `${mm}:${ss}`
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [controller] = useState(() => createPresenceIslandController())
  const [expanded, setExpanded] = useState<boolean>(false)
  const [phase, setPhase] = useState<HuddlePhase>("huddle")
  const [joinedIds, setJoinedIds] =
    useState<readonly MemberId[]>(ALL_MEMBER_IDS)
  const [speakerId, setSpeakerId] = useState<MemberId | null>("maya")
  const [followingId, setFollowingId] = useState<MemberId | null>(null)
  const [muted, setMuted] = useState<boolean>(false)
  const [sharing, setSharing] = useState<boolean>(false)
  const [demoPlaying, setDemoPlaying] = useState<boolean>(false)
  const [demoStep, setDemoStep] = useState<number>(0)
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(258)
  const [telemetry, setTelemetry] = useState<string>(
    "Maya speaking · Tap obsidian pill to expand huddle"
  )
  const [pendingApproval, setPendingApproval] =
    useState<PendingApproval | null>(null)

  const demoTimersRef = useRef<number[]>([])

  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent
      ? null
      : createAgent({
          allow: (step, { signal }) => {
            if (!step.confirm) return true
            return new Promise<boolean>((resolve) => {
              const finish = (approved: boolean) => {
                setPendingApproval(null)
                resolve(approved)
              }
              const onAbort = () => finish(false)
              signal.addEventListener("abort", onAbort, { once: true })
              setPendingApproval({
                control: step.label ?? step.ref,
                confirm: step.confirm ?? LEAVE_CONFIRM_MESSAGE,
                resolve: (approved) => {
                  signal.removeEventListener("abort", onAbort)
                  finish(approved)
                },
              })
            })
          },
        })
  )

  const activeAgent = externalAgent ?? localAgent

  const clearDemoTimers = useCallback(() => {
    for (const id of demoTimersRef.current) {
      window.clearTimeout(id)
    }
    demoTimersRef.current = []
  }, [])

  useEffect(() => clearDemoTimers, [clearDemoTimers])

  useEffect(() => {
    if (phase !== "huddle") return
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [phase])

  const startDemoChoreography = useCallback(
    (_value?: boolean, details?: { source: string }) => {
      clearDemoTimers()
      const init = () => {
        setDemoPlaying(true)
        setDemoStep(1)
        setExpanded(false)
        setPhase("solo")
        setJoinedIds([])
        setSpeakerId(null)
        setFollowingId(null)
        setMuted(false)
        setSharing(false)
        setTelemetry("Demo 1/7 · Solo idle pill waiting for teammates")
      }
      if (details?.source === "agent") {
        try {
          flushSync(init)
        } catch {
          init()
        }
      } else {
        init()
      }

      const schedule = (fn: () => void, ms: number) => {
        const id = window.setTimeout(fn, ms)
        demoTimersRef.current.push(id)
      }

      schedule(() => {
        setDemoStep(2)
        setPhase("huddle")
        setJoinedIds(["maya"])
        setSpeakerId("maya")
        setTelemetry("Demo 2/7 · Maya, Ken & Sora popping into huddle")
      }, DEMO_BEATS[1].delayMs)

      schedule(() => {
        setJoinedIds(["maya", "ken"])
      }, DEMO_BEATS[1].delayMs + 220)

      schedule(() => {
        setJoinedIds(["maya", "ken", "sora"])
      }, DEMO_BEATS[1].delayMs + 440)

      schedule(() => {
        setDemoStep(3)
        setExpanded(true)
        setTelemetry("Demo 3/7 · Expanded 468×236 live huddle cards")
      }, DEMO_BEATS[2].delayMs)

      schedule(() => {
        setDemoStep(4)
        setSpeakerId("sora")
        setTelemetry("Demo 4/7 · Active voice ring shifted Maya → Sora")
      }, DEMO_BEATS[3].delayMs)

      schedule(() => {
        setDemoStep(5)
        setFollowingId("sora")
        setTelemetry("Demo 5/7 · Following Sora's live cursor on canvas")
      }, DEMO_BEATS[4].delayMs)

      schedule(() => {
        setDemoStep(6)
        setSharing(true)
        setTelemetry("Demo 6/7 · Screen Share beam broadcasting workspace")
      }, DEMO_BEATS[5].delayMs)

      schedule(() => {
        setDemoStep(7)
        setExpanded(false)
        setTelemetry("Demo 7/7 · Collapsed to compact speaking pill")
      }, DEMO_BEATS[6].delayMs)

      schedule(() => {
        clearDemoTimers()
        setDemoPlaying(false)
        setDemoStep(0)
        setTelemetry("Demo complete · Sora speaking & sharing live")
      }, DEMO_FINISH_MS)
    },
    [clearDemoTimers]
  )

  const stopDemoChoreography = useCallback(
    (_value?: boolean, details?: { source: string }) => {
      clearDemoTimers()
      const halt = () => {
        setDemoPlaying(false)
        setDemoStep(0)
        setTelemetry("Demo stopped · Interactive huddle ready")
      }
      if (details?.source === "agent") {
        try {
          flushSync(halt)
        } catch {
          halt()
        }
      } else {
        halt()
      }
    },
    [clearDemoTimers]
  )

  const applyWithAgentSync = useCallback(
    (source: string, updater: () => void) => {
      if (source === "agent") {
        try {
          flushSync(updater)
        } catch {
          updater()
        }
      } else {
        updater()
      }
    },
    []
  )

  const handleExpandedChange = useCallback(
    (
      next: boolean,
      details: { reason: PresenceChangeReason; source: string }
    ) => {
      applyWithAgentSync(details.source, () => setExpanded(next))
      if (details.reason === "escape-key") {
        setTelemetry("Collapsed huddle via Escape")
      } else if (details.reason === "outside-press") {
        setTelemetry("Collapsed huddle on outside click")
      } else if (details.reason !== "demo-step") {
        setTelemetry(
          next
            ? "Expanded 468×236 huddle · Click any teammate to follow"
            : "Collapsed to 254×44 compact speaking pill"
        )
      }
    },
    [applyWithAgentSync]
  )

  const handlePhaseChange = useCallback(
    (
      next: HuddlePhase,
      details: { reason: PresenceChangeReason; source: string }
    ) => {
      applyWithAgentSync(details.source, () => {
        setPhase(next)
        if (next === "solo") {
          setJoinedIds([])
        } else {
          setJoinedIds(ALL_MEMBER_IDS)
        }
      })
    },
    [applyWithAgentSync]
  )

  const handleSpeakerChange = useCallback(
    (
      next: MemberId | null,
      details: { reason: PresenceChangeReason; source: string }
    ) => {
      applyWithAgentSync(details.source, () => setSpeakerId(next))
      if (next) {
        const member = findMember(next)
        setTelemetry(
          member ? `${member.name} is now speaking` : "Active speaker updated"
        )
      }
    },
    [applyWithAgentSync]
  )

  const handleFollowingChange = useCallback(
    (
      next: MemberId | null,
      details: { reason: PresenceChangeReason; source: string }
    ) => {
      applyWithAgentSync(details.source, () => setFollowingId(next))
      if (next) {
        const member = findMember(next)
        setTelemetry(
          member
            ? `Spotlighting ${member.name}'s cursor on ${member.zone}`
            : "Following cursor"
        )
      } else {
        setTelemetry("Stopped following cursor")
      }
    },
    [applyWithAgentSync]
  )

  const handleMutedChange = useCallback(
    (
      next: boolean,
      details: { reason: PresenceChangeReason; source: string }
    ) => {
      applyWithAgentSync(details.source, () => setMuted(next))
      setTelemetry(next ? "Microphone muted" : "Microphone live")
    },
    [applyWithAgentSync]
  )

  const handleSharingChange = useCallback(
    (
      next: boolean,
      details: { reason: PresenceChangeReason; source: string }
    ) => {
      applyWithAgentSync(details.source, () => setSharing(next))
      setTelemetry(
        next ? "Screen Share beam ON · 60fps" : "Screen Share stopped"
      )
    },
    [applyWithAgentSync]
  )

  const handleLeaveHuddle = useCallback(() => {
    clearDemoTimers()
    setDemoPlaying(false)
    setDemoStep(0)
    const ok = controller.leaveHuddle({ reason: "leave-huddle" })
    if (ok === undefined) {
      setExpanded(false)
      setSharing(false)
      setFollowingId(null)
      setSpeakerId(null)
      setPhase("solo")
      setJoinedIds([])
    }
    setTelemetry("Left live huddle · Solo standby")
  }, [clearDemoTimers, controller])

  const handleRejoinHuddle = useCallback(() => {
    const ok = controller.rejoinHuddle({ reason: "rejoin-huddle" })
    if (ok === undefined) {
      setPhase("huddle")
      setJoinedIds(ALL_MEMBER_IDS)
      setSpeakerId("maya")
    }
    setTelemetry("Rejoined huddle · 3 teammates live")
  }, [controller])

  const runAgentShareDemo = useCallback(async () => {
    if (!activeAgent) return
    const target = !sharing
    if (expanded) {
      controller.setExpanded(false, { reason: "imperative" })
      await new Promise<void>((resolve) => window.setTimeout(resolve, 140))
    }
    const result = await activeAgent.act({
      steps: [
        {
          ref: "Share Screen",
          action: "setChecked",
          args: [target],
        },
      ],
    })
    setTelemetry(
      result.ok
        ? `Agent penetrated collapsed island · Share Screen ${target ? "ON" : "OFF"}`
        : result.error?.message ?? "Agent step failed"
    )
  }, [activeAgent, controller, expanded, sharing])

  const joinedMembers = useMemo(
    () => HUDDLE_MEMBERS.filter((member) => joinedIds.includes(member.id)),
    [joinedIds]
  )

  const followedMember = useMemo(
    () => (followingId ? findMember(followingId) ?? null : null),
    [followingId]
  )

  const activeSpeaker = useMemo(
    () => (speakerId ? findMember(speakerId) ?? null : null),
    [speakerId]
  )

  const activeBeat = useMemo(
    () => DEMO_BEATS.find((beat) => beat.step === demoStep) ?? null,
    [demoStep]
  )

  return (
    <div
      className="demo-di-presence"
      data-phase={phase}
      data-expanded={expanded ? "" : undefined}
      data-following={followingId ?? undefined}
      data-sharing={sharing ? "" : undefined}
      data-muted={muted ? "" : undefined}
      data-demo-playing={demoPlaying ? "" : undefined}
    >
      <div className="dip-frame">
        <header className="dip-header" data-island-keep-open="">
          <div className="dip-brand">
            <span className="dip-code">I07</span>
            <h1 className="dip-title">Dynamic Island · Live Huddle</h1>
            <span className="dip-status-badge">
              <span className="dip-status-dot" aria-hidden="true" />
              {phase === "solo"
                ? "SOLO IDLE"
                : sharing
                  ? `LIVE · ${joinedMembers.length} · SHARING`
                  : `LIVE · ${joinedMembers.length} IN HUDDLE`}
            </span>
          </div>

          <div className="dip-header-actions">
            {activeBeat && (
              <span className="dip-beat-pill" role="status" aria-live="polite">
                <span className="dip-beat-step">
                  {activeBeat.step}/{DEMO_BEATS.length}
                </span>
                <span>{activeBeat.label}</span>
              </span>
            )}

            {phase === "solo" && !demoPlaying && (
              <Button
                className="dip-rejoin-btn"
                onClick={handleRejoinHuddle}
              >
                Rejoin Huddle
              </Button>
            )}

            <Button
              className="dip-play-btn"
              data-playing={demoPlaying ? "" : undefined}
              onClick={() => {
                if (demoPlaying) {
                  controller.stopDemo({ reason: "demo-stop" })
                } else {
                  controller.playDemo({ reason: "demo-start" })
                }
              }}
            >
              <span aria-hidden="true">{demoPlaying ? "■" : "▶"}</span>
              {demoPlaying ? "Stop" : "Play Demo"}
            </Button>
          </div>
        </header>

        {pendingApproval && (
          <div className="dip-confirm-bar" role="alert" data-island-keep-open="">
            <span className="dip-confirm-copy">
              Agent confirmation required for {pendingApproval.control}:{" "}
              {pendingApproval.confirm}
            </span>
            <div className="dip-confirm-actions">
              <Button onClick={() => pendingApproval.resolve(false)}>
                Deny
              </Button>
              <Button
                data-variant="solid"
                onClick={() => pendingApproval.resolve(true)}
              >
                Approve Leave
              </Button>
            </div>
          </div>
        )}

        <section
          className="dip-stage"
          aria-label="Collaborative Design Canvas"
        >
          <div className="dip-share-beam" aria-hidden="true" />

          <div className="dip-canvas-chrome">
            <div className="dip-canvas-crumb">
              <span>Canvas / Design System v4</span>
              <span>·</span>
              <span>100%</span>
            </div>
            <div className="dip-canvas-badges">
              {sharing && (
                <span className="dip-share-pill">
                  <span className="dip-share-dot" aria-hidden="true" />
                  SCREEN SHARE · 60 FPS
                </span>
              )}
            </div>
          </div>

          <div className="dip-island-anchor">
            <PresenceIslandRoot
              className="dip-island-root"
              aria-label="Live Huddle Island"
              controller={controller}
              expanded={expanded}
              onExpandedChange={handleExpandedChange}
              phase={phase}
              onPhaseChange={handlePhaseChange}
              joinedIds={joinedIds}
              speakerId={speakerId}
              onSpeakerIdChange={handleSpeakerChange}
              followingId={followingId}
              onFollowingIdChange={handleFollowingChange}
              muted={muted}
              onMutedChange={handleMutedChange}
              sharing={sharing}
              onSharingChange={handleSharingChange}
              demoPlaying={demoPlaying}
              onDemoPlayingChange={(next, details) => {
                applyWithAgentSync(details.source, () => setDemoPlaying(next))
              }}
              demoStep={demoStep}
              onPlayDemo={startDemoChoreography}
              onStopDemo={stopDemoChoreography}
            >
              <PresenceIslandCapsule className="dip-capsule">
                <PresenceIslandTrigger
                  className="dip-compact-trigger"
                  aria-label={
                    phase === "solo"
                      ? "Rejoin and expand live huddle"
                      : `Expand live huddle with ${joinedMembers.length} teammates`
                  }
                >
                  {joinedMembers.length > 0 ? (
                    <span className="dip-avatar-stack" aria-hidden="true">
                      {joinedMembers.map((member) => (
                        <span
                          key={member.id}
                          className="dip-stack-avatar"
                          data-member={member.id}
                          data-speaking={
                            speakerId === member.id && !muted ? "" : undefined
                          }
                        >
                          {member.initials}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="dip-live-dot" data-solo="" aria-hidden="true" />
                  )}

                  <span className="dip-compact-meta">
                    {joinedMembers.length > 0 && (
                      <span
                        className="dip-live-dot"
                        data-muted={muted ? "" : undefined}
                        aria-hidden="true"
                      />
                    )}
                    <span className="dip-compact-count">
                      {phase === "solo"
                        ? "Solo · Ready"
                        : followedMember
                          ? `Follow ${followedMember.name}`
                          : `${joinedMembers.length} live`}
                    </span>
                    {phase === "huddle" && activeSpeaker && !followedMember && (
                      <span className="dip-compact-sub">
                        {muted ? "Muted" : activeSpeaker.name}
                      </span>
                    )}
                  </span>

                  <span className="dip-compact-right" aria-hidden="true">
                    {sharing && <span className="dip-share-pip" />}
                    <span
                      className="dip-wave"
                      data-quiet={
                        muted || phase === "solo" || !speakerId ? "" : undefined
                      }
                    >
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                  </span>
                </PresenceIslandTrigger>

                <PresenceIslandPanel
                  className="dip-panel"
                  aria-label="Expanded Live Huddle Controls"
                >
                  <div className="dip-panel-head">
                    <div className="dip-panel-title-row">
                      <span className="dip-panel-live-dot" aria-hidden="true" />
                      <span className="dip-panel-title">
                        Design Sync · Huddle
                      </span>
                      <span className="dip-panel-timer">
                        {formatElapsed(elapsedSeconds)}
                      </span>
                    </div>

                    <div className="dip-panel-head-right">
                      <span className="dip-panel-hint">
                        {followedMember
                          ? `Following ${followedMember.name}`
                          : "Click to follow"}
                      </span>
                      <PresenceIslandCollapse
                        className="dip-collapse-btn"
                        aria-label="Collapse Huddle"
                      >
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 12 12"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M2.5 7.5L6 4L9.5 7.5"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </PresenceIslandCollapse>
                    </div>
                  </div>

                  <PresenceIslandRoster
                    className="dip-roster"
                    aria-label="Huddle teammates"
                  >
                    {HUDDLE_MEMBERS.map((member) => {
                      const isSpeaking = speakerId === member.id
                      const isFollowing = followingId === member.id
                      return (
                        <PresenceIslandMember
                          key={member.id}
                          value={member.id}
                          className="dip-member-card"
                          aria-label={`Follow ${member.name}'s cursor`}
                        >
                          <span className="dip-member-avatar-wrap">
                            <span
                              className="dip-voice-ring"
                              aria-hidden="true"
                            />
                            <span className="dip-member-avatar">
                              {member.initials}
                            </span>
                          </span>
                          <span className="dip-member-info">
                            <span className="dip-member-name-row">
                              <span className="dip-member-name">
                                {member.name}
                              </span>
                              <span className="dip-mini-eq" aria-hidden="true">
                                <i />
                                <i />
                                <i />
                              </span>
                            </span>
                            <span className="dip-member-state">
                              {isFollowing
                                ? "Following"
                                : isSpeaking && !muted
                                  ? "Speaking"
                                  : member.role}
                            </span>
                          </span>
                        </PresenceIslandMember>
                      )
                    })}
                  </PresenceIslandRoster>

                  <div className="dip-dock">
                    <Toggle
                      className="dip-mute-toggle"
                      aria-label="Mic Mute"
                      pressed={muted}
                      onPressedChange={(next, details) => {
                        handleMutedChange(next, {
                          reason: "mute-toggle",
                          source: details.source,
                        })
                      }}
                    >
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                      >
                        {muted ? (
                          <path
                            d="M2.5 2.5L13.5 13.5M6 6.2V8a2 2 0 0 0 3.3 1.5M10 7.6V4a2 2 0 0 0-3.7-1.1M4 8a4 4 0 0 0 6.4 3.2M8 12v2.5"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ) : (
                          <path
                            d="M8 2a2 2 0 0 0-2 2v4a2 2 0 1 0 4 0V4a2 2 0 0 0-2-2ZM4 8a4 4 0 0 0 8 0M8 12v2.5"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}
                      </svg>
                      <span>{muted ? "Muted" : "Mic Live"}</span>
                    </Toggle>

                    <Field className="dip-share-field">
                      <FieldLabel className="dip-share-label">
                        Share Screen
                      </FieldLabel>
                      <Switch
                        className="dip-share-switch"
                        checked={sharing}
                        onCheckedChange={(next, details) => {
                          handleSharingChange(next, {
                            reason: "share-toggle",
                            source: details.source,
                          })
                        }}
                      >
                        <SwitchThumb />
                      </Switch>
                    </Field>

                    <Button
                      className="dip-leave-btn"
                      data-agent-confirm={LEAVE_CONFIRM_MESSAGE}
                      onClick={handleLeaveHuddle}
                    >
                      Leave Huddle
                    </Button>
                  </div>
                </PresenceIslandPanel>
              </PresenceIslandCapsule>
            </PresenceIslandRoot>
          </div>

          <div className="dip-canvas">
            <article
              className="dip-board"
              data-board="hero"
              data-spotlight={followingId === "maya" ? "maya" : undefined}
            >
              <div className="dip-board-head">
                <span className="dip-board-title">01 / Hero Spec</span>
                <span className="dip-board-meta">1440 × 680</span>
              </div>
              <div className="dip-wire-hero">
                <div className="dip-wire-bar" data-size="lg" />
                <div className="dip-wire-bar" data-size="md" />
                <div className="dip-wire-block">
                  <div className="dip-wire-tile" />
                  <div className="dip-wire-tile" />
                </div>
              </div>
              <div className="dip-board-foot">
                <span>Maya · Systems</span>
                <span>v4.2</span>
              </div>
            </article>

            <article
              className="dip-board"
              data-board="tokens"
              data-spotlight={followingId === "ken" ? "ken" : undefined}
            >
              <div className="dip-board-head">
                <span className="dip-board-title">02 / Surface Tokens</span>
                <span className="dip-board-meta">WCAG AA · 4.5:1+</span>
              </div>
              <div className="dip-wire-tokens">
                <div className="dip-swatch-card">
                  <div className="dip-swatch-chip" data-swatch="linen" />
                  <div>
                    <div className="dip-swatch-label">Warm Linen</div>
                    <div className="dip-swatch-hex">#F5F4F0</div>
                  </div>
                </div>
                <div className="dip-swatch-card">
                  <div className="dip-swatch-chip" data-swatch="obsidian" />
                  <div>
                    <div className="dip-swatch-label">Obsidian</div>
                    <div className="dip-swatch-hex">#000000</div>
                  </div>
                </div>
                <div className="dip-swatch-card">
                  <div className="dip-swatch-chip" data-swatch="emerald" />
                  <div>
                    <div className="dip-swatch-label">Live Voice</div>
                    <div className="dip-swatch-hex">#22C55E</div>
                  </div>
                </div>
              </div>
              <div className="dip-board-foot">
                <span>Ken · Frontend</span>
                <span>12 cols · 8px grid</span>
              </div>
            </article>

            <article
              className="dip-board"
              data-board="motion"
              data-spotlight={followingId === "sora" ? "sora" : undefined}
            >
              <div className="dip-board-head">
                <span className="dip-board-title">03 / Motion Curve</span>
                <span className="dip-board-meta">Spring 420ms</span>
              </div>
              <div className="dip-wire-motion">
                <svg
                  className="dip-curve-svg"
                  viewBox="0 0 220 110"
                  fill="none"
                  aria-hidden="true"
                >
                  <line
                    x1="12"
                    y1="96"
                    x2="208"
                    y2="96"
                    stroke="#d8d5cb"
                    strokeWidth="1"
                  />
                  <line
                    x1="12"
                    y1="14"
                    x2="12"
                    y2="96"
                    stroke="#d8d5cb"
                    strokeWidth="1"
                  />
                  <path
                    d="M12 96 C 64 96, 74 14, 208 14"
                    stroke="#0369a1"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <circle cx="12" cy="96" r="3.5" fill="#141413" />
                  <circle cx="208" cy="14" r="3.5" fill="#0369a1" />
                </svg>
              </div>
              <div className="dip-board-foot">
                <span>Sora · Motion</span>
                <span>0.32, 0.72, 0, 1</span>
              </div>
            </article>

            {HUDDLE_MEMBERS.map((member) => {
              const isPresent = joinedIds.includes(member.id)
              const isFollowed = followingId === member.id
              const isSpeaking = speakerId === member.id && !muted
              return (
                <button
                  key={member.id}
                  type="button"
                  className="dip-cursor"
                  data-member={member.id}
                  data-present={isPresent ? "true" : "false"}
                  data-followed={isFollowed ? "" : undefined}
                  data-island-keep-open=""
                  data-agent-hidden=""
                  aria-label={`Spotlight ${member.name}'s cursor`}
                  onClick={() => {
                    if (!isPresent) return
                    controller.toggleFollowMember(member.id, {
                      reason: "member-press",
                    })
                  }}
                >
                  <span className="dip-cursor-spotlight" aria-hidden="true" />
                  <svg
                    className="dip-cursor-arrow"
                    viewBox="0 0 18 18"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M2.5 2L14.5 7.4L9.2 9.4L7.2 14.8L2.5 2Z"
                      fill="currentColor"
                      stroke="#ffffff"
                      strokeWidth="1.3"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="dip-cursor-tag">
                    {isSpeaking && (
                      <span
                        className="dip-cursor-speak-dot"
                        aria-hidden="true"
                      />
                    )}
                    <span>{member.name}</span>
                    {isFollowed && (
                      <span className="dip-cursor-coords">{member.coords}</span>
                    )}
                  </span>
                </button>
              )
            })}
          </div>

          {followedMember && (
            <div
              className="dip-follow-banner"
              data-member={followedMember.id}
              data-island-keep-open=""
              role="status"
              aria-live="polite"
            >
              <span className="dip-follow-dot" aria-hidden="true" />
              <span>
                Following {followedMember.name} · {followedMember.zone}
              </span>
              <Button
                className="dip-unfollow-btn"
                onClick={() =>
                  controller.followMember(null, { reason: "member-press" })
                }
              >
                Unfollow Cursor
              </Button>
            </div>
          )}
        </section>

        <footer className="dip-console" data-island-keep-open="">
          <div className="dip-console-group">
            <span className="dip-console-label">Active Speaker</span>
            {HUDDLE_MEMBERS.map((member) => (
              <Button
                key={member.id}
                className="dip-speaker-btn"
                data-active={speakerId === member.id ? "" : undefined}
                onClick={() => {
                  if (phase === "solo") {
                    handleRejoinHuddle()
                  }
                  controller.setSpeaker(member.id, { reason: "speaker-change" })
                }}
              >
                Speak as {member.name}
              </Button>
            ))}
          </div>

          <span className="dip-telemetry" role="status" aria-live="polite">
            {telemetry}
          </span>

          <button
            type="button"
            className="dip-agent-btn"
            data-agent-hidden=""
            onClick={() => void runAgentShareDemo()}
          >
            Agent · Penetrate Share
          </button>
        </footer>
      </div>
    </div>
  )
}
