import {
  animateIn,
  announce,
  createChange,
  createController,
  definePrimitive,
  isRTL,
  sourceOf,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  CARD_FACES,
  clamp,
  computeTiltMetrics,
  REST_TILT_METRICS,
  type CardFace,
  type TiltMetrics,
} from "./data"

export type MetalCardReason =
  | "flip-button"
  | "keyboard"
  | "escape-key"
  | "demo-sequence"
  | "imperative"

export type MetalCardController = {
  setValue: (
    next: CardFace | string,
    options?: { event?: Event; reason?: MetalCardReason }
  ) => boolean
  setFace: (
    next: CardFace | string,
    options?: { event?: Event; reason?: MetalCardReason }
  ) => boolean
  flip: (options?: { event?: Event; reason?: MetalCardReason }) => boolean
  setTilt: (nx: number, ny: number) => void
  resetTilt: () => void
  getFace: () => CardFace
}

export function createMetalCardController() {
  return createController<MetalCardController>()
}

export type MetalCardOptions = {
  value?: CardFace
  defaultValue?: CardFace
  onValueChange?: (
    face: CardFace,
    details: ChangeDetails<MetalCardReason>
  ) => void
  onTiltChange?: (metrics: TiltMetrics) => void
  frozen?: boolean
  unlocked?: boolean
  disabled?: boolean
  controller?: ReturnType<typeof createMetalCardController>
}

type MetalCardState = {
  value: CardFace
  flipCount: number
  instantFlip: boolean
  tilting: boolean
  frozen: boolean
  unlocked: boolean
  disabled: boolean
}

function resolveCardFace(candidate: string): CardFace {
  if (typeof candidate !== "string") {
    throw new Error('Card face must be "front" or "back".')
  }
  const normalized = candidate.trim().toLowerCase()
  if (
    normalized === "front" ||
    normalized === "front face" ||
    normalized === "card front"
  ) {
    return "front"
  }
  if (
    normalized === "back" ||
    normalized === "back face" ||
    normalized === "back security controls" ||
    normalized === "back controls" ||
    normalized === "security"
  ) {
    return "back"
  }
  throw new Error(
    `Unknown card face "${candidate}". Valid faces: front, back.`
  )
}

function applyTiltVars(el: HTMLElement | null | undefined, metrics: TiltMetrics) {
  if (!el) return
  el.style.setProperty("--tilt-x", `${metrics.tiltX}deg`)
  el.style.setProperty("--tilt-y", `${metrics.tiltY}deg`)
  el.style.setProperty("--glare-x", `${metrics.glareX}%`)
  el.style.setProperty("--glare-y", `${metrics.glareY}%`)
  el.style.setProperty("--holo-angle", `${metrics.holoAngle}deg`)
  el.style.setProperty("--foil-shift-x", `${metrics.foilShiftX}%`)
  el.style.setProperty("--foil-shift-y", `${metrics.foilShiftY}%`)
}

