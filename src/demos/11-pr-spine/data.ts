export type PrDiffLine = {
  readonly kind: "add" | "del" | "ctx"
  readonly text: string
}

export type PrDiffFile = {
  readonly path: string
  readonly additions: number
  readonly deletions: number
  readonly fromPr?: number
  readonly lines: readonly PrDiffLine[]
}

export type PrCiCheck = {
  readonly name: string
  readonly duration: string
  readonly status: "passing" | "pending"
}

export type PrSpec = {
  readonly id: string
  readonly number: number
  readonly branch: string
  readonly title: string
  readonly dependsOn: string | null
  readonly author: string
  readonly initials: string
  readonly review: "approved" | "reviewing"
  readonly additions: number
  readonly deletions: number
  readonly commits: number
  readonly checks: readonly PrCiCheck[]
  readonly files: readonly PrDiffFile[]
}

export type PrHealth = {
  readonly status: "clean" | "needs-rebase" | "conflict"
  readonly needsRebase: boolean
  readonly conflict: boolean
  readonly effectiveParent: string | null
  readonly reason: string | null
}

export type ResolvedPrView = {
  readonly spec: PrSpec
  readonly squashedChildren: readonly PrSpec[]
  readonly additions: number
  readonly deletions: number
  readonly commits: number
  readonly files: readonly PrDiffFile[]
  readonly checks: readonly PrCiCheck[]
}

export type AutoRestackPlan = {
  readonly nextOrder: string[]
  readonly nextSquashed: Record<string, string>
  readonly orderChanged: boolean
  readonly squashAdded: { sourceId: string; targetId: string } | null
  readonly movedIds: string[]
  readonly fixedRebaseIds: string[]
  readonly hasChanges: boolean
}

export const BASE_BRANCH = {
  name: "main",
  remote: "origin/main",
  sha: "9f3c2a1",
  summary: "Auth foundation release",
} as const

