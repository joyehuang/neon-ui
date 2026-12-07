import type { AgentComponent, AgentStep } from "@ui-sdk/react/agent"

export type EdgePopId =
  | "iad1"
  | "sfo1"
  | "fra1"
  | "hnd1"
  | "sin1"
  | "syd1"
  | "lhr1"
  | "gru1"

export type EdgePop = {
  readonly value: EdgePopId
  readonly label: string
  readonly city: string
  readonly zone: string
  readonly latencyMs: number
  readonly keywords: string[]
}

export const EDGE_POPS: readonly EdgePop[] = [
  {
    value: "iad1",
    label: "iad1 · Ashburn, US-East",
    city: "Ashburn",
    zone: "US-East",
    latencyMs: 11,
    keywords: ["ashburn", "virginia", "usa", "us-east", "americas"],
  },
  {
    value: "sfo1",
    label: "sfo1 · San Francisco, US-West",
    city: "San Francisco",
    zone: "US-West",
    latencyMs: 18,
    keywords: ["san francisco", "california", "usa", "us-west", "americas"],
  },
  {
    value: "fra1",
    label: "fra1 · Frankfurt, EU-Central",
    city: "Frankfurt",
    zone: "EU-Central",
    latencyMs: 9,
    keywords: ["frankfurt", "germany", "europe", "eu-central"],
  },
  {
    value: "hnd1",
    label: "hnd1 · Tokyo, AP-Northeast",
    city: "Tokyo",
    zone: "AP-Northeast",
    latencyMs: 24,
    keywords: ["tokyo", "japan", "asia", "ap-northeast"],
  },
  {
    value: "sin1",
    label: "sin1 · Singapore, AP-Southeast",
    city: "Singapore",
    zone: "AP-Southeast",
    latencyMs: 29,
    keywords: ["singapore", "asia", "ap-southeast"],
  },
  {
    value: "syd1",
    label: "syd1 · Sydney, AP-South",
    city: "Sydney",
    zone: "AP-South",
    latencyMs: 34,
    keywords: ["sydney", "australia", "oceania", "ap-south"],
  },
  {
    value: "lhr1",
    label: "lhr1 · London, EU-West",
    city: "London",
    zone: "EU-West",
    latencyMs: 13,
    keywords: ["london", "uk", "united kingdom", "europe", "eu-west"],
  },
  {
    value: "gru1",
    label: "gru1 · São Paulo, SA-East",
    city: "São Paulo",
    zone: "SA-East",
    latencyMs: 41,
    keywords: ["sao paulo", "brazil", "south america", "sa-east"],
  },
]

export type RuntimeTier = "Edge" | "Compute" | "GPU"

export type RuntimeTierSpec = {
  readonly value: RuntimeTier
  readonly label: string
  readonly spec: string
  readonly throughput: string
}

export const RUNTIME_TIERS: readonly RuntimeTierSpec[] = [
  {
    value: "Edge",
    label: "Edge",
    spec: "V8 Isolate · 128 MB",
    throughput: "1.4k rps/node",
  },
  {
    value: "Compute",
    label: "Compute",
    spec: "4 vCPU · 8 GB",
    throughput: "4.8k rps/node",
  },
  {
    value: "GPU",
    label: "GPU",
    spec: "H100 Tensor · 80 GB",
    throughput: "18.2k tok/s",
  },
]

export type ClusterState = {
  readonly region: EdgePopId
  readonly nodes: number
  readonly zeroDowntimeDrain: boolean
  readonly tier: RuntimeTier
  readonly trafficCanary: boolean
}

export const DEFAULT_CLUSTER_STATE: ClusterState = {
  region: "iad1",
  nodes: 6,
  zeroDowntimeDrain: true,
  tier: "Edge",
  trafficCanary: false,
}

export type ControlKey =
  | "region"
  | "nodes"
  | "drain"
  | "tier"
  | "canary"
  | "apply"

