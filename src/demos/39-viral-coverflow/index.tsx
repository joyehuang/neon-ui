"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import { AlbumSleeveArt, VinylDiscSvg } from "./artwork"
import {
  createCoverflowController,
  type CoverflowChangeReason,
} from "./coverflow"
import {
  COVERFLOW_DEMO_STEPS,
  DEFAULT_ALBUM_INDEX,
  formatTrackTime,
  VINYL_ALBUMS,
  type CoverflowDemoStep,
} from "./data"
import {
  CoverflowRoot,
  CoverflowSleeve,
  CoverflowStage,
  CoverflowTrack,
  CoverflowTray,
} from "./parts"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "39-viral-coverflow",
  number: "V02",
  title: "3D Vinyl Coverflow",
  subtitle:
    "3D perspective vinyl carousel with drag-flick velocity projection, wheel glide, 33⅓ RPM disc slide-out, mirror floor reflections, and a reveals: true liner-notes mastering tray.",
  inspiredBy: "Apple Classic Coverflow · Teenage Engineering",
  uiSdkBehaviors: [
    "definePrimitive (reveals: true)",
    "createRovingFocus",
    "bindDrag",
    "Switch",
    "createAgent",
  ],
  agentHighlight:
    "One agent.act() call jumps by album title to Klangwerk IV, slides the 12-inch vinyl out via reveals: true, and engages Hi-Res 24-bit mastering inside the liner-notes tray.",
}

const AGENT_TARGET_ALBUM = "Klangwerk IV"
const AGENT_TARGET_INDEX = 3

