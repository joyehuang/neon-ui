import type { ImageCrop, ImageRotation } from "@ui-sdk/react/image-cropper"
import { ARTWORK_HEIGHT, ARTWORK_WIDTH } from "./artwork"

export type AspectPresetId = "1:1" | "4:5" | "16:9" | "2.39:1"

export type AspectPreset = {
  readonly id: AspectPresetId
  readonly label: string
  readonly shortLabel: string
  readonly ratio: number
  readonly cardCaption: string
  readonly frameNote: string
}

export const ASPECT_PRESETS: readonly AspectPreset[] = [
  {
    id: "1:1",
    label: "1:1 Square",
    shortLabel: "1:1",
    ratio: 1,
    cardCaption: "Medium-format square architectural print",
    frameNote: "Leica 1:1 Contact Plate",
  },
  {
    id: "4:5",
    label: "4:5 Portrait",
    shortLabel: "4:5",
    ratio: 4 / 5,
    cardCaption: "Editorial vertical portrait composition",
    frameNote: "4:5 Gallery Vertical",
  },
  {
    id: "16:9",
    label: "16:9 X Post",
    shortLabel: "16:9",
    ratio: 16 / 9,
    cardCaption: "Widescreen X timeline card framing",
    frameNote: "16:9 X Timeline Ready",
  },
  {
    id: "2.39:1",
    label: "2.39:1 Cinema",
    shortLabel: "2.39:1",
    ratio: 2.39,
    cardCaption: "Anamorphic 2.39:1 cinema scope strip",
    frameNote: "Anamorphic Scope 2.39:1",
  },
] as const

export const DEFAULT_ASPECT_ID: AspectPresetId = "1:1"
export const DEFAULT_ZOOM = 1.25
export const MIN_ZOOM = 1
export const MAX_ZOOM = 3
export const DEFAULT_TILT = 0
export const MIN_TILT = -15
export const MAX_TILT = 15

export function getAspectPreset(id: AspectPresetId): AspectPreset {
  return ASPECT_PRESETS.find((preset) => preset.id === id) ?? ASPECT_PRESETS[0]
}

export function isAspectPresetId(value: string): value is AspectPresetId {
  return ASPECT_PRESETS.some((preset) => preset.id === value)
}

export function clampZoom(value: number): number {
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))
  return Math.round(clamped * 100) / 100
}

export function clampTilt(value: number): number {
  const clamped = Math.min(MAX_TILT, Math.max(MIN_TILT, value))
  return Math.round(clamped * 10) / 10
}

export function getOrientedDimensions(rotation: ImageRotation = 0): {
  readonly width: number
  readonly height: number
} {
  if (rotation === 90 || rotation === 270) {
    return { width: ARTWORK_HEIGHT, height: ARTWORK_WIDTH }
  }
  return { width: ARTWORK_WIDTH, height: ARTWORK_HEIGHT }
}

export function computeFittedCrop(
  aspectRatio: number,
  zoom: number,
  rotation: ImageRotation = 0,
  flipX = false,
  flipY = false
): Required<ImageCrop> {
  const { width: imageW, height: imageH } = getOrientedDimensions(rotation)
  const safeZoom = clampZoom(zoom)
  const maxWidth =
    imageW / imageH > aspectRatio ? imageH * aspectRatio : imageW
  const maxHeight = maxWidth / aspectRatio
  const width = Math.max(64, Math.round(maxWidth / safeZoom))
  const height = Math.max(64, Math.round(maxHeight / safeZoom))
  const x = Math.round((imageW - width) / 2)
  const y = Math.round((imageH - height) / 2)
  return { x, y, width, height, rotation, flipX, flipY }
}

export function computeZoomFromCrop(crop: Required<ImageCrop>): number {
  const { width: imageW, height: imageH } = getOrientedDimensions(crop.rotation)
  const safeW = Math.max(1, crop.width)
  const safeH = Math.max(1, crop.height)
  const ratio = safeW / safeH
  const maxWidth = imageW / imageH > ratio ? imageH * ratio : imageW
  return clampZoom(maxWidth / safeW)
}

export function computeTiltFillScale(tiltDeg: number): number {
  const rad = (Math.abs(tiltDeg) * Math.PI) / 180
  return 1 + Math.sin(rad) * 0.92
}

export function formatAngle(tiltDeg: number, quarterRotation: ImageRotation): string {
  const sign = tiltDeg > 0 ? "+" : ""
  const fine = `${sign}${tiltDeg.toFixed(1)}°`
  return quarterRotation === 0 ? fine : `${fine} · ${quarterRotation}°`
}

export type ChoreographyStep = {
  readonly atMs: number
  readonly label: string
  readonly aspectId?: AspectPresetId
  readonly zoom?: number
  readonly tiltDeg?: number
  readonly showGrid?: boolean
  readonly goldenSpiral?: boolean
}

export const DEMO_DURATION_MS = 8500

export const DEMO_CHOREOGRAPHY: readonly ChoreographyStep[] = [
  {
    atMs: 0,
    label: "1/6 · 1:1 SQUARE LOCK",
    aspectId: "1:1",
    zoom: 1.15,
    tiltDeg: 0,
    showGrid: true,
    goldenSpiral: false,
  },
  {
    atMs: 1100,
    label: "2/6 · 4:5 PORTRAIT MORPH",
    aspectId: "4:5",
    zoom: 1.2,
    tiltDeg: 0,
    showGrid: true,
    goldenSpiral: false,
  },
  {
    atMs: 2250,
    label: "3/6 · OPTICAL ZOOM 1.38×",
    zoom: 1.38,
  },
  {
    atMs: 2600,
    label: "3/6 · OPTICAL ZOOM 1.52×",
    zoom: 1.52,
  },
  {
    atMs: 2950,
    label: "3/6 · OPTICAL ZOOM 1.65×",
    zoom: 1.65,
  },
  {
    atMs: 3800,
    label: "4/6 · HORIZON TILT +2.0° · SPIRAL",
    tiltDeg: 2,
    showGrid: true,
    goldenSpiral: true,
  },
  {
    atMs: 4200,
    label: "4/6 · HORIZON TILT +4.0° · SPIRAL",
    tiltDeg: 4,
    showGrid: true,
    goldenSpiral: true,
  },
  {
    atMs: 5250,
    label: "5/6 · 16:9 X POST SNAP",
    aspectId: "16:9",
    zoom: 1.35,
    tiltDeg: 0,
    showGrid: true,
    goldenSpiral: false,
  },
  {
    atMs: 6800,
    label: "6/6 · 2.39:1 CINEMA SCOPE",
    aspectId: "2.39:1",
    zoom: 1.15,
    tiltDeg: 0,
    showGrid: true,
    goldenSpiral: false,
  },
] as const
