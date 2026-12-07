"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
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
  useRef,
  useState,
  type MutableRefObject,
} from "react"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  DEFAULT_ACTIVE_APP,
  DEFAULT_DOCK_ORDER,
  DEFAULT_MAGNIFICATION,
  DEFAULT_RUNNING_APPS,
  DEMO_PHASE_LABELS,
  DOCK_APP_BY_ID,
  DOCK_APPS,
  MAX_MAGNIFICATION,
  MIN_MAGNIFICATION,
  type DemoPhaseId,
  type DockAppId,
} from "./data"
import { DockAppIcon } from "./icons"
import {
  createMagneticDockController,
  type MagneticDockLaunchReason,
  type MagneticDockOrderReason,
} from "./magnetic-dock"
import {
  MagneticDockIndicator,
  MagneticDockItem,
  MagneticDockRoot,
  MagneticDockTooltip,
} from "./parts"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "46-viral-magnetic-dock",
  number: "V09",
  title: "Magnetic Dock · Gaussian Reorder",
  subtitle:
    "Frosted-obsidian macOS dock with 60fps Gaussian wave magnification, neighbor-parting layout physics, 3-hop launch bounce, and live drag-to-reorder.",
  inspiredBy: "macOS Dock · Rauno Freiberg Craft",
  uiSdkBehaviors: [
    "definePrimitive",
    "createReorder",
    "createRovingFocus",
    "Slider",
    "createAgent",
  ],
  agentHighlight:
    "Exposes launchApp, quitApp, toggleApp, moveApp, setOrder, and resetDock on magnetic-dock so agent.act() can reorder icons and bounce-launch apps in one call.",
}

const DOCK_ITEMS = DOCK_APPS.map((app) => ({
  value: app.id,
  label: app.label,
}))

function formatMagnification(value: number): string {
  return `${value.toFixed(2)}×`
}

function easeInOutSine(t: number): number {
  const clamped = Math.max(0, Math.min(1, t))
  return -(Math.cos(Math.PI * clamped) - 1) / 2
}

