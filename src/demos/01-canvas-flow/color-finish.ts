import {
  convertColor,
  formatColor,
  parseColor,
  toGamut,
} from "@ui-sdk/core/color"

export const DEFAULT_WAVE_COLOR = "#38bdf8"

export const OPTICAL_SWATCHES: readonly { hex: string; label: string }[] = [
  { hex: "#38bdf8", label: "Obsidian Cyan" },
  { hex: "#22d3ee", label: "Laser Teal" },
  { hex: "#6366f1", label: "Cobalt Pulse" },
  { hex: "#a78bfa", label: "Ultraviolet" },
  { hex: "#f472b6", label: "Hyper Magenta" },
  { hex: "#f43f5e", label: "Crimson Laser" },
  { hex: "#ff4d00", label: "Solar Plasma" },
  { hex: "#f59e0b", label: "Amber Tungsten" },
  { hex: "#22c55e", label: "Phosphor Green" },
  { hex: "#f4f4f5", label: "Pure Alabaster" },
] as const

export type OpticalFinish = {
  hex: string
  rgbCss: string
  oklchLabel: string
  core: [number, number, number]
  rim: [number, number, number]
  caustic: [number, number, number]
  accent: [number, number, number]
  prismCool: [number, number, number]
  prismHot: [number, number, number]
  ground: string
}

const FALLBACK_COLOR = parseColor(DEFAULT_WAVE_COLOR)!

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))

const wrapHue = (hue: number) => ((hue % 360) + 360) % 360

function oklchToRgbTuple(
  l: number,
  c: number,
  h: number
): [number, number, number] {
  const mapped = toGamut(
    {
      space: "oklch",
      coords: [clamp(l, 0, 1), Math.max(0, c), wrapHue(h)],
      alpha: 1,
    },
    "srgb"
  )
  const srgb = convertColor(mapped, "srgb")
  return [
    Math.round(clamp(srgb.coords[0] ?? 0, 0, 1) * 255),
    Math.round(clamp(srgb.coords[1] ?? 0, 0, 1) * 255),
    Math.round(clamp(srgb.coords[2] ?? 0, 0, 1) * 255),
  ]
}

export function deriveOpticalFinish(cssColor: string): OpticalFinish {
  const parsed = parseColor(cssColor.trim()) ?? FALLBACK_COLOR
  const mapped = toGamut(parsed, "srgb")
  const hex = formatColor(mapped, "hex").toLowerCase()
  const srgb = convertColor(mapped, "srgb")
  const r = Math.round(clamp(srgb.coords[0] ?? 0, 0, 1) * 255)
  const g = Math.round(clamp(srgb.coords[1] ?? 0, 0, 1) * 255)
  const b = Math.round(clamp(srgb.coords[2] ?? 0, 0, 1) * 255)
  const rgbCss = `${r}, ${g}, ${b}`

  const oklch = convertColor(mapped, "oklch")
  const l = clamp(oklch.coords[0] ?? 0.65, 0, 1)
  const c = Math.max(0, oklch.coords[1] ?? 0)
  const h = oklch.coords[2] === null ? 215 : wrapHue(oklch.coords[2])
  const oklchLabel = `L ${Math.round(l * 100)} · C ${c.toFixed(2)} · H ${Math.round(h)}°`

  if (c < 0.025) {
    return {
      hex,
      rgbCss,
      oklchLabel,
      core: [252, 252, 255],
      rim: [228, 228, 236],
      caustic: [188, 188, 200],
      accent: [244, 244, 250],
      prismCool: [56, 189, 248],
      prismHot: [244, 114, 182],
      ground: "#050507",
    }
  }

  const groundMapped = toGamut(
    {
      space: "oklch",
      coords: [0.105, Math.min(c * 0.05, 0.011), h],
      alpha: 1,
    },
    "srgb"
  )

  return {
    hex,
    rgbCss,
    oklchLabel,
    core: oklchToRgbTuple(0.98, Math.min(c * 0.16, 0.028), h),
    rim: oklchToRgbTuple(0.86, clamp(c * 0.65, 0.05, 0.14), h),
    caustic: oklchToRgbTuple(clamp(l, 0.56, 0.8), clamp(c, 0.06, 0.28), h),
    accent: oklchToRgbTuple(0.76, clamp(c * 0.9, 0.06, 0.22), h + 24),
    prismCool: oklchToRgbTuple(0.78, clamp(Math.max(c, 0.14), 0.14, 0.24), h - 54),
    prismHot: oklchToRgbTuple(0.72, clamp(Math.max(c, 0.16), 0.16, 0.25), h + 58),
    ground: formatColor(groundMapped, "hex").toLowerCase(),
  }
}

export function interpolateOklchHex(
  fromCss: string,
  toCss: string,
  t: number,
  fullWheel = false
): string {
  const u = clamp(t, 0, 1)
  const fromOk = convertColor(
    parseColor(fromCss.trim()) ?? FALLBACK_COLOR,
    "oklch"
  )
  const toOk = convertColor(
    parseColor(toCss.trim()) ?? FALLBACK_COLOR,
    "oklch"
  )
  const l = (fromOk.coords[0] ?? 0.6) + ((toOk.coords[0] ?? 0.6) - (fromOk.coords[0] ?? 0.6)) * u
  const c = Math.max(
    0,
    (fromOk.coords[1] ?? 0.12) +
      ((toOk.coords[1] ?? 0.12) - (fromOk.coords[1] ?? 0.12)) * u
  )
  const h1 = fromOk.coords[2] === null ? 215 : wrapHue(fromOk.coords[2])
  const h2 = toOk.coords[2] === null ? h1 : wrapHue(toOk.coords[2])
  const hue = fullWheel
    ? wrapHue(h1 + 360 * u)
    : wrapHue(h1 + (((h2 - h1 + 540) % 360) - 180) * u)

  const mapped = toGamut(
    {
      space: "oklch",
      coords: [clamp(l, 0, 1), c, hue],
      alpha: 1,
    },
    "srgb"
  )
  return formatColor(mapped, "hex").toLowerCase()
}
