import type { TreeReorderRow } from "@ui-sdk/core"
import type { WaterfallData, WaterfallDataItem } from "@ui-sdk/react/waterfall"

export type TraceRunId = "browser-use" | "ui-sdk"
export type HeatLevel = "optimal" | "normal" | "warm" | "critical"

export type SpanMetadata = {
  id: string
  category: "session" | "browser" | "vision" | "retry" | "bridge" | "llm" | "verify"
  heat: HeatLevel
  tokens: number
  toolCalls: number
  status: "ok" | "retry" | "bottleneck" | "optimal"
  summary: string
  payload: string
}

export type TraceMark = {
  time: number
  label: string
  heat: HeatLevel
}

export type TraceRun = {
  id: TraceRunId
  name: string
  shortName: string
  tagline: string
  totalMs: number
  toolCalls: number
  tokens: number
  costUsd: number
  retries: number
  visionTokens: number
  slowestSpanId: string
  defaultExpanded: string[]
  marks: TraceMark[]
  items: WaterfallData
  metaById: Record<string, SpanMetadata>
}

export const SHARED_COMPARE_MAX_MS = 56000

const BROWSER_USE_ITEMS: WaterfallData = [
  {
    value: "bu-root",
    label: "Browser-Use Session (17 calls)",
    start: 0,
    duration: 56000,
    children: [
      {
        value: "bu-nav",
        label: "1. Navigate & Viewport Capture",
        start: 0,
        duration: 4200,
        children: [
          {
            value: "bu-nav-goto",
            label: "page.goto(/observatory)",
            start: 0,
            duration: 1850,
          },
          {
            value: "bu-nav-shot1",
            label: "screenshot.capture 1440x900",
            start: 1850,
            duration: 900,
          },
          {
            value: "bu-nav-vlm1",
            label: "vlm.tokenize_image (+16.2k tok)",
            start: 2750,
            duration: 1450,
          },
        ],
      },
      {
        value: "bu-locate",
        label: "2. Locate Controls & Coord Retry",
        start: 4200,
        duration: 12600,
        children: [
          {
            value: "bu-loc-ax",
            label: "cdp.getFullAXTree (1,840 nodes)",
            start: 4200,
            duration: 1700,
          },
          {
            value: "bu-loc-shot",
            label: "screenshot.annotate_boxes",
            start: 5900,
            duration: 1300,
          },
          {
            value: "bu-loc-miss",
            label: "mouse.click(412,188) [MISS]",
            start: 7200,
            duration: 3200,
          },
          {
            value: "bu-loc-retry",
            label: "vision.reground + click(428,194)",
            start: 10400,
            duration: 6400,
          },
        ],
      },
      {
        value: "bu-scroll",
        label: "3. Scroll Virtual List & OCR",
        start: 16800,
        duration: 17800,
        children: [
          {
            value: "bu-scr-wheel1",
            label: "mouse.wheel(+640px) + capture",
            start: 16800,
            duration: 5100,
          },
          {
            value: "bu-scr-ocr1",
            label: "vlm.vision_ocr (clipped labels)",
            start: 21900,
            duration: 5900,
          },
          {
            value: "bu-scr-wheel2",
            label: "mouse.wheel(+640px) + capture",
            start: 27800,
            duration: 3600,
          },
          {
            value: "bu-scr-click",
            label: "mouse.click(518,402) select span",
            start: 31400,
            duration: 3200,
          },
        ],
      },
      {
        value: "bu-reorder",
        label: "4. Drag Pipeline Tree (3 tries)",
        start: 34600,
        duration: 16600,
        children: [
          {
            value: "bu-dnd-1",
            label: "drag(210,512->210,390) [MISS]",
            start: 34600,
            duration: 5600,
          },
          {
            value: "bu-dnd-shot",
            label: "screenshot.verify_order (+19.8k)",
            start: 40200,
            duration: 4300,
          },
          {
            value: "bu-dnd-2",
            label: "drag(210,512->236,384) nest ok",
            start: 44500,
            duration: 6700,
          },
        ],
      },
      {
        value: "bu-verify",
        label: "5. Final Screenshot Assert",
        start: 51200,
        duration: 4800,
        children: [
          {
            value: "bu-ver-shot",
            label: "screenshot.final + vlm.verify",
            start: 51200,
            duration: 4800,
          },
        ],
      },
    ],
  },
]

