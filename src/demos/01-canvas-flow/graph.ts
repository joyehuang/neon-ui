import type { MovePoint, ResizeBox } from "@ui-sdk/core"

export type ShaderNodeKind =
  | "oscillator"
  | "noise"
  | "prism"
  | "vortex"
  | "quantize"
  | "echo"
  | "particles"
  | "kaleidoscope"
  | "feedback"
  | "bloom"

export type CanvasMode = "select" | "pan"

export type ShaderPalette = "obsidian-cyan" | "hyper-magenta" | "solar-plasma"

export type ShaderNodeAccent =
  | "alabaster"
  | "cyan"
  | "magenta"
  | "violet"
  | "emerald"
  | "amber"
  | "orange"

export type ShaderNode = {
  id: string
  kind: ShaderNodeKind
  label: string
  x: number
  y: number
  width: number
  height: number
  intensity: number
}

export type ShaderEdge = {
  id: string
  from: string
  to: string
}

export type ShaderGraph = {
  nodes: ShaderNode[]
  edges: ShaderEdge[]
}

export type ShaderNodeSpec = {
  kind: ShaderNodeKind
  defaultLabel: string
  shortCode: string
  paramName: string
  accent: ShaderNodeAccent
  hasInput: boolean
  hasOutput: boolean
  defaultWidth: number
  defaultHeight: number
  defaultIntensity: number
}

export const SHADER_NODE_SPECS: Record<ShaderNodeKind, ShaderNodeSpec> = {
  oscillator: {
    kind: "oscillator",
    defaultLabel: "Wave Oscillator",
    shortCode: "OSC",
    paramName: "Harmonic Freq",
    accent: "cyan",
    hasInput: false,
    hasOutput: true,
    defaultWidth: 214,
    defaultHeight: 146,
    defaultIntensity: 68,
  },
  noise: {
    kind: "noise",
    defaultLabel: "Simplex Noise Warp",
    shortCode: "NOISE",
    paramName: "Turbulence",
    accent: "alabaster",
    hasInput: true,
    hasOutput: true,
    defaultWidth: 218,
    defaultHeight: 146,
    defaultIntensity: 64,
  },
  prism: {
    kind: "prism",
    defaultLabel: "Chromatic Prism",
    shortCode: "PRISM",
    paramName: "RGB Split",
    accent: "magenta",
    hasInput: true,
    hasOutput: true,
    defaultWidth: 218,
    defaultHeight: 146,
    defaultIntensity: 84,
  },
  vortex: {
    kind: "vortex",
    defaultLabel: "Gravity Vortex",
    shortCode: "VORTEX",
    paramName: "Spiral Twist",
    accent: "violet",
    hasInput: true,
    hasOutput: true,
    defaultWidth: 218,
    defaultHeight: 146,
    defaultIntensity: 82,
  },
  quantize: {
    kind: "quantize",
    defaultLabel: "Digital Quantizer",
    shortCode: "STEP",
    paramName: "Bit Steps",
    accent: "emerald",
    hasInput: true,
    hasOutput: true,
    defaultWidth: 218,
    defaultHeight: 146,
    defaultIntensity: 78,
  },
  echo: {
    kind: "echo",
    defaultLabel: "Infinity Tunnel",
    shortCode: "ECHO",
    paramName: "Tunnel Depth",
    accent: "cyan",
    hasInput: true,
    hasOutput: true,
    defaultWidth: 218,
    defaultHeight: 146,
    defaultIntensity: 86,
  },
  particles: {
    kind: "particles",
    defaultLabel: "Photon Swarm",
    shortCode: "SPARK",
    paramName: "Photon Count",
    accent: "amber",
    hasInput: true,
    hasOutput: true,
    defaultWidth: 218,
    defaultHeight: 146,
    defaultIntensity: 88,
  },
  kaleidoscope: {
    kind: "kaleidoscope",
    defaultLabel: "Mirror Kaleidoscope",
    shortCode: "KALEIDO",
    paramName: "Mirror Folds",
    accent: "violet",
    hasInput: true,
    hasOutput: true,
    defaultWidth: 222,
    defaultHeight: 146,
    defaultIntensity: 80,
  },
  feedback: {
    kind: "feedback",
    defaultLabel: "Glitch Feedback",
    shortCode: "GLITCH",
    paramName: "Scan Shear",
    accent: "orange",
    hasInput: true,
    hasOutput: true,
    defaultWidth: 214,
    defaultHeight: 146,
    defaultIntensity: 74,
  },
  bloom: {
    kind: "bloom",
    defaultLabel: "Bloom Output",
    shortCode: "BLOOM",
    paramName: "Radiant Gain",
    accent: "amber",
    hasInput: true,
    hasOutput: false,
    defaultWidth: 216,
    defaultHeight: 148,
    defaultIntensity: 86,
  },
}

