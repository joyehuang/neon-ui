import {
  createChange,
  createController,
  definePrimitive,
  isRTL,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  BUMP_STEP_SECONDS,
  DEFAULT_TIMER_SECONDS,
  MAX_TIMER_SECONDS,
  MIN_TIMER_SECONDS,
  SCRUB_STEP_SECONDS,
  SPRINT_SECONDS,
  URGENT_THRESHOLD_SECONDS,
  clampSeconds,
  deriveTimerPhase,
  formatDurationSpoken,
  isUrgentRemaining,
  scrubRatioToSeconds,
  secondsToScrubRatio,
  type DemoStage,
} from "./data"

export type TimerIslandReason =
  | "imperative"
  | "trigger-press"
  | "escape-key"
  | "outside-press"
  | "preset-select"
  | "pointer-scrub"
  | "keyboard-scrub"
  | "bump-minute"
  | "timer-start"
  | "timer-pause"
  | "timer-tick"
  | "timer-complete"
  | "timer-reset"
  | "urgent-trigger"
  | "demo-play"
  | "demo-step"
  | "demo-stop"

export type TimerIslandController = {
  setExpanded: (
    next: boolean,
    options?: { event?: Event; reason?: TimerIslandReason }
  ) => boolean
  setSeconds: (
    seconds: number,
    options?: { event?: Event; reason?: TimerIslandReason }
  ) => boolean
  bumpMinutes: (
    minutes?: number,
    options?: { event?: Event; reason?: TimerIslandReason }
  ) => boolean
  start: (options?: { event?: Event; reason?: TimerIslandReason }) => boolean
  pause: (options?: { event?: Event; reason?: TimerIslandReason }) => boolean
  reset: (options?: { event?: Event; reason?: TimerIslandReason }) => boolean
  triggerUrgent: (options?: {
    event?: Event
    reason?: TimerIslandReason
  }) => boolean
  playDemo: (options?: { event?: Event; reason?: TimerIslandReason }) => boolean
  stopDemo: (options?: { event?: Event; reason?: TimerIslandReason }) => boolean
}

export function createTimerIslandController() {
  return createController<TimerIslandController>()
}

export type TimerIslandOptions = {
  expanded?: boolean
  defaultExpanded?: boolean
  onExpandedChange?: (
    expanded: boolean,
    details: ChangeDetails<TimerIslandReason>
  ) => void
  seconds?: number
  defaultSeconds?: number
  onSecondsChange?: (
    seconds: number,
    details: ChangeDetails<TimerIslandReason>
  ) => void
  remainingSeconds?: number
  defaultRemainingSeconds?: number
  onRemainingSecondsChange?: (
    remainingSeconds: number,
    details: ChangeDetails<TimerIslandReason>
  ) => void
  running?: boolean
  defaultRunning?: boolean
  onRunningChange?: (
    running: boolean,
    details: ChangeDetails<TimerIslandReason>
  ) => void
  completed?: boolean
  defaultCompleted?: boolean
  onCompletedChange?: (
    completed: boolean,
    details: ChangeDetails<TimerIslandReason>
  ) => void
  demoActive?: boolean
  defaultDemoActive?: boolean
  onDemoActiveChange?: (
    demoActive: boolean,
    details: ChangeDetails<TimerIslandReason>
  ) => void
  demoStage?: DemoStage
  defaultDemoStage?: DemoStage
  onDemoStageChange?: (
    demoStage: DemoStage,
    details: ChangeDetails<TimerIslandReason>
  ) => void
  disabled?: boolean
  controller?: ReturnType<typeof createTimerIslandController>
}

export type TimerIslandState = {
  expanded: boolean
  seconds: number
  remainingSeconds: number
  running: boolean
  completed: boolean
  demoActive: boolean
  demoStage: DemoStage
  scrubbing: boolean
  disabled: boolean
}

