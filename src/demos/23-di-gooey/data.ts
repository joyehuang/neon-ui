export type GooeyMode = "merged" | "stretching" | "split" | "expanded"

export type ViscosityPreset = "low" | "mercury" | "syrup"

export type GooeyModeSpec = {
  readonly value: GooeyMode
  readonly label: string
  readonly shortLabel: string
  readonly hint: string
}

export const GOOEY_MODES: readonly GooeyModeSpec[] = [
  {
    value: "merged",
    label: "Merged",
    shortLabel: "MERGED",
    hint: "Single ferrofluid pill · drag the right droplet outward to pull a neck",
  },
  {
    value: "stretching",
    label: "Stretching",
    shortLabel: "STRETCHING",
    hint: "Viscous meniscus active · cross threshold to snap apart cleanly",
  },
  {
    value: "split",
    label: "Split",
    shortLabel: "SPLIT",
    hint: "Detached orbital drop · drag back inside threshold to re-absorb",
  },
  {
    value: "expanded",
    label: "Expanded",
    shortLabel: "EXPANDED",
    hint: "Un-blurred foreground card fused over live SVG metaball silhouette",
  },
] as const

export type ViscosityPhysics = {
  readonly tension: number
  readonly preset: ViscosityPreset
  readonly presetLabel: string
  readonly stdDeviation: number
  readonly alphaSlope: number
  readonly alphaIntercept: number
  readonly colorMatrixValues: string
  readonly snapDistance: number
  readonly reabsorbDistance: number
  readonly restSplitOffset: number
  readonly maxOffset: number
}

export const DEFAULT_TENSION = 50
export const MAX_SATELLITE_OFFSET = 110
export const MAX_SATELLITE_Y = 26

export const VISCOSITY_PRESETS = [
  { key: "low", label: "Low", tension: 15 },
  { key: "mercury", label: "Mercury", tension: 50 },
  { key: "syrup", label: "Syrup", tension: 88 },
] as const

export const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value))

export function computeViscosityPhysics(rawTension: number): ViscosityPhysics {
  const tension = clamp(Math.round(rawTension), 0, 100)
  const ratio = tension / 100
  const stdDeviation = Number((6 + ratio * 8).toFixed(1))

  const snapDistance =
    tension <= 50
      ? Math.round(46 + (tension / 50) * 10)
      : Math.round(56 + ((tension - 50) / 50) * 12)

  const reabsorbDistance = Math.round(34 + ratio * 16)
  const restSplitOffset = Math.min(
    MAX_SATELLITE_OFFSET - 12,
    Math.max(76, snapDistance + 24)
  )

  const preset: ViscosityPreset =
    tension < 34 ? "low" : tension <= 67 ? "mercury" : "syrup"
  const presetLabel =
    preset === "low" ? "Low" : preset === "mercury" ? "Mercury" : "Syrup"

  const alphaSlope = 24
  const alphaIntercept = -10
  const colorMatrixValues = `1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${alphaSlope} ${alphaIntercept}`

  return {
    tension,
    preset,
    presetLabel,
    stdDeviation,
    alphaSlope,
    alphaIntercept,
    colorMatrixValues,
    snapDistance,
    reabsorbDistance,
    restSplitOffset,
    maxOffset: MAX_SATELLITE_OFFSET,
  }
}

export type LiquidGeometry = {
  readonly satX: number
  readonly satY: number
  readonly satScale: number
  readonly bridgeX: number
  readonly bridgeY: number
  readonly bridgeScale: number
  readonly pillPullX: number
  readonly stretchRatio: number
  readonly bridged: boolean
}

