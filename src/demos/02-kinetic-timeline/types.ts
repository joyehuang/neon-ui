import type { Span } from "@ui-sdk/core"

export type TrackTone = "amber" | "cyan" | "violet" | "rose"

export type TimelineTrack = {
  id: string
  label: string
  shortLabel: string
  tone: TrackTone
  roleLabel: string
}

export type ClipEffect =
  | "kinetic-reveal"
  | "strobe-manifesto"
  | "plasma-pulse"
  | "chromatic-prism"
  | "camera-zoom"
  | "dutch-tilt"
  | "sub-bass-drop"
  | "velocity-roll"

export type TimelineClip = Span & {
  title: string
  effect: ClipEffect
  intensity: number
  headline?: string
  locked?: boolean
}

export const TIMELINE_DURATION = 120
export const TIMELINE_STEP = 5

export const DEFAULT_TRACKS: TimelineTrack[] = [
  {
    id: "typography",
    label: "Typography",
    shortLabel: "TYPE",
    tone: "amber",
    roleLabel: "Kinetic Type",
  },
  {
    id: "shader",
    label: "Plasma FX",
    shortLabel: "SHDR",
    tone: "cyan",
    roleLabel: "Shader Field",
  },
  {
    id: "camera",
    label: "Camera Rig",
    shortLabel: "CAM",
    tone: "violet",
    roleLabel: "3D Lens",
  },
  {
    id: "audio",
    label: "Sub-Bass",
    shortLabel: "BASS",
    tone: "rose",
    roleLabel: "Rhythm Drop",
  },
]

export const INITIAL_CLIPS: TimelineClip[] = [
  {
    id: "clip-typo-reveal",
    track: "typography",
    start: 5,
    end: 45,
    title: "Typography Kinetic Reveal",
    effect: "kinetic-reveal",
    intensity: 0.9,
    headline: "KINETIC VELOCITY",
  },
  {
    id: "clip-typo-manifesto",
    track: "typography",
    start: 65,
    end: 110,
    title: "Strobe Manifesto",
    effect: "strobe-manifesto",
    intensity: 1,
    headline: "ZERO LATENCY CUT",
  },
  {
    id: "clip-shader-pulse",
    track: "shader",
    start: 15,
    end: 55,
    title: "Plasma Shader Pulse",
    effect: "plasma-pulse",
    intensity: 0.85,
  },
  {
    id: "clip-shader-prism",
    track: "shader",
    start: 70,
    end: 115,
    title: "Chromatic Prism Burst",
    effect: "chromatic-prism",
    intensity: 0.95,
  },
  {
    id: "clip-camera-zoom",
    track: "camera",
    start: 20,
    end: 65,
    title: "Camera Zoom Sweep",
    effect: "camera-zoom",
    intensity: 0.8,
  },
  {
    id: "clip-camera-tilt",
    track: "camera",
    start: 75,
    end: 105,
    title: "Dutch Tilt Snap",
    effect: "dutch-tilt",
    intensity: 0.75,
  },
  {
    id: "clip-bass-drop",
    track: "audio",
    start: 35,
    end: 75,
    title: "Sub-Bass Drop",
    effect: "sub-bass-drop",
    intensity: 1,
  },
  {
    id: "clip-bass-roll",
    track: "audio",
    start: 85,
    end: 115,
    title: "Hi-Hat Velocity Roll",
    effect: "velocity-roll",
    intensity: 0.7,
  },
]

export const DIRECTOR_STAGED_CLIPS: TimelineClip[] = [
  {
    id: "clip-typo-reveal",
    track: "typography",
    start: 0,
    end: 40,
    title: "Typography Kinetic Reveal",
    effect: "kinetic-reveal",
    intensity: 1,
    headline: "AI DIRECTOR CUT",
  },
  {
    id: "clip-typo-manifesto",
    track: "typography",
    start: 45,
    end: 95,
    title: "Strobe Manifesto",
    effect: "strobe-manifesto",
    intensity: 1,
    headline: "HYPERDROP SYNC",
  },
  {
    id: "clip-shader-pulse",
    track: "shader",
    start: 10,
    end: 45,
    title: "Plasma Shader Pulse",
    effect: "plasma-pulse",
    intensity: 0.95,
  },
  {
    id: "clip-shader-prism",
    track: "shader",
    start: 45,
    end: 100,
    title: "Chromatic Prism Burst",
    effect: "chromatic-prism",
    intensity: 1,
  },
  {
    id: "clip-camera-zoom",
    track: "camera",
    start: 45,
    end: 85,
    title: "Camera Zoom Sweep",
    effect: "camera-zoom",
    intensity: 0.95,
  },
  {
    id: "clip-camera-tilt",
    track: "camera",
    start: 90,
    end: 120,
    title: "Dutch Tilt Snap",
    effect: "dutch-tilt",
    intensity: 0.9,
  },
  {
    id: "clip-bass-drop",
    track: "audio",
    start: 45,
    end: 95,
    title: "Sub-Bass Drop",
    effect: "sub-bass-drop",
    intensity: 1,
  },
  {
    id: "clip-bass-roll",
    track: "audio",
    start: 95,
    end: 120,
    title: "Hi-Hat Velocity Roll",
    effect: "velocity-roll",
    intensity: 0.85,
  },
]

export function formatTimecode(units: number): string {
  const clamped = Math.max(0, Math.round(units))
  const seconds = Math.floor(clamped / 10)
  const tenths = clamped % 10
  const mins = Math.floor(seconds / 60)
  const remSec = seconds % 60
  return `${String(mins).padStart(2, "0")}:${String(remSec).padStart(2, "0")}.${tenths}`
}

export function formatSecondsShort(units: number): string {
  return `${(units / 10).toFixed(1)}s`
}

export function isClipActiveAt(clip: Span, playhead: number): boolean {
  return playhead >= clip.start && playhead <= clip.end
}

export function clipProgressAt(clip: Span, playhead: number): number {
  const span = Math.max(1, clip.end - clip.start)
  return Math.max(0, Math.min(1, (playhead - clip.start) / span))
}

export function createTrackDefaultClip(span: Span, index: number): TimelineClip {
  const presets: Record<
    string,
    { title: string; effect: ClipEffect; headline?: string }
  > = {
    typography: {
      title: `Kinetic Cue ${index}`,
      effect: "kinetic-reveal",
      headline: `MOTION CUE 0${index}`,
    },
    shader: {
      title: `Plasma Surge ${index}`,
      effect: "plasma-pulse",
    },
    camera: {
      title: `Lens Push ${index}`,
      effect: "camera-zoom",
    },
    audio: {
      title: `Bass Impact ${index}`,
      effect: "sub-bass-drop",
    },
  }
  const preset = presets[span.track] ?? {
    title: `Motion Clip ${index}`,
    effect: "kinetic-reveal" as const,
  }
  return {
    ...span,
    id: `clip-${span.track}-${index}`,
    title: preset.title,
    effect: preset.effect,
    intensity: 0.85,
    headline: preset.headline,
  }
}
