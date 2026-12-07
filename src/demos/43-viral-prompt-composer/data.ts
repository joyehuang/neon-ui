import type { Token, TokenInputValue } from "@ui-sdk/react/token-input"

export type ContextTokenType = "mention" | "ref" | "env" | "guard" | "command"

export type MentionItem = {
  readonly value: string
  readonly label: string
  readonly handle: string
  readonly role: string
  readonly initials: string
  readonly keywords: string[]
}

export type SlashCommandItem = {
  readonly value: string
  readonly label: string
  readonly command: string
  readonly description: string
  readonly stage: string
  readonly keywords: string[]
}

export type ArtifactRefItem = {
  readonly value: string
  readonly label: string
  readonly refTag: string
  readonly title: string
  readonly badge: string
  readonly keywords: string[]
}

export type QuickTokenPreset = {
  readonly id: string
  readonly type: ContextTokenType
  readonly value: string
  readonly label: string
  readonly buttonLabel: string
}

export type CompiledDispatchAst = {
  readonly assignees: readonly {
    readonly handle: string
    readonly name: string
    readonly role: string
  }[]
  readonly command: {
    readonly name: string
    readonly description: string
    readonly stage: string
  } | null
  readonly refs: readonly {
    readonly tag: string
    readonly title: string
    readonly badge: string
  }[]
  readonly tokens: readonly Token[]
  readonly intentText: string
  readonly cliPreview: string
  readonly nodeCount: number
  readonly ready: boolean
}

export type DispatchRecord = {
  readonly id: string
  readonly timestamp: string
  readonly source: "human" | "demo" | "agent"
  readonly ast: CompiledDispatchAst
  readonly rawPrompt: string
}

export const PEOPLE_ITEMS: readonly MentionItem[] = [
  {
    value: "maya",
    label: "maya",
    handle: "@maya",
    role: "Release Lead",
    initials: "ML",
    keywords: ["maya", "lin", "release", "lead", "owner"],
  },
  {
    value: "kai",
    label: "kai",
    handle: "@kai",
    role: "Edge Runtime",
    initials: "KS",
    keywords: ["kai", "sato", "edge", "runtime", "router"],
  },
  {
    value: "sara",
    label: "sara",
    handle: "@sara",
    role: "SRE On-Call",
    initials: "SO",
    keywords: ["sara", "okafor", "sre", "oncall", "incident"],
  },
  {
    value: "release-bot",
    label: "release-bot",
    handle: "@release-bot",
    role: "Automated Gate",
    initials: "RB",
    keywords: ["bot", "agent", "gate", "ci", "automation"],
  },
]

export const COMMAND_ITEMS: readonly SlashCommandItem[] = [
  {
    value: "canary",
    label: "canary",
    command: "/canary",
    description: "Progressive 10% → 100% edge rollout",
    stage: "WAVE 10%",
    keywords: ["canary", "deploy", "ship", "rollout", "release"],
  },
  {
    value: "rollback",
    label: "rollback",
    command: "/rollback",
    description: "Instant revert to prior signed SHA",
    stage: "SAFEGUARD",
    keywords: ["rollback", "revert", "undo", "restore"],
  },
  {
    value: "benchmark",
    label: "benchmark",
    command: "/benchmark",
    description: "Run p99 latency & throughput suite",
    stage: "TELEMETRY",
    keywords: ["benchmark", "perf", "latency", "p99", "profile"],
  },
  {
    value: "audit",
    label: "audit",
    command: "/audit",
    description: "Emit signed release compliance dossier",
    stage: "ATTEST",
    keywords: ["audit", "compliance", "security", "verify"],
  },
]

export const ARTIFACT_ITEMS: readonly ArtifactRefItem[] = [
  {
    value: "pr-412",
    label: "pr-412",
    refTag: "#pr-412",
    title: "Zero-copy edge router framing",
    badge: "MERGED",
    keywords: ["pr", "412", "router", "edge", "framing"],
  },
  {
    value: "pr-418",
    label: "pr-418",
    refTag: "#pr-418",
    title: "Token codec undo snapshot",
    badge: "APPROVED",
    keywords: ["pr", "418", "token", "codec", "undo"],
  },
  {
    value: "build-904",
    label: "build-904",
    refTag: "#build-904",
    title: "Signed arm64 release bundle",
    badge: "SIGNED",
    keywords: ["build", "904", "arm64", "artifact"],
  },
  {
    value: "trace-fra1",
    label: "trace-fra1",
    refTag: "#trace-fra1",
    title: "Frankfurt p99 latency trace",
    badge: "94ms P99",
    keywords: ["trace", "fra1", "frankfurt", "latency"],
  },
]

