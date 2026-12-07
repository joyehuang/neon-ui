export type RegionId = "iad1" | "fra1" | "hnd1" | "syd1"

export type TierId = "hobby" | "pro" | "enterprise"

export type ConfigTabId = "general" | "advanced"

export type ScenarioId = "edge-canary" | "soc2-lock" | "global-failover"

export type RaceStatus = "idle" | "running" | "finished"

export type CursorTarget =
  | "idle"
  | "region"
  | "tier"
  | "replicas"
  | "misclick"
  | "advanced-tab"
  | "canary"
  | "deploy"

export type DeployConfig = {
  readonly region: RegionId
  readonly tier: TierId
  readonly replicas: number
  readonly tab: ConfigTabId
  readonly canary: boolean
  readonly deployed: boolean
}

export type RegionOption = {
  readonly value: RegionId
  readonly label: string
  readonly code: string
  readonly latency: string
}

export type TierOption = {
  readonly value: TierId
  readonly label: string
  readonly specs: string
}

export type VisionCallStep = {
  readonly index: number
  readonly tool: string
  readonly overlayLabel: string
  readonly phase: "capture" | "vlm" | "click" | "misclick"
  readonly durationMs: number
  readonly endMs: number
  readonly tokensAdded: number
  readonly totalTokens: number
  readonly cursor: CursorTarget
  readonly coords: string
  readonly mutates?: "region" | "tier" | "replicas" | "tab" | "canary" | "deploy"
}

export type RaceScenario = {
  readonly id: ScenarioId
  readonly label: string
  readonly badge: string
  readonly summary: string
  readonly baseline: DeployConfig
  readonly target: DeployConfig
  readonly deployTag: string
}

export const REGIONS: readonly RegionOption[] = [
  { value: "iad1", label: "US East (iad1)", code: "IAD1", latency: "12ms" },
  { value: "fra1", label: "Frankfurt (fra1)", code: "FRA1", latency: "19ms" },
  { value: "hnd1", label: "Tokyo (hnd1)", code: "HND1", latency: "24ms" },
  { value: "syd1", label: "Sydney (syd1)", code: "SYD1", latency: "31ms" },
]

export const TIERS: readonly TierOption[] = [
  { value: "hobby", label: "Hobby", specs: "2 vCPU" },
  { value: "pro", label: "Pro", specs: "8 vCPU" },
  { value: "enterprise", label: "Enterprise", specs: "32 vCPU" },
]

export const RACE_SCENARIOS: readonly RaceScenario[] = [
  {
    id: "edge-canary",
    label: "Edge Canary Rollout",
    badge: "CANARY 10%",
    summary: "Tokyo · Enterprise · 16 replicas · Canary ON",
    deployTag: "rel-hnd1-canary-v42",
    baseline: {
      region: "iad1",
      tier: "hobby",
      replicas: 2,
      tab: "general",
      canary: false,
      deployed: false,
    },
    target: {
      region: "hnd1",
      tier: "enterprise",
      replicas: 16,
      tab: "advanced",
      canary: true,
      deployed: true,
    },
  },
  {
    id: "soc2-lock",
    label: "SOC2 Audit Lock",
    badge: "COMPLIANCE",
    summary: "Frankfurt · Enterprise · 8 replicas · Canary OFF",
    deployTag: "rel-fra1-soc2-v19",
    baseline: {
      region: "iad1",
      tier: "pro",
      replicas: 4,
      tab: "general",
      canary: true,
      deployed: false,
    },
    target: {
      region: "fra1",
      tier: "enterprise",
      replicas: 8,
      tab: "advanced",
      canary: false,
      deployed: true,
    },
  },
  {
    id: "global-failover",
    label: "Global Failover",
    badge: "DR ACTIVE",
    summary: "Sydney · Pro · 24 replicas · Canary ON",
    deployTag: "rel-syd1-failover-v08",
    baseline: {
      region: "fra1",
      tier: "hobby",
      replicas: 2,
      tab: "general",
      canary: false,
      deployed: false,
    },
    target: {
      region: "syd1",
      tier: "pro",
      replicas: 24,
      tab: "advanced",
      canary: true,
      deployed: true,
    },
  },
]

export const VISION_TOTAL_MS = 7840
export const VISION_TOTAL_CALLS = 9
export const VISION_TOTAL_TOKENS = 42800
export const UI_SDK_BASELINE_TOKENS = 240

export function getScenarioById(id: ScenarioId): RaceScenario {
  return (
    RACE_SCENARIOS.find((scenario) => scenario.id === id) ?? RACE_SCENARIOS[0]
  )
}

export function getRegionLabel(id: RegionId): string {
  return REGIONS.find((region) => region.value === id)?.label ?? id
}

export function getRegionCode(id: RegionId): string {
  return REGIONS.find((region) => region.value === id)?.code ?? id.toUpperCase()
}

export function getTierLabel(id: TierId): string {
  return TIERS.find((tier) => tier.value === id)?.label ?? id
}

