export type StreamPhase =
  | "dormant"
  | "listening"
  | "thinking"
  | "streaming"
  | "approval"
  | "complete"
  | "rejected"

export type ApprovalMode = "auto" | "gate" | "confirm-hold"

export type ToolKind = "read_file" | "edit_file" | "run_tests" | "verify_build" | "deploy_edge"

export type DiffLine = {
  readonly id: string
  readonly kind: "ctx" | "del" | "add" | "meta"
  readonly text: string
}

export type ToolCallSpec = {
  readonly id: string
  readonly tool: ToolKind
  readonly target: string
  readonly summary: string
  readonly durationMs: number
  readonly badge: string
  readonly outputKind: "diff" | "log"
  readonly lines: readonly DiffLine[]
}

export type StreamScenario = {
  readonly id: string
  readonly prompt: string
  readonly chipLabel: string
  readonly chipTag: string
  readonly reasoning: string
  readonly approvalMode: ApprovalMode
  readonly approvalTitle?: string
  readonly approvalDetail?: string
  readonly confirmMessage?: string
  readonly holdLabel?: string
  readonly completeHeadline: string
  readonly completeMeta: string
  readonly tools: readonly ToolCallSpec[]
}

export const INITIAL_PROMPT_HISTORY: readonly string[] = [
  "Audit focus recovery on modal dismissal",
  "Benchmark roving tabindex latency across 200 rows",
]

