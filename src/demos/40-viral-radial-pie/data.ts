export type PieCommandId =
  | "rotate"
  | "extrude"
  | "wireframe"
  | "accent"
  | "mirror"
  | "clone"
  | "grid"
  | "reset"

export type SpecimenModelId = "camera" | "keyboard" | "handheld"

export type SpecimenVariantId =
  | "leica-m6"
  | "hasselblad-500c"
  | "fuji-x100vi"
  | "keycult-65"
  | "hhkb-pro"
  | "op1-field"
  | "gameboy-dmg"
  | "playdate"
  | "analogue-pocket"

export type SpecimenVariantMeta = {
  readonly id: SpecimenVariantId
  readonly category: SpecimenModelId
  readonly label: string
  readonly code: string
  readonly title: string
  readonly explodeLabel: string
  readonly defaultPitch: number
  readonly baseScale: number
}

export type SpecimenModelMeta = {
  readonly id: SpecimenModelId
  readonly label: string
  readonly defaultVariant: SpecimenVariantId
}

export const SPECIMEN_MODELS: readonly SpecimenModelMeta[] = [
  { id: "camera", label: "Camera", defaultVariant: "leica-m6" },
  { id: "keyboard", label: "Keyboard", defaultVariant: "keycult-65" },
  { id: "handheld", label: "Handheld", defaultVariant: "gameboy-dmg" },
] as const

export const SPECIMEN_VARIANTS: readonly SpecimenVariantMeta[] = [
  {
    id: "leica-m6",
    category: "camera",
    label: "Leica M6",
    code: "M6 // LEICA 50MM SUMMILUX",
    title: "Leica M6 Rangefinder",
    explodeLabel: "OPTICAL +68MM",
    defaultPitch: 24,
    baseScale: 1.5,
  },
  {
    id: "hasselblad-500c",
    category: "camera",
    label: "Hasselblad 500C",
    code: "500C/M // MEDIUM FORMAT 80MM",
    title: "Hasselblad 500C/M",
    explodeLabel: "A12 BACK +74MM",
    defaultPitch: 24,
    baseScale: 1.44,
  },
  {
    id: "fuji-x100vi",
    category: "camera",
    label: "Fuji X100VI",
    code: "X100VI // FUJINON 23MM F/2",
    title: "Fujifilm X100VI",
    explodeLabel: "PANCAKE +56MM",
    defaultPitch: 24,
    baseScale: 1.52,
  },
  {
    id: "keycult-65",
    category: "keyboard",
    label: "Keycult 65%",
    code: "NO.2/65 // CNC BRASS CUSTOM",
    title: "Keycult No.2 65%",
    explodeLabel: "STACK +60MM",
    defaultPitch: 36,
    baseScale: 1.42,
  },
  {
    id: "hhkb-pro",
    category: "keyboard",
    label: "HHKB Pro",
    code: "PD-KB800 // TOPRE 60% CLASSIC",
    title: "HHKB Professional",
    explodeLabel: "TOPRE +54MM",
    defaultPitch: 36,
    baseScale: 1.46,
  },
  {
    id: "op1-field",
    category: "keyboard",
    label: "OP-1 Field",
    code: "TE-OP1F // PORTABLE SYNTH",
    title: "Teenage Engineering OP-1 Field",
    explodeLabel: "SYNTH +52MM",
    defaultPitch: 38,
    baseScale: 1.42,
  },
  {
    id: "gameboy-dmg",
    category: "handheld",
    label: "GameBoy DMG",
    code: "DMG-01 // DOT MATRIX 1989",
    title: "GameBoy DMG-01",
    explodeLabel: "SHELL +64MM",
    defaultPitch: 20,
    baseScale: 1.44,
  },
  {
    id: "playdate",
    category: "handheld",
    label: "Playdate",
    code: "PD-01 // CRANK HANDHELD",
    title: "Panic Playdate",
    explodeLabel: "CRANK +58MM",
    defaultPitch: 22,
    baseScale: 1.52,
  },
  {
    id: "analogue-pocket",
    category: "handheld",
    label: "Analogue Pocket",
    code: "AP-01 // FPGA MONOLITH",
    title: "Analogue Pocket",
    explodeLabel: "FPGA +62MM",
    defaultPitch: 20,
    baseScale: 1.44,
  },
] as const

export function getVariantsForModel(
  category: SpecimenModelId
): readonly SpecimenVariantMeta[] {
  return SPECIMEN_VARIANTS.filter((v) => v.category === category)
}

export function getVariantMeta(id: SpecimenVariantId): SpecimenVariantMeta {
  return SPECIMEN_VARIANTS.find((v) => v.id === id) ?? SPECIMEN_VARIANTS[0]
}

export function getSpecimenMeta(id: SpecimenModelId): SpecimenVariantMeta {
  const model = SPECIMEN_MODELS.find((m) => m.id === id) ?? SPECIMEN_MODELS[0]
  return getVariantMeta(model.defaultVariant)
}

export type PieCommandSpec = {
  readonly id: PieCommandId
  readonly index: number
  readonly shortcut: string
  readonly label: string
  readonly shortLabel: string
  readonly code: string
  readonly angleDeg: number
  readonly clockwiseDeg: number
  readonly description: string
}

export type ArtboardState = {
  readonly rotationDeg: number
  readonly extruded: boolean
  readonly wireframe: boolean
  readonly accentOrange: boolean
  readonly mirrorX: boolean
  readonly cloneOrbit: 0 | 3 | 6
  readonly gridSnap: boolean
}

export type OperationSource = "user" | "agent"

export type PieOperation = {
  readonly id: string
  readonly command: PieCommandId
  readonly label: string
  readonly source: OperationSource
  readonly reverted: boolean
}

export type PiePoint = {
  readonly x: number
  readonly y: number
}

export const PIE_RADIUS_OUTER = 132
export const PIE_RADIUS_INNER = 48
export const PIE_VIEWBOX_SIZE = 308
export const PIE_VIEWBOX_CENTER = 154
export const PIE_DEADZONE_PX = 22
export const PIE_MAX_NEEDLE_PX = 114
export const PIE_SAFE_PAD_X = 160
export const PIE_SAFE_PAD_Y = 158
export const DEFAULT_CANVAS_WIDTH = 980
export const DEFAULT_CANVAS_HEIGHT = 560

export const INITIAL_ARTBOARD: ArtboardState = {
  rotationDeg: 0,
  extruded: false,
  wireframe: false,
  accentOrange: false,
  mirrorX: false,
  cloneOrbit: 0,
  gridSnap: false,
}

export const PIE_COMMANDS: readonly PieCommandSpec[] = [
  {
    id: "rotate",
    index: 0,
    shortcut: "1",
    label: "Rotate +45°",
    shortLabel: "+45°",
    code: "ROT",
    angleDeg: -90,
    clockwiseDeg: 0,
    description: "Step yaw angle +45° with spring inertia",
  },
  {
    id: "extrude",
    index: 1,
    shortcut: "2",
    label: "Explode View",
    shortLabel: "EXPLODE",
    code: "EXP",
    angleDeg: -45,
    clockwiseDeg: 45,
    description: "Toggle exploded 3D hardware teardown",
  },
  {
    id: "wireframe",
    index: 2,
    shortcut: "3",
    label: "Blueprint CAD",
    shortLabel: "CAD",
    code: "BLU",
    angleDeg: 0,
    clockwiseDeg: 90,
    description: "Switch solid shading and Swiss blueprint X-ray",
  },
  {
    id: "accent",
    index: 3,
    shortcut: "4",
    label: "Accent Orange",
    shortLabel: "ORANGE",
    code: "FF4",
    angleDeg: 45,
    clockwiseDeg: 135,
    description: "Switch International Orange edition finish",
  },
  {
    id: "mirror",
    index: 4,
    shortcut: "5",
    label: "Mirror X",
    shortLabel: "MIRROR",
    code: "SYM",
    angleDeg: 90,
    clockwiseDeg: 180,
    description: "Spring-flip geometry across vertical symmetry plane",
  },
  {
    id: "clone",
    index: 5,
    shortcut: "6",
    label: "Clone Orbit",
    shortLabel: "ORBIT",
    code: "ORB",
    angleDeg: 135,
    clockwiseDeg: 225,
    description: "Cycle 0 / 3 / 6 orbiting 3D prism satellites",
  },
  {
    id: "grid",
    index: 6,
    shortcut: "7",
    label: "Grid Snap",
    shortLabel: "GRID",
    code: "GRD",
    angleDeg: 180,
    clockwiseDeg: 270,
    description: "Toggle 20px micro-dots and 40px drafting snap grid",
  },
  {
    id: "reset",
    index: 7,
    shortcut: "8",
    label: "Reset View",
    shortLabel: "RESET",
    code: "RST",
    angleDeg: -135,
    clockwiseDeg: 315,
    description: "Restore model and camera to studio baseline",
  },
] as const

export function getCommandSpec(id: PieCommandId): PieCommandSpec {
  return PIE_COMMANDS.find((cmd) => cmd.id === id) ?? PIE_COMMANDS[0]
}

export function isPieCommandId(value: string): value is PieCommandId {
  return PIE_COMMANDS.some((cmd) => cmd.id === value)
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function clampPieOrigin(
  rawX: number,
  rawY: number,
  width: number,
  height: number
): PiePoint {
  const safeW = width > 10 ? width : DEFAULT_CANVAS_WIDTH
  const safeH = height > 10 ? height : DEFAULT_CANVAS_HEIGHT
  const padX = Math.min(PIE_SAFE_PAD_X, safeW / 2)
  const padY = Math.min(PIE_SAFE_PAD_Y, safeH / 2)
  return {
    x: Math.round(clamp(rawX, padX, Math.max(padX, safeW - padX))),
    y: Math.round(clamp(rawY, padY, Math.max(padY, safeH - padY))),
  }
}

export function polarToCommand(
  dx: number,
  dy: number,
  deadzone = PIE_DEADZONE_PX
): {
  readonly command: PieCommandSpec | null
  readonly distance: number
  readonly angleDeg: number
  readonly needleLen: number
} {
  const distance = Math.hypot(dx, dy)
  const rawDeg = (Math.atan2(dy, dx) * 180) / Math.PI
  if (distance < deadzone) {
    return {
      command: null,
      distance,
      angleDeg: rawDeg,
      needleLen: 0,
    }
  }
  const clockwiseFromNorth = (((rawDeg + 90) % 360) + 360) % 360
  const index = Math.floor(((clockwiseFromNorth + 22.5) % 360) / 45) % 8
  return {
    command: PIE_COMMANDS[index],
    distance,
    angleDeg: rawDeg,
    needleLen: Math.min(PIE_MAX_NEEDLE_PX, Math.max(42, distance)),
  }
}

export function applyCommandToArtboard(
  state: ArtboardState,
  command: PieCommandId
): ArtboardState {
  switch (command) {
    case "rotate":
      return { ...state, rotationDeg: state.rotationDeg + 45 }
    case "extrude":
      return { ...state, extruded: !state.extruded }
    case "wireframe":
      return { ...state, wireframe: !state.wireframe }
    case "accent":
      return { ...state, accentOrange: !state.accentOrange }
    case "mirror":
      return { ...state, mirrorX: !state.mirrorX }
    case "clone":
      return {
        ...state,
        cloneOrbit: state.cloneOrbit === 0 ? 3 : state.cloneOrbit === 3 ? 6 : 0,
      }
    case "grid":
      return { ...state, gridSnap: !state.gridSnap }
    case "reset":
      return { ...INITIAL_ARTBOARD }
  }
}

export function foldArtboardOperations(
  operations: readonly PieOperation[]
): ArtboardState {
  let acc: ArtboardState = INITIAL_ARTBOARD
  for (const op of operations) {
    if (!op.reverted) {
      acc = applyCommandToArtboard(acc, op.command)
    }
  }
  return acc
}

export function isCommandActiveOnArtboard(
  state: ArtboardState,
  command: PieCommandId
): boolean {
  switch (command) {
    case "rotate":
      return normalizeAngle(state.rotationDeg) !== 0
    case "extrude":
      return state.extruded
    case "wireframe":
      return state.wireframe
    case "accent":
      return state.accentOrange
    case "mirror":
      return state.mirrorX
    case "clone":
      return state.cloneOrbit > 0
    case "grid":
      return state.gridSnap
    case "reset":
      return false
  }
}

export function formatCommandStatus(
  state: ArtboardState,
  command: PieCommandId
): string {
  switch (command) {
    case "rotate":
      return `${normalizeAngle(state.rotationDeg)}° → ${normalizeAngle(state.rotationDeg + 45)}°`
    case "extrude":
      return state.extruded ? "ASSEMBLE" : "EXPLODE"
    case "wireframe":
      return state.wireframe ? "CAD → SOLID" : "SOLID → CAD"
    case "accent":
      return state.accentOrange ? "#FF4D00 → STD" : "STD → #FF4D00"
    case "mirror":
      return state.mirrorX ? "FLIP → NORM" : "NORM → FLIP"
    case "clone":
      return state.cloneOrbit === 0
        ? "0× → 3× SAT"
        : state.cloneOrbit === 3
          ? "3× → 6× SAT"
          : "6× → OFF"
    case "grid":
      return state.gridSnap ? "40PX → 20PX" : "20PX → 40PX"
    case "reset":
      return "BASELINE"
  }
}

export function normalizeAngle(deg: number): number {
  return ((Math.round(deg) % 360) + 360) % 360
}

function polarPoint(cx: number, cy: number, r: number, deg: number): PiePoint {
  const rad = (deg * Math.PI) / 180
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  }
}

export function buildPieSectorPath(index: number): string {
  const cx = PIE_VIEWBOX_CENTER
  const cy = PIE_VIEWBOX_CENTER
  const gapDeg = 2.6
  const centerDeg = -90 + index * 45
  const startDeg = centerDeg - 22.5 + gapDeg / 2
  const endDeg = centerDeg + 22.5 - gapDeg / 2
  const rIn = PIE_RADIUS_INNER
  const rOut = PIE_RADIUS_OUTER
  const cornerOut = 6.5
  const cornerIn = 4.5
  const dAngOut = (cornerOut / rOut) * (180 / Math.PI)
  const dAngIn = (cornerIn / rIn) * (180 / Math.PI)

  const inStartRad = polarPoint(cx, cy, rIn + cornerIn, startDeg)
  const outStartRad = polarPoint(cx, cy, rOut - cornerOut, startDeg)
  const outStartCorner = polarPoint(cx, cy, rOut, startDeg)
  const outStartArc = polarPoint(cx, cy, rOut, startDeg + dAngOut)

  const outEndArc = polarPoint(cx, cy, rOut, endDeg - dAngOut)
  const outEndCorner = polarPoint(cx, cy, rOut, endDeg)
  const outEndRad = polarPoint(cx, cy, rOut - cornerOut, endDeg)

  const inEndRad = polarPoint(cx, cy, rIn + cornerIn, endDeg)
  const inEndCorner = polarPoint(cx, cy, rIn, endDeg)
  const inEndArc = polarPoint(cx, cy, rIn, endDeg - dAngIn)

  const inStartArc = polarPoint(cx, cy, rIn, startDeg + dAngIn)
  const inStartCorner = polarPoint(cx, cy, rIn, startDeg)

  return [
    `M ${inStartRad.x.toFixed(2)} ${inStartRad.y.toFixed(2)}`,
    `L ${outStartRad.x.toFixed(2)} ${outStartRad.y.toFixed(2)}`,
    `Q ${outStartCorner.x.toFixed(2)} ${outStartCorner.y.toFixed(2)} ${outStartArc.x.toFixed(2)} ${outStartArc.y.toFixed(2)}`,
    `A ${rOut} ${rOut} 0 0 1 ${outEndArc.x.toFixed(2)} ${outEndArc.y.toFixed(2)}`,
    `Q ${outEndCorner.x.toFixed(2)} ${outEndCorner.y.toFixed(2)} ${outEndRad.x.toFixed(2)} ${outEndRad.y.toFixed(2)}`,
    `L ${inEndRad.x.toFixed(2)} ${inEndRad.y.toFixed(2)}`,
    `Q ${inEndCorner.x.toFixed(2)} ${inEndCorner.y.toFixed(2)} ${inEndArc.x.toFixed(2)} ${inEndArc.y.toFixed(2)}`,
    `A ${rIn} ${rIn} 0 0 0 ${inStartArc.x.toFixed(2)} ${inStartArc.y.toFixed(2)}`,
    `Q ${inStartCorner.x.toFixed(2)} ${inStartCorner.y.toFixed(2)} ${inStartRad.x.toFixed(2)} ${inStartRad.y.toFixed(2)}`,
    "Z",
  ].join(" ")
}

export function buildPieOuterRimPath(index: number): string {
  const cx = PIE_VIEWBOX_CENTER
  const cy = PIE_VIEWBOX_CENTER
  const gapDeg = 5.4
  const centerDeg = -90 + index * 45
  const startDeg = centerDeg - 22.5 + gapDeg / 2
  const endDeg = centerDeg + 22.5 - gapDeg / 2
  const rimR = PIE_RADIUS_OUTER - 2

  const p1 = polarPoint(cx, cy, rimR, startDeg)
  const p2 = polarPoint(cx, cy, rimR, endDeg)

  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${rimR} ${rimR} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
}

