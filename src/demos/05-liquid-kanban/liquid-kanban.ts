import {
  announce,
  createChange,
  createFocusRecovery,
  createRovingFocus,
  createSwipeActions,
  createTransfer,
  css,
  definePrimitive,
  direct,
  keepFocus,
  live,
  type ChangeDetails,
  type SwipeDraft,
  type SwipeOpen,
  type SwipeSide,
  type TransferDraft,
  type TransferLists,
} from "@ui-sdk/core"
import { withSource } from "@ui-sdk/core/observe"
import {
  CARDS,
  INITIAL_BOOSTED,
  INITIAL_LISTS,
  LANES,
  cloneLists,
  moveCardInLists,
  removeCardFromLists,
} from "./types"

// "archive" is a domain-specific reason beyond ReasonVocabulary.
export type LiquidKanbanValueChangeReason =
  | "drag"
  | "move-key"
  | "imperative"
  | "swipe"
  | "item-press"
  | "archive"

export type LiquidKanbanBoostChangeReason =
  | "swipe"
  | "item-press"
  | "imperative"

export type LiquidKanbanLaneSpec = {
  id: string
  label: string
}

export type LiquidKanbanCardSpec = {
  id: string
  title: string
}

export type LiquidKanbanOptions = {
  value?: TransferLists
  defaultValue?: TransferLists
  onValueChange?: (
    value: TransferLists,
    details: ChangeDetails<LiquidKanbanValueChangeReason> & {
      key?: string
      from?: string
      to?: string
      index?: number
    }
  ) => void
  boosted?: string[]
  defaultBoosted?: string[]
  onBoostedChange?: (
    value: string[],
    details: ChangeDetails<LiquidKanbanBoostChangeReason> & {
      cardId?: string
    }
  ) => void
  lanes?: readonly LiquidKanbanLaneSpec[]
  cards?: readonly LiquidKanbanCardSpec[]
  maxPerLane?: Record<string, number>
  disabled?: boolean
}

export type LiquidKanbanState = {
  value: TransferLists
  moving: TransferDraft | null
  boosted: string[]
  focused: string | null
  swipeOpen: SwipeOpen | null
  swiping: SwipeDraft | null
  lanes: readonly LiquidKanbanLaneSpec[]
  cards: readonly LiquidKanbanCardSpec[]
  maxPerLane: Record<string, number> | undefined
  disabled: boolean
}

export type LiquidKanbanRootState = {
  lists: TransferLists
  moving: TransferDraft | null
  boosted: string[]
  swipeOpen: SwipeOpen | null
  disabled: boolean
}

type LaneProps = {
  value: string
}

type CardProps = {
  value: string
  lane: string
  index: number
}

type CardPartProps = {
  value: string
}

type SwipeActionsProps = {
  id: string
  card: string
  side: SwipeSide
}

type SwipeActionProps = {
  id: string
  card: string
  kind: "boost" | "archive"
}

export type LiquidKanbanLaneState = {
  over: boolean
  source: boolean
  empty: boolean
  count: number
}

export type LiquidKanbanCardState = {
  moving: boolean
  dragging: boolean
  boosted: boolean
  swipeSide: SwipeSide | null
}

function isPlainLists(input: unknown): input is TransferLists {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false
  for (const val of Object.values(input)) {
    if (!Array.isArray(val) || !val.every((item) => typeof item === "string")) {
      return false
    }
  }
  return true
}

// Guards element registries when React mounts a relocated card before unmounting its old lane node.
function createExclusiveBind<Key>(
  attach: (el: HTMLElement, key: Key) => () => void
) {
  const active = new Map<Key, { el: HTMLElement; unbind: () => void }>()
  return (el: HTMLElement, key: Key) => {
    const prev = active.get(key)
    if (prev) {
      active.delete(key)
      prev.unbind()
    }
    const unbind = attach(el, key)
    active.set(key, { el, unbind })
    return () => {
      const current = active.get(key)
      if (current?.el === el) {
        active.delete(key)
        current.unbind()
      }
    }
  }
}