export const STREAM_SCENARIOS: readonly StreamScenario[] = [
  {
    id: "kanban-drag-race",
    prompt: "Fix pointer-drag race in Kanban",
    chipLabel: "Fix pointer-drag race in Kanban",
    chipTag: "Auto-Verify",
    reasoning:
      "Inspecting pointerdown capture order between transfer drag and horizontal swipe lock...",
    approvalMode: "auto",
    completeHeadline: "Verified · Drag race eliminated",
    completeMeta: "4 tools · 1 file patched · 18/18 tests passing",
    tools: [
      {
        id: "kb-read",
        tool: "read_file",
        target: "src/demos/05-liquid-kanban/liquid-kanban.ts",
        summary: "Read pointer capture & swipe arbitration (lines 118–214)",
        durationMs: 520,
        badge: "96 lines",
        outputKind: "log",
        lines: [
          { id: "kb-r1", kind: "meta", text: "file: src/demos/05-liquid-kanban/liquid-kanban.ts:118-214" },
          { id: "kb-r2", kind: "ctx", text: "142  const swipe = createSwipeActions(context, { threshold: 12 })" },
          { id: "kb-r3", kind: "del", text: "158  // race: swipe captures pointermove before drag axis settles" },
          { id: "kb-r4", kind: "ctx", text: "174  const transfer = createTransfer(context, { slot: 'card' })" },
        ],
      },
      {
        id: "kb-edit",
        tool: "edit_file",
        target: "src/demos/05-liquid-kanban/liquid-kanban.ts",
        summary: "Guard swipe activation with directional ratio |dx| > 2 * |dy|",
        durationMs: 740,
        badge: "+7 −3",
        outputKind: "diff",
        lines: [
          { id: "kb-e1", kind: "meta", text: "@@ -154,9 +154,13 @@ bindCardGesture" },
          { id: "kb-e2", kind: "del", text: "-  if (Math.abs(dx) > 12) {" },
          { id: "kb-e3", kind: "del", text: "-    swipe.start(event)" },
          { id: "kb-e4", kind: "del", text: "-  }" },
          { id: "kb-e5", kind: "add", text: "+  const horizontalIntent = Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 2" },
          { id: "kb-e6", kind: "add", text: "+  if (horizontalIntent && !transfer.isDragging()) {" },
          { id: "kb-e7", kind: "add", text: "+    swipe.start(event)" },
          { id: "kb-e8", kind: "add", text: "+    return" },
          { id: "kb-e9", kind: "add", text: "+  }" },
          { id: "kb-e10", kind: "ctx", text: "   transfer.move(event)" },
        ],
      },
      {
        id: "kb-test",
        tool: "run_tests",
        target: "vitest run src/demos/05-liquid-kanban/",
        summary: "Execute drag-transfer & swipe regression suite",
        durationMs: 780,
        badge: "18/18 pass",
        outputKind: "log",
        lines: [
          { id: "kb-t1", kind: "meta", text: "$ pnpm vitest run src/demos/05-liquid-kanban/" },
          { id: "kb-t2", kind: "add", text: "✓ moves card across lanes without firing swipe action (41ms)" },
          { id: "kb-t3", kind: "add", text: "✓ clears drag and swipe state cleanly on pointercancel (19ms)" },
          { id: "kb-t4", kind: "ctx", text: "Test Files  1 passed (1)  |  Tests  18 passed (18)" },
        ],
      },
      {
        id: "kb-verify",
        tool: "verify_build",
        target: "tsc --noEmit -p tsconfig.app.json",
        summary: "Verify strict TypeScript diagnostics",
        durationMs: 440,
        badge: "0 errors",
        outputKind: "log",
        lines: [
          { id: "kb-v1", kind: "meta", text: "$ pnpm exec tsc --noEmit -p tsconfig.app.json" },
          { id: "kb-v2", kind: "add", text: "✓ 0 type errors · 0 unused locals · clean strict check" },
        ],
      },
    ],
  },
  {
    id: "oauth-pkce-migration",
    prompt: "Migrate OAuth to PKCE + Tests",
    chipLabel: "Migrate OAuth to PKCE + Tests",
    chipTag: "Approval Gate",
    reasoning:
      "Replacing implicit token exchange with SHA-256 S256 code verifier and state nonce checks...",
    approvalMode: "gate",
    approvalTitle: "Human Approval Gate · OAuth PKCE Patch",
    approvalDetail:
      "2 files modified (+34 −19). Review token verifier patch and hold to apply.",
    holdLabel: "Hold to Approve",
    completeHeadline: "Approved · PKCE migration applied",
    completeMeta: "4 tools · S256 verifier active · 24/24 auth tests green",
    tools: [
      {
        id: "oa-read",
        tool: "read_file",
        target: "src/auth/oauth-session.ts",
        summary: "Inspect current authorization code exchange flow",
        durationMs: 500,
        badge: "148 lines",
        outputKind: "log",
        lines: [
          { id: "oa-r1", kind: "meta", text: "file: src/auth/oauth-session.ts:34-92" },
          { id: "oa-r2", kind: "del", text: "48  params.set('response_type', 'token') // legacy implicit flow" },
          { id: "oa-r3", kind: "ctx", text: "61  const state = crypto.randomUUID()" },
        ],
      },
      {
        id: "oa-edit-client",
        tool: "edit_file",
        target: "src/auth/pkce-challenge.ts",
        summary: "Generate 64-byte verifier and base64url SHA-256 S256 challenge",
        durationMs: 720,
        badge: "+22 −4",
        outputKind: "diff",
        lines: [
          { id: "oa-e1", kind: "meta", text: "@@ -12,6 +12,14 @@ createAuthorizationUrl" },
          { id: "oa-e2", kind: "del", text: "-  params.set('response_type', 'token')" },
          { id: "oa-e3", kind: "add", text: "+  const verifier = randomBase64Url(64)" },
          { id: "oa-e4", kind: "add", text: "+  const challenge = await sha256Base64Url(verifier)" },
          { id: "oa-e5", kind: "add", text: "+  params.set('response_type', 'code')" },
          { id: "oa-e6", kind: "add", text: "+  params.set('code_challenge', challenge)" },
          { id: "oa-e7", kind: "add", text: "+  params.set('code_challenge_method', 'S256')" },
        ],
      },
      {
        id: "oa-edit-exchange",
        tool: "edit_file",
        target: "src/auth/oauth-session.ts",
        summary: "Send code_verifier on token exchange and validate state nonce",
        durationMs: 640,
        badge: "+12 −15",
        outputKind: "diff",
        lines: [
          { id: "oa-x1", kind: "meta", text: "@@ -76,7 +76,11 @@ exchangeToken" },
          { id: "oa-x2", kind: "del", text: "-  body.set('client_secret', config.clientSecret)" },
          { id: "oa-x3", kind: "add", text: "+  if (receivedState !== expectedState) throw new Error('State mismatch')" },
          { id: "oa-x4", kind: "add", text: "+  body.set('code_verifier', storedVerifier)" },
        ],
      },
      {
        id: "oa-tests",
        tool: "run_tests",
        target: "vitest run src/auth/",
        summary: "Run PKCE verifier, replay rejection, and state-mismatch tests",
        durationMs: 700,
        badge: "24/24 pass",
        outputKind: "log",
        lines: [
          { id: "oa-t1", kind: "meta", text: "$ pnpm vitest run src/auth/" },
          { id: "oa-t2", kind: "add", text: "✓ verifies S256 digest matches RFC 7636 test vector (14ms)" },
          { id: "oa-t3", kind: "add", text: "✓ rejects tampered state nonce and single-use replay (22ms)" },
          { id: "oa-t4", kind: "ctx", text: "Test Files  3 passed (3)  |  Tests  24 passed (24)" },
        ],
      },
    ],
  },
  {
    id: "deploy-prod-hotfix",
    prompt: "Deploy Hotfix to Production",
    chipLabel: "Deploy Hotfix to Production",
    chipTag: "Hold · Confirm",
    reasoning:
      "Preparing hotfix v2.4.1 canary bundle, verifying edge health, and arming production sign-off gate...",
    approvalMode: "confirm-hold",
    approvalTitle: "Production Deploy Gate · Hotfix v2.4.1",
    approvalDetail:
      "Targets 14 edge regions · zero-downtime canary rollout. Requires human sign-off.",
    confirmMessage: "Deploy hotfix v2.4.1 to production edge cluster?",
    holdLabel: "Hold to Ship",
    completeHeadline: "Shipped · Hotfix v2.4.1 live on edge",
    completeMeta: "3 preflight tools · 14/14 regions healthy · 0% error delta",
    tools: [
      {
        id: "dp-read",
        tool: "read_file",
        target: "deploy/canary-manifest.json",
        summary: "Load active cluster topology and rollback checkpoint",
        durationMs: 480,
        badge: "14 regions",
        outputKind: "log",
        lines: [
          { id: "dp-r1", kind: "meta", text: "manifest: deploy/canary-manifest.json" },
          { id: "dp-r2", kind: "ctx", text: "release: v2.4.1-hotfix  |  baseline: v2.4.0  |  canary: 10%" },
          { id: "dp-r3", kind: "add", text: "✓ rollback snapshot sha256:9f4c...d18a verified" },
        ],
      },
      {
        id: "dp-edit",
        tool: "edit_file",
        target: "src/edge/session-guard.ts",
        summary: "Patch null-deref on expired refresh cookie in edge worker",
        durationMs: 660,
        badge: "+5 −2",
        outputKind: "diff",
        lines: [
          { id: "dp-e1", kind: "meta", text: "@@ -41,5 +41,8 @@ verifyEdgeCookie" },
          { id: "dp-e2", kind: "del", text: "-  return decodeSession(cookie.value)" },
          { id: "dp-e3", kind: "add", text: "+  if (!cookie || cookie.expiresAt <= Date.now()) {" },
          { id: "dp-e4", kind: "add", text: "+    return { valid: false, reason: 'expired' }" },
          { id: "dp-e5", kind: "add", text: "+  }" },
          { id: "dp-e6", kind: "add", text: "+  return decodeSession(cookie.value)" },
        ],
      },
      {
        id: "dp-test",
        tool: "run_tests",
        target: "vitest run src/edge/session-guard.test.ts",
        summary: "Run smoke checks and edge latency budget assertions",
        durationMs: 640,
        badge: "12/12 pass",
        outputKind: "log",
        lines: [
          { id: "dp-t1", kind: "meta", text: "$ pnpm vitest run src/edge/session-guard.test.ts" },
          { id: "dp-t2", kind: "add", text: "✓ handles expired cookie without throwing 500 (9ms)" },
          { id: "dp-t3", kind: "add", text: "✓ p99 middleware budget 1.8ms < 5.0ms ceiling (11ms)" },
        ],
      },
    ],
  },
]