export function buildPiePipPosition(index: number): PiePoint {
  const centerDeg = -90 + index * 45
  return polarPoint(
    PIE_VIEWBOX_CENTER,
    PIE_VIEWBOX_CENTER,
    PIE_RADIUS_INNER + 10,
    centerDeg
  )
}

export const PIE_SECTOR_GEOMETRY = PIE_COMMANDS.map((cmd) => ({
  id: cmd.id,
  index: cmd.index,
  sectorPath: buildPieSectorPath(cmd.index),
  rimPath: buildPieOuterRimPath(cmd.index),
  pip: buildPiePipPosition(cmd.index),
}))

export type VernierTick = {
  readonly key: string
  readonly x1: number
  readonly y1: number
  readonly x2: number
  readonly y2: number
  readonly major: boolean
  readonly cardinal: boolean
}

export const PIE_VERNIER_TICKS: readonly VernierTick[] = Array.from(
  { length: 72 },
  (_, i) => {
    const deg = i * 5 - 90
    const cardinal = i % 9 === 0
    const major = i % 3 === 0
    const rOuter = PIE_RADIUS_OUTER + 16
    const rInner = cardinal
      ? PIE_RADIUS_OUTER + 8.5
      : major
        ? PIE_RADIUS_OUTER + 11.5
        : PIE_RADIUS_OUTER + 13.5
    const p1 = polarPoint(PIE_VIEWBOX_CENTER, PIE_VIEWBOX_CENTER, rInner, deg)
    const p2 = polarPoint(PIE_VIEWBOX_CENTER, PIE_VIEWBOX_CENTER, rOuter, deg)
    return {
      key: `tick-${i}`,
      x1: Number(p1.x.toFixed(2)),
      y1: Number(p1.y.toFixed(2)),
      x2: Number(p2.x.toFixed(2)),
      y2: Number(p2.y.toFixed(2)),
      major,
      cardinal,
    }
  }
)

type Vec3 = readonly [number, number, number]
type FaceMaterial =
  | "ceramic"
  | "silver"
  | "chrome"
  | "obsidian"
  | "leather"
  | "graphite"
  | "knurl-dark"
  | "knurl-light"
  | "orange"
  | "orange-deep"
  | "glass"
  | "glass-violet"
  | "sensor"
  | "lcd"
  | "lcd-dark"
  | "pcb"
  | "gold"
  | "copper"
  | "brass"
  | "crimson"
  | "teal"
  | "foam"
  | "yellow"
  | "cobalt"
  | "ochre"
  | "beige"
  | "beige-dark"
  | "oled"

export type ProjectedFace = {
  readonly key: string
  readonly points: string
  readonly depth: number
  readonly fill: string
  readonly stroke: string
  readonly strokeWidth: number
  readonly front: boolean
  readonly accent: boolean
  readonly previewGlow: boolean
}

export type ProjectedEdge = {
  readonly key: string
  readonly x1: number
  readonly y1: number
  readonly x2: number
  readonly y2: number
  readonly hidden: boolean
  readonly accent: boolean
}

export type ProjectedStrut = {
  readonly key: string
  readonly x1: number
  readonly y1: number
  readonly x2: number
  readonly y2: number
  readonly ghost: boolean
}

export type ProjectedDetailLine = {
  readonly key: string
  readonly x1: number
  readonly y1: number
  readonly x2: number
  readonly y2: number
  readonly color: string
  readonly width: number
}

export type ProjectedDetailCircle = {
  readonly key: string
  readonly cx: number
  readonly cy: number
  readonly rx: number
  readonly ry: number
  readonly fill: string
  readonly stroke?: string
}

export type ProjectedDetailPoly = {
  readonly key: string
  readonly points: string
  readonly fill: string
  readonly stroke?: string
  readonly strokeWidth?: number
}

export type ProjectedMeshLayer = {
  readonly key: string
  readonly depth: number
  readonly faces: readonly ProjectedFace[]
  readonly details: {
    readonly lines: readonly ProjectedDetailLine[]
    readonly circles: readonly ProjectedDetailCircle[]
    readonly polys: readonly ProjectedDetailPoly[]
  }
}

export type ProjectedSatelliteFace = {
  readonly key: string
  readonly points: string
  readonly fill: string
  readonly depth: number
}

export type ProjectedSatellite = {
  readonly key: string
  readonly cx: number
  readonly cy: number
  readonly depth: number
  readonly faces: readonly ProjectedSatelliteFace[]
  readonly tetherX1: number
  readonly tetherY1: number
  readonly ghost: boolean
}

export type ProjectedAxis = {
  readonly id: "x" | "y" | "z"
  readonly x2: number
  readonly y2: number
  readonly lx: number
  readonly ly: number
  readonly label: string
}

export type ProjectedSculpture = {
  readonly layers: readonly ProjectedMeshLayer[]
  readonly wireframeEdges: readonly ProjectedEdge[]
  readonly struts: readonly ProjectedStrut[]
  readonly vertices: readonly { readonly key: string; readonly x: number; readonly y: number }[]
  readonly backSatellites: readonly ProjectedSatellite[]
  readonly frontSatellites: readonly ProjectedSatellite[]
  readonly orbitRingPath: string
  readonly previewArcPath: string | null
  readonly axes: readonly ProjectedAxis[]
  readonly elevationCallout: {
    readonly x: number
    readonly yTop: number
    readonly yBottom: number
    readonly label: string
  } | null
}

type RawPoly = {
  readonly id: string
  readonly verts: readonly Vec3[]
  readonly material: FaceMaterial
  readonly accentMaterial?: FaceMaterial
  readonly previewAccent?: boolean
}

type RawDetailLine = {
  readonly id: string
  readonly a: Vec3
  readonly b: Vec3
  readonly normal: Vec3
  readonly color: string
  readonly width: number
}

type RawDetailCircle = {
  readonly id: string
  readonly center: Vec3
  readonly normal: Vec3
  readonly rx: number
  readonly ry: number
  readonly fill: string
  readonly stroke?: string
}

type RawDetailPoly = {
  readonly id: string
  readonly verts: readonly Vec3[]
  readonly normal: Vec3
  readonly fill: string
  readonly stroke?: string
  readonly strokeWidth?: number
}

type RawMeshPart = {
  readonly id: string
  readonly anchor: Vec3
  readonly depthBias?: number
  readonly polys: readonly RawPoly[]
  readonly detailLines?: readonly RawDetailLine[]
  readonly detailCircles?: readonly RawDetailCircle[]
  readonly detailPolys?: readonly RawDetailPoly[]
}

function sub3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
}

function normalize3(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / len, v[1] / len, v[2] / len]
}

function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function mixChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * clamp(t, 0, 1))
}

function mixRgb(
  c1: readonly [number, number, number],
  c2: readonly [number, number, number],
  t: number
): string {
  return `rgb(${mixChannel(c1[0], c2[0], t)}, ${mixChannel(c1[1], c2[1], t)}, ${mixChannel(c1[2], c2[2], t)})`
}

// Right-handed +Y-up projection into camera space (R, U, V) looking down at pitchRad.
function projectPoint(
  p: Vec3,
  yawRad: number,
  pitchRad: number,
  mirrorScale: number,
  scale: number
): Vec3 {
  const safeMirror =
    Math.abs(mirrorScale) < 0.04 ? (mirrorScale < 0 ? -0.04 : 0.04) : mirrorScale
  const mx = p[0] * safeMirror
  const my = p[1]
  const mz = p[2]

  const cosY = Math.cos(yawRad)
  const sinY = Math.sin(yawRad)
  const rx = mx * cosY + mz * sinY
  const rz = -mx * sinY + mz * cosY

  const cosP = Math.cos(pitchRad)
  const sinP = Math.sin(pitchRad)
  const cy = my * cosP - rz * sinP
  const cz = my * sinP + rz * cosP

  return [rx * scale, -cy * scale, cz * scale]
}

function projectNormal(
  n: Vec3,
  yawRad: number,
  pitchRad: number,
  mirrorScale: number
): Vec3 {
  const flippedX = mirrorScale < 0 ? -n[0] : n[0]
  const cosY = Math.cos(yawRad)
  const sinY = Math.sin(yawRad)
  const rx = flippedX * cosY + n[2] * sinY
  const rz = -flippedX * sinY + n[2] * cosY

  const cosP = Math.cos(pitchRad)
  const sinP = Math.sin(pitchRad)
  const cy = n[1] * cosP - rz * sinP
  const cz = n[1] * sinP + rz * cosP

  return normalize3([rx, cy, cz])
}

function makeBox(
  prefix: string,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  material: FaceMaterial,
  accentMaterial?: FaceMaterial
): RawPoly[] {
  const pa = Boolean(accentMaterial)
  const sideAccent = accentMaterial === "orange" ? "orange-deep" : accentMaterial
  return [
    {
      id: `${prefix}-top`,
      verts: [
        [x0, y1, z1],
        [x1, y1, z1],
        [x1, y1, z0],
        [x0, y1, z0],
      ],
      material,
      accentMaterial,
      previewAccent: pa,
    },
    {
      id: `${prefix}-bot`,
      verts: [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y0, z1],
        [x0, y0, z1],
      ],
      material,
      accentMaterial: sideAccent,
    },
    {
      id: `${prefix}-front`,
      verts: [
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
      material,
      accentMaterial,
      previewAccent: pa,
    },
    {
      id: `${prefix}-back`,
      verts: [
        [x1, y0, z0],
        [x0, y0, z0],
        [x0, y1, z0],
        [x1, y1, z0],
      ],
      material,
      accentMaterial: sideAccent,
    },
    {
      id: `${prefix}-right`,
      verts: [
        [x1, y0, z1],
        [x1, y0, z0],
        [x1, y1, z0],
        [x1, y1, z1],
      ],
      material,
      accentMaterial: sideAccent,
      previewAccent: pa,
    },
    {
      id: `${prefix}-left`,
      verts: [
        [x0, y0, z0],
        [x0, y0, z1],
        [x0, y1, z1],
        [x0, y1, z0],
      ],
      material,
      accentMaterial: sideAccent,
    },
  ]
}

function makeExtrudedRingY(
  prefix: string,
  ring: readonly [number, number][],
  y0: number,
  y1: number,
  material: FaceMaterial,
  options?: {
    bevelTop?: number
    bevelBot?: number
    accentMaterial?: FaceMaterial
    topMaterial?: FaceMaterial
    alternateKnurl?: boolean
  }
): RawPoly[] {
  const bTop = options?.bevelTop ?? 0
  const bBot = options?.bevelBot ?? 0
  const acc = options?.accentMaterial
  const sideAcc = acc === "orange" ? "orange-deep" : acc
  const topMat = options?.topMaterial ?? material

  const shrink = (pts: readonly [number, number][], inset: number): [number, number][] => {
    if (inset <= 0) return pts.map((p) => [p[0], p[1]])
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length
    const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length
    return pts.map(([x, z]) => {
      const dx = x - cx
      const dz = z - cz
      const len = Math.hypot(dx, dz) || 1
      const factor = Math.max(0.2, (len - inset) / len)
      return [cx + dx * factor, cz + dz * factor]
    })
  }

  const midTopRing: Vec3[] = ring.map(([x, z]) => [x, y1 - bTop, z])
  const midBotRing: Vec3[] = ring.map(([x, z]) => [x, y0 + bBot, z])
  const topCapPts = shrink(ring, bTop)
  const botCapPts = shrink(ring, bBot)
  const topCapRing: Vec3[] = topCapPts.map(([x, z]) => [x, y1, z])
  const botCapRing: Vec3[] = botCapPts.map(([x, z]) => [x, y0, z])

  const polys: RawPoly[] = [
    {
      id: `${prefix}-top`,
      verts: topCapRing,
      material: topMat,
      accentMaterial: acc,
      previewAccent: Boolean(acc),
    },
    {
      id: `${prefix}-bot`,
      verts: [...botCapRing].reverse(),
      material,
      accentMaterial: sideAcc,
    },
  ]

  for (let i = 0; i < ring.length; i++) {
    const next = (i + 1) % ring.length
    const sMat: FaceMaterial = options?.alternateKnurl
      ? i % 2 === 0
        ? "knurl-dark"
        : "knurl-light"
      : material
    polys.push({
      id: `${prefix}-s-${i}`,
      verts: [midBotRing[i], midBotRing[next], midTopRing[next], midTopRing[i]],
      material: sMat,
      accentMaterial: sideAcc,
      previewAccent: Boolean(acc) && i < ring.length / 2,
    })
    if (bTop > 0) {
      polys.push({
        id: `${prefix}-bt-${i}`,
        verts: [midTopRing[i], midTopRing[next], topCapRing[next], topCapRing[i]],
        material: topMat,
        accentMaterial: acc,
        previewAccent: Boolean(acc),
      })
    }
    if (bBot > 0) {
      polys.push({
        id: `${prefix}-bb-${i}`,
        verts: [botCapRing[i], botCapRing[next], midBotRing[next], midBotRing[i]],
        material,
        accentMaterial: sideAcc,
      })
    }
  }
  return polys
}

function makeStadiumRing(
  halfW: number,
  halfD: number,
  arcSegs = 6
): [number, number][] {
  const r = Math.min(halfD, halfW)
  const flatHalf = Math.max(0, halfW - r)
  const pts: [number, number][] = []
  for (let i = 0; i <= arcSegs; i++) {
    const theta = Math.PI / 2 - (i / arcSegs) * Math.PI
    pts.push([flatHalf + Math.cos(theta) * r, Math.sin(theta) * r])
  }
  for (let i = 0; i <= arcSegs; i++) {
    const theta = -Math.PI / 2 - (i / arcSegs) * Math.PI
    pts.push([-flatHalf + Math.cos(theta) * r, Math.sin(theta) * r])
  }
  return pts
}

function makeRoundedRectRingZ(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  radii: readonly [number, number, number, number],
  arcSegs = 4
): [number, number][] {
  const [rTR, rTL, rBL, rBR] = radii
  const corners: { cx: number; cy: number; r: number; a0: number; a1: number }[] = [
    { cx: x1 - rTR, cy: y1 - rTR, r: rTR, a0: 0, a1: Math.PI / 2 },
    { cx: x0 + rTL, cy: y1 - rTL, r: rTL, a0: Math.PI / 2, a1: Math.PI },
    { cx: x0 + rBL, cy: y0 + rBL, r: rBL, a0: Math.PI, a1: Math.PI * 1.5 },
    { cx: x1 - rBR, cy: y0 + rBR, r: rBR, a0: Math.PI * 1.5, a1: Math.PI * 2 },
  ]
  const pts: [number, number][] = []
  for (const c of corners) {
    for (let i = 0; i <= arcSegs; i++) {
      const a = c.a0 + (i / arcSegs) * (c.a1 - c.a0)
      pts.push([c.cx + Math.cos(a) * c.r, c.cy + Math.sin(a) * c.r])
    }
  }
  return pts
}

function makeExtrudedRingZ(
  prefix: string,
  ringXY: readonly [number, number][],
  z0: number,
  z1: number,
  material: FaceMaterial,
  options?: {
    bevelFront?: number
    bevelBack?: number
    accentMaterial?: FaceMaterial
    frontMaterial?: FaceMaterial
  }
): RawPoly[] {
  const bF = options?.bevelFront ?? 0
  const bB = options?.bevelBack ?? 0
  const acc = options?.accentMaterial
  const sideAcc = acc === "orange" ? "orange-deep" : acc
  const frontMat = options?.frontMaterial ?? material

  const shrink = (pts: readonly [number, number][], inset: number): [number, number][] => {
    if (inset <= 0) return pts.map((p) => [p[0], p[1]])
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length
    const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length
    return pts.map(([x, y]) => {
      const dx = x - cx
      const dy = y - cy
      const len = Math.hypot(dx, dy) || 1
      const factor = Math.max(0.25, (len - inset) / len)
      return [cx + dx * factor, cy + dy * factor]
    })
  }

  const midFront: Vec3[] = ringXY.map(([x, y]) => [x, y, z1 - bF])
  const midBack: Vec3[] = ringXY.map(([x, y]) => [x, y, z0 + bB])
  const frontCap: Vec3[] = shrink(ringXY, bF).map(([x, y]) => [x, y, z1])
  const backCap: Vec3[] = shrink(ringXY, bB).map(([x, y]) => [x, y, z0])

  const polys: RawPoly[] = [
    {
      id: `${prefix}-front`,
      verts: frontCap,
      material: frontMat,
      accentMaterial: acc,
      previewAccent: Boolean(acc),
    },
    {
      id: `${prefix}-back`,
      verts: [...backCap].reverse(),
      material,
      accentMaterial: sideAcc,
    },
  ]

  for (let i = 0; i < ringXY.length; i++) {
    const next = (i + 1) % ringXY.length
    polys.push({
      id: `${prefix}-s-${i}`,
      verts: [midFront[i], midBack[i], midBack[next], midFront[next]],
      material,
      accentMaterial: sideAcc,
    })
    if (bF > 0) {
      polys.push({
        id: `${prefix}-bf-${i}`,
        verts: [frontCap[i], midFront[i], midFront[next], frontCap[next]],
        material: frontMat,
        accentMaterial: acc,
        previewAccent: Boolean(acc),
      })
    }
    if (bB > 0) {
      polys.push({
        id: `${prefix}-bb-${i}`,
        verts: [midBack[i], backCap[i], backCap[next], midBack[next]],
        material,
        accentMaterial: sideAcc,
      })
    }
  }
  return polys
}

