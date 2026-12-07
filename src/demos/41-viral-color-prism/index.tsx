"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
  createColorPickerController,
  type ColorPickerValueChangeDetails,
} from "@ui-sdk/react/color-picker"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider"
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { flushSync } from "react-dom"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  analyzeColor,
  buildCssTokenSnippet,
  buildTonalRamp,
  DEFAULT_CONTRAST_FLOOR,
  DEFAULT_PRISM_HEX,
  DEMO_TRAP_HEX,
  interpolateOklchHex,
  LIGHT_PAPER_HEX,
  normalizeHex,
  OBSIDIAN_INK_HEX,
  ratioToBarPercent,
  solveAccessibleHex,
  SWISS_SWATCHES,
  type AuditSurface,
  type ContrastGrade,
  type ContrastRepairResult,
} from "./color-engine"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "41-viral-color-prism",
  number: "V04",
  title: "Color Prism · AAA Auto-Fix",
  subtitle:
    "Live spectral color studio pairing a precision @ui-sdk/react ColorPicker with WCAG 2.1 contrast telemetry, perceptual OKLCH tonal ramps, and one-click agent AAA repair.",
  inspiredBy: "Stripe Color Science · Evil Martians · Braun",
  uiSdkBehaviors: [
    "ColorPicker",
    "@ui-sdk/core/color",
    "Slider",
    "Button",
    "createAgent",
  ],
  agentHighlight:
    "One agent.act() call computes the nearest hue-preserving WCAG AAA hex in OKLCH and drives ColorPicker directly to ≥ 7.0:1.",
}

type AgentLogEntry = {
  readonly ok: boolean
  readonly elapsedMs: number
  readonly command: string
  readonly detail: string
}

type ChoreographySegment = {
  readonly startMs: number
  readonly endMs: number
  readonly fromHex: string
  readonly toHex: string
  readonly label: string
}

const DEMO_SEGMENTS: readonly ChoreographySegment[] = [
  {
    startMs: 0,
    endMs: 1100,
    fromHex: "#be123c",
    toHex: "#ff4d00",
    label: "01/04 · International Orange",
  },
  {
    startMs: 1800,
    endMs: 2800,
    fromHex: "#ff4d00",
    toHex: "#1d4ed8",
    label: "02/04 · Bauhaus Cobalt",
  },
  {
    startMs: 3500,
    endMs: 4500,
    fromHex: "#1d4ed8",
    toHex: "#047857",
    label: "03/04 · Signal Emerald",
  },
  {
    startMs: 5200,
    endMs: 6000,
    fromHex: "#047857",
    toHex: DEMO_TRAP_HEX,
    label: "04/04 · Low-Contrast Trap (2.1:1)",
  },
] as const

const DEMO_FIX_MS = 6700
const DEMO_END_MS = 8500

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t))
  return 1 - (1 - clamped) ** 3
}

function gradeBadgeLabel(grade: ContrastGrade): string {
  if (grade === "AAA") return "AAA PASS"
  if (grade === "AA") return "AA PASS"
  if (grade === "AA-L") return "AA LARGE"
  return "FAIL"
}

function gradeDataKey(grade: ContrastGrade): string {
  if (grade === "AAA") return "aaa"
  if (grade === "AA") return "aa"
  if (grade === "AA-L") return "aa-large"
  return "fail"
}

function PlayIcon() {
  return (
    <svg
      className="cp-icon"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M2.6 1.8v8.4L10 6 2.6 1.8Z" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg
      className="cp-icon"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.2" />
    </svg>
  )
}

