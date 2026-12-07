import {
  animateIn,
  announce,
  createChange,
  createController,
  definePrimitive,
  isRTL,
  sourceOf,
  type ChangeDetails,
  type ChangeSource,
} from "@ui-sdk/core"
import {
  DEFAULT_OPTICS,
  getDialParamSpec,
  maxOffsetPx,
  offsetPxForValue,
  resolveDialParamId,
  rubberBand,
  snapParamValue,
  type DialParamId,
  type OpticsValues,
} from "./data"

export type DialChangeReason =
  | "imperative"
  | "trigger-press"
  | "escape-key"
  | "param-select"
  | "drag"
  | "wheel"
  | "keyboard"
  | "reset"
  | "demo"

export type DialIslandController = {
  setExpanded: (
    next: boolean,
    options?: { event?: Event; reason?: DialChangeReason }
  ) => boolean
  toggle: (options?: { event?: Event; reason?: DialChangeReason }) => boolean
  setParam: (
    param: string,
    options?: { event?: Event; reason?: DialChangeReason }
  ) => boolean
  setValue: (
    value: number,
    options?: { event?: Event; reason?: DialChangeReason }
  ) => boolean
  resetOptics: (options?: {
    event?: Event
    reason?: DialChangeReason
  }) => boolean
  playDemo: () => boolean
  stopDemo: () => boolean
}

export function createDialIslandController() {
  return createController<DialIslandController>()
}

export type DialIslandOptions = {
  expanded?: boolean
  defaultExpanded?: boolean
  onExpandedChange?: (
    expanded: boolean,
    details: ChangeDetails<DialChangeReason>
  ) => void
  param?: DialParamId
  defaultParam?: DialParamId
  onParamChange?: (
    param: DialParamId,
    details: ChangeDetails<DialChangeReason>
  ) => void
  value?: number
  defaultValue?: number
  onValueChange?: (
    value: number,
    details: ChangeDetails<DialChangeReason>
  ) => void
  values?: OpticsValues
  defaultValues?: OpticsValues
  onValuesChange?: (
    values: OpticsValues,
    details: ChangeDetails<DialChangeReason>
  ) => void
  playingDemo?: boolean
  onDemoPlay?: (details: { source: string }) => void
  onDemoStop?: (details: { source: string }) => void
  onResetOptics?: (
    values: OpticsValues,
    details: { reason: DialChangeReason; source: ChangeSource; event?: Event }
  ) => void
  disabled?: boolean
  controller?: ReturnType<typeof createDialIslandController>
}

type OverscrollEdge = "min" | "max" | null

type DialIslandState = {
  expanded: boolean
  open: boolean
  param: DialParamId
  values: OpticsValues
  value: number
  min: number
  max: number
  step: number
  scrubbing: boolean
  overscrollEdge: OverscrollEdge
  playingDemo: boolean
  disabled: boolean
}

const ELASTIC_LIMIT_PX = 24
const WHEEL_STEP_THRESHOLD = 26