export function buildVisionTimeline(
  scenario: RaceScenario
): readonly VisionCallStep[] {
  const regionLabel = getRegionLabel(scenario.target.region)
  const tierLabel = getTierLabel(scenario.target.tier)
  const canaryTarget = scenario.target.canary ? "ON" : "OFF"

  return [
    {
      index: 1,
      tool: "screenshot(1440×900) → VLM plan",
      overlayLabel: "Capturing 1440×900 PNG...",
      phase: "capture",
      durationMs: 880,
      endMs: 880,
      tokensAdded: 4900,
      totalTokens: 4900,
      cursor: "region",
      coords: "(248, 224)",
    },
    {
      index: 2,
      tool: `click("Target Region") → ${regionLabel}`,
      overlayLabel: "VLM Inference (1.4s)...",
      phase: "click",
      durationMs: 840,
      endMs: 1720,
      tokensAdded: 4600,
      totalTokens: 9500,
      cursor: "region",
      coords: "(276, 238)",
      mutates: "region",
    },
    {
      index: 3,
      tool: `click("Compute Tier") → ${tierLabel}`,
      overlayLabel: "Capturing 1440×900 PNG...",
      phase: "click",
      durationMs: 800,
      endMs: 2520,
      tokensAdded: 4500,
      totalTokens: 14000,
      cursor: "tier",
      coords: "(442, 314)",
      mutates: "tier",
    },
    {
      index: 4,
      tool: `drag("Replica Count") → ${scenario.target.replicas}×`,
      overlayLabel: "VLM Inference (1.4s)...",
      phase: "vlm",
      durationMs: 960,
      endMs: 3480,
      tokensAdded: 4800,
      totalTokens: 18800,
      cursor: "replicas",
      coords: "(364, 392)",
      mutates: "replicas",
    },
    {
      index: 5,
      tool: "click(486, 478) · Canary not visible → RETRY",
      overlayLabel: "Misclick retry · hunting hidden Canary...",
      phase: "misclick",
      durationMs: 1100,
      endMs: 4580,
      tokensAdded: 5200,
      totalTokens: 24000,
      cursor: "misclick",
      coords: "(486, 478)",
    },
    {
      index: 6,
      tool: 'click("Advanced") tab to reveal panel',
      overlayLabel: "Capturing 1440×900 PNG...",
      phase: "click",
      durationMs: 880,
      endMs: 5460,
      tokensAdded: 4700,
      totalTokens: 28700,
      cursor: "advanced-tab",
      coords: "(232, 468)",
      mutates: "tab",
    },
    {
      index: 7,
      tool: "screenshot(Advanced) → re-parse DOM",
      overlayLabel: "VLM Inference (1.4s)...",
      phase: "vlm",
      durationMs: 820,
      endMs: 6280,
      tokensAdded: 4800,
      totalTokens: 33500,
      cursor: "canary",
      coords: "(498, 536)",
    },
    {
      index: 8,
      tool: `click("Canary Gate") → ${canaryTarget}`,
      overlayLabel: "Capturing 1440×900 PNG...",
      phase: "click",
      durationMs: 800,
      endMs: 7080,
      tokensAdded: 4600,
      totalTokens: 38100,
      cursor: "canary",
      coords: "(514, 538)",
      mutates: "canary",
    },
    {
      index: 9,
      tool: 'click("Trigger Deploy") → verify PNG',
      overlayLabel: "VLM Inference (1.4s)...",
      phase: "click",
      durationMs: 760,
      endMs: 7840,
      tokensAdded: 4700,
      totalTokens: 42800,
      cursor: "deploy",
      coords: "(478, 616)",
      mutates: "deploy",
    },
  ]
}

export function buildAgentMissionSteps(scenario: RaceScenario) {
  return [
    {
      ref: "Target Region",
      action: "setValue",
      args: [getRegionLabel(scenario.target.region)],
    },
    {
      ref: "Compute Tier",
      action: "setValue",
      args: [scenario.target.tier],
    },
    {
      ref: "Replica Count",
      action: "setValue",
      args: [scenario.target.replicas],
    },
    {
      ref: "Canary Gate",
      action: "setChecked",
      args: [scenario.target.canary],
    },
    {
      ref: "Trigger Deploy",
      action: "press",
    },
  ]
}

export function estimateJsonTokens(payload: unknown): number {
  const raw = JSON.stringify(payload)
  return Math.max(180, Math.round(raw.length / 4))
}

export function formatLatencyMs(ms: number): string {
  if (ms <= 0) return "0ms"
  if (ms < 10) return `${ms.toFixed(1)}ms`
  if (ms < 1000) return `${Math.round(ms)}ms`
  return `${Math.round(ms).toLocaleString("en-US")}ms`
}

export function formatSpeedup(uiMs: number, visionMs: number): string {
  if (uiMs <= 0 || visionMs <= 0) return "—"
  const ratio = Math.round(visionMs / Math.max(0.5, uiMs))
  return `~${ratio.toLocaleString("en-US")}×`
}

export function isSameDeployConfig(a: DeployConfig, b: DeployConfig): boolean {
  return (
    a.region === b.region &&
    a.tier === b.tier &&
    a.replicas === b.replicas &&
    a.tab === b.tab &&
    a.canary === b.canary &&
    a.deployed === b.deployed
  )
}
