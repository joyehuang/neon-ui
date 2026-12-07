"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import {
  createImageCropperController,
  ImageCropper,
  ImageCropperFlip,
  ImageCropperGrid,
  ImageCropperHandle,
  ImageCropperImage,
  ImageCropperRotate,
  ImageCropperSelection,
  ImageCropperViewport,
  type ImageCrop,
  type ImageCropperCropChangeDetails,
  type ImageCropperHandlePosition,
} from "@ui-sdk/react/image-cropper"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  ARTWORK_ALT,
  ARTWORK_DATA_URL,
  ARTWORK_HEIGHT,
  ARTWORK_WIDTH,
} from "./artwork"
import {
  ASPECT_PRESETS,
  clampTilt,
  clampZoom,
  computeFittedCrop,
  computeTiltFillScale,
  computeZoomFromCrop,
  DEFAULT_ASPECT_ID,
  DEFAULT_TILT,
  DEFAULT_ZOOM,
  DEMO_CHOREOGRAPHY,
  DEMO_DURATION_MS,
  formatAngle,
  getAspectPreset,
  getOrientedDimensions,
  isAspectPresetId,
  MAX_TILT,
  MAX_ZOOM,
  MIN_TILT,
  MIN_ZOOM,
  type AspectPresetId,
  type ChoreographyStep,
} from "./data"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "44-viral-optics-crop",
  number: "V07",
  title: "Optics Cropper · Darkroom Frame",
  subtitle:
    "Matte-black Leica darkroom framing studio with magnetic aspect morphing, optical zoom and horizon tilt dials, live pixel telemetry, and one-call agent composition.",
  inspiredBy: "Leica M11 · Apple Photos · Halide",
  uiSdkBehaviors: [
    "ImageCropper",
    "SegmentedControl",
    "Slider",
    "Switch",
    "createAgent",
  ],
  agentHighlight:
    "Snaps Aspect Ratio, Lens Zoom, Horizon Tilt, and optical reticle overlays in a single atomic agent.act() call while keeping ImageCropper keyboard nudging live.",
}

const HANDLES: readonly ImageCropperHandlePosition[] = [
  "nw",
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
]

type ReceiptState = {
  readonly tone: "idle" | "ok" | "error"
  readonly text: string
}

function syncUpdate<T>(source: string, setter: (value: T) => void, next: T) {
  if (source === "agent") {
    try {
      flushSync(() => setter(next))
    } catch {
      setter(next)
    }
    return
  }
  setter(next)
}

function formatZoom(value: number): string {
  return `${value.toFixed(2)}×`
}

