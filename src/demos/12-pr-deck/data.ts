export type PrRisk = "low" | "medium" | "high"

export type PrDecision = "pending" | "approved" | "changes" | "deferred"

export type DeckLayout = "stack" | "fan"

export type DragIntent = "approve" | "changes" | "defer" | null

export type DiffLine = {
  readonly kind: "ctx" | "add" | "del"
  readonly text: string
}

export type PrItem = {
  readonly id: string
  readonly number: number
  readonly title: string
  readonly branch: string
  readonly author: string
  readonly initials: string
  readonly updatedAgo: string
  readonly additions: number
  readonly deletions: number
  readonly filesChanged: number
  readonly risk: PrRisk
  readonly riskLabel: string
  readonly checksLabel: string
  readonly filePath: string
  readonly summary: string
  readonly diff: readonly DiffLine[]
}

export type PrDeckValue = {
  order: string[]
  decisions: Record<string, PrDecision>
}

export type DecisionOption = {
  readonly value: PrDecision
  readonly label: string
}

export const PR_CARDS: readonly PrItem[] = [
  {
    id: "pr-214",
    number: 214,
    title: "Fix token refresh race",
    branch: "fix/token-refresh-lock",
    author: "mira.k",
    initials: "MK",
    updatedAgo: "6m ago",
    additions: 18,
    deletions: 6,
    filesChanged: 2,
    risk: "low",
    riskLabel: "Low Risk",
    checksLabel: "14/14 checks",
    filePath: "src/auth/refresh-lock.ts",
    summary:
      "Deduplicates concurrent OAuth refresh calls behind one shared in-flight promise.",
    diff: [
      { kind: "ctx", text: "let inflight: Promise<Session> | null = null" },
      { kind: "del", text: "export const refresh = () => fetchToken()" },
      { kind: "add", text: "export const refresh = () =>" },
      { kind: "add", text: "  (inflight ??= fetchToken().finally(() => { inflight = null }))" },
    ],
  },
  {
    id: "pr-215",
    number: 215,
    title: "Add PKCE verifier",
    branch: "feat/oauth-pkce-s256",
    author: "devon.r",
    initials: "DR",
    updatedAgo: "19m ago",
    additions: 42,
    deletions: 8,
    filesChanged: 3,
    risk: "medium",
    riskLabel: "Med Risk",
    checksLabel: "19/19 checks",
    filePath: "src/auth/pkce-s256.ts",
    summary:
      "Enforces S256 code_challenge verification on native and browser OAuth callbacks.",
    diff: [
      { kind: "ctx", text: "const digest = await sha256Base64Url(verifier)" },
      { kind: "del", text: "if (!verifier) return allowLegacyFlow(req)" },
      { kind: "add", text: "if (!timingSafeMatch(digest, session.challenge)) {" },
      { kind: "add", text: "  throw new AuthError('PKCE_MISMATCH', 401)" },
    ],
  },
  {
    id: "pr-216",
    number: 216,
    title: "Migrate webhook signer",
    branch: "sec/webhook-hmac-v2",
    author: "soren.t",
    initials: "ST",
    updatedAgo: "34m ago",
    additions: 94,
    deletions: 61,
    filesChanged: 5,
    risk: "high",
    riskLabel: "High Risk · Security",
    checksLabel: "22/22 · Sec review req",
    filePath: "src/webhooks/hmac-signer.ts",
    summary:
      "Rotates HMAC-SHA256 signing key derivation and drops legacy replay tolerance fallback.",
    diff: [
      { kind: "del", text: "const key = env.WEBHOOK_SECRET_V1" },
      { kind: "add", text: "const key = deriveHmacKey(env.SIGNING_ROOT, header.kid)" },
      { kind: "add", text: "assertWindow(header.ts, 180_000)" },
      { kind: "ctx", text: "return crypto.timingSafeEqual(expected, received)" },
    ],
  },
  {
    id: "pr-217",
    number: 217,
    title: "Cache invalidation guard",
    branch: "fix/cache-etag-guard",
    author: "lin.c",
    initials: "LC",
    updatedAgo: "1h ago",
    additions: 14,
    deletions: 3,
    filesChanged: 2,
    risk: "low",
    riskLabel: "Low Risk",
    checksLabel: "11/11 checks",
    filePath: "src/edge/etag-guard.ts",
    summary:
      "Prevents clearing warm edge entries when upstream returns 304 Not Modified with empty body.",
    diff: [
      { kind: "ctx", text: "if (res.status === 304 && cached) {" },
      { kind: "del", text: "  await edgeCache.delete(cacheKey)" },
      { kind: "add", text: "  return extendTtl(cacheKey, cached, res.headers)" },
      { kind: "ctx", text: "}" },
    ],
  },
  {
    id: "pr-218",
    number: 218,
    title: "Update API changelog",
    branch: "docs/changelog-v2-14",
    author: "claire.w",
    initials: "CW",
    updatedAgo: "2h ago",
    additions: 26,
    deletions: 4,
    filesChanged: 1,
    risk: "low",
    riskLabel: "Low Risk",
    checksLabel: "Docs checks pass",
    filePath: "CHANGELOG.md",
    summary:
      "Documents v2.14 cursor pagination headers and notes deprecation window for offset queries.",
    diff: [
      { kind: "ctx", text: "## 2.14.0 — Cursor Pagination" },
      { kind: "add", text: "- Added `X-Next-Cursor` header on `/v2/events`" },
      { kind: "add", text: "- Deprecated `offset` param (sunset 2027-03-01)" },
      { kind: "del", text: "- Legacy offset notes (superseded)" },
    ],
  },
] as const

