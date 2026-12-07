export type FlipFace = "front" | "back"

export type TrafficSplit = "10%" | "50%" | "100%"

export type DemoStepId =
  | "idle"
  | "compact"
  | "expand"
  | "flip-back"
  | "configure"
  | "flip-front"
  | "collapse"

export type TrafficSplitSpec = {
  readonly value: TrafficSplit
  readonly label: string
  readonly latencyMs: number
  readonly errorRate: string
  readonly rps: string
  readonly throughputPct: number
  readonly caption: string
}

export type DemoStepSpec = {
  readonly id: Exclude<DemoStepId, "idle">
  readonly label: string
  readonly caption: string
}

export type TelemetrySnapshot = {
  readonly version: string
  readonly region: string
  readonly sha: string
  readonly commit: string
  readonly latencyText: string
  readonly errorRateText: string
  readonly rpsText: string
  readonly throughputPct: number
  readonly statusLabel: string
  readonly tone: "healthy" | "canary" | "rollback"
  readonly splitBadge: string
}

export const RELEASE_ACTIVE = {
  version: "v2.14.0",
  region: "fra1",
  sha: "9f3c2a1",
  commit: "zero-copy framing",
} as const

export const RELEASE_ROLLBACK = {
  version: "v2.13.9",
  region: "fra1",
  sha: "7b1e8d4",
  commit: "stable baseline",
  latencyMs: 31,
  errorRate: "0.00%",
  rps: "35.8k req/s",
  throughputPct: 88,
} as const

export const TRAFFIC_SPLITS: readonly TrafficSplitSpec[] = [
  {
    value: "10%",
    label: "10%",
    latencyMs: 28,
    errorRate: "0.01%",
    rps: "4.2k req/s",
    throughputPct: 42,
    caption: "Canary ring · 10% ingress",
  },
  {
    value: "50%",
    label: "50%",
    latencyMs: 24,
    errorRate: "0.01%",
    rps: "18.6k req/s",
    throughputPct: 74,
    caption: "Balanced split · 50% ingress",
  },
  {
    value: "100%",
    label: "100%",
    latencyMs: 21,
    errorRate: "0.02%",
    rps: "36.4k req/s",
    throughputPct: 94,
    caption: "Full production · 100% ingress",
  },
] as const

export const DEMO_STEPS: readonly DemoStepSpec[] = [
  {
    id: "compact",
    label: "Compact Pill",
    caption: "v2.14.0 · fra1 nominal",
  },
  {
    id: "expand",
    label: "Expand Telemetry",
    caption: "Front face · live metrics",
  },
  {
    id: "flip-back",
    label: "3D Flip → Back",
    caption: "rotateY(180deg) · bevel sheen",
  },
  {
    id: "configure",
    label: "Canary & 50%",
    caption: "Lock armed · split 50%",
  },
  {
    id: "flip-front",
    label: "3D Flip → Front",
    caption: "Updated telemetry live",
  },
  {
    id: "collapse",
    label: "Collapse Pill",
    caption: "Settled compact capsule",
  },
] as const

export const FLIP_FACES = [
  { value: "front", label: "Front Telemetry" },
  { value: "back", label: "Back Controls" },
] as const

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function getTrafficSplitSpec(split: TrafficSplit): TrafficSplitSpec {
  return (
    TRAFFIC_SPLITS.find((entry) => entry.value === split) ?? TRAFFIC_SPLITS[0]
  )
}

export function computeTelemetry({
  split,
  canaryLock,
  rolledBack,
}: {
  split: TrafficSplit
  canaryLock: boolean
  rolledBack: boolean
}): TelemetrySnapshot {
  if (rolledBack) {
    return {
      version: RELEASE_ROLLBACK.version,
      region: RELEASE_ROLLBACK.region,
      sha: RELEASE_ROLLBACK.sha,
      commit: RELEASE_ROLLBACK.commit,
      latencyText: `${RELEASE_ROLLBACK.latencyMs}ms`,
      errorRateText: RELEASE_ROLLBACK.errorRate,
      rpsText: RELEASE_ROLLBACK.rps,
      throughputPct: RELEASE_ROLLBACK.throughputPct,
      statusLabel: "ROLLED BACK",
      tone: "rollback",
      splitBadge: "100% Baseline",
    }
  }

  const spec = getTrafficSplitSpec(split)
  const lockedLatency = canaryLock ? Math.max(18, spec.latencyMs - 2) : spec.latencyMs
  return {
    version: RELEASE_ACTIVE.version,
    region: RELEASE_ACTIVE.region,
    sha: RELEASE_ACTIVE.sha,
    commit: RELEASE_ACTIVE.commit,
    latencyText: `${lockedLatency}ms`,
    errorRateText: canaryLock ? "0.00%" : spec.errorRate,
    rpsText: spec.rps,
    throughputPct: canaryLock
      ? clamp(spec.throughputPct + 8, 12, 98)
      : spec.throughputPct,
    statusLabel: canaryLock ? "CANARY LOCKED" : "PROD LIVE",
    tone: canaryLock ? "canary" : "healthy",
    splitBadge: canaryLock ? `${spec.label} · Locked` : `${spec.label} Split`,
  }
}