const BROWSER_USE_META: Record<string, SpanMetadata> = {
  "bu-root": {
    id: "bu-root",
    category: "session",
    heat: "critical",
    tokens: 291000,
    toolCalls: 17,
    status: "bottleneck",
    summary: "17 sequential screenshot-reason-click turns with 2 coordinate misses and 238k vision tokens.",
    payload: "strategy: vision+cdp | screenshots: 9 | retries: 3",
  },
  "bu-nav": {
    id: "bu-nav",
    category: "browser",
    heat: "normal",
    tokens: 18400,
    toolCalls: 2,
    status: "ok",
    summary: "Initial navigation followed by full-viewport PNG capture and multimodal tokenization.",
    payload: "url: /observatory | viewport: 1440x900@2x",
  },
  "bu-nav-goto": {
    id: "bu-nav-goto",
    category: "browser",
    heat: "normal",
    tokens: 400,
    toolCalls: 1,
    status: "ok",
    summary: "Browser navigated and awaited networkidle hydration.",
    payload: "waitUntil: networkidle | domNodes: 1840",
  },
  "bu-nav-shot1": {
    id: "bu-nav-shot1",
    category: "vision",
    heat: "warm",
    tokens: 1800,
    toolCalls: 1,
    status: "ok",
    summary: "Encoded full-frame PNG and uploaded base64 payload to VLM.",
    payload: "bytes: 482KB | tiles: 12",
  },
  "bu-nav-vlm1": {
    id: "bu-nav-vlm1",
    category: "vision",
    heat: "warm",
    tokens: 16200,
    toolCalls: 0,
    status: "ok",
    summary: "Vision encoder processed 12 image patches to locate interactive regions.",
    payload: "visionTokens: 16200 | ttft: 1120ms",
  },
  "bu-locate": {
    id: "bu-locate",
    category: "retry",
    heat: "critical",
    tokens: 74200,
    toolCalls: 4,
    status: "retry",
    summary: "Bounding-box click drifted by 16px onto panel border; required re-grounding.",
    payload: "target: Trace Switcher | missDeltaPx: 16",
  },
  "bu-loc-ax": {
    id: "bu-loc-ax",
    category: "browser",
    heat: "warm",
    tokens: 18900,
    toolCalls: 1,
    status: "ok",
    summary: "Dumped 1,840 raw accessibility tree nodes with decorative wrappers.",
    payload: "axNodes: 1840 | jsonBytes: 94KB",
  },
  "bu-loc-shot": {
    id: "bu-loc-shot",
    category: "vision",
    heat: "warm",
    tokens: 14100,
    toolCalls: 1,
    status: "ok",
    summary: "Injected Set-of-Mark numeric overlays and captured annotated screenshot.",
    payload: "somOverlays: 64 | collisionCount: 4",
  },
  "bu-loc-miss": {
    id: "bu-loc-miss",
    category: "retry",
    heat: "critical",
    tokens: 16400,
    toolCalls: 1,
    status: "retry",
    summary: "Synthetic click at (412, 188) hit container padding; UI state unchanged.",
    payload: "click: [412, 188] | stateDelta: none",
  },
  "bu-loc-retry": {
    id: "bu-loc-retry",
    category: "retry",
    heat: "critical",
    tokens: 24800,
    toolCalls: 1,
    status: "bottleneck",
    summary: "Re-captured viewport, re-tokenized screenshot, and retried adjusted click.",
    payload: "click: [428, 194] | retryLatencyMs: 6400",
  },
  "bu-scroll": {
    id: "bu-scroll",
    category: "vision",
    heat: "critical",
    tokens: 112600,
    toolCalls: 6,
    status: "bottleneck",
    summary: "Scrolled virtualized 1,000-row stream blindly across 6 screenshot cycles.",
    payload: "scrollSteps: 4 | ocrPasses: 2 | tokens: 112600",
  },
  "bu-scr-wheel1": {
    id: "bu-scr-wheel1",
    category: "browser",
    heat: "warm",
    tokens: 26400,
    toolCalls: 2,
    status: "ok",
    summary: "Dispatched wheel event + full screenshot to inspect newly virtualized rows.",
    payload: "deltaY: +640 | visibleRows: 11",
  },
  "bu-scr-ocr1": {
    id: "bu-scr-ocr1",
    category: "vision",
    heat: "critical",
    tokens: 41200,
    toolCalls: 1,
    status: "bottleneck",
    summary: "Heavy vision-OCR pass over dense monospace telemetry rows.",
    payload: "visionTokens: 38400 | ambiguousRows: 3",
  },
  "bu-scr-wheel2": {
    id: "bu-scr-wheel2",
    category: "browser",
    heat: "warm",
    tokens: 24800,
    toolCalls: 2,
    status: "ok",
    summary: "Second wheel scroll + screenshot to reach bottleneck span.",
    payload: "deltaY: +640 | scrollTop: 1280px",
  },
  "bu-scr-click": {
    id: "bu-scr-click",
    category: "browser",
    heat: "warm",
    tokens: 20200,
    toolCalls: 1,
    status: "ok",
    summary: "Clicked estimated row coordinates inside scroller.",
    payload: "click: [518, 402] | verifiedAfterScreenshot: true",
  },
  "bu-reorder": {
    id: "bu-reorder",
    category: "retry",
    heat: "critical",
    tokens: 69400,
    toolCalls: 4,
    status: "bottleneck",
    summary: "Pointer drag missed horizontal indent threshold on first attempt, triggering retry.",
    payload: "dragAttempts: 2 | horizontalIndentErrorPx: 26",
  },
  "bu-dnd-1": {
    id: "bu-dnd-1",
    category: "retry",
    heat: "critical",
    tokens: 22100,
    toolCalls: 1,
    status: "retry",
    summary: "Dragged step vertically without horizontal indent offset; stayed at depth 0.",
    payload: "from: [210, 512] | to: [210, 390] | resultDepth: 0",
  },
  "bu-dnd-shot": {
    id: "bu-dnd-shot",
    category: "vision",
    heat: "warm",
    tokens: 19800,
    toolCalls: 1,
    status: "ok",
    summary: "Captured verification screenshot to detect failed nesting depth.",
    payload: "visionTokens: 17900 | detectedMismatch: true",
  },
  "bu-dnd-2": {
    id: "bu-dnd-2",
    category: "retry",
    heat: "critical",
    tokens: 27500,
    toolCalls: 2,
    status: "bottleneck",
    summary: "Re-dragged with +26px horizontal offset to nest step under parallel stage.",
    payload: "from: [210, 512] | to: [236, 384] | resultDepth: 1",
  },
  "bu-verify": {
    id: "bu-verify",
    category: "verify",
    heat: "warm",
    tokens: 16400,
    toolCalls: 1,
    status: "ok",
    summary: "Final full-page screenshot confirmation before answering user.",
    payload: "visionTokens: 15100 | confidence: 0.91",
  },
  "bu-ver-shot": {
    id: "bu-ver-shot",
    category: "verify",
    heat: "warm",
    tokens: 16400,
    toolCalls: 1,
    status: "ok",
    summary: "Final multimodal verification pass.",
    payload: "bytes: 496KB | status: complete",
  },
}

