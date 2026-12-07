import { nearestInDirection, type MovePoint, type SpatialRect } from "@ui-sdk/core"

export type ExhibitAccent =
  | "terracotta"
  | "ultramarine"
  | "ochre"
  | "forest"
  | "carbon"

export type GalleryLayoutId = "salon" | "constellation" | "diagonal" | "monolith"

export type SpatialExhibit = {
  id: string
  domIndex: number
  code: string
  title: string
  artist: string
  year: string
  wing: string
  medium: string
  dimensions: string
  accent: ExhibitAccent
  note: string
  width: number
  height: number
}

export type SpatialDirection = "north" | "east" | "south" | "west"

export type SpatialNeighbors = Record<SpatialDirection, string | null>

export const FLOOR_BOUNDS = {
  minX: 24,
  minY: 24,
  maxX: 1120,
  maxY: 640,
} as const

export const CARD_WIDTH = 248
export const CARD_HEIGHT = 204

export const EXHIBITS: SpatialExhibit[] = [
  {
    id: "chromolith",
    domIndex: 1,
    code: "EX-01",
    title: "Chromatic Monolith",
    artist: "Sora Takahashi",
    year: "2026",
    wing: "North Atrium",
    medium: "Mineral pigment on archival cotton rag",
    dimensions: "240 × 180 cm",
    accent: "forest",
    note: "Interlocking architectural color planes balanced along a strict Bauhaus vertical datum.",
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  },
  {
    id: "lumen-strata",
    domIndex: 2,
    code: "EX-02",
    title: "Lumen Strata",
    artist: "Elena Vance",
    year: "2025",
    wing: "South Vault",
    medium: "Ochre relief lithograph on warm linen",
    dimensions: "310 × 165 cm",
    accent: "ochre",
    note: "Harmonic contour lines modulate raw ochre washes into quiet sculptural topography.",
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  },
  {
    id: "torus-echo",
    domIndex: 3,
    code: "EX-03",
    title: "Torus Echo",
    artist: "Mateo Lindqvist",
    year: "2026",
    wing: "West Rotunda",
    medium: "Ultramarine ink & drafted geometry",
    dimensions: "195 × 195 cm",
    accent: "ultramarine",
    note: "Concentric elliptical arcs phase-shift into rhythmic optical interference across paper.",
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  },
  {
    id: "helios-meridian",
    domIndex: 4,
    code: "EX-04",
    title: "Helios Meridian",
    artist: "Amara Osei",
    year: "2025",
    wing: "East Gallery",
    medium: "Terracotta gouache & brass compass rule",
    dimensions: "280 × 210 cm",
    accent: "terracotta",
    note: "Constructivist solstice arcs bisected by a calibrated meridian line and dry pigment discs.",
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  },
  {
    id: "obsidian-loom",
    domIndex: 5,
    code: "EX-05",
    title: "Obsidian Loom",
    artist: "Henrik Solberg",
    year: "2026",
    wing: "Central Nave",
    medium: "Carbon ink wall-drawing on gesso board",
    dimensions: "220 × 220 cm",
    accent: "carbon",
    note: "Orthogonal warp-and-weft drafting lines anchor a stark geometric diamond registration.",
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  },
  {
    id: "iris-caustics",
    domIndex: 6,
    code: "EX-06",
    title: "Iris Caustics",
    artist: "Camille Laurent",
    year: "2026",
    wing: "North Atrium",
    medium: "Cobalt serigraph on cold-press paper",
    dimensions: "260 × 175 cm",
    accent: "ultramarine",
    note: "Sweeping modernist cubic curves fold deep ultramarine ribbons across a Swiss grid.",
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  },
  {
    id: "vesper-orbit",
    domIndex: 7,
    code: "EX-07",
    title: "Vesper Orbit",
    artist: "Kenji Morita",
    year: "2025",
    wing: "South Vault",
    medium: "Engraved ochre plate & sumi ink",
    dimensions: "205 × 205 cm",
    accent: "ochre",
    note: "Calibrated planetary trajectories plotted onto a minimalist architectural compass plate.",
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  },
  {
    id: "aether-tessellation",
    domIndex: 8,
    code: "EX-08",
    title: "Aether Tessellation",
    artist: "Nadia Al-Mansoor",
    year: "2026",
    wing: "East Gallery",
    medium: "Mineral green woodblock & fine line",
    dimensions: "250 × 190 cm",
    accent: "forest",
    note: "Isometric hexagonal modules interlock in quiet archival balance with a single vermilion tile.",
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  },
]

export const GALLERY_LAYOUTS: {
  id: GalleryLayoutId
  label: string
  description: string
}[] = [
  {
    id: "salon",
    label: "Salon",
    description: "Non-linear museum floor where visual coordinates diverge from DOM order",
  },
  {
    id: "constellation",
    label: "Constellation",
    description: "Orbital elliptical ring centered on the gallery meridian",
  },
  {
    id: "diagonal",
    label: "Diagonal",
    description: "Staggered twin-axis procession across the gallery floor",
  },
  {
    id: "monolith",
    label: "Monolith",
    description: "Architectural 4×2 gallery pavilion aligned to clean museum axes",
  },
]