function makeCylinderY(
  prefix: string,
  segments: number,
  radius: number,
  y0: number,
  y1: number,
  cx: number,
  cz: number,
  material: FaceMaterial,
  options?: {
    bevelTop?: number
    accentMaterial?: FaceMaterial
    topMaterial?: FaceMaterial
    knurl?: boolean
  }
): RawPoly[] {
  const ring: [number, number][] = []
  for (let i = 0; i < segments; i++) {
    const theta = (-i / segments) * Math.PI * 2
    ring.push([cx + Math.cos(theta) * radius, cz + Math.sin(theta) * radius])
  }
  return makeExtrudedRingY(prefix, ring, y0, y1, material, {
    bevelTop: options?.bevelTop ?? 0.9,
    accentMaterial: options?.accentMaterial,
    topMaterial: options?.topMaterial,
    alternateKnurl: options?.knurl,
  })
}

function makeFrustumZ(
  prefix: string,
  segments: number,
  rBack: number,
  rFront: number,
  z0: number,
  z1: number,
  cx: number,
  cy: number,
  material: FaceMaterial,
  options?: {
    frontMaterial?: FaceMaterial
    backMaterial?: FaceMaterial
    accentMaterial?: FaceMaterial
    knurl?: boolean
    openFront?: boolean
  }
): RawPoly[] {
  const frontRing: Vec3[] = []
  const backRing: Vec3[] = []
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2
    frontRing.push([cx + Math.cos(theta) * rFront, cy + Math.sin(theta) * rFront, z1])
    backRing.push([cx + Math.cos(theta) * rBack, cy + Math.sin(theta) * rBack, z0])
  }
  const acc = options?.accentMaterial
  const sideAcc = acc === "orange" ? "orange-deep" : acc
  const polys: RawPoly[] = []

  if (!options?.openFront) {
    polys.push({
      id: `${prefix}-front`,
      verts: frontRing,
      material: options?.frontMaterial ?? material,
      accentMaterial:
        options?.frontMaterial === "glass" || options?.frontMaterial === "glass-violet"
          ? undefined
          : acc,
      previewAccent: Boolean(acc),
    })
  }
  polys.push({
    id: `${prefix}-back`,
    verts: [...backRing].reverse(),
    material: options?.backMaterial ?? material,
    accentMaterial: sideAcc,
  })

  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments
    const sideMat: FaceMaterial = options?.knurl
      ? i % 2 === 0
        ? "knurl-dark"
        : "knurl-light"
      : material
    polys.push({
      id: `${prefix}-s-${i}`,
      verts: [frontRing[i], backRing[i], backRing[next], frontRing[next]],
      material: sideMat,
      accentMaterial: sideAcc,
      previewAccent: Boolean(acc),
    })
  }
  return polys
}

function makeSlantedCase(
  prefix: string,
  x0: number,
  x1: number,
  zBack: number,
  zFront: number,
  yBot: number,
  yTopBack: number,
  yTopFront: number,
  c: number,
  material: FaceMaterial,
  accentMaterial?: FaceMaterial
): RawPoly[] {
  const ring: readonly [number, number][] = [
    [x0 + c, zFront],
    [x1 - c, zFront],
    [x1, zFront - c],
    [x1, zBack + c],
    [x1 - c, zBack],
    [x0 + c, zBack],
    [x0, zBack + c],
    [x0, zFront - c],
  ]
  const yAtZ = (z: number) => {
    const t = (z - zBack) / Math.max(1, zFront - zBack)
    return yTopBack + (yTopFront - yTopBack) * t
  }
  const topRing: Vec3[] = ring.map(([x, z]) => [x, yAtZ(z), z])
  const botRing: Vec3[] = ring.map(([x, z]) => [x, yBot, z])
  const sideAcc = accentMaterial === "orange" ? "orange-deep" : accentMaterial

  const polys: RawPoly[] = [
    {
      id: `${prefix}-top`,
      verts: topRing,
      material,
      accentMaterial,
      previewAccent: Boolean(accentMaterial),
    },
    {
      id: `${prefix}-bot`,
      verts: [...botRing].reverse(),
      material,
      accentMaterial: sideAcc,
    },
  ]
  for (let i = 0; i < ring.length; i++) {
    const next = (i + 1) % ring.length
    polys.push({
      id: `${prefix}-s-${i}`,
      verts: [botRing[i], botRing[next], topRing[next], topRing[i]],
      material,
      accentMaterial: sideAcc,
      previewAccent: Boolean(accentMaterial) && i < 3,
    })
  }
  return polys
}

function makeSculptedKeycap(
  prefix: string,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  yBase: number,
  height: number,
  tiltY: number,
  material: FaceMaterial,
  accentMaterial?: FaceMaterial
): RawPoly[] {
  const inset = 1.7
  const yTopBack = yBase + height + tiltY
  const yTopFront = yBase + height
  const b0: Vec3 = [x0, yBase, z1]
  const b1: Vec3 = [x1, yBase, z1]
  const b2: Vec3 = [x1, yBase + tiltY * 0.4, z0]
  const b3: Vec3 = [x0, yBase + tiltY * 0.4, z0]
  const t0: Vec3 = [x0 + inset, yTopFront, z1 - inset]
  const t1: Vec3 = [x1 - inset, yTopFront, z1 - inset]
  const t2: Vec3 = [x1 - inset, yTopBack, z0 + inset]
  const t3: Vec3 = [x0 + inset, yTopBack, z0 + inset]
  const sideAcc = accentMaterial === "orange" ? "orange-deep" : accentMaterial
  return [
    {
      id: `${prefix}-top`,
      verts: [t0, t1, t2, t3],
      material,
      accentMaterial,
      previewAccent: Boolean(accentMaterial),
    },
    { id: `${prefix}-f`, verts: [b0, b1, t1, t0], material, accentMaterial: sideAcc },
    { id: `${prefix}-r`, verts: [b1, b2, t2, t1], material, accentMaterial: sideAcc },
    { id: `${prefix}-bk`, verts: [b2, b3, t3, t2], material, accentMaterial: sideAcc },
    { id: `${prefix}-l`, verts: [b3, b0, t0, t3], material, accentMaterial: sideAcc },
  ]
}

function buildCameraModel(sep: number): {
  parts: RawMeshPart[]
  struts: { a: Vec3; b: Vec3 }[]
  calloutY: [number, number]
} {
  const topLift = sep * 42
  const botDrop = -sep * 34
  const sensorShift = sep * 18
  const lens1Shift = sep * 36
  const lens2Shift = sep * 58
  const lens3Shift = sep * 82

  const bodyRing = makeStadiumRing(74, 21.5, 6)
  const lensCx = -6
  const lensCy = -3

  const irisZ = 70 + lens3Shift
  const irisVerts: Vec3[] = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6
    return [lensCx + Math.cos(a) * 11.5, lensCy + Math.sin(a) * 11.5, irisZ + 2.6]
  })

  const parts: RawMeshPart[] = [
    {
      id: "cam-baseplate",
      anchor: [0, -35 + botDrop, 0],
      polys: [
        ...makeExtrudedRingY("cam-base", bodyRing, -39 + botDrop, -29 + botDrop, "silver", {
          bevelBot: 1.8,
          accentMaterial: "graphite",
        }),
        ...makeCylinderY("cam-tripod", 12, 6.5, -40.5 + botDrop, -39 + botDrop, 0, 0, "chrome"),
      ],
    },
    {
      id: "cam-body",
      anchor: [0, -3, 0],
      polys: [
        ...makeExtrudedRingY("cam-leather", bodyRing, -29, 22, "leather"),
        ...makeBox("cam-lug-l", -77.5, -73, 11, 17, -3.5, 3.5, "chrome"),
        ...makeBox("cam-lug-r", 73, 77.5, 11, 17, -3.5, 3.5, "chrome"),
        ...makeBox("cam-selftimer", 48, 52.5, -14, 4, 20.5, 24.5, "chrome"),
        ...makeBox("cam-rear-bezel", -52, 26, -21, 18, -23.5, -21, "obsidian"),
        ...makeBox("cam-rear-lcd", -48, 22, -18, 15, -24.3, -23.2, "glass"),
        ...makeFrustumZ("cam-eyepiece", 14, 8.2, 7.2, -26.5, -21.2, 46, 12, "obsidian", {
          backMaterial: "glass",
        }),
        ...makeBox("cam-rear-btn-1", 32, 39, -14, -9, -23.5, -21, "graphite"),
        ...makeBox("cam-rear-btn-2", 43, 50, -14, -9, -23.5, -21, "graphite"),
        ...makeBox("cam-rear-btn-3", 32, 39, -4, 1, -23.5, -21, "graphite"),
        ...makeBox("cam-rear-btn-4", 43, 50, -4, 1, -23.5, -21, "orange"),
      ],
      detailCircles: [
        {
          id: "cam-badge",
          center: [46, 11, 22.4],
          normal: [0, 0, 1],
          rx: 5.2,
          ry: 5.2,
          fill: "#dc2626",
          stroke: "#111111",
        },
        {
          id: "cam-badge-dot",
          center: [46, 11, 22.6],
          normal: [0, 0, 1],
          rx: 1.6,
          ry: 1.6,
          fill: "rgba(255,255,255,0.85)",
        },
      ],
      detailLines: [
        {
          id: "lcd-grid-h1",
          a: [-44, 4, -24.6],
          b: [18, 4, -24.6],
          normal: [0, 0, -1],
          color: "rgba(186, 230, 253, 0.35)",
          width: 0.9,
        },
        {
          id: "lcd-grid-h2",
          a: [-44, -7, -24.6],
          b: [18, -7, -24.6],
          normal: [0, 0, -1],
          color: "rgba(186, 230, 253, 0.35)",
          width: 0.9,
        },
        {
          id: "lcd-grid-v1",
          a: [-24, -15, -24.6],
          b: [-24, 12, -24.6],
          normal: [0, 0, -1],
          color: "rgba(186, 230, 253, 0.35)",
          width: 0.9,
        },
        {
          id: "lcd-grid-v2",
          a: [-2, -15, -24.6],
          b: [-2, 12, -24.6],
          normal: [0, 0, -1],
          color: "rgba(186, 230, 253, 0.35)",
          width: 0.9,
        },
      ],
    },
    {
      id: "cam-top-plate",
      anchor: [0, 31 + topLift, 0],
      polys: [
        ...makeExtrudedRingY("cam-top", bodyRing, 22 + topLift, 38.5 + topLift, "silver", {
          bevelTop: 2.2,
          accentMaterial: "orange",
        }),
        ...makeBox("cam-vf-frame", 23, 55, 24.5 + topLift, 35.5 + topLift, 20.5, 22.8, "obsidian"),
        ...makeBox("cam-vf-glass", 25, 53, 26 + topLift, 34 + topLift, 22.4, 23.6, "glass"),
        ...makeBox("cam-rf-illum", -3, 14, 26 + topLift, 34 + topLift, 21.2, 23.1, "ceramic"),
        ...makeBox("cam-rf-spot", -21, -11, 27 + topLift, 33 + topLift, 21.2, 23.1, "glass"),
      ],
    },
    {
      id: "cam-top-hardware",
      anchor: [0, 44 + topLift, 2],
      depthBias: 9,
      polys: [
        ...makeBox("cam-shoe-base", -14, 14, 38.5 + topLift, 41.5 + topLift, -11, 11, "chrome"),
        ...makeBox("cam-shoe-l", -14, -10.5, 41.5 + topLift, 44 + topLift, -11, 11, "graphite"),
        ...makeBox("cam-shoe-r", 10.5, 14, 41.5 + topLift, 44 + topLift, -11, 11, "graphite"),
        ...makeBox("cam-shoe-pin", -3, 3, 41.4 + topLift, 42.3 + topLift, -3, 3, "gold"),
        ...makeCylinderY("cam-speed-dial", 16, 11.5, 38.5 + topLift, 46.5 + topLift, -33, 1, "obsidian", {
          knurl: true,
          topMaterial: "graphite",
        }),
        ...makeCylinderY("cam-shutter-collar", 14, 10.5, 38.5 + topLift, 43.5 + topLift, -55, 3, "chrome"),
        ...makeCylinderY("cam-shutter-btn", 14, 6.4, 43.5 + topLift, 50 + topLift, -55, 3, "orange", {
          bevelTop: 1.2,
        }),
        ...makeBox("cam-wind-lever", -66, -42, 40.5 + topLift, 43.2 + topLift, -18, -7, "chrome"),
        ...makeBox("cam-wind-tip", -72, -62, 40.2 + topLift, 43.6 + topLift, -22, -13, "obsidian"),
        ...makeCylinderY("cam-rewind-drum", 16, 11.5, 38.5 + topLift, 46 + topLift, 49, 0, "silver", {
          knurl: true,
          topMaterial: "chrome",
        }),
        ...makeBox("cam-rewind-arm", 44, 62, 46 + topLift, 48.2 + topLift, -2.5, 2.5, "chrome"),
      ],
    },
  ]

  if (sep > 0.08) {
    parts.push({
      id: "cam-cmos-sensor",
      anchor: [lensCx, lensCy, 16 + sensorShift],
      depthBias: 2,
      polys: [
        ...makeBox("cmos-pcb", -34, 24, -20, 14, 12 + sensorShift, 15.5 + sensorShift, "pcb"),
        ...makeBox("cmos-ribbon", 24, 44, -8, 4, 13 + sensorShift, 15 + sensorShift, "copper"),
        ...makeBox("cmos-frame", -26, 16, -15, 9, 15.4 + sensorShift, 18 + sensorShift, "gold"),
        ...makeBox("cmos-die", -22, 12, -12, 6, 17.8 + sensorShift, 19.2 + sensorShift, "sensor"),
      ],
    })
  }

  parts.push(
    {
      id: "cam-lens-mount",
      anchor: [lensCx, lensCy, 25 + lens1Shift * 0.55],
      polys: makeFrustumZ("lens-mount", 24, 31.5, 29.5, 21 + lens1Shift * 0.4, 29 + lens1Shift * 0.6, lensCx, lensCy, "chrome"),
    },
    {
      id: "cam-lens-barrel",
      anchor: [lensCx, lensCy, 41 + lens1Shift],
      polys: [
        ...makeFrustumZ("lens-focus-knurl", 24, 28, 28, 29 + lens1Shift, 47 + lens1Shift, lensCx, lensCy, "obsidian", {
          knurl: true,
        }),
        ...makeFrustumZ("lens-taper", 24, 28, 25.5, 47 + lens1Shift, 52 + lens1Shift, lensCx, lensCy, "silver", {
          accentMaterial: "orange",
        }),
      ],
    },
    {
      id: "cam-lens-aperture",
      anchor: [lensCx, lensCy, 57 + lens2Shift],
      polys: [
        ...makeFrustumZ("lens-ap-ring", 24, 25.5, 25.5, 52 + lens2Shift, 61 + lens2Shift, lensCx, lensCy, "obsidian", {
          knurl: true,
          accentMaterial: "orange",
        }),
        ...(sep > 0.08
          ? makeFrustumZ("lens-inner-glass", 20, 18, 18, 59 + lens2Shift, 62.5 + lens2Shift, lensCx, lensCy, "glass-violet", {
              frontMaterial: "glass-violet",
            })
          : []),
      ],
    },
    {
      id: "cam-lens-hood",
      anchor: [lensCx, lensCy, 70 + lens3Shift],
      polys: [
        ...makeFrustumZ("lens-hood-body", 24, 24.5, 27, 61 + lens3Shift, 71 + lens3Shift, lensCx, lensCy, "obsidian", {
          frontMaterial: "obsidian",
        }),
        ...makeFrustumZ("lens-front-rim", 22, 22, 22, 68 + lens3Shift, 71.5 + lens3Shift, lensCx, lensCy, "chrome", {
          frontMaterial: "obsidian",
        }),
        ...makeFrustumZ("lens-front-glass", 22, 19.2, 18.6, 68.5 + lens3Shift, 72.2 + lens3Shift, lensCx, lensCy, "glass-violet", {
          frontMaterial: "glass-violet",
        }),
      ],
      detailPolys: [
        {
          id: "lens-iris",
          verts: irisVerts,
          normal: [0, 0, 1],
          fill: "rgba(9, 12, 24, 0.72)",
          stroke: "rgba(147, 197, 253, 0.42)",
          strokeWidth: 0.85,
        },
      ],
      detailCircles: [
        {
          id: "lens-glint-1",
          center: [lensCx - 7.5, lensCy + 7.5, 72.8 + lens3Shift],
          normal: [0, 0, 1],
          rx: 5.5,
          ry: 2.5,
          fill: "rgba(224, 242, 254, 0.78)",
        },
        {
          id: "lens-glint-2",
          center: [lensCx + 6.5, lensCy - 6.5, 72.8 + lens3Shift],
          normal: [0, 0, 1],
          rx: 2.6,
          ry: 1.5,
          fill: "rgba(196, 181, 253, 0.65)",
        },
      ],
    }
  )

  const struts: { a: Vec3; b: Vec3 }[] = []
  if (sep > 0.06) {
    struts.push(
      { a: [-56, 22 + topLift, 0], b: [-56, -29 + botDrop, 0] },
      { a: [56, 22 + topLift, 0], b: [56, -29 + botDrop, 0] },
      { a: [lensCx, lensCy, 10 + sensorShift], b: [lensCx, lensCy, 72 + lens3Shift] }
    )
  }

  return { parts, struts, calloutY: [-42 + botDrop, 52 + topLift] }
}

