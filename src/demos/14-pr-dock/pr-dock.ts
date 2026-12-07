import {
  announce,
  createChange,
  createController,
  createFocusRecovery,
  createReorder,
  createRovingFocus,
  createUndoStack,
  definePrimitive,
  isRTL,
  keepFocus,
  matchesShortcut,
  selects,
  type ChangeDetails,
  type ChangeOptions,
  type ReorderDraft,
  type ReorderReason,
} from "@ui-sdk/core"
import {
  CANONICAL_STACK_ORDER,
  DEFAULT_ACTIVE_PR,
  PR_BY_ID,
  evaluateStackOrder,
  getCanonicalOrder,
  normalizeOrder,
  resolvePrId,
  type PrId,
} from "./data"

export type PrDockOrderReason =
  | ReorderReason
  | "resolve-conflict"
  | "undo"
  | "redo"

export type PrDockActivePrReason =
  | "item-press"
  | "list-navigation"
  | "drag"
  | "resolve-conflict"
  | "imperative"

export type PrDockResolvedReason =
  | "resolve-conflict"
  | "drag"
  | "move-key"
  | "undo"
  | "redo"
  | "imperative"

export type PrDockShipReason = "ship-stack" | "imperative"

export type PrDockController = {
  selectPR: (prRef: string) => boolean
  reorderStack: (prRefOrOrder: string | string[], toIndex?: number) => boolean
  resolveConflict: () => boolean
  shipStack: () => boolean
  undo: () => boolean
  redo: () => boolean
  resetHistory: (order?: PrId[]) => void
}

export function createPrDockController() {
  return createController<PrDockController>()
}

export type PrDockOptions = {
  activePr?: PrId
  defaultActivePr?: PrId
  onActivePrChange?: (
    value: PrId,
    details: ChangeDetails<PrDockActivePrReason>
  ) => void
  order?: PrId[]
  defaultOrder?: PrId[]
  onOrderChange?: (
    value: PrId[],
    details: ChangeDetails<PrDockOrderReason>
  ) => void
  resolvedPrs?: PrId[]
  defaultResolvedPrs?: PrId[]
  onResolvedPrsChange?: (
    value: PrId[],
    details: ChangeDetails<PrDockResolvedReason>
  ) => void
  shipped?: boolean
  defaultShipped?: boolean
  onShippedChange?: (
    value: boolean,
    details: ChangeDetails<PrDockShipReason>
  ) => void
  onHistoryChange?: (flags: { canUndo: boolean; canRedo: boolean }) => void
  maxScale?: number
  magnificationRadius?: number
  disabled?: boolean
  controller?: PrDockController
}

type PointerDragState = {
  key: PrId
  fromIndex: number
  insertionIndex: number
}

type UndoSnapshot = {
  order: PrId[]
  resolvedPrs: PrId[]
}

export type PrDockState = {
  activePr: PrId
  order: PrId[]
  resolvedPrs: PrId[]
  shipped: boolean
  focused: string | null
  moving: ReorderDraft | null
  pointerDrag: PointerDragState | null
  canUndo: boolean
  canRedo: boolean
  maxScale: number
  magnificationRadius: number
  disabled: boolean
}

type PrDockItemProps = {
  value: PrId
}

const DRAG_THRESHOLD_PX = 5

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false
  }
  return true
}

function moveInOrder(order: readonly PrId[], key: PrId, toIndex: number): PrId[] {
  const next = [...order]
  const fromIndex = next.indexOf(key)
  if (fromIndex === -1) return next
  const clamped = Math.max(0, Math.min(next.length - 1, toIndex))
  if (fromIndex === clamped) return next
  const [item] = next.splice(fromIndex, 1)
  next.splice(clamped, 0, item)
  return next
}

