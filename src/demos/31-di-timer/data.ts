export type TimerPhase = "idle" | "running" | "paused" | "urgent" | "completed"

export type DemoStage =
  | "idle"
  | "expand-dial"
  | "collapse-sprint"
  | "urgent-pulse"
  | "completed-chime"

export type TimerPreset = {
  readonly id: string
  readonly label: string
  readonly shortLabel: string
  readonly seconds: number
  readonly tag: string
}

export type DemoStepMeta = {
  readonly id: Exclude<DemoStage, "idle">
  readonly index: string
  readonly label: string
  readonly detail: string
}

export const MIN_TIMER_SECONDS = 5
export const MAX_TIMER_SECONDS = 1800
export const DEFAULT_TIMER_SECONDS = 1500
export const SCRUB_STEP_SECONDS = 5
export const BUMP_STEP_SECONDS = 60
export const URGENT_THRESHOLD_SECONDS = 5
export const SPRINT_SECONDS = 15

export const TIMER_PRESETS: readonly TimerPreset[] = [
  {
    id: "sprint-15s",
    label: "15s Sprint",
    shortLabel: "15s",
    seconds: 15,
    tag: "FAST TEST",
  },
  {
    id: "break-5m",
    label: "5m",
    shortLabel: "5m",
    seconds: 300,
    tag: "RESET",
  },
  {
    id: "focus-15m",
    label: "15m",
    shortLabel: "15m",
    seconds: 900,
    tag: "SPRINT",
  },
  {
    id: "pomodoro-25m",
    label: "25m",
    shortLabel: "25m",
    seconds: 1500,
    tag: "DEEP",
  },
] as const

export const DIAL_TICKS: readonly { readonly seconds: number; readonly label: string }[] = [
  { seconds: 5, label: "5s" },
  { seconds: 300, label: "5m" },
  { seconds: 600, label: "10m" },
  { seconds: 900, label: "15m" },
  { seconds: 1200, label: "20m" },
  { seconds: 1500, label: "25m" },
  { seconds: 1800, label: "30m" },
] as const

export const DEMO_STEPS: readonly DemoStepMeta[] = [
  {
    id: "expand-dial",
    index: "01",
    label: "Expand & Dial 15s",
    detail: "Opens dial and scrubs to 15s Sprint",
  },
  {
    id: "collapse-sprint",
    index: "02",
    label: "Sweep Pill Ring",
    detail: "Collapses to 248×44 pill with perimeter sweep",
  },
  {
    id: "urgent-pulse",
    index: "03",
    label: "Final 5s Pulse",
    detail: "International Orange #ff4d00 perimeter alert",
  },
  {
    id: "completed-chime",
    index: "04",
    label: "Chime & Reset",
    detail: "Expands completion chime ✓ then resets cleanly",
  },
] as const

export function clampSeconds(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_TIMER_SECONDS
  return Math.max(MIN_TIMER_SECONDS, Math.min(MAX_TIMER_SECONDS, Math.round(value)))
}

export function snapScrubSeconds(rawSeconds: number): number {
  const clamped = clampSeconds(rawSeconds)
  const snapped = Math.round(clamped / SCRUB_STEP_SECONDS) * SCRUB_STEP_SECONDS
  return clampSeconds(snapped)
}

export function secondsToScrubRatio(seconds: number): number {
  const clamped = clampSeconds(seconds)
  const span = MAX_TIMER_SECONDS - MIN_TIMER_SECONDS
  return span > 0 ? (clamped - MIN_TIMER_SECONDS) / span : 0
}

export function scrubRatioToSeconds(ratio: number): number {
  const clampedRatio = Math.max(0, Math.min(1, ratio))
  const raw = MIN_TIMER_SECONDS + clampedRatio * (MAX_TIMER_SECONDS - MIN_TIMER_SECONDS)
  return snapScrubSeconds(raw)
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
}

export function formatDurationSpoken(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  if (minutes === 0) {
    return `${seconds} ${seconds === 1 ? "second" : "seconds"}`
  }
  if (seconds === 0) {
    return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`
  }
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ${seconds} ${seconds === 1 ? "second" : "seconds"}`
}

export function isUrgentRemaining(remainingSeconds: number, completed: boolean): boolean {
  return !completed && remainingSeconds > 0 && remainingSeconds <= URGENT_THRESHOLD_SECONDS
}

export function deriveTimerPhase(state: {
  running: boolean
  completed: boolean
  seconds: number
  remainingSeconds: number
}): TimerPhase {
  if (state.completed || state.remainingSeconds <= 0) return "completed"
  if (isUrgentRemaining(state.remainingSeconds, state.completed)) return "urgent"
  if (state.running) return "running"
  if (state.remainingSeconds < state.seconds) return "paused"
  return "idle"
}