function buildKeyboardModel(sep: number): {
  parts: RawMeshPart[]
  struts: { a: Vec3; b: Vec3 }[]
  calloutY: [number, number]
} {
  const caseDrop = -sep * 36
  const foamDrop = -sep * 16
  const plateLift = sep * 14
  const keyLift = sep * 42

  const makeRow = (
    prefix: string,
    z0: number,
    z1: number,
    yBase: number,
    specs: readonly { x0: number; x1: number; mat: FaceMaterial; acc?: FaceMaterial }[]
  ): RawPoly[] => {
    const out: RawPoly[] = []
    specs.forEach((k, i) => {
      out.push(
        ...makeSculptedKeycap(
          `${prefix}-${i}`,
          k.x0,
          k.x1,
          z0,
          z1,
          yBase + keyLift,
          8.6,
          1.4,
          k.mat,
          k.acc
        )
      )
    })
    return out
  }

  const row0 = makeRow("r0", -35, -24, 15.5, [
    { x0: -84, x1: -72, mat: "orange", acc: "orange" },
    { x0: -70.5, x1: -58.5, mat: "ceramic" },
    { x0: -57, x1: -45, mat: "ceramic" },
    { x0: -43.5, x1: -31.5, mat: "ceramic" },
    { x0: -30, x1: -18, mat: "ceramic" },
    { x0: -16.5, x1: -4.5, mat: "ceramic" },
    { x0: -3, x1: 9, mat: "ceramic" },
    { x0: 10.5, x1: 22.5, mat: "ceramic" },
    { x0: 24, x1: 36, mat: "ceramic" },
    { x0: 37.5, x1: 49.5, mat: "ceramic" },
    { x0: 51, x1: 68, mat: "graphite" },
  ])

  const row1 = makeRow("r1", -22.5, -11.5, 13.8, [
    { x0: -84, x1: -67, mat: "graphite" },
    { x0: -65.5, x1: -53.5, mat: "ceramic" },
    { x0: -52, x1: -40, mat: "ceramic" },
    { x0: -38.5, x1: -26.5, mat: "ceramic" },
    { x0: -25, x1: -13, mat: "ceramic" },
    { x0: -11.5, x1: 0.5, mat: "ceramic" },
    { x0: 2, x1: 14, mat: "ceramic" },
    { x0: 15.5, x1: 27.5, mat: "ceramic" },
    { x0: 29, x1: 41, mat: "ceramic" },
    { x0: 42.5, x1: 54.5, mat: "ceramic" },
    { x0: 56, x1: 70, mat: "graphite" },
    { x0: 71.5, x1: 84, mat: "graphite" },
  ])

  const row2 = makeRow("r2", -10, 1, 12.1, [
    { x0: -84, x1: -64, mat: "graphite" },
    { x0: -62.5, x1: -50.5, mat: "ceramic" },
    { x0: -49, x1: -37, mat: "ceramic" },
    { x0: -35.5, x1: -23.5, mat: "ceramic" },
    { x0: -22, x1: -10, mat: "ceramic" },
    { x0: -8.5, x1: 3.5, mat: "ceramic" },
    { x0: 5, x1: 17, mat: "ceramic" },
    { x0: 18.5, x1: 30.5, mat: "ceramic" },
    { x0: 32, x1: 44, mat: "ceramic" },
    { x0: 45.5, x1: 70, mat: "orange", acc: "orange" },
    { x0: 71.5, x1: 84, mat: "graphite" },
  ])

  const row3 = makeRow("r3", 2.5, 13.5, 10.4, [
    { x0: -84, x1: -58, mat: "graphite" },
    { x0: -56.5, x1: -44.5, mat: "ceramic" },
    { x0: -43, x1: -31, mat: "ceramic" },
    { x0: -29.5, x1: -17.5, mat: "ceramic" },
    { x0: -16, x1: -4, mat: "ceramic" },
    { x0: -2.5, x1: 9.5, mat: "ceramic" },
    { x0: 11, x1: 23, mat: "ceramic" },
    { x0: 24.5, x1: 36.5, mat: "ceramic" },
    { x0: 38, x1: 56, mat: "graphite" },
    { x0: 58, x1: 70, mat: "obsidian" },
    { x0: 71.5, x1: 84, mat: "graphite" },
  ])

  const row4 = makeRow("r4", 15, 26, 8.8, [
    { x0: -84, x1: -69, mat: "graphite" },
    { x0: -67.5, x1: -53, mat: "graphite" },
    { x0: -51.5, x1: -37, mat: "graphite" },
    { x0: -35.5, x1: 28, mat: "ceramic", acc: "orange" },
    { x0: 29.5, x1: 42.5, mat: "graphite" },
    { x0: 45, x1: 56.5, mat: "obsidian" },
    { x0: 58, x1: 69.5, mat: "obsidian" },
    { x0: 71, x1: 84, mat: "obsidian" },
  ])

  const switchPolys: RawPoly[] = []
  if (sep > 0.08) {
    const swCols = [-76, -54, -32, -10, 12, 34, 56, 76]
    const swRows = [-29, -16, -4, 8, 20]
    swRows.forEach((sz, rIdx) => {
      swCols.forEach((sx, cIdx) => {
        const ySw = 11.5 - rIdx * 1.1 + plateLift
        switchPolys.push(
          ...makeBox(`sw-h-${rIdx}-${cIdx}`, sx - 3.6, sx + 3.6, ySw, ySw + 3.4, sz - 3.6, sz + 3.6, "obsidian"),
          ...makeBox(`sw-s-${rIdx}-${cIdx}`, sx - 1.5, sx + 1.5, ySw + 3.4, ySw + 5.8, sz - 1.5, sz + 1.5, "orange")
        )
      })
    })
  }

  const parts: RawMeshPart[] = [
    {
      id: "kb-brass-weight",
      anchor: [0, -14.5 + caseDrop, -4],
      depthBias: -75,
      polys: [
        ...makeBox("kb-weight", -56, 56, -15.5 + caseDrop, -12 + caseDrop, -20, 12, "brass"),
        ...makeBox("kb-foot-1", -84, -70, -14.8 + caseDrop, -12 + caseDrop, -34, -26, "obsidian"),
        ...makeBox("kb-foot-2", 70, 84, -14.8 + caseDrop, -12 + caseDrop, -34, -26, "obsidian"),
        ...makeBox("kb-foot-3", -84, -70, -14.8 + caseDrop, -12 + caseDrop, 20, 28, "obsidian"),
        ...makeBox("kb-foot-4", 70, 84, -14.8 + caseDrop, -12 + caseDrop, 20, 28, "obsidian"),
      ],
    },
    {
      id: "kb-case",
      anchor: [0, -2 + caseDrop, -4],
      depthBias: -60,
      polys: [
        ...makeSlantedCase(
          "kb-chassis",
          -94,
          94,
          -42,
          34,
          -12 + caseDrop,
          13 + caseDrop,
          6 + caseDrop,
          7,
          "silver",
          "graphite"
        ),
        ...makeBox("kb-usbc-rim", -64, -50, -3 + caseDrop, 3 + caseDrop, -44, -41.5, "obsidian"),
        ...makeBox("kb-usbc-port", -62, -52, -1.6 + caseDrop, 1.6 + caseDrop, -44.6, -43.5, "chrome"),
      ],
    },
  ]

  if (sep > 0.08) {
    parts.push({
      id: "kb-foam",
      anchor: [0, 3 + foamDrop, -4],
      depthBias: -45,
      polys: makeBox("kb-poron", -86, 86, 1 + foamDrop, 4.2 + foamDrop, -37, 28, "foam"),
    })
  }

  if (sep > 0.04) {
    parts.push({
      id: "kb-pcb",
      anchor: [0, 6, -4],
      depthBias: -30,
      polys: [
        ...makeBox("kb-board", -87, 87, 4.5, 8.2, -37.5, 28.5, "pcb"),
        ...makeBox("kb-mcu", -12, 12, 8.1, 10, -14, 6, "obsidian"),
        ...makeBox("kb-pad-1", -72, -56, 8.1, 8.9, -28, -24, "gold"),
        ...makeBox("kb-pad-2", 42, 62, 8.1, 8.9, 14, 18, "gold"),
      ],
    })
  }

  parts.push(
    {
      id: "kb-plate",
      anchor: [0, 10.5 + plateLift, -4],
      depthBias: -15,
      polys: [
        ...makeBox("kb-switch-plate", -86, 86, 8.5 + plateLift, 11.4 + plateLift, -36.5, 27.5, "copper", "brass"),
        ...switchPolys,
      ],
    },
    { id: "kb-row-0", anchor: [0, 19 + keyLift, -29.5], depthBias: 20, polys: row0 },
    { id: "kb-row-1", anchor: [0, 17.5 + keyLift, -17], depthBias: 20, polys: row1 },
    {
      id: "kb-row-2",
      anchor: [0, 16 + keyLift, -4.5],
      depthBias: 20,
      polys: row2,
      detailLines: [
        {
          id: "kb-home-f",
          a: [-32.5, 21 + keyLift, -2.5],
          b: [-27.5, 21 + keyLift, -2.5],
          normal: [0, 1, 0],
          color: "rgba(17, 17, 17, 0.55)",
          width: 1.3,
        },
        {
          id: "kb-home-j",
          a: [8.5, 21 + keyLift, -2.5],
          b: [13.5, 21 + keyLift, -2.5],
          normal: [0, 1, 0],
          color: "rgba(17, 17, 17, 0.55)",
          width: 1.3,
        },
      ],
    },
    { id: "kb-row-3", anchor: [0, 14.5 + keyLift, 8], depthBias: 20, polys: row3 },
    { id: "kb-row-4", anchor: [0, 13 + keyLift, 20.5], depthBias: 20, polys: row4 },
    {
      id: "kb-knob",
      anchor: [77, 21 + keyLift, -29.5],
      depthBias: 22,
      polys: [
        ...makeCylinderY("kb-encoder-collar", 16, 9.2, 13 + keyLift, 16 + keyLift, 77, -29.5, "chrome"),
        ...makeCylinderY("kb-encoder", 18, 8.2, 16 + keyLift, 27 + keyLift, 77, -29.5, "obsidian", {
          knurl: true,
          topMaterial: "graphite",
          accentMaterial: "orange",
        }),
      ],
      detailLines: [
        {
          id: "kb-knob-index",
          a: [77, 27.3 + keyLift, -29.5],
          b: [77, 27.3 + keyLift, -22.8],
          normal: [0, 1, 0],
          color: "#ff4d00",
          width: 1.8,
        },
      ],
      detailCircles: [
        {
          id: "kb-knob-center",
          center: [77, 27.3 + keyLift, -29.5],
          normal: [0, 1, 0],
          rx: 2,
          ry: 2,
          fill: "#18181b",
          stroke: "rgba(255, 255, 255, 0.35)",
        },
      ],
    }
  )

  const struts: { a: Vec3; b: Vec3 }[] = []
  if (sep > 0.06) {
    for (const [sx, sz] of [
      [-80, -32],
      [80, -32],
      [80, 22],
      [-80, 22],
    ] as const) {
      struts.push({ a: [sx, 14 + keyLift, sz], b: [sx, 8 + caseDrop, sz] })
    }
  }

  return { parts, struts, calloutY: [-18 + caseDrop, 32 + keyLift] }
}

