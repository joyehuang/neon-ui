export type HunkId =
  | "session-ttl"
  | "token-refresh-guard"
  | "error-telemetry"
  | "export-surface"

export type HunkKey =
  | "sessionTtl"
  | "tokenRefreshGuard"
  | "errorTelemetry"
  | "exportSurface"

export type ZipperPosition = "current" | "both" | "incoming"
export type BothOrder = "current-first" | "incoming-first"

export type HunkResolution =
  | "unresolved"
  | "current"
  | "both:current-first"
  | "both:incoming-first"
  | "incoming"
  | "semantic"

export type HunkResolutions = Record<HunkId, HunkResolution>

export type ConflictHunk = {
  readonly id: HunkId
  readonly key: HunkKey
  readonly index: number
  readonly title: string
  readonly shortLabel: string
  readonly range: string
  readonly summary: string
  readonly currentLines: readonly string[]
  readonly incomingLines: readonly string[]
  readonly semanticLines: readonly string[]
  readonly semanticNote: string
}

export type FileSegment =
  | {
      readonly kind: "context"
      readonly id: string
      readonly lines: readonly string[]
    }
  | {
      readonly kind: "conflict"
      readonly hunkId: HunkId
    }

export type MergedLineOrigin =
  | "context"
  | "unresolved"
  | "current"
  | "incoming"
  | "semantic"

export type MergedOutputLine = {
  readonly id: string
  readonly lineNumber: number
  readonly text: string
  readonly origin: MergedLineOrigin
  readonly hunkId?: HunkId
  readonly staged?: boolean
}

export const HUNK_IDS: readonly HunkId[] = [
  "session-ttl",
  "token-refresh-guard",
  "error-telemetry",
  "export-surface",
] as const

export const HUNK_KEYS: readonly HunkKey[] = [
  "sessionTtl",
  "tokenRefreshGuard",
  "errorTelemetry",
  "exportSurface",
] as const

export const HUNK_ID_TO_KEY: Record<HunkId, HunkKey> = {
  "session-ttl": "sessionTtl",
  "token-refresh-guard": "tokenRefreshGuard",
  "error-telemetry": "errorTelemetry",
  "export-surface": "exportSurface",
}

export const HUNK_KEY_TO_ID: Record<HunkKey, HunkId> = {
  sessionTtl: "session-ttl",
  tokenRefreshGuard: "token-refresh-guard",
  errorTelemetry: "error-telemetry",
  exportSurface: "export-surface",
}