export const metalCard = definePrimitive({
  name: "metal-card",
  options: {
    value: "string",
    defaultValue: "string",
    onValueChange: "callback",
    onTiltChange: "callback",
    frozen: "boolean",
    unlocked: "boolean",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["value"],
  state: (options: MetalCardOptions): MetalCardState => ({
    value: options.value ?? options.defaultValue ?? "front",
    flipCount: 0,
    instantFlip: false,
    tilting: false,
    frozen: options.frozen ?? false,
    unlocked: options.unlocked ?? false,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.frozen !== undefined ? { frozen: options.frozen } : {}),
    ...(options.unlocked !== undefined ? { unlocked: options.unlocked } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const { store } = context

    const allItems = () =>
      CARD_FACES.map((entry) => ({ value: entry.value, label: entry.label }))

    const setValue = (
      candidate: string,
      options?: { event?: Event; reason?: MetalCardReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const target = resolveCardFace(candidate)
      const isAgent = (sourceOf() as string) === "agent"
      if (state.value === target) {
        if (state.instantFlip !== isAgent) {
          store.set({ instantFlip: isAgent })
        }
        return true
      }
      const accepted = change("value", target, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        store.set({
          flipCount: store.get().flipCount + 1,
          instantFlip: isAgent,
        })
        announce(
          target === "back"
            ? "Titanium card flipped to back security controls"
            : "Titanium card flipped to front face"
        )
      }
      return accepted
    }

    const setFace = (
      candidate: string,
      options?: { event?: Event; reason?: MetalCardReason }
    ): boolean => setValue(candidate, options)

    const flip = (options?: {
      event?: Event
      reason?: MetalCardReason
    }): boolean => {
      const next: CardFace = store.get().value === "front" ? "back" : "front"
      return setValue(next, {
        event: options?.event,
        reason: options?.reason ?? "flip-button",
      })
    }

    const setTilt = (nx: number, ny: number) => {
      const metrics = computeTiltMetrics(nx, ny)
      const active = Math.abs(nx) > 0.001 || Math.abs(ny) > 0.001
      applyTiltVars(context.element("viewport"), metrics)
      if (store.get().tilting !== active) {
        store.set({ tilting: active })
      }
      context.options().onTiltChange?.(metrics)
    }

    const resetTilt = () => {
      applyTiltVars(context.element("viewport"), REST_TILT_METRICS)
      if (store.get().tilting) {
        store.set({ tilting: false })
      }
      context.options().onTiltChange?.(REST_TILT_METRICS)
    }

    const getFace = (): CardFace => store.get().value

    const keydownRoot = (event: KeyboardEvent, el: HTMLElement) => {
      const state = store.get()
      if (state.disabled) return
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return
      }
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return
      }
      if (event.key === "Escape" && state.value === "back") {
        event.preventDefault()
        setValue("front", { event, reason: "escape-key" })
        return
      }
      if (
        (event.key === "ArrowRight" || event.key === "ArrowLeft") &&
        target === el
      ) {
        event.preventDefault()
        const rtl = isRTL(el)
        const forward = rtl
          ? event.key === "ArrowLeft"
          : event.key === "ArrowRight"
        setValue(forward ? "back" : "front", { event, reason: "keyboard" })
      }
    }

    return {
      allItems,
      setValue,
      setFace,
      flip,
      setTilt,
      resetTilt,
      getFace,
      keydownRoot,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "data-face": state.value,
        "data-frozen": state.frozen ? "" : undefined,
        "data-unlocked": state.unlocked ? "" : undefined,
        "data-tilting": state.tilting ? "" : undefined,
        "data-instant": state.instantFlip ? "" : undefined,
        "data-flip-parity": state.flipCount % 2 === 0 ? "even" : "odd",
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.keydownRoot(event, el)
        },
      },
    }),

    viewport: slot<{}, { face: CardFace; tilting: boolean }>({
      state: (state) => ({
        face: state.value,
        tilting: state.tilting,
      }),
      attrs: (state) => ({
        "data-face": state.value,
        "data-tilting": state.tilting ? "" : undefined,
        "data-frozen": state.frozen ? "" : undefined,
        "data-unlocked": state.unlocked ? "" : undefined,
      }),
      bind: (el, { api, store }) => {
        applyTiltVars(el, REST_TILT_METRICS)
        // Skip opacity:0 starting style when mounted or penetrated by an agent.
        const stopAnim =
          (sourceOf() as string) === "agent" || store.get().instantFlip
            ? () => {}
            : animateIn(el)

        const onPointerMove = (event: PointerEvent) => {
          if (store.get().disabled) return
          const rect = el.getBoundingClientRect()
          const width = rect.width || 420
          const height = rect.height || 260
          const nx = clamp(((event.clientX - rect.left) / width - 0.5) * 2, -1, 1)
          const ny = clamp(((event.clientY - rect.top) / height - 0.5) * 2, -1, 1)
          api.setTilt(nx, ny)
        }

        const onPointerLeave = () => {
          api.resetTilt()
        }

        el.addEventListener("pointermove", onPointerMove)
        el.addEventListener("pointerleave", onPointerLeave)
        return () => {
          stopAnim()
          el.removeEventListener("pointermove", onPointerMove)
          el.removeEventListener("pointerleave", onPointerLeave)
        }
      },
    }),

    tilt: slot<{}, { tilting: boolean; face: CardFace }>({
      state: (state) => ({
        tilting: state.tilting,
        face: state.value,
      }),
      attrs: (state) => ({
        "data-tilting": state.tilting ? "" : undefined,
        "data-face": state.value,
      }),
    }),

    card: slot<
      {},
      {
        face: CardFace
        flipCount: number
        instantFlip: boolean
        frozen: boolean
        unlocked: boolean
      }
    >({
      state: (state) => ({
        face: state.value,
        flipCount: state.flipCount,
        instantFlip: state.instantFlip,
        frozen: state.frozen,
        unlocked: state.unlocked,
      }),
      attrs: (state) => ({
        "data-face": state.value,
        "data-flip-parity": state.flipCount % 2 === 0 ? "even" : "odd",
        "data-instant": state.instantFlip ? "" : undefined,
        "data-frozen": state.frozen ? "" : undefined,
        "data-unlocked": state.unlocked ? "" : undefined,
      }),
    }),

    front: slot<{}, { active: boolean }>({
      state: (state) => ({ active: state.value === "front" }),
      attrs: (state) => ({
        "data-face": "front",
        "data-active": state.value === "front" ? "" : undefined,
        "aria-hidden": state.value !== "front" ? "true" : undefined,
      }),
      bind: (el, { store }) => {
        const syncInert = () => {
          const hidden = store.get().value !== "front"
          el.inert = hidden
          el.toggleAttribute("inert", hidden)
        }
        syncInert()
        const unsub = store.subscribe(syncInert)
        return () => {
          unsub()
          el.inert = false
          el.removeAttribute("inert")
        }
      },
    }),

    back: slot<{}, { active: boolean }>({
      state: (state) => ({ active: state.value === "back" }),
      attrs: (state) => ({
        "data-face": "back",
        "data-active": state.value === "back" ? "" : undefined,
        "aria-hidden": state.value !== "back" ? "true" : undefined,
      }),
      bind: (el, { store }) => {
        const syncInert = () => {
          const hidden = store.get().value !== "back"
          el.inert = hidden
          el.toggleAttribute("inert", hidden)
        }
        syncInert()
        const unsub = store.subscribe(syncInert)
        return () => {
          unsub()
          el.inert = false
          el.removeAttribute("inert")
        }
      },
    }),
  }),
  agent: {
    actions: ["setValue", "setFace", "flip"],
    closed: true,
    reveals: true,
    items: (api) => api.allItems(),
  },
})
