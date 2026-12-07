"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import type { ColorGamut } from "@ui-sdk/react/color"
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaCanvas,
  ColorPickerAreaThumb,
  ColorPickerChannelInput,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from "@ui-sdk/react/color-picker"
import { stageChanges } from "@ui-sdk/react/history"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react"
import {
  AURA_SWATCHES,
  BENTO_PRESETS,
  BENTO_SHADERS,
  BENTO_SPANS,
  DEFAULT_BENTO_LAYOUT,
  TILE_META_BY_ID,
  computeBentoPlacements,
  deriveAuraTelemetry,
  type BentoLayoutValue,
  type BentoPresetId,
  type BentoShader,
  type BentoSpan,
  type BentoTileId,
} from "./bento-data"
import { BentoGridRoot, BentoGridTile } from "./bento-grid-parts"
import { TileVisual } from "./TileVisual"
import "./styles.css"

export const meta = {
  id: "09-bento-studio",
  number: "09",
  title: "3D Bento Architect & OKLCH Studio",
  subtitle:
    "Swiss editorial Bento grid with 2D spatial focus, multi-select spans, Display-P3 OKLCH pigment studio, and atomic AI staging.",
  inspiredBy: "Josef Müller-Brockmann · Apple ColorSync · Framer",
  uiSdkBehaviors: [
    "createReorder",
    "createSelection",
    "spatialMove",
    "ColorPicker(OKLCH)",
    "stageChanges",
  ],
  agentHighlight:
    "Stages multi-control Bento geometry + OKLCH wide-gamut palettes live via stageChanges(agent, ...) with instant Accept or deterministic Revert.",
} as const

type ActivityEvent = {
  id: number
  control: string
  detail: string
  source: string
  reason: string
}

type StagedSession = {
  presetId: BentoPresetId
  label: string
  summary: string
  elapsedMs: number
  appliedCount: number
  beforeOklch: string
  afterOklch: string
  revert: () => Promise<unknown>
}

const SPAN_LABELS: Record<BentoSpan, string> = {
  "1x1": "1×1",
  "2x1": "2×1",
  "2x2": "2×2",
}

const SHADER_LABELS: Record<BentoShader, string> = {
  aurora: "Aurora",
  spotlight: "Spotlight",
  prism: "Prism",
  hologram: "Hologram",
  obsidian: "Obsidian",
}

