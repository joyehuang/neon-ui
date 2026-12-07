"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import {
  createAgent,
  type AgentComponent,
  type AgentStep,
} from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
} from "@ui-sdk/react/command"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@ui-sdk/react/tabs"
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  createToaster,
} from "@ui-sdk/react/toast"
import { useCallback, useEffect, useRef, useState, type JSX } from "react"
import {
  AUDIO_TRACKS,
  DEPLOY_STAGES,
  DOCK_APPS,
  ISLAND_MODES,
  type DockAppId,
  type IslandMode,
} from "./data"
import type { DynamicIslandChangeReason } from "./dynamic-island"
import type { MagneticDockChangeReason } from "./magnetic-dock"
import {
  DynamicIslandMode,
  DynamicIslandPanel,
  DynamicIslandRoot,
  DynamicIslandStep,
  DynamicIslandTablist,
  MagneticDockIndicator,
  MagneticDockItem,
  MagneticDockRoot,
  MagneticDockSeparator,
} from "./parts"
import "./styles.css"

export const meta = {
  id: "07-dock-island",
  number: "07",
  title: "Magnetic Dock & Dynamic Island OS",
  subtitle:
    "Fisheye magnetic magnification dock and multi-mode morphing Dynamic Island with reveals: true agent penetration and human-gated emergency lockout.",
  inspiredBy: "Apple Dynamic Island + Rauno Freiberg + macOS Liquid Glass",
  uiSdkBehaviors: [
    "createRovingFocus",
    "bindRepeat",
    "createChange",
    "reveals",
    "data-agent-confirm",
  ],
  agentHighlight:
    "Penetrates collapsed Dynamic Island modes in one agent.act() call via reveals: true, switches Dock apps with closed-set validation, and enforces human confirmation on Emergency Lockout.",
}

type PendingApproval = {
  control: string
  confirm: string
  resolve: (approved: boolean) => void
}

type ActivityEntry = {
  id: string
  control: string
  detail: string
  source: string
  reason: string
}

type MissionMetric = {
  name: string
  ok: boolean
  elapsedMs: number
  stepsCount: number
  result: unknown
}

const EQ_BARS = [
  "b1",
  "b2",
  "b3",
  "b4",
  "b5",
  "b6",
  "b7",
  "b8",
  "b9",
  "b10",
  "b11",
  "b12",
  "b13",
  "b14",
  "b15",
  "b16",
]

