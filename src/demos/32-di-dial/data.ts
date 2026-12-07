export type DialParamId = "exposure" | "aperture" | "warmth"

export type OpticsValues = Record<DialParamId, number>

export type DialTick = {
  readonly index: number
  readonly value: number
  readonly kind: "major" | "mid" | "minor"
  readonly label?: string
}

export type DialParamSpec = {
  readonly id: DialParamId
  readonly label: string
  readonly shortLabel: string
  readonly hudTitle: string
  readonly stepHint: string
  readonly min: number
  readonly max: number
  readonly step: number
  readonly largeStep: number
  readonly defaultValue: number
  readonly pxPerStep: number
  readonly precision: number
  readonly ticks: readonly DialTick[]
  readonly formatCompact: (value: number) => string
  readonly formatReadout: (value: number) => string
  readonly formatAriaText: (value: number) => string
}

export type DemoPhaseSpec = {
  readonly id: string
  readonly index: number
  readonly shortLabel: string
  readonly caption: string
}

export const DEFAULT_OPTICS: OpticsValues = {
  exposure: 0.8,
  aperture: 2.8,
  warmth: 5200,
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function normalizeZero(value: number): number {
  return Math.abs(value) < 1e-9 ? 0 : value
}

export function roundToPrecision(value: number, precision: number): number {
  const factor = 10 ** precision
  return normalizeZero(Math.round(value * factor) / factor)
}

export function snapParamValue(spec: DialParamSpec, raw: number): number {
  const clamped = clamp(raw, spec.min, spec.max)
  const steps = Math.round((clamped - spec.min) / spec.step)
  const snapped = spec.min + steps * spec.step
  return clamp(roundToPrecision(snapped, spec.precision), spec.min, spec.max)
}

export function rubberBand(distance: number, limit: number): number {
  const sign = distance < 0 ? -1 : 1
  const abs = Math.abs(distance)
  if (abs === 0) return 0
  return sign * ((abs * limit) / (abs + limit))
}

const APERTURE_MAJOR_STOPS = new Set([1.4, 2.0, 2.8, 4.0, 5.6, 8.0, 11.0, 16.0])
const APERTURE_MID_STOPS = new Set([1.8, 2.4, 3.4, 4.8, 6.8, 9.6, 13.4])

function buildExposureTicks(): DialTick[] {
  const ticks: DialTick[] = []
  const count = 60
  for (let i = 0; i <= count; i += 1) {
    const value = roundToPrecision(-3 + i * 0.1, 1)
    const isMajor = i % 10 === 0
    const isMid = !isMajor && i % 5 === 0
    const label = isMajor
      ? value > 0
        ? `+${value.toFixed(0)}`
        : value.toFixed(0)
      : undefined
    ticks.push({
      index: i,
      value,
      kind: isMajor ? "major" : isMid ? "mid" : "minor",
      label,
    })
  }
  return ticks
}

function buildApertureTicks(): DialTick[] {
  const ticks: DialTick[] = []
  const count = 73
  for (let i = 0; i <= count; i += 1) {
    const value = roundToPrecision(1.4 + i * 0.2, 1)
    const isMajor = APERTURE_MAJOR_STOPS.has(value)
    const isMid = !isMajor && APERTURE_MID_STOPS.has(value)
    const label = isMajor
      ? value >= 10
        ? value.toFixed(0)
        : value.toFixed(1)
      : undefined
    ticks.push({
      index: i,
      value,
      kind: isMajor ? "major" : isMid ? "mid" : "minor",
      label,
    })
  }
  return ticks
}

function buildWarmthTicks(): DialTick[] {
  const ticks: DialTick[] = []
  const count = 48
  for (let i = 0; i <= count; i += 1) {
    const value = 2800 + i * 100
    const isMajor = i % 8 === 0
    const isMid = !isMajor && i % 4 === 0
    const label = isMajor ? `${(value / 1000).toFixed(1)}K` : undefined
    ticks.push({
      index: i,
      value,
      kind: isMajor ? "major" : isMid ? "mid" : "minor",
      label,
    })
  }
  return ticks
}

function formatExposureSigned(value: number): string {
  const fixed = normalizeZero(roundToPrecision(value, 1))
  if (fixed > 0) return `+${fixed.toFixed(1)}`
  return fixed.toFixed(1)
}

export const DIAL_PARAMS: readonly DialParamSpec[] = [
  {
    id: "exposure",
    label: "Exposure EV",
    shortLabel: "EV",
    hudTitle: "EXPOSURE COMP",
    stepHint: "0.1 EV",
    min: -3.0,
    max: 3.0,
    step: 0.1,
    largeStep: 0.5,
    defaultValue: DEFAULT_OPTICS.exposure,
    pxPerStep: 11,
    precision: 1,
    ticks: buildExposureTicks(),
    formatCompact: (value) => `EV ${formatExposureSigned(value)}`,
    formatReadout: (value) => `${formatExposureSigned(value)} EV`,
    formatAriaText: (value) => `Exposure ${formatExposureSigned(value)} EV`,
  },
  {
    id: "aperture",
    label: "Aperture f/",
    shortLabel: "f/",
    hudTitle: "LENS APERTURE",
    stepHint: "0.2 STOP",
    min: 1.4,
    max: 16.0,
    step: 0.2,
    largeStep: 1.0,
    defaultValue: DEFAULT_OPTICS.aperture,
    pxPerStep: 9,
    precision: 1,
    ticks: buildApertureTicks(),
    formatCompact: (value) => `f/${roundToPrecision(value, 1).toFixed(1)}`,
    formatReadout: (value) => `f/${roundToPrecision(value, 1).toFixed(1)}`,
    formatAriaText: (value) =>
      `Aperture f/${roundToPrecision(value, 1).toFixed(1)}`,
  },
  {
    id: "warmth",
    label: "Warmth K",
    shortLabel: "WB",
    hudTitle: "COLOR TEMP",
    stepHint: "100 K",
    min: 2800,
    max: 7600,
    step: 100,
    largeStep: 400,
    defaultValue: DEFAULT_OPTICS.warmth,
    pxPerStep: 13,
    precision: 0,
    ticks: buildWarmthTicks(),
    formatCompact: (value) => `${Math.round(value)}K`,
    formatReadout: (value) => `${Math.round(value)}K`,
    formatAriaText: (value) => `Warmth ${Math.round(value)} Kelvin`,
  },
] as const

export function getDialParamSpec(id: DialParamId): DialParamSpec {
  return DIAL_PARAMS.find((item) => item.id === id) ?? DIAL_PARAMS[0]
}

export function resolveDialParamId(candidate: string): DialParamId | null {
  const normalized = candidate.trim().toLowerCase()
  if (
    normalized === "exposure" ||
    normalized === "exposure ev" ||
    normalized === "ev" ||
    normalized === "exp"
  ) {
    return "exposure"
  }
  if (
    normalized === "aperture" ||
    normalized === "aperture f/" ||
    normalized === "f/" ||
    normalized === "iris"
  ) {
    return "aperture"
  }
  if (
    normalized === "warmth" ||
    normalized === "warmth k" ||
    normalized === "wb" ||
    normalized === "kelvin" ||
    normalized === "temp"
  ) {
    return "warmth"
  }
  return null
}

export function stepIndexForValue(spec: DialParamSpec, value: number): number {
  return (clamp(value, spec.min, spec.max) - spec.min) / spec.step
}

export function offsetPxForValue(spec: DialParamSpec, value: number): number {
  return -stepIndexForValue(spec, value) * spec.pxPerStep
}

export function maxOffsetPx(spec: DialParamSpec): number {
  return ((spec.max - spec.min) / spec.step) * spec.pxPerStep
}

export type OpticalCssVars = Record<string, string>

export function computeOpticalCssVars(optics: OpticsValues): OpticalCssVars {
  const ev = clamp(optics.exposure, -3, 3)
  const aperture = clamp(optics.aperture, 1.4, 16)
  const warmth = clamp(optics.warmth, 2800, 7600)

  const brightness = clamp(1 + ev * 0.21, 0.42, 1.65)
  const contrast = clamp(1.04 + ev * 0.055, 0.86, 1.24)
  const evPct = ((ev + 3) / 6) * 100

  const apertureNorm = clamp(
    Math.log2(aperture / 1.4) / Math.log2(16 / 1.4),
    0,
    1
  )
  const irisAngle = apertureNorm * 58
  const dofBlur = (1 - apertureNorm) ** 1.4 * 7.2
  const vignette = 0.42 - apertureNorm * 0.24

  const warmDelta = (warmth - 5200) / 2400
  const warmAlpha = clamp(warmDelta, 0, 1) * 0.28
  const coolAlpha = clamp(-warmDelta, 0, 1) * 0.25
  const warmthPct = ((warmth - 2800) / 4800) * 100

  return {
    "--opt-ev": ev.toFixed(2),
    "--opt-aperture": aperture.toFixed(2),
    "--opt-warmth": String(Math.round(warmth)),
    "--opt-brightness": brightness.toFixed(3),
    "--opt-contrast": contrast.toFixed(3),
    "--opt-ev-pct": `${evPct.toFixed(2)}%`,
    "--opt-aperture-norm": apertureNorm.toFixed(4),
    "--opt-iris-angle": `${irisAngle.toFixed(2)}deg`,
    "--opt-dof-blur": `${dofBlur.toFixed(2)}px`,
    "--opt-vignette": vignette.toFixed(3),
    "--opt-warm-alpha": warmAlpha.toFixed(3),
    "--opt-cool-alpha": coolAlpha.toFixed(3),
    "--opt-warmth-pct": `${warmthPct.toFixed(2)}%`,
  }
}

export function formatDepthOfField(aperture: number): string {
  const meters = clamp(0.14 * (aperture / 1.4) ** 1.35, 0.14, 18.0)
  return meters >= 10 ? "∞" : `${meters.toFixed(2)}m`
}

export function formatShutterEquivalent(ev: number): string {
  const denom = Math.round(250 / 2 ** ev)
  if (denom >= 4) return `1/${denom}s`
  const secs = 1 / Math.max(0.25, denom)
  return `${secs.toFixed(1)}s`
}

export const DEMO_PHASES: readonly DemoPhaseSpec[] = [
  {
    id: "compact",
    index: 1,
    shortLabel: "Pill",
    caption: "Compact EV Readout",
  },
  {
    id: "expand",
    index: 2,
    shortLabel: "Expand",
    caption: "Expand Jog-Wheel Dial",
  },
  {
    id: "exposure",
    index: 3,
    shortLabel: "EV",
    caption: "Scrub Exposure -1.5 → +1.8",
  },
  {
    id: "aperture",
    index: 4,
    shortLabel: "f/",
    caption: "Aperture f/1.4 → f/8.0 Iris Close",
  },
  {
    id: "warmth",
    index: 5,
    shortLabel: "K",
    caption: "Warmth 3200K → 6400K Shift",
  },
  {
    id: "collapse",
    index: 6,
    shortLabel: "Settle",
    caption: "Collapse to Compact Pill",
  },
] as const

export const IRIS_BLADE_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const

export const EXPOSURE_METER_STOPS = [
  { id: "m3", label: "-3" },
  { id: "m2", label: "-2" },
  { id: "m1", label: "-1" },
  { id: "z0", label: "0" },
  { id: "p1", label: "+1" },
  { id: "p2", label: "+2" },
  { id: "p3", label: "+3" },
] as const

export const GRAYSCALE_PATCHES = [
  "z1",
  "z2",
  "z3",
  "z4",
  "z5",
  "z6",
  "z7",
  "z8",
] as const
