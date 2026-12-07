import type { HistoryEntry } from "@ui-sdk/core/history"

export type GridColumns = "1" | "2" | "3"
export type SignalAccent = "ink" | "orange" | "emerald"
export type TokenAuthor = "base" | "human" | "agent"

export type DesignTokens = {
  readonly headlineScale: number
  readonly cornerRadius: number
  readonly gridColumns: GridColumns
  readonly surfaceDark: boolean
  readonly signalAccent: SignalAccent
}

export type ControlLabel =
  | "Headline Scale"
  | "Corner Radius"
  | "Grid Columns"
  | "Surface Theme"
  | "Signal Accent"

export const CONTROL_LABELS: readonly ControlLabel[] = [
  "Headline Scale",
  "Corner Radius",
  "Grid Columns",
  "Surface Theme",
  "Signal Accent",
]

export const INITIAL_TOKENS: DesignTokens = {
  headlineScale: 38,
  cornerRadius: 8,
  gridColumns: "2",
  surfaceDark: false,
  signalAccent: "ink",
}

export const GRID_COLUMN_OPTIONS: readonly {
  readonly value: GridColumns
  readonly label: string
}[] = [
  { value: "1", label: "1" },
  { value: "2", label: "2" },
  { value: "3", label: "3" },
]

export const SIGNAL_ACCENT_OPTIONS: readonly {
  readonly value: SignalAccent
  readonly label: string
}[] = [
  { value: "ink", label: "Ink" },
  { value: "orange", label: "Orange" },
  { value: "emerald", label: "Emerald" },
]

export type SpecimenCardSpec = {
  readonly id: "pavilion" | "monolith" | "module"
  readonly plate: string
  readonly title: string
  readonly tag: string
  readonly metric: string
  readonly caption: string
}

export const SPECIMEN_CARDS: readonly SpecimenCardSpec[] = [
  {
    id: "pavilion",
    plate: "FIG. 01",
    title: "Pavilion Cantilever",
    tag: "PLAN 1:50",
    metric: "14.4 m",
    caption: "Balanced column rhythm with hairline elevation rules.",
  },
  {
    id: "monolith",
    plate: "FIG. 02",
    title: "Acoustic Monolith",
    tag: "BRAUN 1962",
    metric: "48 kHz",
    caption: "Concentric aperture array tuned for zero visual drift.",
  },
  {
    id: "module",
    plate: "FIG. 03",
    title: "Modular Folio Grid",
    tag: "ISO 216",
    metric: "8 pt",
    caption: "Proportional Swiss baseline resilient across token mutations.",
  },
]

export type DemoStage = {
  readonly id: string
  readonly index: number
  readonly badge: string
  readonly caption: string
}

export const PLAY_DEMO_STAGES: readonly DemoStage[] = [
  {
    id: "human-radius",
    index: 0,
    badge: "01 · HUMAN EDIT",
    caption: "Human rounds Corner Radius to 22px — stamped HUMAN.",
  },
  {
    id: "human-accent",
    index: 1,
    badge: "02 · HUMAN EDIT",
    caption: "Human picks Emerald Signal Accent — stamped HUMAN.",
  },
  {
    id: "agent-redesign",
    index: 2,
    badge: "03 · AI AGENT ACT",
    caption: "Agent mutates 4 tokens at once via agent.act() — stamped AGENT.",
  },
  {
    id: "surgical-undo",
    index: 3,
    badge: "04 · SURGICAL UNDO",
    caption: "Undo ONLY Agent rewinds 4 AI edits — both human edits survive.",
  },
]

export function isAgentSource(source: string): boolean {
  return source === "agent"
}

export function formatSourceTag(source: string): string {
  if (source === "agent") return "AGENT"
  if (source === "keyboard") return "KEY"
  if (source === "touch") return "TOUCH"
  if (source === "pen") return "PEN"
  if (source === "mouse") return "MOUSE"
  if (source === "virtual") return "AT"
  return "USER"
}

export function formatTokenValue(label: string, value: unknown): string {
  if (label === "Headline Scale" || label === "Corner Radius") {
    return `${String(value)}px`
  }
  if (label === "Grid Columns") {
    return `${String(value)} Col`
  }
  if (label === "Surface Theme") {
    return value === true ? "Obsidian" : "Paper"
  }
  if (label === "Signal Accent") {
    if (value === "orange") return "Orange"
    if (value === "emerald") return "Emerald"
    return "Ink"
  }
  return String(value)
}

export function computeAiRedesignSteps(current: DesignTokens) {
  const nextScale = current.headlineScale === 52 ? 28 : 52
  const nextColumns: GridColumns = current.gridColumns === "3" ? "1" : "3"
  const nextSurfaceDark = !current.surfaceDark
  const nextAccent: SignalAccent =
    current.signalAccent === "orange" ? "ink" : "orange"

  return [
    { ref: "Headline Scale", action: "setValue", args: [nextScale] },
    { ref: "Grid Columns", action: "setValue", args: [nextColumns] },
    { ref: "Surface Theme", action: "setChecked", args: [nextSurfaceDark] },
    { ref: "Signal Accent", action: "setValue", args: [nextAccent] },
  ]
}

export function deriveControlAuthors(
  entries: readonly HistoryEntry[],
  position: number
): Record<ControlLabel, TokenAuthor> {
  const authors: Record<ControlLabel, TokenAuthor> = {
    "Headline Scale": "base",
    "Corner Radius": "base",
    "Grid Columns": "base",
    "Surface Theme": "base",
    "Signal Accent": "base",
  }
  const applied = entries.slice(0, position)
  for (const entry of applied) {
    if (entry.reverted) continue
    if (entry.label in authors) {
      authors[entry.label as ControlLabel] = isAgentSource(entry.source)
        ? "agent"
        : "human"
    }
  }
  return authors
}

export function countActiveBySource(
  entries: readonly HistoryEntry[],
  position: number
): { human: number; agent: number } {
  let human = 0
  let agent = 0
  const applied = entries.slice(0, position)
  for (const entry of applied) {
    if (entry.reverted) continue
    if (isAgentSource(entry.source)) {
      agent += 1
    } else {
      human += 1
    }
  }
  return { human, agent }
}

export function isControlLabel(label: string): label is ControlLabel {
  return (CONTROL_LABELS as readonly string[]).includes(label)
}