function buildHandheldModel(sep: number): {
  parts: RawMeshPart[]
  struts: { a: Vec3; b: Vec3 }[]
  calloutY: [number, number]
} {
  const frontShift = sep * 34
  const lensShift = sep * 52
  const backShift = -sep * 38
  const cartLift = sep * 46

  const shellRing = makeRoundedRectRingZ(-46, 46, -70, 68, [7, 7, 7, 22], 4)
  const bezelRing = makeRoundedRectRingZ(-37, 37, 2, 57, [4, 4, 4, 12], 3)

  const parts: RawMeshPart[] = [
    {
      id: "gb-cartridge",
      anchor: [0, 20 + cartLift * 0.55, -12 + backShift * 0.45],
      depthBias: -7,
      polys: [
        ...makeBox("gb-cart-body", -27, 27, 28 + cartLift, 72 + cartLift, -13.5 + backShift * 0.45, -4.5 + backShift * 0.45, "graphite", "obsidian"),
        ...makeBox("gb-cart-lip", -27, 27, 65 + cartLift, 72 + cartLift, -14.8 + backShift * 0.45, -13.5 + backShift * 0.45, "obsidian"),
        ...makeBox("gb-cart-art", -21, 21, 35 + cartLift, 61 + cartLift, -14.2 + backShift * 0.45, -13.4 + backShift * 0.45, "orange", "teal"),
        ...(sep > 0.08
          ? [
              ...makeBox("gb-cart-pins-1", -20, -10, 20 + cartLift, 28 + cartLift, -10.5 + backShift * 0.45, -7.5 + backShift * 0.45, "gold"),
              ...makeBox("gb-cart-pins-2", -6, 6, 20 + cartLift, 28 + cartLift, -10.5 + backShift * 0.45, -7.5 + backShift * 0.45, "gold"),
              ...makeBox("gb-cart-pins-3", 10, 20, 20 + cartLift, 28 + cartLift, -10.5 + backShift * 0.45, -7.5 + backShift * 0.45, "gold"),
            ]
          : []),
      ],
    },
    {
      id: "gb-back-shell",
      anchor: [0, -1, -11 + backShift],
      polys: [
        ...makeExtrudedRingZ("gb-back", shellRing, -17 + backShift, -4 + backShift, "ceramic", {
          bevelBack: 2,
          accentMaterial: "orange",
        }),
        ...makeBox("gb-batt-door", -25, 25, -56, -12, -18.6 + backShift, -16.8 + backShift, "silver", "orange-deep"),
        ...makeBox("gb-batt-latch", -6, 6, -16, -11, -19.2 + backShift, -18.4 + backShift, "graphite"),
        ...makeBox("gb-serial-sticker", -22, 22, -6, 10, -18 + backShift, -16.9 + backShift, "graphite"),
      ],
    },
    {
      id: "gb-pcb",
      anchor: [0, -1, 0],
      polys: [
        ...makeBox("gb-board", -39, 39, -62, 58, -2.6, 2.6, "pcb"),
        ...makeBox("gb-z80-cpu", -15, 15, -18, 12, 2.5, 5.8, "obsidian"),
        ...makeBox("gb-ram-chip", -28, -14, 24, 42, 2.5, 5.2, "obsidian"),
        ...makeBox("gb-cart-slot", -28, 28, 44, 56, -5.2, -2.5, "graphite"),
        ...makeFrustumZ("gb-speaker-mag", 16, 12.5, 11.5, 2.5, 7.2, 22, -46, "chrome", {
          frontMaterial: "graphite",
        }),
        ...makeBox("gb-gold-dpad", -31, -13, -31, -23, 2.5, 3.6, "gold"),
        ...makeBox("gb-gold-ab", 10, 32, -35, -21, 2.5, 3.6, "gold"),
      ],
    },
    {
      id: "gb-front-shell",
      anchor: [0, -1, 11 + frontShift],
      polys: [
        ...makeExtrudedRingZ("gb-front", shellRing, 4 + frontShift, 16.5 + frontShift, "ceramic", {
          bevelFront: 2.2,
          accentMaterial: "orange",
        }),
        ...makeBox("gb-vol-wheel", -48.5, -45.5, 18, 36, 4 + frontShift, 10 + frontShift, "obsidian"),
        ...makeBox("gb-link-port", 45.5, 48.5, 24, 38, 4 + frontShift, 10 + frontShift, "graphite"),
        ...makeBox("gb-power-sw", -34, -22, 67.5, 70.5, 6 + frontShift, 12 + frontShift, "graphite"),
      ],
      detailLines: [
        ...[0, 1, 2, 3, 4].map((i) => ({
          id: `gb-spk-${i}`,
          a: [18 + i * 4.4, -56 - i * 1.4, 16.9 + frontShift] as Vec3,
          b: [23 + i * 4.4, -46 - i * 1.4, 16.9 + frontShift] as Vec3,
          normal: [0, 0, 1] as Vec3,
          color: "rgba(17, 17, 17, 0.56)",
          width: 1.8,
        })),
        {
          id: "gb-top-groove",
          a: [-42, 61, 16.9 + frontShift],
          b: [42, 61, 16.9 + frontShift],
          normal: [0, 0, 1],
          color: "rgba(17, 17, 17, 0.2)",
          width: 1.2,
        },
      ],
    },
    {
      id: "gb-screen-lens",
      anchor: [0, 30, 18.5 + lensShift],
      depthBias: 6,
      polys: [
        ...makeExtrudedRingZ("gb-bezel", bezelRing, 16.2 + lensShift, 18.8 + lensShift, "graphite", {
          bevelFront: 0.9,
        }),
        ...makeBox("gb-lcd", -25.5, 25.5, 11, 48, 18.6 + lensShift, 19.9 + lensShift, "lcd"),
      ],
      detailPolys: [
        {
          id: "gb-glare",
          verts: [
            [-23, 46, 20.2 + lensShift],
            [-6, 46, 20.2 + lensShift],
            [-23, 24, 20.2 + lensShift],
          ],
          normal: [0, 0, 1],
          fill: "rgba(255, 255, 255, 0.24)",
        },
        {
          id: "gb-px-1",
          verts: [
            [-14, 20, 20.3 + lensShift],
            [-2, 20, 20.3 + lensShift],
            [-2, 28, 20.3 + lensShift],
            [-14, 28, 20.3 + lensShift],
          ],
          normal: [0, 0, 1],
          fill: "rgba(24, 52, 24, 0.72)",
        },
        {
          id: "gb-px-2",
          verts: [
            [-2, 28, 20.3 + lensShift],
            [12, 28, 20.3 + lensShift],
            [12, 36, 20.3 + lensShift],
            [-2, 36, 20.3 + lensShift],
          ],
          normal: [0, 0, 1],
          fill: "rgba(24, 52, 24, 0.72)",
        },
      ],
      detailLines: [
        {
          id: "gb-stripe-1",
          a: [-32, 52, 19.1 + lensShift],
          b: [32, 52, 19.1 + lensShift],
          normal: [0, 0, 1],
          color: "#9f1239",
          width: 1.5,
        },
        {
          id: "gb-stripe-2",
          a: [-32, 49.5, 19.1 + lensShift],
          b: [32, 49.5, 19.1 + lensShift],
          normal: [0, 0, 1],
          color: "#1e3a8a",
          width: 1.5,
        },
        {
          id: "gb-score-bar",
          a: [-20, 42, 20.3 + lensShift],
          b: [16, 42, 20.3 + lensShift],
          normal: [0, 0, 1],
          color: "rgba(24, 52, 24, 0.55)",
          width: 1.6,
        },
      ],
      detailCircles: [
        {
          id: "gb-led",
          center: [-31.5, 34, 19.2 + lensShift],
          normal: [0, 0, 1],
          rx: 2.3,
          ry: 2.3,
          fill: "#ff4d00",
        },
      ],
    },
    {
      id: "gb-controls",
      anchor: [0, -28, 19.5 + frontShift],
      depthBias: 7,
      polys: [
        ...makeBox("gb-dpad-h", -35, -9, -31.5, -22.5, 16.2 + frontShift, 21.5 + frontShift, "obsidian"),
        ...makeBox("gb-dpad-v", -26.5, -17.5, -40, -14, 16.2 + frontShift, 21.5 + frontShift, "obsidian"),
        ...makeFrustumZ("gb-col-b", 16, 8.2, 7.6, 16 + frontShift, 17.6 + frontShift, 12, -34, "silver"),
        ...makeFrustumZ("gb-btn-b", 16, 6.4, 5.8, 17.4 + frontShift, 22 + frontShift, 12, -34, "crimson", {
          frontMaterial: "crimson",
          accentMaterial: "obsidian",
        }),
        ...makeFrustumZ("gb-col-a", 16, 8.2, 7.6, 16 + frontShift, 17.6 + frontShift, 29, -23, "silver"),
        ...makeFrustumZ("gb-btn-a", 16, 6.4, 5.8, 17.4 + frontShift, 22 + frontShift, 29, -23, "crimson", {
          frontMaterial: "crimson",
          accentMaterial: "obsidian",
        }),
        ...makeBox("gb-sel", -15, -3.5, -56, -51.5, 16.2 + frontShift, 18.8 + frontShift, "graphite"),
        ...makeBox("gb-start", 3.5, 15, -56, -51.5, 16.2 + frontShift, 18.8 + frontShift, "graphite"),
      ],
      detailCircles: [
        {
          id: "gb-dpad-dish",
          center: [-22, -27, 21.8 + frontShift],
          normal: [0, 0, 1],
          rx: 3.1,
          ry: 3.1,
          fill: "rgba(255, 255, 255, 0.08)",
          stroke: "rgba(0, 0, 0, 0.55)",
        },
      ],
    },
  ]

  const struts: { a: Vec3; b: Vec3 }[] = []
  if (sep > 0.06) {
    struts.push(
      { a: [-35, 52, 18 + lensShift], b: [-35, 52, -16 + backShift] },
      { a: [35, 52, 18 + lensShift], b: [35, 52, -16 + backShift] },
      { a: [0, 56, -9 + backShift * 0.45], b: [0, 24 + cartLift, -9 + backShift * 0.45] }
    )
  }

  return { parts, struts, calloutY: [-70, 74 + cartLift] }
}

function buildHasselbladModel(sep: number): {
  parts: RawMeshPart[]
  struts: { a: Vec3; b: Vec3 }[]
  calloutY: [number, number]
} {
  const hoodLift = sep * 36
  const backShift = -sep * 38
  const lens1Shift = sep * 26
  const lens2Shift = sep * 52
  const lensCy = -4

  const hbIrisVerts: Vec3[] = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6
    return [Math.cos(a) * 13.2, lensCy + Math.sin(a) * 13.2, 79.6 + lens2Shift]
  })

  const parts: RawMeshPart[] = [
    {
      id: "hb-a12-back",
      anchor: [0, 0, -40 + backShift],
      polys: [
        ...makeBox("hb-mag-body", -38, 38, -40, 38, -54 + backShift, -24 + backShift, "leather"),
        ...makeBox("hb-mag-trim-t", -39, 39, 36, 40, -55 + backShift, -23 + backShift, "chrome", "orange"),
        ...makeBox("hb-mag-trim-b", -39, 39, -42, -38, -55 + backShift, -23 + backShift, "chrome"),
        ...makeBox("hb-darkslide", 38, 43.5, -24, 24, -30 + backShift, -27 + backShift, "chrome"),
        ...makeCylinderY("hb-mag-knob", 12, 6, -12, -6, 38, -42 + backShift, "chrome"),
        ...makeBox("hb-film-memo", -16, 16, -14, 14, -55.4 + backShift, -54 + backShift, "chrome"),
      ],
    },
    {
      id: "hb-cube-body",
      anchor: [0, 0, 2],
      polys: [
        ...makeBox("hb-main", -40, 40, -40, 38, -22, 26, "leather"),
        ...makeBox("hb-trim-fl", -41.2, -37.5, -41, 39, 22, 27.2, "chrome", "orange"),
        ...makeBox("hb-trim-fr", 37.5, 41.2, -41, 39, 22, 27.2, "chrome", "orange"),
        ...makeBox("hb-trim-top", -41.2, 41.2, 36, 40, -23, 27.2, "chrome", "orange"),
        ...makeBox("hb-trim-bot", -41.2, 41.2, -42, -38, -23, 27.2, "chrome"),
        ...makeBox("hb-side-plate", 40, 44.5, -18, 12, -12, 14, "chrome"),
        ...makeBox("hb-side-crank-arm", 44.5, 48.5, -6, 18, -4, 4, "chrome"),
        ...makeBox("hb-side-crank-tip", 48, 52.5, 11, 20, -4.5, 4.5, "obsidian"),
        ...makeCylinderZ("hb-shutter-rel", 12, 5.2, 25, 31, -28, -28, "orange"),
      ],
      detailCircles: [
        {
          id: "hb-winder-disc",
          center: [44.8, -3, 1],
          normal: [1, 0, 0],
          rx: 10.5,
          ry: 10.5,
          fill: "#e4e4e7",
          stroke: "#27272a",
        },
        {
          id: "hb-winder-center",
          center: [45.1, -3, 1],
          normal: [1, 0, 0],
          rx: 3.6,
          ry: 3.6,
          fill: "#27272a",
        },
      ],
    },
    {
      id: "hb-focus-screen",
      anchor: [0, 42 + hoodLift * 0.45, 2],
      polys:
        sep > 0.08
          ? [
              ...makeBox("hb-screen-frame", -35, 35, 40 + hoodLift * 0.45, 43 + hoodLift * 0.45, -18, 22, "chrome"),
              ...makeBox("hb-screen-glass", -30, 30, 42.5 + hoodLift * 0.45, 44 + hoodLift * 0.45, -13, 17, "glass"),
            ]
          : [],
    },
    {
      id: "hb-waist-hood",
      anchor: [0, 56 + hoodLift, 2],
      depthBias: 6,
      polys: [
        ...makeBox("hb-hood-base", -38, 38, 40 + hoodLift, 45 + hoodLift, -20, 24, "obsidian"),
        ...makeBox("hb-hood-back", -36, 36, 45 + hoodLift, 74 + hoodLift, -20, -17, "obsidian"),
        ...makeBox("hb-hood-left", -36, -33, 45 + hoodLift, 72 + hoodLift, -18, 22, "obsidian"),
        ...makeBox("hb-hood-right", 33, 36, 45 + hoodLift, 72 + hoodLift, -18, 22, "obsidian"),
        ...makeBox("hb-hood-front", -36, 36, 45 + hoodLift, 60 + hoodLift, 21, 24, "obsidian"),
        ...makeBox("hb-hood-cap", -37, 37, 73 + hoodLift, 76 + hoodLift, -21, 2, "chrome", "orange"),
      ],
    },
    {
      id: "hb-zeiss-mount",
      anchor: [0, lensCy, 32 + lens1Shift * 0.3],
      polys: makeFrustumZ("hb-mount", 24, 34, 31, 26, 35 + lens1Shift * 0.3, 0, lensCy, "chrome"),
    },
    {
      id: "hb-zeiss-barrel",
      anchor: [0, lensCy, 50 + lens1Shift],
      polys: [
        ...makeFrustumZ("hb-barrel-1", 24, 30, 30, 35 + lens1Shift, 58 + lens1Shift, 0, lensCy, "obsidian", {
          knurl: true,
        }),
        ...makeFrustumZ("hb-barrel-ring", 24, 30.5, 30.5, 58 + lens1Shift, 64 + lens1Shift, 0, lensCy, "chrome", {
          accentMaterial: "orange",
        }),
      ],
    },
    {
      id: "hb-zeiss-front",
      anchor: [0, lensCy, 74 + lens2Shift],
      polys: [
        ...makeFrustumZ("hb-front-tube", 24, 29, 31, 64 + lens2Shift, 78 + lens2Shift, 0, lensCy, "obsidian", {
          knurl: true,
        }),
        ...makeFrustumZ("hb-front-glass", 22, 23, 22.5, 75 + lens2Shift, 79.2 + lens2Shift, 0, lensCy, "glass-violet", {
          frontMaterial: "glass-violet",
        }),
      ],
      detailPolys: [
        {
          id: "hb-iris",
          verts: hbIrisVerts,
          normal: [0, 0, 1],
          fill: "rgba(9, 12, 24, 0.72)",
          stroke: "rgba(147, 197, 253, 0.45)",
          strokeWidth: 0.85,
        },
      ],
      detailCircles: [
        {
          id: "hb-glint",
          center: [-8.5, lensCy + 8.5, 79.8 + lens2Shift],
          normal: [0, 0, 1],
          rx: 6.4,
          ry: 2.8,
          fill: "rgba(224, 242, 254, 0.78)",
        },
      ],
    },
  ]

  const struts: { a: Vec3; b: Vec3 }[] = []
  if (sep > 0.06) {
    struts.push(
      { a: [0, 40, 2], b: [0, 45 + hoodLift, 2] },
      { a: [0, lensCy, -24 + backShift], b: [0, lensCy, 78 + lens2Shift] }
    )
  }

  return { parts, struts, calloutY: [-42, 78 + hoodLift] }
}

function makeCylinderZ(
  prefix: string,
  segments: number,
  radius: number,
  z0: number,
  z1: number,
  cx: number,
  cy: number,
  material: FaceMaterial
): RawPoly[] {
  return makeFrustumZ(prefix, segments, radius, radius, z0, z1, cx, cy, material)
}

function buildFujiX100Model(sep: number): {
  parts: RawMeshPart[]
  struts: { a: Vec3; b: Vec3 }[]
  calloutY: [number, number]
} {
  const topLift = sep * 36
  const botDrop = -sep * 28
  const lens1Shift = sep * 24
  const lens2Shift = sep * 48
  const lensCx = -4
  const lensCy = -4

  const bodyRing = makeStadiumRing(72, 19.5, 4)

  const fjIrisVerts: Vec3[] = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6
    return [lensCx + Math.cos(a) * 9.8, lensCy + Math.sin(a) * 9.8, 49.9 + lens2Shift]
  })

  const parts: RawMeshPart[] = [
    {
      id: "fj-base",
      anchor: [0, -34 + botDrop, 0],
      polys: makeExtrudedRingY("fj-bot", bodyRing, -37 + botDrop, -28 + botDrop, "silver", {
        bevelBot: 1.4,
        accentMaterial: "graphite",
      }),
    },
    {
      id: "fj-body",
      anchor: [0, -3, 0],
      polys: [
        ...makeExtrudedRingY("fj-main", bodyRing, -28, 20, "leather"),
        ...makeBox("fj-grip", -68, -46, -26, 19, 17, 26.5, "obsidian"),
        ...makeBox("fj-ovf-lever", 36, 42.5, 2, 15, 19, 24, "chrome"),
        ...makeBox("fj-rear-lcd", -48, 28, -20, 16, -21.8, -19.2, "glass"),
      ],
      detailCircles: [
        {
          id: "fj-ovf-dot",
          center: [39.2, 11.5, 24.4],
          normal: [0, 0, 1],
          rx: 2.1,
          ry: 2.1,
          fill: "#ff4d00",
          stroke: "#111111",
        },
      ],
    },
    {
      id: "fj-top-plate",
      anchor: [0, 29 + topLift, 0],
      polys: [
        ...makeExtrudedRingY("fj-top", bodyRing, 20 + topLift, 36 + topLift, "silver", {
          bevelTop: 1.8,
          accentMaterial: "orange",
        }),
        ...makeBox("fj-ovf-win", 28, 56, 22 + topLift, 33.5 + topLift, 18.5, 21.6, "glass"),
        ...makeBox("fj-flash", -6, 16, 24 + topLift, 32.5 + topLift, 18.8, 21, "ceramic"),
        ...makeBox("fj-rear-evf", 34, 54, 22 + topLift, 34 + topLift, -23.5, -19.2, "obsidian"),
      ],
    },
    {
      id: "fj-dials",
      anchor: [0, 41 + topLift, 1],
      depthBias: 8,
      polys: [
        ...makeBox("fj-shoe", -14, 14, 36 + topLift, 40 + topLift, -9, 9, "chrome"),
        ...makeCylinderY("fj-ss-dial", 16, 11, 36 + topLift, 43.5 + topLift, -28, -2, "silver", {
          knurl: true,
          topMaterial: "chrome",
        }),
        ...makeCylinderY("fj-ec-dial", 16, 8.5, 36 + topLift, 42.5 + topLift, -52, -4, "silver", {
          knurl: true,
        }),
        ...makeCylinderY("fj-shutter", 14, 5.8, 36 + topLift, 46 + topLift, -55, 9, "orange"),
      ],
    },
    ...(sep > 0.08
      ? [
          {
            id: "fj-xtrans-sensor",
            anchor: [lensCx, lensCy, 15 + lens1Shift * 0.45] as Vec3,
            depthBias: 2,
            polys: [
              ...makeBox("fj-s-pcb", -28, 20, -18, 12, 11 + lens1Shift * 0.4, 14 + lens1Shift * 0.4, "pcb"),
              ...makeBox("fj-s-frame", -22, 14, -14, 8, 14 + lens1Shift * 0.4, 16 + lens1Shift * 0.4, "gold"),
              ...makeBox("fj-s-die", -18, 10, -11, 5, 16 + lens1Shift * 0.4, 17.2 + lens1Shift * 0.4, "sensor"),
            ],
          },
        ]
      : []),
    {
      id: "fj-lens-base",
      anchor: [lensCx, lensCy, 25 + lens1Shift * 0.85],
      polys: makeFrustumZ("fj-flange", 24, 30, 28, 19.5 + lens1Shift * 0.7, 31 + lens1Shift * 0.9, lensCx, lensCy, "silver", {
        knurl: true,
      }),
    },
    {
      id: "fj-pancake-lens",
      anchor: [lensCx, lensCy, 41 + lens2Shift * 1.15],
      polys: [
        ...makeFrustumZ("fj-ring", 24, 27, 25, 31 + lens2Shift * 1.15, 41 + lens2Shift * 1.15, lensCx, lensCy, "chrome", {
          accentMaterial: "orange",
        }),
        ...makeFrustumZ("fj-front", 24, 25, 23, 41 + lens2Shift * 1.15, 48 + lens2Shift * 1.15, lensCx, lensCy, "obsidian"),
        ...makeFrustumZ("fj-glass", 20, 17, 16.5, 46 + lens2Shift * 1.15, 49.5 + lens2Shift * 1.15, lensCx, lensCy, "glass-violet", {
          frontMaterial: "glass-violet",
        }),
      ],
      detailPolys: [
        {
          id: "fj-iris",
          verts: fjIrisVerts.map(([x, y]) => [x, y, 49.9 + lens2Shift * 1.15] as Vec3),
          normal: [0, 0, 1],
          fill: "rgba(9, 12, 24, 0.72)",
          stroke: "rgba(147, 197, 253, 0.45)",
          strokeWidth: 0.8,
        },
      ],
      detailCircles: [
        {
          id: "fj-glint",
          center: [lensCx - 6, lensCy + 6, 50.1 + lens2Shift * 1.15],
          normal: [0, 0, 1],
          rx: 4.8,
          ry: 2.2,
          fill: "rgba(224, 242, 254, 0.8)",
        },
      ],
    },
  ]

  const struts: { a: Vec3; b: Vec3 }[] = []
  if (sep > 0.06) {
    struts.push(
      { a: [-52, 20 + topLift, 0], b: [-52, -28 + botDrop, 0] },
      { a: [52, 20 + topLift, 0], b: [52, -28 + botDrop, 0] },
      { a: [lensCx, lensCy, 20], b: [lensCx, lensCy, 49 + lens2Shift] }
    )
  }

  return { parts, struts, calloutY: [-38 + botDrop, 48 + topLift] }
}

