export type PrId = "pr-401" | "pr-402" | "pr-403" | "pr-404" | "pr-405"

export type DiffLineKind = "hunk" | "context" | "add" | "del"

export type DiffLine = {
  readonly id: string
  readonly kind: DiffLineKind
  readonly oldLine?: number
  readonly newLine?: number
  readonly code: string
}

export type ConflictTemplate = {
  readonly lineHeader: string
  readonly symbol: string
  readonly missingSummary: string
  readonly invertedSummary: string
  readonly currentLines: readonly string[]
  readonly incomingLines: readonly string[]
  readonly resolvedLines: readonly string[]
  readonly resolvedSummary: string
}

export type PrLayer = {
  readonly id: PrId
  readonly number: number
  readonly tag: string
  readonly slug: string
  readonly shortSlug: string
  readonly title: string
  readonly filePath: string
  readonly language: string
  readonly additions: number
  readonly deletions: number
  readonly addPct: number
  readonly requires: readonly PrId[]
  readonly commitSha: string
  readonly author: string
  readonly diffLines: readonly DiffLine[]
  readonly conflict: ConflictTemplate
}

export type PrConflictInfo = {
  readonly prId: PrId
  readonly kind: "missing-upstream" | "inverted-dependent"
  readonly relatedPrId: PrId
  readonly lineHeader: string
  readonly symbol: string
  readonly summary: string
  readonly currentBranch: string
  readonly incomingBranch: string
  readonly currentLines: readonly string[]
  readonly incomingLines: readonly string[]
  readonly resolvedLines: readonly string[]
  readonly resolvedSummary: string
}

export type StackEvaluation = {
  readonly isClean: boolean
  readonly conflictCount: number
  readonly conflictsById: Partial<Record<PrId, PrConflictInfo>>
  readonly conflictedIds: readonly PrId[]
  readonly baseById: Record<PrId, string>
}

export const CANONICAL_STACK_ORDER: readonly PrId[] = [
  "pr-401",
  "pr-402",
  "pr-403",
  "pr-404",
  "pr-405",
]

export const DEFAULT_ACTIVE_PR: PrId = "pr-402"

