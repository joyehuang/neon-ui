import {
  announce,
  bindRepeat,
  bindScrollPicker,
  createChange,
  createController,
  createRovingFocus,
  createTypeahead,
  definePrimitive,
  elements,
  idPart,
  isTypeaheadKey,
  labelOf,
  selects,
  type ChangeDetails,
} from "@ui-sdk/core"
import type { DrumOption } from "./data"

export type DrumWheelChangeReason =
  | "item-press"
  | "list-navigation"
  | "scroll"
  | "increment-press"
  | "decrement-press"
  | "imperative"

export type DrumWheelController = {
  setValue: (
    value: string,
    options?: { event?: Event; reason?: DrumWheelChangeReason }
  ) => boolean
  stepUp: (event?: Event) => boolean
  stepDown: (event?: Event) => boolean
  focus: () => void
}

export function createDrumWheelController() {
  return createController<DrumWheelController>()
}

export type DrumWheelOptions = {
  value?: string
  defaultValue?: string
  onValueChange?: (
    value: string,
    details: ChangeDetails<DrumWheelChangeReason>
  ) => void
  label: string
  items: readonly DrumOption[]
  orientation?: "vertical" | "horizontal"
  loop?: boolean
  disabled?: boolean
  repeatDelay?: number
  repeatInterval?: number
  controller?: ReturnType<typeof createDrumWheelController>
}

type DrumWheelState = {
  value: string
  focused: string | null
  label: string
  items: readonly DrumOption[]
  orientation: "vertical" | "horizontal"
  loop: boolean
  disabled: boolean
  repeatDelay: number
  repeatInterval: number
}

function resolveOptionValue(
  items: readonly DrumOption[],
  candidate: string
): DrumOption | undefined {
  const exact = items.find((item) => item.value === candidate)
  if (exact) return exact
  const needle = candidate.trim().toLowerCase()
  return items.find(
    (item) =>
      item.value.toLowerCase() === needle ||
      item.label.toLowerCase() === needle ||
      item.secondary?.toLowerCase() === needle
  )
}

