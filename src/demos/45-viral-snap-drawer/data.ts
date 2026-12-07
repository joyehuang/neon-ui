export type DetentId = "closed" | "peek" | "half" | "full"

export type SeatPreference = "window" | "middle" | "aisle"

export type DemoPhaseId =
  | "idle"
  | "closed"
  | "peek"
  | "half"
  | "full"
  | "quiet"
  | "flick"

export type DemoCueId = "reset-demo" | "toggle-quiet-on"

export type DetentSpec = {
  readonly id: DetentId
  readonly label: string
  readonly heightPct: number
  readonly rank: number
  readonly summary: string
}

export type SeatOption = {
  readonly value: SeatPreference
  readonly label: string
  readonly seatCode: string
  readonly detail: string
}

export type ScaleBackGeometry = {
  readonly progress: number
  readonly sheetHeightPct: number
  readonly bgScale: number
  readonly bgRadiusPx: number
  readonly bgShiftYPx: number
  readonly bgDim: number
  readonly overDragPct: number
}

export type SheetTelemetry = {
  readonly detent: DetentId
  readonly heightPct: number
  readonly velocityPx: number
  readonly bgScale: number
  readonly bgRadiusPx: number
  readonly overDragPct: number
  readonly dragging: boolean
  readonly demoPhase: DemoPhaseId
}

export const VIEWPORT_WIDTH = 440
export const VIEWPORT_HEIGHT = 580
export const MAX_DETENT_PCT = 88
export const DEMO_DURATION_MS = 8500
export const TRACE_CAPACITY = 44

export const DETENT_ORDER: readonly DetentId[] = [
  "closed",
  "peek",
  "half",
  "full",
]

export const DETENT_SPECS: Record<DetentId, DetentSpec> = {
  closed: {
    id: "closed",
    label: "Closed",
    heightPct: 0,
    rank: 0,
    summary: "Full-bleed flight telemetry · 1.00× scale",
  },
  peek: {
    id: "peek",
    label: "Peek",
    heightPct: 22,
    rank: 1,
    summary: "Boarding status pill · quick swipe cue",
  },
  half: {
    id: "half",
    label: "Half",
    heightPct: 56,
    rank: 2,
    summary: "Gate card & cabin comfort switches",
  },
  full: {
    id: "full",
    label: "Full",
    heightPct: 88,
    rank: 3,
    summary: "Flight telemetry, seat picker & First upgrade",
  },
}

export const DETENT_ITEMS: readonly { value: DetentId; label: string }[] =
  DETENT_ORDER.map((id) => ({
    value: id,
    label: DETENT_SPECS[id].label,
  }))

export const SEAT_OPTIONS: readonly SeatOption[] = [
  {
    value: "window",
    label: "Window",
    seatCode: "14A",
    detail: "Polar horizon · electrochromic tint",
  },
  {
    value: "middle",
    label: "Middle",
    seatCode: "14B",
    detail: "Center suite · dual 65W USB-C",
  },
  {
    value: "aisle",
    label: "Aisle",
    seatCode: "14C",
    detail: "Direct corridor · overhead bin A",
  },
]

export const FLIGHT_INFO = {
  flightNumber: "NH 007",
  aircraft: "Boeing 787-9",
  origin: "SFO",
  originCity: "San Francisco",
  originCoord: "37.62°N · 122.38°W",
  destination: "NRT",
  destinationCity: "Tokyo Narita",
  destinationCoord: "35.76°N · 140.39°E",
  gate: "G14",
  terminal: "Intl T1",
  boardingGroup: "Group 1",
  altitudeFt: "38,000 ft",
  flightLevel: "FL380",
  groundSpeed: "514 kt",
  mach: "M 0.84",
  etaRemaining: "3h 42m",
  etaLocal: "15:25 JST",
  outsideTemp: "-54°C",
  tailwind: "+42 kt",
  progressPct: 64,
  upgradeMiles: "45,000 mi",
  firstSuiteCode: "1A",
} as const