export const SHADER_NODE_KINDS = Object.keys(
  SHADER_NODE_SPECS
) as ShaderNodeKind[]

export const EFFECT_NODE_KINDS: readonly ShaderNodeKind[] = [
  "noise",
  "prism",
  "vortex",
  "quantize",
  "echo",
  "particles",
  "kaleidoscope",
  "feedback",
]

export const NODE_MIN_SIZE = { width: 184, height: 112 }
export const NODE_MAX_SIZE = { width: 340, height: 240 }

export const INITIAL_SHADER_GRAPH: ShaderGraph = {
  nodes: [
    {
      id: "osc-1",
      kind: "oscillator",
      label: "Wave Oscillator",
      x: 32,
      y: 128,
      width: 214,
      height: 146,
      intensity: 68,
    },
    {
      id: "noise-1",
      kind: "noise",
      label: "Simplex Noise Warp",
      x: 304,
      y: 44,
      width: 218,
      height: 146,
      intensity: 64,
    },
    {
      id: "prism-1",
      kind: "prism",
      label: "Chromatic Prism",
      x: 304,
      y: 238,
      width: 218,
      height: 146,
      intensity: 84,
    },
    {
      id: "bloom-1",
      kind: "bloom",
      label: "Bloom Output",
      x: 576,
      y: 128,
      width: 216,
      height: 148,
      intensity: 86,
    },
  ],
  edges: [
    { id: "osc-1:out->noise-1:in", from: "osc-1:out", to: "noise-1:in" },
    { id: "noise-1:out->bloom-1:in", from: "noise-1:out", to: "bloom-1:in" },
  ],
}

export type WavePatchPreset = {
  id: string
  label: string
  cue: string
  waveColor: string
  pulseSpeed: number
  aberration: number
  graph: ShaderGraph
}

