import {
  announce,
  createChange,
  createRovingFocus,
  definePrimitive,
  isRTL,
  type ChangeDetails,
  type ChangeSource,
} from "@ui-sdk/core"
import { withSource } from "@ui-sdk/core/observe"
import {
  CONFLICT_HUNKS,
  HUNK_BY_ID,
  HUNK_ID_TO_KEY,
  HUNK_IDS,
  countResolvedHunks,
  isHunkId,
  isHunkResolution,
  resolutionToDisplayMode,
  resolutionToLabel,
  resolutionToOrder,
  resolutionToSliderValue,
  type BothOrder,
  type HunkId,
  type HunkKey,
  type HunkResolution,
  type HunkResolutions,
  type ZipperPosition,
} from "./data"

export type MergeZipperChangeReason =
  | "drag"
  | "item-press"
  | "arrow-key"
  | "home-end"
  | "shortcut-key"
  | "order-flip"
  | "semantic-merge"
  | "commit"
  | "reset"
  | "imperative"

export type MergeZipperOptions = {
  sessionTtl?: HunkResolution
  defaultSessionTtl?: HunkResolution
  onSessionTtlChange?: (
    value: HunkResolution,
    details: ChangeDetails<MergeZipperChangeReason>
  ) => void
  tokenRefreshGuard?: HunkResolution
  defaultTokenRefreshGuard?: HunkResolution
  onTokenRefreshGuardChange?: (
    value: HunkResolution,
    details: ChangeDetails<MergeZipperChangeReason>
  ) => void
  errorTelemetry?: HunkResolution
  defaultErrorTelemetry?: HunkResolution
  onErrorTelemetryChange?: (
    value: HunkResolution,
    details: ChangeDetails<MergeZipperChangeReason>
  ) => void
  exportSurface?: HunkResolution
  defaultExportSurface?: HunkResolution
  onExportSurfaceChange?: (
    value: HunkResolution,
    details: ChangeDetails<MergeZipperChangeReason>
  ) => void
  committed?: boolean
  defaultCommitted?: boolean
  onCommittedChange?: (
    value: boolean,
    details: ChangeDetails<MergeZipperChangeReason>
  ) => void
  disabled?: boolean
}

export type MergeZipperState = {
  sessionTtl: HunkResolution
  tokenRefreshGuard: HunkResolution
  errorTelemetry: HunkResolution
  exportSurface: HunkResolution
  committed: boolean
  disabled: boolean
  focusedHunk: string | null
  draggingHunk: HunkId | null
  dragZone: ZipperPosition | null
  draggingOrderHunk: HunkId | null
  draggingOrderSide: "current" | "incoming" | null
}

export type MergeZipperRootState = {
  resolutions: HunkResolutions
  resolvedCount: number
  totalCount: number
  allResolved: boolean
  committed: boolean
  draggingHunk: HunkId | null
}

type HunkSlotProps = {
  value: HunkId
}

type ZoneSlotProps = {
  id: string
  hunk: HunkId
  target: ZipperPosition
}

type OrderToggleProps = {
  id: string
  hunk: HunkId
}

type OrderRowProps = {
  id: string
  hunk: HunkId
  side: "current" | "incoming"
}

export type MergeZipperHunkState = {
  resolution: HunkResolution
  mode: "unresolved" | "current" | "both" | "incoming" | "semantic"
  order: BothOrder
  resolved: boolean
  dragging: boolean
}

function readResolutions(state: MergeZipperState): HunkResolutions {
  return {
    "session-ttl": state.sessionTtl,
    "token-refresh-guard": state.tokenRefreshGuard,
    "error-telemetry": state.errorTelemetry,
    "export-surface": state.exportSurface,
  }
}

