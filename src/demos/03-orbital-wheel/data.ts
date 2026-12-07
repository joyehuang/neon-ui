export type ShaderMode = {
  value: string
  label: string
  code: string
  primary: string
  secondary: string
  accent: string
  rings: number
  speed: number
  pattern: "nebula" | "corona" | "prism" | "lattice" | "singularity" | "aurora" | "tachyon" | "forge"
}

export type HarmonicScale = {
  value: string
  label: string
  code: string
  ratios: readonly number[]
  baseHz: number
}

export const SHADER_MODES: readonly ShaderMode[] = [
  {
    value: "nebula-pulse",
    label: "Nebula Pulse",
    code: "SH-01",
    primary: "#f5f4f0",
    secondary: "#a19e96",
    accent: "#ff4d00",
    rings: 6,
    speed: 1.0,
    pattern: "nebula",
  },
  {
    value: "solar-corona",
    label: "Solar Corona",
    code: "SH-02",
    primary: "#ff4d00",
    secondary: "#f5f4f0",
    accent: "#ff7a33",
    rings: 8,
    speed: 1.35,
    pattern: "corona",
  },
  {
    value: "hyper-prism",
    label: "Hyper Prism",
    code: "SH-03",
    primary: "#f5f4f0",
    secondary: "#ff4d00",
    accent: "#d6d3cb",
    rings: 7,
    speed: 1.25,
    pattern: "prism",
  },
  {
    value: "quantum-lattice",
    label: "Quantum Lattice",
    code: "SH-04",
    primary: "#e8e6e0",
    secondary: "#8c8980",
    accent: "#ff4d00",
    rings: 5,
    speed: 0.9,
    pattern: "lattice",
  },
  {
    value: "void-singularity",
    label: "Void Singularity",
    code: "SH-05",
    primary: "#ff4d00",
    secondary: "#b8b4ab",
    accent: "#f5f4f0",
    rings: 9,
    speed: 1.55,
    pattern: "singularity",
  },
  {
    value: "aurora-veil",
    label: "Aurora Veil",
    code: "SH-06",
    primary: "#f5f4f0",
    secondary: "#949188",
    accent: "#ff661f",
    rings: 6,
    speed: 0.8,
    pattern: "aurora",
  },
  {
    value: "cyber-tachyon",
    label: "Cyber Tachyon",
    code: "SH-07",
    primary: "#f5f4f0",
    secondary: "#ff4d00",
    accent: "#ffffff",
    rings: 8,
    speed: 1.7,
    pattern: "tachyon",
  },
  {
    value: "amber-forge",
    label: "Amber Forge",
    code: "SH-08",
    primary: "#ff5c14",
    secondary: "#d6d3cb",
    accent: "#f5f4f0",
    rings: 7,
    speed: 1.2,
    pattern: "forge",
  },
]

export const HARMONIC_SCALES: readonly HarmonicScale[] = [
  {
    value: "lydian-drift",
    label: "Lydian Drift",
    code: "SC-01",
    ratios: [1, 1.125, 1.25, 1.406, 1.5, 1.875],
    baseHz: 220,
  },
  {
    value: "dorian-pulse",
    label: "Dorian Pulse",
    code: "SC-02",
    ratios: [1, 1.125, 1.2, 1.333, 1.5, 1.667],
    baseHz: 196,
  },
  {
    value: "phrygian-dark",
    label: "Phrygian Dark",
    code: "SC-03",
    ratios: [1, 1.067, 1.2, 1.333, 1.5, 1.6],
    baseHz: 164.8,
  },
  {
    value: "pentatonic-glow",
    label: "Pentatonic Glow",
    code: "SC-04",
    ratios: [1, 1.125, 1.25, 1.5, 1.667],
    baseHz: 261.6,
  },
  {
    value: "whole-tone",
    label: "Whole Tone",
    code: "SC-05",
    ratios: [1, 1.122, 1.26, 1.414, 1.587, 1.782],
    baseHz: 233.1,
  },
  {
    value: "octatonic-flux",
    label: "Octatonic Flux",
    code: "SC-06",
    ratios: [1, 1.06, 1.189, 1.26, 1.414, 1.5],
    baseHz: 185,
  },
  {
    value: "sub-harmonic",
    label: "Sub-Harmonic",
    code: "SC-07",
    ratios: [0.5, 0.75, 1, 1.25, 1.5, 2],
    baseHz: 110,
  },
]

export type PlasmaPreset = {
  id: string
  name: string
  shader: string
  scale: string
  point: { x: number; y: number }
}

export const AI_PRESETS: readonly PlasmaPreset[] = [
  {
    id: "solar-overdrive",
    name: "Solar Corona Lock",
    shader: "solar-corona",
    scale: "phrygian-dark",
    point: { x: 84, y: 78 },
  },
  {
    id: "void-collapse",
    name: "Void Singularity",
    shader: "void-singularity",
    scale: "sub-harmonic",
    point: { x: 92, y: 24 },
  },
  {
    id: "hyper-prism",
    name: "Hyper Prism Stage",
    shader: "hyper-prism",
    scale: "lydian-drift",
    point: { x: 74, y: 86 },
  },
]

export const DEFAULT_SHADER = "nebula-pulse"
export const DEFAULT_SCALE = "dorian-pulse"
export const DEFAULT_POINT = { x: 50, y: 50 }

export const BENCHMARK_METRICS = {
  browserUse: {
    toolCalls: 14,
    latencyMs: 41800,
    tokens: "194k",
    failureMode:
      "Scroll-snap inertia overshoots wheel; blind XY pixel drags miss bounds; 900ms hold duration cannot complete reliably.",
  },
  uiSdk: {
    toolCalls: 1,
    tokens: "1.4k",
    advantage:
      "Atomic agent.act() sets 3D wheel + 2D XY vector in <5ms, stageChanges previews/reverts cleanly, and data-agent-confirm enforces human approval for overdrive.",
  },
} as const