export const drumWheel = definePrimitive({
  name: "drum-wheel",
  options: {
    value: "string",
    defaultValue: "string",
    onValueChange: "callback",
    label: "string",
    items: "list",
    orientation: "string",
    loop: "boolean",
    disabled: "boolean",
    repeatDelay: "number",
    repeatInterval: "number",
    controller: "value",
  },
  controlled: ["value"],
  state: (options: DrumWheelOptions): DrumWheelState => {
    const items = options.items ?? []
    const firstEnabled = items.find((item) => !item.disabled)?.value ?? ""
    const initial = options.value ?? options.defaultValue ?? firstEnabled
    return {
      value: initial,
      focused: null,
      label: options.label ?? "Wheel",
      items,
      orientation: options.orientation ?? "vertical",
      loop: options.loop ?? false,
      disabled: options.disabled ?? false,
      repeatDelay: options.repeatDelay ?? 320,
      repeatInterval: options.repeatInterval ?? 75,
    }
  },
  sync: (options) => {
    const patch: Partial<DrumWheelState> = {}
    if (options.value !== undefined) patch.value = options.value
    if (options.label !== undefined) patch.label = options.label
    if (options.items !== undefined) patch.items = options.items
    if (options.orientation !== undefined) patch.orientation = options.orientation
    if (options.loop !== undefined) patch.loop = options.loop
    if (options.disabled !== undefined) patch.disabled = options.disabled
    if (options.repeatDelay !== undefined) patch.repeatDelay = options.repeatDelay
    if (options.repeatInterval !== undefined) {
      patch.repeatInterval = options.repeatInterval
    }
    return patch
  },
  api: (context) => {
    const { store } = context
    const change = createChange(context)
    const typeahead = createTypeahead()

    const roving = createRovingFocus<
      DrumWheelState,
      { value: string; label?: string; disabled?: boolean }
    >(context, {
      slot: "option",
      key: "focused",
      orientation: () => store.get().orientation,
      loop: () => store.get().loop,
      remember: true,
      disabled: (item) => store.get().disabled || Boolean(item.props.disabled),
      preferred: (item) => item.key === store.get().value,
      claims: (state, item) =>
        !item.props.disabled &&
        (state.value === "" || item.key === state.value),
    })

    const getBoundItems = (): readonly DrumOption[] => {
      const bound = elements<{
        value?: string
        label?: string
        disabled?: boolean
      }>(context, "option")
      if (bound.length > 0) {
        return bound.map((entry) => ({
          value: entry.key,
          label: entry.props.label || labelOf(entry.el) || entry.key,
          disabled: Boolean(entry.props.disabled),
        }))
      }
      return store.get().items
    }

    const enabledOptions = (): readonly DrumOption[] => {
      return getBoundItems().filter((item) => !item.disabled)
    }

    const commitValue = (
      rawValue: string,
      reason: DrumWheelChangeReason,
      event?: Event
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const matched = resolveOptionValue(getBoundItems(), rawValue)
      if (!matched || matched.disabled) return false
      if (matched.value === state.value) return true
      const ok = change("value", matched.value, { reason, event })
      if (ok) {
        roving.remember(matched.value)
        announce(`${state.label} ${matched.label}`, { priority: "polite" })
      }
      return ok
    }

    const findStepTarget = (delta: -1 | 1): DrumOption | undefined => {
      const state = store.get()
      if (state.disabled) return undefined
      const enabled = enabledOptions()
      if (enabled.length === 0) return undefined
      const currentIdx = enabled.findIndex((item) => item.value === state.value)
      if (currentIdx === -1) return enabled[0]
      const rawNext = currentIdx + delta
      if (state.loop) {
        const wrapped = ((rawNext % enabled.length) + enabled.length) % enabled.length
        return enabled[wrapped]
      }
      if (rawNext < 0 || rawNext >= enabled.length) return undefined
      return enabled[rawNext]
    }

    const stepBy = (
      delta: -1 | 1,
      event?: Event,
      explicitReason?: DrumWheelChangeReason
    ): boolean => {
      const target = findStepTarget(delta)
      if (!target) return false
      const reason =
        explicitReason ?? (delta > 0 ? "increment-press" : "decrement-press")
      return commitValue(target.value, reason, event)
    }

    const pageMove = (direction: -1 | 1, event: KeyboardEvent): boolean => {
      const enabled = enabledOptions()
      if (enabled.length === 0) return false
      const state = store.get()
      const currentIdx = Math.max(
        0,
        enabled.findIndex((item) => item.value === state.value)
      )
      const nextIdx = Math.max(
        0,
        Math.min(enabled.length - 1, currentIdx + direction * 5)
      )
      const target = enabled[nextIdx]
      if (!target) return false
      event.preventDefault()
      roving.focus(target.value)
      return commitValue(target.value, "list-navigation", event)
    }

    let pickerEl: HTMLElement | null = null
    let programmaticUntil = 0
    let pendingAlignRaf: number | null = null
    let glideRaf: number | null = null
    let syncTimer: ReturnType<typeof setTimeout> | null = null
    let lastSyncedValue = store.get().value

    const cancelGlide = () => {
      if (pendingAlignRaf !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(pendingAlignRaf)
        pendingAlignRaf = null
      }
      if (glideRaf !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(glideRaf)
        glideRaf = null
      }
      if (syncTimer !== null) {
        clearTimeout(syncTimer)
        syncTimer = null
      }
      pickerEl?.removeAttribute("data-programmatic-scroll")
    }

    const computeCenterScrollTop = (
      listEl: HTMLElement,
      targetValue: string
    ): number | null => {
      if (listEl.clientHeight <= 0) return null
      const bound = elements<{ value?: string }>(context, "option")
      const match = bound.find((entry) => entry.key === targetValue)
      if (!match) return null
      const optEl = match.el
      if (optEl.offsetHeight <= 0) return null
      const raw = optEl.offsetTop - (listEl.clientHeight - optEl.offsetHeight) / 2
      const maxScroll = Math.max(0, listEl.scrollHeight - listEl.clientHeight)
      return Math.max(0, Math.min(maxScroll, raw))
    }

    const runScrollGlide = (
      targetValue: string,
      animate: boolean,
      durationMs = 220
    ) => {
      const listEl = pickerEl
      if (!listEl) return
      const targetTop = computeCenterScrollTop(listEl, targetValue)
      if (targetTop === null) return

      const startTop = listEl.scrollTop
      const delta = targetTop - startTop

      if (!animate && Math.abs(delta) < 1) {
        return
      }

      cancelGlide()
      programmaticUntil = Date.now() + (animate ? durationMs + 700 : 32)

      const reduced =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches

      if (
        !animate ||
        reduced ||
        Math.abs(delta) < 1 ||
        typeof requestAnimationFrame !== "function"
      ) {
        listEl.setAttribute("data-programmatic-scroll", "")
        listEl.scrollTop = targetTop
        listEl.dispatchEvent(new Event("scroll"))
        syncTimer = setTimeout(() => {
          syncTimer = null
          listEl.removeAttribute("data-programmatic-scroll")
          listEl.scrollTop = targetTop
          listEl.dispatchEvent(new Event("scroll"))
        }, 48)
        return
      }

      listEl.setAttribute("data-programmatic-scroll", "")
      const startTime = performance.now()
      const step = (now: number) => {
        if (pickerEl !== listEl) {
          glideRaf = null
          return
        }
        const progress = Math.min(1, (now - startTime) / durationMs)
        const eased = 1 - (1 - progress) ** 3
        listEl.scrollTop = startTop + delta * eased
        listEl.dispatchEvent(new Event("scroll"))
        if (progress < 1) {
          glideRaf = requestAnimationFrame(step)
        } else {
          glideRaf = null
          listEl.scrollTop = targetTop
          listEl.dispatchEvent(new Event("scroll"))
          syncTimer = setTimeout(() => {
            syncTimer = null
            listEl.removeAttribute("data-programmatic-scroll")
            listEl.scrollTop = targetTop
            listEl.dispatchEvent(new Event("scroll"))
          }, 56)
        }
      }
      glideRaf = requestAnimationFrame(step)
    }

    const scheduleScrollSync = (targetValue: string, animate: boolean) => {
      const listEl = pickerEl
      if (!listEl || listEl.clientHeight <= 0) return
      cancelGlide()
      programmaticUntil = Date.now() + (animate ? 960 : 450)
      if (typeof requestAnimationFrame === "function") {
        pendingAlignRaf = requestAnimationFrame(() => {
          pendingAlignRaf = null
          runScrollGlide(targetValue, animate)
        })
      } else {
        runScrollGlide(targetValue, animate)
      }
    }

    const unsubscribeScrollSync = store.subscribe(() => {
      const nextValue = store.get().value
      if (nextValue === lastSyncedValue) return
      lastSyncedValue = nextValue
      scheduleScrollSync(nextValue, true)
    })

    context.onDestroy(() => {
      unsubscribeScrollSync()
      cancelGlide()
    })

    const api = {
      roving,
      getItems: () =>
        getBoundItems().map((item) => ({
          value: item.value,
          label: item.label,
        })),
      setValue: (
        value: string,
        options?: { event?: Event; reason?: DrumWheelChangeReason }
      ) => commitValue(value, options?.reason ?? "imperative", options?.event),
      stepUp: (event?: Event) => stepBy(-1, event, "imperative"),
      stepDown: (event?: Event) => stepBy(1, event, "imperative"),
      focus: () => roving.focus(),
      choose: (value: string, event?: Event) => {
        roving.focus(value)
        return commitValue(value, "item-press", event)
      },
      selectByIndex: (index: number, event?: Event) => {
        if (
          Date.now() < programmaticUntil ||
          pickerEl?.hasAttribute("data-programmatic-scroll")
        ) {
          return false
        }
        const list = getBoundItems()
        const target = list[index]
        if (!target || target.disabled) return false
        lastSyncedValue = target.value
        return commitValue(target.value, "scroll", event)
      },
      isStepDisabled: (delta: -1 | 1) => findStepTarget(delta) === undefined,
      step: (delta: -1 | 1, event?: Event) => stepBy(delta, event),
      handleListKeydown: (event: KeyboardEvent) => {
        if (event.defaultPrevented || store.get().disabled) return
        const targetEl = (event.target as HTMLElement | null)?.closest<HTMLElement>(
          '[role="option"]'
        )
        if (!targetEl) return

        const moved = roving.keydown(event, targetEl)
        if (moved) {
          typeahead.reset()
          commitValue(moved.key, "list-navigation", event)
          return
        }

        if (event.key === "PageUp") {
          typeahead.reset()
          pageMove(-1, event)
          return
        }
        if (event.key === "PageDown") {
          typeahead.reset()
          pageMove(1, event)
          return
        }

        if (event.key === "Enter" || (event.key === " " && !typeahead.active())) {
          const bound = elements<{ value?: string }>(context, "option")
          const matched = bound.find((entry) => entry.el === targetEl)
          if (matched) {
            event.preventDefault()
            commitValue(matched.key, "item-press", event)
          }
          return
        }

        if (isTypeaheadKey(event)) {
          const bound = elements<{ label?: string; disabled?: boolean }>(
            context,
            "option"
          ).filter((entry) => !entry.props.disabled)
          if (bound.length === 0) return
          const currentIdx = bound.findIndex((entry) => entry.el === targetEl)
          const labels = bound.map(
            (entry) => entry.props.label || labelOf(entry.el) || entry.key
          )
          const matchIdx = typeahead(event.key, labels, currentIdx)
          if (matchIdx !== -1) {
            event.preventDefault()
            const hit = bound[matchIdx]
            roving.focus(hit.key)
            commitValue(hit.key, "list-navigation", event)
          }
        }
      },
      bindPicker: (el: HTMLElement) => {
        pickerEl = el
        const markUserScroll = () => {
          programmaticUntil = 0
          cancelGlide()
        }
        el.addEventListener("pointerdown", markUserScroll, { passive: true })
        el.addEventListener("wheel", markUserScroll, { passive: true })
        el.addEventListener("touchstart", markUserScroll, { passive: true })

        const unbind = bindScrollPicker(el, {
          orientation: store.get().orientation,
          onSelect: (index, details) => api.selectByIndex(index, details.event),
        })

        const initialAlignRaf =
          typeof requestAnimationFrame === "function"
            ? requestAnimationFrame(() => {
                lastSyncedValue = store.get().value
                runScrollGlide(store.get().value, false)
              })
            : null

        return () => {
          if (
            initialAlignRaf !== null &&
            typeof cancelAnimationFrame === "function"
          ) {
            cancelAnimationFrame(initialAlignRaf)
          }
          cancelGlide()
          el.removeEventListener("pointerdown", markUserScroll)
          el.removeEventListener("wheel", markUserScroll)
          el.removeEventListener("touchstart", markUserScroll)
          if (pickerEl === el) pickerEl = null
          unbind()
        }
      },
      bindStepper: (el: HTMLElement, delta: -1 | 1) =>
        bindRepeat(el, {
          delay: store.get().repeatDelay,
          repeat: store.get().repeatInterval,
          disabled: () => api.isStepDisabled(delta),
          onStep: ({ event }) => {
            const moved = api.step(delta, event)
            return moved && !api.isStepDisabled(delta) ? undefined : false
          },
        }),
    }

    return api
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
      attrs: (state, { id }) => ({
        "aria-labelledby": `${id}-label`,
        "data-orientation": state.orientation,
        "data-disabled": state.disabled ? "" : undefined,
      }),
    }),
    label: slot({
      attrs: (_state, { id }) => ({
        id: `${id}-label`,
      }),
    }),
    listbox: slot({
      role: "listbox",
      keys: (state) => [
        ...(state.orientation === "horizontal"
          ? (["ArrowLeft", "ArrowRight"] as const)
          : (["ArrowUp", "ArrowDown"] as const)),
        "Home",
        "End",
        "PageUp",
        "PageDown",
        "typeahead",
      ],
      attrs: (state, { id }) => ({
        "aria-labelledby": `${id}-label`,
        "aria-orientation": state.orientation,
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-orientation": state.orientation,
      }),
      on: {
        keydown: (event, { api }) => api.handleListKeydown(event),
      },
      bind: (el, { api }) => api.bindPicker(el),
    }),
    option: slot<{ value: string; label?: string; disabled?: boolean }>({
      role: "option",
      focus: "roving",
      props: {
        value: "string",
        label: "string",
        disabled: "boolean",
      },
      selects: selects({
        value: ({ key }) => [key],
        focused: ({ key }) => [key, null],
      }),
      press: ({ key, api }, event) => {
        api.choose(key, event)
      },
      attrs: (state, part) => {
        const selected = state.value === part.key
        const isDisabled = state.disabled || Boolean(part.props.disabled)
        return {
          id: `${part.id}-option-${idPart(part.key)}`,
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-selected": String(selected),
          "aria-disabled": isDisabled ? "true" : undefined,
          "data-selected": selected ? "" : undefined,
          "data-disabled": isDisabled ? "" : undefined,
        }
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
    decrement: slot({
      role: "button",
      focus: "native",
      press: {
        none: "bindRepeat handles pointer, keyboard, and click stepping.",
      },
      attrs: (state, { api }) => {
        const isDisabled = api.isStepDisabled(-1)
        return {
          type: "button",
          "aria-label": `Previous ${state.label}`,
          "aria-disabled": isDisabled ? "true" : undefined,
          "data-disabled": isDisabled ? "" : undefined,
        }
      },
      bind: (el, { api }) => api.bindStepper(el, -1),
    }),
    increment: slot({
      role: "button",
      focus: "native",
      press: {
        none: "bindRepeat handles pointer, keyboard, and click stepping.",
      },
      attrs: (state, { api }) => {
        const isDisabled = api.isStepDisabled(1)
        return {
          type: "button",
          "aria-label": `Next ${state.label}`,
          "aria-disabled": isDisabled ? "true" : undefined,
          "data-disabled": isDisabled ? "" : undefined,
        }
      },
      bind: (el, { api }) => api.bindStepper(el, 1),
    }),
  }),
  agent: {
    actions: ["setValue", "stepUp", "stepDown"],
    closed: true,
    items: (api) => api.getItems(),
  },
})