const SALON_POSITIONS: Record<string, MovePoint> = {
  chromolith: { x: 96, y: 92 },
  "iris-caustics": { x: 436, y: 60 },
  "helios-meridian": { x: 788, y: 100 },
  "obsidian-loom": { x: 444, y: 312 },
  "aether-tessellation": { x: 860, y: 316 },
  "torus-echo": { x: 112, y: 468 },
  "vesper-orbit": { x: 500, y: 556 },
  "lumen-strata": { x: 904, y: 564 },
}

const DIAGONAL_POSITIONS: Record<string, MovePoint> = {
  chromolith: { x: 64, y: 68 },
  "iris-caustics": { x: 344, y: 168 },
  "obsidian-loom": { x: 624, y: 268 },
  "lumen-strata": { x: 904, y: 368 },
  "torus-echo": { x: 124, y: 348 },
  "vesper-orbit": { x: 404, y: 448 },
  "helios-meridian": { x: 684, y: 548 },
  "aether-tessellation": { x: 964, y: 68 },
}

const MONOLITH_POSITIONS: Record<string, MovePoint> = {
  chromolith: { x: 72, y: 110 },
  "iris-caustics": { x: 364, y: 110 },
  "helios-meridian": { x: 656, y: 110 },
  "aether-tessellation": { x: 948, y: 110 },
  "torus-echo": { x: 72, y: 414 },
  "obsidian-loom": { x: 364, y: 414 },
  "vesper-orbit": { x: 656, y: 414 },
  "lumen-strata": { x: 948, y: 414 },
}

function buildConstellationPositions(): Record<string, MovePoint> {
  const order = [
    "chromolith",
    "iris-caustics",
    "helios-meridian",
    "aether-tessellation",
    "lumen-strata",
    "vesper-orbit",
    "torus-echo",
    "obsidian-loom",
  ]
  const cx = 560
  const cy = 330
  const rx = 445
  const ry = 258
  const positions: Record<string, MovePoint> = {}
  order.forEach((id, index) => {
    const angle = -Math.PI * 0.78 + (index * Math.PI * 2) / order.length
    positions[id] = {
      x: Math.round(cx + Math.cos(angle) * rx),
      y: Math.round(cy + Math.sin(angle) * ry),
    }
  })
  return positions
}

const CONSTELLATION_POSITIONS = buildConstellationPositions()

export function positionsForLayout(
  layout: GalleryLayoutId
): Record<string, MovePoint> {
  const source =
    layout === "constellation"
      ? CONSTELLATION_POSITIONS
      : layout === "diagonal"
        ? DIAGONAL_POSITIONS
        : layout === "monolith"
          ? MONOLITH_POSITIONS
          : SALON_POSITIONS
  const clone: Record<string, MovePoint> = {}
  for (const [id, point] of Object.entries(source)) {
    clone[id] = { x: point.x, y: point.y }
  }
  return clone
}

export function exhibitRectOf(
  id: string,
  positions: Record<string, MovePoint>,
  exhibits: readonly Pick<SpatialExhibit, "id" | "width" | "height">[] = EXHIBITS
): SpatialRect | null {
  const pos = positions[id]
  if (!pos) return null
  const item = exhibits.find((e) => e.id === id)
  const width = item?.width ?? CARD_WIDTH
  const height = item?.height ?? CARD_HEIGHT
  return {
    left: pos.x,
    top: pos.y,
    right: pos.x + width,
    bottom: pos.y + height,
  }
}

export function boundingRectOf(
  positions: Record<string, MovePoint>,
  exhibits: readonly Pick<SpatialExhibit, "id" | "width" | "height">[] = EXHIBITS
): SpatialRect {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const item of exhibits) {
    const rect = exhibitRectOf(item.id, positions, exhibits)
    if (!rect) continue
    if (rect.left < left) left = rect.left
    if (rect.top < top) top = rect.top
    if (rect.right > right) right = rect.right
    if (rect.bottom > bottom) bottom = rect.bottom
  }
  if (!Number.isFinite(left)) {
    return { left: 0, top: 0, right: 1200, bottom: 760 }
  }
  return { left, top, right, bottom }
}

export function computeSpatialNeighbors(
  fromId: string,
  positions: Record<string, MovePoint>,
  exhibits: readonly Pick<SpatialExhibit, "id" | "width" | "height">[] = EXHIBITS
): SpatialNeighbors {
  const origin = exhibitRectOf(fromId, positions, exhibits)
  if (!origin) {
    return { north: null, east: null, south: null, west: null }
  }
  const candidates = exhibits
    .filter((item) => item.id !== fromId)
    .map((item) => {
      const rect = exhibitRectOf(item.id, positions, exhibits)
      return rect ? { key: item.id, rect } : null
    })
    .filter((entry): entry is { key: string; rect: SpatialRect } => entry !== null)

  return {
    north: nearestInDirection(origin, candidates, [0, -1]) ?? null,
    east: nearestInDirection(origin, candidates, [1, 0]) ?? null,
    south: nearestInDirection(origin, candidates, [0, 1]) ?? null,
    west: nearestInDirection(origin, candidates, [-1, 0]) ?? null,
  }
}
