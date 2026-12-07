import {
  fuzzyScore,
  matchRanges,
  matchSegments,
  type MatchSegment,
} from "@ui-sdk/core/text-match"

export type CommandPageId = "deploy" | "owner" | "performance" | "danger"

export type ClusterRegionId = "iad1" | "fra1" | "sfo1" | "nrt1" | "lhr1"

export type StudioThemeId = "obsidian" | "carbon" | "noir"

export type PerformanceModeId = "balanced" | "turbo-edge" | "eco-cold"

export type EdgeCacheState = "Warm" | "Cold (Flushed)"

export type CommandIconId =
  | "globe"
  | "user"
  | "bolt"
  | "shield-alert"
  | "palette"
  | "flame"
  | "server"
  | "check-circle"
  | "gauge"
  | "trash"
  | "rotate"
  | "back"

export type CommandRowItem = {
  readonly value: string
  readonly label: string
  readonly subtitle: string
  readonly keywords: readonly string[]
  readonly icon: CommandIconId
  readonly page?: CommandPageId
  readonly shortcut?: string
  readonly badge?: string
  readonly tone?: "neutral" | "emerald" | "amber" | "crimson"
  readonly confirmMessage?: string
}

export type CommandGroupDef = {
  readonly id: string
  readonly label: string
  readonly items: readonly CommandRowItem[]
}

export type RegionOption = {
  readonly id: ClusterRegionId
  readonly commandValue: string
  readonly label: string
  readonly city: string
  readonly subtitle: string
  readonly rtt: string
  readonly keywords: readonly string[]
}

export type OwnerOption = {
  readonly id: string
  readonly commandValue: string
  readonly handle: string
  readonly label: string
  readonly role: string
  readonly keywords: readonly string[]
}

export type PerformanceOption = {
  readonly id: PerformanceModeId
  readonly commandValue: string
  readonly label: string
  readonly shortLabel: string
  readonly subtitle: string
  readonly budget: string
  readonly keywords: readonly string[]
}

export type StudioState = {
  readonly cluster: ClusterRegionId
  readonly release: string
  readonly deployCount: number
  readonly theme: StudioThemeId
  readonly cache: EdgeCacheState
  readonly owner: string
  readonly performance: PerformanceModeId
}

export const CONFIRM_FLUSH_MESSAGE =
  "Flushes global edge cache across all 38 POPs (brief cold-start latency spike)."

export const INITIAL_STUDIO_STATE: StudioState = {
  cluster: "iad1",
  release: "v4.18.2",
  deployCount: 0,
  theme: "obsidian",
  cache: "Warm",
  owner: "@maya",
  performance: "balanced",
}

export const PAGE_META: Record<
  CommandPageId,
  {
    readonly title: string
    readonly placeholder: string
    readonly tone: "neutral" | "emerald" | "amber" | "crimson"
  }
> = {
  deploy: {
    title: "Deploy Region",
    placeholder: "Filter edge clusters… (⌫ back)",
    tone: "emerald",
  },
  owner: {
    title: "Assign Owner",
    placeholder: "Search release owners… (⌫ back)",
    tone: "neutral",
  },
  performance: {
    title: "Performance Mode",
    placeholder: "Select compute profile… (⌫ back)",
    tone: "amber",
  },
  danger: {
    title: "Danger Zone",
    placeholder: "Guarded production ops… (⌫ back)",
    tone: "crimson",
  },
}

export const THEME_LABELS: Record<StudioThemeId, string> = {
  obsidian: "Obsidian",
  carbon: "Carbon",
  noir: "Noir",
}