function formatTilt(value: number): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}°`
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent } = {}) {
  const [cropperController] = useState(() => createImageCropperController())
  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent

  const [aspectId, setAspectId] = useState<AspectPresetId>(DEFAULT_ASPECT_ID)
  const [zoom, setZoom] = useState<number>(DEFAULT_ZOOM)
  const [tiltDeg, setTiltDeg] = useState<number>(DEFAULT_TILT)
  const [showGrid, setShowGrid] = useState<boolean>(true)
  const [goldenSpiral, setGoldenSpiral] = useState<boolean>(false)
  const [crop, setCrop] = useState<Required<ImageCrop> | null>(null)
  const [dialDragging, setDialDragging] = useState<boolean>(false)
  const [playing, setPlaying] = useState<boolean>(false)
  const [demoStage, setDemoStage] = useState<string>("")
  const [resetTick, setResetTick] = useState<number>(0)
  const [receipt, setReceipt] = useState<ReceiptState>({
    tone: "idle",
    text: "Bridge armed · 1-call Agent framing ready",
  })

  const rootRef = useRef<HTMLDivElement | null>(null)
  const syncingZoomRef = useRef(false)
  const pendingCropZoomRef = useRef<number | null>(null)
  const pendingCropResetRef = useRef(false)
  const demoTimersRef = useRef<number[]>([])

  const activePreset = useMemo(() => getAspectPreset(aspectId), [aspectId])

  const effectiveCrop = useMemo<Required<ImageCrop>>(() => {
    if (crop) return crop
    return computeFittedCrop(activePreset.ratio, zoom)
  }, [crop, activePreset.ratio, zoom])

  const gridMode = !showGrid ? "off" : goldenSpiral ? "golden" : "thirds"

  const clearDemoTimers = useCallback(() => {
    for (const id of demoTimersRef.current) {
      window.clearTimeout(id)
    }
    demoTimersRef.current = []
  }, [])

  const stopChoreography = useCallback(() => {
    clearDemoTimers()
    setPlaying(false)
    setDemoStage("")
  }, [clearDemoTimers])

  useEffect(() => clearDemoTimers, [clearDemoTimers])

  // Drive optical tilt and live preview geometry via CSS variables without inline JSX style.
  useEffect(() => {
    const el = rootRef.current
    if (!el) return

    const tiltScale = computeTiltFillScale(tiltDeg)
    const quarterRot = effectiveCrop.rotation
    const oriented = getOrientedDimensions(quarterRot)
    const safeW = Math.max(1, effectiveCrop.width)
    const safeH = Math.max(1, effectiveCrop.height)

    const prevWidthPct = (oriented.width / safeW) * 100
    const prevHeightPct = (oriented.height / safeH) * 100
    const prevLeftPct = -(effectiveCrop.x / safeW) * 100
    const prevTopPct = -(effectiveCrop.y / safeH) * 100
    const swapped = quarterRot === 90 || quarterRot === 270
    const imgWidthPct = swapped ? (ARTWORK_WIDTH / ARTWORK_HEIGHT) * 100 : 100
    const imgHeightPct = swapped ? (ARTWORK_HEIGHT / ARTWORK_WIDTH) * 100 : 100

    el.style.setProperty("--oc-tilt", `${tiltDeg.toFixed(1)}deg`)
    el.style.setProperty("--oc-tilt-scale", tiltScale.toFixed(4))
    el.style.setProperty("--oc-prev-left", `${prevLeftPct.toFixed(3)}%`)
    el.style.setProperty("--oc-prev-top", `${prevTopPct.toFixed(3)}%`)
    el.style.setProperty("--oc-prev-width", `${prevWidthPct.toFixed(3)}%`)
    el.style.setProperty("--oc-prev-height", `${prevHeightPct.toFixed(3)}%`)
    el.style.setProperty("--oc-prev-flip-x", effectiveCrop.flipX ? "-1" : "1")
    el.style.setProperty("--oc-prev-flip-y", effectiveCrop.flipY ? "-1" : "1")
    el.style.setProperty("--oc-prev-qrot", `${quarterRot}deg`)
    el.style.setProperty("--oc-prev-img-w", `${imgWidthPct.toFixed(3)}%`)
    el.style.setProperty("--oc-prev-img-h", `${imgHeightPct.toFixed(3)}%`)
  }, [effectiveCrop, tiltDeg])

  const applyZoomToCropper = useCallback(
    (nextZoom: number) => {
      if (!cropperController.getCrop()) return
      syncingZoomRef.current = true
      try {
        cropperController.setZoom(nextZoom)
      } finally {
        syncingZoomRef.current = false
      }
    },
    [cropperController]
  )

  useEffect(() => {
    if (pendingCropResetRef.current) {
      pendingCropResetRef.current = false
      pendingCropZoomRef.current = null
      if (cropperController.getCrop()) {
        syncingZoomRef.current = true
        try {
          cropperController.setCrop(
            computeFittedCrop(1, DEFAULT_ZOOM, 0, false, false)
          )
        } finally {
          syncingZoomRef.current = false
        }
      } else {
        setCrop(null)
      }
      return
    }
    if (pendingCropZoomRef.current !== null) {
      const targetZoom = pendingCropZoomRef.current
      pendingCropZoomRef.current = null
      applyZoomToCropper(targetZoom)
    }
  }, [aspectId, zoom, resetTick, applyZoomToCropper, cropperController])

  const applyChoreographyStep = useCallback(
    (step: ChoreographyStep) => {
      setDemoStage(step.label)
      if (step.aspectId !== undefined) {
        setAspectId(step.aspectId)
      }
      if (step.zoom !== undefined) {
        const nextZoom = clampZoom(step.zoom)
        setZoom(nextZoom)
        if (step.aspectId !== undefined) {
          pendingCropZoomRef.current = nextZoom
        } else {
          applyZoomToCropper(nextZoom)
        }
      }
      if (step.tiltDeg !== undefined) {
        setTiltDeg(clampTilt(step.tiltDeg))
      }
      if (step.showGrid !== undefined) {
        setShowGrid(step.showGrid)
      }
      if (step.goldenSpiral !== undefined) {
        setGoldenSpiral(step.goldenSpiral)
      }
    },
    [applyZoomToCropper]
  )

  useEffect(() => {
    if (!playing) {
      clearDemoTimers()
      return
    }

    clearDemoTimers()
    for (const step of DEMO_CHOREOGRAPHY) {
      if (step.atMs === 0) {
        applyChoreographyStep(step)
      } else {
        const id = window.setTimeout(
          () => applyChoreographyStep(step),
          step.atMs
        )
        demoTimersRef.current.push(id)
      }
    }

    const doneId = window.setTimeout(() => {
      setPlaying(false)
      setDemoStage("")
      setReceipt({
        tone: "ok",
        text: "Demo complete · 2.39:1 Cinema Scope ready to nudge",
      })
    }, DEMO_DURATION_MS)
    demoTimersRef.current.push(doneId)

    return clearDemoTimers
  }, [playing, applyChoreographyStep, clearDemoTimers])

  const handleCropChange = useCallback(
    (
      nextCrop: Required<ImageCrop>,
      details: ImageCropperCropChangeDetails
    ) => {
      if (
        details.reason === "drag" ||
        details.reason === "step-key" ||
        details.reason === "zoom-key" ||
        details.reason === "rotate-key" ||
        details.reason === "rotate-press" ||
        details.reason === "flip-press" ||
        details.reason === "wheel" ||
        details.reason === "pinch"
      ) {
        stopChoreography()
      }
      setCrop(nextCrop)
      if (!syncingZoomRef.current && details.reason !== "imperative") {
        setZoom(computeZoomFromCrop(nextCrop))
      }
    },
    [stopChoreography]
  )

  const handleAspectChange = useCallback(
    (next: string | null, details: { source: string }) => {
      if (!next || !isAspectPresetId(next)) return
      if (details.source !== "agent") {
        stopChoreography()
      }
      syncUpdate(details.source, setAspectId, next)
    },
    [stopChoreography]
  )

  const handleZoomChange = useCallback(
    (next: number, details: { source: string; reason: string }) => {
      if (details.source !== "agent") {
        stopChoreography()
      }
      if (details.reason === "drag") {
        setDialDragging(true)
      }
      const clamped = clampZoom(next)
      syncUpdate(details.source, setZoom, clamped)
      applyZoomToCropper(clamped)
    },
    [applyZoomToCropper, stopChoreography]
  )

  const handleTiltChange = useCallback(
    (next: number, details: { source: string; reason: string }) => {
      if (details.source !== "agent") {
        stopChoreography()
      }
      if (details.reason === "drag") {
        setDialDragging(true)
      }
      const clamped = clampTilt(next)
      syncUpdate(details.source, setTiltDeg, clamped)
    },
    [stopChoreography]
  )

  const handleDialCommit = useCallback(() => {
    setDialDragging(false)
  }, [])

  const handleGridToggle = useCallback(
    (checked: boolean, details: { source: string }) => {
      if (details.source !== "agent") {
        stopChoreography()
      }
      syncUpdate(details.source, setShowGrid, checked)
    },
    [stopChoreography]
  )

  const handleGoldenSpiralToggle = useCallback(
    (checked: boolean, details: { source: string }) => {
      if (details.source !== "agent") {
        stopChoreography()
      }
      syncUpdate(details.source, setGoldenSpiral, checked)
      if (checked) {
        syncUpdate(details.source, setShowGrid, true)
      }
    },
    [stopChoreography]
  )

  const handleTogglePlay = useCallback(() => {
    if (playing) {
      stopChoreography()
      setReceipt({
        tone: "idle",
        text: "Demo paused · drag handles or arrow-nudge crop",
      })
      return
    }
    setReceipt({
      tone: "idle",
      text: "Running 8.5s optical choreography…",
    })
    setPlaying(true)
  }, [playing, stopChoreography])

  const handleResetOptics = useCallback(() => {
    stopChoreography()
    pendingCropResetRef.current = true
    setAspectId(DEFAULT_ASPECT_ID)
    setZoom(DEFAULT_ZOOM)
    setTiltDeg(DEFAULT_TILT)
    setShowGrid(true)
    setGoldenSpiral(false)
    setResetTick((n) => n + 1)
    setReceipt({
      tone: "idle",
      text: "Optics reset · 1:1 Square · 1.25× · 0.0°",
    })
  }, [stopChoreography])

  const handleAgentFrameBanner = useCallback(async () => {
    if (!activeAgent) return
    stopChoreography()
    const result = await activeAgent.act({
      steps: [
        { ref: "Aspect Ratio", action: "setValue", args: ["16:9"] },
        { ref: "Lens Zoom", action: "setValue", args: [1.45] },
        { ref: "Horizon Tilt", action: "setValue", args: [0] },
        { ref: "Composition Grid", action: "setChecked", args: [true] },
        { ref: "Golden Spiral", action: "setChecked", args: [false] },
      ],
    })
    if (result.ok) {
      setReceipt({
        tone: "ok",
        text: "AGENT OK · 1-call act() · 16:9 X Post @ 1.45× · 0.0°",
      })
    } else {
      setReceipt({
        tone: "error",
        text: result.error?.message ?? "Agent framing call failed",
      })
    }
  }, [activeAgent, stopChoreography])

  const roundedX = Math.round(effectiveCrop.x)
  const roundedY = Math.round(effectiveCrop.y)
  const roundedW = Math.round(effectiveCrop.width)
  const roundedH = Math.round(effectiveCrop.height)
  const angleReadout = formatAngle(tiltDeg, effectiveCrop.rotation)

  return (
    <div
      ref={rootRef}
      className="demo-optics-crop"
      data-aspect={aspectId}
      data-grid-mode={gridMode}
      data-playing={playing ? "true" : "false"}
      data-dial-dragging={dialDragging ? "true" : "false"}
    >
      <section className="oc-stage" aria-label="Darkroom Optics Framing Studio">
        <header className="oc-header">
          <div className="oc-brand">
            <span className="oc-leica-dot" aria-hidden="true" />
            <div className="oc-brand-copy">
              <h2 className="oc-title">Darkroom Optics · M11</h2>
              <span className="oc-subtitle-tag">
                <code>35MM FULL-FRAME</code> · <code>{ARTWORK_WIDTH}×{ARTWORK_HEIGHT}</code>
              </span>
            </div>
            <span className="oc-status-pill" aria-live="polite">
              {playing
                ? demoStage || "OPTICAL CHOREOGRAPHY"
                : `${activePreset.label.toUpperCase()} · ${formatZoom(zoom)}`}
            </span>
          </div>

          <div className="oc-header-actions">
            <Button
              className="oc-btn oc-btn-play"
              data-playing={playing ? "true" : "false"}
              onClick={handleTogglePlay}
            >
              {playing ? (
                <>
                  <svg
                    className="oc-btn-icon"
                    viewBox="0 0 12 12"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <rect x="2" y="2" width="8" height="8" rx="1.2" />
                  </svg>
                  Stop
                </>
              ) : (
                <>
                  <svg
                    className="oc-btn-icon"
                    viewBox="0 0 12 12"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M2.5 1.8 10.5 6l-8 4.2V1.8Z" />
                  </svg>
                  Play Demo
                </>
              )}
            </Button>

            <Button
              className="oc-btn oc-btn-agent"
              onClick={handleAgentFrameBanner}
            >
              <svg
                className="oc-btn-icon"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden="true"
              >
                <rect x="2" y="4" width="12" height="8" rx="1.5" />
                <path d="M5 2v2M11 2v2M5 12v2M11 12v2" />
              </svg>
              Agent: Frame 16:9 X Banner
            </Button>

            <Button className="oc-btn" onClick={handleResetOptics}>
              Reset Optics
            </Button>
          </div>
        </header>

        <div className="oc-workspace">
          <div className="oc-left-column">
            <div className="oc-darkroom-bay">
              <div className="oc-bay-bar">
                <span className="oc-bay-tag">
                  <span className="oc-bay-pip" aria-hidden="true" />
                  <span>MAGNETIC FRAMELINE VIEWFINDER</span>
                </span>
                <span>
                  <code>SUMMILUX 28mm f/1.4</code> ·{" "}
                  <code>{gridMode === "golden" ? "PHI 1:1.618" : gridMode === "thirds" ? "THIRDS 3×3" : "RETICLE AUTO"}</code>
                </span>
              </div>

              <ImageCropper
                aria-label="Darkroom Cropper"
                className="oc-cropper-root"
                src={ARTWORK_DATA_URL}
                aspectRatio={activePreset.ratio}
                minWidth={160}
                minHeight={120}
                maxZoom={MAX_ZOOM}
                controller={cropperController}
                onCropChange={handleCropChange}
              >
                <div className="oc-cropper-stage">
                  <ImageCropperViewport>
                    <ImageCropperImage alt={ARTWORK_ALT} />
                    <ImageCropperSelection>
                      <ImageCropperGrid />
                      <svg
                        className="oc-golden-overlay"
                        viewBox="0 0 161.8 100"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <line
                          className="oc-golden-grid-line"
                          x1="100"
                          y1="0"
                          x2="100"
                          y2="100"
                        />
                        <line
                          className="oc-golden-grid-line"
                          x1="100"
                          y1="61.8"
                          x2="161.8"
                          y2="61.8"
                        />
                        <line
                          className="oc-golden-grid-line"
                          x1="123.6"
                          y1="61.8"
                          x2="123.6"
                          y2="100"
                        />
                        <line
                          className="oc-golden-grid-line"
                          x1="100"
                          y1="76.4"
                          x2="123.6"
                          y2="76.4"
                        />
                        <path
                          className="oc-golden-spiral-path"
                          d="M 0 100 A 100 100 0 0 1 100 0 A 61.8 61.8 0 0 1 161.8 61.8 A 38.2 38.2 0 0 1 123.6 100 A 23.6 23.6 0 0 1 100 76.4 A 14.6 14.6 0 0 1 114.6 61.8 A 9 9 0 0 1 123.6 70.8"
                        />
                      </svg>
                      <svg
                        className="oc-reticle-overlay"
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                      >
                        <line
                          className="oc-center-cross"
                          x1="47.5"
                          y1="50"
                          x2="52.5"
                          y2="50"
                        />
                        <line
                          className="oc-center-cross"
                          x1="50"
                          y1="46.5"
                          x2="50"
                          y2="53.5"
                        />
                      </svg>
                    </ImageCropperSelection>
                    {HANDLES.map((position) => (
                      <ImageCropperHandle key={position} position={position} />
                    ))}
                  </ImageCropperViewport>
                </div>

                <div className="oc-viewport-toolbar">
                  <div className="oc-hardware-keys">
                    <ImageCropperRotate>Turn 90°</ImageCropperRotate>
                    <ImageCropperFlip direction="horizontal">
                      Mirror H
                    </ImageCropperFlip>
                  </div>
                  <div className="oc-key-hints" aria-label="Keyboard shortcuts">
                    <span>
                      <kbd className="oc-kbd">←↑↓→</kbd> Nudge
                    </span>
                    <span>
                      <kbd className="oc-kbd">Shift</kbd> ×10
                    </span>
                    <span>
                      <kbd className="oc-kbd">+</kbd>{" "}
                      <kbd className="oc-kbd">−</kbd> Zoom
                    </span>
                    <span>
                      <kbd className="oc-kbd">R</kbd> Turn
                    </span>
                  </div>
                </div>
              </ImageCropper>
            </div>

            <div className="oc-deck">
              <Field className="oc-field">
                <div className="oc-field-head">
                  <FieldLabel className="oc-field-label">
                    Aspect Ratio
                  </FieldLabel>
                  <span className="oc-field-meta">{activePreset.frameNote}</span>
                </div>
                <SegmentedControl
                  className="oc-aspect-control"
                  value={aspectId}
                  onValueChange={handleAspectChange}
                >
                  <SegmentedControlIndicator />
                  {ASPECT_PRESETS.map((preset) => (
                    <SegmentedControlItem key={preset.id} value={preset.id}>
                      {preset.label}
                    </SegmentedControlItem>
                  ))}
                </SegmentedControl>
              </Field>

              <div className="oc-dials-grid">
                <div className="oc-dial-card">
                  <Field className="oc-field">
                    <Slider
                      className="oc-slider"
                      value={zoom}
                      min={MIN_ZOOM}
                      max={MAX_ZOOM}
                      step={0.05}
                      largeStep={0.25}
                      format={formatZoom}
                      onValueChange={handleZoomChange}
                      onValueCommit={handleDialCommit}
                    >
                      <div className="oc-field-head">
                        <FieldLabel className="oc-field-label">
                          Lens Zoom
                        </FieldLabel>
                        <SliderValue />
                      </div>
                      <SliderControl>
                        <SliderTrack>
                          <SliderIndicator />
                          <SliderThumb />
                        </SliderTrack>
                      </SliderControl>
                      <div className="oc-ruler-scale" aria-hidden="true">
                        <span>1.0×</span>
                        <span>1.5×</span>
                        <span>2.0×</span>
                        <span>2.5×</span>
                        <span>3.0×</span>
                      </div>
                    </Slider>
                  </Field>
                </div>

                <div className="oc-dial-card">
                  <Field className="oc-field">
                    <Slider
                      className="oc-slider"
                      value={tiltDeg}
                      min={MIN_TILT}
                      max={MAX_TILT}
                      step={0.5}
                      largeStep={2.5}
                      format={formatTilt}
                      onValueChange={handleTiltChange}
                      onValueCommit={handleDialCommit}
                    >
                      <div className="oc-field-head">
                        <FieldLabel className="oc-field-label">
                          Horizon Tilt
                        </FieldLabel>
                        <SliderValue />
                      </div>
                      <SliderControl>
                        <SliderTrack>
                          <SliderIndicator />
                          <SliderThumb />
                        </SliderTrack>
                      </SliderControl>
                      <div className="oc-ruler-scale" aria-hidden="true">
                        <span>-15°</span>
                        <span>-7.5°</span>
                        <span className="oc-ruler-zero">0°</span>
                        <span>+7.5°</span>
                        <span>+15°</span>
                      </div>
                    </Slider>
                  </Field>
                </div>
              </div>
            </div>
          </div>

          <aside className="oc-sidebar" aria-label="Optical Loupe and Telemetry">
            <section className="oc-card" aria-label="Live X Post Card Preview">
              <div className="oc-card-head">
                <h3 className="oc-card-eyebrow">Optical Loupe · X Post Card</h3>
                <span className="oc-card-badge">{activePreset.shortLabel}</span>
              </div>

              <div className="oc-x-card">
                <div className="oc-x-card-meta">
                  <span className="oc-x-author">
                    <span className="oc-x-avatar" aria-hidden="true">
                      M
                    </span>
                    <span>Darkroom Optics</span>
                  </span>
                  <span className="oc-x-handle">@leica_lab · 1m</span>
                </div>

                <div className="oc-preview-well">
                  <div className="oc-preview-frame" data-testid="loupe-preview-frame">
                    <div className="oc-preview-tilt-layer">
                      <div className="oc-preview-canvas">
                        <img
                          className="oc-preview-img"
                          src={ARTWORK_DATA_URL}
                          alt=""
                          aria-hidden="true"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <p className="oc-x-caption">
                  <span>{activePreset.cardCaption}</span>
                  <span className="oc-x-dims">
                    {roundedW}×{roundedH}
                  </span>
                </p>
              </div>
            </section>

            <section className="oc-card" aria-label="Pixel Coordinate Telemetry">
              <div className="oc-card-head">
                <h3 className="oc-card-eyebrow">Sensor Telemetry</h3>
                <span className="oc-x-handle">LIVE PX</span>
              </div>

              <dl className="oc-telemetry-grid">
                <div className="oc-metric">
                  <dt>X</dt>
                  <dd data-testid="telemetry-x">{roundedX} px</dd>
                </div>
                <div className="oc-metric">
                  <dt>Y</dt>
                  <dd data-testid="telemetry-y">{roundedY} px</dd>
                </div>
                <div className="oc-metric oc-metric-accent">
                  <dt>Aspect</dt>
                  <dd data-testid="telemetry-aspect">{activePreset.shortLabel}</dd>
                </div>
                <div className="oc-metric">
                  <dt>W × H</dt>
                  <dd data-testid="telemetry-wh">
                    {roundedW}×{roundedH}
                  </dd>
                </div>
                <div className="oc-metric">
                  <dt>Zoom</dt>
                  <dd data-testid="telemetry-zoom">{formatZoom(zoom)}</dd>
                </div>
                <div className="oc-metric">
                  <dt>Angle</dt>
                  <dd data-testid="telemetry-angle">{angleReadout}</dd>
                </div>
              </dl>
            </section>

            <section className="oc-card" aria-label="Optical Grid Overlays">
              <div className="oc-card-head">
                <h3 className="oc-card-eyebrow">Reticle Overlays</h3>
                <span className="oc-x-handle">
                  {gridMode === "golden"
                    ? "SPIRAL"
                    : gridMode === "thirds"
                      ? "THIRDS"
                      : "AUTO"}
                </span>
              </div>

              <div className="oc-switches">
                <Field className="oc-switch-row">
                  <div className="oc-switch-copy">
                    <FieldLabel className="oc-switch-label">
                      Composition Grid
                    </FieldLabel>
                    <span className="oc-switch-hint">
                      Keep optical reticle illuminated
                    </span>
                  </div>
                  <Switch
                    className="oc-switch"
                    checked={showGrid}
                    onCheckedChange={handleGridToggle}
                  >
                    <SwitchThumb />
                  </Switch>
                </Field>

                <Field className="oc-switch-row">
                  <div className="oc-switch-copy">
                    <FieldLabel className="oc-switch-label">
                      Golden Spiral
                    </FieldLabel>
                    <span className="oc-switch-hint">
                      Fibonacci 1:1.618 vs Rule of Thirds
                    </span>
                  </div>
                  <Switch
                    className="oc-switch"
                    checked={goldenSpiral}
                    onCheckedChange={handleGoldenSpiralToggle}
                  >
                    <SwitchThumb />
                  </Switch>
                </Field>
              </div>
            </section>

            <div
              className="oc-agent-receipt"
              data-tone={receipt.tone}
              role="status"
              aria-label="Optical bridge status"
            >
              <span className="oc-receipt-dot" aria-hidden="true" />
              <span>{receipt.text}</span>
            </div>
          </aside>
        </div>
      </section>
    </div>
  )
}
