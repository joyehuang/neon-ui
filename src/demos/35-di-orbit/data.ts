export type RegionId = "sfo" | "iad" | "fra" | "hnd" | "syd"

export type RegionDeployStatus = "live" | "propagating" | "queued" | "halted"

export type DemoPhase = "idle" | "ignition" | "sweeping" | "live" | "compact"

export type EdgeRegion = {
  readonly id: RegionId
  readonly code: string
  readonly city: string
  readonly zone: string
  readonly coords: string
  readonly t: number
  readonly threshold: number
  readonly coldStartMs: number
  readonly p99Ms: number
  readonly replicas: number
  readonly cdnPop: string
}

export const EDGE_REGIONS: readonly EdgeRegion[] = [
  {
    id: "sfo",
    code: "SFO",
    city: "San Francisco",
    zone: "us-west-1",
    coords: "37.62°N 122.38°W",
    t: 0,
    threshold: 0,
    coldStartMs: 9,
    p99Ms: 14,
    replicas: 24,
    cdnPop: "sfo1",
  },
  {
    id: "iad",
    code: "IAD",
    city: "Ashburn",
    zone: "us-east-1",
    coords: "38.95°N 77.46°W",
    t: 0.25,
    threshold: 25,
    coldStartMs: 11,
    p99Ms: 18,
    replicas: 20,
    cdnPop: "iad1",
  },
  {
    id: "fra",
    code: "FRA",
    city: "Frankfurt",
    zone: "eu-central-1",
    coords: "50.03°N 8.57°E",
    t: 0.5,
    threshold: 50,
    coldStartMs: 12,
    p99Ms: 21,
    replicas: 18,
    cdnPop: "fra1",
  },
  {
    id: "hnd",
    code: "HND",
    city: "Tokyo",
    zone: "ap-northeast-1",
    coords: "35.55°N 139.78°E",
    t: 0.75,
    threshold: 75,
    coldStartMs: 14,
    p99Ms: 24,
    replicas: 16,
    cdnPop: "hnd1",
  },
  {
    id: "syd",
    code: "SYD",
    city: "Sydney",
    zone: "ap-southeast-1",
    coords: "33.94°S 151.18°E",
    t: 1,
    threshold: 100,
    coldStartMs: 13,
    p99Ms: 22,
    replicas: 14,
    cdnPop: "syd1",
  },
] as const

export const DEPLOYMENT_META = {
  id: "dpl_9f4a2c",
  commit: "8f3c19e",
  branch: "main",
  bundle: "edge-router@4.12.0",
} as const

export const DEFAULT_PROGRESS = 50
export const DEFAULT_REGION: RegionId = "fra"

export type QuadraticCurve = {
  readonly x0: number
  readonly y0: number
  readonly cx: number
  readonly cy: number
  readonly x1: number
  readonly y1: number
}

export const EXPANDED_ARC: QuadraticCurve = {
  x0: 36,
  y0: 72,
  cx: 228,
  cy: 4,
  x1: 420,
  y1: 72,
}

export const COMPACT_ARC: QuadraticCurve = {
  x0: 8,
  y0: 17,
  cx: 58,
  cy: 2,
  x1: 108,
  y1: 17,
}

export type ArcSample = {
  readonly x: number
  readonly y: number
  readonly angleDeg: number
  readonly lengthAtT: number
  readonly totalLength: number
}

const ARC_SAMPLES = 200

function buildArcLengthTable(curve: QuadraticCurve): readonly number[] {
  const table: number[] = [0]
  let prevX = curve.x0
  let prevY = curve.y0
  let accum = 0
  for (let i = 1; i <= ARC_SAMPLES; i += 1) {
    const t = i / ARC_SAMPLES
    const mt = 1 - t
    const x = mt * mt * curve.x0 + 2 * mt * t * curve.cx + t * t * curve.x1
    const y = mt * mt * curve.y0 + 2 * mt * t * curve.cy + t * t * curve.y1
    accum += Math.hypot(x - prevX, y - prevY)
    table.push(accum)
    prevX = x
    prevY = y
  }
  return table
}

const EXPANDED_LENGTH_TABLE = buildArcLengthTable(EXPANDED_ARC)
const COMPACT_LENGTH_TABLE = buildArcLengthTable(COMPACT_ARC)

export function curvePath(curve: QuadraticCurve): string {
  return `M ${curve.x0} ${curve.y0} Q ${curve.cx} ${curve.cy} ${curve.x1} ${curve.y1}`
}