function buildHhkbModel(sep: number): {
  parts: RawMeshPart[]
  struts: { a: Vec3; b: Vec3 }[]
  calloutY: [number, number]
} {
  const caseDrop = -sep * 34
  const domeLift = sep * 10
  const keyLift = sep * 38

  const makeRow = (
    prefix: string,
    z0: number,
    z1: number,
    yBase: number,
    specs: readonly { x0: number; x1: number; mat: FaceMaterial; acc?: FaceMaterial }[]
  ): RawPoly[] => {
    const out: RawPoly[] = []
    specs.forEach((k, i) => {
      out.push(
        ...makeSculptedKeycap(
          `${prefix}-${i}`,
          k.x0,
          k.x1,
          z0,
          z1,
          yBase + keyLift,
          9.4,
          1.5,
          k.mat,
          k.acc
        )
      )
    })
    return out
  }

  const row0 = makeRow("hh-r0", -33, -22, 16.5, [
    { x0: -80, x1: -68, mat: "orange", acc: "orange" },
    { x0: -66.5, x1: -54.5, mat: "beige" },
    { x0: -53, x1: -41, mat: "beige" },
    { x0: -39.5, x1: -27.5, mat: "beige" },
    { x0: -26, x1: -14, mat: "beige" },
    { x0: -12.5, x1: -0.5, mat: "beige" },
    { x0: 1, x1: 13, mat: "beige" },
    { x0: 14.5, x1: 26.5, mat: "beige" },
    { x0: 28, x1: 40, mat: "beige" },
    { x0: 41.5, x1: 53.5, mat: "beige" },
    { x0: 55, x1: 67, mat: "beige" },
    { x0: 68.5, x1: 80.5, mat: "beige-dark" },
  ])

  const row1 = makeRow("hh-r1", -20.5, -9.5, 14.6, [
    { x0: -80, x1: -63, mat: "beige-dark" },
    { x0: -61.5, x1: -49.5, mat: "beige" },
    { x0: -48, x1: -36, mat: "beige" },
    { x0: -34.5, x1: -22.5, mat: "beige" },
    { x0: -21, x1: -9, mat: "beige" },
    { x0: -7.5, x1: 4.5, mat: "beige" },
    { x0: 6, x1: 18, mat: "beige" },
    { x0: 19.5, x1: 31.5, mat: "beige" },
    { x0: 33, x1: 45, mat: "beige" },
    { x0: 46.5, x1: 58.5, mat: "beige" },
    { x0: 60, x1: 80.5, mat: "beige-dark" },
  ])

  const row2 = makeRow("hh-r2", -8, 3, 12.8, [
    { x0: -80, x1: -59, mat: "beige-dark", acc: "orange" },
    { x0: -57.5, x1: -45.5, mat: "beige" },
    { x0: -44, x1: -32, mat: "beige" },
    { x0: -30.5, x1: -18.5, mat: "beige" },
    { x0: -17, x1: -5, mat: "beige" },
    { x0: -3.5, x1: 8.5, mat: "beige" },
    { x0: 10, x1: 22, mat: "beige" },
    { x0: 23.5, x1: 35.5, mat: "beige" },
    { x0: 37, x1: 49, mat: "beige" },
    { x0: 50.5, x1: 80.5, mat: "beige-dark", acc: "orange" },
  ])

  const row3 = makeRow("hh-r3", 4.5, 15.5, 11, [
    { x0: -80, x1: -54, mat: "beige-dark" },
    { x0: -52.5, x1: -40.5, mat: "beige" },
    { x0: -39, x1: -27, mat: "beige" },
    { x0: -25.5, x1: -13.5, mat: "beige" },
    { x0: -12, x1: 0, mat: "beige" },
    { x0: 1.5, x1: 13.5, mat: "beige" },
    { x0: 15, x1: 27, mat: "beige" },
    { x0: 28.5, x1: 40.5, mat: "beige" },
    { x0: 42, x1: 65, mat: "beige-dark" },
    { x0: 66.5, x1: 80.5, mat: "beige-dark" },
  ])

  const row4 = makeRow("hh-r4", 17, 28, 9.2, [
    { x0: -60, x1: -44, mat: "beige-dark" },
    { x0: -42.5, x1: 30, mat: "beige", acc: "orange" },
    { x0: 31.5, x1: 46, mat: "beige-dark" },
    { x0: 47.5, x1: 62, mat: "beige-dark" },
  ])

  const parts: RawMeshPart[] = [
    {
      id: "hh-case",
      anchor: [0, -2 + caseDrop, -3],
      depthBias: -60,
      polys: [
        ...makeSlantedCase("hh-shell", -90, 90, -40, 34, -12 + caseDrop, 15 + caseDrop, 7 + caseDrop, 5, "beige", "obsidian"),
        ...makeBox("hh-usb-hub", -24, 24, -4 + caseDrop, 5 + caseDrop, -43, -39.5, "beige-dark"),
      ],
    },
    ...(sep > 0.04
      ? [
          {
            id: "hh-topre-pcb",
            anchor: [0, 6, -3] as Vec3,
            depthBias: -30,
            polys: makeBox("hh-pcb", -82, 82, 4, 7.5, -35, 29, "pcb"),
          },
          {
            id: "hh-topre-domes",
            anchor: [0, 10 + domeLift, -3] as Vec3,
            depthBias: -15,
            polys: makeBox("hh-rubber-domes", -78, 78, 8.5 + domeLift, 11.5 + domeLift, -33, 27, "teal"),
          },
        ]
      : []),
    {
      id: "hh-blocked-corners",
      anchor: [0, 10 + caseDrop, 23],
      depthBias: 5,
      polys: [
        ...makeBox("hh-block-l", -85, -62, 6.5 + caseDrop, 12.8 + caseDrop, 16, 30, "beige-dark", "graphite"),
        ...makeBox("hh-block-r", 64, 85, 6.5 + caseDrop, 12.8 + caseDrop, 16, 30, "beige-dark", "graphite"),
      ],
      detailLines: [
        {
          id: "hh-badge-bar",
          a: [67, 13.1 + caseDrop, 23],
          b: [82, 13.1 + caseDrop, 23],
          normal: [0, 1, 0],
          color: "rgba(38, 36, 34, 0.58)",
          width: 1.6,
        },
        {
          id: "hh-badge-sub",
          a: [67, 13.1 + caseDrop, 26],
          b: [77, 13.1 + caseDrop, 26],
          normal: [0, 1, 0],
          color: "rgba(38, 36, 34, 0.36)",
          width: 1,
        },
      ],
    },
    { id: "hh-r0", anchor: [0, 20 + keyLift, -27.5], depthBias: 20, polys: row0 },
    { id: "hh-r1", anchor: [0, 18.5 + keyLift, -15], depthBias: 20, polys: row1 },
    {
      id: "hh-r2",
      anchor: [0, 17 + keyLift, -2.5],
      depthBias: 20,
      polys: row2,
      detailLines: [
        {
          id: "hh-home-f",
          a: [-27, 21.6 + keyLift, -0.5],
          b: [-22, 21.6 + keyLift, -0.5],
          normal: [0, 1, 0],
          color: "rgba(38, 36, 34, 0.52)",
          width: 1.2,
        },
        {
          id: "hh-home-j",
          a: [13.5, 21.6 + keyLift, -0.5],
          b: [18.5, 21.6 + keyLift, -0.5],
          normal: [0, 1, 0],
          color: "rgba(38, 36, 34, 0.52)",
          width: 1.2,
        },
      ],
    },
    { id: "hh-r3", anchor: [0, 15 + keyLift, 10], depthBias: 20, polys: row3 },
    { id: "hh-r4", anchor: [0, 13.5 + keyLift, 22.5], depthBias: 20, polys: row4 },
  ]

  const struts: { a: Vec3; b: Vec3 }[] = []
  if (sep > 0.06) {
    for (const [sx, sz] of [
      [-76, -30],
      [76, -30],
      [76, 22],
      [-76, 22],
    ] as const) {
      struts.push({ a: [sx, 14 + keyLift, sz], b: [sx, 8 + caseDrop, sz] })
    }
  }

  return { parts, struts, calloutY: [-14 + caseDrop, 32 + keyLift] }
}

function buildOp1FieldModel(sep: number): {
  parts: RawMeshPart[]
  struts: { a: Vec3; b: Vec3 }[]
  calloutY: [number, number]
} {
  const baseDrop = -sep * 30
  const deckLift = sep * 26
  const knobLift = sep * 42

  const bodyRing = makeStadiumRing(98, 34, 4)

  const whiteKeyPolys: RawPoly[] = []
  for (let i = 0; i < 12; i++) {
    const x0 = -56 + i * 11.6
    whiteKeyPolys.push(
      ...makeBox(`op-wk-${i}`, x0, x0 + 10.2, 6 + deckLift, 9.2 + deckLift, 6, 27, "ceramic", "ceramic")
    )
  }
  const sharpKeyPolys: RawPoly[] = []
  const sharpIndices = [0, 1, 3, 4, 5, 7, 8, 10]
  for (const idx of sharpIndices) {
    const x0 = -50 + idx * 11.6
    sharpKeyPolys.push(
      ...makeBox(`op-bk-${idx}`, x0, x0 + 7.2, 6 + deckLift, 10 + deckLift, -7, 4.5, "graphite", "obsidian")
    )
  }
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 2; c++) {
      sharpKeyPolys.push(
        ...makeBox(
          `op-fn-${r}-${c}`,
          -86 + c * 13,
          -75 + c * 13,
          6 + deckLift,
          9 + deckLift,
          -2 + r * 10.5,
          6.5 + r * 10.5,
          r === 0 && c === 0 ? "orange" : "silver"
        )
      )
    }
  }

  const spkDots: RawDetailCircle[] = []
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      spkDots.push({
        id: `op1-spk-${r}-${c}`,
        center: [-79 + c * 6.5, 7.6 + deckLift, -24 + r * 5.2],
        normal: [0, 1, 0],
        rx: 1.4,
        ry: 1.4,
        fill: "#18181b",
      })
    }
  }

  const parts: RawMeshPart[] = [
    {
      id: "op1-bottom",
      anchor: [0, -8 + baseDrop, 0],
      depthBias: -45,
      polys: makeExtrudedRingY("op1-base", bodyRing, -10 + baseDrop, -4 + baseDrop, "graphite", {
        bevelBot: 1.5,
      }),
    },
    {
      id: "op1-pcb",
      anchor: [0, 0, 0],
      depthBias: -30,
      polys:
        sep > 0.08
          ? [
              ...makeBox("op1-board", -88, 88, -2, 1.5, -26, 26, "pcb"),
              ...makeBox("op1-battery", -56, 20, 1.4, 4, -18, 18, "obsidian"),
              ...makeBox("op1-dsp", 34, 62, 1.4, 3.8, -14, 14, "gold"),
            ]
          : [],
    },
    {
      id: "op1-unibody",
      anchor: [0, 3 + deckLift, 0],
      depthBias: -15,
      polys: makeExtrudedRingY("op1-alu", bodyRing, -4 + deckLift, 6.2 + deckLift, "silver", {
        bevelTop: 1.4,
        accentMaterial: "obsidian",
      }),
      detailCircles: spkDots,
    },
    {
      id: "op1-oled",
      anchor: [-19, 8 + deckLift, -19.5],
      depthBias: 15,
      polys: [
        ...makeBox("op1-oled-bezel", -44, 6, 6 + deckLift, 7.6 + deckLift, -28, -11, "obsidian"),
        ...makeBox("op1-oled-glass", -42, 4, 7.4 + deckLift, 8.2 + deckLift, -26.5, -12.5, "oled"),
      ],
      detailLines: [
        {
          id: "op1-wave-1",
          a: [-38, 8.6 + deckLift, -19.5],
          b: [-26, 8.6 + deckLift, -24],
          normal: [0, 1, 0],
          color: "#38bdf8",
          width: 1.7,
        },
        {
          id: "op1-wave-2",
          a: [-26, 8.6 + deckLift, -24],
          b: [-14, 8.6 + deckLift, -15],
          normal: [0, 1, 0],
          color: "#ff4d00",
          width: 1.7,
        },
        {
          id: "op1-wave-3",
          a: [-14, 8.6 + deckLift, -15],
          b: [-1, 8.6 + deckLift, -21],
          normal: [0, 1, 0],
          color: "#4ade80",
          width: 1.7,
        },
      ],
    },
    {
      id: "op1-sharps",
      anchor: [0, 8 + deckLift, -1],
      depthBias: 22,
      polys: sharpKeyPolys,
    },
    {
      id: "op1-whites",
      anchor: [0, 8 + deckLift, 16],
      depthBias: 22,
      polys: whiteKeyPolys,
    },
    {
      id: "op1-encoders",
      anchor: [46, 13 + knobLift, -19.5],
      depthBias: 26,
      polys: [
        ...makeCylinderY("op1-k1", 16, 6.8, 6.2 + knobLift, 17.5 + knobLift, 19, -19.5, "cobalt", { bevelTop: 0.9 }),
        ...makeCylinderY("op1-k2", 16, 6.8, 6.2 + knobLift, 17.5 + knobLift, 38, -19.5, "ochre", { bevelTop: 0.9 }),
        ...makeCylinderY("op1-k3", 16, 6.8, 6.2 + knobLift, 17.5 + knobLift, 57, -19.5, "silver", { bevelTop: 0.9 }),
        ...makeCylinderY("op1-k4", 16, 6.8, 6.2 + knobLift, 17.5 + knobLift, 76, -19.5, "orange", { bevelTop: 0.9 }),
      ],
    },
  ]

  const struts: { a: Vec3; b: Vec3 }[] = []
  if (sep > 0.06) {
    for (const [sx, sz] of [
      [-80, -22],
      [80, -22],
      [80, 22],
      [-80, 22],
    ] as const) {
      struts.push({ a: [sx, 6 + deckLift, sz], b: [sx, -4 + baseDrop, sz] })
    }
  }

  return { parts, struts, calloutY: [-12 + baseDrop, 22 + knobLift] }
}