export const WAVE_PATCH_PRESETS: readonly WavePatchPreset[] = [
  {
    id: "pure-silk",
    label: "Pure Silk",
    cue: "Clean monochrome harmonic ribbons",
    waveColor: "#38bdf8",
    pulseSpeed: 50,
    aberration: 12,
    graph: {
      nodes: [
        {
          id: "osc-1",
          kind: "oscillator",
          label: "Wave Oscillator",
          x: 32,
          y: 144,
          width: 214,
          height: 146,
          intensity: 72,
        },
        {
          id: "bloom-1",
          kind: "bloom",
          label: "Bloom Output",
          x: 544,
          y: 144,
          width: 216,
          height: 148,
          intensity: 86,
        },
      ],
      edges: [
        { id: "osc-1:out->bloom-1:in", from: "osc-1:out", to: "bloom-1:in" },
      ],
    },
  },
  {
    id: "chromatic-vortex",
    label: "Chromatic Vortex",
    cue: "RGB spectral split + logarithmic swirl arms",
    waveColor: "#6366f1",
    pulseSpeed: 64,
    aberration: 78,
    graph: {
      nodes: [
        {
          id: "osc-1",
          kind: "oscillator",
          label: "Wave Oscillator",
          x: 32,
          y: 144,
          width: 214,
          height: 146,
          intensity: 74,
        },
        {
          id: "prism-1",
          kind: "prism",
          label: "Chromatic Prism",
          x: 288,
          y: 44,
          width: 218,
          height: 146,
          intensity: 90,
        },
        {
          id: "vortex-1",
          kind: "vortex",
          label: "Gravity Vortex",
          x: 288,
          y: 238,
          width: 218,
          height: 146,
          intensity: 88,
        },
        {
          id: "bloom-1",
          kind: "bloom",
          label: "Bloom Output",
          x: 560,
          y: 144,
          width: 216,
          height: 148,
          intensity: 90,
        },
      ],
      edges: [
        { id: "osc-1:out->prism-1:in", from: "osc-1:out", to: "prism-1:in" },
        { id: "osc-1:out->vortex-1:in", from: "osc-1:out", to: "vortex-1:in" },
        {
          id: "prism-1:out->bloom-1:in",
          from: "prism-1:out",
          to: "bloom-1:in",
        },
        {
          id: "vortex-1:out->bloom-1:in",
          from: "vortex-1:out",
          to: "bloom-1:in",
        },
      ],
    },
  },
  {
    id: "digital-step",
    label: "Digital Step",
    cue: "Bitcrushed staircase waveforms + CRT shear",
    waveColor: "#ff4d00",
    pulseSpeed: 72,
    aberration: 62,
    graph: {
      nodes: [
        {
          id: "osc-1",
          kind: "oscillator",
          label: "Wave Oscillator",
          x: 32,
          y: 144,
          width: 214,
          height: 146,
          intensity: 76,
        },
        {
          id: "quantize-1",
          kind: "quantize",
          label: "Digital Quantizer",
          x: 288,
          y: 44,
          width: 218,
          height: 146,
          intensity: 88,
        },
        {
          id: "feedback-1",
          kind: "feedback",
          label: "Glitch Feedback",
          x: 288,
          y: 238,
          width: 214,
          height: 146,
          intensity: 82,
        },
        {
          id: "bloom-1",
          kind: "bloom",
          label: "Bloom Output",
          x: 560,
          y: 144,
          width: 216,
          height: 148,
          intensity: 92,
        },
      ],
      edges: [
        {
          id: "osc-1:out->quantize-1:in",
          from: "osc-1:out",
          to: "quantize-1:in",
        },
        {
          id: "osc-1:out->feedback-1:in",
          from: "osc-1:out",
          to: "feedback-1:in",
        },
        {
          id: "quantize-1:out->bloom-1:in",
          from: "quantize-1:out",
          to: "bloom-1:in",
        },
        {
          id: "feedback-1:out->bloom-1:in",
          from: "feedback-1:out",
          to: "bloom-1:in",
        },
      ],
    },
  },
  {
    id: "tunnel-spark",
    label: "Tunnel Spark",
    cue: "3D receding echo tunnel + orbiting photon swarm",
    waveColor: "#f59e0b",
    pulseSpeed: 82,
    aberration: 54,
    graph: {
      nodes: [
        {
          id: "osc-1",
          kind: "oscillator",
          label: "Wave Oscillator",
          x: 32,
          y: 144,
          width: 214,
          height: 146,
          intensity: 70,
        },
        {
          id: "echo-1",
          kind: "echo",
          label: "Infinity Tunnel",
          x: 288,
          y: 44,
          width: 218,
          height: 146,
          intensity: 92,
        },
        {
          id: "particles-1",
          kind: "particles",
          label: "Photon Swarm",
          x: 288,
          y: 238,
          width: 218,
          height: 146,
          intensity: 94,
        },
        {
          id: "bloom-1",
          kind: "bloom",
          label: "Bloom Output",
          x: 560,
          y: 144,
          width: 216,
          height: 148,
          intensity: 94,
        },
      ],
      edges: [
        { id: "osc-1:out->echo-1:in", from: "osc-1:out", to: "echo-1:in" },
        {
          id: "osc-1:out->particles-1:in",
          from: "osc-1:out",
          to: "particles-1:in",
        },
        {
          id: "echo-1:out->bloom-1:in",
          from: "echo-1:out",
          to: "bloom-1:in",
        },
        {
          id: "particles-1:out->bloom-1:in",
          from: "particles-1:out",
          to: "bloom-1:in",
        },
      ],
    },
  },
  {
    id: "kaleido-glitch",
    label: "Kaleido Prism",
    cue: "10-fold mandala symmetry + chromatic sparks",
    waveColor: "#f472b6",
    pulseSpeed: 76,
    aberration: 88,
    graph: {
      nodes: [
        {
          id: "osc-1",
          kind: "oscillator",
          label: "Wave Oscillator",
          x: 32,
          y: 144,
          width: 214,
          height: 146,
          intensity: 80,
        },
        {
          id: "prism-1",
          kind: "prism",
          label: "Chromatic Prism",
          x: 288,
          y: 44,
          width: 218,
          height: 146,
          intensity: 92,
        },
        {
          id: "kaleido-1",
          kind: "kaleidoscope",
          label: "Mirror Kaleidoscope",
          x: 288,
          y: 238,
          width: 222,
          height: 146,
          intensity: 90,
        },
        {
          id: "particles-1",
          kind: "particles",
          label: "Photon Swarm",
          x: 544,
          y: 44,
          width: 218,
          height: 146,
          intensity: 86,
        },
        {
          id: "bloom-1",
          kind: "bloom",
          label: "Bloom Output",
          x: 800,
          y: 144,
          width: 216,
          height: 148,
          intensity: 96,
        },
      ],
      edges: [
        { id: "osc-1:out->prism-1:in", from: "osc-1:out", to: "prism-1:in" },
        {
          id: "osc-1:out->kaleido-1:in",
          from: "osc-1:out",
          to: "kaleido-1:in",
        },
        {
          id: "prism-1:out->particles-1:in",
          from: "prism-1:out",
          to: "particles-1:in",
        },
        {
          id: "particles-1:out->bloom-1:in",
          from: "particles-1:out",
          to: "bloom-1:in",
        },
        {
          id: "kaleido-1:out->bloom-1:in",
          from: "kaleido-1:out",
          to: "bloom-1:in",
        },
      ],
    },
  },
]

