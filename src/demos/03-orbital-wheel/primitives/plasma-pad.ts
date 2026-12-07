import {
  createArea,
  createChange,
  createCommit,
  css,
  definePrimitive,
  type AreaReason,
  type AreaValue,
  type ChangeDetails,
  type CommitDetails,
} from "@ui-sdk/core"

export type PlasmaPadOptions = {
  value?: AreaValue
  defaultValue?: AreaValue
  minX?: number
  maxX?: number
  stepX?: number
  labelX?: string
  minY?: number
  maxY?: number
  stepY?: number
  labelY?: string
  disabled?: boolean
  onValueChange?: (value: AreaValue, details: ChangeDetails<AreaReason>) => void
  onValueCommit?: (value: AreaValue, details: CommitDetails<AreaReason>) => void
}

type PlasmaPadState = {
  value: AreaValue
  minX: number
  maxX: number
  stepX: number
  labelX: string
  minY: number
  maxY: number
  stepY: number
  labelY: string
  disabled: boolean
  dragging: boolean
}

const DEFAULT_VALUE: AreaValue = { x: 50, y: 50 }

export const plasmaPad = definePrimitive({
  name: "plasma-pad",
  options: {
    value: "value",
    defaultValue: "value",
    minX: "number",
    maxX: "number",
    stepX: "number",
    labelX: "string",
    minY: "number",
    maxY: "number",
    stepY: "number",
    labelY: "string",
    disabled: "boolean",
    onValueChange: "callback",
    onValueCommit: "callback",
  },
  controlled: ["value"],
  commits: ["value"],
  state: (options: PlasmaPadOptions): PlasmaPadState => ({
    value: options.value ?? options.defaultValue ?? DEFAULT_VALUE,
    minX: options.minX ?? 0,
    maxX: options.maxX ?? 100,
    stepX: options.stepX ?? 1,
    labelX: options.labelX ?? "Distortion",
    minY: options.minY ?? 0,
    maxY: options.maxY ?? 100,
    stepY: options.stepY ?? 1,
    labelY: options.labelY ?? "Gravity",
    disabled: options.disabled ?? false,
    dragging: false,
  }),
  sync: (options) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.minX !== undefined ? { minX: options.minX } : {}),
    ...(options.maxX !== undefined ? { maxX: options.maxX } : {}),
    ...(options.stepX !== undefined ? { stepX: options.stepX } : {}),
    ...(options.labelX !== undefined ? { labelX: options.labelX } : {}),
    ...(options.minY !== undefined ? { minY: options.minY } : {}),
    ...(options.maxY !== undefined ? { maxY: options.maxY } : {}),
    ...(options.stepY !== undefined ? { stepY: options.stepY } : {}),
    ...(options.labelY !== undefined ? { labelY: options.labelY } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const commit = createCommit(context)
    const store = context.store

    let stopDragWatch: (() => void) | null = null
    const clearDragWatch = () => {
      if (stopDragWatch) {
        stopDragWatch()
        stopDragWatch = null
      }
      if (store.get().dragging) {
        store.set({ dragging: false })
      }
    }
    context.onDestroy(clearDragWatch)

    const area = createArea(context, {
      value: (state) => state.value,
      set: (value, details) => change("value", value, details),
      x: () => {
        const s = store.get()
        return { min: s.minX, max: s.maxX, step: s.stepX, label: s.labelX }
      },
      y: () => {
        const s = store.get()
        return { min: s.minY, max: s.maxY, step: s.stepY, label: s.labelY }
      },
      valueText: ({ x, y }) => {
        const s = store.get()
        return `${s.labelX} ${Math.round(x)}%, ${s.labelY} ${Math.round(y)}%`
      },
      onCommit: (value, details) => {
        clearDragWatch()
        commit("value", value, details)
      },
      disabled: () => store.get().disabled,
    })

    const startPointerDrag = (event: PointerEvent, el: HTMLElement) => {
      const secondary =
        event.isPrimary === false &&
        event.pointerType !== "mouse" &&
        event.pointerType !== ""
      if (
        store.get().disabled ||
        event.button !== 0 ||
        secondary ||
        event.defaultPrevented
      ) {
        return
      }
      clearDragWatch()
      const pointerId = event.pointerId
      const doc = el.ownerDocument
      try {
        el.setPointerCapture(pointerId)
      } catch {
      }
      store.set({ dragging: true })

      const finish = (endEvent: Event) => {
        if (
          "pointerId" in endEvent &&
          (endEvent as PointerEvent).pointerId !== pointerId
        ) {
          return
        }
        try {
          if (el.hasPointerCapture?.(pointerId)) {
            el.releasePointerCapture(pointerId)
          }
        } catch {
        }
        clearDragWatch()
      }

      doc.addEventListener("pointerup", finish)
      doc.addEventListener("pointercancel", finish)
      el.addEventListener("lostpointercapture", finish)
      stopDragWatch = () => {
        doc.removeEventListener("pointerup", finish)
        doc.removeEventListener("pointercancel", finish)
        el.removeEventListener("lostpointercapture", finish)
      }

      area.pointerdown(event, el)
    }

    const setValue = (next: AreaValue): boolean => {
      if (store.get().disabled) return false
      if (
        !next ||
        typeof next !== "object" ||
        typeof next.x !== "number" ||
        typeof next.y !== "number" ||
        !Number.isFinite(next.x) ||
        !Number.isFinite(next.y)
      ) {
        throw new Error('Expected { x, y } numeric coordinates.')
      }
      const changed = area.set({ x: next.x, y: next.y })
      if (changed) {
        commit("value", store.get().value, { reason: "imperative" })
      }
      return changed
    }

    const setPoint = (x: number, y: number): boolean => setValue({ x, y })

    const center = (): boolean => {
      const s = store.get()
      return setValue({
        x: (s.minX + s.maxX) / 2,
        y: (s.minY + s.maxY) / 2,
      })
    }

    return {
      area,
      startPointerDrag,
      setValue,
      setPoint,
      center,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
      attrs: (state) => ({
        "data-disabled": state.disabled ? "" : undefined,
        "data-dragging": state.dragging ? "" : undefined,
      }),
    }),
    surface: slot({
      attrs: (state, { api }) => {
        const fractions = api.area.fractions(state)
        return {
          "data-disabled": state.disabled ? "" : undefined,
          "data-dragging": state.dragging ? "" : undefined,
          style: css({
            "--area-x": fractions.x,
            "--area-y": fractions.y,
          }),
        }
      },
      on: {
        pointerdown: (event, { el, api }) => {
          if (el) api.startPointerDrag(event, el)
        },
      },
    }),
    thumb: slot({
      role: "slider",
      focus: "tab-stop",
      keys: [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "PageUp",
        "PageDown",
        "Home",
        "End",
      ],
      attrs: (state, { api }) => {
        const { role: _role, ...rest } = api.area.thumbAttrs(state)
        return {
          ...rest,
          "data-disabled": state.disabled ? "" : undefined,
          "data-dragging": state.dragging ? "" : undefined,
          style: api.area.thumbStyle(state),
        }
      },
      on: {
        keydown: (event, { api }) => {
          api.area.keydown(event)
        },
      },
    }),
  }),
  agent: {
    actions: ["setValue", "setPoint", "center"],
  },
})
