import {
  createChange,
  createFocusRecovery,
  createReorder,
  createRovingFocus,
  createSelection,
  definePrimitive,
  isRTL,
  keepFocus,
  selects,
  spatialMove,
  type ChangeDetails,
  type ChangeOptions,
  type ReorderDraft,
  type ReorderReason,
} from "@ui-sdk/core"
import {
  BENTO_PRESETS,
  BENTO_SHADERS,
  BENTO_SPANS,
  CELL_UNIT_W,
  DEFAULT_BENTO_LAYOUT,
  TILE_META_BY_ID,
  computeBentoPlacements,
  isValidShader,
  isValidSpan,
  normalizeLayout,
  resolvePreset,
  resolveTileId,
  type BentoLayoutValue,
  type BentoShader,
  type BentoSpan,
  type BentoTileId,
  type BentoTileLayout,
} from "./bento-data"

// "resize-tile", "shader-swap", and "apply-preset" extend ReasonVocabulary for Bento domain actions.
export type BentoGridValueChangeReason =
  | ReorderReason
  | "resize-tile"
  | "shader-swap"
  | "apply-preset"

export type BentoGridSelectionChangeReason =
  | "item-press"
  | "list-navigation"
  | "imperative"

export type BentoGridOptions = {
  value?: BentoLayoutValue
  defaultValue?: BentoLayoutValue
  onValueChange?: (
    value: BentoLayoutValue,
    details: ChangeDetails<BentoGridValueChangeReason>
  ) => void
  selected?: string[]
  defaultSelected?: string[]
  onSelectedChange?: (
    selected: string[],
    details: ChangeDetails<BentoGridSelectionChangeReason>
  ) => void
  columns?: number
  disabled?: boolean
}

type BentoGridState = {
  value: BentoLayoutValue
  order: string[]
  moving: ReorderDraft | null
  selected: string[]
  focused: string | null
  columns: number
  disabled: boolean
}

type TileProps = {
  value: string
  span?: BentoSpan
  shader?: BentoShader
}

const cloneLayout = (layout: BentoLayoutValue): BentoLayoutValue =>
  layout.map((tile) => ({ ...tile }))

