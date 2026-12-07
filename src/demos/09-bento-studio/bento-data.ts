import {
  contrastRatio,
  convertColor,
  formatColor,
  isInGamut,
  parseColor,
  toGamut,
  type Color,
  type ColorGamut,
} from "@ui-sdk/react/color"
import type { SpatialRect } from "@ui-sdk/core"

export type BentoSpan = "1x1" | "2x1" | "2x2"
export type BentoShader = "aurora" | "spotlight" | "prism" | "hologram" | "obsidian"
export type BentoTileId =
  | "aurora"
  | "spotlight"
  | "kinetic-ring"
  | "pulse-wave"
  | "tilt-badge"
  | "floating-matrix"

export type BentoPresetId = "studio-default" | "editorial" | "cyber-hero" | "symmetric-deck"

export type BentoTileLayout = {
  id: BentoTileId
  span: BentoSpan
  shader: BentoShader
}

export type BentoLayoutValue = BentoTileLayout[]

export type BentoTileMeta = {
  id: BentoTileId
  title: string
  category: string
  subtitle: string
  badge: string
}

export const BENTO_SPANS: readonly BentoSpan[] = ["1x1", "2x1", "2x2"]
export const BENTO_SHADERS: readonly BentoShader[] = [
  "aurora",
  "spotlight",
  "prism",
  "hologram",
  "obsidian",
]

export const BENTO_TILE_META: readonly BentoTileMeta[] = [
  {
    id: "aurora",
    title: "Aurora Mesh",
    category: "01 · CHROMA FIELD",
    subtitle: "Perceptual OKLCH pigment slab",
    badge: "OKLCH",
  },
  {
    id: "spotlight",
    title: "Magnetic Spotlight",
    category: "02 · STUDIO BEAM",
    subtitle: "Conic aperture & atomic bridge",
    badge: "CONIC",
  },
  {
    id: "kinetic-ring",
    title: "Kinetic Stat Ring",
    category: "03 · CHRONOMETER",
    subtitle: "Live grid packing density",
    badge: "DENSE",
  },
  {
    id: "pulse-wave",
    title: "Live Pulse Wave",
    category: "04 · ACOUSTICS",
    subtitle: "Chroma-keyed harmonic bars",
    badge: "SYNC",
  },
  {
    id: "tilt-badge",
    title: "3D Tilt Badge",
    category: "05 · SPECIMEN",
    subtitle: "Embossed Display-P3 monograph",
    badge: "3D P3",
  },
  {
    id: "floating-matrix",
    title: "Floating Matrix",
    category: "06 · TOPOLOGY",
    subtitle: "2D spatial coordinate lattice",
    badge: "2D NAV",
  },
]

export const TILE_META_BY_ID: Record<BentoTileId, BentoTileMeta> = Object.fromEntries(
  BENTO_TILE_META.map((tile) => [tile.id, tile])
) as Record<BentoTileId, BentoTileMeta>

export const BENTO_TILE_IDS: readonly BentoTileId[] = BENTO_TILE_META.map((tile) => tile.id)

export type BentoPreset = {
  id: BentoPresetId
  label: string
  summary: string
  oklch: string
  gamut: ColorGamut
  layout: BentoLayoutValue
}