export const PR_SPECS: readonly PrSpec[] = [
  {
    id: "pr-101",
    number: 101,
    branch: "feat/db-schema",
    title: "Add user_sessions and oauth_tokens schema",
    dependsOn: null,
    author: "M. Lin",
    initials: "ML",
    review: "approved",
    additions: 84,
    deletions: 12,
    commits: 2,
    checks: [
      { name: "typecheck", duration: "4s", status: "passing" },
      { name: "pg-migrate", duration: "9s", status: "passing" },
      { name: "unit-schema", duration: "6s", status: "passing" },
    ],
    files: [
      {
        path: "migrations/20261128_auth_sessions.sql",
        additions: 58,
        deletions: 0,
        lines: [
          { kind: "ctx", text: "BEGIN;" },
          { kind: "add", text: "CREATE TABLE user_sessions (" },
          { kind: "add", text: "  id UUID PRIMARY KEY DEFAULT gen_random_uuid()," },
          { kind: "add", text: "  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE," },
          { kind: "add", text: "  expires_at TIMESTAMPTZ NOT NULL" },
          { kind: "add", text: ");" },
        ],
      },
      {
        path: "src/db/schema.ts",
        additions: 26,
        deletions: 12,
        lines: [
          { kind: "del", text: "export type SessionRow = { id: string; token: string }" },
          { kind: "add", text: "export type SessionRow = { id: string; userId: string; expiresAt: Date }" },
          { kind: "add", text: "export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14" },
        ],
      },
    ],
  },
  {
    id: "pr-102",
    number: 102,
    branch: "feat/auth-api",
    title: "Implement PKCE token exchange and refresh routes",
    dependsOn: "pr-101",
    author: "S. Patel",
    initials: "SP",
    review: "approved",
    additions: 142,
    deletions: 19,
    commits: 3,
    checks: [
      { name: "typecheck", duration: "5s", status: "passing" },
      { name: "api-integration", duration: "14s", status: "passing" },
      { name: "security-scan", duration: "7s", status: "passing" },
    ],
    files: [
      {
        path: "src/api/oauth/pkce.ts",
        additions: 94,
        deletions: 7,
        lines: [
          { kind: "del", text: "const verifier = req.query.code" },
          { kind: "add", text: "const digest = await crypto.subtle.digest('SHA-256', encode(verifier))" },
          { kind: "add", text: "assertConstantTimeEqual(base64url(digest), row.codeChallenge)" },
          { kind: "add", text: "return issueSessionPair(row.userId, { rotate: true })" },
        ],
      },
      {
        path: "src/api/oauth/refresh.ts",
        additions: 48,
        deletions: 12,
        lines: [
          { kind: "ctx", text: "export async function rotateRefreshToken(tokenId: string) {" },
          { kind: "add", text: "  await revokeFamilyOnReuse(tokenId)" },
          { kind: "add", text: "  return db.sessions.insertRotated(tokenId)" },
        ],
      },
    ],
  },
  {
    id: "pr-103",
    number: 103,
    branch: "feat/login-ui",
    title: "Build passkey and OAuth sign-in flow with focus ring",
    dependsOn: "pr-102",
    author: "A. Chen",
    initials: "AC",
    review: "approved",
    additions: 116,
    deletions: 28,
    commits: 2,
    checks: [
      { name: "typecheck", duration: "4s", status: "passing" },
      { name: "a11y-audit", duration: "8s", status: "passing" },
      { name: "visual-diff", duration: "11s", status: "passing" },
    ],
    files: [
      {
        path: "src/routes/login/SignInCard.tsx",
        additions: 78,
        deletions: 18,
        lines: [
          { kind: "del", text: "<button onClick={submitLegacy}>Sign in</button>" },
          { kind: "add", text: "<Button onClick={startPkceFlow} data-variant='solid'>" },
          { kind: "add", text: "  Continue with Passkey" },
          { kind: "add", text: "</Button>" },
        ],
      },
      {
        path: "src/routes/login/useAuthFlow.ts",
        additions: 38,
        deletions: 10,
        lines: [
          { kind: "ctx", text: "export function useAuthFlow() {" },
          { kind: "add", text: "  const verifier = useMemo(() => generatePkceVerifier(), [])" },
          { kind: "add", text: "  return { verifier, startPkceFlow, exchangeCode }" },
        ],
      },
    ],
  },
  {
    id: "pr-104",
    number: 104,
    branch: "test/e2e-auth",
    title: "Add Playwright E2E coverage for PKCE and rotation",
    dependsOn: "pr-103",
    author: "D. Okafor",
    initials: "DO",
    review: "reviewing",
    additions: 92,
    deletions: 6,
    commits: 1,
    checks: [
      { name: "playwright-chromium", duration: "22s", status: "passing" },
      { name: "playwright-webkit", duration: "25s", status: "passing" },
    ],
    files: [
      {
        path: "e2e/auth-pkce.spec.ts",
        additions: 68,
        deletions: 4,
        lines: [
          { kind: "ctx", text: "test('rotates refresh token after login', async ({ page }) => {" },
          { kind: "add", text: "  await page.getByRole('button', { name: 'Continue with Passkey' }).click()" },
          { kind: "add", text: "  await expect(page.getByText('Session active')).toBeVisible()" },
        ],
      },
      {
        path: "e2e/fixtures/session.ts",
        additions: 24,
        deletions: 2,
        lines: [
          { kind: "add", text: "export const mockOAuthCallback = (code: string) => `/auth/cb?code=${code}`" },
        ],
      },
    ],
  },
  {
    id: "pr-105",
    number: 105,
    branch: "docs/auth-guide",
    title: "Document OAuth callback URLs and session headers",
    dependsOn: "pr-104",
    author: "M. Lin",
    initials: "ML",
    review: "approved",
    additions: 34,
    deletions: 5,
    commits: 1,
    checks: [
      { name: "markdown-lint", duration: "2s", status: "passing" },
      { name: "link-check", duration: "3s", status: "passing" },
    ],
    files: [
      {
        path: "docs/auth-guide.md",
        additions: 28,
        deletions: 2,
        lines: [
          { kind: "add", text: "## OAuth PKCE Callbacks" },
          { kind: "add", text: "Register `/auth/cb` with `S256` challenge verification enabled." },
          { kind: "add", text: "Rotate refresh tokens on every silent renewal." },
        ],
      },
      {
        path: "README.md",
        additions: 6,
        deletions: 3,
        lines: [
          { kind: "del", text: "- Auth: legacy cookie flow" },
          { kind: "add", text: "- Auth: PKCE + passkey sessions (see `docs/auth-guide.md`)" },
        ],
      },
    ],
  },
] as const

