export type VinylTrackId = "gantz-graf" | "data-matrix" | "xerrox"

export type SleeveTone = "ochre" | "bone" | "sage"

export type AmpStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

export type VinylTrack = {
  readonly id: VinylTrackId
  readonly indexLabel: "01" | "02" | "03"
  readonly title: string
  readonly artist: string
  readonly label: string
  readonly catalog: string
  readonly year: string
  readonly bpm: number
  readonly durationSec: number
  readonly sleeveTone: SleeveTone
  readonly sleeveLabel: string
  readonly waveform: readonly AmpStep[]
  readonly spectrumWeights: readonly [number, number, number, number, number, number]
  readonly spectrumPhase: number
}

export const VINYL_TRACKS: readonly VinylTrack[] = [
  {
    id: "gantz-graf",
    indexLabel: "01",
    title: "Gantz Graf",
    artist: "Autechre",
    label: "Warp Records",
    catalog: "WARP-114",
    year: "2002",
    bpm: 134,
    durationSec: 238,
    sleeveTone: "ochre",
    sleeveLabel: "A1 · 33⅓",
    waveform: [
      2, 5, 7, 4, 8, 6, 3, 7, 8, 5, 4, 7, 6, 8, 5, 3, 6, 8,
      7, 4, 5, 8, 6, 7, 3, 5, 8, 7, 6, 4, 7, 5, 6, 4, 3, 2,
    ],
    spectrumWeights: [0.95, 0.84, 0.92, 0.78, 0.88, 0.68],
    spectrumPhase: 0.4,
  },
  {
    id: "data-matrix",
    indexLabel: "02",
    title: "Data.Matrix",
    artist: "Ryoji Ikeda",
    label: "Raster-Noton",
    catalog: "R-N 085",
    year: "2005",
    bpm: 128,
    durationSec: 282,
    sleeveTone: "bone",
    sleeveLabel: "B1 · 45",
    waveform: [
      1, 8, 2, 7, 1, 8, 4, 8, 2, 6, 8, 3, 7, 2, 8, 5, 8, 2,
      6, 8, 1, 7, 4, 8, 2, 7, 8, 3, 6, 8, 2, 7, 4, 6, 2, 1,
    ],
    spectrumWeights: [0.64, 0.96, 0.72, 0.94, 0.86, 0.92],
    spectrumPhase: 1.9,
  },
  {
    id: "xerrox",
    indexLabel: "03",
    title: "Xerrox",
    artist: "Alva Noto",
    label: "Noton",
    catalog: "NOTON 026",
    year: "2007",
    bpm: 96,
    durationSec: 316,
    sleeveTone: "sage",
    sleeveLabel: "A2 · 33⅓",
    waveform: [
      2, 3, 4, 5, 6, 7, 6, 5, 6, 7, 8, 7, 6, 5, 4, 5, 6, 7,
      8, 8, 7, 6, 5, 6, 7, 6, 5, 4, 5, 6, 5, 4, 4, 3, 3, 2,
    ],
    spectrumWeights: [0.88, 0.76, 0.82, 0.68, 0.58, 0.52],
    spectrumPhase: 3.3,
  },
] as const

export type DemoStepId =
  | "idle"
  | "compact"
  | "expand"
  | "scrub"
  | "nudge"
  | "pause"
  | "resume"

export type DemoStep = {
  readonly id: DemoStepId
  readonly index: number
  readonly label: string
  readonly detail: string
}

export const DEMO_CHOREOGRAPHY_STEPS: readonly DemoStep[] = [
  {
    id: "idle",
    index: 1,
    label: "Idle",
    detail: "Obsidian sleep notch · platter parked",
  },
  {
    id: "compact",
    index: 2,
    label: "Compact Spin",
    detail: "Micro vinyl spinning · 6-bar 2D Canvas spectrum",
  },
  {
    id: "expand",
    index: 3,
    label: "Expand Turntable",
    detail: "Spring morph to 460×218 mini-turntable",
  },
  {
    id: "scrub",
    index: 4,
    label: "Scrub Track Forward",
    detail: "Waveform pointer sweep · 18% → 64%",
  },
  {
    id: "nudge",
    index: 5,
    label: "Next Track (Spring Nudge!)",
    detail: "Lateral chassis spring recoil · data-nudge=\"next\"",
  },
  {
    id: "pause",
    index: 6,
    label: "Pause Spin-Down",
    detail: "Platter freezes in place · tonearm lifts",
  },
  {
    id: "resume",
    index: 7,
    label: "Resume & Collapse",
    detail: "Resume spin · return to 272×44 pill",
  },
] as const

export const DEFAULT_VOLUME = 72
export const MIN_VOLUME = 0
export const MAX_VOLUME = 100
export const VOLUME_STEP = 4
export const DEFAULT_POSITION_SEC = 43

export function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(safe / 60)
  const seconds = safe % 60
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
}