export function cloneGraph(graph: ShaderGraph): ShaderGraph {
  return {
    nodes: graph.nodes.map((node) => ({ ...node })),
    edges: graph.edges.map((edge) => ({ ...edge })),
  }
}

export function deriveGeometry(graph: ShaderGraph): {
  positions: Record<string, MovePoint>
  boxes: Record<string, ResizeBox>
} {
  const positions: Record<string, MovePoint> = {}
  const boxes: Record<string, ResizeBox> = {}
  for (const node of graph.nodes) {
    positions[node.id] = { x: node.x, y: node.y }
    boxes[node.id] = {
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
    }
  }
  return { positions, boxes }
}

export function parsePortKey(portKey: string): {
  nodeId: string
  direction: "in" | "out" | null
} {
  if (portKey.endsWith(":out")) {
    return { nodeId: portKey.slice(0, -4), direction: "out" }
  }
  if (portKey.endsWith(":in")) {
    return { nodeId: portKey.slice(0, -3), direction: "in" }
  }
  return { nodeId: portKey, direction: null }
}

export function normalizePortKey(
  portOrNode: string,
  expected: "in" | "out"
): string {
  const parsed = parsePortKey(portOrNode)
  if (parsed.direction) return portOrNode
  return `${portOrNode}:${expected}`
}

export function canConnectPorts(
  graph: ShaderGraph,
  fromPort: string,
  toPort: string
): boolean {
  const from = parsePortKey(fromPort)
  const to = parsePortKey(toPort)
  if (from.direction !== "out" || to.direction !== "in") return false
  if (from.nodeId === to.nodeId) return false
  const fromNode = graph.nodes.find((node) => node.id === from.nodeId)
  const toNode = graph.nodes.find((node) => node.id === to.nodeId)
  if (!fromNode || !toNode) return false
  if (!SHADER_NODE_SPECS[fromNode.kind].hasOutput) return false
  if (!SHADER_NODE_SPECS[toNode.kind].hasInput) return false
  if (graph.edges.some((edge) => edge.from === fromPort && edge.to === toPort)) {
    return false
  }
  return true
}

export function edgeId(from: string, to: string): string {
  return `${from}->${to}`
}

export function canonicalizeConnection(
  graph: ShaderGraph,
  portA: string,
  portB: string
): { from: string; to: string } | null {
  if (canConnectPorts(graph, portA, portB)) {
    return { from: portA, to: portB }
  }
  if (canConnectPorts(graph, portB, portA)) {
    return { from: portB, to: portA }
  }
  return null
}

export function canConnectPortsBidirectional(
  graph: ShaderGraph,
  portA: string,
  portB: string
): boolean {
  return canonicalizeConnection(graph, portA, portB) !== null
}

export function resolveTargetPortForNode(
  graph: ShaderGraph,
  fromPort: string,
  targetNodeId: string
): string | null {
  const from = parsePortKey(fromPort)
  if (!from.direction || from.nodeId === targetNodeId) return null
  const candidate =
    from.direction === "out" ? `${targetNodeId}:in` : `${targetNodeId}:out`
  return canConnectPortsBidirectional(graph, fromPort, candidate)
    ? candidate
    : null
}