function SparkIcon() {
  return (
    <svg
      className="cp-icon"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 1.5v2.4M7 10.1v2.4M1.5 7h2.4M10.1 7h2.4M3.1 3.1l1.7 1.7M9.2 9.2l1.7 1.7M10.9 3.1L9.2 4.8M4.8 9.2l-1.7 1.7" />
    </svg>
  )
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [pickerController] = useState(() => createColorPickerController())
  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent

  const [hex, setHex] = useState<string>(DEFAULT_PRISM_HEX)
  const [contrastFloor, setContrastFloor] = useState<number>(
    DEFAULT_CONTRAST_FLOOR
  )
  const [auditSurface, setAuditSurface] = useState<AuditSurface>("paper")
  const [playing, setPlaying] = useState<boolean>(false)
  const [demoPhase, setDemoPhase] = useState<string>("Ready")
  const [lastRepair, setLastRepair] = useState<ContrastRepairResult | null>(null)
  const [repairPulse, setRepairPulse] = useState<boolean>(false)
  const [copiedTokens, setCopiedTokens] = useState<boolean>(false)
  const [agentLog, setAgentLog] = useState<AgentLogEntry>({
    ok: true,
    elapsedMs: 0,
    command: 'agent.act("Spectral Color", "setValue", ["#734f00"])',
    detail: "Ready · select any low-contrast hue or run Play Demo",
  })

  const hexRef = useRef<string>(hex)
  const surfaceRef = useRef<AuditSurface>(auditSurface)
  const floorRef = useRef<number>(contrastFloor)
  const pulseTimerRef = useRef<number>(0)
  const copyTimerRef = useRef<number>(0)
  const demoStateRef = useRef<{
    active: boolean
    rafId: number
    timers: number[]
    abortController: AbortController | null
  }>({
    active: false,
    rafId: 0,
    timers: [],
    abortController: null,
  })

  hexRef.current = hex
  surfaceRef.current = auditSurface
  floorRef.current = contrastFloor

  const telemetry = useMemo(() => analyzeColor(hex), [hex])
  const ramp = useMemo(() => buildTonalRamp(hex), [hex])

  const activeRatio =
    auditSurface === "paper" ? telemetry.paperRatio : telemetry.obsidianRatio
  const activeGrade =
    auditSurface === "paper" ? telemetry.paperGrade : telemetry.obsidianGrade
  const activeSurfaceHex =
    auditSurface === "paper" ? LIGHT_PAPER_HEX : OBSIDIAN_INK_HEX
  const effectiveAaaTarget = Math.max(7.0, contrastFloor)
  const meetsFloor = activeRatio >= contrastFloor
  const meetsAaa = activeRatio >= 7.0

  const previewRepair = useMemo(
    () => solveAccessibleHex(hex, auditSurface, effectiveAaaTarget),
    [hex, auditSurface, effectiveAaaTarget]
  )

  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return
    el.style.setProperty("--prism-hex", telemetry.hex)
    el.style.setProperty("--prism-ink", telemetry.optimalInk)
    el.style.setProperty(
      "--prism-paper-bar",
      `${ratioToBarPercent(telemetry.paperRatio).toFixed(2)}%`
    )
    el.style.setProperty(
      "--prism-obsidian-bar",
      `${ratioToBarPercent(telemetry.obsidianRatio).toFixed(2)}%`
    )
    el.style.setProperty(
      "--prism-threshold-pos",
      `${ratioToBarPercent(contrastFloor).toFixed(2)}%`
    )
    el.style.setProperty(
      "--prism-tick-aa-large",
      `${ratioToBarPercent(3.0).toFixed(2)}%`
    )
    el.style.setProperty(
      "--prism-tick-aa",
      `${ratioToBarPercent(4.5).toFixed(2)}%`
    )
    el.style.setProperty(
      "--prism-tick-aaa",
      `${ratioToBarPercent(7.0).toFixed(2)}%`
    )
    el.style.setProperty(
      "--prism-before-hex",
      lastRepair ? lastRepair.beforeHex : telemetry.hex
    )
    for (const step of ramp) {
      el.style.setProperty(`--prism-ramp-${step.step}`, step.hex)
      el.style.setProperty(`--prism-ramp-ink-${step.step}`, step.ink)
    }
  }, [telemetry, contrastFloor, lastRepair, ramp])

  const stopDemo = useCallback((phaseLabel = "Stopped") => {
    const state = demoStateRef.current
    state.active = false
    if (state.rafId) {
      window.cancelAnimationFrame(state.rafId)
      state.rafId = 0
    }
    for (const timer of state.timers) {
      window.clearTimeout(timer)
    }
    state.timers = []
    if (state.abortController) {
      state.abortController.abort()
      state.abortController = null
    }
    setPlaying(false)
    setDemoPhase(phaseLabel)
  }, [])

  useEffect(() => {
    return () => {
      const state = demoStateRef.current
      state.active = false
      if (state.rafId) window.cancelAnimationFrame(state.rafId)
      for (const timer of state.timers) window.clearTimeout(timer)
      if (state.abortController) state.abortController.abort()
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current)
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const applyColorState = useCallback(
    (nextValue: string, flushImmediate = false) => {
      const normalized = normalizeHex(nextValue, hexRef.current)
      hexRef.current = normalized
      if (flushImmediate) {
        try {
          flushSync(() => setHex(normalized))
        } catch {
          setHex(normalized)
        }
      } else {
        setHex(normalized)
      }
    },
    []
  )

  const handlePickerChange = useCallback(
    (nextValue: string, details: ColorPickerValueChangeDetails) => {
      const isAgent = details.source === "agent"
      const isProgrammatic = details.reason === "imperative"
      if (!isAgent && !isProgrammatic && demoStateRef.current.active) {
        stopDemo("Manual Override")
      }
      if (!isAgent && !isProgrammatic) {
        setLastRepair(null)
        setRepairPulse(false)
      }
      applyColorState(nextValue, isAgent)
    },
    [applyColorState, stopDemo]
  )

  const handleFloorChange = useCallback((nextValue: number) => {
    const clamped = Math.max(3.0, Math.min(12.0, Math.round(nextValue * 10) / 10))
    setContrastFloor(clamped)
  }, [])

  const runAgentAutoFix = useCallback(
    async (
      sourceHex = hexRef.current,
      targetSurface = surfaceRef.current,
      targetFloor = floorRef.current,
      signal?: AbortSignal
    ) => {
      if (!activeAgent) return null
      const minTarget = Math.max(7.0, targetFloor)
      const repair = solveAccessibleHex(sourceHex, targetSurface, minTarget)
      const startedAt = performance.now()
      const result = await activeAgent.act(
        {
          steps: [
            {
              ref: "Spectral Color",
              action: "setValue",
              args: [repair.afterHex],
            },
          ],
        },
        signal ? { signal } : undefined
      )
      if (signal?.aborted) return null
      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))

      if (result.ok) {
        applyColorState(repair.afterHex, true)
        setLastRepair(repair)
        setRepairPulse(true)
        if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current)
        pulseTimerRef.current = window.setTimeout(() => {
          pulseTimerRef.current = 0
          setRepairPulse(false)
        }, 2600)
      }

      setAgentLog({
        ok: result.ok,
        elapsedMs,
        command: `agent.act("Spectral Color", "setValue", ["${repair.afterHex}"])`,
        detail: result.ok
          ? repair.alreadyCompliant
            ? `Verified ${repair.afterRatio.toFixed(2)}:1 AAA · 0 ΔEOK`
            : `${repair.beforeRatio.toFixed(2)}:1 → ${repair.afterRatio.toFixed(2)}:1 AAA · ΔEOK ${repair.deltaE.toFixed(2)}`
          : result.error?.message ?? "Agent step failed",
      })
      return { repair, result }
    },
    [activeAgent, applyColorState]
  )

  const handleManualAutoFix = useCallback(async () => {
    if (demoStateRef.current.active) {
      stopDemo("Agent Override")
    }
    await runAgentAutoFix(hexRef.current, surfaceRef.current, floorRef.current)
  }, [runAgentAutoFix, stopDemo])

  const startDemo = useCallback(() => {
    stopDemo("Starting")
    const state = demoStateRef.current
    state.active = true
    setAuditSurface("paper")
    surfaceRef.current = "paper"
    setContrastFloor(DEFAULT_CONTRAST_FLOOR)
    floorRef.current = DEFAULT_CONTRAST_FLOOR
    setLastRepair(null)
    setRepairPulse(false)
    setPlaying(true)
    setDemoPhase(DEMO_SEGMENTS[0].label)

    const startedAt = performance.now()
    const pushColor = (nextHex: string) => {
      pickerController.setValue(nextHex, { reason: "imperative" })
      applyColorState(nextHex)
    }

    pushColor(DEMO_SEGMENTS[0].fromHex)

    const tick = (now: number) => {
      if (!state.active) return
      const elapsed = now - startedAt
      if (elapsed >= DEMO_FIX_MS) {
        state.rafId = 0
        return
      }
      for (const segment of DEMO_SEGMENTS) {
        if (elapsed >= segment.startMs && elapsed <= segment.endMs) {
          const progress = easeOutCubic(
            (elapsed - segment.startMs) / (segment.endMs - segment.startMs)
          )
          pushColor(interpolateOklchHex(segment.fromHex, segment.toHex, progress))
          break
        }
      }
      state.rafId = window.requestAnimationFrame(tick)
    }
    state.rafId = window.requestAnimationFrame(tick)

    for (const segment of DEMO_SEGMENTS) {
      const startTimer = window.setTimeout(() => {
        if (!state.active) return
        setDemoPhase(segment.label)
      }, segment.startMs)

      const settleTimer = window.setTimeout(() => {
        if (!state.active) return
        pushColor(segment.toHex)
      }, segment.endMs)

      state.timers.push(startTimer, settleTimer)
    }

    const fixTimer = window.setTimeout(() => {
      if (!state.active) return
      setDemoPhase("04/04 · Agent AAA Auto-Fix")
      const abortController = new AbortController()
      state.abortController = abortController
      void runAgentAutoFix(
        DEMO_TRAP_HEX,
        "paper",
        DEFAULT_CONTRAST_FLOOR,
        abortController.signal
      ).then((outcome) => {
        if (!state.active || !outcome) return
        setDemoPhase(
          `AAA Repaired · ${outcome.repair.afterRatio.toFixed(2)}:1`
        )
      })
    }, DEMO_FIX_MS)

    const endTimer = window.setTimeout(() => {
      if (!state.active) return
      stopDemo("AAA Verified")
    }, DEMO_END_MS)

    state.timers.push(fixTimer, endTimer)
  }, [applyColorState, pickerController, runAgentAutoFix, stopDemo])

  const handleTogglePlay = useCallback(() => {
    if (playing) {
      stopDemo("Stopped")
    } else {
      startDemo()
    }
  }, [playing, startDemo, stopDemo])

  const handleSelectTone = useCallback(
    (toneHex: string) => {
      if (demoStateRef.current.active) {
        stopDemo("Tone Sampled")
      }
      setLastRepair(null)
      setRepairPulse(false)
      pickerController.setValue(toneHex, { reason: "imperative" })
      applyColorState(toneHex)
    },
    [applyColorState, pickerController, stopDemo]
  )

  const handleSelectSurface = useCallback((nextSurface: AuditSurface) => {
    setAuditSurface(nextSurface)
    setLastRepair(null)
    setRepairPulse(false)
  }, [])

  const handleCopyTokens = useCallback(async () => {
    const snippet = buildCssTokenSnippet(telemetry, ramp)
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      try {
        await navigator.clipboard.writeText(snippet)
      } catch {
        // Clipboard permission denied in sandboxed contexts; confirm local token generation.
      }
    }
    setCopiedTokens(true)
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = 0
      setCopiedTokens(false)
    }, 1600)
  }, [ramp, telemetry])

  const activeSwatch = useMemo(
    () => SWISS_SWATCHES.find((item) => item.hex === telemetry.hex) ?? null,
    [telemetry.hex]
  )

  const specimenHeadingName = activeSwatch
    ? activeSwatch.name
    : lastRepair && !lastRepair.alreadyCompliant
      ? "AAA Repaired Spectrum"
      : "Custom Optical Ink"

  return (
    <div
      ref={rootRef}
      className="demo-color-prism"
      data-audit-surface={auditSurface}
      data-grade={gradeDataKey(activeGrade)}
      data-playing={playing ? "" : undefined}
      data-repaired={
        lastRepair && !lastRepair.alreadyCompliant ? "" : undefined
      }
      data-repair-pulse={repairPulse ? "" : undefined}
    >
      <div className="cp-shell">
        <header className="cp-header">
          <div className="cp-brand">
            <span className="cp-code">V04</span>
            <div className="cp-brand-copy">
              <h2 className="cp-title">Color Prism</h2>
              <span className="cp-subtitle-tag">
                OKLCH SPECTRAL INSTRUMENT · WCAG 2.1 AAA ENGINE
              </span>
            </div>
          </div>

          <div className="cp-header-actions">
            <div
              className="cp-status-pill"
              data-grade={gradeDataKey(activeGrade)}
              data-repaired={
                lastRepair && !lastRepair.alreadyCompliant ? "" : undefined
              }
              aria-live="polite"
            >
              <span className="cp-status-led" aria-hidden="true" />
              <span className="cp-status-text">
                {playing
                  ? demoPhase
                  : `${activeRatio.toFixed(2)} : 1 · ${gradeBadgeLabel(activeGrade)}`}
              </span>
            </div>

            <Button
              className="cp-play-btn"
              data-playing={playing ? "" : undefined}
              onClick={handleTogglePlay}
            >
              {playing ? <StopIcon /> : <PlayIcon />}
              <span>{playing ? "Stop" : "Play Demo"}</span>
            </Button>

            <Button
              className="cp-fix-btn"
              data-needs-fix={!meetsAaa ? "" : undefined}
              data-verified={meetsAaa ? "" : undefined}
              onClick={handleManualAutoFix}
            >
              <SparkIcon />
              <span>Agent: Fix Contrast to AAA</span>
            </Button>
          </div>
        </header>

        <div className="cp-grid">
          <section
            className="cp-deck"
            aria-label="Optical Color Picker Deck"
          >
            <div className="cp-deck-head">
              <span className="cp-eyebrow">OPTICAL INPUT · HSV / OKLCH</span>
              <span
                className="cp-gamut-pill"
                data-gamut={telemetry.inSrgbGamut ? "srgb" : "p3"}
              >
                {telemetry.inSrgbGamut ? "sRGB LOCKED" : "P3 MAPPED"}
              </span>
            </div>

            <ColorPicker
              className="cp-picker"
              aria-label="Spectral Color"
              space="hsv"
              format="hex"
              value={hex}
              onValueChange={handlePickerChange}
              controller={pickerController}
            >
              <div className="cp-area-housing">
                <ColorPickerArea className="cp-area">
                  <ColorPickerAreaThumb className="cp-area-thumb" />
                </ColorPickerArea>
              </div>

              <div className="cp-hue-block">
                <div className="cp-hue-meta">
                  <span className="cp-micro-label">HUE WAVELENGTH</span>
                  <span className="cp-mono-readout">
                    {Math.round(telemetry.oklch.h).toString().padStart(3, "0")}°
                    OKLCH
                  </span>
                </div>
                <ColorPickerSlider className="cp-hue-slider" channel="hue">
                  <ColorPickerSliderThumb className="cp-hue-thumb" />
                </ColorPickerSlider>
              </div>

              <div className="cp-input-row">
                <ColorPickerSwatch className="cp-active-swatch" />
                <div className="cp-hex-well">
                  <span className="cp-input-prefix" aria-hidden="true">
                    CSS
                  </span>
                  <ColorPickerInput
                    className="cp-hex-input"
                    aria-label="Hex or CSS color"
                  />
                </div>
                <div className="cp-oklch-triad" aria-label="OKLCH coordinates">
                  <div className="cp-coord">
                    <span className="cp-coord-k">L</span>
                    <span className="cp-coord-v">
                      {telemetry.oklch.l.toFixed(2)}
                    </span>
                  </div>
                  <div className="cp-coord">
                    <span className="cp-coord-k">C</span>
                    <span className="cp-coord-v">
                      {telemetry.oklch.c.toFixed(2)}
                    </span>
                  </div>
                  <div className="cp-coord">
                    <span className="cp-coord-k">H</span>
                    <span className="cp-coord-v">
                      {Math.round(telemetry.oklch.h)}°
                    </span>
                  </div>
                </div>
              </div>

              <div className="cp-swatch-section">
                <div className="cp-swatch-head">
                  <span className="cp-micro-label">SWISS POSTER SWATCHES</span>
                  <span className="cp-micro-hint">← → KEYS</span>
                </div>
                <ColorPickerSwatches
                  className="cp-swatches"
                  aria-label="Swiss poster swatches"
                >
                  {SWISS_SWATCHES.map((swatch) => (
                    <ColorPickerSwatchItem
                      key={swatch.id}
                      value={swatch.hex}
                      className="cp-swatch-item"
                      data-trap={swatch.id === "trap" ? "" : undefined}
                      aria-label={`${swatch.name} ${swatch.hex}`}
                    >
                      <span className="cp-swatch-cap" aria-hidden="true" />
                      <span className="cp-swatch-label">
                        {swatch.shortLabel}
                      </span>
                    </ColorPickerSwatchItem>
                  ))}
                </ColorPickerSwatches>
              </div>
            </ColorPicker>

            <div className="cp-calibration-well">
              <Field className="cp-floor-field">
                <Slider
                  className="cp-floor-slider"
                  value={contrastFloor}
                  onValueChange={handleFloorChange}
                  min={3.0}
                  max={12.0}
                  step={0.1}
                  format={{
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  }}
                >
                  <div className="cp-floor-head">
                    <FieldLabel className="cp-floor-label">
                      Target Contrast Floor
                    </FieldLabel>
                    <div className="cp-floor-readout">
                      <SliderValue className="cp-floor-value" />
                      <span className="cp-floor-unit">
                        : 1 · {contrastFloor >= 7.0 ? "AAA" : contrastFloor >= 4.5 ? "AA" : "AA-L"}
                      </span>
                    </div>
                  </div>
                  <SliderControl className="cp-slider-control">
                    <SliderTrack className="cp-slider-track">
                      <SliderIndicator className="cp-slider-indicator" />
                      <SliderThumb className="cp-slider-thumb" />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
                <div className="cp-floor-ticks" aria-hidden="true">
                  <span>3.0 AA-L</span>
                  <span>4.5 AA</span>
                  <span>7.0 AAA</span>
                  <span>12.0 MAX</span>
                </div>
              </Field>

              <div className="cp-surface-row">
                <span className="cp-micro-label">AUDIT SURFACE</span>
                <div
                  className="cp-surface-toggle"
                  role="group"
                  aria-label="Audit background surface"
                >
                  <Button
                    className="cp-surface-btn"
                    aria-pressed={auditSurface === "paper"}
                    data-active={auditSurface === "paper" ? "" : undefined}
                    onClick={() => handleSelectSurface("paper")}
                  >
                    <span
                      className="cp-surface-chip"
                      data-chip="paper"
                      aria-hidden="true"
                    />
                    Audit on Paper
                  </Button>
                  <Button
                    className="cp-surface-btn"
                    aria-pressed={auditSurface === "obsidian"}
                    data-active={auditSurface === "obsidian" ? "" : undefined}
                    onClick={() => handleSelectSurface("obsidian")}
                  >
                    <span
                      className="cp-surface-chip"
                      data-chip="obsidian"
                      aria-hidden="true"
                    />
                    Audit on Obsidian
                  </Button>
                </div>
              </div>
            </div>

            <div
              className="cp-agent-strip"
              data-ok={agentLog.ok ? "" : undefined}
            >
              <span className="cp-agent-tag">BRIDGE</span>
              <code className="cp-agent-cmd">{agentLog.command}</code>
              <span className="cp-agent-meta">{agentLog.detail}</span>
            </div>
          </section>

          <div className="cp-showcase">
            <section
              className="cp-specimen"
              data-audit-surface={auditSurface}
              aria-label="Live Swiss Editorial Specimen Card"
            >
              <div className="cp-specimen-bar">
                <div className="cp-specimen-meta">
                  <span className="cp-specimen-issue">
                    SPECIMEN 04 · {auditSurface === "paper" ? "PAPER #FFFFFF" : "OBSIDIAN #09090B"}
                  </span>
                  <code className="cp-specimen-token">
                    --prism-hex: {telemetry.hex}
                  </code>
                </div>

                <div className="cp-specimen-tools">
                  {lastRepair && !lastRepair.alreadyCompliant ? (
                    <span
                      className="cp-repaired-badge"
                      role="status"
                      aria-label="AAA auto-fix status"
                    >
                      <span className="cp-repaired-dot" aria-hidden="true" />
                      AAA AUTO-FIXED · {lastRepair.afterRatio.toFixed(2)}:1
                    </span>
                  ) : null}
                  <Button
                    className="cp-copy-btn"
                    onClick={handleCopyTokens}
                  >
                    {copiedTokens ? "Copied CSS" : "Copy CSS Tokens"}
                  </Button>
                </div>
              </div>

              <div className="cp-specimen-rule" aria-hidden="true" />

              <div className="cp-specimen-body">
                <div className="cp-specimen-copy">
                  <div className="cp-specimen-kicker-row">
                    <span className="cp-specimen-kicker">
                      {specimenHeadingName}
                    </span>
                    <span className="cp-specimen-coords">
                      {telemetry.oklchCss}
                    </span>
                  </div>

                  <h3 className="cp-specimen-headline">
                    Optical clarity in{" "}
                    <span className="cp-specimen-accent">
                      {telemetry.hex.toUpperCase()}
                    </span>{" "}
                    editorial ink.
                  </h3>

                  <p className="cp-specimen-sample">
                    Live body specimen rendered in active{" "}
                    <code>--prism-hex</code> against{" "}
                    <code>{activeSurfaceHex}</code> — measuring{" "}
                    <strong>{activeRatio.toFixed(2)} : 1</strong> (
                    {gradeBadgeLabel(activeGrade)}).
                  </p>
                </div>

                <div className="cp-specimen-widgets">
                  <div className="cp-specimen-cta-card">
                    <span className="cp-specimen-cta-label">
                      AUTO-INK SURFACE CTA
                    </span>
                    <div className="cp-specimen-cta-pill">
                      <span>Publish Palette</span>
                      <code>{telemetry.optimalInk}</code>
                    </div>
                    <span className="cp-specimen-cta-sub">
                      Ink contrast {telemetry.optimalInkRatio.toFixed(2)} : 1
                    </span>
                  </div>

                  <div className="cp-specimen-tint-card">
                    <div className="cp-tint-head">
                      <span className="cp-tint-dot" aria-hidden="true" />
                      <span className="cp-tint-title">Tonal Token Pair</span>
                    </div>
                    <p className="cp-tint-desc">
                      {lastRepair && !lastRepair.alreadyCompliant
                        ? `Repaired ${lastRepair.beforeHex} (${lastRepair.beforeRatio.toFixed(2)}:1) → ${lastRepair.afterHex} (${lastRepair.afterRatio.toFixed(2)}:1) · ΔEOK ${lastRepair.deltaE.toFixed(2)}`
                        : meetsAaa
                          ? `Passes WCAG AAA (≥ 7.0:1) on ${auditSurface === "paper" ? "Light Paper" : "Obsidian Ink"}.`
                          : `Nearest AAA candidate: ${previewRepair.afterHex} (${previewRepair.afterRatio.toFixed(2)}:1, ΔEOK ${previewRepair.deltaE.toFixed(2)}).`}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section
              className="cp-telemetry"
              aria-label="Machined WCAG Contrast Telemetry Gauge"
            >
              <div className="cp-telemetry-head">
                <div className="cp-telemetry-title-group">
                  <span className="cp-telemetry-eyebrow">
                    WCAG 2.1 CONTRAST TELEMETRY
                  </span>
                  <span className="cp-luminance-readout">
                    Y = {telemetry.luminance.toFixed(4)} · RGB(
                    {telemetry.rgb.r}, {telemetry.rgb.g}, {telemetry.rgb.b})
                  </span>
                </div>

                <div className="cp-telemetry-status-group">
                  {lastRepair && !lastRepair.alreadyCompliant ? (
                    <span className="cp-diff-pill">
                      <span className="cp-diff-before" aria-hidden="true" />
                      <span>{lastRepair.beforeRatio.toFixed(2)}:1</span>
                      <span aria-hidden="true">→</span>
                      <span className="cp-diff-after" aria-hidden="true" />
                      <span>{lastRepair.afterRatio.toFixed(2)}:1</span>
                    </span>
                  ) : null}
                  <span
                    className="cp-floor-badge"
                    data-pass={meetsFloor ? "" : undefined}
                  >
                    FLOOR {contrastFloor.toFixed(1)}:1{" "}
                    {meetsFloor ? "MET" : "BELOW"}
                  </span>
                </div>
              </div>

              <div className="cp-gauges">
                <div
                  className="cp-gauge-row"
                  data-selected={auditSurface === "paper" ? "" : undefined}
                  data-grade={gradeDataKey(telemetry.paperGrade)}
                >
                  <div className="cp-gauge-top">
                    <div className="cp-gauge-surface">
                      <span
                        className="cp-aa-chip"
                        data-bg="paper"
                        aria-hidden="true"
                      >
                        Aa
                      </span>
                      <div className="cp-gauge-surface-copy">
                        <span className="cp-gauge-surface-name">
                          Light Paper
                        </span>
                        <code className="cp-gauge-surface-hex">#ffffff</code>
                      </div>
                    </div>

                    <div className="cp-gauge-metrics">
                      <span
                        className="cp-ratio-value"
                        data-testid="paper-contrast-ratio"
                      >
                        {telemetry.paperRatio.toFixed(2)} : 1
                      </span>
                      <span
                        className="cp-grade-badge"
                        data-grade={gradeDataKey(telemetry.paperGrade)}
                        data-testid="paper-contrast-grade"
                      >
                        {gradeBadgeLabel(telemetry.paperGrade)}
                      </span>
                    </div>
                  </div>

                  <div className="cp-meter-track" aria-hidden="true">
                    <div
                      className="cp-meter-fill"
                      data-channel="paper"
                      data-grade={gradeDataKey(telemetry.paperGrade)}
                    />
                    <span className="cp-meter-tick" data-tick="aa-large" />
                    <span className="cp-meter-tick" data-tick="aa" />
                    <span className="cp-meter-tick" data-tick="aaa" />
                    <span className="cp-meter-threshold" />
                  </div>
                </div>

                <div
                  className="cp-gauge-row"
                  data-selected={auditSurface === "obsidian" ? "" : undefined}
                  data-grade={gradeDataKey(telemetry.obsidianGrade)}
                >
                  <div className="cp-gauge-top">
                    <div className="cp-gauge-surface">
                      <span
                        className="cp-aa-chip"
                        data-bg="obsidian"
                        aria-hidden="true"
                      >
                        Aa
                      </span>
                      <div className="cp-gauge-surface-copy">
                        <span className="cp-gauge-surface-name">
                          Obsidian Ink
                        </span>
                        <code className="cp-gauge-surface-hex">#09090b</code>
                      </div>
                    </div>

                    <div className="cp-gauge-metrics">
                      <span
                        className="cp-ratio-value"
                        data-testid="obsidian-contrast-ratio"
                      >
                        {telemetry.obsidianRatio.toFixed(2)} : 1
                      </span>
                      <span
                        className="cp-grade-badge"
                        data-grade={gradeDataKey(telemetry.obsidianGrade)}
                        data-testid="obsidian-contrast-grade"
                      >
                        {gradeBadgeLabel(telemetry.obsidianGrade)}
                      </span>
                    </div>
                  </div>

                  <div className="cp-meter-track" aria-hidden="true">
                    <div
                      className="cp-meter-fill"
                      data-channel="obsidian"
                      data-grade={gradeDataKey(telemetry.obsidianGrade)}
                    />
                    <span className="cp-meter-tick" data-tick="aa-large" />
                    <span className="cp-meter-tick" data-tick="aa" />
                    <span className="cp-meter-tick" data-tick="aaa" />
                    <span className="cp-meter-threshold" />
                  </div>
                </div>
              </div>

              <div className="cp-wcag-matrix">
                <div
                  className="cp-gate"
                  data-pass={activeRatio >= 4.5 ? "" : undefined}
                >
                  <span className="cp-gate-led" aria-hidden="true" />
                  <span className="cp-gate-name">AA Normal · 4.5:1</span>
                  <span className="cp-gate-state">
                    {activeRatio >= 4.5 ? "PASS" : "FAIL"}
                  </span>
                </div>
                <div
                  className="cp-gate"
                  data-pass={activeRatio >= 7.0 ? "" : undefined}
                >
                  <span className="cp-gate-led" aria-hidden="true" />
                  <span className="cp-gate-name">AAA Normal · 7.0:1</span>
                  <span className="cp-gate-state">
                    {activeRatio >= 7.0 ? "PASS" : "FAIL"}
                  </span>
                </div>
                <div
                  className="cp-gate"
                  data-pass={activeRatio >= 3.0 ? "" : undefined}
                >
                  <span className="cp-gate-led" aria-hidden="true" />
                  <span className="cp-gate-name">AA Large · 3.0:1</span>
                  <span className="cp-gate-state">
                    {activeRatio >= 3.0 ? "PASS" : "FAIL"}
                  </span>
                </div>
                <div
                  className="cp-gate"
                  data-pass={activeRatio >= 3.0 ? "" : undefined}
                >
                  <span className="cp-gate-led" aria-hidden="true" />
                  <span className="cp-gate-name">UI Optics · 3.0:1</span>
                  <span className="cp-gate-state">
                    {activeRatio >= 3.0 ? "PASS" : "FAIL"}
                  </span>
                </div>
              </div>
            </section>

            <section
              className="cp-ramp-card"
              aria-label="9-Step OKLCH Tonal Ramp"
            >
              <div className="cp-ramp-head">
                <span className="cp-eyebrow">
                  PERCEPTUAL OKLCH TONAL RAMP · 100–900
                </span>
                <span className="cp-micro-hint">
                  HUE {Math.round(telemetry.oklch.h)}° · CLICK STEP TO SAMPLE
                </span>
              </div>

              <div className="cp-ramp-grid">
                {ramp.map((step) => (
                  <Button
                    key={step.step}
                    className="cp-ramp-tile"
                    data-step={String(step.step)}
                    data-closest={step.isClosest ? "" : undefined}
                    data-aaa={step.paperRatio >= 7.0 ? "" : undefined}
                    aria-label={`Tone ${step.step}`}
                    onClick={() => handleSelectTone(step.hex)}
                  >
                    <span className="cp-ramp-num">{step.step}</span>
                    <span className="cp-ramp-hex">{step.hex}</span>
                    <span className="cp-ramp-cr">
                      {step.paperRatio.toFixed(1)}:1
                    </span>
                  </Button>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
