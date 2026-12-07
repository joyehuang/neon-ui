import {
  bindScrollPicker,
  createChange,
  createRovingFocus,
  createTypeahead,
  definePrimitive,
  isTypeaheadKey,
  labelOf,
  selects,
  type ChangeDetails,
  type RovingOrientation,
} from "@ui-sdk/core"

export type OrbitalWheelOption = {
  value: string
  label: string
  disabled?: boolean
}

export type OrbitalWheelChangeReason =
  | "item-press"
  | "list-navigation"
  | "scroll"
  | "imperative"

export type OrbitalWheelOptions = {
  value?: string
  defaultValue?: string
  items?: readonly OrbitalWheelOption[]
  orientation?: RovingOrientation
  loop?: boolean
  disabled?: boolean
  onValueChange?: (
    value: string,
    details: ChangeDetails<OrbitalWheelChangeReason>
  ) => void
}

type OrbitalWheelState = {
  value: string
  focused: string | null
  items: readonly OrbitalWheelOption[]
  orientation: RovingOrientation
  loop: boolean
  disabled: boolean
}

type WheelItemProps = {
  value: string
  disabled?: boolean
}

export const orbitalWheel = definePrimitive({
  name: "orbital-wheel",
  options: {
    value: "string",
    defaultValue: "string",
    items: "value",
    orientation: "string",
    loop: "boolean",
    disabled: "boolean",
    onValueChange: "callback",
  },
  controlled: ["value"],
  state: (options: OrbitalWheelOptions): OrbitalWheelState => ({
    value: options.value ?? options.defaultValue ?? options.items?.[0]?.value ?? "",
    focused: null,
    items: options.items ?? [],
    orientation: options.orientation ?? "vertical",
    loop: options.loop ?? false,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.items !== undefined ? { items: options.items } : {}),
    ...(options.orientation !== undefined ? { orientation: options.orientation } : {}),
    ...(options.loop !== undefined ? { loop: options.loop } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store
    const typeahead = createTypeahead()

    const roving = createRovingFocus<OrbitalWheelState, WheelItemProps>(context, {
      slot: "item",
      key: "focused",
      orientation: () => store.get().orientation,
      loop: () => store.get().loop,
      disabled: (item) => store.get().disabled || Boolean(item.props.disabled),
      focusable: (item) => !store.get().disabled && !item.props.disabled,
      preferred: (item) => item.key === store.get().value,
      claims: (state, item) => state.value === "" || item.key === state.value,
    })

    const allItems = (): { value: string; label: string }[] => {
      const fromData = store.get().items
      if (fromData.length > 0) {
        return fromData.map((item) => ({ value: item.value, label: item.label }))
      }
      return roving.items().map((item) => ({
        value: item.key,
        label: labelOf(item.el) || item.key,
      }))
    }

    const isItemDisabled = (val: string): boolean => {
      const fromData = store.get().items.find((item) => item.value === val)
      if (fromData) return Boolean(fromData.disabled)
      const props = context.props<WheelItemProps>("item", val)
      return Boolean(props?.disabled)
    }

    const select = (
      next: string,
      options?: { reason?: OrbitalWheelChangeReason; event?: Event }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const known = allItems()
      if (known.length > 0 && !known.some((item) => item.value === next)) {
        const list = known.map((item) => item.label).join(", ")
        throw new Error(`Unknown wheel item "${next}". Available: ${list}.`)
      }
      if (isItemDisabled(next)) return false
      if (next === state.value) return false
      const changed = change("value", next, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (changed) {
        roving.remember(next)
      }
      return changed
    }

    const setValue = (next: string): boolean =>
      select(next, { reason: "imperative" })

    const keydown = (event: KeyboardEvent) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(
        '[role="option"]'
      )
      if (!target) return

      if (event.key === " " || event.key === "Enter") {
        const val = target.getAttribute("data-value")
        if (val) {
          event.preventDefault()
          select(val, { reason: "item-press", event })
        }
        return
      }

      if (isTypeaheadKey(event) && (event.key !== " " || typeahead.active())) {
        const items = roving.items()
        const index = typeahead(
          event.key,
          items.map((item) => labelOf(item.el)),
          items.findIndex((item) => item.el === target)
        )
        if (index !== -1) {
          event.preventDefault()
          const match = items[index]
          roving.focus(match.key)
          select(match.key, { reason: "list-navigation", event })
        }
        return
      }

      const moved = roving.keydown(event, target)
      if (moved) {
        typeahead.reset()
        if (moved.key !== moved.from) {
          select(moved.key, { reason: "list-navigation", event })
        }
      }
    }

    return {
      roving,
      typeahead,
      allItems,
      select,
      setValue,
      keydown,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "listbox",
      keys: (state) =>
        state.orientation === "horizontal"
          ? ["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown", "typeahead"]
          : ["ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown", "typeahead"],
      attrs: (state) => ({
        "aria-orientation": state.orientation,
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-orientation": state.orientation,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { api }) => {
          api.keydown(event)
        },
      },
      bind: (el, part) => {
        const unbindPicker = bindScrollPicker(el, {
          orientation: part.store.get().orientation,
          onSelect: (index, details) => {
            const val =
              details.element.getAttribute("data-value") ??
              part.store.get().items[index]?.value
            if (!val) return
            part.api.select(val, { reason: "scroll", event: details.event })
          },
        })

        const doc = el.ownerDocument
        const dragThreshold = 3
        let activeDrag: {
          id: number
          isTouch: boolean
          vertical: boolean
          startCoord: number
          startScroll: number
          centers: number[]
          moved: boolean
        } | null = null

        const releaseCapture = (pointerId: number) => {
          try {
            if (el.hasPointerCapture?.(pointerId)) {
              el.releasePointerCapture(pointerId)
            }
          } catch {
          }
        }

        const measureCenters = (vertical: boolean, baseScroll: number): number[] => {
          const options = Array.from(
            el.querySelectorAll<HTMLElement>('[role="option"]')
          )
          const box = el.getBoundingClientRect()
          return options.map((opt) => {
            const rect = opt.getBoundingClientRect()
            const rel = vertical
              ? rect.top + rect.height / 2 - box.top
              : rect.left + rect.width / 2 - box.left
            return rel + baseScroll
          })
        }

        const writeScrollPosition = (vertical: boolean, next: number) => {
          const max = vertical
            ? Math.max(0, el.scrollHeight - el.clientHeight)
            : Math.max(0, el.scrollWidth - el.clientWidth)
          const clamped = Math.max(0, Math.min(max, next))
          if (vertical) {
            if (typeof el.scrollTo === "function") {
              el.scrollTo({ top: clamped, behavior: "instant" as ScrollBehavior })
            }
            if (el.scrollTop !== clamped) {
              el.scrollTop = clamped
            }
          } else {
            if (typeof el.scrollTo === "function") {
              el.scrollTo({ left: clamped, behavior: "instant" as ScrollBehavior })
            }
            if (el.scrollLeft !== clamped) {
              el.scrollLeft = clamped
            }
          }
          el.dispatchEvent(new Event("scroll"))
          return clamped
        }

        const settleTouchSelection = (
          event: Event,
          vertical: boolean,
          centers: number[]
        ) => {
          const options = Array.from(
            el.querySelectorAll<HTMLElement>('[role="option"]')
          )
          if (options.length === 0) return
          const box = el.getBoundingClientRect()
          const viewSize =
            (vertical ? el.clientHeight : el.clientWidth) ||
            (vertical ? box.height : box.width)
          const scrollPos = vertical ? el.scrollTop : el.scrollLeft
          const hasDistinctCenters =
            centers.length === options.length &&
            centers.length > 1 &&
            Math.abs(centers[centers.length - 1] - centers[0]) > 1
          let bestEl: HTMLElement | null = null
          let bestDist = Infinity
          if (hasDistinctCenters) {
            const at = scrollPos + viewSize / 2
            for (let i = 0; i < options.length; i++) {
              const opt = options[i]
              if (opt.getAttribute("aria-disabled") === "true") continue
              const dist = Math.abs(centers[i] - at)
              if (dist < bestDist) {
                bestDist = dist
                bestEl = opt
              }
            }
          } else {
            const step = 44
            const approx = Math.max(
              0,
              Math.min(options.length - 1, Math.round(scrollPos / step))
            )
            for (let d = 0; d < options.length; d++) {
              const fwd = options[approx + d]
              if (fwd && fwd.getAttribute("aria-disabled") !== "true") {
                bestEl = fwd
                break
              }
              const bwd = options[approx - d]
              if (bwd && bwd.getAttribute("aria-disabled") !== "true") {
                bestEl = bwd
                break
              }
            }
          }
          const val = bestEl?.getAttribute("data-value")
          if (val) {
            part.api.select(val, { reason: "scroll", event })
          }
        }

        const endDrag = (event?: Event, canceled = false) => {
          if (!activeDrag) return
          const current = activeDrag
          activeDrag = null
          doc.removeEventListener("pointermove", onPointerMove, true)
          doc.removeEventListener("pointerup", onPointerUp, true)
          doc.removeEventListener("pointercancel", onPointerCancel, true)
          el.removeEventListener("lostpointercapture", onLostCapture)
          el.removeAttribute("data-dragging")
          releaseCapture(current.id)
          if (current.isTouch && current.moved && !canceled && event) {
            settleTouchSelection(event, current.vertical, current.centers)
          }
        }

        const onPointerMove = (event: PointerEvent) => {
          if (!activeDrag || event.pointerId !== activeDrag.id) return
          if (!activeDrag.isTouch && event.pointerType === "mouse" && event.buttons === 0) {
            endDrag(event, false)
            return
          }
          const coord = activeDrag.vertical ? event.clientY : event.clientX
          const delta = coord - activeDrag.startCoord
          if (!activeDrag.moved) {
            if (Math.abs(delta) < dragThreshold) return
            activeDrag.moved = true
            el.setAttribute("data-dragging", "")
            try {
              el.setPointerCapture(event.pointerId)
            } catch {
            }
          }
          if (activeDrag.isTouch) {
            event.preventDefault()
            writeScrollPosition(
              activeDrag.vertical,
              activeDrag.startScroll - delta
            )
          }
        }

        const onPointerUp = (event: PointerEvent) => {
          if (!activeDrag || event.pointerId !== activeDrag.id) return
          endDrag(event, false)
        }

        const onPointerCancel = (event: PointerEvent) => {
          if (!activeDrag || event.pointerId !== activeDrag.id) return
          endDrag(event, true)
        }

        const onLostCapture = (event: Event) => {
          if (!activeDrag) return
          if (
            "pointerId" in event &&
            (event as PointerEvent).pointerId !== activeDrag.id
          ) {
            return
          }
          endDrag(event, true)
        }

        const onPointerDown = (event: PointerEvent) => {
          if (part.store.get().disabled || event.button !== 0 || activeDrag) {
            return
          }
          const vertical = part.store.get().orientation !== "horizontal"
          const startScroll = vertical ? el.scrollTop : el.scrollLeft
          activeDrag = {
            id: event.pointerId,
            isTouch: event.pointerType === "touch",
            vertical,
            startCoord: vertical ? event.clientY : event.clientX,
            startScroll,
            centers: measureCenters(vertical, startScroll),
            moved: false,
          }
          doc.addEventListener("pointermove", onPointerMove, true)
          doc.addEventListener("pointerup", onPointerUp, true)
          doc.addEventListener("pointercancel", onPointerCancel, true)
          el.addEventListener("lostpointercapture", onLostCapture)
        }

        el.addEventListener("pointerdown", onPointerDown)

        return () => {
          endDrag(undefined, true)
          el.removeEventListener("pointerdown", onPointerDown)
          unbindPicker()
        }
      },
    }),
    item: slot<WheelItemProps, { selected: boolean; disabled: boolean }>({
      role: "option",
      focus: "roving",
      props: {
        value: "string",
        disabled: "boolean",
      },
      selects: selects({
        value: ({ key }) => [key],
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
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-selected": String(selected),
          "aria-disabled": disabled ? "true" : undefined,
          "data-value": part.props.value,
          "data-selected": selected ? "" : undefined,
          "data-disabled": disabled ? "" : undefined,
        }
      },
      press: ({ key, api }, event) => {
        api.typeahead.reset()
        api.roving.focus(key)
        api.select(key, { reason: "item-press", event })
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: {
    actions: ["setValue"],
    closed: true,
    items: (api) => api.allItems(),
  },
})