export function bezierPointAt(
  from: { x: number; y: number },
  to: { x: number; y: number },
  t: number
): { x: number; y: number } {
  const dx = Math.max(58, Math.abs(to.x - from.x) * 0.5)
  const c1x = from.x + dx
  const c2x = to.x - dx
  const u = 1 - t
  const u2 = u * u
  const t2 = t * t
  const w0 = u2 * u
  const w1 = 3 * u2 * t
  const w2 = 3 * u * t2
  const w3 = t2 * t
  return {
    x: w0 * from.x + w1 * c1x + w2 * c2x + w3 * to.x,
    y: w0 * from.y + w1 * from.y + w2 * to.y + w3 * to.y,
  }
}

export function findSpliceTargetEdge(
  graph: ShaderGraph,
  nodeId: string,
  movedBox: ResizeBox
): ShaderEdge | null {
  const node = graph.nodes.find((item) => item.id === nodeId)
  if (!node) return null
  const spec = SHADER_NODE_SPECS[node.kind]
  if (!spec.hasInput || !spec.hasOutput) return null

  const hasIncoming = graph.edges.some(
    (edge) => parsePortKey(edge.to).nodeId === nodeId
  )
  const hasOutgoing = graph.edges.some(
    (edge) => parsePortKey(edge.from).nodeId === nodeId
  )
  if (hasIncoming && hasOutgoing) return null

  const nodeMap = new Map(graph.nodes.map((item) => [item.id, item]))
  const cx = movedBox.x + movedBox.width / 2
  const cy = movedBox.y + movedBox.height / 2

  let bestEdge: ShaderEdge | null = null
  let bestDist = 44

  for (const edge of graph.edges) {
    const fromId = parsePortKey(edge.from).nodeId
    const toId = parsePortKey(edge.to).nodeId
    if (fromId === nodeId || toId === nodeId) continue
    const fromNode = nodeMap.get(fromId)
    const toNode = nodeMap.get(toId)
    if (!fromNode || !toNode) continue

    const start = portCanvasPoint(fromNode, "out")
    const end = portCanvasPoint(toNode, "in")
    for (let step = 15; step <= 85; step += 10) {
      const pt = bezierPointAt(start, end, step / 100)
      const dist = Math.hypot(pt.x - cx, pt.y - cy)
      if (dist <= bestDist) {
        bestDist = dist
        bestEdge = edge
      }
    }
  }

  return bestEdge
}

export function spliceNodeIntoEdge(
  graph: ShaderGraph,
  nodeId: string,
  targetEdge: ShaderEdge
): ShaderGraph {
  const inPort = `${nodeId}:in`
  const outPort = `${nodeId}:out`
  const nextEdges = graph.edges.filter((edge) => edge.id !== targetEdge.id)
  const candidates: ShaderEdge[] = [
    { id: edgeId(targetEdge.from, inPort), from: targetEdge.from, to: inPort },
    { id: edgeId(outPort, targetEdge.to), from: outPort, to: targetEdge.to },
  ]
  for (const candidate of candidates) {
    if (
      !nextEdges.some(
        (existing) =>
          existing.from === candidate.from && existing.to === candidate.to
      )
    ) {
      nextEdges.push(candidate)
    }
  }
  return {
    nodes: graph.nodes.map((node) => ({ ...node })),
    edges: nextEdges,
  }
}

