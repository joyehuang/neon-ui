import {
  announce,
  createChange,
  createFocusRecovery,
  createReorder,
  createRovingFocus,
  createUndoStack,
  definePrimitive,
  isRTL,
  keepFocus,
  type ChangeDetails,
  type ChangeSource,
  type ReorderDraft,
} from "@ui-sdk/core"
import { withSource } from "@ui-sdk/core/observe"
import {
  INITIAL_PR_ORDER,
  PR_BY_ID,
  computeActiveOrder,
  computeStackHealth,
  computeTopologicalOrder,
  mergeActiveIntoFullOrder,
  normalizeOrder,
  resolveSquashRoot,
  sanitizeSquashed,
  type PrHealth,
} from "./data"

export type PrSpineOrderReason = "drag" | "move-key" | "imperative" | "rebase"
export type PrSpineSquashReason = "drag" | "item-press" | "imperative"
export type PrSpineExpandReason = "item-press" | "keyboard" | "imperative"
export type PrSpineMergeReason = "item-press" | "imperative"

export type PointerDragState = {
  readonly key: string
  readonly squashTarget: string | null
  readonly insertGap: number | null
}

export type PrSpineOptions = {
  value?: string[]
  defaultValue?: string[]
  onValueChange?: (
    value: string[],
    details: ChangeDetails<PrSpineOrderReason> & {
      prId?: string
      toIndex?: number
    }
  ) => void
  squashed?: Record<string, string>
  defaultSquashed?: Record<string, string>
  onSquashedChange?: (
    value: Record<string, string>,
    details: ChangeDetails<PrSpineSquashReason> & {
      sourceId?: string
      targetId?: string
    }
  ) => void
  expanded?: string[]
  defaultExpanded?: string[]
  onExpandedChange?: (
    value: string[],
    details: ChangeDetails<PrSpineExpandReason> & {
      prId?: string
    }
  ) => void
  merged?: boolean
  defaultMerged?: boolean
  onMergedChange?: (
    value: boolean,
    details: ChangeDetails<PrSpineMergeReason>
  ) => void
  disabled?: boolean
}

export type PrSpineState = {
  value: string[]
  squashed: Record<string, string>
  expanded: string[]
  merged: boolean
  activeOrder: string[]
  moving: ReorderDraft | null
  pointerDrag: PointerDragState | null
  focused: string | null
  disabled: boolean
}

export type PrSpineRootState = {
  order: string[]
  activeOrder: string[]
  squashed: Record<string, string>
  expanded: string[]
  merged: boolean
  moving: ReorderDraft | null
  pointerDrag: PointerDragState | null
  health: Record<string, PrHealth>
  needsRebaseCount: number
  disabled: boolean
}

export type PrSpineCardState = {
  moving: boolean
  dragging: boolean
  dragMode: "reorder" | "squash" | null
  squashTarget: boolean
  dropIndicator: "before" | "after" | null
  expanded: boolean
  health: PrHealth
  merged: boolean
}

type CardProps = {
  value: string
  index: number
}

type CardControlProps = {
  value: string
}

type SquashActionProps = {
  id: string
  source: string
  target: string
}

function pointerTypeToSource(pointerType: string | undefined): ChangeSource {
  if (pointerType === "touch") return "touch"
  if (pointerType === "pen") return "pen"
  return "mouse"
}

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false
  }
  return true
}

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

function computeDropIndicator(
  state: PrSpineState,
  key: string,
  activeOrder: readonly string[]
): "before" | "after" | null {
  const drag = state.pointerDrag
  if (!drag || drag.squashTarget !== null || drag.insertGap === null) {
    return null
  }
  const fromIndex = activeOrder.indexOf(drag.key)
  const gap = drag.insertGap
  if (gap === fromIndex || gap === fromIndex + 1) return null
  const idx = activeOrder.indexOf(key)
  if (idx === -1) return null
  if (gap === idx) return "before"
  if (gap === activeOrder.length && idx === activeOrder.length - 1) {
    return "after"
  }
  return null
}

