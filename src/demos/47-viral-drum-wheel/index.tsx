"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  AGENT_SUNSET_TARGET,
  CITY_OPTIONS,
  computeSolarHorizon,
  DEFAULT_CHRONO,
  DEMO_BEATS,
  DEMO_DURATION_MS,
  DIAL_VIEWBOX,
  HOUR_GRID_MARKS,
  HOUR_OPTIONS,
  MINUTE_OPTIONS,
  NIGHT_STARS,
  type DrumOption,
} from "./data"
import {
  createDrumWheelController,
  type DrumWheelChangeReason,
} from "./drum-wheel"
import {
  DrumWheelDecrement,
  DrumWheelIncrement,
  DrumWheelLabel,
  DrumWheelListbox,
  DrumWheelOption,
  DrumWheelRoot,
} from "./parts"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "47-viral-drum-wheel",
  number: "V10",
  title: "3D Drum Wheel · Braun Chrono",
  subtitle:
    "Three 3D cylindrical inertia scroll-picker drums with press-and-hold repeat steppers driving a machined Braun solar horizon chrono dial.",
  inspiredBy: "Braun DN 40 · iOS Picker · Teenage Engineering",
  uiSdkBehaviors: [
    "definePrimitive",
    "bindScrollPicker",
    "bindRepeat",
    "createAgent",
  ],
  agentHighlight:
    "One atomic agent.act() call spins all three cylindrical drums (City, Hour, Minute) to Zurich 19:30 and sweeps the Solar Horizon Dial to alpine sunset.",
} as const

function PlayIcon() {
  return (
    <svg
      className="dw-btn-icon"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M2.6 1.7v8.6L10.2 6 2.6 1.7Z" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg
      className="dw-btn-icon"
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
      className="dw-btn-icon"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="7" cy="7" r="2.6" />
      <path d="M7 1.5v1.6M7 10.9v1.6M1.5 7h1.6M10.9 7h1.6M3.1 3.1l1.1 1.1M9.8 9.8l1.1 1.1M10.9 3.1 9.8 4.2M4.2 9.8l-1.1 1.1" />
    </svg>
  )
}

type DrumColumnProps = {
  readonly label: string
  readonly unit: string
  readonly kind: "city" | "hour" | "minute"
  readonly value: string
  readonly options: readonly DrumOption[]
  readonly controller: ReturnType<typeof createDrumWheelController>
  readonly onValueChange: (
    next: string,
    details: ChangeDetails<DrumWheelChangeReason>
  ) => void
}

function DrumColumn({
  label,
  unit,
  kind,
  value,
  options,
  controller,
  onValueChange,
}: DrumColumnProps) {
  return (
    <DrumWheelRoot
      className="dw-column"
      data-kind={kind}
      label={label}
      items={options}
      value={value}
      onValueChange={onValueChange}
      controller={controller}
      repeatDelay={280}
      repeatInterval={70}
    >
      <div className="dw-column-head">
        <DrumWheelLabel className="dw-column-label">{label}</DrumWheelLabel>
        <span className="dw-column-unit" aria-hidden="true">
          {unit}
        </span>
      </div>

      <div className="dw-column-assembly">
        <DrumWheelDecrement className="dw-step-btn" data-dir="dec">
          <span aria-hidden="true">−</span>
        </DrumWheelDecrement>

        <div className="dw-drum-well">
          <div className="dw-drum-knurl dw-drum-knurl-start" aria-hidden="true" />
          <div className="dw-drum-knurl dw-drum-knurl-end" aria-hidden="true" />
          <div className="dw-drum-shade dw-drum-shade-top" aria-hidden="true" />
          <div className="dw-drum-shade dw-drum-shade-bottom" aria-hidden="true" />

          <DrumWheelListbox className="dw-drum-listbox">
            {options.map((item) => (
              <DrumWheelOption
                key={item.value}
                className="dw-drum-option"
                value={item.value}
                label={item.label}
                disabled={item.disabled}
              >
                <span className="dw-option-label">{item.label}</span>
                {item.secondary ? (
                  <span className="dw-option-code" aria-hidden="true">
                    {item.secondary}
                  </span>
                ) : null}
              </DrumWheelOption>
            ))}
          </DrumWheelListbox>
        </div>

        <DrumWheelIncrement className="dw-step-btn" data-dir="inc">
          <span aria-hidden="true">+</span>
        </DrumWheelIncrement>
      </div>
    </DrumWheelRoot>
  )
}

