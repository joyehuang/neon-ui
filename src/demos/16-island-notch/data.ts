export type EdgePosition = "top" | "right" | "bottom" | "left"

export type ContextScope = "active-file" | "git-diff" | "workspace"

export type EdgeSpec = {
  readonly value: EdgePosition
  readonly label: string
  readonly zoneLabel: string
  readonly layoutName: string
  readonly shortcut: string
  readonly description: string
}

export type ScopeSpec = {
  readonly value: ContextScope
  readonly label: string
  readonly tokens: string
  readonly summary: string
}

export type CodeLine = {
  readonly id: string
  readonly line: string
  readonly text: string
  readonly tone?: "muted" | "accent" | "bright"
}

export const EDGE_POSITIONS: readonly EdgePosition[] = [
  "top",
  "right",
  "bottom",
  "left",
]

export const EDGE_SPECS: readonly EdgeSpec[] = [
  {
    value: "top",
    label: "Top",
    zoneLabel: "TOP NOTCH",
    layoutName: "Horizontal Notch",
    shortcut: "Alt+↑",
    description: "Compact status notch anchored along the top edge",
  },
  {
    value: "right",
    label: "Right",
    zoneLabel: "RIGHT RAIL",
    layoutName: "Vertical Rail",
    shortcut: "Alt+→",
    description: "Vertical obsidian icon rail docked to the right edge",
  },
  {
    value: "bottom",
    label: "Bottom",
    zoneLabel: "BOTTOM BAR",
    layoutName: "Command Bar",
    shortcut: "Alt+↓",
    description: "Wide Raycast command capsule along the bottom edge",
  },
  {
    value: "left",
    label: "Left",
    zoneLabel: "LEFT RAIL",
    layoutName: "Vertical Rail",
    shortcut: "Alt+←",
    description: "Vertical obsidian icon rail docked to the left edge",
  },
]

export const CONTEXT_SCOPES: readonly ScopeSpec[] = [
  {
    value: "active-file",
    label: "Active File",
    tokens: "1.4k tok",
    summary: "edge-daemon.ts · 142 lines",
  },
  {
    value: "git-diff",
    label: "Git Diff",
    tokens: "3.8k tok",
    summary: "4 modified files · +128 −34",
  },
  {
    value: "workspace",
    label: "Workspace",
    tokens: "18.2k tok",
    summary: "42 modules indexed · clean tree",
  },
]

export const EDGE_ANCHORS: Record<EdgePosition, { x: number; y: number }> = {
  top: { x: 0.5, y: 0.06 },
  right: { x: 0.94, y: 0.5 },
  bottom: { x: 0.5, y: 0.94 },
  left: { x: 0.06, y: 0.5 },
}

export const WORKSPACE_CODE_LINES: readonly CodeLine[] = [
  { id: "l1", line: "01", text: 'import { createEdgeSnap, observeEdge } from "./magnetic"', tone: "muted" },
  { id: "l2", line: "02", text: 'import type { CompanionState, Edge } from "./protocol"', tone: "muted" },
  { id: "l3", line: "03", text: "" },
  { id: "l4", line: "04", text: "export const daemon = createEdgeSnap({" , tone: "bright" },
  { id: "l5", line: "05", text: '  thresholdPx: 5,' },
  { id: "l6", line: "06", text: '  gravity: "quadrant-normalized",' },
  { id: "l7", line: "07", text: "  velocityLookaheadMs: 85," },
  { id: "l8", line: "08", text: "  morphGeometry: {" },
  { id: "l9", line: "09", text: '    top: "horizontal-notch",' },
  { id: "l10", line: "10", text: '    right: "vertical-rail",' },
  { id: "l11", line: "11", text: '    bottom: "command-bar",' },
  { id: "l12", line: "12", text: '    left: "vertical-rail",' },
  { id: "l13", line: "13", text: "  }," },
  { id: "l14", line: "14", text: "})" },
  { id: "l15", line: "15", text: "" },
  { id: "l16", line: "16", text: "observeEdge(daemon, (edge: Edge, state: CompanionState) => {", tone: "accent" },
  { id: "l17", line: "17", text: "  return state.watchMode ? syncDiagnostics(edge) : idle(edge)" },
  { id: "l18", line: "18", text: "})" },
]

export function getEdgeSpec(edge: EdgePosition): EdgeSpec {
  return EDGE_SPECS.find((spec) => spec.value === edge) ?? EDGE_SPECS[0]
}

export function getScopeSpec(scope: ContextScope): ScopeSpec {
  return CONTEXT_SCOPES.find((spec) => spec.value === scope) ?? CONTEXT_SCOPES[1]
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function resolveNearestEdge(nx: number, ny: number): EdgePosition {
  const x = clamp(nx, 0, 1)
  const y = clamp(ny, 0, 1)
  const distances: readonly { edge: EdgePosition; dist: number }[] = [
    { edge: "top", dist: y },
    { edge: "right", dist: 1 - x },
    { edge: "bottom", dist: 1 - y },
    { edge: "left", dist: x },
  ]
  let best = distances[0]
  for (let i = 1; i < distances.length; i += 1) {
    if (distances[i].dist < best.dist) {
      best = distances[i]
    }
  }
  return best.edge
}