const UI_SDK_ITEMS: WaterfallData = [
  {
    value: "sdk-root",
    label: "ui-sdk Agent Bridge (2 calls)",
    start: 0,
    duration: 13000,
    children: [
      {
        value: "sdk-snap",
        label: "1. agent.snapshot() + Plan",
        start: 0,
        duration: 5400,
        children: [
          {
            value: "sdk-snap-read",
            label: "bridge.snapshot() [0 vision px]",
            start: 0,
            duration: 12,
          },
          {
            value: "sdk-snap-plan",
            label: "llm.plan_batch (single turn)",
            start: 12,
            duration: 5388,
          },
        ],
      },
      {
        value: "sdk-act",
        label: "2. agent.act({ steps }) Batch",
        start: 5400,
        duration: 7600,
        children: [
          {
            value: "sdk-act-step1",
            label: "step[0]: Trace Run.setValue",
            start: 5400,
            duration: 18,
          },
          {
            value: "sdk-act-step2",
            label: "step[1]: Stream.jumpToSlowest",
            start: 5418,
            duration: 18,
          },
          {
            value: "sdk-act-step3",
            label: "step[2]: Pipeline.moveRow",
            start: 5436,
            duration: 26,
          },
          {
            value: "sdk-act-verify",
            label: "bridge.values + llm.summary",
            start: 5462,
            duration: 7538,
          },
        ],
      },
    ],
  },
]