export const DEMO_PHASE_LABELS: Record<DemoPhaseId, string> = {
  idle: "Manual Physics",
  closed: "1/6 · Closed (1.00× Full Viewport)",
  peek: "2/6 · Spring Lift → Peek (22%)",
  half: "3/6 · Velocity Pull → Half (56%)",
  full: "4/6 · Rubber-Band Kiss → Full (88% · 0.92×)",
  quiet: "5/6 · Toggling Cabin Quiet Mode",
  flick: "6/6 · Velocity Flick → Peek (22%)",
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function resolveDetent(candidate: string | null | undefined): DetentId | null {
  if (!candidate) return null
  const normalized = candidate.trim().toLowerCase()
  for (const id of DETENT_ORDER) {
    if (id === normalized || DETENT_SPECS[id].label.toLowerCase() === normalized) {
      return id
    }
  }
  return null
}

export function detentHeightPct(detent: DetentId): number {
  return DETENT_SPECS[detent].heightPct
}

export function detentRank(detent: DetentId): number {
  return DETENT_SPECS[detent].rank
}

export function nextDetent(current: DetentId, delta: 1 | -1): DetentId {
  const index = DETENT_ORDER.indexOf(current)
  const target = clamp(index + delta, 0, DETENT_ORDER.length - 1)
  return DETENT_ORDER[target]
}

export function cycleDetent(current: DetentId): DetentId {
  if (current === "closed") return "peek"
  if (current === "peek") return "half"
  if (current === "half") return "full"
  return "peek"
}

export function applyRubberBand(rawPct: number): {
  heightPct: number
  overDragPct: number
} {
  if (rawPct > MAX_DETENT_PCT) {
    const excess = rawPct - MAX_DETENT_PCT
    const damped = (excess * 0.28) / (1 + excess / 34)
    const heightPct = clamp(MAX_DETENT_PCT + damped, MAX_DETENT_PCT, 96.5)
    return {
      heightPct,
      overDragPct: Number((heightPct - MAX_DETENT_PCT).toFixed(2)),
    }
  }
  if (rawPct < 0) {
    return { heightPct: 0, overDragPct: 0 }
  }
  return { heightPct: rawPct, overDragPct: 0 }
}

export function computeScaleBack(heightPct: number): ScaleBackGeometry {
  const sheetHeightPct = clamp(heightPct, 0, 96.5)
  const rawProgress = sheetHeightPct / MAX_DETENT_PCT
  const progress = clamp(rawProgress, 0, 1.12)
  const clampedUnit = clamp(rawProgress, 0, 1)
  const bgScale = Number((1 - 0.08 * progress).toFixed(4))
  const bgRadiusPx = Number((16 + 8 * clampedUnit).toFixed(2))
  const bgShiftYPx = Number((10 * progress).toFixed(2))
  const bgDim = Number((0.38 * clampedUnit).toFixed(4))
  const overDragPct = Number(Math.max(0, sheetHeightPct - MAX_DETENT_PCT).toFixed(2))
  return {
    progress: Number(progress.toFixed(4)),
    sheetHeightPct: Number(sheetHeightPct.toFixed(2)),
    bgScale,
    bgRadiusPx,
    bgShiftYPx,
    bgDim,
    overDragPct,
  }
}

export function projectSnapDetent(
  currentHeightPct: number,
  velocityPxPerSec: number,
  viewportHeight = VIEWPORT_HEIGHT
): DetentId {
  const safeHeight = Math.max(200, viewportHeight)
  const velocityPctPerSec = (velocityPxPerSec / safeHeight) * 100
  const projectionHorizonSec = 0.2
  const projected = clamp(
    currentHeightPct + velocityPctPerSec * projectionHorizonSec,
    0,
    96
  )

  let nearest: DetentId = "peek"
  let minDistance = Number.POSITIVE_INFINITY
  for (const id of DETENT_ORDER) {
    const distance = Math.abs(DETENT_SPECS[id].heightPct - projected)
    if (distance < minDistance) {
      minDistance = distance
      nearest = id
    }
  }
  return nearest
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp(t, 0, 1)
  return 1 - inv * inv * inv
}

function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

export type DemoFrame = {
  readonly heightPct: number
  readonly velocityPx: number
  readonly detent: DetentId
  readonly phase: DemoPhaseId
  readonly overDragging: boolean
}

export function sampleDemoReel(uRaw: number): DemoFrame {
  const u = clamp(uRaw, 0, 1)

  if (u < 0.11) {
    return {
      heightPct: 0,
      velocityPx: 0,
      detent: "closed",
      phase: "closed",
      overDragging: false,
    }
  }

  if (u < 0.24) {
    const local = (u - 0.11) / 0.13
    const eased = easeOutCubic(local)
    const heightPct = 22 * eased
    const speedNorm = 3 * Math.pow(1 - local, 2)
    const velocityPx = Math.round(speedNorm * 130)
    return {
      heightPct,
      velocityPx,
      detent: local >= 0.45 ? "peek" : "closed",
      phase: "peek",
      overDragging: false,
    }
  }

  if (u < 0.42) {
    const local = (u - 0.24) / 0.18
    const eased = easeInOutCubic(local)
    const heightPct = 22 + 34 * eased
    const bell = Math.sin(local * Math.PI)
    const velocityPx = Math.round(bell * 460)
    return {
      heightPct,
      velocityPx,
      detent: local >= 0.5 ? "half" : "peek",
      phase: "half",
      overDragging: false,
    }
  }

  if (u < 0.63) {
    const local = (u - 0.42) / 0.21
    let heightPct: number
    let velocityPx: number
    if (local < 0.68) {
      const pull = local / 0.68
      const eased = easeOutCubic(pull)
      heightPct = 56 + 36.4 * eased
      velocityPx = Math.round(Math.sin(pull * Math.PI) * 580)
    } else {
      const settle = (local - 0.68) / 0.32
      const eased = easeInOutCubic(settle)
      heightPct = 92.4 - 4.4 * eased
      velocityPx = Math.round(-Math.sin(settle * Math.PI) * 140)
    }
    return {
      heightPct,
      velocityPx,
      detent: local >= 0.35 ? "full" : "half",
      phase: "full",
      overDragging: heightPct > MAX_DETENT_PCT + 0.25,
    }
  }

  if (u < 0.78) {
    return {
      heightPct: 88,
      velocityPx: 0,
      detent: "full",
      phase: "quiet",
      overDragging: false,
    }
  }

  if (u < 0.96) {
    const local = (u - 0.78) / 0.18
    const eased = easeInOutCubic(local)
    const overshoot = Math.sin(local * Math.PI) * 3.2
    const heightPct = clamp(88 - 66 * eased - overshoot * (local > 0.6 ? 0.5 : 0), 19, 88)
    const velocityPx = Math.round(-Math.sin(local * Math.PI) * 760)
    return {
      heightPct,
      velocityPx,
      detent: local >= 0.58 ? "peek" : local >= 0.28 ? "half" : "full",
      phase: "flick",
      overDragging: false,
    }
  }

  return {
    heightPct: 22,
    velocityPx: 0,
    detent: "peek",
    phase: "flick",
    overDragging: false,
  }
}

export function buildSpringGraphPaths(
  samples: readonly number[],
  width = 320,
  height = 112
): { linePath: string; areaPath: string; lastX: number; lastY: number } {
  const padX = 8
  const padTop = 10
  const padBottom = 10
  const innerW = width - padX * 2
  const innerH = height - padTop - padBottom
  const list = samples.length >= 2 ? samples : [22, 22]

  const toY = (pct: number) => {
    const norm = clamp(pct / 100, 0, 1)
    return padTop + (1 - norm) * innerH
  }

  const points = list.map((pct, index) => {
    const x = padX + (index / (list.length - 1)) * innerW
    const y = toY(pct)
    return { x, y }
  })

  const linePath = points
    .map(
      (pt, index) =>
        `${index === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`
    )
    .join(" ")

  const first = points[0]
  const last = points[points.length - 1]
  const baseline = (height - padBottom).toFixed(1)
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${baseline} L ${first.x.toFixed(1)} ${baseline} Z`

  return {
    linePath,
    areaPath,
    lastX: Number(last.x.toFixed(1)),
    lastY: Number(last.y.toFixed(1)),
  }
}

export function buildDetentGuideY(pct: number, height = 112): number {
  const padTop = 10
  const padBottom = 10
  const innerH = height - padTop - padBottom
  return Number((padTop + (1 - clamp(pct / 100, 0, 1)) * innerH).toFixed(1))
}

export function getSeatOption(pref: SeatPreference): SeatOption {
  return SEAT_OPTIONS.find((item) => item.value === pref) ?? SEAT_OPTIONS[0]
}