export const liquidKanban = definePrimitive({
  name: "liquid-kanban",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    boosted: "list",
    defaultBoosted: "list",
    onBoostedChange: "callback",
    lanes: "list",
    cards: "list",
    maxPerLane: "value",
    disabled: "boolean",
  },
  controlled: ["value", "boosted"],
  live: ["swiping"],
  state: (options: LiquidKanbanOptions): LiquidKanbanState => ({
    value: cloneLists(options.value ?? options.defaultValue ?? INITIAL_LISTS),
    moving: null,
    boosted: [...(options.boosted ?? options.defaultBoosted ?? INITIAL_BOOSTED)],
    focused: null,
    swipeOpen: null,
    swiping: null,
    lanes: options.lanes ?? LANES,
    cards: options.cards ?? CARDS,
    maxPerLane: options.maxPerLane,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.boosted !== undefined ? { boosted: options.boosted } : {}),
    ...(options.lanes !== undefined ? { lanes: options.lanes } : {}),
    ...(options.cards !== undefined ? { cards: options.cards } : {}),
    ...(options.maxPerLane !== undefined ? { maxPerLane: options.maxPerLane } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    // Tracks pending controlled updates across synchronous multi-step agent.act() batches.
    let pendingValue: TransferLists | null = null
    let pendingBoosted: string[] | null = null
    context.onOptions(() => {
      pendingValue = null
      pendingBoosted = null
    })

    const currentValue = () => pendingValue ?? store.get().value
    const currentBoosted = () => pendingBoosted ?? store.get().boosted

    const laneIds = () => {
      const { lanes, value } = store.get()
      return lanes.length ? lanes.map((lane) => lane.id) : Object.keys(value)
    }

    const laneLabelOf = (laneId: string) =>
      store.get().lanes.find((lane) => lane.id === laneId)?.label ?? laneId

    const cardTitleOf = (cardId: string) =>
      store.get().cards.find((card) => card.id === cardId)?.title ?? cardId

    const findLaneIn = (lists: TransferLists, cardId: string): string | undefined =>
      Object.keys(lists).find((lane) => lists[lane]?.includes(cardId))

    const commitValue = (
      next: TransferLists,
      details: {
        reason: LiquidKanbanValueChangeReason
        event?: Event
        key?: string
        from?: string
        to?: string
        index?: number
      }
    ) => {
      const prev = pendingValue
      pendingValue = next
      const ok = change("value", next, details as never)
      if (!ok) pendingValue = prev
      return ok
    }

    const commitBoosted = (
      next: string[],
      details: {
        reason: LiquidKanbanBoostChangeReason
        event?: Event
        cardId?: string
      }
    ) => {
      const prev = pendingBoosted
      pendingBoosted = next
      const ok = change("boosted", next, details as never)
      if (!ok) pendingBoosted = prev
      return ok
    }

    const acceptsLane = (cardId: string, laneId: string) => {
      const limits = store.get().maxPerLane
      const limit = limits?.[laneId]
      if (limit === undefined) return true
      const existing = currentValue()[laneId] ?? []
      return existing.filter((id) => id !== cardId).length < limit
    }

    const transfer = createTransfer(context, {
      key: "value",
      draft: "moving",
      order: laneIds,
      accepts: acceptsLane,
      disabled: () => store.get().disabled,
      label: cardTitleOf,
      listLabel: laneLabelOf,
      createAutoScroll: false,
      set: (next, details) => commitValue(next, details),
    })

    const roving = createRovingFocus<LiquidKanbanState, CardProps>(context, {
      slot: "card",
      key: "focused",
      orientation: () => "vertical",
      loop: () => false,
      disabled: () => store.get().disabled,
    })

    const recovery = createFocusRecovery<CardProps>({
      fallback: (lost) => {
        const relocated = context.element("card", lost.key)
        if (relocated && relocated.isConnected) return relocated

        const lists = transfer.lists(store.get())
        const sameLane = lists[lost.props.lane] ?? []
        if (sameLane.length > 0) {
          const neighborKey =
            sameLane[lost.props.index] ?? sameLane[sameLane.length - 1]
          const neighborEl = neighborKey
            ? context.element("card", neighborKey)
            : undefined
          if (neighborEl && neighborEl.isConnected) return neighborEl
        }

        const remaining = roving.items()
        return remaining[0]?.el
      },
    })

    const boostCard = (
      cardId: string,
      desired?: boolean,
      event?: Event,
      reason: LiquidKanbanBoostChangeReason = "imperative"
    ) => {
      if (store.get().disabled) return false
      const known =
        store.get().cards.some((c) => c.id === cardId) ||
        findLaneIn(currentValue(), cardId) !== undefined
      if (!known) {
        throw new Error(`Unknown card "${cardId}".`)
      }
      const list = currentBoosted()
      const isBoosted = list.includes(cardId)
      const target = desired === undefined ? !isBoosted : Boolean(desired)
      if (target === isBoosted) return true
      const next = target
        ? [...list, cardId]
        : list.filter((id) => id !== cardId)
      const ok = commitBoosted(next, { reason, event, cardId })
      if (ok && reason !== "imperative") {
        announce(
          `${cardTitleOf(cardId)} ${target ? "boosted to priority orbit" : "boost cleared"}`,
          { priority: "polite" }
        )
      }
      return ok
    }

    const archiveCard = (
      cardId: string,
      event?: Event,
      reason: LiquidKanbanValueChangeReason = "archive"
    ) => {
      if (store.get().disabled) return false
      const lists = currentValue()
      const from = findLaneIn(lists, cardId)
      if (!from) return false
      const next = removeCardFromLists(lists, cardId)
      const ok = commitValue(next, {
        reason,
        event,
        key: cardId,
        from,
        to: "archived",
      })
      if (ok) {
        swipe.close()
        if (reason !== "imperative") {
          announce(`${cardTitleOf(cardId)} archived from ${laneLabelOf(from)}`, {
            priority: "polite",
          })
        }
      }
      return ok
    }

    const swipe = createSwipeActions(context, {
      key: "swipeOpen",
      draft: "swiping",
      disabled: () => store.get().disabled,
      fullSwipe: () => 0.55,
      onFullSwipe: (key, side, { event }) =>
        side === "start"
          ? boostCard(key, undefined, event, "swipe")
          : archiveCard(key, event, "swipe"),
    })

    let stopTouchSwipe: (() => void) | null = null

    const cancelSwipe = () => {
      if (stopTouchSwipe) {
        stopTouchSwipe()
        stopTouchSwipe = null
      }
      if (store.get().swiping) {
        store.set({ swiping: null })
      }
      swipe.close()
    }

    context.onDestroy(() => {
      if (stopTouchSwipe) {
        stopTouchSwipe()
        stopTouchSwipe = null
      }
    })

    const startTouchSwipe = (event: PointerEvent, key: string, rowEl: HTMLElement) => {
      if (store.get().disabled || event.button !== 0 || event.defaultPrevented) {
        return
      }
      if (event.isPrimary === false) return
      if (stopTouchSwipe) {
        stopTouchSwipe()
        stopTouchSwipe = null
      }

      const doc = rowEl.ownerDocument
      const pointerId = event.pointerId
      const startX = event.clientX
      const startY = event.clientY
      const rtl =
        typeof getComputedStyle === "function" &&
        getComputedStyle(rowEl).direction === "rtl"
      const sideOf = (x: number): SwipeSide => (x > 0 !== rtl ? "start" : "end")
      const trayWidth = (side: SwipeSide) => {
        const tray = rowEl.querySelector<HTMLElement>(
          `[data-slot="liquid-kanban-actions"][data-side="${side}"]`
        )
        return tray?.getBoundingClientRect().width ?? 0
      }

      const horizontalIntentMinPx = 24
      const verticalAbortPx = 12
      let engaged = false
      let lastDraft: (SwipeDraft & { side: SwipeSide }) | null = null

      const releaseCapture = () => {
        try {
          if (rowEl.hasPointerCapture?.(pointerId)) {
            rowEl.releasePointerCapture(pointerId)
          }
        } catch {
        }
      }

      const detach = () => {
        doc.removeEventListener("pointermove", onMove, true)
        doc.removeEventListener("pointerup", onUp, true)
        doc.removeEventListener("pointercancel", onCancel, true)
        doc.removeEventListener("keydown", onEscape, true)
        rowEl.removeEventListener("lostpointercapture", onLostCapture)
        releaseCapture()
        if (stopTouchSwipe === cancelAll) {
          stopTouchSwipe = null
        }
      }

      const cancelAll = () => {
        engaged = false
        lastDraft = null
        detach()
        store.set({ swiping: null, swipeOpen: null })
        swipe.close()
      }

      const onMove = (move: PointerEvent) => {
        if (move.pointerId !== pointerId) return
        const dx = move.clientX - startX
        const dy = move.clientY - startY
        const absX = Math.abs(dx)
        const absY = Math.abs(dy)
        if (!engaged) {
          if (absY > verticalAbortPx && absX <= 2 * absY) {
            detach()
            return
          }
          if (absX <= horizontalIntentMinPx || absX <= 2 * absY) {
            return
          }
          engaged = true
          try {
            rowEl.setPointerCapture(pointerId)
          } catch {
          }
        }
        move.preventDefault()
        const rowWidth = Math.max(1, rowEl.getBoundingClientRect().width)
        const side = sideOf(dx)
        const room = trayWidth(side)
        const limit = room > 0 ? rowWidth : 0
        const clampedX =
          limit > 0 ? Math.max(-limit, Math.min(limit, dx)) : 0
        const full = room > 0 && Math.abs(clampedX) >= rowWidth * 0.55
        lastDraft = { key, x: clampedX, side, full }
        store.set({ swiping: { key, x: clampedX, full } })
      }

      const onUp = (up: PointerEvent) => {
        if (up.pointerId !== pointerId) return
        const draft = lastDraft
        const wasEngaged = engaged
        engaged = false
        lastDraft = null
        detach()
        if (!wasEngaged || !draft) {
          if (store.get().swiping) store.set({ swiping: null })
          return
        }
        if (draft.full) {
          store.set({ swiping: null })
          if (draft.side === "start") {
            boostCard(key, undefined, up, "swipe")
          } else {
            archiveCard(key, up, "swipe")
          }
          swipe.close()
          return
        }
        const room = trayWidth(draft.side)
        if (room > 0 && Math.abs(draft.x) >= room / 2) {
          swipe.show(key, draft.side)
        } else {
          store.set({ swiping: null, swipeOpen: null })
        }
      }

      const onCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return
        cancelAll()
      }

      const onEscape = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key !== "Escape") return
        keyEvent.preventDefault()
        keyEvent.stopPropagation()
        cancelAll()
      }

      const onLostCapture = (event: Event) => {
        if (
          "pointerId" in event &&
          (event as PointerEvent).pointerId !== pointerId
        ) {
          return
        }
        if (engaged) {
          cancelAll()
        }
      }

      stopTouchSwipe = cancelAll
      doc.addEventListener("pointermove", onMove, true)
      doc.addEventListener("pointerup", onUp, true)
      doc.addEventListener("pointercancel", onCancel, true)
      doc.addEventListener("keydown", onEscape, true)
      rowEl.addEventListener("lostpointercapture", onLostCapture)
    }

    const contentPointerDown = (event: PointerEvent, key: string) => {
      if (store.get().disabled || event.button !== 0 || event.defaultPrevented) {
        return
      }
      const openSwipe = swipe.open()
      if (openSwipe) {
        swipe.close()
        if (openSwipe.key === key && event.pointerType === "touch") {
          return
        }
      }
      if (event.pointerType === "touch") {
        const rowEl = context.element("card", key)
        if (rowEl) startTouchSwipe(event, key, rowEl)
        return
      }
      cancelSwipe()
      transfer.pointerdown(event, key)
    }

    const moveCard = (cardId: string, toLane: string, index = 0) => {
      if (store.get().disabled) return false
      const validLanes = laneIds()
      if (!validLanes.includes(toLane)) {
        throw new Error(
          `No lane "${toLane}". Lanes: ${validLanes.join(", ")}.`
        )
      }
      const known =
        store.get().cards.some((c) => c.id === cardId) ||
        findLaneIn(currentValue(), cardId) !== undefined
      if (!known) {
        throw new Error(`Unknown card "${cardId}".`)
      }
      if (!acceptsLane(cardId, toLane)) {
        throw new Error(`Lane "${laneLabelOf(toLane)}" is at capacity.`)
      }
      const lists = currentValue()
      const from = findLaneIn(lists, cardId) ?? "archived"
      const clampedIndex = Math.max(0, Math.floor(Number(index) || 0))
      const next = moveCardInLists(lists, cardId, toLane as "intake", clampedIndex)
      const ok = commitValue(next, {
        reason: "imperative",
        key: cardId,
        from,
        to: toLane,
        index: clampedIndex,
      })
      if (ok) {
        swipe.close()
        const active = typeof document !== "undefined" ? document.activeElement : null
        const prevEl = context.element("card", cardId)
        if (prevEl && active && (active === prevEl || prevEl.contains(active))) {
          keepFocus(() => context.element("card", cardId))
        }
      }
      return ok
    }

    const setValue = (next: TransferLists) => {
      if (store.get().disabled) return false
      if (!isPlainLists(next)) {
        throw new Error("Board value must be a lane-to-card-IDs map.")
      }
      swipe.close()
      return commitValue(cloneLists(next), { reason: "imperative" })
    }

    const setBoosted = (next: string[]) => {
      if (store.get().disabled) return false
      if (!Array.isArray(next) || !next.every((id) => typeof id === "string")) {
        throw new Error("Boosted value must be a list of card IDs.")
      }
      return commitBoosted(Array.from(new Set(next)), { reason: "imperative" })
    }

    const allItems = () => {
      const lists = currentValue()
      const cards = store.get().cards
      return cards.map((card) => {
        const lane = findLaneIn(lists, card.id)
        return {
          value: card.id,
          label: `${card.title} (${lane ? laneLabelOf(lane) : "Archived"})`,
        }
      })
    }

    const cardKeydown = (event: KeyboardEvent, el: HTMLElement, key: string) => {
      if (transfer.moving(store.get(), key)) {
        withSource("keyboard", () => transfer.keydown(event, key))
        return
      }
      if (event.target === el && (event.key === " " || event.key === "Enter")) {
        swipe.close()
        withSource("keyboard", () => transfer.keydown(event, key))
        return
      }
      if (swipe.keydown(event, key)) return
      roving.keydown(event, el)
    }

    const bindTransferItem = createExclusiveBind<string>((el, key) =>
      transfer.bindItem(el, key)
    )
    const bindSwipeRow = createExclusiveBind<string>((el, key) =>
      swipe.bindRow(el, key)
    )
    const bindSwipeActions = createExclusiveBind<string>((el, compositeKey) => {
      const splitAt = compositeKey.lastIndexOf("\u001f")
      const card = compositeKey.slice(0, splitAt)
      const side = compositeKey.slice(splitAt + 1) as SwipeSide
      return swipe.bindActions(el, card, side)
    })

    return {
      transfer,
      swipe,
      roving,
      recovery,
      bindTransferItem,
      bindSwipeRow,
      bindSwipeActions,
      setValue,
      setBoosted,
      moveCard,
      boostCard,
      archiveCard,
      allItems,
      cardKeydown,
      cancelSwipe,
      contentPointerDown,
      cardElement: (key: string) => context.element("card", key),
    }
  },
  slots: (slot) => ({
    root: slot<{}, LiquidKanbanRootState>({
      role: "group",
      state: (state, { api }) => ({
        lists: api.transfer.lists(state),
        moving: state.moving,
        boosted: state.boosted,
        swipeOpen: state.swipeOpen,
        disabled: state.disabled,
      }),
      attrs: (state) => ({
        "data-moving": state.moving ? "" : undefined,
        "data-dragging": state.moving?.pointer ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { api, store }) => {
          if (event.key !== "Escape") return
          const state = store.get()
          if (state.swiping) {
            event.preventDefault()
            api.cancelSwipe()
          } else if (state.swipeOpen) {
            event.preventDefault()
            api.swipe.close({ focus: true })
          }
          if (state.moving) {
            event.preventDefault()
            api.transfer.cancel()
          }
        },
      },
    }),
    lane: slot<LaneProps, LiquidKanbanLaneState>({
      role: "list",
      props: { value: "string" },
      state: (state, { api, key }) => {
        const lists = api.transfer.lists(state)
        const count = lists[key]?.length ?? 0
        const over =
          state.moving !== null &&
          (state.moving.lists[key]?.includes(state.moving.key) ?? false)
        const source = state.moving?.from === key
        return { over, source, empty: count === 0, count }
      },
      attrs: (state, { api, key }) => {
        const lists = api.transfer.lists(state)
        const count = lists[key]?.length ?? 0
        const over =
          state.moving !== null &&
          (state.moving.lists[key]?.includes(state.moving.key) ?? false)
        const source = state.moving?.from === key
        return {
          "data-lane": key,
          "data-over": over ? "" : undefined,
          "data-source": source ? "" : undefined,
          "data-empty": count === 0 ? "" : undefined,
        }
      },
      bind: (el, { api, key }) => api.transfer.bindList(el, key),
    }),
    card: slot<CardProps, LiquidKanbanCardState>({
      role: "listitem",
      props: {
        value: "string",
        lane: "string",
        index: "number",
      },
      state: (state, { api, key }) => ({
        moving: api.transfer.moving(state, key),
        dragging: api.transfer.dragging(state, key),
        boosted: state.boosted.includes(key),
        swipeSide: state.swipeOpen?.key === key ? state.swipeOpen.side : null,
      }),
      attrs: (state, part) => {
        const moving = part.api.transfer.moving(state, part.key)
        const dragging = part.api.transfer.dragging(state, part.key)
        const boosted = state.boosted.includes(part.key)
        const laneItems = part.api.transfer.lists(state)[part.props.lane] ?? []
        const pos = laneItems.indexOf(part.key)
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-posinset": pos >= 0 ? String(pos + 1) : undefined,
          "aria-setsize": laneItems.length ? String(laneItems.length) : undefined,
          "data-lane": part.props.lane,
          "data-moving": moving ? "" : undefined,
          "data-dragging": dragging ? "" : undefined,
          "data-boosted": boosted ? "" : undefined,
          "data-swipe-open":
            state.swipeOpen?.key === part.key ? state.swipeOpen.side : undefined,
        }
      },
      on: {
        keydown: (event, { el, key, api }) => {
          if (el) api.cardKeydown(event, el, key)
        },
      },
      bind: (el, part) => {
        const cleanups = [
          part.api.bindTransferItem(el, part.key),
          part.api.bindSwipeRow(el, part.key),
          part.api.roving.bind(el, part),
          part.api.recovery.bind(el, part),
        ]
        return () => {
          for (const cleanup of cleanups) cleanup()
        }
      },
    }),
    handle: slot<CardPartProps>({
      props: { value: "string" },
      attrs: (state, { api, key }) => ({
        "data-dragging": api.transfer.dragging(state, key) ? "" : undefined,
        "data-moving": api.transfer.moving(state, key) ? "" : undefined,
      }),
      on: {
        pointerdown: (event, { api, key }) => {
          const target = event.target as Element | null
          if (target?.closest("button, [data-no-drag]")) {
            return
          }
          api.cancelSwipe()
          event.stopPropagation()
          api.transfer.pointerdown(event, key)
        },
      },
    }),
    content: slot<CardPartProps>({
      props: { value: "string" },
      attrs: (state, { api, key }) => ({
        "data-dragging": api.transfer.dragging(state, key) ? "" : undefined,
        style: css({ transform: "translateX(var(--swipe-x, 0px))" }),
      }),
      live: live((state, { api, key }) => api.swipe.contentAttrs(state, key)),
      on: {
        pointerdown: (event, { api, key }) => {
          const target = event.target as Element | null
          if (
            target?.closest(
              '[data-slot="liquid-kanban-handle"], [data-slot="liquid-kanban-action"], button, [data-no-drag]'
            )
          ) {
            return
          }
          api.contentPointerDown(event, key)
        },
      },
    }),
    actions: slot<SwipeActionsProps>({
      props: {
        id: "string",
        card: "string",
        side: "string",
      },
      // Keep inert in sync synchronously so keyboard swipe can focus tray buttons before React commits.
      direct: direct(["inert"]),
      attrs: (state, { api, props }) =>
        api.swipe.actionsAttrs(state, props.card, props.side),
      bind: (el, { api, props }) =>
        api.bindSwipeActions(el, `${props.card}\u001f${props.side}`),
    }),
    action: slot<SwipeActionProps>({
      role: "button",
      focus: "native",
      props: {
        id: "string",
        card: "string",
        kind: "string",
      },
      attrs: (state, { props }) => ({
        type: "button",
        "data-kind": props.kind,
        "aria-pressed":
          props.kind === "boost"
            ? String(state.boosted.includes(props.card))
            : undefined,
      }),
      press: ({ api, props }, event) => {
        if (props.kind === "boost") {
          api.boostCard(props.card, undefined, event, "item-press")
          api.swipe.close({ focus: true })
          return
        }
        api.archiveCard(props.card, event, "archive")
      },
    }),
  }),
  agent: {
    actions: ["setValue", "moveCard", "boostCard", "setBoosted", "archiveCard"],
    items: (api) => api.allItems(),
  },
})
