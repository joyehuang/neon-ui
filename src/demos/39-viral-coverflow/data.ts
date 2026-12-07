export type AlbumId =
  | "takt-modul"
  | "helvetia-phase"
  | "nullpunkt"
  | "klangwerk-iv"
  | "sine-architecture"
  | "raster-study"
  | "carbon-nocturne"

export type AlbumTrack = {
  readonly side: "A1" | "A2" | "B1" | "B2"
  readonly title: string
  readonly duration: string
}

export type VinylAlbum = {
  readonly id: AlbumId
  readonly indexLabel: string
  readonly title: string
  readonly artist: string
  readonly catalogCode: string
  readonly label: string
  readonly year: number
  readonly bpm: number
  readonly durationSec: number
  readonly vinylFinish: string
  readonly vinylColor: string
  readonly vinylGrooveTint: string
  readonly labelColor: string
  readonly labelInk: string
  readonly accentColor: string
  readonly pressingRun: string
  readonly masterSpec: string
  readonly linerNotes: string
  readonly tracks: readonly AlbumTrack[]
}

export const VINYL_ALBUMS: readonly VinylAlbum[] = [
  {
    id: "takt-modul",
    indexLabel: "01",
    title: "Takt & Modul",
    artist: "Atelier Zurich",
    catalogCode: "CH-014",
    label: "Raster Press",
    year: 1974,
    bpm: 124,
    durationSec: 258,
    vinylFinish: "Signal Vermilion 180g",
    vinylColor: "#24110b",
    vinylGrooveTint: "#ff4d00",
    labelColor: "#ff4d00",
    labelInk: "#09090b",
    accentColor: "#ff4d00",
    pressingRun: "ED. 042 / 500",
    masterSpec: "Direct Metal · 33⅓ RPM",
    linerNotes:
      "Recorded on two synchronized Nagra IV-S decks in Zurich-West. Modular pulse studies cut half-speed for maximum transient punch.",
    tracks: [
      { side: "A1", title: "Taktgeber I", duration: "04:18" },
      { side: "A2", title: "Diagonal Raster", duration: "05:02" },
      { side: "B1", title: "Impuls 124", duration: "03:54" },
      { side: "B2", title: "Kammerton End", duration: "06:11" },
    ],
  },
  {
    id: "helvetia-phase",
    indexLabel: "02",
    title: "Helvetia Phase",
    artist: "Studio Basler",
    catalogCode: "BS-028",
    label: "Edition Grid",
    year: 1978,
    bpm: 118,
    durationSec: 276,
    vinylFinish: "Archival Bone Wax",
    vinylColor: "#211f1b",
    vinylGrooveTint: "#e6e2d8",
    labelColor: "#ece9e0",
    labelInk: "#111111",
    accentColor: "#e6e2d8",
    pressingRun: "ED. 118 / 400",
    masterSpec: "All-Analog · 33⅓ RPM",
    linerNotes:
      "Phase-shifted tape loops calibrated to Josef Muller-Brockmann grid ratios. Pressed on heavyweight virgin compound for silent lead-in grooves.",
    tracks: [
      { side: "A1", title: "Basler Satz", duration: "04:36" },
      { side: "A2", title: "Goldener Schnitt", duration: "04:49" },
      { side: "B1", title: "Versetzte Welle", duration: "05:15" },
      { side: "B2", title: "Weissraum", duration: "05:40" },
    ],
  },
  {
    id: "nullpunkt",
    indexLabel: "03",
    title: "Nullpunkt",
    artist: "K. Lindner",
    catalogCode: "DE-041",
    label: "Tonband AG",
    year: 1981,
    bpm: 132,
    durationSec: 244,
    vinylFinish: "Pitch Obsidian 200g",
    vinylColor: "#111114",
    vinylGrooveTint: "#a1a1aa",
    labelColor: "#fafafa",
    labelInk: "#09090b",
    accentColor: "#e4e4e7",
    pressingRun: "ED. 009 / 300",
    masterSpec: "Neumann VMS-70 · 33⅓ RPM",
    linerNotes:
      "Anechoic chamber test-tone percussions etched onto heavy pitch-black lacquer. Engineered with razor-flat sub-bass tracking.",
    tracks: [
      { side: "A1", title: "Kalibrierung", duration: "04:04" },
      { side: "A2", title: "Nullachse", duration: "04:22" },
      { side: "B1", title: "Stahlband", duration: "04:51" },
      { side: "B2", title: "Restrauschen", duration: "05:19" },
    ],
  },
  {
    id: "klangwerk-iv",
    indexLabel: "04",
    title: "Klangwerk IV",
    artist: "H. Vogt & Trio",
    catalogCode: "ZH-064",
    label: "Klangwerk",
    year: 1983,
    bpm: 128,
    durationSec: 292,
    vinylFinish: "Ochre Amber Dub",
    vinylColor: "#24190a",
    vinylGrooveTint: "#f59e0b",
    labelColor: "#d97706",
    labelInk: "#09090b",
    accentColor: "#f59e0b",
    pressingRun: "ED. 064 / 350",
    masterSpec: "Half-Speed Dub · 33⅓ RPM",
    linerNotes:
      "Flagship fourth pressing from the Limmat acoustic lab: polyrhythmic electro-mechanical marimba and warm spring-plate echoes.",
    tracks: [
      { side: "A1", title: "Bogen IV", duration: "04:52" },
      { side: "A2", title: "Ocker Motor", duration: "05:08" },
      { side: "B1", title: "Limmat Echo", duration: "04:41" },
      { side: "B2", title: "Schlussakkord", duration: "06:03" },
    ],
  },
  {
    id: "sine-architecture",
    indexLabel: "05",
    title: "Sine Architecture",
    artist: "M. Takahashi",
    catalogCode: "JP-089",
    label: "Shibuya Mono",
    year: 1985,
    bpm: 112,
    durationSec: 268,
    vinylFinish: "Emerald Glass Press",
    vinylColor: "#0a1f18",
    vinylGrooveTint: "#10b981",
    labelColor: "#10b981",
    labelInk: "#09090b",
    accentColor: "#34d399",
    pressingRun: "ED. 201 / 500",
    masterSpec: "Direct-to-Disc · 33⅓ RPM",
    linerNotes:
      "Pure laboratory sine oscillators sculpted into architectural floor plans. Cut live in Tokyo with zero digital limiting.",
    tracks: [
      { side: "A1", title: "Harmonic Span", duration: "04:28" },
      { side: "A2", title: "Pavilion 85", duration: "05:14" },
      { side: "B1", title: "Glass Truss", duration: "04:39" },
      { side: "B2", title: "Quiet Elevation", duration: "05:52" },
    ],
  },
  {
    id: "raster-study",
    indexLabel: "06",
    title: "Raster Study 09",
    artist: "O. Merz",
    catalogCode: "AT-103",
    label: "Wien Signal",
    year: 1988,
    bpm: 126,
    durationSec: 251,
    vinylFinish: "Graphite Smoke Test",
    vinylColor: "#19191b",
    vinylGrooveTint: "#d4d4d8",
    labelColor: "#52525b",
    labelInk: "#fafafa",
    accentColor: "#d4d4d8",
    pressingRun: "ED. 017 / 250",
    masterSpec: "Test Pressing · 33⅓ RPM",
    linerNotes:
      "Geometric step-sequenced studies built on a 6x6 dot matrix clock divider. Crisp high-frequency percussion etched in deep micro-grooves.",
    tracks: [
      { side: "A1", title: "Matrix 09", duration: "04:11" },
      { side: "A2", title: "Halbton Takt", duration: "04:35" },
      { side: "B1", title: "Wien Modul", duration: "04:48" },
      { side: "B2", title: "Grafik Coda", duration: "05:06" },
    ],
  },
  {
    id: "carbon-nocturne",
    indexLabel: "07",
    title: "Carbon Nocturne",
    artist: "S. Lindholm",
    catalogCode: "SE-117",
    label: "Nord Tape",
    year: 1991,
    bpm: 120,
    durationSec: 285,
    vinylFinish: "Crimson Wax 180g",
    vinylColor: "#210c12",
    vinylGrooveTint: "#e11d48",
    labelColor: "#e11d48",
    labelInk: "#fafafa",
    accentColor: "#fb7185",
    pressingRun: "ED. 088 / 400",
    masterSpec: "Pure Copper Lacquer · 33⅓ RPM",
    linerNotes:
      "Late-night analog polysynth sketches recorded straight to half-inch master tape in Stockholm. Warm crimson compound with wide stereo grooves.",
    tracks: [
      { side: "A1", title: "Nattkors", duration: "04:45" },
      { side: "A2", title: "Karbon Signal", duration: "05:12" },
      { side: "B1", title: "Roda Linjen", duration: "04:58" },
      { side: "B2", title: "Slutband", duration: "06:18" },
    ],
  },
]