export const dialIsland = definePrimitive({
  name: "dial-island",
  options: {
    expanded: "boolean",
    defaultExpanded: "boolean",
    onExpandedChange: "callback",
    param: "string",
    defaultParam: "string",
    onParamChange: "callback",
    value: "number",
    defaultValue: "number",
    onValueChange: "callback",
    values: "value",
    defaultValues: "value",
    onValuesChange: "callback",
    playingDemo: "boolean",
    onDemoPlay: "callback",
    onDemoStop: "callback",
    onResetOptics: "callback",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["expanded", "param", "value"],
  state: (options: DialIslandOptions): DialIslandState => {
    const param = options.param ?? options.defaultParam ?? "exposure"
    const spec = getDialParamSpec(param)
    const baseValues: OpticsValues = {
      ...DEFAULT_OPTICS,
      ...(options.defaultValues ?? {}),
      ...(options.values ?? {}),
    }
    const rawInitial = options.value ?? options.defaultValue ?? baseValues[param]
    const activeValue = snapParamValue(spec, rawInitial)
    baseValues[param] = activeValue
    const expanded = options.expanded ?? options.defaultExpanded ?? false
    return {
      expanded,
      open: expanded,
      param,
      values: baseValues,
      value: activeValue,
      min: spec.min,
      max: spec.max,
      step: spec.step,
      scrubbing: false,
      overscrollEdge: null,
      playingDemo: options.playingDemo ?? false,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => {
    const patch: Partial<DialIslandState> = {}
    if (options.expanded !== undefined) {
      patch.expanded = options.expanded
      patch.open = options.expanded
    }
    if (options.param !== undefined) {
      const spec = getDialParamSpec(options.param)
      patch.param = options.param
      patch.min = spec.min
      patch.max = spec.max
      patch.step = spec.step
    }
    if (options.values !== undefined) {
      patch.values = { ...options.values }
    }
    if (options.value !== undefined) {
      const spec =
        options.param !== undefined ? getDialParamSpec(options.param) : null
      patch.value = spec ? snapParamValue(spec, options.value) : options.value
    } else if (options.param !== undefined && options.values !== undefined) {
      const spec = getDialParamSpec(options.param)
      patch.value = snapParamValue(spec, options.values[options.param])
    }
    if (options.playingDemo !== undefined) {
      patch.playingDemo = options.playingDemo
    }
    if (options.disabled !== undefined) {
      patch.disabled = options.disabled
    }
    return patch
  },
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    const focusTriggerSoon = () => {
      const win = context.element("root")?.ownerDocument.defaultView
      const tryFocus = () => {
        context.element("trigger")?.focus()
      }
      if (win && typeof win.requestAnimationFrame === "function") {
        win.requestAnimationFrame(tryFocus)
      } else {
        queueMicrotask(tryFocus)
      }
    }

    const setExpanded = (
      next: boolean,
      options?: { event?: Event; reason?: DialChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (typeof next !== "boolean") {
        throw new Error("setExpanded expects a boolean.")
      }
      if (state.expanded === next) return true
      const accepted = change("expanded", next, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        store.set({ open: next })
        if (!next && options?.reason === "escape-key") {
          focusTriggerSoon()
        }
        announce(next ? "Jog-Wheel dial expanded" : "Jog-Wheel dial collapsed")
      }
      return accepted
    }

    const toggle = (options?: {
      event?: Event
      reason?: DialChangeReason
    }): boolean => setExpanded(!store.get().expanded, options)

    const setParam = (
      candidate: string,
      options?: { event?: Event; reason?: DialChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (typeof candidate !== "string") {
        throw new Error(
          'Parameter must be one of: "exposure", "aperture", "warmth".'
        )
      }
      const resolved = resolveDialParamId(candidate)
      if (!resolved) {
        throw new Error(
          `Unknown optical parameter "${candidate}". Valid parameters: exposure, aperture, warmth.`
        )
      }
      const spec = getDialParamSpec(resolved)
      const nextVal = snapParamValue(spec, state.values[resolved])
      if (state.param === resolved) {
        store.set({
          min: spec.min,
          max: spec.max,
          step: spec.step,
          value: nextVal,
        })
        return true
      }
      const accepted = change("param", resolved, {
        reason: options?.reason ?? "param-select",
        event: options?.event,
      })
      if (accepted) {
        store.set({
          min: spec.min,
          max: spec.max,
          step: spec.step,
          value: nextVal,
        })
        announce(`${spec.label} selected: ${spec.formatCompact(nextVal)}`)
      }
      return accepted
    }

    const setValue = (
      raw: number,
      options?: { event?: Event; reason?: DialChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const parsed = typeof raw === "number" ? raw : Number(raw)
      if (!Number.isFinite(parsed)) {
        throw new Error("setValue expects a finite number.")
      }
      const spec = getDialParamSpec(state.param)
      const snapped = snapParamValue(spec, parsed)
      if (state.value === snapped && state.values[state.param] === snapped) {
        return true
      }
      const reason = options?.reason ?? "imperative"
      const accepted = change("value", snapped, {
        reason,
        event: options?.event,
      })
      if (accepted) {
        const nextValues: OpticsValues = {
          ...store.get().values,
          [state.param]: snapped,
        }
        change("values", nextValues, {
          reason,
          event: options?.event,
        })
        store.set({ values: nextValues, value: snapped })
      }
      return accepted
    }

    const stepBy = (
      steps: number,
      options?: { event?: Event; reason?: DialChangeReason }
    ): boolean => {
      const state = store.get()
      const spec = getDialParamSpec(state.param)
      return setValue(state.value + steps * spec.step, options)
    }

    const resetOptics = (options?: {
      event?: Event
      reason?: DialChangeReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "reset"
      const nextValues: OpticsValues = { ...DEFAULT_OPTICS }
      const nextActive = nextValues[state.param]
      const accepted = change("value", nextActive, {
        reason,
        event: options?.event,
      })
      if (accepted) {
        change("values", nextValues, {
          reason,
          event: options?.event,
        })
        store.set({ values: nextValues, value: nextActive })
        context.options().onResetOptics?.(nextValues, {
          reason,
          source: sourceOf(),
          event: options?.event,
        })
        announce("Optics reset to EV +0.8, f/2.8, 5200K")
      }
      return accepted
    }

    const playDemo = (): boolean => {
      if (store.get().disabled) return false
      const currentSource = sourceOf()
      store.set({ playingDemo: true })
      context.options().onDemoPlay?.({ source: currentSource })
      return true
    }

    const stopDemo = (): boolean => {
      const currentSource = sourceOf()
      store.set({ playingDemo: false })
      context.options().onDemoStop?.({ source: currentSource })
      return true
    }

    const setScrubVisual = (
      scrubbing: boolean,
      overscrollEdge: OverscrollEdge
    ) => {
      const state = store.get()
      if (
        state.scrubbing !== scrubbing ||
        state.overscrollEdge !== overscrollEdge
      ) {
        store.set({ scrubbing, overscrollEdge })
      }
    }

    const keydownRuler = (event: KeyboardEvent, el: HTMLElement) => {
      const state = store.get()
      if (state.disabled) return
      const spec = getDialParamSpec(state.param)
      const rtl = isRTL(el)
      const largeSteps = Math.max(1, Math.round(spec.largeStep / spec.step))

      if (event.key === "ArrowRight") {
        event.preventDefault()
        if (state.playingDemo) stopDemo()
        stepBy(rtl ? -1 : 1, { event, reason: "keyboard" })
      } else if (event.key === "ArrowLeft") {
        event.preventDefault()
        if (state.playingDemo) stopDemo()
        stepBy(rtl ? 1 : -1, { event, reason: "keyboard" })
      } else if (event.key === "ArrowUp") {
        event.preventDefault()
        if (state.playingDemo) stopDemo()
        stepBy(1, { event, reason: "keyboard" })
      } else if (event.key === "ArrowDown") {
        event.preventDefault()
        if (state.playingDemo) stopDemo()
        stepBy(-1, { event, reason: "keyboard" })
      } else if (event.key === "PageUp") {
        event.preventDefault()
        if (state.playingDemo) stopDemo()
        stepBy(largeSteps, { event, reason: "keyboard" })
      } else if (event.key === "PageDown") {
        event.preventDefault()
        if (state.playingDemo) stopDemo()
        stepBy(-largeSteps, { event, reason: "keyboard" })
      } else if (event.key === "Home") {
        event.preventDefault()
        if (state.playingDemo) stopDemo()
        setValue(spec.min, { event, reason: "keyboard" })
      } else if (event.key === "End") {
        event.preventDefault()
        if (state.playingDemo) stopDemo()
        setValue(spec.max, { event, reason: "keyboard" })
      } else if (event.key === "Escape" && state.expanded) {
        event.preventDefault()
        setExpanded(false, { event, reason: "escape-key" })
      }
    }

    const keydownRoot = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      const state = store.get()
      if (state.disabled || state.scrubbing || !state.expanded) return
      event.preventDefault()
      setExpanded(false, { event, reason: "escape-key" })
    }

    return {
      setExpanded,
      toggle,
      setParam,
      setValue,
      stepBy,
      resetOptics,
      playDemo,
      stopDemo,
      setScrubVisual,
      keydownRuler,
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
        "data-param": state.param,
        "data-scrubbing": state.scrubbing ? "" : undefined,
        "data-overscroll": state.overscrollEdge ?? undefined,
        "data-playing-demo": state.playingDemo ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { api }) => {
          api.keydownRoot(event)
        },
      },
    }),

    island: slot({
      attrs: (state) => ({
        "data-expanded": state.expanded ? "" : undefined,
        "data-param": state.param,
        "data-scrubbing": state.scrubbing ? "" : undefined,
        "data-overscroll": state.overscrollEdge ?? undefined,
        "data-playing-demo": state.playingDemo ? "" : undefined,
      }),
    }),

    trigger: slot({
      role: "button",
      focus: "native",
      present: (state) => !state.expanded,
      attrs: (state, part) => ({
        type: "button",
        "aria-expanded": String(state.expanded),
        "aria-controls": `${part.id}-panel`,
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-param": state.param,
      }),
      press: ({ api }, event) => {
        api.setExpanded(true, { event, reason: "trigger-press" })
      },
    }),

    panel: slot({
      role: "region",
      present: (state) => state.expanded,
      attrs: (state, part) => ({
        id: `${part.id}-panel`,
        "data-open": state.expanded ? "" : undefined,
        "data-param": state.param,
      }),
      bind: (el) => animateIn(el),
    }),

    ruler: slot({
      role: "slider",
      focus: "tab-stop",
      keys: [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "PageUp",
        "PageDown",
        "Home",
        "End",
        "Escape",
      ],
      attrs: (state) => {
        const spec = getDialParamSpec(state.param)
        return {
          tabindex: state.disabled ? undefined : "0",
          "aria-orientation": "horizontal",
          "aria-valuemin": String(spec.min),
          "aria-valuemax": String(spec.max),
          "aria-valuenow": String(state.value),
          "aria-valuetext": spec.formatAriaText(state.value),
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-param": state.param,
          "data-scrubbing": state.scrubbing ? "" : undefined,
          "data-overscroll": state.overscrollEdge ?? undefined,
        }
      },
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.keydownRuler(event, el)
        },
      },
      bind: (el, { api, store }) => {
        const doc = el.ownerDocument
        const win = doc.defaultView
        let activePointerId: number | null = null
        let startClientX = 0
        let startOffsetPx = 0
        let startValue = 0
        let wheelRemainder = 0
        let wheelBounceTimer: ReturnType<typeof setTimeout> | null = null

        const writeOffset = (offsetPx: number, overscrollPx = 0) => {
          el.style.setProperty("--ruler-offset", `${offsetPx.toFixed(2)}px`)
          el.style.setProperty(
            "--ruler-overscroll",
            `${overscrollPx.toFixed(2)}px`
          )
        }

        const syncFromStore = () => {
          if (activePointerId !== null) return
          const state = store.get()
          const spec = getDialParamSpec(state.param)
          writeOffset(offsetPxForValue(spec, state.value), 0)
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
            // Pointer capture can throw in jsdom or if already released.
          }
        }

        const detachDragListeners = () => {
          doc.removeEventListener("pointermove", onPointerMove, true)
          doc.removeEventListener("pointerup", onPointerUp, true)
          doc.removeEventListener("pointercancel", onPointerCancel, true)
          doc.removeEventListener("keydown", onDragEscape, true)
          el.removeEventListener("lostpointercapture", onLostCapture)
        }

        const endDrag = (restoreStart: boolean) => {
          const pid = activePointerId
          activePointerId = null
          detachDragListeners()
          if (pid !== null) releaseCapture(pid)
          if (restoreStart) {
            api.setValue(startValue, { reason: "escape-key" })
          }
          api.setScrubVisual(false, null)
          syncFromStore()
        }

        const applyDragDelta = (clientX: number, event: PointerEvent) => {
          const state = store.get()
          const spec = getDialParamSpec(state.param)
          const dir = isRTL(el) ? -1 : 1
          const dx = (clientX - startClientX) * dir
          const maxOff = maxOffsetPx(spec)
          const rawOffset = startOffsetPx + dx

          let clampedOffset = rawOffset
          let overscrollPx = 0
          let edge: OverscrollEdge = null

          if (rawOffset > 0) {
            clampedOffset = 0
            overscrollPx = rubberBand(rawOffset, ELASTIC_LIMIT_PX)
            edge = rawOffset > 2 ? "min" : null
          } else if (rawOffset < -maxOff) {
            clampedOffset = -maxOff
            overscrollPx = rubberBand(rawOffset + maxOff, ELASTIC_LIMIT_PX)
            edge = rawOffset + maxOff < -2 ? "max" : null
          }

          writeOffset(clampedOffset, overscrollPx)
          api.setScrubVisual(true, edge)

          const rawSteps = -clampedOffset / spec.pxPerStep
          const nextValue = snapParamValue(
            spec,
            spec.min + rawSteps * spec.step
          )
          if (nextValue !== state.value) {
            api.setValue(nextValue, { event, reason: "drag" })
          }
        }

        const onPointerMove = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          applyDragDelta(event.clientX, event)
        }

        const onPointerUp = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          applyDragDelta(event.clientX, event)
          endDrag(false)
        }

        const onPointerCancel = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          endDrag(false)
        }

        const onLostCapture = () => {
          if (activePointerId !== null) {
            endDrag(false)
          }
        }

        const onDragEscape = (event: KeyboardEvent) => {
          if (event.key !== "Escape" || activePointerId === null) return
          event.preventDefault()
          event.stopPropagation()
          endDrag(true)
        }

        const onPointerDown = (event: PointerEvent) => {
          if (event.pointerType === "mouse" && event.button !== 0) return
          const state = store.get()
          if (state.disabled) return
          if (state.playingDemo) {
            api.stopDemo()
          }
          if (activePointerId !== null) {
            endDrag(false)
          }
          const spec = getDialParamSpec(state.param)
          activePointerId = event.pointerId
          startClientX = event.clientX
          startValue = state.value
          startOffsetPx = offsetPxForValue(spec, state.value)

          el.focus({ preventScroll: true })
          try {
            el.setPointerCapture(event.pointerId)
          } catch {
            // Synthetic events in tests may not register a pointer id.
          }

          api.setScrubVisual(true, null)
          doc.addEventListener("pointermove", onPointerMove, true)
          doc.addEventListener("pointerup", onPointerUp, true)
          doc.addEventListener("pointercancel", onPointerCancel, true)
          doc.addEventListener("keydown", onDragEscape, true)
          el.addEventListener("lostpointercapture", onLostCapture)
        }

        const onWheel = (event: WheelEvent) => {
          const state = store.get()
          if (state.disabled) return
          event.preventDefault()
          if (state.playingDemo) {
            api.stopDemo()
          }
          const dominant =
            Math.abs(event.deltaX) > Math.abs(event.deltaY)
              ? event.deltaX
              : event.deltaY
          wheelRemainder += dominant
          const steps =
            wheelRemainder > 0
              ? Math.floor(wheelRemainder / WHEEL_STEP_THRESHOLD)
              : Math.ceil(wheelRemainder / WHEEL_STEP_THRESHOLD)

          if (steps !== 0) {
            wheelRemainder -= steps * WHEEL_STEP_THRESHOLD
            const spec = getDialParamSpec(state.param)
            const target = state.value + steps * spec.step
            if (target < spec.min || target > spec.max) {
              const bounce = target < spec.min ? 10 : -10
              writeOffset(offsetPxForValue(spec, state.value), bounce)
              api.setScrubVisual(false, target < spec.min ? "min" : "max")
              if (wheelBounceTimer !== null) clearTimeout(wheelBounceTimer)
              wheelBounceTimer = setTimeout(() => {
                wheelBounceTimer = null
                api.setScrubVisual(false, null)
                syncFromStore()
              }, 160)
            }
            api.stepBy(steps, { event, reason: "wheel" })
          }
        }

        syncFromStore()
        const unsub = store.subscribe(syncFromStore)
        el.addEventListener("pointerdown", onPointerDown)
        el.addEventListener("wheel", onWheel, { passive: false })

        return () => {
          unsub()
          if (wheelBounceTimer !== null) clearTimeout(wheelBounceTimer)
          if (activePointerId !== null) endDrag(false)
          el.removeEventListener("pointerdown", onPointerDown)
          el.removeEventListener("wheel", onWheel)
          if (win) {
            el.style.removeProperty("--ruler-offset")
            el.style.removeProperty("--ruler-overscroll")
          }
        }
      },
    }),
  }),
  agent: {
    actions: [
      "setExpanded",
      "setParam",
      "setValue",
      "resetOptics",
      "playDemo",
      "stopDemo",
    ],
    reveals: true,
  },
})
