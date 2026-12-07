export type CardRisk = "low" | "high"

export type SeverityTag = "LOW RISK" | "PERF" | "SECURITY"

export type CardDecision = "pending" | "applied" | "dismissed"

export type DeckValue = Record<string, CardDecision>

export type DiffLine = {
  readonly kind: "ctx" | "del" | "add"
  readonly lineNo: number
  readonly text: string
}

export type FollowUpDetail = {
  readonly rationale: string
  readonly riskNote: string
  readonly verification: string
  readonly promptHint: string
}

export type ReviewCard = {
  readonly id: string
  readonly code: string
  readonly title: string
  readonly filePath: string
  readonly line: number
  readonly severity: SeverityTag
  readonly risk: CardRisk
  readonly confidence: string
  readonly summary: string
  readonly diff: readonly DiffLine[]
  readonly followUp: FollowUpDetail
}

export const REVIEW_CARDS: readonly ReviewCard[] = [
  {
    id: "rc-01",
    code: "PR-418",
    title: "Guard NaN when Retry-After header is absent",
    filePath: "src/api/rate-limit.ts",
    line: 48,
    severity: "LOW RISK",
    risk: "low",
    confidence: "99% safe",
    summary:
      "Prevents NaN backoff timers when upstream 429 responses omit Retry-After.",
    diff: [
      { kind: "ctx", lineNo: 47, text: "const raw = res.headers.get(\"retry-after\")" },
      { kind: "del", lineNo: 48, text: "const delayMs = Number(raw) * 1000" },
      { kind: "add", lineNo: 48, text: "const sec = raw ? Number.parseInt(raw, 10) : 2" },
      { kind: "add", lineNo: 49, text: "const delayMs = (Number.isFinite(sec) ? sec : 2) * 1000" },
    ],
    followUp: {
      rationale:
        "Number(null) coerces to 0 while HTTP-date values coerce to NaN, causing immediate tight retry loops against rate-limited endpoints.",
      riskNote:
        "Isolated to HTTP 429 retry scheduling; preserves existing 2s default floor.",
      verification: "rate-limit.test.ts covers numeric, missing, and HTTP-date headers.",
      promptHint: "Should we also parse RFC 7231 HTTP-date strings in Retry-After?",
    },
  },
  {
    id: "rc-02",
    code: "PR-419",
    title: "Replace O(n²) .find() with Map index lookup",
    filePath: "src/store/selector.ts",
    line: 112,
    severity: "PERF",
    risk: "low",
    confidence: "98% safe",
    summary:
      "Cuts commit selector latency from 14.2ms to 0.4ms on 2,000-row diffs.",
    diff: [
      { kind: "add", lineNo: 111, text: "const byId = new Map(owners.map((o) => [o.id, o]))" },
      { kind: "ctx", lineNo: 112, text: "return patches.map((patch) => ({" },
      { kind: "del", lineNo: 113, text: "  owner: owners.find((o) => o.id === patch.ownerId)," },
      { kind: "add", lineNo: 113, text: "  owner: byId.get(patch.ownerId)," },
    ],
    followUp: {
      rationale:
        "Scanning owners linearly per patch triggers quadratic work on every store subscription tick during live review sessions.",
      riskNote:
        "Returns the exact same owner reference or undefined when ownerId is missing.",
      verification: "Benchmark diff shows 35x speedup with identical output snapshot.",
      promptHint: "Is owners guaranteed to have unique IDs, or should first-match win?",
    },
  },
  {
    id: "rc-03",
    code: "PR-420",
    title: "Abort in-flight SSE stream on effect cleanup",
    filePath: "src/hooks/use-stream.ts",
    line: 74,
    severity: "LOW RISK",
    risk: "low",
    confidence: "97% safe",
    summary:
      "Stops leaked EventSource fetches and stale setState calls after route switch.",
    diff: [
      { kind: "add", lineNo: 73, text: "const ctrl = new AbortController()" },
      { kind: "del", lineNo: 74, text: "connectStream(url, onChunk)" },
      { kind: "add", lineNo: 74, text: "connectStream(url, onChunk, { signal: ctrl.signal })" },
      { kind: "add", lineNo: 75, text: "return () => ctrl.abort()" },
    ],
    followUp: {
      rationale:
        "Rapidly switching pull requests left orphaned streaming sockets open until browser connection limits were exhausted.",
      riskNote:
        "connectStream already handles AbortError silently without surfacing toast noise.",
      verification: "Verified zero open sockets after 20 rapid route transitions.",
      promptHint: "Does connectStream flush buffered chunks before honoring abort?",
    },
  },
  {
    id: "rc-04",
    code: "PR-421",
    title: "Pin RS256 allowlist and reject alg:none JWTs",
    filePath: "src/auth/verify-jwt.ts",
    line: 142,
    severity: "SECURITY",
    risk: "high",
    confidence: "Human sign-off",
    summary:
      "Blocks algorithm-confusion tokens by pinning algorithms and issuer checks.",
    diff: [
      { kind: "ctx", lineNo: 141, text: "export async function verifySession(token: string) {" },
      { kind: "del", lineNo: 142, text: "  return jwtVerify(token, publicKey)" },
      { kind: "add", lineNo: 142, text: "  return jwtVerify(token, publicKey, {" },
      { kind: "add", lineNo: 143, text: "    algorithms: [\"RS256\"], issuer: \"urn:neon:auth\" })" },
    ],
    followUp: {
      rationale:
        "Without an explicit algorithms allowlist, key-confusion or unsigned tokens can pass verification if key types change during rotation.",
      riskNote:
        "HIGH RISK: Legacy service tokens signed with HS256 or missing urn:neon:auth issuer will be rejected immediately on deploy.",
      verification: "Check staging token issuer telemetry before merging to production.",
      promptHint: "Are any legacy webhook workers still issuing HS256 session tokens?",
    },
  },
  {
    id: "rc-05",
    code: "PR-422",
    title: "Deduplicate concurrent keys inside batch loader",
    filePath: "src/db/batch-loader.ts",
    line: 63,
    severity: "PERF",
    risk: "low",
    confidence: "96% safe",
    summary:
      "Collapses duplicate author IDs within one microtask before issuing SQL IN.",
    diff: [
      { kind: "ctx", lineNo: 62, text: "const batch = queue.splice(0, queue.length)" },
      { kind: "del", lineNo: 63, text: "const ids = batch.map((entry) => entry.key)" },
      { kind: "add", lineNo: 63, text: "const ids = [...new Set(batch.map((e) => e.key))]" },
      { kind: "ctx", lineNo: 64, text: "const rows = await queryUsersByIds(ids)" },
    ],
    followUp: {
      rationale:
        "Rendering 40 comment cards from the same reviewer previously sent 40 identical IDs inside the SQL IN clause.",
      riskNote:
        "Result fan-out resolves by key map, so duplicate waiters still receive their row.",
      verification: "Batch loader unit tests confirm 1 query with 3 unique IDs for 18 requests.",
      promptHint: "Should we also cap maximum batch size at 250 keys per query?",
    },
  },
  {
    id: "rc-06",
    code: "PR-423",
    title: "Preserve trailing newline in patch hunk output",
    filePath: "src/utils/format-diff.ts",
    line: 29,
    severity: "LOW RISK",
    risk: "low",
    confidence: "99% safe",
    summary:
      "Avoids git apply corrupt-patch errors on files ending without a final LF.",
    diff: [
      { kind: "ctx", lineNo: 28, text: "const body = lines.join(\"\\n\")" },
      { kind: "del", lineNo: 29, text: "return `${header}\\n${body}`" },
      { kind: "add", lineNo: 29, text: "const eof = hasFinalLf ? \"\\n\" : \"\\n\\\\ No newline at end of file\\n\"" },
      { kind: "add", lineNo: 30, text: "return `${header}\\n${body}${eof}`" },
    ],
    followUp: {
      rationale:
        "git apply rejects unified patches whose last hunk omits both a trailing LF and the standard no-newline marker.",
      riskNote:
        "Pure formatting fix; only changes serializer output when final LF is absent.",
      verification: "Round-trips cleanly through git apply --check across 14 fixture diffs.",
      promptHint: "Should CRLF files preserve \\r\\n inside hunk headers as well?",
    },
  },
  {
    id: "rc-07",
    code: "PR-424",
    title: "Canonicalize export path to stop ../ traversal",
    filePath: "src/routes/export.ts",
    line: 89,
    severity: "SECURITY",
    risk: "high",
    confidence: "Human sign-off",
    summary:
      "Enforces resolved path prefix containment inside EXPORT_ROOT before read.",
    diff: [
      { kind: "del", lineNo: 89, text: "const file = path.join(EXPORT_ROOT, req.params.name)" },
      { kind: "add", lineNo: 89, text: "const file = path.resolve(EXPORT_ROOT, req.params.name)" },
      { kind: "add", lineNo: 90, text: "if (!file.startsWith(EXPORT_ROOT + path.sep)) return res.status(403).end()" },
      { kind: "ctx", lineNo: 91, text: "return res.sendFile(file)" },
    ],
    followUp: {
      rationale:
        "URL-decoded ../ segments allowed reading arbitrary files outside the export sandbox directory.",
      riskNote:
        "HIGH RISK: Check symlinked artifact folders—fs.realpath may be required if EXPORT_ROOT contains symlinks.",
      verification: "Verify export route smoke tests and symlink policy before merge.",
      promptHint: "Does EXPORT_ROOT mount symlinked build logs that need fs.realpath?",
    },
  },
  {
    id: "rc-08",
    code: "PR-425",
    title: "Reuse ResizeObserver map across layout frames",
    filePath: "src/ui/virtual-list.ts",
    line: 204,
    severity: "PERF",
    risk: "low",
    confidence: "97% safe",
    summary:
      "Eliminates transient Map allocations during high-frequency split-pane drags.",
    diff: [
      { kind: "del", lineNo: 204, text: "const heights = new Map(state.heights)" },
      { kind: "ctx", lineNo: 205, text: "for (const entry of entries) {" },
      { kind: "add", lineNo: 206, text: "  if (heightCache.get(id) === nextH) continue" },
      { kind: "add", lineNo: 207, text: "  heightCache.set(id, nextH); dirty = true" },
    ],
    followUp: {
      rationale:
        "Cloning the entire row-height Map on every ResizeObserver callback triggered GC pauses while resizing review panes.",
      riskNote:
        "Only emits subscriber notification when dirty is true, preventing redundant renders.",
      verification: "Zero dropped frames in 120Hz pane-drag trace with 500 virtual rows.",
      promptHint: "Should unmounted row IDs be pruned from heightCache on list reset?",
    },
  },
] as const

export const CARD_BY_ID: Readonly<Record<string, ReviewCard>> = Object.fromEntries(
  REVIEW_CARDS.map((card) => [card.id, card])
)

export function createInitialDeckValue(
  cards: readonly ReviewCard[] = REVIEW_CARDS
): DeckValue {
  const value: DeckValue = {}
  for (const card of cards) {
    value[card.id] = "pending"
  }
  return value
}

export function cloneDeckValue(value: DeckValue): DeckValue {
  return { ...value }
}

export function getPendingCards(
  value: DeckValue,
  cards: readonly ReviewCard[] = REVIEW_CARDS
): ReviewCard[] {
  return cards.filter((card) => (value[card.id] ?? "pending") === "pending")
}
