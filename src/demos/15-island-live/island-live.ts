import {
  animateIn,
  animateOut,
  bindHold,
  createChange,
  createController,
  definePrimitive,
  isRTL,
  selects,
  sourceOf,
  type ChangeDetails,
  type HoldInput,
} from "@ui-sdk/core"
import {
  ISLAND_STATES,
  type FocusView,
  type IslandState,
  type IslandStateItem,
} from "./data"

// Custom reasons beyond ReasonVocabulary for physical island gestures and hold gates.
export type IslandChangeReason =
  | "imperative"
  | "trigger-press"
  | "escape-key"
  | "outside-press"
  | "pull-expand"
  | "pull-collapse"
  | "pill-dismiss"
  | "pill-focus"
  | "hold-confirm"
  | "reject-action"

export type IslandLiveController = {
  setValue: (
    next: string,
    options?: {
      event?: Event
      reason?: IslandChangeReason
      dismissingSecondary?: boolean
    }
  ) => boolean
  setFocusView: (
    view: string,
    options?: { event?: Event; reason?: IslandChangeReason }
  ) => boolean
  expand: (options?: {
    event?: Event
    reason?: IslandChangeReason
    view?: FocusView
  }) => boolean
  collapse: (options?: { event?: Event; reason?: IslandChangeReason }) => boolean
  dismissSecondary: (options?: {
    event?: Event
    reason?: IslandChangeReason
  }) => boolean
  focusSecondary: (options?: {
    event?: Event
    reason?: IslandChangeReason
  }) => boolean
}

export function createIslandLiveController() {
  return createController<IslandLiveController>()
}

export type IslandLiveOptions = {
  value?: IslandState
  defaultValue?: IslandState
  onValueChange?: (
    value: IslandState,
    details: ChangeDetails<IslandChangeReason>
  ) => void
  focusView?: FocusView
  defaultFocusView?: FocusView
  onFocusViewChange?: (
    focusView: FocusView,
    details: ChangeDetails<IslandChangeReason>
  ) => void
  states?: readonly IslandStateItem[]
  disabled?: boolean
  controller?: ReturnType<typeof createIslandLiveController>
}

type PullReady = "expand" | "collapse" | null

type IslandLiveState = {
  value: IslandState
  exiting: IslandState | null
  instantPanel: boolean
  secondaryExiting: boolean
  secondaryDismissing: boolean
  focusView: FocusView
  pulling: boolean
  pullReady: PullReady
  secondaryDragging: boolean
  secondaryDismissReady: boolean
  states: readonly IslandStateItem[]
  disabled: boolean
}

type PanelProps = {
  value: IslandState
}

const PULL_THRESHOLD = 36
const PILL_DISMISS_THRESHOLD = 60
const TAP_TOLERANCE = 6
const DRAG_DEADZONE = 5

const EXPANDED_STATES = new Set<IslandState>(["expanded", "danger", "receipt"])
const COLLAPSED_PULLABLE_STATES = new Set<IslandState>(["compact", "split"])

const INTERACTIVE_SELECTOR =
  'button, a, input, select, textarea, [role="button"], [role="switch"], [role="tab"], [data-slot="hold-confirm"], [data-no-drag]'

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))

const rubberBand = (distance: number, limit: number) => {
  const sign = distance < 0 ? -1 : 1
  const abs = Math.abs(distance)
  if (abs <= limit) return distance
  return sign * (limit + (abs - limit) * 0.28)
}

