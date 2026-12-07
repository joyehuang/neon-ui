export type TetherDetent = "docked" | "peek" | "sheet" | "detached"

export type TetherZoneKey = "peek" | "sheet" | "detached"

export type TensionBand = "idle" | "low" | "mid" | "high" | "snap"

export type TetherDetentItem = {
  readonly value: TetherDetent
  readonly label: string
  readonly shortLabel: string
  readonly zoneCode: string
  readonly thresholdLabel: string
  readonly description: string
  readonly restPullY: number
}

export const DETENT_ORDER: readonly TetherDetent[] = [
  "docked",
  "peek",
  "sheet",
  "detached",
]

export const PEEK_THRESHOLD = 48
export const SHEET_THRESHOLD = 115
export const DETACH_THRESHOLD = 175
export const REDOCK_PULL_THRESHOLD = -64
export const DRAG_DEADZONE = 5
export const TAP_TOLERANCE = 6

export const SVG_WIDTH = 600
export const SVG_HEIGHT = 480
export const SVG_CENTER_X = 300
export const SVG_ANCHOR_Y = 14
export const SVG_ISLAND_JOIN_OFFSET = 26

export const REST_PULL_Y: Record<TetherDetent, number> = {
  docked: 0,
  peek: 62,
  sheet: 126,
  detached: 224,
}

export const TETHER_DETENTS: readonly TetherDetentItem[] = [
  {
    value: "docked",
    label: "Docked Pill",
    shortLabel: "Docked",
    zoneCode: "HOME",
    thresholdLabel: "< 48px",
    description: "Anchored flush inside the top studio bezel.",
    restPullY: REST_PULL_Y.docked,
  },
  {
    value: "peek",
    label: "Quick Peek",
    shortLabel: "Peek",
    zoneCode: "ZONE 1",
    thresholdLabel: "48–115px",
    description: "320×112 compact telemetry strip tethered to the notch.",
    restPullY: REST_PULL_Y.peek,
  },
  {
    value: "sheet",
    label: "Full Sheet",
    shortLabel: "Sheet",
    zoneCode: "ZONE 2",
    thresholdLabel: "115–175px",
    description: "440×228 interactive quick-actions card under elastic load.",
    restPullY: REST_PULL_Y.sheet,
  },
  {
    value: "detached",
    label: "Detached Floating Card",
    shortLabel: "Detached",
    zoneCode: "ZONE 3",
    thresholdLabel: "> 175px",
    description: "Tether snaps cleanly and pins the card in the lower stage.",
    restPullY: REST_PULL_Y.detached,
  },
]

export type GuideLineItem = {
  readonly zone: TetherZoneKey
  readonly code: string
  readonly label: string
  readonly rangeLabel: string
  readonly thresholdPx: number
}

export const DETENT_GUIDES: readonly GuideLineItem[] = [
  {
    zone: "peek",
    code: "ZONE 1",
    label: "PEEK",
    rangeLabel: "48px",
    thresholdPx: PEEK_THRESHOLD,
  },
  {
    zone: "sheet",
    code: "ZONE 2",
    label: "SHEET",
    rangeLabel: "115px",
    thresholdPx: SHEET_THRESHOLD,
  },
  {
    zone: "detached",
    code: "ZONE 3",
    label: "DETACH",
    rangeLabel: "175px · SNAP",
    thresholdPx: DETACH_THRESHOLD,
  },
]

export type PeekMetric = {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly highTensionValue: string
  readonly unit: string
}

export const PEEK_METRICS: readonly PeekMetric[] = [
  {
    id: "stiffness",
    label: "SPRING k",
    value: "340",
    highTensionValue: "520",
    unit: "N/m",
  },
  {
    id: "damping",
    label: "DAMPING ζ",
    value: "0.78",
    highTensionValue: "0.92",
    unit: "crit",
  },
  {
    id: "frame",
    label: "CADENCE",
    value: "120",
    highTensionValue: "120",
    unit: "Hz",
  },
]

export type QuickActionPreset = {
  readonly id: "focus" | "ticks" | "tension"
  readonly label: string
  readonly shortCode: string
  readonly detail: string
}

