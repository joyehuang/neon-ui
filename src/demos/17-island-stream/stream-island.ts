import {
  announce,
  bindHold,
  createChange,
  createInputHistory,
  createRovingFocus,
  definePrimitive,
  dispatch,
  isComposing,
  selects,
  type ChangeDetails,
} from "@ui-sdk/core"
import type { StreamPhase } from "./data"

// Domain-specific reasons extend ReasonVocabulary for stream transport & hold approval.
export type StreamIslandReason =
  | "input-change"
  | "history-key"
  | "submit"
  | "item-press"
  | "pause-toggle"
  | "hold-complete"
  | "approve"
  | "reject"
  | "speed-change"
  | "escape-key"
  | "imperative"

export type StreamIslandOptions = {
  phase?: StreamPhase
  defaultPhase?: StreamPhase
  onPhaseChange?: (
    phase: StreamPhase,
    details: ChangeDetails<StreamIslandReason>
  ) => void
  prompt?: string
  defaultPrompt?: string
  onPromptChange?: (
    prompt: string,
    details: ChangeDetails<StreamIslandReason>
  ) => void
  paused?: boolean
  defaultPaused?: boolean
  onPausedChange?: (
    paused: boolean,
    details: ChangeDetails<StreamIslandReason>
  ) => void
  speed?: number
  defaultSpeed?: number
  onSpeedChange?: (
    speed: number,
    details: ChangeDetails<StreamIslandReason>
  ) => void
  expandedToolId?: string | null
  defaultExpandedToolId?: string | null
  onExpandedToolIdChange?: (
    id: string | null,
    details: ChangeDetails<StreamIslandReason>
  ) => void
  history?: readonly string[]
  holdDelay?: number
  requiresConfirm?: boolean
  onRunPrompt?: (
    prompt: string,
    details: ChangeDetails<StreamIslandReason>
  ) => void
  onApprove?: (
    phase: StreamPhase,
    details: ChangeDetails<StreamIslandReason>
  ) => void
  onReject?: (
    phase: StreamPhase,
    details: ChangeDetails<StreamIslandReason>
  ) => void
}

type StreamIslandState = {
  phase: StreamPhase
  prompt: string
  paused: boolean
  speed: number
  expandedToolId: string | null
  focusedTool: string | null
  history: readonly string[]
  holdDelay: number
  requiresConfirm: boolean
  holding: boolean
  held: boolean
  shortPressHint: boolean
}

type ToolRowProps = {
  value: string
  status?: string
}

type ToolDetailProps = {
  value: string
}

const MIN_SPEED = 0.5
const MAX_SPEED = 2.5

function clampSpeed(next: number): number {
  const clamped = Math.max(MIN_SPEED, Math.min(MAX_SPEED, next))
  return Math.round(clamped * 20) / 20
}

function isInputAtEdge(
  target: EventTarget | null,
  direction: "up" | "down"
): boolean {
  if (!(target instanceof HTMLElement)) return true
  if (target instanceof HTMLInputElement) return true
  if (target instanceof HTMLTextAreaElement) {
    if (target.selectionStart !== target.selectionEnd) return false
    const pos = target.selectionStart ?? 0
    return direction === "up"
      ? !target.value.slice(0, pos).includes("\n")
      : !target.value.slice(pos).includes("\n")
  }
  return true
}

