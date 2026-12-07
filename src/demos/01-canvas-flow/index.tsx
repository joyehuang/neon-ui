"use client"

import type { ChangeDetails, Viewport, ViewportReason } from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaCanvas,
  ColorPickerAreaThumb,
  ColorPickerChannelInput,
  ColorPickerEyeDropper,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
  type ColorPickerSpace,
} from "@ui-sdk/react/color-picker"
import { Field, FieldLabel } from "@ui-sdk/react/field"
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
import { Toolbar } from "@ui-sdk/react/toolbar"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  DEFAULT_WAVE_COLOR,
  deriveOpticalFinish,
  OPTICAL_SWATCHES,
} from "./color-finish"
import {
  bezierEdgePath,
  cloneGraph,
  EFFECT_NODE_KINDS,
  evaluateShaderGraph,
  INITIAL_SHADER_GRAPH,
  parsePortKey,
  portCanvasPoint,
  SHADER_NODE_SPECS,
  WAVE_PATCH_PRESETS,
  type CanvasMode,
  type ShaderGraph,
  type ShaderNode,
  type ShaderNodeKind,
  type WavePatchPreset,
} from "./graph"
import { startDemoReel } from "./demo-reel"
import { NodeScopeSvg } from "./NodeScopeSvg"
import { playStudioSfx } from "./sfx"
import type { ShaderCanvasValueChangeReason } from "./shader-canvas"
import {
  createShaderCanvasController,
  ShaderCanvasEdges,
  ShaderCanvasHandle,
  ShaderCanvasLasso,
  ShaderCanvasNode,
  ShaderCanvasPort,
  ShaderCanvasRoot,
  ShaderCanvasSurface,
  ShaderCanvasWorld,
} from "./shader-canvas-parts"
import { ShaderPreviewCanvas, type ShaderStats } from "./ShaderPreviewCanvas"
import "./styles.css"

export const meta = {
  id: "01-canvas-flow",
  number: "01",
  title: "Optical Wave Studio",
  subtitle:
    "Full-bleed luminous optical wave node synthesizer with 10 distinct shader nodes, Bezier cables, inline scrubbers, and spatial keyboard craft.",
  inspiredBy: "TouchDesigner · Teenage Engineering · Rauno Spatial Craft",
  uiSdkBehaviors: [
    "createViewport",
    "createMove",
    "createResize",
    "createConnect",
    "createLasso",
    "spatialMove",
  ],
  agentHighlight:
    "Powered by headless @ui-sdk/core canvas behaviors (move, resize, connect, lasso, viewport zoom/pan, and 2D spatial keyboard focus).",
} as const

const MINIMAP_W = 136
const MINIMAP_H = 76
const UNIFORM_BARS = [
  { key: "oscillator", label: "OSC" },
  { key: "noise", label: "NOI" },
  { key: "prism", label: "PRS" },
  { key: "vortex", label: "VTX" },
  { key: "quantize", label: "STP" },
  { key: "echo", label: "ECH" },
  { key: "particles", label: "SPK" },
  { key: "kaleidoscope", label: "KAL" },
  { key: "feedback", label: "GLT" },
  { key: "bloom", label: "BLM" },
] as const

const SPAWN_BUTTON_META: Record<
  ShaderNodeKind,
  { short: string; label: string }
> = {
  oscillator: { short: "+ Osc", label: "Add Oscillator Node" },
  noise: { short: "+ Noise", label: "Add Noise Node" },
  prism: { short: "+ Prism", label: "Add Prism Node" },
  vortex: { short: "+ Vortex", label: "Add Vortex Node" },
  quantize: { short: "+ Step", label: "Add Step Quantizer Node" },
  echo: { short: "+ Echo", label: "Add Echo Tunnel Node" },
  particles: { short: "+ Spark", label: "Add Spark Particle Node" },
  kaleidoscope: { short: "+ Kaleido", label: "Add Kaleidoscope Node" },
  feedback: { short: "+ Glitch", label: "Add Glitch Node" },
  bloom: { short: "+ Bloom", label: "Add Bloom Node" },
}