const DRAG_THRESHOLD_PX = 5

export const prSpine = definePrimitive({
  name: "pr-spine",
  options: {
    value: "list",
    defaultValue: "list",
    onValueChange: "callback",
    squashed: "value",
    defaultSquashed: "value",
    onSquashedChange: "callback",
    expanded: "list",
    defaultExpanded: "list",
    onExpandedChange: "callback",
    merged: "boolean",
    defaultMerged: "boolean",
    onMergedChange: "callback",
    disabled: "boolean",
  },
  controlled: ["value", "squashed", "expanded", "merged"],
  state: (options: PrSpineOptions): PrSpineState => {
    const value = normalizeOrder(
      options.value ?? options.defaultValue ?? INITIAL_PR_ORDER
    )
    const squashed = sanitizeSquashed(
      options.squashed ?? options.defaultSquashed ?? {}
    )
    return {
      value,
      squashed,
      expanded: [...(options.expanded ?? options.defaultExpanded ?? [])],
      merged: options.merged ?? options.defaultMerged ?? false,
      activeOrder: computeActiveOrder(value, squashed),
      moving: null,
      pointerDrag: null,
      focused: null,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => {
    const next: Partial<PrSpineState> = {}
    if (options.value !== undefined) {
      next.value = normalizeOrder(options.value)
    }
    if (options.squashed !== undefined) {
      next.squashed = sanitizeSquashed(options.squashed)
    }
    if (options.expanded !== undefined) {
      next.expanded = [...options.expanded]
    }
    if (options.merged !== undefined) {
      next.merged = options.merged
    }
    if (options.disabled !== undefined) {
      next.disabled = options.disabled
    }
    if (next.value !== undefined && next.squashed !== undefined) {
      next.activeOrder = computeActiveOrder(next.value, next.squashed)
    }
    return next
  },
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    let pendingValue: string[] | null = null
    let pendingSquashed: Record<string, string> | null = null
    let pendingExpanded: string[] | null = null
    let pendingMerged: boolean | null = null

    context.onOptions(() => {
      pendingValue = null
      pendingSquashed = null
      pendingExpanded = null
      pendingMerged = null
    })

    const syncActiveOrder = () => {
      const s = store.get()
      const derived = computeActiveOrder(s.value, s.squashed)
      if (!arraysEqual(derived, s.activeOrder)) {
        store.set({ activeOrder: derived })
      }
    }

    const unsubscribeSync = store.subscribe(syncActiveOrder)

    const currentValue = () => pendingValue ?? store.get().value
    const currentSquashed = () => pendingSquashed ?? store.get().squashed
    const currentExpanded = () => pendingExpanded ?? store.get().expanded
    const currentMerged = () => pendingMerged ?? store.get().merged
    const currentActiveOrder = () =>
      computeActiveOrder(currentValue(), currentSquashed())

    const undoStack = createUndoStack<{
      value: string[]
      squashed: Record<string, string>
    }>({
      value: [...store.get().value],
      squashed: { ...store.get().squashed },
    })

    const recordUndoSnapshot = () => {
      undoStack.record({
        value: [...currentValue()],
        squashed: { ...currentSquashed() },
      })
    }

    const labelOf = (prId: string) => {
      const pr = PR_BY_ID[prId]
      return pr ? `#${pr.number} ${pr.branch}` : prId
    }

    const commitValue = (
      next: string[],
      details: {
        reason: PrSpineOrderReason
        event?: Event
        prId?: string
        toIndex?: number
      },
      recordUndo = true
    ) => {
      const normalized = normalizeOrder(next)
      const prev = pendingValue
      pendingValue = normalized
      const ok = change("value", normalized, details as never)
      if (!ok) {
        pendingValue = prev
        return false
      }
      const nextActive = computeActiveOrder(normalized, currentSquashed())
      if (!arraysEqual(nextActive, store.get().activeOrder)) {
        store.set({ activeOrder: nextActive })
      }
      if (recordUndo) recordUndoSnapshot()
      return true
    }

    const commitSquashed = (
      next: Record<string, string>,
      details: {
        reason: PrSpineSquashReason
        event?: Event
        sourceId?: string
        targetId?: string
      },
      recordUndo = true
    ) => {
      const clean = sanitizeSquashed(next)
      const prev = pendingSquashed
      pendingSquashed = clean
      const ok = change("squashed", clean, details as never)
      if (!ok) {
        pendingSquashed = prev
        return false
      }
      const nextActive = computeActiveOrder(currentValue(), clean)
      if (!arraysEqual(nextActive, store.get().activeOrder)) {
        store.set({ activeOrder: nextActive })
      }
      if (recordUndo) recordUndoSnapshot()
      return true
    }

    const commitExpanded = (
      next: string[],
      details: {
        reason: PrSpineExpandReason
        event?: Event
        prId?: string
      }
    ) => {
      const unique = Array.from(new Set(next.filter((id) => Boolean(PR_BY_ID[id]))))
      const prev = pendingExpanded
      pendingExpanded = unique
      const ok = change("expanded", unique, details as never)
      if (!ok) pendingExpanded = prev
      return ok
    }

    const commitMerged = (
      next: boolean,
      details: {
        reason: PrSpineMergeReason
        event?: Event
      }
    ) => {
      const prev = pendingMerged
      pendingMerged = next
      const ok = change("merged", next, details as never)
      if (!ok) pendingMerged = prev
      return ok
    }

    const reorder = createReorder<PrSpineState, CardProps>(context, {
      slot: "card",
      key: "activeOrder",
      draft: "moving",
      disabled: () => store.get().disabled || currentMerged(),
      label: labelOf,
      set: (nextActiveOrder, details) => {
        const nextFull = mergeActiveIntoFullOrder(
          nextActiveOrder,
          currentValue(),
          currentSquashed()
        )
        return commitValue(nextFull, {
          reason: details.reason,
          event: details.event,
        })
      },
    })

    const roving = createRovingFocus<PrSpineState, CardProps>(context, {
      slot: "card",
      key: "focused",
      orientation: () => "vertical",
      loop: () => false,
      disabled: () => store.get().disabled,
    })

    const recovery = createFocusRecovery<CardProps>({
      fallback: (lost) => {
        const directEl = context.element("card", lost.key)
        if (directEl && directEl.isConnected) return directEl

        const squashedRoot = resolveSquashRoot(lost.key, currentSquashed())
        if (squashedRoot !== lost.key) {
          const targetEl = context.element("card", squashedRoot)
          if (targetEl && targetEl.isConnected) return targetEl
        }

        const remaining = roving.items()
        const neighbor =
          remaining[lost.props.index] ?? remaining[remaining.length - 1]
        return neighbor?.el
      },
    })

    const cardElements = new Map<string, HTMLElement>()
    const bindCardElement = createExclusiveBind<string>((el, key) => {
      cardElements.set(key, el)
      return () => {
        if (cardElements.get(key) === el) {
          cardElements.delete(key)
        }
      }
    })

    const reorderPR = (
      prId: string,
      toIndex: number,
      event?: Event,
      reason: PrSpineOrderReason = "imperative"
    ) => {
      if (store.get().disabled || currentMerged()) return false
      if (!PR_BY_ID[prId]) {
        throw new Error(`Unknown pull request "${prId}".`)
      }
      const squashed = currentSquashed()
      if (prId in squashed) {
        throw new Error(`Pull request "${prId}" is already squashed.`)
      }
      const active = currentActiveOrder()
      const fromIndex = active.indexOf(prId)
      if (fromIndex === -1) return false
      const clamped = Math.max(
        0,
        Math.min(active.length - 1, Math.floor(Number(toIndex) || 0))
      )
      if (clamped === fromIndex) return true
      const nextActive = active.filter((id) => id !== prId)
      nextActive.splice(clamped, 0, prId)
      const nextFull = mergeActiveIntoFullOrder(
        nextActive,
        currentValue(),
        squashed
      )
      const ok = commitValue(nextFull, {
        reason,
        event,
        prId,
        toIndex: clamped,
      })
      if (ok) {
        const health = computeStackHealth(nextFull, squashed)
        const rebaseCount = Object.values(health).filter(
          (item) => item.needsRebase
        ).length
        const suffix =
          rebaseCount > 0
            ? ` ${rebaseCount} pull request${rebaseCount === 1 ? "" : "s"} need rebase.`
            : " Stack order clean."
        announce(
          `Moved ${labelOf(prId)} to position ${clamped + 1} of ${nextActive.length}.${suffix}`,
          { priority: "polite" }
        )
      }
      return ok
    }

    const squashPR = (
      sourceId: string,
      targetId: string,
      event?: Event,
      reason: PrSpineSquashReason = "imperative"
    ) => {
      if (store.get().disabled || currentMerged()) return false
      if (!PR_BY_ID[sourceId]) {
        throw new Error(`Unknown source pull request "${sourceId}".`)
      }
      if (!PR_BY_ID[targetId]) {
        throw new Error(`Unknown target pull request "${targetId}".`)
      }
      if (sourceId === targetId) {
        throw new Error("Cannot squash a pull request into itself.")
      }
      const squashed = currentSquashed()
      const resolvedTarget = resolveSquashRoot(targetId, squashed)
      if (resolvedTarget === sourceId) {
        throw new Error("Circular squash target.")
      }
      const nextSquashed = { ...squashed, [sourceId]: resolvedTarget }
      const ok = commitSquashed(nextSquashed, {
        reason,
        event,
        sourceId,
        targetId: resolvedTarget,
      })
      if (ok) {
        const active = typeof document !== "undefined" ? document.activeElement : null
        const sourceEl = context.element("card", sourceId)
        if (sourceEl && active && (active === sourceEl || sourceEl.contains(active))) {
          keepFocus(() => context.element("card", resolvedTarget))
        }
        announce(
          `Squashed ${labelOf(sourceId)} into ${labelOf(resolvedTarget)}.`,
          { priority: "polite" }
        )
      }
      return ok
    }

    const rebaseStack = (
      event?: Event,
      reason: PrSpineOrderReason = "rebase"
    ) => {
      if (store.get().disabled || currentMerged()) return false
      const squashed = currentSquashed()
      const nextFull = computeTopologicalOrder(currentValue(), squashed)
      const ok = commitValue(nextFull, { reason, event })
      if (ok) {
        announce("Rebased pull request stack into clean dependency order.", {
          priority: "polite",
        })
      }
      return ok
    }

    const toggleExpand = (
      prId: string,
      event?: Event,
      reason: PrSpineExpandReason = "imperative"
    ) => {
      if (!PR_BY_ID[prId]) {
        throw new Error(`Unknown pull request "${prId}".`)
      }
      const current = currentExpanded()
      const isOpen = current.includes(prId)
      const next = isOpen
        ? current.filter((id) => id !== prId)
        : [...current, prId]
      return commitExpanded(next, { reason, event, prId })
    }

    const mergeStack = (
      event?: Event,
      reason: PrSpineMergeReason = "imperative"
    ) => {
      if (store.get().disabled) return false
      const health = computeStackHealth(currentValue(), currentSquashed())
      const needsRebase = Object.values(health).some((h) => h.needsRebase)
      if (needsRebase) {
        throw new Error(
          "Stack has pull requests that need rebase. Run rebaseStack before merging."
        )
      }
      const ok = commitMerged(true, { reason, event })
      if (ok) {
        announce("Merged pull request stack into main.", { priority: "polite" })
      }
      return ok
    }

    const setValue = (next: string[]) => {
      if (store.get().disabled) return false
      if (!Array.isArray(next) || !next.every((id) => typeof id === "string")) {
        throw new Error("Stack value must be a list of pull request IDs.")
      }
      return commitValue(next, { reason: "imperative" })
    }

    const setSquashed = (next: Record<string, string>) => {
      if (store.get().disabled) return false
      if (!next || typeof next !== "object" || Array.isArray(next)) {
        throw new Error("Squashed map must be an object of sourceId to targetId.")
      }
      return commitSquashed(next, { reason: "imperative" })
    }

    const setExpanded = (next: string[]) => {
      if (store.get().disabled) return false
      if (!Array.isArray(next) || !next.every((id) => typeof id === "string")) {
        throw new Error("Expanded value must be a list of pull request IDs.")
      }
      return commitExpanded(next, { reason: "imperative" })
    }

    const setMerged = (next: boolean) => {
      if (store.get().disabled) return false
      return commitMerged(Boolean(next), { reason: "imperative" })
    }

    const undoLocal = () => {
      const prev = undoStack.undo()
      if (!prev) return false
      commitSquashed(prev.squashed, { reason: "imperative" }, false)
      commitValue(prev.value, { reason: "imperative" }, false)
      return true
    }

    const redoLocal = () => {
      const next = undoStack.redo()
      if (!next) return false
      commitSquashed(next.squashed, { reason: "imperative" }, false)
      commitValue(next.value, { reason: "imperative" }, false)
      return true
    }

    let cleanupActivePointerDrag: (() => void) | null = null

    const hitTestPointer = (
      dragKey: string,
      clientY: number
    ): { squashTarget: string | null; insertGap: number | null } => {
      const active = currentActiveOrder()
      const fromIndex = active.indexOf(dragKey)
      if (fromIndex === -1) {
        return { squashTarget: null, insertGap: null }
      }

      const rects: { key: string; index: number; rect: DOMRect }[] = []
      for (let i = 0; i < active.length; i += 1) {
        const key = active[i]
        const el = cardElements.get(key)
        if (!el) continue
        rects.push({ key, index: i, rect: el.getBoundingClientRect() })
      }

      for (const entry of rects) {
        if (entry.key === dragKey) continue
        if (entry.rect.height <= 0) continue
        const topZone = entry.rect.top + entry.rect.height * 0.3
        const bottomZone = entry.rect.top + entry.rect.height * 0.7
        if (clientY >= topZone && clientY <= bottomZone) {
          return { squashTarget: entry.key, insertGap: null }
        }
      }

      let visualGap = active.length
      for (const entry of rects) {
        const mid = entry.rect.top + entry.rect.height / 2
        if (clientY < mid) {
          visualGap = entry.index
          break
        }
      }

      if (visualGap === fromIndex || visualGap === fromIndex + 1) {
        return { squashTarget: null, insertGap: null }
      }
      return { squashTarget: null, insertGap: visualGap }
    }

    const setExpandedForPr = (
      prId: string,
      open: boolean,
      event?: Event,
      reason: PrSpineExpandReason = "keyboard"
    ) => {
      if (!PR_BY_ID[prId]) return false
      const current = currentExpanded()
      const isOpen = current.includes(prId)
      if (isOpen === open) return false
      const next = open
        ? [...current, prId]
        : current.filter((id) => id !== prId)
      return commitExpanded(next, { reason, event, prId })
    }

    const startPointerDrag = (
      event: PointerEvent,
      key: string,
      el: HTMLElement
    ) => {
      if (store.get().disabled) return
      if (event.button !== 0) return
      const target = event.target as Element | null
      if (
        target?.closest(
          "button, a, input, select, textarea, [data-no-drag]"
        )
      ) {
        return
      }

      cleanupActivePointerDrag?.()

      const pointerId = event.pointerId
      const startX = event.clientX
      const startY = event.clientY
      let active = false
      let finished = false

      // jsdom does not implement setPointerCapture on synthetic PointerEvents.
      try {
        el.setPointerCapture?.(pointerId)
      } catch {}

      const cleanup = () => {
        if (finished) return
        finished = true
        if (cleanupActivePointerDrag === cleanup) {
          cleanupActivePointerDrag = null
        }
        window.removeEventListener("pointermove", onMove)
        window.removeEventListener("pointerup", onUp)
        window.removeEventListener("pointercancel", onCancel)
        window.removeEventListener("keydown", onKeydown)
        el.removeEventListener("lostpointercapture", onCancel)
        try {
          if (el.hasPointerCapture?.(pointerId)) {
            el.releasePointerCapture(pointerId)
          }
        } catch {}
        el.style.removeProperty("--drag-y")
        if (store.get().pointerDrag !== null) {
          store.set({ pointerDrag: null })
        }
      }

      const onMove = (moveEvent: PointerEvent) => {
        if (finished || currentMerged()) return
        if (
          pointerId !== undefined &&
          moveEvent.pointerId !== undefined &&
          moveEvent.pointerId !== pointerId
        ) {
          return
        }
        const dx = moveEvent.clientX - startX
        const dy = moveEvent.clientY - startY

        if (!active) {
          if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
          active = true
          moveEvent.preventDefault()
          const hit = hitTestPointer(key, moveEvent.clientY)
          el.style.setProperty("--drag-y", `${dy}px`)
          store.set({
            pointerDrag: {
              key,
              squashTarget: hit.squashTarget,
              insertGap: hit.insertGap,
            },
          })
          return
        }

        moveEvent.preventDefault()
        el.style.setProperty("--drag-y", `${dy}px`)
        const hit = hitTestPointer(key, moveEvent.clientY)
        const current = store.get().pointerDrag
        if (
          !current ||
          current.squashTarget !== hit.squashTarget ||
          current.insertGap !== hit.insertGap
        ) {
          store.set({
            pointerDrag: {
              key,
              squashTarget: hit.squashTarget,
              insertGap: hit.insertGap,
            },
          })
        }
      }

      const onUp = (upEvent: PointerEvent) => {
        if (finished) return
        if (
          pointerId !== undefined &&
          upEvent.pointerId !== undefined &&
          upEvent.pointerId !== pointerId
        ) {
          return
        }
        const wasActive = active
        const draft = store.get().pointerDrag
        const source = pointerTypeToSource(upEvent.pointerType)
        cleanup()

        if (!wasActive) {
          withSource(source, () => toggleExpand(key, upEvent, "item-press"))
          return
        }

        if (!draft) return
        if (draft.squashTarget) {
          withSource(source, () =>
            squashPR(draft.key, draft.squashTarget!, upEvent, "drag")
          )
          return
        }
        if (draft.insertGap !== null) {
          const currentActive = currentActiveOrder()
          const fromIndex = currentActive.indexOf(draft.key)
          if (fromIndex === -1) return
          const toIndex =
            draft.insertGap > fromIndex ? draft.insertGap - 1 : draft.insertGap
          if (toIndex !== fromIndex) {
            withSource(source, () =>
              reorderPR(draft.key, toIndex, upEvent, "drag")
            )
          }
        }
      }

      const onCancel = () => {
        if (finished) return
        const wasActive = active
        cleanup()
        if (wasActive) {
          announce(`Cancelled dragging ${labelOf(key)}.`, {
            priority: "assertive",
          })
        }
      }

      const onKeydown = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key !== "Escape") return
        keyEvent.preventDefault()
        onCancel()
      }

      cleanupActivePointerDrag = cleanup
      window.addEventListener("pointermove", onMove)
      window.addEventListener("pointerup", onUp)
      window.addEventListener("pointercancel", onCancel)
      window.addEventListener("keydown", onKeydown)
      el.addEventListener("lostpointercapture", onCancel)
    }

    context.onDestroy(() => {
      cleanupActivePointerDrag?.()
      unsubscribeSync()
    })

    const cardKeydown = (
      event: KeyboardEvent,
      el: HTMLElement,
      key: string
    ) => {
      if (store.get().moving !== null) {
        withSource("keyboard", () => reorder.keydown(event, key))
        return
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault()
        withSource("keyboard", () =>
          event.shiftKey ? redoLocal() : undoLocal()
        )
        return
      }
      if (event.target !== el) return
      if (event.key === " ") {
        withSource("keyboard", () => reorder.keydown(event, key))
        return
      }
      if (event.key === "Enter") {
        event.preventDefault()
        withSource("keyboard", () => toggleExpand(key, event, "keyboard"))
        return
      }
      const expandKey = isRTL(el) ? "ArrowLeft" : "ArrowRight"
      const collapseKey = isRTL(el) ? "ArrowRight" : "ArrowLeft"
      if (event.key === expandKey) {
        event.preventDefault()
        withSource("keyboard", () => setExpandedForPr(key, true, event, "keyboard"))
        return
      }
      if (event.key === collapseKey) {
        event.preventDefault()
        withSource("keyboard", () =>
          setExpandedForPr(key, false, event, "keyboard")
        )
        return
      }
      roving.keydown(event, el)
    }

    const allItems = () => {
      const active = currentActiveOrder()
      const squashed = currentSquashed()
      const health = computeStackHealth(currentValue(), squashed)
      return active.map((id) => {
        const pr = PR_BY_ID[id]
        const status = health[id]?.needsRebase ? "Needs Rebase" : "Ready"
        return {
          value: id,
          label: `#${pr.number} ${pr.branch} (${status})`,
        }
      })
    }

    const bindReorderItem = createExclusiveBind<string>((el, key) =>
      reorder.bind(el, { key, props: { value: key, index: 0 } })
    )

    return {
      reorder,
      roving,
      recovery,
      bindReorderItem,
      bindCardElement,
      startPointerDrag,
      cardKeydown,
      setValue,
      setSquashed,
      setExpanded,
      setMerged,
      reorderPR,
      squashPR,
      rebaseStack,
      toggleExpand,
      mergeStack,
      undoLocal,
      redoLocal,
      allItems,
    }
  },
  slots: (slot) => ({
    root: slot<{}, PrSpineRootState>({
      role: "group",
      state: (state, { api }) => {
        const activeOrder = api.reorder.order(state)
        const health = computeStackHealth(
          mergeActiveIntoFullOrder(activeOrder, state.value, state.squashed),
          state.squashed
        )
        const needsRebaseCount = Object.values(health).filter(
          (item) => item.needsRebase
        ).length
        return {
          order: state.value,
          activeOrder,
          squashed: state.squashed,
          expanded: state.expanded,
          merged: state.merged,
          moving: state.moving,
          pointerDrag: state.pointerDrag,
          health,
          needsRebaseCount,
          disabled: state.disabled,
        }
      },
      attrs: (state, { api }) => {
        const activeOrder = api.reorder.order(state)
        const health = computeStackHealth(
          mergeActiveIntoFullOrder(activeOrder, state.value, state.squashed),
          state.squashed
        )
        const needsRebase = Object.values(health).some(
          (item) => item.needsRebase
        )
        return {
          "data-moving": state.moving ? "" : undefined,
          "data-dragging": state.pointerDrag ? "" : undefined,
          "data-merged": state.merged ? "" : undefined,
          "data-needs-rebase": needsRebase ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
        }
      },
    }),
    list: slot({
      role: "list",
    }),
    card: slot<CardProps, PrSpineCardState>({
      role: "listitem",
      props: {
        value: "string",
        index: "number",
      },
      state: (state, { api, key }) => {
        const activeOrder = api.reorder.order(state)
        const healthMap = computeStackHealth(
          mergeActiveIntoFullOrder(activeOrder, state.value, state.squashed),
          state.squashed
        )
        const health = healthMap[key] ?? {
          status: "clean",
          needsRebase: false,
          conflict: false,
          effectiveParent: null,
          reason: null,
        }
        const dragging = state.pointerDrag?.key === key
        const dragMode = dragging
          ? state.pointerDrag?.squashTarget
            ? "squash"
            : "reorder"
          : null
        return {
          moving: api.reorder.moving(state, key),
          dragging,
          dragMode,
          squashTarget: state.pointerDrag?.squashTarget === key,
          dropIndicator: computeDropIndicator(state, key, activeOrder),
          expanded: state.expanded.includes(key),
          health,
          merged: state.merged,
        }
      },
      attrs: (state, part) => {
        const activeOrder = part.api.reorder.order(state)
        const pos = activeOrder.indexOf(part.key)
        const healthMap = computeStackHealth(
          mergeActiveIntoFullOrder(activeOrder, state.value, state.squashed),
          state.squashed
        )
        const health = healthMap[part.key]
        const dragging = state.pointerDrag?.key === part.key
        const moving = part.api.reorder.moving(state, part.key)
        const squashTarget = state.pointerDrag?.squashTarget === part.key
        const dropIndicator = computeDropIndicator(state, part.key, activeOrder)
        const expanded = state.expanded.includes(part.key)
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-posinset": pos >= 0 ? String(pos + 1) : undefined,
          "aria-setsize": activeOrder.length
            ? String(activeOrder.length)
            : undefined,
          "data-pr": part.key,
          "data-moving": moving ? "" : undefined,
          "data-dragging": dragging ? "" : undefined,
          "data-drag-mode": dragging
            ? state.pointerDrag?.squashTarget
              ? "squash"
              : "reorder"
            : undefined,
          "data-squash-target": squashTarget ? "" : undefined,
          "data-drop-indicator": dropIndicator ?? undefined,
          "data-expanded": expanded ? "" : undefined,
          "data-rebase": health?.needsRebase ? "needed" : "clean",
          "data-conflict": health?.conflict ? "" : undefined,
          "data-merged": state.merged ? "" : undefined,
        }
      },
      on: {
        keydown: (event, { el, api, key }) => {
          if (el) api.cardKeydown(event, el, key)
        },
        pointerdown: (event, { el, api, key }) => {
          if (el) api.startPointerDrag(event, key, el)
        },
      },
      bind: (el, part) => {
        const cleanups = [
          part.api.bindCardElement(el, part.key),
          part.api.bindReorderItem(el, part.key),
          part.api.roving.bind(el, part),
          part.api.recovery.bind(el, part),
        ]
        return () => {
          for (const cleanup of cleanups) cleanup()
        }
      },
    }),
    toggle: slot<CardControlProps>({
      role: "button",
      focus: "native",
      props: { value: "string" },
      attrs: (state, { id, props }) => ({
        type: "button",
        "aria-expanded": String(state.expanded.includes(props.value)),
        "aria-controls": `${id}-diff-${props.value}`,
        "data-expanded": state.expanded.includes(props.value) ? "" : undefined,
      }),
      press: ({ api, props }, event) => {
        api.toggleExpand(props.value, event, "item-press")
      },
    }),
    squashAction: slot<SquashActionProps>({
      role: "button",
      focus: "native",
      props: {
        id: "string",
        source: "string",
        target: "string",
      },
      attrs: (state) => ({
        type: "button",
        disabled: state.disabled || state.merged ? "" : undefined,
      }),
      press: ({ api, props }, event) => {
        api.squashPR(props.source, props.target, event, "item-press")
      },
    }),
    diff: slot<CardControlProps>({
      props: { value: "string" },
      attrs: (state, { id, props }) => {
        const open = state.expanded.includes(props.value)
        return {
          id: `${id}-diff-${props.value}`,
          hidden: open ? undefined : "",
          "data-open": open ? "" : undefined,
        }
      },
    }),
  }),
  agent: {
    actions: [
      "setValue",
      "setSquashed",
      "setExpanded",
      "setMerged",
      "reorderPR",
      "squashPR",
      "rebaseStack",
      "toggleExpand",
      "mergeStack",
    ],
    items: (api) => api.allItems(),
  },
})