function flushIfAgent(source: string, apply: () => void) {
  if (source === "agent") {
    try {
      flushSync(apply)
    } catch {
      apply()
    }
    return
  }
  apply()
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [controller] = useState(() => createCoverflowController())
  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent

  const [activeIndex, setActiveIndex] = useState<number>(DEFAULT_ALBUM_INDEX)
  const [discOpen, setDiscOpen] = useState<boolean>(false)
  const [instantTray, setInstantTray] = useState<boolean>(false)
  const [hiRes, setHiRes] = useState<boolean>(false)
  const [demoRunning, setDemoRunning] = useState<boolean>(false)
  const [demoStepIdx, setDemoStepIdx] = useState<number>(-1)
  const [grooveSec, setGrooveSec] = useState<number>(42)
  const [agentBusy, setAgentBusy] = useState<boolean>(false)
  const [agentReceipt, setAgentReceipt] = useState<string>(
    "Drag stage, scroll wheel, press ← → or click center sleeve to spin vinyl"
  )

  const demoTimersRef = useRef<number[]>([])
  const grooveBarRef = useRef<HTMLDivElement | null>(null)
  const stageRingRef = useRef<HTMLDivElement | null>(null)
  const mountedRef = useRef<boolean>(true)
  const demoRunTokenRef = useRef<number>(0)

  const activeAlbum = VINYL_ALBUMS[activeIndex] ?? VINYL_ALBUMS[0]
  const currentDemoStep: CoverflowDemoStep | null =
    demoStepIdx >= 0 ? (COVERFLOW_DEMO_STEPS[demoStepIdx] ?? null) : null

  const clearDemoTimers = useCallback(() => {
    for (const id of demoTimersRef.current) {
      window.clearTimeout(id)
    }
    demoTimersRef.current = []
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      demoRunTokenRef.current += 1
      clearDemoTimers()
    }
  }, [clearDemoTimers])

  const groovePct = useMemo(() => {
    const duration = Math.max(1, activeAlbum.durationSec)
    return Math.min(100, Math.max(0, (grooveSec / duration) * 100))
  }, [activeAlbum.durationSec, grooveSec])

  useEffect(() => {
    const pctText = `${groovePct.toFixed(1)}%`
    grooveBarRef.current?.style.setProperty("--cf-groove-pct", pctText)
    stageRingRef.current?.style.setProperty("--cf-groove-pct", pctText)
  }, [groovePct, discOpen, activeIndex])

  useEffect(() => {
    if (!discOpen) return
    const intervalId = window.setInterval(() => {
      setGrooveSec((prev) =>
        prev + 1 >= activeAlbum.durationSec ? 0 : prev + 1
      )
    }, 1000)
    return () => {
      window.clearInterval(intervalId)
    }
  }, [discOpen, activeAlbum.durationSec])

  const activeTrackIdx = useMemo(() => {
    const count = activeAlbum.tracks.length
    const ratio = groovePct / 100
    return Math.min(count - 1, Math.floor(ratio * count))
  }, [activeAlbum.tracks.length, groovePct])

  const startDemoChoreography = useCallback(() => {
    clearDemoTimers()
    const token = ++demoRunTokenRef.current

    const schedule = (delayMs: number, fn: () => void) => {
      const id = window.setTimeout(() => {
        if (!mountedRef.current || demoRunTokenRef.current !== token) return
        fn()
      }, delayMs)
      demoTimersRef.current.push(id)
    }

    setDemoStepIdx(0)
    setHiRes(false)
    setGrooveSec(18)
    setAgentReceipt("Demo 1/5 · Gliding smoothly across sleeves #1 → #4")
    controller.setOpen(false, { reason: "demo-step" })
    controller.selectAlbum(0, { reason: "demo-step" })

    schedule(850, () => {
      controller.selectAlbum(1, { reason: "demo-step" })
    })

    schedule(1700, () => {
      controller.selectAlbum(2, { reason: "demo-step" })
    })

    schedule(2550, () => {
      setDemoStepIdx(1)
      setAgentReceipt("Demo 2/5 · Centered on #4 Klangwerk IV · Ochre Amber Dub")
      controller.selectAlbum(AGENT_TARGET_INDEX, { reason: "demo-step" })
    })

    schedule(3450, () => {
      setDemoStepIdx(2)
      setGrooveSec(54)
      setAgentReceipt("Demo 3/5 · Sliding 12\" vinyl out & spinning at 33⅓ RPM")
      controller.setOpen(true, { reason: "demo-step" })
    })

    schedule(5050, () => {
      setDemoStepIdx(3)
      setHiRes(true)
      setGrooveSec(118)
      setAgentReceipt("Demo 4/5 · Revealed liner notes · Hi-Res 24-bit engaged")
    })

    schedule(6800, () => {
      setDemoStepIdx(4)
      setAgentReceipt("Demo 5/5 · Retracting disc & gliding smoothly back")
      controller.setOpen(false, { reason: "demo-step" })
    })

    schedule(7500, () => {
      controller.selectAlbum(2, { reason: "demo-step" })
    })

    schedule(8250, () => {
      controller.selectAlbum(DEFAULT_ALBUM_INDEX, { reason: "demo-step" })
    })

    schedule(9000, () => {
      clearDemoTimers()
      setDemoStepIdx(-1)
      controller.stopDemo({ reason: "demo-stop" })
      setAgentReceipt("Choreography complete · drag, wheel, or click center sleeve")
    })
  }, [clearDemoTimers, controller])

  const handleActiveIndexChange = useCallback(
    (
      nextIndex: number,
      details: { reason: CoverflowChangeReason; source: string }
    ) => {
      flushIfAgent(details.source, () => {
        setActiveIndex(nextIndex)
        setGrooveSec(24 + nextIndex * 11)
      })
      if (details.reason !== "demo-step") {
        const album = VINYL_ALBUMS[nextIndex] ?? VINYL_ALBUMS[0]
        if (details.reason === "drag-flick") {
          setAgentReceipt(`Flicked to ${album.indexLabel} · ${album.title}`)
        } else if (details.reason === "wheel-glide") {
          setAgentReceipt(`Wheel glide → ${album.indexLabel} · ${album.title}`)
        } else if (
          details.reason === "arrow-key" ||
          details.reason === "home-key" ||
          details.reason === "end-key"
        ) {
          setAgentReceipt(`Roving focus → ${album.indexLabel} · ${album.title}`)
        } else if (details.reason === "item-press") {
          setAgentReceipt(`Centered ${album.indexLabel} · ${album.title}`)
        }
      }
    },
    []
  )

  const handleDiscOpenChange = useCallback(
    (
      nextOpen: boolean,
      details: { reason: CoverflowChangeReason; source: string }
    ) => {
      const fromAgent = details.source === "agent"
      flushIfAgent(details.source, () => {
        setInstantTray(fromAgent)
        setDiscOpen(nextOpen)
      })
      if (details.reason !== "demo-step") {
        if (details.reason === "escape-key") {
          setAgentReceipt("Retracted 12\" vinyl via Escape")
        } else {
          setAgentReceipt(
            nextOpen
              ? "33⅓ RPM platter spinning · liner-notes tray revealed"
              : "12\" vinyl retracted into jacket"
          )
        }
      }
    },
    []
  )

  const handleDemoRunningChange = useCallback(
    (
      nextRunning: boolean,
      details: { reason: CoverflowChangeReason; source: string }
    ) => {
      flushIfAgent(details.source, () => {
        setDemoRunning(nextRunning)
        if (!nextRunning) {
          demoRunTokenRef.current += 1
          clearDemoTimers()
          setDemoStepIdx(-1)
        }
      })
      if (nextRunning) {
        startDemoChoreography()
      } else if (details.reason === "demo-stop") {
        setAgentReceipt("Demo stopped · direct manipulation active")
      }
    },
    [clearDemoTimers, startDemoChoreography]
  )

  const handleToggleDemo = useCallback(() => {
    if (demoRunning) {
      controller.stopDemo({ reason: "demo-stop" })
    } else {
      controller.playDemo({ reason: "demo-step" })
    }
  }, [controller, demoRunning])

  const handleAgentJumpAndSpin = useCallback(async () => {
    if (!activeAgent || agentBusy) return
    if (demoRunning) {
      controller.stopDemo({ reason: "demo-stop" })
    }
    if (activeIndex === AGENT_TARGET_INDEX && discOpen && hiRes) {
      controller.setOpen(false, { reason: "imperative" })
      controller.selectAlbum(0, { reason: "imperative" })
      setHiRes(false)
    }

    setAgentBusy(true)
    const startedAt = performance.now()
    try {
      const result = await activeAgent.act({
        steps: [
          {
            ref: "Vinyl Coverflow Carousel",
            action: "selectAlbum",
            args: [AGENT_TARGET_ALBUM],
          },
          {
            ref: "Hi-Res 24-bit",
            action: "setChecked",
            args: [true],
          },
        ],
      })
      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))
      if (!mountedRef.current) return
      if (result.ok) {
        setAgentReceipt(
          `agent.act() OK (${elapsedMs}ms) · Jumped → ${AGENT_TARGET_ALBUM} · reveals: true spun vinyl & enabled Hi-Res 24-bit`
        )
      } else {
        setAgentReceipt(
          `agent.act() halted: ${result.error?.message ?? "Unknown error"}`
        )
      }
    } finally {
      if (mountedRef.current) {
        setAgentBusy(false)
      }
    }
  }, [activeAgent, activeIndex, agentBusy, controller, demoRunning, discOpen, hiRes])

  const handleStep = useCallback(
    (delta: number) => {
      if (demoRunning) {
        controller.stopDemo({ reason: "demo-stop" })
      }
      controller.step(delta, { reason: "imperative" })
    },
    [controller, demoRunning]
  )

  const handleToggleDiscButton = useCallback(() => {
    if (demoRunning) {
      controller.stopDemo({ reason: "demo-stop" })
    }
    controller.toggleDisc(undefined, { reason: "disc-toggle" })
  }, [controller, demoRunning])

  const handleHiResChange = useCallback(
    (checked: boolean, details: { source: string }) => {
      flushIfAgent(details.source, () => {
        setHiRes(checked)
      })
      if (details.source !== "agent") {
        setAgentReceipt(
          checked
            ? "Hi-Res 24-bit / 192 kHz Direct Master engaged"
            : "Standard 16-bit / 44.1 kHz vinyl path active"
        )
      }
    },
    []
  )

  return (
    <div
      className="demo-viral-coverflow"
      data-album={activeAlbum.id}
      data-disc-open={discOpen ? "" : undefined}
      data-hires={hiRes ? "" : undefined}
    >
      <CoverflowRoot
        className="cf-shell"
        aria-label="Vinyl Coverflow Carousel"
        controller={controller}
        albums={VINYL_ALBUMS}
        activeIndex={activeIndex}
        onActiveIndexChange={handleActiveIndexChange}
        discOpen={discOpen}
        onDiscOpenChange={handleDiscOpenChange}
        instantTray={instantTray}
        demoRunning={demoRunning}
        onDemoRunningChange={handleDemoRunningChange}
      >
        <header className="cf-topbar">
          <div className="cf-brand">
            <span className="cf-badge">V02</span>
            <div className="cf-brand-copy">
              <h2 className="cf-title">{meta.title}</h2>
              <p className="cf-subtitle">
                7 ARCHIVAL PRESSINGS · 33⅓ RPM · DRAG / WHEEL / ARROWS
              </p>
            </div>
          </div>

          <div className="cf-actions">
            <div
              className="cf-step-pill"
              role="status"
              aria-label="Coverflow status"
              data-demo={demoRunning ? "" : undefined}
              data-spinning={discOpen ? "" : undefined}
            >
              <span className="cf-step-dot" aria-hidden="true" />
              {currentDemoStep ? (
                <span>
                  {currentDemoStep.index}/{currentDemoStep.total} ·{" "}
                  {currentDemoStep.label}
                </span>
              ) : (
                <span>
                  {activeAlbum.indexLabel}/0{VINYL_ALBUMS.length} ·{" "}
                  <code>{activeAlbum.catalogCode}</code> ·{" "}
                  {discOpen ? "33⅓ RPM" : `${activeAlbum.bpm} BPM`}
                </span>
              )}
            </div>

            <Button
              className="cf-btn cf-btn-demo"
              data-playing={demoRunning ? "" : undefined}
              onClick={handleToggleDemo}
            >
              <span aria-hidden="true">{demoRunning ? "■" : "▶"}</span>
              {demoRunning ? "Stop" : "Play Demo"}
            </Button>

            <Button
              className="cf-btn cf-btn-agent"
              disabled={agentBusy}
              onClick={handleAgentJumpAndSpin}
            >
              <span className="cf-agent-led" aria-hidden="true" />
              Agent: Jump &amp; Spin Track
            </Button>
          </div>
        </header>

        <CoverflowStage className="cf-stage">
          <div className="cf-spotlight" aria-hidden="true" />
          <div className="cf-horizon-line" aria-hidden="true" />

          <Button
            className="cf-nav-btn cf-nav-prev"
            aria-label="Previous Album"
            disabled={activeIndex === 0}
            onClick={() => handleStep(-1)}
          >
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10 3.5L5.5 8 10 12.5" />
            </svg>
          </Button>

          <CoverflowTrack
            className="cf-track"
            aria-label="Archival vinyl sleeves"
          >
            {VINYL_ALBUMS.map((album, idx) => {
              const isCenter = idx === activeIndex
              const isSpinning = isCenter && discOpen
              return (
                <CoverflowSleeve
                  key={album.id}
                  value={album.id}
                  index={idx}
                  className="cf-sleeve"
                  data-album={album.id}
                >
                  <div className="cf-sleeve-unit">
                    <div
                      className="cf-vinyl-carrier"
                      data-ejected={isSpinning ? "" : undefined}
                      aria-hidden="true"
                    >
                      <div
                        className="cf-vinyl-rotor"
                        data-spinning={isSpinning ? "" : undefined}
                      >
                        <VinylDiscSvg album={album} className="cf-vinyl-svg" />
                      </div>
                      {isCenter && (
                        <div
                          ref={stageRingRef}
                          className="cf-vinyl-progress-ring"
                          data-visible={isSpinning ? "" : undefined}
                        />
                      )}
                    </div>

                    <div className="cf-jacket">
                      <AlbumSleeveArt album={album} className="cf-jacket-svg" />
                      <span className="cf-jacket-spine" aria-hidden="true" />
                      <span className="cf-jacket-sheen" aria-hidden="true" />
                      <span className="cf-jacket-shade" aria-hidden="true" />
                      <span className="cf-sr-only">
                        {album.title} by {album.artist} ({album.catalogCode})
                      </span>
                    </div>

                    <div className="cf-reflection" aria-hidden="true">
                      <AlbumSleeveArt
                        album={album}
                        className="cf-reflection-svg"
                      />
                      <span className="cf-reflection-mask" />
                    </div>
                  </div>
                </CoverflowSleeve>
              )
            })}
          </CoverflowTrack>

          <Button
            className="cf-nav-btn cf-nav-next"
            aria-label="Next Album"
            disabled={activeIndex >= VINYL_ALBUMS.length - 1}
            onClick={() => handleStep(1)}
          >
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M6 3.5L10.5 8 6 12.5" />
            </svg>
          </Button>

          <p className="cf-stage-caption" aria-hidden="true">
            {discOpen
              ? `${activeAlbum.vinylFinish} · 33⅓ RPM spinning — click center sleeve or Esc to retract`
              : "Grab & drag across stage · Click center sleeve or press Enter to slide vinyl out"}
          </p>
        </CoverflowStage>

        <div className="cf-meta-bar">
          <div className="cf-now-info">
            <span className="cf-now-index">{activeAlbum.indexLabel}</span>
            <div className="cf-now-titles">
              <div className="cf-now-headline">
                <span className="cf-now-title">{activeAlbum.title}</span>
                <span className="cf-now-sep" aria-hidden="true">
                  /
                </span>
                <span className="cf-now-artist">{activeAlbum.artist}</span>
              </div>
              <div className="cf-now-specs">
                <code>{activeAlbum.catalogCode}</code>
                <span aria-hidden="true">·</span>
                <span>{activeAlbum.label}</span>
                <span aria-hidden="true">·</span>
                <span>{activeAlbum.year}</span>
                <span aria-hidden="true">·</span>
                <span>{activeAlbum.bpm} BPM</span>
                <span aria-hidden="true">·</span>
                <span>{activeAlbum.vinylFinish}</span>
              </div>
            </div>
          </div>

          <div className="cf-meta-controls">
            <div className="cf-led-rail" aria-hidden="true">
              {VINYL_ALBUMS.map((album, idx) => (
                <span
                  key={album.id}
                  className="cf-led-pip"
                  data-active={idx === activeIndex ? "" : undefined}
                />
              ))}
            </div>

            <Button
              className="cf-btn cf-btn-eject"
              data-open={discOpen ? "" : undefined}
              onClick={handleToggleDiscButton}
            >
              {discOpen ? "Retract Disc" : "Eject Disc"}
            </Button>
          </div>
        </div>

        <CoverflowTray className="cf-tray" aria-label="Album liner notes tray">
          <div className="cf-tray-col cf-tray-notes">
            <div className="cf-tray-eyebrow">
              <span>LINER NOTES · {activeAlbum.pressingRun}</span>
              <span className="cf-tray-rpm">
                {formatTrackTime(grooveSec)} /{" "}
                {formatTrackTime(activeAlbum.durationSec)}
              </span>
            </div>
            <p className="cf-tray-copy">{activeAlbum.linerNotes}</p>
            <div className="cf-groove-meter" aria-hidden="true">
              <div ref={grooveBarRef} className="cf-groove-fill" />
            </div>
          </div>

          <div className="cf-tray-col cf-tray-tracks">
            <div className="cf-tray-eyebrow">
              <span>SIDE A / B CUTS</span>
              <span>{activeAlbum.masterSpec}</span>
            </div>
            <ul className="cf-track-list">
              {activeAlbum.tracks.map((track, idx) => (
                <li
                  key={track.side}
                  className="cf-track-row"
                  data-playing={idx === activeTrackIdx ? "" : undefined}
                >
                  <code className="cf-track-side">{track.side}</code>
                  <span className="cf-track-name">{track.title}</span>
                  <span className="cf-track-dur">{track.duration}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="cf-tray-col cf-tray-master">
            <div className="cf-tray-eyebrow">
              <span>DAC MASTERING PATH</span>
              <span className="cf-dac-rate" data-hires={hiRes ? "" : undefined}>
                {hiRes ? "24-BIT / 192 kHz" : "16-BIT / 44.1 kHz"}
              </span>
            </div>

            <Field className="cf-hires-field">
              <div className="cf-hires-copy">
                <FieldLabel className="cf-hires-label">Hi-Res 24-bit</FieldLabel>
                <span className="cf-hires-sub">
                  {hiRes
                    ? "Uncompressed studio lacquer headroom active"
                    : "Direct analog cartridge line stage"}
                </span>
              </div>
              <Switch
                className="cf-switch"
                checked={hiRes}
                onCheckedChange={handleHiResChange}
              >
                <SwitchThumb className="cf-switch-thumb" />
              </Switch>
            </Field>

            <Button
              className="cf-btn cf-btn-close-tray"
              onClick={() => controller.setOpen(false, { reason: "disc-toggle" })}
            >
              Close Liner Notes
            </Button>
          </div>
        </CoverflowTray>

        {!discOpen && (
          <footer className="cf-footer">
            <div className="cf-shortcuts" aria-hidden="true">
              <span>Drag / Flick</span>
              <span>·</span>
              <span>Wheel Glide</span>
              <span>·</span>
              <span>← → Home End</span>
              <span>·</span>
              <span>Enter Eject Vinyl</span>
            </div>
            <p className="cf-receipt" aria-live="polite">
              {agentReceipt}
            </p>
          </footer>
        )}

        {discOpen && (
          <footer className="cf-footer cf-footer-compact">
            <span className="cf-receipt-tag">TELEMETRY</span>
            <p className="cf-receipt" aria-live="polite">
              {agentReceipt}
            </p>
          </footer>
        )}
      </CoverflowRoot>
    </div>
  )
}
