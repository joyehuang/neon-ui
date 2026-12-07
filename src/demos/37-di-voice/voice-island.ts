import {
  announce,
  bindHold,
  createChange,
  createController,
  createRovingFocus,
  definePrimitive,
  dispatch,
  isRTL,
  selects,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  getVoicePreset,
  resolveVoicePreset,
  VOICE_PRESETS,
  VOICE_TIMING,
  type VoicePhase,
  type VoicePreset,
  type VoicePresetId,
} from "./data"

export type VoiceIslandReason =
  | "trigger-press"
  | "hold-complete"
  | "hold-start"
  | "hold-cancel"
  | "item-press"
  | "execute"
  | "reset"
  | "escape-key"
  | "play-demo"
  | "stop-demo"
  | "demo"
  | "timeout"
  | "imperative"

export type VoiceIslandController = {
  startListening: (
    presetOrOpts?: string | { event?: Event; reason?: VoiceIslandReason }
  ) => boolean
  selectPreset: (
    preset: string,
    opts?: { event?: Event; reason?: VoiceIslandReason }
  ) => boolean
  executeCommand: (opts?: {
    event?: Event
    reason?: VoiceIslandReason
  }) => boolean
  reset: (opts?: { event?: Event; reason?: VoiceIslandReason }) => boolean
  playDemo: (opts?: { event?: Event; reason?: VoiceIslandReason }) => boolean
  stopDemo: (opts?: { event?: Event; reason?: VoiceIslandReason }) => boolean
}

export function createVoiceIslandController() {
  return createController<VoiceIslandController>()
}

export type VoiceIslandOptions = {
  phase?: VoicePhase
  defaultPhase?: VoicePhase
  onPhaseChange?: (
    phase: VoicePhase,
    details: ChangeDetails<VoiceIslandReason>
  ) => void
  presetId?: VoicePresetId
  defaultPresetId?: VoicePresetId
  onPresetChange?: (
    presetId: VoicePresetId,
    details: ChangeDetails<VoiceIslandReason>
  ) => void
  holdDelay?: number
  wordIntervalMs?: number
  onExecute?: (
    preset: VoicePreset,
    details: ChangeDetails<VoiceIslandReason>
  ) => void
  disabled?: boolean
  controller?: ReturnType<typeof createVoiceIslandController>
}

export type VoiceIslandState = {
  phase: VoicePhase
  presetId: VoicePresetId
  visibleWords: number
  demoPlaying: boolean
  holding: boolean
  held: boolean
  dispatchCount: number
  lastRunId: string | null
  focusedPreset: string | null
  holdDelay: number
  wordIntervalMs: number
  disabled: boolean
}

type PresetSlotProps = {
  value: VoicePresetId
}

