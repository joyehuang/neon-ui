import type { AgentStep } from "@ui-sdk/react/agent"
import type { Token, TokenInputValue } from "@ui-sdk/react/token-input"

export type ModelId =
  | "claude-sonnet-4"
  | "gemini-2.5-pro"
  | "gpt-5-turbo"
  | "o3-mini-fast"

export type ExecutionMode = "standard" | "turbo" | "autonomous"

export type RoutingNodeId =
  | "edge-cache"
  | "gpu-mesh"
  | "waf-shield"
  | "canary-gate"
  | "zero-trust"
  | "auto-scale"

export type RoutingNode = {
  id: RoutingNodeId
  label: string
  region: string
  row: string
  col: string
  latency: string
}

export type ModelOption = {
  value: ModelId
  label: string
  detail: string
}

export type ModeOption = {
  value: ExecutionMode
  label: string
}

export type ControlTriggerItem = {
  value: string
  label: string
  kind: string
  keywords: string[]
}

export type MissionTriggerItem = {
  value: string
  label: string
  summary: string
  keywords: string[]
}

export type PresetTriggerItem = {
  value: string
  label: string
  summary: string
  keywords: string[]
}

export type TargetPanelState = {
  model: ModelId
  mode: ExecutionMode
  budget: number
  zeroTrust: boolean
  nodes: RoutingNodeId[]
  secret: string
}

export type BrowserUseCursorTarget =
  | "idle"
  | "viewport"
  | "model"
  | "model-menu"
  | "mode"
  | "budget"
  | "switch"
  | "matrix"
  | "secret"
  | "verify"

export type BrowserUseSimStep = {
  id: number
  tool: string
  detail: string
  target: BrowserUseCursorTarget
  toolCalls: number
  tokensK: number
  simElapsedSec: number
  warning?: string
  applyPreview?: (prev: TargetPanelState, target: TargetPanelState) => TargetPanelState
}

export type CompiledMission = {
  id: string
  title: string
  promptLabel: string
  steps: AgentStep[]
  targetState: TargetPanelState
  estimatedUiSdkTokensK: number
  includesSecret: boolean
}

export type TelemetryEntry = {
  id: string
  lane: "ui-sdk" | "browser-use" | "history" | "secret"
  timestamp: string
  badge: string
  message: string
}

