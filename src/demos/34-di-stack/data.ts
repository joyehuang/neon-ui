export type AlertSeverity = "critical" | "warning" | "success"

export type AlertItem = {
  readonly id: string
  readonly title: string
  readonly summary: string
  readonly service: string
  readonly tag: string
  readonly severity: AlertSeverity
  readonly time: string
}

export type AlertPresetKey =
  | "deploy-ready"
  | "pr-approved"
  | "ci-flake"
  | "edge-502"
  | "cache-warmup"
  | "pool-saturation"
  | "pr-merged"
  | "origin-reset"

export type AlertTemplate = Omit<AlertItem, "id" | "time"> & {
  readonly presetKey: AlertPresetKey
}

export type DemoPhase =
  | "idle"
  | "quiet"
  | "burst"
  | "critical"
  | "expand"
  | "dismiss"
  | "collapse"
  | "complete"

export type DemoStageMeta = {
  readonly phase: DemoPhase
  readonly label: string
  readonly caption: string
}

export const MAX_VISIBLE_ALERTS = 4

export const ALERT_TEMPLATES: Record<AlertPresetKey, AlertTemplate> = {
  "deploy-ready": {
    presetKey: "deploy-ready",
    title: "Deploy Ready",
    summary: "Release v2.18.4 live on iad1 · 0 cold-start regressions",
    service: "edge-prod",
    tag: "DEPLOY",
    severity: "success",
  },
  "pr-approved": {
    presetKey: "pr-approved",
    title: "PR #412 Approved",
    summary: "2/2 checks green · approved by @maya on core/router",
    service: "github",
    tag: "PR #412",
    severity: "success",
  },
  "ci-flake": {
    presetKey: "ci-flake",
    title: "CI Flake",
    summary: "Shard #3 passed on retry 2 · auth-token spec timed out",
    service: "vitest-ci",
    tag: "CI WARN",
    severity: "warning",
  },
  "edge-502": {
    presetKey: "edge-502",
    title: "502 Edge Spike",
    summary: "p99 surged to 1,420ms · 4.8% upstream 502s in fra1",
    service: "gateway · fra1",
    tag: "P0 · 502",
    severity: "critical",
  },
  "cache-warmup": {
    presetKey: "cache-warmup",
    title: "Cache Warmup Done",
    summary: "98.6% edge hit ratio hydrated across 14 global PoPs",
    service: "cdn-mesh",
    tag: "CDN",
    severity: "success",
  },
  "pool-saturation": {
    presetKey: "pool-saturation",
    title: "Pool Saturation 84%",
    summary: "Primary replica lag reached 180ms · autoscale queued",
    service: "pg-primary",
    tag: "DB WARN",
    severity: "warning",
  },
  "pr-merged": {
    presetKey: "pr-merged",
    title: "PR #419 Merged",
    summary: "Squashed into main · canary rollout queued for eu-west",
    service: "github",
    tag: "PR #419",
    severity: "success",
  },
  "origin-reset": {
    presetKey: "origin-reset",
    title: "502 Origin Reset",
    summary: "Upstream TCP reset burst on lhr1 · failover armed",
    service: "gateway · lhr1",
    tag: "P0 · 502",
    severity: "critical",
  },
}

export const INITIAL_ALERTS: readonly AlertItem[] = [
  {
    id: "alert-deploy-ready",
    title: ALERT_TEMPLATES["deploy-ready"].title,
    summary: ALERT_TEMPLATES["deploy-ready"].summary,
    service: ALERT_TEMPLATES["deploy-ready"].service,
    tag: ALERT_TEMPLATES["deploy-ready"].tag,
    severity: ALERT_TEMPLATES["deploy-ready"].severity,
    time: "now",
  },
  {
    id: "alert-pr-approved",
    title: ALERT_TEMPLATES["pr-approved"].title,
    summary: ALERT_TEMPLATES["pr-approved"].summary,
    service: ALERT_TEMPLATES["pr-approved"].service,
    tag: ALERT_TEMPLATES["pr-approved"].tag,
    severity: ALERT_TEMPLATES["pr-approved"].severity,
    time: "18s",
  },
  {
    id: "alert-ci-flake",
    title: ALERT_TEMPLATES["ci-flake"].title,
    summary: ALERT_TEMPLATES["ci-flake"].summary,
    service: ALERT_TEMPLATES["ci-flake"].service,
    tag: ALERT_TEMPLATES["ci-flake"].tag,
    severity: ALERT_TEMPLATES["ci-flake"].severity,
    time: "42s",
  },
]

export const BURST_SEQUENCES: readonly (readonly AlertPresetKey[])[] = [
  ["deploy-ready", "pr-approved", "ci-flake"],
  ["cache-warmup", "pr-merged", "pool-saturation"],
]

export const ROTATING_FEED_KEYS: readonly AlertPresetKey[] = [
  "deploy-ready",
  "pr-approved",
  "ci-flake",
  "edge-502",
  "cache-warmup",
  "pool-saturation",
  "pr-merged",
]

export const DEMO_TIMELINE_STEPS: readonly DemoStageMeta[] = [
  {
    phase: "quiet",
    label: "Quiet Pill",
    caption: "01 · Quiet Pill — standby obsidian capsule",
  },
  {
    phase: "burst",
    label: "3-Alert Burst",
    caption: "02 · 3-Alert Burst — staggered incoming bumps",
  },
  {
    phase: "critical",
    label: "Critical 502",
    caption: "03 · Critical 502 — auto-promotes to slot #1 with crimson pulse",
  },
  {
    phase: "expand",
    label: "Spring Cascade",
    caption: "04 · Expand Spring Cascade — 468px staggered alert accordion",
  },
  {
    phase: "dismiss",
    label: "Auto-Dismiss",
    caption: "05 · Auto-Dismiss — resolved Deploy Ready glides out cleanly",
  },
  {
    phase: "collapse",
    label: "Acknowledge",
    caption: "06 · Acknowledge & Collapse — incident cleared back to calm pill",
  },
]

export function getDemoStageMeta(phase: DemoPhase): DemoStageMeta {
  const match = DEMO_TIMELINE_STEPS.find((step) => step.phase === phase)
  if (match) return match
  if (phase === "complete") {
    return {
      phase: "complete",
      label: "Complete",
      caption: "Choreography complete · Drag any row >70px right or replay",
    }
  }
  return {
    phase: "idle",
    label: "Standby",
    caption: "Tap pill to cascade · Drag rows >70px right to dismiss",
  }
}

export function sortAlertsWithCriticalPriority(
  alerts: readonly AlertItem[]
): AlertItem[] {
  const critical: AlertItem[] = []
  const regular: AlertItem[] = []
  for (const alert of alerts) {
    if (alert.severity === "critical") {
      critical.push(alert)
    } else {
      regular.push(alert)
    }
  }
  return [...critical, ...regular]
}

export function insertAlertWithPriority(
  alerts: readonly AlertItem[],
  incoming: AlertItem
): AlertItem[] {
  const deduped = alerts.filter((item) => item.id !== incoming.id)
  if (incoming.severity === "critical") {
    return [incoming, ...deduped]
  }
  const firstRegularIndex = deduped.findIndex(
    (item) => item.severity !== "critical"
  )
  if (firstRegularIndex === -1) {
    return [...deduped, incoming]
  }
  return [
    ...deduped.slice(0, firstRegularIndex),
    incoming,
    ...deduped.slice(firstRegularIndex),
  ]
}

export function getSeverityLabel(severity: AlertSeverity): string {
  if (severity === "critical") return "Critical"
  if (severity === "warning") return "Warning"
  return "Resolved"
}
