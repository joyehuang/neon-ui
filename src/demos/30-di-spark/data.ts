export type TelemetryMetric = "latency" | "error-rate" | "throughput"

export type EdgeRegion = "iad1" | "fra1"

export type AnomalyLevel = "nominal" | "elevated" | "critical"

export type DemoStepId =
  | "idle"
  | "compact-pulse"
  | "spike-flash"
  | "expand-scope"
  | "scrub-peak"
  | "switch-error"
  | "mitigate"

export type HttpStatusCode = 200 | 204 | 429 | 502 | 504

export type TelemetrySample = {
  readonly id: string
  readonly index: number
  readonly timestamp: string
  readonly offsetLabel: string
  readonly p50Ms: number
  readonly p99Ms: number
  readonly errorRate: number
  readonly throughputRps: number
  readonly region: EdgeRegion
  readonly httpStatus: HttpStatusCode
  readonly route: string
  readonly traceId: string
}

export type MetricSpec = {
  readonly value: TelemetryMetric
  readonly label: string
  readonly shortLabel: string
  readonly unit: string
  readonly min: number
  readonly max: number
  readonly threshold: number
  readonly thresholdLabel: string
}

export type DemoStageSpec = {
  readonly id: Exclude<DemoStepId, "idle">
  readonly step: string
  readonly label: string
  readonly detail: string
}

export const SAMPLE_COUNT = 32
export const DEFAULT_SCRUB_INDEX = 27
export const SPIKE_PEAK_INDEX = 22
export const AMBER_LATENCY_THRESHOLD_MS = 120
export const CRITICAL_LATENCY_THRESHOLD_MS = 220

export const PLOT_WIDTH = 454
export const PLOT_HEIGHT = 112
export const PLOT_PAD_TOP = 15
export const PLOT_PAD_BOTTOM = 15

export const METRIC_SPECS: readonly MetricSpec[] = [
  {
    value: "latency",
    label: "Latency",
    shortLabel: "p99",
    unit: "ms",
    min: 0,
    max: 320,
    threshold: AMBER_LATENCY_THRESHOLD_MS,
    thresholdLabel: "120ms SLO",
  },
  {
    value: "error-rate",
    label: "Error Rate",
    shortLabel: "err",
    unit: "%",
    min: 0,
    max: 6,
    threshold: 1.5,
    thresholdLabel: "1.5% SLO",
  },
  {
    value: "throughput",
    label: "Throughput",
    shortLabel: "rps",
    unit: "k/s",
    min: 5000,
    max: 15000,
    threshold: 9500,
    thresholdLabel: "9.5k floor",
  },
] as const

export const DEMO_STAGES: readonly DemoStageSpec[] = [
  {
    id: "compact-pulse",
    step: "01",
    label: "Healthy Pulse",
    detail: "Compact pill streaming nominal p99 42ms",
  },
  {
    id: "spike-flash",
    step: "02",
    label: "284ms Spike",
    detail: "Upstream timeout spikes fra1 · pill flashes amber",
  },
  {
    id: "expand-scope",
    step: "03",
    label: "Expand Scope",
    detail: "Morph into 484×252 telemetry oscilloscope",
  },
  {
    id: "scrub-peak",
    step: "04",
    label: "Lock Peak",
    detail: "Crosshair scrubs onto 284ms / HTTP 502 anomaly",
  },
  {
    id: "switch-error",
    step: "05",
    label: "Error Rate",
    detail: "Correlate 4.82% error spike on exact sample",
  },
  {
    id: "mitigate",
    step: "06",
    label: "Mitigate",
    detail: "Drain fra1 replica & restore p99 42ms nominal",
  },
] as const

const BASE_P99 = [
  38, 41, 39, 44, 42, 37, 40, 45,
  43, 39, 36, 41, 44, 46, 42, 38,
  40, 43, 45, 41, 39, 42, 44, 40,
  38, 43, 41, 42, 40, 44, 41, 42,
] as const

const BASE_P50 = [
  15, 16, 15, 17, 16, 14, 15, 18,
  17, 15, 14, 16, 17, 18, 16, 15,
  16, 17, 17, 16, 15, 16, 17, 15,
  15, 17, 16, 16, 15, 17, 16, 16,
] as const