export const PR_BY_ID: Readonly<Record<string, PrSpec>> = Object.fromEntries(
  PR_SPECS.map((pr) => [pr.id, pr])
)

export const INITIAL_PR_ORDER: readonly string[] = PR_SPECS.map((pr) => pr.id)

export function normalizeOrder(order: readonly string[]): string[] {
  const seen = new Set<string>()
  const next: string[] = []
  for (const id of order) {
    if (PR_BY_ID[id] && !seen.has(id)) {
      seen.add(id)
      next.push(id)
    }
  }
  for (const id of INITIAL_PR_ORDER) {
    if (!seen.has(id)) {
      seen.add(id)
      next.push(id)
    }
  }
  return next
}

export function sanitizeSquashed(
  raw: Record<string, string>
): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [sourceId, targetId] of Object.entries(raw)) {
    if (
      PR_BY_ID[sourceId] &&
      PR_BY_ID[targetId] &&
      sourceId !== targetId
    ) {
      result[sourceId] = targetId
    }
  }
  for (const sourceId of Object.keys(result)) {
    const visited = new Set<string>([sourceId])
    let cursor: string | undefined = result[sourceId]
    while (cursor && cursor in result) {
      if (visited.has(cursor)) {
        delete result[sourceId]
        break
      }
      visited.add(cursor)
      cursor = result[cursor]
    }
  }
  return result
}

export function resolveSquashRoot(
  id: string,
  squashed: Record<string, string>
): string {
  const visited = new Set<string>()
  let cursor = id
  while (cursor in squashed && !visited.has(cursor)) {
    visited.add(cursor)
    cursor = squashed[cursor]
  }
  return cursor
}

export function getEffectiveParent(
  id: string,
  squashed: Record<string, string>
): string | null {
  const visited = new Set<string>([id])
  let cursor = PR_BY_ID[id]?.dependsOn ?? null
  while (cursor) {
    const resolved = resolveSquashRoot(cursor, squashed)
    if (resolved !== id && !(resolved in squashed)) {
      return resolved
    }
    if (visited.has(cursor)) return null
    visited.add(cursor)
    cursor = PR_BY_ID[cursor]?.dependsOn ?? null
  }
  return null
}

export function computeActiveOrder(
  order: readonly string[],
  squashed: Record<string, string>
): string[] {
  const normalized = normalizeOrder(order)
  return normalized.filter((id) => !(id in squashed))
}

export function mergeActiveIntoFullOrder(
  activeOrder: readonly string[],
  fullOrder: readonly string[],
  squashed: Record<string, string>
): string[] {
  const squashedIds = normalizeOrder(fullOrder).filter((id) => id in squashed)
  return normalizeOrder([...activeOrder, ...squashedIds])
}

export function computeStackHealth(
  order: readonly string[],
  squashed: Record<string, string>
): Record<string, PrHealth> {
  const active = computeActiveOrder(order, squashed)
  const indexOf = new Map<string, number>(active.map((id, idx) => [id, idx]))
  const directConflict = new Map<string, string>()
  const effectiveParents = new Map<string, string | null>()

  for (const id of active) {
    const parent = getEffectiveParent(id, squashed)
    effectiveParents.set(id, parent)
    if (parent !== null) {
      const parentIdx = indexOf.get(parent)
      const selfIdx = indexOf.get(id) ?? 0
      if (parentIdx === undefined || parentIdx > selfIdx) {
        const parentNum = PR_BY_ID[parent]?.number
        directConflict.set(id, `Above #${parentNum ?? parent}`)
      }
    }
  }

  const needsRebase = new Map<string, string>()
  for (const [id, reason] of directConflict) {
    needsRebase.set(id, reason)
  }

  let changed = true
  let guard = 0
  while (changed && guard < active.length + 2) {
    changed = false
    guard += 1
    for (const id of active) {
      if (needsRebase.has(id)) continue
      const parent = effectiveParents.get(id)
      if (parent && needsRebase.has(parent)) {
        const parentNum = PR_BY_ID[parent]?.number
        needsRebase.set(id, `Upstream #${parentNum ?? parent} needs rebase`)
        changed = true
      }
    }
  }

  const health: Record<string, PrHealth> = {}
  for (const id of active) {
    const conflictReason = directConflict.get(id)
    const rebaseReason = needsRebase.get(id)
    health[id] = {
      status: conflictReason
        ? "conflict"
        : rebaseReason
          ? "needs-rebase"
          : "clean",
      needsRebase: Boolean(rebaseReason),
      conflict: Boolean(conflictReason),
      effectiveParent: effectiveParents.get(id) ?? null,
      reason: conflictReason ?? rebaseReason ?? null,
    }
  }

  return health
}