export const QUICK_ACTIONS: readonly QuickActionPreset[] = [
  {
    id: "focus",
    label: "Focus Mode",
    shortCode: "FOC",
    detail: "Mute ambient telemetry noise",
  },
  {
    id: "ticks",
    label: "Acoustic Ticks",
    shortCode: "HAP",
    detail: "Visual detent pulse on zone cross",
  },
  {
    id: "tension",
    label: "High Tension",
    shortCode: "520N",
    detail: "Stiffer spring curve & taut neck",
  },
]

export type TetherGeometry = {
  readonly neckPath: string
  readonly filamentPath: string
  readonly magnetPath: string
  readonly tension: number
  readonly tensionBand: TensionBand
  readonly snapped: boolean
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t
}

export function rubberBand(distance: number, limit: number): number {
  const sign = distance < 0 ? -1 : 1
  const abs = Math.abs(distance)
  if (abs <= limit) return distance
  return sign * (limit + (abs - limit) * 0.28)
}

export function zoneForPullY(pullY: number): TetherDetent {
  if (pullY > DETACH_THRESHOLD) return "detached"
  if (pullY >= SHEET_THRESHOLD) return "sheet"
  if (pullY >= PEEK_THRESHOLD) return "peek"
  return "docked"
}

export function tensionBandFor(tension: number, snapped: boolean): TensionBand {
  if (snapped) return "snap"
  if (tension <= 0.04) return "idle"
  if (tension < 0.45) return "low"
  if (tension < 0.8) return "mid"
  return "high"
}

