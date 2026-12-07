import {
  announce,
  createChange,
  createFocusRecovery,
  createRovingFocus,
  createUndoStack,
  definePrimitive,
  isRTL,
  keepFocus,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  PR_CARDS,
  applyReviewDecision,
  bringCardToFront,
  cloneDeckValue,
  createInitialDeckValue,
  cycleDeckOrder,
  deckValuesEqual,
  type DeckLayout,
  type PrDecision,
  type PrDeckValue,
  type PrItem,
} from "./data"

export type PrDeckValueChangeReason =
  | "review"
  | "promote"
  | "cycle"
  | "undo"
  | "drag"
  | "keyboard"
  | "item-press"
  | "imperative"

export type PrDeckLayoutChangeReason =
  | "toggle"
  | "keyboard"
  | "imperative"

export type PrDeckController = {
  bringToFront: (prId: string) => boolean
  reviewPR: (prId: string, decision: PrDecision) => boolean
  setLayout: (layout: DeckLayout) => boolean
  undoReview: () => boolean
  cycle: (delta: 1 | -1) => boolean
  reset: (next?: PrDeckValue) => void
  canUndo: () => boolean
  focusFront: () => void
}

export type PrDeckOptions = {
  value?: PrDeckValue
  defaultValue?: PrDeckValue
  onValueChange?: (
    value: PrDeckValue,
    details: ChangeDetails<PrDeckValueChangeReason> & {
      prId?: string
      decision?: PrDecision
    }
  ) => void
  layout?: DeckLayout
  defaultLayout?: DeckLayout
  onLayoutChange?: (
    layout: DeckLayout,
    details: ChangeDetails<PrDeckLayoutChangeReason>
  ) => void
  items?: readonly PrItem[]
  deckRef?: { current: PrDeckController | null }
  disabled?: boolean
}

export type PrDeckState = {
  value: PrDeckValue
  layout: DeckLayout
  focused: string | null
  canUndo: boolean
  items: readonly PrItem[]
  disabled: boolean
}

export type PrDeckRootState = {
  order: string[]
  decisions: Record<string, PrDecision>
  frontId: string | null
  layout: DeckLayout
  canUndo: boolean
  disabled: boolean
}

type CardProps = {
  value: string
  depth: number
}

export type PrDeckCardState = {
  depth: number
  front: boolean
  decision: PrDecision
  layout: DeckLayout
}

const VALID_DECISIONS = new Set<PrDecision>([
  "pending",
  "approved",
  "changes",
  "deferred",
])

function isValidDeckValue(input: unknown): input is PrDeckValue {
  if (!input || typeof input !== "object") return false
  const candidate = input as Record<string, unknown>
  if (
    !Array.isArray(candidate.order) ||
    !candidate.order.every((item) => typeof item === "string")
  ) {
    return false
  }
  if (
    !candidate.decisions ||
    typeof candidate.decisions !== "object" ||
    Array.isArray(candidate.decisions)
  ) {
    return false
  }
  for (const val of Object.values(candidate.decisions as Record<string, unknown>)) {
    if (typeof val !== "string" || !VALID_DECISIONS.has(val as PrDecision)) {
      return false
    }
  }
  return true
}

function decisionLabel(decision: PrDecision): string {
  switch (decision) {
    case "approved":
      return "approved"
    case "changes":
      return "marked for changes"
    case "deferred":
      return "sent to back of stack"
    case "pending":
      return "returned to stack"
  }
}

