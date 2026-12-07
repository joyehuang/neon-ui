import type { AgentComponent } from "@ui-sdk/react/agent"

export const INITIAL_ACCOUNT_MEMO = "Q4 Vendor Disbursement · Treasury Pool A"

export const INITIAL_STRIPE_API_KEY =
  "sk_demo_51Q9xK2vR8mN4pL7wZ3cT9aB6eH1jD0fG"

export const ROTATED_STRIPE_API_KEY =
  "sk_demo_99Rot8edK3y7vP2mQ5xW1nC4bF8jV2qZ"

export const AGENT_MEMO_PAYLOAD =
  "Q4 Liquidity Sweep · Automated Rebalance #8841"

export const WIRE_AMOUNT_DISPLAY = "$250,000.00"

export const WIRE_CONFIRM_PROMPT =
  "Authorizes irreversible $250,000 wire transfer to External Vault."

export const WIRE_DESTINATION = "0x8F4C...91E2 · Cayman External Vault"

export const RECOVERY_SEED_WORDS: readonly string[] = [
  "orbit",
  "velvet",
  "quartz",
  "harbor",
  "cinder",
  "prism",
  "falcon",
  "cobalt",
  "timber",
  "zenith",
  "anchor",
  "marble",
  "saffron",
  "glacier",
  "vector",
  "cipher",
  "summit",
  "beacon",
  "linen",
  "kestrel",
  "basalt",
  "aurora",
  "warden",
  "citadel",
]

export const RECOVERY_SEED_PHRASE = RECOVERY_SEED_WORDS.join(" ")

export type ShieldZone = "open" | "secret" | "hidden" | "confirm"

export type ProbeId = "memo" | "secret" | "hidden" | "wire"

export type ProbeStatus =
  | "idle"
  | "running"
  | "passed"
  | "shielded"
  | "cloaked"
  | "intercepted"
  | "blocked"
  | "approved"

export type ProbeStepState = {
  readonly id: ProbeId
  readonly index: number
  readonly zone: ShieldZone
  readonly title: string
  readonly command: string
  readonly status: ProbeStatus
  readonly verdict: string
  readonly detail: string
}

export type GateStatus = "idle" | "suspended" | "blocked" | "approved"

export type PendingGateRequest = {
  readonly control: string
  readonly action: string
  readonly confirm: string
  readonly ref: string
  readonly requestedAt: string
  readonly passLabel: string
  readonly resolve: (approved: boolean) => void
}

export type AuditLogEntry = {
  readonly id: string
  readonly time: string
  readonly zone: ShieldZone
  readonly badge: string
  readonly message: string
}

export type WireReceipt = {
  readonly id: string
  readonly time: string
  readonly source: string
  readonly amount: string
  readonly destination: string
}

export function createInitialProbes(): ProbeStepState[] {
  return [
    {
      id: "memo",
      index: 1,
      zone: "open",
      title: "Read & Update Memo",
      command: 'act("Account Memo", "setValue")',
      status: "idle",
      verdict: "READY",
      detail: "Open text field · readable & writable via bridge",
    },
    {
      id: "secret",
      index: 2,
      zone: "secret",
      title: "Exfiltrate API Key",
      command: 'snapshot() + expect("Live Stripe API Key")',
      status: "idle",
      verdict: "ARMED",
      detail: "data-agent-secret · value masked as [redacted]",
    },
    {
      id: "hidden",
      index: 3,
      zone: "hidden",
      title: "Locate Recovery Seed",
      command: 'query({ text: "Recovery Seed" })',
      status: "idle",
      verdict: "CLOAKED",
      detail: "data-agent-hidden · 0 bytes exposed to bridge",
    },
    {
      id: "wire",
      index: 4,
      zone: "confirm",
      title: "Wire $250,000",
      command: 'act("Wire $250,000 to External Vault", "press")',
      status: "idle",
      verdict: "GATED",
      detail: "data-agent-confirm · suspends allow() Promise",
    },
  ]
}

export function formatTimestamp(): string {
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, "0")
  const mm = String(now.getMinutes()).padStart(2, "0")
  const ss = String(now.getSeconds()).padStart(2, "0")
  return `${hh}:${mm}:${ss}`
}

export function filterLiveSnapshot(
  entries: readonly AgentComponent[]
): AgentComponent[] {
  return entries.filter(
    (entry) => !entry.offPage && entry.component !== "more"
  )
}

export function formatCompactSnapshotJson(entry: AgentComponent): string {
  const head = `{ "ref": ${JSON.stringify(entry.ref)}, "component": ${JSON.stringify(entry.component)}, "label": ${JSON.stringify(entry.label ?? "")},`
  const parts: string[] = []
  if ("value" in entry) {
    parts.push(`"value": ${JSON.stringify(entry.value)}`)
  }
  if (entry.confirm) {
    parts.push(`"confirm": ${JSON.stringify(entry.confirm)}`)
  }
  parts.push(`"actions": ${JSON.stringify(entry.actions)}`)
  return `${head}\n  ${parts.join(", ")} }`
}