export const QUICK_TOKEN_PRESETS: readonly QuickTokenPreset[] = [
  {
    id: "preset-maya",
    type: "mention",
    value: "maya",
    label: "@maya",
    buttonLabel: "Add @maya chip",
  },
  {
    id: "preset-pr-412",
    type: "ref",
    value: "pr-412",
    label: "#pr-412",
    buttonLabel: "Add #pr-412 chip",
  },
  {
    id: "preset-env-prod",
    type: "env",
    value: "prod",
    label: "env:prod",
    buttonLabel: "Add env:prod chip",
  },
  {
    id: "preset-guard-p99",
    type: "guard",
    value: "p99<120ms",
    label: "guard:p99<120ms",
    buttonLabel: "Add guard:p99<120ms chip",
  },
]

export const INITIAL_CONTEXT_TOKENS: TokenInputValue = [
  { id: "tok-maya", type: "mention", value: "maya", label: "@maya" },
  { id: "tok-pr-412", type: "ref", value: "pr-412", label: "#pr-412" },
  { id: "tok-env-prod", type: "env", value: "prod", label: "env:prod" },
  {
    id: "tok-guard-p99",
    type: "guard",
    value: "p99<120ms",
    label: "guard:p99<120ms",
  },
]

export const DEMO_BASELINE_TOKENS: TokenInputValue = [
  { id: "demo-env-prod", type: "env", value: "prod", label: "env:prod" },
  {
    id: "demo-guard-p99",
    type: "guard",
    value: "p99<120ms",
    label: "guard:p99<120ms",
  },
]

export const INITIAL_PROMPT_TEXT =
  "Ship @maya with /canary for #pr-412 under strict SLO budget"

export function extractTokens(value: TokenInputValue): Token[] {
  const result: Token[] = []
  for (const segment of value) {
    if (typeof segment !== "string") {
      result.push(segment)
    }
  }
  return result
}

export function classifyRawToken(raw: string): Token | null {
  const trimmed = raw.trim().replace(/,+$/, "")
  if (!trimmed) return null

  if (trimmed.startsWith("@")) {
    const val = trimmed.slice(1).toLowerCase()
    if (!val) return null
    return { type: "mention", value: val, label: `@${val}` }
  }
  if (trimmed.startsWith("#")) {
    const val = trimmed.slice(1).toLowerCase()
    if (!val) return null
    return { type: "ref", value: val, label: `#${val}` }
  }
  if (trimmed.startsWith("/")) {
    const val = trimmed.slice(1).toLowerCase()
    if (!val) return null
    return { type: "command", value: val, label: `/${val}` }
  }
  if (trimmed.toLowerCase().startsWith("env:")) {
    const val = trimmed.slice(4).trim()
    if (!val) return null
    return { type: "env", value: val, label: `env:${val}` }
  }
  if (trimmed.toLowerCase().startsWith("guard:")) {
    const val = trimmed.slice(6).trim()
    if (!val) return null
    return { type: "guard", value: val, label: `guard:${val}` }
  }
  if (trimmed.includes(":")) {
    const [prefix, ...rest] = trimmed.split(":")
    const joined = rest.join(":").trim()
    if (!prefix || !joined) return null
    return {
      type: prefix.toLowerCase() === "slo" ? "guard" : "env",
      value: joined,
      label: `${prefix.toLowerCase()}:${joined}`,
    }
  }
  return {
    type: "env",
    value: trimmed.toLowerCase(),
    label: `tag:${trimmed.toLowerCase()}`,
  }
}

export function tokenizeTrailingText(value: TokenInputValue): {
  next: TokenInputValue
  created: Token[]
} {
  const created: Token[] = []
  const next: TokenInputValue = []

  for (const segment of value) {
    if (typeof segment !== "string") {
      next.push(segment)
      continue
    }
    const pieces = segment
      .split(/[\s,]+/)
      .map((item) => item.trim())
      .filter(Boolean)
    for (const piece of pieces) {
      const token = classifyRawToken(piece)
      if (token) {
        const duplicate = next.some(
          (existing) =>
            typeof existing !== "string" &&
            existing.type === token.type &&
            existing.value === token.value
        )
        if (!duplicate) {
          next.push(token)
          created.push(token)
        }
      }
    }
  }

  return { next, created }
}

