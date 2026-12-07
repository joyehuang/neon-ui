"use client"

import {
  createController,
  type ChangeSource,
  type MovePoint,
  type Viewport,
} from "@ui-sdk/core"
import {
  createAgent,
  type AgentComponent,
  type AgentStep,
} from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { stageChanges } from "@ui-sdk/react/history"
import { withSource } from "@ui-sdk/react/observe"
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
import { Toggle } from "@ui-sdk/react/toggle"
import { useCallback, useEffect, useMemo, useState, type JSX } from "react"
import { ExhibitArtwork } from "./artwork"
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  computeSpatialNeighbors,
  EXHIBITS,
  GALLERY_LAYOUTS,
  positionsForLayout,
  type GalleryLayoutId,
  type SpatialDirection,
} from "./exhibits"
import type { SpatialGalleryController } from "./spatial-gallery"
import {
  SpatialGalleryExhibit,
  SpatialGalleryPane,
  SpatialGalleryRoot,
  SpatialGalleryWorld,
} from "./spatial-gallery-parts"
import "./styles.css"

export const meta = {
  id: "04-spatial-gallery",
  number: "04",
  title: "Awwwards Infinite Spatial Gallery",
  subtitle:
    "Infinite 2D curated art floor with geometric spatial focus, scaled exhibit dragging, smooth camera fly-to, and live agent curation.",
  inspiredBy: "MoMA White-Cube + Awwwards Spatial Portfolios",
  uiSdkBehaviors: [
    "createViewport",
    "spatialMove",
    "nearestInDirection",
    "createMove",
  ],
  agentHighlight:
    "Semantic 2D floor actions (focusExhibit, moveExhibit, setLayout, setZoom, panTo) plus live stageChanges preview/revert where pixel-bound Browser-Use loses track.",
} as const

type StagedPreview = Awaited<ReturnType<typeof stageChanges>>

type ArenaRunReport = {
  name: string
  latencyMs: number
  stepCount: number
  ok: boolean
  message: string
}

const DIRECTION_META: {
  dir: SpatialDirection
  label: string
  badge: string
}[] = [
  { dir: "north", label: "Go North", badge: "N" },
  { dir: "east", label: "Go East", badge: "E" },
  { dir: "south", label: "Go South", badge: "S" },
  { dir: "west", label: "Go West", badge: "W" },
]