function buildPlaydateModel(sep: number): {
  parts: RawMeshPart[]
  struts: { a: Vec3; b: Vec3 }[]
  calloutY: [number, number]
} {
  const frontShift = sep * 30
  const backShift = -sep * 30
  const crankShift = sep * 34

  const squareRing = makeRoundedRectRingZ(-50, 50, -52, 52, [9, 9, 9, 9], 4)

  const parts: RawMeshPart[] = [
    {
      id: "pd-back",
      anchor: [0, 0, -9 + backShift],
      polys: [
        ...makeExtrudedRingZ("pd-back-shell", squareRing, -13 + backShift, -2 + backShift, "yellow", {
          bevelBack: 1.8,
          accentMaterial: "orange",
        }),
        ...makeBox("pd-screw-1", -42, -38, 40, 44, -13.6 + backShift, -12.8 + backShift, "chrome"),
        ...makeBox("pd-screw-2", 38, 42, 40, 44, -13.6 + backShift, -12.8 + backShift, "chrome"),
        ...makeBox("pd-screw-3", -42, -38, -44, -40, -13.6 + backShift, -12.8 + backShift, "chrome"),
        ...makeBox("pd-screw-4", 38, 42, -44, -40, -13.6 + backShift, -12.8 + backShift, "chrome"),
      ],
    },
    {
      id: "pd-pcb",
      anchor: [0, 0, 0],
      polys:
        sep > 0.08
          ? [
              ...makeBox("pd-board", -44, 44, -46, 46, -1.8, 1.8, "pcb"),
              ...makeBox("pd-mcu", -14, 14, -14, 14, 1.8, 4.4, "obsidian"),
              ...makeBox("pd-hall", 28, 42, -16, 4, 1.8, 4.6, "gold"),
            ]
          : [],
    },
    {
      id: "pd-front",
      anchor: [0, 0, 8 + frontShift],
      polys: [
        ...makeExtrudedRingZ("pd-front-shell", squareRing, 2 + frontShift, 13 + frontShift, "yellow", {
          bevelFront: 1.8,
          accentMaterial: "orange",
        }),
        ...makeBox("pd-scr-frame", -41, 41, 1, 45, 12.6 + frontShift, 14 + frontShift, "obsidian"),
        ...makeBox("pd-scr-1bit", -38, 38, 4, 42, 13.8 + frontShift, 14.8 + frontShift, "silver"),
        ...makeBox("pd-spk", 30, 42, 45, 50, 12.6 + frontShift, 13.5 + frontShift, "graphite"),
      ],
      detailPolys: [
        {
          id: "pd-art-mtn1",
          verts: [
            [-34, 8, 15.1 + frontShift],
            [-6, 8, 15.1 + frontShift],
            [-20, 30, 15.1 + frontShift],
          ],
          normal: [0, 0, 1],
          fill: "#18181b",
        },
        {
          id: "pd-art-mtn2",
          verts: [
            [-14, 8, 15.1 + frontShift],
            [18, 8, 15.1 + frontShift],
            [2, 24, 15.1 + frontShift],
          ],
          normal: [0, 0, 1],
          fill: "#3f3f46",
        },
      ],
      detailLines: [
        {
          id: "pd-art-ground",
          a: [-34, 8, 15.15 + frontShift],
          b: [34, 8, 15.15 + frontShift],
          normal: [0, 0, 1],
          color: "#111111",
          width: 1.5,
        },
        {
          id: "pd-art-score",
          a: [-32, 36, 15.15 + frontShift],
          b: [-8, 36, 15.15 + frontShift],
          normal: [0, 0, 1],
          color: "#18181b",
          width: 2.2,
        },
      ],
      detailCircles: [
        { id: "pd-art-sun", center: [24, 32, 15.15 + frontShift], normal: [0, 0, 1], rx: 4.5, ry: 4.5, fill: "#111111" },
        { id: "pd-b-tl", center: [-44, 46, 13.4 + frontShift], normal: [0, 0, 1], rx: 1.5, ry: 1.5, fill: "#a1a1aa", stroke: "#52525b" },
        { id: "pd-b-bl", center: [-44, -46, 13.4 + frontShift], normal: [0, 0, 1], rx: 1.5, ry: 1.5, fill: "#a1a1aa", stroke: "#52525b" },
        { id: "pd-b-br", center: [44, -46, 13.4 + frontShift], normal: [0, 0, 1], rx: 1.5, ry: 1.5, fill: "#a1a1aa", stroke: "#52525b" },
      ],
    },
    {
      id: "pd-top-btn",
      anchor: [30, 54, 0],
      depthBias: 3,
      polys: makeBox("pd-lock", 22, 36, 51.5, 56, -4.5, 4.5, "chrome"),
    },
    {
      id: "pd-controls",
      anchor: [0, 0, 17 + frontShift],
      depthBias: 6,
      polys: [
        ...makeBox("pd-dpad-h", -38, -10, -31, -21, 12.8 + frontShift, 17.5 + frontShift, "graphite"),
        ...makeBox("pd-dpad-v", -29, -19, -40, -12, 12.8 + frontShift, 17.5 + frontShift, "graphite"),
        ...makeFrustumZ("pd-btn-b", 16, 8.2, 7.6, 12.8 + frontShift, 17.6 + frontShift, 10, -28, "graphite", {
          accentMaterial: "obsidian",
        }),
        ...makeFrustumZ("pd-btn-a", 16, 8.2, 7.6, 12.8 + frontShift, 17.6 + frontShift, 31, -24, "graphite", {
          accentMaterial: "obsidian",
        }),
        ...makeFrustumZ("pd-menu", 12, 3.6, 3.4, 12.8 + frontShift, 16 + frontShift, 38, -8, "silver"),
      ],
    },
    {
      id: "pd-crank-arm",
      anchor: [62 + crankShift, -8.5, 4],
      depthBias: 4,
      polys: [
        ...makeBox("pd-crank-hub", 50 + crankShift, 56 + crankShift, -14, -4, -5, 5, "chrome"),
        ...makeBox("pd-crank-shaft", 54 + crankShift, 74 + crankShift, -11, -6, -2.5, 2.5, "chrome"),
        ...makeBox("pd-crank-elbow", 70 + crankShift, 76 + crankShift, -11, -6, 2.5, 16, "chrome"),
      ],
    },
    {
      id: "pd-crank-grip",
      anchor: [73 + crankShift, -8.5, 24],
      depthBias: 6,
      polys: makeFrustumZ("pd-crank-handle", 16, 6.2, 6.2, 15, 34, 73 + crankShift, -8.5, "yellow", {
        accentMaterial: "orange",
      }),
    },
  ]

  const struts: { a: Vec3; b: Vec3 }[] = []
  if (sep > 0.06) {
    struts.push(
      { a: [-40, 40, 12 + frontShift], b: [-40, 40, -12 + backShift] },
      { a: [40, 40, 12 + frontShift], b: [40, 40, -12 + backShift] },
      { a: [50, -9, 0], b: [54 + crankShift, -9, 0] }
    )
  }

  return { parts, struts, calloutY: [-54, 56] }
}

function buildAnaloguePocketModel(sep: number): {
  parts: RawMeshPart[]
  struts: { a: Vec3; b: Vec3 }[]
  calloutY: [number, number]
} {
  const frontShift = sep * 42
  const glassShift = sep * 62
  const backShift = -sep * 38
  const cartLift = sep * 44

  const bodyRing = makeRoundedRectRingZ(-44, 44, -72, 70, [6, 6, 12, 12], 4)

  const parts: RawMeshPart[] = [
    {
      id: "ap-cart",
      anchor: [0, 20 + cartLift * 0.55, -11 + backShift * 0.45],
      depthBias: -7,
      polys: [
        ...makeBox("ap-cart-b", -26, 26, 26 + cartLift, 68 + cartLift, -12 + backShift * 0.45, -4 + backShift * 0.45, "glass-violet"),
        ...(sep > 0.08
          ? makeBox("ap-cart-pins", -20, 20, 20 + cartLift, 26 + cartLift, -9 + backShift * 0.45, -6.5 + backShift * 0.45, "gold")
          : []),
      ],
    },
    {
      id: "ap-back",
      anchor: [0, -1, -9 + backShift],
      polys: [
        ...makeExtrudedRingZ("ap-back-shell", bodyRing, -14 + backShift, -3 + backShift, "obsidian", {
          bevelBack: 1.5,
          accentMaterial: "orange",
        }),
        ...makeBox("ap-triggers-l", -42, -22, 46, 56, -15.2 + backShift, -13.5 + backShift, "graphite"),
        ...makeBox("ap-triggers-r", 22, 42, 46, 56, -15.2 + backShift, -13.5 + backShift, "graphite"),
      ],
    },
    {
      id: "ap-fpga",
      anchor: [0, -1, 0],
      polys:
        sep > 0.08
          ? [
              ...makeBox("ap-pcb", -38, 38, -64, 62, -2, 2, "pcb"),
              ...makeBox("ap-cyclone", -16, 16, -6, 26, 2, 5.6, "gold"),
              ...makeBox("ap-sub-fpga", -12, 12, -38, -18, 2, 5, "copper"),
            ]
          : [],
    },
    {
      id: "ap-front",
      anchor: [0, -1, 9 + frontShift],
      polys: [
        ...makeExtrudedRingZ("ap-front-shell", bodyRing, 3 + frontShift, 13.5 + frontShift, "obsidian", {
          bevelFront: 1.5,
          accentMaterial: "orange",
        }),
        ...makeBox("ap-side-vol", 43.5, 46, 6, 24, 5 + frontShift, 10 + frontShift, "graphite"),
      ],
    },
    {
      id: "ap-display",
      anchor: [0, -1, 15.5 + glassShift],
      depthBias: 5,
      polys: [
        ...makeBox("ap-glass-edge", -40.5, 40.5, -2, 66.5, 13.4 + glassShift, 15.4 + glassShift, "obsidian"),
        ...makeBox("ap-hi-res", -36, 36, 3, 62, 15.2 + glassShift, 16.4 + glassShift, "glass-violet"),
      ],
      detailPolys: [
        {
          id: "ap-ui-bar",
          verts: [
            [-28, 16, 16.8 + glassShift],
            [28, 16, 16.8 + glassShift],
            [28, 26, 16.8 + glassShift],
            [-28, 26, 16.8 + glassShift],
          ],
          normal: [0, 0, 1],
          fill: "rgba(255, 255, 255, 0.22)",
        },
        {
          id: "ap-ui-dot",
          verts: [
            [-8, 34, 16.8 + glassShift],
            [8, 34, 16.8 + glassShift],
            [0, 50, 16.8 + glassShift],
          ],
          normal: [0, 0, 1],
          fill: "rgba(255, 77, 0, 0.85)",
        },
      ],
    },
    {
      id: "ap-controls",
      anchor: [0, -1, 17 + frontShift],
      depthBias: 6,
      polys: [
        ...makeBox("ap-dpad-h", -34, -10, -35, -27, 13.2 + frontShift, 17.8 + frontShift, "graphite"),
        ...makeBox("ap-dpad-v", -26, -18, -43, -19, 13.2 + frontShift, 17.8 + frontShift, "graphite"),
        ...makeFrustumZ("ap-y", 14, 5.2, 4.8, 13.2 + frontShift, 17.6 + frontShift, 12, -31, "silver"),
        ...makeFrustumZ("ap-a", 14, 5.2, 4.8, 13.2 + frontShift, 17.6 + frontShift, 32, -31, "orange"),
        ...makeFrustumZ("ap-x", 14, 5.2, 4.8, 13.2 + frontShift, 17.6 + frontShift, 22, -21, "silver"),
        ...makeFrustumZ("ap-b", 14, 5.2, 4.8, 13.2 + frontShift, 17.6 + frontShift, 22, -41, "orange"),
        ...makeFrustumZ("ap-home", 12, 3.8, 3.5, 13.2 + frontShift, 16.6 + frontShift, 0, -56, "chrome"),
        ...makeFrustumZ("ap-sel", 10, 2.7, 2.4, 13.2 + frontShift, 16 + frontShift, -12, -56, "silver"),
        ...makeFrustumZ("ap-str", 10, 2.7, 2.4, 13.2 + frontShift, 16 + frontShift, 12, -56, "silver"),
      ],
    },
  ]

  const struts: { a: Vec3; b: Vec3 }[] = []
  if (sep > 0.06) {
    struts.push(
      { a: [-34, 54, 15 + glassShift], b: [-34, 54, -14 + backShift] },
      { a: [34, 54, 15 + glassShift], b: [34, 54, -14 + backShift] },
      { a: [0, 56, -8 + backShift * 0.45], b: [0, 22 + cartLift, -8 + backShift * 0.45] }
    )
  }

  return { parts, struts, calloutY: [-72, 72 + cartLift] }
}

const KEY_LIGHT: Vec3 = normalize3([-0.46, 0.78, 0.44])
const FILL_LIGHT: Vec3 = normalize3([0.64, 0.28, -0.56])
const RIM_LIGHT: Vec3 = normalize3([0.1, 0.55, -0.82])
const VIEW_DIR: Vec3 = [0, 0, 1]
const HALF_VEC: Vec3 = normalize3([
  KEY_LIGHT[0] + VIEW_DIR[0],
  KEY_LIGHT[1] + VIEW_DIR[1],
  KEY_LIGHT[2] + VIEW_DIR[2],
])

function shadeFace(
  camNormal: Vec3,
  material: FaceMaterial,
  wireframe: boolean
): { fill: string; stroke: string; strokeWidth: number } {
  const ndl = clamp(dot3(camNormal, KEY_LIGHT), 0, 1)
  const fillL = clamp(dot3(camNormal, FILL_LIGHT), 0, 1)
  const rimL = Math.pow(clamp(dot3(camNormal, RIM_LIGHT), 0, 1), 3) * 0.24
  const spec = Math.pow(clamp(dot3(camNormal, HALF_VEC), 0, 1), 24)
  const lum = clamp(0.16 + ndl * 0.68 + fillL * 0.14 + rimL + spec * 0.26, 0, 1)

  if (wireframe) {
    if (material === "orange" || material === "orange-deep" || material === "crimson") {
      return {
        fill: `rgba(255, 77, 0, ${(0.12 + lum * 0.16).toFixed(3)})`,
        stroke: "none",
        strokeWidth: 0,
      }
    }
    if (material === "glass" || material === "glass-violet" || material === "sensor" || material === "lcd") {
      return {
        fill: `rgba(29, 78, 216, ${(0.14 + lum * 0.14).toFixed(3)})`,
        stroke: "none",
        strokeWidth: 0,
      }
    }
    return {
      fill: `rgba(255, 255, 255, ${(0.08 + lum * 0.14).toFixed(3)})`,
      stroke: "none",
      strokeWidth: 0,
    }
  }

  switch (material) {
    case "ceramic":
      return {
        fill: mixRgb([176, 172, 162], [253, 252, 247], lum),
        stroke: "rgba(17, 17, 17, 0.2)",
        strokeWidth: 0.65,
      }
    case "silver":
      return {
        fill: mixRgb([144, 148, 156], [240, 243, 248], lum),
        stroke: "rgba(17, 17, 17, 0.22)",
        strokeWidth: 0.65,
      }
    case "chrome":
      return {
        fill: mixRgb([124, 130, 142], [252, 253, 255], clamp(lum + spec * 0.38, 0, 1)),
        stroke: "rgba(17, 17, 17, 0.24)",
        strokeWidth: 0.65,
      }
    case "graphite":
      return {
        fill: mixRgb([48, 50, 56], [116, 120, 130], lum),
        stroke: "rgba(17, 17, 17, 0.28)",
        strokeWidth: 0.62,
      }
    case "obsidian":
      return {
        fill: mixRgb([14, 14, 18], [60, 62, 70], lum),
        stroke: "rgba(255, 255, 255, 0.08)",
        strokeWidth: 0.58,
      }
    case "leather":
      return {
        fill: mixRgb([18, 18, 22], [48, 49, 56], lum),
        stroke: "rgba(255, 255, 255, 0.06)",
        strokeWidth: 0.52,
      }
    case "knurl-dark":
      return {
        fill: mixRgb([12, 12, 16], [42, 44, 52], lum),
        stroke: "rgba(255, 255, 255, 0.06)",
        strokeWidth: 0.48,
      }
    case "knurl-light":
      return {
        fill: mixRgb([44, 46, 54], [110, 114, 126], lum),
        stroke: "rgba(17, 17, 17, 0.3)",
        strokeWidth: 0.48,
      }
    case "orange":
      return {
        fill: mixRgb([196, 50, 0], [255, 118, 50], lum),
        stroke: "rgba(17, 17, 17, 0.22)",
        strokeWidth: 0.65,
      }
    case "orange-deep":
      return {
        fill: mixRgb([146, 36, 0], [230, 72, 12], lum),
        stroke: "rgba(17, 17, 17, 0.22)",
        strokeWidth: 0.65,
      }
    case "crimson":
      return {
        fill: mixRgb([146, 20, 54], [232, 42, 92], lum),
        stroke: "rgba(17, 17, 17, 0.26)",
        strokeWidth: 0.65,
      }
    case "teal":
      return {
        fill: mixRgb([16, 98, 108], [45, 190, 198], lum),
        stroke: "rgba(17, 17, 17, 0.22)",
        strokeWidth: 0.65,
      }
    case "glass":
      return {
        fill: mixRgb([14, 34, 68], [58, 134, 222], clamp(lum + spec * 0.46, 0, 1)),
        stroke: "rgba(186, 230, 253, 0.38)",
        strokeWidth: 0.72,
      }
    case "glass-violet":
      return {
        fill: mixRgb([18, 22, 58], [74, 112, 232], clamp(lum + spec * 0.5, 0, 1)),
        stroke: "rgba(196, 181, 253, 0.42)",
        strokeWidth: 0.75,
      }
    case "sensor":
      return {
        fill: mixRgb([26, 72, 118], [56, 214, 188], clamp(lum + spec * 0.45, 0, 1)),
        stroke: "rgba(253, 224, 71, 0.55)",
        strokeWidth: 0.75,
      }
    case "lcd":
      return {
        fill: mixRgb([134, 162, 102], [176, 206, 136], lum),
        stroke: "rgba(24, 42, 18, 0.45)",
        strokeWidth: 0.72,
      }
    case "lcd-dark":
      return {
        fill: mixRgb([34, 52, 30], [72, 98, 56], lum),
        stroke: "rgba(17, 17, 17, 0.3)",
        strokeWidth: 0.6,
      }
    case "pcb":
      return {
        fill: mixRgb([14, 64, 48], [32, 120, 88], lum),
        stroke: "rgba(17, 17, 17, 0.26)",
        strokeWidth: 0.62,
      }
    case "gold":
      return {
        fill: mixRgb([172, 130, 32], [250, 212, 96], clamp(lum + spec * 0.3, 0, 1)),
        stroke: "rgba(120, 80, 12, 0.35)",
        strokeWidth: 0.6,
      }
    case "copper":
      return {
        fill: mixRgb([146, 76, 44], [224, 136, 92], lum),
        stroke: "rgba(17, 17, 17, 0.24)",
        strokeWidth: 0.62,
      }
    case "brass":
      return {
        fill: mixRgb([144, 108, 42], [234, 196, 108], clamp(lum + spec * 0.25, 0, 1)),
        stroke: "rgba(17, 17, 17, 0.22)",
        strokeWidth: 0.65,
      }
    case "foam":
      return {
        fill: mixRgb([28, 28, 32], [58, 58, 64], lum),
        stroke: "rgba(17, 17, 17, 0.25)",
        strokeWidth: 0.6,
      }
    case "yellow":
      return {
        fill: mixRgb([204, 152, 0], [255, 218, 24], lum),
        stroke: "rgba(120, 82, 0, 0.28)",
        strokeWidth: 0.65,
      }
    case "cobalt":
      return {
        fill: mixRgb([22, 68, 156], [62, 146, 250], lum),
        stroke: "rgba(17, 17, 17, 0.25)",
        strokeWidth: 0.62,
      }
    case "ochre":
      return {
        fill: mixRgb([172, 122, 24], [244, 186, 62], lum),
        stroke: "rgba(17, 17, 17, 0.25)",
        strokeWidth: 0.62,
      }
    case "beige":
      return {
        fill: mixRgb([186, 180, 162], [246, 241, 226], lum),
        stroke: "rgba(17, 17, 17, 0.22)",
        strokeWidth: 0.62,
      }
    case "beige-dark":
      return {
        fill: mixRgb([128, 124, 114], [194, 189, 176], lum),
        stroke: "rgba(17, 17, 17, 0.24)",
        strokeWidth: 0.62,
      }
    case "oled":
      return {
        fill: mixRgb([8, 10, 16], [24, 30, 42], lum),
        stroke: "rgba(148, 163, 184, 0.3)",
        strokeWidth: 0.65,
      }
  }
}

