import type { TreeItemData } from "@ui-sdk/react/tree"

export type FileTag = "TS" | "CSS" | "TEST"

export type NodeStatus = "clean" | "legacy" | "migrated"

export type TokenKind =
  | "kw"
  | "fn"
  | "str"
  | "type"
  | "num"
  | "comment"
  | "punct"
  | "plain"

export type CodeToken = {
  readonly kind: TokenKind
  readonly text: string
}

export type DiffLine = {
  readonly line: number
  readonly kind: "ctx" | "add" | "del"
  readonly tokens: readonly CodeToken[]
}

export type AstSymbol = {
  readonly name: string
  readonly kind: "fn" | "type" | "const" | "rule" | "test"
  readonly range: string
}

export type RepoFileSpec = {
  readonly value: string
  readonly label: string
  readonly parent: string
  readonly tag: FileTag
  readonly initialStatus: NodeStatus
  readonly deprecated?: boolean
  readonly migrationTarget?: boolean
  readonly additions: number
  readonly deletions: number
  readonly astNodeCount: number
  readonly astSummary: string
  readonly migratedSummary?: string
  readonly symbols: readonly AstSymbol[]
  readonly diffLines: readonly DiffLine[]
  readonly migratedDiffLines?: readonly DiffLine[]
}

export type RepoNode = {
  readonly value: string
  readonly label: string
  readonly kind: "folder" | "file"
  readonly parent: string | null
  readonly children?: readonly RepoNode[]
}

const t = (kind: TokenKind, text: string): CodeToken => ({ kind, text })

export const INITIAL_EXPANDED: readonly string[] = [
  "packages",
  "apps",
  "apps/web",
]

export const DEFAULT_SELECTED_FILE = "apps/web/workbench.tsx"

export const BURIED_LEGACY_TARGETS: readonly string[] = [
  "legacy/adapters/xml-bridge.ts",
  "legacy/adapters/v1-client.ts",
  "legacy/adapters/dom-shim.ts",
]

export const DEPRECATED_PRUNE_TARGET = "legacy/adapters/polyfill.ts"

export const INITIAL_TREE: readonly RepoNode[] = [
  {
    value: "packages",
    label: "packages",
    kind: "folder",
    parent: null,
    children: [
      {
        value: "packages/core",
        label: "core",
        kind: "folder",
        parent: "packages",
        children: [
          {
            value: "packages/core/router.ts",
            label: "router.ts",
            kind: "file",
            parent: "packages/core",
          },
          {
            value: "packages/core/tokens.css",
            label: "tokens.css",
            kind: "file",
            parent: "packages/core",
          },
          {
            value: "packages/core/focus-ring.test.ts",
            label: "focus-ring.test.ts",
            kind: "file",
            parent: "packages/core",
          },
        ],
      },
    ],
  },
  {
    value: "apps",
    label: "apps",
    kind: "folder",
    parent: null,
    children: [
      {
        value: "apps/web",
        label: "web",
        kind: "folder",
        parent: "apps",
        children: [
          {
            value: "apps/web/workbench.tsx",
            label: "workbench.tsx",
            kind: "file",
            parent: "apps/web",
          },
          {
            value: "apps/web/editorial.css",
            label: "editorial.css",
            kind: "file",
            parent: "apps/web",
          },
          {
            value: "apps/web/workbench.test.tsx",
            label: "workbench.test.tsx",
            kind: "file",
            parent: "apps/web",
          },
        ],
      },
    ],
  },
  {
    value: "services",
    label: "services",
    kind: "folder",
    parent: null,
    children: [
      {
        value: "services/edge",
        label: "edge",
        kind: "folder",
        parent: "services",
        children: [
          {
            value: "services/edge/cache-worker.ts",
            label: "cache-worker.ts",
            kind: "file",
            parent: "services/edge",
          },
          {
            value: "services/edge/headers.test.ts",
            label: "headers.test.ts",
            kind: "file",
            parent: "services/edge",
          },
        ],
      },
    ],
  },
  {
    value: "legacy",
    label: "legacy",
    kind: "folder",
    parent: null,
    children: [
      {
        value: "legacy/adapters",
        label: "adapters",
        kind: "folder",
        parent: "legacy",
        children: [
          {
            value: "legacy/adapters/polyfill.ts",
            label: "polyfill.ts",
            kind: "file",
            parent: "legacy/adapters",
          },
          {
            value: "legacy/adapters/xml-bridge.ts",
            label: "xml-bridge.ts",
            kind: "file",
            parent: "legacy/adapters",
          },
          {
            value: "legacy/adapters/v1-client.ts",
            label: "v1-client.ts",
            kind: "file",
            parent: "legacy/adapters",
          },
          {
            value: "legacy/adapters/dom-shim.ts",
            label: "dom-shim.ts",
            kind: "file",
            parent: "legacy/adapters",
          },
          {
            value: "legacy/adapters/adapters.test.ts",
            label: "adapters.test.ts",
            kind: "file",
            parent: "legacy/adapters",
          },
        ],
      },
    ],
  },
]