const FLOOR_WORLD_W = 1440
const FLOOR_WORLD_H = 920
const DEFAULT_VIEWPORT: Viewport = { x: 12, y: 10, zoom: 0.78 }

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}): JSX.Element {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [gallery] = useState(() => createController<SpatialGalleryController>())

  const [layout, setLayout] = useState<GalleryLayoutId>("salon")
  const [positions, setPositions] = useState<Record<string, MovePoint>>(() =>
    positionsForLayout("salon")
  )
  const [selectedId, setSelectedId] = useState<string | null>("chromolith")
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [viewport, setViewport] = useState<Viewport>(DEFAULT_VIEWPORT)
  const [showVectors, setShowVectors] = useState(true)
  const [lastSource, setLastSource] = useState<ChangeSource>("programmatic")
  const [lastReason, setLastReason] = useState("ready")

  const [snapshot, setSnapshot] = useState<AgentComponent[]>([])
  const [runReport, setRunReport] = useState<ArenaRunReport | null>(null)
  const [staged, setStaged] = useState<StagedPreview | null>(null)
  const [stageNotice, setStageNotice] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const refreshSnapshot = useCallback(() => {
    setSnapshot(agent.snapshot().filter((entry) => !entry.offPage))
  }, [agent])

  useEffect(() => {
    refreshSnapshot()
    const stop = agent.subscribe(() => {
      refreshSnapshot()
    })
    return stop
  }, [agent, refreshSnapshot])

  useEffect(() => {
    refreshSnapshot()
  }, [refreshSnapshot, layout, selectedId, positions, viewport, showVectors])

  const activeExhibitId = previewId ?? selectedId ?? EXHIBITS[0].id
  const activeExhibit =
    EXHIBITS.find((item) => item.id === activeExhibitId) ?? EXHIBITS[0]
  const activePos = positions[activeExhibit.id] ?? { x: 0, y: 0 }

  const neighbors = useMemo(
    () => computeSpatialNeighbors(activeExhibit.id, positions, EXHIBITS),
    [activeExhibit.id, positions]
  )

  const zoomPercent = Math.round(viewport.zoom * 100)
  const layoutMeta =
    GALLERY_LAYOUTS.find((entry) => entry.id === layout) ?? GALLERY_LAYOUTS[0]

  const frustum = useMemo(() => {
    const viewW = 960 / viewport.zoom
    const viewH = 560 / viewport.zoom
    const left = Math.max(0, -viewport.x / viewport.zoom)
    const top = Math.max(0, -viewport.y / viewport.zoom)
    return {
      x: Math.min(FLOOR_WORLD_W - 80, left),
      y: Math.min(FLOOR_WORLD_H - 60, top),
      width: Math.min(FLOOR_WORLD_W, viewW),
      height: Math.min(FLOOR_WORLD_H, viewH),
    }
  }, [viewport])

  const recordChange = useCallback((source: ChangeSource, reason: string) => {
    setLastSource(source)
    setLastReason(reason)
  }, [])

  const runAgentMacro = useCallback(
    async (name: string, steps: AgentStep[]) => {
      setStaged(null)
      setStageNotice(null)
      const started = performance.now()
      const result = await agent.act({ steps })
      const latencyMs = Number((performance.now() - started).toFixed(1))
      refreshSnapshot()
      setRunReport({
        name,
        latencyMs,
        stepCount: result.steps.length,
        ok: result.ok,
        message: result.ok
          ? `${result.steps.length} steps in ${latencyMs} ms`
          : (result.error?.message ?? "Macro failed"),
      })
    },
    [agent, refreshSnapshot]
  )

  const runConstellationMacro = useCallback(() => {
    void runAgentMacro("Constellation", [
      {
        ref: "Spatial Exhibition Floor",
        action: "setLayout",
        args: ["constellation"],
      },
      {
        ref: "Spatial Exhibition Floor",
        action: "moveExhibit",
        args: ["chromolith", 552, 296],
      },
      {
        ref: "Spatial Exhibition Floor",
        action: "focusExhibit",
        args: ["chromolith"],
      },
      {
        ref: "Spatial Exhibition Floor",
        action: "setZoom",
        args: [1.02],
      },
    ])
  }, [runAgentMacro])

  const runGuidedTourMacro = useCallback(() => {
    void runAgentMacro("Guided Tour", [
      {
        ref: "Spatial Exhibition Floor",
        action: "focusExhibit",
        args: ["iris-caustics"],
      },
      {
        ref: "Spatial Exhibition Floor",
        action: "focusExhibit",
        args: ["helios-meridian"],
      },
      {
        ref: "Spatial Exhibition Floor",
        action: "focusExhibit",
        args: ["lumen-strata"],
      },
      {
        ref: "Spatial Exhibition Floor",
        action: "setZoom",
        args: [1.08],
      },
    ])
  }, [runAgentMacro])

  const runStageMonolith = useCallback(async () => {
    if (staged) {
      await staged.revert()
      setStaged(null)
    }
    const started = performance.now()
    const nextStaged = await stageChanges(agent, [
      { ref: "Spatial Exhibition Floor", key: "layout", value: "monolith" },
      { ref: "Floor Zoom", value: 112 },
    ])
    const latencyMs = Number((performance.now() - started).toFixed(1))
    const changed = nextStaged.applied.filter(
      (entry) => !Object.is(entry.before, entry.value)
    )
    if (changed.length === 0) {
      setStaged(null)
      setStageNotice(
        "Monolith at 112% is already active — no changes to stage."
      )
      refreshSnapshot()
      return
    }
    setStaged(nextStaged)
    setStageNotice(
      `Staged ${changed.length} change${changed.length === 1 ? "" : "s"} (Monolith · 112%) in ${latencyMs} ms.`
    )
    refreshSnapshot()
  }, [agent, refreshSnapshot, staged])

  const acceptStaged = useCallback(() => {
    setStaged(null)
    setStageNotice("Accepted curated Monolith layout.")
    refreshSnapshot()
  }, [refreshSnapshot])

  const revertStaged = useCallback(async () => {
    if (!staged) return
    await staged.revert()
    setStaged(null)
    setStageNotice("Reverted layout and zoom.")
    refreshSnapshot()
  }, [refreshSnapshot, staged])

  return (
    <div className="demo-spatial-gallery">
      <header className="sg-bar">
        <div className="sg-bar-left">
          <h2 className="sg-title">Spatial Pavilion</h2>
          <SegmentedControl
            aria-label="Exhibition Layout"
            className="sg-layout-control"
            value={layout}
            onValueChange={(next, details) => {
              if (!next) return
              recordChange(details.source, details.reason)
              withSource(details.source, () => gallery.setLayout(next))
            }}
          >
            <SegmentedControlIndicator />
            {GALLERY_LAYOUTS.map((preset) => (
              <SegmentedControlItem key={preset.id} value={preset.id}>
                {preset.label}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </div>

        <div className="sg-bar-right">
          <Field className="sg-zoom-field">
            <Slider
              value={zoomPercent}
              min={40}
              max={180}
              step={2}
              format={{ style: "unit", unit: "percent" }}
              onValueChange={(next, details) => {
                recordChange(details.source, details.reason)
                withSource(details.source, () => gallery.setZoom(next / 100))
              }}
            >
              <div className="sg-zoom-head">
                <FieldLabel>Floor Zoom</FieldLabel>
                <SliderValue />
              </div>
              <SliderControl>
                <SliderTrack>
                  <SliderIndicator />
                  <SliderThumb />
                </SliderTrack>
              </SliderControl>
            </Slider>
          </Field>

          <div className="sg-btn-row">
            <Toggle
              className="sg-toggle-btn"
              pressed={showVectors}
              onPressedChange={(pressed, details) => {
                setShowVectors(pressed)
                recordChange(details.source, details.reason)
              }}
            >
              Compass Vectors
            </Toggle>
            <Button
              className="sg-action-btn"
              onClick={(_event, { source }) => {
                recordChange(source, "press")
                withSource(source, () => gallery.fitAll())
              }}
            >
              Fit All Exhibits
            </Button>
            <Button
              className="sg-action-btn"
              onClick={(_event, { source }) => {
                setStaged(null)
                setStageNotice(null)
                recordChange(source, "press")
                withSource(source, () => gallery.resetFloor())
              }}
            >
              Reset Exhibition
            </Button>
          </div>
        </div>
      </header>

      <div className="sg-stage-grid">
        <div className="sg-floor-frame">
          <SpatialGalleryRoot
            aria-label="Spatial Exhibition Floor"
            controller={gallery}
            exhibits={EXHIBITS}
            value={selectedId}
            onValueChange={(next, details) => {
              setSelectedId(next)
              recordChange(details.source, details.reason)
            }}
            layout={layout}
            onLayoutChange={(next, details) => {
              setLayout(next)
              recordChange(details.source, details.reason)
            }}
            positions={positions}
            onPositionsChange={(next, details) => {
              setPositions(next)
              recordChange(details.source, details.reason)
            }}
            viewport={viewport}
            onViewportChange={(next, details) => {
              setViewport(next)
              recordChange(details.source, details.reason)
            }}
            onPreviewChange={(next) => {
              setPreviewId(next)
            }}
          >
            <SpatialGalleryPane>
              <SpatialGalleryWorld>
                <div className="sg-floor-watermark" aria-hidden="true">
                  <span className="sg-watermark-eyebrow">
                    PAVILION 04 · {layoutMeta.label.toUpperCase()}
                  </span>
                  <span className="sg-watermark-display">
                    Spatial Gallery
                  </span>
                </div>

                {showVectors && (
                  <svg
                    className="sg-vector-layer"
                    viewBox={`0 0 ${FLOOR_WORLD_W} ${FLOOR_WORLD_H}`}
                    aria-hidden="true"
                  >
                    {DIRECTION_META.map(({ dir, badge }) => {
                      const targetId = neighbors[dir]
                      if (!targetId) return null
                      const targetPos = positions[targetId]
                      if (!targetPos) return null
                      const x1 = activePos.x + CARD_WIDTH / 2
                      const y1 = activePos.y + CARD_HEIGHT / 2
                      const x2 = targetPos.x + CARD_WIDTH / 2
                      const y2 = targetPos.y + CARD_HEIGHT / 2
                      const mx = (x1 + x2) / 2
                      const my = (y1 + y2) / 2
                      return (
                        <g key={dir}>
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            className="sg-vector-line"
                          />
                          <circle
                            cx={mx}
                            cy={my}
                            r="11"
                            className="sg-vector-badge-bg"
                          />
                          <text x={mx} y={my} className="sg-vector-badge-text">
                            {badge}
                          </text>
                        </g>
                      )
                    })}
                  </svg>
                )}

                {EXHIBITS.map((exhibit) => {
                  const pos = positions[exhibit.id] ?? { x: 0, y: 0 }
                  return (
                    <SpatialGalleryExhibit
                      key={exhibit.id}
                      value={exhibit.id}
                      data-accent={exhibit.accent}
                    >
                      <div className="sg-card-top">
                        <span className="sg-card-code">{exhibit.code}</span>
                        <span className="sg-card-dom-pill">
                          #{exhibit.domIndex}
                        </span>
                      </div>

                      <ExhibitArtwork id={exhibit.id} accent={exhibit.accent} />

                      <h3 className="sg-card-title">{exhibit.title}</h3>

                      <div className="sg-card-footer">
                        <span>{exhibit.artist}</span>
                        <span className="sg-card-coords">
                          ({Math.round(pos.x)}, {Math.round(pos.y)})
                        </span>
                      </div>
                    </SpatialGalleryExhibit>
                  )
                })}
              </SpatialGalleryWorld>
            </SpatialGalleryPane>
          </SpatialGalleryRoot>

          <div className="sg-floor-hud" aria-hidden="true">
            <span className="sg-hud-chip">
              ({Math.round(viewport.x)}, {Math.round(viewport.y)}) · {zoomPercent}%
            </span>
            <span className="sg-hud-chip" data-source={lastSource}>
              SOURCE: {lastSource.toUpperCase()} · {lastReason}
            </span>
          </div>

          <section
            className="sg-dock-wrap"
            data-agent-hidden=""
            aria-label="Curatorial Agent Dock"
          >
            {(staged || stageNotice) && (
              <div className="sg-stage-banner" role="status">
                <p className="sg-stage-copy">
                  {stageNotice ?? "Staged curation preview active."}
                </p>
                {staged && (
                  <div className="sg-stage-btns">
                    <button
                      type="button"
                      className="sg-dock-btn"
                      data-tone="solid"
                      onClick={acceptStaged}
                    >
                      Accept Staged Layout
                    </button>
                    <button
                      type="button"
                      className="sg-dock-btn"
                      onClick={() => {
                        void revertStaged()
                      }}
                    >
                      Revert to Original
                    </button>
                  </div>
                )}
              </div>
            )}

            {drawerOpen && (
              <div className="sg-inspector-drawer">
                <div className="sg-inspector-head">
                  <span>
                    BRIDGE SNAPSHOT · {snapshot.length} CONTROLS
                    {runReport ? ` · ${runReport.name} (${runReport.message})` : ""}
                  </span>
                  <button
                    type="button"
                    className="sg-inspector-close"
                    onClick={() => setDrawerOpen(false)}
                  >
                    Close
                  </button>
                </div>
                <pre className="sg-snapshot-pre">
                  {JSON.stringify(snapshot, null, 2)}
                </pre>
              </div>
            )}

            <div className="sg-dock">
              <span className="sg-dock-label">CURATE</span>
              <button
                type="button"
                className="sg-dock-btn"
                aria-label="Agent: Curate Constellation Layout"
                onClick={runConstellationMacro}
              >
                Constellation
              </button>
              <button
                type="button"
                className="sg-dock-btn"
                aria-label="Agent: Guided Tour Fly-To"
                onClick={runGuidedTourMacro}
              >
                Guided Tour
              </button>
              <button
                type="button"
                className="sg-dock-btn"
                data-tone="accent"
                aria-label="Stage AI Monolith Curation"
                onClick={() => {
                  void runStageMonolith()
                }}
              >
                Stage Preview
              </button>
              <span className="sg-dock-sep" aria-hidden="true" />
              <button
                type="button"
                className="sg-dock-btn"
                aria-expanded={drawerOpen}
                onClick={() => {
                  const next = !drawerOpen
                  setDrawerOpen(next)
                  if (next) refreshSnapshot()
                }}
              >
                {drawerOpen ? "Hide JSON" : "Inspector"}
              </button>
            </div>
          </section>

          <div className="sg-radar" aria-hidden="true">
            <div className="sg-radar-head">
              <span>Floor Plan</span>
              <span>{EXHIBITS.length} Works</span>
            </div>
            <svg
              className="sg-radar-svg"
              viewBox={`0 0 ${FLOOR_WORLD_W} ${FLOOR_WORLD_H}`}
              onClick={(event) => {
                const svg = event.currentTarget
                const rect = svg.getBoundingClientRect()
                if (!rect.width || !rect.height) return
                const fx =
                  ((event.clientX - rect.left) / rect.width) * FLOOR_WORLD_W
                const fy =
                  ((event.clientY - rect.top) / rect.height) * FLOOR_WORLD_H
                gallery.panTo(fx, fy)
              }}
            >
              <rect
                x={frustum.x}
                y={frustum.y}
                width={frustum.width}
                height={frustum.height}
                rx="14"
                className="sg-radar-frustum"
              />
              {EXHIBITS.map((item) => {
                const pos = positions[item.id] ?? { x: 0, y: 0 }
                const active = item.id === activeExhibit.id
                return (
                  <rect
                    key={item.id}
                    x={pos.x}
                    y={pos.y}
                    width={CARD_WIDTH}
                    height={CARD_HEIGHT}
                    rx="20"
                    className="sg-radar-blip"
                    data-accent={item.accent}
                    data-active={active ? "" : undefined}
                    onClick={(event) => {
                      event.stopPropagation()
                      gallery.focusExhibit(item.id)
                    }}
                  />
                )
              })}
            </svg>
          </div>
        </div>

        <aside className="sg-plinth" aria-label="Curator Exhibit Plinth">
          <div className="sg-plinth-head">
            <p className="sg-plinth-eyebrow">
              {activeExhibit.code} · {previewId ? "Preview" : "Selected"}
            </p>
            <h3 className="sg-plinth-title">{activeExhibit.title}</h3>
            <p className="sg-plinth-artist">
              {activeExhibit.artist}, {activeExhibit.year}
            </p>
          </div>

          <ExhibitArtwork id={activeExhibit.id} accent={activeExhibit.accent} />

          <p className="sg-plinth-note">{activeExhibit.note}</p>

          <dl className="sg-plinth-specs">
            <dt>Wing</dt>
            <dd>{activeExhibit.wing}</dd>
            <dt>Medium</dt>
            <dd>{activeExhibit.medium}</dd>
            <dt>Floor XY</dt>
            <dd>
              ({Math.round(activePos.x)}, {Math.round(activePos.y)})
            </dd>
            <dt>Order</dt>
            <dd>
              #{activeExhibit.domIndex} of {EXHIBITS.length}
            </dd>
          </dl>

          <div className="sg-compass-box">
            <h4 className="sg-compass-heading">Spatial Neighbors</h4>
            <div className="sg-compass-grid">
              {DIRECTION_META.map(({ dir, label }) => {
                const targetId = neighbors[dir]
                const target = EXHIBITS.find((item) => item.id === targetId)
                return (
                  <Button
                    key={dir}
                    className="sg-compass-btn"
                    disabled={!target}
                    focusableWhenDisabled
                    onClick={(_event, { source }) => {
                      if (!target) return
                      recordChange(source, "press")
                      withSource(source, () => gallery.focusExhibit(target.id))
                    }}
                  >
                    <span className="sg-compass-dir">{label}</span>
                    <span className="sg-compass-target">
                      {target ? target.title : "Wall"}
                    </span>
                  </Button>
                )
              })}
            </div>
          </div>

          <p className="sg-kbd-legend">
            <kbd>↑↓←→</kbd> leap · <kbd>Alt+↑↓←→</kbd> move · <kbd>Enter</kbd>{" "}
            focus · <kbd>+</kbd>/<kbd>-</kbd> zoom
          </p>
        </aside>
      </div>
    </div>
  )
}
