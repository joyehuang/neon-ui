export type MemberId = "maya" | "ken" | "sora"

export type HuddlePhase = "solo" | "huddle"

export type MemberItem = {
  readonly id: MemberId
  readonly initials: string
  readonly name: string
  readonly fullName: string
  readonly role: string
  readonly zone: string
  readonly coords: string
  readonly boardId: "hero" | "tokens" | "motion"
  readonly boardTitle: string
  readonly boardMeta: string
  readonly activity: string
}

export type DemoBeat = {
  readonly step: number
  readonly id: string
  readonly label: string
  readonly detail: string
  readonly delayMs: number
}

export const HUDDLE_MEMBERS: readonly MemberItem[] = [
  {
    id: "maya",
    initials: "MK",
    name: "Maya",
    fullName: "Maya Kim",
    role: "Systems",
    zone: "Hero Spec",
    coords: "x: 168 · y: 194",
    boardId: "hero",
    boardTitle: "01 / Hero Spec",
    boardMeta: "1440 × 680 · Auto-layout",
    activity: "Refining editorial headline rhythm",
  },
  {
    id: "ken",
    initials: "KT",
    name: "Ken",
    fullName: "Kenji Takahashi",
    role: "Frontend",
    zone: "Token Grid",
    coords: "x: 542 · y: 418",
    boardId: "tokens",
    boardTitle: "02 / Token Grid",
    boardMeta: "12 cols · Surface Contrast",
    activity: "Auditing obsidian pill contrast",
  },
  {
    id: "sora",
    initials: "SL",
    name: "Sora",
    fullName: "Sora Lin",
    role: "Motion",
    zone: "Spring Spec",
    coords: "x: 912 · y: 204",
    boardId: "motion",
    boardTitle: "03 / Motion Curve",
    boardMeta: "cubic-bezier(0.32, 0.72, 0, 1)",
    activity: "Tuning avatar fan-out damping",
  },
] as const

export const ALL_MEMBER_IDS: readonly MemberId[] = HUDDLE_MEMBERS.map(
  (member) => member.id
)

export const DEMO_BEATS: readonly DemoBeat[] = [
  {
    step: 1,
    id: "solo",
    label: "Solo Idle",
    detail: "Compact obsidian pill waiting on canvas",
    delayMs: 0,
  },
  {
    step: 2,
    id: "join",
    label: "Teammates Join",
    detail: "Maya, Ken & Sora pop into compact pill",
    delayMs: 900,
  },
  {
    step: 3,
    id: "expand",
    label: "Expand Huddle",
    detail: "Avatars fan apart into 468×236 live huddle",
    delayMs: 2100,
  },
  {
    step: 4,
    id: "speaker",
    label: "Switch Speaker",
    detail: "Voice ring transfers from Maya to Sora",
    delayMs: 3300,
  },
  {
    step: 5,
    id: "follow",
    label: "Follow Sora",
    detail: "Spotlighting Sora's live cursor on canvas",
    delayMs: 4500,
  },
  {
    step: 6,
    id: "share",
    label: "Screen Share ON",
    detail: "Live broadcast beam illuminates workspace",
    delayMs: 5800,
  },
  {
    step: 7,
    id: "compact",
    label: "Compact Speaking Pill",
    detail: "Collapses cleanly while huddle stays live",
    delayMs: 7100,
  },
] as const

export const DEMO_FINISH_MS = 8400

export const LEAVE_CONFIRM_MESSAGE =
  "Leave the live huddle and stop audio and screen sharing?"

export function findMember(
  candidate: string,
  members: readonly MemberItem[] = HUDDLE_MEMBERS
): MemberItem | undefined {
  const normalized = candidate.trim().toLowerCase()
  if (!normalized) return undefined
  return members.find(
    (item) =>
      item.id === normalized ||
      item.name.toLowerCase() === normalized ||
      item.fullName.toLowerCase() === normalized ||
      item.initials.toLowerCase() === normalized
  )
}