export const CONFLICT_HUNKS: readonly ConflictHunk[] = [
  {
    id: "session-ttl",
    key: "sessionTtl",
    index: 1,
    title: "Hunk 1: Session TTL",
    shortLabel: "Session TTL",
    range: "L06–L10",
    summary: "Sliding production expiry vs strict 15m PKCE refresh leeway",
    currentLines: [
      "export const SESSION_TTL_MS = 1000 * 60 * 30",
      "export const SLIDING_EXTENSION_MS = 1000 * 60 * 10",
      "export const MAX_SESSION_LIFETIME_MS = 1000 * 60 * 60 * 12",
    ],
    incomingLines: [
      "export const SESSION_TTL_MS = 1000 * 60 * 15",
      "export const REFRESH_LEEWAY_MS = 1000 * 90",
      "export const CLOCK_SKEW_TOLERANCE_MS = 1000 * 5",
    ],
    semanticLines: [
      "export const SESSION_TTL_MS = 1000 * 60 * 15",
      "export const SLIDING_EXTENSION_MS = 1000 * 60 * 10",
      "export const REFRESH_LEEWAY_MS = 1000 * 90",
      "export const CLOCK_SKEW_TOLERANCE_MS = 1000 * 5",
      "export const MAX_SESSION_LIFETIME_MS = 1000 * 60 * 60 * 12",
    ],
    semanticNote:
      "Pairs 15m strict access TTL + PKCE leeway with sliding extension cap.",
  },
  {
    id: "token-refresh-guard",
    key: "tokenRefreshGuard",
    index: 2,
    title: "Hunk 2: Token Refresh Guard",
    shortLabel: "Token Refresh Guard",
    range: "L18–L24",
    summary: "Hard expiry revocation vs single-flight PKCE token rotation",
    currentLines: [
      "  if (Date.now() > session.expiresAt) {",
      '    await revokeSession(session.id, "expired")',
      "    return null",
      "  }",
    ],
    incomingLines: [
      "  if (Date.now() + REFRESH_LEEWAY_MS >= session.expiresAt) {",
      "    inflightRefresh ??= rotateRefreshToken(session.refreshToken)",
      "    return inflightRefresh.finally(() => { inflightRefresh = null })",
      "  }",
    ],
    semanticLines: [
      "  const now = Date.now()",
      "  if (now > session.expiresAt + CLOCK_SKEW_TOLERANCE_MS) {",
      '    await revokeSession(session.id, "expired")',
      "    return null",
      "  }",
      "  if (now + REFRESH_LEEWAY_MS >= session.expiresAt) {",
      "    inflightRefresh ??= rotateRefreshToken(session.refreshToken)",
      "    return inflightRefresh.finally(() => { inflightRefresh = null })",
      "  }",
    ],
    semanticNote:
      "Revokes hard-expired sessions first, then single-flights near-expiry rotation.",
  },
  {
    id: "error-telemetry",
    key: "errorTelemetry",
    index: 3,
    title: "Hunk 3: Error Telemetry",
    shortLabel: "Error Telemetry",
    range: "L29–L34",
    summary: "Structured audit logger warning vs grouped Sentry fingerprint",
    currentLines: [
      '    logger.warn("auth.session.rejected", {',
      "      sessionId: session.id,",
      "      reason: err.code,",
      "    })",
    ],
    incomingLines: [
      "    telemetry.captureException(err, {",
      '      tags: { module: "auth-session", flow: "pkce-refresh" },',
      '      fingerprint: ["auth-refresh", err.code],',
      "    })",
    ],
    semanticLines: [
      '    logger.warn("auth.session.rejected", {',
      "      sessionId: session.id,",
      "      reason: err.code,",
      "    })",
      "    telemetry.captureException(err, {",
      '      tags: { module: "auth-session", flow: "pkce-refresh" },',
      '      fingerprint: ["auth-refresh", err.code],',
      "    })",
    ],
    semanticNote:
      "Retains audit log line while emitting grouped PKCE exception telemetry.",
  },
  {
    id: "export-surface",
    key: "exportSurface",
    index: 4,
    title: "Hunk 4: Export Surface",
    shortLabel: "Export Surface",
    range: "L40–L43",
    summary: "Existing revocation API vs new PKCE rotation helpers & types",
    currentLines: [
      "export { resolveAuthSession, revokeSession }",
      "export type { AuthSession, SessionFailureCode }",
    ],
    incomingLines: [
      "export { resolveAuthSession, rotateRefreshToken, clearRefreshLock }",
      "export type { AuthSession, RefreshResult }",
    ],
    semanticLines: [
      "export { resolveAuthSession, revokeSession, rotateRefreshToken, clearRefreshLock }",
      "export type { AuthSession, SessionFailureCode, RefreshResult }",
    ],
    semanticNote:
      "Unions runtime exports and TypeScript types without breaking callers.",
  },
] as const

export const HUNK_BY_ID: Record<HunkId, ConflictHunk> = {
  "session-ttl": CONFLICT_HUNKS[0],
  "token-refresh-guard": CONFLICT_HUNKS[1],
  "error-telemetry": CONFLICT_HUNKS[2],
  "export-surface": CONFLICT_HUNKS[3],
}

export const FILE_SEGMENTS: readonly FileSegment[] = [
  {
    kind: "context",
    id: "ctx-header",
    lines: [
      'import { logger } from "./logger"',
      'import { telemetry } from "./telemetry"',
      'import { revokeSession, rotateRefreshToken } from "./token-store"',
      'import type { AuthSession, RefreshResult, SessionFailureCode } from "./types"',
      "",
    ],
  },
  { kind: "conflict", hunkId: "session-ttl" },
  {
    kind: "context",
    id: "ctx-resolver",
    lines: [
      "",
      "let inflightRefresh: Promise<AuthSession | null> | null = null",
      "",
      "async function resolveAuthSession(session: AuthSession): Promise<AuthSession | null> {",
    ],
  },
  { kind: "conflict", hunkId: "token-refresh-guard" },
  {
    kind: "context",
    id: "ctx-try",
    lines: ["  try {", "    return await verifySessionSignature(session)", "  } catch (err) {"],
  },
  { kind: "conflict", hunkId: "error-telemetry" },
  {
    kind: "context",
    id: "ctx-catch-close",
    lines: ["    return null", "  }", "}", ""],
  },
  { kind: "conflict", hunkId: "export-surface" },
] as const

