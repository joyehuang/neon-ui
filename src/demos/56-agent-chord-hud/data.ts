export type IssueView = "inbox" | "priority" | "done"

export type IssuePriority = "urgent" | "high" | "medium" | "low"

export type IssueItem = {
  readonly id: string
  readonly title: string
  readonly area: string
  readonly view: IssueView
  readonly priority: IssuePriority
  readonly age: string
  readonly assignee: string
  readonly triageTarget: "priority" | "done"
}

export type ChordPrefix = "g" | "s"

export type KeyId = "g" | "s" | "i" | "p" | "d" | "j" | "k" | "a" | "escape"

export type ChordId =
  | "g i"
  | "g p"
  | "g d"
  | "s p"
  | "s d"
  | "j"
  | "k"
  | "a"

export type CommandSource = "keyboard" | "keycap" | "agent" | "demo" | "pointer"

export type ChordHudState =
  | {
      readonly status: "ready"
      readonly message: string
    }
  | {
      readonly status: "armed"
      readonly prefix: ChordPrefix
      readonly nonce: number
      readonly validNext: readonly KeyId[]
      readonly prompt: string
    }
  | {
      readonly status: "executed"
      readonly chord: ChordId
      readonly keys: readonly KeyId[]
      readonly label: string
      readonly detail: string
      readonly source: CommandSource
      readonly nonce: number
    }
  | {
      readonly status: "cancelled"
      readonly prefix: ChordPrefix
      readonly reason: "escape" | "timeout" | "mismatch"
      readonly message: string
      readonly nonce: number
    }

export type ActivityEntry = {
  readonly id: number
  readonly chord: string
  readonly summary: string
  readonly source: CommandSource
}

export type KeycapSpec = {
  readonly id: KeyId
  readonly legend: string
  readonly subLabel: string
  readonly ariaLabel: string
  readonly bank: "prefix" | "target" | "nav" | "agent"
  readonly variant: "prefix" | "stone" | "agent" | "utility"
  readonly spanTwo?: boolean
  readonly homing?: boolean
  readonly validForPrefix?: readonly ChordPrefix[]
  readonly armedHints?: Partial<Record<ChordPrefix, string>>
}

export type ChordSpec = {
  readonly id: ChordId
  readonly keys: readonly KeyId[]
  readonly label: string
  readonly category: "navigate" | "triage" | "agent"
  readonly description: string
}

export type DemoStep = {
  readonly atMs: number
  readonly key: KeyId
  readonly caption: string
}

export const CHORD_TIMEOUT_MS = 1400
export const KEY_PULSE_MS = 210
export const DEMO_DURATION_MS = 8500

export const VIEW_SPECS: readonly {
  readonly value: IssueView
  readonly label: string
  readonly chord: ChordId
}[] = [
  { value: "inbox", label: "Inbox", chord: "g i" },
  { value: "priority", label: "Priority", chord: "g p" },
  { value: "done", label: "Done", chord: "g d" },
]

export const INITIAL_ISSUES: readonly IssueItem[] = [
  {
    id: "ENG-412",
    title: "WebGPU buffer leak on tab sleep",
    area: "runtime",
    view: "inbox",
    priority: "high",
    age: "4m",
    assignee: "MK",
    triageTarget: "priority",
  },
  {
    id: "ENG-418",
    title: "Guard OAuth refresh against clock skew",
    area: "auth",
    view: "inbox",
    priority: "high",
    age: "16m",
    assignee: "SR",
    triageTarget: "priority",
  },
  {
    id: "ENG-421",
    title: "Prune stale canary flags from edge KV",
    area: "infra",
    view: "inbox",
    priority: "low",
    age: "38m",
    assignee: "JL",
    triageTarget: "done",
  },
  {
    id: "ENG-404",
    title: "Race in multi-key chord timer cleanup",
    area: "shortcuts",
    view: "priority",
    priority: "urgent",
    age: "1h",
    assignee: "AN",
    triageTarget: "done",
  },
  {
    id: "ENG-409",
    title: "Deduplicate optimistic replay frames",
    area: "sync",
    view: "priority",
    priority: "high",
    age: "2h",
    assignee: "MK",
    triageTarget: "done",
  },
  {
    id: "ENG-398",
    title: "Mirror roving tabindex in RTL drawers",
    area: "a11y",
    view: "done",
    priority: "medium",
    age: "1d",
    assignee: "SR",
    triageTarget: "done",
  },
]

export const PREFIX_SPECS: Record<
  ChordPrefix,
  {
    readonly label: string
    readonly validNext: readonly KeyId[]
    readonly prompt: string
    readonly hints: readonly { readonly key: string; readonly label: string }[]
  }
> = {
  g: {
    label: "Go",
    validNext: ["i", "p", "d"],
    prompt: "waiting for 2nd key… (I · P · D)",
    hints: [
      { key: "I", label: "Inbox" },
      { key: "P", label: "Priority" },
      { key: "D", label: "Done" },
    ],
  },
  s: {
    label: "Status",
    validNext: ["p", "d"],
    prompt: "waiting for 2nd key… (P · D)",
    hints: [
      { key: "P", label: "Urgent" },
      { key: "D", label: "Done" },
    ],
  },
}