export function computeLiquidGeometry(
  offsetX: number,
  offsetY: number,
  mode: GooeyMode,
  physics: ViscosityPhysics,
  dragging: boolean
): LiquidGeometry {
  if (mode === "expanded") {
    return {
      satX: 0,
      satY: 0,
      satScale: 0.72,
      bridgeX: 0,
      bridgeY: 0,
      bridgeScale: 0,
      pillPullX: 0,
      stretchRatio: 0,
      bridged: false,
    }
  }

  const x = clamp(offsetX, 0, physics.maxOffset)
  const y = clamp(offsetY, -MAX_SATELLITE_Y, MAX_SATELLITE_Y)
  const detached = mode === "split"
  const stretchRatio = clamp(x / Math.max(1, physics.snapDistance), 0, 1)

  if (!detached && x > 6) {
    const neckProgress = clamp(
      (x - 12) / Math.max(1, physics.snapDistance - 12),
      0,
      1
    )
    const rise = Math.sin(Math.min(1, neckProgress * 1.45) * Math.PI * 0.5)
    const pinch = 1 - neckProgress * 0.54
    const bridgeScale = Number((rise * pinch * 0.96).toFixed(3))
    const bridgeX = Number((x * 0.5).toFixed(1))
    const bridgeY = Number((y * 0.45).toFixed(1))
    const pillPullX = Number((stretchRatio * 4.5).toFixed(2))
    const satScale = Number((1 - stretchRatio * 0.06).toFixed(3))

    return {
      satX: Number(x.toFixed(1)),
      satY: Number(y.toFixed(1)),
      satScale,
      bridgeX,
      bridgeY,
      bridgeScale,
      pillPullX,
      stretchRatio: Number(stretchRatio.toFixed(3)),
      bridged: true,
    }
  }

  if (detached && dragging && x < physics.reabsorbDistance + 14) {
    const approach = clamp(
      1 - (x - physics.reabsorbDistance) / 14,
      0,
      1
    )
    return {
      satX: Number(x.toFixed(1)),
      satY: Number(y.toFixed(1)),
      satScale: Number((1 - approach * 0.05).toFixed(3)),
      bridgeX: Number((x * 0.5).toFixed(1)),
      bridgeY: Number((y * 0.45).toFixed(1)),
      bridgeScale: Number((approach * 0.68).toFixed(3)),
      pillPullX: Number((approach * 3.2).toFixed(2)),
      stretchRatio: Number(clamp(x / physics.snapDistance, 0, 1).toFixed(3)),
      bridged: approach > 0.15,
    }
  }

  return {
    satX: Number(x.toFixed(1)),
    satY: Number(y.toFixed(1)),
    satScale: 1,
    bridgeX: Number((x * 0.5).toFixed(1)),
    bridgeY: Number((y * 0.45).toFixed(1)),
    bridgeScale: 0,
    pillPullX: 0,
    stretchRatio: detached ? 1 : 0,
    bridged: false,
  }
}

export type DemoFrameSample = {
  readonly phase: string
  readonly mode: GooeyMode
  readonly offsetX: number
  readonly offsetY: number
  readonly done: boolean
}

export const DEMO_DURATION_MS = 7400

const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

const easeOutBack = (t: number): number => {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

export function sampleDemoChoreography(
  elapsedMs: number,
  physics: ViscosityPhysics
): DemoFrameSample {
  const snap = physics.snapDistance
  const rest = physics.restSplitOffset

  if (elapsedMs < 550) {
    return {
      phase: "Merged",
      mode: "merged",
      offsetX: 0,
      offsetY: 0,
      done: false,
    }
  }

  if (elapsedMs < 2350) {
    const t = clamp((elapsedMs - 550) / 1800, 0, 1)
    const eased = easeInOutCubic(t)
    const x = eased * (snap - 1.5)
    const y = Math.sin(t * Math.PI) * -4.5
    return {
      phase: "Slow Viscous Stretch",
      mode: "stretching",
      offsetX: x,
      offsetY: y,
      done: false,
    }
  }

  if (elapsedMs < 3050) {
    const t = clamp((elapsedMs - 2350) / 700, 0, 1)
    const bounce = easeOutBack(t)
    const x = clamp(snap + bounce * (rest - snap), snap, physics.maxOffset)
    const y = (1 - t) * -3
    return {
      phase: "Snap Detach",
      mode: "split",
      offsetX: x,
      offsetY: y,
      done: false,
    }
  }

  if (elapsedMs < 4250) {
    const t = clamp((elapsedMs - 3050) / 1200, 0, 1)
    const angle = t * Math.PI * 2
    const x = clamp(rest + Math.sin(angle) * 12, snap + 4, physics.maxOffset)
    const y = Math.sin(angle * 1.5) * 11
    return {
      phase: "Orbital Bounce",
      mode: "split",
      offsetX: x,
      offsetY: y,
      done: false,
    }
  }

  if (elapsedMs < 5350) {
    const t = clamp((elapsedMs - 4250) / 1100, 0, 1)
    const eased = easeInOutCubic(t)
    const x = rest * (1 - eased)
    const y = (1 - eased) * Math.sin(t * Math.PI) * 4
    const reabsorbed = x < physics.reabsorbDistance
    return {
      phase: "Magnetic Re-Absorb",
      mode: reabsorbed ? (x <= 3 ? "merged" : "stretching") : "split",
      offsetX: x,
      offsetY: y,
      done: false,
    }
  }

  if (elapsedMs < 6900) {
    return {
      phase: "Expand Liquid Card",
      mode: "expanded",
      offsetX: 0,
      offsetY: 0,
      done: false,
    }
  }

  if (elapsedMs < DEMO_DURATION_MS) {
    return {
      phase: "Settling",
      mode: "merged",
      offsetX: 0,
      offsetY: 0,
      done: false,
    }
  }

  return {
    phase: "Ready",
    mode: "merged",
    offsetX: 0,
    offsetY: 0,
    done: true,
  }
}

export const LIVE_SESSION = {
  track: "Ferrofluid · Studio.wav",
  compactLabel: "Studio.wav",
  sampleRate: "48 kHz · Lossless",
  dropTitle: "AirDrop Satellite",
  dropBadge: "14s",
  dropDetail: "Spatial stems · 18.4 MB",
} as const
