export type IslandState =
  | "idle"
  | "compact"
  | "split"
  | "expanded"
  | "danger"
  | "receipt"

export type FocusView = "diff" | "ci"

export type IslandStateItem = {
  readonly value: IslandState
  readonly label: string
  readonly shortLabel: string
  readonly hint: string
}

export type DiffFileItem = {
  readonly id: string
  readonly path: string
  readonly added: number
  readonly removed: number
  readonly status: "patched" | "streaming" | "queued" | "verified"
  readonly summary: string
  readonly hunk: readonly {
    readonly kind: "add" | "del" | "ctx"
    readonly text: string
  }[]
}

export type CiCheckItem = {
  readonly id: string
  readonly name: string
  readonly status: "warn" | "pass"
  readonly detail: string
  readonly duration: string
}

export type ConsoleKeyItem = {
  readonly code: string
  readonly label: string
  readonly ariaLabel?: string
  readonly sublabel: string
  readonly action: "coding" | "split" | "expanded" | "danger" | "penetrate"
  readonly tone: "neutral" | "amber" | "orange"
}

export const ISLAND_STATES: readonly IslandStateItem[] = [
  {
    value: "idle",
    label: "Idle",
    shortLabel: "IDLE",
    hint: "Hardware standby · Tap notch or press 01 to stream",
  },
  {
    value: "compact",
    label: "Agent Coding",
    shortLabel: "LIVE",
    hint: "Pull down (↓ 36px) or tap island to inspect live diff",
  },
  {
    value: "split",
    label: "Parallel CI Split",
    shortLabel: "SPLIT",
    hint: "Swipe CI pill (→ 60px) to dismiss · Tap pill to inspect checks",
  },
  {
    value: "expanded",
    label: "Expanded Live Diff",
    shortLabel: "DIFF",
    hint: "Pull up (↑ 36px), tap outside, or press Esc to collapse",
  },
  {
    value: "danger",
    label: "Force-Push Gate",
    shortLabel: "GATE",
    hint: "Hold orange ring 0.8s (pointer or Space/Enter) · Esc cancels",
  },
  {
    value: "receipt",
    label: "Execution Receipt",
    shortLabel: "DONE",
    hint: "Push recorded · Pull up or press Esc to return to live stream",
  },
] as const

export const DIFF_FILES: readonly DiffFileItem[] = [
  {
    id: "token-ring",
    path: "src/auth/token-ring.ts",
    added: 48,
    removed: 12,
    status: "patched",
    summary: "Constant-time ephemeral refresh key rotation",
    hunk: [
      { kind: "ctx", text: "  const expected = hmacSha256(ring.activeKey, payload)" },
      { kind: "del", text: "- if (signature !== expected) return null" },
      { kind: "add", text: "+ if (!timingSafeEqual(signature, expected)) return null" },
      { kind: "add", text: "+ return ring.promoteNextEpoch(session.id)" },
    ],
  },
  {
    id: "rate-limiter",
    path: "src/edge/rate-limiter.ts",
    added: 31,
    removed: 6,
    status: "streaming",
    summary: "Sliding-window burst guard per tenant shard",
    hunk: [
      { kind: "ctx", text: "  const windowMs = Math.max(1000, policy.windowMs)" },
      { kind: "del", text: "- const hits = bucket.count + 1" },
      { kind: "add", text: "+ const hits = bucket.decay(now, windowMs) + weight" },
      { kind: "add", text: "+ return { allowed: hits <= policy.burst, remaining: Math.max(0, policy.burst - hits) }" },
    ],
  },
  {
    id: "session-store",
    path: "src/db/session-store.ts",
    added: 19,
    removed: 4,
    status: "queued",
    summary: "Atomic CAS write for concurrent session claims",
    hunk: [
      { kind: "ctx", text: "  const nextRev = record.revision + 1" },
      { kind: "del", text: "- await db.put(record.id, { ...record, revision: nextRev })" },
      { kind: "add", text: "+ await db.compareAndSwap(record.id, record.revision, { ...record, revision: nextRev })" },
    ],
  },
  {
    id: "token-tests",
    path: "src/auth/token-ring.test.ts",
    added: 64,
    removed: 0,
    status: "verified",
    summary: "Replay protection and concurrent rotation tests",
    hunk: [
      { kind: "add", text: "+ test('rejects replayed refresh token after epoch swap', async () => {" },
      { kind: "add", text: "+   expect(await ring.verify(staleToken)).toBeNull()" },
      { kind: "add", text: "+ })" },
    ],
  },
] as const

export const CI_PIPELINE = {
  name: "ci / auth-matrix · #4821",
  warningCount: 2,
  branch: "feat/zero-downtime-ring",
  checks: [
    {
      id: "edge-smoke",
      name: "edge-smoke / us-east",
      status: "warn",
      detail: "p99 latency 418ms (budget 350ms)",
      duration: "1m 12s",
    },
    {
      id: "migration-lock",
      name: "migration-lock / pg16",
      status: "warn",
      detail: "retry #2 passed after advisory lock",
      duration: "48s",
    },
    {
      id: "unit-suite",
      name: "unit-suite / vitest",
      status: "pass",
      detail: "184 / 184 assertions green",
      duration: "19s",
    },
  ] satisfies readonly CiCheckItem[],
} as const

export const FORCE_PUSH_GATE = {
  command: "git push --force-with-lease origin main",
  branch: "origin/main",
  rewrittenCommits: 3,
  targetSha: "8f2a9c1",
  holdMs: 800,
  confirmPrompt:
    "Force-push origin/main and overwrite 3 remote commits with sha 8f2a9c1?",
} as const

export const CONSOLE_KEYS: readonly ConsoleKeyItem[] = [
  {
    code: "01",
    label: "Agent Coding",
    sublabel: "Idle → Compact",
    action: "coding",
    tone: "neutral",
  },
  {
    code: "02",
    label: "Parallel CI Alert",
    sublabel: "Dual-Pill Split",
    action: "split",
    tone: "amber",
  },
  {
    code: "03",
    label: "Expand Live Diff",
    sublabel: "Interactive Card",
    action: "expanded",
    tone: "neutral",
  },
  {
    code: "04",
    label: "Force-Push Gate",
    sublabel: "Hold 0.8s Radial",
    action: "danger",
    tone: "orange",
  },
  {
    code: "05",
    label: "Agent Penetrate",
    ariaLabel: "Agent: Penetrate Collapsed Island",
    sublabel: "1 act() · reveals",
    action: "penetrate",
    tone: "orange",
  },
] as const