const PEOPLE_BY_VALUE = new Map(PEOPLE_ITEMS.map((item) => [item.value, item]))
const COMMAND_BY_VALUE = new Map(
  COMMAND_ITEMS.map((item) => [item.value, item])
)
const ARTIFACT_BY_VALUE = new Map(
  ARTIFACT_ITEMS.map((item) => [item.value, item])
)

export function compileDispatchAst(
  promptText: string,
  contextValue: TokenInputValue
): CompiledDispatchAst {
  const tokens = extractTokens(contextValue)

  const mentionSet = new Set<string>()
  for (const match of promptText.matchAll(/(?:^|[\s([{"'])@([a-z0-9][a-z0-9._-]*)/gi)) {
    mentionSet.add(match[1].toLowerCase())
  }
  for (const token of tokens) {
    if (token.type === "mention") {
      mentionSet.add(token.value.replace(/^@/, "").toLowerCase())
    }
  }

  const assignees = Array.from(mentionSet).map((handleValue) => {
    const known = PEOPLE_BY_VALUE.get(handleValue)
    return {
      handle: `@${handleValue}`,
      name: known ? known.handle : `@${handleValue}`,
      role: known ? known.role : "Collaborator",
    }
  })

  let commandValue: string | null = null
  const slashMatch = promptText.match(/(?:^|[\s([{"'])\/([a-z0-9][a-z0-9_-]*)/i)
  if (slashMatch) {
    commandValue = slashMatch[1].toLowerCase()
  } else {
    const cmdToken = tokens.find((token) => token.type === "command")
    if (cmdToken) {
      commandValue = cmdToken.value.replace(/^\//, "").toLowerCase()
    }
  }

  const knownCommand = commandValue ? COMMAND_BY_VALUE.get(commandValue) : null
  const command = commandValue
    ? {
        name: `/${commandValue}`,
        description: knownCommand
          ? knownCommand.description
          : "Custom executable dispatch command",
        stage: knownCommand ? knownCommand.stage : "CUSTOM",
      }
    : null

  const refSet = new Set<string>()
  for (const match of promptText.matchAll(/(?:^|[\s([{"'])#([a-z0-9][a-z0-9._-]*)/gi)) {
    refSet.add(match[1].toLowerCase())
  }
  for (const token of tokens) {
    if (token.type === "ref") {
      refSet.add(token.value.replace(/^#/, "").toLowerCase())
    }
  }

  const refs = Array.from(refSet).map((refValue) => {
    const known = ARTIFACT_BY_VALUE.get(refValue)
    return {
      tag: `#${refValue}`,
      title: known ? known.title : "Linked engineering artifact",
      badge: known ? known.badge : "ATTACHED",
    }
  })

  const intentText = promptText
    .replace(/(?:^|[\s([{"'])[@/#][a-z0-9][a-z0-9._-]*/gi, " ")
    .replace(/\s+/g, " ")
    .trim()

  const cliParts: string[] = ["dispatch"]
  if (command) {
    cliParts.push(`--cmd=${command.name}`)
  }
  if (assignees.length > 0) {
    cliParts.push(`--assignee=${assignees.map((item) => item.handle).join(",")}`)
  }
  if (refs.length > 0) {
    cliParts.push(`--ref=${refs.map((item) => item.tag).join(",")}`)
  }
  const constraintTokens = tokens.filter(
    (token) => token.type !== "mention" && token.type !== "ref"
  )
  if (constraintTokens.length > 0) {
    cliParts.push(
      `--ctx="${constraintTokens.map((token) => token.label).join(",")}"`
    )
  }

  const nodeCount =
    assignees.length + (command ? 1 : 0) + refs.length + tokens.length
  const ready = Boolean(command || assignees.length > 0 || refs.length > 0 || intentText)

  return {
    assignees,
    command,
    refs,
    tokens,
    intentText,
    cliPreview: cliParts.join(" "),
    nodeCount,
    ready,
  }
}

export function formatClockStamp(): string {
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, "0")
  const mm = String(now.getMinutes()).padStart(2, "0")
  const ss = String(now.getSeconds()).padStart(2, "0")
  return `${hh}:${mm}:${ss}`
}
