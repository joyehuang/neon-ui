import {
  createChange,
  createRovingFocus,
  definePrimitive,
  isRTL,
  selects,
  type ChangeDetails,
} from "@ui-sdk/core"

// "app-launch" is a domain-specific reason beyond ReasonVocabulary.
export type MagneticDockChangeReason =
  | "item-press"
  | "list-navigation"
  | "imperative"
  | "app-launch"

export type MagneticDockItemData = {
  value: string
  label: string
  disabled?: boolean
}

export type MagneticDockOptions = {
  value?: string
  defaultValue?: string
  onValueChange?: (
    value: string,
    details: ChangeDetails<MagneticDockChangeReason>
  ) => void
  items?: MagneticDockItemData[]
  loop?: boolean
  maxScale?: number
  magnificationRadius?: number
  disabled?: boolean
}

type MagneticDockState = {
  value: string | null
  focused: string | null
  items: MagneticDockItemData[]
  loop: boolean
  maxScale: number
  magnificationRadius: number
  disabled: boolean
}

type DockItemProps = {
  value: string
  running?: boolean
  disabled?: boolean
}

type DockIndicatorProps = {
  value: string
  running?: boolean
}

export const magneticDock = definePrimitive({
  name: "magnetic-dock",
  options: {
    value: "string",
    defaultValue: "string",
    onValueChange: "callback",
    items: "list",
    loop: "boolean",
    maxScale: "number",
    magnificationRadius: "number",
    disabled: "boolean",
  },
  controlled: ["value"],
  state: (options: MagneticDockOptions): MagneticDockState => ({
    value: options.value ?? options.defaultValue ?? options.items?.[0]?.value ?? null,
    focused: null,
    items: options.items ?? [],
    loop: options.loop ?? false,
    maxScale: options.maxScale ?? 1.56,
    magnificationRadius: options.magnificationRadius ?? 150,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.items !== undefined ? { items: options.items } : {}),
    ...(options.loop !== undefined ? { loop: options.loop } : {}),
    ...(options.maxScale !== undefined ? { maxScale: options.maxScale } : {}),
    ...(options.magnificationRadius !== undefined
      ? { magnificationRadius: options.magnificationRadius }
      : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    const roving = createRovingFocus<MagneticDockState, DockItemProps>(context, {
      slot: "item",
      key: "focused",
      orientation: () => "horizontal",
      loop: () => store.get().loop,
      disabled: (item) => store.get().disabled || !!item.props.disabled,
      preferred: (item) => item.key === store.get().value,
      claims: (state, item) =>
        state.value === null || item.key === state.value,
    })

    const allItems = (): { value: string; label: string }[] => {
      const configured = store.get().items
      if (configured.length > 0) {
        return configured.map((item) => ({
          value: item.value,
          label: item.label,
        }))
      }
      return roving.items().map((item) => ({
        value: item.key,
        label: item.el.textContent?.trim() || item.key,
      }))
    }

    const resolveAppValue = (candidate: string): string => {
      const list = allItems()
      if (list.length === 0) return candidate
      const exact = list.find((item) => item.value === candidate)
      if (exact) return exact.value
      const normalized = candidate.trim().toLowerCase()
      const byLabel = list.find(
        (item) => item.label.trim().toLowerCase() === normalized
      )
      if (byLabel) return byLabel.value
      throw new Error(
        `Unknown app "${candidate}". Available: ${list.map((i) => i.label).join(", ")}.`
      )
    }

    const isItemDisabled = (appId: string): boolean => {
      if (store.get().disabled) return true
      const fromData = store.get().items.find((item) => item.value === appId)
      if (fromData?.disabled) return true
      const props = context.props<DockItemProps>("item", appId)
      return !!props?.disabled
    }

    const setValue = (
      appId: string,
      options?: { event?: Event; reason?: MagneticDockChangeReason }
    ): boolean => {
      const resolved = resolveAppValue(appId)
      if (isItemDisabled(resolved)) return false
      roving.remember(resolved)
      return change("value", resolved, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const launchApp = (
      appId: string,
      options?: { event?: Event; reason?: MagneticDockChangeReason }
    ): boolean =>
      setValue(appId, {
        event: options?.event,
        reason: options?.reason ?? "app-launch",
      })

    const applyProximity = (rootEl: HTMLElement, clientX: number) => {
      const { maxScale, magnificationRadius, disabled } = store.get()
      if (disabled) return
      const rtl = isRTL(rootEl)
      const rootRect = rootEl.getBoundingClientRect()
      const boundItems = roving.items()
      rootEl.setAttribute("data-magnifying", "")
      if (rootRect.width > 0) {
        const rawPct = ((clientX - rootRect.left) / rootRect.width) * 100
        const clamped = Math.max(0, Math.min(100, rawPct))
        rootEl.style.setProperty("--dock-pointer-x", `${clamped.toFixed(1)}%`)
      }
      for (const item of boundItems) {
        const rect = item.el.getBoundingClientRect()
        const center = rect.left + rect.width / 2
        const signed = clientX - center
        const dist = Math.abs(signed)
        if (dist < magnificationRadius) {
          const proximity = (Math.cos((dist / magnificationRadius) * Math.PI) + 1) / 2
          const scale = 1 + (maxScale - 1) * proximity
          const lift = proximity * 14
          const dirSign = rtl ? -1 : 1
          const shift = Math.max(-1, Math.min(1, signed / magnificationRadius)) * proximity * -3 * dirSign
          item.el.style.setProperty("--dock-scale", scale.toFixed(3))
          item.el.style.setProperty("--dock-lift", `${lift.toFixed(2)}px`)
          item.el.style.setProperty("--dock-proximity", proximity.toFixed(3))
          item.el.style.setProperty("--dock-shift", `${shift.toFixed(2)}px`)
        } else {
          item.el.style.setProperty("--dock-scale", "1")
          item.el.style.setProperty("--dock-lift", "0px")
          item.el.style.setProperty("--dock-proximity", "0")
          item.el.style.setProperty("--dock-shift", "0px")
        }
      }
    }

    const resetProximity = (rootEl: HTMLElement) => {
      rootEl.removeAttribute("data-magnifying")
      for (const item of roving.items()) {
        item.el.style.setProperty("--dock-scale", "1")
        item.el.style.setProperty("--dock-lift", "0px")
        item.el.style.setProperty("--dock-proximity", "0")
        item.el.style.setProperty("--dock-shift", "0px")
      }
    }

    return {
      roving,
      allItems,
      setValue,
      launchApp,
      applyProximity,
      resetProximity,
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault()
          setValue(key, { event, reason: "item-press" })
          return
        }
        roving.keydown(event, el)
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "toolbar",
      keys: {
        none: "Each dock item handles horizontal arrow keys, Home, End, Space, and Enter.",
      },
      attrs: (state) => ({
        "aria-orientation": "horizontal",
        "data-disabled": state.disabled ? "" : undefined,
        "data-active-app": state.value ?? undefined,
      }),
      bind: (el, { api }) => {
        const onPointerMove = (event: PointerEvent) => {
          if (event.pointerType === "touch") return
          api.applyProximity(el, event.clientX)
        }
        const onPointerLeave = () => {
          api.resetProximity(el)
        }
        el.addEventListener("pointermove", onPointerMove)
        el.addEventListener("pointerleave", onPointerLeave)
        el.addEventListener("pointercancel", onPointerLeave)
        return () => {
          el.removeEventListener("pointermove", onPointerMove)
          el.removeEventListener("pointerleave", onPointerLeave)
          el.removeEventListener("pointercancel", onPointerLeave)
        }
      },
    }),
    item: slot<DockItemProps, { active: boolean; running: boolean; disabled: boolean }>({
      role: "button",
      focus: "roving",
      props: {
        value: "string",
        running: "boolean",
        disabled: "boolean",
      },
      selects: selects({
        value: ({ key }) => [key],
        focused: ({ key }) => [key, null],
      }),
      state: (state, part) => ({
        active: state.value === part.key,
        running: Boolean(part.props.running || state.value === part.key),
        disabled: state.disabled || Boolean(part.props.disabled),
      }),
      attrs: (state, part) => {
        const active = state.value === part.key
        const running = Boolean(part.props.running || active)
        const disabled = state.disabled || Boolean(part.props.disabled)
        return {
          type: "button",
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-pressed": String(active),
          "aria-disabled": disabled ? "true" : undefined,
          "data-active": active ? "" : undefined,
          "data-running": running ? "" : undefined,
          "data-disabled": disabled ? "" : undefined,
          "data-app": part.key,
        }
      },
      press: ({ key, api }, event) => {
        api.roving.focus(key)
        api.setValue(key, { event, reason: "item-press" })
      },
      on: {
        keydown: (event, { el, key, api }) => {
          if (el) api.keydown(event, el, key)
        },
      },
      bind: (el, part) => {
        el.style.setProperty("--dock-scale", "1")
        el.style.setProperty("--dock-lift", "0px")
        el.style.setProperty("--dock-proximity", "0")
        el.style.setProperty("--dock-shift", "0px")
        return part.api.roving.bind(el, part)
      },
    }),
    indicator: slot<DockIndicatorProps, { active: boolean; running: boolean }>({
      props: {
        value: "string",
        running: "boolean",
      },
      selects: selects({
        value: ({ key }) => [key],
      }),
      state: (state, part) => ({
        active: state.value === part.key,
        running: Boolean(part.props.running || state.value === part.key),
      }),
      attrs: (state, part) => {
        const active = state.value === part.key
        const running = Boolean(part.props.running || active)
        return {
          "aria-hidden": "true",
          "data-active": active ? "" : undefined,
          "data-running": running ? "" : undefined,
        }
      },
    }),
    separator: slot({
      role: "separator",
      attrs: () => ({
        "aria-orientation": "vertical",
      }),
    }),
  }),
  agent: {
    actions: ["setValue", "launchApp"],
    closed: true,
    items: (api) => api.allItems(),
  },
})
