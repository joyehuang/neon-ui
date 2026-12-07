import type { TransferLists } from "@ui-sdk/core"

export type LaneId = "intake" | "orbit" | "shipped"

export type RosterLaneId = LaneId | "archived"

export type CardPriority = "critical" | "high" | "normal"

export type LaneMeta = {
  id: LaneId
  numeral: string
  label: string
  accent: "ink" | "orange" | "pine"
  caption: string
}

export type KanbanCard = {
  id: string
  code: string
  title: string
  summary: string
  tag: string
  priority: CardPriority
  owner: string
  points: number
}

export const LANES: readonly LaneMeta[] = [
  {
    id: "intake",
    numeral: "01",
    label: "Signal Intake",
    accent: "ink",
    caption: "Incoming specifications & briefs",
  },
  {
    id: "orbit",
    numeral: "02",
    label: "Active Orbit",
    accent: "orange",
    caption: "In-flight studio execution",
  },
  {
    id: "shipped",
    numeral: "03",
    label: "Shipped",
    accent: "pine",
    caption: "Verified archival releases",
  },
] as const

export const ROSTER_LANE_OPTIONS: { value: RosterLaneId; label: string }[] = [
  { value: "intake", label: "Signal Intake" },
  { value: "orbit", label: "Active Orbit" },
  { value: "shipped", label: "Shipped" },
  { value: "archived", label: "Archived" },
]

export const CARDS: readonly KanbanCard[] = [
  {
    id: "gpu-blur",
    code: "KFB-101",
    title: "Zero-Copy Glass Shader",
    summary: "Sub-frame backdrop refraction pipeline with adaptive luminance borders.",
    tag: "Shader",
    priority: "critical",
    owner: "AX",
    points: 5,
  },
  {
    id: "token-lattice",
    code: "KFB-102",
    title: "Streaming Token Lattice",
    summary: "Incremental diff hydration for multi-agent tool calls under 20ms.",
    tag: "Agent",
    priority: "high",
    owner: "MK",
    points: 3,
  },
  {
    id: "swipe-physics",
    code: "KFB-103",
    title: "Tactile Swipe Detents",
    summary: "Horizontal gesture spring resistance with full-swipe boost & archive.",
    tag: "Gesture",
    priority: "normal",
    owner: "SR",
    points: 2,
  },
  {
    id: "edge-cache",
    code: "KFB-104",
    title: "Edge Delta Sync Engine",
    summary: "Optimistic lane reconciliation across distributed websocket shards.",
    tag: "Infra",
    priority: "high",
    owner: "JL",
    points: 5,
  },
  {
    id: "focus-ring",
    code: "KFB-105",
    title: "Focus Recovery Telemetry",
    summary: "Deterministic roving tabindex handoff on cross-lane move & archive.",
    tag: "A11y",
    priority: "critical",
    owner: "NV",
    points: 3,
  },
  {
    id: "spring-rail",
    code: "KFB-106",
    title: "Kinetic Lane Rail Physics",
    summary: "GPU-composited lane elevation & tactile drop cues during pointer drag.",
    tag: "Motion",
    priority: "normal",
    owner: "DK",
    points: 2,
  },
] as const

export const CARD_BY_ID: Readonly<Record<string, KanbanCard>> = Object.fromEntries(
  CARDS.map((card) => [card.id, card])
)

export const LANE_BY_ID: Readonly<Record<LaneId, LaneMeta>> = Object.fromEntries(
  LANES.map((lane) => [lane.id, lane])
) as Readonly<Record<LaneId, LaneMeta>>

export const INITIAL_LISTS: TransferLists = {
  intake: ["gpu-blur", "token-lattice", "swipe-physics"],
  orbit: ["edge-cache", "focus-ring"],
  shipped: ["spring-rail"],
}

export const INITIAL_BOOSTED: string[] = ["focus-ring"]

export function cloneLists(lists: TransferLists): TransferLists {
  const next: TransferLists = {}
  for (const key of Object.keys(lists)) {
    next[key] = [...lists[key]]
  }
  return next
}

export function findCardLane(lists: TransferLists, cardId: string): RosterLaneId {
  for (const lane of LANES) {
    if (lists[lane.id]?.includes(cardId)) return lane.id
  }
  return "archived"
}

export function moveCardInLists(
  lists: TransferLists,
  cardId: string,
  toLane: RosterLaneId,
  index = 0
): TransferLists {
  const next = cloneLists(lists)
  for (const lane of Object.keys(next)) {
    next[lane] = next[lane].filter((id) => id !== cardId)
  }
  if (toLane === "archived") return next
  const target = next[toLane] ?? []
  const clamped = Math.max(0, Math.min(index, target.length))
  next[toLane] = [...target.slice(0, clamped), cardId, ...target.slice(clamped)]
  return next
}

export function removeCardFromLists(lists: TransferLists, cardId: string): TransferLists {
  return moveCardInLists(lists, cardId, "archived")
}