type ChoreographyStep = {
  readonly atMs: number
  readonly beatIndex?: number
  readonly city?: string
  readonly hour?: string
  readonly minute?: string
}

const CHOREOGRAPHY_STEPS: readonly ChoreographyStep[] = [
  { atMs: 0, beatIndex: 0, city: "San Francisco", hour: "09", minute: "40" },
  { atMs: 1450, city: "Tokyo" },
  { atMs: 1580, hour: "22" },
  { atMs: 1700, beatIndex: 1, minute: "15" },
  { atMs: 4100, city: "Zurich" },
  { atMs: 4230, hour: "18" },
  { atMs: 4350, beatIndex: 2, minute: "30" },
  { atMs: 6350, city: "London" },
  { atMs: 6480, hour: "13" },
  { atMs: 6600, beatIndex: 3, minute: "00" },
]

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent

  const [cityController] = useState(() => createDrumWheelController())
  const [hourController] = useState(() => createDrumWheelController())
  const [minuteController] = useState(() => createDrumWheelController())

  const [city, setCity] = useState<string>(DEFAULT_CHRONO.city)
  const [hour, setHour] = useState<string>(DEFAULT_CHRONO.hour)
  const [minute, setMinute] = useState<string>(DEFAULT_CHRONO.minute)

  const [playingDemo, setPlayingDemo] = useState(false)
  const [activeBeatIndex, setActiveBeatIndex] = useState<number>(0)
  const [spinning, setSpinning] = useState(false)
  const [agentFlash, setAgentFlash] = useState(false)
  const [statusMessage, setStatusMessage] = useState(
    "Scroll, drag, hold −/+, or run Agent Sync"
  )

  const progressBarRef = useRef<HTMLDivElement | null>(null)
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set())
  const rafRef = useRef<number | null>(null)
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const runIdRef = useRef(0)

  const telemetry = useMemo(
    () => computeSolarHorizon(city, hour, minute),
    [city, hour, minute]
  )

  const triggerSpinPulse = useCallback(() => {
    setSpinning(true)
    if (spinTimerRef.current !== null) {
      clearTimeout(spinTimerRef.current)
    }
    spinTimerRef.current = setTimeout(() => {
      spinTimerRef.current = null
      setSpinning(false)
    }, 320)
  }, [])

  const setProgressWidth = useCallback((percent: number) => {
    const clamped = Math.max(0, Math.min(100, percent))
    progressBarRef.current?.style.setProperty(
      "--demo-progress",
      `${clamped.toFixed(1)}%`
    )
  }, [])

  const clearDemoHandles = useCallback(() => {
    runIdRef.current += 1
    for (const timer of timersRef.current) {
      clearTimeout(timer)
    }
    timersRef.current.clear()
    if (rafRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const stopDemo = useCallback(
    (reasonText?: string) => {
      clearDemoHandles()
      setPlayingDemo(false)
      setProgressWidth(0)
      if (reasonText) {
        setStatusMessage(reasonText)
      }
    },
    [clearDemoHandles, setProgressWidth]
  )

  useEffect(() => {
    return () => {
      clearDemoHandles()
      if (spinTimerRef.current !== null) clearTimeout(spinTimerRef.current)
      if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current)
    }
  }, [clearDemoHandles])

  const startDemo = useCallback(() => {
    clearDemoHandles()
    const runId = runIdRef.current
    setPlayingDemo(true)
    setAgentFlash(false)
    setActiveBeatIndex(0)
    setProgressWidth(0)
    setStatusMessage(DEMO_BEATS[0].caption)

    const startedAt = performance.now()
    const tickProgress = () => {
      if (runIdRef.current !== runId) return
      const elapsed = performance.now() - startedAt
      setProgressWidth((elapsed / DEMO_DURATION_MS) * 100)
      if (elapsed < DEMO_DURATION_MS) {
        rafRef.current = requestAnimationFrame(tickProgress)
      }
    }
    if (typeof requestAnimationFrame === "function") {
      rafRef.current = requestAnimationFrame(tickProgress)
    }

    for (const step of CHOREOGRAPHY_STEPS) {
      const handle = setTimeout(() => {
        timersRef.current.delete(handle)
        if (runIdRef.current !== runId) return
        if (step.city !== undefined) setCity(step.city)
        if (step.hour !== undefined) setHour(step.hour)
        if (step.minute !== undefined) setMinute(step.minute)
        if (step.beatIndex !== undefined) {
          setActiveBeatIndex(step.beatIndex)
          setStatusMessage(DEMO_BEATS[step.beatIndex].caption)
        }
        triggerSpinPulse()
      }, step.atMs)
      timersRef.current.add(handle)
    }

    const doneHandle = setTimeout(() => {
      timersRef.current.delete(doneHandle)
      if (runIdRef.current !== runId) return
      if (rafRef.current !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      setProgressWidth(100)
      setPlayingDemo(false)
      setStatusMessage("Demo complete · London 13:00 Solar Noon")
    }, DEMO_DURATION_MS)
    timersRef.current.add(doneHandle)
  }, [clearDemoHandles, setProgressWidth, triggerSpinPulse])

  const handleToggleDemo = useCallback(() => {
    if (playingDemo) {
      stopDemo("Demo paused — drums ready for manual control")
    } else {
      startDemo()
    }
  }, [playingDemo, startDemo, stopDemo])

  const handleWheelChange = useCallback(
    (
      kind: "city" | "hour" | "minute",
      next: string,
      details: ChangeDetails<DrumWheelChangeReason>
    ) => {
      if (playingDemo && details.source !== "agent") {
        stopDemo()
      }
      if (kind === "city") setCity(next)
      if (kind === "hour") setHour(next)
      if (kind === "minute") setMinute(next)
      triggerSpinPulse()

      if (details.source === "agent") {
        return
      }
      const sourceTag =
        details.reason === "increment-press" || details.reason === "decrement-press"
          ? "Repeat step"
          : details.reason === "scroll"
            ? "Inertia scroll"
            : details.reason === "list-navigation"
              ? "Keyboard"
              : "Direct pick"
      const fieldLabel =
        kind === "city" ? "City" : kind === "hour" ? "Hour" : "Minute"
      setStatusMessage(`${sourceTag} · ${fieldLabel} → ${next}`)
    },
    [playingDemo, stopDemo, triggerSpinPulse]
  )

  const handleCityChange = useCallback(
    (next: string, details: ChangeDetails<DrumWheelChangeReason>) =>
      handleWheelChange("city", next, details),
    [handleWheelChange]
  )
  const handleHourChange = useCallback(
    (next: string, details: ChangeDetails<DrumWheelChangeReason>) =>
      handleWheelChange("hour", next, details),
    [handleWheelChange]
  )
  const handleMinuteChange = useCallback(
    (next: string, details: ChangeDetails<DrumWheelChangeReason>) =>
      handleWheelChange("minute", next, details),
    [handleWheelChange]
  )

  const handleAgentSyncSunset = useCallback(async () => {
    if (!activeAgent) return
    if (playingDemo) {
      stopDemo()
    }
    const startMs = performance.now()
    const result = await activeAgent.act({
      steps: [
        { ref: "City", action: "setValue", args: [AGENT_SUNSET_TARGET.city] },
        { ref: "Hour", action: "setValue", args: [AGENT_SUNSET_TARGET.hour] },
        { ref: "Minute", action: "setValue", args: [AGENT_SUNSET_TARGET.minute] },
      ],
    })
    const elapsedMs = Math.max(1, Math.round(performance.now() - startMs))
    if (result.ok) {
      setAgentFlash(true)
      if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current)
      flashTimerRef.current = setTimeout(() => {
        flashTimerRef.current = null
        setAgentFlash(false)
      }, 2400)
      setStatusMessage(
        `Agent synced 3 drums in 1 act() call (${elapsedMs}ms) → Zurich 19:30 Sunset`
      )
    } else {
      setStatusMessage(
        `Agent sync refused: ${result.error?.message ?? "unknown error"}`
      )
    }
  }, [activeAgent, playingDemo, stopDemo])

  const usableWidth = DIAL_VIEWBOX.width - DIAL_VIEWBOX.padX * 2
  const activeBeat = DEMO_BEATS[activeBeatIndex] ?? DEMO_BEATS[0]

  return (
    <section
      className="demo-viral-drum-wheel"
      data-sky-phase={telemetry.skyPhase}
      data-playing={playingDemo ? "" : undefined}
      data-agent-synced={agentFlash ? "" : undefined}
      aria-label="3D Drum Wheel Braun Chrono"
    >
      <div className="dw-studio-frame">
        <header className="dw-studio-bar">
          <div className="dw-brand-group">
            <span className="dw-specimen-code">V10</span>
            <h1 className="dw-specimen-title">3D Drum Wheel · Braun Chrono</h1>
            <span className="dw-model-engraving" aria-hidden="true">
              MOD. DN-40
            </span>
          </div>

          <div className="dw-bar-actions">
            <span
              className="dw-phase-pill"
              data-sky-phase={telemetry.skyPhase}
              aria-label={`Solar phase ${telemetry.skyPhaseLabel}`}
            >
              <span className="dw-phase-dot" aria-hidden="true" />
              {telemetry.skyPhaseLabel}
            </span>

            <Button
              className="dw-agent-btn"
              onClick={() => void handleAgentSyncSunset()}
            >
              <SparkIcon />
              Agent: Sync Zurich Sunset (19:30)
            </Button>

            <Button
              className="dw-play-btn"
              data-playing={playingDemo ? "" : undefined}
              onClick={handleToggleDemo}
            >
              {playingDemo ? <StopIcon /> : <PlayIcon />}
              {playingDemo ? "Stop" : "Play Demo"}
            </Button>
          </div>
        </header>

        <div className="dw-chassis">
          <span className="dw-screw dw-screw-tl" aria-hidden="true" />
          <span className="dw-screw dw-screw-tr" aria-hidden="true" />
          <span className="dw-screw dw-screw-bl" aria-hidden="true" />
          <span className="dw-screw dw-screw-br" aria-hidden="true" />

          <div
            className="dw-horizon-instrument"
            data-sky-phase={telemetry.skyPhase}
            data-night={telemetry.isNight ? "" : undefined}
          >
            <div className="dw-sky-strip">
              <div className="dw-sky-meta-row">
                <div className="dw-city-plate">
                  <span className="dw-iata-chip">{telemetry.city.code}</span>
                  <span className="dw-city-heading">{telemetry.city.label}</span>
                  <span className="dw-city-coords">{telemetry.coordText}</span>
                </div>

                <div className="dw-sun-window">
                  <span className="dw-window-item">
                    <span className="dw-window-label">RISE</span>
                    <span className="dw-window-val">{telemetry.sunriseText}</span>
                  </span>
                  <span className="dw-window-sep" aria-hidden="true" />
                  <span className="dw-window-item">
                    <span className="dw-window-label">SET</span>
                    <span className="dw-window-val">{telemetry.sunsetText}</span>
                  </span>
                  <span className="dw-window-sep" aria-hidden="true" />
                  <span className="dw-window-item">
                    <span className="dw-window-label">
                      {telemetry.celestialLabel}
                    </span>
                    <span className="dw-window-val dw-window-accent">
                      {telemetry.elevationFormatted}
                    </span>
                  </span>
                </div>
              </div>

              <svg
                className="dw-horizon-svg"
                viewBox={`0 0 ${DIAL_VIEWBOX.width} ${DIAL_VIEWBOX.height}`}
                role="img"
                aria-label={`Solar horizon arc for ${telemetry.city.label} at ${telemetry.localTime}, ${telemetry.skyPhaseLabel}, ${telemetry.celestialLabel} ${telemetry.elevationFormatted}`}
              >
                {telemetry.isNight || telemetry.skyPhase === "twilight" ? (
                  <g className="dw-stars" aria-hidden="true">
                    {NIGHT_STARS.map((star) => (
                      <circle
                        key={star.id}
                        className="dw-star-dot"
                        cx={star.x}
                        cy={star.y}
                        r={star.r}
                      />
                    ))}
                  </g>
                ) : null}

                <g className="dw-grid-lines" aria-hidden="true">
                  {HOUR_GRID_MARKS.map((mark) => {
                    const x = DIAL_VIEWBOX.padX + (mark / 24) * usableWidth
                    return (
                      <g key={mark}>
                        <line
                          className="dw-grid-tick"
                          x1={x}
                          y1={14}
                          x2={x}
                          y2={DIAL_VIEWBOX.height - 20}
                        />
                        <text
                          className="dw-grid-label"
                          x={x}
                          y={DIAL_VIEWBOX.height - 6}
                          textAnchor="middle"
                        >
                          {String(mark).padStart(2, "0")}
                        </text>
                      </g>
                    )
                  })}
                </g>

                <line
                  className="dw-horizon-line"
                  x1={DIAL_VIEWBOX.padX - 10}
                  y1={DIAL_VIEWBOX.horizonY}
                  x2={DIAL_VIEWBOX.width - DIAL_VIEWBOX.padX + 10}
                  y2={DIAL_VIEWBOX.horizonY}
                />
                <text
                  className="dw-horizon-tag"
                  x={DIAL_VIEWBOX.padX - 4}
                  y={DIAL_VIEWBOX.horizonY - 5}
                >
                  0° HORIZON
                </text>

                <circle
                  className="dw-horizon-node"
                  cx={telemetry.sunriseX}
                  cy={DIAL_VIEWBOX.horizonY}
                  r={3}
                />
                <circle
                  className="dw-horizon-node"
                  cx={telemetry.sunsetX}
                  cy={DIAL_VIEWBOX.horizonY}
                  r={3}
                />

                <path className="dw-solar-track" d={telemetry.fullCurvePath} />
                <path
                  className="dw-solar-progress"
                  d={telemetry.progressCurvePath}
                />

                <line
                  className="dw-sight-drop"
                  x1={telemetry.bodyX}
                  y1={telemetry.bodyY}
                  x2={telemetry.bodyX}
                  y2={DIAL_VIEWBOX.height - 20}
                />

                {telemetry.isNight ? (
                  <g className="dw-moon-group">
                    <circle
                      className="dw-moon-halo"
                      cx={telemetry.moonX}
                      cy={telemetry.moonY}
                      r={16}
                    />
                    <circle
                      className="dw-moon-ring"
                      cx={telemetry.moonX}
                      cy={telemetry.moonY}
                      r={10.5}
                    />
                    <path
                      className="dw-moon-crescent"
                      d={`M ${telemetry.moonX + 2.5} ${telemetry.moonY - 7.5} A 7.8 7.8 0 1 0 ${telemetry.moonX + 2.5} ${telemetry.moonY + 7.5} A 6 6 0 1 1 ${telemetry.moonX + 2.5} ${telemetry.moonY - 7.5} Z`}
                    />
                    <circle
                      className="dw-subhorizon-sun"
                      cx={telemetry.sunX}
                      cy={telemetry.sunY}
                      r={3.2}
                    />
                  </g>
                ) : (
                  <g className="dw-sun-group">
                    <circle
                      className="dw-sun-halo"
                      cx={telemetry.sunX}
                      cy={telemetry.sunY}
                      r={18}
                    />
                    <circle
                      className="dw-sun-reticle"
                      cx={telemetry.sunX}
                      cy={telemetry.sunY}
                      r={11.5}
                    />
                    <circle
                      className="dw-sun-core"
                      cx={telemetry.sunX}
                      cy={telemetry.sunY}
                      r={6.4}
                    />
                  </g>
                )}
              </svg>
            </div>

            <div className="dw-chrono-readout">
              <div className="dw-readout-left">
                <span className="dw-readout-eyebrow">LOCAL SOLAR CHRONO</span>
                <span className="dw-readout-region">
                  {telemetry.city.label} · {telemetry.city.region}
                </span>
              </div>

              <div
                className="dw-digital-clock"
                data-spinning={spinning ? "" : undefined}
                aria-live="off"
              >
                <span className="dw-clock-digits">{telemetry.localTime}</span>
              </div>

              <div className="dw-readout-right">
                <span className="dw-utc-badge">{telemetry.city.utcBadge}</span>
                <span className="dw-utc-clock">{telemetry.utcTime}</span>
              </div>
            </div>
          </div>

          <div className="dw-deck-shell">
            <div className="dw-deck-header">
              <div className="dw-braun-grille" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
              <span className="dw-deck-engraving">
                CYLINDRICAL INERTIA DRUMS · HOLD −/+ TO RAPID-SPIN
              </span>
              <span className="dw-deck-led" data-active={spinning || playingDemo || agentFlash ? "" : undefined} aria-hidden="true" />
            </div>

            <div className="dw-bezel">
              <div className="dw-sightline-rail" aria-hidden="true">
                <span className="dw-sight-marker dw-sight-marker-start" />
                <span className="dw-sight-hairline" />
                <span className="dw-sight-marker dw-sight-marker-end" />
              </div>

              <div className="dw-columns-grid">
                <DrumColumn
                  label="City"
                  unit={telemetry.city.code}
                  kind="city"
                  value={city}
                  options={CITY_OPTIONS}
                  controller={cityController}
                  onValueChange={handleCityChange}
                />

                <DrumColumn
                  label="Hour"
                  unit="24H"
                  kind="hour"
                  value={hour}
                  options={HOUR_OPTIONS}
                  controller={hourController}
                  onValueChange={handleHourChange}
                />

                <DrumColumn
                  label="Minute"
                  unit="MIN"
                  kind="minute"
                  value={minute}
                  options={MINUTE_OPTIONS}
                  controller={minuteController}
                  onValueChange={handleMinuteChange}
                />
              </div>
            </div>
          </div>

          <footer className="dw-chassis-footer">
            <div className="dw-shortcuts" aria-hidden="true">
              <span className="dw-shortcut">
                <kbd className="dw-kbd">↑</kbd>
                <kbd className="dw-kbd">↓</kbd>
                <span>Spin</span>
              </span>
              <span className="dw-shortcut">
                <kbd className="dw-kbd">Home</kbd>
                <kbd className="dw-kbd">End</kbd>
                <span>Bounds</span>
              </span>
              <span className="dw-shortcut">
                <kbd className="dw-kbd">Hold −/+</kbd>
                <span>Repeat</span>
              </span>
            </div>

            <div className="dw-status-strip">
              {playingDemo ? (
                <span className="dw-beat-chip">{activeBeat.badge}</span>
              ) : agentFlash ? (
                <span className="dw-beat-chip dw-beat-chip-agent">
                  AGENT SYNC · 3 DRUMS
                </span>
              ) : null}
              <span className="dw-status-text" role="status" aria-live="polite">
                {statusMessage}
              </span>
            </div>

            <div
              className="dw-progress-track"
              data-active={playingDemo ? "" : undefined}
              aria-hidden="true"
            >
              <div className="dw-progress-fill" ref={progressBarRef} />
            </div>
          </footer>
        </div>
      </div>
    </section>
  )
}
