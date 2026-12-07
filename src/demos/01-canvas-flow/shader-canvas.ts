import {
  createChange,
  createConnect,
  createController,
  createFocusRecovery,
  createLasso,
  createMove,
  createResize,
  createRovingFocus,
  createUndoStack,
  createViewport,
  definePrimitive,
  live,
  matchesShortcut,
  selects,
  spatialMove,
  type ChangeDetails,
  type ConnectDraft,
  type ConnectReason,
  type LassoDraft,
  type MoveDraft,
  type MovePoint,
  type MoveReason,
  type ResizeBox,
  type ResizeDraft,
  type ResizeHandle,
  type ResizeReason,
  type Viewport,
  type ViewportReason,
} from "@ui-sdk/core"
import {
  autoWireNewEffectNode,
  canConnectPorts,
  canConnectPortsBidirectional,
  canonicalizeConnection,
  cloneGraph,
  computeAutoLayout,
  computeGraphBounds,
  deriveGeometry,
  edgeId,
  findSpliceTargetEdge,
  INITIAL_SHADER_GRAPH,
  NODE_MAX_SIZE,
  NODE_MIN_SIZE,
  normalizePortKey,
  parsePortKey,
  portCanvasPoint,
  resolveTargetPortForNode,
  SHADER_NODE_KINDS,
  SHADER_NODE_SPECS,
  spliceNodeIntoEdge,
  type CanvasMode,
  type ShaderEdge,
  type ShaderGraph,
  type ShaderNode,
  type ShaderNodeKind,
} from "./graph"

// "add-node", "auto-layout", and "connect-key" extend ReasonVocabulary for node canvas operations.
export type ShaderCanvasValueChangeReason =
  | MoveReason
  | ResizeReason
  | ConnectReason
  | "add-node"
  | "remove-press"
  | "auto-layout"
  | "reset"
  | "undo"
  | "redo"

export type ShaderCanvasSelectionChangeReason =
  | "item-press"
  | "item-removed"
  | "lasso"
  | "escape-key"
  | "imperative"

export type ShaderCanvasOptions = {
  value?: ShaderGraph
  defaultValue?: ShaderGraph
  onValueChange?: (
    value: ShaderGraph,
    details: ChangeDetails<ShaderCanvasValueChangeReason>
  ) => void
  viewport?: Viewport
  defaultViewport?: Viewport
  onViewportChange?: (
    viewport: Viewport,
    details: ChangeDetails<ViewportReason>
  ) => void
  mode?: CanvasMode
  defaultMode?: CanvasMode
  onModeChange?: (mode: CanvasMode, details: ChangeDetails<string>) => void
  selected?: string[]
  defaultSelected?: string[]
  onSelectedChange?: (
    selected: string[],
    details: ChangeDetails<ShaderCanvasSelectionChangeReason>
  ) => void
  controller?: ShaderCanvasController
}

type ShaderCanvasState = {
  value: ShaderGraph
  positions: Record<string, MovePoint>
  boxes: Record<string, ResizeBox>
  viewport: Viewport
  mode: CanvasMode
  selected: string[]
  focused: string | null
  moving: MoveDraft | null
  resizing: ResizeDraft | null
  connecting: ConnectDraft | null
  lasso: LassoDraft | null
  spliceTargetEdgeId: string | null
  canUndo: boolean
  canRedo: boolean
}

type NodeSlotProps = {
  value: string
}

type PortSlotProps = {
  value: string
  node: string
  direction: string
}

type HandleSlotProps = {
  id: string
  node: string
  handle: string
}

export type ShaderCanvasController = ReturnType<typeof createShaderCanvasController>

export type AddNodeOptions = {
  autoWire?: boolean
}

export function createShaderCanvasController() {
  return createController<{
    setValue: (graph: ShaderGraph) => boolean
    addNode: (
      kind: ShaderNodeKind,
      label?: string,
      x?: number,
      y?: number,
      id?: string,
      options?: AddNodeOptions
    ) => boolean
    removeNode: (nodeId: string, event?: Event) => boolean
    moveNode: (nodeId: string, x: number, y: number) => boolean
    resizeNode: (nodeId: string, width: number, height: number) => boolean
    connect: (fromPortOrNode: string, toPortOrNode: string) => boolean
    disconnect: (fromPortOrNode: string, toPortOrNode: string) => boolean
    setNodeParam: (nodeId: string, intensity: number) => boolean
    setZoom: (zoom: number) => boolean
    zoomBy: (factor: number) => boolean
    fitView: () => boolean
    setMode: (mode: CanvasMode) => boolean
    autoLayout: () => boolean
    resetGraph: () => boolean
    undo: (event?: Event) => boolean
    redo: (event?: Event) => boolean
    canUndo: () => boolean
    canRedo: () => boolean
  }>()
}

const DEFAULT_VIEWPORT: Viewport = { x: 18, y: 16, zoom: 1 }

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))

const isValidGraph = (value: unknown): value is ShaderGraph => {
  if (!value || typeof value !== "object") return false
  const candidate = value as { nodes?: unknown; edges?: unknown }
  return Array.isArray(candidate.nodes) && Array.isArray(candidate.edges)
}

