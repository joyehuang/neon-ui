import {
  animateIn,
  announce,
  createChange,
  createMove,
  createRovingFocus,
  createUndoStack,
  definePrimitive,
  isRTL,
  live,
  matchesShortcut,
  selects,
  type ChangeDetails,
  type MoveDraft,
  type MovePoint,
  type MoveReason,
} from "@ui-sdk/core"
import {
  clamp,
  EDGE_ANCHORS,
  EDGE_SPECS,
  getEdgeSpec,
  resolveNearestEdge,
  type EdgePosition,
} from "./data"

export type EdgeIslandChangeReason =
  | MoveReason
  | "item-press"
  | "trigger-press"
  | "escape-key"
  | "undo"
  | "redo"

export type EdgeIslandOptions = {
  edge?: EdgePosition
  defaultEdge?: EdgePosition
  onEdgeChange?: (
    edge: EdgePosition,
    details: ChangeDetails<EdgeIslandChangeReason>
  ) => void
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (
    open: boolean,
    details: ChangeDetails<EdgeIslandChangeReason>
  ) => void
  disabled?: boolean
}

type EdgeIslandState = {
  edge: EdgePosition
  open: boolean
  dragging: boolean
  snapPreview: EdgePosition | null
  focusedEdge: string | null
  positions: Record<string, MovePoint>
  moving: MoveDraft | null
  canUndo: boolean
  canRedo: boolean
  disabled: boolean
}

type EdgeSlotProps = {
  value: EdgePosition
}

const DRAG_THRESHOLD_PX = 5
const VELOCITY_LOOKAHEAD_MS = 85
const MAX_LOOKAHEAD_PX = 120
const FALLBACK_STAGE_WIDTH = 800
const FALLBACK_STAGE_HEIGHT = 560