export const BENTO_PRESETS: Record<BentoPresetId, BentoPreset> = {
  "studio-default": {
    id: "studio-default",
    label: "Studio Default",
    summary: "Balanced 4×3 Swiss gallery spread with Vermilion P3 pigment",
    oklch: "oklch(0.60 0.24 30)",
    gamut: "p3",
    layout: [
      { id: "aurora", span: "2x2", shader: "aurora" },
      { id: "spotlight", span: "2x1", shader: "spotlight" },
      { id: "kinetic-ring", span: "1x1", shader: "prism" },
      { id: "pulse-wave", span: "1x1", shader: "hologram" },
      { id: "tilt-badge", span: "2x1", shader: "prism" },
      { id: "floating-matrix", span: "2x1", shader: "obsidian" },
    ],
  },
  editorial: {
    id: "editorial",
    label: "AI Editorial Layout",
    summary: "Spotlight-led monograph spread with warm ochre pigment",
    oklch: "oklch(0.68 0.17 68)",
    gamut: "p3",
    layout: [
      { id: "spotlight", span: "2x2", shader: "spotlight" },
      { id: "aurora", span: "2x1", shader: "aurora" },
      { id: "tilt-badge", span: "1x1", shader: "obsidian" },
      { id: "floating-matrix", span: "1x1", shader: "hologram" },
      { id: "pulse-wave", span: "2x1", shader: "aurora" },
      { id: "kinetic-ring", span: "2x1", shader: "prism" },
    ],
  },
  "cyber-hero": {
    id: "cyber-hero",
    label: "AI Cyber Hero",
    summary: "Dual 2×2 kinetic telemetry plates with Alizarin Display-P3 ink",
    oklch: "oklch(0.54 0.24 348)",
    gamut: "p3",
    layout: [
      { id: "kinetic-ring", span: "2x2", shader: "hologram" },
      { id: "pulse-wave", span: "2x2", shader: "prism" },
      { id: "aurora", span: "1x1", shader: "aurora" },
      { id: "spotlight", span: "1x1", shader: "spotlight" },
      { id: "tilt-badge", span: "1x1", shader: "hologram" },
      { id: "floating-matrix", span: "1x1", shader: "obsidian" },
    ],
  },
  "symmetric-deck": {
    id: "symmetric-deck",
    label: "Symmetric Deck",
    summary: "Compact 4×2 print grid with Viridian Display-P3 ink",
    oklch: "oklch(0.58 0.18 158)",
    gamut: "p3",
    layout: [
      { id: "floating-matrix", span: "2x1", shader: "obsidian" },
      { id: "aurora", span: "2x1", shader: "aurora" },
      { id: "spotlight", span: "1x1", shader: "spotlight" },
      { id: "kinetic-ring", span: "1x1", shader: "prism" },
      { id: "pulse-wave", span: "1x1", shader: "hologram" },
      { id: "tilt-badge", span: "1x1", shader: "prism" },
    ],
  },
}

export const DEFAULT_BENTO_LAYOUT: BentoLayoutValue = BENTO_PRESETS["studio-default"].layout

export const AURA_SWATCHES = [
  { label: "Swiss Vermilion", value: "oklch(0.60 0.24 30)" },
  { label: "Klein Cobalt", value: "oklch(0.47 0.24 264)" },
  { label: "Archival Ochre", value: "oklch(0.68 0.17 68)" },
  { label: "Viridian Press", value: "oklch(0.58 0.18 158)" },
  { label: "Alizarin Rose", value: "oklch(0.54 0.24 348)" },
  { label: "Graphite Ink", value: "oklch(0.28 0.015 70)" },
] as const

export type BentoPlacement = {
  id: BentoTileId
  col: number
  row: number
  colSpan: number
  rowSpan: number
  rect: SpatialRect
}

export const CELL_UNIT_W = 220
export const CELL_UNIT_H = 168

export function spanDimensions(span: BentoSpan): { colSpan: number; rowSpan: number } {
  if (span === "2x2") return { colSpan: 2, rowSpan: 2 }
  if (span === "2x1") return { colSpan: 2, rowSpan: 1 }
  return { colSpan: 1, rowSpan: 1 }
}