export const streamIsland = definePrimitive({
  name: "stream-island",
  options: {
    phase: "string",
    defaultPhase: "string",
    onPhaseChange: "callback",
    prompt: "string",
    defaultPrompt: "string",
    onPromptChange: "callback",
    paused: "boolean",
    defaultPaused: "boolean",
    onPausedChange: "callback",
    speed: "number",
    defaultSpeed: "number",
    onSpeedChange: "callback",
    expandedToolId: "value",
    defaultExpandedToolId: "value",
    onExpandedToolIdChange: "callback",
    history: "list",
    holdDelay: "number",
    requiresConfirm: "boolean",
    onRunPrompt: "callback",
    onApprove: "callback",
    onReject: "callback",
  },
  controlled: ["phase", "prompt", "paused", "speed", "expandedToolId"],
  state: (options: StreamIslandOptions): StreamIslandState => ({
    phase: options.phase ?? options.defaultPhase ?? "dormant",
    prompt: options.prompt ?? options.defaultPrompt ?? "",
    paused: options.paused ?? options.defaultPaused ?? false,
    speed: clampSpeed(options.speed ?? options.defaultSpeed ?? 1),
    expandedToolId:
      options.expandedToolId !== undefined
        ? options.expandedToolId
        : (options.defaultExpandedToolId ?? null),
    focusedTool: null,
    history: options.history ?? [],
    holdDelay: options.holdDelay ?? 650,
    requiresConfirm: options.requiresConfirm ?? false,
    holding: false,
    held: false,
    shortPressHint: false,
  }),
  sync: (options) => ({
    ...(options.phase !== undefined ? { phase: options.phase } : {}),
    ...(options.prompt !== undefined ? { prompt: options.prompt } : {}),
    ...(options.paused !== undefined ? { paused: options.paused } : {}),
    ...(options.speed !== undefined ? { speed: clampSpeed(options.speed) } : {}),
    ...(options.expandedToolId !== undefined
      ? { expandedToolId: options.expandedToolId }
      : {}),
    ...(options.history !== undefined ? { history: options.history } : {}),
    ...(options.holdDelay !== undefined ? { holdDelay: options.holdDelay } : {}),
    ...(options.requiresConfirm !== undefined
      ? { requiresConfirm: options.requiresConfirm }
      : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const { store } = context

    const roving = createRovingFocus<StreamIslandState, ToolRowProps>(context, {
      slot: "row",
      key: "focusedTool",
      orientation: () => "vertical",
      loop: () => true,
      preferred: (item) => item.key === store.get().expandedToolId,
      claims: (state, item) =>
        state.expandedToolId === null || item.key === state.expandedToolId,
    })

    const inputHistory = createInputHistory<string>({
      entries: () => store.get().history,
      read: () => store.get().prompt,
      write: (nextPrompt, event) =>
        change("prompt", nextPrompt, { reason: "history-key", event }),
      atEdge: (direction, event) => isInputAtEdge(event.target, direction),
    })

    const setPrompt = (
      nextPrompt: string,
      opts?: { event?: Event; reason?: StreamIslandReason }
    ): boolean => {
      if (typeof nextPrompt !== "string") {
        throw new Error("Prompt must be a string.")
      }
      return change("prompt", nextPrompt, {
        reason: opts?.reason ?? "imperative",
        event: opts?.event,
      })
    }

    const runPrompt = (
      nextPrompt?: string,
      opts?: { event?: Event; reason?: StreamIslandReason }
    ): boolean => {
      const candidate =
        typeof nextPrompt === "string" ? nextPrompt : store.get().prompt
      const trimmed = candidate.trim()
      if (!trimmed) return false
      inputHistory.reset()
      const reason = opts?.reason ?? "submit"
      if (store.get().prompt !== trimmed) {
        const promptAccepted = change("prompt", trimmed, {
          reason,
          event: opts?.event,
        })
        if (!promptAccepted) return false
      }
      if (store.get().paused) {
        change("paused", false, { reason, event: opts?.event })
      }
      if (store.get().expandedToolId !== null) {
        change("expandedToolId", null, { reason, event: opts?.event })
      }
      store.set({ holding: false, held: false, shortPressHint: false })
      if (store.get().phase !== "listening") {
        const phaseAccepted = change("phase", "listening", {
          reason,
          event: opts?.event,
        })
        if (!phaseAccepted) return false
      }
      const canceled = dispatch(context, "onRunPrompt", trimmed, {
        reason,
        event: opts?.event,
      })
      if (canceled) return false
      announce(`Streaming agent run: ${trimmed}`)
      return true
    }

    const pauseStream = (opts?: {
      event?: Event
      reason?: StreamIslandReason
    }): boolean => {
      const state = store.get()
      if (state.paused) return true
      const accepted = change("paused", true, {
        reason: opts?.reason ?? "pause-toggle",
        event: opts?.event,
      })
      if (accepted) announce("Agent stream paused")
      return accepted
    }

    const resumeStream = (opts?: {
      event?: Event
      reason?: StreamIslandReason
    }): boolean => {
      const state = store.get()
      if (!state.paused) return true
      const accepted = change("paused", false, {
        reason: opts?.reason ?? "pause-toggle",
        event: opts?.event,
      })
      if (accepted) announce("Agent stream resumed")
      return accepted
    }

    const togglePause = (opts?: { event?: Event }): boolean =>
      store.get().paused ? resumeStream(opts) : pauseStream(opts)

    const approveStream = (opts?: {
      event?: Event
      reason?: StreamIslandReason
    }): boolean => {
      const state = store.get()
      if (state.phase !== "approval") return false
      const reason = opts?.reason ?? "approve"
      const accepted = change("phase", "complete", {
        reason,
        event: opts?.event,
      })
      if (!accepted) return false
      store.set({ holding: false, held: false, shortPressHint: false })
      dispatch(context, "onApprove", "complete", {
        reason,
        event: opts?.event,
      })
      announce("Stream approval confirmed")
      return true
    }

    const rejectStream = (opts?: {
      event?: Event
      reason?: StreamIslandReason
    }): boolean => {
      const state = store.get()
      if (state.phase !== "approval") return false
      const reason = opts?.reason ?? "reject"
      const accepted = change("phase", "rejected", {
        reason,
        event: opts?.event,
      })
      if (!accepted) return false
      store.set({ holding: false, held: false, shortPressHint: false })
      dispatch(context, "onReject", "rejected", {
        reason,
        event: opts?.event,
      })
      announce("Stream gate rejected")
      return true
    }

    const setSpeed = (
      nextSpeed: number,
      opts?: { event?: Event; reason?: StreamIslandReason }
    ): boolean => {
      if (typeof nextSpeed !== "number" || Number.isNaN(nextSpeed)) {
        throw new Error(`Playback speed must be between ${MIN_SPEED} and ${MAX_SPEED}.`)
      }
      const clamped = clampSpeed(nextSpeed)
      return change("speed", clamped, {
        reason: opts?.reason ?? "speed-change",
        event: opts?.event,
      })
    }

    const toggleTool = (
      toolId: string,
      opts?: { event?: Event; reason?: StreamIslandReason }
    ): boolean => {
      const current = store.get().expandedToolId
      const next = current === toolId ? null : toolId
      return change("expandedToolId", next, {
        reason: opts?.reason ?? "item-press",
        event: opts?.event,
      })
    }

    return {
      roving,
      inputHistory,
      setPrompt,
      runPrompt,
      pauseStream,
      resumeStream,
      togglePause,
      approveStream,
      rejectStream,
      setSpeed,
      toggleTool,
      handleToolKeydown(event: KeyboardEvent, el: HTMLElement, toolId: string) {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault()
          toggleTool(toolId, { event, reason: "item-press" })
          return
        }
        roving.keydown(event, el)
      },
      handleRootKeydown(event: KeyboardEvent) {
        if (event.key === "Escape" && store.get().expandedToolId !== null) {
          event.preventDefault()
          change("expandedToolId", null, { reason: "escape-key", event })
        }
      },
      handleComposerKeydown(event: KeyboardEvent) {
        if (isComposing(event)) return
        if (inputHistory.keydown(event)) return
        if (
          event.key === "Enter" &&
          !event.shiftKey &&
          (event.target instanceof HTMLInputElement ||
            event.target instanceof HTMLTextAreaElement)
        ) {
          event.preventDefault()
          runPrompt(event.target.value, { event, reason: "submit" })
        }
      },
      handleComposerInput(event: Event) {
        const target = event.target
        if (
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement
        ) {
          if (store.get().prompt !== target.value) {
            change("prompt", target.value, { reason: "input-change", event })
          }
        }
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "data-phase": state.phase,
        "data-paused": state.paused ? "" : undefined,
        "data-expanded": state.phase !== "dormant" ? "" : undefined,
        "data-holding": state.holding ? "" : undefined,
        "data-confirm-required": state.requiresConfirm ? "" : undefined,
      }),
      on: {
        keydown: (event, { api }) => {
          api.handleRootKeydown(event)
        },
      },
      bind: (el, { store }) => {
        const writeVars = () => {
          const { speed } = store.get()
          const waveDuration = Math.max(0.32, Math.min(2.2, 1.1 / speed))
          el.style.setProperty("--stream-speed", speed.toFixed(2))
          el.style.setProperty("--wave-cycle", `${waveDuration.toFixed(2)}s`)
        }
        writeVars()
        return store.subscribe(writeVars)
      },
    }),
    capsule: slot({
      role: "group",
      attrs: (state) => ({
        "data-phase": state.phase,
        "data-paused": state.paused ? "" : undefined,
        "data-expanded": state.phase !== "dormant" ? "" : undefined,
        "data-holding": state.holding ? "" : undefined,
      }),
    }),
    list: slot({
      role: "group",
      attrs: (state) => ({
        "data-phase": state.phase,
        "data-has-expanded": state.expandedToolId !== null ? "" : undefined,
      }),
    }),
    row: slot<ToolRowProps, { expanded: boolean; status: string }>({
      role: "button",
      focus: "roving",
      props: {
        value: "string",
        status: "string",
      },
      selects: selects({
        expandedToolId: ({ key }) => [key, null],
        focusedTool: ({ key }) => [key, null],
      }),
      state: (state, part) => ({
        expanded: state.expandedToolId === part.key,
        status: part.props.status ?? "done",
      }),
      attrs: (state, part) => {
        const expanded = state.expandedToolId === part.key
        return {
          type: "button",
          id: `${part.id}-tool-${part.key}`,
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-expanded": String(expanded),
          "aria-controls": `${part.id}-detail-${part.key}`,
          "data-expanded": expanded ? "" : undefined,
          "data-status": part.props.status ?? "done",
        }
      },
      press: ({ key, api }, event) => {
        api.roving.focus(key)
        api.toggleTool(key, { event, reason: "item-press" })
      },
      on: {
        keydown: (event, { el, key, api }) => {
          if (el) api.handleToolKeydown(event, el, key)
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
    detail: slot<ToolDetailProps, { open: boolean }>({
      role: "region",
      props: {
        value: "string",
      },
      present: (state, { key }) => state.expandedToolId === key,
      selects: selects({
        expandedToolId: ({ key }) => [key, null],
      }),
      state: (state, { key }) => ({
        open: state.expandedToolId === key,
      }),
      attrs: (state, part) => ({
        id: `${part.id}-detail-${part.key}`,
        "aria-labelledby": `${part.id}-tool-${part.key}`,
        "data-open": state.expandedToolId === part.key ? "" : undefined,
      }),
    }),
    pause: slot<{}, { paused: boolean; active: boolean }>({
      role: "button",
      focus: "native",
      state: (state) => ({
        paused: state.paused,
        active:
          state.phase === "listening" ||
          state.phase === "thinking" ||
          state.phase === "streaming",
      }),
      attrs: (state) => {
        const active =
          state.phase === "listening" ||
          state.phase === "thinking" ||
          state.phase === "streaming"
        return {
          type: "button",
          "aria-pressed": String(state.paused),
          "aria-disabled": active ? undefined : "true",
          "data-paused": state.paused ? "" : undefined,
          "data-disabled": active ? undefined : "",
        }
      },
      press: ({ api, store }, event) => {
        const phase = store.get().phase
        if (phase !== "listening" && phase !== "thinking" && phase !== "streaming") {
          return
        }
        api.togglePause({ event })
      },
    }),
    approve: slot<
      {},
      { holding: boolean; held: boolean; shortPressHint: boolean; available: boolean }
    >({
      role: "button",
      focus: "native",
      press: {
        none: "Activated by holding pointer, Space, or Enter via bindHold.",
      },
      state: (state) => ({
        holding: state.holding,
        held: state.held,
        shortPressHint: state.shortPressHint,
        available: state.phase === "approval",
      }),
      attrs: (state) => {
        const available = state.phase === "approval"
        return {
          type: "button",
          "aria-disabled": available ? undefined : "true",
          "data-charging": state.holding ? "" : undefined,
          "data-held": state.held ? "" : undefined,
          "data-hint": state.shortPressHint ? "hold" : undefined,
          "data-confirm-required": state.requiresConfirm ? "" : undefined,
          "data-disabled": available ? undefined : "",
        }
      },
      bind: (el, part) => {
        let rafId = 0
        let pressStart = 0
        let currentDelay = part.store.get().holdDelay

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

        const tick = () => {
          const duration = Math.max(1, part.store.get().holdDelay)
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
            disabled: () => part.store.get().phase !== "approval",
            onPress: () => {
              pressStart = performance.now()
              part.store.set({
                holding: true,
                held: false,
                shortPressHint: false,
              })
              setProgress(0)
              stopFrame()
              rafId = requestAnimationFrame(tick)
            },
            onHold: ({ event }) => {
              stopFrame()
              setProgress(1)
              part.store.set({ holding: false, held: true })
              part.api.approveStream({ event, reason: "hold-complete" })
            },
            onEnd: ({ held, canceled }) => {
              stopFrame()
              const shortPress = !held && !canceled
              part.store.set({
                holding: false,
                held: false,
                shortPressHint: shortPress,
              })
              setProgress(0)
              if (shortPress) {
                announce("Keep holding to approve action")
              }
            },
          })

        setProgress(0)
        let unbind = attach(currentDelay)

        const unsubscribe = part.store.subscribe(() => {
          const { holdDelay, phase } = part.store.get()
          if (phase !== "approval") {
            stopFrame()
            setProgress(0)
          }
          if (holdDelay !== currentDelay) {
            currentDelay = holdDelay
            stopFrame()
            unbind()
            unbind = attach(currentDelay)
          }
        })

        return () => {
          unsubscribe()
          stopFrame()
          unbind()
        }
      },
    }),
    reject: slot<{}, { available: boolean }>({
      role: "button",
      focus: "native",
      state: (state) => ({
        available: state.phase === "approval",
      }),
      attrs: (state) => {
        const available = state.phase === "approval"
        return {
          type: "button",
          "aria-disabled": available ? undefined : "true",
          "data-disabled": available ? undefined : "",
        }
      },
      press: ({ api, store }, event) => {
        if (store.get().phase !== "approval") return
        api.rejectStream({ event, reason: "reject" })
      },
    }),
    composer: slot({
      role: "group",
      attrs: (state) => ({
        "data-has-value": state.prompt.trim().length > 0 ? "" : undefined,
        "data-phase": state.phase,
      }),
      on: {
        keydown: (event, { api }) => {
          api.handleComposerKeydown(event)
        },
        input: (event, { api }) => {
          api.handleComposerInput(event)
        },
      },
    }),
  }),
  agent: {
    actions: [
      "runPrompt",
      "pauseStream",
      "resumeStream",
      "approveStream",
      "rejectStream",
      "setSpeed",
    ],
  },
})