export const DEFAULT_ALBUM_INDEX = 1

export type CoverflowDemoStep = {
  readonly id: string
  readonly index: number
  readonly total: number
  readonly label: string
}

export const COVERFLOW_DEMO_STEPS: readonly CoverflowDemoStep[] = [
  { id: "glide-left", index: 1, total: 5, label: "Gliding 3D sleeves #1 → #4" },
  { id: "center-four", index: 2, total: 5, label: "Locking center · Klangwerk IV (#4)" },
  { id: "eject-vinyl", index: 3, total: 5, label: "Sliding 12\" vinyl · 33⅓ RPM spin" },
  { id: "liner-notes", index: 4, total: 5, label: "Liner notes tray · Hi-Res 24-bit" },
  { id: "glide-return", index: 5, total: 5, label: "Retracting disc & gliding back" },
]

export function normalizeAlbumQuery(input: string): string {
  return input.trim().toLowerCase()
}

export function resolveAlbumIndex(
  input: string | number,
  albums: readonly VinylAlbum[] = VINYL_ALBUMS
): number {
  if (typeof input === "number") {
    if (!Number.isFinite(input)) {
      throw new Error(`Invalid album index "${String(input)}".`)
    }
    const clamped = Math.round(input)
    if (clamped < 0 || clamped >= albums.length) {
      throw new Error(
        `Album index ${clamped} out of range (0..${albums.length - 1}).`
      )
    }
    return clamped
  }

  const raw = String(input ?? "").trim()
  if (/^\d+$/.test(raw)) {
    const parsed = Number.parseInt(raw, 10)
    if (parsed >= 0 && parsed < albums.length) {
      return parsed
    }
    if (parsed >= 1 && parsed <= albums.length) {
      return parsed - 1
    }
  }

  const target = normalizeAlbumQuery(raw)
  const exactIndex = albums.findIndex(
    (album) =>
      normalizeAlbumQuery(album.id) === target ||
      normalizeAlbumQuery(album.title) === target ||
      normalizeAlbumQuery(album.catalogCode) === target ||
      normalizeAlbumQuery(album.artist) === target ||
      normalizeAlbumQuery(album.indexLabel) === target
  )
  if (exactIndex !== -1) return exactIndex

  const partialIndex = albums.findIndex(
    (album) =>
      normalizeAlbumQuery(album.title).includes(target) ||
      normalizeAlbumQuery(album.artist).includes(target)
  )
  if (partialIndex !== -1 && target.length >= 2) return partialIndex

  const available = albums.map((album) => `${album.title} (${album.id})`).join(", ")
  throw new Error(`Unknown album "${input}". Available albums: ${available}.`)
}

export function formatTrackTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
}