export function computeBentoPlacements(
  tiles: readonly BentoTileLayout[],
  columns = 4
): {
  list: BentoPlacement[]
  byId: Map<string, BentoPlacement>
  totalRows: number
  occupiedCells: number
  efficiency: number
} {
  const safeCols = Math.max(2, Math.floor(columns))
  const grid: boolean[][] = []
  const list: BentoPlacement[] = []
  const byId = new Map<string, BentoPlacement>()
  let occupiedCells = 0

  const ensureRow = (row: number) => {
    while (grid.length <= row) {
      grid.push(Array.from({ length: safeCols }, () => false))
    }
  }

  const fitsAt = (row: number, col: number, colSpan: number, rowSpan: number) => {
    if (col + colSpan > safeCols) return false
    for (let r = row; r < row + rowSpan; r++) {
      ensureRow(r)
      for (let c = col; c < col + colSpan; c++) {
        if (grid[r][c]) return false
      }
    }
    return true
  }

  for (const tile of tiles) {
    const raw = spanDimensions(tile.span)
    const colSpan = Math.min(raw.colSpan, safeCols)
    const rowSpan = raw.rowSpan

    let placedRow = 0
    let placedCol = 0
    outer: for (let r = 0; ; r++) {
      ensureRow(r)
      for (let c = 0; c <= safeCols - colSpan; c++) {
        if (fitsAt(r, c, colSpan, rowSpan)) {
          placedRow = r
          placedCol = c
          break outer
        }
      }
    }

    for (let r = placedRow; r < placedRow + rowSpan; r++) {
      ensureRow(r)
      for (let c = placedCol; c < placedCol + colSpan; c++) {
        grid[r][c] = true
      }
    }

    occupiedCells += colSpan * rowSpan
    const placement: BentoPlacement = {
      id: tile.id,
      col: placedCol,
      row: placedRow,
      colSpan,
      rowSpan,
      rect: {
        left: placedCol * CELL_UNIT_W,
        right: (placedCol + colSpan) * CELL_UNIT_W,
        top: placedRow * CELL_UNIT_H,
        bottom: (placedRow + rowSpan) * CELL_UNIT_H,
      },
    }
    list.push(placement)
    byId.set(tile.id, placement)
  }

  const totalRows = Math.max(1, grid.length)
  const efficiency = Math.min(100, Math.round((occupiedCells / (totalRows * safeCols)) * 100))

  return { list, byId, totalRows, occupiedCells, efficiency }
}

const PAPER_SURFACE: Color = {
  space: "srgb",
  coords: [1, 1, 1],
  alpha: 1,
}

const INK_SURFACE: Color = {
  space: "srgb",
  coords: [17 / 255, 17 / 255, 17 / 255],
  alpha: 1,
}

export type AuraTelemetry = {
  oklchCss: string
  srgbHex: string
  textSafeCss: string
  onAccentCss: string
  surfaceTintCss: string
  complementCss: string
  analogousCss: string
  lightness: number
  chroma: number
  hue: number
  inSrgb: boolean
  inP3: boolean
  contrastOnLight: number
  contrastOnDark: number
}

