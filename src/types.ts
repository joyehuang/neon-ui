export type SynthVoice = "cyber-saw" | "dream-pad" | "acid-303" | "sub-pulse"

export type VisualMode = "waveform" | "orbital" | "grid"

export type TrackRow = {
  id: "lead" | "arp" | "chord" | "bass"
  label: string
  freq: number
}

export type StepColumn = {
  id: "1" | "2" | "3" | "4"
  label: string
  index: number
}

export const MATRIX_ROWS: TrackRow[] = [
  { id: "lead", label: "Lead", freq: 523.25 },
  { id: "arp", label: "Arp", freq: 392.0 },
  { id: "chord", label: "Chord", freq: 261.63 },
  { id: "bass", label: "Bass", freq: 130.81 },
]

export const MATRIX_COLS: StepColumn[] = [
  { id: "1", label: "1", index: 0 },
  { id: "2", label: "2", index: 1 },
  { id: "3", label: "3", index: 2 },
  { id: "4", label: "4", index: 3 },
]

export const DEFAULT_PADS = [
  "lead:1",
  "lead:3",
  "arp:2",
  "arp:4",
  "chord:1",
  "bass:1",
  "bass:3",
]

export type TelemetryEvent = {
  id: string
  control: string
  value: string
  reason: string
  source: string
  status: "applied" | "cancelled"
  startMs: number
  durationMs: number
}

export type PendingConfirm = {
  control: string
  action: string
  confirm: string
  resolve: (approved: boolean) => void
}