const NORMAL_TICK_MS = 100
const DEMO_NORMAL_STEP_MS = 180
const DEMO_URGENT_STEP_MS = 420
const DEMO_DIAL_STEP_1_MS = 240
const DEMO_DIAL_STEP_2_MS = 520
const DEMO_COLLAPSE_MS = 960
const DEMO_COMPLETE_HOLD_MS = 2000

const clamp01 = (value: number) => Math.max(0, Math.min(1, value))

export const timerIsland = definePrimitive({
  name: "timer-island",
  options: {
    expanded: "boolean",
    defaultExpanded: "boolean",
    onExpandedChange: "callback",
    seconds: "number",
    defaultSeconds: "number",
    onSecondsChange: "callback",
    remainingSeconds: "number",
    defaultRemainingSeconds: "number",
    onRemainingSecondsChange: "callback",
    running: "boolean",
    defaultRunning: "boolean",
    onRunningChange: "callback",
    completed: "boolean",
    defaultCompleted: "boolean",
    onCompletedChange: "callback",
    demoActive: "boolean",
    defaultDemoActive: "boolean",
    onDemoActiveChange: "callback",
    demoStage: "string",
    defaultDemoStage: "string",
    onDemoStageChange: "callback",
    disabled: "boolean",
    controller: "value",
  },
  controlled: [
    "expanded",
    "seconds",
    "remainingSeconds",
    "running",
    "completed",
    "demoActive",
    "demoStage",
  ],
  state: (options: TimerIslandOptions): TimerIslandState => {
    const initialSeconds = clampSeconds(
      options.seconds ?? options.defaultSeconds ?? DEFAULT_TIMER_SECONDS
    )
    const initialRemaining =
      options.remainingSeconds ??
      options.defaultRemainingSeconds ??
      initialSeconds
    return {
      expanded: options.expanded ?? options.defaultExpanded ?? false,
      seconds: initialSeconds,
      remainingSeconds: Math.max(0, Math.min(initialSeconds, initialRemaining)),
      running: options.running ?? options.defaultRunning ?? false,
      completed: options.completed ?? options.defaultCompleted ?? false,
      demoActive: options.demoActive ?? options.defaultDemoActive ?? false,
      demoStage: options.demoStage ?? options.defaultDemoStage ?? "idle",
      scrubbing: false,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => ({
    ...(options.expanded !== undefined ? { expanded: options.expanded } : {}),
    ...(options.seconds !== undefined
      ? { seconds: clampSeconds(options.seconds) }
      : {}),
    ...(options.remainingSeconds !== undefined
      ? { remainingSeconds: Math.max(0, options.remainingSeconds) }
      : {}),
    ...(options.running !== undefined ? { running: options.running } : {}),
    ...(options.completed !== undefined ? { completed: options.completed } : {}),
    ...(options.demoActive !== undefined
      ? { demoActive: options.demoActive }
      : {}),
    ...(options.demoStage !== undefined ? { demoStage: options.demoStage } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    const setExpanded = (
      next: boolean,
      options?: { event?: Event; reason?: TimerIslandReason }
    ): boolean => {
      if (store.get().disabled) return false
      const target = Boolean(next)
      if (store.get().expanded === target) return true
      return change("expanded", target, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const setDemoStage = (
      next: DemoStage,
      options?: { event?: Event; reason?: TimerIslandReason }
    ): boolean => {
      if (store.get().demoStage === next) return true
      return change("demoStage", next, {
        reason: options?.reason ?? "demo-step",
        event: options?.event,
      })
    }

    const setRemaining = (
      next: number,
      options?: { event?: Event; reason?: TimerIslandReason }
    ): boolean => {
      const clamped = Math.max(0, Math.round(next))
      if (store.get().remainingSeconds === clamped) return true
      return change("remainingSeconds", clamped, {
        reason: options?.reason ?? "timer-tick",
        event: options?.event,
      })
    }

    const setCompleted = (
      next: boolean,
      options?: { event?: Event; reason?: TimerIslandReason }
    ): boolean => {
      if (store.get().completed === next) return true
      return change("completed", next, {
        reason: options?.reason ?? "timer-complete",
        event: options?.event,
      })
    }

    const stopDemo = (options?: {
      event?: Event
      reason?: TimerIslandReason
    }): boolean => {
      const reason = options?.reason ?? "demo-stop"
      const state = store.get()
      if (state.demoActive) {
        change("demoActive", false, { reason, event: options?.event })
      }
      if (store.get().demoStage !== "idle") {
        setDemoStage("idle", { reason, event: options?.event })
      }
      if (store.get().running) {
        change("running", false, { reason, event: options?.event })
      }
      return true
    }

    const setSeconds = (
      nextSeconds: number,
      options?: { event?: Event; reason?: TimerIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (typeof nextSeconds !== "number" || !Number.isFinite(nextSeconds)) {
        return false
      }
      const reason = options?.reason ?? "imperative"
      if (state.demoActive && reason !== "demo-step") {
        stopDemo({ reason: "demo-stop", event: options?.event })
      }
      const clamped = clampSeconds(nextSeconds)
      const accepted = change("seconds", clamped, {
        reason,
        event: options?.event,
      })
      if (accepted) {
        setRemaining(clamped, { reason, event: options?.event })
        if (store.get().completed) {
          setCompleted(false, { reason, event: options?.event })
        }
      }
      return accepted
    }

    const bumpMinutes = (
      minutes = 1,
      options?: { event?: Event; reason?: TimerIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const delta = Math.round(minutes * BUMP_STEP_SECONDS)
      const reason = options?.reason ?? "bump-minute"
      if (state.demoActive) {
        stopDemo({ reason: "demo-stop", event: options?.event })
      }
      const nextTotal = clampSeconds(state.seconds + delta)
      const nextRemaining = Math.min(
        nextTotal,
        Math.max(MIN_TIMER_SECONDS, state.remainingSeconds + delta)
      )
      change("seconds", nextTotal, { reason, event: options?.event })
      setRemaining(nextRemaining, { reason, event: options?.event })
      if (store.get().completed) {
        setCompleted(false, { reason, event: options?.event })
      }
      return true
    }

    const start = (options?: {
      event?: Event
      reason?: TimerIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "timer-start"
      if (state.completed || state.remainingSeconds <= 0) {
        setCompleted(false, { reason, event: options?.event })
        setRemaining(state.seconds, { reason, event: options?.event })
      }
      if (store.get().running) return true
      return change("running", true, { reason, event: options?.event })
    }

    const pause = (options?: {
      event?: Event
      reason?: TimerIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "timer-pause"
      if (state.demoActive && reason !== "demo-step") {
        stopDemo({ reason: "demo-stop", event: options?.event })
        return true
      }
      if (!state.running) return true
      return change("running", false, { reason, event: options?.event })
    }

    const reset = (options?: {
      event?: Event
      reason?: TimerIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "timer-reset"
      if (state.demoActive && reason !== "demo-step") {
        change("demoActive", false, { reason, event: options?.event })
      }
      if (store.get().demoStage !== "idle") {
        setDemoStage("idle", { reason, event: options?.event })
      }
      if (store.get().running) {
        change("running", false, { reason, event: options?.event })
      }
      if (store.get().completed) {
        setCompleted(false, { reason, event: options?.event })
      }
      setRemaining(store.get().seconds, { reason, event: options?.event })
      return true
    }

    const triggerUrgent = (options?: {
      event?: Event
      reason?: TimerIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "urgent-trigger"
      if (state.demoActive && reason !== "demo-step") {
        stopDemo({ reason: "demo-stop", event: options?.event })
      }
      const nextTotal =
        state.seconds > SPRINT_SECONDS ? SPRINT_SECONDS : state.seconds
      if (nextTotal !== state.seconds) {
        change("seconds", nextTotal, { reason, event: options?.event })
      }
      setCompleted(false, { reason, event: options?.event })
      setRemaining(URGENT_THRESHOLD_SECONDS, { reason, event: options?.event })
      if (!store.get().running) {
        change("running", true, { reason, event: options?.event })
      }
      return true
    }

    const playDemo = (options?: {
      event?: Event
      reason?: TimerIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "demo-play"
      if (state.demoActive) return true
      setCompleted(false, { reason, event: options?.event })
      setDemoStage("expand-dial", { reason, event: options?.event })
      return change("demoActive", true, { reason, event: options?.event })
    }

    const completeTimer = (reason: TimerIslandReason = "timer-complete") => {
      if (store.get().running) {
        change("running", false, { reason })
      }
      setCompleted(true, { reason })
      setRemaining(0, { reason })
      setExpanded(true, { reason })
    }

    const setScrubbing = (scrubbing: boolean) => {
      if (store.get().scrubbing !== scrubbing) {
        store.set({ scrubbing })
      }
    }

    return {
      setExpanded,
      setSeconds,
      bumpMinutes,
      start,
      pause,
      reset,
      triggerUrgent,
      playDemo,
      stopDemo,
      setRemaining,
      setCompleted,
      setDemoStage,
      completeTimer,
      setScrubbing,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => {
        const urgent = isUrgentRemaining(state.remainingSeconds, state.completed)
        const phase = deriveTimerPhase(state)
        return {
          "data-expanded": state.expanded ? "" : undefined,
          "data-collapsed": state.expanded ? undefined : "",
          "data-running": state.running ? "" : undefined,
          "data-urgent": urgent ? "" : undefined,
          "data-completed": state.completed ? "" : undefined,
          "data-demo": state.demoActive ? "" : undefined,
          "data-demo-stage": state.demoStage,
          "data-scrubbing": state.scrubbing ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
          "data-phase": phase,
        }
      },
      on: {
        keydown: (event, { api, store }) => {
          if (event.key === "Escape" && !event.defaultPrevented && store.get().expanded) {
            event.preventDefault()
            api.setExpanded(false, { event, reason: "escape-key" })
          }
        },
      },
      bind: (el, { api, store }) => {
        const doc = el.ownerDocument
        const win = doc.defaultView ?? window

        let tickIntervalId: number | null = null
        let remainingMs = store.get().remainingSeconds * 1000
        let lastTrackedRemainingSec = store.get().remainingSeconds
        let lastTrackedTotalSec = store.get().seconds

        let demoRunId = 0
        let demoRunning = false
        const demoTimeouts = new Set<number>()

        const writeProgressVar = (ratio: number) => {
          el.style.setProperty("--timer-progress", clamp01(ratio).toFixed(4))
        }

        const syncStaticProgress = () => {
          const state = store.get()
          const totalMs = Math.max(1000, state.seconds * 1000)
          const ratio = state.completed
            ? 0
            : clamp01(state.remainingSeconds / Math.max(1, state.seconds))
          remainingMs = state.remainingSeconds * 1000
          lastTrackedRemainingSec = state.remainingSeconds
          lastTrackedTotalSec = state.seconds
          writeProgressVar(
            state.completed ? 0 : Math.min(1, remainingMs / totalMs) || ratio
          )
        }

        const clearTickInterval = () => {
          if (tickIntervalId !== null) {
            win.clearInterval(tickIntervalId)
            tickIntervalId = null
          }
        }

        const clearDemoTimers = () => {
          demoRunId += 1
          demoRunning = false
          for (const handle of demoTimeouts) {
            win.clearTimeout(handle)
          }
          demoTimeouts.clear()
        }

        const scheduleDemo = (delayMs: number, runId: number, fn: () => void) => {
          const handle = win.setTimeout(() => {
            demoTimeouts.delete(handle)
            if (demoRunId !== runId || !store.get().demoActive) return
            fn()
          }, delayMs)
          demoTimeouts.add(handle)
        }

        const startDemoChoreography = () => {
          clearTickInterval()
          clearDemoTimers()
          const runId = demoRunId
          demoRunning = true

          api.setCompleted(false, { reason: "demo-step" })
          api.setDemoStage("expand-dial", { reason: "demo-step" })
          api.setExpanded(true, { reason: "demo-step" })
          api.setSeconds(900, { reason: "demo-step" })
          writeProgressVar(1)

          scheduleDemo(DEMO_DIAL_STEP_1_MS, runId, () => {
            api.setSeconds(300, { reason: "demo-step" })
            writeProgressVar(1)
          })

          scheduleDemo(DEMO_DIAL_STEP_2_MS, runId, () => {
            api.setSeconds(SPRINT_SECONDS, { reason: "demo-step" })
            writeProgressVar(1)
          })

          scheduleDemo(DEMO_COLLAPSE_MS, runId, () => {
            api.setDemoStage("collapse-sprint", { reason: "demo-step" })
            api.setExpanded(false, { reason: "demo-step" })
            api.start({ reason: "demo-step" })

            let sec = SPRINT_SECONDS
            const stepCountdown = () => {
              sec -= 1
              if (sec <= 0) {
                writeProgressVar(0)
                api.setDemoStage("completed-chime", { reason: "demo-step" })
                api.completeTimer("demo-step")
                scheduleDemo(DEMO_COMPLETE_HOLD_MS, runId, () => {
                  api.stopDemo({ reason: "demo-stop" })
                  api.setCompleted(false, { reason: "demo-step" })
                  api.setSeconds(DEFAULT_TIMER_SECONDS, { reason: "demo-step" })
                  api.setExpanded(false, { reason: "demo-step" })
                  writeProgressVar(1)
                })
                return
              }

              api.setRemaining(sec, { reason: "demo-step" })
              writeProgressVar(sec / SPRINT_SECONDS)

              if (sec === URGENT_THRESHOLD_SECONDS) {
                api.setDemoStage("urgent-pulse", { reason: "demo-step" })
              }

              const nextDelay =
                sec <= URGENT_THRESHOLD_SECONDS
                  ? DEMO_URGENT_STEP_MS
                  : DEMO_NORMAL_STEP_MS
              scheduleDemo(nextDelay, runId, stepCountdown)
            }

            scheduleDemo(DEMO_NORMAL_STEP_MS, runId, stepCountdown)
          })
        }

        const startNormalTicker = () => {
          if (tickIntervalId !== null) return
          const state = store.get()
          remainingMs = Math.max(0, state.remainingSeconds * 1000)
          lastTrackedRemainingSec = state.remainingSeconds
          lastTrackedTotalSec = state.seconds

          tickIntervalId = win.setInterval(() => {
            const current = store.get()
            if (!current.running || current.demoActive || current.disabled) {
              clearTickInterval()
              return
            }

            remainingMs = Math.max(0, remainingMs - NORMAL_TICK_MS)
            const totalMs = Math.max(1000, current.seconds * 1000)
            writeProgressVar(remainingMs / totalMs)

            const nextSec = Math.ceil(remainingMs / 1000)
            if (remainingMs <= 0 || nextSec <= 0) {
              clearTickInterval()
              lastTrackedRemainingSec = 0
              writeProgressVar(0)
              api.completeTimer("timer-complete")
              return
            }

            if (nextSec !== current.remainingSeconds) {
              lastTrackedRemainingSec = nextSec
              api.setRemaining(nextSec, { reason: "timer-tick" })
            }
          }, NORMAL_TICK_MS)
        }

        const reconcileTimers = () => {
          const state = store.get()

          if (state.demoActive) {
            clearTickInterval()
            if (!demoRunning) {
              startDemoChoreography()
            }
            return
          }

          if (demoRunning) {
            clearDemoTimers()
          }

          const externalResetOrJump =
            state.remainingSeconds !== lastTrackedRemainingSec ||
            state.seconds !== lastTrackedTotalSec

          if (externalResetOrJump) {
            remainingMs = Math.max(0, state.remainingSeconds * 1000)
            lastTrackedRemainingSec = state.remainingSeconds
            lastTrackedTotalSec = state.seconds
            const totalMs = Math.max(1000, state.seconds * 1000)
            writeProgressVar(state.completed ? 0 : remainingMs / totalMs)
          }

          if (state.running && !state.completed && !state.disabled) {
            startNormalTicker()
          } else {
            clearTickInterval()
            if (state.completed) {
              writeProgressVar(0)
            } else {
              const totalMs = Math.max(1000, state.seconds * 1000)
              writeProgressVar(remainingMs / totalMs)
            }
          }
        }

        const onDocPointerDown = (event: PointerEvent) => {
          const state = store.get()
          if (state.disabled || !state.expanded || state.demoActive) return
          const target = event.target as HTMLElement | null
          if (!target) return
          if (el.contains(target)) return
          if (target.closest("[data-timer-keep-open]")) return
          api.setExpanded(false, { event, reason: "outside-press" })
        }

        const onDocKeyDown = (event: KeyboardEvent) => {
          if (event.key !== "Escape" || event.defaultPrevented) return
          const state = store.get()
          if (state.disabled || !state.expanded) return
          event.preventDefault()
          api.setExpanded(false, { event, reason: "escape-key" })
        }

        syncStaticProgress()
        reconcileTimers()

        const unsub = store.subscribe(reconcileTimers)
        doc.addEventListener("pointerdown", onDocPointerDown)
        doc.addEventListener("keydown", onDocKeyDown)

        return () => {
          unsub()
          clearTickInterval()
          clearDemoTimers()
          doc.removeEventListener("pointerdown", onDocPointerDown)
          doc.removeEventListener("keydown", onDocKeyDown)
          el.style.removeProperty("--timer-progress")
        }
      },
    }),

    pill: slot({
      attrs: (state) => {
        const urgent = isUrgentRemaining(state.remainingSeconds, state.completed)
        return {
          "data-expanded": state.expanded ? "" : undefined,
          "data-running": state.running ? "" : undefined,
          "data-urgent": urgent ? "" : undefined,
          "data-completed": state.completed ? "" : undefined,
          "data-phase": deriveTimerPhase(state),
        }
      },
    }),

    compact: slot({
      present: (state) => !state.expanded,
      attrs: (state) => ({
        "data-open": !state.expanded ? "" : undefined,
      }),
    }),

    compactTrigger: slot({
      role: "button",
      focus: "native",
      press: ({ api, store }, event) => {
        if (store.get().disabled) return
        api.setExpanded(true, { event, reason: "trigger-press" })
      },
      attrs: (state) => ({
        type: "button",
        "aria-expanded": state.expanded ? "true" : "false",
        "aria-disabled": state.disabled ? "true" : undefined,
      }),
    }),

    expanded: slot({
      present: (state) => state.expanded,
      attrs: (state) => ({
        "data-open": state.expanded ? "" : undefined,
      }),
    }),

    scrub: slot({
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
      ],
      attrs: (state) => ({
        tabIndex: state.disabled ? "-1" : "0",
        "aria-orientation": "horizontal",
        "aria-valuemin": String(MIN_TIMER_SECONDS),
        "aria-valuemax": String(MAX_TIMER_SECONDS),
        "aria-valuenow": String(Math.round(state.seconds)),
        "aria-valuetext": formatDurationSpoken(state.seconds),
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-scrubbing": state.scrubbing ? "" : undefined,
        "data-urgent": isUrgentRemaining(state.remainingSeconds, state.completed)
          ? ""
          : undefined,
      }),
      on: {
        keydown: (event, { api, el, store }) => {
          const state = store.get()
          if (state.disabled) return
          const rtl = el ? isRTL(el) : false
          const step = event.shiftKey ? BUMP_STEP_SECONDS : SCRUB_STEP_SECONDS
          let next: number | null = null

          if (event.key === "ArrowRight") {
            next = state.seconds + (rtl ? -step : step)
          } else if (event.key === "ArrowLeft") {
            next = state.seconds + (rtl ? step : -step)
          } else if (event.key === "ArrowUp") {
            next = state.seconds + step
          } else if (event.key === "ArrowDown") {
            next = state.seconds - step
          } else if (event.key === "PageUp") {
            next = state.seconds + BUMP_STEP_SECONDS
          } else if (event.key === "PageDown") {
            next = state.seconds - BUMP_STEP_SECONDS
          } else if (event.key === "Home") {
            next = MIN_TIMER_SECONDS
          } else if (event.key === "End") {
            next = MAX_TIMER_SECONDS
          }

          if (next !== null) {
            event.preventDefault()
            api.setSeconds(next, { event, reason: "keyboard-scrub" })
          }
        },
      },
      bind: (el, { api, store }) => {
        const win = el.ownerDocument.defaultView ?? window
        let activePointerId: number | null = null

        const writeScrubPct = () => {
          const ratio = secondsToScrubRatio(store.get().seconds)
          el.style.setProperty("--scrub-pct", clamp01(ratio).toFixed(4))
        }

        const updateFromClientX = (clientX: number, event: PointerEvent) => {
          const rect = el.getBoundingClientRect()
          const width = rect.width > 0 ? rect.width : el.clientWidth || 360
          const rawRatio = (clientX - rect.left) / width
          const ratio = isRTL(el) ? 1 - rawRatio : rawRatio
          const nextSeconds = scrubRatioToSeconds(ratio)
          api.setSeconds(nextSeconds, { event, reason: "pointer-scrub" })
        }

        const endPointerDrag = () => {
          if (activePointerId !== null) {
            const pid = activePointerId
            activePointerId = null
            try {
              if (el.hasPointerCapture?.(pid)) {
                el.releasePointerCapture(pid)
              }
            } catch {
              // Synthetic pointer events in tests may not hold real capture.
            }
          }
          api.setScrubbing(false)
          win.removeEventListener("pointermove", onPointerMove)
          win.removeEventListener("pointerup", onPointerUp)
          win.removeEventListener("pointercancel", onPointerCancel)
        }

        const onPointerMove = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          updateFromClientX(event.clientX, event)
        }

        const onPointerUp = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          updateFromClientX(event.clientX, event)
          endPointerDrag()
        }

        const onPointerCancel = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          endPointerDrag()
        }

        const onPointerDown = (event: PointerEvent) => {
          if (event.button !== 0 || store.get().disabled) return
          event.preventDefault()
          el.focus()
          activePointerId = event.pointerId
          try {
            el.setPointerCapture(event.pointerId)
          } catch {
            // Synthetic pointer events in tests may lack an active pointer id.
          }
          api.setScrubbing(true)
          updateFromClientX(event.clientX, event)
          win.addEventListener("pointermove", onPointerMove)
          win.addEventListener("pointerup", onPointerUp)
          win.addEventListener("pointercancel", onPointerCancel)
        }

        const onLostPointerCapture = () => {
          if (activePointerId !== null) {
            endPointerDrag()
          }
        }

        writeScrubPct()
        const unsub = store.subscribe(writeScrubPct)
        el.addEventListener("pointerdown", onPointerDown)
        el.addEventListener("lostpointercapture", onLostPointerCapture)

        return () => {
          endPointerDrag()
          unsub()
          el.removeEventListener("pointerdown", onPointerDown)
          el.removeEventListener("lostpointercapture", onLostPointerCapture)
          el.style.removeProperty("--scrub-pct")
        }
      },
    }),
  }),
  agent: {
    actions: [
      "setExpanded",
      "setSeconds",
      "start",
      "pause",
      "reset",
      "triggerUrgent",
      "playDemo",
      "stopDemo",
    ],
  },
})