export function Demo({
  agent: _externalAgent,
  standalone = false,
}: {
  agent?: ReturnType<typeof createAgent>
  standalone?: boolean
}) {
  const [controller] = useState(() => createShaderCanvasController())
  const rootRef = useRef<HTMLDivElement | null>(null)
  const scrubberNodesRef = useRef(new Map<string, HTMLDivElement>())

  const demoPlayingRef = useRef(false)
  const demoActingRef = useRef(false)
  const demoCancelRef = useRef<(() => void) | null>(null)
  const demoOpenedCinemaRef = useRef(false)
  const scrubbingNodeRef = useRef<string | null>(null)

  const [graph, setGraph] = useState<ShaderGraph>(() =>
    cloneGraph(INITIAL_SHADER_GRAPH)
  )
  const [mode, setMode] = useState<CanvasMode>("select")
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [zoomPct, setZoomPct] = useState(100)
  const [waveColor, setWaveColor] = useState(DEFAULT_WAVE_COLOR)
  const [colorSpace, setColorSpace] = useState<ColorPickerSpace>("hsv")
  const [pulseSpeed, setPulseSpeed] = useState(54)
  const [aberration, setAberration] = useState(30)
  const [activePresetId, setActivePresetId] = useState<string | null>(null)

  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)

  const [demoPlaying, setDemoPlaying] = useState(false)
  const [demoCue, setDemoCue] = useState<string | null>(null)
  const [cinemaMode, setCinemaMode] = useState(false)
  const [sfxEnabled, setSfxEnabled] = useState(false)
  const [shaderStats, setShaderStats] = useState<ShaderStats>({
    backend: "OPTICAL 2D",
    fps: 60,
  })
  const [scrubbingNodeId, setScrubbingNodeId] = useState<string | null>(null)

  const sfxRef = useRef(sfxEnabled)
  sfxRef.current = sfxEnabled
  const graphRef = useRef(graph)
  graphRef.current = graph

  const pipeline = useMemo(() => evaluateShaderGraph(graph), [graph])
  const opticalFinish = useMemo(
    () => deriveOpticalFinish(waveColor),
    [waveColor]
  )

  const minimapBounds = useMemo(() => {
    let minX = 0
    let minY = 0
    let maxX = 880
    let maxY = 440
    for (const node of graph.nodes) {
      minX = Math.min(minX, node.x - 24)
      minY = Math.min(minY, node.y - 24)
      maxX = Math.max(maxX, node.x + node.width + 24)
      maxY = Math.max(maxY, node.y + node.height + 24)
    }
    return {
      minX,
      minY,
      spanX: Math.max(320, maxX - minX),
      spanY: Math.max(220, maxY - minY),
    }
  }, [graph.nodes])

  const stopDemoTimers = useCallback(() => {
    demoCancelRef.current?.()
    demoCancelRef.current = null
    rootRef.current?.style.setProperty("--cf-demo-progress", "0")
  }, [])

  const stopDemo = useCallback(
    (statusLabel?: string) => {
      stopDemoTimers()
      demoPlayingRef.current = false
      demoActingRef.current = false
      if (demoOpenedCinemaRef.current) {
        demoOpenedCinemaRef.current = false
        setCinemaMode(false)
      }
      setDemoPlaying(false)
      setDemoCue(statusLabel ?? null)
    },
    [stopDemoTimers]
  )

  const cancelDemoOnManualInput = useCallback(() => {
    if (demoPlayingRef.current && !demoActingRef.current) {
      stopDemo("Manual control")
    }
  }, [stopDemo])

  const syncUndoFlags = useCallback(() => {
    setCanUndo(Boolean(controller.canUndo()))
    setCanRedo(Boolean(controller.canRedo()))
  }, [controller])

  useEffect(() => {
    syncUndoFlags()
  }, [syncUndoFlags, graph])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const fiberDur = `${(2.05 - (pulseSpeed / 100) * 1.35).toFixed(2)}s`
    root.style.setProperty("--cf-fiber-dur", fiberDur)
    root.style.setProperty("--cf-wave-rgb", opticalFinish.rgbCss)
    root.style.setProperty("--cf-wave-hex", opticalFinish.hex)
    root.style.setProperty(
      "--cf-aura-alpha",
      pipeline.hasOutputSignal
        ? (0.14 + (aberration / 100) * 0.22).toFixed(2)
        : "0.04"
    )
  }, [
    aberration,
    opticalFinish.hex,
    opticalFinish.rgbCss,
    pipeline.hasOutputSignal,
    pulseSpeed,
  ])

  useEffect(() => {
    for (const node of graph.nodes) {
      const el = scrubberNodesRef.current.get(node.id)
      if (el) {
        el.style.setProperty("--cf-scrubber-pct", `${node.intensity}%`)
      }
    }
  }, [graph.nodes])

  useEffect(() => {
    return () => {
      stopDemoTimers()
      demoPlayingRef.current = false
    }
  }, [stopDemoTimers])

  const handleGraphChange = useCallback(
    (
      next: ShaderGraph,
      details: ChangeDetails<ShaderCanvasValueChangeReason>
    ) => {
      if (!demoActingRef.current) {
        cancelDemoOnManualInput()
        if (details.reason !== "imperative") {
          setActivePresetId(null)
        }
      }
      if (details.reason === "connect-key" || details.reason === "add-node") {
        playStudioSfx(sfxRef.current, "wire")
      } else if (details.reason === "drag" && next.edges.length !== graph.edges.length) {
        playStudioSfx(sfxRef.current, "wire")
      }
      setGraph(next)
      queueMicrotask(syncUndoFlags)
    },
    [cancelDemoOnManualInput, graph.edges.length, syncUndoFlags]
  )

  const handleViewportChange = useCallback(
    (next: Viewport, _details: ChangeDetails<ViewportReason>) => {
      if (!demoActingRef.current) {
        cancelDemoOnManualInput()
      }
      setZoomPct(Math.round(next.zoom * 100))
    },
    [cancelDemoOnManualInput]
  )

  const applyPreset = useCallback(
    (preset: WavePatchPreset, fromDemo = false) => {
      if (!fromDemo) {
        cancelDemoOnManualInput()
      }
      controller.setValue(cloneGraph(preset.graph))
      setWaveColor(preset.waveColor)
      setPulseSpeed(preset.pulseSpeed)
      setAberration(preset.aberration)
      setActivePresetId(preset.id)
      playStudioSfx(sfxRef.current, "stage")
      window.requestAnimationFrame(() => {
        demoActingRef.current = true
        try {
          controller.fitView()
        } finally {
          demoActingRef.current = false
        }
      })
      queueMicrotask(syncUndoFlags)
    },
    [cancelDemoOnManualInput, controller, syncUndoFlags]
  )

  const handleSpawnEffect = useCallback(
    (kind: ShaderNodeKind, source: string) => {
      cancelDemoOnManualInput()
      setActivePresetId(null)
      const candidates = [
        { x: 304, y: 416 },
        { x: 568, y: 316 },
        { x: 32, y: 316 },
        { x: 568, y: 44 },
        { x: 824, y: 128 },
        { x: 304, y: 44 },
      ]
      const overlaps = (cx: number, cy: number) =>
        graph.nodes.some(
          (n) =>
            cx < n.x + n.width + 16 &&
            cx + 220 + 16 > n.x &&
            cy < n.y + n.height + 16 &&
            cy + 146 + 16 > n.y
        )
      const effectCount = graph.nodes.filter(
        (n) => n.kind !== "oscillator" && n.kind !== "bloom"
      ).length
      const chosen = candidates.find((pt) => !overlaps(pt.x, pt.y)) ?? {
        x: 288 + (effectCount % 3) * 248,
        y: 416 + Math.floor(effectCount / 3) * 172,
      }
      withSource(source as "mouse" | "keyboard", () => {
        controller.addNode(kind, undefined, chosen.x, chosen.y, undefined, {
          autoWire: true,
        })
      })
      window.requestAnimationFrame(() => {
        demoActingRef.current = true
        try {
          controller.fitView()
        } finally {
          demoActingRef.current = false
        }
      })
    },
    [cancelDemoOnManualInput, controller, graph.nodes]
  )

  const runDemoStep = useCallback((fn: () => void) => {
    demoActingRef.current = true
    try {
      fn()
    } finally {
      demoActingRef.current = false
    }
  }, [])

  const startDemo = useCallback(() => {
    if (demoPlayingRef.current) {
      stopDemo()
      return
    }

    stopDemoTimers()
    demoPlayingRef.current = true
    demoOpenedCinemaRef.current = false
    setDemoPlaying(true)

    demoCancelRef.current = startDemoReel({
      applyGraph: (next) =>
        runDemoStep(() => {
          graphRef.current = next
          controller.setValue(next)
        }),
      moveNode: (nodeId, x, y) =>
        runDemoStep(() => {
          if (!graphRef.current.nodes.some((n) => n.id === nodeId)) return
          try {
            controller.moveNode(nodeId, x, y)
          } catch {
            // Skip frame if controlled React sync is still committing
          }
        }),
      setNodeParam: (nodeId, intensity) =>
        runDemoStep(() => {
          if (!graphRef.current.nodes.some((n) => n.id === nodeId)) return
          try {
            controller.setNodeParam(nodeId, intensity)
          } catch {
            // Skip frame if controlled React sync is still committing
          }
        }),
      fitView: () => runDemoStep(() => controller.fitView()),
      setWaveColor: (hex) =>
        runDemoStep(() => setWaveColor((prev) => (prev === hex ? prev : hex))),
      setColorSpace: (space) =>
        runDemoStep(() => setColorSpace((prev) => (prev === space ? prev : space))),
      setPulseSpeed: (value) =>
        runDemoStep(() => setPulseSpeed((prev) => (prev === value ? prev : value))),
      setAberration: (value) =>
        runDemoStep(() => setAberration((prev) => (prev === value ? prev : value))),
      setCinemaMode: (open) =>
        runDemoStep(() => {
          demoOpenedCinemaRef.current = open
          setCinemaMode(open)
        }),
      setActivePresetId: (id) => setActivePresetId(id),
      setCue: (cue) => setDemoCue(cue),
      setProgress: (ratio) => {
        rootRef.current?.style.setProperty(
          "--cf-demo-progress",
          Math.max(0, Math.min(1, ratio)).toFixed(4)
        )
      },
      playSfx: (kind) => playStudioSfx(sfxRef.current, kind),
      onComplete: () => {
        demoCancelRef.current = null
        demoOpenedCinemaRef.current = false
        demoPlayingRef.current = false
        demoActingRef.current = false
        rootRef.current?.style.setProperty("--cf-demo-progress", "0")
        setDemoPlaying(false)
        setDemoCue("Showcase complete")
        queueMicrotask(syncUndoFlags)
      },
    })
  }, [controller, runDemoStep, stopDemo, stopDemoTimers, syncUndoFlags])

  const commitScrubberPointer = useCallback(
    (nodeId: string, clientX: number, target: HTMLDivElement) => {
      const rect = target.getBoundingClientRect()
      if (rect.width <= 0) return
      const pct = Math.max(
        5,
        Math.min(100, Math.round(((clientX - rect.left) / rect.width) * 100))
      )
      cancelDemoOnManualInput()
      withSource("mouse", () => controller.setNodeParam(nodeId, pct))
    },
    [cancelDemoOnManualInput, controller]
  )

  return (
    <div
      ref={rootRef}
      className="demo-canvas-flow"
      data-standalone={standalone ? "" : undefined}
      data-demo-playing={demoPlaying ? "" : undefined}
    >
      <header className="cf-studio-bar" data-agent-hidden="">
        <div className="cf-demo-progress" aria-hidden="true" />
        <div className="cf-studio-left">
          <div className="cf-brand">
            <span className="cf-brand-dot" aria-hidden="true" />
            <span className="cf-brand-title">Wave Studio</span>
          </div>
          <span
            className="cf-micro-pill"
            data-signal={pipeline.hasOutputSignal ? "on" : "off"}
          >
            <span className="cf-micro-dot" aria-hidden="true" />
            {pipeline.chainSummary}
          </span>
          <span className="cf-micro-pill">ZOOM {zoomPct}%</span>
        </div>

        <nav className="cf-presets-strip" aria-label="Patch Presets">
          {WAVE_PATCH_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              className="cf-preset-btn"
              aria-pressed={activePresetId === preset.id}
              data-active={activePresetId === preset.id ? "" : undefined}
              onClick={() => applyPreset(preset)}
            >
              {preset.label}
            </Button>
          ))}
        </nav>

        <div className="cf-studio-right">
          {demoCue && (
            <span
              className="cf-demo-cue"
              data-playing={demoPlaying ? "" : undefined}
            >
              {demoCue}
            </span>
          )}
          <Button
            className="cf-play-btn"
            aria-pressed={demoPlaying}
            data-playing={demoPlaying ? "" : undefined}
            onClick={startDemo}
          >
            {demoPlaying ? "■ Stop" : "▶ Play Demo"}
          </Button>
          <Button
            className="cf-icon-pill-btn"
            aria-pressed={sfxEnabled}
            aria-label="Toggle Hardware Audio SFX"
            data-active={sfxEnabled ? "" : undefined}
            onClick={() => {
              const next = !sfxEnabled
              setSfxEnabled(next)
              if (next) playStudioSfx(true, "click")
            }}
          >
            {sfxEnabled ? "SFX ON" : "SFX"}
          </Button>
          {standalone ? (
            <a className="cf-standalone-link" href="/#01-canvas-flow">
              Gallery ↗
            </a>
          ) : (
            <a className="cf-standalone-link" href="/wave.html">
              Standalone ↗
            </a>
          )}
        </div>
      </header>

      <div
        className="cf-monolith"
        data-cinema={cinemaMode ? "" : undefined}
      >
        <div className="cf-canvas-stage">
          <div className="cf-spawn-bar" data-agent-hidden="">
            <span className="cf-spawn-eyebrow">NODES</span>
            <div className="cf-spawn-group">
              {EFFECT_NODE_KINDS.map((kind) => (
                <Button
                  key={kind}
                  className="cf-spawn-btn"
                  data-accent={SHADER_NODE_SPECS[kind].accent}
                  aria-label={SPAWN_BUTTON_META[kind].label}
                  onClick={(_event, { source }) =>
                    handleSpawnEffect(kind, source)
                  }
                >
                  {SPAWN_BUTTON_META[kind].short}
                </Button>
              ))}
            </div>
            <span className="cf-corner-counter" aria-hidden="true">
              {graph.nodes.length} NODES · {graph.edges.length} CABLES ·{" "}
              {selectedIds.length} SEL
            </span>
          </div>

          <div className="cf-connect-hint" aria-hidden="true">
            Drop or click any glowing node or port to connect · Esc to cancel
          </div>

          <ShaderCanvasRoot
            aria-label="Spatial Shader Canvas"
            value={graph}
            onValueChange={handleGraphChange}
            onViewportChange={handleViewportChange}
            mode={mode}
            onModeChange={(next, details) => {
              if (!demoActingRef.current) {
                cancelDemoOnManualInput()
              }
              void details
              setMode(next)
            }}
            selected={selectedIds}
            onSelectedChange={(next) => {
              setSelectedIds(next)
            }}
            controller={controller}
          >
            <ShaderCanvasSurface>
              <ShaderCanvasWorld>
                <ShaderCanvasEdges>
                  {({
                    nodes,
                    edges,
                    moving,
                    resizing,
                    connecting,
                    spliceTargetEdgeId,
                  }) => {
                    const liveNodes = new Map<string, ShaderNode>()
                    for (const node of nodes) {
                      if (resizing && resizing.key === node.id) {
                        liveNodes.set(node.id, { ...node, ...resizing.box })
                      } else if (moving && moving.keys.includes(node.id)) {
                        liveNodes.set(node.id, {
                          ...node,
                          x: node.x + moving.dx,
                          y: node.y + moving.dy,
                        })
                      } else {
                        liveNodes.set(node.id, node)
                      }
                    }

                    let draftPath: string | null = null
                    if (connecting) {
                      const fromParsed = parsePortKey(connecting.from)
                      const fromNode = liveNodes.get(fromParsed.nodeId)
                      if (fromNode) {
                        const startDir =
                          fromParsed.direction === "in" ? "in" : "out"
                        const startPt = portCanvasPoint(fromNode, startDir)
                        const targetParsed = connecting.to
                          ? parsePortKey(connecting.to)
                          : null
                        const targetNode = targetParsed
                          ? liveNodes.get(targetParsed.nodeId)
                          : undefined
                        const endPt = targetNode
                          ? portCanvasPoint(
                              targetNode,
                              targetParsed?.direction === "out" ? "out" : "in"
                            )
                          : { x: connecting.x, y: connecting.y }
                        draftPath =
                          startDir === "out"
                            ? bezierEdgePath(startPt, endPt).d
                            : bezierEdgePath(endPt, startPt).d
                      }
                    }

                    return (
                      <svg className="cf-edges-svg" viewBox="0 0 2400 1600">
                        {edges.map((edge) => {
                          const fromNode = liveNodes.get(
                            parsePortKey(edge.from).nodeId
                          )
                          const toNode = liveNodes.get(
                            parsePortKey(edge.to).nodeId
                          )
                          if (!fromNode || !toNode) return null
                          const start = portCanvasPoint(fromNode, "out")
                          const end = portCanvasPoint(toNode, "in")
                          const { d, midX, midY } = bezierEdgePath(start, end)
                          const energized = pipeline.energizedEdgeIds.has(
                            edge.id
                          )
                          const spliceTarget = spliceTargetEdgeId === edge.id
                          return (
                            <g key={edge.id} className="cf-edge-group">
                              <path
                                className="cf-edge-halo"
                                data-energized={energized ? "" : undefined}
                                data-splice-target={
                                  spliceTarget ? "" : undefined
                                }
                                d={d}
                              />
                              <path
                                className="cf-edge-core"
                                data-energized={energized ? "" : undefined}
                                data-splice-target={
                                  spliceTarget ? "" : undefined
                                }
                                d={d}
                              />
                              <path
                                className="cf-edge-pulse"
                                data-energized={energized ? "" : undefined}
                                d={d}
                              />
                              {spliceTarget && (
                                <g className="cf-edge-splice">
                                  <circle
                                    className="cf-edge-splice-ring"
                                    cx={midX}
                                    cy={midY}
                                    r={14}
                                  />
                                  <text
                                    className="cf-edge-splice-text"
                                    x={midX}
                                    y={midY - 19}
                                  >
                                    SPLICE
                                  </text>
                                </g>
                              )}
                              <g
                                className="cf-edge-cut"
                                onPointerDown={(event) => {
                                  event.stopPropagation()
                                }}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  cancelDemoOnManualInput()
                                  setActivePresetId(null)
                                  playStudioSfx(sfxRef.current, "click")
                                  controller.disconnect(edge.from, edge.to)
                                }}
                              >
                                <circle
                                  className="cf-edge-cut-bg"
                                  cx={midX}
                                  cy={midY}
                                  r={8}
                                />
                                <text
                                  className="cf-edge-cut-glyph"
                                  x={midX}
                                  y={midY}
                                >
                                  ×
                                </text>
                              </g>
                            </g>
                          )
                        })}
                        {draftPath && (
                          <path
                            className="cf-edge-draft"
                            data-snapped={connecting?.to ? "" : undefined}
                            d={draftPath}
                          />
                        )}
                      </svg>
                    )
                  }}
                </ShaderCanvasEdges>

                {graph.nodes.map((node) => {
                  const spec = SHADER_NODE_SPECS[node.kind]
                  const energized = pipeline.energizedNodeIds.has(node.id)
                  const removable =
                    node.kind !== "oscillator" && node.kind !== "bloom"
                  return (
                    <ShaderCanvasNode
                      key={node.id}
                      value={node.id}
                      data-kind={node.kind}
                      data-accent={spec.accent}
                      data-energized={energized ? "" : undefined}
                    >
                      <div className="cf-node-header">
                        <span className="cf-node-code">
                          <span
                            className="cf-node-led"
                            data-energized={energized ? "" : undefined}
                          />
                          {spec.shortCode}
                        </span>
                        <div className="cf-node-header-right">
                          <span className="cf-node-id">{node.id}</span>
                          {removable && (
                            <button
                              type="button"
                              className="cf-node-remove"
                              aria-label={`Remove ${node.label}`}
                              tabIndex={-1}
                              onPointerDown={(event) => {
                                event.stopPropagation()
                              }}
                              onClick={(event) => {
                                event.stopPropagation()
                                cancelDemoOnManualInput()
                                setActivePresetId(null)
                                controller.removeNode(node.id, event.nativeEvent)
                              }}
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="cf-node-title">{node.label}</div>

                      <NodeScopeSvg
                        kind={node.kind}
                        intensity={node.intensity}
                        energized={energized}
                      />

                      <div className="cf-node-footer">
                        <span className="cf-node-param">
                          {spec.paramName} {node.intensity}%
                        </span>
                        <div
                          ref={(el) => {
                            if (el) {
                              scrubberNodesRef.current.set(node.id, el)
                              el.style.setProperty(
                                "--cf-scrubber-pct",
                                `${node.intensity}%`
                              )
                            } else {
                              scrubberNodesRef.current.delete(node.id)
                            }
                          }}
                          className="cf-node-scrubber"
                          data-active={
                            scrubbingNodeId === node.id ? "" : undefined
                          }
                          aria-hidden="true"
                          title="Drag horizontally to dial intensity"
                          onPointerDown={(event) => {
                            event.stopPropagation()
                            event.preventDefault()
                            event.currentTarget.setPointerCapture?.(
                              event.pointerId
                            )
                            scrubbingNodeRef.current = node.id
                            setScrubbingNodeId(node.id)
                            commitScrubberPointer(
                              node.id,
                              event.clientX,
                              event.currentTarget
                            )
                          }}
                          onPointerMove={(event) => {
                            if (scrubbingNodeRef.current !== node.id) return
                            event.stopPropagation()
                            commitScrubberPointer(
                              node.id,
                              event.clientX,
                              event.currentTarget
                            )
                          }}
                          onPointerUp={(event) => {
                            if (scrubbingNodeRef.current !== node.id) return
                            event.stopPropagation()
                            scrubbingNodeRef.current = null
                            setScrubbingNodeId(null)
                            playStudioSfx(sfxRef.current, "click")
                          }}
                          onPointerCancel={() => {
                            scrubbingNodeRef.current = null
                            setScrubbingNodeId(null)
                          }}
                        >
                          <div className="cf-node-scrubber-fill" />
                        </div>
                      </div>

                      {spec.hasInput && (
                        <ShaderCanvasPort
                          value={`${node.id}:in`}
                          node={node.id}
                          direction="in"
                          aria-label={`${node.label} input port`}
                        />
                      )}
                      {spec.hasOutput && (
                        <ShaderCanvasPort
                          value={`${node.id}:out`}
                          node={node.id}
                          direction="out"
                          aria-label={`${node.label} output port`}
                        />
                      )}

                      <ShaderCanvasHandle
                        id={`${node.id}-se`}
                        node={node.id}
                        handle="se"
                        aria-label={`Resize ${node.label} corner`}
                      />
                    </ShaderCanvasNode>
                  )
                })}
              </ShaderCanvasWorld>

              <ShaderCanvasLasso />
            </ShaderCanvasSurface>
          </ShaderCanvasRoot>

          <button
            type="button"
            className="cf-minimap"
            aria-hidden="true"
            tabIndex={-1}
            data-agent-hidden=""
            title="Click to Fit Graph"
            onClick={() => {
              cancelDemoOnManualInput()
              withSource("mouse", () => controller.fitView())
            }}
          >
            <svg
              className="cf-minimap-svg"
              viewBox={`0 0 ${MINIMAP_W} ${MINIMAP_H}`}
            >
              {graph.edges.map((edge) => {
                const from = graph.nodes.find(
                  (n) => n.id === parsePortKey(edge.from).nodeId
                )
                const to = graph.nodes.find(
                  (n) => n.id === parsePortKey(edge.to).nodeId
                )
                if (!from || !to) return null
                const p1 = portCanvasPoint(from, "out")
                const p2 = portCanvasPoint(to, "in")
                const x1 =
                  ((p1.x - minimapBounds.minX) / minimapBounds.spanX) *
                  MINIMAP_W
                const y1 =
                  ((p1.y - minimapBounds.minY) / minimapBounds.spanY) *
                  MINIMAP_H
                const x2 =
                  ((p2.x - minimapBounds.minX) / minimapBounds.spanX) *
                  MINIMAP_W
                const y2 =
                  ((p2.y - minimapBounds.minY) / minimapBounds.spanY) *
                  MINIMAP_H
                return (
                  <line
                    key={edge.id}
                    className="cf-minimap-edge"
                    data-energized={
                      pipeline.energizedEdgeIds.has(edge.id) ? "" : undefined
                    }
                    x1={+x1.toFixed(1)}
                    y1={+y1.toFixed(1)}
                    x2={+x2.toFixed(1)}
                    y2={+y2.toFixed(1)}
                  />
                )
              })}
              {graph.nodes.map((node) => {
                const x =
                  ((node.x - minimapBounds.minX) / minimapBounds.spanX) *
                  MINIMAP_W
                const y =
                  ((node.y - minimapBounds.minY) / minimapBounds.spanY) *
                  MINIMAP_H
                const w = Math.max(
                  8,
                  (node.width / minimapBounds.spanX) * MINIMAP_W
                )
                const h = Math.max(
                  6,
                  (node.height / minimapBounds.spanY) * MINIMAP_H
                )
                return (
                  <rect
                    key={node.id}
                    className="cf-minimap-node"
                    data-energized={
                      pipeline.energizedNodeIds.has(node.id) ? "" : undefined
                    }
                    data-selected={
                      selectedIds.includes(node.id) ? "" : undefined
                    }
                    x={+x.toFixed(1)}
                    y={+y.toFixed(1)}
                    width={+w.toFixed(1)}
                    height={+h.toFixed(1)}
                    rx="2"
                  />
                )
              })}
            </svg>
          </button>

          <div className="cf-dock-anchor">
            <Toolbar
              aria-label="Canvas Controls"
              className="cf-floating-dock"
            >
              <SegmentedControl
                aria-label="Pointer Tool"
                value={mode}
                onValueChange={(next) => {
                  if (next === "select" || next === "pan") {
                    cancelDemoOnManualInput()
                    setMode(next)
                  }
                }}
                className="cf-tool-segmented"
              >
                <SegmentedControlIndicator />
                <SegmentedControlItem value="select">
                  Select Lasso
                </SegmentedControlItem>
                <SegmentedControlItem value="pan">
                  Hand Pan
                </SegmentedControlItem>
              </SegmentedControl>

              <span className="cf-dock-sep" aria-hidden="true" />

              <div className="cf-dock-group">
                <Button
                  className="cf-dock-btn"
                  aria-label="Auto-Arrange Nodes"
                  onClick={(_event, { source }) => {
                    cancelDemoOnManualInput()
                    withSource(source, () => controller.autoLayout())
                  }}
                >
                  Arrange
                </Button>
                <Button
                  className="cf-dock-btn"
                  aria-label="Fit Canvas View"
                  onClick={(_event, { source }) => {
                    cancelDemoOnManualInput()
                    withSource(source, () => controller.fitView())
                  }}
                >
                  Fit
                </Button>
                <Button
                  className="cf-dock-btn"
                  aria-label="Zoom In Canvas"
                  onClick={(_event, { source }) => {
                    cancelDemoOnManualInput()
                    withSource(source, () => controller.zoomBy(1.2))
                  }}
                >
                  +
                </Button>
                <Button
                  className="cf-dock-btn"
                  aria-label="Zoom Out Canvas"
                  onClick={(_event, { source }) => {
                    cancelDemoOnManualInput()
                    withSource(source, () => controller.zoomBy(1 / 1.2))
                  }}
                >
                  −
                </Button>
              </div>

              <span className="cf-dock-sep" aria-hidden="true" />

              <div className="cf-dock-group">
                <Button
                  className="cf-dock-btn"
                  aria-label="Undo Graph Edit"
                  disabled={!canUndo}
                  focusableWhenDisabled
                  onClick={(_event, { source }) => {
                    cancelDemoOnManualInput()
                    setActivePresetId(null)
                    withSource(source, () => controller.undo())
                    playStudioSfx(sfxRef.current, "undo")
                    syncUndoFlags()
                  }}
                >
                  Undo
                </Button>
                <Button
                  className="cf-dock-btn"
                  aria-label="Redo Graph Edit"
                  disabled={!canRedo}
                  focusableWhenDisabled
                  onClick={(_event, { source }) => {
                    cancelDemoOnManualInput()
                    setActivePresetId(null)
                    withSource(source, () => controller.redo())
                    playStudioSfx(sfxRef.current, "click")
                    syncUndoFlags()
                  }}
                >
                  Redo
                </Button>
                <Button
                  className="cf-dock-btn"
                  aria-label="Reset Shader Graph"
                  onClick={(_event, { source }) => {
                    cancelDemoOnManualInput()
                    setActivePresetId(null)
                    withSource(source, () => {
                      controller.resetGraph()
                      controller.fitView()
                    })
                  }}
                >
                  Reset
                </Button>
              </div>
            </Toolbar>
          </div>
        </div>

        <aside className="cf-optical-chamber">
          <div className="cf-aperture">
            <ShaderPreviewCanvas
              pipeline={pipeline}
              waveColor={waveColor}
              pulseSpeed={pulseSpeed}
              aberration={aberration}
              nodes={graph.nodes}
              onStats={setShaderStats}
            />

            <div className="cf-aperture-top">
              <div className="cf-aperture-meta">
                <span className="cf-aperture-label">
                  {shaderStats.backend} · {shaderStats.fps} FPS
                </span>
                <span
                  className="cf-micro-pill"
                  data-signal={pipeline.hasOutputSignal ? "on" : "off"}
                >
                  <span className="cf-micro-dot" aria-hidden="true" />
                  {pipeline.hasOutputSignal ? "SIGNAL LOCKED" : "UNWIRED"}
                </span>
              </div>

              <div className="cf-aperture-actions" data-agent-hidden="">
                <Button
                  className="cf-icon-pill-btn"
                  aria-pressed={cinemaMode}
                  data-active={cinemaMode ? "" : undefined}
                  onClick={() => {
                    demoOpenedCinemaRef.current = false
                    setCinemaMode((prev) => !prev)
                    playStudioSfx(sfxRef.current, "click")
                  }}
                >
                  {cinemaMode ? "Split View" : "Expand"}
                </Button>
              </div>
            </div>

            {demoPlaying && demoCue && (
              <div className="cf-reel-caption" aria-hidden="true">
                <span className="cf-reel-dot" />
                {demoCue.replace(/^\d+\/\d+\s*·\s*/, "")}
              </div>
            )}

            <div className="cf-aperture-bottom">
              <div className="cf-aperture-stages">
                {graph.nodes.map((node) => (
                  <span
                    key={node.id}
                    className="cf-stage-chip"
                    data-energized={
                      pipeline.energizedNodeIds.has(node.id) ? "" : undefined
                    }
                  >
                    {SHADER_NODE_SPECS[node.kind].shortCode}
                  </span>
                ))}
              </div>

              <svg
                className="cf-uniform-meter"
                viewBox="0 0 260 28"
                aria-hidden="true"
              >
                {UNIFORM_BARS.map((bar, idx) => {
                  const value = pipeline.uniforms[bar.key]
                  const x = idx * 26
                  const fillH = Math.max(2, Math.round(value * 14))
                  return (
                    <g key={bar.key}>
                      <rect
                        className="cf-meter-track"
                        x={x + 6}
                        y={2}
                        width={12}
                        height={14}
                        rx="1.5"
                      />
                      <rect
                        className="cf-meter-fill"
                        data-active={value > 0 ? "" : undefined}
                        x={x + 6}
                        y={16 - fillH}
                        width={12}
                        height={fillH}
                        rx="1.5"
                      />
                      <text className="cf-meter-text" x={x + 12} y={26}>
                        {bar.label}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
          </div>

          <div className="cf-uniforms-rack">
            <Field className="cf-uniform-field cf-color-field">
              <ColorPicker
                aria-label="Shader Palette"
                space={colorSpace}
                format="hex"
                value={waveColor}
                onValueChange={(next) => {
                  if (!demoActingRef.current) {
                    cancelDemoOnManualInput()
                    setActivePresetId(null)
                  }
                  setWaveColor(next)
                }}
                className="cf-color-picker"
              >
                <div className="cf-color-head">
                  <div className="cf-color-head-left">
                    <FieldLabel className="cf-uniform-label">
                      Shader Palette
                    </FieldLabel>
                    <div
                      className="cf-space-tabs"
                      role="group"
                      aria-label="Color Space"
                    >
                      {(
                        [
                          { id: "hsv", label: "HSV" },
                          { id: "oklch", label: "OKLCH" },
                          { id: "hsl", label: "HSL" },
                        ] as const
                      ).map((spaceOpt) => (
                        <Button
                          key={spaceOpt.id}
                          className="cf-space-btn"
                          aria-pressed={colorSpace === spaceOpt.id}
                          data-active={
                            colorSpace === spaceOpt.id ? "" : undefined
                          }
                          onClick={() => setColorSpace(spaceOpt.id)}
                        >
                          {spaceOpt.label}
                        </Button>
                      ))}
                    </div>
                  </div>

                  <div className="cf-color-readout-group">
                    <ColorPickerSwatch className="cf-color-swatch" />
                    <ColorPickerInput
                      className="cf-color-hex-input"
                      aria-label="Wave Color Hex"
                    />
                    <ColorPickerEyeDropper
                      className="cf-eyedropper-btn"
                      aria-label="Pick Color From Screen"
                    >
                      <svg
                        className="cf-eyedropper-icon"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m11.5 2.5 2 2-1.7 1.7-2-2 1.7-1.7Z" />
                        <path d="M9.8 4.2 3.4 10.6l-.6 2.6 2.6-.6 6.4-6.4" />
                      </svg>
                    </ColorPickerEyeDropper>
                  </div>
                </div>

                <div className="cf-color-grid">
                  <ColorPickerArea key={colorSpace} className="cf-color-area">
                    {colorSpace === "oklch" && <ColorPickerAreaCanvas />}
                    <ColorPickerAreaThumb className="cf-color-area-thumb" />
                  </ColorPickerArea>

                  <div className="cf-color-controls">
                    <ColorPickerSlider channel="hue" className="cf-color-hue">
                      <ColorPickerSliderThumb className="cf-color-slider-thumb" />
                    </ColorPickerSlider>

                    <div className="cf-color-channels">
                      {colorSpace === "oklch" ? (
                        <>
                          <label className="cf-channel-cell">
                            <span className="cf-channel-k">L</span>
                            <ColorPickerChannelInput
                              key="oklch-l"
                              channel="lightness"
                              aria-label="Color Lightness"
                              className="cf-channel-input"
                            />
                          </label>
                          <label className="cf-channel-cell">
                            <span className="cf-channel-k">C</span>
                            <ColorPickerChannelInput
                              key="oklch-c"
                              channel="chroma"
                              aria-label="Color Chroma"
                              className="cf-channel-input"
                            />
                          </label>
                          <label className="cf-channel-cell">
                            <span className="cf-channel-k">H</span>
                            <ColorPickerChannelInput
                              key="oklch-h"
                              channel="hue"
                              aria-label="Color Hue"
                              className="cf-channel-input"
                            />
                          </label>
                        </>
                      ) : colorSpace === "hsl" ? (
                        <>
                          <label className="cf-channel-cell">
                            <span className="cf-channel-k">H</span>
                            <ColorPickerChannelInput
                              key="hsl-h"
                              channel="hue"
                              aria-label="Color Hue"
                              className="cf-channel-input"
                            />
                          </label>
                          <label className="cf-channel-cell">
                            <span className="cf-channel-k">S</span>
                            <ColorPickerChannelInput
                              key="hsl-s"
                              channel="saturation"
                              aria-label="Color Saturation"
                              className="cf-channel-input"
                            />
                          </label>
                          <label className="cf-channel-cell">
                            <span className="cf-channel-k">L</span>
                            <ColorPickerChannelInput
                              key="hsl-l"
                              channel="lightness"
                              aria-label="Color Lightness"
                              className="cf-channel-input"
                            />
                          </label>
                        </>
                      ) : (
                        <>
                          <label className="cf-channel-cell">
                            <span className="cf-channel-k">H</span>
                            <ColorPickerChannelInput
                              key="hsv-h"
                              channel="hue"
                              aria-label="Color Hue"
                              className="cf-channel-input"
                            />
                          </label>
                          <label className="cf-channel-cell">
                            <span className="cf-channel-k">S</span>
                            <ColorPickerChannelInput
                              key="hsv-s"
                              channel="saturation"
                              aria-label="Color Saturation"
                              className="cf-channel-input"
                            />
                          </label>
                          <label className="cf-channel-cell">
                            <span className="cf-channel-k">V</span>
                            <ColorPickerChannelInput
                              key="hsv-v"
                              channel="brightness"
                              aria-label="Color Brightness"
                              className="cf-channel-input"
                            />
                          </label>
                        </>
                      )}
                    </div>

                    <ColorPickerSwatches
                      aria-label="Optical Swatches"
                      className="cf-color-swatches"
                    >
                      {OPTICAL_SWATCHES.map((swatch) => (
                        <ColorPickerSwatchItem
                          key={swatch.hex}
                          value={swatch.hex}
                          aria-label={swatch.label}
                          title={swatch.label}
                          className="cf-swatch-item"
                        />
                      ))}
                    </ColorPickerSwatches>
                  </div>
                </div>
              </ColorPicker>
            </Field>

            <div className="cf-sliders-row">
              <Field className="cf-uniform-field">
                <Slider
                  value={pulseSpeed}
                  onValueChange={(next) => {
                    if (!demoActingRef.current) {
                      cancelDemoOnManualInput()
                    }
                    setPulseSpeed(next)
                  }}
                  min={10}
                  max={100}
                  step={1}
                >
                  <div className="cf-slider-head">
                    <FieldLabel className="cf-uniform-label">
                      Pulse Speed
                    </FieldLabel>
                    <SliderValue className="cf-slider-readout" />
                  </div>
                  <SliderControl>
                    <SliderTrack>
                      <SliderIndicator />
                      <SliderThumb />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </Field>

              <Field className="cf-uniform-field">
                <Slider
                  value={aberration}
                  onValueChange={(next) => {
                    if (!demoActingRef.current) {
                      cancelDemoOnManualInput()
                    }
                    setAberration(next)
                  }}
                  min={0}
                  max={100}
                  step={1}
                >
                  <div className="cf-slider-head">
                    <FieldLabel className="cf-uniform-label">
                      Chromatic Shift
                    </FieldLabel>
                    <SliderValue className="cf-slider-readout" />
                  </div>
                  <SliderControl>
                    <SliderTrack>
                      <SliderIndicator />
                      <SliderThumb />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </Field>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