function DockFlipSync({
  orderKey,
  draggingKey,
  itemElsRef,
}: {
  orderKey: string
  draggingKey: string | null
  itemElsRef: MutableRefObject<Map<string, HTMLElement>>
}) {
  const prevLeftRef = useRef<Map<string, number>>(new Map())

  useLayoutEffect(() => {
    const nextLeft = new Map<string, number>()
    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    for (const [id, el] of itemElsRef.current.entries()) {
      const rect = el.getBoundingClientRect()
      nextLeft.set(id, rect.left)
      const prev = prevLeftRef.current.get(id)
      if (
        prev !== undefined &&
        id !== draggingKey &&
        !reducedMotion &&
        typeof el.animate === "function"
      ) {
        const dx = prev - rect.left
        if (Math.abs(dx) > 1) {
          el.animate(
            [{ translate: `${dx.toFixed(1)}px 0` }, { translate: "0px 0" }],
            {
              duration: 300,
              easing: "cubic-bezier(0.22, 1.12, 0.36, 1)",
            }
          )
        }
      }
    }

    prevLeftRef.current = nextLeft
  }, [orderKey, draggingKey, itemElsRef])

  return null
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [dockController] = useState(() => createMagneticDockController())
  const [magnification, setMagnification] = useState(DEFAULT_MAGNIFICATION)
  const [lastSource, setLastSource] = useState<string>("ready")
  const [lastAction, setLastAction] = useState<string>(
    "Hover dock to magnify · Drag or Alt+←/→ to reorder"
  )
  const [agentBusy, setAgentBusy] = useState(false)
  const [demoPlaying, setDemoPlaying] = useState(false)
  const [demoPhase, setDemoPhase] = useState<DemoPhaseId>("idle")
  const [virtualCursorActive, setVirtualCursorActive] = useState(false)
  const [virtualCursorClicking, setVirtualCursorClicking] = useState(false)
  const [virtualCursorGrabbing, setVirtualCursorGrabbing] = useState(false)

  const itemElsRef = useRef<Map<string, HTMLElement>>(new Map())
  const cursorElRef = useRef<HTMLDivElement | null>(null)
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set())
  const rafRef = useRef<number | null>(null)
  const demoRunIdRef = useRef(0)

  const clearScheduledWork = useCallback(() => {
    for (const timer of timersRef.current) {
      clearTimeout(timer)
    }
    timersRef.current.clear()
    if (rafRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const scheduleTimeout = useCallback(
    (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        timersRef.current.delete(id)
        fn()
      }, ms)
      timersRef.current.add(id)
      return id
    },
    []
  )

  const setCursorPosition = useCallback((fraction: number, liftPx = 44) => {
    const cursorEl = cursorElRef.current
    if (!cursorEl) return
    const clamped = Math.max(0.03, Math.min(0.97, fraction))
    cursorEl.style.setProperty("--virtual-cursor-x", `${(clamped * 100).toFixed(2)}%`)
    cursorEl.style.setProperty("--virtual-cursor-y", `${liftPx.toFixed(1)}px`)
  }, [])

  const stopDemo = useCallback(
    (keepPhase = false) => {
      demoRunIdRef.current += 1
      clearScheduledWork()
      setDemoPlaying(false)
      setVirtualCursorActive(false)
      setVirtualCursorClicking(false)
      setVirtualCursorGrabbing(false)
      if (!keepPhase) {
        setDemoPhase("idle")
      }
      dockController.resetProximity()
    },
    [clearScheduledWork, dockController]
  )

  useEffect(() => {
    return () => {
      demoRunIdRef.current += 1
      clearScheduledWork()
    }
  }, [clearScheduledWork])

  const animateWaveSweep = useCallback(
    (
      runId: number,
      fromFraction: number,
      toFraction: number,
      durationMs: number,
      onDone?: () => void
    ) => {
      const start = performance.now()
      const step = (now: number) => {
        if (demoRunIdRef.current !== runId) return
        const progress = durationMs > 0 ? Math.min(1, (now - start) / durationMs) : 1
        const eased = easeInOutSine(progress)
        const fraction = fromFraction + (toFraction - fromFraction) * eased
        dockController.applyProximityAtFraction(fraction)
        setCursorPosition(fraction, 46)
        if (progress < 1) {
          rafRef.current = requestAnimationFrame(step)
        } else {
          rafRef.current = null
          onDone?.()
        }
      }
      if (typeof requestAnimationFrame === "function") {
        rafRef.current = requestAnimationFrame(step)
      } else {
        dockController.applyProximityAtFraction(toFraction)
        setCursorPosition(toFraction, 46)
        onDone?.()
      }
    },
    [dockController, setCursorPosition]
  )

  const playDemo = useCallback(() => {
    if (demoPlaying) {
      stopDemo()
      setLastAction("Choreography stopped")
      return
    }

    const runId = demoRunIdRef.current + 1
    demoRunIdRef.current = runId
    clearScheduledWork()

    setDemoPlaying(true)
    setDemoPhase("wave-sweep")
    setLastSource("programmatic")
    setLastAction("Sweeping Gaussian magnification wave across all 9 icons")

    if (magnification < DEFAULT_MAGNIFICATION) {
      setMagnification(DEFAULT_MAGNIFICATION)
    }

    dockController.resetDock({ reason: "demo-step" })
    setCursorPosition(0.05, 46)
    setVirtualCursorActive(true)
    setVirtualCursorClicking(false)
    setVirtualCursorGrabbing(false)

    scheduleTimeout(() => {
      if (demoRunIdRef.current !== runId) return
      animateWaveSweep(runId, 0.05, 0.95, 2000, () => {
        if (demoRunIdRef.current !== runId) return
        const synthFraction = dockController.getItemCenterFraction("synth")
        animateWaveSweep(runId, 0.95, synthFraction, 1150)
      })
    }, 200)

    scheduleTimeout(() => {
      if (demoRunIdRef.current !== runId) return
      const synthFraction = dockController.getItemCenterFraction("synth")
      setDemoPhase("launch-synth")
      setLastAction("Bounce-launching Synth · 3-hop spring physics")
      dockController.applyProximityAtFraction(synthFraction)
      setCursorPosition(synthFraction, 50)
      setVirtualCursorClicking(true)
      dockController.launchApp("synth", { reason: "demo-step" })
      scheduleTimeout(() => {
        if (demoRunIdRef.current !== runId) return
        setVirtualCursorClicking(false)
      }, 420)
    }, 3450)

    scheduleTimeout(() => {
      if (demoRunIdRef.current !== runId) return
      const synthFraction = dockController.getItemCenterFraction("synth")
      const linearFraction = dockController.getItemCenterFraction("linear")
      animateWaveSweep(runId, synthFraction, linearFraction, 820, () => {
        if (demoRunIdRef.current !== runId) return
        setDemoPhase("launch-linear")
        setLastAction("Bounce-launching Linear · glowing process dot lit")
        setVirtualCursorClicking(true)
        dockController.launchApp("linear", { reason: "demo-step" })
        scheduleTimeout(() => {
          if (demoRunIdRef.current !== runId) return
          setVirtualCursorClicking(false)
        }, 420)
      })
    }, 4700)

    scheduleTimeout(() => {
      if (demoRunIdRef.current !== runId) return
      const linearFraction = dockController.getItemCenterFraction("linear")
      const vaultFraction = dockController.getItemCenterFraction("vault")
      animateWaveSweep(runId, linearFraction, vaultFraction, 620, () => {
        if (demoRunIdRef.current !== runId) return
        setDemoPhase("slide-vault")
        setLastAction("Sliding Vault smoothly to slot #1 via FLIP reorder")
        setVirtualCursorGrabbing(true)
        dockController.resetProximity()

        const glideStops = [6, 4, 2, 0]
        glideStops.forEach((targetIndex, stepIdx) => {
          scheduleTimeout(() => {
            if (demoRunIdRef.current !== runId) return
            const frac = (targetIndex + 0.5) / DOCK_APPS.length
            setCursorPosition(frac, 56)
            dockController.moveApp("vault", targetIndex, { reason: "demo-step" })
          }, stepIdx * 260)
        })

        scheduleTimeout(() => {
          if (demoRunIdRef.current !== runId) return
          setVirtualCursorGrabbing(false)
          const frontFrac = dockController.getItemCenterFraction("vault")
          dockController.applyProximityAtFraction(frontFrac)
          setCursorPosition(frontFrac, 48)
        }, glideStops.length * 260 + 120)
      })
    }, 6200)

    scheduleTimeout(() => {
      if (demoRunIdRef.current !== runId) return
      setDemoPhase("complete")
      setVirtualCursorActive(false)
      setVirtualCursorGrabbing(false)
      dockController.resetProximity()
      setLastAction("Demo complete · Synth & Linear active · Vault at #1")
    }, 8250)

    scheduleTimeout(() => {
      if (demoRunIdRef.current !== runId) return
      setDemoPlaying(false)
      setDemoPhase("idle")
    }, 8500)
  }, [
    animateWaveSweep,
    clearScheduledWork,
    demoPlaying,
    dockController,
    magnification,
    scheduleTimeout,
    setCursorPosition,
    stopDemo,
  ])

  const handleAgentMacro = async () => {
    if (agentBusy) return
    if (demoPlaying) stopDemo()
    setAgentBusy(true)
    try {
      const result = await agent.act({
        steps: [
          {
            ref: "Magnetic App Dock",
            action: "moveApp",
            args: ["Terminal", 0],
          },
          {
            ref: "Magnetic App Dock",
            action: "launchApp",
            args: ["Synth"],
          },
        ],
      })
      if (result.ok) {
        setLastSource("agent")
        setLastAction("Agent: Moved Terminal → #1 & launched Synth in 1 call")
      }
    } finally {
      setAgentBusy(false)
    }
  }

  const handleOrderChange = (
    nextOrder: string[],
    details: ChangeDetails<MagneticDockOrderReason>
  ) => {
    setLastSource(details.source)
    if (details.reason === "drag" || details.reason === "move-key") {
      setLastAction(`Reordered dock (${details.reason}) · #1 ${DOCK_APP_BY_ID[nextOrder[0] as DockAppId]?.label ?? nextOrder[0]}`)
    }
  }

  const handleActiveAppChange = (
    nextApp: string | null,
    details: ChangeDetails<MagneticDockLaunchReason>
  ) => {
    setLastSource(details.source)
    if (nextApp && details.reason !== "demo-step") {
      const spec = DOCK_APP_BY_ID[nextApp as DockAppId]
      if (spec) {
        setLastAction(`Focused ${spec.label} (${details.reason})`)
      }
    }
  }

  const handleRunningChange = (
    _nextRunning: string[],
    details: ChangeDetails<MagneticDockLaunchReason>
  ) => {
    setLastSource(details.source)
  }

  const handleRestoreDefaults = () => {
    if (demoPlaying) stopDemo()
    setMagnification(DEFAULT_MAGNIFICATION)
    dockController.resetDock({ reason: "reset" })
    setLastSource("mouse")
    setLastAction("Restored default dock order, processes & 1.72× magnification")
  }

  const liftPeakPx =
    magnification > 1
      ? Math.round(((magnification - 1) / 0.72) * 16)
      : 0

  return (
    <section
      className="demo-viral-dock"
      aria-label="Magnetic Dock Gaussian Reorder Studio"
    >
      <div className="vd-stage">
        <header className="vd-topbar">
          <div className="vd-title-block">
            <p className="vd-eyebrow">V09 · MAGNETIC DOCK · GAUSSIAN REORDER</p>
            <p className="vd-hint">
              <span>Hover to magnify</span>
              <span>·</span>
              <span>Click or</span>
              <kbd>Enter</kbd>
              <span>to bounce-launch</span>
              <span>·</span>
              <span>Drag or</span>
              <kbd>Alt</kbd>
              <span>+</span>
              <kbd>←</kbd>
              <kbd>→</kbd>
              <span>to reorder</span>
            </p>
          </div>

          <div className="vd-controls">
            <Field className="vd-slider-field">
              <Slider
                className="vd-slider"
                value={magnification}
                min={MIN_MAGNIFICATION}
                max={MAX_MAGNIFICATION}
                step={0.04}
                format={formatMagnification}
                onValueChange={(next, details) => {
                  setMagnification(next)
                  setLastSource(details.source)
                  setLastAction(`Magnification dialed to ${next.toFixed(2)}×`)
                }}
              >
                <FieldLabel className="vd-slider-label">
                  Magnification Strength
                </FieldLabel>
                <SliderControl className="vd-slider-control">
                  <SliderTrack className="vd-slider-track">
                    <SliderIndicator className="vd-slider-indicator" />
                    <SliderThumb className="vd-slider-thumb" />
                  </SliderTrack>
                </SliderControl>
                <SliderValue className="vd-slider-value" />
              </Slider>
            </Field>

            <Button
              className="vd-btn vd-btn-agent"
              aria-label="Agent: Move Terminal to index 0 and launch Synth"
              disabled={agentBusy}
              onClick={handleAgentMacro}
            >
              <span className="vd-agent-dot" aria-hidden="true" />
              <span>Agent: Terminal → #1 + Synth</span>
            </Button>

            <Button
              className="vd-btn vd-btn-play"
              data-playing={demoPlaying ? "" : undefined}
              aria-label={demoPlaying ? "Stop Demo" : "Play Demo"}
              onClick={playDemo}
            >
              {demoPlaying ? "■ Stop" : "▶ Play Demo"}
            </Button>

            <Button
              className="vd-btn vd-btn-ghost"
              onClick={handleRestoreDefaults}
            >
              Restore Layout
            </Button>
          </div>
        </header>

        <MagneticDockRoot
          controller={dockController}
          items={DOCK_ITEMS}
          defaultOrder={DEFAULT_DOCK_ORDER}
          defaultRunningApps={DEFAULT_RUNNING_APPS}
          defaultActiveApp={DEFAULT_ACTIVE_APP}
          maxScale={magnification}
          onOrderChange={handleOrderChange}
          onActiveAppChange={handleActiveAppChange}
          onRunningAppsChange={handleRunningChange}
          aria-label="Magnetic App Dock"
          render={(rootProps, dockState) => {
            const liveOrder = dockState.order as DockAppId[]
            const activeId = (dockState.activeApp ?? liveOrder[0] ?? "figma") as DockAppId
            const activeSpec = DOCK_APP_BY_ID[activeId] ?? DOCK_APPS[0]
            const isActiveRunning = dockState.runningApps.includes(activeSpec.id)
            const runningSpecs = liveOrder
              .filter((id) => dockState.runningApps.includes(id))
              .map((id) => DOCK_APP_BY_ID[id])
            const hoveredSpec = dockState.hoveredApp
              ? DOCK_APP_BY_ID[dockState.hoveredApp as DockAppId]
              : null

            return (
              <>
                <DockFlipSync
                  orderKey={liveOrder.join(",")}
                  draggingKey={dockState.draggingKey}
                  itemElsRef={itemElsRef}
                />

                <div className="vd-desktop-middle">
                  <div
                    className="vd-inspector"
                    aria-label="Active Window Inspector"
                  >
                    <div className="vd-window-bar">
                      <div className="vd-window-left">
                        <span className="vd-traffic" aria-hidden="true">
                          <span className="vd-traffic-dot" data-dot="active" />
                          <span className="vd-traffic-dot" />
                          <span className="vd-traffic-dot" />
                        </span>
                        <h2 className="vd-window-title">
                          <DockAppIcon
                            id={activeSpec.id}
                            className="vd-window-mini-icon"
                          />
                          <span>{activeSpec.windowTitle}</span>
                        </h2>
                      </div>

                      <div className="vd-window-right">
                        {demoPlaying && (
                          <span className="vd-pill" data-demo-active="">
                            <span className="vd-pill-dot" aria-hidden="true" />
                            <span>{DEMO_PHASE_LABELS[demoPhase]}</span>
                          </span>
                        )}
                        <span className="vd-pill">PID {activeSpec.pid}</span>
                        <span className="vd-pill" data-source={lastSource}>
                          SOURCE · {lastSource.toUpperCase()}
                        </span>
                      </div>
                    </div>

                    <div className="vd-inspector-grid">
                      <div className="vd-card-col">
                        <div className="vd-col-head">
                          <p className="vd-col-label">Active App</p>
                          <span className="vd-col-badge">
                            {activeSpec.bundleId}
                          </span>
                        </div>

                        <div className="vd-app-hero">
                          <DockAppIcon
                            id={activeSpec.id}
                            className="vd-app-hero-icon"
                          />
                          <div className="vd-app-hero-meta">
                            <div className="vd-app-hero-row">
                              <h3 className="vd-app-name">{activeSpec.label}</h3>
                              <span
                                className="vd-state-tag"
                                data-running={isActiveRunning ? "" : undefined}
                              >
                                {isActiveRunning ? "RUNNING" : "STANDBY"}
                              </span>
                            </div>
                            <p className="vd-app-sub">
                              {activeSpec.category} · {activeSpec.statusLine}
                            </p>
                          </div>
                        </div>

                        <div className="vd-console" aria-label="Workspace Telemetry Preview">
                          {activeSpec.previewLines.map((line) => (
                            <span key={line} className="vd-console-line">
                              {line}
                            </span>
                          ))}
                        </div>

                        <div className="vd-app-footer">
                          <div className="vd-metrics">
                            {activeSpec.metrics.map((metric) => (
                              <div key={metric.label} className="vd-metric">
                                <span className="vd-metric-label">
                                  {metric.label}
                                </span>
                                <span className="vd-metric-val">
                                  {metric.value}
                                </span>
                              </div>
                            ))}
                          </div>

                          <Button
                            className="vd-btn vd-proc-btn"
                            onClick={() => {
                              if (demoPlaying) stopDemo()
                              if (isActiveRunning) {
                                dockController.quitApp(activeSpec.id, {
                                  reason: "app-quit",
                                })
                              } else {
                                dockController.launchApp(activeSpec.id, {
                                  reason: "app-launch",
                                })
                              }
                            }}
                          >
                            {isActiveRunning
                              ? "Terminate Process"
                              : "Spawn Process"}
                          </Button>
                        </div>
                      </div>

                      <div className="vd-card-col">
                        <div className="vd-col-head">
                          <p className="vd-col-label">Running Processes</p>
                          <span className="vd-col-badge">
                            {runningSpecs.length} / {DOCK_APPS.length} LIVE
                          </span>
                        </div>

                        {runningSpecs.length > 0 ? (
                          <ul
                            className="vd-proc-list"
                            aria-label="Running Applications"
                          >
                            {runningSpecs.map((proc) => {
                              const isFront = proc.id === activeSpec.id
                              return (
                                <li
                                  key={proc.id}
                                  className="vd-proc-row"
                                  data-active={isFront ? "" : undefined}
                                >
                                  <div className="vd-proc-left">
                                    <span
                                      className="vd-proc-dot"
                                      aria-hidden="true"
                                    />
                                    <DockAppIcon
                                      id={proc.id}
                                      className="vd-proc-icon"
                                    />
                                    <span className="vd-proc-name">
                                      {proc.label}
                                    </span>
                                  </div>
                                  <div className="vd-proc-right">
                                    {isFront && (
                                      <span className="vd-proc-front">
                                        FRONT
                                      </span>
                                    )}
                                    <span>{proc.memoryMb} MB</span>
                                  </div>
                                </li>
                              )
                            })}
                          </ul>
                        ) : (
                          <p className="vd-proc-empty">
                            No running processes · Click any dock icon to bounce
                            it open.
                          </p>
                        )}
                      </div>

                      <div className="vd-card-col">
                        <div className="vd-col-head">
                          <p className="vd-col-label">Order Telemetry</p>
                          <span className="vd-col-badge">
                            {dockState.reorderingKey
                              ? `DRAGGING ${DOCK_APP_BY_ID[dockState.reorderingKey as DockAppId]?.label.toUpperCase()}`
                              : "9 SLOTS"}
                          </span>
                        </div>

                        <div
                          className="vd-order-grid"
                          aria-label="Dock Order Sequence"
                        >
                          {liveOrder.map((appId, idx) => {
                            const app = DOCK_APP_BY_ID[appId]
                            const isRunning = dockState.runningApps.includes(appId)
                            const isHovered = dockState.hoveredApp === appId
                            const isGrabbed = dockState.reorderingKey === appId
                            const isActive = dockState.activeApp === appId
                            return (
                              <code
                                key={appId}
                                className="vd-order-chip"
                                data-active={isActive ? "" : undefined}
                                data-hovered={isHovered ? "" : undefined}
                                data-grabbed={isGrabbed ? "" : undefined}
                                data-running={isRunning ? "" : undefined}
                              >
                                <span className="vd-order-idx">
                                  #{idx + 1}
                                </span>
                                <span className="vd-order-name">
                                  {app.label}
                                </span>
                                {isRunning && (
                                  <span
                                    className="vd-order-dot"
                                    aria-hidden="true"
                                  />
                                )}
                              </code>
                            )
                          })}
                        </div>

                        <div className="vd-telemetry-foot">
                          <div className="vd-telemetry-line">
                            <span>WAVE CURVE</span>
                            <span className="vd-telemetry-val">
                              {magnification.toFixed(2)}× · -{liftPeakPx}px ·{" "}
                              {hoveredSpec ? hoveredSpec.label : "Rest"}
                            </span>
                          </div>
                          <div className="vd-telemetry-line">
                            <span>LAST EVENT</span>
                            <span className="vd-telemetry-val">
                              {lastAction}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="vd-dock-zone">
                  <div className="vd-dock-anchor">
                    <div
                      ref={cursorElRef}
                      className="vd-virtual-cursor"
                      data-active={virtualCursorActive ? "" : undefined}
                      data-clicking={virtualCursorClicking ? "" : undefined}
                      data-grabbing={virtualCursorGrabbing ? "" : undefined}
                      aria-hidden="true"
                    />
                    <div className="vd-dock-reflection" aria-hidden="true" />
                    <div
                      {...rootProps}
                      className="vd-dock"
                      onPointerDownCapture={() => {
                        if (demoPlaying) stopDemo()
                      }}
                    >
                      {liveOrder.map((appId) => {
                        const app = DOCK_APP_BY_ID[appId]
                        return (
                          <MagneticDockItem
                            key={app.id}
                            value={app.id}
                            className="vd-dock-item"
                            ref={(node) => {
                              if (node) {
                                itemElsRef.current.set(app.id, node)
                              } else {
                                itemElsRef.current.delete(app.id)
                              }
                            }}
                          >
                            <MagneticDockTooltip
                              value={app.id}
                              className="vd-tooltip"
                            >
                              {app.label}
                            </MagneticDockTooltip>
                            <span className="vd-icon-frame" aria-hidden="true">
                              <DockAppIcon
                                id={app.id}
                                className="vd-icon-svg"
                              />
                            </span>
                            <MagneticDockIndicator
                              value={app.id}
                              className="vd-indicator"
                            />
                          </MagneticDockItem>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </>
            )
          }}
        />
      </div>
    </section>
  )
}
