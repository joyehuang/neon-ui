import type { ChangeSource } from "@ui-sdk/core"

export type ChannelId = "gain" | "warmth" | "spatial" | "limiter"

export type MasteringProfile = "studio" | "club" | "tape"

export type AttributionKind = "idle" | "human" | "agent" | "cancelled"

export type ChannelSpec = {
  readonly id: ChannelId
  readonly slotCode: string
  readonly label: string
  readonly subtitle: string
  readonly unitLabel: string
  readonly defaultValue: number
  readonly toggleLabel: string
  readonly toggleShort: string
  readonly defaultToggle: boolean
  readonly switchLabel: string
  readonly defaultSwitch: boolean
  readonly formatReadout: (value: number) => string
}

export const MIXER_CHANNELS: readonly ChannelSpec[] = [
  {
    id: "gain",
    slotCode: "CH 01",
    label: "Gain",
    subtitle: "Input Drive",
    unitLabel: "dB",
    defaultValue: 52,
    toggleLabel: "Pad -12dB",
    toggleShort: "PAD",
    defaultToggle: false,
    switchLabel: "Preamp Bus",
    defaultSwitch: true,
    formatReadout: (value) => {
      const db = ((value - 50) * 0.24).toFixed(1)
      return `${Number(db) >= 0 ? "+" : ""}${db} dB`
    },
  },
  {
    id: "warmth",
    slotCode: "CH 02",
    label: "Warmth",
    subtitle: "Harmonic Sat",
    unitLabel: "%",
    defaultValue: 38,
    toggleLabel: "Tube Drive",
    toggleShort: "TUBE",
    defaultToggle: false,
    switchLabel: "Tape Stage",
    defaultSwitch: true,
    formatReadout: (value) => `${Math.round(value)}%`,
  },
  {
    id: "spatial",
    slotCode: "CH 03",
    label: "Spatial Width",
    subtitle: "Stereo Field",
    unitLabel: "%",
    defaultValue: 44,
    toggleLabel: "Mid-Side",
    toggleShort: "M/S",
    defaultToggle: false,
    switchLabel: "Haas Field",
    defaultSwitch: false,
    formatReadout: (value) => `${Math.round(value + 50)}%`,
  },
  {
    id: "limiter",
    slotCode: "CH 04",
    label: "Limiter",
    subtitle: "Ceiling Guard",
    unitLabel: "dBFS",
    defaultValue: 68,
    toggleLabel: "True Peak",
    toggleShort: "ISP",
    defaultToggle: true,
    switchLabel: "Brickwall",
    defaultSwitch: true,
    formatReadout: (value) => {
      const ceiling = (-6 + (value / 100) * 5.8).toFixed(1)
      return `${ceiling} dB`
    },
  },
] as const

export const MASTERING_PROFILES: readonly {
  readonly value: MasteringProfile
  readonly label: string
  readonly targets: Record<ChannelId, number>
}[] = [
  {
    value: "studio",
    label: "Studio",
    targets: { gain: 62, warmth: 48, spatial: 72, limiter: 78 },
  },
  {
    value: "club",
    label: "Club",
    targets: { gain: 84, warmth: 76, spatial: 82, limiter: 86 },
  },
  {
    value: "tape",
    label: "Tape",
    targets: { gain: 58, warmth: 88, spatial: 60, limiter: 72 },
  },
] as const

export type ChannelState = {
  readonly value: number
  readonly toggle: boolean
  readonly bus: boolean
}

export type ChannelAuraState = {
  readonly kind: AttributionKind
  readonly sourceTag: string
  readonly ghostValue: number | null
  readonly ghostKind: "agent" | "cancelled" | null
  readonly pulseSeq: number
  readonly bounceSeq: number
  readonly activePulse: boolean
}

export type TelemetryEntry = {
  readonly id: string
  readonly control: string
  readonly kind: Exclude<AttributionKind, "idle">
  readonly sourceTag: string
  readonly detail: string
  readonly reason: string
}

export type ScopeBar = {
  readonly id: string
  readonly kind: AttributionKind
  readonly level: number
}

export type DemoPhase = {
  readonly index: number
  readonly label: string
  readonly detail: string
}

export const DEMO_PHASES: readonly DemoPhase[] = [
  {
    index: 1,
    label: "HUMAN MIX",
    detail: "Human drags Gain & Warmth → Emerald HUMAN",
  },
  {
    index: 2,
    label: "AGENT CO-OP",
    detail: "agent.act() tunes Spatial & Limiter → Orange",
  },
  {
    index: 3,
    label: "ARM GUARD",
    detail: "Block Agent Writes (details.cancel()) ON",
  },
  {
    index: 4,
    label: "BOUNCE TEST",
    detail: "Agent bounces (CANCELLED) · Human glides",
  },
  {
    index: 5,
    label: "CO-OP READY",
    detail: "Duet complete · drag faders or run Agent",
  },
] as const

export const LED_THRESHOLDS = [12, 24, 36, 48, 60, 72, 84, 94] as const

export const SCOPE_BAR_COUNT = 28

export function createInitialChannels(): Record<ChannelId, ChannelState> {
  return {
    gain: { value: 52, toggle: false, bus: true },
    warmth: { value: 38, toggle: false, bus: true },
    spatial: { value: 44, toggle: false, bus: false },
    limiter: { value: 68, toggle: true, bus: true },
  }
}

export function createInitialAuras(): Record<ChannelId, ChannelAuraState> {
  const idle = (): ChannelAuraState => ({
    kind: "idle",
    sourceTag: "READY",
    ghostValue: null,
    ghostKind: null,
    pulseSeq: 0,
    bounceSeq: 0,
    activePulse: false,
  })
  return {
    gain: idle(),
    warmth: idle(),
    spatial: idle(),
    limiter: idle(),
  }
}

export function createInitialScopeBars(): ScopeBar[] {
  return Array.from({ length: SCOPE_BAR_COUNT }, (_, idx) => ({
    id: `seed-${idx}`,
    kind: "idle",
    level: 1,
  }))
}

export function classifySource(
  source: ChangeSource,
  reason?: string
): "human" | "agent" | "programmatic" {
  if (source === "agent") return "agent"
  if (source !== "programmatic") return "human"
  if (
    reason &&
    reason !== "imperative" &&
    reason !== "reset" &&
    reason !== "restore"
  ) {
    return "human"
  }
  return "programmatic"
}

export function formatSourceTag(source: ChangeSource, reason?: string): string {
  switch (source) {
    case "agent":
      return "[AGENT]"
    case "mouse":
      return "[MOUSE]"
    case "keyboard":
      return "[KEY]"
    case "touch":
      return "[TOUCH]"
    case "pen":
      return "[PEN]"
    case "virtual":
      return "[MOUSE]"
    case "programmatic":
      if (reason === "step-key" || reason === "list-navigation") {
        return "[KEY]"
      }
      if (
        reason === "drag" ||
        reason === "track-press" ||
        reason === "press" ||
        reason === "item-press"
      ) {
        return "[MOUSE]"
      }
      return "[SYS]"
  }
}

export function quantizeScopeLevel(value: number): number {
  const clamped = Math.max(0, Math.min(100, value))
  return Math.max(2, Math.min(10, Math.round((clamped / 100) * 8) + 2))
}