export const CHORD_SPECS: readonly ChordSpec[] = [
  {
    id: "g i",
    keys: ["g", "i"],
    label: "Go to Inbox",
    category: "navigate",
    description: "Switch triage board to Inbox view",
  },
  {
    id: "g p",
    keys: ["g", "p"],
    label: "Go to Priority",
    category: "navigate",
    description: "Switch triage board to Priority view",
  },
  {
    id: "g d",
    keys: ["g", "d"],
    label: "Go to Done",
    category: "navigate",
    description: "Switch triage board to Done view",
  },
  {
    id: "s p",
    keys: ["s", "p"],
    label: "Escalate Urgent",
    category: "triage",
    description: "Escalate active issue to Urgent priority",
  },
  {
    id: "s d",
    keys: ["s", "d"],
    label: "Mark Done",
    category: "triage",
    description: "Move active issue into Done",
  },
  {
    id: "j",
    keys: ["j"],
    label: "Focus Next",
    category: "navigate",
    description: "Move issue focus down",
  },
  {
    id: "k",
    keys: ["k"],
    label: "Focus Prev",
    category: "navigate",
    description: "Move issue focus up",
  },
  {
    id: "a",
    keys: ["a"],
    label: "Agent Auto-Triage",
    category: "agent",
    description: "Dispatch agent.act() to triage Inbox",
  },
]

export const KEYCAP_SPECS: readonly KeycapSpec[] = [
  {
    id: "g",
    legend: "G",
    subLabel: "GO",
    ariaLabel: "Key G",
    bank: "prefix",
    variant: "prefix",
  },
  {
    id: "s",
    legend: "S",
    subLabel: "SET",
    ariaLabel: "Key S",
    bank: "prefix",
    variant: "prefix",
  },
  {
    id: "i",
    legend: "I",
    subLabel: "INBOX",
    ariaLabel: "Key I",
    bank: "target",
    variant: "stone",
    validForPrefix: ["g"],
    armedHints: { g: "INBOX" },
  },
  {
    id: "p",
    legend: "P",
    subLabel: "PRIO",
    ariaLabel: "Key P",
    bank: "target",
    variant: "stone",
    validForPrefix: ["g", "s"],
    armedHints: { g: "PRIORITY", s: "URGENT" },
  },
  {
    id: "d",
    legend: "D",
    subLabel: "DONE",
    ariaLabel: "Key D",
    bank: "target",
    variant: "stone",
    validForPrefix: ["g", "s"],
    armedHints: { g: "DONE VIEW", s: "COMPLETE" },
  },
  {
    id: "j",
    legend: "J",
    subLabel: "NEXT ↓",
    ariaLabel: "Key J",
    bank: "nav",
    variant: "stone",
    homing: true,
  },
  {
    id: "k",
    legend: "K",
    subLabel: "PREV ↑",
    ariaLabel: "Key K",
    bank: "nav",
    variant: "stone",
  },
  {
    id: "a",
    legend: "A",
    subLabel: "AGENT AUTO-TRIAGE",
    ariaLabel: "Key A",
    bank: "agent",
    variant: "agent",
    spanTwo: true,
  },
  {
    id: "escape",
    legend: "ESC",
    subLabel: "CLEAR",
    ariaLabel: "Key Esc",
    bank: "agent",
    variant: "utility",
  },
]

export const DEMO_STEPS: readonly DemoStep[] = [
  { atMs: 450, key: "g", caption: "Arm [G] Go prefix" },
  { atMs: 1150, key: "p", caption: "[G]→[P] Switch to Priority" },
  { atMs: 2150, key: "j", caption: "[J] Move focus down" },
  { atMs: 3100, key: "s", caption: "Arm [S] Status prefix" },
  { atMs: 3850, key: "d", caption: "[S]→[D] Mark ENG-409 Done" },
  { atMs: 5000, key: "g", caption: "Arm [G] Go prefix" },
  { atMs: 5700, key: "i", caption: "[G]→[I] Return to Inbox" },
  { atMs: 6750, key: "a", caption: "[A] Agent Auto-Triage Inbox" },
]

export function priorityRank(priority: IssuePriority): number {
  if (priority === "urgent") return 0
  if (priority === "high") return 1
  if (priority === "medium") return 2
  return 3
}

export function formatPriorityLabel(priority: IssuePriority): string {
  if (priority === "urgent") return "Urgent"
  if (priority === "high") return "High"
  if (priority === "medium") return "Medium"
  return "Low"
}

export function formatSourceLabel(source: CommandSource): string {
  if (source === "keyboard") return "KEYBOARD"
  if (source === "keycap") return "KEYCAP"
  if (source === "agent") return "AGENT"
  if (source === "demo") return "DEMO"
  return "POINTER"
}

export function getIssuesForView(
  issues: readonly IssueItem[],
  view: IssueView
): IssueItem[] {
  return issues
    .filter((issue) => issue.view === view)
    .sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority))
}

export function cloneInitialIssues(): IssueItem[] {
  return INITIAL_ISSUES.map((issue) => ({ ...issue }))
}