export const prDeck = definePrimitive({
  name: "pr-deck",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    layout: "string",
    defaultLayout: "string",
    onLayoutChange: "callback",
    items: "list",
    deckRef: "value",
    disabled: "boolean",
  },
  controlled: ["value", "layout"],
  state: (options: PrDeckOptions): PrDeckState => ({
    value: cloneDeckValue(
      options.value ?? options.defaultValue ?? createInitialDeckValue()
    ),
    layout: options.layout ?? options.defaultLayout ?? "stack",
    focused: null,
    canUndo: false,
    items: options.items ?? PR_CARDS,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.layout !== undefined ? { layout: options.layout } : {}),
    ...(options.items !== undefined ? { items: options.items } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    const undoStack = createUndoStack<PrDeckValue>(
      cloneDeckValue(store.get().value),
      { limit: 60 }
    )

    // Tracks pending controlled updates across synchronous multi-step agent.act() batches.
    let pendingValue: PrDeckValue | null = null
    let pendingLayout: DeckLayout | null = null
    let lastKnownValue = cloneDeckValue(store.get().value)

    context.onOptions(() => {
      pendingValue = null
      pendingLayout = null
      const controlled = context.options().value
      if (controlled && !deckValuesEqual(controlled, lastKnownValue)) {
        lastKnownValue = cloneDeckValue(controlled)
        undoStack.record(cloneDeckValue(controlled))
        store.set({ canUndo: undoStack.canUndo() })
      }
    })

    const currentValue = () => pendingValue ?? store.get().value
    const currentLayout = () => pendingLayout ?? store.get().layout

    const findItem = (prId: string) =>
      store.get().items.find((item) => item.id === prId)

    const prLabelOf = (prId: string) => {
      const item = findItem(prId)
      return item ? `PR #${item.number} ${item.title}` : prId
    }

    const assertKnownPr = (prId: string) => {
      const known =
        store.get().items.some((item) => item.id === prId) ||
        prId in currentValue().decisions ||
        currentValue().order.includes(prId)
      if (!known) {
        throw new Error(`Unknown PR "${prId}".`)
      }
    }

    const commitValue = (
      next: PrDeckValue,
      details: {
        reason: PrDeckValueChangeReason
        event?: Event
        prId?: string
        decision?: PrDecision
      },
      recordUndo: boolean
    ) => {
      const prev = pendingValue
      pendingValue = next
      const ok = change("value", next, details as never)
      if (!ok) {
        pendingValue = prev
        return false
      }
      lastKnownValue = cloneDeckValue(next)
      if (recordUndo) {
        undoStack.record(cloneDeckValue(next))
      }
      store.set({ canUndo: undoStack.canUndo() })
      return true
    }

    const commitLayout = (
      next: DeckLayout,
      details: {
        reason: PrDeckLayoutChangeReason
        event?: Event
      }
    ) => {
      const prev = pendingLayout
      pendingLayout = next
      const ok = change("layout", next, details as never)
      if (!ok) {
        pendingLayout = prev
        return false
      }
      return true
    }

    const roving = createRovingFocus<PrDeckState, CardProps>(context, {
      slot: "card",
      key: "focused",
      orientation: () => "vertical",
      loop: () => true,
      remember: false,
      preferred: (item) => item.props.depth === 0,
      claims: (_state, item) => item.props.depth === 0,
      disabled: () => store.get().disabled,
    })

    const recovery = createFocusRecovery<CardProps>({
      fallback: () => {
        const frontId = currentValue().order[0]
        if (frontId) {
          const frontEl = context.element("card", frontId)
          if (frontEl && frontEl.isConnected) return frontEl
        }
        const remaining = roving.items()
        if (remaining[0]?.el && remaining[0].el.isConnected) {
          return remaining[0].el
        }
        return context.element("root")
      },
    })

    const focusCard = (prId: string) => {
      keepFocus(() => context.element("card", prId))
    }

    const bringToFront = (
      prId: string,
      event?: Event,
      reason: PrDeckValueChangeReason = "promote"
    ) => {
      if (store.get().disabled) return false
      assertKnownPr(prId)
      const val = currentValue()
      if (val.order[0] === prId && val.decisions[prId] !== "approved" && val.decisions[prId] !== "changes") {
        return true
      }
      const next = bringCardToFront(val, prId)
      if (!undoStack.canUndo()) {
        undoStack.reset(cloneDeckValue(next))
      }
      const ok = commitValue(next, { reason, event, prId }, false)
      if (ok && reason !== "imperative") {
        announce(`${prLabelOf(prId)} pulled to front`, { priority: "polite" })
      }
      return ok
    }

    const reviewPR = (
      prId: string,
      decision: PrDecision,
      event?: Event,
      reason: PrDeckValueChangeReason = "review"
    ) => {
      if (store.get().disabled) return false
      assertKnownPr(prId)
      if (!VALID_DECISIONS.has(decision)) {
        throw new Error(
          `Invalid decision "${String(decision)}". Expected pending, approved, changes, or deferred.`
        )
      }
      const val = currentValue()
      const next = applyReviewDecision(val, prId, decision)
      if (deckValuesEqual(val, next)) return true
      const ok = commitValue(next, { reason, event, prId, decision }, true)
      if (ok) {
        if (reason !== "imperative") {
          announce(`${prLabelOf(prId)} ${decisionLabel(decision)}`, {
            priority: "polite",
          })
        }
        const nextFront = next.order[0]
        if (nextFront && reason === "keyboard") {
          focusCard(nextFront)
        }
      }
      return ok
    }

    const setLayout = (
      nextLayout: DeckLayout,
      event?: Event,
      reason: PrDeckLayoutChangeReason = "imperative"
    ) => {
      if (store.get().disabled) return false
      if (nextLayout !== "stack" && nextLayout !== "fan") {
        throw new Error(
          `Invalid layout "${String(nextLayout)}". Expected "stack" or "fan".`
        )
      }
      if (currentLayout() === nextLayout) return true
      const ok = commitLayout(nextLayout, { reason, event })
      if (ok && reason !== "imperative") {
        announce(
          nextLayout === "fan" ? "Switched to Fan Out view" : "Switched to Stack View",
          { priority: "polite" }
        )
      }
      return ok
    }

    const undoReview = (
      event?: Event,
      reason: PrDeckValueChangeReason = "undo"
    ) => {
      if (store.get().disabled) return false
      const beforeUndo = currentValue()
      const previous = undoStack.undo()
      if (!previous) return false
      const restored = cloneDeckValue(previous)
      const revertedPr = Object.keys(restored.decisions).find(
        (id) =>
          restored.decisions[id] !== beforeUndo.decisions[id] &&
          restored.order.includes(id)
      )
      if (revertedPr) {
        restored.order = [
          revertedPr,
          ...restored.order.filter((id) => id !== revertedPr),
        ]
      }
      const ok = commitValue(restored, { reason, event }, false)
      if (ok) {
        if (reason !== "imperative") {
          announce("Undid last PR review decision", { priority: "polite" })
        }
        const nextFront = restored.order[0]
        if (nextFront && reason === "keyboard") {
          focusCard(nextFront)
        }
      }
      return ok
    }

    const cycle = (
      delta: 1 | -1,
      event?: Event,
      reason: PrDeckValueChangeReason = "cycle"
    ) => {
      if (store.get().disabled) return false
      const val = currentValue()
      if (val.order.length <= 1) return false
      const next = cycleDeckOrder(val, delta)
      if (!undoStack.canUndo()) {
        undoStack.reset(cloneDeckValue(next))
      }
      const nextFront = next.order[0]
      const ok = commitValue(next, { reason, event, prId: nextFront }, false)
      if (ok && nextFront) {
        if (reason !== "imperative") {
          announce(`${prLabelOf(nextFront)} at front`, { priority: "polite" })
        }
        focusCard(nextFront)
      }
      return ok
    }

    const setValue = (next: PrDeckValue) => {
      if (store.get().disabled) return false
      if (!isValidDeckValue(next)) {
        throw new Error("Deck value must contain order array and decisions map.")
      }
      return commitValue(cloneDeckValue(next), { reason: "imperative" }, true)
    }

    const reset = (next: PrDeckValue = createInitialDeckValue()) => {
      const cloned = cloneDeckValue(next)
      undoStack.reset(cloned)
      lastKnownValue = cloneDeckValue(cloned)
      store.set({ canUndo: false })
      commitValue(cloned, { reason: "imperative" }, false)
    }

    const allItems = () => {
      const val = currentValue()
      return store.get().items.map((item) => {
        const decision = val.decisions[item.id] ?? "pending"
        const depth = val.order.indexOf(item.id)
        const pos = depth >= 0 ? `depth ${depth}` : decision
        return {
          value: item.id,
          label: `#${item.number} ${item.title} (${item.risk} risk, ${pos})`,
        }
      })
    }

    const handleCardKeydown = (
      event: KeyboardEvent,
      el: HTMLElement,
      key: string,
      depth: number
    ) => {
      if (store.get().disabled) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && target !== el && target.closest("button, input, select, textarea, a")) {
        return
      }

      if (event.key === "ArrowDown") {
        event.preventDefault()
        cycle(1, event, "keyboard")
        return
      }

      if (event.key === "ArrowUp") {
        event.preventDefault()
        cycle(-1, event, "keyboard")
        return
      }

      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        const frontId = currentValue().order[0]
        if (!frontId) return
        event.preventDefault()
        const rtl = isRTL(el)
        const approveKey = rtl ? "ArrowLeft" : "ArrowRight"
        const decision: PrDecision =
          event.key === approveKey ? "approved" : "changes"
        reviewPR(frontId, decision, event, "keyboard")
        return
      }

      if (event.key === "f" || event.key === "F") {
        event.preventDefault()
        setLayout(
          currentLayout() === "stack" ? "fan" : "stack",
          event,
          "keyboard"
        )
        return
      }

      if (event.key === "z" || event.key === "Z") {
        if (!undoStack.canUndo()) return
        event.preventDefault()
        undoReview(event, "keyboard")
        return
      }

      if ((event.key === "Enter" || event.key === " ") && depth > 0) {
        event.preventDefault()
        bringToFront(key, event, "keyboard")
        focusCard(key)
      }
    }

    const controllerHandle: PrDeckController = {
      bringToFront: (prId) => bringToFront(prId, undefined, "item-press"),
      reviewPR: (prId, decision) => reviewPR(prId, decision, undefined, "review"),
      setLayout: (layout) => setLayout(layout, undefined, "toggle"),
      undoReview: () => undoReview(undefined, "undo"),
      cycle: (delta) => cycle(delta, undefined, "cycle"),
      reset,
      canUndo: () => undoStack.canUndo(),
      focusFront: () => {
        const frontId = currentValue().order[0]
        if (frontId) focusCard(frontId)
      },
    }

    const attachController = () => {
      const ref = context.options().deckRef
      if (ref) ref.current = controllerHandle
    }
    attachController()
    context.onOptions(attachController)
    context.onDestroy(() => {
      const ref = context.options().deckRef
      if (ref && ref.current === controllerHandle) {
        ref.current = null
      }
    })

    return {
      roving,
      recovery,
      bringToFront,
      reviewPR,
      setLayout,
      undoReview,
      cycle,
      setValue,
      reset,
      canUndo: () => undoStack.canUndo(),
      allItems,
      handleCardKeydown,
      focusCard,
    }
  },
  slots: (slot) => ({
    root: slot<{}, PrDeckRootState>({
      role: "group",
      state: (state) => ({
        order: state.value.order,
        decisions: state.value.decisions,
        frontId: state.value.order[0] ?? null,
        layout: state.layout,
        canUndo: state.canUndo,
        disabled: state.disabled,
      }),
      attrs: (state) => ({
        "data-layout": state.layout,
        "data-count": String(state.value.order.length),
        "data-empty": state.value.order.length === 0 ? "" : undefined,
        "data-can-undo": state.canUndo ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
    }),
    stage: slot({
      role: "list",
      attrs: (state) => ({
        "data-layout": state.layout,
        "data-empty": state.value.order.length === 0 ? "" : undefined,
      }),
    }),
    card: slot<CardProps, PrDeckCardState>({
      role: "listitem",
      props: {
        value: "string",
        depth: "number",
      },
      state: (state, { key, props }) => ({
        depth: props.depth,
        front: props.depth === 0,
        decision: state.value.decisions[key] ?? "pending",
        layout: state.layout,
      }),
      attrs: (state, part) => {
        const depth = Math.max(0, Math.min(4, part.props.depth))
        const total = state.value.order.length
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-posinset": total > 0 ? String(part.props.depth + 1) : undefined,
          "aria-setsize": total > 0 ? String(total) : undefined,
          "aria-current": part.props.depth === 0 ? "true" : undefined,
          "data-pr-id": part.key,
          "data-depth": String(depth),
          "data-front": part.props.depth === 0 ? "" : undefined,
          "data-layout": state.layout,
          "data-decision": state.value.decisions[part.key] ?? "pending",
        }
      },
      on: {
        click: (event, { api, key, props }) => {
          if (props.depth === 0) return
          const target = event.target as Element | null
          if (target?.closest("button, a, input, select, [data-no-drag]")) return
          api.bringToFront(key, event, "item-press")
          api.focusCard(key)
        },
        keydown: (event, { el, key, props, api }) => {
          if (el) api.handleCardKeydown(event, el, key, props.depth)
        },
      },
      bind: (el, part) => {
        const cleanups = [
          part.api.roving.bind(el, part),
          part.api.recovery.bind(el, part),
        ]
        return () => {
          for (const cleanup of cleanups) cleanup()
        }
      },
    }),
  }),
  agent: {
    actions: ["bringToFront", "reviewPR", "setLayout", "undoReview", "setValue"],
    items: (api) => api.allItems(),
  },
})
