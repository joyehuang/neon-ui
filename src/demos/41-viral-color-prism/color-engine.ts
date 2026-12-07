import {
  colorDistance,
  contrastRatio,
  convertColor,
  formatColor,
  isInGamut,
  mixColor,
  parseColor,
  toGamut,
  type Color,
} from "@ui-sdk/core/color"

export type AuditSurface = "paper" | "obsidian"

export type ContrastGrade = "AAA" | "AA" | "AA-L" | "FAIL"

export type SwissSwatch = {
  readonly id: string
  readonly name: string
  readonly shortLabel: string
  readonly hex: string
  readonly note: string
}

export type TonalStepValue = 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900

export type TonalStep = {
  readonly step: TonalStepValue
  readonly hex: string
  readonly ink: string
  readonly paperRatio: number
  readonly obsidianRatio: number
  readonly paperGrade: ContrastGrade
  readonly lightness: number
  readonly isClosest: boolean
}

export type ColorTelemetry = {
  readonly hex: string
  readonly rgb: { readonly r: number; readonly g: number; readonly b: number }
  readonly oklch: { readonly l: number; readonly c: number; readonly h: number }
  readonly oklchCss: string
  readonly luminance: number
  readonly paperRatio: number
  readonly obsidianRatio: number
  readonly paperGrade: ContrastGrade
  readonly obsidianGrade: ContrastGrade
  readonly optimalInk: string
  readonly optimalInkRatio: number
  readonly inSrgbGamut: boolean
  readonly inP3Gamut: boolean
}

export type ContrastRepairResult = {
  readonly beforeHex: string
  readonly afterHex: string
  readonly beforeRatio: number
  readonly afterRatio: number
  readonly deltaE: number
  readonly hueDelta: number
  readonly surface: AuditSurface
  readonly targetRatio: number
  readonly alreadyCompliant: boolean
}

export const LIGHT_PAPER_HEX = "#ffffff"
export const OBSIDIAN_INK_HEX = "#09090b"
export const DEFAULT_PRISM_HEX = "#ff4d00"
export const DEMO_TRAP_HEX = "#e2a908"
export const DEFAULT_CONTRAST_FLOOR = 7.0
export const AAA_SAFETY_TARGET = 7.35

const LIGHT_PAPER_COLOR = parseColor(LIGHT_PAPER_HEX)!
const OBSIDIAN_INK_COLOR = parseColor(OBSIDIAN_INK_HEX)!
const FALLBACK_COLOR = parseColor(DEFAULT_PRISM_HEX)!

export const SWISS_SWATCHES: readonly SwissSwatch[] = [
  {
    id: "orange",
    name: "International Orange",
    shortLabel: "Orange",
    hex: "#ff4d00",
    note: "Braun Signal",
  },
  {
    id: "cobalt",
    name: "Bauhaus Cobalt",
    shortLabel: "Cobalt",
    hex: "#1d4ed8",
    note: "Dessau Ink",
  },
  {
    id: "emerald",
    name: "Signal Emerald",
    shortLabel: "Emerald",
    hex: "#047857",
    note: "Swiss Rail",
  },
  {
    id: "crimson",
    name: "Archival Crimson",
    shortLabel: "Crimson",
    hex: "#be123c",
    note: "Zurich Print",
  },
  {
    id: "trap",
    name: "Pale Trap",
    shortLabel: "Trap",
    hex: "#fbbf24",
    note: "WCAG Fail",
  },
] as const

const RAMP_TARGETS: readonly {
  readonly step: TonalStepValue
  readonly lightness: number
  readonly chromaScale: number
}[] = [
  { step: 100, lightness: 0.955, chromaScale: 0.24 },
  { step: 200, lightness: 0.895, chromaScale: 0.48 },
  { step: 300, lightness: 0.805, chromaScale: 0.72 },
  { step: 400, lightness: 0.705, chromaScale: 0.92 },
  { step: 500, lightness: 0.595, chromaScale: 1.0 },
  { step: 600, lightness: 0.495, chromaScale: 0.96 },
  { step: 700, lightness: 0.395, chromaScale: 0.86 },
  { step: 800, lightness: 0.305, chromaScale: 0.72 },
  { step: 900, lightness: 0.215, chromaScale: 0.56 },
] as const

export function parseSafeColor(input: string): Color {
  return parseColor(input.trim()) ?? FALLBACK_COLOR
}

export function normalizeHex(input: string, fallback = DEFAULT_PRISM_HEX): string {
  const parsed = parseColor(input.trim())
  if (!parsed) return fallback
  const mapped = toGamut(parsed, "srgb")
  return formatColor(mapped, "hex").toLowerCase()
}