export const CONTROL_LABELS: Record<ControlKey, string> = {
  region: "Primary Region",
  nodes: "Autoscaler Nodes",
  drain: "Zero-Downtime Drain",
  tier: "Runtime Tier",
  canary: "Traffic Canary",
  apply: "Apply Cluster Plan",
}

export const LABEL_TO_CONTROL_KEY: Record<string, ControlKey> = {
  "Primary Region": "region",
  "Autoscaler Nodes": "nodes",
  "Zero-Downtime Drain": "drain",
  "Runtime Tier": "tier",
  "Traffic Canary": "canary",
  "Apply Cluster Plan": "apply",
}

export const ACT_DEMO_STEPS: AgentStep[] = [
  { ref: "Primary Region", action: "setValue", args: ["fra1"] },
  { ref: "Runtime Tier", action: "setValue", args: ["GPU"] },
  { ref: "Autoscaler Nodes", action: "setValue", args: [16] },
  { ref: "Traffic Canary", action: "setChecked", args: [true] },
]

export type WiretapToolName = "snapshot" | "query" | "act"

export type WiretapPhase =
  | "idle"
  | "snapshot"
  | "query"
  | "act"
  | "diff"

export type InspectorMode = "packet" | "schema" | "diff"

export type PacketDirection = "idle" | "read" | "write"

export type WiretapPacketEntry = {
  readonly id: string
  readonly seq: number
  readonly tool: WiretapToolName | "diff"
  readonly timestamp: string
  readonly latencyMs: number
  readonly ok: boolean
  readonly summary: string
}

export type CompressionMetrics = {
  readonly snapshotChars: number
  readonly snapshotTokens: number
  readonly rawDomChars: number
  readonly rawDomTokens: number
  readonly multiplier: number
  readonly savingsPct: string
  readonly ratioWidth: number
}

const RAW_DOM_BASELINE_CHARS = 73600

export function getPopByValue(value: string | null | undefined): EdgePop {
  return EDGE_POPS.find((pop) => pop.value === value) ?? EDGE_POPS[0]
}

export function getPopLabel(value: string): string {
  return EDGE_POPS.find((pop) => pop.value === value)?.label ?? value
}

export function getTierSpec(tier: RuntimeTier): RuntimeTierSpec {
  return RUNTIME_TIERS.find((item) => item.value === tier) ?? RUNTIME_TIERS[0]
}

export function computeCompressionMetrics(
  snapshot: readonly AgentComponent[],
  measuredDomChars: number
): CompressionMetrics {
  const snapshotJson = JSON.stringify(snapshot)
  const snapshotChars = Math.max(2, snapshotJson.length)
  const snapshotTokens = Math.max(1, Math.round(snapshotChars / 4))
  const rawDomChars = Math.max(RAW_DOM_BASELINE_CHARS, measuredDomChars)
  const rawDomTokens = Math.max(1, Math.round(rawDomChars / 4))
  const multiplier = Math.max(1, Math.round(rawDomTokens / snapshotTokens))
  const savings = ((rawDomTokens - snapshotTokens) / rawDomTokens) * 100
  const savingsPct = savings.toFixed(1)
  const ratioWidth = Math.max(
    4,
    Math.min(180, Math.round((snapshotTokens / rawDomTokens) * 180))
  )

  return {
    snapshotChars,
    snapshotTokens,
    rawDomChars,
    rawDomTokens,
    multiplier,
    savingsPct,
    ratioWidth,
  }
}

export type SnapshotDiffRow = {
  readonly ref: string
  readonly label: string
  readonly key: "value" | "checked"
  readonly before: unknown
  readonly after: unknown
  readonly changed: boolean
}

