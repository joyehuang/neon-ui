import {
  animateIn,
  createChange,
  createController,
  definePrimitive,
  isRTL,
  sourceOf,
  type ChangeDetails,
  type ChangeSource,
} from "@ui-sdk/core"
import {
  clamp,
  computeLiquidGeometry,
  computeViscosityPhysics,
  DEFAULT_TENSION,
  GOOEY_MODES,
  MAX_SATELLITE_OFFSET,
  MAX_SATELLITE_Y,
  sampleDemoChoreography,
  type GooeyMode,
} from "./data"

export type GooeyChangeReason =
  | "imperative"
  | "drag-stretch"
  | "drag-snap"
  | "drag-reabsorb"
  | "drag-cancel"
  | "trigger-press"
  | "keyboard-step"
  | "escape-key"
  | "outside-press"
  | "demo-start"
  | "demo-step"
  | "demo-stop"

export type GooeyIslandController = {
  setMode: (
    next: string,
    options?: { event?: Event; reason?: GooeyChangeReason }
  ) => boolean
  setValue: (
    next: string,
    options?: { event?: Event; reason?: GooeyChangeReason }
  ) => boolean
  setOffset: (
    x: number,
    y?: number,
    options?: { event?: Event; reason?: GooeyChangeReason }
  ) => boolean
  playDemo: (options?: { event?: Event; reason?: GooeyChangeReason }) => boolean
  stopDemo: (options?: { event?: Event; reason?: GooeyChangeReason }) => boolean
  setTension: (
    tension: number,
    options?: { event?: Event; reason?: GooeyChangeReason }
  ) => boolean
}

export function createGooeyIslandController() {
  return createController<GooeyIslandController>()
}

export type GooeyIslandOptions = {
  mode?: GooeyMode
  defaultMode?: GooeyMode
  onModeChange?: (
    mode: GooeyMode,
    details: ChangeDetails<GooeyChangeReason>
  ) => void
  tension?: number
  defaultTension?: number
  onTensionChange?: (
    tension: number,
    details: ChangeDetails<GooeyChangeReason>
  ) => void
  onOffsetChange?: (
    offset: { x: number; y: number },
    details: { reason: GooeyChangeReason; event?: Event; source: ChangeSource }
  ) => void
  onPlayingChange?: (
    playing: boolean,
    details: { reason: GooeyChangeReason; event?: Event; source: ChangeSource }
  ) => void
  onDemoPhaseChange?: (phase: string) => void
  autoReabsorb?: boolean
  disabled?: boolean
  controller?: ReturnType<typeof createGooeyIslandController>
}

type GooeyIslandState = {
  mode: GooeyMode
  value: GooeyMode
  tension: number
  offsetX: number
  offsetY: number
  dragging: boolean
  playing: boolean
  demoPhase: string
  autoReabsorb: boolean
  disabled: boolean
}

const TAP_TOLERANCE_PX = 6

const resolveGooeyMode = (candidate: string): GooeyMode => {
  const exact = GOOEY_MODES.find((item) => item.value === candidate)
  if (exact) return exact.value
  const lower = candidate.trim().toLowerCase()
  const byLabel = GOOEY_MODES.find(
    (item) =>
      item.label.toLowerCase() === lower ||
      item.shortLabel.toLowerCase() === lower
  )
  if (byLabel) return byLabel.value
  throw new Error(
    `Unknown Gooey Island mode "${candidate}". Modes: ${GOOEY_MODES.map((m) => m.label).join(", ")}.`
  )
}