export const PR_BY_ID: Record<string, PrItem> = Object.fromEntries(
  PR_CARDS.map((card) => [card.id, card])
)

export const INITIAL_ORDER: readonly string[] = PR_CARDS.map((card) => card.id)

export const DECISION_OPTIONS: DecisionOption[] = [
  { value: "pending", label: "In Stack" },
  { value: "approved", label: "Approved" },
  { value: "changes", label: "Changes" },
  { value: "deferred", label: "Deferred" },
]

export function createInitialDeckValue(): PrDeckValue {
  return {
    order: [...INITIAL_ORDER],
    decisions: Object.fromEntries(
      PR_CARDS.map((card) => [card.id, "pending" as PrDecision])
    ),
  }
}

export function cloneDeckValue(value: PrDeckValue): PrDeckValue {
  return {
    order: [...value.order],
    decisions: { ...value.decisions },
  }
}

export function deckValuesEqual(a: PrDeckValue, b: PrDeckValue): boolean {
  if (a.order.length !== b.order.length) return false
  for (let i = 0; i < a.order.length; i++) {
    if (a.order[i] !== b.order[i]) return false
  }
  const keysA = Object.keys(a.decisions)
  const keysB = Object.keys(b.decisions)
  if (keysA.length !== keysB.length) return false
  for (const key of keysA) {
    if (a.decisions[key] !== b.decisions[key]) return false
  }
  return true
}

export function bringCardToFront(
  current: PrDeckValue,
  prId: string
): PrDeckValue {
  const next = cloneDeckValue(current)
  const filtered = next.order.filter((id) => id !== prId)
  next.order = [prId, ...filtered]
  const currentDecision = next.decisions[prId]
  if (currentDecision === "approved" || currentDecision === "changes") {
    next.decisions[prId] = "pending"
  }
  return next
}

export function applyReviewDecision(
  current: PrDeckValue,
  prId: string,
  decision: PrDecision
): PrDeckValue {
  const next = cloneDeckValue(current)
  next.decisions[prId] = decision

  if (decision === "approved" || decision === "changes") {
    next.order = next.order.filter((id) => id !== prId)
    return next
  }

  if (decision === "deferred") {
    const rest = next.order.filter((id) => id !== prId)
    next.order = [...rest, prId]
    return next
  }

  if (!next.order.includes(prId)) {
    next.order = [prId, ...next.order]
  }
  return next
}

export function cycleDeckOrder(
  current: PrDeckValue,
  delta: 1 | -1
): PrDeckValue {
  if (current.order.length <= 1) return cloneDeckValue(current)
  const next = cloneDeckValue(current)
  if (delta === 1) {
    const [first, ...rest] = next.order
    next.order = [...rest, first]
  } else {
    const last = next.order[next.order.length - 1]
    next.order = [last, ...next.order.slice(0, -1)]
  }
  return next
}
