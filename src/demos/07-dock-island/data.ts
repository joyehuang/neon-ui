export type DockAppId =
  | "studio"
  | "terminal"
  | "cloud"
  | "mixer"
  | "radar"
  | "vault"

export type IslandMode =
  | "compact"
  | "audio-wave"
  | "deploy-progress"
  | "agent-copilot"

export type DockApp = {
  value: DockAppId
  label: string
  category: string
  tagline: string
  status: string
  accentName: string
  shortcut: string
  running: boolean
  metrics: { label: string; value: string; delta: string }[]
  logs: string[]
  keybinds: { keys: string; action: string }[]
}

export type IslandModeMeta = {
  value: IslandMode
  label: string
  shortLabel: string
  description: string
}

export type AudioTrack = {
  id: string
  title: string
  artist: string
  bpm: number
  duration: string
}

export const DOCK_APPS: DockApp[] = [
  {
    value: "studio",
    label: "Shader Studio",
    category: "GPU Surface",
    tagline: "Real-time specular glass pipeline with adaptive luminance shaders",
    status: "120 FPS · Metal FX",
    accentName: "Cyan",
    shortcut: "1",
    running: true,
    metrics: [
      { label: "Frame Pacing", value: "8.3 ms", delta: "-0.4 ms" },
      { label: "Shader Passes", value: "14 active", delta: "optimal" },
      { label: "VRAM Pool", value: "1.8 GB", delta: "38% used" },
    ],
    logs: [
      "Compiled iridescent glass SDF kernel in 1.4 ms",
      "Synced ambient backdrop luminance to dock pointer vector",
      "Dynamic Island spring bezier locked to 120 Hz display sync",
    ],
    keybinds: [
      { keys: "← / →", action: "Glide magnetic focus across dock apps" },
      { keys: "Home / End", action: "Jump to first or last dock app" },
      { keys: "⌘K / Ctrl+K", action: "Open Spotlight OS command palette" },
    ],
  },
  {
    value: "terminal",
    label: "Warp Console",
    category: "Kernel Shell",
    tagline: "Zero-latency command session bridged directly to ui-sdk primitives",
    status: "zsh · 4 daemons",
    accentName: "Emerald",
    shortcut: "2",
    running: true,
    metrics: [
      { label: "Bridge Latency", value: "14 ms", delta: "98% faster" },
      { label: "Active Pipes", value: "6 streams", delta: "healthy" },
      { label: "PTY Throughput", value: "412 KB/s", delta: "+18%" },
    ],
    logs: [
      "agent.snapshot() indexed 100% of mounted OS surfaces",
      "reveals: true registered 3 collapsed Dynamic Island panels",
      "Zero DOM coordinate hacks required for agent automation",
    ],
    keybinds: [
      { keys: "← / →", action: "Move roving tab stop along dock toolbar" },
      { keys: "Enter / Space", action: "Launch or focus selected OS app" },
      { keys: "Esc", action: "Collapse Dynamic Island back to pill" },
    ],
  },
  {
    value: "cloud",
    label: "Cluster Grid",
    category: "Edge Fabric",
    tagline: "Global edge deployment orchestration with instant canary telemetry",
    status: "3 regions · 99.98%",
    accentName: "Violet",
    shortcut: "3",
    running: true,
    metrics: [
      { label: "Edge Nodes", value: "42 online", delta: "all green" },
      { label: "Canary Traffic", value: "25%", delta: "verified" },
      { label: "P99 Edge RTT", value: "21 ms", delta: "-6 ms" },
    ],
    logs: [
      "iad-01, fra-04, hnd-02 synchronized edge manifests",
      "Canary bundle sha-8f42c passed synthetic verification",
      "Awaiting promotion from Dynamic Island Rollout panel",
    ],
    keybinds: [
      { keys: "← / →", action: "Switch Island mode tabs horizontally" },
      { keys: "Hold + / −", action: "Kinetic repeat volume adjustment" },
      { keys: "⌘K / Ctrl+K", action: "Search and run OS actions" },
    ],
  },
  {
    value: "mixer",
    label: "Sonic Deck",
    category: "Spatial Audio",
    tagline: "Kinetic hold-to-repeat gain engine paired with Dynamic Island spectrum",
    status: "48 kHz · Spatial",
    accentName: "Fuchsia",
    shortcut: "4",
    running: true,
    metrics: [
      { label: "Sample Clock", value: "48.0 kHz", delta: "locked" },
      { label: "Headroom", value: "-3.2 dBFS", delta: "clean" },
      { label: "Repeat Cadence", value: "65 ms", delta: "bindRepeat" },
    ],
    logs: [
      "Spatializer HRTF profile loaded for obsidian acoustic stage",
      "bindRepeat armed on kinetic volume steppers with acceleration",
      "Spectrum envelope bound to Dynamic Island equalizer bars",
    ],
    keybinds: [
      { keys: "Hold + / −", action: "Accelerate kinetic volume stepper" },
      { keys: "Space", action: "Activate focused audio or dock control" },
      { keys: "Esc", action: "Collapse expanded Island to compact pill" },
    ],
  },
  {
    value: "radar",
    label: "Telemetry Map",
    category: "Observability",
    tagline: "Live input modality attribution comparing human vs agent transitions",
    status: "Stream live",
    accentName: "Amber",
    shortcut: "5",
    running: false,
    metrics: [
      { label: "Source Tracking", value: "100%", delta: "createChange" },
      { label: "Blind Clicks", value: "0", delta: "vs 12 avg" },
      { label: "RTL Parity", value: "Verified", delta: "isRTL()" },
    ],
    logs: [
      "Tracking details.source across mouse, keyboard, and agent",
      "Magnetic proximity curve writes CSS variables inside bind()",
      "Zero inline state styles detected on primitive DOM nodes",
    ],
    keybinds: [
      { keys: "Tab", action: "Enter Dock or Island as a single tab stop" },
      { keys: "← / →", action: "Mirror automatically under RTL layout" },
      { keys: "⌘K / Ctrl+K", action: "Jump directly to any OS workspace" },
    ],
  },
  {
    value: "vault",
    label: "Cipher Vault",
    category: "Zero-Trust Guard",
    tagline: "Human-in-the-loop security boundary enforced by data-agent-confirm",
    status: "Guard Armed",
    accentName: "Rose",
    shortcut: "6",
    running: false,
    metrics: [
      { label: "Confirm Gates", value: "1 armed", delta: "strict" },
      { label: "Policy Mode", value: "Ask Human", delta: "verified" },
      { label: "Audit Trail", value: "Signed", delta: "immutable" },
    ],
    logs: [
      "data-agent-confirm attached to Emergency Lockout control",
      "Unapproved agent presses are blocked before kernel mutation",
      "Sentinel panel hidden behind reveals: true until needed",
    ],
    keybinds: [
      { keys: "Tab", action: "Navigate guarded controls with focus ring" },
      { keys: "Esc", action: "Dismiss Spotlight or collapse Island" },
      { keys: "Enter", action: "Confirm selected security command" },
    ],
  },
]

