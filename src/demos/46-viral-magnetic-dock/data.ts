export type DockAppId =
  | "terminal"
  | "figma"
  | "linear"
  | "arc"
  | "git"
  | "synth"
  | "notes"
  | "radar"
  | "vault"

export type DockAppMetric = {
  readonly label: string
  readonly value: string
}

export type DockAppSpec = {
  readonly id: DockAppId
  readonly label: string
  readonly category: string
  readonly bundleId: string
  readonly pid: number
  readonly memoryMb: number
  readonly cpuPct: string
  readonly shortcut: string
  readonly accent: "emerald" | "orange" | "white" | "amber" | "violet" | "teal" | "rose"
  readonly windowTitle: string
  readonly statusLine: string
  readonly previewLines: readonly string[]
  readonly metrics: readonly DockAppMetric[]
}

export const DOCK_APPS: readonly DockAppSpec[] = [
  {
    id: "arc",
    label: "Arc",
    category: "Spatial Browser",
    bundleId: "company.thebrowser.Arc",
    pid: 4108,
    memoryMb: 412,
    cpuPct: "2.4%",
    shortcut: "⌘1",
    accent: "orange",
    windowTitle: "Space · Craft Benchmarks",
    statusLine: "60fps compositor · 4 pinned tabs · zero jank",
    previewLines: [
      "GET https://ui-sdk.dev/docs/core  200 OK  14ms",
      "GPU Raster: Metal · 120Hz ProMotion lock",
      "Viewport: 1440×900 · DPR 2.0 · Overflow 0px",
    ],
    metrics: [
      { label: "Render", value: "120 Hz" },
      { label: "Tabs", value: "4 pinned" },
      { label: "Memory", value: "412 MB" },
    ],
  },
  {
    id: "figma",
    label: "Figma",
    category: "Vector & Craft",
    bundleId: "com.figma.Desktop",
    pid: 4219,
    memoryMb: 538,
    cpuPct: "3.8%",
    shortcut: "⌘2",
    accent: "rose",
    windowTitle: "Dock Physics Spec · v4.2",
    statusLine: "Gaussian σ=68px · maxScale 1.72× · 9 squircles",
    previewLines: [
      "Frame: Carbon Desk / 1440×900 · Grid 24px",
      "Squircle radius: 22.4% continuous corner curve",
      "Rim specular: inset 0 1px 0 rgba(255,255,255,0.22)",
    ],
    metrics: [
      { label: "Layers", value: "148" },
      { label: "Spring", value: "60 fps" },
      { label: "Memory", value: "538 MB" },
    ],
  },
  {
    id: "linear",
    label: "Linear",
    category: "Issue Tracker",
    bundleId: "com.linear.app",
    pid: 4380,
    memoryMb: 196,
    cpuPct: "0.9%",
    shortcut: "⌘3",
    accent: "white",
    windowTitle: "Cycle 18 · Motion Primitives",
    statusLine: "ENG-409 In Progress · Zero overlap verified",
    previewLines: [
      "ENG-409  Gaussian dock neighbor parting    [Active]",
      "ENG-412  createReorder Alt+Arrow RTL sync  [Done]",
      "ENG-415  Agent 1-call reorder + launch     [Ready]",
    ],
    metrics: [
      { label: "Cycle", value: "C-18" },
      { label: "Velocity", value: "94%" },
      { label: "Memory", value: "196 MB" },
    ],
  },
  {
    id: "terminal",
    label: "Terminal",
    category: "Carbon Shell",
    bundleId: "dev.carbon.Terminal",
    pid: 4512,
    memoryMb: 124,
    cpuPct: "1.1%",
    shortcut: "⌘4",
    accent: "emerald",
    windowTitle: "zsh — ~/code/neon-ui",
    statusLine: "vitest watch idle · strict mode enabled",
    previewLines: [
      "~/neon-ui $ pnpm vitest run 46-viral-magnetic-dock",
      "✓ magnetic-dock primitive · roving + reorder + RTL",
      "✓ agent.act() 1-call moveApp + launchApp · 12ms",
    ],
    metrics: [
      { label: "Shell", value: "zsh 5.9" },
      { label: "Latency", value: "0.4 ms" },
      { label: "Memory", value: "124 MB" },
    ],
  },
  {
    id: "git",
    label: "Git",
    category: "Source Graph",
    bundleId: "dev.studio.GitGraph",
    pid: 4604,
    memoryMb: 162,
    cpuPct: "0.6%",
    shortcut: "⌘5",
    accent: "orange",
    windowTitle: "main · 4 commits ahead",
    statusLine: "Working tree scoped to 46-viral-magnetic-dock",
    previewLines: [
      "* 9f2c1a4 feat(dock): gaussian wave + FLIP glide",
      "* 6d18e3b feat(dock): createReorder keyboard + drag",
      "* 2a09c71 test(dock): strict agent + RTL suite",
    ],
    metrics: [
      { label: "Branch", value: "main" },
      { label: "Ahead", value: "+4" },
      { label: "Memory", value: "162 MB" },
    ],
  },
  {
    id: "notes",
    label: "Notes",
    category: "Studio Scratchpad",
    bundleId: "com.studio.Notes",
    pid: 4711,
    memoryMb: 118,
    cpuPct: "0.3%",
    shortcut: "⌘6",
    accent: "amber",
    windowTitle: "Rauno Craft Checklist",
    statusLine: "Synced · 3 spring notes pinned",
    previewLines: [
      "1. Neighbors must part via live layout size, never overlap",
      "2. Separate lift, drag, and 3-hop bounce transform layers",
      "3. Preserve keyboard focus on every reorder commit",
    ],
    metrics: [
      { label: "Notes", value: "24" },
      { label: "Sync", value: "Live" },
      { label: "Memory", value: "118 MB" },
    ],
  },
  {
    id: "synth",
    label: "Synth",
    category: "Modular Audio",
    bundleId: "audio.teenage.Synth",
    pid: 4826,
    memoryMb: 284,
    cpuPct: "4.6%",
    shortcut: "⌘7",
    accent: "violet",
    windowTitle: "OP-Engine · Harmonic Pad 09",
    statusLine: "48kHz · 128 BPM · Low-pass cutoff 6.4 kHz",
    previewLines: [
      "OSC A: Sawtooth -3.2dB   OSC B: Sub Sine -6.0dB",
      "ENV: A 12ms · D 240ms · S 68% · R 420ms",
      "OUT: -4.1 dBFS · Buffer 64 samples · 0 xruns",
    ],
    metrics: [
      { label: "Tempo", value: "128 BPM" },
      { label: "Buffer", value: "64 smp" },
      { label: "Memory", value: "284 MB" },
    ],
  },
  {
    id: "radar",
    label: "Radar",
    category: "Telemetry Scope",
    bundleId: "ops.carbon.Radar",
    pid: 4933,
    memoryMb: 210,
    cpuPct: "1.9%",
    shortcut: "⌘8",
    accent: "teal",
    windowTitle: "Edge Mesh · 9 Regions Green",
    statusLine: "p99 11.2ms · 0 dropped frames · healthy",
    previewLines: [
      "iad1  8.4ms  ok   │  fra1  11.2ms  ok",
      "hnd1  14.1ms ok   │  sfo1   6.9ms  ok",
      "Frame budget: 3.1ms / 16.6ms (18.6% utilized)",
    ],
    metrics: [
      { label: "p99", value: "11.2 ms" },
      { label: "Uptime", value: "99.99%" },
      { label: "Memory", value: "210 MB" },
    ],
  },
  {
    id: "vault",
    label: "Vault",
    category: "Key Enclave",
    bundleId: "sec.enclave.Vault",
    pid: 5047,
    memoryMb: 94,
    cpuPct: "0.2%",
    shortcut: "⌘9",
    accent: "amber",
    windowTitle: "Hardware Enclave · Unlocked",
    statusLine: "AES-256-GCM · Touch ID attested · 12 keys",
    previewLines: [
      "SSH_ED25519   ed25519:SHA256:9xK4…f2M   [Active]",
      "SIGNING_KEY   Hardware YubiKey 5C       [Ready]",
      "ENV_SECRETS   12 encrypted studio tokens [Sealed]",
    ],
    metrics: [
      { label: "Cipher", value: "AES-256" },
      { label: "Keys", value: "12" },
      { label: "Memory", value: "94 MB" },
    ],
  },
] as const