const UI_SDK_META: Record<string, SpanMetadata> = {
  "sdk-root": {
    id: "sdk-root",
    category: "bridge",
    heat: "optimal",
    tokens: 21800,
    toolCalls: 2,
    status: "optimal",
    summary: "Completed identical workflow in 2 tool calls, 0 screenshots, 0 retries, and 92.5% fewer tokens.",
    payload: "strategy: ui-sdk bridge | calls: 2 | retries: 0",
  },
  "sdk-snap": {
    id: "sdk-snap",
    category: "bridge",
    heat: "optimal",
    tokens: 10600,
    toolCalls: 1,
    status: "optimal",
    summary: "Structured semantic graph snapshot plus single-shot multi-step plan.",
    payload: "components: 16 | payloadBytes: 2.8KB",
  },
  "sdk-snap-read": {
    id: "sdk-snap-read",
    category: "bridge",
    heat: "optimal",
    tokens: 800,
    toolCalls: 1,
    status: "optimal",
    summary: "Synchronous in-memory read of every named ui-sdk primitive, state, and allowed action.",
    payload: "durationMs: 12 | visionTokens: 0",
  },
  "sdk-snap-plan": {
    id: "sdk-snap-plan",
    category: "llm",
    heat: "normal",
    tokens: 9800,
    toolCalls: 0,
    status: "ok",
    summary: "Model authored the entire 3-step deterministic batch in one pass.",
    payload: "plannedSteps: 3 | retries: 0",
  },
  "sdk-act": {
    id: "sdk-act",
    category: "bridge",
    heat: "optimal",
    tokens: 11200,
    toolCalls: 1,
    status: "optimal",
    summary: "Executed all 3 semantic mutations directly via primitive APIs in 62ms total DOM time.",
    payload: "bridgeExecutionMs: 62 | source: agent",
  },
  "sdk-act-step1": {
    id: "sdk-act-step1",
    category: "bridge",
    heat: "optimal",
    tokens: 200,
    toolCalls: 0,
    status: "optimal",
    summary: "Invoked SegmentedControl setValue directly without coordinate clicking.",
    payload: 'ref: "Trace Run" | action: setValue | ms: 18',
  },
  "sdk-act-step2": {
    id: "sdk-act-step2",
    category: "bridge",
    heat: "optimal",
    tokens: 200,
    toolCalls: 0,
    status: "optimal",
    summary: "Jumped directly into virtualized 1,000-span list via custom primitive action.",
    payload: 'ref: "Live Telemetry Stream" | action: jumpToSlowest | ms: 18',
  },
  "sdk-act-step3": {
    id: "sdk-act-step3",
    category: "bridge",
    heat: "optimal",
    tokens: 300,
    toolCalls: 0,
    status: "optimal",
    summary: "Atomically nested pipeline node via createTreeReorder.move with exact depth.",
    payload: 'ref: "Execution Pipeline Tree" | action: moveRow | ms: 26',
  },
  "sdk-act-verify": {
    id: "sdk-act-verify",
    category: "llm",
    heat: "normal",
    tokens: 10500,
    toolCalls: 0,
    status: "ok",
    summary: "Bridge returned authoritative post-action values; zero verification screenshots needed.",
    payload: "returnedValues: verified | screenshots: 0",
  },
}

export const TRACE_RUNS: Record<TraceRunId, TraceRun> = {
  "browser-use": {
    id: "browser-use",
    name: "Browser-Use Run",
    shortName: "Browser-Use",
    tagline: "17 tool calls · 56,000ms · 291k tokens · 9 screenshots",
    totalMs: 56000,
    toolCalls: 17,
    tokens: 291000,
    costUsd: 0.94,
    retries: 3,
    visionTokens: 238400,
    slowestSpanId: "bu-dnd-2",
    defaultExpanded: ["bu-root", "bu-locate", "bu-scroll", "bu-reorder"],
    marks: [
      { time: 7200, label: "Coord Miss", heat: "critical" },
      { time: 21900, label: "Vision OCR", heat: "warm" },
      { time: 34600, label: "DnD Miss", heat: "critical" },
      { time: 56000, label: "56.0s End", heat: "critical" },
    ],
    items: BROWSER_USE_ITEMS,
    metaById: BROWSER_USE_META,
  },
  "ui-sdk": {
    id: "ui-sdk",
    name: "ui-sdk Bridge Run",
    shortName: "ui-sdk Bridge",
    tagline: "2 tool calls · 13,000ms · 21.8k tokens · 0 screenshots",
    totalMs: 13000,
    toolCalls: 2,
    tokens: 21800,
    costUsd: 0.06,
    retries: 0,
    visionTokens: 0,
    slowestSpanId: "sdk-act-verify",
    defaultExpanded: ["sdk-root", "sdk-snap", "sdk-act"],
    marks: [
      { time: 12, label: "Snapshot 12ms", heat: "optimal" },
      { time: 5462, label: "3 Steps Done", heat: "optimal" },
      { time: 13000, label: "13.0s (4.3x)", heat: "optimal" },
    ],
    items: UI_SDK_ITEMS,
    metaById: UI_SDK_META,
  },
}

