"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import type { AgentComponent, AgentStep } from "@ui-sdk/react/agent"
import {
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from "@ui-sdk/react/resizable"
import {
  createToaster,
  Toast,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from "@ui-sdk/react/toast"
import { useCallback, useEffect, useRef, useState } from "react"
import { CommandPalette } from "./components/CommandPalette"
import { DeckToolbar } from "./components/DeckToolbar"
import { InspectorPane } from "./components/InspectorPane"
import { SynthDeck } from "./components/SynthDeck"
import {
  createDeckAgent,
  CYBER_OVERDRIVE_STEPS,
  registerDeckWebMCP,
  SYNTHWAVE_CHILL_STEPS,
  type DeckAgent,
} from "./lib/agent"
import { synthAudio } from "./lib/synth-audio"
import type { NeonMatrixChangeReason } from "./primitives/neon-matrix"
import {
  DEFAULT_PADS,
  MATRIX_ROWS,
  type PendingConfirm,
  type SynthVoice,
  type TelemetryEvent,
  type VisualMode,
} from "./types"

const DEFAULT_PATCH_NAME = "OP-00 FIELD"
const DEFAULT_HARDWARE_ACCENT = "#ff4d00"

export const synthDeckMeta = {
  id: "00-synth-deck",
  number: "00",
  title: "OP-00 Tactile Synth Deck",
  subtitle:
    "Dieter Rams & Teenage Engineering 16-pad hardware sequencer with WebAudio engine, OLED oscilloscope, command palette, and full agent telemetry inspector.",
  inspiredBy: "Teenage Engineering OP-1 · Dieter Rams",
  uiSdkBehaviors: [
    "NeonMatrix",
    "Resizable",
    "ColorPicker",
    "Waterfall",
    "Command",
    "AlertDialog",
  ],
  agentHighlight:
    "Executes multi-control synth patches via agent.act(), redacts Vault Access Key with data-agent-secret, gates Core Purge with data-agent-confirm, and blocks agent BPM via details.cancel().",
} as const

export type SynthDeckAppProps = {
  agent?: DeckAgent
  embedded?: boolean
  rtl?: boolean
  onRtlChange?: (next: boolean) => void
  xray?: boolean
  onXrayChange?: (next: boolean) => void
}

export function SynthDeckApp({
  agent: externalAgent,
  embedded = false,
  rtl: externalRtl,
  onRtlChange: onExternalRtlChange,
  xray: externalXray,
  onXrayChange: onExternalXrayChange,
}: SynthDeckAppProps = {}) {
  const [toaster] = useState(() => createToaster())
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(
    null
  )

  const [agent] = useState<DeckAgent>(() => {
    if (externalAgent) return externalAgent
    return createDeckAgent((step, signal) => {
      return new Promise<boolean>((resolve) => {
        const finish = (approved: boolean) => {
          setPendingConfirm(null)
          resolve(approved)
        }
        const onAbort = () => finish(false)
        signal.addEventListener("abort", onAbort, { once: true })
        setPendingConfirm({
          control: step.label ?? step.ref,
          action: step.action,
          confirm: step.confirm ?? "Approve this agent action?",
          resolve: (approved) => {
            signal.removeEventListener("abort", onAbort)
            finish(approved)
          },
        })
      })
    })
  })

  const [patchName, setPatchName] = useState(DEFAULT_PATCH_NAME)
  const [voice, setVoice] = useState<SynthVoice>("cyber-saw")
  const [visualMode, setVisualMode] = useState<VisualMode>("waveform")
  const [bpm, setBpm] = useState(118)
  const [cutoff, setCutoff] = useState(64)
  const [glowIntensity, setGlowIntensity] = useState(82)
  const [accentColor, setAccentColor] = useState(DEFAULT_HARDWARE_ACCENT)
  const [overdrive, setOverdrive] = useState(false)
  const [vibeScore, setVibeScore] = useState<number | null>(4)
  const [vaultKey, setVaultKey] = useState("")
  const [pads, setPads] = useState<string[]>(DEFAULT_PADS)

  const [audioEnabled, setAudioEnabled] = useState(true)
  const [localRtl, setLocalRtl] = useState(false)
  const [localXray, setLocalXray] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [activeStep, setActiveStep] = useState(-1)
  const [agentTempoGuard, setAgentTempoGuard] = useState(false)

  const rtl = externalRtl ?? localRtl
  const xray = externalXray ?? localXray

  const updateRtl = useCallback(
    (next: boolean) => {
      if (onExternalRtlChange) {
        onExternalRtlChange(next)
      } else {
        setLocalRtl(next)
      }
    },
    [onExternalRtlChange]
  )

  const updateXray = useCallback(
    (next: boolean) => {
      if (onExternalXrayChange) {
        onExternalXrayChange(next)
      } else {
        setLocalXray(next)
      }
    },
    [onExternalXrayChange]
  )

  const [snapshot, setSnapshot] = useState<AgentComponent[]>([])
  const [lastActOutput, setLastActOutput] = useState<unknown>(null)
  const [telemetry, setTelemetry] = useState<TelemetryEvent[]>([])
  const [lastSource, setLastSource] = useState("human")

  const eventCounter = useRef(0)

  const logEvent = useCallback(
    (
      control: string,
      value: string,
      reason: string,
      source: string,
      status: "applied" | "cancelled"
    ) => {
      eventCounter.current += 1
      const now = performance.now()
      const durationMs = source === "agent" ? 18 : 34
      setLastSource(source)
      setTelemetry((prev) =>
        [
          {
            id: `ev-${eventCounter.current}`,
            control,
            value,
            reason,
            source,
            status,
            startMs: now,
            durationMs,
          },
          ...prev,
        ].slice(0, 20)
      )
    },
    []
  )

  const refreshSnapshot = useCallback(() => {
    setSnapshot(agent.snapshot().filter((entry) => !entry.offPage))
  }, [agent])

  useEffect(() => {
    refreshSnapshot()
  }, [
    refreshSnapshot,
    audioEnabled,
    rtl,
    xray,
    patchName,
    voice,
    visualMode,
    bpm,
    cutoff,
    glowIntensity,
    accentColor,
    overdrive,
    vibeScore,
    vaultKey,
    pads,
  ])

  useEffect(() => {
    refreshSnapshot()
    const unsub = agent.subscribe(() => {
      refreshSnapshot()
    })
    const unregisterWebMcp = embedded ? () => {} : registerDeckWebMCP(agent)
    return () => {
      unsub()
      unregisterWebMcp()
    }
  }, [agent, embedded, refreshSnapshot])

  useEffect(() => {
    return () => {
      toaster.dismiss()
      synthAudio.dispose()
    }
  }, [toaster])

  useEffect(() => {
    if (embedded) return
    document.documentElement.dataset.surface = "light"
    return () => {
      delete document.documentElement.dataset.surface
    }
  }, [embedded])

  useEffect(() => {
    if (embedded) return
    document.documentElement.dir = rtl ? "rtl" : "ltr"
    return () => {
      document.documentElement.dir = "ltr"
    }
  }, [embedded, rtl])

  useEffect(() => {
    document.documentElement.style.setProperty("--neon-accent", accentColor)
    document.documentElement.style.setProperty(
      "--neon-glow-alpha",
      String(Math.round(glowIntensity) / 100)
    )
    return () => {
      if (embedded) {
        document.documentElement.style.removeProperty("--neon-accent")
        document.documentElement.style.removeProperty("--neon-glow-alpha")
      }
    }
  }, [accentColor, embedded, glowIntensity])

  const synthStateRef = useRef({
    pads,
    voice,
    cutoff,
    overdrive,
    audioEnabled,
  })
  synthStateRef.current = { pads, voice, cutoff, overdrive, audioEnabled }

  useEffect(() => {
    if (!isPlaying) {
      setActiveStep(-1)
      return
    }
    const stepMs = Math.max(90, Math.round(60000 / bpm / 2))
    let current = 0
    const tick = () => {
      setActiveStep(current)
      const s = synthStateRef.current
      if (s.audioEnabled) {
        const colId = String(current + 1)
        for (const row of MATRIX_ROWS) {
          if (s.pads.includes(`${row.id}:${colId}`)) {
            synthAudio.triggerNote({
              freq: row.freq,
              voice: s.voice,
              cutoff: s.cutoff,
              overdrive: s.overdrive,
              durationSec: (stepMs / 1000) * 0.9,
            })
          }
        }
      }
      current = (current + 1) % 4
    }
    tick()
    const timer = window.setInterval(tick, stepMs)
    return () => window.clearInterval(timer)
  }, [isPlaying, bpm])

  const resetDeck = useCallback(
    (source: string) => {
      setPatchName(DEFAULT_PATCH_NAME)
      setVoice("cyber-saw")
      setVisualMode("waveform")
      setBpm(118)
      setCutoff(64)
      setGlowIntensity(82)
      setAccentColor(DEFAULT_HARDWARE_ACCENT)
      setOverdrive(false)
      setVibeScore(4)
      setPads([])
      setIsPlaying(false)
      logEvent(
        "Core Purge",
        "reset + cleared 16 pads",
        "close-press",
        source,
        "applied"
      )
      toaster.warning("Core Purged", {
        description: "Patch restored to defaults and all 16 pads cleared.",
      })
    },
    [logEvent, toaster]
  )

  const randomizeGroove = useCallback(
    (source: string) => {
      const next: string[] = []
      for (const row of MATRIX_ROWS) {
        for (let step = 1; step <= 4; step++) {
          if (Math.random() > 0.56) {
            next.push(`${row.id}:${step}`)
          }
        }
      }
      if (next.length === 0) next.push("lead:1", "bass:1")
      setPads(next)
      logEvent(
        "Randomize Groove",
        `${next.length} active pads`,
        "press",
        source,
        "applied"
      )
      toaster.info("Groove Randomized", {
        description: `Generated ${next.length} active sequencer steps.`,
      })
    },
    [logEvent, toaster]
  )

  const runAgentSteps = useCallback(
    async (title: string, steps: AgentStep[]) => {
      const result = await agent.act({ steps })
      setLastActOutput(result)
      refreshSnapshot()
      if (result.ok) {
        toaster.success(`${title} Complete`, {
          description: `Executed ${result.steps.length} step(s) via agent.act().`,
        })
      } else {
        toaster.error(`${title} Blocked`, {
          description: result.error?.message ?? "Agent step failed.",
        })
      }
    },
    [agent, refreshSnapshot, toaster]
  )

  const handlePaletteAction = useCallback(
    (commandId: string) => {
      if (commandId === "macro-cyber") {
        void runAgentSteps("Cyber Overdrive", CYBER_OVERDRIVE_STEPS)
      } else if (commandId === "macro-chill") {
        void runAgentSteps("Synthwave Chill", SYNTHWAVE_CHILL_STEPS)
      } else if (commandId === "toggle-play") {
        setIsPlaying((prev) => !prev)
      } else if (commandId === "randomize") {
        randomizeGroove("keyboard")
      } else if (commandId === "toggle-rtl") {
        updateRtl(!rtl)
      } else if (commandId === "toggle-xray") {
        updateXray(!xray)
      }
    },
    [randomizeGroove, rtl, runAgentSteps, updateRtl, updateXray, xray]
  )

  const webMcpSupported =
    typeof document !== "undefined" &&
    typeof (document as Document & { modelContext?: { registerTool?: unknown } })
      .modelContext?.registerTool === "function"

  return (
    <div
      className="neon-app"
      data-surface="light"
      data-embedded={embedded ? "" : undefined}
      data-xray={!embedded && xray ? "on" : undefined}
    >
      <DeckToolbar
        audioEnabled={audioEnabled}
        onAudioChange={(checked, details) => {
          setAudioEnabled(checked)
          logEvent(
            "Audio Engine",
            String(checked),
            details.reason,
            details.source,
            "applied"
          )
        }}
        rtl={rtl}
        onRtlChange={(checked, details) => {
          updateRtl(checked)
          logEvent(
            "RTL Layout",
            checked ? "rtl" : "ltr",
            details.reason,
            details.source,
            "applied"
          )
        }}
        xray={xray}
        onXrayChange={(checked, details) => {
          updateXray(checked)
          logEvent(
            "DOM X-Ray",
            String(checked),
            details.reason,
            details.source,
            "applied"
          )
        }}
        onOpenPalette={() => setPaletteOpen(true)}
        onPurgeConfirmed={resetDeck}
        webMcpSupported={webMcpSupported}
      />

      <main className="deck-workspace">
        <Resizable defaultLayout={[58, 42]} className="workspace-split">
          <ResizablePanel minSize={35} className="workspace-panel">
            <SynthDeck
              patchName={patchName}
              onPatchNameChange={(next, details) => {
                setPatchName(next)
                logEvent(
                  "Patch Name",
                  next,
                  details.reason,
                  details.source,
                  "applied"
                )
              }}
              voice={voice}
              onVoiceChange={(next, details) => {
                if (next) {
                  setVoice(next as SynthVoice)
                  logEvent(
                    "Synth Voice",
                    next,
                    details.reason,
                    details.source,
                    "applied"
                  )
                }
              }}
              visualMode={visualMode}
              onVisualModeChange={(next, details) => {
                if (next) {
                  setVisualMode(next as VisualMode)
                  logEvent(
                    "Visual Mode",
                    next,
                    details.reason,
                    details.source,
                    "applied"
                  )
                }
              }}
              bpm={bpm}
              onBpmChange={(next, details) => {
                if (agentTempoGuard && details.source === "agent") {
                  details.cancel()
                  logEvent(
                    "Tempo BPM",
                    `${next} BPM (blocked)`,
                    details.reason,
                    details.source,
                    "cancelled"
                  )
                  toaster.warning("Tempo Change Cancelled", {
                    description:
                      "details.cancel() blocked agent Tempo BPM update.",
                  })
                  return
                }
                setBpm(next)
                logEvent(
                  "Tempo BPM",
                  `${next} BPM`,
                  details.reason,
                  details.source,
                  "applied"
                )
              }}
              cutoff={cutoff}
              onCutoffChange={(next, details) => {
                setCutoff(next)
                logEvent(
                  "Filter Cutoff",
                  `${next}%`,
                  details.reason,
                  details.source,
                  "applied"
                )
              }}
              glowIntensity={glowIntensity}
              onGlowChange={(next, details) => {
                setGlowIntensity(next)
                logEvent(
                  "Glow Intensity",
                  `${next}%`,
                  details.reason,
                  details.source,
                  "applied"
                )
              }}
              accentColor={accentColor}
              onAccentColorChange={(next, details) => {
                setAccentColor(next)
                logEvent(
                  "Neon Aura Color",
                  next,
                  details.reason,
                  details.source,
                  "applied"
                )
              }}
              overdrive={overdrive}
              onOverdriveChange={(checked, details) => {
                setOverdrive(checked)
                logEvent(
                  "Overdrive Boost",
                  String(checked),
                  details.reason,
                  details.source,
                  "applied"
                )
              }}
              vibeScore={vibeScore}
              onVibeScoreChange={(next, details) => {
                setVibeScore(next)
                logEvent(
                  "Patch Vibe Score",
                  String(next ?? "cleared"),
                  details.reason,
                  details.source,
                  "applied"
                )
              }}
              vaultKey={vaultKey}
              onVaultKeyChange={(next, details) => {
                setVaultKey(next)
                logEvent(
                  "Vault Access Key",
                  next ? "[redacted]" : "(empty)",
                  details.reason,
                  details.source,
                  "applied"
                )
              }}
              pads={pads}
              onPadsChange={(
                next: string[],
                details: ChangeDetails<NeonMatrixChangeReason>
              ) => {
                setPads(next)
                logEvent(
                  "Neon Sequencer Grid",
                  `${next.length} active pads`,
                  details.reason,
                  details.source,
                  "applied"
                )
                if (audioEnabled && next.length > pads.length) {
                  const added = next.find((item) => !pads.includes(item))
                  const rowId = added?.split(":")[0]
                  const row = MATRIX_ROWS.find((r) => r.id === rowId)
                  if (row) {
                    synthAudio.triggerNote({
                      freq: row.freq,
                      voice,
                      cutoff,
                      overdrive,
                      durationSec: 0.16,
                    })
                  }
                }
              }}
              activeStep={activeStep}
              isPlaying={isPlaying}
              onTogglePlay={(source) => {
                setIsPlaying((prev) => !prev)
                logEvent(
                  "Toggle Playback",
                  !isPlaying ? "playing" : "paused",
                  "press",
                  source,
                  "applied"
                )
              }}
              onRandomizeGroove={randomizeGroove}
              lastSource={lastSource}
            />
          </ResizablePanel>

          <ResizableHandle aria-label="Resize synth deck and inspector" />

          <ResizablePanel minSize={28} className="workspace-panel">
            <InspectorPane
              agent={agent}
              snapshot={snapshot}
              onRefreshSnapshot={refreshSnapshot}
              lastActOutput={lastActOutput}
              onRunSteps={runAgentSteps}
              pendingConfirm={pendingConfirm}
              telemetry={telemetry}
              agentTempoGuard={agentTempoGuard}
              onAgentTempoGuardChange={(checked, details) => {
                setAgentTempoGuard(checked)
                logEvent(
                  "Agent Tempo Guard",
                  String(checked),
                  details.reason,
                  details.source,
                  "applied"
                )
              }}
            />
          </ResizablePanel>
        </Resizable>
      </main>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onAction={handlePaletteAction}
      />

      <ToastRegion toaster={toaster} side="bottom" align="end">
        {() => (
          <Toast>
            <div className="toast-body">
              <ToastTitle />
              <ToastDescription />
            </div>
            <ToastClose aria-label="Dismiss notification" />
          </Toast>
        )}
      </ToastRegion>
    </div>
  )
}
