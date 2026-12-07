import type { AgentStep } from "@ui-sdk/react/agent"

export type ChamberDir = "ltr" | "rtl"

export type ChamberTabId = "overview" | "typography" | "motion"

export type DensityId = "compact" | "balanced" | "editorial"

export type TabSpec = {
  readonly value: ChamberTabId
  readonly label: string
  readonly code: string
  readonly headline: string
  readonly rtlHeadline: string
  readonly summary: string
  readonly axisNote: string
  readonly tokens: readonly {
    readonly key: string
    readonly ltr: string
    readonly rtl: string
  }[]
}

export type DensitySpec = {
  readonly value: DensityId
  readonly label: string
  readonly columns: string
  readonly gutter: string
  readonly rhythm: string
}

export type ParityTargetState = {
  readonly tab: ChamberTabId
  readonly exposure: number
  readonly density: DensityId
  readonly autoMirror: boolean
}

export type ParityRunReport = {
  readonly dir: ChamberDir
  readonly status: "idle" | "running" | "pass" | "fail"
  readonly elapsedMs: number | null
  readonly stepsCompleted: number
  readonly totalSteps: number
  readonly verifiedDom: boolean
  readonly summary: string
  readonly scriptFingerprint: string
}

export type KeyPressTrace = {
  readonly key: "ArrowLeft" | "ArrowRight"
  readonly dir: ChamberDir
  readonly control: string
  readonly semantic: "Next (+)" | "Prev (−)"
  readonly detail: string
}

export const BASELINE_STATE: ParityTargetState = {
  tab: "overview",
  exposure: 35,
  density: "compact",
  autoMirror: false,
}

export const PARITY_EXPECTED_STATE: ParityTargetState = {
  tab: "typography",
  exposure: 75,
  density: "editorial",
  autoMirror: true,
}

export const PARITY_AGENT_STEPS: readonly AgentStep[] = [
  { ref: "Chamber View", action: "setValue", args: ["Typography"] },
  { ref: "Spatial Exposure", action: "setValue", args: [75] },
  { ref: "Layout Rhythm", action: "setValue", args: ["Editorial"] },
  { ref: "Auto-Mirror Layout", action: "setChecked", args: [true] },
]

export const PARITY_SCRIPT_JSON = JSON.stringify(PARITY_AGENT_STEPS, null, 2)

export const PARITY_SCRIPT_FINGERPRINT = "4-STEPS · 256B · BYTE-IDENTICAL"

export const CHAMBER_TABS: readonly TabSpec[] = [
  {
    value: "overview",
    label: "Overview",
    code: "01",
    headline: "Logical Flow Reflection",
    rtlHeadline: "انعكاس التدفق المنطقي",
    summary:
      "Every control reads computed direction from native <section dir> with zero React Context DirectionProviders.",
    axisNote: "Inline start anchors tabs, track fill, switch travel, and popover edges.",
    tokens: [
      { key: "Provider Depth", ltr: "0 Contexts", rtl: "0 Contexts" },
      { key: "Reading Axis", ltr: "Left → Right", rtl: "Right → Left" },
      { key: "Inline Start", ltr: "West Edge", rtl: "East Edge" },
    ],
  },
  {
    value: "typography",
    label: "Typography",
    code: "02",
    headline: "Optical Symmetry Specimen",
    rtlHeadline: "نموذج التناظر البصري",
    summary:
      "Logical border-inline-start accents and start-aligned editorial copy mirror cleanly without a single conditional class.",
    axisNote: "Text alignment, rule bars, and numeric callouts obey CSS logical properties.",
    tokens: [
      { key: "Text Align", ltr: "start (Left)", rtl: "start (Right)" },
      { key: "Rule Accent", ltr: "border-inline-start", rtl: "border-inline-start" },
      { key: "Script Parity", ltr: "Latin / Logical", rtl: "Arabic / Logical" },
    ],
  },
  {
    value: "motion",
    label: "Motion",
    code: "03",
    headline: "Mirrored Kinetic Vectors",
    rtlHeadline: "متجهات الحركة المعكوسة",
    summary:
      "Horizontal arrows, slider step increments, switch thumb translation, and popover start-edge alignment invert on the spot.",
    axisNote: "ArrowRight advances in LTR and retreats in RTL; ArrowLeft does the inverse.",
    tokens: [
      { key: "ArrowRight", ltr: "Next (+step)", rtl: "Prev (−step)" },
      { key: "ArrowLeft", ltr: "Prev (−step)", rtl: "Next (+step)" },
      { key: "Popover Align", ltr: "start → Left", rtl: "start → Right" },
    ],
  },
]

export const DENSITY_SPECS: readonly DensitySpec[] = [
  {
    value: "compact",
    label: "Compact",
    columns: "12-col tight",
    gutter: "6px",
    rhythm: "Instrument",
  },
  {
    value: "balanced",
    label: "Balanced",
    columns: "8-col swiss",
    gutter: "12px",
    rhythm: "Studio",
  },
  {
    value: "editorial",
    label: "Editorial",
    columns: "4-col folio",
    gutter: "20px",
    rhythm: "Gallery",
  },
]

export const EXPOSURE_TICKS = [0, 25, 50, 75, 100] as const

export const CHOREOGRAPHY_TIMELINE = [
  { id: "ltr-act", label: "01 · Run agent.act() in LTR", atMs: 350 },
  { id: "ltr-popover", label: "02 · Open Inspector (Left Start Edge)", atMs: 1850 },
  { id: "mirror-sweep", label: "03 · Optical Sweep → dir=\"rtl\"", atMs: 3150 },
  { id: "rtl-reset", label: "04 · Reset Baseline in RTL", atMs: 4250 },
  { id: "rtl-act", label: "05 · Run Identical agent.act() in RTL", atMs: 5050 },
  { id: "rtl-popover", label: "06 · Open Inspector (Right Start Edge)", atMs: 6450 },
  { id: "parity-badge", label: "07 · 100% Parity Verified · 0 Providers", atMs: 7600 },
] as const

export function getTabSpec(id: ChamberTabId): TabSpec {
  return CHAMBER_TABS.find((item) => item.value === id) ?? CHAMBER_TABS[0]
}

export function getDensitySpec(id: DensityId): DensitySpec {
  return DENSITY_SPECS.find((item) => item.value === id) ?? DENSITY_SPECS[0]
}

export function createIdleReport(dir: ChamberDir): ParityRunReport {
  return {
    dir,
    status: "idle",
    elapsedMs: null,
    stepsCompleted: 0,
    totalSteps: PARITY_AGENT_STEPS.length,
    verifiedDom: false,
    summary: `Waiting for ${dir.toUpperCase()} run`,
    scriptFingerprint: PARITY_SCRIPT_FINGERPRINT,
  }
}