export const islandLive = definePrimitive({
  name: "island-live",
  options: {
    value: "string",
    defaultValue: "string",
    onValueChange: "callback",
    focusView: "string",
    defaultFocusView: "string",
    onFocusViewChange: "callback",
    states: "list",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["value", "focusView"],
  state: (options: IslandLiveOptions): IslandLiveState => ({
    value: options.value ?? options.defaultValue ?? "compact",
    exiting: null,
    instantPanel: false,
    secondaryExiting: false,
    secondaryDismissing: false,
    focusView: options.focusView ?? options.defaultFocusView ?? "diff",
    pulling: false,
    pullReady: null,
    secondaryDragging: false,
    secondaryDismissReady: false,
    states: options.states ?? ISLAND_STATES,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.focusView !== undefined ? { focusView: options.focusView } : {}),
    ...(options.states !== undefined ? { states: options.states } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    const allItems = (): { value: string; label: string }[] =>
      store.get().states.map((item) => ({
        value: item.value,
        label: item.label,
      }))

    const resolveState = (candidate: string): IslandState => {
      const list = store.get().states
      const exact = list.find((item) => item.value === candidate)
      if (exact) return exact.value
      const lower = candidate.trim().toLowerCase()
      const byLabel = list.find(
        (item) =>
          item.label.trim().toLowerCase() === lower ||
          item.shortLabel.trim().toLowerCase() === lower
      )
      if (byLabel) return byLabel.value
      throw new Error(
        `Unknown Dynamic Island state "${candidate}". States: ${list.map((i) => i.label).join(", ")}.`
      )
    }

    const setValue = (
      next: string,
      options?: {
        event?: Event
        reason?: IslandChangeReason
        dismissingSecondary?: boolean
      }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const resolved = resolveState(next)
      const prev = state.value
      if (prev === resolved) return true

      const accepted = change("value", resolved, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })

      if (accepted) {
        const leavingSplit = prev === "split" && resolved !== "split"
        const enteringSplit = resolved === "split"
        const isCompactSplitPair =
          (prev === "compact" && resolved === "split") ||
          (prev === "split" && resolved === "compact")
        const isAgentSource = (sourceOf() as string) === "agent"
        const skipPanelFade = isCompactSplitPair || isAgentSource
        const nextExiting = skipPanelFade
          ? null
          : state.exiting === resolved
            ? null
            : context.element("panel", prev)
              ? prev
              : state.exiting

        store.set({
          exiting: nextExiting,
          instantPanel: skipPanelFade,
          secondaryExiting: enteringSplit
            ? false
            : leavingSplit && Boolean(context.element("secondary"))
              ? true
              : state.secondaryExiting,
          secondaryDismissing: leavingSplit
            ? Boolean(options?.dismissingSecondary)
            : false,
        })
      }
      return accepted
    }

    const setFocusView = (
      view: string,
      options?: { event?: Event; reason?: IslandChangeReason }
    ): boolean => {
      if (view !== "diff" && view !== "ci") {
        throw new Error(`Unknown focus view "${view}". Views: diff, ci.`)
      }
      const state = store.get()
      if (state.disabled) return false
      if (state.focusView === view) return true
      return change("focusView", view, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const expand = (options?: {
      event?: Event
      reason?: IslandChangeReason
      view?: FocusView
    }): boolean => {
      if (options?.view) {
        setFocusView(options.view, {
          event: options.event,
          reason: options.reason ?? "imperative",
        })
      }
      return setValue("expanded", {
        event: options?.event,
        reason: options?.reason ?? "imperative",
      })
    }

    const collapse = (options?: {
      event?: Event
      reason?: IslandChangeReason
    }): boolean => {
      const state = store.get()
      if (state.value === "idle") return true
      const target: IslandState =
        state.value === "compact" ? "idle" : "compact"
      return setValue(target, {
        event: options?.event,
        reason: options?.reason ?? "imperative",
      })
    }

    const dismissSecondary = (options?: {
      event?: Event
      reason?: IslandChangeReason
    }): boolean => {
      if (store.get().value !== "split") return false
      return setValue("compact", {
        event: options?.event,
        reason: options?.reason ?? "pill-dismiss",
        dismissingSecondary: true,
      })
    }

    const focusSecondary = (options?: {
      event?: Event
      reason?: IslandChangeReason
    }): boolean => {
      setFocusView("ci", {
        event: options?.event,
        reason: options?.reason ?? "pill-focus",
      })
      return setValue("expanded", {
        event: options?.event,
        reason: options?.reason ?? "pill-focus",
      })
    }

    const finishExit = (key: IslandState) => {
      if (store.get().exiting === key) {
        store.set({ exiting: null })
      }
    }

    const finishSecondaryExit = () => {
      if (store.get().secondaryExiting) {
        store.set({ secondaryExiting: false, secondaryDismissing: false })
      }
    }

    const setPullVisual = (pulling: boolean, pullReady: PullReady) => {
      const current = store.get()
      if (current.pulling !== pulling || current.pullReady !== pullReady) {
        store.set({ pulling, pullReady })
      }
    }

    const setSecondaryVisual = (dragging: boolean, dismissReady: boolean) => {
      const current = store.get()
      if (
        current.secondaryDragging !== dragging ||
        current.secondaryDismissReady !== dismissReady
      ) {
        store.set({
          secondaryDragging: dragging,
          secondaryDismissReady: dismissReady,
        })
      }
    }

    const keydownRoot = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      const current = store.get().value
      if (current !== "idle" && current !== "compact") {
        event.preventDefault()
        setValue("compact", { event, reason: "escape-key" })
      }
    }

    return {
      allItems,
      setValue,
      setFocusView,
      expand,
      collapse,
      dismissSecondary,
      focusSecondary,
      finishExit,
      finishSecondaryExit,
      setPullVisual,
      setSecondaryVisual,
      keydownRoot,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "data-state": state.value,
        "data-expanded": EXPANDED_STATES.has(state.value) ? "" : undefined,
        "data-split": state.value === "split" ? "" : undefined,
        "data-focus-view": state.focusView,
        "data-pulling": state.pulling ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { api }) => {
          api.keydownRoot(event)
        },
      },
      bind: (el, { api, store }) => {
        const doc = el.ownerDocument
        const onDocPointerDown = (event: PointerEvent) => {
          const state = store.get()
          if (state.disabled || !EXPANDED_STATES.has(state.value)) return
          const target = event.target as HTMLElement | null
          if (!target) return
          if (el.contains(target)) return
          if (target.closest("[data-island-keep-open]")) return
          api.setValue("compact", { event, reason: "outside-press" })
        }
        const onDocKeyDown = (event: KeyboardEvent) => {
          if (event.key !== "Escape" || event.defaultPrevented) return
          const state = store.get()
          if (state.disabled) return
          if (state.value !== "idle" && state.value !== "compact") {
            event.preventDefault()
            api.setValue("compact", { event, reason: "escape-key" })
          }
        }
        doc.addEventListener("pointerdown", onDocPointerDown)
        doc.addEventListener("keydown", onDocKeyDown)
        return () => {
          doc.removeEventListener("pointerdown", onDocPointerDown)
          doc.removeEventListener("keydown", onDocKeyDown)
        }
      },
    }),

    primary: slot({
      attrs: (state) => ({
        "data-state": state.value,
        "data-pulling": state.pulling ? "" : undefined,
        "data-pull-ready": state.pullReady ?? undefined,
      }),
      bind: (el, { api, store }) => {
        const win = el.ownerDocument.defaultView ?? window
        let activePointerId: number | null = null
        let startX = 0
        let startY = 0
        let lastDx = 0
        let lastDy = 0
        let engaged = false
        let mode: "expand" | "collapse" | "wake" | null = null

        const clearDrag = () => {
          if (activePointerId !== null) {
            const pid = activePointerId
            activePointerId = null
            try {
              if (el.hasPointerCapture?.(pid)) {
                el.releasePointerCapture(pid)
              }
            } catch {
              // Ignore synthetic pointers without active capture.
            }
          }
          mode = null
          engaged = false
          lastDx = 0
          lastDy = 0
          el.style.removeProperty("--pull-y")
          el.style.removeProperty("--pull-progress")
          el.style.removeProperty("--pull-squeeze")
          api.setPullVisual(false, null)
          win.removeEventListener("pointermove", onPointerMove)
          win.removeEventListener("pointerup", onPointerUp)
          win.removeEventListener("pointercancel", onPointerCancel)
          win.removeEventListener("keydown", onKeyDown)
        }

        const onPointerMove = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const dx = event.clientX - startX
          const dy = event.clientY - startY
          lastDx = dx
          lastDy = dy

          if (!engaged && Math.abs(dy) < DRAG_DEADZONE) {
            return
          }
          engaged = true

          if (mode === "expand") {
            const clamped = rubberBand(clamp(dy, -14, 96), 44)
            const progress = clamp(dy / PULL_THRESHOLD, 0, 1)
            el.style.setProperty("--pull-y", `${clamped.toFixed(1)}px`)
            el.style.setProperty("--pull-progress", progress.toFixed(3))
            el.style.setProperty(
              "--pull-squeeze",
              (progress * 0.035).toFixed(4)
            )
            api.setPullVisual(true, dy > PULL_THRESHOLD ? "expand" : null)
          } else if (mode === "collapse") {
            const clamped = rubberBand(clamp(dy, -96, 16), 44)
            const progress = clamp(-dy / PULL_THRESHOLD, 0, 1)
            el.style.setProperty("--pull-y", `${clamped.toFixed(1)}px`)
            el.style.setProperty("--pull-progress", progress.toFixed(3))
            el.style.setProperty(
              "--pull-squeeze",
              (progress * 0.028).toFixed(4)
            )
            api.setPullVisual(true, dy < -PULL_THRESHOLD ? "collapse" : null)
          }
        }

        const onPointerUp = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const currentMode = mode
          const dx = lastDx
          const dy = lastDy
          clearDrag()

          if (currentMode === "expand") {
            if (dy > PULL_THRESHOLD) {
              api.expand({ event, reason: "pull-expand", view: "diff" })
            } else if (
              Math.abs(dy) < TAP_TOLERANCE &&
              Math.abs(dx) < TAP_TOLERANCE
            ) {
              api.expand({ event, reason: "trigger-press", view: "diff" })
            }
          } else if (currentMode === "collapse") {
            if (dy < -PULL_THRESHOLD) {
              api.setValue("compact", { event, reason: "pull-collapse" })
            }
          } else if (
            currentMode === "wake" &&
            Math.abs(dy) < TAP_TOLERANCE &&
            Math.abs(dx) < TAP_TOLERANCE
          ) {
            api.setValue("compact", { event, reason: "trigger-press" })
          }
        }

        const onPointerCancel = (event: PointerEvent) => {
          if (activePointerId !== null && event.pointerId === activePointerId) {
            clearDrag()
          }
        }

        const onLostCapture = () => {
          if (activePointerId !== null) {
            clearDrag()
          }
        }

        const onKeyDown = (event: KeyboardEvent) => {
          if (event.key === "Escape" && activePointerId !== null) {
            event.preventDefault()
            clearDrag()
          }
        }

        const onPointerDown = (event: PointerEvent) => {
          if (event.pointerType === "mouse" && event.button !== 0) return
          const state = store.get()
          if (state.disabled) return

          const target = event.target as HTMLElement | null
          const isDragHandle = Boolean(target?.closest("[data-drag-handle]"))
          if (!isDragHandle && target?.closest(INTERACTIVE_SELECTOR)) {
            return
          }

          if (COLLAPSED_PULLABLE_STATES.has(state.value)) {
            mode = "expand"
          } else if (EXPANDED_STATES.has(state.value)) {
            mode = "collapse"
          } else if (state.value === "idle") {
            mode = "wake"
          } else {
            return
          }

          activePointerId = event.pointerId
          startX = event.clientX
          startY = event.clientY
          lastDx = 0
          lastDy = 0

          try {
            el.setPointerCapture(event.pointerId)
          } catch {
            // Synthetic test events may lack a registered pointer id.
          }

          win.addEventListener("pointermove", onPointerMove)
          win.addEventListener("pointerup", onPointerUp)
          win.addEventListener("pointercancel", onPointerCancel)
          win.addEventListener("keydown", onKeyDown)
        }

        el.addEventListener("pointerdown", onPointerDown)
        el.addEventListener("lostpointercapture", onLostCapture)

        return () => {
          clearDrag()
          el.removeEventListener("pointerdown", onPointerDown)
          el.removeEventListener("lostpointercapture", onLostCapture)
        }
      },
    }),

    secondary: slot({
      role: "button",
      focus: "native",
      press: {
        none: "Pointer drag/tap and keyboard handlers manage focusSecondary and swipe-right dismissSecondary.",
      },
      present: (state) => state.value === "split" || state.secondaryExiting,
      attrs: (state) => {
        const open = state.value === "split"
        return {
          type: "button",
          "data-open": open ? "" : undefined,
          "data-closed": open ? undefined : "",
          "data-dragging": state.secondaryDragging ? "" : undefined,
          "data-dismiss-ready": state.secondaryDismissReady ? "" : undefined,
          "data-dismissing": state.secondaryDismissing ? "" : undefined,
          "data-agent-hidden": open ? undefined : "",
        }
      },
      on: {
        keydown: (event, { api, el, store }) => {
          if (store.get().disabled || store.get().value !== "split") return
          const dismissKey = el && isRTL(el) ? "ArrowLeft" : "ArrowRight"
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            api.focusSecondary({ event, reason: "pill-focus" })
          } else if (
            event.key === "Delete" ||
            event.key === "Backspace" ||
            event.key === dismissKey
          ) {
            event.preventDefault()
            api.dismissSecondary({ event, reason: "pill-dismiss" })
          }
        },
      },
      bind: (el, { api, store }) => {
        const win = el.ownerDocument.defaultView ?? window
        let stopAnim = animateIn(el)
        let exitingNow = false
        let activePointerId: number | null = null
        let startX = 0
        let startY = 0
        let lastDx = 0
        let lastDy = 0

        const releasePointerOnly = () => {
          if (activePointerId !== null) {
            const pid = activePointerId
            activePointerId = null
            try {
              if (el.hasPointerCapture?.(pid)) {
                el.releasePointerCapture(pid)
              }
            } catch {
              // Ignore synthetic pointers without active capture.
            }
          }
          lastDx = 0
          lastDy = 0
          api.setSecondaryVisual(false, false)
          win.removeEventListener("pointermove", onPointerMove)
          win.removeEventListener("pointerup", onPointerUp)
          win.removeEventListener("pointercancel", onPointerCancel)
          win.removeEventListener("keydown", onKeyDown)
        }

        const clearDragVars = () => {
          el.style.removeProperty("--pill-x")
          el.style.removeProperty("--pill-fade")
          el.style.removeProperty("--pill-dir")
        }

        const clearDrag = () => {
          releasePointerOnly()
          clearDragVars()
        }

        const onPointerMove = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const dx = event.clientX - startX
          const dy = event.clientY - startY
          lastDx = dx
          lastDy = dy

          const dir = isRTL(el) ? -1 : 1
          const outward = dx * dir
          const tracked =
            outward < 0 ? rubberBand(clamp(outward, -20, 0), 8) * dir : dx
          const fade = clamp(1 - Math.max(0, outward) / 135, 0.22, 1)
          el.style.setProperty("--pill-dir", String(dir))
          el.style.setProperty("--pill-x", `${tracked.toFixed(1)}px`)
          el.style.setProperty("--pill-fade", fade.toFixed(3))
          api.setSecondaryVisual(true, outward > PILL_DISMISS_THRESHOLD)
        }

        const onPointerUp = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const dx = lastDx
          const dy = lastDy
          const outward = dx * (isRTL(el) ? -1 : 1)

          if (outward > PILL_DISMISS_THRESHOLD) {
            releasePointerOnly()
            api.dismissSecondary({ event, reason: "pill-dismiss" })
          } else {
            clearDrag()
            if (Math.abs(dx) < TAP_TOLERANCE && Math.abs(dy) < TAP_TOLERANCE) {
              api.focusSecondary({ event, reason: "pill-focus" })
            }
          }
        }

        const onPointerCancel = (event: PointerEvent) => {
          if (activePointerId !== null && event.pointerId === activePointerId) {
            clearDrag()
          }
        }

        const onLostCapture = () => {
          if (activePointerId !== null) {
            clearDrag()
          }
        }

        const onKeyDown = (event: KeyboardEvent) => {
          if (event.key === "Escape" && activePointerId !== null) {
            event.preventDefault()
            clearDrag()
          }
        }

        const onPointerDown = (event: PointerEvent) => {
          if (event.pointerType === "mouse" && event.button !== 0) return
          if (store.get().disabled || store.get().value !== "split") return
          event.stopPropagation()

          activePointerId = event.pointerId
          startX = event.clientX
          startY = event.clientY
          lastDx = 0
          lastDy = 0

          try {
            el.setPointerCapture(event.pointerId)
          } catch {
            // Synthetic test events may lack a registered pointer id.
          }

          win.addEventListener("pointermove", onPointerMove)
          win.addEventListener("pointerup", onPointerUp)
          win.addEventListener("pointercancel", onPointerCancel)
          win.addEventListener("keydown", onKeyDown)
        }

        el.addEventListener("pointerdown", onPointerDown)
        el.addEventListener("lostpointercapture", onLostCapture)

        const unsub = store.subscribe(() => {
          const { value, secondaryExiting } = store.get()
          if (value !== "split" && secondaryExiting && !exitingNow) {
            exitingNow = true
            releasePointerOnly()
            stopAnim()
            stopAnim = animateOut(el, () => {
              clearDragVars()
              api.finishSecondaryExit()
            })
          } else if (value === "split") {
            el.inert = false
            el.removeAttribute("data-ending-style")
            if (exitingNow) {
              exitingNow = false
              clearDragVars()
              stopAnim()
              stopAnim = animateIn(el)
            }
          }
        })

        return () => {
          clearDrag()
          unsub()
          stopAnim()
          el.inert = false
          el.removeAttribute("data-ending-style")
          el.removeEventListener("pointerdown", onPointerDown)
          el.removeEventListener("lostpointercapture", onLostCapture)
        }
      },
    }),

    panel: slot<PanelProps, { open: boolean; exiting: boolean }>({
      props: {
        value: "string",
      },
      present: (state, { key }) => state.value === key || state.exiting === key,
      selects: selects({
        value: ({ key }) => [key as IslandState],
        exiting: ({ key }) => [key as IslandState, null],
      }),
      state: (state, { key }) => ({
        open: state.value === key,
        exiting: state.value !== key && state.exiting === key,
      }),
      attrs: (state, part) => {
        const open = state.value === part.key
        return {
          "data-state": part.key,
          "data-open": open ? "" : undefined,
          "data-closed": open ? undefined : "",
          "data-agent-hidden": open ? undefined : "",
        }
      },
      bind: (el, { api, key, store }) => {
        let stopAnim = store.get().instantPanel
          ? () => {}
          : animateIn(el)
        let exitingNow = false
        const unsub = store.subscribe(() => {
          const { value, exiting, instantPanel } = store.get()
          if (value !== key && exiting === key && !exitingNow) {
            exitingNow = true
            stopAnim()
            stopAnim = animateOut(el, () => api.finishExit(key as IslandState))
          } else if (value === key) {
            el.inert = false
            el.removeAttribute("data-ending-style")
            if (exitingNow) {
              exitingNow = false
              stopAnim()
              stopAnim = instantPanel ? () => {} : animateIn(el)
            }
          }
        })
        return () => {
          unsub()
          stopAnim()
          el.inert = false
          el.removeAttribute("data-ending-style")
        }
      },
    }),
  }),
  agent: {
    actions: [
      "setValue",
      "expand",
      "collapse",
      "dismissSecondary",
      "focusSecondary",
      "setFocusView",
    ],
    closed: true,
    reveals: true,
    items: (api) => api.allItems(),
  },
})