export const PR_LAYERS: readonly PrLayer[] = [
  {
    id: "pr-401",
    number: 401,
    tag: "#401",
    slug: "feat/token-schema",
    shortSlug: "token-schema",
    title: "Define sliding-window token bucket schema and key serializer",
    filePath: "src/edge/token-schema.ts",
    language: "TypeScript",
    additions: 26,
    deletions: 4,
    addPct: 87,
    requires: [],
    commitSha: "9f3c1b2",
    author: "maya.lin",
    diffLines: [
      {
        id: "401-h1",
        kind: "hunk",
        code: "@@ -1,9 +1,31 @@ export interface TokenBucketConfig",
      },
      {
        id: "401-1",
        kind: "context",
        oldLine: 1,
        newLine: 1,
        code: "export type EdgeTier = \"free\" | \"pro\" | \"enterprise\"",
      },
      {
        id: "401-2",
        kind: "del",
        oldLine: 2,
        code: "export type RateLimitKey = string",
      },
      {
        id: "401-3",
        kind: "add",
        newLine: 2,
        code: "export type RateLimitKey = `rl:${EdgeTier}:${string}:${number}`",
      },
      {
        id: "401-4",
        kind: "add",
        newLine: 3,
        code: "",
      },
      {
        id: "401-5",
        kind: "add",
        newLine: 4,
        code: "export interface TokenBucketConfig {",
      },
      {
        id: "401-6",
        kind: "add",
        newLine: 5,
        code: "  readonly windowMs: number",
      },
      {
        id: "401-7",
        kind: "add",
        newLine: 6,
        code: "  readonly maxRequests: number",
      },
      {
        id: "401-8",
        kind: "add",
        newLine: 7,
        code: "  readonly burstAllowance: number",
      },
      {
        id: "401-9",
        kind: "add",
        newLine: 8,
        code: "}",
      },
      {
        id: "401-10",
        kind: "add",
        newLine: 9,
        code: "",
      },
      {
        id: "401-11",
        kind: "add",
        newLine: 10,
        code: "export interface QuotaDecision {",
      },
      {
        id: "401-12",
        kind: "add",
        newLine: 11,
        code: "  readonly allowed: boolean",
      },
      {
        id: "401-13",
        kind: "add",
        newLine: 12,
        code: "  readonly remaining: number",
      },
      {
        id: "401-14",
        kind: "add",
        newLine: 13,
        code: "  readonly retryAfterMs: number",
      },
      {
        id: "401-15",
        kind: "add",
        newLine: 14,
        code: "  readonly resetEpochMs: number",
      },
      {
        id: "401-16",
        kind: "add",
        newLine: 15,
        code: "}",
      },
      {
        id: "401-17",
        kind: "context",
        oldLine: 4,
        newLine: 16,
        code: "",
      },
      {
        id: "401-18",
        kind: "del",
        oldLine: 5,
        code: "export function serializeBucketKey(tenantId: string): string {",
      },
      {
        id: "401-19",
        kind: "del",
        oldLine: 6,
        code: "  return `bucket:${tenantId}`",
      },
      {
        id: "401-20",
        kind: "add",
        newLine: 17,
        code: "export function serializeBucketKey(",
      },
      {
        id: "401-21",
        kind: "add",
        newLine: 18,
        code: "  tier: EdgeTier,",
      },
      {
        id: "401-22",
        kind: "add",
        newLine: 19,
        code: "  tenantId: string,",
      },
      {
        id: "401-23",
        kind: "add",
        newLine: 20,
        code: "  slotEpoch: number",
      },
      {
        id: "401-24",
        kind: "add",
        newLine: 21,
        code: "): RateLimitKey {",
      },
      {
        id: "401-25",
        kind: "add",
        newLine: 22,
        code: "  return `rl:${tier}:${tenantId.trim().toLowerCase()}:${slotEpoch}`",
      },
      {
        id: "401-26",
        kind: "context",
        oldLine: 7,
        newLine: 23,
        code: "}",
      },
    ],
    conflict: {
      lineHeader: "@@ -1,8 +1,14 @@ src/edge/token-schema.ts (base inversion)",
      symbol: "TokenBucketConfig",
      missingSummary: "Base commit diverged from main for TokenBucketConfig",
      invertedSummary:
        "Downstream layer sits beneath #401 and references TokenBucketConfig before schema exists",
      currentLines: [
        "export type RateLimitKey = string",
        "// TokenBucketConfig missing in rebased parent tree",
      ],
      incomingLines: [
        "export type RateLimitKey = `rl:${EdgeTier}:${string}:${number}`",
        "export interface TokenBucketConfig { windowMs: number; maxRequests: number }",
      ],
      resolvedLines: [
        "export type RateLimitKey = `rl:${EdgeTier}:${string}:${number}`",
        "export interface TokenBucketConfig { readonly windowMs: number; readonly maxRequests: number; readonly burstAllowance: number }",
      ],
      resolvedSummary:
        "Restored #401 feat/token-schema as Stack 1/5 base on main and reconciled TokenBucketConfig",
    },
  },
  {
    id: "pr-402",
    number: 402,
    tag: "#402",
    slug: "feat/rate-limiter",
    shortSlug: "rate-limiter",
    title: "Implement weighted sliding-window limiter with atomic window rollover",
    filePath: "src/edge/rate-limiter.ts",
    language: "TypeScript",
    additions: 38,
    deletions: 9,
    addPct: 81,
    requires: ["pr-401"],
    commitSha: "4e81d0a",
    author: "maya.lin",
    diffLines: [
      {
        id: "402-h1",
        kind: "hunk",
        code: "@@ -1,14 +1,43 @@ export class SlidingWindowLimiter",
      },
      {
        id: "402-1",
        kind: "add",
        newLine: 1,
        code: "import {",
      },
      {
        id: "402-2",
        kind: "add",
        newLine: 2,
        code: "  serializeBucketKey,",
      },
      {
        id: "402-3",
        kind: "add",
        newLine: 3,
        code: "  type EdgeTier,",
      },
      {
        id: "402-4",
        kind: "add",
        newLine: 4,
        code: "  type QuotaDecision,",
      },
      {
        id: "402-5",
        kind: "add",
        newLine: 5,
        code: "  type TokenBucketConfig,",
      },
      {
        id: "402-6",
        kind: "add",
        newLine: 6,
        code: "} from \"./token-schema\"",
      },
      {
        id: "402-7",
        kind: "context",
        oldLine: 1,
        newLine: 7,
        code: "",
      },
      {
        id: "402-8",
        kind: "del",
        oldLine: 2,
        code: "export function allowRequest(hits: number, limit: number): boolean {",
      },
      {
        id: "402-9",
        kind: "del",
        oldLine: 3,
        code: "  return hits < limit",
      },
      {
        id: "402-10",
        kind: "del",
        oldLine: 4,
        code: "}",
      },
      {
        id: "402-11",
        kind: "add",
        newLine: 8,
        code: "export class SlidingWindowLimiter {",
      },
      {
        id: "402-12",
        kind: "add",
        newLine: 9,
        code: "  private readonly buckets = new Map<string, number>()",
      },
      {
        id: "402-13",
        kind: "add",
        newLine: 10,
        code: "  constructor(private readonly config: TokenBucketConfig) {}",
      },
      {
        id: "402-14",
        kind: "add",
        newLine: 11,
        code: "",
      },
      {
        id: "402-15",
        kind: "add",
        newLine: 12,
        code: "  evaluateBucket(tier: EdgeTier, tenantId: string, nowMs: number): QuotaDecision {",
      },
      {
        id: "402-16",
        kind: "add",
        newLine: 13,
        code: "    const slot = Math.floor(nowMs / this.config.windowMs)",
      },
      {
        id: "402-17",
        kind: "add",
        newLine: 14,
        code: "    const elapsedRatio = (nowMs % this.config.windowMs) / this.config.windowMs",
      },
      {
        id: "402-18",
        kind: "add",
        newLine: 15,
        code: "    const currKey = serializeBucketKey(tier, tenantId, slot)",
      },
      {
        id: "402-19",
        kind: "add",
        newLine: 16,
        code: "    const prevKey = serializeBucketKey(tier, tenantId, slot - 1)",
      },
      {
        id: "402-20",
        kind: "add",
        newLine: 17,
        code: "    const prevHits = this.buckets.get(prevKey) ?? 0",
      },
      {
        id: "402-21",
        kind: "add",
        newLine: 18,
        code: "    const currHits = this.buckets.get(currKey) ?? 0",
      },
      {
        id: "402-22",
        kind: "add",
        newLine: 19,
        code: "    const weighted = prevHits * (1 - elapsedRatio) + currHits",
      },
      {
        id: "402-23",
        kind: "add",
        newLine: 20,
        code: "    const ceiling = this.config.maxRequests + this.config.burstAllowance",
      },
      {
        id: "402-24",
        kind: "add",
        newLine: 21,
        code: "    const allowed = weighted < ceiling",
      },
      {
        id: "402-25",
        kind: "add",
        newLine: 22,
        code: "    if (allowed) this.buckets.set(currKey, currHits + 1)",
      },
      {
        id: "402-26",
        kind: "add",
        newLine: 23,
        code: "    const resetEpochMs = (slot + 1) * this.config.windowMs",
      },
      {
        id: "402-27",
        kind: "add",
        newLine: 24,
        code: "    return {",
      },
      {
        id: "402-28",
        kind: "add",
        newLine: 25,
        code: "      allowed,",
      },
      {
        id: "402-29",
        kind: "add",
        newLine: 26,
        code: "      remaining: Math.max(0, Math.floor(ceiling - weighted - (allowed ? 1 : 0))),",
      },
      {
        id: "402-30",
        kind: "add",
        newLine: 27,
        code: "      retryAfterMs: allowed ? 0 : Math.max(100, resetEpochMs - nowMs),",
      },
      {
        id: "402-31",
        kind: "add",
        newLine: 28,
        code: "      resetEpochMs,",
      },
      {
        id: "402-32",
        kind: "add",
        newLine: 29,
        code: "    }",
      },
      {
        id: "402-33",
        kind: "add",
        newLine: 30,
        code: "  }",
      },
      {
        id: "402-34",
        kind: "context",
        oldLine: 14,
        newLine: 31,
        code: "}",
      },
    ],
    conflict: {
      lineHeader: "@@ -1,10 +1,16 @@ src/edge/rate-limiter.ts (stack rebase conflict)",
      symbol: "SlidingWindowLimiter",
      missingSummary:
        "Symbol 'TokenBucketConfig' & 'serializeBucketKey' unavailable — #402 depends on #401",
      invertedSummary:
        "Export clash on 'SlidingWindowLimiter' — #403 was rebased beneath #402",
      currentLines: [
        "import { serializeBucketKey, type TokenBucketConfig } from \"./token-schema\"",
        "// ERROR TS2307: base layer missing required exports",
      ],
      incomingLines: [
        "export class SlidingWindowLimiter {",
        "  evaluateBucket(tier: EdgeTier, tenantId: string, nowMs: number): QuotaDecision",
      ],
      resolvedLines: [
        "import { serializeBucketKey, type EdgeTier, type QuotaDecision, type TokenBucketConfig } from \"./token-schema\"",
        "export class SlidingWindowLimiter { /* cleanly stacked on #401 -> #402 -> #403 */ }",
      ],
      resolvedSummary:
        "Rebased #402 feat/rate-limiter directly onto #401 feat/token-schema and patched exports",
    },
  },
  {
    id: "pr-403",
    number: 403,
    tag: "#403",
    slug: "feat/edge-middleware",
    shortSlug: "middleware",
    title: "Enforce sliding-window quota and Retry-After headers in Edge middleware",
    filePath: "src/edge/middleware.ts",
    language: "TypeScript",
    additions: 31,
    deletions: 7,
    addPct: 82,
    requires: ["pr-402"],
    commitSha: "c72a91e",
    author: "devon.park",
    diffLines: [
      {
        id: "403-h1",
        kind: "hunk",
        code: "@@ -1,11 +1,35 @@ export function createEdgeRateLimitMiddleware",
      },
      {
        id: "403-1",
        kind: "add",
        newLine: 1,
        code: "import { SlidingWindowLimiter } from \"./rate-limiter\"",
      },
      {
        id: "403-2",
        kind: "add",
        newLine: 2,
        code: "import type { EdgeTier, QuotaDecision } from \"./token-schema\"",
      },
      {
        id: "403-3",
        kind: "context",
        oldLine: 1,
        newLine: 3,
        code: "",
      },
      {
        id: "403-4",
        kind: "add",
        newLine: 4,
        code: "export interface EdgeRateLimitHooks {",
      },
      {
        id: "403-5",
        kind: "add",
        newLine: 5,
        code: "  readonly onDecision?: (tenantId: string, decision: QuotaDecision, latencyMs: number) => void",
      },
      {
        id: "403-6",
        kind: "add",
        newLine: 6,
        code: "}",
      },
      {
        id: "403-7",
        kind: "context",
        oldLine: 3,
        newLine: 7,
        code: "",
      },
      {
        id: "403-8",
        kind: "del",
        oldLine: 4,
        code: "export async function edgeMiddleware(req: Request): Promise<Response | null> {",
      },
      {
        id: "403-9",
        kind: "del",
        oldLine: 5,
        code: "  return null",
      },
      {
        id: "403-10",
        kind: "add",
        newLine: 8,
        code: "export function createEdgeRateLimitMiddleware(",
      },
      {
        id: "403-11",
        kind: "add",
        newLine: 9,
        code: "  limiter: SlidingWindowLimiter,",
      },
      {
        id: "403-12",
        kind: "add",
        newLine: 10,
        code: "  hooks: EdgeRateLimitHooks = {}",
      },
      {
        id: "403-13",
        kind: "add",
        newLine: 11,
        code: ") {",
      },
      {
        id: "403-14",
        kind: "add",
        newLine: 12,
        code: "  return async (req: Request, tier: EdgeTier): Promise<Response | null> => {",
      },
      {
        id: "403-15",
        kind: "add",
        newLine: 13,
        code: "    const startedAt = performance.now()",
      },
      {
        id: "403-16",
        kind: "add",
        newLine: 14,
        code: "    const tenantId = req.headers.get(\"x-tenant-id\") ?? \"anon\"",
      },
      {
        id: "403-17",
        kind: "add",
        newLine: 15,
        code: "    const decision = limiter.evaluateBucket(tier, tenantId, Date.now())",
      },
      {
        id: "403-18",
        kind: "add",
        newLine: 16,
        code: "    hooks.onDecision?.(tenantId, decision, performance.now() - startedAt)",
      },
      {
        id: "403-19",
        kind: "add",
        newLine: 17,
        code: "    if (decision.allowed) return null",
      },
      {
        id: "403-20",
        kind: "add",
        newLine: 18,
        code: "    return Response.json(",
      },
      {
        id: "403-21",
        kind: "add",
        newLine: 19,
        code: "      { error: \"rate_limited\", retryAfterMs: decision.retryAfterMs },",
      },
      {
        id: "403-22",
        kind: "add",
        newLine: 20,
        code: "      {",
      },
      {
        id: "403-23",
        kind: "add",
        newLine: 21,
        code: "        status: 429,",
      },
      {
        id: "403-24",
        kind: "add",
        newLine: 22,
        code: "        headers: { \"Retry-After\": String(Math.ceil(decision.retryAfterMs / 1000)) },",
      },
      {
        id: "403-25",
        kind: "add",
        newLine: 23,
        code: "      }",
      },
      {
        id: "403-26",
        kind: "add",
        newLine: 24,
        code: "    )",
      },
      {
        id: "403-27",
        kind: "add",
        newLine: 25,
        code: "  }",
      },
      {
        id: "403-28",
        kind: "context",
        oldLine: 6,
        newLine: 26,
        code: "}",
      },
    ],
    conflict: {
      lineHeader: "@@ -1,9 +1,15 @@ src/edge/middleware.ts (dependency order conflict)",
      symbol: "SlidingWindowLimiter",
      missingSummary:
        "Symbol 'SlidingWindowLimiter' not exported yet — #403 middleware depends on #402 rate-limiter",
      invertedSummary:
        "Telemetry hook mismatch — #404 sits beneath #403 before EdgeRateLimitHooks is defined",
      currentLines: [
        "import { allowRequest } from \"./rate-limiter\" // legacy signature from base",
        "export async function edgeMiddleware(req: Request): Promise<Response | null>",
      ],
      incomingLines: [
        "import { SlidingWindowLimiter } from \"./rate-limiter\"",
        "export function createEdgeRateLimitMiddleware(limiter: SlidingWindowLimiter, hooks: EdgeRateLimitHooks)",
      ],
      resolvedLines: [
        "import { SlidingWindowLimiter } from \"./rate-limiter\"",
        "export function createEdgeRateLimitMiddleware(limiter: SlidingWindowLimiter, hooks: EdgeRateLimitHooks = {})",
      ],
      resolvedSummary:
        "Reordered #403 feat/edge-middleware after #402 feat/rate-limiter and resolved SlidingWindowLimiter import",
    },
  },
  {
    id: "pr-404",
    number: 404,
    tag: "#404",
    slug: "feat/quota-telemetry",
    shortSlug: "telemetry",
    title: "Stream quota decision spans and p99 throttling telemetry sink",
    filePath: "src/edge/telemetry.ts",
    language: "TypeScript",
    additions: 24,
    deletions: 5,
    addPct: 83,
    requires: ["pr-403"],
    commitSha: "b18d64f",
    author: "devon.park",
    diffLines: [
      {
        id: "404-h1",
        kind: "hunk",
        code: "@@ -1,8 +1,27 @@ export class QuotaTelemetrySink",
      },
      {
        id: "404-1",
        kind: "add",
        newLine: 1,
        code: "import type { EdgeRateLimitHooks } from \"./middleware\"",
      },
      {
        id: "404-2",
        kind: "add",
        newLine: 2,
        code: "import type { QuotaDecision } from \"./token-schema\"",
      },
      {
        id: "404-3",
        kind: "context",
        oldLine: 1,
        newLine: 3,
        code: "",
      },
      {
        id: "404-4",
        kind: "del",
        oldLine: 2,
        code: "export const throttledCounter = { total: 0 }",
      },
      {
        id: "404-5",
        kind: "add",
        newLine: 4,
        code: "export interface TelemetryBudgetSnapshot {",
      },
      {
        id: "404-6",
        kind: "add",
        newLine: 5,
        code: "  readonly throttleRate: number",
      },
      {
        id: "404-7",
        kind: "add",
        newLine: 6,
        code: "  readonly p99EvalMs: number",
      },
      {
        id: "404-8",
        kind: "add",
        newLine: 7,
        code: "}",
      },
      {
        id: "404-9",
        kind: "add",
        newLine: 8,
        code: "",
      },
      {
        id: "404-10",
        kind: "add",
        newLine: 9,
        code: "export class QuotaTelemetrySink implements EdgeRateLimitHooks {",
      },
      {
        id: "404-11",
        kind: "add",
        newLine: 10,
        code: "  private samples: number[] = []",
      },
      {
        id: "404-12",
        kind: "add",
        newLine: 11,
        code: "  private throttled = 0",
      },
      {
        id: "404-13",
        kind: "add",
        newLine: 12,
        code: "  private evaluated = 0",
      },
      {
        id: "404-14",
        kind: "add",
        newLine: 13,
        code: "",
      },
      {
        id: "404-15",
        kind: "add",
        newLine: 14,
        code: "  onDecision(_tenantId: string, decision: QuotaDecision, latencyMs: number): void {",
      },
      {
        id: "404-16",
        kind: "add",
        newLine: 15,
        code: "    this.evaluated += 1",
      },
      {
        id: "404-17",
        kind: "add",
        newLine: 16,
        code: "    if (!decision.allowed) this.throttled += 1",
      },
      {
        id: "404-18",
        kind: "add",
        newLine: 17,
        code: "    this.samples.push(latencyMs)",
      },
      {
        id: "404-19",
        kind: "add",
        newLine: 18,
        code: "  }",
      },
      {
        id: "404-20",
        kind: "add",
        newLine: 19,
        code: "",
      },
      {
        id: "404-21",
        kind: "add",
        newLine: 20,
        code: "  snapshotErrorBudget(): TelemetryBudgetSnapshot {",
      },
      {
        id: "404-22",
        kind: "add",
        newLine: 21,
        code: "    const sorted = [...this.samples].sort((a, b) => a - b)",
      },
      {
        id: "404-23",
        kind: "add",
        newLine: 22,
        code: "    const p99EvalMs = sorted[Math.floor(sorted.length * 0.99)] ?? 0",
      },
      {
        id: "404-24",
        kind: "add",
        newLine: 23,
        code: "    return { throttleRate: this.evaluated ? this.throttled / this.evaluated : 0, p99EvalMs }",
      },
      {
        id: "404-25",
        kind: "add",
        newLine: 24,
        code: "  }",
      },
      {
        id: "404-26",
        kind: "context",
        oldLine: 8,
        newLine: 25,
        code: "}",
      },
    ],
    conflict: {
      lineHeader: "@@ -1,6 +1,12 @@ src/edge/telemetry.ts (dependency order conflict)",
      symbol: "EdgeRateLimitHooks",
      missingSummary:
        "Interface 'EdgeRateLimitHooks' missing — #404 telemetry depends on #403 middleware",
      invertedSummary:
        "Canary rollout #405 sits beneath #404 before QuotaTelemetrySink is exported",
      currentLines: [
        "export const throttledCounter = { total: 0 }",
        "// ERROR TS2305: './middleware' has no exported member 'EdgeRateLimitHooks'",
      ],
      incomingLines: [
        "import type { EdgeRateLimitHooks } from \"./middleware\"",
        "export class QuotaTelemetrySink implements EdgeRateLimitHooks",
      ],
      resolvedLines: [
        "import type { EdgeRateLimitHooks } from \"./middleware\"",
        "export class QuotaTelemetrySink implements EdgeRateLimitHooks { /* rebased onto #403 */ }",
      ],
      resolvedSummary:
        "Rebased #404 feat/quota-telemetry onto #403 feat/edge-middleware and verified EdgeRateLimitHooks",
    },
  },
  {
    id: "pr-405",
    number: 405,
    tag: "#405",
    slug: "feat/canary-rollout",
    shortSlug: "canary-rollout",
    title: "Gate progressive 5% -> 25% -> 100% edge traffic ramp on error budget",
    filePath: "src/edge/canary-config.ts",
    language: "TypeScript",
    additions: 19,
    deletions: 6,
    addPct: 76,
    requires: ["pr-404"],
    commitSha: "e09a43c",
    author: "sara.chen",
    diffLines: [
      {
        id: "405-h1",
        kind: "hunk",
        code: "@@ -1,10 +1,23 @@ export function evaluateCanaryRamp",
      },
      {
        id: "405-1",
        kind: "add",
        newLine: 1,
        code: "import type { QuotaTelemetrySink } from \"./telemetry\"",
      },
      {
        id: "405-2",
        kind: "context",
        oldLine: 1,
        newLine: 2,
        code: "",
      },
      {
        id: "405-3",
        kind: "del",
        oldLine: 2,
        code: "export const CANARY_TRAFFIC_PCT = 100",
      },
      {
        id: "405-4",
        kind: "add",
        newLine: 3,
        code: "export const CANARY_STAGES = [5, 25, 100] as const",
      },
      {
        id: "405-5",
        kind: "add",
        newLine: 4,
        code: "export type CanaryStage = (typeof CANARY_STAGES)[number]",
      },
      {
        id: "405-6",
        kind: "context",
        oldLine: 4,
        newLine: 5,
        code: "",
      },
      {
        id: "405-7",
        kind: "add",
        newLine: 6,
        code: "export function evaluateCanaryRamp(",
      },
      {
        id: "405-8",
        kind: "add",
        newLine: 7,
        code: "  currentStage: CanaryStage,",
      },
      {
        id: "405-9",
        kind: "add",
        newLine: 8,
        code: "  sink: QuotaTelemetrySink",
      },
      {
        id: "405-10",
        kind: "add",
        newLine: 9,
        code: "): { nextStage: CanaryStage; halted: boolean } {",
      },
      {
        id: "405-11",
        kind: "add",
        newLine: 10,
        code: "  const budget = sink.snapshotErrorBudget()",
      },
      {
        id: "405-12",
        kind: "add",
        newLine: 11,
        code: "  if (budget.p99EvalMs > 4.5 || budget.throttleRate > 0.12) {",
      },
      {
        id: "405-13",
        kind: "add",
        newLine: 12,
        code: "    return { nextStage: 5, halted: true }",
      },
      {
        id: "405-14",
        kind: "add",
        newLine: 13,
        code: "  }",
      },
      {
        id: "405-15",
        kind: "add",
        newLine: 14,
        code: "  const idx = CANARY_STAGES.indexOf(currentStage)",
      },
      {
        id: "405-16",
        kind: "add",
        newLine: 15,
        code: "  const nextStage = CANARY_STAGES[Math.min(idx + 1, CANARY_STAGES.length - 1)]",
      },
      {
        id: "405-17",
        kind: "add",
        newLine: 16,
        code: "  return { nextStage, halted: false }",
      },
      {
        id: "405-18",
        kind: "context",
        oldLine: 10,
        newLine: 17,
        code: "}",
      },
    ],
    conflict: {
      lineHeader: "@@ -1,6 +1,11 @@ src/edge/canary-config.ts (dependency order conflict)",
      symbol: "QuotaTelemetrySink",
      missingSummary:
        "Symbol 'QuotaTelemetrySink' not defined yet — #405 canary-rollout depends on #404 telemetry",
      invertedSummary:
        "Stack tip ordering violation — #405 must land above #404 telemetry",
      currentLines: [
        "export const CANARY_TRAFFIC_PCT = 100",
        "// ERROR TS2307: Cannot find module './telemetry' in current stack base",
      ],
      incomingLines: [
        "import type { QuotaTelemetrySink } from \"./telemetry\"",
        "export function evaluateCanaryRamp(currentStage: CanaryStage, sink: QuotaTelemetrySink)",
      ],
      resolvedLines: [
        "import type { QuotaTelemetrySink } from \"./telemetry\"",
        "export function evaluateCanaryRamp(currentStage: CanaryStage, sink: QuotaTelemetrySink)",
      ],
      resolvedSummary:
        "Reordered #405 feat/canary-rollout to Stack 5/5 above #404 and reconciled QuotaTelemetrySink",
    },
  },
]