export const CLUSTER_REGIONS: readonly RegionOption[] = [
  {
    id: "iad1",
    commandValue: "deploy-iad1",
    label: "iad1 · Washington D.C.",
    city: "US East",
    subtitle: "Primary origin · 11ms RTT · 12 POPs",
    rtt: "11ms",
    keywords: ["iad1", "washington", "us-east", "virginia", "deploy", "region"],
  },
  {
    id: "fra1",
    commandValue: "deploy-fra1",
    label: "fra1 · Frankfurt",
    city: "EU Central",
    subtitle: "Zero-downtime canary · 14ms RTT · 9 POPs",
    rtt: "14ms",
    keywords: ["fra1", "frankfurt", "europe", "eu-central", "deploy", "region"],
  },
  {
    id: "sfo1",
    commandValue: "deploy-sfo1",
    label: "sfo1 · San Francisco",
    city: "US West",
    subtitle: "Pacific edge mesh · 18ms RTT · 7 POPs",
    rtt: "18ms",
    keywords: ["sfo1", "san francisco", "us-west", "california", "deploy"],
  },
  {
    id: "nrt1",
    commandValue: "deploy-nrt1",
    label: "nrt1 · Tokyo",
    city: "AP Northeast",
    subtitle: "Asia-Pacific relay · 22ms RTT · 6 POPs",
    rtt: "22ms",
    keywords: ["nrt1", "tokyo", "japan", "apac", "deploy"],
  },
  {
    id: "lhr1",
    commandValue: "deploy-lhr1",
    label: "lhr1 · London",
    city: "EU West",
    subtitle: "UK edge gateway · 16ms RTT · 4 POPs",
    rtt: "16ms",
    keywords: ["lhr1", "london", "uk", "europe", "deploy"],
  },
]

export const TEAM_OWNERS: readonly OwnerOption[] = [
  {
    id: "maya",
    commandValue: "owner-maya",
    handle: "@maya",
    label: "Maya Lin · Staff Infra",
    role: "Edge Routing Lead",
    keywords: ["maya", "lin", "infra", "owner", "assign"],
  },
  {
    id: "devon",
    commandValue: "owner-devon",
    handle: "@devon",
    label: "Devon Brooks · Release SRE",
    role: "Canary & Rollbacks",
    keywords: ["devon", "brooks", "sre", "release", "owner"],
  },
  {
    id: "sora",
    commandValue: "owner-sora",
    handle: "@sora",
    label: "Sora Sato · Core Runtime",
    role: "V8 Isolate Tuning",
    keywords: ["sora", "sato", "runtime", "edge", "owner"],
  },
  {
    id: "elena",
    commandValue: "owner-elena",
    handle: "@elena",
    label: "Elena Vance · Security",
    role: "Zero-Trust Gatekeeper",
    keywords: ["elena", "vance", "security", "audit", "owner"],
  },
]

export const PERFORMANCE_MODES: readonly PerformanceOption[] = [
  {
    id: "balanced",
    commandValue: "perf-balanced",
    label: "Balanced Mesh",
    shortLabel: "Balanced",
    subtitle: "Adaptive cold-start shield · 28ms p99",
    budget: "28ms p99",
    keywords: ["balanced", "default", "standard", "perf", "performance"],
  },
  {
    id: "turbo-edge",
    commandValue: "perf-turbo-edge",
    label: "Turbo Edge",
    shortLabel: "Turbo Edge",
    subtitle: "Pre-warmed isolates across 38 POPs · 9ms p99",
    budget: "9ms p99",
    keywords: ["turbo", "edge", "fast", "speed", "low-latency", "perf"],
  },
  {
    id: "eco-cold",
    commandValue: "perf-eco-cold",
    label: "Eco Compact",
    shortLabel: "Eco Compact",
    subtitle: "Scale-to-zero workers · 62% lower compute",
    budget: "-62% cpu",
    keywords: ["eco", "compact", "saver", "budget", "perf"],
  },
]