export const prDock = definePrimitive({
  name: "pr-dock",
  options: {
    activePr: "string",
    defaultActivePr: "string",
    onActivePrChange: "callback",
    order: "list",
    defaultOrder: "list",
    onOrderChange: "callback",
    resolvedPrs: "list",
    defaultResolvedPrs: "list",
    onResolvedPrsChange: "callback",
    shipped: "boolean",
    defaultShipped: "boolean",
    onShippedChange: "callback",
    onHistoryChange: "callback",
    maxScale: "number",
    magnificationRadius: "number",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["activePr", "order", "resolvedPrs", "shipped"],
  state: (options: PrDockOptions): PrDockState => ({
    activePr:
      resolvePrId(options.activePr ?? options.defaultActivePr ?? DEFAULT_ACTIVE_PR) ??
      DEFAULT_ACTIVE_PR,
    order: normalizeOrder(options.order ?? options.defaultOrder ?? CANONICAL_STACK_ORDER),
    resolvedPrs: (options.resolvedPrs ?? options.defaultResolvedPrs ?? []).filter(
      (id): id is PrId => resolvePrId(id) !== null
    ),
    shipped: options.shipped ?? options.defaultShipped ?? false,
    focused: null,
    moving: null,
    pointerDrag: null,
    canUndo: false,
    canRedo: false,
    maxScale: options.maxScale ?? 1.15,
    magnificationRadius: options.magnificationRadius ?? 185,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.activePr !== undefined
      ? { activePr: resolvePrId(options.activePr) ?? DEFAULT_ACTIVE_PR }
      : {}),
    ...(options.order !== undefined ? { order: normalizeOrder(options.order) } : {}),
    ...(options.resolvedPrs !== undefined
      ? {
          resolvedPrs: options.resolvedPrs.filter(
            (id): id is PrId => resolvePrId(id) !== null
          ),
        }
      : {}),
    ...(options.shipped !== undefined ? { shipped: options.shipped } : {}),
    ...(options.maxScale !== undefined ? { maxScale: options.maxScale } : {}),
    ...(options.magnificationRadius !== undefined
      ? { magnificationRadius: options.magnificationRadius }
      : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    let pendingOrder: PrId[] | null = null
    let pendingActivePr: PrId | null = null
    let pendingResolved: PrId[] | null = null
    let pendingShipped: boolean | null = null
    let ignoreNextClick = false
    let activeDragCleanup: (() => void) | null = null

    context.onOptions(() => {
      pendingOrder = null
      pendingActivePr = null
      pendingResolved = null
      pendingShipped = null
    })

    context.onDestroy(() => {
      activeDragCleanup?.()
      activeDragCleanup = null
    })

    const currentOrder = (): PrId[] => pendingOrder ?? store.get().order
    const currentActivePr = (): PrId => pendingActivePr ?? store.get().activePr
    const currentResolved = (): PrId[] => pendingResolved ?? store.get().resolvedPrs
    const currentShipped = (): boolean => pendingShipped ?? store.get().shipped

    const undoStack = createUndoStack<UndoSnapshot>(
      {
        order: [...store.get().order],
        resolvedPrs: [...store.get().resolvedPrs],
      },
      { limit: 40 }
    )

    const syncUndoFlags = () => {
      const flags = {
        canUndo: undoStack.canUndo(),
        canRedo: undoStack.canRedo(),
      }
      store.set(flags)
      context.options().onHistoryChange?.(flags)
    }

    const resetHistory = (order?: PrId[]) => {
      undoStack.reset({
        order: normalizeOrder(order ?? CANONICAL_STACK_ORDER),
        resolvedPrs: [],
      })
      syncUndoFlags()
    }

    const commitOrder = (
      nextOrder: PrId[],
      options: {
        reason: PrDockOrderReason
        event?: Event
        recordUndo?: boolean
        nextResolved?: PrId[]
      }
    ): boolean => {
      const normalized = normalizeOrder(nextOrder)
      const prevOrder = pendingOrder
      pendingOrder = normalized
      const ok = change("order", normalized, {
        reason: options.reason,
        event: options.event,
      })
      if (!ok) {
        pendingOrder = prevOrder
        return false
      }
      const nextResolved = options.nextResolved ?? []
      if (!arraysEqual(currentResolved(), nextResolved)) {
        const prevResolved = pendingResolved
        pendingResolved = nextResolved
        const resolvedOk = change("resolvedPrs", nextResolved, {
          reason:
            options.reason === "resolve-conflict" ||
            options.reason === "drag" ||
            options.reason === "move-key" ||
            options.reason === "undo" ||
            options.reason === "redo"
              ? options.reason
              : "imperative",
          event: options.event,
        })
        if (!resolvedOk) pendingResolved = prevResolved
      }
      if (currentShipped()) {
        const prevShipped = pendingShipped
        pendingShipped = false
        const shipResetOk = change("shipped", false, {
          reason: "imperative",
          event: options.event,
        })
        if (!shipResetOk) pendingShipped = prevShipped
      }
      if (options.recordUndo !== false) {
        undoStack.record({
          order: [...normalized],
          resolvedPrs: [...nextResolved],
        })
        syncUndoFlags()
      }
      return true
    }

    const selectPR = (
      prRef: string,
      options?: ChangeOptions<PrDockActivePrReason>
    ): boolean => {
      if (store.get().disabled) return false
      const resolved = resolvePrId(prRef)
      if (!resolved) {
        throw new Error(
          `Unknown PR "${prRef}". Valid PRs: ${CANONICAL_STACK_ORDER.map((id) => PR_BY_ID[id].tag).join(", ")}.`
        )
      }
      roving.remember(resolved)
      const prevActive = pendingActivePr
      pendingActivePr = resolved
      const ok = change("activePr", resolved, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (!ok) pendingActivePr = prevActive
      return ok
    }

    const reorder = createReorder<PrDockState, PrDockItemProps>(context, {
      slot: "item",
      key: "order",
      draft: "moving",
      orientation: () => "horizontal",
      disabled: () => store.get().disabled,
      label: (key) => {
        const pr = resolvePrId(key)
        return pr ? `${PR_BY_ID[pr].tag} ${PR_BY_ID[pr].shortSlug}` : key
      },
      set: (nextOrder, details) => {
        const normalized = normalizeOrder(nextOrder)
        const ok = commitOrder(normalized, {
          reason: details.reason,
          event: details.event,
        })
        if (ok) {
          const movedKey = store.get().moving?.key ?? store.get().focused
          const evalResult = evaluateStackOrder(normalized)
          if (movedKey && resolvePrId(movedKey)) {
            selectPR(movedKey, {
              reason: details.reason === "drag" ? "drag" : "list-navigation",
              event: details.event,
            })
            if (details.reason === "move-key") {
              keepFocus(() => context.element("item", movedKey))
            }
          } else if (evalResult.conflictedIds[0]) {
            selectPR(evalResult.conflictedIds[0], {
              reason: "list-navigation",
              event: details.event,
            })
          }
        }
        return ok
      },
    })

    const roving = createRovingFocus<PrDockState, PrDockItemProps>(context, {
      slot: "item",
      key: "focused",
      orientation: () => "horizontal",
      loop: () => false,
      disabled: () => store.get().disabled,
      preferred: (item) => item.key === store.get().activePr,
      claims: (state, item) => item.key === state.activePr,
    })

    const recovery = createFocusRecovery<PrDockItemProps>({
      fallback: (lost) => {
        const order = reorder.order(store.get())
        const at = order.indexOf(lost.key)
        const nextKey = order[at] ?? order[at - 1] ?? order[0]
        return nextKey ? context.element("item", nextKey) : undefined
      },
    })

    const allItems = () =>
      reorder.order(store.get()).map((id) => {
        const pr = PR_BY_ID[id as PrId]
        return {
          value: id,
          label: `${pr.tag} ${pr.shortSlug}`,
        }
      })

    const reorderStack = (
      prRefOrOrder: string | string[],
      toIndex?: number,
      options?: ChangeOptions<PrDockOrderReason>
    ): boolean => {
      if (store.get().disabled) return false
      const base = currentOrder()
      let nextOrder: PrId[]
      let focusPr: PrId | null = null

      if (Array.isArray(prRefOrOrder)) {
        const resolvedList: PrId[] = []
        for (const entry of prRefOrOrder) {
          const resolved = resolvePrId(entry)
          if (!resolved) {
            throw new Error(`Unknown PR "${entry}" in stack order.`)
          }
          resolvedList.push(resolved)
        }
        nextOrder = normalizeOrder(resolvedList)
      } else {
        const resolved = resolvePrId(prRefOrOrder)
        if (!resolved) {
          throw new Error(
            `Unknown PR "${prRefOrOrder}". Valid PRs: ${CANONICAL_STACK_ORDER.map((id) => PR_BY_ID[id].tag).join(", ")}.`
          )
        }
        if (
          typeof toIndex !== "number" ||
          !Number.isInteger(toIndex) ||
          toIndex < 0 ||
          toIndex >= base.length
        ) {
          throw new Error(
            `Target index ${String(toIndex)} must be an integer between 0 and ${base.length - 1}.`
          )
        }
        nextOrder = moveInOrder(base, resolved, toIndex)
        focusPr = resolved
      }

      if (arraysEqual(base, nextOrder)) return false
      const ok = commitOrder(nextOrder, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (!ok) return false

      const evalAfter = evaluateStackOrder(nextOrder)
      if (focusPr) {
        selectPR(focusPr, {
          reason: options?.reason === "drag" ? "drag" : "imperative",
          event: options?.event,
        })
      } else if (evalAfter.conflictedIds.length > 0) {
        selectPR(evalAfter.conflictedIds[0], {
          reason: "imperative",
          event: options?.event,
        })
      }
      return true
    }

    const resolveConflict = (
      options?: ChangeOptions<PrDockOrderReason>
    ): boolean => {
      if (store.get().disabled) return false
      const before = currentOrder()
      const evalBefore = evaluateStackOrder(before)
      const canonical = getCanonicalOrder()
      if (evalBefore.isClean && arraysEqual(before, canonical)) {
        return false
      }
      const newlyResolved =
        evalBefore.conflictedIds.length > 0
          ? [...evalBefore.conflictedIds]
          : [currentActivePr()]

      const ok = commitOrder(canonical, {
        reason: options?.reason ?? "resolve-conflict",
        event: options?.event,
        nextResolved: newlyResolved,
      })
      if (!ok) return false

      if (!newlyResolved.includes(currentActivePr()) && newlyResolved[0]) {
        selectPR(newlyResolved[0], {
          reason: "resolve-conflict",
          event: options?.event,
        })
      }
      announce("Resolved stack conflicts and restored dependency order.")
      return true
    }

    const shipStack = (
      options?: ChangeOptions<PrDockShipReason>
    ): boolean => {
      if (store.get().disabled) return false
      const evalState = evaluateStackOrder(currentOrder())
      if (!evalState.isClean) {
        throw new Error(
          `Cannot ship stack with ${evalState.conflictCount} unresolved conflict(s). Run resolveConflict first.`
        )
      }
      const prevShipped = pendingShipped
      pendingShipped = true
      const ok = change("shipped", true, {
        reason: options?.reason ?? "ship-stack",
        event: options?.event,
      })
      if (!ok) {
        pendingShipped = prevShipped
        return false
      }
      announce("Shipped and merged all 5 stacked PRs to main.")
      return true
    }

    const undo = (event?: Event): boolean => {
      if (store.get().disabled) return false
      const prev = undoStack.undo()
      syncUndoFlags()
      if (!prev) return false
      return commitOrder(prev.order, {
        reason: "undo",
        event,
        recordUndo: false,
        nextResolved: prev.resolvedPrs,
      })
    }

    const redo = (event?: Event): boolean => {
      if (store.get().disabled) return false
      const next = undoStack.redo()
      syncUndoFlags()
      if (!next) return false
      return commitOrder(next.order, {
        reason: "redo",
        event,
        recordUndo: false,
        nextResolved: next.resolvedPrs,
      })
    }

    const resetProximity = (rootEl?: HTMLElement) => {
      const targetRoot = rootEl ?? context.element("root")
      targetRoot?.removeAttribute("data-magnifying")
      for (const item of roving.items()) {
        item.el.style.setProperty("--dock-scale", "1")
        item.el.style.setProperty("--dock-lift", "0px")
        item.el.style.setProperty("--dock-proximity", "0")
      }
    }

    const applyProximity = (rootEl: HTMLElement, clientX: number) => {
      const state = store.get()
      if (state.disabled || state.pointerDrag || state.moving) return
      const { maxScale, magnificationRadius } = state
      const rootRect = rootEl.getBoundingClientRect()
      rootEl.setAttribute("data-magnifying", "")
      if (rootRect.width > 0) {
        const pct = Math.max(
          0,
          Math.min(100, ((clientX - rootRect.left) / rootRect.width) * 100)
        )
        rootEl.style.setProperty("--dock-pointer-x", `${pct.toFixed(1)}%`)
      }
      for (const item of roving.items()) {
        const rect = item.el.getBoundingClientRect()
        const center = rect.left + rect.width / 2
        const dist = Math.abs(clientX - center)
        if (dist < magnificationRadius) {
          const proximity = (Math.cos((dist / magnificationRadius) * Math.PI) + 1) / 2
          const scale = 1 + (maxScale - 1) * proximity
          const lift = proximity * 8
          item.el.style.setProperty("--dock-scale", scale.toFixed(3))
          item.el.style.setProperty("--dock-lift", `${lift.toFixed(2)}px`)
          item.el.style.setProperty("--dock-proximity", proximity.toFixed(3))
        } else {
          item.el.style.setProperty("--dock-scale", "1")
          item.el.style.setProperty("--dock-lift", "0px")
          item.el.style.setProperty("--dock-proximity", "0")
        }
      }
    }

    const startPointerDrag = (
      event: PointerEvent,
      el: HTMLElement,
      key: PrId
    ) => {
      if (store.get().disabled || event.button !== 0 || store.get().moving) return
      activeDragCleanup?.()

      const rootEl = context.element("root")
      const rtl = rootEl ? isRTL(rootEl) : false
      const orderSnapshot = [...currentOrder()]
      const fromIndex = orderSnapshot.indexOf(key)
      if (fromIndex === -1) return

      const pointerId = event.pointerId
      const startX = event.clientX
      const startY = event.clientY
      let started = false
      let latestInsertion = fromIndex

      // Measure resting pill centers before drag transforms run so drop targets stay stable.
      const centers = orderSnapshot.map((id) => {
        const itemEl = context.element("item", id)
        const rect = itemEl?.getBoundingClientRect()
        return {
          id,
          center: rect ? rect.left + rect.width / 2 : 0,
        }
      })

      const computeInsertionIndex = (clientX: number): number => {
        let idx = 0
        for (const entry of centers) {
          if (rtl ? clientX < entry.center : clientX > entry.center) {
            idx += 1
          }
        }
        return idx
      }

      const cleanup = () => {
        window.removeEventListener("pointermove", onPointerMove)
        window.removeEventListener("pointerup", onPointerUp)
        window.removeEventListener("pointercancel", onPointerCancel)
        window.removeEventListener("keydown", onKeyDown, true)
        el.removeEventListener("lostpointercapture", onLostCapture)
        try {
          if (el.hasPointerCapture?.(pointerId)) {
            el.releasePointerCapture(pointerId)
          }
        } catch {
          // Synthetic jsdom PointerEvents may not register an active pointer capture.
        }
        el.style.setProperty("--drag-x", "0px")
        if (store.get().pointerDrag !== null) {
          store.set({ pointerDrag: null })
        }
        activeDragCleanup = null
      }

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return
        const dx = moveEvent.clientX - startX
        const dy = moveEvent.clientY - startY
        if (!started) {
          if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
          started = true
          resetProximity(rootEl)
          try {
            el.setPointerCapture(pointerId)
          } catch {
            // Fall back to window pointer listeners when pointer capture is unavailable.
          }
        }

        el.style.setProperty("--drag-x", `${dx.toFixed(1)}px`)
        const nextInsertion = computeInsertionIndex(moveEvent.clientX)
        latestInsertion = nextInsertion

        const prevDrag = store.get().pointerDrag
        if (
          !prevDrag ||
          prevDrag.key !== key ||
          prevDrag.insertionIndex !== nextInsertion
        ) {
          store.set({
            pointerDrag: {
              key,
              fromIndex,
              insertionIndex: nextInsertion,
            },
          })
        }
      }

      const onPointerUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return
        const didDrag = started
        const insertion = latestInsertion
        cleanup()
        if (!didDrag) return

        ignoreNextClick = true
        queueMicrotask(() => {
          ignoreNextClick = false
        })

        let targetIndex = insertion > fromIndex ? insertion - 1 : insertion
        targetIndex = Math.max(0, Math.min(orderSnapshot.length - 1, targetIndex))
        if (targetIndex !== fromIndex) {
          const nextOrder = moveInOrder(orderSnapshot, key, targetIndex)
          const ok = commitOrder(nextOrder, { reason: "drag", event: upEvent })
          if (ok) {
            selectPR(key, { reason: "drag", event: upEvent })
            const pr = PR_BY_ID[key]
            announce(
              `Moved ${pr.tag} ${pr.shortSlug} to position ${targetIndex + 1} of ${nextOrder.length}.`
            )
          }
        }
      }

      const onPointerCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return
        if (started) {
          ignoreNextClick = true
          queueMicrotask(() => {
            ignoreNextClick = false
          })
          announce("Canceled PR reorder.")
        }
        cleanup()
      }

      const onLostCapture = () => {
        if (started) {
          ignoreNextClick = true
          queueMicrotask(() => {
            ignoreNextClick = false
          })
        }
        cleanup()
      }

      const onKeyDown = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key !== "Escape") return
        if (started) {
          keyEvent.preventDefault()
          keyEvent.stopPropagation()
          announce("Canceled PR reorder.")
        }
        cleanup()
      }

      activeDragCleanup = cleanup
      window.addEventListener("pointermove", onPointerMove)
      window.addEventListener("pointerup", onPointerUp)
      window.addEventListener("pointercancel", onPointerCancel)
      window.addEventListener("keydown", onKeyDown, true)
      el.addEventListener("lostpointercapture", onLostCapture)
    }

    const pressItem = (key: PrId, event?: Event) => {
      if (store.get().disabled) return
      if (ignoreNextClick) {
        ignoreNextClick = false
        return
      }
      if (store.get().pointerDrag || store.get().moving) return
      roving.focus(key)
      selectPR(key, { reason: "item-press", event })
    }

    const keydown = (event: KeyboardEvent, el: HTMLElement, key: PrId) => {
      if (store.get().disabled) return

      if (
        matchesShortcut(event, "mod+shift+z") ||
        matchesShortcut(event, "mod+y")
      ) {
        event.preventDefault()
        redo(event)
        return
      }
      if (matchesShortcut(event, "mod+z")) {
        event.preventDefault()
        undo(event)
        return
      }

      if (store.get().moving !== null) {
        if (reorder.keydown(event, key)) return
      }

      if (event.key === " ") {
        if (reorder.keydown(event, key)) return
      }

      if (event.key === "Enter") {
        event.preventDefault()
        selectPR(key, { reason: "item-press", event })
        return
      }

      if (event.altKey && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault()
        const order = currentOrder()
        const idx = order.indexOf(key)
        const rtl = isRTL(el)
        const dir =
          (event.key === "ArrowRight" ? 1 : -1) * (rtl ? -1 : 1)
        const nextIdx = Math.max(0, Math.min(order.length - 1, idx + dir))
        if (nextIdx !== idx) {
          reorderStack(key, nextIdx, { reason: "move-key", event })
          keepFocus(() => context.element("item", key))
        }
        return
      }

      roving.keydown(event, el)
    }

    return {
      roving,
      reorder,
      recovery,
      allItems,
      selectPR,
      reorderStack,
      resolveConflict,
      shipStack,
      undo,
      redo,
      resetHistory,
      applyProximity,
      resetProximity,
      startPointerDrag,
      pressItem,
      keydown,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "listbox",
      keys: {
        none: "Each PR pill handles horizontal arrow navigation, Enter selection, Space reorder mode, and Cmd/Ctrl+Z undo.",
      },
      attrs: (state) => {
        const evalState = evaluateStackOrder(state.order)
        const dragging = state.pointerDrag !== null || state.moving !== null
        return {
          "aria-orientation": "horizontal",
          "aria-roledescription": "stacked PR dock",
          "data-active-pr": state.activePr,
          "data-dragging": dragging ? "" : undefined,
          "data-reordering": state.moving ? "" : undefined,
          "data-conflicted": !evalState.isClean ? "" : undefined,
          "data-conflict-count": String(evalState.conflictCount),
          "data-shipped": state.shipped ? "" : undefined,
          "data-can-undo": state.canUndo ? "" : undefined,
          "data-can-redo": state.canRedo ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
        }
      },
      state: (state, part) => {
        const evalState = evaluateStackOrder(state.order)
        return {
          order: part.api.reorder.order(state) as PrId[],
          activePr: state.activePr,
          dragging: state.pointerDrag !== null || state.moving !== null,
          reordering: state.moving !== null,
          conflictCount: evalState.conflictCount,
          isClean: evalState.isClean,
          shipped: state.shipped,
          canUndo: state.canUndo,
          canRedo: state.canRedo,
        }
      },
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
    item: slot<
      PrDockItemProps,
      {
        active: boolean
        focused: boolean
        grabbed: boolean
        dragging: boolean
        conflicted: boolean
        resolved: boolean
        dropBefore: boolean
        dropAfter: boolean
        position: number
        total: number
      }
    >({
      role: "option",
      focus: "roving",
      props: {
        value: "string",
      },
      selects: selects({
        activePr: ({ props }) => [props.value],
        focused: ({ key }) => [key, null],
      }),
      state: (state, part) => {
        const order = part.api.reorder.order(state) as PrId[]
        const index = order.indexOf(part.props.value)
        const evalState = evaluateStackOrder(order)
        const drag = state.pointerDrag
        const keyMoving = part.api.reorder.moving(state, part.key)
        const isPointerDragged = drag?.key === part.props.value
        const isKeyGrabbed = state.moving?.key === part.key
        const movingIndex = state.moving ? order.indexOf(state.moving.key as PrId) : -1
        const isNoOpDrag =
          drag !== null &&
          (drag.insertionIndex === drag.fromIndex ||
            drag.insertionIndex === drag.fromIndex + 1)
        const pointerDropBefore =
          drag !== null &&
          !isNoOpDrag &&
          !isPointerDragged &&
          drag.insertionIndex === index
        const pointerDropAfter =
          drag !== null &&
          !isNoOpDrag &&
          !isPointerDragged &&
          drag.insertionIndex === order.length &&
          index === order.length - 1
        const keyDropBefore =
          state.moving !== null &&
          !keyMoving &&
          movingIndex >= 0 &&
          index === movingIndex + 1
        const keyDropAfter =
          state.moving !== null &&
          !keyMoving &&
          movingIndex >= 0 &&
          index === movingIndex - 1
        return {
          active: state.activePr === part.props.value,
          focused: state.focused === part.key,
          grabbed: isPointerDragged || isKeyGrabbed,
          dragging: isPointerDragged,
          conflicted: Boolean(evalState.conflictsById[part.props.value]),
          resolved:
            evalState.isClean && state.resolvedPrs.includes(part.props.value),
          dropBefore: pointerDropBefore || keyDropBefore,
          dropAfter: pointerDropAfter || keyDropAfter,
          position: index >= 0 ? index + 1 : 1,
          total: order.length,
        }
      },
      attrs: (state, part) => {
        const order = part.api.reorder.order(state) as PrId[]
        const index = order.indexOf(part.props.value)
        const evalState = evaluateStackOrder(order)
        const drag = state.pointerDrag
        const keyMoving = part.api.reorder.moving(state, part.key)
        const isPointerDragged = drag?.key === part.props.value
        const isKeyGrabbed = state.moving?.key === part.key
        const movingIndex = state.moving ? order.indexOf(state.moving.key as PrId) : -1
        const isNoOpDrag =
          drag !== null &&
          (drag.insertionIndex === drag.fromIndex ||
            drag.insertionIndex === drag.fromIndex + 1)
        const pointerDropBefore =
          drag !== null &&
          !isNoOpDrag &&
          !isPointerDragged &&
          drag.insertionIndex === index
        const pointerDropAfter =
          drag !== null &&
          !isNoOpDrag &&
          !isPointerDragged &&
          drag.insertionIndex === order.length &&
          index === order.length - 1
        const keyDropBefore =
          state.moving !== null &&
          !keyMoving &&
          movingIndex >= 0 &&
          index === movingIndex + 1
        const keyDropAfter =
          state.moving !== null &&
          !keyMoving &&
          movingIndex >= 0 &&
          index === movingIndex - 1
        const active = state.activePr === part.props.value
        const conflicted = Boolean(evalState.conflictsById[part.props.value])
        const resolved =
          evalState.isClean && state.resolvedPrs.includes(part.props.value)
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-selected": String(active),
          "aria-disabled": state.disabled ? "true" : undefined,
          "aria-posinset": index >= 0 ? String(index + 1) : undefined,
          "aria-setsize": String(order.length),
          "aria-roledescription": "PR stack layer",
          "data-pr": part.props.value,
          "data-active": active ? "" : undefined,
          "data-focused": state.focused === part.key ? "" : undefined,
          "data-grabbed": isPointerDragged || isKeyGrabbed ? "" : undefined,
          "data-dragging": isPointerDragged ? "" : undefined,
          "data-conflicted": conflicted ? "" : undefined,
          "data-resolved": resolved ? "" : undefined,
          "data-drop-before":
            pointerDropBefore || keyDropBefore ? "" : undefined,
          "data-drop-after": pointerDropAfter || keyDropAfter ? "" : undefined,
        }
      },
      press: ({ props, api }, event) => {
        api.pressItem(props.value, event)
      },
      on: {
        keydown: (event, { el, props, api }) => {
          if (el) api.keydown(event, el, props.value)
        },
        pointerdown: (event, { el, props, api }) => {
          if (el) api.startPointerDrag(event, el, props.value)
        },
      },
      bind: (el, part) => {
        el.style.setProperty("--dock-scale", "1")
        el.style.setProperty("--dock-lift", "0px")
        el.style.setProperty("--dock-proximity", "0")
        el.style.setProperty("--drag-x", "0px")
        const pr = PR_BY_ID[part.props.value]
        if (pr) {
          el.style.setProperty("--pr-add-pct", `${pr.addPct}%`)
        }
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
    actions: ["selectPR", "reorderStack", "resolveConflict", "shipStack"],
    items: (api) => api.allItems(),
  },
})