export function getContrastGrade(ratio: number): ContrastGrade {
  if (ratio >= 7.0) return "AAA"
  if (ratio >= 4.5) return "AA"
  if (ratio >= 3.0) return "AA-L"
  return "FAIL"
}

export function getRelativeLuminance(color: Color): number {
  const linear = convertColor(toGamut(color, "srgb"), "srgb-linear")
  const r = Math.max(0, Math.min(1, linear.coords[0] ?? 0))
  const g = Math.max(0, Math.min(1, linear.coords[1] ?? 0))
  const b = Math.max(0, Math.min(1, linear.coords[2] ?? 0))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function ratioToBarPercent(ratio: number): number {
  const clamped = Math.max(1, Math.min(21, ratio))
  return (Math.log(clamped) / Math.log(21)) * 100
}

export function getSurfaceHex(surface: AuditSurface): string {
  return surface === "paper" ? LIGHT_PAPER_HEX : OBSIDIAN_INK_HEX
}

function angularHueDelta(a: number | null, b: number | null): number {
  if (a === null || b === null) return 0
  const raw = Math.abs((((a - b) % 360) + 540) % 360 - 180)
  return Number.isFinite(raw) ? raw : 0
}

export function analyzeColor(input: string): ColorTelemetry {
  const parsed = parseSafeColor(input)
  const inSrgbGamut = isInGamut(parsed, "srgb")
  const inP3Gamut = isInGamut(parsed, "p3")
  const mapped = toGamut(parsed, "srgb")
  const hex = formatColor(mapped, "hex").toLowerCase()
  const quantized = parseSafeColor(hex)

  const srgb = convertColor(quantized, "srgb")
  const r = Math.round(Math.max(0, Math.min(1, srgb.coords[0] ?? 0)) * 255)
  const g = Math.round(Math.max(0, Math.min(1, srgb.coords[1] ?? 0)) * 255)
  const b = Math.round(Math.max(0, Math.min(1, srgb.coords[2] ?? 0)) * 255)

  const ok = convertColor(quantized, "oklch")
  const l = Math.max(0, Math.min(1, ok.coords[0] ?? 0))
  const c = Math.max(0, ok.coords[1] ?? 0)
  const h = ok.coords[2] === null ? 0 : ((ok.coords[2] % 360) + 360) % 360

  const paperRatio = contrastRatio(quantized, LIGHT_PAPER_COLOR)
  const obsidianRatio = contrastRatio(quantized, OBSIDIAN_INK_COLOR)

  const optimalInk = paperRatio >= obsidianRatio ? LIGHT_PAPER_HEX : OBSIDIAN_INK_HEX
  const optimalInkRatio = Math.max(paperRatio, obsidianRatio)

  return {
    hex,
    rgb: { r, g, b },
    oklch: { l, c, h },
    oklchCss: `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)})`,
    luminance: getRelativeLuminance(quantized),
    paperRatio,
    obsidianRatio,
    paperGrade: getContrastGrade(paperRatio),
    obsidianGrade: getContrastGrade(obsidianRatio),
    optimalInk,
    optimalInkRatio,
    inSrgbGamut,
    inP3Gamut,
  }
}

export function buildTonalRamp(input: string): readonly TonalStep[] {
  const parsed = parseSafeColor(normalizeHex(input))
  const ok = convertColor(parsed, "oklch")
  const sourceL = ok.coords[0] ?? 0.5
  const sourceC = ok.coords[1] ?? 0
  const sourceH = ok.coords[2]

  let closestStep: TonalStepValue = 500
  let smallestDiff = Number.POSITIVE_INFINITY
  for (const target of RAMP_TARGETS) {
    const diff = Math.abs(target.lightness - sourceL)
    if (diff < smallestDiff) {
      smallestDiff = diff
      closestStep = target.step
    }
  }

  return RAMP_TARGETS.map((target) => {
    const candidate: Color = {
      space: "oklch",
      coords: [
        target.lightness,
        sourceC * target.chromaScale,
        sourceC < 0.002 ? null : sourceH,
      ],
      alpha: 1,
    }
    const mapped = toGamut(candidate, "srgb")
    const hex = formatColor(mapped, "hex").toLowerCase()
    const quantized = parseSafeColor(hex)
    const paperRatio = contrastRatio(quantized, LIGHT_PAPER_COLOR)
    const obsidianRatio = contrastRatio(quantized, OBSIDIAN_INK_COLOR)
    const ink = paperRatio >= obsidianRatio ? LIGHT_PAPER_HEX : OBSIDIAN_INK_HEX

    return {
      step: target.step,
      hex,
      ink,
      paperRatio,
      obsidianRatio,
      paperGrade: getContrastGrade(paperRatio),
      lightness: target.lightness,
      isClosest: target.step === closestStep,
    }
  })
}

export function solveAccessibleHex(
  input: string,
  surface: AuditSurface = "paper",
  minRatio = DEFAULT_CONTRAST_FLOOR
): ContrastRepairResult {
  const beforeHex = normalizeHex(input)
  const src = parseSafeColor(beforeHex)
  const bg = surface === "paper" ? LIGHT_PAPER_COLOR : OBSIDIAN_INK_COLOR
  const targetRatio = Math.max(3.0, Math.min(19.0, minRatio))
  const beforeRatio = contrastRatio(src, bg)

  if (beforeRatio >= targetRatio) {
    return {
      beforeHex,
      afterHex: beforeHex,
      beforeRatio,
      afterRatio: beforeRatio,
      deltaE: 0,
      hueDelta: 0,
      surface,
      targetRatio,
      alreadyCompliant: true,
    }
  }

  const ok = convertColor(src, "oklch")
  const l0 = ok.coords[0] ?? 0.5
  const c0 = ok.coords[1] ?? 0
  const h0 = ok.coords[2]
  const darken = surface === "paper"
  const goal = Math.min(
    19.5,
    targetRatio <= 7.05 ? Math.max(targetRatio, AAA_SAFETY_TARGET) : targetRatio + 0.08
  )

  let lo = darken ? 0 : l0
  let hi = darken ? l0 : 1
  let bestHex = darken ? "#000000" : "#ffffff"

  for (let i = 0; i < 36; i += 1) {
    const mid = (lo + hi) / 2
    const candidate: Color = {
      space: "oklch",
      coords: [mid, c0, h0],
      alpha: 1,
    }
    const mapped = toGamut(candidate, "srgb")
    const hex = formatColor(mapped, "hex").toLowerCase()
    const quantized = parseSafeColor(hex)
    const ratio = contrastRatio(quantized, bg)

    if (ratio >= goal) {
      bestHex = hex
      if (darken) {
        lo = mid
      } else {
        hi = mid
      }
    } else if (darken) {
      hi = mid
    } else {
      lo = mid
    }
  }

  let finalColor = parseSafeColor(bestHex)
  let afterRatio = contrastRatio(finalColor, bg)

  if (afterRatio < targetRatio) {
    let fallbackL = darken ? lo : hi
    for (let step = 0; step < 30 && afterRatio < targetRatio; step += 1) {
      fallbackL = darken
        ? Math.max(0, fallbackL - 0.015)
        : Math.min(1, fallbackL + 0.015)
      const mapped = toGamut(
        { space: "oklch", coords: [fallbackL, c0, h0], alpha: 1 },
        "srgb"
      )
      bestHex = formatColor(mapped, "hex").toLowerCase()
      finalColor = parseSafeColor(bestHex)
      afterRatio = contrastRatio(finalColor, bg)
    }
  }

  const finalOk = convertColor(finalColor, "oklch")
  const deltaE = colorDistance(src, finalColor)
  const hueDelta = angularHueDelta(h0, finalOk.coords[2])

  return {
    beforeHex,
    afterHex: bestHex,
    beforeRatio,
    afterRatio,
    deltaE,
    hueDelta,
    surface,
    targetRatio,
    alreadyCompliant: false,
  }
}

export function interpolateOklchHex(
  fromHex: string,
  toHex: string,
  progress: number
): string {
  const t = Math.max(0, Math.min(1, progress))
  const from = parseSafeColor(normalizeHex(fromHex))
  const to = parseSafeColor(normalizeHex(toHex))
  const mixed = mixColor(from, to, t, { space: "oklch", hue: "shorter" })
  const mapped = toGamut(mixed, "srgb")
  return formatColor(mapped, "hex").toLowerCase()
}

export function buildCssTokenSnippet(
  telemetry: ColorTelemetry,
  ramp: readonly TonalStep[]
): string {
  const lines = [
    `:root {`,
    `  --prism-hex: ${telemetry.hex};`,
    `  --prism-oklch: ${telemetry.oklchCss};`,
    `  --prism-ink: ${telemetry.optimalInk};`,
    ...ramp.map((step) => `  --prism-ramp-${step.step}: ${step.hex};`),
    `}`,
  ]
  return lines.join("\n")
}