const BASE_ERR = [
  0.06, 0.07, 0.05, 0.08, 0.07, 0.05, 0.06, 0.09,
  0.08, 0.06, 0.05, 0.07, 0.08, 0.09, 0.07, 0.06,
  0.07, 0.08, 0.09, 0.07, 0.06, 0.08, 0.08, 0.07,
  0.06, 0.08, 0.07, 0.08, 0.07, 0.08, 0.07, 0.08,
] as const

const BASE_RPS = [
  12140, 12320, 12210, 12480, 12390, 11980, 12180, 12610,
  12540, 12290, 12050, 12310, 12520, 12740, 12460, 12190,
  12280, 12490, 12620, 12370, 12240, 12420, 12560, 12340,
  12160, 12470, 12350, 12420, 12290, 12510, 12380, 12440,
] as const

const ROUTES = [
  "/api/v2/edge/kv",
  "/api/v2/auth/session",
  "/api/v2/flags/eval",
  "/api/v2/stream/sync",
] as const

const SPIKE_OVERRIDES: Readonly<
  Record<
    number,
    {
      p99Ms: number
      p50Ms: number
      errorRate: number
      throughputRps: number
      region: EdgeRegion
      httpStatus: HttpStatusCode
      route: string
    }
  >
> = {
  18: {
    p99Ms: 92,
    p50Ms: 31,
    errorRate: 0.42,
    throughputRps: 11420,
    region: "fra1",
    httpStatus: 200,
    route: "/api/v2/edge/kv",
  },
  19: {
    p99Ms: 136,
    p50Ms: 44,
    errorRate: 1.18,
    throughputRps: 10340,
    region: "fra1",
    httpStatus: 429,
    route: "/api/v2/edge/kv",
  },
  20: {
    p99Ms: 184,
    p50Ms: 59,
    errorRate: 2.34,
    throughputRps: 9120,
    region: "fra1",
    httpStatus: 504,
    route: "/api/v2/edge/kv",
  },
  21: {
    p99Ms: 236,
    p50Ms: 74,
    errorRate: 3.76,
    throughputRps: 8180,
    region: "fra1",
    httpStatus: 502,
    route: "/api/v2/edge/kv",
  },
  22: {
    p99Ms: 284,
    p50Ms: 88,
    errorRate: 4.82,
    throughputRps: 7420,
    region: "fra1",
    httpStatus: 502,
    route: "/api/v2/edge/kv",
  },
  23: {
    p99Ms: 224,
    p50Ms: 71,
    errorRate: 3.54,
    throughputRps: 8340,
    region: "fra1",
    httpStatus: 502,
    route: "/api/v2/edge/kv",
  },
  24: {
    p99Ms: 168,
    p50Ms: 53,
    errorRate: 2.08,
    throughputRps: 9410,
    region: "fra1",
    httpStatus: 504,
    route: "/api/v2/edge/kv",
  },
  25: {
    p99Ms: 128,
    p50Ms: 41,
    errorRate: 1.24,
    throughputRps: 10180,
    region: "iad1",
    httpStatus: 429,
    route: "/api/v2/auth/session",
  },
  26: {
    p99Ms: 96,
    p50Ms: 32,
    errorRate: 0.64,
    throughputRps: 11120,
    region: "iad1",
    httpStatus: 200,
    route: "/api/v2/edge/kv",
  },
  27: {
    p99Ms: 84,
    p50Ms: 28,
    errorRate: 0.48,
    throughputRps: 11480,
    region: "iad1",
    httpStatus: 200,
    route: "/api/v2/edge/kv",
  },
}

function buildSample(index: number, spiked: boolean): TelemetrySample {
  const sec = String(index).padStart(2, "0")
  const ms = String((index * 137 + 112) % 1000).padStart(3, "0")
  const secondsAgo = SAMPLE_COUNT - 1 - index
  const baseRegion: EdgeRegion = index % 3 === 1 ? "fra1" : "iad1"
  const baseRoute = ROUTES[index % ROUTES.length]
  const override = spiked ? SPIKE_OVERRIDES[index] : undefined

  return {
    id: `sample-${sec}`,
    index,
    timestamp: `14:22:${sec}.${ms}`,
    offsetLabel: secondsAgo === 0 ? "now" : `-${secondsAgo}s`,
    p50Ms: override ? override.p50Ms : BASE_P50[index],
    p99Ms: override ? override.p99Ms : BASE_P99[index],
    errorRate: override ? override.errorRate : BASE_ERR[index],
    throughputRps: override ? override.throughputRps : BASE_RPS[index],
    region: override ? override.region : baseRegion,
    httpStatus: override ? override.httpStatus : index % 7 === 0 ? 204 : 200,
    route: override ? override.route : baseRoute,
    traceId: `tr_${(0x9a10 + index * 0x1b3).toString(16)}`,
  }
}