export const INITIAL_RESOLUTIONS: HunkResolutions = {
  "session-ttl": "unresolved",
  "token-refresh-guard": "unresolved",
  "error-telemetry": "unresolved",
  "export-surface": "unresolved",
}

export function isHunkId(value: string): value is HunkId {
  return (HUNK_IDS as readonly string[]).includes(value)
}

export function isHunkResolution(value: unknown): value is HunkResolution {
  return (
    value === "unresolved" ||
    value === "current" ||
    value === "both:current-first" ||
    value === "both:incoming-first" ||
    value === "incoming" ||
    value === "semantic"
  )
}

export function resolutionToDisplayMode(
  resolution: HunkResolution
): "unresolved" | "current" | "both" | "incoming" | "semantic" {
  if (resolution === "both:current-first" || resolution === "both:incoming-first") {
    return "both"
  }
  return resolution
}

export function resolutionToOrder(resolution: HunkResolution): BothOrder {
  return resolution === "both:incoming-first" ? "incoming-first" : "current-first"
}

export function resolutionToSliderValue(resolution: HunkResolution): number {
  if (resolution === "current") return 0
  if (resolution === "incoming") return 2
  return 1
}

export function resolutionToLabel(resolution: HunkResolution): string {
  switch (resolution) {
    case "unresolved":
      return "Unresolved"
    case "current":
      return "Current (HEAD)"
    case "both:current-first":
      return "Both (Current first)"
    case "both:incoming-first":
      return "Both (Incoming first)"
    case "incoming":
      return "Incoming (feature/auth)"
    case "semantic":
      return "AI Semantic Merge"
  }
}

export function countResolvedHunks(resolutions: HunkResolutions): number {
  let count = 0
  for (const id of HUNK_IDS) {
    if (resolutions[id] !== "unresolved") count += 1
  }
  return count
}

export function buildMergedOutput(
  resolutions: HunkResolutions,
  stagedHunks: ReadonlySet<HunkId> = new Set()
): MergedOutputLine[] {
  const output: MergedOutputLine[] = []
  let lineNumber = 1

  const pushLines = (
    lines: readonly string[],
    origin: MergedLineOrigin,
    prefix: string,
    hunkId?: HunkId,
    staged?: boolean
  ) => {
    for (let index = 0; index < lines.length; index += 1) {
      output.push({
        id: `${prefix}-${index}`,
        lineNumber,
        text: lines[index],
        origin,
        hunkId,
        staged,
      })
      lineNumber += 1
    }
  }

  for (const segment of FILE_SEGMENTS) {
    if (segment.kind === "context") {
      pushLines(segment.lines, "context", segment.id)
      continue
    }

    const hunk = HUNK_BY_ID[segment.hunkId]
    const resolution = resolutions[segment.hunkId]
    const isStaged = stagedHunks.has(segment.hunkId)

    if (resolution === "unresolved") {
      pushLines(
        [
          `<<<<<<< HEAD · Current (${hunk.shortLabel})`,
          ...hunk.currentLines,
          "=======",
          ...hunk.incomingLines,
          `>>>>>>> feature/auth · Incoming`,
        ],
        "unresolved",
        `${hunk.id}-unresolved`,
        hunk.id,
        false
      )
      continue
    }

    if (resolution === "current") {
      pushLines(hunk.currentLines, "current", `${hunk.id}-current`, hunk.id, isStaged)
      continue
    }

    if (resolution === "incoming") {
      pushLines(hunk.incomingLines, "incoming", `${hunk.id}-incoming`, hunk.id, isStaged)
      continue
    }

    if (resolution === "semantic") {
      pushLines(hunk.semanticLines, "semantic", `${hunk.id}-semantic`, hunk.id, isStaged)
      continue
    }

    if (resolution === "both:incoming-first") {
      pushLines(
        hunk.incomingLines,
        "incoming",
        `${hunk.id}-both-inc`,
        hunk.id,
        isStaged
      )
      pushLines(
        hunk.currentLines,
        "current",
        `${hunk.id}-both-cur`,
        hunk.id,
        isStaged
      )
      continue
    }

    pushLines(
      hunk.currentLines,
      "current",
      `${hunk.id}-both-cur`,
      hunk.id,
      isStaged
    )
    pushLines(
      hunk.incomingLines,
      "incoming",
      `${hunk.id}-both-inc`,
      hunk.id,
      isStaged
    )
  }

  return output
}