function anchorPoint(edge: EdgePosition, width: number, height: number): MovePoint {
  const anchor = EDGE_ANCHORS[edge]
  return {
    x: Math.round(anchor.x * width),
    y: Math.round(anchor.y * height),
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"
}

export const edgeIsland = definePrimitive({
  name: "edge-island",
  options: {
    edge: "string",
    defaultEdge: "string",
    onEdgeChange: "callback",
    open: "boolean",
    defaultOpen: "boolean",
    onOpenChange: "callback",
    disabled: "boolean",
  },
  controlled: ["edge", "open"],
  live: ["moving"],
  state: (options: EdgeIslandOptions): EdgeIslandState => {
    const initialEdge = options.edge ?? options.defaultEdge ?? "top"
    return {
      edge: initialEdge,
      open: options.open ?? options.defaultOpen ?? false,
      dragging: false,
      snapPreview: null,
      focusedEdge: null,
      positions: {
        island: anchorPoint(
          initialEdge,
          FALLBACK_STAGE_WIDTH,
          FALLBACK_STAGE_HEIGHT
        ),
      },
      moving: null,
      canUndo: false,
      canRedo: false,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => ({
    ...(options.edge !== undefined ? { edge: options.edge } : {}),
    ...(options.open !== undefined ? { open: options.open } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store
    const historyStack = createUndoStack<EdgePosition>(store.get().edge, {
      limit: 40,
    })

    const syncUndoFlags = () => {
      store.set({
        canUndo: historyStack.canUndo(),
        canRedo: historyStack.canRedo(),
      })
    }

    const stageSize = () => {
      const rect = context.element("stage")?.getBoundingClientRect()
      if (rect && rect.width > 0 && rect.height > 0) {
        return { width: rect.width, height: rect.height }
      }
      return { width: FALLBACK_STAGE_WIDTH, height: FALLBACK_STAGE_HEIGHT }
    }

    const roving = createRovingFocus<EdgeIslandState, EdgeSlotProps>(context, {
      slot: "anchor",
      key: "focusedEdge",
      orientation: () => "horizontal",
      loop: () => true,
      disabled: () => store.get().disabled,
      preferred: (item) => item.key === store.get().edge,
      claims: (state, item) => item.key === state.edge,
    })

    const resolveEdge = (candidate: string): EdgePosition => {
      if (typeof candidate !== "string") {
        throw new Error(
          'Edge must be one of: "top", "right", "bottom", "left".'
        )
      }
      const normalized = candidate.trim().toLowerCase()
      const byValue = EDGE_SPECS.find((spec) => spec.value === normalized)
      if (byValue) return byValue.value
      const byLabel = EDGE_SPECS.find(
        (spec) =>
          spec.label.toLowerCase() === normalized ||
          spec.zoneLabel.toLowerCase() === normalized ||
          spec.layoutName.toLowerCase() === normalized
      )
      if (byLabel) return byLabel.value
      throw new Error(
        `Unknown edge "${candidate}". Valid edges: top, right, bottom, left.`
      )
    }

    const commitEdge = (
      target: EdgePosition,
      options?: {
        event?: Event
        reason?: EdgeIslandChangeReason
        recordHistory?: boolean
      }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const prev = state.edge
      if (prev === target) {
        const size = stageSize()
        store.set({
          positions: { island: anchorPoint(target, size.width, size.height) },
        })
        return true
      }
      const accepted = change("edge", target, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        const size = stageSize()
        store.set({
          positions: { island: anchorPoint(target, size.width, size.height) },
        })
        roving.remember(target)
        if (options?.recordHistory !== false) {
          historyStack.record(target)
        }
        syncUndoFlags()
        const spec = getEdgeSpec(target)
        announce(`Dynamic Island docked to ${spec.zoneLabel}`)
      }
      return accepted
    }

    const dockEdge = (
      edge: string,
      options?: { event?: Event; reason?: EdgeIslandChangeReason }
    ): boolean => {
      const resolved = resolveEdge(edge)
      return commitEdge(resolved, options)
    }

    const setEdge = (
      edge: string,
      options?: { event?: Event; reason?: EdgeIslandChangeReason }
    ): boolean => dockEdge(edge, options)

    const setOpen = (
      next: boolean,
      options?: { event?: Event; reason?: EdgeIslandChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (typeof next !== "boolean") {
        throw new Error("setOpen expects a boolean.")
      }
      if (state.open === next) return true
      const accepted = change("open", next, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted && !next && options?.reason === "escape-key") {
        context.element("grip")?.focus()
      }
      return accepted
    }

    const toggle = (options?: {
      event?: Event
      reason?: EdgeIslandChangeReason
    }): boolean => setOpen(!store.get().open, options)

    const undoEdge = (event?: Event): boolean => {
      const prev = historyStack.undo()
      if (!prev) return false
      const accepted = commitEdge(prev, {
        event,
        reason: "undo",
        recordHistory: false,
      })
      syncUndoFlags()
      return accepted
    }

    const redoEdge = (event?: Event): boolean => {
      const next = historyStack.redo()
      if (!next) return false
      const accepted = commitEdge(next, {
        event,
        reason: "redo",
        recordHistory: false,
      })
      syncUndoFlags()
      return accepted
    }

    const move = createMove<EdgeIslandState>(context, {
      key: "positions",
      draft: "moving",
      set: (positions, details) => {
        store.set({ positions })
        const point = positions.island
        if (point) {
          const { width, height } = stageSize()
          const target = resolveNearestEdge(point.x / width, point.y / height)
          commitEdge(target, {
            event: details.event,
            reason: details.reason,
          })
        }
        return true
      },
      step: () => 48,
      largeStep: () => 160,
      label: () => "Dynamic Island",
      disabled: () => store.get().disabled,
    })

    const startDrag = (preview: EdgePosition) => {
      const state = store.get()
      if (state.open) {
        change("open", false, { reason: "drag" })
      }
      store.set({ dragging: true, snapPreview: preview })
    }

    const updateDragPreview = (preview: EdgePosition) => {
      const state = store.get()
      if (!state.dragging) return
      if (state.snapPreview !== preview) {
        store.set({ snapPreview: preview })
      }
    }

    const commitDrag = (
      target: EdgePosition,
      details: { event?: Event; x: number; y: number }
    ) => {
      store.set({ dragging: false, snapPreview: null })
      move.moveTo("island", { x: details.x, y: details.y }, {
        reason: "drag",
        event: details.event,
      })
      commitEdge(target, { event: details.event, reason: "drag" })
    }

    const cancelDrag = () => {
      if (store.get().dragging || store.get().snapPreview !== null) {
        store.set({ dragging: false, snapPreview: null })
      }
    }

    const arrowToEdge = (
      key: string,
      el: HTMLElement | undefined
    ): EdgePosition | null => {
      const rtl = el ? isRTL(el) : false
      if (key === "ArrowUp") return "top"
      if (key === "ArrowDown") return "bottom"
      if (key === "ArrowRight") return rtl ? "left" : "right"
      if (key === "ArrowLeft") return rtl ? "right" : "left"
      return null
    }

    const handleAltArrow = (
      event: KeyboardEvent,
      el: HTMLElement | undefined
    ): boolean => {
      if (!event.altKey || event.ctrlKey || event.metaKey) return false
      const target = arrowToEdge(event.key, el)
      if (!target) return false
      event.preventDefault()
      commitEdge(target, { event, reason: "move-key" })
      return true
    }

    const keydownGrip = (event: KeyboardEvent, el: HTMLElement) => {
      if (store.get().disabled) return
      if (event.altKey) {
        handleAltArrow(event, el)
        return
      }
      if (event.ctrlKey || event.metaKey || event.shiftKey) return
      const target = arrowToEdge(event.key, el)
      if (target) {
        event.preventDefault()
        commitEdge(target, { event, reason: "move-key" })
      }
    }

    const keydownRoot = (event: KeyboardEvent, el: HTMLElement | undefined) => {
      if (store.get().disabled) return
      if (handleAltArrow(event, el)) return
      if (
        event.key === "Escape" &&
        !store.get().dragging &&
        store.get().open
      ) {
        event.preventDefault()
        setOpen(false, { event, reason: "escape-key" })
        return
      }
      if (!isEditableTarget(event.target)) {
        if (matchesShortcut(event, "mod+shift+z")) {
          if (historyStack.canRedo()) {
            event.preventDefault()
            redoEdge(event)
          }
          return
        }
        if (matchesShortcut(event, "mod+z")) {
          if (historyStack.canUndo()) {
            event.preventDefault()
            undoEdge(event)
          }
        }
      }
    }

    const keydownEdgeButton = (
      event: KeyboardEvent,
      el: HTMLElement,
      key: EdgePosition
    ) => {
      if (store.get().disabled) return
      if (event.altKey) {
        handleAltArrow(event, el)
        return
      }
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault()
        commitEdge(key, { event, reason: "item-press" })
        return
      }
      roving.keydown(event, el)
    }

    return {
      roving,
      move,
      dockEdge,
      setEdge,
      setOpen,
      toggle,
      undoEdge,
      redoEdge,
      startDrag,
      updateDragPreview,
      commitDrag,
      cancelDrag,
      handleAltArrow,
      keydownGrip,
      keydownRoot,
      keydownEdgeButton,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "data-edge": state.edge,
        "data-orientation":
          state.edge === "left" || state.edge === "right"
            ? "vertical"
            : "horizontal",
        "data-expanded": state.open ? "" : undefined,
        "data-open": state.open ? "" : undefined,
        "data-closed": state.open ? undefined : "",
        "data-dragging": state.dragging ? "" : undefined,
        "data-snap-preview": state.snapPreview ?? undefined,
        "data-can-undo": state.canUndo ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { el, api }) => {
          api.keydownRoot(event, el)
        },
      },
      bind: (el, { api }) => {
        const doc = el.ownerDocument
        const onDocKeyDown = (event: KeyboardEvent) => {
          if (event.defaultPrevented) return
          if (isEditableTarget(event.target)) return
          if (event.target instanceof Node && el.contains(event.target)) return
          api.handleAltArrow(event, el)
        }
        doc.addEventListener("keydown", onDocKeyDown)
        return () => {
          doc.removeEventListener("keydown", onDocKeyDown)
        }
      },
    }),
    stage: slot({
      attrs: (state) => ({
        "data-edge": state.edge,
        "data-dragging": state.dragging ? "" : undefined,
        "data-snap-preview": state.snapPreview ?? undefined,
        "data-expanded": state.open ? "" : undefined,
      }),
    }),
    zone: slot<EdgeSlotProps, { active: boolean; preview: boolean }>({
      props: {
        value: "string",
      },
      selects: selects({
        edge: ({ key }) => [key as EdgePosition],
        snapPreview: ({ key }) => [key as EdgePosition, null],
        dragging: () => [true, false],
      }),
      state: (state, { key }) => ({
        active: state.edge === key,
        preview: state.snapPreview === key,
      }),
      attrs: (state, { key }) => ({
        "aria-hidden": "true",
        "data-edge": key,
        "data-active": state.edge === key ? "" : undefined,
        "data-dragging": state.dragging ? "" : undefined,
        "data-snap-preview": state.snapPreview === key ? key : undefined,
      }),
    }),
    island: slot({
      attrs: (state) => ({
        "data-edge": state.edge,
        "data-orientation":
          state.edge === "left" || state.edge === "right"
            ? "vertical"
            : "horizontal",
        "data-expanded": state.open ? "" : undefined,
        "data-dragging": state.dragging ? "" : undefined,
        "data-snap-preview": state.snapPreview ?? undefined,
      }),
      live: live((state, { api }) => ({
        "data-moving": api.move.dragging(state, "island") ? "" : undefined,
      })),
    }),
    grip: slot<
      {},
      {
        edge: EdgePosition
        open: boolean
        dragging: boolean
        snapPreview: EdgePosition | null
      }
    >({
      role: "button",
      focus: "native",
      state: (state) => ({
        edge: state.edge,
        open: state.open,
        dragging: state.dragging,
        snapPreview: state.snapPreview,
      }),
      attrs: (state, part) => ({
        type: "button",
        "aria-expanded": String(state.open),
        "aria-controls": `${part.id}-panel`,
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-edge": state.edge,
        "data-orientation":
          state.edge === "left" || state.edge === "right"
            ? "vertical"
            : "horizontal",
        "data-expanded": state.open ? "" : undefined,
        "data-dragging": state.dragging ? "" : undefined,
        "data-snap-preview": state.snapPreview ?? undefined,
      }),
      press: ({ api, el }, event) => {
        if (el?.dataset.suppressClick === "1") {
          delete el.dataset.suppressClick
          return
        }
        api.toggle({ event, reason: "trigger-press" })
      },
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.keydownGrip(event, el)
        },
      },
      bind: (el, part) => {
        const doc = el.ownerDocument
        const win = doc.defaultView
        let activePointerId: number | null = null
        let startX = 0
        let startY = 0
        let lastX = 0
        let lastY = 0
        let lastTime = 0
        let vx = 0
        let vy = 0
        let dragStarted = false
        let clearSuppressTimer: ReturnType<typeof setTimeout> | null = null
        let clearVarsRaf: number | null = null

        const findIslandEl = () =>
          el.closest<HTMLElement>('[data-slot="edge-island-island"]') ?? el

        const findStageRect = () => {
          const stage = el.closest<HTMLElement>(
            '[data-slot="edge-island-stage"]'
          )
          const rect = stage?.getBoundingClientRect()
          if (rect && rect.width > 0 && rect.height > 0) {
            return rect
          }
          return {
            left: 0,
            top: 0,
            width: FALLBACK_STAGE_WIDTH,
            height: FALLBACK_STAGE_HEIGHT,
          }
        }

        const computeCoords = (clientX: number, clientY: number) => {
          const rect = findStageRect()
          const relX = clamp(clientX - rect.left, 20, Math.max(20, rect.width - 20))
          const relY = clamp(clientY - rect.top, 20, Math.max(20, rect.height - 20))
          const rawLeadX = vx * VELOCITY_LOOKAHEAD_MS
          const rawLeadY = vy * VELOCITY_LOOKAHEAD_MS
          const rawMag = Math.hypot(rawLeadX, rawLeadY)
          const scale = rawMag > MAX_LOOKAHEAD_PX ? MAX_LOOKAHEAD_PX / rawMag : 1
          const maxLeadX = Math.min(MAX_LOOKAHEAD_PX, rect.width * 0.14)
          const maxLeadY = Math.min(MAX_LOOKAHEAD_PX, rect.height * 0.14)
          const leadX = clamp(rawLeadX * scale, -maxLeadX, maxLeadX)
          const leadY = clamp(rawLeadY * scale, -maxLeadY, maxLeadY)
          const predX = clamp(relX + leadX, 0, rect.width)
          const predY = clamp(relY + leadY, 0, rect.height)
          const preview = resolveNearestEdge(
            predX / rect.width,
            predY / rect.height
          )
          return { relX, relY, preview }
        }

        const cancelClearPointerVars = () => {
          if (clearVarsRaf !== null && win) {
            win.cancelAnimationFrame(clearVarsRaf)
            clearVarsRaf = null
          }
        }

        const writePointerVars = (x: number, y: number) => {
          cancelClearPointerVars()
          const islandEl = findIslandEl()
          islandEl.style.setProperty("--island-x", `${x.toFixed(1)}px`)
          islandEl.style.setProperty("--island-y", `${y.toFixed(1)}px`)
        }

        const clearPointerVars = () => {
          const islandEl = findIslandEl()
          islandEl.style.removeProperty("--island-x")
          islandEl.style.removeProperty("--island-y")
        }

        const scheduleClearPointerVars = () => {
          cancelClearPointerVars()
          if (!win || typeof win.requestAnimationFrame !== "function") {
            clearPointerVars()
            return
          }
          // Defer until data-dragging leaves the DOM so the snap transition starts from the drop point.
          clearVarsRaf = win.requestAnimationFrame(() => {
            clearVarsRaf = null
            if (!dragStarted && !part.store.get().dragging) {
              clearPointerVars()
            }
          })
        }

        const releaseCapture = (pointerId: number) => {
          try {
            if (
              typeof el.hasPointerCapture === "function" &&
              el.hasPointerCapture(pointerId)
            ) {
              el.releasePointerCapture(pointerId)
            }
          } catch {
            // Pointer capture can throw if the pointer already ended or in jsdom.
          }
        }

        const detachActiveListeners = () => {
          doc.removeEventListener("pointermove", onPointerMove, true)
          doc.removeEventListener("pointerup", onPointerUp, true)
          doc.removeEventListener("pointercancel", onPointerCancel, true)
          doc.removeEventListener("keydown", onEscapeKey, true)
          el.removeEventListener("lostpointercapture", onLostCapture)
        }

        const resetSession = (pointerId: number | null) => {
          detachActiveListeners()
          if (pointerId !== null) releaseCapture(pointerId)
          activePointerId = null
          dragStarted = false
          vx = 0
          vy = 0
        }

        const suppressNextClick = () => {
          el.dataset.suppressClick = "1"
          if (clearSuppressTimer !== null) clearTimeout(clearSuppressTimer)
          clearSuppressTimer = setTimeout(() => {
            delete el.dataset.suppressClick
            clearSuppressTimer = null
          }, 0)
        }

        const abortDrag = () => {
          const wasDragging = dragStarted
          const pid = activePointerId
          resetSession(pid)
          if (wasDragging) {
            suppressNextClick()
            part.api.cancelDrag()
            scheduleClearPointerVars()
          }
        }

        const onPointerMove = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const dx = event.clientX - startX
          const dy = event.clientY - startY

          if (!dragStarted) {
            if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
            dragStarted = true
            try {
              el.setPointerCapture(event.pointerId)
            } catch {
              // Capture is best-effort; document listeners track movement regardless.
            }
            const initial = computeCoords(event.clientX, event.clientY)
            writePointerVars(initial.relX, initial.relY)
            part.api.startDrag(initial.preview)
            lastX = event.clientX
            lastY = event.clientY
            lastTime = event.timeStamp
            return
          }

          const dt = event.timeStamp - lastTime
          if (dt > 4 && dt < 120) {
            const instVx = (event.clientX - lastX) / dt
            const instVy = (event.clientY - lastY) / dt
            vx = vx * 0.45 + instVx * 0.55
            vy = vy * 0.45 + instVy * 0.55
          } else if (dt >= 120) {
            vx = 0
            vy = 0
          }
          lastX = event.clientX
          lastY = event.clientY
          lastTime = event.timeStamp

          const next = computeCoords(event.clientX, event.clientY)
          writePointerVars(next.relX, next.relY)
          part.api.updateDragPreview(next.preview)
        }

        const onPointerUp = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const wasDragging = dragStarted
          const finalCoords = wasDragging
            ? computeCoords(event.clientX, event.clientY)
            : null
          const pid = activePointerId
          if (wasDragging && finalCoords) {
            writePointerVars(finalCoords.relX, finalCoords.relY)
          }
          resetSession(pid)
          if (wasDragging && finalCoords) {
            suppressNextClick()
            part.api.commitDrag(finalCoords.preview, {
              event,
              x: finalCoords.relX,
              y: finalCoords.relY,
            })
            scheduleClearPointerVars()
          }
        }

        const onPointerCancel = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          abortDrag()
        }

        const onLostCapture = () => {
          if (activePointerId !== null && dragStarted) {
            abortDrag()
          }
        }

        const onEscapeKey = (event: KeyboardEvent) => {
          if (event.key !== "Escape" || !dragStarted) return
          event.preventDefault()
          event.stopPropagation()
          abortDrag()
          el.focus()
        }

        const onPointerDown = (event: PointerEvent) => {
          if (part.store.get().disabled) return
          if (event.button !== 0) return
          if (activePointerId !== null) abortDrag()
          cancelClearPointerVars()
          delete el.dataset.suppressClick
          activePointerId = event.pointerId
          startX = event.clientX
          startY = event.clientY
          lastX = event.clientX
          lastY = event.clientY
          lastTime = event.timeStamp
          vx = 0
          vy = 0
          dragStarted = false
          doc.addEventListener("pointermove", onPointerMove, true)
          doc.addEventListener("pointerup", onPointerUp, true)
          doc.addEventListener("pointercancel", onPointerCancel, true)
          doc.addEventListener("keydown", onEscapeKey, true)
          el.addEventListener("lostpointercapture", onLostCapture)
        }

        el.addEventListener("pointerdown", onPointerDown)
        return () => {
          el.removeEventListener("pointerdown", onPointerDown)
          if (clearSuppressTimer !== null) clearTimeout(clearSuppressTimer)
          cancelClearPointerVars()
          resetSession(activePointerId)
          clearPointerVars()
        }
      },
    }),
    panel: slot<{}, { open: boolean; edge: EdgePosition }>({
      role: "region",
      present: (state) => state.open,
      state: (state) => ({
        open: state.open,
        edge: state.edge,
      }),
      attrs: (state, part) => ({
        id: `${part.id}-panel`,
        "data-edge": state.edge,
        "data-open": state.open ? "" : undefined,
        "data-placement":
          state.edge === "top"
            ? "below"
            : state.edge === "bottom"
              ? "above"
              : state.edge === "right"
                ? "left"
                : "right",
      }),
      bind: (el) => animateIn(el),
    }),
    dockbar: slot({
      role: "toolbar",
      keys: {
        none: "Edge buttons handle horizontal roving focus with arrows, Home, and End.",
      },
      attrs: () => ({
        "aria-orientation": "horizontal",
      }),
    }),
    anchor: slot<EdgeSlotProps, { active: boolean; disabled: boolean }>({
      role: "button",
      focus: "roving",
      props: {
        value: "string",
      },
      selects: selects({
        edge: ({ key }) => [key as EdgePosition],
        focusedEdge: ({ key }) => [key, null],
      }),
      state: (state, part) => ({
        active: state.edge === part.key,
        disabled: state.disabled,
      }),
      attrs: (state, part) => {
        const active = state.edge === part.key
        return {
          type: "button",
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-pressed": String(active),
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-active": active ? "" : undefined,
          "data-edge": part.key,
        }
      },
      press: ({ key, api }, event) => {
        api.roving.focus(key)
        api.dockEdge(key as EdgePosition, { event, reason: "item-press" })
      },
      on: {
        keydown: (event, { el, key, api }) => {
          if (el) api.keydownEdgeButton(event, el, key as EdgePosition)
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: {
    actions: [
      "dockEdge",
      "setEdge",
      "setOpen",
      "toggle",
      "undoEdge",
      "redoEdge",
    ],
    reveals: true,
  },
})