export const shaderCanvas = definePrimitive({
  name: "shader-canvas",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    viewport: "value",
    defaultViewport: "value",
    onViewportChange: "callback",
    mode: "string",
    defaultMode: "string",
    onModeChange: "callback",
    selected: "list",
    defaultSelected: "list",
    onSelectedChange: "callback",
    controller: "value",
  },
  controlled: ["value", "mode", "viewport"],
  live: ["viewport", "moving", "resizing", "connecting", "lasso", "spliceTargetEdgeId"],
  state: (options: ShaderCanvasOptions): ShaderCanvasState => {
    const initialGraph = cloneGraph(
      options.value ?? options.defaultValue ?? INITIAL_SHADER_GRAPH
    )
    const geometry = deriveGeometry(initialGraph)
    return {
      value: initialGraph,
      positions: geometry.positions,
      boxes: geometry.boxes,
      viewport: options.viewport ?? options.defaultViewport ?? DEFAULT_VIEWPORT,
      mode: options.mode ?? options.defaultMode ?? "select",
      selected: options.selected ?? options.defaultSelected ?? [],
      focused: null,
      moving: null,
      resizing: null,
      connecting: null,
      lasso: null,
      spliceTargetEdgeId: null,
      canUndo: false,
      canRedo: false,
    }
  },
  sync: (options) => {
    const next: Partial<ShaderCanvasState> = {}
    if (options.value !== undefined) {
      next.value = options.value
      Object.assign(next, deriveGeometry(options.value))
    }
    if (options.viewport !== undefined) next.viewport = options.viewport
    if (options.mode !== undefined) next.mode = options.mode
    if (options.selected !== undefined) next.selected = options.selected
    return next
  },
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    const undoStack = createUndoStack<ShaderGraph>(cloneGraph(store.get().value), {
      limit: 60,
    })

    let lastValue = store.get().value
    let pendingRestore: ShaderGraph | null = null

    context.onDestroy(
      store.subscribe(() => {
        const state = store.get()
        const current = state.value

        let nextSpliceId: string | null = null
        if (
          state.moving &&
          state.moving.keys.length === 1 &&
          !state.resizing &&
          !state.connecting
        ) {
          const movingId = state.moving.keys[0]
          const movingNode = current.nodes.find((n) => n.id === movingId)
          if (movingNode) {
            nextSpliceId =
              findSpliceTargetEdge(current, movingId, {
                x: movingNode.x + state.moving.dx,
                y: movingNode.y + state.moving.dy,
                width: movingNode.width,
                height: movingNode.height,
              })?.id ?? null
          }
        }
        if (nextSpliceId !== state.spliceTargetEdgeId) {
          store.set({ spliceTargetEdgeId: nextSpliceId })
        }

        if (current === lastValue) return
        lastValue = current
        const geometry = deriveGeometry(current)
        if (pendingRestore !== null && current === pendingRestore) {
          pendingRestore = null
        } else {
          pendingRestore = null
          undoStack.record(cloneGraph(current))
        }
        store.set({
          positions: geometry.positions,
          boxes: geometry.boxes,
          canUndo: undoStack.canUndo(),
          canRedo: undoStack.canRedo(),
        })
      })
    )

    const viewport = createViewport(context, {
      key: "viewport",
      surface: () => context.element("surface") ?? context.element("root"),
      set: (next, details) => change("viewport", next, details),
      minZoom: () => 0.35,
      maxZoom: () => 2.2,
      message: (zoom) => `Canvas zoom ${Math.round(zoom * 100)} percent`,
    })

    let keyboardMoving = false
    let keyboardResizing = false
    let suppressReveal = false

    const move = createMove(context, {
      key: "positions",
      draft: "moving",
      set: (nextPositions, details) => {
        const graph = store.get().value
        let nextGraph: ShaderGraph = {
          nodes: graph.nodes.map((node) => {
            const point = nextPositions[node.id]
            return point
              ? { ...node, x: Math.round(point.x), y: Math.round(point.y) }
              : node
          }),
          edges: graph.edges,
        }
        const changedIds = graph.nodes
          .filter((node) => {
            const point = nextPositions[node.id]
            return (
              point &&
              (Math.round(point.x) !== node.x ||
                Math.round(point.y) !== node.y)
            )
          })
          .map((node) => node.id)
        if (details.reason === "drag" && changedIds.length === 1) {
          const movedId = changedIds[0]
          const movedNode = nextGraph.nodes.find((n) => n.id === movedId)
          if (movedNode) {
            const hitEdge = findSpliceTargetEdge(nextGraph, movedId, movedNode)
            if (hitEdge) {
              nextGraph = spliceNodeIntoEdge(nextGraph, movedId, hitEdge)
            }
          }
        }
        return change("value", nextGraph, details)
      },
      group: (key) => {
        const { selected } = store.get()
        return selected.includes(key) ? selected : [key]
      },
      step: () => (keyboardMoving ? 16 : 1),
      largeStep: () => 64,
      scale: () => viewport.get().zoom,
      label: (key) =>
        store.get().value.nodes.find((node) => node.id === key)?.label ?? key,
    })

    const resize = createResize(context, {
      boxes: (state) => state.boxes,
      draft: "resizing",
      set: (nextBoxes, details) => {
        const graph = store.get().value
        const nextGraph: ShaderGraph = {
          nodes: graph.nodes.map((node) => {
            const box = nextBoxes[node.id]
            return box
              ? {
                  ...node,
                  x: Math.round(box.x),
                  y: Math.round(box.y),
                  width: Math.round(box.width),
                  height: Math.round(box.height),
                }
              : node
          }),
          edges: graph.edges,
        }
        return change("value", nextGraph, details)
      },
      min: () => NODE_MIN_SIZE,
      max: () => NODE_MAX_SIZE,
      step: () => (keyboardResizing ? 12 : 1),
      largeStep: () => 48,
      scale: () => viewport.get().zoom,
      label: (key) =>
        store.get().value.nodes.find((node) => node.id === key)?.label ?? key,
    })

    const connectBehavior = createConnect(context, {
      slot: "port",
      draft: "connecting",
      canConnect: (from, to) =>
        canConnectPortsBidirectional(store.get().value, from, to),
      point: (x, y) => viewport.toCanvas(x, y),
      radius: () => 74,
      label: (portKey) => {
        const { nodeId, direction } = parsePortKey(portKey)
        const node = store.get().value.nodes.find((item) => item.id === nodeId)
        const name = node?.label ?? nodeId
        return direction === "out" ? `${name} output` : `${name} input`
      },
      connect: (from, to, details) => {
        const graph = store.get().value
        const canonical = canonicalizeConnection(graph, from, to)
        if (!canonical) return false
        const nextGraph: ShaderGraph = {
          nodes: graph.nodes,
          edges: [
            ...graph.edges,
            {
              id: edgeId(canonical.from, canonical.to),
              from: canonical.from,
              to: canonical.to,
            },
          ],
        }
        return change("value", nextGraph, details)
      },
    })

    let portDragOrigin: { x: number; y: number } | null = null
    let suppressNextPortPressUntil = 0

    const markPortPointerDown = (event: PointerEvent) => {
      portDragOrigin = { x: event.clientX, y: event.clientY }
    }

    const consumeSuppressPortPress = () => {
      return performance.now() < suppressNextPortPressUntil
    }

    const suppressPortPressBriefly = () => {
      suppressNextPortPressUntil = performance.now() + 180
    }

    const findNodeTargetAtPoint = (
      clientX: number,
      clientY: number,
      fromPort: string
    ): string | null => {
      const graph = store.get().value
      for (const part of context.parts()) {
        if (part.slot !== "node" || !part.el) continue
        const candidatePort = resolveTargetPortForNode(
          graph,
          fromPort,
          part.key
        )
        if (!candidatePort) continue
        const rect = part.el.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) continue
        if (
          clientX >= rect.left - 8 &&
          clientX <= rect.right + 8 &&
          clientY >= rect.top - 8 &&
          clientY <= rect.bottom + 8
        ) {
          return candidatePort
        }
      }
      return null
    }

    const findNearestPortOrNodeTarget = (
      clientX: number,
      clientY: number,
      fromPort: string
    ): { key: string; centerX: number; centerY: number } | null => {
      const graph = store.get().value
      let best: { key: string; dist: number; centerX: number; centerY: number } | null =
        null
      for (const part of context.parts()) {
        if (part.slot !== "port" || !part.el) continue
        if (!canConnectPortsBidirectional(graph, fromPort, part.key)) continue
        const rect = part.el.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) continue
        const cx = rect.left + rect.width / 2
        const cy = rect.top + rect.height / 2
        const dist = Math.hypot(cx - clientX, cy - clientY)
        if (dist <= 74 && (!best || dist < best.dist)) {
          best = { key: part.key, dist, centerX: cx, centerY: cy }
        }
      }
      if (best) {
        return {
          key: best.key,
          centerX: best.centerX,
          centerY: best.centerY,
        }
      }

      const nodeTarget = findNodeTargetAtPoint(clientX, clientY, fromPort)
      if (!nodeTarget) return null
      const portEl = context.element("port", nodeTarget)
      if (portEl) {
        const rect = portEl.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) {
          return {
            key: nodeTarget,
            centerX: rect.left + rect.width / 2,
            centerY: rect.top + rect.height / 2,
          }
        }
      }
      const { nodeId, direction } = parsePortKey(nodeTarget)
      const targetNode = graph.nodes.find((n) => n.id === nodeId)
      if (!targetNode || !direction) return null
      const pt = portCanvasPoint(targetNode, direction)
      return { key: nodeTarget, centerX: pt.x, centerY: pt.y }
    }

    const bindWindowPointer = () => {
      const onWindowPointerMove = (event: PointerEvent) => {
        if (
          portDragOrigin &&
          Math.hypot(
            event.clientX - portDragOrigin.x,
            event.clientY - portDragOrigin.y
          ) >= 6
        ) {
          suppressPortPressBriefly()
        }
        const current = store.get().connecting
        if (!current) return

        if (current.keyboard) {
          const hit = findNearestPortOrNodeTarget(
            event.clientX,
            event.clientY,
            current.from
          )
          if (hit) {
            connectBehavior.target(hit.key)
          } else {
            const canvasPt = viewport.toCanvas(event.clientX, event.clientY)
            store.set({
              connecting: {
                ...current,
                to: null,
                x: canvasPt.x,
                y: canvasPt.y,
              },
            })
          }
          return
        }

        if (current.to === null) {
          const nodeTarget = findNodeTargetAtPoint(
            event.clientX,
            event.clientY,
            current.from
          )
          if (nodeTarget) {
            connectBehavior.target(nodeTarget)
          }
        }
      }

      const onWindowPointerUp = () => {
        portDragOrigin = null
      }

      window.addEventListener("pointermove", onWindowPointerMove)
      window.addEventListener("pointerup", onWindowPointerUp)
      window.addEventListener("pointercancel", onWindowPointerUp)
      return () => {
        window.removeEventListener("pointermove", onWindowPointerMove)
        window.removeEventListener("pointerup", onWindowPointerUp)
        window.removeEventListener("pointercancel", onWindowPointerUp)
      }
    }

    const lasso = createLasso(context, {
      slot: "node",
      draft: "lasso",
      selected: () => store.get().selected,
      set: (keys, details) => change("selected", keys, details),
      message: (count) =>
        `${count} shader ${count === 1 ? "node" : "nodes"} selected`,
    })

    const roving = createRovingFocus<ShaderCanvasState, NodeSlotProps>(context, {
      slot: "node",
      key: "focused",
      claims: (state, item) => state.value.nodes[0]?.id === item.key,
      move: spatialMove({
        rect: (_el, key) => {
          const box = store.get().boxes[key]
          if (!box) return { left: 0, top: 0, right: 0, bottom: 0 }
          return {
            left: box.x,
            top: box.y,
            right: box.x + box.width,
            bottom: box.y + box.height,
          }
        },
      }),
    })

    const recovery = createFocusRecovery<NodeSlotProps>({
      fallback: (lost) => {
        const nodes = store.get().value.nodes
        const target = nodes.find((node) => node.id !== lost.key)
        return target ? context.element("node", target.id) : undefined
      },
    })

    let nodeSeq = 2
    const nextNodeId = (kind: ShaderNodeKind, graph: ShaderGraph) => {
      const prefixMap: Record<ShaderNodeKind, string> = {
        oscillator: "osc",
        noise: "noise",
        prism: "prism",
        vortex: "vortex",
        quantize: "step",
        echo: "echo",
        particles: "spark",
        kaleidoscope: "kaleido",
        feedback: "glitch",
        bloom: "bloom",
      }
      const prefix = prefixMap[kind] ?? kind
      const existing = new Set(graph.nodes.map((node) => node.id))
      let candidate = `${prefix}-${nodeSeq}`
      while (existing.has(candidate)) {
        nodeSeq += 1
        candidate = `${prefix}-${nodeSeq}`
      }
      nodeSeq += 1
      return candidate
    }

    const setValue = (nextGraph: ShaderGraph) => {
      if (!isValidGraph(nextGraph)) {
        throw new Error("Expected a shader graph with nodes and edges arrays.")
      }
      return change("value", cloneGraph(nextGraph), { reason: "imperative" })
    }

    const addNode = (
      kind: ShaderNodeKind,
      label?: string,
      x?: number,
      y?: number,
      id?: string,
      options?: AddNodeOptions
    ) => {
      if (!SHADER_NODE_KINDS.includes(kind)) {
        throw new Error(
          `Unknown node kind "${String(kind)}". Valid kinds: ${SHADER_NODE_KINDS.join(", ")}.`
        )
      }
      const graph = store.get().value
      const spec = SHADER_NODE_SPECS[kind]
      const nodeId = id?.trim() || nextNodeId(kind, graph)
      if (graph.nodes.some((node) => node.id === nodeId)) {
        throw new Error(`Node "${nodeId}" already exists.`)
      }
      const offsetIndex = graph.nodes.length
      const nextNode: ShaderNode = {
        id: nodeId,
        kind,
        label: label?.trim() || spec.defaultLabel,
        x: typeof x === "number" && Number.isFinite(x) ? Math.round(x) : 140 + (offsetIndex % 4) * 140,
        y: typeof y === "number" && Number.isFinite(y) ? Math.round(y) : 80 + (offsetIndex % 3) * 116,
        width: spec.defaultWidth,
        height: spec.defaultHeight,
        intensity: spec.defaultIntensity,
      }
      const nextGraph = options?.autoWire
        ? autoWireNewEffectNode(graph, nextNode)
        : {
            nodes: [...graph.nodes, nextNode],
            edges: graph.edges,
          }
      return change("value", nextGraph, { reason: "add-node" })
    }

    const removeNode = (nodeId: string, event?: Event) => {
      const graph = store.get().value
      if (!graph.nodes.some((node) => node.id === nodeId)) {
        throw new Error(`No shader node "${nodeId}" on the canvas.`)
      }
      const nextGraph: ShaderGraph = {
        nodes: graph.nodes.filter((node) => node.id !== nodeId),
        edges: graph.edges.filter(
          (edge) =>
            parsePortKey(edge.from).nodeId !== nodeId &&
            parsePortKey(edge.to).nodeId !== nodeId
        ),
      }
      const ok = change("value", nextGraph, { reason: "remove-press", event })
      if (ok && store.get().selected.includes(nodeId)) {
        change(
          "selected",
          store.get().selected.filter((item) => item !== nodeId),
          { reason: "item-removed" }
        )
      }
      return ok
    }

    const moveNode = (nodeId: string, x: number, y: number) => {
      if (!store.get().positions[nodeId]) {
        throw new Error(`No shader node "${nodeId}" on the canvas.`)
      }
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        throw new Error("Coordinates x and y must be finite numbers.")
      }
      return move.moveTo(
        nodeId,
        { x: Math.round(x), y: Math.round(y) },
        { reason: "imperative" }
      )
    }

    const resizeNode = (nodeId: string, width: number, height: number) => {
      const existing = store.get().boxes[nodeId]
      if (!existing) {
        throw new Error(`No shader node "${nodeId}" on the canvas.`)
      }
      if (!Number.isFinite(width) || !Number.isFinite(height)) {
        throw new Error("Dimensions width and height must be finite numbers.")
      }
      return resize.resizeTo(
        nodeId,
        {
          ...existing,
          width: clamp(Math.round(width), NODE_MIN_SIZE.width, NODE_MAX_SIZE.width),
          height: clamp(Math.round(height), NODE_MIN_SIZE.height, NODE_MAX_SIZE.height),
        },
        { reason: "imperative" }
      )
    }

    const connect = (fromPortOrNode: string, toPortOrNode: string) => {
      const from = normalizePortKey(fromPortOrNode, "out")
      const to = normalizePortKey(toPortOrNode, "in")
      const graph = store.get().value
      if (!canConnectPorts(graph, from, to)) {
        throw new Error(
          `Cannot connect "${from}" to "${to}". Check port directions, duplicates, and node ids.`
        )
      }
      return change(
        "value",
        {
          nodes: graph.nodes,
          edges: [...graph.edges, { id: edgeId(from, to), from, to }],
        },
        { reason: "connect-key" }
      )
    }

    const disconnect = (fromPortOrNode: string, toPortOrNode: string) => {
      const from = normalizePortKey(fromPortOrNode, "out")
      const to = normalizePortKey(toPortOrNode, "in")
      const graph = store.get().value
      const nextEdges = graph.edges.filter(
        (edge) => !(edge.from === from && edge.to === to)
      )
      if (nextEdges.length === graph.edges.length) {
        throw new Error(`No connection from "${from}" to "${to}".`)
      }
      return change(
        "value",
        {
          nodes: graph.nodes,
          edges: nextEdges,
        },
        { reason: "remove-press" }
      )
    }

    const setNodeParam = (nodeId: string, intensity: number) => {
      const graph = store.get().value
      if (!graph.nodes.some((node) => node.id === nodeId)) {
        throw new Error(`No shader node "${nodeId}" on the canvas.`)
      }
      if (!Number.isFinite(intensity)) {
        throw new Error("Intensity must be a finite number from 0 to 100.")
      }
      const nextIntensity = clamp(Math.round(intensity), 0, 100)
      return change(
        "value",
        {
          nodes: graph.nodes.map((node) =>
            node.id === nodeId ? { ...node, intensity: nextIntensity } : node
          ),
          edges: graph.edges,
        },
        { reason: "imperative" }
      )
    }

    const setZoom = (zoom: number) => {
      if (typeof zoom !== "number" || !Number.isFinite(zoom)) {
        throw new Error("Zoom must be a finite number between 0.35 and 2.2.")
      }
      return viewport.zoomTo(clamp(zoom, 0.35, 2.2), undefined, {
        reason: "imperative",
      })
    }

    const zoomBy = (factor: number) =>
      viewport.zoomBy(factor, undefined, { reason: "imperative" })

    const fitView = () => {
      const bounds = computeGraphBounds(store.get().value)
      const surface = context.element("surface") ?? context.element("root")
      const rect = surface?.getBoundingClientRect()
      if (rect && rect.width > 0 && rect.height > 0) {
        return viewport.fit(
          bounds,
          { padding: 44, maxZoom: 1.15 },
          { reason: "imperative" }
        )
      }
      const contentW = Math.max(1, bounds.right - bounds.left)
      const contentH = Math.max(1, bounds.bottom - bounds.top)
      const scale = clamp(Math.min(820 / contentW, 420 / contentH), 0.35, 1.15)
      return viewport.setViewport(
        {
          x: Math.round(32 - bounds.left * scale),
          y: Math.round(32 - bounds.top * scale),
          zoom: Number(scale.toFixed(2)),
        },
        { reason: "imperative" }
      )
    }

    const setMode = (nextMode: CanvasMode) => {
      if (nextMode !== "select" && nextMode !== "pan") {
        throw new Error('Mode must be "select" or "pan".')
      }
      return change("mode", nextMode, { reason: "imperative" })
    }

    const autoLayout = () => {
      const nextGraph = computeAutoLayout(store.get().value)
      return change("value", nextGraph, { reason: "auto-layout" })
    }

    const resetGraph = () => {
      const fresh = cloneGraph(INITIAL_SHADER_GRAPH)
      return change("value", fresh, { reason: "reset" })
    }

    const undo = (event?: Event) => {
      const previous = undoStack.undo()
      if (!previous) return false
      const restored = cloneGraph(previous)
      pendingRestore = restored
      const ok = change("value", restored, { reason: "undo", event })
      if (!ok) pendingRestore = null
      store.set({ canUndo: undoStack.canUndo(), canRedo: undoStack.canRedo() })
      return ok
    }

    const redo = (event?: Event) => {
      const next = undoStack.redo()
      if (!next) return false
      const restored = cloneGraph(next)
      pendingRestore = restored
      const ok = change("value", restored, { reason: "redo", event })
      if (!ok) pendingRestore = null
      store.set({ canUndo: undoStack.canUndo(), canRedo: undoStack.canRedo() })
      return ok
    }

    const selectOnPointerDown = (nodeId: string, event: PointerEvent) => {
      const current = store.get().selected
      if (event.shiftKey || event.ctrlKey || event.metaKey) {
        const next = current.includes(nodeId)
          ? current.filter((item) => item !== nodeId)
          : [...current, nodeId]
        change("selected", next, { reason: "item-press", event })
        return
      }
      if (!current.includes(nodeId)) {
        change("selected", [nodeId], { reason: "item-press", event })
      }
    }

    const toggleSelected = (nodeId: string, event: Event) => {
      const current = store.get().selected
      const next = current.includes(nodeId)
        ? current.filter((item) => item !== nodeId)
        : [...current, nodeId]
      return change("selected", next, { reason: "item-press", event })
    }

    const clearSelection = (event?: Event) => {
      if (store.get().selected.length === 0) return false
      return change("selected", [], { reason: "escape-key", event })
    }

    const revealNode = (nodeId: string) => {
      const current = store.get()
      if (
        suppressReveal ||
        current.moving ||
        current.resizing ||
        current.connecting
      ) {
        return
      }
      const surface = context.element("surface") ?? context.element("root")
      const surfaceRect = surface?.getBoundingClientRect()
      if (!surfaceRect || surfaceRect.width <= 0 || surfaceRect.height <= 0) {
        return
      }
      const box = current.boxes[nodeId]
      if (!box) return
      viewport.reveal(
        {
          left: box.x,
          top: box.y,
          right: box.x + box.width,
          bottom: box.y + box.height,
        },
        { padding: 36 },
        { reason: "focus-in" }
      )
    }

    const focusNodeFromPointer = (nodeId: string) => {
      suppressReveal = true
      try {
        roving.focus(nodeId)
      } finally {
        queueMicrotask(() => {
          suppressReveal = false
        })
      }
    }

    const moveKeydown = (event: KeyboardEvent, key: string) => {
      keyboardMoving = true
      try {
        return move.keydown(event, key)
      } finally {
        keyboardMoving = false
      }
    }

    const resizeKeydown = (
      event: KeyboardEvent,
      nodeId: string,
      handle: ResizeHandle
    ) => {
      keyboardResizing = true
      try {
        return resize.keydown(event, nodeId, handle)
      } finally {
        keyboardResizing = false
      }
    }

    const allNodeItems = () =>
      store.get().value.nodes.map((node) => ({
        value: node.id,
        label: `${node.label} (${node.id})`,
      }))

    const nodeConnectRole = (
      state: ShaderCanvasState,
      nodeId: string
    ): "source" | "target" | "candidate" | undefined => {
      const current = state.connecting
      if (!current) return undefined
      if (parsePortKey(current.from).nodeId === nodeId) return "source"
      if (current.to && parsePortKey(current.to).nodeId === nodeId) {
        return "target"
      }
      return resolveTargetPortForNode(state.value, current.from, nodeId)
        ? "candidate"
        : undefined
    }

    return {
      viewport,
      move,
      resize,
      connectBehavior,
      lasso,
      roving,
      recovery,
      setValue,
      addNode,
      removeNode,
      moveNode,
      resizeNode,
      connect,
      disconnect,
      setNodeParam,
      setZoom,
      zoomBy,
      fitView,
      setMode,
      autoLayout,
      resetGraph,
      undo,
      redo,
      canUndo: () => undoStack.canUndo(),
      canRedo: () => undoStack.canRedo(),
      mode: () => store.get().mode,
      connectDraft: () => store.get().connecting,
      canConnectPair: (a: string, b: string) =>
        canConnectPortsBidirectional(store.get().value, a, b),
      resolveNodeTarget: (nodeId: string) => {
        const current = store.get().connecting
        return current
          ? resolveTargetPortForNode(store.get().value, current.from, nodeId)
          : null
      },
      nodeConnectRole,
      markPortPointerDown,
      consumeSuppressPortPress,
      suppressPortPressBriefly,
      bindWindowPointer,
      selectOnPointerDown,
      toggleSelected,
      clearSelection,
      revealNode,
      focusNodeFromPointer,
      moveKeydown,
      resizeKeydown,
      allNodeItems,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "aria-roledescription": "Spatial shader node canvas",
        "data-mode": state.mode,
        "data-can-undo": state.canUndo ? "" : undefined,
        "data-can-redo": state.canRedo ? "" : undefined,
      }),
      live: live((state) => ({
        "data-connecting": state.connecting ? "" : undefined,
        "data-lasso-active": state.lasso ? "" : undefined,
        "data-zoom": String(Math.round(state.viewport.zoom * 100)),
      })),
      on: {
        keydown: (event, { api }) => {
          if (event.key === "Escape" && api.connectBehavior.active()) {
            event.preventDefault()
            api.connectBehavior.cancel()
            return
          }
          if (matchesShortcut(event, "mod+shift+z") || matchesShortcut(event, "mod+y")) {
            if (api.redo(event)) event.preventDefault()
            return
          }
          if (matchesShortcut(event, "mod+z")) {
            if (api.undo(event)) event.preventDefault()
          }
        },
      },
      bind: (_el, part) => part.api.bindWindowPointer(),
    }),
    surface: slot({
      attrs: () => ({
        tabindex: "-1",
      }),
      on: {
        wheel: (event, { api }) => api.viewport.wheel(event),
        pointerdown: (event, { el, api }) => {
          if (!el) return
          const target = event.target as HTMLElement | null
          if (
            target?.closest(
              '[data-slot="shader-canvas-node"], [data-slot="shader-canvas-port"], [data-slot="shader-canvas-handle"], .cf-edge-cut'
            )
          ) {
            return
          }
          const onEmpty =
            target === el ||
            target?.dataset.slot === "shader-canvas-world" ||
            target?.dataset.slot === "shader-canvas-edges" ||
            target?.dataset.canvasEmpty === "true"
          if (!onEmpty) return
          if (api.connectBehavior.active()) {
            api.connectBehavior.cancel()
            return
          }
          const wantsPan =
            event.button === 1 || event.altKey || api.mode() === "pan"
          if (wantsPan && !event.shiftKey) {
            api.viewport.pointerdown(event)
          } else {
            api.lasso.pointerdown(event, el)
          }
        },
        keydown: (event, { api }) => {
          if (api.connectBehavior.active() && api.connectBehavior.keydown(event)) {
            return
          }
          api.viewport.keydown(event)
        },
      },
    }),
    world: slot({
      live: live((state, { api }) => ({
        style: api.viewport.style(state),
      })),
    }),
    edges: slot<
      {},
      {
        nodes: ShaderNode[]
        edges: ShaderEdge[]
        moving: MoveDraft | null
        resizing: ResizeDraft | null
        connecting: ConnectDraft | null
        spliceTargetEdgeId: string | null
      }
    >({
      attrs: () => ({
        "aria-hidden": "true",
      }),
      state: (state) => ({
        nodes: state.value.nodes,
        edges: state.value.edges,
        moving: state.moving,
        resizing: state.resizing,
        connecting: state.connecting,
        spliceTargetEdgeId: state.spliceTargetEdgeId,
      }),
    }),
    lasso: slot({
      attrs: () => ({
        "aria-hidden": "true",
      }),
      live: live((state, { api }) => ({
        style: api.lasso.style(state),
        "data-active": state.lasso ? "" : undefined,
      })),
    }),
    node: slot<NodeSlotProps, { selected: boolean }>({
      role: "group",
      props: { value: "string" },
      present: (state, part) =>
        state.value.nodes.some((item) => item.id === part.key),
      selects: selects({
        focused: ({ key }) => [key, null],
        selected: ({ key }) => [key],
      }),
      state: (state, part) => ({
        selected: state.selected.includes(part.key),
      }),
      attrs: (state, part) => {
        const selected = state.selected.includes(part.key)
        const node = state.value.nodes.find((item) => item.id === part.key)
        const outgoing = state.value.edges
          .filter((edge) => parsePortKey(edge.from).nodeId === part.key)
          .map((edge) => parsePortKey(edge.to).nodeId)
        const incoming = state.value.edges
          .filter((edge) => parsePortKey(edge.to).nodeId === part.key)
          .map((edge) => parsePortKey(edge.from).nodeId)
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-roledescription": "shader node",
          "aria-label": node ? node.label : part.key,
          "aria-description": node
            ? `${node.kind} node${selected ? ", selected" : ""}. ${
                incoming.length ? `Inputs: ${incoming.join(", ")}. ` : ""
              }${
                outgoing.length ? `Outputs: ${outgoing.join(", ")}. ` : ""
              }Arrows move focus spatially; Alt+Arrows nudge; C starts wire.`
            : undefined,
          "data-selected": selected ? "" : undefined,
          "data-node-kind": node?.kind,
          style: part.api.resize.boxStyle(state, part.key),
        }
      },
      live: live((state, { api, key }) => {
        const dragging = api.move.dragging(state, key)
        const resizing = api.resize.dragging(state, key)
        const lassoed = api.lasso.touches(state, key)
        const connectRole = api.nodeConnectRole(state, key)
        const style = resizing
          ? api.resize.style(state, key)
          : dragging
            ? api.move.style(state, key)
            : undefined
        return {
          "data-dragging": dragging ? "" : undefined,
          "data-resizing": resizing ?? undefined,
          "data-lassoed": lassoed ? "" : undefined,
          "data-connect-source": connectRole === "source" ? "" : undefined,
          "data-connect-target": connectRole === "target" ? "" : undefined,
          "data-connect-candidate": connectRole === "candidate" ? "" : undefined,
          style,
        }
      }),
      on: {
        focus: (_event, { api, key }) => {
          api.revealNode(key)
        },
        pointerdown: (event, { el, api, key }) => {
          if (!el) return
          const target = event.target as HTMLElement | null
          if (
            target?.closest(
              '[data-slot="shader-canvas-port"], [data-slot="shader-canvas-handle"], .cf-node-scrubber, .cf-node-remove, button, input, [role="slider"]'
            )
          ) {
            return
          }
          if (api.connectBehavior.active()) {
            const targetPort = api.resolveNodeTarget(key)
            if (targetPort) {
              event.preventDefault()
              event.stopPropagation()
              api.connectBehavior.target(targetPort)
              api.connectBehavior.commit({ reason: "connect-key", event })
              return
            }
            api.connectBehavior.cancel()
          }
          event.stopPropagation()
          api.selectOnPointerDown(key, event)
          api.focusNodeFromPointer(key)
          api.move.pointerdown(event, key, el)
        },
        keydown: (event, { el, api, key }) => {
          if (!el || event.target !== el) return
          if (api.connectBehavior.active()) {
            if (api.connectBehavior.keydown(event)) {
              event.stopPropagation()
              return
            }
          }
          if (api.moveKeydown(event, key)) {
            event.stopPropagation()
            return
          }
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault()
            api.toggleSelected(key, event)
            return
          }
          if (event.key === "c" || event.key === "C") {
            if (api.connectBehavior.start(`${key}:out`)) {
              event.preventDefault()
            }
            return
          }
          if (event.key === "Delete" || event.key === "Backspace") {
            event.preventDefault()
            api.removeNode(key, event)
            return
          }
          if (event.key === "Escape") {
            if (api.clearSelection(event)) {
              event.preventDefault()
            }
            return
          }
          if (api.roving.keydown(event, el)) {
            event.stopPropagation()
            return
          }
          if (api.viewport.keydown(event)) {
            event.stopPropagation()
          }
        },
      },
      bind: (el, part) => {
        const stopRoving = part.api.roving.bind(el, part)
        const stopRecovery = part.api.recovery.bind(el, part)
        return () => {
          stopRoving()
          stopRecovery()
        }
      },
    }),
    port: slot<PortSlotProps>({
      role: "button",
      focus: "native",
      props: {
        value: "string",
        node: "string",
        direction: "string",
      },
      attrs: (_state, { props }) => ({
        type: "button",
        "data-direction": props.direction,
        "data-node": props.node,
      }),
      live: live((state, { api, key }) => ({
        "data-connect": api.connectBehavior.role(state, key),
      })),
      press: ({ api, key }, event) => {
        if (api.consumeSuppressPortPress()) return
        if (api.connectBehavior.active()) {
          if (api.connectBehavior.target(key)) {
            api.connectBehavior.commit({ reason: "connect-key", event })
          } else {
            api.connectBehavior.cancel()
          }
        } else {
          api.connectBehavior.start(key)
        }
      },
      on: {
        pointerdown: (event, { el, api, key }) => {
          event.stopPropagation()
          if (api.connectBehavior.active()) {
            const current = api.connectDraft()
            if (current && api.canConnectPair(current.from, key)) {
              event.preventDefault()
              api.suppressPortPressBriefly()
              api.connectBehavior.target(key)
              api.connectBehavior.commit({ reason: "connect-key", event })
            } else {
              event.preventDefault()
              api.suppressPortPressBriefly()
              api.connectBehavior.cancel()
            }
            return
          }
          if (el) {
            api.markPortPointerDown(event)
            api.connectBehavior.pointerdown(event, key, el)
          }
        },
        keydown: (event, { api }) => {
          if (api.connectBehavior.active() && api.connectBehavior.keydown(event)) {
            event.stopPropagation()
          }
        },
      },
    }),
    handle: slot<HandleSlotProps>({
      role: "button",
      focus: "native",
      press: {
        none: "Arrow keys and pointer drags on resize handles adjust node dimensions.",
      },
      props: {
        id: "string",
        node: "string",
        handle: "string",
      },
      attrs: (_state, { props, api }) => ({
        type: "button",
        ...api.resize.handleAttrs(props.handle as ResizeHandle),
        "data-node": props.node,
      }),
      on: {
        pointerdown: (event, { el, api, props }) => {
          event.stopPropagation()
          if (el) {
            api.resize.pointerdown(
              event,
              props.node,
              props.handle as ResizeHandle,
              el
            )
          }
        },
        keydown: (event, { api, props }) => {
          if (api.resizeKeydown(event, props.node, props.handle as ResizeHandle)) {
            event.stopPropagation()
          }
        },
      },
    }),
  }),
  agent: {
    actions: [
      "setValue",
      "addNode",
      "removeNode",
      "moveNode",
      "resizeNode",
      "connect",
      "disconnect",
      "setNodeParam",
      "setZoom",
      "fitView",
      "setMode",
      "autoLayout",
      "resetGraph",
      "undo",
      "redo",
    ],
    items: (api) => api.allNodeItems(),
  },
})