export function deriveAuraTelemetry(cssValue: string, gamut: ColorGamut): AuraTelemetry {
  const parsed = parseColor(cssValue) ?? parseColor(BENTO_PRESETS["studio-default"].oklch)!
  const oklch = convertColor(parsed, "oklch")
  const l = oklch.coords[0] ?? 0.6
  const c = oklch.coords[1] ?? 0.24
  const h = oklch.coords[2] ?? 30

  const inSrgb = isInGamut(oklch, "srgb")
  const inP3 = isInGamut(oklch, "p3")
  const activeColor = toGamut(oklch, gamut)
  const srgbMapped = toGamut(oklch, "srgb")

  const lightSafeInk = toGamut(
    {
      space: "oklch",
      coords: [Math.min(0.46, Math.max(0.28, l * 0.72)), Math.min(c, 0.18), h],
      alpha: 1,
    },
    "srgb"
  )
  const darkSafeInk = toGamut(
    {
      space: "oklch",
      coords: [Math.max(0.76, Math.min(0.92, l)), Math.min(c, 0.19), h],
      alpha: 1,
    },
    "srgb"
  )
  const surfaceTint = toGamut(
    {
      space: "oklch",
      coords: [0.955, Math.min(c * 0.16, 0.03), h],
      alpha: 1,
    },
    "srgb"
  )
  const complement = toGamut(
    {
      space: "oklch",
      coords: [Math.max(0.54, Math.min(0.76, l + 0.08)), Math.max(0.08, Math.min(0.2, c * 0.8)), (h + 150) % 360],
      alpha: 1,
    },
    gamut
  )
  const analogous = toGamut(
    {
      space: "oklch",
      coords: [Math.max(0.62, Math.min(0.84, l + 0.14)), Math.max(0.08, Math.min(0.22, c * 0.86)), (h + 34) % 360],
      alpha: 1,
    },
    gamut
  )

  return {
    oklchCss: formatColor(activeColor, "oklch", { precision: 4 }),
    srgbHex: formatColor(srgbMapped, "hex"),
    textSafeCss: formatColor(lightSafeInk, "hex"),
    onAccentCss: l > 0.67 ? "#111111" : "#faf9f6",
    surfaceTintCss: formatColor(surfaceTint, "hex"),
    complementCss: formatColor(complement, "oklch", { precision: 4 }),
    analogousCss: formatColor(analogous, "oklch", { precision: 4 }),
    lightness: Number(l.toFixed(3)),
    chroma: Number(c.toFixed(3)),
    hue: Math.round(h),
    inSrgb,
    inP3,
    contrastOnLight: Number(contrastRatio(lightSafeInk, PAPER_SURFACE).toFixed(1)),
    contrastOnDark: Number(contrastRatio(darkSafeInk, INK_SURFACE).toFixed(1)),
  }
}

export function isValidSpan(value: unknown): value is BentoSpan {
  return typeof value === "string" && (BENTO_SPANS as readonly string[]).includes(value)
}

export function isValidShader(value: unknown): value is BentoShader {
  return typeof value === "string" && (BENTO_SHADERS as readonly string[]).includes(value)
}

export function isValidTileId(value: unknown): value is BentoTileId {
  return typeof value === "string" && (BENTO_TILE_IDS as readonly string[]).includes(value)
}

export function resolveTileId(input: string): BentoTileId | null {
  const trimmed = input.trim()
  if (isValidTileId(trimmed)) return trimmed
  const lower = trimmed.toLowerCase()
  const match = BENTO_TILE_META.find(
    (tile) => tile.id === lower || tile.title.toLowerCase() === lower
  )
  return match?.id ?? null
}

export function resolvePreset(input: string): BentoPreset | null {
  const trimmed = input.trim().toLowerCase()
  for (const preset of Object.values(BENTO_PRESETS)) {
    if (preset.id === trimmed || preset.label.toLowerCase() === trimmed) {
      return preset
    }
  }
  return null
}

export function normalizeLayout(value: unknown): BentoLayoutValue {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("Layout value must be a non-empty array of tile objects.")
  }
  const seen = new Set<BentoTileId>()
  const next: BentoLayoutValue = []
  for (const entry of value) {
    if (!entry || typeof entry !== "object") {
      throw new Error("Each tile entry must be an object with id, span, and shader.")
    }
    const raw = entry as Record<string, unknown>
    const id = typeof raw.id === "string" ? resolveTileId(raw.id) : null
    if (!id) {
      throw new Error(
        `Unknown tile "${String(raw.id)}". Valid tiles: ${BENTO_TILE_IDS.join(", ")}.`
      )
    }
    if (seen.has(id)) continue
    if (!isValidSpan(raw.span)) {
      throw new Error(
        `Invalid span "${String(raw.span)}" for ${id}. Valid spans: ${BENTO_SPANS.join(", ")}.`
      )
    }
    if (!isValidShader(raw.shader)) {
      throw new Error(
        `Invalid shader "${String(raw.shader)}" for ${id}. Valid shaders: ${BENTO_SHADERS.join(", ")}.`
      )
    }
    seen.add(id)
    next.push({ id, span: raw.span, shader: raw.shader })
  }
  return next
}