export function computeTetherGeometry(
  pullX: number,
  pullY: number,
  options: {
    snapped: boolean
    redockPullProgress?: number
  }
): TetherGeometry {
  const redockProgress = clamp(options.redockPullProgress ?? 0, 0, 1)

  if (options.snapped) {
    if (redockProgress > 0.08) {
      const targetX = SVG_CENTER_X + pullX
      const targetY = SVG_ISLAND_JOIN_OFFSET + Math.max(24, pullY)
      const midX = SVG_CENTER_X + pullX * 0.48
      const midY = SVG_ANCHOR_Y + (targetY - SVG_ANCHOR_Y) * 0.48
      return {
        neckPath: "",
        filamentPath: "",
        magnetPath: `M ${SVG_CENTER_X.toFixed(1)} ${(SVG_ANCHOR_Y + 4).toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${targetX.toFixed(1)} ${targetY.toFixed(1)}`,
        tension: 1,
        tensionBand: "snap",
        snapped: true,
      }
    }
    return {
      neckPath: "",
      filamentPath: "",
      magnetPath: "",
      tension: 1,
      tensionBand: "snap",
      snapped: true,
    }
  }

  if (pullY <= 6) {
    return {
      neckPath: "",
      filamentPath: "",
      magnetPath: "",
      tension: 0,
      tensionBand: "idle",
      snapped: false,
    }
  }

  const tension = clamp(pullY / DETACH_THRESHOLD, 0, 1)
  const topHalf = lerp(42, 14, Math.pow(tension, 0.72))
  const botHalf = lerp(38, 10.5, Math.pow(tension, 0.78))
  const waistHalf = lerp(24, 2.2, Math.pow(tension, 0.86))

  const endX = SVG_CENTER_X + pullX
  const endY = SVG_ISLAND_JOIN_OFFSET + pullY
  const midX = SVG_CENTER_X + pullX * 0.42
  const midY = SVG_ANCHOR_Y + (endY - SVG_ANCHOR_Y) * 0.5

  const leftTopX = SVG_CENTER_X - topHalf
  const rightTopX = SVG_CENTER_X + topHalf
  const leftBotX = endX - botHalf
  const rightBotX = endX + botHalf
  const leftWaistX = midX - waistHalf
  const rightWaistX = midX + waistHalf

  const neckPath = [
    `M ${leftTopX.toFixed(1)} ${SVG_ANCHOR_Y.toFixed(1)}`,
    `Q ${leftWaistX.toFixed(1)} ${midY.toFixed(1)} ${leftBotX.toFixed(1)} ${endY.toFixed(1)}`,
    `L ${rightBotX.toFixed(1)} ${endY.toFixed(1)}`,
    `Q ${rightWaistX.toFixed(1)} ${midY.toFixed(1)} ${rightTopX.toFixed(1)} ${SVG_ANCHOR_Y.toFixed(1)}`,
    "Z",
  ].join(" ")

  const filamentPath = `M ${SVG_CENTER_X.toFixed(1)} ${(SVG_ANCHOR_Y + 4).toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${endX.toFixed(1)} ${(endY - 4).toFixed(1)}`

  return {
    neckPath,
    filamentPath,
    magnetPath: "",
    tension,
    tensionBand: tensionBandFor(tension, false),
    snapped: false,
  }
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

export type DemoFrameSample = {
  readonly phase:
    | "pull-peek"
    | "hold-peek"
    | "pull-sheet"
    | "hold-sheet"
    | "pull-detach"
    | "hold-detached"
    | "redock"
    | "complete"
  readonly pullX: number
  readonly pullY: number
  readonly dragging: boolean
  readonly snapped: boolean
  readonly commitDetent: TetherDetent | null
  readonly redockPullProgress: number
}

export const DEMO_DURATION_MS = 5800

export function sampleDemoChoreography(elapsedMs: number): DemoFrameSample {
  if (elapsedMs < 950) {
    const t = easeInOutCubic(elapsedMs / 950)
    const pullY = lerp(0, 78, t)
    const pullX = Math.sin(t * Math.PI) * -18
    return {
      phase: "pull-peek",
      pullX,
      pullY,
      dragging: true,
      snapped: false,
      commitDetent: null,
      redockPullProgress: 0,
    }
  }

  if (elapsedMs < 1650) {
    return {
      phase: "hold-peek",
      pullX: 0,
      pullY: REST_PULL_Y.peek,
      dragging: false,
      snapped: false,
      commitDetent: "peek",
      redockPullProgress: 0,
    }
  }

  if (elapsedMs < 2550) {
    const t = easeInOutCubic((elapsedMs - 1650) / 900)
    const pullY = lerp(REST_PULL_Y.peek, 148, t)
    const pullX = Math.sin(t * Math.PI) * 24
    return {
      phase: "pull-sheet",
      pullX,
      pullY,
      dragging: true,
      snapped: false,
      commitDetent: null,
      redockPullProgress: 0,
    }
  }

  if (elapsedMs < 3350) {
    return {
      phase: "hold-sheet",
      pullX: 0,
      pullY: REST_PULL_Y.sheet,
      dragging: false,
      snapped: false,
      commitDetent: "sheet",
      redockPullProgress: 0,
    }
  }

  if (elapsedMs < 4300) {
    const t = easeInOutCubic((elapsedMs - 3350) / 950)
    const pullY = lerp(REST_PULL_Y.sheet, 214, t)
    const pullX = Math.sin(t * Math.PI) * -26
    return {
      phase: "pull-detach",
      pullX,
      pullY,
      dragging: true,
      snapped: pullY > DETACH_THRESHOLD,
      commitDetent: null,
      redockPullProgress: 0,
    }
  }

  if (elapsedMs < 5250) {
    return {
      phase: "hold-detached",
      pullX: 0,
      pullY: REST_PULL_Y.detached,
      dragging: false,
      snapped: true,
      commitDetent: "detached",
      redockPullProgress: 0,
    }
  }

  if (elapsedMs < DEMO_DURATION_MS) {
    const t = easeInOutCubic((elapsedMs - 5250) / (DEMO_DURATION_MS - 5250))
    const pullY = lerp(REST_PULL_Y.detached, 130, t)
    return {
      phase: "redock",
      pullX: 0,
      pullY,
      dragging: true,
      snapped: true,
      commitDetent: null,
      redockPullProgress: t,
    }
  }

  return {
    phase: "complete",
    pullX: 0,
    pullY: 0,
    dragging: false,
    snapped: false,
    commitDetent: "docked",
    redockPullProgress: 0,
  }
}