export const FILE_SPECS: Record<string, RepoFileSpec> = {
  "packages/core/router.ts": {
    value: "packages/core/router.ts",
    label: "router.ts",
    parent: "packages/core",
    tag: "TS",
    initialStatus: "clean",
    additions: 14,
    deletions: 9,
    astNodeCount: 84,
    astSummary: "Typed segment matcher with deterministic outlet resolution.",
    symbols: [
      { name: "createRouter", kind: "fn", range: "L12–L38" },
      { name: "matchSegment", kind: "fn", range: "L40–L59" },
      { name: "RouteManifest", kind: "type", range: "L4–L10" },
    ],
    diffLines: [
      {
        line: 12,
        kind: "ctx",
        tokens: [
          t("kw", "export function "),
          t("fn", "createRouter"),
          t("punct", "("),
          t("plain", "routes"),
          t("punct", ": "),
          t("type", "readonly RouteManifest[]"),
          t("punct", ") {"),
        ],
      },
      {
        line: 13,
        kind: "del",
        tokens: [
          t("plain", "  "),
          t("kw", "const "),
          t("plain", "index = routes."),
          t("fn", "find"),
          t("punct", "(("),
          t("plain", "r"),
          t("punct", ") => "),
          t("plain", "r.regex."),
          t("fn", "test"),
          t("punct", "(path))"),
        ],
      },
      {
        line: 13,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "const "),
          t("plain", "radix = "),
          t("fn", "compileSegmentTree"),
          t("punct", "(routes)"),
        ],
      },
      {
        line: 14,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "return "),
          t("punct", "{ "),
          t("fn", "resolve"),
          t("punct", ": ("),
          t("plain", "path"),
          t("punct", ": "),
          t("type", "string"),
          t("punct", ") => "),
          t("fn", "matchSegment"),
          t("punct", "(radix, path) }"),
        ],
      },
      {
        line: 15,
        kind: "ctx",
        tokens: [t("punct", "}")],
      },
      {
        line: 16,
        kind: "ctx",
        tokens: [
          t("comment", "// Zero-allocation AST path lookup · O(depth)"),
        ],
      },
    ],
  },
  "packages/core/tokens.css": {
    value: "packages/core/tokens.css",
    label: "tokens.css",
    parent: "packages/core",
    tag: "CSS",
    initialStatus: "clean",
    additions: 9,
    deletions: 3,
    astNodeCount: 42,
    astSummary: "Editorial warm-stone surface tokens layered above @ui-sdk.",
    symbols: [
      { name: "@layer ui-sdk", kind: "rule", range: "L1–L2" },
      { name: "--surface-ground", kind: "const", range: "L5" },
      { name: "--focus-ring", kind: "const", range: "L11" },
    ],
    diffLines: [
      {
        line: 1,
        kind: "ctx",
        tokens: [t("kw", "@layer "), t("type", "ui-sdk"), t("punct", ";")],
      },
      {
        line: 4,
        kind: "ctx",
        tokens: [t("type", ":root"), t("punct", " {")],
      },
      {
        line: 5,
        kind: "del",
        tokens: [t("plain", "  --surface-ground: "), t("str", "#ffffff"), t("punct", ";")],
      },
      {
        line: 5,
        kind: "add",
        tokens: [t("plain", "  --surface-ground: "), t("str", "#f3f2ee"), t("punct", ";")],
      },
      {
        line: 6,
        kind: "add",
        tokens: [t("plain", "  --focus-ring: "), t("str", "#111111"), t("punct", ";")],
      },
      {
        line: 7,
        kind: "ctx",
        tokens: [t("punct", "}")],
      },
    ],
  },
  "packages/core/focus-ring.test.ts": {
    value: "packages/core/focus-ring.test.ts",
    label: "focus-ring.test.ts",
    parent: "packages/core",
    tag: "TEST",
    initialStatus: "clean",
    additions: 21,
    deletions: 4,
    astNodeCount: 57,
    astSummary: "Asserts sibling focus recovery with zero drops to document.body.",
    symbols: [
      { name: "recovers sibling on prune", kind: "test", range: "L8–L26" },
      { name: "keeps single tab stop", kind: "test", range: "L28–L41" },
    ],
    diffLines: [
      {
        line: 8,
        kind: "ctx",
        tokens: [
          t("fn", "test"),
          t("punct", "("),
          t("str", "\"recovers sibling focus on delete\""),
          t("punct", ", "),
          t("kw", "async "),
          t("punct", "() => {"),
        ],
      },
      {
        line: 9,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "await "),
          t("plain", "user."),
          t("fn", "keyboard"),
          t("punct", "("),
          t("str", "\"{Delete}\""),
          t("punct", ")"),
        ],
      },
      {
        line: 10,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("fn", "expect"),
          t("punct", "(document.activeElement).not."),
          t("fn", "toBe"),
          t("punct", "(document.body)"),
        ],
      },
      {
        line: 11,
        kind: "ctx",
        tokens: [t("punct", "})")],
      },
    ],
  },
  "apps/web/workbench.tsx": {
    value: "apps/web/workbench.tsx",
    label: "workbench.tsx",
    parent: "apps/web",
    tag: "TS",
    initialStatus: "clean",
    additions: 11,
    deletions: 5,
    astNodeCount: 112,
    astSummary: "Dual-pane AST inspector wired to @ui-sdk/react/tree controller.",
    symbols: [
      { name: "WorkbenchPane", kind: "fn", range: "L18–L64" },
      { name: "useTreeController", kind: "fn", range: "L22–L29" },
      { name: "FocusTelemetry", kind: "type", range: "L6–L15" },
    ],
    diffLines: [
      {
        line: 18,
        kind: "ctx",
        tokens: [
          t("kw", "export function "),
          t("fn", "WorkbenchPane"),
          t("punct", "() {"),
        ],
      },
      {
        line: 19,
        kind: "del",
        tokens: [
          t("plain", "  "),
          t("kw", "const "),
          t("plain", "[openIds, setOpenIds] = "),
          t("fn", "useState"),
          t("punct", "([]), "),
          t("comment", "// drops focus"),
        ],
      },
      {
        line: 19,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "const "),
          t("plain", "[tree] = "),
          t("fn", "useState"),
          t("punct", "(() => "),
          t("fn", "createTreeController"),
          t("punct", "())"),
        ],
      },
      {
        line: 20,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "return "),
          t("punct", "<"),
          t("type", "Tree "),
          t("plain", "controller"),
          t("punct", "={tree} "),
          t("plain", "activation"),
          t("punct", "="),
          t("str", "\"automatic\""),
          t("punct", " />"),
        ],
      },
      {
        line: 21,
        kind: "ctx",
        tokens: [t("punct", "}")],
      },
    ],
  },
  "apps/web/editorial.css": {
    value: "apps/web/editorial.css",
    label: "editorial.css",
    parent: "apps/web",
    tag: "CSS",
    initialStatus: "clean",
    additions: 8,
    deletions: 2,
    astNodeCount: 36,
    astSummary: "Hairline split-pane layout with spring-rotated tree chevrons.",
    symbols: [
      { name: ".workspace-grid", kind: "rule", range: "L3–L9" },
      { name: "[data-slot=\"tree-indicator\"]", kind: "rule", range: "L14–L21" },
    ],
    diffLines: [
      {
        line: 14,
        kind: "ctx",
        tokens: [t("type", "[data-slot=\"tree-indicator\"]"), t("punct", " {")],
      },
      {
        line: 15,
        kind: "del",
        tokens: [t("plain", "  transition: "), t("str", "transform 100ms linear"), t("punct", ";")],
      },
      {
        line: 15,
        kind: "add",
        tokens: [
          t("plain", "  transition: "),
          t("str", "rotate 210ms cubic-bezier(0.22, 1.24, 0.36, 1)"),
          t("punct", ";"),
        ],
      },
      {
        line: 16,
        kind: "ctx",
        tokens: [t("punct", "}")],
      },
    ],
  },
  "apps/web/workbench.test.tsx": {
    value: "apps/web/workbench.test.tsx",
    label: "workbench.test.tsx",
    parent: "apps/web",
    tag: "TEST",
    initialStatus: "clean",
    additions: 16,
    deletions: 0,
    astNodeCount: 64,
    astSummary: "Verifies Arrow key expansion, typeahead jump, and agent batch.",
    symbols: [
      { name: "expands with ArrowRight", kind: "test", range: "L10–L22" },
      { name: "agent migrates buried tree", kind: "test", range: "L24–L46" },
    ],
    diffLines: [
      {
        line: 24,
        kind: "ctx",
        tokens: [
          t("fn", "test"),
          t("punct", "("),
          t("str", "\"1-call agent expands collapsed legacy tree\""),
          t("punct", ", "),
          t("kw", "async "),
          t("punct", "() => {"),
        ],
      },
      {
        line: 25,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "const "),
          t("plain", "res = "),
          t("kw", "await "),
          t("plain", "agent."),
          t("fn", "act"),
          t("punct", "({ steps })"),
        ],
      },
      {
        line: 26,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("fn", "expect"),
          t("punct", "(res.ok)."),
          t("fn", "toBe"),
          t("punct", "("),
          t("kw", "true"),
          t("punct", ")"),
        ],
      },
      {
        line: 27,
        kind: "ctx",
        tokens: [t("punct", "})")],
      },
    ],
  },
  "services/edge/cache-worker.ts": {
    value: "services/edge/cache-worker.ts",
    label: "cache-worker.ts",
    parent: "services/edge",
    tag: "TS",
    initialStatus: "clean",
    additions: 13,
    deletions: 6,
    astNodeCount: 73,
    astSummary: "Edge stale-while-revalidate handler with typed CacheControl.",
    symbols: [
      { name: "handleEdgeRequest", kind: "fn", range: "L9–L34" },
      { name: "staleWhileRevalidate", kind: "fn", range: "L36–L52" },
    ],
    diffLines: [
      {
        line: 9,
        kind: "ctx",
        tokens: [
          t("kw", "export async function "),
          t("fn", "handleEdgeRequest"),
          t("punct", "("),
          t("plain", "req"),
          t("punct", ": "),
          t("type", "Request"),
          t("punct", ") {"),
        ],
      },
      {
        line: 10,
        kind: "del",
        tokens: [
          t("plain", "  "),
          t("kw", "const "),
          t("plain", "hit = "),
          t("kw", "await "),
          t("plain", "caches.default."),
          t("fn", "match"),
          t("punct", "(req.url)"),
        ],
      },
      {
        line: 10,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "const "),
          t("plain", "hit = "),
          t("kw", "await "),
          t("fn", "staleWhileRevalidate"),
          t("punct", "(req, "),
          t("num", "60"),
          t("punct", ")"),
        ],
      },
      {
        line: 11,
        kind: "ctx",
        tokens: [t("plain", "  "), t("kw", "return "), t("plain", "hit")],
      },
      {
        line: 12,
        kind: "ctx",
        tokens: [t("punct", "}")],
      },
    ],
  },
  "services/edge/headers.test.ts": {
    value: "services/edge/headers.test.ts",
    label: "headers.test.ts",
    parent: "services/edge",
    tag: "TEST",
    initialStatus: "clean",
    additions: 7,
    deletions: 2,
    astNodeCount: 38,
    astSummary: "Validates ETag and Vary parity across edge POP regions.",
    symbols: [
      { name: "preserves ETag digest", kind: "test", range: "L5–L17" },
    ],
    diffLines: [
      {
        line: 5,
        kind: "ctx",
        tokens: [
          t("fn", "test"),
          t("punct", "("),
          t("str", "\"preserves strong ETag\""),
          t("punct", ", () => {"),
        ],
      },
      {
        line: 6,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("fn", "expect"),
          t("punct", "(res.headers."),
          t("fn", "get"),
          t("punct", "("),
          t("str", "\"etag\""),
          t("punct", "))."),
          t("fn", "toMatch"),
          t("punct", "(/^\"[a-f0-9]+\"$/)"),
        ],
      },
      {
        line: 7,
        kind: "ctx",
        tokens: [t("punct", "})")],
      },
    ],
  },
  "legacy/adapters/polyfill.ts": {
    value: "legacy/adapters/polyfill.ts",
    label: "polyfill.ts",
    parent: "legacy/adapters",
    tag: "TS",
    initialStatus: "legacy",
    deprecated: true,
    additions: 0,
    deletions: 38,
    astNodeCount: 29,
    astSummary:
      "Deprecated global XHR shim · 0 live imports · safe to prune with Focus Recovery.",
    symbols: [
      { name: "installLegacyPolyfill", kind: "fn", range: "L1–L24" },
      { name: "patchGlobalObject", kind: "fn", range: "L26–L38" },
    ],
    diffLines: [
      {
        line: 1,
        kind: "del",
        tokens: [
          t("comment", "// @deprecated — zero remaining monorepo importers"),
        ],
      },
      {
        line: 2,
        kind: "del",
        tokens: [
          t("kw", "export function "),
          t("fn", "installLegacyPolyfill"),
          t("punct", "() {"),
        ],
      },
      {
        line: 3,
        kind: "del",
        tokens: [
          t("plain", "  "),
          t("kw", "if "),
          t("punct", "(!globalThis.fetch) "),
          t("fn", "patchGlobalObject"),
          t("punct", "()"),
        ],
      },
      {
        line: 4,
        kind: "del",
        tokens: [t("punct", "}")],
      },
      {
        line: 5,
        kind: "ctx",
        tokens: [
          t("comment", "// Press Delete or Archive Selected File to test sibling Focus Recovery"),
        ],
      },
    ],
  },
  "legacy/adapters/xml-bridge.ts": {
    value: "legacy/adapters/xml-bridge.ts",
    label: "xml-bridge.ts",
    parent: "legacy/adapters",
    tag: "TS",
    initialStatus: "legacy",
    migrationTarget: true,
    additions: 14,
    deletions: 9,
    astNodeCount: 68,
    astSummary:
      "Buried legacy XMLHttpRequest bridge awaiting typed fetch + AbortSignal AST rewrite.",
    migratedSummary:
      "Migrated to native fetch() with AbortSignal propagation and typed response stream.",
    symbols: [
      { name: "sendXmlPayload", kind: "fn", range: "L6–L28" },
      { name: "BridgeResponse", kind: "type", range: "L1–L4" },
    ],
    diffLines: [
      {
        line: 6,
        kind: "ctx",
        tokens: [
          t("kw", "export async function "),
          t("fn", "sendXmlPayload"),
          t("punct", "("),
          t("plain", "url"),
          t("punct", ": "),
          t("type", "string"),
          t("punct", ") {"),
        ],
      },
      {
        line: 7,
        kind: "del",
        tokens: [
          t("plain", "  "),
          t("kw", "const "),
          t("plain", "xhr = "),
          t("kw", "new "),
          t("type", "XMLHttpRequest"),
          t("punct", "()"),
        ],
      },
      {
        line: 8,
        kind: "del",
        tokens: [
          t("plain", "  xhr."),
          t("fn", "open"),
          t("punct", "("),
          t("str", "\"POST\""),
          t("punct", ", url, "),
          t("kw", "false"),
          t("punct", ")"),
        ],
      },
      {
        line: 7,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "const "),
          t("plain", "res = "),
          t("kw", "await "),
          t("fn", "fetch"),
          t("punct", "(url, { method: "),
          t("str", "\"POST\""),
          t("punct", ", signal })"),
        ],
      },
      {
        line: 8,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "return "),
          t("plain", "res."),
          t("fn", "json"),
          t("punct", "() "),
          t("kw", "as "),
          t("type", "Promise<BridgeResponse>"),
        ],
      },
      {
        line: 9,
        kind: "ctx",
        tokens: [t("punct", "}")],
      },
    ],
    migratedDiffLines: [
      {
        line: 6,
        kind: "ctx",
        tokens: [
          t("comment", "// AST codemod verified · 0 legacy XMLHttpRequest nodes"),
        ],
      },
      {
        line: 7,
        kind: "add",
        tokens: [
          t("kw", "export async function "),
          t("fn", "sendXmlPayload"),
          t("punct", "("),
          t("plain", "url"),
          t("punct", ": "),
          t("type", "string"),
          t("punct", ", signal?: "),
          t("type", "AbortSignal"),
          t("punct", ") {"),
        ],
      },
      {
        line: 8,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "const "),
          t("plain", "res = "),
          t("kw", "await "),
          t("fn", "fetch"),
          t("punct", "(url, { method: "),
          t("str", "\"POST\""),
          t("punct", ", signal })"),
        ],
      },
      {
        line: 9,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "return "),
          t("plain", "res."),
          t("fn", "json"),
          t("punct", "() "),
          t("kw", "as "),
          t("type", "Promise<BridgeResponse>"),
        ],
      },
      {
        line: 10,
        kind: "ctx",
        tokens: [t("punct", "}")],
      },
    ],
  },
  "legacy/adapters/v1-client.ts": {
    value: "legacy/adapters/v1-client.ts",
    label: "v1-client.ts",
    parent: "legacy/adapters",
    tag: "TS",
    initialStatus: "legacy",
    migrationTarget: true,
    additions: 22,
    deletions: 14,
    astNodeCount: 91,
    astSummary:
      "Buried callback-style v1 RPC client awaiting async Promise AST transform.",
    migratedSummary:
      "Migrated to typed async createAgentClient() with strict schema validation.",
    symbols: [
      { name: "createV1Client", kind: "fn", range: "L4–L31" },
      { name: "RpcEnvelope", kind: "type", range: "L1–L3" },
    ],
    diffLines: [
      {
        line: 4,
        kind: "ctx",
        tokens: [
          t("kw", "export function "),
          t("fn", "createV1Client"),
          t("punct", "("),
          t("plain", "endpoint"),
          t("punct", ": "),
          t("type", "string"),
          t("punct", ") {"),
        ],
      },
      {
        line: 5,
        kind: "del",
        tokens: [
          t("plain", "  "),
          t("kw", "return "),
          t("punct", "{ "),
          t("fn", "call"),
          t("punct", ": ("),
          t("plain", "cmd, cb"),
          t("punct", ") => "),
          t("fn", "dispatchLegacy"),
          t("punct", "(endpoint, cmd, cb) }"),
        ],
      },
      {
        line: 5,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "return "),
          t("fn", "createAgentClient"),
          t("punct", "({ endpoint, retries: "),
          t("num", "2"),
          t("punct", " })"),
        ],
      },
      {
        line: 6,
        kind: "ctx",
        tokens: [t("punct", "}")],
      },
    ],
    migratedDiffLines: [
      {
        line: 4,
        kind: "ctx",
        tokens: [
          t("comment", "// AST codemod verified · Promise RPC transport active"),
        ],
      },
      {
        line: 5,
        kind: "add",
        tokens: [
          t("kw", "export function "),
          t("fn", "createV1Client"),
          t("punct", "("),
          t("plain", "endpoint"),
          t("punct", ": "),
          t("type", "string"),
          t("punct", ") {"),
        ],
      },
      {
        line: 6,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "return "),
          t("fn", "createAgentClient"),
          t("punct", "({ endpoint, retries: "),
          t("num", "2"),
          t("punct", " })"),
        ],
      },
      {
        line: 7,
        kind: "ctx",
        tokens: [t("punct", "}")],
      },
    ],
  },
  "legacy/adapters/dom-shim.ts": {
    value: "legacy/adapters/dom-shim.ts",
    label: "dom-shim.ts",
    parent: "legacy/adapters",
    tag: "TS",
    initialStatus: "legacy",
    migrationTarget: true,
    additions: 16,
    deletions: 12,
    astNodeCount: 54,
    astSummary:
      "Buried imperative DOM focus shim awaiting declarative createFocusRecovery().",
    migratedSummary:
      "Migrated to @ui-sdk/core createFocusRecovery() with automatic sibling fallback.",
    symbols: [
      { name: "bindFocusAnchor", kind: "fn", range: "L5–L22" },
      { name: "RecoverySlot", kind: "type", range: "L1–L4" },
    ],
    diffLines: [
      {
        line: 5,
        kind: "ctx",
        tokens: [
          t("kw", "export function "),
          t("fn", "bindFocusAnchor"),
          t("punct", "() {"),
        ],
      },
      {
        line: 6,
        kind: "del",
        tokens: [
          t("plain", "  "),
          t("fn", "setTimeout"),
          t("punct", "(() => document."),
          t("fn", "querySelector"),
          t("punct", "("),
          t("str", "\"[tabindex='0']\""),
          t("punct", ")?."),
          t("fn", "focus"),
          t("punct", "(), "),
          t("num", "50"),
          t("punct", ")"),
        ],
      },
      {
        line: 6,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "return "),
          t("fn", "createFocusRecovery"),
          t("punct", "({ "),
          t("fn", "fallback"),
          t("punct", ": ("),
          t("plain", "lost"),
          t("punct", ") => "),
          t("fn", "nextSiblingEl"),
          t("punct", "(lost) })"),
        ],
      },
      {
        line: 7,
        kind: "ctx",
        tokens: [t("punct", "}")],
      },
    ],
    migratedDiffLines: [
      {
        line: 5,
        kind: "ctx",
        tokens: [
          t("comment", "// AST codemod verified · createFocusRecovery wired"),
        ],
      },
      {
        line: 6,
        kind: "add",
        tokens: [
          t("kw", "export function "),
          t("fn", "bindFocusAnchor"),
          t("punct", "() {"),
        ],
      },
      {
        line: 7,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("kw", "return "),
          t("fn", "createFocusRecovery"),
          t("punct", "({ "),
          t("fn", "fallback"),
          t("punct", ": ("),
          t("plain", "lost"),
          t("punct", ") => "),
          t("fn", "nextSiblingEl"),
          t("punct", "(lost) })"),
        ],
      },
      {
        line: 8,
        kind: "ctx",
        tokens: [t("punct", "}")],
      },
    ],
  },
  "legacy/adapters/adapters.test.ts": {
    value: "legacy/adapters/adapters.test.ts",
    label: "adapters.test.ts",
    parent: "legacy/adapters",
    tag: "TEST",
    initialStatus: "clean",
    additions: 18,
    deletions: 3,
    astNodeCount: 61,
    astSummary: "Regression suite guarding migrated adapter contracts.",
    symbols: [
      { name: "verifies fetch signal", kind: "test", range: "L7–L19" },
      { name: "verifies focus recovery", kind: "test", range: "L21–L35" },
    ],
    diffLines: [
      {
        line: 7,
        kind: "ctx",
        tokens: [
          t("fn", "test"),
          t("punct", "("),
          t("str", "\"migrated adapters satisfy strict contract\""),
          t("punct", ", "),
          t("kw", "async "),
          t("punct", "() => {"),
        ],
      },
      {
        line: 8,
        kind: "add",
        tokens: [
          t("plain", "  "),
          t("fn", "expect"),
          t("punct", "("),
          t("fn", "bindFocusAnchor"),
          t("punct", "())."),
          t("fn", "toHaveProperty"),
          t("punct", "("),
          t("str", "\"bind\""),
          t("punct", ")"),
        ],
      },
      {
        line: 9,
        kind: "ctx",
        tokens: [t("punct", "})")],
      },
    ],
  },
}