export type HoldConfirmSource = HoldInput | "agent" | "programmatic"

export type HoldConfirmOptions = {
  delay?: number
  disabled?: boolean
  demoHolding?: boolean
  onConfirm?: (details: { source: HoldConfirmSource }) => void
  onShortPress?: () => void
}

type HoldConfirmState = {
  delay: number
  disabled: boolean
  demoHolding: boolean
  holding: boolean
  confirmed: boolean
  shortPresses: number
}

export const holdConfirm = definePrimitive({
  name: "hold-confirm",
  options: {
    delay: "number",
    disabled: "boolean",
    demoHolding: "boolean",
    onConfirm: "callback",
    onShortPress: "callback",
  },
  state: (options: HoldConfirmOptions): HoldConfirmState => ({
    delay: options.delay ?? 800,
    disabled: options.disabled ?? false,
    demoHolding: options.demoHolding ?? false,
    holding: false,
    confirmed: false,
    shortPresses: 0,
  }),
  sync: (options) => ({
    ...(options.delay !== undefined ? { delay: options.delay } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
    ...(options.demoHolding !== undefined
      ? { demoHolding: options.demoHolding }
      : {}),
  }),
  api: (context) => {
    const store = context.store

    const confirm = (source: HoldConfirmSource = "agent"): boolean => {
      if (store.get().disabled) return false
      store.set({ holding: false, confirmed: true })
      context.options().onConfirm?.({ source })
      return true
    }

    const setHolding = (holding: boolean) => {
      if (store.get().holding !== holding) {
        store.set({ holding })
      }
    }

    const noteShortPress = () => {
      store.set({
        holding: false,
        shortPresses: store.get().shortPresses + 1,
      })
      context.options().onShortPress?.()
    }

    const reset = () => {
      store.set({ holding: false, confirmed: false, shortPresses: 0 })
    }

    return {
      confirm,
      setHolding,
      noteShortPress,
      reset,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "button",
      focus: "native",
      press: {
        none: "bindHold manages pointer and keyboard press-and-hold; agents call confirm behind data-agent-confirm.",
      },
      attrs: (state) => ({
        type: "button",
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
        "data-holding-active":
          state.holding || state.demoHolding ? "" : undefined,
        "data-confirmed": state.confirmed ? "" : undefined,
        "data-short-press":
          state.shortPresses > 0 && !state.holding ? "" : undefined,
      }),
      bind: (el, { api, store }) => {
        const win = el.ownerDocument.defaultView ?? window
        let rafId: number | null = null
        let holdStart = 0
        let capturedPointerId: number | null = null

        const stopFrame = () => {
          if (rafId !== null) {
            win.cancelAnimationFrame(rafId)
            rafId = null
          }
        }

        const releaseCapture = () => {
          if (capturedPointerId !== null) {
            const pid = capturedPointerId
            capturedPointerId = null
            try {
              if (el.hasPointerCapture?.(pid)) {
                el.releasePointerCapture(pid)
              }
            } catch {
              // Ignore synthetic pointers without active capture.
            }
          }
        }

        const setProgress = (value: number) => {
          el.style.setProperty("--hold-progress", clamp(value, 0, 1).toFixed(4))
        }

        const tick = () => {
          const delay = Math.max(1, store.get().delay)
          const progress = clamp((performance.now() - holdStart) / delay, 0, 1)
          setProgress(progress)
          if (progress < 1) {
            rafId = win.requestAnimationFrame(tick)
          } else {
            rafId = null
          }
        }

        const onPointerDown = (event: PointerEvent) => {
          if (store.get().disabled) return
          capturedPointerId = event.pointerId
          try {
            el.setPointerCapture(event.pointerId)
          } catch {
            // Synthetic test events may lack a registered pointer id.
          }
        }

        const onLostCapture = () => {
          capturedPointerId = null
          if (store.get().holding) {
            stopFrame()
            setProgress(0)
            api.setHolding(false)
          }
        }

        setProgress(0)
        el.addEventListener("pointerdown", onPointerDown)
        el.addEventListener("lostpointercapture", onLostCapture)

        const unbind = bindHold(el, {
          delay: store.get().delay,
          keys: [" ", "Enter"],
          disabled: () => store.get().disabled,
          onPress: () => {
            holdStart = performance.now()
            setProgress(0)
            api.setHolding(true)
            stopFrame()
            rafId = win.requestAnimationFrame(tick)
          },
          onHold: ({ input }) => {
            stopFrame()
            releaseCapture()
            setProgress(1)
            api.confirm(input)
          },
          onEnd: ({ held, canceled }) => {
            stopFrame()
            releaseCapture()
            if (!held) {
              setProgress(0)
              api.setHolding(false)
              if (!canceled) {
                api.noteShortPress()
              }
            }
          },
        })

        return () => {
          stopFrame()
          releaseCapture()
          el.removeEventListener("pointerdown", onPointerDown)
          el.removeEventListener("lostpointercapture", onLostCapture)
          unbind()
          el.style.removeProperty("--hold-progress")
        }
      },
    }),
  }),
  agent: {
    actions: ["confirm"],
  },
})