export function findSpanById(
  items: readonly WaterfallDataItem[],
  id: string
): WaterfallDataItem | undefined {
  for (const item of items) {
    if (item.value === id) return item
    if (item.children) {
      const found = findSpanById(item.children, id)
      if (found) return found
    }
  }
  return undefined
}

export type PipelineNodeMeta = {
  key: string
  label: string
  kind: "group" | "step"
  mode: "serial" | "parallel" | "bridge" | "guard"
  avgMs: number
  tokens: number
  locked?: boolean
  detail: string
}

export const PIPELINE_NODE_META: Record<string, PipelineNodeMeta> = {
  "stage-acquire": {
    key: "stage-acquire",
    label: "Stage 1: Context Acquire",
    kind: "group",
    mode: "serial",
    avgMs: 12,
    tokens: 800,
    locked: true,
    detail: "Entry boundary — anchored root stage (locked from pickup).",
  },
  "dom-snapshot": {
    key: "dom-snapshot",
    label: "bridge.snapshot()",
    kind: "step",
    mode: "bridge",
    avgMs: 8,
    tokens: 520,
    detail: "Reads mounted ui-sdk primitive state, labels, and action schemas.",
  },
  "schema-extract": {
    key: "schema-extract",
    label: "schema.extractRefs()",
    kind: "step",
    mode: "bridge",
    avgMs: 4,
    tokens: 280,
    detail: "Resolves stable component refs and available item choices.",
  },
  "stage-parallel": {
    key: "stage-parallel",
    label: "Stage 2: Parallel Analyzers",
    kind: "group",
    mode: "parallel",
    avgMs: 34,
    tokens: 1420,
    detail: "Parallel fan-out container — nest steps here to run concurrently.",
  },
  "trace-diff": {
    key: "trace-diff",
    label: "trace.diffLatency()",
    kind: "step",
    mode: "parallel",
    avgMs: 19,
    tokens: 610,
    detail: "Computes critical-path deltas across Browser-Use vs ui-sdk spans.",
  },
  "bottleneck-rank": {
    key: "bottleneck-rank",
    label: "profiler.rankHotspots()",
    kind: "step",
    mode: "parallel",
    avgMs: 15,
    tokens: 490,
    detail: "Scores spans by wall-clock share, retry count, and token cost.",
  },
  "policy-guard": {
    key: "policy-guard",
    label: "guard.checkPermissions()",
    kind: "step",
    mode: "guard",
    avgMs: 6,
    tokens: 320,
    detail: "Verifies data-agent-confirm and data-agent-secret boundaries.",
  },
  "stage-dispatch": {
    key: "stage-dispatch",
    label: "Stage 3: Batched Act",
    kind: "group",
    mode: "serial",
    avgMs: 62,
    tokens: 700,
    detail: "Deterministic multi-step agent.act() execution commit stage.",
  },
  "batch-dispatch": {
    key: "batch-dispatch",
    label: "agent.act(steps[])",
    kind: "step",
    mode: "bridge",
    avgMs: 44,
    tokens: 460,
    detail: "Dispatches semantic mutations with details.source = agent.",
  },
  "verify-state": {
    key: "verify-state",
    label: "assert.stateValues()",
    kind: "step",
    mode: "guard",
    avgMs: 18,
    tokens: 240,
    detail: "Confirms post-act state values without screenshot round-trips.",
  },
}

export const INITIAL_PIPELINE_ROWS: TreeReorderRow[] = [
  { key: "stage-acquire", depth: 0 },
  { key: "dom-snapshot", depth: 1 },
  { key: "schema-extract", depth: 1 },
  { key: "stage-parallel", depth: 0 },
  { key: "trace-diff", depth: 1 },
  { key: "bottleneck-rank", depth: 1 },
  { key: "stage-dispatch", depth: 0 },
  { key: "policy-guard", depth: 1 },
  { key: "batch-dispatch", depth: 1 },
  { key: "verify-state", depth: 1 },
]

export const INITIAL_PIPELINE_EXPANDED = [
  "stage-acquire",
  "stage-parallel",
  "stage-dispatch",
]

export const PIPELINE_GROUPS = [
  "stage-acquire",
  "stage-parallel",
  "stage-dispatch",
]

export const PIPELINE_LOCKED = ["stage-acquire"]