export function computeSnapshotDiff(
  before: readonly AgentComponent[],
  after: readonly AgentComponent[]
): SnapshotDiffRow[] {
  const beforeByRef = new Map<string, AgentComponent>()
  for (const item of before) {
    if (!item.offPage && item.component !== "more") {
      beforeByRef.set(item.ref, item)
    }
  }

  const rows: SnapshotDiffRow[] = []
  for (const next of after) {
    if (next.offPage || next.component === "more") continue
    const prev = beforeByRef.get(next.ref)
    const label = next.label ?? next.ref

    if ("value" in next || (prev && "value" in prev)) {
      const prevVal = prev?.value
      const nextVal = next.value
      rows.push({
        ref: next.ref,
        label,
        key: "value",
        before: prevVal,
        after: nextVal,
        changed: JSON.stringify(prevVal) !== JSON.stringify(nextVal),
      })
    } else if ("checked" in next || (prev && "checked" in prev)) {
      const prevVal = prev?.checked
      const nextVal = next.checked
      rows.push({
        ref: next.ref,
        label,
        key: "checked",
        before: prevVal,
        after: nextVal,
        changed: prevVal !== nextVal,
      })
    }
  }
  return rows
}

export type JsonTokenKind =
  | "key"
  | "string"
  | "number"
  | "boolean"
  | "null"
  | "punct"

export type JsonToken = {
  readonly kind: JsonTokenKind
  readonly text: string
}

export type JsonLine = {
  readonly lineNumber: number
  readonly tokens: readonly JsonToken[]
}

const JSON_TOKEN_RE =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|[{}[\],:])/g

export function tokenizeJson(value: unknown): JsonLine[] {
  const formatted = JSON.stringify(value, null, 2) ?? "null"
  const rawLines = formatted.split("\n")

  return rawLines.map((line, index) => {
    const tokens: JsonToken[] = []
    let lastIndex = 0
    JSON_TOKEN_RE.lastIndex = 0

    let match: RegExpExecArray | null = JSON_TOKEN_RE.exec(line)
    while (match !== null) {
      if (match.index > lastIndex) {
        tokens.push({
          kind: "punct",
          text: line.slice(lastIndex, match.index),
        })
      }
      const tokenText = match[0]
      if (tokenText.startsWith('"')) {
        if (match[2]) {
          const colonIdx = tokenText.lastIndexOf(":")
          tokens.push({ kind: "key", text: tokenText.slice(0, colonIdx) })
          tokens.push({ kind: "punct", text: tokenText.slice(colonIdx) })
        } else {
          tokens.push({ kind: "string", text: tokenText })
        }
      } else if (tokenText === "true" || tokenText === "false") {
        tokens.push({ kind: "boolean", text: tokenText })
      } else if (tokenText === "null") {
        tokens.push({ kind: "null", text: tokenText })
      } else if (/^-?\d/.test(tokenText)) {
        tokens.push({ kind: "number", text: tokenText })
      } else {
        tokens.push({ kind: "punct", text: tokenText })
      }
      lastIndex = JSON_TOKEN_RE.lastIndex
      match = JSON_TOKEN_RE.exec(line)
    }

    if (lastIndex < line.length) {
      tokens.push({ kind: "punct", text: line.slice(lastIndex) })
    }

    return {
      lineNumber: index + 1,
      tokens,
    }
  })
}

export function formatToolSchemaBadges(
  inputSchema: Record<string, unknown>
): string[] {
  const properties = inputSchema.properties as
    | Record<string, unknown>
    | undefined
  const required = Array.isArray(inputSchema.required)
    ? (inputSchema.required as string[])
    : []

  if (!properties || Object.keys(properties).length === 0) {
    return ["args: {}", "readOnlyHint"]
  }

  return Object.keys(properties).map((propName) =>
    required.includes(propName) ? `${propName}*` : `${propName}?`
  )
}

export function formatClockNow(): string {
  const now = new Date()
  return now.toTimeString().slice(0, 8)
}

export function formatCompactValue(value: unknown): string {
  if (typeof value === "boolean") return value ? "ON" : "OFF"
  if (typeof value === "string") return value
  if (typeof value === "number") return String(value)
  return JSON.stringify(value)
}