export function buildInitialStatuses(): Record<string, NodeStatus> {
  const result: Record<string, NodeStatus> = {}
  for (const [value, spec] of Object.entries(FILE_SPECS)) {
    result[value] = spec.initialStatus
  }
  return result
}

export function pruneRepoTree(
  nodes: readonly RepoNode[],
  archivedSet: ReadonlySet<string>
): RepoNode[] {
  const out: RepoNode[] = []
  for (const node of nodes) {
    if (archivedSet.has(node.value)) continue
    if (node.kind === "folder") {
      out.push({
        ...node,
        children: pruneRepoTree(node.children ?? [], archivedSet),
      })
    } else {
      out.push(node)
    }
  }
  return out
}

export function toTreeItemData(nodes: readonly RepoNode[]): TreeItemData[] {
  return nodes.map((node) =>
    node.kind === "folder"
      ? {
          value: node.value,
          label: node.label,
          children: toTreeItemData(node.children ?? []),
        }
      : {
          value: node.value,
          label: node.label,
        }
  )
}

export function countFolderStats(
  node: RepoNode,
  statuses: Readonly<Record<string, NodeStatus>>
): { files: number; legacy: number; migrated: number } {
  if (node.kind === "file") {
    const status = statuses[node.value] ?? "clean"
    return {
      files: 1,
      legacy: status === "legacy" ? 1 : 0,
      migrated: status === "migrated" ? 1 : 0,
    }
  }
  let files = 0
  let legacy = 0
  let migrated = 0
  for (const child of node.children ?? []) {
    const childStats = countFolderStats(child, statuses)
    files += childStats.files
    legacy += childStats.legacy
    migrated += childStats.migrated
  }
  return { files, legacy, migrated }
}

