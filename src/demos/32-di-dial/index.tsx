"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Collapsible, CollapsiblePanel } from "@ui-sdk/react/collapsible"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import {
  computeOpticalCssVars,
  DEFAULT_OPTICS,
  DEMO_PHASES,
  DIAL_PARAMS,
  EXPOSURE_METER_STOPS,
  formatDepthOfField,
  formatShutterEquivalent,
  getDialParamSpec,
  GRAYSCALE_PATCHES,
  IRIS_BLADE_INDICES,
  snapParamValue,
  type DialParamId,
  type OpticsValues,
} from "./data"
import {
  createDialIslandController,
  type DialChangeReason,
} from "./dial-island"
import {
  DialIslandPanel,
  DialIslandRoot,
  DialIslandRuler,
  DialIslandShell,
  DialIslandTrigger,
} from "./parts"
import "./styles.css"

export const meta = {
  id: "32-di-dial",
  number: "I10",
  title: "Dynamic Island · Jog-Wheel Dial",
  subtitle:
    "Machined obsidian Dynamic Island that expands from a crisp EV readout pill into a horizontal fine-tick jog-wheel ruler with International Orange needle, elastic overscroll, and a live monochrome optical viewfinder studio directly beneath.",
  inspiredBy: "Apple Camera Control · Leica · Teenage Engineering",
  uiSdkBehaviors: [
    "definePrimitive (dial-island)",
    "role=slider jog-wheel",
    "Collapsible (reveals: true)",
    "SegmentedControl",
    "Button",
    "createAgent",
  ],
  agentHighlight:
    "Expands the Dynamic Island jog-wheel, switches optical parameters, scrubs Exposure/Aperture/Warmth, runs Play Demo, and penetrates the collapsed island via reveals: true in a single agent.act() call.",
} as const

function MiniIrisIcon() {
  return (
    <svg
      className="dd-pill-lens"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      aria-hidden="true"
    >
      <circle cx="10" cy="10" r="7.5" />
      <circle cx="10" cy="10" r="2.7" />
      <path d="M10 2.5 12.6 8.2M16.5 6.2 11.4 9.5M16.5 13.8 10.6 12.5M10 17.5 7.4 11.8M3.5 13.8 8.6 10.5M3.5 6.2 9.4 7.5" />
    </svg>
  )
}

