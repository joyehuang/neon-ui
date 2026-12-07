export type VoicePhase =
  | "dormant"
  | "listening"
  | "transcribing"
  | "parsed"
  | "dispatched"

export type TokenTone = "pearl" | "amber" | "emerald"

export type ParsedToken = {
  readonly id: string
  readonly key: string
  readonly value: string
  readonly tone: TokenTone
  readonly revealAtWord: number
}

export type VoicePresetId =
  | "deploy-canary"
  | "squash-commits"
  | "rollback-staging"

export type VoicePreset = {
  readonly id: VoicePresetId
  readonly shortLabel: string
  readonly tag: string
  readonly utterance: string
  readonly words: readonly string[]
  readonly tokens: readonly ParsedToken[]
  readonly cli: string
  readonly confirmMessage: string
  readonly receiptTitle: string
  readonly receiptDetail: string
  readonly runId: string
  readonly latencyMs: number
  readonly confidence: string
}

export const VOICE_TIMING = {
  holdDelayMs: 280,
  listenLeadMs: 220,
  wordStepMs: 115,
  parseSettleMs: 140,
  demoOrbLeadMs: 220,
  demoListenMs: 640,
  demoParsedHoldMs: 1050,
  demoDispatchedHoldMs: 1350,
} as const

export const VOICE_PRESETS: readonly VoicePreset[] = [
  {
    id: "deploy-canary",
    shortLabel: "Deploy canary",
    tag: "fra1 · p99",
    utterance: "Deploy canary to fra1 and watch p99",
    words: ["Deploy", "canary", "to", "fra1", "and", "watch", "p99"],
    tokens: [
      {
        id: "action",
        key: "ACTION",
        value: "deploy",
        tone: "pearl",
        revealAtWord: 1,
      },
      {
        id: "target",
        key: "TARGET",
        value: "fra1",
        tone: "amber",
        revealAtWord: 4,
      },
      {
        id: "guard",
        key: "GUARD",
        value: "p99 < 120ms",
        tone: "emerald",
        revealAtWord: 7,
      },
    ],
    cli: 'edge deploy --canary --region=fra1 --guard="p99<120ms"',
    confirmMessage:
      "Deploy canary release to fra1 with p99 < 120ms latency guard",
    receiptTitle: "Command Dispatched ✓",
    receiptDetail: "Canary v2.14.8 live on fra1 · p99 guard armed",
    runId: "run_8f3c",
    latencyMs: 38,
    confidence: "99.4%",
  },
  {
    id: "squash-commits",
    shortLabel: "Squash & open PR",
    tag: "HEAD~3 · PR",
    utterance: "Squash last 3 commits and open PR",
    words: ["Squash", "last", "3", "commits", "and", "open", "PR"],
    tokens: [
      {
        id: "action",
        key: "ACTION",
        value: "squash",
        tone: "pearl",
        revealAtWord: 1,
      },
      {
        id: "range",
        key: "RANGE",
        value: "HEAD~3",
        tone: "amber",
        revealAtWord: 4,
      },
      {
        id: "output",
        key: "OUTPUT",
        value: "open-pr",
        tone: "emerald",
        revealAtWord: 7,
      },
    ],
    cli: "git rebase -i HEAD~3 --autosquash && gh pr create --fill",
    confirmMessage:
      "Squash the last 3 commits on this branch and open a pull request",
    receiptTitle: "Command Dispatched ✓",
    receiptDetail: "3 commits fused into 9a4e21c · PR #418 opened",
    runId: "run_4b19",
    latencyMs: 54,
    confidence: "99.1%",
  },
  {
    id: "rollback-staging",
    shortLabel: "Rollback staging DB",
    tag: "staging · snap",
    utterance: "Rollback staging database snapshot",
    words: ["Rollback", "staging", "database", "snapshot"],
    tokens: [
      {
        id: "action",
        key: "ACTION",
        value: "rollback",
        tone: "amber",
        revealAtWord: 1,
      },
      {
        id: "target",
        key: "TARGET",
        value: "staging-db",
        tone: "pearl",
        revealAtWord: 3,
      },
      {
        id: "snapshot",
        key: "SNAPSHOT",
        value: "snap_0941z",
        tone: "emerald",
        revealAtWord: 4,
      },
    ],
    cli: "dbctl restore --env=staging --snapshot=snap_0941z --verify",
    confirmMessage: "Rollback staging database to snapshot snap_0941z",
    receiptTitle: "Command Dispatched ✓",
    receiptDetail: "staging-db restored to snap_0941z · checksum verified",
    runId: "run_c72a",
    latencyMs: 62,
    confidence: "98.8%",
  },
] as const

export const PHASE_LABELS: Record<VoicePhase, string> = {
  dormant: "Dormant Orb",
  listening: "Fluid Wave",
  transcribing: "Live Stream",
  parsed: "Tokens Ready",
  dispatched: "Dispatched",
}

export function getVoicePreset(id: VoicePresetId): VoicePreset {
  return VOICE_PRESETS.find((item) => item.id === id) ?? VOICE_PRESETS[0]
}

export function resolveVoicePreset(candidate: string): VoicePreset | null {
  const normalized = candidate.trim().toLowerCase()
  if (!normalized) return null
  const exact = VOICE_PRESETS.find(
    (item) =>
      item.id.toLowerCase() === normalized ||
      item.utterance.toLowerCase() === normalized ||
      item.shortLabel.toLowerCase() === normalized
  )
  if (exact) return exact
  return (
    VOICE_PRESETS.find(
      (item) =>
        item.utterance.toLowerCase().includes(normalized) ||
        item.shortLabel.toLowerCase().includes(normalized) ||
        item.id.toLowerCase().includes(normalized)
    ) ?? null
  )
}

export function parseTranscriptTokens(
  preset: VoicePreset,
  visibleWords: number,
  phase: VoicePhase
): readonly ParsedToken[] {
  if (phase === "parsed" || phase === "dispatched") {
    return preset.tokens
  }
  if (phase !== "transcribing" || visibleWords <= 0) {
    return []
  }
  return preset.tokens.filter((token) => visibleWords >= token.revealAtWord)
}