export const bentoGrid = definePrimitive({
  name: "bento-grid",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    selected: "list",
    defaultSelected: "list",
    onSelectedChange: "callback",
    columns: "number",
    disabled: "boolean",
  },
  controlled: ["value", "selected"],
  state: (options: BentoGridOptions): BentoGridState => {
    const initial = cloneLayout(options.value ?? options.defaultValue ?? DEFAULT_BENTO_LAYOUT)
    return {
      value: initial,
      order: initial.map((tile) => tile.id),
      moving: null,
      selected: [...(options.selected ?? options.defaultSelected ?? [])],
      focused: null,
      columns: options.columns ?? 4,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => ({
    ...(options.value !== undefined
      ? { value: options.value, order: options.value.map((tile) => tile.id) }
      : {}),
    ...(options.selected !== undefined ? { selected: options.selected } : {}),
    ...(options.columns !== undefined ? { columns: options.columns } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    let syncedValue = store.get().value
    let wasPointerDrag = false
    let ignoreNextPress = false

    context.onDestroy(
      store.subscribe(() => {
        const { value, moving } = store.get()
        if (moving?.pointer) {
          wasPointerDrag = true
        } else if (wasPointerDrag) {
          wasPointerDrag = false
          ignoreNextPress = true
        }
        if (value !== syncedValue) {
          syncedValue = value
          store.set({ order: value.map((tile) => tile.id) })
        }
      })
    )

    const orderedTiles = (state: BentoGridState = store.get()): BentoTileLayout[] => {
      const ids = reorder.order(state)
      const byId = new Map(state.value.map((tile) => [tile.id, tile]))
      return ids
        .map((id) => byId.get(id as BentoTileId))
        .filter((tile): tile is BentoTileLayout => Boolean(tile))
    }

    const reorder = createReorder<BentoGridState, TileProps>(context, {
      slot: "tile",
      key: "order",
      draft: "moving",
      orientation: () => "grid",
      disabled: () => store.get().disabled,
      group: (key) => {
        const { selected } = store.get()
        return selected.includes(key) ? selected : [key]
      },
      label: (key) => TILE_META_BY_ID[key as BentoTileId]?.title ?? key,
      set: (nextOrder, details) => {
        const current = store.get().value
        const byId = new Map(current.map((tile) => [tile.id, tile]))
        const nextValue = nextOrder
          .map((id) => byId.get(id as BentoTileId))
          .filter((tile): tile is BentoTileLayout => Boolean(tile))
        if (nextValue.length !== current.length) return false
        const accepted = change("value", nextValue, details)
        if (accepted && details.reason === "move-key") {
          const active = store.get().focused
          if (active) keepFocus(() => context.element("tile", active))
        }
        return accepted
      },
    })

    const selection = createSelection(context, {
      key: "selected",
      set: (selected, details) => change("selected", selected, details),
      order: () => reorder.order(store.get()),
      multiple: () => true,
      selectable: () => !store.get().disabled,
    })

    // CSS Grid places tiles across multiple columns; jsdom/mount stacks them at a single x coordinate.
    const has2DDomLayout = () => {
      const bound = roving.items()
      if (bound.length < 2) return false
      const first = bound[0].el.getBoundingClientRect()
      if (first.width === 0 && first.height === 0) return false
      return bound.some((item) => Math.abs(item.el.getBoundingClientRect().left - first.left) > 1)
    }

    const spatial = spatialMove({
      rect: (el, key) => {
        if (has2DDomLayout()) {
          return el.getBoundingClientRect()
        }
        const state = store.get()
        const placements = computeBentoPlacements(orderedTiles(state), state.columns)
        const found = placements.byId.get(key)
        if (!found) return el.getBoundingClientRect()
        if (isRTL(el)) {
          const totalWidth = state.columns * CELL_UNIT_W
          return {
            left: totalWidth - found.rect.right,
            right: totalWidth - found.rect.left,
            top: found.rect.top,
            bottom: found.rect.bottom,
          }
        }
        return found.rect
      },
    })

    const roving = createRovingFocus<BentoGridState, TileProps>(context, {
      slot: "tile",
      key: "focused",
      disabled: () => store.get().disabled,
      claims: (state, item) => {
        const first = state.order[0]
        return first ? item.key === first : true
      },
      move: (event, moveCtx) => {
        const next = spatial(event, moveCtx)
        if (next !== undefined) return next
        if (
          !event.altKey &&
          !event.ctrlKey &&
          !event.metaKey &&
          (event.key === "ArrowUp" ||
            event.key === "ArrowDown" ||
            event.key === "ArrowLeft" ||
            event.key === "ArrowRight")
        ) {
          return moveCtx.from.key
        }
        return undefined
      },
    })

    const recovery = createFocusRecovery<TileProps>({
      fallback: (lost) => {
        const order = reorder.order(store.get())
        const at = order.indexOf(lost.key)
        const nextKey = order[at] ?? order[at - 1] ?? order[0]
        return nextKey ? context.element("tile", nextKey) : undefined
      },
    })

    const allItems = () =>
      orderedTiles().map((tile) => ({
        value: tile.id,
        label: TILE_META_BY_ID[tile.id]?.title ?? tile.id,
      }))

    const setValue = (
      next: BentoLayoutValue,
      options?: ChangeOptions<BentoGridValueChangeReason>
    ) => {
      if (store.get().disabled) return false
      const normalized = normalizeLayout(next)
      return change("value", normalized, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const reorderTile = (
      tileRef: string,
      toIndex: number,
      options?: ChangeOptions<BentoGridValueChangeReason>
    ) => {
      const state = store.get()
      if (state.disabled) return false
      const id = resolveTileId(tileRef)
      if (!id) {
        throw new Error(
          `Unknown tile "${tileRef}". Valid tiles: ${state.order.join(", ")}.`
        )
      }
      if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= state.value.length) {
        throw new Error(
          `Target index ${String(toIndex)} must be an integer between 0 and ${state.value.length - 1}.`
        )
      }
      const current = [...state.value]
      const fromIndex = current.findIndex((tile) => tile.id === id)
      if (fromIndex === -1 || fromIndex === toIndex) return false
      const [moved] = current.splice(fromIndex, 1)
      current.splice(toIndex, 0, moved)
      return change("value", current, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const resizeTile = (
      tileRef: string | string[],
      span: BentoSpan,
      options?: ChangeOptions<BentoGridValueChangeReason>
    ) => {
      const state = store.get()
      if (state.disabled) return false
      if (!isValidSpan(span)) {
        throw new Error(
          `Invalid span "${String(span)}". Valid spans: ${BENTO_SPANS.join(", ")}.`
        )
      }
      const targets = new Set<BentoTileId>()
      const refs = Array.isArray(tileRef) ? tileRef : [tileRef]
      for (const ref of refs) {
        if (ref === "selected") {
          for (const key of state.selected) {
            const resolved = resolveTileId(key)
            if (resolved) targets.add(resolved)
          }
          continue
        }
        const resolved = resolveTileId(ref)
        if (!resolved) {
          throw new Error(
            `Unknown tile "${ref}". Valid tiles: ${state.order.join(", ")}.`
          )
        }
        targets.add(resolved)
      }
      if (targets.size === 0) return false
      const nextValue = state.value.map((tile) =>
        targets.has(tile.id) ? { ...tile, span } : tile
      )
      return change("value", nextValue, {
        reason: options?.reason ?? "resize-tile",
        event: options?.event,
      })
    }

    const applyPreset = (
      presetRef: string,
      options?: ChangeOptions<BentoGridValueChangeReason>
    ) => {
      if (store.get().disabled) return false
      const preset = resolvePreset(presetRef)
      if (!preset) {
        throw new Error(
          `Unknown preset "${presetRef}". Valid presets: ${Object.keys(BENTO_PRESETS).join(", ")}.`
        )
      }
      return change("value", cloneLayout(preset.layout), {
        reason: options?.reason ?? "apply-preset",
        event: options?.event,
      })
    }

    const swapShader = (
      tileRefs: string[],
      shader: BentoShader,
      options?: ChangeOptions<BentoGridValueChangeReason>
    ) => {
      const state = store.get()
      if (state.disabled) return false
      if (!isValidShader(shader)) {
        throw new Error(
          `Invalid shader "${String(shader)}". Valid shaders: ${BENTO_SHADERS.join(", ")}.`
        )
      }
      const targets = new Set<BentoTileId>()
      for (const ref of tileRefs) {
        const resolved = resolveTileId(ref)
        if (resolved) targets.add(resolved)
      }
      if (targets.size === 0) return false
      const nextValue = state.value.map((tile) =>
        targets.has(tile.id) ? { ...tile, shader } : tile
      )
      return change("value", nextValue, {
        reason: options?.reason ?? "shader-swap",
        event: options?.event,
      })
    }

    const setSelected = (
      keys: string[],
      options?: ChangeOptions<BentoGridSelectionChangeReason>
    ) => {
      if (store.get().disabled) return false
      const valid = new Set(store.get().order)
      const deduped = Array.from(new Set(keys.filter((key) => valid.has(key))))
      return change("selected", deduped, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    return {
      roving,
      reorder,
      selection,
      recovery,
      orderedTiles,
      allItems,
      setValue,
      reorderTile,
      resizeTile,
      applyPreset,
      swapShader,
      setSelected,
      placements: (state: BentoGridState = store.get()) =>
        computeBentoPlacements(orderedTiles(state), state.columns),
      pointerdown(event: PointerEvent, key: string) {
        ignoreNextPress = false
        reorder.pointerdown(event, key)
      },
      pressTile(key: string, event?: Event) {
        if (store.get().disabled) return
        if (ignoreNextPress || store.get().moving) {
          ignoreNextPress = false
          return
        }
        const prevFocused = store.get().focused
        roving.focus(key)
        const mouse = event as MouseEvent | undefined
        if (mouse?.shiftKey) {
          selection.extend(key, {
            from: prevFocused,
            reason: "item-press",
            event: mouse,
          })
        } else if (mouse?.ctrlKey || mouse?.metaKey) {
          selection.toggle(key, { reason: "item-press", event: mouse })
        } else {
          selection.choose(key, { reason: "item-press", event: mouse })
        }
      },
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        if (store.get().disabled) return
        const isMoving = store.get().moving !== null
        if (isMoving || event.key === "Enter") {
          if (reorder.keydown(event, key)) return
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
          event.preventDefault()
          selection.toggleAll({ reason: "list-navigation", event })
          return
        }
        if (event.key === " ") {
          event.preventDefault()
          selection.toggle(key, { reason: "item-press", event })
          return
        }
        const moved = roving.keydown(event, el)
        if (moved?.shift) {
          selection.extend(moved.key, {
            from: moved.from,
            reason: "list-navigation",
            event,
          })
        } else if (moved) {
          selection.setAnchor(moved.key)
        }
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "listbox",
      keys: {
        none: "Each bento tile handles spatial arrows, Space selection, Cmd/Ctrl+A select-all, and Enter reordering.",
      },
      attrs: (state) => ({
        "aria-multiselectable": "true",
        "aria-roledescription": "bento grid architect",
        "data-columns": String(state.columns),
        "data-reordering": state.moving ? "" : undefined,
        "data-selection-count": String(state.selected.length),
        "data-disabled": state.disabled ? "" : undefined,
      }),
      state: (state, part) => ({
        order: part.api.reorder.order(state),
        reordering: state.moving !== null,
        movingKey: state.moving?.key ?? null,
        movingCount: state.moving?.keys.length ?? 0,
        selectedCount: state.selected.length,
        disabled: state.disabled,
      }),
    }),
    tile: slot<
      TileProps,
      {
        selected: boolean
        focused: boolean
        grabbed: boolean
        moving: boolean
        dragging: boolean
        dropBefore: boolean
        dropAfter: boolean
        dropIndex: number | null
        span: BentoSpan
        shader: BentoShader
        position: number
        total: number
        disabled: boolean
      }
    >({
      role: "option",
      focus: "roving",
      props: {
        value: "string",
        span: "string",
        shader: "string",
      },
      selects: selects({
        focused: ({ key }) => [key, null],
        selected: ({ key }) => [key],
      }),
      state: (state, part) => {
        const order = part.api.reorder.order(state)
        const index = order.indexOf(part.key)
        const tile = state.value.find((item) => item.id === part.key)
        const moving = part.api.reorder.moving(state, part.key)
        const dragging = part.api.reorder.dragging(state, part.key)
        const grabbed = state.moving?.key === part.key
        const movingIndex = state.moving ? order.indexOf(state.moving.key) : -1
        return {
          selected: state.selected.includes(part.key),
          focused: state.focused === part.key,
          grabbed,
          moving,
          dragging,
          dropBefore: state.moving !== null && !moving && movingIndex >= 0 && index === movingIndex + 1,
          dropAfter: state.moving !== null && !moving && movingIndex >= 0 && index === movingIndex - 1,
          dropIndex: grabbed && index >= 0 ? index + 1 : null,
          span: tile?.span ?? part.props.span ?? "1x1",
          shader: tile?.shader ?? part.props.shader ?? "aurora",
          position: index >= 0 ? index + 1 : 1,
          total: order.length,
          disabled: state.disabled,
        }
      },
      attrs: (state, part) => {
        const order = part.api.reorder.order(state)
        const index = order.indexOf(part.key)
        const tile = state.value.find((item) => item.id === part.key)
        const selected = state.selected.includes(part.key)
        const moving = part.api.reorder.moving(state, part.key)
        const dragging = part.api.reorder.dragging(state, part.key)
        const grabbed = state.moving?.key === part.key
        const movingIndex = state.moving ? order.indexOf(state.moving.key) : -1
        const dropBefore =
          state.moving !== null && !moving && movingIndex >= 0 && index === movingIndex + 1
        const dropAfter =
          state.moving !== null && !moving && movingIndex >= 0 && index === movingIndex - 1
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-selected": String(selected),
          "aria-disabled": state.disabled ? "true" : undefined,
          "aria-posinset": index >= 0 ? String(index + 1) : undefined,
          "aria-setsize": String(order.length),
          "aria-roledescription": "bento tile",
          "data-span": tile?.span ?? part.props.span ?? "1x1",
          "data-shader": tile?.shader ?? part.props.shader ?? "aurora",
          "data-selected": selected ? "" : undefined,
          "data-focused": state.focused === part.key ? "" : undefined,
          "data-grabbed": grabbed ? "" : undefined,
          "data-moving": moving ? "" : undefined,
          "data-dragging": dragging ? "" : undefined,
          "data-drop-slot": grabbed && index >= 0 ? String(index + 1) : undefined,
          "data-drop-before": dropBefore ? "" : undefined,
          "data-drop-after": dropAfter ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
        }
      },
      press: ({ key, api }, event) => {
        api.pressTile(key, event)
      },
      on: {
        keydown: (event, { el, key, api }) => {
          if (el) api.keydown(event, el, key)
        },
        pointerdown: (event, { key, api }) => {
          api.pointerdown(event, key)
        },
      },
      bind: (el, part) => {
        const unbindRoving = part.api.roving.bind(el, part)
        const unbindReorder = part.api.reorder.bind(el, part)
        const unbindRecovery = part.api.recovery.bind(el, part)
        return () => {
          unbindRecovery()
          unbindReorder()
          unbindRoving()
        }
      },
    }),
  }),
  agent: {
    actions: ["setValue", "reorderTile", "resizeTile", "applyPreset"],
    items: (api) => api.allItems(),
  },
})