export const ROOT_GROUPS: readonly CommandGroupDef[] = [
  {
    id: "operations",
    label: "Cluster & Runtime",
    items: [
      {
        value: "nav-deploy",
        label: "Deploy Region",
        subtitle: "Switch active edge cluster & cut release",
        keywords: ["deploy", "region", "cluster", "fra1", "iad1", "ship", "push"],
        icon: "globe",
        page: "deploy",
        shortcut: "mod+shift+d",
        tone: "emerald",
      },
      {
        value: "nav-performance",
        label: "Performance Mode",
        subtitle: "Tune isolate pre-warming & edge p99 tier",
        keywords: ["perf", "performance", "turbo", "edge", "latency", "speed"],
        icon: "bolt",
        page: "performance",
        shortcut: "mod+shift+p",
        tone: "amber",
      },
      {
        value: "nav-owner",
        label: "Assign Owner",
        subtitle: "Hand off release stewardship & pager rotation",
        keywords: ["owner", "assign", "oncall", "maintainer", "team"],
        icon: "user",
        page: "owner",
        shortcut: "mod+shift+o",
        tone: "neutral",
      },
    ],
  },
  {
    id: "workspace",
    label: "Studio & Guardrails",
    items: [
      {
        value: "cycle-theme",
        label: "Cycle Studio Theme",
        subtitle: "Toggle Obsidian, Carbon, and Noir dark glass",
        keywords: ["theme", "obsidian", "carbon", "noir", "surface", "dark"],
        icon: "palette",
        tone: "neutral",
      },
      {
        value: "warm-cache",
        label: "Warm Global Edge Cache",
        subtitle: "Pre-hydrate immutable assets across 38 POPs",
        keywords: ["warm", "cache", "edge", "hydrate", "cdn", "pops"],
        icon: "flame",
        tone: "emerald",
      },
      {
        value: "nav-danger",
        label: "Danger Zone",
        subtitle: "Destructive cache flush & release rollback gates",
        keywords: ["danger", "flush", "purge", "cache", "confirm", "destructive"],
        icon: "shield-alert",
        page: "danger",
        shortcut: "mod+shift+x",
        tone: "crimson",
      },
    ],
  },
]

export const DANGER_ITEMS: readonly CommandRowItem[] = [
  {
    value: "flush-edge-cache",
    label: "Flush Production Edge Cache",
    subtitle: "Invalidate all 38 POPs · Requires human confirmation",
    keywords: ["flush", "purge", "cache", "edge", "production", "danger", "clear"],
    icon: "trash",
    badge: "GUARDED",
    tone: "crimson",
    confirmMessage: CONFIRM_FLUSH_MESSAGE,
  },
  {
    value: "rollback-release",
    label: "Rollback to Baseline v4.18.2",
    subtitle: "Restore default iad1 cluster & Balanced Mesh",
    keywords: ["rollback", "revert", "restore", "baseline", "reset"],
    icon: "rotate",
    badge: "SAFE",
    tone: "amber",
  },
]

export type FuzzyHighlightResult = {
  readonly segments: readonly MatchSegment[]
  readonly score: number
  readonly matched: boolean
}

export function computeFuzzyHighlight(
  text: string,
  query: string
): FuzzyHighlightResult {
  const trimmed = query.trim()
  if (!trimmed) {
    return {
      segments: [{ text, match: false }],
      score: 0,
      matched: false,
    }
  }
  const ranges = matchRanges(text, trimmed, "fuzzy")
  const score = fuzzyScore(text, trimmed)
  if (ranges.length === 0) {
    return {
      segments: [{ text, match: false }],
      score,
      matched: false,
    }
  }
  return {
    segments: matchSegments(text, ranges),
    score,
    matched: true,
  }
}

export function computeItemScore(
  label: string,
  keywords: readonly string[],
  query: string
): number {
  const trimmed = query.trim()
  if (!trimmed) return 0
  let best = fuzzyScore(label, trimmed)
  for (const kw of keywords) {
    const kwScore = fuzzyScore(kw, trimmed) * 0.85
    if (kwScore > best) best = kwScore
  }
  return best
}

export function nextTheme(current: StudioThemeId): StudioThemeId {
  if (current === "obsidian") return "carbon"
  if (current === "carbon") return "noir"
  return "obsidian"
}

export function formatReleaseVersion(deployCount: number): string {
  return `v4.18.${2 + deployCount}`
}

export function getPerformanceOption(id: PerformanceModeId): PerformanceOption {
  return (
    PERFORMANCE_MODES.find((option) => option.id === id) ?? PERFORMANCE_MODES[0]
  )
}

export function getRegionOption(id: ClusterRegionId): RegionOption {
  return CLUSTER_REGIONS.find((region) => region.id === id) ?? CLUSTER_REGIONS[0]
}
