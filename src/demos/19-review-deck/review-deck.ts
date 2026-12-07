import {
  announce,
  createChange,
  createController,
  createFocusRecovery,
  createUndoStack,
  definePrimitive,
  isRTL,
  keepFocus,
  type ChangeDetails,
} from "@ui-sdk/core"
import { withSource } from "@ui-sdk/core/observe"
import {
  cloneDeckValue,
  createInitialDeckValue,
  getPendingCards,
  REVIEW_CARDS,
  type CardDecision,
  type DeckValue,
  type ReviewCard,
} from "./data"

export type ReviewDeckReason =
  | "swipe"
  | "keyboard"
  | "item-press"
  | "undo"
  | "auto-apply"
  | "reset"
  | "imperative"

export type ReviewDeckAskReason = "swipe" | "keyboard" | "item-press" | "imperative"

export type DragReleaseOffset = {
  x: number
  y: number
  rot: number
}

export type ReviewDeckChangeDetails = ChangeDetails<ReviewDeckReason> & {
  cardId?: string
  decision?: CardDecision
  appliedIds?: string[]
  haltedOn?: string | null
  restoredId?: string | null
  dragOffset?: DragReleaseOffset
}

export type AutoApplyResult = {
  applied: string[]
  haltedOn: string | null
}

export type ReviewDeckController = {
  decideCard: (
    cardId: string,
    decision: CardDecision | "ask",
    options?: {
      event?: Event
      reason?: ReviewDeckReason
      dragOffset?: DragReleaseOffset
    }
  ) => boolean
  autoApplySafe: () => AutoApplyResult
  undoLast: (event?: Event) => boolean
  resetDeck: (event?: Event) => boolean
  askCard: (
    cardId: string | null,
    options?: { event?: Event; reason?: ReviewDeckAskReason }
  ) => boolean
  setValue: (next: DeckValue) => boolean
}

export type ReviewDeckOptions = {
  value?: DeckValue
  defaultValue?: DeckValue
  onValueChange?: (value: DeckValue, details: ReviewDeckChangeDetails) => void
  askedId?: string | null
  defaultAskedId?: string | null
  onAskedIdChange?: (
    askedId: string | null,
    details: ChangeDetails<ReviewDeckAskReason>
  ) => void
  cards?: readonly ReviewCard[]
  disabled?: boolean
  controller?: ReviewDeckController
}

export type ReviewDeckState = {
  value: DeckValue
  askedId: string | null
  canUndo: boolean
  lastHaltedOn: string | null
  cards: readonly ReviewCard[]
  disabled: boolean
}

export type ReviewDeckRootState = {
  value: DeckValue
  pendingCount: number
  appliedCount: number
  dismissedCount: number
  askedId: string | null
  canUndo: boolean
  lastHaltedOn: string | null
  disabled: boolean
}

export type ReviewDeckCardProps = {
  value: string
  depth: number
}

export type ReviewDeckCardState = {
  top: boolean
  depth: number
  asked: boolean
  risk: "low" | "high"
}

export type ReviewDeckDrawerProps = {
  value: string
}

const APPLY_THRESHOLD = 95
const DISMISS_THRESHOLD = -95
const ASK_THRESHOLD = -85
const ROT_FACTOR = 0.045

function isPlainDeckValue(input: unknown): input is DeckValue {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false
  for (const decision of Object.values(input)) {
    if (
      decision !== "pending" &&
      decision !== "applied" &&
      decision !== "dismissed"
    ) {
      return false
    }
  }
  return true
}

function valuesEqual(a: DeckValue, b: DeckValue, cards: readonly ReviewCard[]) {
  for (const card of cards) {
    if ((a[card.id] ?? "pending") !== (b[card.id] ?? "pending")) return false
  }
  return true
}

function normalizeDeckValue(
  input: DeckValue | undefined,
  cards: readonly ReviewCard[]
): DeckValue {
  const base = createInitialDeckValue(cards)
  if (!input) return base
  for (const card of cards) {
    const d = input[card.id]
    if (d === "applied" || d === "dismissed" || d === "pending") {
      base[card.id] = d
    }
  }
  return base
}

function countDecisions(value: DeckValue, cards: readonly ReviewCard[]) {
  let pending = 0
  let applied = 0
  let dismissed = 0
  for (const card of cards) {
    const decision = value[card.id] ?? "pending"
    if (decision === "applied") applied += 1
    else if (decision === "dismissed") dismissed += 1
    else pending += 1
  }
  return { pending, applied, dismissed }
}