export function autoWireNewEffectNode(
  graph: ShaderGraph,
  newNode: ShaderNode
): ShaderGraph {
  const baseGraph: ShaderGraph = {
    nodes: [...graph.nodes.map((node) => ({ ...node })), { ...newNode }],
    edges: graph.edges.map((edge) => ({ ...edge })),
  }
  const spec = SHADER_NODE_SPECS[newNode.kind]
  if (!spec.hasInput || !spec.hasOutput) {
    return baseGraph
  }

  const report = evaluateShaderGraph(graph)
  const bloomIds = new Set(
    graph.nodes.filter((node) => node.kind === "bloom").map((node) => node.id)
  )

  const energizedIntoBloom = graph.edges.find(
    (edge) =>
      bloomIds.has(parsePortKey(edge.to).nodeId) &&
      report.energizedEdgeIds.has(edge.id)
  )
  const anyIntoBloom = graph.edges.find((edge) =>
    bloomIds.has(parsePortKey(edge.to).nodeId)
  )
  const targetEdge =
    energizedIntoBloom ??
    anyIntoBloom ??
    graph.edges.find((edge) => report.energizedEdgeIds.has(edge.id)) ??
    graph.edges[0]

  if (targetEdge) {
    return spliceNodeIntoEdge(baseGraph, newNode.id, targetEdge)
  }

  const oscNode = graph.nodes.find((node) => node.kind === "oscillator")
  const bloomNode = graph.nodes.find((node) => node.kind === "bloom")
  if (oscNode && bloomNode) {
    const inEdgeFrom = `${oscNode.id}:out`
    const inEdgeTo = `${newNode.id}:in`
    const outEdgeFrom = `${newNode.id}:out`
    const outEdgeTo = `${bloomNode.id}:in`
    baseGraph.edges.push(
      { id: edgeId(inEdgeFrom, inEdgeTo), from: inEdgeFrom, to: inEdgeTo },
      { id: edgeId(outEdgeFrom, outEdgeTo), from: outEdgeFrom, to: outEdgeTo }
    )
  }
  return baseGraph
}

export function computeAutoLayout(graph: ShaderGraph): ShaderGraph {
  const nodes = graph.nodes.map((node) => ({ ...node }))
  const rankById = new Map<string, number>()

  for (const node of nodes) {
    if (node.kind === "oscillator") {
      rankById.set(node.id, 0)
    } else if (node.kind === "bloom") {
      rankById.set(node.id, 3)
    } else {
      rankById.set(node.id, 1)
    }
  }

  for (let pass = 0; pass < nodes.length; pass++) {
    for (const edge of graph.edges) {
      const fromId = parsePortKey(edge.from).nodeId
      const toId = parsePortKey(edge.to).nodeId
      const fromRank = rankById.get(fromId)
      const toRank = rankById.get(toId)
      if (fromRank !== undefined && toRank !== undefined && toRank <= fromRank) {
        rankById.set(toId, fromRank + 1)
      }
    }
  }

  const maxNonBloomRank = nodes
    .filter((node) => node.kind !== "bloom")
    .reduce((max, node) => Math.max(max, rankById.get(node.id) ?? 0), 0)

  for (const node of nodes) {
    if (node.kind === "bloom") {
      rankById.set(node.id, Math.max(2, maxNonBloomRank + 1))
    }
  }

  const columns = new Map<number, ShaderNode[]>()
  for (const node of nodes) {
    const rank = rankById.get(node.id) ?? 1
    const col = columns.get(rank) ?? []
    col.push(node)
    columns.set(rank, col)
  }

  const sortedRanks = Array.from(columns.keys()).sort((a, b) => a - b)
  const colGap = 272
  const rowGap = 178
  const startX = 32
  const centerY = 196

  sortedRanks.forEach((rank, colIndex) => {
    const col = columns.get(rank) ?? []
    const totalHeight = (col.length - 1) * rowGap
    const startY = Math.max(28, Math.round(centerY - totalHeight / 2))
    col.forEach((node, rowIndex) => {
      node.x = startX + colIndex * colGap
      node.y = startY + rowIndex * rowGap
    })
  })

  return {
    nodes,
    edges: graph.edges.map((edge) => ({ ...edge })),
  }
}

export function computeGraphBounds(graph: ShaderGraph): {
  left: number
  top: number
  right: number
  bottom: number
} {
  if (graph.nodes.length === 0) {
    return { left: 0, top: 0, right: 640, bottom: 360 }
  }
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const node of graph.nodes) {
    left = Math.min(left, node.x)
    top = Math.min(top, node.y)
    right = Math.max(right, node.x + node.width)
    bottom = Math.max(bottom, node.y + node.height)
  }
  return { left, top, right, bottom }
}

export type ShaderPipelineReport = {
  energizedNodeIds: Set<string>
  energizedEdgeIds: Set<string>
  chainCodes: string[]
  chainSummary: string
  hasOutputSignal: boolean
  uniforms: {
    oscillator: number
    noise: number
    prism: number
    vortex: number
    quantize: number
    echo: number
    particles: number
    kaleidoscope: number
    feedback: number
    bloom: number
  }
}

