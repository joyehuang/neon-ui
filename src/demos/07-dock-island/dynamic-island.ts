import {
  animateIn,
  animateOut,
  bindRepeat,
  createChange,
  createRovingFocus,
  definePrimitive,
  selects,
  type ChangeDetails,
} from "@ui-sdk/core"
import type { IslandMode } from "./data"

// "mode-collapse" and "step-repeat" are domain-specific reasons beyond ReasonVocabulary.
export type DynamicIslandChangeReason =
  | "item-press"
  | "list-navigation"
  | "escape-key"
  | "imperative"
  | "mode-collapse"
  | "step-repeat"

export type DynamicIslandModeItem = {
  value: IslandMode
  label: string
  disabled?: boolean
}

export type DynamicIslandOptions = {
  value?: IslandMode
  defaultValue?: IslandMode
  onValueChange?: (
    value: IslandMode,
    details: ChangeDetails<DynamicIslandChangeReason>
  ) => void
  volume?: number
  defaultVolume?: number
  onVolumeChange?: (
    volume: number,
    details: ChangeDetails<DynamicIslandChangeReason>
  ) => void
  minVolume?: number
  maxVolume?: number
  volumeStep?: number
  locked?: boolean
  modes?: DynamicIslandModeItem[]
  disabled?: boolean
}

type DynamicIslandState = {
  value: IslandMode
  exiting: IslandMode | null
  focused: string | null
  volume: number
  minVolume: number
  maxVolume: number
  volumeStep: number
  locked: boolean
  modes: DynamicIslandModeItem[]
  disabled: boolean
}

type ModeTabProps = {
  value: IslandMode
  disabled?: boolean
}

type PanelProps = {
  value: IslandMode
}

type StepProps = {
  value: "up" | "down"
}

const DEFAULT_MODES: DynamicIslandModeItem[] = [
  { value: "compact", label: "Pill" },
  { value: "audio-wave", label: "Equalizer" },
  { value: "deploy-progress", label: "Rollout" },
  { value: "agent-copilot", label: "Sentinel" },
]

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))