export const PIPELINE_LABELS: Record<string, string> = Object.fromEntries(
  Object.values(PIPELINE_NODE_META).map((node) => [node.key, node.label])
)

export type TelemetrySpan = {
  id: string
  index: number
  timestampMs: number
  service: string
  operation: string
  durationMs: number
  tokens: number
  heat: HeatLevel
  source: "ui-sdk" | "browser-use"
  statusCode: "200 OK" | "429 RETRY" | "504 TIMEOUT" | "BRIDGE OK"
}

const SERVICES = [
  "agent-bridge",
  "vlm-vision",
  "cdp-driver",
  "waterfall-core",
  "tree-reorder",
  "policy-gate",
] as const

const OPS_BY_SERVICE: Record<(typeof SERVICES)[number], readonly string[]> = {
  "agent-bridge": [
    "snapshot.serialize",
    "act.dispatch_step",
    "query.match_ref",
    "observe.emit_change",
  ],
  "vlm-vision": [
    "screenshot.encode_png",
    "vision.tokenize_tiles",
    "ocr.extract_viewport",
    "vlm.reground_bbox",
  ],
  "cdp-driver": [
    "mouse.click_coords",
    "mouse.wheel_scroll",
    "axtree.dump_full",
    "drag.pointer_drop",
  ],
  "waterfall-core": [
    "axis.compute_ticks",
    "row.clamp_range",
    "treegrid.roving_move",
    "controller.reveal",
  ],
  "tree-reorder": [
    "subtree.measure_end",
    "draft.place_depth",
    "collection.visible_rows",
    "announce.drop_level",
  ],
  "policy-gate": [
    "confirm.check_attr",
    "secret.redact_value",
    "cancel.guard_source",
    "hidden.filter_region",
  ],
}

export const TELEMETRY_STREAM_COUNT = 1000

export function generateTelemetrySpans(
  count = TELEMETRY_STREAM_COUNT
): TelemetrySpan[] {
  const spans: TelemetrySpan[] = []
  let clock = 0

  for (let i = 0; i < count; i++) {
    const isPeakBottleneck = i === 742
    const seed = (i * 2654435761) >>> 0
    const service = isPeakBottleneck
      ? "vlm-vision"
      : SERVICES[seed % SERVICES.length]
    const ops = OPS_BY_SERVICE[service]
    const operation = isPeakBottleneck
      ? "vlm.reground_bbox [CRITICAL SPIKE]"
      : ops[(seed >>> 4) % ops.length]

    const isBridge =
      !isPeakBottleneck &&
      (service === "agent-bridge" ||
        service === "waterfall-core" ||
        service === "tree-reorder" ||
        service === "policy-gate")

    let durationMs: number
    let tokens: number
    let heat: HeatLevel
    let statusCode: TelemetrySpan["statusCode"]

    if (isPeakBottleneck) {
      durationMs = 6840
      tokens = 38400
      heat = "critical"
      statusCode = "504 TIMEOUT"
    } else if (isBridge) {
      durationMs = 3 + ((seed >>> 8) % 24)
      tokens = 80 + ((seed >>> 12) % 340)
      heat = durationMs <= 14 ? "optimal" : "normal"
      statusCode = "BRIDGE OK"
    } else {
      const bucket = (seed >>> 10) % 20
      if (bucket === 0) {
        durationMs = 2400 + ((seed >>> 14) % 3200)
        tokens = 14000 + ((seed >>> 16) % 18000)
        heat = "critical"
        statusCode = "429 RETRY"
      } else if (bucket <= 5) {
        durationMs = 680 + ((seed >>> 14) % 1400)
        tokens = 4200 + ((seed >>> 16) % 9800)
        heat = "warm"
        statusCode = "200 OK"
      } else {
        durationMs = 95 + ((seed >>> 14) % 420)
        tokens = 600 + ((seed >>> 16) % 2400)
        heat = "normal"
        statusCode = "200 OK"
      }
    }

    clock += 18 + ((seed >>> 20) % 55)

    spans.push({
      id: `span-${String(i + 1).padStart(4, "0")}`,
      index: i,
      timestampMs: clock,
      service,
      operation,
      durationMs,
      tokens,
      heat,
      source: isBridge ? "ui-sdk" : "browser-use",
      statusCode,
    })
  }

  return spans
}

export const TELEMETRY_SPANS = generateTelemetrySpans(TELEMETRY_STREAM_COUNT)

export const SLOWEST_TELEMETRY_SPAN = TELEMETRY_SPANS.reduce((max, span) =>
  span.durationMs > max.durationMs ? span : max
)