export function evaluateShaderGraph(graph: ShaderGraph): ShaderPipelineReport {
  const nodeMap = new Map(graph.nodes.map((node) => [node.id, node]))
  const outgoing = new Map<string, ShaderEdge[]>()
  const incoming = new Map<string, ShaderEdge[]>()

  for (const edge of graph.edges) {
    const fromId = parsePortKey(edge.from).nodeId
    const toId = parsePortKey(edge.to).nodeId
    if (!nodeMap.has(fromId) || !nodeMap.has(toId)) continue
    outgoing.set(fromId, [...(outgoing.get(fromId) ?? []), edge])
    incoming.set(toId, [...(incoming.get(toId) ?? []), edge])
  }

  const reachableFromSource = new Set<string>()
  const forwardQueue: string[] = graph.nodes
    .filter((node) => node.kind === "oscillator")
    .map((node) => node.id)

  for (const id of forwardQueue) reachableFromSource.add(id)

  while (forwardQueue.length > 0) {
    const current = forwardQueue.shift()!
    for (const edge of outgoing.get(current) ?? []) {
      const nextId = parsePortKey(edge.to).nodeId
      if (!reachableFromSource.has(nextId)) {
        reachableFromSource.add(nextId)
        forwardQueue.push(nextId)
      }
    }
  }

  const reachesBloom = new Set<string>()
  const backwardQueue: string[] = graph.nodes
    .filter((node) => node.kind === "bloom" && reachableFromSource.has(node.id))
    .map((node) => node.id)

  for (const id of backwardQueue) reachesBloom.add(id)

  while (backwardQueue.length > 0) {
    const current = backwardQueue.shift()!
    for (const edge of incoming.get(current) ?? []) {
      const prevId = parsePortKey(edge.from).nodeId
      if (reachableFromSource.has(prevId) && !reachesBloom.has(prevId)) {
        reachesBloom.add(prevId)
        backwardQueue.push(prevId)
      }
    }
  }

  const energizedNodeIds = new Set<string>()
  for (const id of reachesBloom) energizedNodeIds.add(id)

  const energizedEdgeIds = new Set<string>()
  for (const edge of graph.edges) {
    const fromId = parsePortKey(edge.from).nodeId
    const toId = parsePortKey(edge.to).nodeId
    if (energizedNodeIds.has(fromId) && energizedNodeIds.has(toId)) {
      energizedEdgeIds.add(edge.id)
    }
  }

  const uniforms = {
    oscillator: 0,
    noise: 0,
    prism: 0,
    vortex: 0,
    quantize: 0,
    echo: 0,
    particles: 0,
    kaleidoscope: 0,
    feedback: 0,
    bloom: 0,
  }

  const activeNodes = graph.nodes
    .filter((node) => energizedNodeIds.has(node.id))
    .sort((a, b) => a.x - b.x || a.y - b.y)

  for (const node of activeNodes) {
    const normalized = Math.max(0, Math.min(1, node.intensity / 100))
    uniforms[node.kind] = Math.max(uniforms[node.kind], normalized)
  }

  const chainCodes = activeNodes.map(
    (node) => SHADER_NODE_SPECS[node.kind].shortCode
  )
  const hasOutputSignal = uniforms.bloom > 0 && uniforms.oscillator > 0

  return {
    energizedNodeIds,
    energizedEdgeIds,
    chainCodes,
    chainSummary: hasOutputSignal
      ? chainCodes.join(" → ")
      : "STANDBY · WIRE OSC → BLOOM",
    hasOutputSignal,
    uniforms,
  }
}

export function portCanvasPoint(
  node: ShaderNode,
  direction: "in" | "out"
): { x: number; y: number } {
  return {
    x: direction === "out" ? node.x + node.width : node.x,
    y: node.y + Math.round(node.height * 0.52),
  }
}

export function bezierEdgePath(
  from: { x: number; y: number },
  to: { x: number; y: number }
): { d: string; midX: number; midY: number } {
  const dx = Math.max(58, Math.abs(to.x - from.x) * 0.5)
  const c1x = from.x + dx
  const c2x = to.x - dx
  const d = `M ${from.x} ${from.y} C ${c1x} ${from.y}, ${c2x} ${to.y}, ${to.x} ${to.y}`
  return {
    d,
    midX: (from.x + to.x) / 2,
    midY: (from.y + to.y) / 2,
  }
}