export function sampleCurveAt(
  curve: QuadraticCurve,
  rawT: number,
  table: readonly number[]
): ArcSample {
  const t = Math.max(0, Math.min(1, rawT))
  const mt = 1 - t
  const x = mt * mt * curve.x0 + 2 * mt * t * curve.cx + t * t * curve.x1
  const y = mt * mt * curve.y0 + 2 * mt * t * curve.cy + t * t * curve.y1
  const dx = 2 * mt * (curve.cx - curve.x0) + 2 * t * (curve.x1 - curve.cx)
  const dy = 2 * mt * (curve.cy - curve.y0) + 2 * t * (curve.y1 - curve.cy)
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI

  const exactIndex = t * ARC_SAMPLES
  const low = Math.floor(exactIndex)
  const high = Math.min(ARC_SAMPLES, low + 1)
  const frac = exactIndex - low
  const lengthAtT = table[low] + (table[high] - table[low]) * frac
  const totalLength = table[ARC_SAMPLES]

  return { x, y, angleDeg, lengthAtT, totalLength }
}

export function sampleExpandedArc(progress: number): ArcSample {
  return sampleCurveAt(EXPANDED_ARC, progress / 100, EXPANDED_LENGTH_TABLE)
}

export function sampleCompactArc(progress: number): ArcSample {
  return sampleCurveAt(COMPACT_ARC, progress / 100, COMPACT_LENGTH_TABLE)
}

export function getRegionPoint(region: EdgeRegion): { x: number; y: number } {
  const sample = sampleCurveAt(EXPANDED_ARC, region.t, EXPANDED_LENGTH_TABLE)
  return { x: sample.x, y: sample.y }
}

export function getCompactRegionPoint(region: EdgeRegion): {
  x: number
  y: number
} {
  const sample = sampleCurveAt(COMPACT_ARC, region.t, COMPACT_LENGTH_TABLE)
  return { x: sample.x, y: sample.y }
}

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, Math.round(value)))
}

export function getNextRolloutStage(progress: number): {
  readonly progress: number
  readonly region: RegionId
} | null {
  const clamped = clampProgress(progress)
  for (const region of EDGE_REGIONS) {
    if (region.threshold > clamped) {
      return { progress: region.threshold, region: region.id }
    }
  }
  return null
}

export function getFrontierRegionId(progress: number): RegionId {
  const clamped = clampProgress(progress)
  let current: RegionId = EDGE_REGIONS[0].id
  for (const region of EDGE_REGIONS) {
    if (clamped >= region.threshold) {
      current = region.id
    }
  }
  return current
}

export function getRegionStatus(
  region: EdgeRegion,
  progress: number,
  halted: boolean
): RegionDeployStatus {
  const clamped = clampProgress(progress)
  if (halted) {
    if (clamped > region.threshold && region.threshold < 100) {
      return "live"
    }
    return "halted"
  }
  if (clamped >= region.threshold) {
    return "live"
  }
  if (clamped > region.threshold - 25) {
    return "propagating"
  }
  return "queued"
}

export function getLiveRegionCount(progress: number, halted: boolean): number {
  return EDGE_REGIONS.filter(
    (region) => getRegionStatus(region, progress, halted) === "live"
  ).length
}

export function getGlobalLatencyMs(progress: number, halted: boolean): number {
  const clamped = clampProgress(progress)
  const t = clamped / 100
  const liveRegions = EDGE_REGIONS.filter(
    (region) => getRegionStatus(region, clamped, halted) === "live"
  )
  if (liveRegions.length === 0) {
    return EDGE_REGIONS[0].p99Ms
  }
  const avg =
    liveRegions.reduce((sum, region) => sum + region.p99Ms, 0) /
    liveRegions.length
  const drift = halted ? 0 : Math.round(Math.sin(t * Math.PI) * 1.5)
  return Math.round(avg + drift)
}

export function getRegionReplicaCount(
  region: EdgeRegion,
  progress: number,
  halted: boolean
): number {
  const status = getRegionStatus(region, progress, halted)
  if (status === "live") return region.replicas
  if (status === "queued") return 0
  const clamped = clampProgress(progress)
  if (status === "propagating") {
    const start = Math.max(0, region.threshold - 25)
    const ratio = Math.max(0, Math.min(1, (clamped - start) / 25))
    return Math.max(1, Math.min(region.replicas - 1, Math.round(ratio * region.replicas)))
  }
  if (clamped >= region.threshold) {
    return Math.max(1, Math.floor(region.replicas * 0.5))
  }
  return 0
}

export function resolveRegionId(candidate: string): RegionId | null {
  const normalized = candidate.trim().toLowerCase()
  const match = EDGE_REGIONS.find(
    (region) =>
      region.id === normalized ||
      region.code.toLowerCase() === normalized ||
      region.city.toLowerCase() === normalized ||
      region.cdnPop.toLowerCase() === normalized
  )
  return match ? match.id : null
}

export function getRegionById(id: RegionId): EdgeRegion {
  return EDGE_REGIONS.find((region) => region.id === id) ?? EDGE_REGIONS[0]
}
