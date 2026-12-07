import type { TransferLists } from "@ui-sdk/core"

export type CommitBucketId = "feat-oauth" | "fix-focus" | "chore-cleanup"
export type BucketId = "unstaged" | CommitBucketId

export type DiffLineKind = "context" | "add" | "del"

export type DiffLine = {
  readonly line: number
  readonly kind: DiffLineKind
  readonly code: string
}

export type HunkSpec = {
  readonly id: string
  readonly file: string
  readonly directory: string
  readonly language: string
  readonly range: string
  readonly additions: number
  readonly deletions: number
  readonly aiBucket: CommitBucketId
  readonly aiReason: string
  readonly lines: readonly DiffLine[]
}

export type BucketSpec = {
  readonly id: BucketId
  readonly label: string
  readonly shortLabel: string
  readonly defaultSubject: string
  readonly accent: "stone" | "orange" | "pine" | "graphite"
  readonly scopeTag: string
  readonly isUnstaged: boolean
}

export type CommittedRecord = {
  readonly sha: string
  readonly bucketId: CommitBucketId
  readonly subject: string
  readonly hunkIds: readonly string[]
  readonly additions: number
  readonly deletions: number
}

export const BUCKETS: readonly BucketSpec[] = [
  {
    id: "unstaged",
    label: "Unstaged Hunks",
    shortLabel: "Unstaged",
    defaultSubject: "Working Tree",
    accent: "stone",
    scopeTag: "working-tree",
    isUnstaged: true,
  },
  {
    id: "feat-oauth",
    label: "feat: oauth pkce",
    shortLabel: "feat: oauth pkce",
    defaultSubject: "feat: oauth pkce",
    accent: "orange",
    scopeTag: "oauth pkce",
    isUnstaged: false,
  },
  {
    id: "fix-focus",
    label: "fix: focus ring",
    shortLabel: "fix: focus ring",
    defaultSubject: "fix: focus ring",
    accent: "pine",
    scopeTag: "focus ring",
    isUnstaged: false,
  },
  {
    id: "chore-cleanup",
    label: "chore: cleanup",
    shortLabel: "chore: cleanup",
    defaultSubject: "chore: cleanup",
    accent: "graphite",
    scopeTag: "cleanup",
    isUnstaged: false,
  },
] as const

export const COMMIT_BUCKETS = BUCKETS.filter(
  (bucket): bucket is BucketSpec & { id: CommitBucketId } => !bucket.isUnstaged
)

export const BUCKET_IDS: readonly BucketId[] = BUCKETS.map((bucket) => bucket.id)

export const BUCKET_BY_ID: Record<BucketId, BucketSpec> = Object.fromEntries(
  BUCKETS.map((bucket) => [bucket.id, bucket])
) as Record<BucketId, BucketSpec>

export const INITIAL_SUBJECTS: Record<CommitBucketId, string> = {
  "feat-oauth": "feat: oauth pkce",
  "fix-focus": "fix: focus ring",
  "chore-cleanup": "chore: cleanup",
}

export const HUNKS: readonly HunkSpec[] = [
  {
    id: "hunk-auth",
    file: "auth.ts",
    directory: "src/auth/",
    language: "TS",
    range: "@@ -42,6 +42,20 @@",
    additions: 18,
    deletions: 4,
    aiBucket: "feat-oauth",
    aiReason: "Token exchange now sends PKCE verifier",
    lines: [
      {
        line: 43,
        kind: "del",
        code: "const token = await exchangeCode(code)",
      },
      {
        line: 43,
        kind: "add",
        code: 'const verifier = sessionStorage.getItem("pkce_verifier")',
      },
      {
        line: 44,
        kind: "add",
        code: "const token = await exchangeCode(code, { codeVerifier: verifier })",
      },
    ],
  },
  {
    id: "hunk-pkce",
    file: "pkce.ts",
    directory: "src/auth/",
    language: "TS",
    range: "@@ -0,0 +1,24 @@",
    additions: 24,
    deletions: 0,
    aiBucket: "feat-oauth",
    aiReason: "New SHA-256 PKCE code challenge helper",
    lines: [
      {
        line: 1,
        kind: "add",
        code: "export async function createCodeChallenge(verifier: string) {",
      },
      {
        line: 2,
        kind: "add",
        code: '  const digest = await crypto.subtle.digest("SHA-256", encode(verifier))',
      },
      {
        line: 3,
        kind: "add",
        code: "  return toBase64Url(new Uint8Array(digest))",
      },
    ],
  },
  {
    id: "hunk-focus",
    file: "focus.css",
    directory: "src/styles/",
    language: "CSS",
    range: "@@ -18,7 +18,9 @@",
    additions: 6,
    deletions: 4,
    aiBucket: "fix-focus",
    aiReason: "Restores accessible :focus-visible outline",
    lines: [
      {
        line: 19,
        kind: "del",
        code: "button:focus { outline: none; }",
      },
      {
        line: 19,
        kind: "add",
        code: "button:focus-visible {",
      },
      {
        line: 20,
        kind: "add",
        code: "  outline: 2px solid #ea4300; outline-offset: 2px;",
      },
    ],
  },
  {
    id: "hunk-router",
    file: "router.ts",
    directory: "src/",
    language: "TS",
    range: "@@ -91,5 +91,12 @@",
    additions: 9,
    deletions: 2,
    aiBucket: "feat-oauth",
    aiReason: "Routes /auth/callback through PKCE verifier",
    lines: [
      {
        line: 92,
        kind: "del",
        code: '  { path: "/callback", loader: legacyCallback },',
      },
      {
        line: 92,
        kind: "add",
        code: '  { path: "/auth/callback", loader: verifyPkceCallback },',
      },
      {
        line: 93,
        kind: "context",
        code: '  { path: "/settings", loader: loadSettings },',
      },
    ],
  },
  {
    id: "hunk-deps",
    file: "deps.json",
    directory: "config/",
    language: "JSON",
    range: "@@ -11,4 +11,4 @@",
    additions: 2,
    deletions: 2,
    aiBucket: "chore-cleanup",
    aiReason: "Drops legacy OAuth shim and aligns toolchain",
    lines: [
      {
        line: 12,
        kind: "del",
        code: '  "legacy-oauth-shim": "^1.4.2",',
      },
      {
        line: 12,
        kind: "add",
        code: '  "typescript": "^5.7.3",',
      },
      {
        line: 13,
        kind: "add",
        code: '  "vitest": "^3.0.8"',
      },
    ],
  },
  {
    id: "hunk-button",
    file: "Button.tsx",
    directory: "src/ui/",
    language: "TSX",
    range: "@@ -27,6 +27,14 @@",
    additions: 11,
    deletions: 3,
    aiBucket: "fix-focus",
    aiReason: "Wires keyboard focus-visible state onto Button",
    lines: [
      {
        line: 28,
        kind: "del",
        code: '  return <button className="btn-raw" {...props} />',
      },
      {
        line: 28,
        kind: "add",
        code: "  const { focusVisible, focusProps } = useFocusRing()",
      },
      {
        line: 29,
        kind: "add",
        code: "  return <button data-focus-visible={focusVisible || undefined} {...focusProps} />",
      },
    ],
  },
  {
    id: "hunk-readme",
    file: "README.md",
    directory: "",
    language: "MD",
    range: "@@ -64,3 +64,10 @@",
    additions: 8,
    deletions: 1,
    aiBucket: "chore-cleanup",
    aiReason: "Updates docs and removes stale CLI flags",
    lines: [
      {
        line: 65,
        kind: "del",
        code: "Run `pnpm dev --legacy-auth` to test local login.",
      },
      {
        line: 65,
        kind: "add",
        code: "Run `pnpm dev` — PKCE OAuth flow is enabled by default.",
      },
      {
        line: 66,
        kind: "add",
        code: "See `docs/security.md` for callback redirect rules.",
      },
    ],
  },
] as const