export function Demo({ agent }: { agent?: ReturnType<typeof createAgent> }) {
  const [localAgent] = useState(() => (agent ? null : createAgent()))
  const activeAgent = agent ?? localAgent!

  const [layout, setLayout] = useState<BentoLayoutValue>(() =>
    DEFAULT_BENTO_LAYOUT.map((tile) => ({ ...tile }))
  )
  const [selected, setSelected] = useState<string[]>(["aurora"])
  const [auraColor, setAuraColor] = useState<string>(BENTO_PRESETS["studio-default"].oklch)
  const [gamutMode, setGamutMode] = useState<ColorGamut>("p3")
  const [lastSource, setLastSource] = useState<string>("idle")
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null)
  const [events, setEvents] = useState<ActivityEvent[]>([])
  const [staged, setStaged] = useState<StagedSession | null>(null)
  const [showSnapshot, setShowSnapshot] = useState(false)
  const [snapshotJson, setSnapshotJson] = useState("")

  const rootRef = useRef<HTMLDivElement>(null)
  const eventSeqRef = useRef(0)
  const stagedRef = useRef<StagedSession | null>(null)

  const recordEvent = useCallback(
    (control: string, detail: string, source: string, reason: string) => {
      eventSeqRef.current += 1
      setLastSource(source)
      setEvents((prev) => [
        { id: eventSeqRef.current, control, detail, source, reason },
        ...prev.slice(0, 5),
      ])
    },
    []
  )

  const aura = useMemo(
    () => deriveAuraTelemetry(auraColor, gamutMode),
    [auraColor, gamutMode]
  )

  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return
    el.style.setProperty("--bento-aura", aura.oklchCss)
    el.style.setProperty("--bento-aura-text", aura.textSafeCss)
    el.style.setProperty("--bento-on-aura", aura.onAccentCss)
    el.style.setProperty("--bento-aura-tint", aura.surfaceTintCss)
    el.style.setProperty("--bento-aura-complement", aura.complementCss)
    el.style.setProperty("--bento-aura-analogous", aura.analogousCss)
    el.style.setProperty("--bento-aura-hex", aura.srgbHex)
  }, [aura])

  const layoutById = useMemo(
    () => new Map(layout.map((tile) => [tile.id, tile])),
    [layout]
  )

  const activeTargets = useMemo<BentoTileId[]>(() => {
    const picked = selected.filter((id): id is BentoTileId => layoutById.has(id as BentoTileId))
    if (picked.length > 0) return picked
    return layout[0] ? [layout[0].id] : []
  }, [selected, layoutById, layout])

  const primaryTile = activeTargets[0] ? layoutById.get(activeTargets[0]) : layout[0]
  const currentSpan: BentoSpan = primaryTile?.span ?? "2x2"
  const currentShader: BentoShader = primaryTile?.shader ?? "aurora"

  const placements = useMemo(() => computeBentoPlacements(layout, 4), [layout])

  const handleBatchSpan = (nextSpan: string | null, source: string, reason: string) => {
    if (!nextSpan || !(BENTO_SPANS as readonly string[]).includes(nextSpan)) return
    const targetSet = new Set(activeTargets)
    setLayout((prev) =>
      prev.map((tile) =>
        targetSet.has(tile.id) ? { ...tile, span: nextSpan as BentoSpan } : tile
      )
    )
    recordEvent(
      "Tile Span Size",
      `${activeTargets.length} tile(s) -> ${nextSpan}`,
      source,
      reason
    )
  }

  const handleBatchShader = (nextShader: string | null, source: string, reason: string) => {
    if (!nextShader || !(BENTO_SHADERS as readonly string[]).includes(nextShader)) return
    const targetSet = new Set(activeTargets)
    setLayout((prev) =>
      prev.map((tile) =>
        targetSet.has(tile.id) ? { ...tile, shader: nextShader as BentoShader } : tile
      )
    )
    recordEvent(
      "Tile Shader Surface",
      `${activeTargets.length} tile(s) -> ${nextShader}`,
      source,
      reason
    )
  }

  const previewAiPreset = async (presetId: BentoPresetId) => {
    const preset = BENTO_PRESETS[presetId]
    const priorBeforeOklch = stagedRef.current?.beforeOklch
    if (stagedRef.current) {
      await stagedRef.current.revert()
      stagedRef.current = null
    }

    const colorSnapshot = activeAgent
      .snapshot()
      .find((entry) => !entry.offPage && entry.label === "OKLCH Aura Studio")
    const beforeOklch =
      priorBeforeOklch ??
      (typeof colorSnapshot?.value === "string" ? colorSnapshot.value : auraColor)

    const startedAt = performance.now()
    const result = await stageChanges(activeAgent, [
      { ref: "Bento Grid Architect", value: preset.layout.map((tile) => ({ ...tile })) },
      { ref: "Gamut Envelope", value: preset.gamut },
      { ref: "OKLCH Aura Studio", value: preset.oklch },
    ])
    const elapsedMs = Number((performance.now() - startedAt).toFixed(2))
    setLastLatencyMs(elapsedMs)

    const session: StagedSession = {
      presetId,
      label: preset.label,
      summary: preset.summary,
      elapsedMs,
      appliedCount: result.applied.length,
      beforeOklch,
      afterOklch: preset.oklch,
      revert: result.revert,
    }
    stagedRef.current = session
    setStaged(session)
    recordEvent(
      "stageChanges",
      `Staged ${preset.label} (${result.applied.length} controls)`,
      "agent",
      "stage-preview"
    )
  }

  const acceptStagedRedesign = () => {
    const current = stagedRef.current
    if (!current) return
    stagedRef.current = null
    setStaged(null)
    recordEvent("stageChanges", `Accepted ${current.label}`, "agent", "stage-accept")
  }

  const revertStagedRedesign = async () => {
    const current = stagedRef.current
    if (!current) return
    const startedAt = performance.now()
    await current.revert()
    const elapsedMs = Number((performance.now() - startedAt).toFixed(2))
    stagedRef.current = null
    setStaged(null)
    setLastLatencyMs(elapsedMs)
    recordEvent("stageChanges", `Reverted ${current.label}`, "agent", "stage-revert")
  }

  const runDirectAgentChoreo = async () => {
    if (stagedRef.current) {
      await stagedRef.current.revert()
      stagedRef.current = null
      setStaged(null)
    }
    const startedAt = performance.now()
    const result = await activeAgent.act({
      steps: [
        { ref: "Bento Grid Architect", action: "reorderTile", args: ["floating-matrix", 0] },
        { ref: "Bento Grid Architect", action: "resizeTile", args: ["floating-matrix", "2x2"] },
        { ref: "OKLCH Aura Studio", action: "setValue", args: ["oklch(0.58 0.18 158)"] },
      ],
    })
    const elapsedMs = Number((performance.now() - startedAt).toFixed(2))
    setLastLatencyMs(elapsedMs)
    recordEvent(
      "agent.act",
      result.ok ? `3-step choreography ok (${elapsedMs}ms)` : result.error?.message ?? "Failed",
      "agent",
      "agent-act"
    )
  }

  const toggleSnapshotView = () => {
    const next = !showSnapshot
    setShowSnapshot(next)
    if (next) {
      const visible = activeAgent
        .snapshot()
        .filter((entry) => !entry.offPage && entry.component !== "more")
      setSnapshotJson(JSON.stringify(visible, null, 2))
    }
  }

  return (
    <div
      ref={rootRef}
      className="demo-bento-studio"
      data-staged={staged ? "true" : "false"}
    >
      <div className="bento-rail">
        <div className="bento-rail-brand">
          <h2 className="bento-wordmark">Bento &amp; OKLCH</h2>
          <span className="bento-rail-divider" aria-hidden="true" />
          <div className="bento-status-strip">
            <span className="bento-status-chip">
              <span className="bento-swatch-dot" aria-hidden="true" />
              {aura.oklchCss}
            </span>
            <span className="bento-status-chip" data-source={lastSource}>
              SRC: {lastSource.toUpperCase()}
            </span>
          </div>
        </div>

        <div className="bento-rail-controls">
          <div className="bento-control-inline">
            <span className="bento-control-label">Span ({activeTargets.length})</span>
            <SegmentedControl
              aria-label="Tile Span Size"
              value={currentSpan}
              onValueChange={(next, details) =>
                handleBatchSpan(next, details.source, details.reason)
              }
            >
              <SegmentedControlIndicator />
              {BENTO_SPANS.map((span) => (
                <SegmentedControlItem key={span} value={span}>
                  {SPAN_LABELS[span]}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>

          <div className="bento-control-inline">
            <span className="bento-control-label">Finish</span>
            <SegmentedControl
              aria-label="Tile Shader Surface"
              value={currentShader}
              onValueChange={(next, details) =>
                handleBatchShader(next, details.source, details.reason)
              }
            >
              <SegmentedControlIndicator />
              {BENTO_SHADERS.map((shader) => (
                <SegmentedControlItem key={shader} value={shader}>
                  {SHADER_LABELS[shader]}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>

          <div className="bento-action-buttons">
            <Button
              onClick={(_event, { source }) => {
                const all = layout.map((tile) => tile.id)
                setSelected(all)
                recordEvent("Select All Tiles", `${all.length} tiles`, source, "select-all")
              }}
            >
              Select All Tiles
            </Button>
            <Button
              disabled={selected.length === 0}
              focusableWhenDisabled
              onClick={(_event, { source }) => {
                setSelected([])
                recordEvent("Clear Tile Selection", "0 tiles", source, "clear-selection")
              }}
            >
              Clear Tile Selection
            </Button>
            <Button
              onClick={(_event, { source }) => {
                const preset = BENTO_PRESETS["studio-default"]
                stagedRef.current = null
                setStaged(null)
                setLayout(preset.layout.map((tile) => ({ ...tile })))
                setAuraColor(preset.oklch)
                setGamutMode(preset.gamut)
                setSelected(["aurora"])
                recordEvent("Reset Default Grid", "Studio Default", source, "reset")
              }}
            >
              Reset Default Grid
            </Button>
          </div>
        </div>
      </div>

      <div className="bento-workbench">
        <section className="bento-canvas-pane" aria-label="Bento Layout Workspace">
          <BentoGridRoot
            aria-label="Bento Grid Architect"
            value={layout}
            onValueChange={(next, details) => {
              setLayout(next)
              recordEvent(
                "Bento Grid Architect",
                `${details.reason} (${next[0]?.id ?? ""})`,
                details.source,
                details.reason
              )
            }}
            selected={selected}
            onSelectedChange={(next, details) => {
              setSelected(next)
              recordEvent(
                "Tile Selection",
                `${next.length} selected`,
                details.source,
                details.reason
              )
            }}
          >
            {(gridState) => {
              const liveTiles = gridState.order
                .map((id) => layoutById.get(id as BentoTileId))
                .filter((tile): tile is (typeof layout)[number] => Boolean(tile))
              const livePlacements = computeBentoPlacements(liveTiles, 4)

              return liveTiles.map((tile) => {
                const tileMeta = TILE_META_BY_ID[tile.id]
                const pos = livePlacements.byId.get(tile.id)
                const coord = pos ? `C${pos.col + 1}·R${pos.row + 1}` : "C1·R1"
                return (
                  <BentoGridTile
                    key={tile.id}
                    value={tile.id}
                    span={tile.span}
                    shader={tile.shader}
                  >
                    {(tileState) => (
                      <>
                        <div className="bento-tile-top">
                          <div className="bento-tile-heading">
                            <span className="bento-tile-category">{tileMeta.category}</span>
                            <span className="bento-tile-title">{tileMeta.title}</span>
                          </div>
                          <div className="bento-tile-badges">
                            <span className="bento-tile-chip">{SPAN_LABELS[tile.span]}</span>
                            <span className="bento-tile-select-dot" aria-hidden="true">
                              ✓
                            </span>
                          </div>
                        </div>

                        <TileVisual
                          id={tile.id}
                          aura={aura}
                          efficiency={livePlacements.efficiency}
                          selectedCount={gridState.selectedCount}
                          coord={coord}
                        />

                        <div className="bento-tile-foot">
                          <span className="bento-tile-sub">{tileMeta.subtitle}</span>
                          {tileState.grabbed && tileState.dropIndex !== null ? (
                            <span className="bento-drop-pill">
                              DROP #{tileState.dropIndex}
                            </span>
                          ) : (
                            <span className="bento-tile-coord">{coord}</span>
                          )}
                        </div>
                      </>
                    )}
                  </BentoGridTile>
                )
              })
            }}
          </BentoGridRoot>

          <div className="bento-grid-footer">
            <div className="bento-kbd-legend">
              <span>
                <kbd className="bento-kbd">Arrows</kbd> spatial focus
              </span>
              <span>
                <kbd className="bento-kbd">Space</kbd> / <kbd className="bento-kbd">⌘ Click</kbd>{" "}
                multi-select
              </span>
              <span>
                <kbd className="bento-kbd">Enter</kbd> + <kbd className="bento-kbd">Arrows</kbd>{" "}
                reorder
              </span>
            </div>
            <span className="bento-density-readout">
              {selected.length} selected · {placements.efficiency}% pack density
            </span>
          </div>
        </section>

        <aside className="bento-color-pane" aria-label="OKLCH Gamut Studio">
          <div className="bento-panel-head">
            <h3 className="bento-panel-title">OKLCH Studio</h3>
            <span className="bento-gamut-tag">
              {aura.inSrgb ? "sRGB" : aura.inP3 ? "DISPLAY-P3" : "WIDE"}
            </span>
          </div>

          <SegmentedControl
            aria-label="Gamut Envelope"
            value={gamutMode}
            onValueChange={(next, details) => {
              if (next === "srgb" || next === "p3") {
                setGamutMode(next)
                recordEvent("Gamut Envelope", next.toUpperCase(), details.source, details.reason)
              }
            }}
          >
            <SegmentedControlIndicator />
            <SegmentedControlItem value="srgb">sRGB</SegmentedControlItem>
            <SegmentedControlItem value="p3">Display P3</SegmentedControlItem>
          </SegmentedControl>

          <ColorPicker
            aria-label="OKLCH Aura Studio"
            space="oklch"
            gamut={gamutMode}
            value={auraColor}
            onValueChange={(next, details) => {
              setAuraColor(next)
              recordEvent("OKLCH Aura Studio", next, details.source, details.reason)
            }}
          >
            <ColorPickerArea>
              <ColorPickerAreaCanvas />
              <ColorPickerAreaThumb />
            </ColorPickerArea>

            <ColorPickerSlider channel="hue">
              <ColorPickerSliderThumb />
            </ColorPickerSlider>

            <div className="bento-color-channels">
              <div className="bento-channel-cell">
                <span className="bento-channel-caption">L%</span>
                <ColorPickerChannelInput channel="lightness" aria-label="OKLCH Lightness" />
              </div>
              <div className="bento-channel-cell">
                <span className="bento-channel-caption">C</span>
                <ColorPickerChannelInput channel="chroma" aria-label="OKLCH Chroma" />
              </div>
              <div className="bento-channel-cell">
                <span className="bento-channel-caption">H°</span>
                <ColorPickerChannelInput channel="hue" aria-label="OKLCH Hue" />
              </div>
            </div>

            <div className="bento-color-input-row">
              <ColorPickerSwatch />
              <ColorPickerInput aria-label="OKLCH CSS Value" />
            </div>

            <ColorPickerSwatches aria-label="OKLCH Aura Presets">
              {AURA_SWATCHES.map((swatch) => (
                <ColorPickerSwatchItem key={swatch.value} value={swatch.value} />
              ))}
            </ColorPickerSwatches>
          </ColorPicker>

          <div className="bento-color-metrics">
            <div className="bento-metric-box">
              <span className="bento-metric-k">sRGB HEX</span>
              <span className="bento-metric-v">{aura.srgbHex}</span>
            </div>
            <div className="bento-metric-box">
              <span className="bento-metric-k">INK CONTRAST</span>
              <span className="bento-metric-v">{aura.contrastOnLight}:1 AA</span>
            </div>
          </div>
        </aside>
      </div>

      <section
        className="bento-stage-dock"
        data-agent-hidden=""
        aria-label="Agent Arena and AI Layout Staging"
      >
        <div className="bento-dock-bar">
          <div className="bento-dock-meta">
            <span className="bento-dock-dot" aria-hidden="true" />
            <span className="bento-dock-label">stageChanges</span>
            <span className="bento-dock-stat">
              {lastLatencyMs !== null ? `${lastLatencyMs}ms` : "<2ms"} · 1 atomic batch
            </span>
          </div>

          <div className="bento-dock-actions">
            <Button
              className="bento-btn-ink"
              onClick={() => previewAiPreset("editorial")}
            >
              Preview AI Editorial Layout
            </Button>
            <Button
              className="bento-btn-ink"
              onClick={() => previewAiPreset("cyber-hero")}
            >
              Preview AI Cyber Hero
            </Button>
            <Button onClick={runDirectAgentChoreo}>Run Agent 3-Step Choreo</Button>
            <Button onClick={toggleSnapshotView}>
              {showSnapshot ? "Hide Agent Snapshot" : "Inspect Agent Snapshot"}
            </Button>
          </div>
        </div>

        {staged && (
          <div className="bento-staged-banner" role="status" aria-live="polite">
            <div className="bento-staged-info">
              <span className="bento-staged-kicker">
                STAGED PREVIEW ACTIVE · {staged.appliedCount} CONTROLS IN {staged.elapsedMs}ms
              </span>
              <p className="bento-staged-summary">
                <strong>{staged.label}</strong> — {staged.summary} ({staged.beforeOklch} →{" "}
                {staged.afterOklch})
              </p>
            </div>
            <div className="bento-staged-controls">
              <Button className="bento-btn-accent" onClick={acceptStagedRedesign}>
                Accept AI Redesign
              </Button>
              <Button className="bento-btn-danger" onClick={revertStagedRedesign}>
                Revert to Original
              </Button>
            </div>
          </div>
        )}

        {showSnapshot && (
          <div className="bento-drawer">
            <div className="bento-drawer-col">
              <span className="bento-drawer-label">Live Agent Snapshot JSON</span>
              <pre className="bento-snapshot-pre" aria-label="Live Agent Snapshot JSON">
                {snapshotJson}
              </pre>
            </div>
            <div className="bento-drawer-col">
              <span className="bento-drawer-label">Recent Source Telemetry</span>
              {events.length === 0 ? (
                <p className="bento-drawer-empty">
                  Interact with tiles, OKLCH canvas, or preview an AI layout.
                </p>
              ) : (
                <ul className="bento-log-list">
                  {events.map((ev) => (
                    <li key={ev.id} className="bento-log-item">
                      <span>
                        {ev.control}: {ev.detail}
                      </span>
                      <span className="bento-log-source" data-source={ev.source}>
                        {ev.source}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