export const ISLAND_MODES: IslandModeMeta[] = [
  {
    value: "compact",
    label: "Pill",
    shortLabel: "Pill",
    description: "Minimal idle Dynamic Island capsule",
  },
  {
    value: "audio-wave",
    label: "Equalizer",
    shortLabel: "Equalizer",
    description: "Spatial audio spectrum and kinetic bindRepeat gain control",
  },
  {
    value: "deploy-progress",
    label: "Rollout",
    shortLabel: "Rollout",
    description: "Live edge cluster rollout pipeline and canary rollback",
  },
  {
    value: "agent-copilot",
    label: "Sentinel",
    shortLabel: "Sentinel",
    description: "Zero-trust copilot shield and Emergency Lockout gate",
  },
]

export const AUDIO_TRACKS: AudioTrack[] = [
  {
    id: "obsidian-pulse",
    title: "Obsidian Pulse",
    artist: "Studio Acoustics",
    bpm: 124,
    duration: "03:42",
  },
  {
    id: "glass-horizon",
    title: "Refraction Drift",
    artist: "Spatial Core",
    bpm: 98,
    duration: "04:15",
  },
  {
    id: "quantum-bloom",
    title: "Chrome Echoes",
    artist: "Vector Field",
    bpm: 132,
    duration: "02:58",
  },
]

export const DEPLOY_STAGES = [
  { id: "build", label: "Build", region: "iad-01" },
  { id: "bundle", label: "Bundle", region: "fra-04" },
  { id: "verify", label: "Verify", region: "hnd-02" },
  { id: "live", label: "Live", region: "global" },
] as const