export function resolveScenarioForPrompt(rawPrompt: string): StreamScenario {
  const normalized = rawPrompt.trim().toLowerCase()
  const exact = STREAM_SCENARIOS.find(
    (scenario) =>
      scenario.prompt.toLowerCase() === normalized ||
      scenario.id === normalized
  )
  if (exact) return exact

  if (normalized.includes("deploy") || normalized.includes("hotfix") || normalized.includes("prod")) {
    return {
      ...STREAM_SCENARIOS[2],
      prompt: rawPrompt.trim(),
    }
  }
  if (normalized.includes("oauth") || normalized.includes("pkce") || normalized.includes("auth")) {
    return {
      ...STREAM_SCENARIOS[1],
      prompt: rawPrompt.trim(),
    }
  }
  if (normalized.includes("kanban") || normalized.includes("drag") || normalized.includes("pointer")) {
    return {
      ...STREAM_SCENARIOS[0],
      prompt: rawPrompt.trim(),
    }
  }

  const clean = rawPrompt.trim()
  const slug = clean
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28) || "custom-task"

  return {
    id: `custom-${slug}`,
    prompt: clean,
    chipLabel: clean,
    chipTag: "Custom Run",
    reasoning: `Analyzing workspace graph and planning minimal patch for "${clean}"...`,
    approvalMode: "auto",
    completeHeadline: "Verified · Task completed cleanly",
    completeMeta: "3 tools · 1 file updated · checks passing",
    tools: [
      {
        id: `${slug}-read`,
        tool: "read_file",
        target: `src/modules/${slug}.ts`,
        summary: `Locate relevant symbols for "${clean}"`,
        durationMs: 460,
        badge: "64 lines",
        outputKind: "log",
        lines: [
          { id: `${slug}-r1`, kind: "meta", text: `file: src/modules/${slug}.ts:1-64` },
          { id: `${slug}-r2`, kind: "ctx", text: "14  export function executePipeline(input: Payload) {" },
          { id: `${slug}-r3`, kind: "add", text: "✓ isolated target handler with zero circular imports" },
        ],
      },
      {
        id: `${slug}-edit`,
        tool: "edit_file",
        target: `src/modules/${slug}.ts`,
        summary: "Apply scoped fix with strict boundary guard",
        durationMs: 680,
        badge: "+4 −1",
        outputKind: "diff",
        lines: [
          { id: `${slug}-e1`, kind: "meta", text: `@@ -22,4 +22,7 @@ ${slug}` },
          { id: `${slug}-e2`, kind: "del", text: "-  return commitResult(input)" },
          { id: `${slug}-e3`, kind: "add", text: "+  const normalized = sanitizePayload(input)" },
          { id: `${slug}-e4`, kind: "add", text: "+  return commitResult(normalized)" },
        ],
      },
      {
        id: `${slug}-test`,
        tool: "run_tests",
        target: `vitest run src/modules/${slug}.test.ts`,
        summary: "Verify unit tests and strict typecheck",
        durationMs: 560,
        badge: "9/9 pass",
        outputKind: "log",
        lines: [
          { id: `${slug}-t1`, kind: "meta", text: `$ pnpm vitest run src/modules/${slug}.test.ts` },
          { id: `${slug}-t2`, kind: "add", text: "✓ passes all assertions with 0 warnings (28ms)" },
        ],
      },
    ],
  }
}

export const ACOUSTIC_BAR_IDS: readonly string[] = [
  "w1",
  "w2",
  "w3",
  "w4",
  "w5",
  "w6",
  "w7",
  "w8",
  "w9",
  "w10",
  "w11",
  "w12",
]