export const dynamicIsland = definePrimitive({
  name: "dynamic-island",
  options: {
    value: "string",
    defaultValue: "string",
    onValueChange: "callback",
    volume: "number",
    defaultVolume: "number",
    onVolumeChange: "callback",
    minVolume: "number",
    maxVolume: "number",
    volumeStep: "number",
    locked: "boolean",
    modes: "list",
    disabled: "boolean",
  },
  controlled: ["value", "volume"],
  state: (options: DynamicIslandOptions): DynamicIslandState => ({
    value: options.value ?? options.defaultValue ?? "compact",
    exiting: null,
    focused: null,
    volume: clamp(
      options.volume ?? options.defaultVolume ?? 68,
      options.minVolume ?? 0,
      options.maxVolume ?? 100
    ),
    minVolume: options.minVolume ?? 0,
    maxVolume: options.maxVolume ?? 100,
    volumeStep: options.volumeStep ?? 4,
    locked: options.locked ?? false,
    modes: options.modes ?? DEFAULT_MODES,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.volume !== undefined ? { volume: options.volume } : {}),
    ...(options.minVolume !== undefined ? { minVolume: options.minVolume } : {}),
    ...(options.maxVolume !== undefined ? { maxVolume: options.maxVolume } : {}),
    ...(options.volumeStep !== undefined
      ? { volumeStep: options.volumeStep }
      : {}),
    ...(options.locked !== undefined ? { locked: options.locked } : {}),
    ...(options.modes !== undefined ? { modes: options.modes } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    const roving = createRovingFocus<DynamicIslandState, ModeTabProps>(context, {
      slot: "mode",
      key: "focused",
      orientation: () => "horizontal",
      loop: () => true,
      disabled: (item) => store.get().disabled || !!item.props.disabled,
      preferred: (item) => item.key === store.get().value,
      claims: (state, item) => item.key === state.value,
    })

    const allItems = (): { value: string; label: string }[] =>
      store.get().modes.map((mode) => ({
        value: mode.value,
        label: mode.label,
      }))

    const resolveMode = (candidate: string): IslandMode => {
      const modes = store.get().modes
      const exact = modes.find((m) => m.value === candidate)
      if (exact) return exact.value
      const lower = candidate.trim().toLowerCase()
      const byLabel = modes.find((m) => m.label.trim().toLowerCase() === lower)
      if (byLabel) return byLabel.value
      throw new Error(
        `Unknown Dynamic Island mode "${candidate}". Modes: ${modes.map((m) => m.label).join(", ")}.`
      )
    }

    const setValue = (
      mode: string,
      options?: { event?: Event; reason?: DynamicIslandChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const resolved = resolveMode(mode)
      const modeItem = state.modes.find((m) => m.value === resolved)
      if (modeItem?.disabled) return false
      const prev = state.value
      if (prev === resolved) return true
      const accepted = change("value", resolved, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        roving.remember(resolved)
        if (state.exiting === resolved) {
          store.set({ exiting: null })
        } else if (prev !== resolved && context.element("panel", prev)) {
          store.set({ exiting: prev })
        }
      }
      return accepted
    }

    const collapse = (options?: {
      event?: Event
      reason?: DynamicIslandChangeReason
    }): boolean => {
      const accepted = setValue("compact", {
        event: options?.event,
        reason: options?.reason ?? "mode-collapse",
      })
      if (accepted && options?.reason === "escape-key") {
        roving.focus("compact")
      }
      return accepted
    }

    const setVolume = (
      next: number,
      options?: { event?: Event; reason?: DynamicIslandChangeReason }
    ): boolean => {
      const { minVolume, maxVolume, disabled, locked } = store.get()
      if (disabled || locked) return false
      if (typeof next !== "number" || Number.isNaN(next)) {
        throw new Error(`Volume must be a number between ${minVolume} and ${maxVolume}.`)
      }
      const clamped = clamp(Math.round(next), minVolume, maxVolume)
      return change("volume", clamped, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const stepVolume = (
      delta: number,
      options?: { event?: Event; reason?: DynamicIslandChangeReason }
    ): boolean => setVolume(store.get().volume + delta, options)

    const finishExit = (key: IslandMode) => {
      if (store.get().exiting === key) {
        store.set({ exiting: null })
      }
    }

    return {
      roving,
      allItems,
      setValue,
      collapse,
      setVolume,
      stepVolume,
      finishExit,
      keydownMode(event: KeyboardEvent, el: HTMLElement, key: IslandMode) {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault()
          setValue(key, { event, reason: "item-press" })
          return
        }
        const moved = roving.keydown(event, el)
        if (moved && moved.key !== moved.from) {
          setValue(moved.key as IslandMode, { event, reason: "list-navigation" })
        }
      },
      keydownRoot(event: KeyboardEvent) {
        if (event.key === "Escape" && store.get().value !== "compact") {
          event.preventDefault()
          collapse({ event, reason: "escape-key" })
        }
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "data-mode": state.value,
        "data-expanded": state.value !== "compact" ? "" : undefined,
        "data-locked": state.locked ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { api }) => {
          api.keydownRoot(event)
        },
      },
      bind: (el, { store }) => {
        const writeVars = () => {
          const { volume, minVolume, maxVolume } = store.get()
          const pct =
            maxVolume > minVolume
              ? ((volume - minVolume) / (maxVolume - minVolume)) * 100
              : 0
          el.style.setProperty("--island-volume", `${pct.toFixed(1)}%`)
          el.style.setProperty("--island-gain", (pct / 100).toFixed(3))
        }
        writeVars()
        return store.subscribe(writeVars)
      },
    }),
    tablist: slot({
      role: "tablist",
      keys: {
        none: "Each Dynamic Island mode tab handles horizontal arrow keys, Home, and End.",
      },
      attrs: () => ({
        "aria-orientation": "horizontal",
      }),
    }),
    mode: slot<ModeTabProps, { selected: boolean; disabled: boolean }>({
      role: "tab",
      focus: "roving",
      props: {
        value: "string",
        disabled: "boolean",
      },
      selects: selects({
        value: ({ key }) => [key as IslandMode],
        focused: ({ key }) => [key, null],
      }),
      state: (state, part) => ({
        selected: state.value === part.key,
        disabled: state.disabled || Boolean(part.props.disabled),
      }),
      attrs: (state, part) => {
        const selected = state.value === part.key
        const disabled = state.disabled || Boolean(part.props.disabled)
        return {
          type: "button",
          id: `${part.id}-mode-${part.key}`,
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-selected": String(selected),
          "aria-controls": `${part.id}-panel-${part.key}`,
          "aria-disabled": disabled ? "true" : undefined,
          "data-selected": selected ? "" : undefined,
          "data-disabled": disabled ? "" : undefined,
          "data-mode": part.key,
        }
      },
      press: ({ key, api, props }, event) => {
        if (props.disabled) return
        api.roving.focus(key)
        api.setValue(key as IslandMode, { event, reason: "item-press" })
      },
      on: {
        keydown: (event, { el, key, api }) => {
          if (el) api.keydownMode(event, el, key as IslandMode)
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
    panel: slot<PanelProps, { open: boolean; exiting: boolean }>({
      role: "tabpanel",
      props: {
        value: "string",
      },
      present: (state, { key }) => state.value === key || state.exiting === key,
      selects: selects({
        value: ({ key }) => [key as IslandMode],
        exiting: ({ key }) => [key as IslandMode, null],
      }),
      state: (state, { key }) => ({
        open: state.value === key,
        exiting: state.value !== key && state.exiting === key,
      }),
      attrs: (state, part) => {
        const open = state.value === part.key
        return {
          id: `${part.id}-panel-${part.key}`,
          "aria-labelledby": `${part.id}-mode-${part.key}`,
          "data-mode": part.key,
          "data-open": open ? "" : undefined,
          "data-closed": open ? undefined : "",
          // Keep exiting panels invisible to the agent bridge during exit morphs.
          "data-agent-hidden": open ? undefined : "",
        }
      },
      bind: (el, { api, key, store }) => {
        let stopAnim = animateIn(el)
        let exitingNow = false
        const unsub = store.subscribe(() => {
          const { value, exiting } = store.get()
          if (value !== key && exiting === key && !exitingNow) {
            exitingNow = true
            stopAnim()
            stopAnim = animateOut(el, () => api.finishExit(key as IslandMode))
          } else if (value === key) {
            el.inert = false
            el.removeAttribute("data-ending-style")
            if (exitingNow) {
              exitingNow = false
              stopAnim()
              stopAnim = animateIn(el)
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
    step: slot<StepProps, { direction: "up" | "down"; atBound: boolean; disabled: boolean }>({
      role: "button",
      focus: "native",
      press: {
        none: "bindRepeat manages tap, keyboard, and hold-to-repeat stepping.",
      },
      props: {
        value: "string",
      },
      state: (state, { props }) => {
        const atBound =
          props.value === "down"
            ? state.volume <= state.minVolume
            : state.volume >= state.maxVolume
        return {
          direction: props.value,
          atBound,
          disabled: state.disabled || state.locked || atBound,
        }
      },
      attrs: (state, { props }) => {
        const atBound =
          props.value === "down"
            ? state.volume <= state.minVolume
            : state.volume >= state.maxVolume
        const unavailable = state.disabled || state.locked || atBound
        return {
          type: "button",
          "aria-disabled": unavailable ? "true" : undefined,
          "data-direction": props.value,
          "data-at-bound": atBound ? "" : undefined,
          "data-disabled": unavailable ? "" : undefined,
        }
      },
      bind: (el, { api, props, store }) =>
        bindRepeat(el, {
          delay: 320,
          repeat: 65,
          disabled: () => store.get().disabled || store.get().locked,
          onStep: ({ event, count }) => {
            const { volume, volumeStep } = store.get()
            const base = props.value === "down" ? -volumeStep : volumeStep
            const mult = count >= 8 ? 2 : 1
            api.stepVolume(base * mult, { event, reason: "step-repeat" })
            return store.get().volume !== volume
          },
        }),
    }),
  }),
  agent: {
    actions: ["setValue", "collapse", "setVolume", "stepVolume"],
    closed: true,
    reveals: true,
    items: (api) => api.allItems(),
  },
})