export function computeTopologicalOrder(
  order: readonly string[],
  squashed: Record<string, string>
): string[] {
  const active = computeActiveOrder(order, squashed)
  const canonicalRank = new Map(
    INITIAL_PR_ORDER.map((id, index) => [id, index])
  )
  const sortedActive = [...active].sort(
    (a, b) => (canonicalRank.get(a) ?? 99) - (canonicalRank.get(b) ?? 99)
  )
  return mergeActiveIntoFullOrder(sortedActive, order, squashed)
}

export function computeResolvedPrView(
  id: string,
  squashed: Record<string, string>
): ResolvedPrView {
  const spec = PR_BY_ID[id]
  const squashedChildren = PR_SPECS.filter(
    (candidate) =>
      candidate.id !== id &&
      candidate.id in squashed &&
      resolveSquashRoot(candidate.id, squashed) === id
  )

  const additions =
    spec.additions +
    squashedChildren.reduce((sum, child) => sum + child.additions, 0)
  const deletions =
    spec.deletions +
    squashedChildren.reduce((sum, child) => sum + child.deletions, 0)
  const commits =
    spec.commits +
    squashedChildren.reduce((sum, child) => sum + child.commits, 0)

  const files: PrDiffFile[] = [
    ...spec.files,
    ...squashedChildren.flatMap((child) =>
      child.files.map((file) => ({ ...file, fromPr: child.number }))
    ),
  ]

  const checks: PrCiCheck[] = [
    ...spec.checks,
    ...squashedChildren.flatMap((child) => child.checks),
  ]

  return {
    spec,
    squashedChildren,
    additions,
    deletions,
    commits,
    files,
    checks,
  }
}

export function computeAutoRestackPlan(
  order: readonly string[],
  squashed: Record<string, string>
): AutoRestackPlan {
  const beforeActive = computeActiveOrder(order, squashed)
  const beforeHealth = computeStackHealth(order, squashed)
  const nextSquashed: Record<string, string> = { ...squashed }
  let squashAdded: { sourceId: string; targetId: string } | null = null

  if (!("pr-105" in nextSquashed)) {
    const preferredTarget =
      getEffectiveParent("pr-105", nextSquashed) ??
      beforeActive.filter((id) => id !== "pr-105").at(-1) ??
      null
    if (preferredTarget) {
      nextSquashed["pr-105"] = preferredTarget
      squashAdded = { sourceId: "pr-105", targetId: preferredTarget }
    }
  }

  const nextOrder = computeTopologicalOrder(order, nextSquashed)
  const afterActive = computeActiveOrder(nextOrder, nextSquashed)
  const beforeWithoutSquashed = beforeActive.filter(
    (id) => !(id in nextSquashed)
  )

  const movedIds = afterActive.filter(
    (id, index) => beforeWithoutSquashed[index] !== id
  )
  const fixedRebaseIds = afterActive.filter(
    (id) => beforeHealth[id]?.needsRebase
  )
  const orderChanged =
    movedIds.length > 0 ||
    nextOrder.some((id, idx) => normalizeOrder(order)[idx] !== id)

  return {
    nextOrder,
    nextSquashed,
    orderChanged,
    squashAdded,
    movedIds,
    fixedRebaseIds,
    hasChanges: orderChanged || squashAdded !== null,
  }
}
