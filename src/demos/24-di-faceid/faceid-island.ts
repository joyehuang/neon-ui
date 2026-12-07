import {
  animateIn,
  animateOut,
  announce,
  createChange,
  createController,
  definePrimitive,
  selects,
  sourceOf,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  DEFAULT_SCAN_DURATION_MS,
  DEMO_CHOREOGRAPHY,
  DEMO_FINISH_MS,
  FACEID_STATES,
  type FaceIdState,
} from "./data"

export type FaceIdChangeReason =
  | "imperative"
  | "trigger-press"
  | "escape-key"
  | "scan-start"
  | "scan-complete"
  | "auth-fail"
  | "auth-verify"
  | "passkey-sign"
  | "demo-start"
  | "demo-step"
  | "demo-stop"
  | "reset"

export type FaceIdActionOptions = {
  event?: Event
  reason?: FaceIdChangeReason
}

export type FaceIdController = {
  startScan: (options?: FaceIdActionOptions) => boolean
  simulateFail: (options?: FaceIdActionOptions) => boolean
  verify: (options?: FaceIdActionOptions) => boolean
  reset: (options?: FaceIdActionOptions) => boolean
  openApprovedSheet: (options?: FaceIdActionOptions) => boolean
  playDemo: (options?: FaceIdActionOptions) => boolean
  stopDemo: (options?: FaceIdActionOptions) => boolean
  getState: () => FaceIdState
  isDemoPlaying: () => boolean
}

export function createFaceIdController() {
  return createController<FaceIdController>()
}

export type FaceIdIslandOptions = {
  value?: FaceIdState
  defaultValue?: FaceIdState
  onValueChange?: (
    value: FaceIdState,
    details: ChangeDetails<FaceIdChangeReason>
  ) => void
  demoPlaying?: boolean
  defaultDemoPlaying?: boolean
  onDemoPlayingChange?: (
    playing: boolean,
    details: ChangeDetails<FaceIdChangeReason>
  ) => void
  onDemoStepChange?: (stepIndex: number) => void
  scanDurationMs?: number
  disabled?: boolean
  controller?: ReturnType<typeof createFaceIdController>
}

export type ShakeCycle = "a" | "b"

export type FaceIdIslandState = {
  value: FaceIdState
  exiting: FaceIdState | null
  instantPanel: boolean
  demoPlaying: boolean
  demoStepIndex: number
  shakeCycle: ShakeCycle
  scanCount: number
  scanDurationMs: number
  disabled: boolean
}

type PanelProps = {
  value: FaceIdState
}

const VALID_STATES = new Set<FaceIdState>([
  "idle",
  "scanning",
  "verified",
  "failed",
  "approved-sheet",
])