export const PR_BY_ID: Record<PrId, PrLayer> = {
  "pr-401": PR_LAYERS[0],
  "pr-402": PR_LAYERS[1],
  "pr-403": PR_LAYERS[2],
  "pr-404": PR_LAYERS[3],
  "pr-405": PR_LAYERS[4],
}

export function isPrId(value: string): value is PrId {
  return Object.prototype.hasOwnProperty.call(PR_BY_ID, value)
}

export function resolvePrId(input: string): PrId | null {
  const trimmed = input.trim()
  if (isPrId(trimmed)) return trimmed
  const lower = trimmed.toLowerCase()
  for (const pr of PR_LAYERS) {
    if (
      pr.id === lower ||
      pr.tag.toLowerCase() === lower ||
      String(pr.number) === lower ||
      pr.slug.toLowerCase() === lower ||
      pr.shortSlug.toLowerCase() === lower ||
      `${pr.tag} ${pr.shortSlug}`.toLowerCase() === lower ||
      `${pr.tag} ${pr.slug}`.toLowerCase() === lower
    ) {
      return pr.id
    }
  }
  const byNumberMatch = lower.match(/#?(40[1-5])\b/)
  if (byNumberMatch) {
    const candidate = `pr-${byNumberMatch[1]}`
    if (isPrId(candidate)) return candidate
  }
  return null
}

export function normalizeOrder(order: readonly string[]): PrId[] {
  const seen = new Set<PrId>()
  const next: PrId[] = []
  for (const raw of order) {
    const resolved = resolvePrId(raw)
    if (resolved && !seen.has(resolved)) {
      seen.add(resolved)
      next.push(resolved)
    }
  }
  for (const id of CANONICAL_STACK_ORDER) {
    if (!seen.has(id)) next.push(id)
  }
  return next
}

export function evaluateStackOrder(orderInput: readonly string[]): StackEvaluation {
  const order = normalizeOrder(orderInput)
  const pos = new Map<PrId, number>()
  const baseById = {} as Record<PrId, string>
  order.forEach((id, index) => {
    pos.set(id, index)
    if (index === 0) {
      baseById[id] = "main"
    } else {
      const prev = PR_BY_ID[order[index - 1]]
      baseById[id] = `${prev.tag} ${prev.shortSlug}`
    }
  })

  const conflictsById: Partial<Record<PrId, PrConflictInfo>> = {}

  for (const id of order) {
    const pr = PR_BY_ID[id]
    const prIndex = pos.get(id) ?? 0
    for (const depId of pr.requires) {
      const depIndex = pos.get(depId) ?? 0
      if (depIndex > prIndex) {
        const depPr = PR_BY_ID[depId]
        conflictsById[id] = {
          prId: id,
          kind: "missing-upstream",
          relatedPrId: depId,
          lineHeader: pr.conflict.lineHeader,
          symbol: pr.conflict.symbol,
          summary: pr.conflict.missingSummary,
          currentBranch: `HEAD (base: ${baseById[id]})`,
          incomingBranch: `${pr.tag} ${pr.slug} (requires ${depPr.tag})`,
          currentLines: pr.conflict.currentLines,
          incomingLines: pr.conflict.incomingLines,
          resolvedLines: pr.conflict.resolvedLines,
          resolvedSummary: pr.conflict.resolvedSummary,
        }
        if (!conflictsById[depId]) {
          conflictsById[depId] = {
            prId: depId,
            kind: "inverted-dependent",
            relatedPrId: id,
            lineHeader: depPr.conflict.lineHeader,
            symbol: depPr.conflict.symbol,
            summary: depPr.conflict.invertedSummary,
            currentBranch: `HEAD (inverted base: ${baseById[depId]})`,
            incomingBranch: `${depPr.tag} ${depPr.slug}`,
            currentLines: depPr.conflict.currentLines,
            incomingLines: depPr.conflict.incomingLines,
            resolvedLines: depPr.conflict.resolvedLines,
            resolvedSummary: depPr.conflict.resolvedSummary,
          }
        }
      }
    }
  }

  const conflictedIds = order.filter((id) => Boolean(conflictsById[id]))
  return {
    isClean: conflictedIds.length === 0,
    conflictCount: conflictedIds.length,
    conflictsById,
    conflictedIds,
    baseById,
  }
}

export function getCanonicalOrder(): PrId[] {
  return [...CANONICAL_STACK_ORDER]
}
