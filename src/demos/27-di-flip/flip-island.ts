import {
  animateIn,
  announce,
  createChange,
  createController,
  definePrimitive,
  dispatch,
  isRTL,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  clamp,
  FLIP_FACES,
  type DemoStepId,
  type FlipFace,
} from "./data"

export type FlipIslandReason =
  | "trigger-press"
  | "flip-button"
  | "drag-flip"
  | "escape-key"
  | "demo-sequence"
  | "demo-stop"
  | "imperative"

export type FlipIslandController = {
  setExpanded: (
    next: boolean,
    options?: { event?: Event; reason?: FlipIslandReason }
  ) => boolean
  setOpen: (
    next: boolean,
    options?: { event?: Event; reason?: FlipIslandReason }
  ) => boolean
  setFace: (
    next: FlipFace | string,
    options?: { event?: Event; reason?: FlipIslandReason }
  ) => boolean
  flip: (options?: { event?: Event; reason?: FlipIslandReason }) => boolean
  playDemo: (options?: { event?: Event; reason?: FlipIslandReason }) => boolean
  stopDemo: (options?: { event?: Event; reason?: FlipIslandReason }) => boolean
}

export function createFlipIslandController() {
  return createController<FlipIslandController>()
}

export type FlipIslandOptions = {
  expanded?: boolean
  defaultExpanded?: boolean
  onExpandedChange?: (
    expanded: boolean,
    details: ChangeDetails<FlipIslandReason>
  ) => void
  face?: FlipFace
  defaultFace?: FlipFace
  onFaceChange?: (
    face: FlipFace,
    details: ChangeDetails<FlipIslandReason>
  ) => void
  demoPlaying?: boolean
  defaultDemoPlaying?: boolean
  onDemoPlayingChange?: (
    playing: boolean,
    details: ChangeDetails<FlipIslandReason>
  ) => void
  onDemoStep?: (
    step: DemoStepId,
    details: ChangeDetails<FlipIslandReason>
  ) => void
  demoStepMs?: number
  disabled?: boolean
  controller?: ReturnType<typeof createFlipIslandController>
}

type FlipIslandMode = "compact" | FlipFace

type FlipIslandState = {
  value: FlipIslandMode
  expanded: boolean
  open: boolean
  face: FlipFace
  demoPlaying: boolean
  demoStep: DemoStepId
  dragging: boolean
  dragReady: boolean
  dragDirection: "to-back" | "to-front" | null
  flipCount: number
  demoStepMs: number
  disabled: boolean
}

const FLIP_MODES: readonly { value: FlipIslandMode; label: string }[] = [
  { value: "compact", label: "Compact Pill" },
  ...FLIP_FACES,
]

function deriveMode(expanded: boolean, face: FlipFace): FlipIslandMode {
  return expanded ? face : "compact"
}

export const FLIP_DRAG_DEADZONE_PX = 6
export const FLIP_DRAG_THRESHOLD_PX = 65
export const FLIP_DRAG_RANGE_PX = 210

const INTERACTIVE_SELECTOR =
  'button, a, input, select, textarea, label, [role="button"], [role="switch"], [role="radio"], [data-slot="switch"], [data-slot="segmented-control-item"], [data-no-flip-drag]'

function resolveFace(candidate: string): FlipFace {
  if (typeof candidate !== "string") {
    throw new Error('Face must be "front" or "back".')
  }
  const normalized = candidate.trim().toLowerCase()
  if (
    normalized === "front" ||
    normalized === "front telemetry" ||
    normalized === "telemetry"
  ) {
    return "front"
  }
  if (
    normalized === "back" ||
    normalized === "back controls" ||
    normalized === "controls"
  ) {
    return "back"
  }
  throw new Error(
    `Unknown flip face "${candidate}". Valid faces: front, back.`
  )
}