export const MODEL_OPTIONS: ModelOption[] = [
  { value: "claude-sonnet-4", label: "Claude Sonnet 4", detail: "Balanced reasoning" },
  { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro", detail: "1M context + speed" },
  { value: "gpt-5-turbo", label: "GPT-5 Turbo", detail: "High throughput" },
  { value: "o3-mini-fast", label: "o3-mini Fast", detail: "Ultra-low latency" },
]

export const EXECUTION_MODES: ModeOption[] = [
  { value: "standard", label: "Standard" },
  { value: "turbo", label: "Turbo" },
  { value: "autonomous", label: "Autonomous" },
]

export const ROUTING_ROWS = [
  { id: "r1", label: "Compute Plane" },
  { id: "r2", label: "Guardrail Plane" },
] as const

export const ROUTING_COLS = [
  { id: "c1", label: "Edge" },
  { id: "c2", label: "Core" },
  { id: "c3", label: "Mesh" },
] as const

export const ROUTING_NODES: RoutingNode[] = [
  { id: "edge-cache", label: "Edge Cache", region: "SFO-01", row: "r1", col: "c1", latency: "4ms" },
  { id: "gpu-mesh", label: "GPU Mesh", region: "H200-X8", row: "r1", col: "c2", latency: "9ms" },
  { id: "auto-scale", label: "Auto-Scale", region: "MULTI", row: "r1", col: "c3", latency: "6ms" },
  { id: "waf-shield", label: "WAF Shield", region: "L7-SEC", row: "r2", col: "c1", latency: "2ms" },
  { id: "zero-trust", label: "Zero-Trust", region: "MTLS", row: "r2", col: "c2", latency: "3ms" },
  { id: "canary-gate", label: "Canary Gate", region: "5%-ROLL", row: "r2", col: "c3", latency: "5ms" },
]

export const DEFAULT_TARGET_STATE: TargetPanelState = {
  model: "claude-sonnet-4",
  mode: "standard",
  budget: 40,
  zeroTrust: false,
  nodes: ["edge-cache"],
  secret: "",
}

export const CONTROL_TRIGGERS: ControlTriggerItem[] = [
  { value: "Model Engine", label: "Model Engine", kind: "select", keywords: ["model", "llm", "engine"] },
  { value: "Execution Mode", label: "Execution Mode", kind: "segmented", keywords: ["mode", "turbo", "autonomous"] },
  { value: "Reasoning Budget", label: "Reasoning Budget", kind: "slider", keywords: ["budget", "tokens", "slider"] },
  { value: "Zero-Trust Sandbox", label: "Zero-Trust Sandbox", kind: "switch", keywords: ["sandbox", "security", "switch"] },
  { value: "Edge Routing Matrix", label: "Edge Routing Matrix", kind: "grid", keywords: ["matrix", "nodes", "gpu", "routing"] },
  { value: "Deploy API Secret", label: "Deploy API Secret", kind: "secret", keywords: ["password", "token", "vault", "secret"] },
]

export const MISSION_TRIGGERS: MissionTriggerItem[] = [
  {
    value: "deploy-turbo",
    label: "deploy-turbo",
    summary: "Gemini 2.5 Pro + Turbo + Budget 90 + GPU Mesh & Zero-Trust",
    keywords: ["fast", "edge", "gemini", "turbo"],
  },
  {
    value: "lockdown-audit",
    label: "lockdown-audit",
    summary: "Claude Sonnet 4 + Standard + Budget 65 + WAF, Zero-Trust & Canary",
    keywords: ["security", "compliance", "audit", "waf"],
  },
  {
    value: "autonomous-burst",
    label: "autonomous-burst",
    summary: "GPT-5 Turbo + Autonomous + Budget 100 + Full Compute Mesh",
    keywords: ["scale", "burst", "gpt", "max"],
  },
  {
    value: "rotate-secret",
    label: "rotate-secret",
    summary: "Rotate Deploy API Secret (proves data-agent-secret redaction)",
    keywords: ["vault", "password", "key", "redact"],
  },
]

export const PRESET_TRIGGERS: PresetTriggerItem[] = [
  {
    value: "low-latency",
    label: "low-latency",
    summary: "o3-mini Fast · Turbo · Budget 35 · Edge Cache + Auto-Scale",
    keywords: ["speed", "edge", "fast"],
  },
  {
    value: "max-reasoning",
    label: "max-reasoning",
    summary: "Gemini 2.5 Pro · Autonomous · Budget 95 · GPU Mesh + Auto-Scale",
    keywords: ["deep", "pro", "gpu"],
  },
  {
    value: "compliance-strict",
    label: "compliance-strict",
    summary: "Claude Sonnet 4 · Standard · Budget 60 · WAF Shield + Zero-Trust",
    keywords: ["soc2", "secure", "shield"],
  },
]

export const INITIAL_PROMPT_HISTORY: string[] = [
  "/lockdown-audit tighten @Zero-Trust Sandbox with #compliance-strict",
  "/deploy-turbo scale @Model Engine and @Edge Routing Matrix",
]

export function serializePromptValue(value: TokenInputValue): string {
  return value
    .map((seg) => {
      if (typeof seg === "string") return seg
      const prefix = seg.type === "mission" ? "/" : seg.type === "preset" ? "#" : "@"
      return `${prefix}${seg.label}`
    })
    .join("")
    .trim()
}

export function parsePromptTextToTokens(text: string): TokenInputValue {
  const result: TokenInputValue = []
  let cursor = 0

  const matchers: { token: Token; pattern: string }[] = [
    ...MISSION_TRIGGERS.map((m) => ({
      pattern: `/${m.label}`,
      token: { type: "mission", value: m.value, label: m.label },
    })),
    ...PRESET_TRIGGERS.map((p) => ({
      pattern: `#${p.label}`,
      token: { type: "preset", value: p.value, label: p.label },
    })),
    ...CONTROL_TRIGGERS.map((c) => ({
      pattern: `@${c.label}`,
      token: { type: "control", value: c.value, label: c.label },
    })),
  ].sort((a, b) => b.pattern.length - a.pattern.length)

  while (cursor < text.length) {
    let foundIndex = -1
    let foundMatcher: { token: Token; pattern: string } | null = null

    for (const matcher of matchers) {
      const idx = text.indexOf(matcher.pattern, cursor)
      if (idx !== -1 && (foundIndex === -1 || idx < foundIndex)) {
        foundIndex = idx
        foundMatcher = matcher
      }
    }

    if (foundIndex === -1 || !foundMatcher) {
      result.push(text.slice(cursor))
      break
    }

    if (foundIndex > cursor) {
      result.push(text.slice(cursor, foundIndex))
    }
    result.push({ ...foundMatcher.token })
    cursor = foundIndex + foundMatcher.pattern.length
  }

  return result.length ? result : [""]
}

export function compilePromptToMission(
  rawText: string,
  current: TargetPanelState
): CompiledMission {
  const lower = rawText.toLowerCase()
  const next: TargetPanelState = { ...current, nodes: [...current.nodes] }
  let title = "Custom Multi-Control Plan"
  let includesSecret = false

  if (lower.includes("rotate-secret") || lower.includes("deploy api secret") || lower.includes("secret")) {
    title = "Secret Vault Rotation + Lockdown"
    next.model = "claude-sonnet-4"
    next.mode = "standard"
    next.budget = 70
    next.zeroTrust = true
    next.nodes = ["waf-shield", "zero-trust"]
    next.secret = "sk-live-neon-9f8e-rotated"
    includesSecret = true
  } else if (lower.includes("autonomous-burst") || lower.includes("burst") || lower.includes("autonomous")) {
    title = "Autonomous Burst Scale"
    next.model = "gpt-5-turbo"
    next.mode = "autonomous"
    next.budget = 100
    next.zeroTrust = true
    next.nodes = ["edge-cache", "gpu-mesh", "auto-scale", "zero-trust"]
  } else if (lower.includes("lockdown-audit") || lower.includes("compliance-strict") || lower.includes("lockdown")) {
    title = "Zero-Trust Compliance Lockdown"
    next.model = "claude-sonnet-4"
    next.mode = "standard"
    next.budget = 65
    next.zeroTrust = true
    next.nodes = ["waf-shield", "zero-trust", "canary-gate"]
  } else if (lower.includes("low-latency")) {
    title = "Low-Latency Edge Profile"
    next.model = "o3-mini-fast"
    next.mode = "turbo"
    next.budget = 35
    next.zeroTrust = false
    next.nodes = ["edge-cache", "auto-scale"]
  } else if (lower.includes("max-reasoning")) {
    title = "Deep Reasoning Compute Profile"
    next.model = "gemini-2.5-pro"
    next.mode = "autonomous"
    next.budget = 95
    next.zeroTrust = true
    next.nodes = ["gpu-mesh", "auto-scale", "zero-trust"]
  } else {
    title = "Turbo Edge Deployment"
    next.model = "gemini-2.5-pro"
    next.mode = "turbo"
    next.budget = 90
    next.zeroTrust = true
    next.nodes = ["edge-cache", "gpu-mesh", "zero-trust"]
  }

  if (lower.includes("gemini")) next.model = "gemini-2.5-pro"
  if (lower.includes("gpt-5") || lower.includes("gpt")) next.model = "gpt-5-turbo"
  if (lower.includes("o3-mini")) next.model = "o3-mini-fast"
  if (lower.includes("claude")) next.model = "claude-sonnet-4"

  const numMatch = rawText.match(/\b([1-9][0-9]|100)\b/)
  if (numMatch) {
    const parsed = Math.round(Number(numMatch[1]) / 5) * 5
    next.budget = Math.max(5, Math.min(100, parsed))
  }

  const modelLabel =
    MODEL_OPTIONS.find((m) => m.value === next.model)?.label ?? next.model
  const modeLabel =
    EXECUTION_MODES.find((m) => m.value === next.mode)?.label ?? next.mode

  const steps: AgentStep[] = [
    { ref: "Model Engine", action: "setValue", args: [modelLabel] },
    { ref: "Execution Mode", action: "setValue", args: [modeLabel] },
    { ref: "Reasoning Budget", action: "setValue", args: [next.budget] },
    { ref: "Zero-Trust Sandbox", action: "setChecked", args: [next.zeroTrust] },
    { ref: "Edge Routing Matrix", action: "setValue", args: [next.nodes] },
  ]

  if (includesSecret) {
    steps.push({
      ref: "Deploy API Secret",
      action: "setValue",
      args: [next.secret],
    })
  }

  return {
    id: `mission-${Date.now()}`,
    title,
    promptLabel: rawText.trim() || "/deploy-turbo",
    steps,
    targetState: next,
    estimatedUiSdkTokensK: includesSecret ? 1.6 : 1.4,
    includesSecret,
  }
}

export function buildBrowserUseSteps(mission: CompiledMission): BrowserUseSimStep[] {
  const modelLabel =
    MODEL_OPTIONS.find((m) => m.value === mission.targetState.model)?.label ??
    mission.targetState.model
  const modeLabel =
    EXECUTION_MODES.find((m) => m.value === mission.targetState.mode)?.label ??
    mission.targetState.mode

  return [
    {
      id: 1,
      tool: "capture_screenshot()",
      detail: "Encode 1920x1080 PNG viewport for vision planner",
      target: "viewport",
      toolCalls: 1,
      tokensK: 18.4,
      simElapsedSec: 4.2,
    },
    {
      id: 2,
      tool: "dump_dom_a11y_tree()",
      detail: "Serialize 4,812 DOM & AXTree nodes into prompt context",
      target: "viewport",
      toolCalls: 2,
      tokensK: 42.8,
      simElapsedSec: 8.6,
    },
    {
      id: 3,
      tool: "mouse_click(x=412, y=148)",
      detail: "Click Model Engine trigger bounding box",
      target: "model",
      toolCalls: 3,
      tokensK: 61.5,
      simElapsedSec: 13.1,
    },
    {
      id: 4,
      tool: "capture_screenshot()",
      detail: "Verify portal dropdown mounted above fold",
      target: "model-menu",
      toolCalls: 5,
      tokensK: 89.2,
      simElapsedSec: 18.4,
    },
    {
      id: 5,
      tool: "scroll_and_click(x=412, y=224)",
      detail: `Locate and click "${modelLabel}" option`,
      target: "model-menu",
      toolCalls: 6,
      tokensK: 112.0,
      simElapsedSec: 23.8,
      applyPreview: (prev, target) => ({ ...prev, model: target.model }),
    },
    {
      id: 6,
      tool: "mouse_click(x=388, y=276)",
      detail: `Click "${modeLabel}" in Execution Mode segmented control`,
      target: "mode",
      toolCalls: 8,
      tokensK: 138.6,
      simElapsedSec: 29.0,
      applyPreview: (prev, target) => ({ ...prev, mode: target.mode }),
    },
    {
      id: 7,
      tool: "mouse_drag(x=120->364, y=342)",
      detail: `Drag Reasoning Budget slider toward ${mission.targetState.budget}%`,
      target: "budget",
      toolCalls: 10,
      tokensK: 171.3,
      simElapsedSec: 34.6,
      warning: "Overshot by 4px — re-capturing screenshot to retry drag",
      applyPreview: (prev, target) => ({
        ...prev,
        budget: Math.min(100, target.budget + 5),
      }),
    },
    {
      id: 8,
      tool: "mouse_drag_retry(x=364->348, y=342)",
      detail: `Correct slider thumb to ${mission.targetState.budget}%`,
      target: "budget",
      toolCalls: 11,
      tokensK: 196.8,
      simElapsedSec: 39.4,
      applyPreview: (prev, target) => ({ ...prev, budget: target.budget }),
    },
    {
      id: 9,
      tool: "mouse_click(x=462, y=406)",
      detail: `Toggle Zero-Trust Sandbox -> ${mission.targetState.zeroTrust ? "ON" : "OFF"}`,
      target: "switch",
      toolCalls: 12,
      tokensK: 219.4,
      simElapsedSec: 44.1,
      applyPreview: (prev, target) => ({ ...prev, zeroTrust: target.zeroTrust }),
    },
    {
      id: 10,
      tool: "click_matrix_cells(batch)",
      detail: `Hunt & click ${mission.targetState.nodes.length} Edge Routing Matrix tiles`,
      target: "matrix",
      toolCalls: 15,
      tokensK: 254.9,
      simElapsedSec: 49.5,
      applyPreview: (prev, target) => ({ ...prev, nodes: [...target.nodes] }),
    },
    {
      id: 11,
      tool: mission.includesSecret
        ? "type_secret_field(x=408, y=528)"
        : "capture_screenshot(confirm)",
      detail: mission.includesSecret
        ? "Warning: screenshot vision sees raw typing if toggled visible"
        : "Re-verify matrix active states via vision model",
      target: mission.includesSecret ? "secret" : "verify",
      toolCalls: 16,
      tokensK: 274.2,
      simElapsedSec: 53.2,
      warning: mission.includesSecret
        ? "Browser-Use screenshots risk leaking sensitive UI fields"
        : undefined,
      applyPreview: (prev, target) =>
        mission.includesSecret ? { ...prev, secret: target.secret } : prev,
    },
    {
      id: 12,
      tool: "verify_final_screenshot()",
      detail: "Final vision pass complete — 17 tool calls, 291.4k tokens",
      target: "verify",
      toolCalls: 17,
      tokensK: 291.4,
      simElapsedSec: 56.0,
    },
  ]
}