export const HEALTHY_SAMPLES: readonly TelemetrySample[] = Array.from(
  { length: SAMPLE_COUNT },
  (_, index) => buildSample(index, false)
)

export const SPIKED_SAMPLES: readonly TelemetrySample[] = Array.from(
  { length: SAMPLE_COUNT },
  (_, index) => buildSample(index, true)
)

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function getSamples(spiked: boolean): readonly TelemetrySample[] {
  return spiked ? SPIKED_SAMPLES : HEALTHY_SAMPLES
}

export function getMetricSpec(metric: TelemetryMetric): MetricSpec {
  return (
    METRIC_SPECS.find((spec) => spec.value === metric) ?? METRIC_SPECS[0]
  )
}

export function resolveMetric(candidate: string): TelemetryMetric | null {
  const normalized = candidate.trim().toLowerCase()
  if (normalized === "latency" || normalized === "p99") return "latency"
  if (
    normalized === "error-rate" ||
    normalized === "error rate" ||
    normalized === "errors" ||
    normalized === "err"
  ) {
    return "error-rate"
  }
  if (normalized === "throughput" || normalized === "rps") return "throughput"
  return null
}

export function getMetricValue(
  sample: TelemetrySample,
  metric: TelemetryMetric
): number {
  if (metric === "error-rate") return sample.errorRate
  if (metric === "throughput") return sample.throughputRps
  return sample.p99Ms
}

export function formatMetricValue(
  value: number,
  metric: TelemetryMetric
): string {
  if (metric === "error-rate") return `${value.toFixed(2)}%`
  if (metric === "throughput") return `${(value / 1000).toFixed(1)}k/s`
  return `${Math.round(value)}ms`
}

export function getSampleLevel(
  sample: TelemetrySample,
  metric: TelemetryMetric
): AnomalyLevel {
  if (metric === "error-rate") {
    if (sample.errorRate >= 3.0) return "critical"
    if (sample.errorRate >= 1.0) return "elevated"
    return "nominal"
  }
  if (metric === "throughput") {
    if (sample.throughputRps <= 8200) return "critical"
    if (sample.throughputRps <= 9800) return "elevated"
    return "nominal"
  }
  if (sample.p99Ms >= CRITICAL_LATENCY_THRESHOLD_MS) return "critical"
  if (sample.p99Ms > AMBER_LATENCY_THRESHOLD_MS) return "elevated"
  return "nominal"
}

export function getCompactReadout(
  samples: readonly TelemetrySample[],
  metric: TelemetryMetric,
  spiked: boolean
): {
  prefix: string
  value: string
  level: AnomalyLevel
  sample: TelemetrySample
} {
  const targetSample = spiked
    ? samples[SPIKE_PEAK_INDEX]
    : samples[DEFAULT_SCRUB_INDEX]
  const spec = getMetricSpec(metric)
  const raw = getMetricValue(targetSample, metric)
  return {
    prefix: spec.shortLabel,
    value: formatMetricValue(raw, metric),
    level: getSampleLevel(targetSample, metric),
    sample: targetSample,
  }
}

export function getStatusLabel(code: HttpStatusCode): string {
  switch (code) {
    case 200:
      return "200 OK"
    case 204:
      return "204 NO CONTENT"
    case 429:
      return "429 RATE LIMIT"
    case 502:
      return "502 BAD GW"
    case 504:
      return "504 TIMEOUT"
  }
}

export function getStatusTone(code: HttpStatusCode): AnomalyLevel {
  if (code >= 500) return "critical"
  if (code >= 400) return "elevated"
  return "nominal"
}

export function samplePoint(
  samples: readonly TelemetrySample[],
  index: number,
  metric: TelemetryMetric
): { x: number; y: number; xPct: number; yPct: number } {
  const safeIndex = clamp(Math.round(index), 0, Math.max(0, samples.length - 1))
  const sample = samples[safeIndex] ?? samples[0]
  const spec = getMetricSpec(metric)
  const raw = getMetricValue(sample, metric)
  const ratio = clamp((raw - spec.min) / (spec.max - spec.min), 0, 1)
  const xPct =
    samples.length <= 1 ? 0 : (safeIndex / (samples.length - 1)) * 100
  const usableHeight = PLOT_HEIGHT - PLOT_PAD_TOP - PLOT_PAD_BOTTOM
  const y = PLOT_PAD_TOP + (1 - ratio) * usableHeight
  const yPct = (y / PLOT_HEIGHT) * 100
  return {
    x: (xPct / 100) * PLOT_WIDTH,
    y,
    xPct,
    yPct,
  }
}

