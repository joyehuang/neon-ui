export type AssetId =
  | "hero.svg"
  | "schema.sql"
  | "trace.json"
  | "tokens.css"
  | "patch.diff"

export type AssetTone = "vermilion" | "teal" | "ochre" | "graphite" | "pine"

export type DeskAsset = {
  readonly id: AssetId
  readonly filename: string
  readonly ext: string
  readonly kind: string
  readonly sizeKb: number
  readonly sizeLabel: string
  readonly tokens: number
  readonly summary: string
  readonly path: string
  readonly tone: AssetTone
  readonly core: boolean
  readonly previewLines: readonly [string, string, string]
}

export type BundleManifest = {
  readonly id: string
  readonly fileCount: number
  readonly totalKb: string
  readonly totalTokens: number
  readonly files: readonly AssetId[]
  readonly text: string
  readonly timestamp: string
}

export const DESK_ASSETS: readonly DeskAsset[] = [
  {
    id: "hero.svg",
    filename: "hero.svg",
    ext: "SVG",
    kind: "Vector",
    sizeKb: 14.2,
    sizeLabel: "14.2 KB",
    tokens: 310,
    summary: "Swiss grid notch mark",
    path: "assets/hero.svg",
    tone: "vermilion",
    core: true,
    previewLines: [
      '<svg viewBox="0 0 120 48">',
      '  <rect rx="24" width="120"/>',
      '  <circle cx="24" r="6"/>',
    ],
  },
  {
    id: "schema.sql",
    filename: "schema.sql",
    ext: "SQL",
    kind: "Schema",
    sizeKb: 8.6,
    sizeLabel: "8.6 KB",
    tokens: 640,
    summary: "Sessions & billing DDL",
    path: "db/schema.sql",
    tone: "teal",
    core: true,
    previewLines: [
      "CREATE TABLE sessions (",
      "  id uuid PRIMARY KEY,",
      "  expires_at timestamptz",
    ],
  },
  {
    id: "trace.json",
    filename: "trace.json",
    ext: "JSON",
    kind: "Telemetry",
    sizeKb: 24.1,
    sizeLabel: "24.1 KB",
    tokens: 1420,
    summary: "Checkout p99 span dump",
    path: "telemetry/trace.json",
    tone: "ochre",
    core: false,
    previewLines: [
      '{ "span": "auth.verify",',
      '  "durationMs": 148.4,',
      '  "status": "degraded" }',
    ],
  },
  {
    id: "tokens.css",
    filename: "tokens.css",
    ext: "CSS",
    kind: "Tokens",
    sizeKb: 4.8,
    sizeLabel: "4.8 KB",
    tokens: 420,
    summary: "Paper & ink surface scale",
    path: "styles/tokens.css",
    tone: "graphite",
    core: false,
    previewLines: [
      ":root { --desk: #f5f4f0;",
      "  --notch: #000000;",
      "  --ink: #111111; }",
    ],
  },
  {
    id: "patch.diff",
    filename: "patch.diff",
    ext: "DIFF",
    kind: "Patch",
    sizeKb: 6.4,
    sizeLabel: "6.4 KB",
    tokens: 580,
    summary: "Token rotation guard hunk",
    path: "patches/patch.diff",
    tone: "pine",
    core: true,
    previewLines: [
      "@@ -42,4 +42,6 @@",
      "- return issueToken(user)",
      "+ return rotateToken(user)",
    ],
  },
] as const

export const CORE_ASSET_IDS: readonly AssetId[] = [
  "hero.svg",
  "schema.sql",
  "patch.diff",
] as const

export const DEMO_FLIGHT_IDS: readonly AssetId[] = CORE_ASSET_IDS

export function getAssetById(id: string): DeskAsset | undefined {
  return DESK_ASSETS.find((asset) => asset.id === id)
}

export function resolveAssetId(candidate: string): AssetId {
  if (typeof candidate !== "string") {
    throw new Error(
      `Asset must be one of: ${DESK_ASSETS.map((a) => a.id).join(", ")}.`
    )
  }
  const normalized = candidate.trim().toLowerCase()
  const exact = DESK_ASSETS.find(
    (asset) =>
      asset.id.toLowerCase() === normalized ||
      asset.path.toLowerCase() === normalized ||
      asset.id.replace(/\.[^.]+$/, "").toLowerCase() === normalized
  )
  if (exact) return exact.id
  throw new Error(
    `Unknown asset "${candidate}". Valid assets: ${DESK_ASSETS.map((a) => a.id).join(", ")}.`
  )
}

export function formatTotalKb(ids: readonly AssetId[]): string {
  const total = ids.reduce((sum, id) => {
    const item = getAssetById(id)
    return sum + (item ? item.sizeKb : 0)
  }, 0)
  return `${total.toFixed(1)} KB`
}

export function formatTotalTokens(ids: readonly AssetId[]): number {
  return ids.reduce((sum, id) => {
    const item = getAssetById(id)
    return sum + (item ? item.tokens : 0)
  }, 0)
}

export function buildContextManifest(ids: readonly AssetId[]): BundleManifest {
  const items = ids
    .map((id) => getAssetById(id))
    .filter((item): item is DeskAsset => Boolean(item))
  const totalKb = formatTotalKb(ids)
  const totalTokens = formatTotalTokens(ids)
  const now = new Date()
  const timestamp = [
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
    String(now.getSeconds()).padStart(2, "0"),
  ].join(":")
  const lines = [
    `# Context Bundle (${items.length} assets · ${totalKb} · ~${totalTokens} tokens)`,
    ...items.map(
      (item, idx) =>
        `${idx + 1}. ${item.path} [${item.ext} · ${item.sizeLabel}] — ${item.summary}`
    ),
  ]
  return {
    id: `bundle-${items.length}-${totalTokens}`,
    fileCount: items.length,
    totalKb,
    totalTokens,
    files: items.map((item) => item.id),
    text: lines.join("\n"),
    timestamp,
  }
}