export const HUNK_BY_ID: Record<string, HunkSpec> = Object.fromEntries(
  HUNKS.map((hunk) => [hunk.id, hunk])
)

export const INITIAL_LISTS: TransferLists = {
  unstaged: HUNKS.map((hunk) => hunk.id),
  "feat-oauth": [],
  "fix-focus": [],
  "chore-cleanup": [],
}

export const SMART_SORT_PLAN: Record<string, CommitBucketId> = Object.fromEntries(
  HUNKS.map((hunk) => [hunk.id, hunk.aiBucket])
) as Record<string, CommitBucketId>

export const ROUTE_BUCKET_OPTIONS: {
  value: BucketId
  label: string
}[] = BUCKETS.map((bucket) => ({
  value: bucket.id,
  label: bucket.shortLabel,
}))

export function cloneLists(lists: TransferLists): TransferLists {
  const next: TransferLists = {}
  for (const id of BUCKET_IDS) {
    next[id] = [...(lists[id] ?? [])]
  }
  for (const [key, items] of Object.entries(lists)) {
    if (!(key in next)) {
      next[key] = [...items]
    }
  }
  return next
}

export function findHunkBucket(
  lists: TransferLists,
  hunkId: string
): BucketId | undefined {
  for (const id of BUCKET_IDS) {
    if (lists[id]?.includes(hunkId)) return id
  }
  return undefined
}

export function moveHunkInLists(
  lists: TransferLists,
  hunkId: string,
  toBucket: BucketId,
  index?: number
): TransferLists {
  const next = cloneLists(lists)
  for (const id of Object.keys(next)) {
    next[id] = next[id].filter((idItem) => idItem !== hunkId)
  }
  const target = next[toBucket] ?? []
  const clamped =
    index === undefined
      ? target.length
      : Math.max(0, Math.min(Math.floor(index), target.length))
  target.splice(clamped, 0, hunkId)
  next[toBucket] = target
  return next
}

export function computeDiffTotals(hunkIds: readonly string[]): {
  additions: number
  deletions: number
} {
  let additions = 0
  let deletions = 0
  for (const id of hunkIds) {
    const hunk = HUNK_BY_ID[id]
    if (!hunk) continue
    additions += hunk.additions
    deletions += hunk.deletions
  }
  return { additions, deletions }
}

export function buildSmartSortPlan(
  lists: TransferLists
): Record<string, CommitBucketId> {
  const plan: Record<string, CommitBucketId> = {}
  const unstaged = lists.unstaged ?? []
  if (unstaged.length > 0) {
    for (const hunkId of unstaged) {
      const target = SMART_SORT_PLAN[hunkId]
      if (target) plan[hunkId] = target
    }
    return plan
  }
  for (const bucketId of BUCKET_IDS) {
    for (const hunkId of lists[bucketId] ?? []) {
      const target = SMART_SORT_PLAN[hunkId]
      if (target && target !== bucketId) {
        plan[hunkId] = target
      }
    }
  }
  return plan
}

export function shortCommitSha(
  subject: string,
  hunkIds: readonly string[],
  salt: number
): string {
  const seed = `${subject}|${hunkIds.join(",")}|${salt}`
  let hash = 0x811c9dc5
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(7, "0").slice(0, 7)
}