export function findNodeInTree(
  nodes: readonly RepoNode[],
  value: string
): RepoNode | null {
  for (const node of nodes) {
    if (node.value === value) return node
    if (node.children) {
      const found = findNodeInTree(node.children, value)
      if (found) return found
    }
  }
  return null
}

export type RecoveryCandidate = {
  readonly value: string
  readonly strategy: "next-sibling" | "prev-sibling" | "parent-branch" | "first-visible"
}

export function computeRecoveryTarget(
  nodes: readonly RepoNode[],
  targetValue: string
): RecoveryCandidate | null {
  const findSiblings = (
    list: readonly RepoNode[],
    parentValue: string | null
  ): { siblings: readonly RepoNode[]; index: number; parent: string | null } | null => {
    for (let i = 0; i < list.length; i++) {
      if (list[i].value === targetValue) {
        return { siblings: list, index: i, parent: parentValue }
      }
      if (list[i].children) {
        const nested = findSiblings(list[i].children!, list[i].value)
        if (nested) return nested
      }
    }
    return null
  }

  const loc = findSiblings(nodes, null)
  if (!loc) return null
  if (loc.index + 1 < loc.siblings.length) {
    return {
      value: loc.siblings[loc.index + 1].value,
      strategy: "next-sibling",
    }
  }
  if (loc.index - 1 >= 0) {
    return {
      value: loc.siblings[loc.index - 1].value,
      strategy: "prev-sibling",
    }
  }
  if (loc.parent) {
    return {
      value: loc.parent,
      strategy: "parent-branch",
    }
  }
  const firstOther = nodes.find((n) => n.value !== targetValue)
  if (firstOther) {
    return {
      value: firstOther.value,
      strategy: "first-visible",
    }
  }
  return null
}

export function getAncestorValues(
  nodes: readonly RepoNode[],
  targetValue: string
): string[] {
  const walk = (list: readonly RepoNode[], trail: string[]): string[] | null => {
    for (const node of list) {
      if (node.value === targetValue) return trail
      if (node.children) {
        const found = walk(node.children, [...trail, node.value])
        if (found) return found
      }
    }
    return null
  }
  return walk(nodes, []) ?? []
}