function ChevronDownIcon() {
  return (
    <svg
      className="dd-pill-chevron"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m4.25 6.25 3.75 3.75 3.75-3.75" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4.2 4.2 11.8 11.8M11.8 4.2 4.2 11.8" />
    </svg>
  )
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [localAgent] = useState(() => (externalAgent ? null : createAgent()))
  void localAgent

  const [dialController] = useState(() => createDialIslandController())
  const containerRef = useRef<HTMLDivElement | null>(null)
  const irisClipId = useId()

  const [expanded, setExpanded] = useState(false)
  const [param, setParam] = useState<DialParamId>("exposure")
  const paramRef = useRef<DialParamId>("exposure")
  paramRef.current = param
  const [optics, setOptics] = useState<OpticsValues>(() => ({
    ...DEFAULT_OPTICS,
  }))
  const [playingDemo, setPlayingDemo] = useState(false)
  const [demoPhaseIndex, setDemoPhaseIndex] = useState<number>(0)
  const [scrubbing, setScrubbing] = useState(false)
  const [overscrollLabel, setOverscrollLabel] = useState<string>("")

  const demoRunIdRef = useRef(0)
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set())
  const rafIdRef = useRef<number | null>(null)

  const activeSpec = useMemo(() => getDialParamSpec(param), [param])
  const activeValue = optics[param]

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const vars = computeOpticalCssVars(optics)
    for (const [key, val] of Object.entries(vars)) {
      el.style.setProperty(key, val)
    }
  }, [optics])

  const clearChoreographyHandles = useCallback(() => {
    demoRunIdRef.current += 1
    for (const timer of timersRef.current) {
      clearTimeout(timer)
    }
    timersRef.current.clear()
    if (rafIdRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
  }, [])

  const stopChoreography = useCallback(() => {
    clearChoreographyHandles()
    setPlayingDemo(false)
    setDemoPhaseIndex(0)
  }, [clearChoreographyHandles])

  useEffect(() => {
    return () => {
      clearChoreographyHandles()
    }
  }, [clearChoreographyHandles])

  const startChoreography = useCallback(() => {
    clearChoreographyHandles()
    const runId = demoRunIdRef.current
    setPlayingDemo(true)
    setDemoPhaseIndex(1)

    const wait = (ms: number) =>
      new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => {
          timersRef.current.delete(timer)
          resolve(demoRunIdRef.current === runId)
        }, ms)
        timersRef.current.add(timer)
      })

    const sweepParam = (
      targetParam: DialParamId,
      from: number,
      to: number,
      durationMs: number
    ) =>
      new Promise<boolean>((resolve) => {
        const spec = getDialParamSpec(targetParam)
        const startTime = Date.now()
        setOptics((prev) => ({
          ...prev,
          [targetParam]: snapParamValue(spec, from),
        }))

        const stepFrame = () => {
          if (demoRunIdRef.current !== runId) {
            resolve(false)
            return
          }
          const elapsed = Date.now() - startTime
          const progress = Math.min(1, elapsed / durationMs)
          const eased = easeInOutCubic(progress)
          const current = snapParamValue(spec, from + (to - from) * eased)
          setOptics((prev) =>
            prev[targetParam] === current
              ? prev
              : { ...prev, [targetParam]: current }
          )
          if (progress < 1) {
            rafIdRef.current = requestAnimationFrame(stepFrame)
          } else {
            rafIdRef.current = null
            resolve(true)
          }
        }

        rafIdRef.current = requestAnimationFrame(stepFrame)
      })

    const run = async () => {
      setExpanded(false)
      setParam("exposure")
      setOptics({ ...DEFAULT_OPTICS })
      setDemoPhaseIndex(1)
      if (!(await wait(550))) return

      setDemoPhaseIndex(2)
      setExpanded(true)
      setOptics((prev) => ({ ...prev, exposure: -1.5 }))
      if (!(await wait(550))) return

      setDemoPhaseIndex(3)
      if (!(await sweepParam("exposure", -1.5, 1.8, 1750))) return
      if (!(await wait(240))) return

      setDemoPhaseIndex(4)
      setParam("aperture")
      if (!(await sweepParam("aperture", 1.4, 8.0, 1850))) return
      if (!(await wait(240))) return

      setDemoPhaseIndex(5)
      setParam("warmth")
      if (!(await sweepParam("warmth", 3200, 6400, 1750))) return
      if (!(await wait(280))) return

      setDemoPhaseIndex(6)
      setExpanded(false)
      if (!(await wait(450))) return

      if (demoRunIdRef.current === runId) {
        setPlayingDemo(false)
        setDemoPhaseIndex(0)
      }
    }

    void run()
  }, [clearChoreographyHandles])

  const commitState = <T,>(
    source: string,
    setter: (next: T) => void,
    next: T
  ) => {
    if (source === "agent") {
      try {
        flushSync(() => setter(next))
        return
      } catch {
        // Fallback when already inside a React commit.
      }
    }
    setter(next)
  }

  const handleExpandedChange = useCallback(
    (next: boolean, details: ChangeDetails<DialChangeReason>) => {
      commitState(details.source, setExpanded, next)
    },
    []
  )

  const handleParamChange = useCallback(
    (next: DialParamId, details: ChangeDetails<DialChangeReason>) => {
      paramRef.current = next
      commitState(details.source, setParam, next)
    },
    []
  )

  const handleValueChange = useCallback(
    (next: number, details: ChangeDetails<DialChangeReason>) => {
      const update = (prev: OpticsValues): OpticsValues => {
        const currentParam = paramRef.current
        const spec = getDialParamSpec(currentParam)
        const snapped = snapParamValue(spec, next)
        if (prev[currentParam] === snapped) return prev
        return { ...prev, [currentParam]: snapped }
      }
      if (details.source === "agent") {
        try {
          flushSync(() => setOptics(update))
          return
        } catch {
          // Fallback when already inside a React commit.
        }
      }
      setOptics(update)
    },
    []
  )

  const handleValuesChange = useCallback(
    (nextValues: OpticsValues, details: ChangeDetails<DialChangeReason>) => {
      commitState(details.source, setOptics, nextValues)
    },
    []
  )

  const handleReset = useCallback(() => {
    stopChoreography()
    const handled = dialController.resetOptics({ reason: "reset" })
    if (!handled) {
      setOptics({ ...DEFAULT_OPTICS })
    }
  }, [dialController, stopChoreography])

  const handleTogglePlay = useCallback(() => {
    if (playingDemo) {
      if (!dialController.stopDemo()) {
        stopChoreography()
      }
    } else {
      if (!dialController.playDemo()) {
        startChoreography()
      }
    }
  }, [dialController, playingDemo, startChoreography, stopChoreography])

  const handleQuickInspect = useCallback(
    (targetParam: DialParamId) => {
      if (playingDemo) {
        stopChoreography()
      }
      setParam(targetParam)
      setExpanded(true)
    },
    [playingDemo, stopChoreography]
  )

  useEffect(() => {
    const rootEl = containerRef.current?.querySelector(
      '[data-slot="dial-island"]'
    )
    if (!rootEl) return
    const syncAttrs = () => {
      setScrubbing(rootEl.hasAttribute("data-scrubbing"))
      const edge = rootEl.getAttribute("data-overscroll")
      setOverscrollLabel(
        edge === "min" ? "MIN LIMIT" : edge === "max" ? "MAX LIMIT" : ""
      )
    }
    syncAttrs()
    const observer = new MutationObserver(syncAttrs)
    observer.observe(rootEl, {
      attributes: true,
      attributeFilter: ["data-scrubbing", "data-overscroll"],
    })
    return () => observer.disconnect()
  }, [])

  const activePhase = DEMO_PHASES.find((phase) => phase.index === demoPhaseIndex)

  return (
    <div
      ref={containerRef}
      className="demo-di-dial"
      data-param={param}
      data-expanded={expanded ? "" : undefined}
      data-playing-demo={playingDemo ? "" : undefined}
      data-scrubbing={scrubbing ? "" : undefined}
    >
      <div className="dd-frame">
        <header className="dd-topbar">
          <div className="dd-brand">
            <span className="dd-badge">I10</span>
            <h1 className="dd-title">Dynamic Island · Jog-Wheel Dial</h1>
            <span className="dd-spec-tag">TE Field × Leica Optics</span>
          </div>

          <div className="dd-actions">
            <span className="dd-status-chip" aria-live="polite">
              <span className="dd-status-dot" aria-hidden="true" />
              {activePhase
                ? `${activePhase.index}/6 · ${activePhase.caption}`
                : activeSpec.formatCompact(activeValue)}
            </span>

            <Button
              className="dd-btn dd-play-btn"
              data-playing={playingDemo ? "" : undefined}
              onClick={handleTogglePlay}
            >
              {playingDemo ? "■ Stop Demo" : "▶ Play Demo"}
            </Button>

            <Button className="dd-btn" onClick={handleReset}>
              Reset Optics
            </Button>
          </div>
        </header>

        <section className="dd-desk" aria-label="Optical Jog-Wheel Hardware Desk">
          <DialIslandRoot
            aria-label="Jog-Wheel Dial Island"
            className="dd-island-root"
            controller={dialController}
            expanded={expanded}
            onExpandedChange={handleExpandedChange}
            param={param}
            onParamChange={handleParamChange}
            value={activeValue}
            onValueChange={handleValueChange}
            values={optics}
            onValuesChange={handleValuesChange}
            playingDemo={playingDemo}
            onDemoPlay={startChoreography}
            onDemoStop={stopChoreography}
          >
            <DialIslandShell className="dd-island-shell">
              <DialIslandTrigger
                className="dd-pill-trigger"
                aria-label="Expand Optics Jog-Wheel"
              >
                <span className="dd-pill-left">
                  <MiniIrisIcon />
                  <span className="dd-pill-tag">{activeSpec.shortLabel}</span>
                </span>
                <span className="dd-pill-right">
                  <span className="dd-pill-dot" aria-hidden="true" />
                  <span className="dd-pill-readout">
                    {activeSpec.formatCompact(activeValue)}
                  </span>
                  <ChevronDownIcon />
                </span>
              </DialIslandTrigger>

              <Collapsible
                aria-label="Jog-Wheel Controls Drawer"
                className="dd-collapsible"
                open={expanded}
                onOpenChange={(next, details) => {
                  commitState(details.source, setExpanded, next)
                }}
              >
                <CollapsiblePanel className="dd-collapsible-panel">
                  <DialIslandPanel
                    className="dd-panel"
                    aria-label="Jog-Wheel Optical Controls"
                  >
                    <div className="dd-panel-head">
                      <SegmentedControl
                        aria-label="Optical Parameter"
                        className="dd-param-seg"
                        value={param}
                        onValueChange={(next, details) => {
                          if (!next) return
                          if (playingDemo && details.source !== "programmatic") {
                            stopChoreography()
                          }
                          const nextId = next as DialParamId
                          paramRef.current = nextId
                          commitState(details.source, setParam, nextId)
                        }}
                      >
                        <SegmentedControlIndicator className="dd-param-indicator" />
                        {DIAL_PARAMS.map((spec) => (
                          <SegmentedControlItem
                            key={spec.id}
                            value={spec.id}
                            className="dd-param-item"
                          >
                            {spec.label}
                          </SegmentedControlItem>
                        ))}
                      </SegmentedControl>

                      <Button
                        className="dd-collapse-btn"
                        aria-label="Collapse Dial"
                        onClick={() => {
                          if (playingDemo) stopChoreography()
                          setExpanded(false)
                        }}
                      >
                        <CloseIcon />
                      </Button>
                    </div>

                    <div className="dd-readout-row">
                      <div className="dd-readout-meta">
                        <span className="dd-readout-kicker">
                          {activeSpec.hudTitle}
                        </span>
                        <span className="dd-readout-step">
                          {activeSpec.stepHint}
                        </span>
                      </div>
                      <span className="dd-readout-value">
                        {activeSpec.formatReadout(activeValue)}
                      </span>
                    </div>

                    <DialIslandRuler
                      className="dd-ruler"
                      aria-label={`${activeSpec.label} Jog-Wheel Ruler`}
                    >
                      <div className="dd-ruler-viewport" aria-hidden="true">
                        <div className="dd-ruler-track">
                          {activeSpec.ticks.map((tick) => (
                            <span
                              key={`${activeSpec.id}-${tick.index}`}
                              className="dd-tick"
                              data-kind={tick.kind}
                              data-active={
                                tick.value === activeValue ? "" : undefined
                              }
                            >
                              {tick.label ? (
                                <span className="dd-tick-label">{tick.label}</span>
                              ) : null}
                              <span className="dd-tick-bar" />
                            </span>
                          ))}
                        </div>
                      </div>
                      <span className="dd-needle" aria-hidden="true" />
                    </DialIslandRuler>

                    <div className="dd-panel-foot">
                      <span>DRAG RULER · WHEEL · ← → KEYS</span>
                      {overscrollLabel ? (
                        <span className="dd-overscroll-tag">{overscrollLabel}</span>
                      ) : (
                        <span>
                          {activeSpec.formatCompact(activeSpec.min)} —{" "}
                          {activeSpec.formatCompact(activeSpec.max)}
                        </span>
                      )}
                    </div>
                  </DialIslandPanel>
                </CollapsiblePanel>
              </Collapsible>
            </DialIslandShell>
          </DialIslandRoot>

          <article
            className="dd-viewfinder-card"
            aria-label="Optical Studio Viewfinder"
          >
            <header className="dd-vf-bezel">
              <span className="dd-vf-lens-id">
                <span className="dd-leica-dot" aria-hidden="true" />
                SUMMILUX-M 35mm · MONOCHROM STUDIO
              </span>
              <span className="dd-vf-tech">
                {formatShutterEquivalent(optics.exposure)} · ISO 400 ·{" "}
                {getDialParamSpec("aperture").formatCompact(optics.aperture)} ·{" "}
                {getDialParamSpec("warmth").formatCompact(optics.warmth)}
              </span>
            </header>

            <div className="dd-vf-body">
              <div className="dd-optical-gate">
                <div className="dd-scene-layer" aria-hidden="true">
                  <div className="dd-scene-bg-blur">
                    <svg
                      className="dd-scene-svg"
                      viewBox="0 0 460 300"
                      preserveAspectRatio="xMidYMid slice"
                    >
                      <defs>
                        <linearGradient
                          id="di-sky-grad"
                          x1="0"
                          y1="0"
                          x2="1"
                          y2="1"
                        >
                          <stop offset="0%" stopColor="#d8d6cf" />
                          <stop offset="55%" stopColor="#777672" />
                          <stop offset="100%" stopColor="#1e1e20" />
                        </linearGradient>
                        <linearGradient
                          id="di-monolith-grad"
                          x1="0"
                          y1="0"
                          x2="1"
                          y2="1"
                        >
                          <stop offset="0%" stopColor="#f2f1ec" />
                          <stop offset="48%" stopColor="#8f8e89" />
                          <stop offset="100%" stopColor="#202024" />
                        </linearGradient>
                      </defs>
                      <rect width="460" height="300" fill="url(#di-sky-grad)" />
                      <circle cx="348" cy="72" r="46" fill="#f7f6f2" opacity="0.72" />
                      <circle cx="110" cy="86" r="24" fill="#d4d3cd" opacity="0.34" />
                      <rect
                        x="38"
                        y="112"
                        width="112"
                        height="188"
                        fill="#353538"
                        opacity="0.78"
                      />
                      <rect
                        x="286"
                        y="94"
                        width="136"
                        height="206"
                        fill="#26262a"
                        opacity="0.82"
                      />
                      <polygon
                        points="0,236 460,214 460,300 0,300"
                        fill="#19191c"
                      />
                    </svg>
                  </div>

                  <div className="dd-scene-subject">
                    <svg
                      className="dd-scene-svg"
                      viewBox="0 0 460 300"
                      preserveAspectRatio="xMidYMid slice"
                    >
                      <defs>
                        <linearGradient
                          id="di-monolith-grad"
                          x1="0"
                          y1="0"
                          x2="1"
                          y2="1"
                        >
                          <stop offset="0%" stopColor="#f2f1ec" />
                          <stop offset="48%" stopColor="#8f8e89" />
                          <stop offset="100%" stopColor="#202024" />
                        </linearGradient>
                        <radialGradient
                          id="di-sphere-grad"
                          cx="36%"
                          cy="30%"
                          r="68%"
                        >
                          <stop offset="0%" stopColor="#ffffff" />
                          <stop offset="42%" stopColor="#a7a6a1" />
                          <stop offset="84%" stopColor="#2c2c30" />
                          <stop offset="100%" stopColor="#101012" />
                        </radialGradient>
                      </defs>
                      <polygon
                        points="162,256 230,86 298,256"
                        fill="url(#di-monolith-grad)"
                        stroke="rgba(255,255,255,0.28)"
                        strokeWidth="1"
                      />
                      <circle
                        cx="230"
                        cy="152"
                        r="42"
                        fill="url(#di-sphere-grad)"
                        stroke="rgba(255,255,255,0.22)"
                        strokeWidth="1"
                      />
                      <line
                        x1="90"
                        y1="256"
                        x2="370"
                        y2="256"
                        stroke="rgba(255,255,255,0.24)"
                        strokeWidth="1"
                      />
                    </svg>
                  </div>
                </div>

                <div className="dd-temp-warm" aria-hidden="true" />
                <div className="dd-temp-cool" aria-hidden="true" />
                <div className="dd-lens-vignette" aria-hidden="true" />

                <div className="dd-reticle-overlay">
                  <div className="dd-reticle-top">
                    <span>AF-S · RANGEFINDER</span>
                    <span>
                      {getDialParamSpec("exposure").formatCompact(
                        optics.exposure
                      )}
                    </span>
                  </div>

                  <div className="dd-reticle-center" aria-hidden="true">
                    <span className="dd-reticle-h" />
                    <span className="dd-reticle-v" />
                    <span className="dd-reticle-ring" />
                    <span className="dd-reticle-dot" />
                  </div>

                  <div className="dd-vf-hud">
                    <div className="dd-ev-meter">
                      <div className="dd-ev-scale">
                        {EXPOSURE_METER_STOPS.map((stop) => (
                          <span key={stop.id}>{stop.label}</span>
                        ))}
                      </div>
                      <div className="dd-ev-rail">
                        <span className="dd-ev-pip" />
                      </div>
                    </div>

                    <div className="dd-zone-wedge" aria-hidden="true">
                      {GRAYSCALE_PATCHES.map((zone) => (
                        <span
                          key={zone}
                          className="dd-zone-chip"
                          data-zone={zone}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="dd-instrument-col">
                <div className="dd-iris-module">
                  <svg
                    className="dd-iris-svg"
                    viewBox="0 0 160 160"
                    role="img"
                    aria-label={`Aperture iris at ${getDialParamSpec("aperture").formatCompact(optics.aperture)}`}
                  >
                    <defs>
                      <radialGradient
                        id="di-iris-glass-grad"
                        cx="42%"
                        cy="36%"
                        r="64%"
                      >
                        <stop offset="0%" stopColor="#f5f5f2" />
                        <stop offset="56%" stopColor="#94949a" />
                        <stop offset="100%" stopColor="#26262b" />
                      </radialGradient>
                      <clipPath id={irisClipId}>
                        <circle cx="80" cy="80" r="54" />
                      </clipPath>
                    </defs>

                    <circle className="dd-iris-outer" cx="80" cy="80" r="74" />
                    <circle
                      className="dd-iris-inner-ring"
                      cx="80"
                      cy="80"
                      r="60"
                    />

                    <g clipPath={`url(#${irisClipId})`}>
                      <circle
                        className="dd-iris-glass"
                        cx="80"
                        cy="80"
                        r="54"
                      />
                      {IRIS_BLADE_INDICES.map((bladeIdx) => (
                        <g
                          key={bladeIdx}
                          className="dd-iris-slot"
                          data-blade={bladeIdx}
                        >
                          <path
                            className="dd-iris-blade"
                            d="M 80 26 L 171.4 66.7 L 185.6 3.5 L 144.2 -45.3 Z"
                          />
                        </g>
                      ))}
                    </g>

                    <circle
                      className="dd-iris-bezel-ring"
                      cx="80"
                      cy="80"
                      r="54"
                    />
                  </svg>

                  <div className="dd-iris-caption">
                    <span>9-BLADE IRIS</span>
                    <span className="dd-iris-stop">
                      {getDialParamSpec("aperture").formatCompact(
                        optics.aperture
                      )}{" "}
                      · DoF {formatDepthOfField(optics.aperture)}
                    </span>
                  </div>
                </div>

                <div className="dd-telemetry-grid" data-agent-hidden="">
                  {DIAL_PARAMS.map((spec) => (
                    <button
                      key={spec.id}
                      type="button"
                      className="dd-telemetry-cell"
                      data-active={param === spec.id ? "" : undefined}
                      onClick={() => handleQuickInspect(spec.id)}
                    >
                      <span className="dd-telemetry-kicker">
                        {spec.shortLabel}
                      </span>
                      <span className="dd-telemetry-val">
                        {spec.formatCompact(optics[spec.id])}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="dd-kelvin-bar">
                  <div className="dd-kelvin-head">
                    <span>2800K TUNGSTEN</span>
                    <span>
                      {getDialParamSpec("warmth").formatCompact(optics.warmth)}
                    </span>
                    <span>7600K SHADE</span>
                  </div>
                  <div className="dd-kelvin-track" aria-hidden="true">
                    <span className="dd-kelvin-marker" />
                  </div>
                </div>
              </div>
            </div>

            <footer className="dd-vf-footer">
              <div className="dd-phase-strip" aria-label="Demo sequence phases">
                {DEMO_PHASES.map((phase) => (
                  <span
                    key={phase.id}
                    className="dd-phase-pip"
                    data-current={
                      demoPhaseIndex === phase.index ? "" : undefined
                    }
                    data-done={
                      demoPhaseIndex > phase.index ? "" : undefined
                    }
                  >
                    {phase.shortLabel}
                  </span>
                ))}
              </div>
              <span className="dd-foot-hint">
                Click pill to expand · Drag or scroll ruler · Esc to collapse
              </span>
            </footer>
          </article>
        </section>
      </div>
    </div>
  )
}