function pointerSourceOf(event: PointerEvent): ChangeSource {
  if (event.pointerType === "touch") return "touch"
  if (event.pointerType === "pen") return "pen"
  return "mouse"
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

function fractionToPosition(fraction: number): ZipperPosition {
  if (fraction < 1 / 3) return "current"
  if (fraction <= 2 / 3) return "both"
  return "incoming"
}

function positionToFraction(
  mode: "unresolved" | "current" | "both" | "incoming" | "semantic"
): number {
  if (mode === "current") return 0
  if (mode === "incoming") return 1
  return 0.5
}

export const mergeZipper = definePrimitive({
  name: "merge-zipper",
  options: {
    sessionTtl: "string",
    defaultSessionTtl: "string",
    onSessionTtlChange: "callback",
    tokenRefreshGuard: "string",
    defaultTokenRefreshGuard: "string",
    onTokenRefreshGuardChange: "callback",
    errorTelemetry: "string",
    defaultErrorTelemetry: "string",
    onErrorTelemetryChange: "callback",
    exportSurface: "string",
    defaultExportSurface: "string",
    onExportSurfaceChange: "callback",
    committed: "boolean",
    defaultCommitted: "boolean",
    onCommittedChange: "callback",
    disabled: "boolean",
  },
  controlled: [
    "sessionTtl",
    "tokenRefreshGuard",
    "errorTelemetry",
    "exportSurface",
    "committed",
  ],
  state: (options: MergeZipperOptions): MergeZipperState => ({
    sessionTtl: options.sessionTtl ?? options.defaultSessionTtl ?? "unresolved",
    tokenRefreshGuard:
      options.tokenRefreshGuard ?? options.defaultTokenRefreshGuard ?? "unresolved",
    errorTelemetry:
      options.errorTelemetry ?? options.defaultErrorTelemetry ?? "unresolved",
    exportSurface:
      options.exportSurface ?? options.defaultExportSurface ?? "unresolved",
    committed: options.committed ?? options.defaultCommitted ?? false,
    disabled: options.disabled ?? false,
    focusedHunk: null,
    draggingHunk: null,
    dragZone: null,
    draggingOrderHunk: null,
    draggingOrderSide: null,
  }),
  sync: (options) => ({
    ...(options.sessionTtl !== undefined ? { sessionTtl: options.sessionTtl } : {}),
    ...(options.tokenRefreshGuard !== undefined
      ? { tokenRefreshGuard: options.tokenRefreshGuard }
      : {}),
    ...(options.errorTelemetry !== undefined
      ? { errorTelemetry: options.errorTelemetry }
      : {}),
    ...(options.exportSurface !== undefined
      ? { exportSurface: options.exportSurface }
      : {}),
    ...(options.committed !== undefined ? { committed: options.committed } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    let pendingHunks: Partial<Record<HunkKey, HunkResolution>> = {}
    let pendingCommitted: boolean | undefined
    const preferredOrder: Record<HunkId, BothOrder> = {
      "session-ttl": "current-first",
      "token-refresh-guard": "current-first",
      "error-telemetry": "current-first",
      "export-surface": "current-first",
    }

    const trackElements = new Map<HunkId, HTMLElement>()
    const activeCleanups = new Set<() => void>()

    context.onOptions(() => {
      pendingHunks = {}
      pendingCommitted = undefined
    })

    context.onDestroy(() => {
      for (const cleanup of activeCleanups) cleanup()
      activeCleanups.clear()
      trackElements.clear()
    })

    const currentForKey = (key: HunkKey): HunkResolution =>
      pendingHunks[key] ?? store.get()[key]

    const currentForHunk = (hunkId: HunkId): HunkResolution =>
      currentForKey(HUNK_ID_TO_KEY[hunkId])

    const currentResolutions = (): HunkResolutions => ({
      "session-ttl": currentForKey("sessionTtl"),
      "token-refresh-guard": currentForKey("tokenRefreshGuard"),
      "error-telemetry": currentForKey("errorTelemetry"),
      "export-surface": currentForKey("exportSurface"),
    })

    const commitKey = (
      key: HunkKey,
      next: HunkResolution,
      reason: MergeZipperChangeReason,
      event?: Event
    ) => {
      if (store.get().disabled) return false
      if (!isHunkResolution(next)) {
        throw new Error(`Invalid hunk resolution "${String(next)}".`)
      }
      if (next === "both:current-first" || next === "both:incoming-first") {
        const hunkId = CONFLICT_HUNKS.find((h) => h.key === key)?.id
        if (hunkId) preferredOrder[hunkId] = resolutionToOrder(next)
      }
      const prevPending = pendingHunks[key]
      pendingHunks[key] = next
      const ok = change(key, next, { reason, event })
      if (!ok) {
        if (prevPending === undefined) {
          delete pendingHunks[key]
        } else {
          pendingHunks[key] = prevPending
        }
        return false
      }
      if ((pendingCommitted ?? store.get().committed) && next === "unresolved") {
        pendingCommitted = false
        change("committed", false, { reason, event })
      }
      return true
    }

    const setCommitted = (
      next: boolean,
      reason: MergeZipperChangeReason = "imperative",
      event?: Event
    ) => {
      if (store.get().disabled) return false
      const prev = pendingCommitted
      pendingCommitted = Boolean(next)
      const ok = change("committed", Boolean(next), { reason, event })
      if (!ok) pendingCommitted = prev
      return ok
    }

    const resolveHunk = (
      hunkId: HunkId,
      choice: ZipperPosition | "semantic" | "unresolved" | HunkResolution,
      order?: BothOrder,
      reason: MergeZipperChangeReason = "imperative",
      event?: Event
    ) => {
      if (!isHunkId(hunkId)) {
        throw new Error(
          `Unknown hunk "${String(hunkId)}". Valid hunks: ${HUNK_IDS.join(", ")}.`
        )
      }
      let nextResolution: HunkResolution
      if (choice === "both") {
        const resolvedOrder = order ?? preferredOrder[hunkId] ?? "current-first"
        nextResolution =
          resolvedOrder === "incoming-first"
            ? "both:incoming-first"
            : "both:current-first"
      } else if (isHunkResolution(choice)) {
        nextResolution = choice
      } else {
        throw new Error(`Invalid resolution choice "${String(choice)}".`)
      }

      const key = HUNK_ID_TO_KEY[hunkId]
      const ok = commitKey(key, nextResolution, reason, event)
      if (ok && reason !== "imperative") {
        announce(
          `${HUNK_BY_ID[hunkId].title} resolved to ${resolutionToLabel(nextResolution)}`,
          { priority: "polite" }
        )
      }
      return ok
    }

    const setBothOrder = (
      hunkId: HunkId,
      order: BothOrder,
      reason: MergeZipperChangeReason = "order-flip",
      event?: Event
    ) => {
      if (!isHunkId(hunkId)) {
        throw new Error(`Unknown hunk "${String(hunkId)}".`)
      }
      if (order !== "current-first" && order !== "incoming-first") {
        throw new Error(
          `Invalid order "${String(order)}". Use "current-first" or "incoming-first".`
        )
      }
      preferredOrder[hunkId] = order
      const nextResolution: HunkResolution =
        order === "incoming-first" ? "both:incoming-first" : "both:current-first"
      const ok = commitKey(HUNK_ID_TO_KEY[hunkId], nextResolution, reason, event)
      if (ok && reason !== "imperative") {
        announce(
          `${HUNK_BY_ID[hunkId].title} block order set to ${
            order === "current-first"
              ? "Current first, Incoming second"
              : "Incoming first, Current second"
          }`,
          { priority: "polite" }
        )
      }
      return ok
    }

    const flipBothOrder = (hunkId: HunkId, event?: Event) => {
      const currentOrder = resolutionToOrder(currentForHunk(hunkId))
      const nextOrder: BothOrder =
        currentOrder === "current-first" ? "incoming-first" : "current-first"
      return setBothOrder(hunkId, nextOrder, "order-flip", event)
    }

    const semanticResolveRemaining = () => {
      if (store.get().disabled) return []
      const resolvedIds: HunkId[] = []
      for (const hunk of CONFLICT_HUNKS) {
        if (currentForKey(hunk.key) === "unresolved") {
          const ok = commitKey(hunk.key, "semantic", "semantic-merge")
          if (ok) resolvedIds.push(hunk.id)
        }
      }
      if (resolvedIds.length > 0) {
        announce(
          `AI semantic merge resolved ${resolvedIds.length} remaining conflict${
            resolvedIds.length === 1 ? "" : "s"
          }`,
          { priority: "polite" }
        )
      }
      return resolvedIds
    }

    const commitMerge = (event?: Event) => {
      if (store.get().disabled) return false
      const resolutions = currentResolutions()
      const resolved = countResolvedHunks(resolutions)
      if (resolved < CONFLICT_HUNKS.length) {
        const remaining = CONFLICT_HUNKS.length - resolved
        throw new Error(
          `Cannot commit merge: ${remaining} conflict${remaining === 1 ? "" : "s"} unresolved.`
        )
      }
      const ok = setCommitted(true, "commit", event)
      if (ok) {
        announce("Committed resolved auth-session.ts merge to branch", {
          priority: "polite",
        })
      }
      return ok
    }

    const resetConflicts = (event?: Event) => {
      if (store.get().disabled) return false
      for (const hunk of CONFLICT_HUNKS) {
        preferredOrder[hunk.id] = "current-first"
        commitKey(hunk.key, "unresolved", "reset", event)
      }
      setCommitted(false, "reset", event)
      announce("Reset all 4 conflicts to unresolved", { priority: "polite" })
      return true
    }

    const roving = createRovingFocus<MergeZipperState, HunkSlotProps>(context, {
      slot: "thumb",
      key: "focusedHunk",
      orientation: () => "vertical",
      loop: () => false,
      disabled: () => store.get().disabled,
    })

    const stepHorizontal = (
      hunkId: HunkId,
      direction: -1 | 1,
      event: KeyboardEvent
    ) => {
      const current = currentForHunk(hunkId)
      const mode = resolutionToDisplayMode(current)
      let nextPos: ZipperPosition
      if (mode === "unresolved" || mode === "semantic") {
        nextPos = direction < 0 ? "current" : "incoming"
      } else if (mode === "current") {
        nextPos = direction > 0 ? "both" : "current"
      } else if (mode === "both") {
        nextPos = direction < 0 ? "current" : "incoming"
      } else {
        nextPos = direction < 0 ? "both" : "incoming"
      }
      resolveHunk(hunkId, nextPos, undefined, "arrow-key", event)
    }

    const handleThumbKeydown = (
      event: KeyboardEvent,
      el: HTMLElement,
      hunkId: HunkId
    ) => {
      if (store.get().disabled) return
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        roving.keydown(event, el)
        return
      }

      const rtl = isRTL(el)
      if (event.key === "ArrowLeft") {
        event.preventDefault()
        stepHorizontal(hunkId, rtl ? 1 : -1, event)
        return
      }
      if (event.key === "ArrowRight") {
        event.preventDefault()
        stepHorizontal(hunkId, rtl ? -1 : 1, event)
        return
      }
      if (event.key === "Home") {
        event.preventDefault()
        resolveHunk(hunkId, "current", undefined, "home-end", event)
        return
      }
      if (event.key === "End") {
        event.preventDefault()
        resolveHunk(hunkId, "incoming", undefined, "home-end", event)
        return
      }
      if (event.key === "1") {
        event.preventDefault()
        resolveHunk(hunkId, "current", undefined, "shortcut-key", event)
        return
      }
      if (event.key === "2") {
        event.preventDefault()
        resolveHunk(hunkId, "both", undefined, "shortcut-key", event)
        return
      }
      if (event.key === "3") {
        event.preventDefault()
        resolveHunk(hunkId, "incoming", undefined, "shortcut-key", event)
      }
    }

    const startThumbDrag = (
      event: PointerEvent,
      thumbEl: HTMLElement,
      hunkId: HunkId,
      snapToPointer = false
    ) => {
      if (store.get().disabled) return
      if (event.pointerType === "mouse" && event.button !== 0) return

      const trackEl = trackElements.get(hunkId) ?? thumbEl.parentElement
      if (!trackEl) return

      event.preventDefault()
      event.stopPropagation()
      thumbEl.focus()

      const pointerId = event.pointerId
      try {
        thumbEl.setPointerCapture(pointerId)
      } catch {}

      const rtl = isRTL(trackEl)
      const initialMode = resolutionToDisplayMode(currentForHunk(hunkId))
      const initialFraction = positionToFraction(initialMode)
      const initialRect = trackEl.getBoundingClientRect()
      const startX = event.clientX

      let finished = false

      const computeFraction = (clientX: number) => {
        const rect = trackEl.getBoundingClientRect()
        const activeRect = rect.width > 0 ? rect : initialRect
        if (activeRect.width <= 0) {
          const fallbackWidth = 240
          const delta = (clientX - startX) / fallbackWidth
          return clamp01(initialFraction + (rtl ? -delta : delta))
        }
        const raw = rtl
          ? (activeRect.right - clientX) / activeRect.width
          : (clientX - activeRect.left) / activeRect.width
        return clamp01(raw)
      }

      let currentFraction = snapToPointer
        ? computeFraction(startX)
        : initialFraction
      let hasMoved = snapToPointer
      let lastClientX = startX

      const applyVisual = (fraction: number) => {
        trackEl.style.setProperty("--zip-x", `${(fraction * 100).toFixed(2)}%`)
        const zone = fractionToPosition(fraction)
        if (store.get().dragZone !== zone) {
          store.set({ dragZone: zone })
        }
      }

      store.set({
        draggingHunk: hunkId,
        dragZone: fractionToPosition(currentFraction),
      })
      applyVisual(currentFraction)

      const doc = trackEl.ownerDocument

      const cleanup = () => {
        if (finished) return
        finished = true
        activeCleanups.delete(cleanup)
        doc.removeEventListener("pointermove", onMove)
        doc.removeEventListener("pointerup", onUp)
        doc.removeEventListener("pointercancel", onCancel)
        doc.removeEventListener("keydown", onKeydown, true)
        thumbEl.removeEventListener("lostpointercapture", onLostCapture)
        try {
          if (thumbEl.hasPointerCapture?.(pointerId)) {
            thumbEl.releasePointerCapture(pointerId)
          }
        } catch {}
        trackEl.style.removeProperty("--zip-x")
        store.set({ draggingHunk: null, dragZone: null })
      }

      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return
        if (Math.abs(moveEvent.clientX - startX) >= 2) {
          hasMoved = true
        }
        lastClientX = moveEvent.clientX
        currentFraction = computeFraction(moveEvent.clientX)
        applyVisual(currentFraction)
      }

      const onUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return
        // Synthetic pointerup events without clientX default to 0; keep last pointermove position then.
        const useUpX =
          !hasMoved
            ? upEvent.clientX !== 0 || startX === 0
            : upEvent.clientX !== 0 || lastClientX === 0
        if (useUpX && Math.abs(upEvent.clientX - startX) >= 2) {
          hasMoved = true
          currentFraction = computeFraction(upEvent.clientX)
        }
        const snapped = fractionToPosition(currentFraction)
        const didMove = hasMoved
        cleanup()
        if (didMove || initialMode === "unresolved") {
          withSource(pointerSourceOf(upEvent), () => {
            resolveHunk(hunkId, snapped, undefined, "drag", upEvent)
          })
        }
      }

      const onCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return
        cleanup()
      }

      const onLostCapture = () => {
        cleanup()
      }

      const onKeydown = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key !== "Escape") return
        keyEvent.preventDefault()
        keyEvent.stopPropagation()
        cleanup()
      }

      activeCleanups.add(cleanup)
      doc.addEventListener("pointermove", onMove)
      doc.addEventListener("pointerup", onUp)
      doc.addEventListener("pointercancel", onCancel)
      doc.addEventListener("keydown", onKeydown, true)
      thumbEl.addEventListener("lostpointercapture", onLostCapture)
    }

    const startOrderRowDrag = (
      event: PointerEvent,
      rowEl: HTMLElement,
      hunkId: HunkId,
      side: "current" | "incoming"
    ) => {
      if (store.get().disabled) return
      if (event.pointerType === "mouse" && event.button !== 0) return

      event.preventDefault()
      event.stopPropagation()

      const pointerId = event.pointerId
      try {
        rowEl.setPointerCapture(pointerId)
      } catch {}

      const startY = event.clientY
      const currentOrder = resolutionToOrder(currentForHunk(hunkId))
      const isFirstRow =
        (currentOrder === "current-first" && side === "current") ||
        (currentOrder === "incoming-first" && side === "incoming")

      let currentDy = 0
      let hasMoved = false
      let finished = false

      store.set({
        draggingOrderHunk: hunkId,
        draggingOrderSide: side,
      })
      rowEl.style.setProperty("--row-drag-y", "0px")

      const doc = rowEl.ownerDocument

      const cleanup = () => {
        if (finished) return
        finished = true
        activeCleanups.delete(cleanup)
        doc.removeEventListener("pointermove", onMove)
        doc.removeEventListener("pointerup", onUp)
        doc.removeEventListener("pointercancel", onCancel)
        doc.removeEventListener("keydown", onKeydown, true)
        rowEl.removeEventListener("lostpointercapture", onLostCapture)
        try {
          if (rowEl.hasPointerCapture?.(pointerId)) {
            rowEl.releasePointerCapture(pointerId)
          }
        } catch {}
        rowEl.style.removeProperty("--row-drag-y")
        store.set({ draggingOrderHunk: null, draggingOrderSide: null })
      }

      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return
        const dy = Math.max(-44, Math.min(44, moveEvent.clientY - startY))
        if (Math.abs(dy) >= 2) hasMoved = true
        currentDy = dy
        rowEl.style.setProperty("--row-drag-y", `${Math.round(dy)}px`)
      }

      const onUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return
        const upDy =
          upEvent.clientY !== 0 || !hasMoved
            ? upEvent.clientY - startY
            : currentDy
        const effectiveDy = Math.abs(upDy) > Math.abs(currentDy) ? upDy : currentDy
        const shouldFlip =
          (isFirstRow && effectiveDy >= 14) || (!isFirstRow && effectiveDy <= -14)
        cleanup()
        if (shouldFlip) {
          withSource(pointerSourceOf(upEvent), () => {
            flipBothOrder(hunkId, upEvent)
          })
        }
      }

      const onCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return
        cleanup()
      }

      const onLostCapture = () => {
        cleanup()
      }

      const onKeydown = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key !== "Escape") return
        keyEvent.preventDefault()
        keyEvent.stopPropagation()
        cleanup()
      }

      activeCleanups.add(cleanup)
      doc.addEventListener("pointermove", onMove)
      doc.addEventListener("pointerup", onUp)
      doc.addEventListener("pointercancel", onCancel)
      doc.addEventListener("keydown", onKeydown, true)
      rowEl.addEventListener("lostpointercapture", onLostCapture)
    }

    const bindTrack = (el: HTMLElement, hunkId: HunkId) => {
      trackElements.set(hunkId, el)
      return () => {
        if (trackElements.get(hunkId) === el) {
          trackElements.delete(hunkId)
        }
      }
    }

    const hunkItems = () =>
      CONFLICT_HUNKS.map((hunk) => ({
        value: hunk.id,
        label: `${hunk.title} (${resolutionToLabel(currentForKey(hunk.key))})`,
      }))

    const startTrackScrub = (event: PointerEvent, hunkId: HunkId) => {
      const target = event.target as Element | null
      if (
        target?.closest(
          '[data-slot="merge-zipper-zone"], [data-slot="merge-zipper-thumb"]'
        )
      ) {
        return
      }
      const thumbEl = context.element("thumb", hunkId)
      if (thumbEl) startThumbDrag(event, thumbEl, hunkId, true)
    }

    return {
      roving,
      bindTrack,
      handleThumbKeydown,
      startThumbDrag,
      startTrackScrub,
      startOrderRowDrag,
      flipBothOrder,
      resolveHunk,
      setBothOrder,
      semanticResolveRemaining,
      commitMerge,
      resetConflicts,
      setSessionTtl: (value: HunkResolution) =>
        commitKey("sessionTtl", value, "imperative"),
      setTokenRefreshGuard: (value: HunkResolution) =>
        commitKey("tokenRefreshGuard", value, "imperative"),
      setErrorTelemetry: (value: HunkResolution) =>
        commitKey("errorTelemetry", value, "imperative"),
      setExportSurface: (value: HunkResolution) =>
        commitKey("exportSurface", value, "imperative"),
      setCommitted: (value: boolean) => setCommitted(value, "imperative"),
      hunkItems,
    }
  },
  slots: (slot) => ({
    root: slot<{}, MergeZipperRootState>({
      role: "group",
      state: (state) => {
        const resolutions = readResolutions(state)
        const resolvedCount = countResolvedHunks(resolutions)
        return {
          resolutions,
          resolvedCount,
          totalCount: CONFLICT_HUNKS.length,
          allResolved: resolvedCount === CONFLICT_HUNKS.length,
          committed: state.committed,
          draggingHunk: state.draggingHunk,
        }
      },
      attrs: (state) => {
        const resolutions = readResolutions(state)
        const resolvedCount = countResolvedHunks(resolutions)
        return {
          "data-resolved-count": String(resolvedCount),
          "data-all-resolved":
            resolvedCount === CONFLICT_HUNKS.length ? "" : undefined,
          "data-committed": state.committed ? "" : undefined,
          "data-dragging": state.draggingHunk ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
        }
      },
    }),
    hunk: slot<HunkSlotProps, MergeZipperHunkState>({
      props: { value: "string" },
      state: (state, { props }) => {
        const resolution = readResolutions(state)[props.value]
        const mode = resolutionToDisplayMode(resolution)
        return {
          resolution,
          mode,
          order: resolutionToOrder(resolution),
          resolved: resolution !== "unresolved",
          dragging: state.draggingHunk === props.value,
        }
      },
      attrs: (state, { props }) => {
        const resolution = readResolutions(state)[props.value]
        const mode = resolutionToDisplayMode(resolution)
        return {
          "data-hunk": props.value,
          "data-resolution": resolution,
          "data-position": mode,
          "data-order": resolutionToOrder(resolution),
          "data-resolved": resolution !== "unresolved" ? "" : undefined,
          "data-dragging": state.draggingHunk === props.value ? "" : undefined,
        }
      },
    }),
    track: slot<HunkSlotProps>({
      props: { value: "string" },
      attrs: (state, { props }) => {
        const resolution = readResolutions(state)[props.value]
        const mode = resolutionToDisplayMode(resolution)
        const isDragging = state.draggingHunk === props.value
        return {
          "data-hunk": props.value,
          "data-position": mode,
          "data-dragging": isDragging ? "" : undefined,
          "data-drag-zone": isDragging ? state.dragZone ?? undefined : undefined,
        }
      },
      on: {
        pointerdown: (event, { api, props }) => {
          api.startTrackScrub(event, props.value)
        },
      },
      bind: (el, { api, props }) => api.bindTrack(el, props.value),
    }),
    thumb: slot<HunkSlotProps>({
      role: "slider",
      focus: "roving",
      keys: [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
        "1",
        "2",
        "3",
        "Escape",
      ],
      props: { value: "string" },
      attrs: (state, part) => {
        const resolution = readResolutions(state)[part.props.value]
        const mode = resolutionToDisplayMode(resolution)
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-orientation": "horizontal",
          "aria-valuemin": "0",
          "aria-valuemax": "2",
          "aria-valuenow": String(resolutionToSliderValue(resolution)),
          "aria-valuetext": resolutionToLabel(resolution),
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-hunk": part.props.value,
          "data-position": mode,
          "data-dragging":
            state.draggingHunk === part.props.value ? "" : undefined,
        }
      },
      on: {
        keydown: (event, { el, api, props }) => {
          if (el) api.handleThumbKeydown(event, el, props.value)
        },
        pointerdown: (event, { el, api, props }) => {
          if (el) api.startThumbDrag(event, el, props.value)
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
    zone: slot<ZoneSlotProps>({
      role: "button",
      focus: {
        none: "Zipper thumb slider owns keyboard focus and selection via Arrows and 1/2/3.",
      },
      props: {
        id: "string",
        hunk: "string",
        target: "string",
      },
      attrs: (state, { props }) => {
        const resolution = readResolutions(state)[props.hunk]
        const mode = resolutionToDisplayMode(resolution)
        const active = mode === props.target
        const dragTarget =
          state.draggingHunk === props.hunk && state.dragZone === props.target
        return {
          type: "button",
          tabindex: "-1",
          "aria-pressed": active ? "true" : "false",
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-hunk": props.hunk,
          "data-target": props.target,
          "data-active": active ? "" : undefined,
          "data-drag-target": dragTarget ? "" : undefined,
        }
      },
      press: ({ api, props }, event) => {
        api.resolveHunk(props.hunk, props.target, undefined, "item-press", event)
      },
    }),
    "order-toggle": slot<OrderToggleProps>({
      role: "button",
      focus: "native",
      props: {
        id: "string",
        hunk: "string",
      },
      attrs: (state, { props }) => {
        const resolution = readResolutions(state)[props.hunk]
        return {
          type: "button",
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-hunk": props.hunk,
          "data-order": resolutionToOrder(resolution),
        }
      },
      press: ({ api, props }, event) => {
        api.flipBothOrder(props.hunk, event)
      },
    }),
    "order-row": slot<OrderRowProps>({
      props: {
        id: "string",
        hunk: "string",
        side: "string",
      },
      attrs: (state, { props }) => {
        const resolution = readResolutions(state)[props.hunk]
        const order = resolutionToOrder(resolution)
        const rank =
          (order === "current-first" && props.side === "current") ||
          (order === "incoming-first" && props.side === "incoming")
            ? "first"
            : "second"
        const isDragging =
          state.draggingOrderHunk === props.hunk &&
          state.draggingOrderSide === props.side
        const isSwapTarget =
          state.draggingOrderHunk === props.hunk &&
          state.draggingOrderSide !== null &&
          state.draggingOrderSide !== props.side
        return {
          "data-hunk": props.hunk,
          "data-side": props.side,
          "data-rank": rank,
          "data-dragging": isDragging ? "" : undefined,
          "data-swap-target": isSwapTarget ? "" : undefined,
        }
      },
      on: {
        pointerdown: (event, { el, api, props }) => {
          if (el) api.startOrderRowDrag(event, el, props.hunk, props.side)
        },
      },
    }),
  }),
  agent: {
    actions: [
      "resolveHunk",
      "setBothOrder",
      "semanticResolveRemaining",
      "commitMerge",
      "resetConflicts",
      "setSessionTtl",
      "setTokenRefreshGuard",
      "setErrorTelemetry",
      "setExportSurface",
      "setCommitted",
    ],
    items: (api) => api.hunkItems(),
  },
})