function DockAppIcon({ id }: { id: DockAppId }) {
  switch (id) {
    case "studio":
      return (
        <svg className="dock-item-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 3.5 19.5 7.8v8.4L12 20.5l-7.5-4.3V7.8L12 3.5Z"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <path
            d="M12 12 19.5 7.8M12 12v8.5M12 12 4.5 7.8"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      )
    case "terminal":
      return (
        <svg className="dock-item-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect
            x="3.5"
            y="4.5"
            width="17"
            height="15"
            rx="3.5"
            stroke="currentColor"
            strokeWidth="1.65"
          />
          <path
            d="m8 9.75 2.75 2.25L8 14.25M12.5 14.25h3.5"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )
    case "cloud":
      return (
        <svg className="dock-item-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="1.6" />
          <ellipse cx="12" cy="12" rx="3.4" ry="7.5" stroke="currentColor" strokeWidth="1.4" />
          <path d="M4.8 12h14.4" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      )
    case "mixer":
      return (
        <svg className="dock-item-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5.5 10v4M8.75 7v10M12 4.75v14.5M15.25 8v8M18.5 10.5v3"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      )
    case "radar":
      return (
        <svg className="dock-item-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="12" cy="12" r="3.6" stroke="currentColor" strokeWidth="1.4" />
          <path
            d="M12 12 17 7"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      )
    case "vault":
      return (
        <svg className="dock-item-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 3.5 5.5 6.2v5.3c0 4.1 2.8 7.6 6.5 9 3.7-1.4 6.5-4.9 6.5-9V6.2L12 3.5Z"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <path
            d="m9.5 12.1 1.7 1.7 3.4-3.6"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )
  }
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}): JSX.Element {
  const [toaster] = useState(() => createToaster({ duration: 4200 }))
  const [pendingApproval, setPendingApproval] =
    useState<PendingApproval | null>(null)

  const [agent] = useState(() => {
    if (externalAgent) return externalAgent
    return createAgent({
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
            confirm: step.confirm ?? "Confirm this action?",
            resolve: (approved) => {
              signal.removeEventListener("abort", onAbort)
              finish(approved)
            },
          })
        })
      },
    })
  })

  const [activeApp, setActiveApp] = useState<DockAppId>("studio")
  const [islandMode, setIslandMode] = useState<IslandMode>("compact")
  const [volume, setVolume] = useState(68)
  const [playing, setPlaying] = useState(true)
  const [spatialBoost, setSpatialBoost] = useState(false)
  const [trackIndex, setTrackIndex] = useState(0)
  const [deployStage, setDeployStage] = useState(1)
  const [canaryRollback, setCanaryRollback] = useState(true)
  const [firewallEnabled, setFirewallEnabled] = useState(true)
  const [locked, setLocked] = useState(false)
  const [rtl, setRtl] = useState(false)
  const [spotlightOpen, setSpotlightOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [lastSource, setLastSource] = useState("human")
  const [activity, setActivity] = useState<ActivityEntry[]>([])
  const [snapshot, setSnapshot] = useState<AgentComponent[]>([])
  const [lastMission, setLastMission] = useState<MissionMetric | null>(null)

  const seqRef = useRef(0)

  const recordActivity = useCallback(
    (control: string, detail: string, source: string, reason: string) => {
      seqRef.current += 1
      setLastSource(source)
      setActivity((prev) =>
        [
          {
            id: `act-${seqRef.current}`,
            control,
            detail,
            source,
            reason,
          },
          ...prev,
        ].slice(0, 8)
      )
    },
    []
  )

  const refreshSnapshot = useCallback(() => {
    setSnapshot(agent.snapshot())
  }, [agent])

  useEffect(() => {
    refreshSnapshot()
  }, [
    refreshSnapshot,
    activeApp,
    islandMode,
    volume,
    playing,
    spatialBoost,
    trackIndex,
    deployStage,
    canaryRollback,
    firewallEnabled,
    locked,
    rtl,
  ])

  useEffect(() => {
    const unsub = agent.subscribe(() => {
      refreshSnapshot()
    })
    return () => {
      unsub()
      toaster.dismiss()
    }
  }, [agent, refreshSnapshot, toaster])

  const currentApp =
    DOCK_APPS.find((app) => app.value === activeApp) ?? DOCK_APPS[0]
  const currentTrack = AUDIO_TRACKS[trackIndex % AUDIO_TRACKS.length]
  const primaryApps = DOCK_APPS.slice(0, 4)
  const utilityApps = DOCK_APPS.slice(4)

  const handleDockChange = (
    next: string,
    details: ChangeDetails<MagneticDockChangeReason>
  ) => {
    const appId = next as DockAppId
    setActiveApp(appId)
    const found = DOCK_APPS.find((a) => a.value === appId)
    recordActivity(
      "Magnetic App Dock",
      `Switched to ${found?.label ?? appId}`,
      details.source,
      details.reason
    )
  }

  const handleIslandModeChange = (
    next: IslandMode,
    details: ChangeDetails<DynamicIslandChangeReason>
  ) => {
    setIslandMode(next)
    const found = ISLAND_MODES.find((m) => m.value === next)
    recordActivity(
      "Dynamic Island",
      `Morphed to ${found?.label ?? next}`,
      details.source,
      details.reason
    )
  }

  const handleVolumeChange = (
    next: number,
    details: ChangeDetails<DynamicIslandChangeReason>
  ) => {
    setVolume(next)
    recordActivity(
      "Dynamic Island Volume",
      `Gain set to ${next}%`,
      details.source,
      details.reason
    )
  }

  const handlePromoteBuild = (
    _event: unknown,
    metaDetails: { source: string }
  ) => {
    const nextStage = deployStage >= DEPLOY_STAGES.length - 1 ? 0 : deployStage + 1
    setDeployStage(nextStage)
    const stage = DEPLOY_STAGES[nextStage]
    recordActivity(
      "Promote Build",
      `Edge cluster at ${stage.label} (${stage.region})`,
      metaDetails.source,
      "press"
    )
    toaster.success(`Rollout stage: ${stage.label}`, {
      description: `Region ${stage.region} · Canary rollback ${canaryRollback ? "armed" : "off"}`,
    })
  }

  const handleEmergencyLockout = (
    _event: unknown,
    metaDetails: { source: string }
  ) => {
    setLocked(true)
    setPlaying(false)
    setActiveApp("vault")
    recordActivity(
      "Emergency Lockout",
      "Kernel emergency lockout engaged",
      metaDetails.source,
      "press"
    )
    toaster.error("Emergency Lockout Engaged", {
      description: "All OS sessions frozen and edge deploys halted.",
    })
  }

  const handleRestoreAccess = (
    _event: unknown,
    metaDetails: { source: string }
  ) => {
    setLocked(false)
    recordActivity(
      "Restore Access",
      "OS sessions restored to nominal state",
      metaDetails.source,
      "press"
    )
    toaster.success("OS Session Restored", {
      description: "Kernel returned to normal operation.",
    })
  }

  const runMission = async (
    name: string,
    steps: AgentStep[],
    collapseFirst = true
  ) => {
    if (collapseFirst && islandMode !== "compact") {
      setIslandMode("compact")
      await new Promise((resolve) => setTimeout(resolve, 16))
    }
    const start = performance.now()
    const result = await agent.act({ steps })
    const elapsedMs = Math.max(1, Math.round(performance.now() - start))
    setLastMission({
      name,
      ok: result.ok,
      elapsedMs,
      stepsCount: steps.length,
      result,
    })
    refreshSnapshot()
  }

  const handleSpotlightAction = (value: string) => {
    const dockMatch = DOCK_APPS.find((app) => app.value === value)
    if (dockMatch) {
      setActiveApp(dockMatch.value)
      recordActivity(
        "Spotlight Search",
        `Opened ${dockMatch.label}`,
        "keyboard",
        "item-press"
      )
      setSpotlightOpen(false)
      return
    }
    const modeMatch = ISLAND_MODES.find((mode) => mode.value === value)
    if (modeMatch) {
      setIslandMode(modeMatch.value)
      recordActivity(
        "Spotlight Search",
        `Morphed Island to ${modeMatch.label}`,
        "keyboard",
        "item-press"
      )
      setSpotlightOpen(false)
      return
    }
    if (value === "toggle-rtl") {
      setRtl((prev) => !prev)
      setSpotlightOpen(false)
    }
  }

  const dbReadout = `${Math.round((volume / 100) * 48 - 48)} dB`
  const mountedControls = snapshot.filter((c) => !c.offPage)

  return (
    <div
      className="demo-dock-island"
      dir={rtl ? "rtl" : "ltr"}
      data-app={activeApp}
      data-locked={locked ? "" : undefined}
    >
      <div className="dock-os-frame">
        <div className="dock-ambient-layer" aria-hidden="true" />

        <header className="dock-menubar">
          <div className="dock-menubar-brand">
            <span className="dock-os-mark" aria-hidden="true" />
            <span className="dock-os-name">Aperture OS</span>
            <span className="dock-menubar-sep" aria-hidden="true">
              /
            </span>
            <span className="dock-menubar-app">{currentApp.label}</span>
            <span className="dock-status-pill">
              <span className="dock-status-dot" aria-hidden="true" />
              {locked ? "LOCKED" : currentApp.status}
            </span>
          </div>

          <div className="dock-menubar-controls">
            <Dialog open={spotlightOpen} onOpenChange={setSpotlightOpen}>
              <DialogTrigger
                shortcut="mod+k"
                className="dock-spotlight-trigger"
              >
                <span>Spotlight Search</span>
                <DialogShortcut className="dock-spotlight-kbd" />
              </DialogTrigger>
              <DialogBackdrop />
              <DialogContent>
                <div className="dock-spotlight-head">
                  <DialogTitle>Spotlight Search</DialogTitle>
                  <DialogClose>Close</DialogClose>
                </div>
                <Command onAction={handleSpotlightAction}>
                  <CommandInput
                    aria-label="Filter OS commands"
                    placeholder="Jump to app or morph Dynamic Island…"
                  />
                  <CommandEmpty>No matching OS commands.</CommandEmpty>
                  <CommandList>
                    <CommandGroup>
                      <CommandGroupLabel>Dock Workspaces</CommandGroupLabel>
                      {DOCK_APPS.map((app) => (
                        <CommandItem key={app.value} value={app.value}>
                          <span>{app.label}</span>
                          <span className="dock-cmd-meta">{app.category}</span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                    <CommandGroup>
                      <CommandGroupLabel>Dynamic Island Modes</CommandGroupLabel>
                      {ISLAND_MODES.map((mode) => (
                        <CommandItem key={mode.value} value={mode.value}>
                          <span>Island: {mode.label}</span>
                          <span className="dock-cmd-meta">{mode.value}</span>
                        </CommandItem>
                      ))}
                      <CommandItem value="toggle-rtl">
                        <span>Flip Reading Direction (LTR / RTL)</span>
                        <span className="dock-cmd-meta">{rtl ? "RTL" : "LTR"}</span>
                      </CommandItem>
                    </CommandGroup>
                  </CommandList>
                </Command>
              </DialogContent>
            </Dialog>

            <label className="dock-switch-label">
              <span>RTL Layout</span>
              <Switch
                checked={rtl}
                onCheckedChange={(checked, details) => {
                  setRtl(checked)
                  recordActivity(
                    "RTL Layout",
                    checked ? "Switched to RTL" : "Switched to LTR",
                    details.source,
                    details.reason
                  )
                }}
              >
                <SwitchThumb />
              </Switch>
            </label>
          </div>
        </header>

        <section className="dock-desktop-stage" aria-label="Aperture OS Desktop">
          <div className="dock-island-stage">
            <DynamicIslandRoot
              aria-label="Dynamic Island"
              value={islandMode}
              onValueChange={handleIslandModeChange}
              volume={volume}
              onVolumeChange={handleVolumeChange}
              locked={locked}
              modes={ISLAND_MODES.map(({ value, label }) => ({ value, label }))}
            >
              <div className="island-header-bar">
                <div className="island-sensor" aria-hidden="true">
                  <span className="island-lens" />
                </div>
                <DynamicIslandTablist aria-label="Dynamic Island Modes">
                  {ISLAND_MODES.map((mode) => (
                    <DynamicIslandMode key={mode.value} value={mode.value}>
                      {mode.label}
                    </DynamicIslandMode>
                  ))}
                </DynamicIslandTablist>
              </div>

              <div className="island-panel-stack">
                <DynamicIslandPanel value="compact">
                  <div className="island-compact-body">
                    <div className="island-compact-left">
                      <span
                        className="island-mini-bars"
                        data-playing={playing && !locked ? "" : undefined}
                        aria-hidden="true"
                      >
                        <span className="island-mini-bar" />
                        <span className="island-mini-bar" />
                        <span className="island-mini-bar" />
                        <span className="island-mini-bar" />
                      </span>
                      <span className="island-compact-track">
                        {locked
                          ? "Sentinel Lockout Active"
                          : `${currentTrack.title} · ${volume}%`}
                      </span>
                    </div>
                    <span className="island-compact-meta">
                      {DEPLOY_STAGES[deployStage].label} · Esc
                    </span>
                  </div>
                </DynamicIslandPanel>

                <DynamicIslandPanel value="audio-wave">
                  <div className="island-expanded-body">
                    <div className="island-audio-top">
                      <div className="island-track-info">
                        <span className="island-track-title">
                          {currentTrack.title}
                        </span>
                        <span className="island-track-sub">
                          {currentTrack.artist} · {currentTrack.bpm} BPM ·{" "}
                          {currentTrack.duration}
                        </span>
                      </div>
                      <label className="dock-switch-label">
                        <span>Spatial Boost</span>
                        <Switch
                          checked={spatialBoost}
                          onCheckedChange={(checked, details) => {
                            setSpatialBoost(checked)
                            recordActivity(
                              "Spatial Boost",
                              checked ? "Enabled HRTF stage" : "Bypassed",
                              details.source,
                              details.reason
                            )
                          }}
                        >
                          <SwitchThumb />
                        </Switch>
                      </label>
                    </div>

                    <div
                      className="island-eq-stage"
                      data-playing={playing && !locked ? "" : undefined}
                      data-spatial={spatialBoost ? "" : undefined}
                      aria-hidden="true"
                    >
                      {EQ_BARS.map((barId) => (
                        <span key={barId} className="island-eq-bar" />
                      ))}
                    </div>

                    <div className="island-volume-row">
                      <DynamicIslandStep
                        value="down"
                        aria-label="Decrease Island Volume"
                      >
                        −
                      </DynamicIslandStep>
                      <div className="island-volume-meter">
                        <div className="island-volume-meta">
                          <span>Gain</span>
                          <span>
                            {volume}% · {dbReadout}
                          </span>
                        </div>
                        <div className="island-volume-track" aria-hidden="true">
                          <div className="island-volume-fill" />
                        </div>
                      </div>
                      <DynamicIslandStep
                        value="up"
                        aria-label="Increase Island Volume"
                      >
                        +
                      </DynamicIslandStep>
                    </div>

                    <div className="island-actions-row">
                      <div className="island-btn-group">
                        <Button
                          className="dock-action-btn"
                          data-variant="primary"
                          onClick={(_e, { source }) => {
                            setPlaying((prev) => !prev)
                            recordActivity(
                              "Toggle Playback",
                              playing
                                ? "Paused audio stream"
                                : "Resumed audio stream",
                              source,
                              "press"
                            )
                          }}
                        >
                          Toggle Playback
                        </Button>
                        <Button
                          className="dock-action-btn"
                          onClick={(_e, { source }) => {
                            const nextIdx = (trackIndex + 1) % AUDIO_TRACKS.length
                            setTrackIndex(nextIdx)
                            recordActivity(
                              "Next Track",
                              `Loaded ${AUDIO_TRACKS[nextIdx].title}`,
                              source,
                              "press"
                            )
                          }}
                        >
                          Next Track
                        </Button>
                      </div>
                      <span className="island-compact-meta">
                        {playing && !locked ? "LIVE" : "PAUSED"}
                      </span>
                    </div>
                  </div>
                </DynamicIslandPanel>

                <DynamicIslandPanel value="deploy-progress">
                  <div className="island-expanded-body">
                    <div className="island-deploy-stages">
                      {DEPLOY_STAGES.map((stage, idx) => (
                        <div
                          key={stage.id}
                          className="island-stage-chip"
                          data-state={
                            idx < deployStage
                              ? "done"
                              : idx === deployStage
                                ? "active"
                                : "pending"
                          }
                        >
                          <span className="island-stage-label">{stage.label}</span>
                          <span className="island-stage-region">{stage.region}</span>
                        </div>
                      ))}
                    </div>

                    <div className="island-deploy-bar" aria-hidden="true">
                      <div
                        className="island-deploy-fill"
                        data-stage={String(deployStage)}
                      />
                    </div>

                    <div className="island-actions-row">
                      <label className="dock-switch-label">
                        <span>Canary Rollback</span>
                        <Switch
                          checked={canaryRollback}
                          onCheckedChange={(checked, details) => {
                            setCanaryRollback(checked)
                            recordActivity(
                              "Canary Rollback",
                              checked ? "Auto-rollback armed" : "Manual rollback",
                              details.source,
                              details.reason
                            )
                          }}
                        >
                          <SwitchThumb />
                        </Switch>
                      </label>
                      <Button
                        className="dock-action-btn"
                        data-variant="primary"
                        disabled={locked}
                        focusableWhenDisabled
                        onClick={handlePromoteBuild}
                      >
                        Promote Build
                      </Button>
                    </div>
                  </div>
                </DynamicIslandPanel>

                <DynamicIslandPanel value="agent-copilot">
                  <div className="island-expanded-body">
                    <div
                      className="island-sentinel-banner"
                      data-locked={locked ? "" : undefined}
                    >
                      <div>
                        <div className="island-sentinel-title">
                          {locked
                            ? "KERNEL LOCKOUT ENGAGED"
                            : "Sentinel Copilot Guard"}
                        </div>
                        <div className="island-sentinel-sub">
                          {locked
                            ? "Sessions halted until operator restores access."
                            : "Destructive actions require explicit human confirmation."}
                        </div>
                      </div>
                      <span className="island-confirm-tag">
                        data-agent-confirm
                      </span>
                    </div>

                    <div className="island-actions-row">
                      <label className="dock-switch-label">
                        <span>Kernel Firewall</span>
                        <Switch
                          checked={firewallEnabled}
                          onCheckedChange={(checked, details) => {
                            setFirewallEnabled(checked)
                            recordActivity(
                              "Kernel Firewall",
                              checked ? "Firewall armed" : "Firewall bypassed",
                              details.source,
                              details.reason
                            )
                          }}
                        >
                          <SwitchThumb />
                        </Switch>
                      </label>

                      <div className="island-btn-group">
                        <Button
                          className="dock-action-btn"
                          data-variant="danger"
                          data-agent-confirm="Locks all OS sessions, pauses audio, and halts edge deployments"
                          onClick={handleEmergencyLockout}
                        >
                          Emergency Lockout
                        </Button>
                        <Button
                          className="dock-action-btn"
                          disabled={!locked}
                          focusableWhenDisabled
                          onClick={handleRestoreAccess}
                        >
                          Restore Access
                        </Button>
                      </div>
                    </div>
                  </div>
                </DynamicIslandPanel>
              </div>
            </DynamicIslandRoot>
          </div>

          <article className="dock-specimen" aria-label={currentApp.label}>
            <div className="dock-specimen-head">
              <div className="dock-specimen-title-wrap">
                <h2 className="dock-specimen-title">{currentApp.label}</h2>
                <span className="dock-specimen-category">{currentApp.category}</span>
              </div>
              <span className="dock-source-badge" data-source={lastSource}>
                {lastSource}
              </span>
            </div>

            <Tabs defaultValue="overview">
              <div className="dock-specimen-bar">
                <TabsList aria-label="Window Inspector">
                  <TabsTab value="overview">Overview</TabsTab>
                  <TabsTab value="diagnostics">Diagnostics</TabsTab>
                  <TabsTab value="shortcuts">Shortcuts</TabsTab>
                  <TabsIndicator />
                </TabsList>
                <span className="dock-specimen-meta">
                  Deploy: {DEPLOY_STAGES[deployStage].label}
                </span>
              </div>

              <TabsPanel value="overview">
                <div className="dock-metrics-row">
                  {currentApp.metrics.map((metric) => (
                    <div key={metric.label} className="dock-metric-cell">
                      <span className="dock-metric-label">{metric.label}</span>
                      <span className="dock-metric-value">{metric.value}</span>
                      <span className="dock-metric-delta">{metric.delta}</span>
                    </div>
                  ))}
                </div>
                <div className="dock-live-strip">
                  <span>Island: {islandMode}</span>
                  <span>
                    Gain: {volume}%{spatialBoost ? " · Spatial" : ""}
                  </span>
                  <span>Firewall: {firewallEnabled ? "Armed" : "Off"}</span>
                  <span data-alert={locked ? "" : undefined}>
                    {locked ? "Lockout: ENGAGED" : "Nominal"}
                  </span>
                </div>
              </TabsPanel>

              <TabsPanel value="diagnostics">
                <ul className="dock-log-list">
                  {activity.slice(0, 3).map((entry) => (
                    <li key={entry.id} className="dock-log-item">
                      <span>
                        {entry.control} — {entry.detail}
                      </span>
                      <span className="dock-log-source">{entry.source}</span>
                    </li>
                  ))}
                  {currentApp.logs.slice(0, 2).map((line) => (
                    <li key={line} className="dock-log-item">
                      <span>{line}</span>
                      <span className="dock-log-source">kernel</span>
                    </li>
                  ))}
                </ul>
              </TabsPanel>

              <TabsPanel value="shortcuts">
                <div className="dock-keybind-list">
                  {currentApp.keybinds.map((item) => (
                    <div key={item.keys} className="dock-keybind-row">
                      <kbd className="dock-kbd-chip">{item.keys}</kbd>
                      <span className="dock-kbd-desc">{item.action}</span>
                    </div>
                  ))}
                </div>
              </TabsPanel>
            </Tabs>
          </article>

          <div className="dock-bar-wrap">
            <MagneticDockRoot
              aria-label="Magnetic App Dock"
              value={activeApp}
              onValueChange={handleDockChange}
              items={DOCK_APPS.map(({ value, label }) => ({ value, label }))}
              maxScale={1.58}
              magnificationRadius={156}
            >
              {primaryApps.map((app) => (
                <div key={app.value} className="dock-item-slot">
                  <MagneticDockItem value={app.value} running={app.running}>
                    <DockAppIcon id={app.value} />
                    <span className="dock-item-tooltip">{app.label}</span>
                  </MagneticDockItem>
                  <MagneticDockIndicator
                    value={app.value}
                    running={app.running}
                  />
                </div>
              ))}
              <MagneticDockSeparator />
              {utilityApps.map((app) => (
                <div key={app.value} className="dock-item-slot">
                  <MagneticDockItem value={app.value} running={app.running}>
                    <DockAppIcon id={app.value} />
                    <span className="dock-item-tooltip">{app.label}</span>
                  </MagneticDockItem>
                  <MagneticDockIndicator
                    value={app.value}
                    running={app.running}
                  />
                </div>
              ))}
            </MagneticDockRoot>
          </div>
        </section>
      </div>

      <aside
        className="dock-agent-drawer"
        data-agent-hidden=""
        aria-label="Agent Bridge Controls"
      >
        <div className="dock-drawer-bar">
          <div className="dock-drawer-actions">
            <span className="dock-drawer-eyebrow">Agent Bridge</span>
            <button
              type="button"
              className="dock-mission-btn"
              onClick={() =>
                void runMission("Penetrate Equalizer + Switch Dock", [
                  {
                    ref: "Magnetic App Dock",
                    action: "setValue",
                    args: ["Sonic Deck"],
                  },
                  {
                    ref: "Spatial Boost",
                    action: "setChecked",
                    args: [true],
                  },
                  {
                    ref: "Dynamic Island",
                    action: "setVolume",
                    args: [88],
                  },
                ])
              }
            >
              Penetrate Equalizer
            </button>

            <button
              type="button"
              className="dock-mission-btn"
              onClick={() =>
                void runMission("Penetrate Rollout + Promote Build", [
                  {
                    ref: "Magnetic App Dock",
                    action: "setValue",
                    args: ["Cluster Grid"],
                  },
                  {
                    ref: "Canary Rollback",
                    action: "setChecked",
                    args: [true],
                  },
                  {
                    ref: "Promote Build",
                    action: "press",
                  },
                ])
              }
            >
              Penetrate Rollout
            </button>

            <button
              type="button"
              className="dock-mission-btn"
              data-tone="confirm"
              onClick={() =>
                void runMission("Test data-agent-confirm Gate", [
                  {
                    ref: "Emergency Lockout",
                    action: "press",
                  },
                ])
              }
            >
              Request Lockout Gate
            </button>
          </div>

          <div className="dock-drawer-meta">
            {lastMission && (
              <span
                className="dock-mission-status"
                data-ok={lastMission.ok ? "" : undefined}
              >
                {lastMission.ok
                  ? `OK · ${lastMission.stepsCount} steps · ${lastMission.elapsedMs}ms`
                  : "Refused by gate"}
              </span>
            )}
            <button
              type="button"
              className="dock-drawer-toggle"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              {drawerOpen
                ? "Hide Agent Logs"
                : `Agent Logs · ${mountedControls.length}`}
            </button>
          </div>
        </div>

        {pendingApproval && (
          <div className="dock-approval-banner" role="alert">
            <div className="dock-approval-copy">
              <span className="dock-approval-title">
                Human Approval Required · {pendingApproval.control}
              </span>
              <span className="dock-approval-desc">
                {pendingApproval.confirm}
              </span>
            </div>
            <div className="dock-approval-actions">
              <button
                type="button"
                className="dock-mission-btn"
                onClick={() => pendingApproval.resolve(false)}
              >
                Deny Agent
              </button>
              <button
                type="button"
                className="dock-mission-btn"
                data-tone="confirm"
                onClick={() => pendingApproval.resolve(true)}
              >
                Approve Lockout
              </button>
            </div>
          </div>
        )}

        {drawerOpen && (
          <div className="dock-drawer-body">
            <div className="dock-drawer-compare">
              <span>
                Browser-Use: <strong>12–16 calls · ~198k tok</strong> (shifting fisheye hitboxes)
              </span>
              <span>
                ui-sdk Bridge: <strong>1 act() · {lastMission ? `${lastMission.elapsedMs}ms` : "<20ms"}</strong> (reveals: true)
              </span>
            </div>

            <div className="dock-arena-output">
              <div className="dock-arena-panel">
                <div className="dock-arena-panel-head">
                  Last ActResult {lastMission ? `· ${lastMission.name}` : ""}
                </div>
                <pre className="dock-arena-pre">
                  {JSON.stringify(
                    lastMission?.result ?? {
                      hint: "Run a mission to inspect the live ActResult.",
                    },
                    null,
                    2
                  )}
                </pre>
              </div>

              <div className="dock-arena-panel">
                <div className="dock-arena-panel-head">
                  agent.snapshot() ({mountedControls.length} mounted controls)
                </div>
                <pre className="dock-arena-pre">
                  {JSON.stringify(mountedControls, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        )}
      </aside>

      <ToastRegion toaster={toaster} side="top" align="end" className="dock-toast-region">
        {() => (
          <Toast className="dock-toast-card">
            <div>
              <ToastTitle className="dock-toast-title" />
              <ToastDescription className="dock-toast-desc" />
            </div>
            <ToastClose className="dock-toast-close">Dismiss</ToastClose>
          </Toast>
        )}
      </ToastRegion>
    </div>
  )
}