export const DOCK_APP_BY_ID: Record<DockAppId, DockAppSpec> = Object.fromEntries(
  DOCK_APPS.map((app) => [app.id, app])
) as Record<DockAppId, DockAppSpec>

export const DEFAULT_DOCK_ORDER: readonly DockAppId[] = DOCK_APPS.map(
  (app) => app.id
)

export const DEFAULT_RUNNING_APPS: readonly DockAppId[] = [
  "arc",
  "figma",
  "terminal",
]

export const DEFAULT_ACTIVE_APP: DockAppId = "figma"

export const DEFAULT_MAGNIFICATION = 1.72
export const MIN_MAGNIFICATION = 1.0
export const MAX_MAGNIFICATION = 2.0
export const DEFAULT_MAGNIFICATION_RADIUS = 192

export type DemoPhaseId =
  | "idle"
  | "wave-sweep"
  | "launch-synth"
  | "launch-linear"
  | "slide-vault"
  | "complete"

export const DEMO_PHASE_LABELS: Record<DemoPhaseId, string> = {
  idle: "READY",
  "wave-sweep": "GAUSSIAN WAVE SWEEP",
  "launch-synth": "BOUNCE LAUNCH · SYNTH",
  "launch-linear": "BOUNCE LAUNCH · LINEAR",
  "slide-vault": "REORDER · VAULT → #1",
  complete: "CHOREOGRAPHY COMPLETE",
}