export const flipIsland = definePrimitive({
  name: "flip-island",
  options: {
    expanded: "boolean",
    defaultExpanded: "boolean",
    onExpandedChange: "callback",
    face: "string",
    defaultFace: "string",
    onFaceChange: "callback",
    demoPlaying: "boolean",
    defaultDemoPlaying: "boolean",
    onDemoPlayingChange: "callback",
    onDemoStep: "callback",
    demoStepMs: "number",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["expanded", "face", "demoPlaying"],
  state: (options: FlipIslandOptions): FlipIslandState => {
    const initialExpanded = options.expanded ?? options.defaultExpanded ?? false
    const initialFace = options.face ?? options.defaultFace ?? "front"
    return {
      value: deriveMode(initialExpanded, initialFace),
      expanded: initialExpanded,
      open: initialExpanded,
      face: initialFace,
      demoPlaying: options.demoPlaying ?? options.defaultDemoPlaying ?? false,
      demoStep: "idle",
      dragging: false,
      dragReady: false,
      dragDirection: null,
      flipCount: 0,
      demoStepMs: options.demoStepMs ?? 1100,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => ({
    ...(options.expanded !== undefined
      ? {
          expanded: options.expanded,
          open: options.expanded,
          ...(options.expanded === false
            ? { value: "compact" as const }
            : options.face !== undefined
              ? { value: options.face }
              : {}),
        }
      : {}),
    ...(options.face !== undefined
      ? {
          face: options.face,
          ...(options.expanded === true ? { value: options.face } : {}),
        }
      : {}),
    ...(options.demoPlaying !== undefined
      ? { demoPlaying: options.demoPlaying }
      : {}),
    ...(options.demoStepMs !== undefined
      ? { demoStepMs: options.demoStepMs }
      : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const { store } = context
    const demoTimers = new Set<ReturnType<typeof setTimeout>>()
    let demoRunId = 0

    const clearDemoTimers = () => {
      demoRunId += 1
      for (const timer of demoTimers) {
        clearTimeout(timer)
      }
      demoTimers.clear()
    }

    const scheduleDemo = (runId: number, delayMs: number, fn: () => void) => {
      const timer = setTimeout(() => {
        demoTimers.delete(timer)
        if (demoRunId !== runId) return
        fn()
      }, delayMs)
      demoTimers.add(timer)
    }

    const allItems = () =>
      FLIP_MODES.map((entry) => ({ value: entry.value, label: entry.label }))

    const setExpanded = (
      next: boolean,
      options?: { event?: Event; reason?: FlipIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (typeof next !== "boolean") {
        throw new Error("setExpanded expects a boolean.")
      }
      if (state.expanded === next) {
        if (state.open !== next || state.value !== deriveMode(next, state.face)) {
          store.set({ open: next, value: deriveMode(next, state.face) })
        }
        return true
      }
      const accepted = change("expanded", next, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        const current = store.get()
        store.set({
          open: next,
          value: deriveMode(next, current.face),
          ...(!next
            ? { dragging: false, dragReady: false, dragDirection: null }
            : {}),
        })
        if (!next && options?.reason === "escape-key") {
          context.element("pill")?.focus()
        }
        announce(
          next
            ? "Dynamic Island expanded to 3D card"
            : "Dynamic Island collapsed to compact pill"
        )
      }
      return accepted
    }

    const setOpen = (
      next: boolean,
      options?: { event?: Event; reason?: FlipIslandReason }
    ): boolean => setExpanded(next, options)

    const setFace = (
      candidate: string,
      options?: { event?: Event; reason?: FlipIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const target = resolveFace(candidate)
      const reason = options?.reason ?? "imperative"
      if (!state.expanded && reason !== "demo-sequence") {
        const opened = setExpanded(true, { event: options?.event, reason })
        if (!opened) return false
      }
      if (store.get().face === target) {
        const current = store.get()
        store.set({ value: deriveMode(current.expanded, target) })
        return true
      }
      const accepted = change("face", target, {
        reason,
        event: options?.event,
      })
      if (accepted) {
        const current = store.get()
        store.set({
          flipCount: current.flipCount + 1,
          value: deriveMode(current.expanded, target),
        })
        announce(
          target === "back"
            ? "Flipped Dynamic Island to Back Controls"
            : "Flipped Dynamic Island to Front Telemetry"
        )
      }
      return accepted
    }

    const flip = (options?: {
      event?: Event
      reason?: FlipIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "flip-button"
      if (!state.expanded) {
        const opened = setExpanded(true, { event: options?.event, reason })
        if (!opened) return false
        return setFace("back", { event: options?.event, reason })
      }
      const nextFace: FlipFace = state.face === "front" ? "back" : "front"
      return setFace(nextFace, { event: options?.event, reason })
    }

    const setValue = (
      candidate?: string | null,
      options?: { event?: Event; reason?: FlipIslandReason }
    ): boolean => {
      if (candidate === null || candidate === undefined || candidate === "") {
        return setExpanded(false, options)
      }
      const normalized =
        typeof candidate === "string" ? candidate.trim().toLowerCase() : ""
      if (normalized === "compact" || normalized === "compact pill") {
        return setExpanded(false, options)
      }
      const face = resolveFace(candidate)
      const expandedOk = setExpanded(true, options)
      if (!expandedOk) return false
      return setFace(face, options)
    }

    const emitStep = (step: DemoStepId, reason: FlipIslandReason) => {
      store.set({ demoStep: step })
      dispatch(context, "onDemoStep", step, { reason })
    }

    const stopDemo = (options?: {
      event?: Event
      reason?: FlipIslandReason
    }): boolean => {
      clearDemoTimers()
      const state = store.get()
      const reason = options?.reason ?? "demo-stop"
      if (state.demoStep !== "idle") {
        store.set({ demoStep: "idle" })
        dispatch(context, "onDemoStep", "idle", { reason, event: options?.event })
      }
      if (!state.demoPlaying) return true
      const accepted = change("demoPlaying", false, {
        reason,
        event: options?.event,
      })
      if (accepted) {
        announce("3D flip choreography stopped")
      }
      return accepted
    }

    const playDemo = (options?: {
      event?: Event
      reason?: FlipIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      clearDemoTimers()
      const runId = demoRunId
      const reason = options?.reason ?? "demo-sequence"
      const accepted = state.demoPlaying
        ? true
        : change("demoPlaying", true, {
            reason,
            event: options?.event,
          })
      if (!accepted) return false

      const beat = Math.max(120, store.get().demoStepMs)

      setExpanded(false, { reason: "demo-sequence" })
      setFace("front", { reason: "demo-sequence" })
      emitStep("compact", "demo-sequence")

      scheduleDemo(runId, Math.round(beat * 0.65), () => {
        emitStep("expand", "demo-sequence")
        setExpanded(true, { reason: "demo-sequence" })
      })

      scheduleDemo(runId, Math.round(beat * 1.75), () => {
        emitStep("flip-back", "demo-sequence")
        setFace("back", { reason: "demo-sequence" })
      })

      scheduleDemo(runId, Math.round(beat * 2.85), () => {
        emitStep("configure", "demo-sequence")
      })

      scheduleDemo(runId, Math.round(beat * 4.1), () => {
        emitStep("flip-front", "demo-sequence")
        setFace("front", { reason: "demo-sequence" })
      })

      scheduleDemo(runId, Math.round(beat * 5.4), () => {
        emitStep("collapse", "demo-sequence")
        setExpanded(false, { reason: "demo-sequence" })
      })

      scheduleDemo(runId, Math.round(beat * 6.0), () => {
        store.set({ demoStep: "idle" })
        change("demoPlaying", false, { reason: "demo-sequence" })
        dispatch(context, "onDemoStep", "idle", { reason: "demo-sequence" })
      })

      announce("Playing 3D origami flip choreography")
      return true
    }

    const setDragState = (next: {
      dragging: boolean
      dragReady: boolean
      dragDirection: "to-back" | "to-front" | null
    }) => {
      const prev = store.get()
      if (
        prev.dragging === next.dragging &&
        prev.dragReady === next.dragReady &&
        prev.dragDirection === next.dragDirection
      ) {
        return
      }
      store.set(next)
    }

    const keydownPill = (event: KeyboardEvent, el: HTMLElement) => {
      const state = store.get()
      if (state.disabled) return
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return
      }
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return
      const rtl = isRTL(el)
      const forward = rtl ? event.key === "ArrowLeft" : event.key === "ArrowRight"
      event.preventDefault()
      if (state.demoPlaying) {
        stopDemo({ event, reason: "demo-stop" })
      }
      if (forward) {
        setFace("back", { event, reason: "flip-button" })
      } else if (state.expanded) {
        setFace("front", { event, reason: "flip-button" })
      }
    }

    const keydownRoot = (event: KeyboardEvent) => {
      const state = store.get()
      if (state.disabled) return
      if (event.key === "Escape" && state.expanded && !state.dragging) {
        event.preventDefault()
        setExpanded(false, { event, reason: "escape-key" })
      }
    }

    return {
      allItems,
      setExpanded,
      setOpen,
      setFace,
      flip,
      setValue,
      playDemo,
      stopDemo,
      setDragState,
      clearDemoTimers,
      keydownPill,
      keydownRoot,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "data-expanded": state.expanded ? "" : undefined,
        "data-open": state.expanded ? "" : undefined,
        "data-closed": state.expanded ? undefined : "",
        "data-face": state.face,
        "data-dragging": state.dragging ? "" : undefined,
        "data-drag-ready": state.dragReady ? "" : undefined,
        "data-drag-direction": state.dragDirection ?? undefined,
        "data-demo-playing": state.demoPlaying ? "" : undefined,
        "data-demo-step": state.demoStep,
        "data-flip-parity": state.flipCount % 2 === 0 ? "even" : "odd",
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { api }) => {
          api.keydownRoot(event)
        },
      },
      bind: (_el, { api }) => {
        return () => {
          api.clearDemoTimers()
        }
      },
    }),
    pill: slot<
      {},
      { expanded: boolean; face: FlipFace; demoPlaying: boolean }
    >({
      role: "button",
      focus: "native",
      state: (state) => ({
        expanded: state.expanded,
        face: state.face,
        demoPlaying: state.demoPlaying,
      }),
      attrs: (state, part) => ({
        type: "button",
        "aria-expanded": String(state.expanded),
        "aria-controls": `${part.id}-panel`,
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-expanded": state.expanded ? "" : undefined,
        "data-face": state.face,
        "data-demo-playing": state.demoPlaying ? "" : undefined,
      }),
      press: ({ api, store }, event) => {
        const current = store.get()
        if (current.demoPlaying) {
          api.stopDemo({ event, reason: "demo-stop" })
        }
        api.setExpanded(!current.expanded, { event, reason: "trigger-press" })
      },
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.keydownPill(event, el)
        },
      },
    }),
    panel: slot<{}, { expanded: boolean; face: FlipFace; dragging: boolean }>({
      role: "region",
      present: (state) => state.expanded,
      state: (state) => ({
        expanded: state.expanded,
        face: state.face,
        dragging: state.dragging,
      }),
      attrs: (state, part) => ({
        id: `${part.id}-panel`,
        "data-expanded": state.expanded ? "" : undefined,
        "data-face": state.face,
        "data-dragging": state.dragging ? "" : undefined,
        "data-drag-ready": state.dragReady ? "" : undefined,
      }),
      bind: (el) => animateIn(el),
    }),
    card: slot<
      {},
      {
        face: FlipFace
        dragging: boolean
        dragReady: boolean
        flipCount: number
      }
    >({
      state: (state) => ({
        face: state.face,
        dragging: state.dragging,
        dragReady: state.dragReady,
        flipCount: state.flipCount,
      }),
      attrs: (state) => ({
        "data-face": state.face,
        "data-dragging": state.dragging ? "" : undefined,
        "data-drag-ready": state.dragReady ? "" : undefined,
        "data-drag-direction": state.dragDirection ?? undefined,
        "data-flip-parity": state.flipCount % 2 === 0 ? "even" : "odd",
      }),
      bind: (el, part) => {
        const doc = el.ownerDocument
        let activePointerId: number | null = null
        let startX = 0
        let startY = 0
        let startFace: FlipFace = "front"
        let dragStarted = false

        const clearFlipVars = () => {
          el.style.removeProperty("--flip-deg")
          el.style.removeProperty("--flip-sheen")
        }

        const writeFlipVars = (deg: number) => {
          const clampedDeg = clamp(deg, 0, 180)
          const sheenPct = -25 + (clampedDeg / 180) * 150
          el.style.setProperty("--flip-deg", `${clampedDeg.toFixed(1)}deg`)
          el.style.setProperty("--flip-sheen", `${sheenPct.toFixed(1)}%`)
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
            // Pointer capture can throw if already released or unsupported in jsdom.
          }
        }

        const detachListeners = () => {
          doc.removeEventListener("pointermove", onPointerMove, true)
          doc.removeEventListener("pointerup", onPointerUp, true)
          doc.removeEventListener("pointercancel", onPointerCancel, true)
          doc.removeEventListener("keydown", onEscapeKey, true)
          el.removeEventListener("lostpointercapture", onLostCapture)
        }

        const resetSession = (pointerId: number | null) => {
          detachListeners()
          if (pointerId !== null) releaseCapture(pointerId)
          activePointerId = null
          dragStarted = false
        }

        const abortDrag = () => {
          const wasDragging = dragStarted
          const pid = activePointerId
          resetSession(pid)
          clearFlipVars()
          if (wasDragging) {
            part.api.setDragState({
              dragging: false,
              dragReady: false,
              dragDirection: null,
            })
          }
        }

        const computeDragMetrics = (clientX: number) => {
          const dx = clientX - startX
          const absDx = Math.abs(dx)
          const progress = clamp(absDx / FLIP_DRAG_RANGE_PX, 0, 1)
          const deg =
            startFace === "front" ? progress * 180 : 180 - progress * 180
          const ready = absDx > FLIP_DRAG_THRESHOLD_PX
          return { absDx, deg, ready }
        }

        const onPointerMove = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const dx = event.clientX - startX
          const dy = event.clientY - startY

          if (!dragStarted) {
            if (
              Math.abs(dx) < FLIP_DRAG_DEADZONE_PX ||
              Math.abs(dx) < Math.abs(dy) * 0.75
            ) {
              return
            }
            dragStarted = true
            if (part.store.get().demoPlaying) {
              part.api.stopDemo({ event, reason: "demo-stop" })
            }
            try {
              el.setPointerCapture(event.pointerId)
            } catch {
              // Capture is best-effort; document listeners track drag regardless.
            }
          }

          const { deg, ready } = computeDragMetrics(event.clientX)
          writeFlipVars(deg)
          part.api.setDragState({
            dragging: true,
            dragReady: ready,
            dragDirection: startFace === "front" ? "to-back" : "to-front",
          })
        }

        const onPointerUp = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const wasDragging = dragStarted
          const metrics = wasDragging
            ? computeDragMetrics(event.clientX)
            : null
          const pid = activePointerId
          resetSession(pid)
          if (wasDragging && metrics) {
            part.api.setDragState({
              dragging: false,
              dragReady: false,
              dragDirection: null,
            })
            if (metrics.ready) {
              const targetFace: FlipFace =
                startFace === "front" ? "back" : "front"
              part.api.setFace(targetFace, { event, reason: "drag-flip" })
            }
            clearFlipVars()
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
        }

        const onPointerDown = (event: PointerEvent) => {
          const state = part.store.get()
          if (state.disabled || !state.expanded) return
          if (event.button !== 0) return
          if (
            event.target instanceof Element &&
            event.target.closest(INTERACTIVE_SELECTOR)
          ) {
            return
          }
          if (activePointerId !== null) abortDrag()
          activePointerId = event.pointerId
          startX = event.clientX
          startY = event.clientY
          startFace = state.face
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
          resetSession(activePointerId)
          clearFlipVars()
        }
      },
    }),
    front: slot<{}, { active: boolean }>({
      state: (state) => ({ active: state.face === "front" }),
      attrs: (state) => ({
        "data-face": "front",
        "data-active": state.face === "front" ? "" : undefined,
        "aria-hidden": state.face !== "front" ? "true" : undefined,
      }),
      bind: (el, { store }) => {
        const syncInert = () => {
          const hidden = store.get().face !== "front"
          el.inert = hidden
          el.toggleAttribute("inert", hidden)
        }
        syncInert()
        const unsub = store.subscribe(syncInert)
        return () => {
          unsub()
          el.inert = false
          el.removeAttribute("inert")
        }
      },
    }),
    back: slot<{}, { active: boolean }>({
      state: (state) => ({ active: state.face === "back" }),
      attrs: (state) => ({
        "data-face": "back",
        "data-active": state.face === "back" ? "" : undefined,
        "aria-hidden": state.face !== "back" ? "true" : undefined,
      }),
      bind: (el, { store }) => {
        const syncInert = () => {
          const hidden = store.get().face !== "back"
          el.inert = hidden
          el.toggleAttribute("inert", hidden)
        }
        syncInert()
        const unsub = store.subscribe(syncInert)
        return () => {
          unsub()
          el.inert = false
          el.removeAttribute("inert")
        }
      },
    }),
  }),
  agent: {
    actions: [
      "setExpanded",
      "setOpen",
      "setFace",
      "flip",
      "setValue",
      "playDemo",
      "stopDemo",
    ],
    reveals: true,
    items: (api) => api.allItems(),
  },
})
