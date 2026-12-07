import {
  announce,
  bindHold,
  createChange,
  definePrimitive,
  dispatch,
  type ChangeDetails,
} from "@ui-sdk/core"

// "hold-complete" and "cool-down" are domain-specific reasons beyond ReasonVocabulary.
export type IgniteTriggerReason =
  | "hold-complete"
  | "cool-down"
  | "press"
  | "imperative"

export type IgniteTriggerOptions = {
  active?: boolean
  defaultActive?: boolean
  delay?: number
  disabled?: boolean
  onActiveChange?: (
    active: boolean,
    details: ChangeDetails<IgniteTriggerReason>
  ) => void
  onIgnite?: (count: number, details: ChangeDetails<IgniteTriggerReason>) => void
}

type IgniteTriggerState = {
  active: boolean
  ignitions: number
  holding: boolean
  held: boolean
  shortPressHint: boolean
  delay: number
  disabled: boolean
}

export const igniteTrigger = definePrimitive({
  name: "ignite-trigger",
  options: {
    active: "boolean",
    defaultActive: "boolean",
    delay: "number",
    disabled: "boolean",
    onActiveChange: "callback",
    onIgnite: "callback",
  },
  controlled: ["active"],
  state: (options: IgniteTriggerOptions): IgniteTriggerState => ({
    active: options.active ?? options.defaultActive ?? false,
    ignitions: 0,
    holding: false,
    held: false,
    shortPressHint: false,
    delay: options.delay ?? 900,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.active !== undefined ? { active: options.active } : {}),
    ...(options.delay !== undefined ? { delay: options.delay } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    const ignite = (options?: {
      event?: Event
      reason?: IgniteTriggerReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "imperative"
      const nextCount = state.ignitions + 1
      if (!state.active) {
        const activeChanged = change("active", true, {
          reason,
          event: options?.event,
        })
        if (!activeChanged) return false
      }
      const canceled = dispatch(context, "onIgnite", nextCount, {
        reason,
        event: options?.event,
      })
      if (canceled) return false

      store.set({ ignitions: nextCount, shortPressHint: false })
      announce("Plasma overdrive ignited")
      return true
    }

    const coolDown = (options?: {
      event?: Event
      reason?: IgniteTriggerReason
    }): boolean => {
      const state = store.get()
      if (!state.active) return false
      return change("active", false, {
        reason: options?.reason ?? "cool-down",
        event: options?.event,
      })
    }

    return {
      ignite,
      coolDown,
    }
  },
  slots: (slot) => ({
    root: slot<
      {},
      {
        active: boolean
        holding: boolean
        held: boolean
        ignitions: number
        shortPressHint: boolean
        disabled: boolean
      }
    >({
      role: "button",
      focus: "native",
      press: {
        none: "Activated by holding pointer, Space, or Enter via bindHold.",
      },
      state: (state) => ({
        active: state.active,
        holding: state.holding,
        held: state.held,
        ignitions: state.ignitions,
        shortPressHint: state.shortPressHint,
        disabled: state.disabled,
      }),
      attrs: (state) => ({
        type: "button",
        "aria-pressed": String(state.active),
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-active": state.active ? "" : undefined,
        "data-charging": state.holding ? "" : undefined,
        "data-ignited": state.held ? "" : undefined,
        "data-hint": state.shortPressHint ? "hold" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      bind: (el, part) => {
        let rafId = 0
        let pressStart = 0
        let currentDelay = part.store.get().delay
        let activePointerId: number | null = null

        const setProgress = (value: number) => {
          const clamped = Math.max(0, Math.min(1, value))
          el.style.setProperty("--hold-progress", clamped.toFixed(4))
        }

        const stopFrame = () => {
          if (rafId) {
            cancelAnimationFrame(rafId)
            rafId = 0
          }
        }

        const releaseCapture = () => {
          if (activePointerId === null) return
          const id = activePointerId
          activePointerId = null
          try {
            if (el.hasPointerCapture?.(id)) {
              el.releasePointerCapture(id)
            }
          } catch {
          }
        }

        const resetHoldState = () => {
          stopFrame()
          releaseCapture()
          setProgress(0)
          const state = part.store.get()
          if (state.holding || state.held) {
            part.store.set({ holding: false, held: false })
          }
        }

        const tick = () => {
          const duration = Math.max(1, part.store.get().delay)
          const elapsed = performance.now() - pressStart
          const progress = Math.min(1, elapsed / duration)
          setProgress(progress)
          if (progress < 1 && part.store.get().holding) {
            rafId = requestAnimationFrame(tick)
          } else {
            rafId = 0
          }
        }

        const attach = (delay: number) =>
          bindHold(el, {
            delay,
            tolerance: 18,
            disabled: () => part.store.get().disabled,
            onPress: ({ event, input }) => {
              if (input !== "keyboard" && "pointerId" in event) {
                activePointerId = (event as PointerEvent).pointerId
                try {
                  el.setPointerCapture(activePointerId)
                } catch {
                }
              }
              pressStart = performance.now()
              part.store.set({ holding: true, held: false, shortPressHint: false })
              setProgress(0)
              stopFrame()
              rafId = requestAnimationFrame(tick)
            },
            onHold: ({ event }) => {
              stopFrame()
              setProgress(1)
              part.store.set({ holding: false, held: true })
              part.api.ignite({ event, reason: "hold-complete" })
            },
            onEnd: ({ held, canceled }) => {
              stopFrame()
              releaseCapture()
              const shortPress = !held && !canceled
              part.store.set({
                holding: false,
                held: false,
                shortPressHint: shortPress,
              })
              setProgress(0)
              if (shortPress) {
                announce("Keep holding to charge the overdrive core")
              }
            },
          })

        setProgress(0)
        let unbind = attach(currentDelay)

        const onLostCapture = (event: Event) => {
          if (
            activePointerId !== null &&
            "pointerId" in event &&
            (event as PointerEvent).pointerId !== activePointerId
          ) {
            return
          }
          if (part.store.get().holding) {
            resetHoldState()
            unbind()
            unbind = attach(currentDelay)
          } else {
            activePointerId = null
          }
        }
        el.addEventListener("lostpointercapture", onLostCapture)

        const unsubscribe = part.store.subscribe(() => {
          const state = part.store.get()
          const nextDelay = state.delay
          const disabledMidHold =
            state.disabled && (state.holding || state.held)
          if (nextDelay !== currentDelay || disabledMidHold) {
            currentDelay = nextDelay
            resetHoldState()
            unbind()
            unbind = attach(currentDelay)
          }
        })

        return () => {
          el.removeEventListener("lostpointercapture", onLostCapture)
          unsubscribe()
          resetHoldState()
          unbind()
        }
      },
    }),
    ring: slot({
      attrs: () => ({
        "aria-hidden": "true",
      }),
    }),
  }),
  agent: {
    actions: ["ignite", "coolDown"],
  },
})