export function projectSculpture(
  state: ArtboardState,
  renderedYawDeg: number,
  extrudeProgress: number,
  options?: {
    model?: SpecimenModelId
    variant?: SpecimenVariantId
    mirrorScale?: number
    orbitPhaseDeg?: number
    previewCommand?: PieCommandId | null
    pitchDeg?: number
    zoom?: number
  }
): ProjectedSculpture {
  const fallbackModel = options?.model ?? "camera"
  const variantId: SpecimenVariantId =
    options?.variant ?? getSpecimenMeta(fallbackModel).id
  const variantMeta = getVariantMeta(variantId)
  const preview = options?.previewCommand ?? null
  const mirrorScale = options?.mirrorScale ?? (state.mirrorX ? -1 : 1)
  const orbitPhaseDeg = options?.orbitPhaseDeg ?? 0
  const pitchDeg = options?.pitchDeg ?? variantMeta.defaultPitch
  const zoom = options?.zoom ?? 1

  const defaultYawBias = variantMeta.category === "keyboard" ? -26 : -28
  const yawRad = ((defaultYawBias + renderedYawDeg) * Math.PI) / 180
  const pitchRad = (clamp(pitchDeg, -18, 68) * Math.PI) / 180
  const scale =
    variantMeta.baseScale * (state.gridSnap ? 0.94 : 1) * clamp(zoom, 0.72, 1.5)

  const sep = clamp(extrudeProgress, 0, 1.15)

  const built = (() => {
    switch (variantId) {
      case "hasselblad-500c":
        return buildHasselbladModel(sep)
      case "fuji-x100vi":
        return buildFujiX100Model(sep)
      case "keycult-65":
        return buildKeyboardModel(sep)
      case "hhkb-pro":
        return buildHhkbModel(sep)
      case "op1-field":
        return buildOp1FieldModel(sep)
      case "gameboy-dmg":
        return buildHandheldModel(sep)
      case "playdate":
        return buildPlaydateModel(sep)
      case "analogue-pocket":
        return buildAnaloguePocketModel(sep)
      case "leica-m6":
      default:
        return buildCameraModel(sep)
    }
  })()

  const layers: ProjectedMeshLayer[] = []
  const edgeMap = new Map<
    string,
    { x1: number; y1: number; x2: number; y2: number; front: boolean; accent: boolean }
  >()
  const vertexMap = new Map<string, { x: number; y: number }>()

  for (const part of built.parts) {
    const anchorCam = projectPoint(part.anchor, yawRad, pitchRad, mirrorScale, scale)
    const partFaces: ProjectedFace[] = []

    for (const poly of part.polys) {
      const e1 = sub3(poly.verts[1], poly.verts[0])
      const e2 = sub3(poly.verts[2], poly.verts[0])
      const worldNormal = normalize3(cross3(e1, e2))
      const camNormal = projectNormal(worldNormal, yawRad, pitchRad, mirrorScale)
      const front = camNormal[2] > 0.01

      const pts = poly.verts.map((v) =>
        projectPoint(v, yawRad, pitchRad, mirrorScale, scale)
      )
      const depth =
        pts.reduce((sum, p) => sum + p[2], 0) / Math.max(1, pts.length)

      const effectiveAccent = state.accentOrange && Boolean(poly.accentMaterial)
      const effectiveMaterial: FaceMaterial = effectiveAccent
        ? (poly.accentMaterial as FaceMaterial)
        : poly.material
      const shaded = shadeFace(camNormal, effectiveMaterial, state.wireframe)

      if (front || state.wireframe) {
        partFaces.push({
          key: poly.id,
          points: pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "),
          depth,
          fill: shaded.fill,
          stroke: shaded.stroke,
          strokeWidth: shaded.strokeWidth,
          front,
          accent: effectiveAccent,
          previewGlow: preview === "accent" && Boolean(poly.previewAccent),
        })
      }

      if (state.wireframe) {
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i]
          const b = pts[(i + 1) % pts.length]
          const ka = `${Math.round(a[0])},${Math.round(a[1])}`
          const kb = `${Math.round(b[0])},${Math.round(b[1])}`
          const edgeKey = `${part.id}:${ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`}`
          const existing = edgeMap.get(edgeKey)
          if (!existing) {
            edgeMap.set(edgeKey, {
              x1: a[0],
              y1: a[1],
              x2: b[0],
              y2: b[1],
              front,
              accent: effectiveAccent,
            })
          } else {
            existing.front = existing.front || front
            existing.accent = existing.accent || effectiveAccent
          }
          if (!vertexMap.has(ka) && !part.id.includes("lens") && !part.id.includes("row")) {
            vertexMap.set(ka, { x: a[0], y: a[1] })
          }
        }
      }
    }

    partFaces.sort((a, b) => a.depth - b.depth)

    const dLines: ProjectedDetailLine[] = []
    const dCircles: ProjectedDetailCircle[] = []
    const dPolys: ProjectedDetailPoly[] = []

    if (!state.wireframe) {
      for (const dl of part.detailLines ?? []) {
        const cn = projectNormal(dl.normal, yawRad, pitchRad, mirrorScale)
        if (cn[2] <= 0.14) continue
        const pa = projectPoint(dl.a, yawRad, pitchRad, mirrorScale, scale)
        const pb = projectPoint(dl.b, yawRad, pitchRad, mirrorScale, scale)
        dLines.push({
          key: dl.id,
          x1: Number(pa[0].toFixed(1)),
          y1: Number(pa[1].toFixed(1)),
          x2: Number(pb[0].toFixed(1)),
          y2: Number(pb[1].toFixed(1)),
          color: dl.color,
          width: dl.width,
        })
      }

      for (const dc of part.detailCircles ?? []) {
        const cn = projectNormal(dc.normal, yawRad, pitchRad, mirrorScale)
        if (cn[2] <= 0.14) continue
        const p = projectPoint(dc.center, yawRad, pitchRad, mirrorScale, scale)
        const foreshorten = clamp(cn[2], 0.35, 1)
        dCircles.push({
          key: dc.id,
          cx: Number(p[0].toFixed(1)),
          cy: Number(p[1].toFixed(1)),
          rx: Number((dc.rx * scale * foreshorten).toFixed(1)),
          ry: Number((dc.ry * scale).toFixed(1)),
          fill: dc.fill,
          stroke: dc.stroke,
        })
      }

      for (const dp of part.detailPolys ?? []) {
        const cn = projectNormal(dp.normal, yawRad, pitchRad, mirrorScale)
        if (cn[2] <= 0.14) continue
        const pts = dp.verts.map((v) =>
          projectPoint(v, yawRad, pitchRad, mirrorScale, scale)
        )
        dPolys.push({
          key: dp.id,
          points: pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "),
          fill: dp.fill,
          stroke: dp.stroke,
          strokeWidth: dp.strokeWidth,
        })
      }
    }

    if (partFaces.length > 0) {
      layers.push({
        key: part.id,
        depth: anchorCam[2] + (part.depthBias ?? 0),
        faces: partFaces,
        details: {
          lines: dLines,
          circles: dCircles,
          polys: dPolys,
        },
      })
    }
  }

  layers.sort((a, b) => a.depth - b.depth)

  const struts: ProjectedStrut[] = built.struts.map((s, idx) => {
    const a = projectPoint(s.a, yawRad, pitchRad, mirrorScale, scale)
    const b = projectPoint(s.b, yawRad, pitchRad, mirrorScale, scale)
    return {
      key: `strut-${idx}`,
      x1: Number(a[0].toFixed(1)),
      y1: Number(a[1].toFixed(1)),
      x2: Number(b[0].toFixed(1)),
      y2: Number(b[1].toFixed(1)),
      ghost: preview === "extrude" && !state.extruded,
    }
  })

  const wireframeEdges: ProjectedEdge[] = Array.from(edgeMap.entries()).map(
    ([key, e]) => ({
      key,
      x1: Number(e.x1.toFixed(1)),
      y1: Number(e.y1.toFixed(1)),
      x2: Number(e.x2.toFixed(1)),
      y2: Number(e.y2.toFixed(1)),
      hidden: !e.front,
      accent: e.accent,
    })
  )

  const orbitR = 148
  const orbitRingPoints: string[] = []
  for (let s = 0; s < 56; s++) {
    const theta = (s / 56) * Math.PI * 2
    const p = projectPoint(
      [Math.cos(theta) * orbitR, 2, Math.sin(theta) * orbitR],
      yawRad,
      pitchRad,
      mirrorScale,
      scale * 0.86
    )
    orbitRingPoints.push(
      `${s === 0 ? "M" : "L"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`
    )
  }
  orbitRingPoints.push("Z")

  const backSatellites: ProjectedSatellite[] = []
  const frontSatellites: ProjectedSatellite[] = []
  const effectiveOrbitCount =
    state.cloneOrbit > 0 ? state.cloneOrbit : preview === "clone" ? 3 : 0
  const isGhostOrbit = state.cloneOrbit === 0 && preview === "clone"

  if (effectiveOrbitCount > 0) {
    const satOrigin = projectPoint([0, 2, 0], yawRad, pitchRad, mirrorScale, scale * 0.86)
    for (let i = 0; i < effectiveOrbitCount; i++) {
      const deg = (i * 360) / effectiveOrbitCount + 22 + orbitPhaseDeg
      const rad = (deg * Math.PI) / 180
      const wx = Math.cos(rad) * orbitR
      const wy = 2 + Math.sin(rad * 2) * 16 * Math.max(0.4, sep)
      const wz = Math.sin(rad) * orbitR

      const center = projectPoint([wx, wy, wz], yawRad, pitchRad, mirrorScale, scale * 0.86)
      const r = effectiveOrbitCount === 6 ? 9.5 : 12
      const h = r * 1.28

      const vTop: Vec3 = [wx, wy + h, wz]
      const vBot: Vec3 = [wx, wy - h, wz]
      const eq: Vec3[] = [
        [wx + r, wy, wz],
        [wx, wy, wz - r],
        [wx - r, wy, wz],
        [wx, wy, wz + r],
      ]

      const octPolys: { verts: readonly Vec3[]; mat: FaceMaterial }[] = [
        { verts: [eq[0], eq[1], vTop], mat: state.accentOrange ? "orange" : "ceramic" },
        { verts: [eq[1], eq[2], vTop], mat: "ceramic" },
        { verts: [eq[2], eq[3], vTop], mat: "ceramic" },
        { verts: [eq[3], eq[0], vTop], mat: state.accentOrange ? "orange" : "silver" },
        { verts: [eq[1], eq[0], vBot], mat: "obsidian" },
        { verts: [eq[2], eq[1], vBot], mat: "obsidian" },
        { verts: [eq[3], eq[2], vBot], mat: "obsidian" },
        { verts: [eq[0], eq[3], vBot], mat: state.accentOrange ? "orange-deep" : "obsidian" },
      ]

      const satFaces: ProjectedSatelliteFace[] = []
      octPolys.forEach((op, idx) => {
        const n = normalize3(cross3(sub3(op.verts[1], op.verts[0]), sub3(op.verts[2], op.verts[0])))
        const cn = projectNormal(n, yawRad, pitchRad, mirrorScale)
        if (cn[2] <= 0 && !state.wireframe) return
        const pVerts = op.verts.map((v) =>
          projectPoint(v, yawRad, pitchRad, mirrorScale, scale * 0.86)
        )
        const d = (pVerts[0][2] + pVerts[1][2] + pVerts[2][2]) / 3
        const sh = shadeFace(cn, op.mat, state.wireframe || isGhostOrbit)
        satFaces.push({
          key: `sat-${i}-f-${idx}`,
          points: pVerts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "),
          fill: sh.fill,
          depth: d,
        })
      })
      satFaces.sort((a, b) => a.depth - b.depth)

      const sat: ProjectedSatellite = {
        key: `sat-${i}`,
        cx: Number(center[0].toFixed(1)),
        cy: Number(center[1].toFixed(1)),
        depth: center[2],
        faces: satFaces,
        tetherX1: Number(satOrigin[0].toFixed(1)),
        tetherY1: Number(satOrigin[1].toFixed(1)),
        ghost: isGhostOrbit,
      }

      if (sat.depth < 0) backSatellites.push(sat)
      else frontSatellites.push(sat)
    }
    backSatellites.sort((a, b) => a.depth - b.depth)
    frontSatellites.sort((a, b) => a.depth - b.depth)
  }

  let previewArcPath: string | null = null
  if (preview === "rotate") {
    const arcR = 122
    const pts: string[] = []
    for (let s = 0; s <= 16; s++) {
      const a = (s / 16) * (Math.PI / 4)
      const p = projectPoint(
        [Math.cos(a) * arcR, -28, Math.sin(a) * arcR],
        yawRad,
        pitchRad,
        mirrorScale,
        scale * 0.86
      )
      pts.push(`${s === 0 ? "M" : "L"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`)
    }
    previewArcPath = pts.join(" ")
  }

  const axisDefs: readonly { id: "x" | "y" | "z"; vec: Vec3; label: string }[] = [
    { id: "x", vec: [142, 0, 0], label: state.mirrorX ? "-X" : "+X" },
    { id: "y", vec: [0, 106 + sep * 26, 0], label: "+Z" },
    { id: "z", vec: [0, 0, 142], label: "+Y" },
  ]

  const axes: ProjectedAxis[] = axisDefs.map((axis) => {
    const end = projectPoint(axis.vec, yawRad, pitchRad, mirrorScale, scale * 0.86)
    const tip = projectPoint(
      [axis.vec[0] * 1.12, axis.vec[1] * 1.12, axis.vec[2] * 1.12],
      yawRad,
      pitchRad,
      mirrorScale,
      scale * 0.86
    )
    return {
      id: axis.id,
      x2: Number(end[0].toFixed(1)),
      y2: Number(end[1].toFixed(1)),
      lx: Number(tip[0].toFixed(1)),
      ly: Number(tip[1].toFixed(1)),
      label: axis.label,
    }
  })

  const elevationCallout =
    sep > 0.16
      ? {
          x: -206,
          yTop: Math.round(-built.calloutY[1] * scale * 0.72),
          yBottom: Math.round(-built.calloutY[0] * scale * 0.72),
          label: variantMeta.explodeLabel,
        }
      : null

  const vertices = Array.from(vertexMap.entries())
    .slice(0, 34)
    .map(([key, v]) => ({
      key,
      x: Number(v.x.toFixed(1)),
      y: Number(v.y.toFixed(1)),
    }))

  return {
    layers,
    wireframeEdges,
    struts,
    vertices,
    backSatellites,
    frontSatellites,
    orbitRingPath: orbitRingPoints.join(" "),
    previewArcPath,
    axes,
    elevationCallout,
  }
}

export const DEMO_DURATION_MS = 16000

export function easeInOutCubic(t: number): number {
  const c = clamp(t, 0, 1)
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1)
}