function findRestoredCardId(
  before: DeckValue,
  after: DeckValue,
  cards: readonly ReviewCard[]
): string | null {
  for (const card of cards) {
    const prev = before[card.id] ?? "pending"
    const next = after[card.id] ?? "pending"
    if (prev !== "pending" && next === "pending") {
      return card.id
    }
  }
  return null
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return Boolean(
    target.closest("input, textarea, select, [contenteditable='true']")
  )
}

export const reviewDeck = definePrimitive({
  name: "review-deck",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    askedId: "string",
    defaultAskedId: "string",
    onAskedIdChange: "callback",
    cards: "list",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["value", "askedId"],
  state: (options: ReviewDeckOptions): ReviewDeckState => {
    const cards = options.cards ?? REVIEW_CARDS
    return {
      value: normalizeDeckValue(options.value ?? options.defaultValue, cards),
      askedId: options.askedId ?? options.defaultAskedId ?? null,
      canUndo: false,
      lastHaltedOn: null,
      cards,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => {
    const cards = options.cards ?? REVIEW_CARDS
    return {
      ...(options.value !== undefined
        ? { value: normalizeDeckValue(options.value, cards) }
        : {}),
      ...(options.askedId !== undefined ? { askedId: options.askedId } : {}),
      ...(options.cards !== undefined ? { cards: options.cards } : {}),
      ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
    }
  },
  api: (context) => {
    const change = createChange(context)
    const store = context.store
    const undoStack = createUndoStack<DeckValue>(
      cloneDeckValue(store.get().value),
      { limit: 100 }
    )

    let pendingValue: DeckValue | null = null
    let lastRecordedValue: DeckValue = cloneDeckValue(store.get().value)
    let activeDragCleanup: (() => void) | null = null

    context.onOptions((options) => {
      pendingValue = null
      if (options.value !== undefined) {
        const cards = options.cards ?? store.get().cards
        const normalized = normalizeDeckValue(options.value, cards)
        if (!valuesEqual(normalized, lastRecordedValue, cards)) {
          undoStack.record(cloneDeckValue(normalized))
          lastRecordedValue = cloneDeckValue(normalized)
          store.set({ canUndo: undoStack.canUndo() })
        }
      }
    })

    context.onDestroy(() => {
      activeDragCleanup?.()
      activeDragCleanup = null
    })

    const currentValue = () => pendingValue ?? store.get().value

    const cardById = (cardId: string) =>
      store.get().cards.find((card) => card.id === cardId)

    const topCard = () => getPendingCards(currentValue(), store.get().cards)[0]

    const focusTopOrEmpty = () => {
      const nextTop = topCard()
      if (nextTop) {
        return context.element("card", nextTop.id)
      }
      const emptyEl = context.element("empty")
      if (emptyEl) {
        return (
          emptyEl.querySelector<HTMLElement>("button:not([disabled])") ?? emptyEl
        )
      }
      return context.element("root")
    }

    const focusDeckCardAfterCommit = (cardId: string) => {
      const move = () => {
        const target = context.element("card", cardId)
        if (!target || !target.isConnected) return
        const active =
          typeof document !== "undefined" ? document.activeElement : null
        const deckEl = context.element("deck")
        const emptyEl = context.element("empty")
        if (
          !active ||
          active === document.body ||
          (deckEl && deckEl.contains(active)) ||
          (emptyEl && emptyEl.contains(active))
        ) {
          target.focus({ preventScroll: true })
        }
      }
      keepFocus(() => context.element("card", cardId))
      queueMicrotask(move)
      if (typeof window !== "undefined") {
        window.setTimeout(move, 0)
      }
    }

    const recovery = createFocusRecovery<ReviewDeckCardProps>({
      fallback: () => focusTopOrEmpty(),
    })

    const commitAsk = (
      nextAskedId: string | null,
      reason: ReviewDeckAskReason,
      event?: Event
    ) => {
      if (store.get().askedId === nextAskedId) return true
      return change("askedId", nextAskedId, { reason, event } as never)
    }

    const commitValue = (
      next: DeckValue,
      details: {
        reason: ReviewDeckReason
        event?: Event
        cardId?: string
        decision?: CardDecision
        appliedIds?: string[]
        haltedOn?: string | null
        restoredId?: string | null
        dragOffset?: DragReleaseOffset
      },
      recordUndo = true
    ) => {
      const prev = pendingValue
      const cloned = cloneDeckValue(next)
      pendingValue = cloned
      const ok = change("value", cloned, details as never)
      if (!ok) {
        pendingValue = prev
        return false
      }
      if (recordUndo) {
        undoStack.record(cloneDeckValue(cloned))
      }
      lastRecordedValue = cloneDeckValue(cloned)
      store.set({
        canUndo: undoStack.canUndo(),
        lastHaltedOn:
          details.haltedOn !== undefined
            ? details.haltedOn
            : details.reason === "reset"
              ? null
              : store.get().lastHaltedOn,
      })
      return true
    }

    const askCard = (
      cardId: string | null,
      options?: { event?: Event; reason?: ReviewDeckAskReason }
    ) => {
      if (store.get().disabled) return false
      if (cardId !== null && !cardById(cardId)) {
        throw new Error(`Unknown review card "${cardId}".`)
      }
      const reason = options?.reason ?? "imperative"
      const ok = commitAsk(cardId, reason, options?.event)
      if (ok && cardId) {
        const card = cardById(cardId)
        if (card) {
          announce(`Opened AI follow-up rationale for ${card.title}`, {
            priority: "polite",
          })
        }
      }
      return ok
    }

    const decideCard = (
      cardId: string,
      decision: CardDecision | "ask",
      options?: {
        event?: Event
        reason?: ReviewDeckReason
        dragOffset?: DragReleaseOffset
      }
    ) => {
      if (store.get().disabled) return false
      const card = cardById(cardId)
      if (!card) {
        throw new Error(`Unknown review card "${cardId}".`)
      }
      if (decision === "ask") {
        return askCard(cardId, {
          event: options?.event,
          reason:
            options?.reason === "swipe" ||
            options?.reason === "keyboard" ||
            options?.reason === "item-press"
              ? options.reason
              : "imperative",
        })
      }
      if (
        decision !== "applied" &&
        decision !== "dismissed" &&
        decision !== "pending"
      ) {
        throw new Error(`Invalid decision "${String(decision)}".`)
      }
      const current = currentValue()
      if ((current[cardId] ?? "pending") === decision) return true
      const next = cloneDeckValue(current)
      next[cardId] = decision
      const reason = options?.reason ?? "imperative"
      const ok = commitValue(next, {
        reason,
        event: options?.event,
        cardId,
        decision,
        dragOffset: options?.dragOffset,
      })
      if (ok) {
        if (store.get().askedId === cardId) {
          commitAsk(null, "imperative", options?.event)
        }
        const verb =
          decision === "applied"
            ? "Applied patch"
            : decision === "dismissed"
              ? "Dismissed patch"
              : "Restored patch"
        announce(`${verb}: ${card.title}`, { priority: "polite" })
      }
      return ok
    }

    const autoApplySafe = (): AutoApplyResult => {
      if (store.get().disabled) {
        return { applied: [], haltedOn: null }
      }
      const cards = store.get().cards
      const current = currentValue()
      const pending = getPendingCards(current, cards)
      const appliedIds: string[] = []
      let haltedOn: string | null = null

      const next = cloneDeckValue(current)
      for (const card of pending) {
        if (card.risk === "high") {
          haltedOn = card.id
          break
        }
        next[card.id] = "applied"
        appliedIds.push(card.id)
      }

      if (appliedIds.length > 0) {
        const ok = commitValue(next, {
          reason: "auto-apply",
          appliedIds,
          haltedOn,
        })
        if (!ok) {
          return { applied: [], haltedOn }
        }
        if (store.get().askedId && appliedIds.includes(store.get().askedId!)) {
          commitAsk(null, "imperative")
        }
      } else {
        store.set({ lastHaltedOn: haltedOn })
      }

      const haltedCard = haltedOn ? cardById(haltedOn) : null
      if (haltedCard) {
        announce(
          `Applied ${appliedIds.length} safe patches. Halted on ${haltedCard.severity} patch ${haltedCard.title} for human review.`,
          { priority: "polite" }
        )
      } else {
        announce(`Applied ${appliedIds.length} safe patches.`, {
          priority: "polite",
        })
      }

      return { applied: appliedIds, haltedOn }
    }

    const undoLast = (event?: Event) => {
      if (store.get().disabled) return false
      const before = cloneDeckValue(currentValue())
      const previous = undoStack.undo()
      if (!previous) return false
      const restoredId = findRestoredCardId(before, previous, store.get().cards)
      const ok = commitValue(
        previous,
        {
          reason: "undo",
          event,
          restoredId,
          haltedOn: null,
        },
        false
      )
      if (!ok) {
        undoStack.redo()
        return false
      }
      if (store.get().askedId !== null) {
        commitAsk(null, "imperative", event)
      }
      const restoredCard = restoredId ? cardById(restoredId) : topCard()
      if (restoredCard) {
        announce(`Undid last decision. Restored ${restoredCard.title} to top of deck.`, {
          priority: "polite",
        })
        focusDeckCardAfterCommit(restoredCard.id)
      }
      return true
    }

    const resetDeck = (event?: Event) => {
      if (store.get().disabled) return false
      const initial = createInitialDeckValue(store.get().cards)
      const ok = commitValue(
        initial,
        {
          reason: "reset",
          event,
          haltedOn: null,
        },
        false
      )
      if (!ok) return false
      undoStack.reset(cloneDeckValue(initial))
      lastRecordedValue = cloneDeckValue(initial)
      store.set({ canUndo: false, lastHaltedOn: null })
      if (store.get().askedId !== null) {
        commitAsk(null, "imperative", event)
      }
      announce("Review deck reset to all 8 patches.", { priority: "polite" })
      const first = store.get().cards[0]
      if (first) {
        focusDeckCardAfterCommit(first.id)
      }
      return true
    }

    const setValue = (next: DeckValue) => {
      if (store.get().disabled) return false
      if (!isPlainDeckValue(next)) {
        throw new Error("Review deck value must map card IDs to pending, applied, or dismissed.")
      }
      const normalized = normalizeDeckValue(next, store.get().cards)
      return commitValue(normalized, { reason: "imperative" })
    }

    const startCardDrag = (
      event: PointerEvent,
      el: HTMLElement,
      cardId: string,
      depth: number
    ) => {
      if (store.get().disabled || depth !== 0) return
      if (event.pointerType === "mouse" && event.button !== 0) return
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest("button, a, input, textarea, [data-no-drag]")) return

      activeDragCleanup?.()

      const win = el.ownerDocument.defaultView ?? window
      const pointerId = event.pointerId
      const startX = event.clientX
      const startY = event.clientY
      let dx = 0
      let dy = 0
      let active = true

      const deckEl = context.element("deck")

      try {
        el.setPointerCapture(pointerId)
      } catch {
        // jsdom and synthetic pointer events do not always support pointer capture.
      }

      el.removeAttribute("data-returning")
      el.setAttribute("data-dragging", "")
      el.setAttribute("data-swipe-dir", "")
      el.style.setProperty("--card-x", "0px")
      el.style.setProperty("--card-y", "0px")
      el.style.setProperty("--card-rot", "0deg")
      el.style.setProperty("--stamp-opacity", "0")

      const applyTransform = (nextDx: number, nextDy: number) => {
        const rot = nextDx * ROT_FACTOR
        let dir: "right" | "left" | "up" | "" = ""
        let progress = 0

        if (nextDy < -18 && Math.abs(nextDy) > Math.abs(nextDx) * 1.1) {
          dir = "up"
          progress = Math.min(1, Math.abs(nextDy) / Math.abs(ASK_THRESHOLD))
        } else if (nextDx > 12) {
          dir = "right"
          progress = Math.min(1, nextDx / APPLY_THRESHOLD)
        } else if (nextDx < -12) {
          dir = "left"
          progress = Math.min(1, Math.abs(nextDx) / Math.abs(DISMISS_THRESHOLD))
        }

        el.style.setProperty("--card-x", `${nextDx}px`)
        el.style.setProperty("--card-y", `${nextDy}px`)
        el.style.setProperty("--card-rot", `${rot.toFixed(2)}deg`)
        el.style.setProperty("--stamp-opacity", progress.toFixed(3))
        el.setAttribute("data-swipe-dir", dir)
        deckEl?.style.setProperty("--drag-progress", progress.toFixed(3))
      }

      const teardown = (snapBack: boolean) => {
        if (!active) return
        active = false
        win.removeEventListener("pointermove", onMove)
        win.removeEventListener("pointerup", onUp)
        win.removeEventListener("pointercancel", onCancel)
        win.removeEventListener("keydown", onEscape, true)
        el.removeEventListener("lostpointercapture", onLostCapture)
        if (activeDragCleanup === forceCleanup) {
          activeDragCleanup = null
        }

        try {
          if (el.hasPointerCapture?.(pointerId)) {
            el.releasePointerCapture(pointerId)
          }
        } catch {
          // Safe cleanup when pointer capture was not active.
        }

        el.removeAttribute("data-dragging")
        deckEl?.style.setProperty("--drag-progress", "0")

        if (snapBack) {
          el.setAttribute("data-swipe-dir", "")
          el.setAttribute("data-returning", "")
          el.style.setProperty("--card-x", "0px")
          el.style.setProperty("--card-y", "0px")
          el.style.setProperty("--card-rot", "0deg")
          el.style.setProperty("--stamp-opacity", "0")
          const clearReturning = () => {
            el.removeAttribute("data-returning")
            el.removeEventListener("transitionend", clearReturning)
          }
          el.addEventListener("transitionend", clearReturning)
        }
      }

      const forceCleanup = () => {
        teardown(true)
      }

      const onMove = (moveEvent: PointerEvent) => {
        if (!active || moveEvent.pointerId !== pointerId) return
        dx = moveEvent.clientX - startX
        dy = moveEvent.clientY - startY
        applyTransform(dx, dy)
      }

      const onUp = (upEvent: PointerEvent) => {
        if (!active || upEvent.pointerId !== pointerId) return
        dx = upEvent.clientX - startX
        dy = upEvent.clientY - startY

        const source =
          upEvent.pointerType === "touch"
            ? "touch"
            : upEvent.pointerType === "pen"
              ? "pen"
              : "mouse"

        const isAsk = dy < ASK_THRESHOLD && Math.abs(dy) >= Math.abs(dx)
        const isApply = !isAsk && dx > APPLY_THRESHOLD
        const isDismiss = !isAsk && dx < DISMISS_THRESHOLD

        if (isApply || isDismiss) {
          const offset: DragReleaseOffset = {
            x: dx,
            y: dy,
            rot: dx * ROT_FACTOR,
          }
          teardown(false)
          el.setAttribute("data-swipe-dir", "")
          el.style.setProperty("--card-x", "0px")
          el.style.setProperty("--card-y", "0px")
          el.style.setProperty("--card-rot", "0deg")
          el.style.setProperty("--stamp-opacity", "0")
          withSource(source, () => {
            decideCard(cardId, isApply ? "applied" : "dismissed", {
              event: upEvent,
              reason: "swipe",
              dragOffset: offset,
            })
          })
          return
        }

        if (isAsk) {
          teardown(true)
          withSource(source, () => {
            askCard(cardId, { event: upEvent, reason: "swipe" })
          })
          return
        }

        teardown(true)
      }

      const onCancel = (cancelEvent: PointerEvent) => {
        if (!active || cancelEvent.pointerId !== pointerId) return
        teardown(true)
      }

      const onLostCapture = () => {
        teardown(true)
      }

      const onEscape = (keyEvent: KeyboardEvent) => {
        if (!active || keyEvent.key !== "Escape") return
        keyEvent.preventDefault()
        keyEvent.stopPropagation()
        teardown(true)
        announce("Card swipe canceled.", { priority: "polite" })
      }

      activeDragCleanup = forceCleanup
      win.addEventListener("pointermove", onMove)
      win.addEventListener("pointerup", onUp)
      win.addEventListener("pointercancel", onCancel)
      win.addEventListener("keydown", onEscape, true)
      el.addEventListener("lostpointercapture", onLostCapture)
    }

    const handleCardKeydown = (
      event: KeyboardEvent,
      el: HTMLElement,
      cardId: string,
      depth: number
    ) => {
      if (store.get().disabled || depth !== 0) return
      if (isEditableTarget(event.target)) return

      const rtl = isRTL(el)

      if (event.key === "ArrowRight") {
        event.preventDefault()
        withSource("keyboard", () => {
          decideCard(cardId, rtl ? "dismissed" : "applied", {
            event,
            reason: "keyboard",
          })
        })
        return
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault()
        withSource("keyboard", () => {
          decideCard(cardId, rtl ? "applied" : "dismissed", {
            event,
            reason: "keyboard",
          })
        })
        return
      }

      if (event.key === "ArrowUp") {
        event.preventDefault()
        withSource("keyboard", () => {
          const next = store.get().askedId === cardId ? null : cardId
          askCard(next, { event, reason: "keyboard" })
        })
        return
      }

      if (event.key === "ArrowDown" || event.key === "Escape") {
        if (store.get().askedId !== null) {
          event.preventDefault()
          withSource("keyboard", () => {
            askCard(null, { event, reason: "keyboard" })
          })
        }
        return
      }

      if (event.key.toLowerCase() === "z" && !event.altKey) {
        event.preventDefault()
        withSource("keyboard", () => {
          undoLast(event)
        })
      }
    }

    const handleRootKeydown = (event: KeyboardEvent) => {
      if (store.get().disabled || event.defaultPrevented) return
      if (isEditableTarget(event.target)) return
      if (event.key.toLowerCase() === "z" && !event.altKey) {
        if (!undoStack.canUndo()) return
        event.preventDefault()
        withSource("keyboard", () => {
          undoLast(event)
        })
      }
    }

    const allItems = () => {
      const value = currentValue()
      return store.get().cards.map((card) => ({
        value: card.id,
        label: `${card.title} [${card.severity} · ${value[card.id] ?? "pending"}]`,
      }))
    }

    const clearDragFor = (cardId: string) => {
      const top = topCard()
      if (!top || top.id === cardId) {
        activeDragCleanup?.()
      }
    }

    return {
      recovery,
      decideCard,
      autoApplySafe,
      undoLast,
      resetDeck,
      askCard,
      setValue,
      startCardDrag,
      handleCardKeydown,
      handleRootKeydown,
      clearDragFor,
      allItems,
      topCard,
    }
  },
  slots: (slot) => ({
    root: slot<{}, ReviewDeckRootState>({
      role: "region",
      state: (state) => {
        const counts = countDecisions(state.value, state.cards)
        return {
          value: state.value,
          pendingCount: counts.pending,
          appliedCount: counts.applied,
          dismissedCount: counts.dismissed,
          askedId: state.askedId,
          canUndo: state.canUndo,
          lastHaltedOn: state.lastHaltedOn,
          disabled: state.disabled,
        }
      },
      attrs: (state) => {
        const counts = countDecisions(state.value, state.cards)
        return {
          "data-empty": counts.pending === 0 ? "" : undefined,
          "data-asked": state.askedId ? "" : undefined,
          "data-can-undo": state.canUndo ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
        }
      },
      on: {
        keydown: (event, { api }) => {
          api.handleRootKeydown(event)
        },
      },
    }),
    deck: slot({
      role: "list",
      attrs: (state) => {
        const pending = getPendingCards(state.value, state.cards)
        return {
          "data-count": String(pending.length),
          "data-empty": pending.length === 0 ? "" : undefined,
        }
      },
    }),
    card: slot<ReviewDeckCardProps, ReviewDeckCardState>({
      role: "listitem",
      props: {
        value: "string",
        depth: "number",
      },
      state: (state, { key, props }) => {
        const card = state.cards.find((c) => c.id === key)
        return {
          top: props.depth === 0,
          depth: props.depth,
          asked: state.askedId === key,
          risk: card?.risk ?? "low",
        }
      },
      attrs: (state, { key, props }) => {
        const pending = getPendingCards(state.value, state.cards)
        const card = state.cards.find((c) => c.id === key)
        const isTop = props.depth === 0
        return {
          tabindex: isTop ? "0" : "-1",
          "aria-posinset": String(props.depth + 1),
          "aria-setsize": pending.length ? String(pending.length) : undefined,
          "aria-keyshortcuts": isTop
            ? "ArrowRight ArrowLeft ArrowUp Z"
            : undefined,
          "data-depth": String(props.depth),
          "data-top": isTop ? "" : undefined,
          "data-asked": state.askedId === key ? "" : undefined,
          "data-risk": card?.risk ?? "low",
        }
      },
      on: {
        keydown: (event, { el, key, props, api }) => {
          if (el) api.handleCardKeydown(event, el, key, props.depth)
        },
        pointerdown: (event, { el, key, props, api }) => {
          if (el) api.startCardDrag(event, el, key, props.depth)
        },
      },
      bind: (el, part) => {
        const unbindRecovery = part.api.recovery.bind(el, part)
        return () => {
          part.api.clearDragFor(part.key)
          unbindRecovery()
        }
      },
    }),
    drawer: slot<ReviewDeckDrawerProps>({
      props: { value: "string" },
      present: (state, { key }) => state.askedId === key,
      attrs: () => ({
        "data-open": "",
      }),
    }),
    empty: slot({
      present: (state) => getPendingCards(state.value, state.cards).length === 0,
      attrs: () => ({
        tabindex: "-1",
        "data-complete": "",
      }),
    }),
  }),
  agent: {
    actions: [
      "decideCard",
      "autoApplySafe",
      "undoLast",
      "resetDeck",
      "askCard",
      "setValue",
    ],
    items: (api) => api.allItems(),
  },
})

export function createReviewDeckController(): ReviewDeckController {
  return createController<ReviewDeckController>()
}