export const faceidIsland = definePrimitive({
  name: "faceid-island",
  options: {
    value: "string",
    defaultValue: "string",
    onValueChange: "callback",
    demoPlaying: "boolean",
    defaultDemoPlaying: "boolean",
    onDemoPlayingChange: "callback",
    onDemoStepChange: "callback",
    scanDurationMs: "number",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["value", "demoPlaying"],
  state: (options: FaceIdIslandOptions): FaceIdIslandState => ({
    value: options.value ?? options.defaultValue ?? "idle",
    exiting: null,
    instantPanel: false,
    demoPlaying: options.demoPlaying ?? options.defaultDemoPlaying ?? false,
    demoStepIndex: -1,
    shakeCycle: "a",
    scanCount: 0,
    scanDurationMs: options.scanDurationMs ?? DEFAULT_SCAN_DURATION_MS,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.demoPlaying !== undefined
      ? { demoPlaying: options.demoPlaying }
      : {}),
    ...(options.scanDurationMs !== undefined
      ? { scanDurationMs: options.scanDurationMs }
      : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store
    const timers = new Set<ReturnType<typeof setTimeout>>()
    let scanTimer: ReturnType<typeof setTimeout> | null = null

    const clearScanTimer = () => {
      if (scanTimer !== null) {
        clearTimeout(scanTimer)
        timers.delete(scanTimer)
        scanTimer = null
      }
    }

    const clearAllTimers = () => {
      for (const id of timers) {
        clearTimeout(id)
      }
      timers.clear()
      scanTimer = null
    }

    const scheduleTimer = (fn: () => void, delayMs: number) => {
      const id = setTimeout(() => {
        timers.delete(id)
        if (scanTimer === id) {
          scanTimer = null
        }
        fn()
      }, delayMs)
      timers.add(id)
      return id
    }

    const notifyDemoStep = (stepIndex: number) => {
      if (store.get().demoStepIndex !== stepIndex) {
        store.set({ demoStepIndex: stepIndex })
      }
      context.options().onDemoStepChange?.(stepIndex)
    }

    const transitionState = (
      next: FaceIdState,
      reason: FaceIdChangeReason,
      event?: Event
    ): boolean => {
      if (!VALID_STATES.has(next)) return false
      const state = store.get()
      if (state.disabled) return false
      const prev = state.value
      if (prev === next) return true

      const accepted = change("value", next, { reason, event })
      if (accepted) {
        const isAgentSource = (sourceOf() as string) === "agent"
        const nextExiting = isAgentSource
          ? null
          : state.exiting === next
            ? null
            : context.element("panel", prev)
              ? prev
              : state.exiting
        store.set({
          exiting: nextExiting,
          instantPanel: isAgentSource,
        })
      }
      return accepted
    }

    const stopDemoInternal = (
      reason: FaceIdChangeReason = "demo-stop",
      event?: Event
    ): boolean => {
      clearAllTimers()
      const wasPlaying = store.get().demoPlaying
      notifyDemoStep(-1)
      if (!wasPlaying) return true
      const accepted = change("demoPlaying", false, { reason, event })
      if (accepted) {
        announce("FaceID demo stopped.")
      }
      return accepted
    }

    const startScan = (options?: FaceIdActionOptions): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.demoPlaying) {
        stopDemoInternal("scan-start", options?.event)
      } else {
        clearScanTimer()
      }

      const accepted = transitionState(
        "scanning",
        options?.reason ?? "scan-start",
        options?.event
      )
      if (!accepted) return false

      store.set({ scanCount: store.get().scanCount + 1 })
      announce("FaceID scanning.")

      const duration = store.get().scanDurationMs
      if (duration > 0) {
        scanTimer = scheduleTimer(() => {
          const latest = store.get()
          if (latest.value === "scanning" && !latest.demoPlaying) {
            verify({ reason: "scan-complete" })
          }
        }, duration)
      }
      return true
    }

    const simulateFail = (options?: FaceIdActionOptions): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.demoPlaying) {
        stopDemoInternal("auth-fail", options?.event)
      } else {
        clearScanTimer()
      }

      const nextCycle: ShakeCycle = store.get().shakeCycle === "a" ? "b" : "a"
      store.set({ shakeCycle: nextCycle })

      const accepted = transitionState(
        "failed",
        options?.reason ?? "auth-fail",
        options?.event
      )
      if (accepted) {
        announce("FaceID mismatch. Press Retry to scan again.")
      }
      return accepted
    }

    const verify = (options?: FaceIdActionOptions): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.demoPlaying && options?.reason !== "demo-step") {
        stopDemoInternal("auth-verify", options?.event)
      } else {
        clearScanTimer()
      }

      const accepted = transitionState(
        "verified",
        options?.reason ?? "auth-verify",
        options?.event
      )
      if (accepted) {
        announce("Passkey verified.")
      }
      return accepted
    }

    const reset = (options?: FaceIdActionOptions): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.demoPlaying) {
        stopDemoInternal(options?.reason ?? "reset", options?.event)
      } else {
        clearAllTimers()
      }
      notifyDemoStep(-1)

      const accepted = transitionState(
        "idle",
        options?.reason ?? "reset",
        options?.event
      )
      if (accepted) {
        announce("Dynamic Island returned to idle pill.")
      }
      return accepted
    }

    const openApprovedSheet = (options?: FaceIdActionOptions): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.demoPlaying) {
        stopDemoInternal("passkey-sign", options?.event)
      } else {
        clearAllTimers()
      }

      const accepted = transitionState(
        "approved-sheet",
        options?.reason ?? "passkey-sign",
        options?.event
      )
      if (accepted) {
        announce("Passkey transaction signed.")
      }
      return accepted
    }

    const playDemo = (options?: FaceIdActionOptions): boolean => {
      const state = store.get()
      if (state.disabled) return false
      clearAllTimers()

      const accepted = change("demoPlaying", true, {
        reason: options?.reason ?? "demo-start",
        event: options?.event,
      })
      if (!accepted) return false

      const firstStep = DEMO_CHOREOGRAPHY[0]
      notifyDemoStep(0)
      transitionState(firstStep.state, "demo-step", options?.event)
      announce("FaceID demo choreography started.")

      for (let i = 1; i < DEMO_CHOREOGRAPHY.length; i += 1) {
        const step = DEMO_CHOREOGRAPHY[i]
        scheduleTimer(() => {
          if (!store.get().demoPlaying) return
          if (step.state === "failed") {
            const nextCycle: ShakeCycle =
              store.get().shakeCycle === "a" ? "b" : "a"
            store.set({ shakeCycle: nextCycle })
          }
          if (step.state === "scanning") {
            store.set({ scanCount: store.get().scanCount + 1 })
          }
          notifyDemoStep(i)
          transitionState(step.state, "demo-step")
          announce(`Demo step ${step.stepNumber}: ${step.label}.`)
        }, step.offsetMs)
      }

      scheduleTimer(() => {
        if (!store.get().demoPlaying) return
        notifyDemoStep(-1)
        change("demoPlaying", false, { reason: "demo-stop" })
        announce("FaceID demo choreography finished.")
      }, DEMO_FINISH_MS)

      return true
    }

    const stopDemo = (options?: FaceIdActionOptions): boolean => {
      return stopDemoInternal(options?.reason ?? "demo-stop", options?.event)
    }

    const finishExit = (key: FaceIdState) => {
      if (store.get().exiting === key) {
        store.set({ exiting: null })
      }
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      const state = store.get()
      if (state.disabled) return
      if (state.demoPlaying || state.value !== "idle") {
        event.preventDefault()
        reset({ event, reason: "escape-key" })
      }
    }

    const allItems = () =>
      FACEID_STATES.map((item) => ({
        value: item.value,
        label: item.label,
      }))

    const getState = () => store.get().value
    const isDemoPlaying = () => store.get().demoPlaying
    const pendingTimers = () => timers.size

    return {
      startScan,
      simulateFail,
      verify,
      reset,
      openApprovedSheet,
      playDemo,
      stopDemo,
      finishExit,
      clearAllTimers,
      handleEscape,
      allItems,
      getState,
      isDemoPlaying,
      pendingTimers,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "data-state": state.value,
        "data-demo-playing": state.demoPlaying ? "" : undefined,
        "data-demo-step":
          state.demoStepIndex >= 0 ? String(state.demoStepIndex + 1) : undefined,
        "data-shake-cycle": state.shakeCycle,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { api }) => {
          api.handleEscape(event)
        },
      },
      bind: (el, { api }) => {
        const doc = el.ownerDocument
        const onDocKeyDown = (event: KeyboardEvent) => {
          api.handleEscape(event)
        }
        doc.addEventListener("keydown", onDocKeyDown)
        return () => {
          doc.removeEventListener("keydown", onDocKeyDown)
          api.clearAllTimers()
        }
      },
    }),

    housing: slot({
      attrs: (state) => ({
        "data-state": state.value,
        "data-shake-cycle": state.shakeCycle,
        "data-demo-playing": state.demoPlaying ? "" : undefined,
      }),
    }),

    trigger: slot({
      role: "button",
      focus: "native",
      press: ({ api }, event) => {
        api.startScan({ event, reason: "trigger-press" })
      },
      attrs: (state) => ({
        type: "button",
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
    }),

    panel: slot<PanelProps, { open: boolean; exiting: boolean }>({
      props: {
        value: "string",
      },
      present: (state, { key }) => state.value === key || state.exiting === key,
      selects: selects({
        value: ({ key }) => [key as FaceIdState],
        exiting: ({ key }) => [key as FaceIdState, null],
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
            stopAnim = animateOut(el, () => api.finishExit(key as FaceIdState))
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
      "startScan",
      "simulateFail",
      "verify",
      "reset",
      "playDemo",
      "stopDemo",
    ],
    items: (api) => api.allItems(),
  },
})
