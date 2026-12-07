export type AirDropFileKind = "figma" | "trace" | "mesh" | "lut"

export type AirDropFile = {
  readonly id: string
  readonly name: string
  readonly size: string
  readonly ext: string
  readonly kind: AirDropFileKind
  readonly detail: string
  readonly checksum: string
}

export type AirDropPeer = {
  readonly name: string
  readonly initials: string
  readonly distance: string
  readonly radio: string
}

export type AirDropPhase =
  | "idle"
  | "pinging"
  | "incoming"
  | "sending"
  | "receiving"
  | "verified"
  | "declined"

export type DemoStage =
  | "radar-ping"
  | "incoming-request"
  | "beaming"
  | "verified"
  | "collapse"
  | null

export type DemoStepSpec = {
  readonly id: Exclude<DemoStage, null>
  readonly label: string
}

export const AIRDROP_FILES: readonly AirDropFile[] = [
  {
    id: "design-tokens",
    name: "design-tokens.fig",
    size: "14.2 MB",
    ext: "FIG",
    kind: "figma",
    detail: "Tokens & Variables · 184 vars",
    checksum: "sha256:9f4a·c81e",
  },
  {
    id: "prod-trace",
    name: "prod-trace.json",
    size: "4.8 MB",
    ext: "JSON",
    kind: "trace",
    detail: "Flamegraph Capture · 412 spans",
    checksum: "sha256:3c7b·204d",
  },
  {
    id: "hero-mesh",
    name: "hero-mesh.glb",
    size: "28.4 MB",
    ext: "GLB",
    kind: "mesh",
    detail: "PBR Scene Asset · 48k tris",
    checksum: "sha256:e102·77af",
  },
] as const

export const INCOMING_PEER: AirDropPeer = {
  name: "Maya's MacBook Pro",
  initials: "M",
  distance: "0.6 m",
  radio: "UWB · 5.8 GHz",
} as const

export const INCOMING_FILE: AirDropFile = {
  id: "studio-luts",
  name: "studio-LUTs.cube",
  size: "6.4 MB",
  ext: "CUBE",
  kind: "lut",
  detail: "Monochrome Film Grade · 65pt",
  checksum: "sha256:7d19·b503",
} as const

export const DEMO_STEPS: readonly DemoStepSpec[] = [
  { id: "radar-ping", label: "Radar Ping" },
  { id: "incoming-request", label: "Incoming" },
  { id: "beaming", label: "Beam 0→100%" },
  { id: "verified", label: "Verified ✓" },
  { id: "collapse", label: "Pill" },
] as const

export const RING_RADIUS = 18
export const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

export function findAirDropFile(
  candidate: string | undefined,
  files: readonly AirDropFile[] = AIRDROP_FILES
): AirDropFile | undefined {
  if (!candidate || !candidate.trim()) return files[0]
  const q = candidate.trim().toLowerCase()
  return (
    files.find((f) => f.id.toLowerCase() === q) ??
    files.find((f) => f.name.toLowerCase() === q) ??
    files.find((f) => f.name.toLowerCase().startsWith(q)) ??
    files.find((f) => f.name.toLowerCase().includes(q))
  )
}
