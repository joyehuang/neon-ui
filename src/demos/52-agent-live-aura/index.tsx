"use client"

import { sourceOf, type ChangeDetails, type ChangeSource } from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { withSource } from "@ui-sdk/react/observe"
import {
  createSegmentedControlController,
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import {
  createSliderController,
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider"
import {
  createSwitchController,
  Switch,
  SwitchThumb,
} from "@ui-sdk/react/switch"
import { createToggleController, Toggle } from "@ui-sdk/react/toggle"
import { useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  classifySource,
  createInitialAuras,
  createInitialChannels,
  createInitialScopeBars,
  DEMO_PHASES,
  formatSourceTag,
  LED_THRESHOLDS,
  MASTERING_PROFILES,
  MIXER_CHANNELS,
  quantizeScopeLevel,
  SCOPE_BAR_COUNT,
  type AttributionKind,
  type ChannelAuraState,
  type ChannelId,
  type ChannelState,
  type MasteringProfile,
  type ScopeBar,
  type TelemetryEntry,
} from "./data"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "52-agent-live-aura",
  number: "A05",
  title: "Live Co-Op Aura · sourceOf() & cancel()",
  subtitle:
    "Real-time 4-channel co-op mastering desk where details.source lights Human emerald vs Agent orange rings and details.cancel() physically bounces blocked agent writes.",
  inspiredBy: "Teenage Engineering TX-6 · Figma Co-Op",
  uiSdkBehaviors: [
    "details.source",
    "details.cancel()",
    "Slider",
    "Switch",
    "SegmentedControl",
    "createAgent",
  ],
  agentHighlight:
    "Distinguishes mouse, keyboard, and agent.act() mutations natively via details.source while arming details.cancel() bounces every agent write without blocking human input.",
}

const CHANNEL_SCALE_MARKS = [100, 75, 50, 25, 0] as const

const AGENT_PASS_PRESETS: readonly {
  readonly profile: MasteringProfile
  readonly spatial: number
  readonly limiter: number
  readonly gain: number
  readonly warmth: number
  readonly midSide: boolean
  readonly truePeak: boolean
}[] = [
  {
    profile: "club",
    spatial: 82,
    limiter: 86,
    gain: 90,
    warmth: 78,
    midSide: true,
    truePeak: true,
  },
  {
    profile: "tape",
    spatial: 64,
    limiter: 74,
    gain: 68,
    warmth: 88,
    midSide: false,
    truePeak: true,
  },
  {
    profile: "studio",
    spatial: 76,
    limiter: 80,
    gain: 62,
    warmth: 54,
    midSide: true,
    truePeak: false,
  },
]

function commitSync(shouldFlush: boolean, run: () => void) {
  if (shouldFlush) {
    try {
      flushSync(run)
      return
    } catch {
      // Fallback when already inside a React commit.
    }
  }
  run()
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent

  const [sliderControllers] = useState(() => ({
    gain: createSliderController<number>(),
    warmth: createSliderController<number>(),
    spatial: createSliderController<number>(),
    limiter: createSliderController<number>(),
  }))
  const [toggleControllers] = useState(() => ({
    gain: createToggleController(),
    warmth: createToggleController(),
    spatial: createToggleController(),
    limiter: createToggleController(),
  }))
  const [busControllers] = useState(() => ({
    gain: createSwitchController(),
    warmth: createSwitchController(),
    spatial: createSwitchController(),
    limiter: createSwitchController(),
  }))
  const [blockController] = useState(() => createSwitchController())
  const [profileController] = useState(() =>
    createSegmentedControlController<MasteringProfile>()
  )

  const [channels, setChannels] = useState<Record<ChannelId, ChannelState>>(() =>
    createInitialChannels()
  )
  const channelsRef = useRef(channels)
  channelsRef.current = channels

  const [auras, setAuras] = useState<Record<ChannelId, ChannelAuraState>>(() =>
    createInitialAuras()
  )
  const [profileAura, setProfileAura] = useState<{
    kind: AttributionKind
    bounceSeq: number
  }>({ kind: "idle", bounceSeq: 0 })

  const [blockAgent, setBlockAgent] = useState(false)
  const blockAgentRef = useRef(false)
  blockAgentRef.current = blockAgent

  const [modality, setModality] = useState<ChangeSource>("mouse")
  const [counts, setCounts] = useState({ human: 0, agent: 0, cancelled: 0 })
  const [scopeBars, setScopeBars] = useState<ScopeBar[]>(() =>
    createInitialScopeBars()
  )
  const [telemetry, setTelemetry] = useState<TelemetryEntry[]>([])
  const [banner, setBanner] = useState<{
    kind: AttributionKind
    text: string
  }>({
    kind: "idle",
    text: "Drag faders for Emerald HUMAN · Run Agent for Orange AGENT",
  })

  const [demoRunning, setDemoRunning] = useState(false)
  const [demoPhaseIndex, setDemoPhaseIndex] = useState(0)

  const channelElsRef = useRef<Partial<Record<ChannelId, HTMLElement | null>>>(
    {}
  )
  const eventSeqRef = useRef(0)
  const agentPresetIdxRef = useRef(0)
  const demoRunIdRef = useRef(0)
  const demoAbortRef = useRef<AbortController | null>(null)
  const mountedRef = useRef(true)
  const inDemoActionRef = useRef(false)
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set())

  useEffect(() => {
    for (const spec of MIXER_CHANNELS) {
      const el = channelElsRef.current[spec.id]
      if (!el) continue
      const val = channels[spec.id].value
      const ghost = auras[spec.id].ghostValue ?? val
      el.style.setProperty("--ch-value", `${val}%`)
      el.style.setProperty("--ch-ghost", `${ghost}%`)
    }
  }, [channels, auras])

  const clearScheduledTimers = useCallback(() => {
    demoRunIdRef.current += 1
    demoAbortRef.current?.abort()
    demoAbortRef.current = null
    for (const id of timersRef.current) {
      clearTimeout(id)
    }
    timersRef.current.clear()
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearScheduledTimers()
    }
  }, [clearScheduledTimers])

  const pushTelemetry = useCallback(
    (
      kind: Exclude<AttributionKind, "idle">,
      sourceTag: string,
      control: string,
      detail: string,
      reason: string,
      intensityValue: number
    ) => {
      eventSeqRef.current += 1
      const seq = eventSeqRef.current
      const entry: TelemetryEntry = {
        id: `evt-${seq}`,
        control,
        kind,
        sourceTag,
        detail,
        reason,
      }
      const level =
        kind === "cancelled" ? 10 : quantizeScopeLevel(intensityValue)

      setCounts((prev) => ({
        human: prev.human + (kind === "human" ? 1 : 0),
        agent: prev.agent + (kind === "agent" ? 1 : 0),
        cancelled: prev.cancelled + (kind === "cancelled" ? 1 : 0),
      }))
      setTelemetry((prev) => [entry, ...prev].slice(0, 6))
      setScopeBars((prev) =>
        [...prev, { id: `bar-${seq}`, kind, level }].slice(-SCOPE_BAR_COUNT)
      )
      setBanner({
        kind,
        text:
          kind === "cancelled"
            ? `details.cancel() bounced agent write on ${control} (${detail})`
            : `${sourceTag} ${control} → ${detail} (${reason})`,
      })
    },
    []
  )

  const recordChannelAttribution = useCallback(
    (
      channelId: ChannelId,
      kind: Exclude<AttributionKind, "idle">,
      sourceTag: string,
      ghostValue: number | null
    ) => {
      setAuras((prev) => {
        const cur = prev[channelId]
        return {
          ...prev,
          [channelId]: {
            kind,
            sourceTag,
            ghostValue,
            ghostKind:
              kind === "agent" || kind === "cancelled" ? kind : null,
            pulseSeq: cur.pulseSeq + 1,
            bounceSeq:
              kind === "cancelled" ? cur.bounceSeq + 1 : cur.bounceSeq,
            activePulse: true,
          },
        }
      })
    },
    []
  )

  const handleSliderChange = useCallback(
    (
      spec: (typeof MIXER_CHANNELS)[number],
      next: number,
      details: ChangeDetails<string>
    ) => {
      setModality(details.source)

      if (blockAgentRef.current && details.source === "agent") {
        details.cancel()
        const kept = channelsRef.current[spec.id].value
        commitSync(true, () => {
          recordChannelAttribution(spec.id, "cancelled", "[CANCELLED]", next)
          pushTelemetry(
            "cancelled",
            "[CANCELLED]",
            spec.label,
            `kept ${kept}% ✕ ${Math.round(next)}%`,
            "details.cancel()",
            next
          )
        })
        return
      }

      const kind = classifySource(details.source, details.reason)
      const tag = formatSourceTag(details.source, details.reason)

      commitSync(details.source === "agent" || inDemoActionRef.current, () => {
        setChannels((prev) => {
          const nextState = {
            ...prev,
            [spec.id]: { ...prev[spec.id], value: next },
          }
          channelsRef.current = nextState
          return nextState
        })

        if (kind !== "programmatic") {
          recordChannelAttribution(
            spec.id,
            kind,
            tag,
            kind === "agent" ? next : null
          )
          pushTelemetry(
            kind,
            tag,
            spec.label,
            `${Math.round(next)}% (${spec.formatReadout(next)})`,
            details.reason,
            next
          )
        }
      })
    },
    [pushTelemetry, recordChannelAttribution]
  )

  const handleToggleChange = useCallback(
    (
      spec: (typeof MIXER_CHANNELS)[number],
      next: boolean,
      details: ChangeDetails<string>
    ) => {
      setModality(details.source)

      if (blockAgentRef.current && details.source === "agent") {
        details.cancel()
        commitSync(true, () => {
          recordChannelAttribution(
            spec.id,
            "cancelled",
            "[CANCELLED]",
            channelsRef.current[spec.id].value
          )
          pushTelemetry(
            "cancelled",
            "[CANCELLED]",
            spec.toggleLabel,
            `blocked ${next ? "ON" : "OFF"}`,
            "details.cancel()",
            85
          )
        })
        return
      }

      const kind = classifySource(details.source, details.reason)
      const tag = formatSourceTag(details.source, details.reason)

      commitSync(details.source === "agent" || inDemoActionRef.current, () => {
        setChannels((prev) => {
          const nextState = {
            ...prev,
            [spec.id]: { ...prev[spec.id], toggle: next },
          }
          channelsRef.current = nextState
          return nextState
        })

        if (kind !== "programmatic") {
          recordChannelAttribution(
            spec.id,
            kind,
            tag,
            kind === "agent" ? channelsRef.current[spec.id].value : null
          )
          pushTelemetry(
            kind,
            tag,
            spec.toggleLabel,
            next ? "ENGAGED" : "BYPASSED",
            details.reason,
            next ? 78 : 42
          )
        }
      })
    },
    [pushTelemetry, recordChannelAttribution]
  )

  const handleBusChange = useCallback(
    (
      spec: (typeof MIXER_CHANNELS)[number],
      next: boolean,
      details: ChangeDetails<string>
    ) => {
      setModality(details.source)

      if (blockAgentRef.current && details.source === "agent") {
        details.cancel()
        commitSync(true, () => {
          recordChannelAttribution(
            spec.id,
            "cancelled",
            "[CANCELLED]",
            channelsRef.current[spec.id].value
          )
          pushTelemetry(
            "cancelled",
            "[CANCELLED]",
            spec.switchLabel,
            `blocked ${next ? "ON" : "OFF"}`,
            "details.cancel()",
            88
          )
        })
        return
      }

      const kind = classifySource(details.source, details.reason)
      const tag = formatSourceTag(details.source, details.reason)

      commitSync(details.source === "agent" || inDemoActionRef.current, () => {
        setChannels((prev) => {
          const nextState = {
            ...prev,
            [spec.id]: { ...prev[spec.id], bus: next },
          }
          channelsRef.current = nextState
          return nextState
        })

        if (kind !== "programmatic") {
          recordChannelAttribution(
            spec.id,
            kind,
            tag,
            kind === "agent" ? channelsRef.current[spec.id].value : null
          )
          pushTelemetry(
            kind,
            tag,
            spec.switchLabel,
            next ? "ROUTED" : "OFF",
            details.reason,
            next ? 72 : 36
          )
        }
      })
    },
    [pushTelemetry, recordChannelAttribution]
  )

  const handleProfileChange = useCallback(
    (next: MasteringProfile | null, details: ChangeDetails<string>) => {
      if (!next) return
      setModality(details.source)

      if (blockAgentRef.current && details.source === "agent") {
        details.cancel()
        commitSync(true, () => {
          setProfileAura((prev) => ({
            kind: "cancelled",
            bounceSeq: prev.bounceSeq + 1,
          }))
          pushTelemetry(
            "cancelled",
            "[CANCELLED]",
            "Mastering Profile",
            `blocked ${next.toUpperCase()}`,
            "details.cancel()",
            92
          )
        })
        return
      }

      const kind = classifySource(details.source, details.reason)
      const tag = formatSourceTag(details.source, details.reason)

      commitSync(details.source === "agent" || inDemoActionRef.current, () => {
        if (kind !== "programmatic") {
          setProfileAura((prev) => ({
            kind,
            bounceSeq: prev.bounceSeq,
          }))
          pushTelemetry(
            kind,
            tag,
            "Mastering Profile",
            next.toUpperCase(),
            details.reason,
            66
          )
        }
      })
    },
    [pushTelemetry]
  )

  const handleBlockAgentChange = useCallback(
    (next: boolean, details: ChangeDetails<string>) => {
      setModality(details.source)
      if (blockAgentRef.current && !next && details.source === "agent") {
        details.cancel()
        commitSync(true, () => {
          pushTelemetry(
            "cancelled",
            "[CANCELLED]",
            "Block Agent Writes",
            "agent cannot disarm guard",
            "details.cancel()",
            100
          )
        })
        return
      }

      blockAgentRef.current = next
      commitSync(details.source === "agent" || inDemoActionRef.current, () => {
        setBlockAgent(next)
        const kind = classifySource(details.source, details.reason)
        const tag = formatSourceTag(details.source, details.reason)
        if (kind !== "programmatic") {
          pushTelemetry(
            kind,
            tag,
            "Block Agent Writes",
            next ? "GUARD ARMED" : "CO-OP OPEN",
            details.reason,
            next ? 90 : 48
          )
        }
      })
    },
    [pushTelemetry]
  )

  const stopDemo = useCallback(() => {
    clearScheduledTimers()
    setDemoRunning(false)
    setDemoPhaseIndex(0)
    setBanner({
      kind: "idle",
      text: "Demo stopped · drag any fader or click Run Co-Op Agent",
    })
  }, [clearScheduledTimers])

  const resetConsoleControls = useCallback(() => {
    blockAgentRef.current = false
    setBlockAgent(false)
    blockController.setChecked(false, { reason: "imperative" })
    profileController.setValue("studio", { reason: "imperative" })
    for (const spec of MIXER_CHANNELS) {
      sliderControllers[spec.id].setValue(spec.defaultValue, {
        reason: "imperative",
      })
      toggleControllers[spec.id].setPressed(spec.defaultToggle, {
        reason: "imperative",
      })
      busControllers[spec.id].setChecked(spec.defaultSwitch, {
        reason: "imperative",
      })
    }
    const initial = createInitialChannels()
    channelsRef.current = initial
    setChannels(initial)
    setAuras(createInitialAuras())
    setProfileAura({ kind: "idle", bounceSeq: 0 })
    setCounts({ human: 0, agent: 0, cancelled: 0 })
    setScopeBars(createInitialScopeBars())
    setTelemetry([])
  }, [
    blockController,
    busControllers,
    profileController,
    sliderControllers,
    toggleControllers,
  ])

  const resetStudio = useCallback(() => {
    clearScheduledTimers()
    setDemoRunning(false)
    setDemoPhaseIndex(0)
    resetConsoleControls()
    setBanner({
      kind: "idle",
      text: "Console reset · drag any fader or press Play Demo",
    })
  }, [clearScheduledTimers, resetConsoleControls])

  const runCoOpAgent = useCallback(async () => {
    if (!activeAgent) return
    if (demoRunning) {
      clearScheduledTimers()
      setDemoRunning(false)
      setDemoPhaseIndex(0)
    }

    const preset =
      AGENT_PASS_PRESETS[agentPresetIdxRef.current % AGENT_PASS_PRESETS.length]
    agentPresetIdxRef.current += 1

    if (blockAgentRef.current) {
      await activeAgent.act({
        steps: [{ ref: "Gain", action: "setValue", args: [preset.gain] }],
      })
      if (!mountedRef.current) return
      await activeAgent.act({
        steps: [{ ref: "Warmth", action: "setValue", args: [preset.warmth] }],
      })
      return
    }

    await activeAgent.act({
      steps: [
        { ref: "Spatial Width", action: "setValue", args: [preset.spatial] },
        { ref: "Limiter", action: "setValue", args: [preset.limiter] },
        { ref: "Mid-Side", action: "setPressed", args: [preset.midSide] },
        { ref: "Mastering Profile", action: "setValue", args: [preset.profile] },
      ],
    })
  }, [activeAgent, clearScheduledTimers, demoRunning])

  const startDemo = useCallback(() => {
    if (!activeAgent) return
    clearScheduledTimers()
    const runId = demoRunIdRef.current
    const abort = new AbortController()
    demoAbortRef.current = abort
    setDemoRunning(true)
    setDemoPhaseIndex(1)
    resetConsoleControls()

    const wait = (ms: number) =>
      new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => {
          timersRef.current.delete(timer)
          resolve(demoRunIdRef.current === runId)
        }, ms)
        timersRef.current.add(timer)
      })

    const runHumanStep = (fn: () => void) => {
      inDemoActionRef.current = true
      try {
        withSource("mouse", fn)
      } finally {
        inDemoActionRef.current = false
      }
    }

    const runChoreography = async () => {
      if (!(await wait(300))) return
      runHumanStep(() =>
        sliderControllers.gain.setValue(64, { reason: "drag" })
      )
      if (!(await wait(400))) return
      runHumanStep(() =>
        sliderControllers.gain.setValue(74, { reason: "drag" })
      )
      if (!(await wait(450))) return
      runHumanStep(() =>
        sliderControllers.warmth.setValue(54, { reason: "drag" })
      )
      if (!(await wait(400))) return
      runHumanStep(() =>
        sliderControllers.warmth.setValue(64, { reason: "drag" })
      )
      runHumanStep(() => toggleControllers.warmth.setPressed(true))

      if (!(await wait(500))) return
      setDemoPhaseIndex(2)
      await activeAgent.act(
        {
          steps: [
            { ref: "Spatial Width", action: "setValue", args: [82] },
            { ref: "Mid-Side", action: "setPressed", args: [true] },
          ],
        },
        { signal: abort.signal }
      )
      if (demoRunIdRef.current !== runId) return

      if (!(await wait(750))) return
      await activeAgent.act(
        {
          steps: [
            { ref: "Limiter", action: "setValue", args: [86] },
            { ref: "True Peak", action: "setPressed", args: [true] },
            { ref: "Mastering Profile", action: "setValue", args: ["club"] },
          ],
        },
        { signal: abort.signal }
      )
      if (demoRunIdRef.current !== runId) return

      if (!(await wait(700))) return
      setDemoPhaseIndex(3)
      runHumanStep(() => blockController.setChecked(true))

      if (!(await wait(550))) return
      setDemoPhaseIndex(4)
      await activeAgent.act(
        {
          steps: [{ ref: "Gain", action: "setValue", args: [94] }],
        },
        { signal: abort.signal }
      )
      if (demoRunIdRef.current !== runId) return

      if (!(await wait(350))) return
      runHumanStep(() =>
        sliderControllers.gain.setValue(66, { reason: "drag" })
      )

      if (!(await wait(450))) return
      await activeAgent.act(
        {
          steps: [{ ref: "Warmth", action: "setValue", args: [92] }],
        },
        { signal: abort.signal }
      )
      if (demoRunIdRef.current !== runId) return

      if (!(await wait(350))) return
      runHumanStep(() =>
        sliderControllers.warmth.setValue(72, { reason: "drag" })
      )

      if (!(await wait(650))) return
      setDemoPhaseIndex(5)

      if (!(await wait(550))) return
      if (demoRunIdRef.current === runId) {
        setDemoRunning(false)
        setDemoPhaseIndex(0)
        setBanner({
          kind: "human",
          text: "Duet complete · Guard armed · drag faders or run Agent",
        })
      }
    }

    void runChoreography()
  }, [
    activeAgent,
    blockController,
    clearScheduledTimers,
    resetConsoleControls,
    sliderControllers,
    toggleControllers,
  ])

  const handleToggleDemo = useCallback(() => {
    if (demoRunning) {
      stopDemo()
    } else {
      startDemo()
    }
  }, [demoRunning, startDemo, stopDemo])

  const activePhase = DEMO_PHASES.find((item) => item.index === demoPhaseIndex)

  const totalEvents = counts.human + counts.agent + counts.cancelled
  const humanW =
    totalEvents > 0 ? Math.round((counts.human / totalEvents) * 300) : 0
  const agentW =
    totalEvents > 0 ? Math.round((counts.agent / totalEvents) * 300) : 0
  const cancelW =
    totalEvents > 0 ? Math.max(0, 300 - humanW - agentW) : 0

  return (
    <div
      className="demo-live-aura"
      data-demo-running={demoRunning ? "" : undefined}
      data-agent-blocked={blockAgent ? "" : undefined}
      onPointerDownCapture={(event) => setModality(sourceOf(event.nativeEvent))}
      onKeyDownCapture={(event) => setModality(sourceOf(event.nativeEvent))}
    >
      <div className="la-deck">
        <header className="la-topbar">
          <div className="la-brand">
            <span className="la-badge">{meta.number}</span>
            <div className="la-title-group">
              <h2 className="la-title">{meta.title}</h2>
              <p className="la-subtitle">
                TX-6 CO-OP MIXER · {meta.inspiredBy.toUpperCase()}
              </p>
            </div>
          </div>

          <div className="la-topbar-controls">
            <div
              className="la-profile-wrap"
              data-aura={profileAura.kind}
              data-bounce={
                profileAura.kind === "cancelled"
                  ? profileAura.bounceSeq % 2 === 0
                    ? "a"
                    : "b"
                  : undefined
              }
            >
              <span className="la-profile-label" aria-hidden="true">
                Profile
              </span>
              <SegmentedControl
                aria-label="Mastering Profile"
                defaultValue="studio"
                controller={profileController}
                onValueChange={handleProfileChange}
              >
                <SegmentedControlIndicator />
                {MASTERING_PROFILES.map((item) => (
                  <SegmentedControlItem key={item.value} value={item.value}>
                    {item.label}
                  </SegmentedControlItem>
                ))}
              </SegmentedControl>
            </div>

            <Button className="la-btn la-btn-agent" onClick={runCoOpAgent}>
              Run Co-Op Agent
            </Button>

            <Button
              className="la-btn la-btn-demo"
              data-running={demoRunning ? "" : undefined}
              onClick={handleToggleDemo}
            >
              <span aria-hidden="true">{demoRunning ? "■" : "▶"}</span>
              {demoRunning ? "Stop" : "Play Demo"}
            </Button>
          </div>
        </header>

        <section
          className="la-guard-rail"
          data-armed={blockAgent ? "" : undefined}
          aria-label="Agent Write Guard"
        >
          <div className="la-guard-left">
            <Field className="la-guard-field">
              <div className="la-guard-label-stack">
                <FieldLabel className="la-guard-label">
                  Block Agent Writes
                </FieldLabel>
                <span className="la-guard-sub">
                  details.cancel() · rejects agent, human glides free
                </span>
              </div>
              <Switch
                className="la-guard-switch"
                defaultChecked={false}
                controller={blockController}
                onCheckedChange={handleBlockAgentChange}
              >
                <SwitchThumb />
              </Switch>
            </Field>

            <span className="la-guard-status">
              <span className="la-guard-lamp" aria-hidden="true" />
              {blockAgent ? "GUARD ARMED · CANCEL AGENT" : "CO-OP OPEN"}
            </span>
          </div>

          <div className="la-guard-right">
            <div className="la-banner-pill" data-kind={banner.kind}>
              <span className="la-banner-dot" aria-hidden="true" />
              <span className="la-banner-text">
                {activePhase
                  ? `STEP ${activePhase.index}/5 · ${activePhase.label} — ${activePhase.detail}`
                  : banner.text}
              </span>
            </div>

            <Button className="la-btn" onClick={resetStudio}>
              Reset Mix
            </Button>
          </div>
        </section>

        <section
          className="la-mixer-chassis"
          aria-label="4-Channel Co-Op Hardware Mixer"
        >
          <div className="la-channel-grid">
            {MIXER_CHANNELS.map((spec) => {
              const ch = channels[spec.id]
              const aura = auras[spec.id]
              const effectiveLevel = ch.bus
                ? ch.value
                : Math.round(ch.value * 0.68)

              return (
                <article
                  key={spec.id}
                  ref={(node) => {
                    channelElsRef.current[spec.id] = node
                  }}
                  className="la-channel"
                  data-channel={spec.id}
                  data-aura={aura.kind}
                  data-pulse={
                    aura.kind === "human" || aura.kind === "agent"
                      ? aura.pulseSeq % 2 === 0
                        ? "a"
                        : "b"
                      : undefined
                  }
                  data-bounce={
                    aura.kind === "cancelled"
                      ? aura.bounceSeq % 2 === 0
                        ? "a"
                        : "b"
                      : undefined
                  }
                >
                  <div className="la-ch-head">
                    <div className="la-ch-id-col">
                      <span className="la-ch-slot">{spec.slotCode}</span>
                      <span className="la-ch-sub">{spec.subtitle}</span>
                    </div>
                    <span className="la-aura-pill">
                      <span className="la-aura-dot" aria-hidden="true" />
                      {aura.kind === "idle"
                        ? "IDLE"
                        : aura.kind === "human"
                          ? "HUMAN"
                          : aura.kind === "agent"
                            ? "AGENT"
                            : "CANCELLED"}
                    </span>
                  </div>

                  <div className="la-oled-box">
                    <div className="la-oled-metrics">
                      <span className="la-oled-value">
                        {spec.formatReadout(ch.value)}
                      </span>
                      <span className="la-oled-source">{aura.sourceTag}</span>
                    </div>
                    <div className="la-led-strip" aria-hidden="true">
                      {LED_THRESHOLDS.map((threshold) => (
                        <span
                          key={threshold}
                          className="la-led"
                          data-lit={effectiveLevel >= threshold ? "" : undefined}
                          data-peak={threshold >= 84 ? "" : undefined}
                        />
                      ))}
                    </div>
                  </div>

                  <Field className="la-channel-field">
                    <Slider
                      orientation="vertical"
                      min={0}
                      max={100}
                      step={1}
                      defaultValue={spec.defaultValue}
                      controller={sliderControllers[spec.id]}
                      format={(val) => `${Math.round(val)}%`}
                      onValueChange={(next, details) =>
                        handleSliderChange(spec, next, details)
                      }
                    >
                      <div className="la-slider-header">
                        <FieldLabel className="la-ch-label">
                          {spec.label}
                        </FieldLabel>
                        <SliderValue className="la-slider-output" />
                      </div>

                      <div className="la-fader-bay">
                        <div className="la-fader-scale" aria-hidden="true">
                          {CHANNEL_SCALE_MARKS.map((mark) => (
                            <span key={mark}>{mark}</span>
                          ))}
                        </div>

                        <div className="la-fader-center">
                          <SliderControl>
                            <SliderTrack>
                              <SliderIndicator />
                              <SliderThumb />
                            </SliderTrack>
                          </SliderControl>
                        </div>

                        <div className="la-fader-scale-right" aria-hidden="true">
                          {CHANNEL_SCALE_MARKS.map((mark) => (
                            <span
                              key={mark}
                              className="la-tick"
                              data-major={mark % 50 === 0 ? "" : undefined}
                            />
                          ))}
                          {aura.ghostValue !== null && aura.ghostKind !== null && (
                            <div className="la-ghost-rail">
                              <span
                                className="la-ghost-pip"
                                data-ghost-kind={aura.ghostKind}
                                data-ghost-bounce={
                                  aura.ghostKind === "cancelled"
                                    ? aura.bounceSeq % 2 === 0
                                      ? "a"
                                      : "b"
                                    : undefined
                                }
                              >
                                {aura.ghostKind === "cancelled"
                                  ? `✕${Math.round(aura.ghostValue)}`
                                  : `A${Math.round(aura.ghostValue)}`}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </Slider>
                  </Field>

                  <div className="la-ch-footer">
                    <div className="la-ch-toggle-row">
                      <Toggle
                        className="la-ch-toggle"
                        defaultPressed={spec.defaultToggle}
                        controller={toggleControllers[spec.id]}
                        onPressedChange={(next, details) =>
                          handleToggleChange(spec, next, details)
                        }
                      >
                        {spec.toggleLabel}
                      </Toggle>
                    </div>

                    <Field className="la-ch-switch-field">
                      <FieldLabel className="la-ch-switch-label">
                        {spec.switchLabel}
                      </FieldLabel>
                      <Switch
                        defaultChecked={spec.defaultSwitch}
                        controller={busControllers[spec.id]}
                        onCheckedChange={(next, details) =>
                          handleBusChange(spec, next, details)
                        }
                      >
                        <SwitchThumb />
                      </Switch>
                    </Field>
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        <section
          className="la-bottom-grid"
          aria-label="Source Attribution Oscilloscope and Telemetry"
        >
          <div className="la-scope-card">
            <div className="la-card-head">
              <h3 className="la-card-kicker">Source Attribution Oscilloscope</h3>
              <span className="la-sensor-tag">
                sourceOf(): {modality.toUpperCase()}
              </span>
            </div>

            <div className="la-counters">
              <div className="la-counter-box" data-kind="human">
                <span className="la-counter-label">Human Events</span>
                <span className="la-counter-val" data-testid="count-human">
                  {counts.human}
                </span>
              </div>
              <div className="la-counter-box" data-kind="agent">
                <span className="la-counter-label">Agent Events</span>
                <span className="la-counter-val" data-testid="count-agent">
                  {counts.agent}
                </span>
              </div>
              <div className="la-counter-box" data-kind="cancelled">
                <span className="la-counter-label">Cancelled Agent</span>
                <span className="la-counter-val" data-testid="count-cancelled">
                  {counts.cancelled}
                </span>
              </div>
            </div>

            <div className="la-scope-screen" aria-hidden="true">
              <div className="la-scope-bars">
                {scopeBars.map((bar) => (
                  <span
                    key={bar.id}
                    className="la-scope-bar"
                    data-kind={bar.kind}
                    data-level={bar.level}
                  />
                ))}
              </div>
              <svg
                className="la-ratio-svg"
                viewBox="0 0 300 6"
                preserveAspectRatio="none"
              >
                <rect x="0" y="0" width={humanW} height="6" fill="#34d399" />
                <rect x={humanW} y="0" width={agentW} height="6" fill="#ff5c16" />
                <rect
                  x={humanW + agentW}
                  y="0"
                  width={cancelW}
                  height="6"
                  fill="#f87171"
                />
              </svg>
            </div>
          </div>

          <div className="la-telemetry-card">
            <div className="la-card-head">
              <h3 className="la-card-kicker">Live Telemetry Strip</h3>
              <span className="la-sensor-tag">details.source · cancel()</span>
            </div>

            {telemetry.length === 0 ? (
              <div className="la-telemetry-empty">
                Awaiting console events · Drag a fader, press arrow keys, or
                launch Co-Op Agent
              </div>
            ) : (
              <ul className="la-telemetry-list" aria-label="Telemetry events">
                {telemetry.map((item) => (
                  <li
                    key={item.id}
                    className="la-telemetry-item"
                    data-kind={item.kind}
                  >
                    <span className="la-telem-tag">{item.sourceTag}</span>
                    <span className="la-telem-control">{item.control}</span>
                    <span className="la-telem-detail">{item.detail}</span>
                    <span className="la-telem-reason">{item.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