export const gooeyIsland = definePrimitive({
  name: "gooey-island",
  options: {
    mode: "string",
    defaultMode: "string",
    onModeChange: "callback",
    tension: "number",
    defaultTension: "number",
    onTensionChange: "callback",
    onOffsetChange: "callback",
    onPlayingChange: "callback",
    onDemoPhaseChange: "callback",
    autoReabsorb: "boolean",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["mode", "tension"],
  state: (options: GooeyIslandOptions): GooeyIslandState => {
    const initialMode = options.mode ?? options.defaultMode ?? "merged"
    const initialTension = clamp(
      options.tension ?? options.defaultTension ?? DEFAULT_TENSION,
      0,
      100
    )
    const physics = computeViscosityPhysics(initialTension)
    const initialOffsetX =
      initialMode === "split"
        ? physics.restSplitOffset
        : initialMode === "stretching"
          ? Math.round(physics.snapDistance * 0.72)
          : 0
    return {
      mode: initialMode,
      value: initialMode,
      tension: initialTension,
      offsetX: initialOffsetX,
      offsetY: 0,
      dragging: false,
      playing: false,
      demoPhase: "Ready",
      autoReabsorb: options.autoReabsorb ?? true,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => {
    const next: Partial<GooeyIslandState> = {}
    if (options.mode !== undefined) {
      next.mode = options.mode
      next.value = options.mode
    }
    if (options.tension !== undefined) {
      next.tension = clamp(options.tension, 0, 100)
    }
    if (options.autoReabsorb !== undefined) {
      next.autoReabsorb = options.autoReabsorb
    }
    if (options.disabled !== undefined) {
      next.disabled = options.disabled
    }
    return next
  },
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    let demoRafId: number | null = null
    let demoStartTime = 0
    let dragDetached = false

    const getWindow = () =>
      context.element("root")?.ownerDocument.defaultView ?? window

    const writeGeometryVars = (
      x: number,
      y: number,
      mode: GooeyMode,
      tension: number,
      dragging: boolean
    ) => {
      const rootEl = context.element("root")
      if (!rootEl) return
      const physics = computeViscosityPhysics(tension)
      const geom = computeLiquidGeometry(x, y, mode, physics, dragging)
      rootEl.style.setProperty("--sat-x", `${geom.satX}px`)
      rootEl.style.setProperty("--sat-y", `${geom.satY}px`)
      rootEl.style.setProperty("--sat-scale", String(geom.satScale))
      rootEl.style.setProperty("--bridge-x", `${geom.bridgeX}px`)
      rootEl.style.setProperty("--bridge-y", `${geom.bridgeY}px`)
      rootEl.style.setProperty("--bridge-scale", String(geom.bridgeScale))
      rootEl.style.setProperty("--pill-pull-x", `${geom.pillPullX}px`)
      rootEl.style.setProperty("--stretch-ratio", String(geom.stretchRatio))
    }

    const cancelDemoRaf = () => {
      if (demoRafId !== null) {
        getWindow().cancelAnimationFrame(demoRafId)
        demoRafId = null
      }
    }

    const notifyOffset = (
      x: number,
      y: number,
      reason: GooeyChangeReason,
      event?: Event
    ) => {
      context.options().onOffsetChange?.(
        { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) },
        {
          reason,
          event,
          source: sourceOf(),
        }
      )
    }

    const notifyPlaying = (
      playing: boolean,
      reason: GooeyChangeReason,
      event?: Event
    ) => {
      context.options().onPlayingChange?.(playing, {
        reason,
        event,
        source: sourceOf(),
      })
    }

    const notifyDemoPhase = (phase: string) => {
      if (store.get().demoPhase !== phase) {
        store.set({ demoPhase: phase })
        context.options().onDemoPhaseChange?.(phase)
      }
    }

    const commitMode = (
      nextMode: GooeyMode,
      reason: GooeyChangeReason,
      event?: Event
    ): boolean => {
      const current = store.get()
      if (current.mode === nextMode) return true
      const accepted = change("mode", nextMode, { reason, event })
      if (accepted) {
        store.set({ value: nextMode })
      }
      return accepted
    }

    const stopDemo = (options?: {
      event?: Event
      reason?: GooeyChangeReason
    }): boolean => {
      const wasPlaying = store.get().playing
      cancelDemoRaf()
      if (!wasPlaying && demoRafId === null) {
        return true
      }
      const reason = options?.reason ?? "demo-stop"
      store.set({ playing: false })
      notifyPlaying(false, reason, options?.event)
      notifyDemoPhase("Ready")

      const st = store.get()
      const physics = computeViscosityPhysics(st.tension)
      if (st.mode === "stretching") {
        commitMode("merged", reason, options?.event)
        store.set({ offsetX: 0, offsetY: 0 })
        writeGeometryVars(0, 0, "merged", st.tension, false)
        notifyOffset(0, 0, reason, options?.event)
      } else if (st.mode === "split") {
        store.set({ offsetX: physics.restSplitOffset, offsetY: 0 })
        writeGeometryVars(physics.restSplitOffset, 0, "split", st.tension, false)
      } else {
        store.set({ offsetX: 0, offsetY: 0 })
        writeGeometryVars(0, 0, st.mode, st.tension, false)
      }
      return true
    }

    const setMode = (
      next: string,
      options?: { event?: Event; reason?: GooeyChangeReason }
    ): boolean => {
      const st = store.get()
      if (st.disabled) return false
      const resolved = resolveGooeyMode(next)
      const reason = options?.reason ?? "imperative"

      if (st.playing && reason !== "demo-step" && reason !== "demo-stop") {
        cancelDemoRaf()
        store.set({ playing: false })
        notifyPlaying(false, "demo-stop", options?.event)
        notifyDemoPhase("Ready")
      }

      const physics = computeViscosityPhysics(store.get().tension)
      const targetX =
        resolved === "split"
          ? physics.restSplitOffset
          : resolved === "stretching"
            ? Math.round(physics.snapDistance * 0.72)
            : 0

      const accepted = commitMode(resolved, reason, options?.event)
      if (accepted) {
        store.set({ offsetX: targetX, offsetY: 0 })
        writeGeometryVars(
          targetX,
          0,
          resolved,
          store.get().tension,
          store.get().dragging
        )
        notifyOffset(targetX, 0, reason, options?.event)
      }
      return accepted
    }

    const setValue = (
      next: string,
      options?: { event?: Event; reason?: GooeyChangeReason }
    ): boolean => setMode(next, options)

    const setOffset = (
      rawX: number,
      rawY = 0,
      options?: {
        event?: Event
        reason?: GooeyChangeReason
        dragging?: boolean
      }
    ): boolean => {
      const st = store.get()
      if (st.disabled) return false
      const reason = options?.reason ?? "imperative"

      if (st.playing && reason !== "demo-step") {
        cancelDemoRaf()
        store.set({ playing: false })
        notifyPlaying(false, "demo-stop", options?.event)
        notifyDemoPhase("Ready")
      }

      const physics = computeViscosityPhysics(st.tension)
      const x = clamp(rawX, 0, physics.maxOffset)
      const y = clamp(rawY, -MAX_SATELLITE_Y, MAX_SATELLITE_Y)
      const isDragging = options?.dragging ?? st.dragging
      const currentlySplit = isDragging ? dragDetached : st.mode === "split"

      let nextMode: GooeyMode = st.mode
      if (st.mode === "expanded" && !isDragging) {
        nextMode =
          x >= physics.snapDistance ? "split" : x > 2 ? "stretching" : "merged"
      } else if (currentlySplit) {
        if (x < physics.reabsorbDistance) {
          nextMode = x <= 4 ? "merged" : "stretching"
          if (isDragging) dragDetached = false
        } else {
          nextMode = "split"
        }
      } else if (x >= physics.snapDistance) {
        nextMode = "split"
        if (isDragging) dragDetached = true
      } else if (x > 2) {
        nextMode = "stretching"
      } else {
        nextMode = "merged"
      }

      const modeReason: GooeyChangeReason =
        nextMode === "split" && !currentlySplit
          ? isDragging
            ? "drag-snap"
            : reason
          : nextMode !== "split" && currentlySplit
            ? isDragging
              ? "drag-reabsorb"
              : reason
            : reason

      if (nextMode !== st.mode) {
        commitMode(nextMode, modeReason, options?.event)
      }

      store.set({ offsetX: x, offsetY: y })
      writeGeometryVars(x, y, nextMode, st.tension, isDragging)
      notifyOffset(x, y, modeReason, options?.event)
      return true
    }

    const setTension = (
      nextTension: number,
      options?: { event?: Event; reason?: GooeyChangeReason }
    ): boolean => {
      const st = store.get()
      if (st.disabled) return false
      const clamped = clamp(Math.round(nextTension), 0, 100)
      if (clamped === st.tension) return true
      const accepted = change("tension", clamped, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        const cur = store.get()
        const physics = computeViscosityPhysics(clamped)
        const adjustedX =
          cur.mode === "split"
            ? Math.max(cur.offsetX, physics.restSplitOffset)
            : cur.offsetX
        if (adjustedX !== cur.offsetX) {
          store.set({ offsetX: adjustedX })
        }
        writeGeometryVars(adjustedX, cur.offsetY, cur.mode, clamped, cur.dragging)
      }
      return accepted
    }

    const playDemo = (options?: {
      event?: Event
      reason?: GooeyChangeReason
    }): boolean => {
      const st = store.get()
      if (st.disabled) return false
      cancelDemoRaf()

      const win = getWindow()
      const reason = options?.reason ?? "demo-start"
      demoStartTime = performance.now()
      store.set({ playing: true, dragging: false })
      notifyPlaying(true, reason, options?.event)
      notifyDemoPhase("Merged")
      commitMode("merged", "demo-step", options?.event)
      store.set({ offsetX: 0, offsetY: 0 })
      writeGeometryVars(0, 0, "merged", store.get().tension, false)
      notifyOffset(0, 0, "demo-step", options?.event)

      const step = (now: number) => {
        if (!store.get().playing) {
          demoRafId = null
          return
        }
        const elapsed = Math.max(0, now - demoStartTime)
        const physics = computeViscosityPhysics(store.get().tension)
        const sample = sampleDemoChoreography(elapsed, physics)

        notifyDemoPhase(sample.phase)
        if (store.get().mode !== sample.mode) {
          commitMode(sample.mode, "demo-step")
        }
        store.set({ offsetX: sample.offsetX, offsetY: sample.offsetY })
        writeGeometryVars(
          sample.offsetX,
          sample.offsetY,
          store.get().mode,
          store.get().tension,
          false
        )
        notifyOffset(sample.offsetX, sample.offsetY, "demo-step")

        if (sample.done) {
          demoRafId = null
          store.set({ playing: false })
          notifyPlaying(false, "demo-stop")
          return
        }

        demoRafId = win.requestAnimationFrame(step)
      }

      demoRafId = win.requestAnimationFrame(step)
      return true
    }

    const beginDrag = () => {
      if (store.get().playing) {
        cancelDemoRaf()
        store.set({ playing: false })
        notifyPlaying(false, "demo-stop")
        notifyDemoPhase("Ready")
      }
      dragDetached = store.get().mode === "split"
      store.set({ dragging: true })
    }

    const finishDrag = (
      finalX: number,
      finalY: number,
      event?: Event
    ) => {
      const st = store.get()
      const physics = computeViscosityPhysics(st.tension)
      const wasDetached = dragDetached || st.mode === "split"
      dragDetached = false
      store.set({ dragging: false })

      if (wasDetached) {
        if (finalX < physics.reabsorbDistance) {
          commitMode("merged", "drag-reabsorb", event)
          store.set({ offsetX: 0, offsetY: 0 })
          writeGeometryVars(0, 0, "merged", st.tension, false)
          notifyOffset(0, 0, "drag-reabsorb", event)
        } else {
          const settledX = clamp(
            Math.max(finalX, physics.restSplitOffset),
            physics.snapDistance + 8,
            physics.maxOffset
          )
          store.set({ offsetX: settledX, offsetY: 0 })
          writeGeometryVars(settledX, 0, "split", st.tension, false)
          notifyOffset(settledX, 0, "drag-snap", event)
        }
        return
      }

      if (finalX >= physics.snapDistance) {
        const settledX = clamp(
          Math.max(finalX, physics.restSplitOffset),
          physics.snapDistance + 8,
          physics.maxOffset
        )
        commitMode("split", "drag-snap", event)
        store.set({ offsetX: settledX, offsetY: 0 })
        writeGeometryVars(settledX, 0, "split", st.tension, false)
        notifyOffset(settledX, 0, "drag-snap", event)
      } else if (!st.autoReabsorb && finalX > 14) {
        const heldX = clamp(finalX, 16, physics.snapDistance - 4)
        commitMode("stretching", "drag-stretch", event)
        store.set({ offsetX: heldX, offsetY: finalY * 0.35 })
        writeGeometryVars(heldX, finalY * 0.35, "stretching", st.tension, false)
        notifyOffset(heldX, finalY * 0.35, "drag-stretch", event)
      } else {
        commitMode("merged", "drag-reabsorb", event)
        store.set({ offsetX: 0, offsetY: 0 })
        writeGeometryVars(0, 0, "merged", st.tension, false)
        notifyOffset(0, 0, "drag-reabsorb", event)
      }
    }

    const cancelDrag = (startMode: GooeyMode, startX: number, event?: Event) => {
      const st = store.get()
      dragDetached = false
      store.set({ dragging: false })
      const physics = computeViscosityPhysics(st.tension)
      const restoreMode: GooeyMode = startMode === "split" ? "split" : "merged"
      const restoreX =
        restoreMode === "split"
          ? Math.max(startX, physics.restSplitOffset)
          : 0
      commitMode(restoreMode, "drag-cancel", event)
      store.set({ offsetX: restoreX, offsetY: 0 })
      writeGeometryVars(restoreX, 0, restoreMode, st.tension, false)
      notifyOffset(restoreX, 0, "drag-cancel", event)
    }

    const toggleExpand = (event?: Event) => {
      const st = store.get()
      if (st.disabled) return
      if (st.mode === "expanded") {
        setMode("merged", { event, reason: "trigger-press" })
      } else {
        setMode("expanded", { event, reason: "trigger-press" })
      }
    }

    const toggleSatellite = (event?: Event) => {
      const st = store.get()
      if (st.disabled) return
      if (st.mode === "split") {
        setMode("merged", { event, reason: "trigger-press" })
      } else {
        setMode("split", { event, reason: "trigger-press" })
      }
    }

    const allItems = () =>
      GOOEY_MODES.map((item) => ({ value: item.value, label: item.label }))

    const syncGeometry = () => {
      const st = store.get()
      writeGeometryVars(st.offsetX, st.offsetY, st.mode, st.tension, st.dragging)
    }

    const focusSatellite = () => {
      context.element("satellite")?.focus()
    }

    const focusTrigger = () => {
      context.element("trigger")?.focus()
    }

    return {
      setMode,
      setValue,
      setOffset,
      playDemo,
      stopDemo,
      setTension,
      beginDrag,
      finishDrag,
      cancelDrag,
      toggleExpand,
      toggleSatellite,
      focusSatellite,
      focusTrigger,
      allItems,
      syncGeometry,
      cleanup: () => {
        cancelDemoRaf()
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      state: (state) => ({
        mode: state.mode,
        tension: state.tension,
        offsetX: state.offsetX,
        dragging: state.dragging,
        playing: state.playing,
      }),
      attrs: (state) => {
        const physics = computeViscosityPhysics(state.tension)
        return {
          "data-mode": state.mode,
          "data-viscosity": physics.preset,
          "data-dragging": state.dragging ? "" : undefined,
          "data-playing": state.playing ? "" : undefined,
          "data-detached": state.mode === "split" ? "" : undefined,
          "data-expanded": state.mode === "expanded" ? "" : undefined,
          "data-stretching": state.mode === "stretching" ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
        }
      },
      bind: (el, { api, store }) => {
        const doc = el.ownerDocument
        const win = doc.defaultView ?? window

        api.syncGeometry()

        const unsub = store.subscribe(() => {
          api.syncGeometry()
        })

        const onKeyDown = (event: KeyboardEvent) => {
          if (event.key !== "Escape") return
          const st = store.get()
          if (st.dragging) return
          if (st.playing) {
            event.preventDefault()
            api.stopDemo({ event, reason: "escape-key" })
          } else if (st.mode === "expanded") {
            event.preventDefault()
            api.setMode("merged", { event, reason: "escape-key" })
          }
        }

        const onOutsidePointerDown = (event: PointerEvent) => {
          const st = store.get()
          if (st.mode !== "expanded" || st.playing) return
          const target = event.target
          if (!(target instanceof Node)) return
          if (el.contains(target)) return
          if (
            target instanceof Element &&
            target.closest("[data-gooey-keep-open]")
          ) {
            return
          }
          api.setMode("merged", { event, reason: "outside-press" })
        }

        win.addEventListener("keydown", onKeyDown)
        doc.addEventListener("pointerdown", onOutsidePointerDown)

        return () => {
          unsub()
          api.cleanup()
          win.removeEventListener("keydown", onKeyDown)
          doc.removeEventListener("pointerdown", onOutsidePointerDown)
          el.style.removeProperty("--sat-x")
          el.style.removeProperty("--sat-y")
          el.style.removeProperty("--sat-scale")
          el.style.removeProperty("--bridge-x")
          el.style.removeProperty("--bridge-y")
          el.style.removeProperty("--bridge-scale")
          el.style.removeProperty("--pill-pull-x")
          el.style.removeProperty("--stretch-ratio")
        }
      },
    }),

    primary: slot({
      state: (state) => ({
        mode: state.mode,
        expanded: state.mode === "expanded",
      }),
      attrs: (state) => ({
        "data-mode": state.mode,
        "data-expanded": state.mode === "expanded" ? "" : undefined,
      }),
    }),

    trigger: slot({
      role: "button",
      focus: "native",
      state: (state) => ({
        expanded: state.mode === "expanded",
        mode: state.mode,
      }),
      attrs: (state, part) => ({
        type: "button",
        "aria-expanded": String(state.mode === "expanded"),
        "aria-controls": `${part.id}-panel`,
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-mode": state.mode,
      }),
      press: ({ api }, event) => {
        api.toggleExpand(event)
      },
      on: {
        keydown: (event, { api, store, el }) => {
          const st = store.get()
          if (st.disabled || st.mode === "expanded") return
          const rtl = el ? isRTL(el) : false
          const forwardKey = rtl ? "ArrowLeft" : "ArrowRight"
          if (event.key === forwardKey) {
            event.preventDefault()
            api.focusSatellite()
          }
        },
      },
    }),

    satellite: slot({
      role: "button",
      focus: "native",
      state: (state) => ({
        mode: state.mode,
        detached: state.mode === "split",
        dragging: state.dragging,
        offsetX: state.offsetX,
      }),
      attrs: (state) => ({
        type: "button",
        "aria-pressed": String(state.mode === "split"),
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-mode": state.mode,
        "data-detached": state.mode === "split" ? "" : undefined,
        "data-dragging": state.dragging ? "" : undefined,
        "data-stretching": state.mode === "stretching" ? "" : undefined,
      }),
      press: ({ api, el }, event) => {
        if (el?.dataset.suppressClick === "1") return
        api.toggleSatellite(event)
      },
      on: {
        keydown: (event, { api, store, el }) => {
          const st = store.get()
          if (st.disabled) return
          const rtl = el ? isRTL(el) : false
          const step = event.shiftKey ? 28 : 14
          const dir = rtl ? -1 : 1

          if (event.key === "ArrowRight") {
            event.preventDefault()
            const delta = step * dir
            if (delta < 0 && st.offsetX <= 0) {
              api.focusTrigger()
              return
            }
            api.setOffset(st.offsetX + delta, 0, {
              event,
              reason: "keyboard-step",
            })
          } else if (event.key === "ArrowLeft") {
            event.preventDefault()
            const delta = -step * dir
            if (delta < 0 && st.offsetX <= 0) {
              api.focusTrigger()
              return
            }
            api.setOffset(st.offsetX + delta, 0, {
              event,
              reason: "keyboard-step",
            })
          } else if (event.key === "End") {
            event.preventDefault()
            api.setMode("split", { event, reason: "keyboard-step" })
          } else if (event.key === "Home") {
            event.preventDefault()
            api.setMode("merged", { event, reason: "keyboard-step" })
          }
        },
      },
      bind: (el, { api, store }) => {
        const doc = el.ownerDocument
        const win = doc.defaultView ?? window

        let activePointerId: number | null = null
        let startClientX = 0
        let startClientY = 0
        let originOffsetX = 0
        let originOffsetY = 0
        let originMode: GooeyMode = "merged"
        let dragMoved = false
        let lastX = 0
        let lastY = 0
        let suppressTimer: number | null = null

        const releaseCapture = (pointerId: number) => {
          try {
            if (
              typeof el.hasPointerCapture === "function" &&
              el.hasPointerCapture(pointerId)
            ) {
              el.releasePointerCapture(pointerId)
            }
          } catch {
            // Synthetic test events may lack an active pointer capture id.
          }
        }

        const suppressNextClick = () => {
          el.dataset.suppressClick = "1"
          if (suppressTimer !== null) win.clearTimeout(suppressTimer)
          suppressTimer = win.setTimeout(() => {
            delete el.dataset.suppressClick
            suppressTimer = null
          }, 0)
        }

        const detachListeners = () => {
          win.removeEventListener("pointermove", onPointerMove)
          win.removeEventListener("pointerup", onPointerUp)
          win.removeEventListener("pointercancel", onPointerCancel)
          win.removeEventListener("keydown", onDragKeyDown, true)
          el.removeEventListener("lostpointercapture", onLostCapture)
        }

        const resetPointer = () => {
          const pid = activePointerId
          activePointerId = null
          dragMoved = false
          detachListeners()
          if (pid !== null) releaseCapture(pid)
        }

        const onPointerMove = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const rtlSign = isRTL(el) ? -1 : 1
          const rawDx = (event.clientX - startClientX) * rtlSign
          const rawDy = event.clientY - startClientY

          if (!dragMoved) {
            if (Math.hypot(rawDx, rawDy) < TAP_TOLERANCE_PX) return
            dragMoved = true
            api.beginDrag()
          }

          const nextX = clamp(originOffsetX + rawDx, 0, MAX_SATELLITE_OFFSET)
          const nextY = clamp(
            originOffsetY + rawDy * 0.45,
            -MAX_SATELLITE_Y,
            MAX_SATELLITE_Y
          )
          lastX = nextX
          lastY = nextY
          api.setOffset(nextX, nextY, {
            event,
            reason: "drag-stretch",
            dragging: true,
          })
        }

        const onPointerUp = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const moved = dragMoved
          const finalX = lastX
          const finalY = lastY
          resetPointer()
          if (moved) {
            suppressNextClick()
            api.finishDrag(finalX, finalY, event)
          }
        }

        const onPointerCancel = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const moved = dragMoved
          resetPointer()
          if (moved) {
            suppressNextClick()
            api.cancelDrag(originMode, originOffsetX, event)
          }
        }

        const onLostCapture = () => {
          if (activePointerId === null) return
          const moved = dragMoved
          resetPointer()
          if (moved) {
            suppressNextClick()
            api.cancelDrag(originMode, originOffsetX)
          }
        }

        const onDragKeyDown = (event: KeyboardEvent) => {
          if (event.key !== "Escape" || activePointerId === null) return
          event.preventDefault()
          event.stopPropagation()
          const moved = dragMoved
          resetPointer()
          if (moved) {
            suppressNextClick()
            api.cancelDrag(originMode, originOffsetX, event)
          }
        }

        const onPointerDown = (event: PointerEvent) => {
          if (event.pointerType === "mouse" && event.button !== 0) return
          const st = store.get()
          if (st.disabled || st.mode === "expanded") return
          event.stopPropagation()

          if (activePointerId !== null) {
            resetPointer()
          }

          delete el.dataset.suppressClick
          activePointerId = event.pointerId
          startClientX = event.clientX
          startClientY = event.clientY
          originOffsetX = st.offsetX
          originOffsetY = st.offsetY
          originMode = st.mode
          lastX = st.offsetX
          lastY = st.offsetY
          dragMoved = false

          try {
            el.setPointerCapture(event.pointerId)
          } catch {
            // Synthetic test events may lack a registered pointer id.
          }

          win.addEventListener("pointermove", onPointerMove)
          win.addEventListener("pointerup", onPointerUp)
          win.addEventListener("pointercancel", onPointerCancel)
          win.addEventListener("keydown", onDragKeyDown, true)
          el.addEventListener("lostpointercapture", onLostCapture)
        }

        el.addEventListener("pointerdown", onPointerDown)

        return () => {
          if (suppressTimer !== null) win.clearTimeout(suppressTimer)
          resetPointer()
          el.removeEventListener("pointerdown", onPointerDown)
        }
      },
    }),

    panel: slot({
      role: "region",
      present: (state) => state.mode === "expanded",
      state: (state) => ({
        open: state.mode === "expanded",
      }),
      attrs: (state, part) => ({
        id: `${part.id}-panel`,
        "data-open": state.mode === "expanded" ? "" : undefined,
      }),
      bind: (el) => animateIn(el),
    }),
  }),
  agent: {
    actions: ["setMode", "setValue", "setOffset", "playDemo", "stopDemo"],
    closed: true,
    reveals: true,
    items: (api) => api.allItems(),
  },
})