export type SparklineGeometry = {
  readonly linePath: string
  readonly areaPath: string
  readonly warningPaths: readonly string[]
  readonly criticalPaths: readonly string[]
  readonly thresholdY: number
  readonly anomalyIndices: readonly number[]
}

export function buildSparklineGeometry(
  samples: readonly TelemetrySample[],
  metric: TelemetryMetric
): SparklineGeometry {
  const points = samples.map((_, idx) => samplePoint(samples, idx, metric))
  const linePath = points
    .map(
      (pt, idx) =>
        `${idx === 0 ? "M" : "L"} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`
    )
    .join(" ")

  const first = points[0]
  const last = points[points.length - 1]
  const areaPath =
    first && last
      ? `${linePath} L ${last.x.toFixed(2)} ${PLOT_HEIGHT} L ${first.x.toFixed(2)} ${PLOT_HEIGHT} Z`
      : ""

  const warningPaths: string[] = []
  const criticalPaths: string[] = []
  const anomalyIndices: number[] = []

  for (let i = 0; i < samples.length; i += 1) {
    const level = getSampleLevel(samples[i], metric)
    if (level !== "nominal") {
      anomalyIndices.push(i)
    }
    if (i > 0) {
      const prevLevel = getSampleLevel(samples[i - 1], metric)
      const a = points[i - 1]
      const b = points[i]
      const segment = `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} L ${b.x.toFixed(2)} ${b.y.toFixed(2)}`
      if (level === "critical" || prevLevel === "critical") {
        criticalPaths.push(segment)
      } else if (level === "elevated" || prevLevel === "elevated") {
        warningPaths.push(segment)
      }
    }
  }

  const spec = getMetricSpec(metric)
  const thresholdRatio = clamp(
    (spec.threshold - spec.min) / (spec.max - spec.min),
    0,
    1
  )
  const usableHeight = PLOT_HEIGHT - PLOT_PAD_TOP - PLOT_PAD_BOTTOM
  const thresholdY = PLOT_PAD_TOP + (1 - thresholdRatio) * usableHeight

  return {
    linePath,
    areaPath,
    warningPaths,
    criticalPaths,
    thresholdY,
    anomalyIndices,
  }
}

export function buildMiniSparkline(
  samples: readonly TelemetrySample[],
  metric: TelemetryMetric,
  phaseShift: number
): { linePath: string; tipX: number; tipY: number } {
  const windowSize = 18
  const width = 82
  const height = 22
  const padY = 3
  const spec = getMetricSpec(metric)
  const start =
    ((phaseShift % samples.length) + samples.length) % samples.length

  const coords: Array<{ x: number; y: number }> = []
  for (let i = 0; i < windowSize; i += 1) {
    const sample = samples[(start + i) % samples.length]
    const raw = getMetricValue(sample, metric)
    const ratio = clamp((raw - spec.min) / (spec.max - spec.min), 0, 1)
    const x = (i / (windowSize - 1)) * (width - 4) + 2
    const y = padY + (1 - ratio) * (height - padY * 2)
    coords.push({ x, y })
  }

  const linePath = coords
    .map(
      (pt, idx) =>
        `${idx === 0 ? "M" : "L"} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`
    )
    .join(" ")
  const tip = coords[coords.length - 1] ?? { x: width - 2, y: height / 2 }
  return { linePath, tipX: tip.x, tipY: tip.y }
}

export function computeRegionSummaries(samples: readonly TelemetrySample[]): {
  iad1: { p99Ms: number; errorRate: number; level: AnomalyLevel }
  fra1: { p99Ms: number; errorRate: number; level: AnomalyLevel }
} {
  const summarize = (region: EdgeRegion) => {
    const bucket = samples.filter((s) => s.region === region)
    let peak = bucket[0] ?? samples[0]
    for (const s of bucket) {
      if (s.p99Ms > peak.p99Ms) peak = s
    }
    return {
      p99Ms: peak.p99Ms,
      errorRate: peak.errorRate,
      level: getSampleLevel(peak, "latency"),
    }
  }

  return {
    iad1: summarize("iad1"),
    fra1: summarize("fra1"),
  }
}