export const voiceIsland = definePrimitive({
  name: "voice-island",
  options: {
    phase: "string",
    defaultPhase: "string",
    onPhaseChange: "callback",
    presetId: "string",
    defaultPresetId: "string",
    onPresetChange: "callback",
    holdDelay: "number",
    wordIntervalMs: "number",
    onExecute: "callback",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["phase", "presetId"],
  state: (options: VoiceIslandOptions): VoiceIslandState => {
    const presetId = options.presetId ?? options.defaultPresetId ?? "deploy-canary"
    const phase = options.phase ?? options.defaultPhase ?? "dormant"
    const preset = getVoicePreset(presetId)
    return {
      phase,
      presetId,
      visibleWords:
        phase === "parsed" || phase === "dispatched" ? preset.words.length : 0,
      demoPlaying: false,
      holding: false,
      held: false,
      dispatchCount: 0,
      lastRunId: phase === "dispatched" ? preset.runId : null,
      focusedPreset: null,
      holdDelay: options.holdDelay ?? VOICE_TIMING.holdDelayMs,
      wordIntervalMs: options.wordIntervalMs ?? VOICE_TIMING.wordStepMs,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => ({
    ...(options.phase !== undefined ? { phase: options.phase } : {}),
    ...(options.presetId !== undefined ? { presetId: options.presetId } : {}),
    ...(options.holdDelay !== undefined ? { holdDelay: options.holdDelay } : {}),
    ...(options.wordIntervalMs !== undefined
      ? { wordIntervalMs: options.wordIntervalMs }
      : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const { store } = context
    const timers = new Set<ReturnType<typeof setTimeout>>()
    let destroyed = false

    const clearTimers = () => {
      for (const timer of timers) {
        clearTimeout(timer)
      }
      timers.clear()
    }

    const schedule = (fn: () => void, ms: number) => {
      if (destroyed) return
      const timer = setTimeout(() => {
        timers.delete(timer)
        if (!destroyed) fn()
      }, Math.max(0, ms))
      timers.add(timer)
    }

    context.onDestroy(() => {
      destroyed = true
      clearTimers()
    })

    const roving = createRovingFocus<VoiceIslandState, PresetSlotProps>(
      context,
      {
        slot: "preset",
        key: "focusedPreset",
        orientation: () => "horizontal",
        loop: () => true,
        disabled: () => store.get().disabled,
        preferred: (item) => item.key === store.get().presetId,
        claims: (state, item) => item.key === state.presetId,
      }
    )

    const setPhase = (
      nextPhase: VoicePhase,
      opts?: { event?: Event; reason?: VoiceIslandReason }
    ): boolean => {
      if (store.get().phase === nextPhase) return true
      return change("phase", nextPhase, {
        reason: opts?.reason ?? "imperative",
        event: opts?.event,
      })
    }

    const streamWords = (
      preset: VoicePreset,
      opts: {
        leadMs: number
        reason: VoiceIslandReason
        event?: Event
        onParsed?: () => void
      }
    ): boolean => {
      clearTimers()
      store.set({ visibleWords: 0 })
      const accepted = setPhase("listening", {
        reason: opts.reason,
        event: opts.event,
      })
      if (!accepted) return false

      const stepMs = Math.max(16, store.get().wordIntervalMs)
      schedule(() => {
        const entered = setPhase("transcribing", { reason: "timeout" })
        if (!entered) return
        preset.words.forEach((_word, index) => {
          const wordNumber = index + 1
          schedule(() => {
            store.set({ visibleWords: wordNumber })
            if (wordNumber === preset.words.length) {
              schedule(() => {
                const parsedOk = setPhase("parsed", { reason: "timeout" })
                if (parsedOk) {
                  announce(
                    `Parsed ${preset.tokens.length} command tokens for ${preset.shortLabel}`
                  )
                  opts.onParsed?.()
                }
              }, VOICE_TIMING.parseSettleMs)
            }
          }, index * stepMs)
        })
      }, opts.leadMs)

      return true
    }

    const resolveOrThrow = (candidate: string): VoicePreset => {
      if (typeof candidate !== "string") {
        throw new Error(
          'Preset must be one of: "deploy-canary", "squash-commits", "rollback-staging".'
        )
      }
      const match = resolveVoicePreset(candidate)
      if (!match) {
        throw new Error(
          `Unknown voice preset "${candidate}". Choose deploy-canary, squash-commits, or rollback-staging.`
        )
      }
      return match
    }

    const startListening = (
      presetOrOpts?: string | { event?: Event; reason?: VoiceIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false

      let preset = getVoicePreset(state.presetId)
      let event: Event | undefined
      let reason: VoiceIslandReason = "imperative"

      if (typeof presetOrOpts === "string") {
        preset = resolveOrThrow(presetOrOpts)
        if (state.presetId !== preset.id) {
          const presetOk = change("presetId", preset.id, { reason: "imperative" })
          if (!presetOk) return false
          roving.remember(preset.id)
        }
      } else if (presetOrOpts) {
        event = presetOrOpts.event
        reason = presetOrOpts.reason ?? "imperative"
      }

      store.set({ demoPlaying: false, holding: false })
      announce(`Listening for voice command: ${preset.shortLabel}`)
      return streamWords(preset, {
        leadMs: VOICE_TIMING.listenLeadMs,
        reason,
        event,
      })
    }

    const selectPreset = (
      candidate: string,
      opts?: { event?: Event; reason?: VoiceIslandReason }
    ): boolean => {
      if (store.get().disabled) return false
      const preset = resolveOrThrow(candidate)
      const reason = opts?.reason ?? "item-press"
      store.set({ demoPlaying: false, holding: false, held: false })
      if (store.get().presetId !== preset.id) {
        const presetOk = change("presetId", preset.id, {
          reason,
          event: opts?.event,
        })
        if (!presetOk) return false
      }
      roving.remember(preset.id)
      announce(`Selected voice preset: ${preset.utterance}`)
      return streamWords(preset, {
        leadMs: VOICE_TIMING.listenLeadMs,
        reason,
        event: opts?.event,
      })
    }

    const executeCommand = (opts?: {
      event?: Event
      reason?: VoiceIslandReason
      fromDemo?: boolean
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (
        state.phase !== "listening" &&
        state.phase !== "transcribing" &&
        state.phase !== "parsed"
      ) {
        return false
      }
      const preset = getVoicePreset(state.presetId)
      if (!opts?.fromDemo) {
        clearTimers()
        store.set({ demoPlaying: false })
      }
      store.set({
        visibleWords: preset.words.length,
        holding: false,
        held: false,
      })
      const reason = opts?.reason ?? "execute"
      const accepted = setPhase("dispatched", {
        reason,
        event: opts?.event,
      })
      if (!accepted) return false

      store.set({
        dispatchCount: store.get().dispatchCount + 1,
        lastRunId: preset.runId,
      })
      dispatch(context, "onExecute", preset, {
        reason,
        event: opts?.event,
      })
      announce(`${preset.receiptTitle}: ${preset.receiptDetail}`)
      return true
    }

    const reset = (opts?: {
      event?: Event
      reason?: VoiceIslandReason
    }): boolean => {
      clearTimers()
      store.set({
        demoPlaying: false,
        visibleWords: 0,
        holding: false,
        held: false,
      })
      const reason = opts?.reason ?? "reset"
      const accepted = setPhase("dormant", {
        reason,
        event: opts?.event,
      })
      if (accepted && reason === "escape-key") {
        context.element("trigger")?.focus()
      }
      if (accepted) {
        announce("Voice island returned to dormant orb")
      }
      return accepted
    }

    const stopDemo = (opts?: {
      event?: Event
      reason?: VoiceIslandReason
    }): boolean => {
      clearTimers()
      const wasPlaying = store.get().demoPlaying
      store.set({
        demoPlaying: false,
        visibleWords: 0,
        holding: false,
        held: false,
      })
      const accepted = setPhase("dormant", {
        reason: opts?.reason ?? "stop-demo",
        event: opts?.event,
      })
      if (wasPlaying && accepted) {
        announce("Voice demo stopped")
      }
      return accepted
    }

    const playDemo = (opts?: {
      event?: Event
      reason?: VoiceIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      clearTimers()
      const preset = getVoicePreset(state.presetId)
      store.set({
        demoPlaying: true,
        visibleWords: 0,
        holding: false,
        held: false,
      })
      const startReason = opts?.reason ?? "play-demo"
      const needsOrbPause = state.phase !== "dormant"
      if (needsOrbPause) {
        setPhase("dormant", { reason: startReason, event: opts?.event })
      }
      announce(`Playing fluid voice demo: ${preset.shortLabel}`)

      schedule(() => {
        if (!store.get().demoPlaying) return
        streamWords(preset, {
          leadMs: VOICE_TIMING.demoListenMs,
          reason: "demo",
          onParsed: () => {
            if (!store.get().demoPlaying) return
            schedule(() => {
              if (!store.get().demoPlaying) return
              executeCommand({ reason: "demo", fromDemo: true })
              schedule(() => {
                if (!store.get().demoPlaying) return
                store.set({ demoPlaying: false, visibleWords: 0 })
                setPhase("dormant", { reason: "demo" })
                announce("Voice demo completed")
              }, VOICE_TIMING.demoDispatchedHoldMs)
            }, VOICE_TIMING.demoParsedHoldMs)
          },
        })
      }, needsOrbPause ? VOICE_TIMING.demoOrbLeadMs : 80)

      return true
    }

    const beginHoldPreview = (event: Event) => {
      if (store.get().disabled) return
      clearTimers()
      store.set({
        demoPlaying: false,
        holding: true,
        held: false,
        visibleWords: 0,
      })
      setPhase("listening", { reason: "hold-start", event })
    }

    const completeHold = (event: Event) => {
      store.set({ holding: false, held: true })
      startListening({ event, reason: "hold-complete" })
    }

    const endHold = (held: boolean, canceled: boolean, event: Event) => {
      store.set({ holding: false })
      if (canceled) {
        store.set({ held: false })
        if (
          store.get().phase === "listening" &&
          store.get().visibleWords === 0
        ) {
          setPhase("dormant", { reason: "hold-cancel", event })
        }
        return
      }
      if (!held) {
        store.set({ held: false })
      }
    }

    const cyclePreset = (
      delta: 1 | -1,
      opts?: { event?: Event; reason?: VoiceIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const currentIndex = VOICE_PRESETS.findIndex(
        (preset) => preset.id === state.presetId
      )
      const baseIndex = currentIndex >= 0 ? currentIndex : 0
      const nextIndex =
        (baseIndex + delta + VOICE_PRESETS.length) % VOICE_PRESETS.length
      const nextPreset = VOICE_PRESETS[nextIndex]
      const accepted = change("presetId", nextPreset.id, {
        reason: opts?.reason ?? "item-press",
        event: opts?.event,
      })
      if (accepted) {
        roving.remember(nextPreset.id)
      }
      return accepted
    }

    return {
      roving,
      clearTimers,
      cyclePreset,
      startListening,
      selectPreset,
      executeCommand,
      reset,
      playDemo,
      stopDemo,
      beginHoldPreview,
      completeHold,
      endHold,
    }
  },
  slots: (slot) => ({
    root: slot<{}, VoiceIslandState>({
      role: "region",
      state: (state) => ({ ...state }),
      attrs: (state) => ({
        "data-phase": state.phase,
        "data-preset": state.presetId,
        "data-word-count": String(state.visibleWords),
        "data-demo-playing": state.demoPlaying ? "" : undefined,
        "data-holding": state.holding ? "" : undefined,
        "data-held": state.held ? "" : undefined,
        "data-dispatched": state.phase === "dispatched" ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { api, store }) => {
          if (event.key !== "Escape") return
          const state = store.get()
          if (
            state.phase === "dormant" &&
            !state.demoPlaying &&
            !state.holding
          ) {
            return
          }
          event.preventDefault()
          api.reset({ event, reason: "escape-key" })
        },
      },
      bind: (_el, part) => () => {
        part.api.clearTimers()
      },
    }),
    island: slot<{}, { phase: VoicePhase; presetId: VoicePresetId }>({
      state: (state) => ({
        phase: state.phase,
        presetId: state.presetId,
      }),
      attrs: (state) => ({
        "data-phase": state.phase,
        "data-preset": state.presetId,
        "data-demo-playing": state.demoPlaying ? "" : undefined,
        "data-holding": state.holding ? "" : undefined,
      }),
    }),
    wave: slot<{}, { phase: VoicePhase; visibleWords: number }>({
      state: (state) => ({
        phase: state.phase,
        visibleWords: state.visibleWords,
      }),
      attrs: (state) => ({
        "data-phase": state.phase,
        "data-word-count": String(state.visibleWords),
      }),
    }),
    trigger: slot<
      {},
      { holding: boolean; held: boolean; active: boolean; disabled: boolean }
    >({
      role: "button",
      focus: "native",
      state: (state) => ({
        holding: state.holding,
        held: state.held,
        active:
          state.phase === "listening" || state.phase === "transcribing",
        disabled: state.disabled,
      }),
      attrs: (state) => {
        const active =
          state.phase === "listening" || state.phase === "transcribing"
        return {
          type: "button",
          "aria-pressed": String(active || state.holding),
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-holding": state.holding ? "" : undefined,
          "data-held": state.held ? "" : undefined,
          "data-active": active ? "" : undefined,
          "data-phase": state.phase,
        }
      },
      press: ({ api }, event) => {
        api.startListening({ event, reason: "trigger-press" })
      },
      on: {
        keydown: (event, { el, api }) => {
          if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return
          event.preventDefault()
          const rtl = el ? isRTL(el) : false
          const forward = event.key === "ArrowRight" ? !rtl : rtl
          api.cyclePreset(forward ? 1 : -1, { event, reason: "item-press" })
        },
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
            disabled: () => part.store.get().disabled,
            onPress: ({ event }) => {
              pressStart = performance.now()
              part.api.beginHoldPreview(event)
              setProgress(0)
              stopFrame()
              rafId = requestAnimationFrame(tick)
            },
            onHold: ({ event }) => {
              stopFrame()
              setProgress(1)
              part.api.completeHold(event)
            },
            onEnd: ({ held, canceled, event }) => {
              stopFrame()
              setProgress(0)
              part.api.endHold(held, canceled, event)
            },
          })

        setProgress(0)
        let unbind = attach(currentDelay)

        const unsubscribe = part.store.subscribe(() => {
          const { holdDelay, holding } = part.store.get()
          if (!holding) {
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
    presets: slot({
      role: "toolbar",
      keys: {
        none: "Preset buttons handle horizontal roving focus with ArrowLeft, ArrowRight, Home, and End.",
      },
      attrs: () => ({
        "aria-orientation": "horizontal",
      }),
    }),
    preset: slot<PresetSlotProps, { active: boolean; disabled: boolean }>({
      role: "button",
      focus: "roving",
      props: {
        value: "string",
      },
      selects: selects({
        presetId: ({ key }) => [key as VoicePresetId],
        focusedPreset: ({ key }) => [key, null],
      }),
      state: (state, part) => ({
        active: state.presetId === part.key,
        disabled: state.disabled,
      }),
      attrs: (state, part) => {
        const active = state.presetId === part.key
        return {
          type: "button",
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-pressed": String(active),
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-active": active ? "" : undefined,
          "data-preset": part.key,
        }
      },
      press: ({ key, api }, event) => {
        api.roving.focus(key)
        api.selectPreset(key, { event, reason: "item-press" })
      },
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.roving.keydown(event, el)
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
    transcript: slot<{}, { phase: VoicePhase; visibleWords: number }>({
      role: "status",
      state: (state) => ({
        phase: state.phase,
        visibleWords: state.visibleWords,
      }),
      attrs: (state) => ({
        "aria-live": "polite",
        "aria-atomic": "false",
        "data-phase": state.phase,
        "data-word-count": String(state.visibleWords),
      }),
    }),
    tokens: slot<{}, { phase: VoicePhase }>({
      state: (state) => ({ phase: state.phase }),
      attrs: (state) => ({
        "data-phase": state.phase,
      }),
    }),
    receipt: slot<{}, { dispatched: boolean; runId: string | null }>({
      role: "status",
      present: (state) => state.phase === "dispatched",
      state: (state) => ({
        dispatched: state.phase === "dispatched",
        runId: state.lastRunId,
      }),
      attrs: (state) => ({
        "aria-live": "polite",
        "data-phase": state.phase,
        "data-run-id": state.lastRunId ?? undefined,
      }),
    }),
  }),
  agent: {
    actions: [
      "startListening",
      "selectPreset",
      "executeCommand",
      "reset",
      "playDemo",
      "stopDemo",
    ],
    items: () =>
      VOICE_PRESETS.map((preset) => ({
        value: preset.id,
        label: preset.utterance,
      })),
  },
})
