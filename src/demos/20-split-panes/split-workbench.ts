import {
  announce,
  createChange,
  createController,
  createFocusRecovery,
  createRovingFocus,
  createUndoStack,
  definePrimitive,
  idPart,
  isRTL,
  keepFocus,
  type ChangeDetails,
  type ChangeSource,
} from "@ui-sdk/core"
import { withSource } from "@ui-sdk/core/observe"
import {
  DROP_ZONE_LABELS,
  INITIAL_LAYOUT,
  MAX_SPLIT_RATIO,
  MIN_SPLIT_RATIO,
  PRESET_LABELS,
  TAB_BY_ID,
  canDockTab,
  clampRatio,
  cloneLayout,
  collectGroups,
  collectSplits,
  createPresetLayout,
  dockTab as dockTabInTree,
  findGroup,
  findGroupByTab,
  findSplit,
  focusTabInTree,
  hitTestDropZone,
  isDropZone,
  isPresetId,
  isValidLayout,
  layoutsEqual,
  resolveTabId,
  setSplitRatioInTree,
  type DropZone,
  type LayoutNode,
  type PresetId,
  type SplitDirection,
  type TabId,
} from "./layout-tree"

export type SplitWorkbenchChangeReason =
  | "drag"
  | "escape-key"
  | "step-key"
  | "tab-press"
  | "preset"
  | "undo"
  | "redo"
  | "imperative"

export type DragState = {
  readonly tabId: TabId
  readonly sourcePaneId: string
  readonly x: number
  readonly y: number
  readonly active: boolean
  readonly targetPaneId: string | null
  readonly dropZone: DropZone | null
  readonly validDrop: boolean
}

export type ResizeState = {
  readonly splitId: string
  readonly direction: SplitDirection
  readonly ratio: number
}

export type SplitWorkbenchChangeDetails =
  ChangeDetails<SplitWorkbenchChangeReason> & {
    tabId?: TabId
    paneId?: string
    splitId?: string
    zone?: DropZone
    preset?: PresetId
    ratio?: number
  }

export type SplitWorkbenchController = {
  setLayout: (next: LayoutNode) => boolean
  dockTab: (
    rawTab: string,
    targetPaneId: string,
    zone: DropZone,
    reason?: SplitWorkbenchChangeReason,
    event?: Event
  ) => boolean
  setSplitRatio: (
    splitId: string,
    rawRatio: number,
    reason?: SplitWorkbenchChangeReason,
    event?: Event
  ) => boolean
  applyPreset: (
    preset: PresetId,
    reason?: SplitWorkbenchChangeReason,
    event?: Event
  ) => boolean
  focusTab: (
    rawTab: string,
    reason?: SplitWorkbenchChangeReason,
    event?: Event
  ) => boolean
  undoLayout: (event?: Event) => boolean
  redoLayout: (event?: Event) => boolean
}

export function createSplitWorkbenchController() {
  return createController<SplitWorkbenchController>()
}

export type SplitWorkbenchOptions = {
  layout?: LayoutNode
  defaultLayout?: LayoutNode
  onLayoutChange?: (
    layout: LayoutNode,
    details: SplitWorkbenchChangeDetails
  ) => void
  onDragChange?: (drag: DragState | null) => void
  onHistoryChange?: (status: { canUndo: boolean; canRedo: boolean }) => void
  disabled?: boolean
  controller?: SplitWorkbenchController
}

export type SplitWorkbenchState = {
  layout: LayoutNode
  focusedTab: string | null
  activePaneId: string
  drag: DragState | null
  resize: ResizeState | null
  canUndo: boolean
  canRedo: boolean
  disabled: boolean
}

export type SplitWorkbenchRootState = {
  layout: LayoutNode
  drag: DragState | null
  resize: ResizeState | null
  canUndo: boolean
  canRedo: boolean
  activePaneId: string
  disabled: boolean
}

type SplitSlotProps = {
  value: string
  direction: SplitDirection
  ratio: number
}

type PaneSlotProps = {
  value: string
}

type TablistSlotProps = {
  value: string
  paneId: string
}

type TabSlotProps = {
  value: TabId
  paneId: string
  label: string
}

type PanelSlotProps = {
  value: string
  paneId: string
}

type GutterSlotProps = {
  value: string
  splitId: string
  direction: SplitDirection
  ratio: number
}

type DropzoneSlotProps = {
  value: string
  paneId: string
}

export type SplitWorkbenchPaneState = {
  active: boolean
  dropZone: DropZone | null
  validDrop: boolean
  isDragSource: boolean
}

export type SplitWorkbenchTabState = {
  selected: boolean
  dragging: boolean
}

export type SplitWorkbenchGutterState = {
  direction: SplitDirection
  ratio: number
  resizing: boolean
}

const DRAG_THRESHOLD_PX = 5
const KEY_RESIZE_STEP = 0.05
const KEY_RESIZE_LARGE_STEP = 0.1

function pointerSource(event: PointerEvent): ChangeSource {
  if (event.pointerType === "touch") return "touch"
  if (event.pointerType === "pen") return "pen"
  return "mouse"
}

// Prevents React reparenting from removing the newly mounted node during swap.
function createExclusiveRegistry<Key>() {
  const map = new Map<Key, HTMLElement>()
  return {
    bind(key: Key, el: HTMLElement) {
      map.set(key, el)
      return () => {
        if (map.get(key) === el) {
          map.delete(key)
        }
      }
    },
    get(key: Key) {
      return map.get(key)
    },
    entries() {
      return map.entries()
    },
  }
}

export const splitWorkbench = definePrimitive({
  name: "split-workbench",
  options: {
    layout: "value",
    defaultLayout: "value",
    onLayoutChange: "callback",
    onDragChange: "callback",
    onHistoryChange: "callback",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["layout"],
  state: (options: SplitWorkbenchOptions): SplitWorkbenchState => {
    const initial = cloneLayout(
      options.layout ?? options.defaultLayout ?? INITIAL_LAYOUT
    )
    const firstGroup = collectGroups(initial)[0]
    return {
      layout: initial,
      focusedTab: null,
      activePaneId: firstGroup?.id ?? "pane-main",
      drag: null,
      resize: null,
      canUndo: false,
      canRedo: false,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => ({
    ...(options.layout !== undefined ? { layout: options.layout } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    // Keeps sequential synchronous agent.act() steps coherent before React re-renders.
    let pendingLayout: LayoutNode | null = null
    context.onOptions(() => {
      pendingLayout = null
    })

    const currentLayout = () => pendingLayout ?? store.get().layout

    const undoStack = createUndoStack<LayoutNode>(
      cloneLayout(store.get().layout),
      { limit: 60, groupDelay: 350 }
    )

    const paneRegistry = createExclusiveRegistry<string>()
    const splitRegistry = createExclusiveRegistry<string>()
    let rootEl: HTMLElement | null = null
    let ghostEl: HTMLElement | null = null
    let activeDragCleanup: (() => void) | null = null
    let activeResizeCleanup: (() => void) | null = null
    let suppressTabClick = false

    const syncHistoryState = () => {
      const canUndo = undoStack.canUndo()
      const canRedo = undoStack.canRedo()
      const cur = store.get()
      if (cur.canUndo !== canUndo || cur.canRedo !== canRedo) {
        store.set({ canUndo, canRedo })
      }
      context.options().onHistoryChange?.({ canUndo, canRedo })
    }

    const syncSplitCssVars = (layout: LayoutNode) => {
      for (const split of collectSplits(layout)) {
        const el = splitRegistry.get(split.id)
        if (el) {
          el.style.setProperty("--split-ratio", `${(split.ratio * 100).toFixed(2)}%`)
        }
      }
    }

    const setDragState = (next: DragState | null) => {
      const prev = store.get().drag
      if (
        prev === next ||
        (prev &&
          next &&
          prev.tabId === next.tabId &&
          prev.sourcePaneId === next.sourcePaneId &&
          prev.active === next.active &&
          prev.targetPaneId === next.targetPaneId &&
          prev.dropZone === next.dropZone &&
          prev.validDrop === next.validDrop)
      ) {
        return
      }
      store.set({ drag: next })
      context.options().onDragChange?.(next)
    }

    const updateGhostPosition = (x: number, y: number) => {
      if (!ghostEl) return
      ghostEl.style.setProperty("--ghost-x", `${Math.round(x)}px`)
      ghostEl.style.setProperty("--ghost-y", `${Math.round(y)}px`)
    }

    const commitLayout = (
      next: LayoutNode,
      details: {
        reason: SplitWorkbenchChangeReason
        event?: Event
        tabId?: TabId
        paneId?: string
        splitId?: string
        zone?: DropZone
        preset?: PresetId
        ratio?: number
      },
      historyMode: "record" | "group" | "none" = "record",
      historyGroup?: string
    ) => {
      const prevPending = pendingLayout
      pendingLayout = next
      const ok = change("layout", next, details as never)
      if (!ok) {
        pendingLayout = prevPending
        return false
      }
      if (historyMode === "record") {
        undoStack.seal()
        undoStack.record(cloneLayout(next))
      } else if (historyMode === "group") {
        undoStack.record(cloneLayout(next), { group: historyGroup })
      }
      syncHistoryState()
      syncSplitCssVars(next)
      const groups = collectGroups(next)
      if (
        groups.length > 0 &&
        !groups.some((g) => g.id === store.get().activePaneId)
      ) {
        store.set({ activePaneId: groups[0].id })
      }
      return true
    }

    const setLayout = (next: LayoutNode) => {
      if (store.get().disabled) return false
      if (!isValidLayout(next)) {
        throw new Error("Layout must be a valid binary split/group tree.")
      }
      const cloned = cloneLayout(next)
      if (layoutsEqual(currentLayout(), cloned)) return false
      return commitLayout(cloned, { reason: "imperative" }, "record")
    }

    const roving = createRovingFocus<SplitWorkbenchState, TabSlotProps>(
      context,
      {
        slot: "tab",
        key: "focusedTab",
        orientation: () => "horizontal",
        loop: () => true,
        remember: true,
        preferred: (item) => {
          const group = findGroup(currentLayout(), item.props.paneId)
          return group?.activeTab === item.key
        },
        claims: (state, item) => {
          const group = findGroup(state.layout, item.props.paneId)
          return group?.activeTab === item.key
        },
      }
    )

    const recovery = createFocusRecovery<TabSlotProps>({
      fallback: (lost) => {
        const moved = context.element("tab", lost.key)
        if (moved && moved.isConnected) return moved
        const remaining = roving.items()
        return remaining[0]?.el
      },
    })

    const focusTab = (
      rawTab: string,
      reason: SplitWorkbenchChangeReason = "imperative",
      event?: Event
    ) => {
      if (store.get().disabled) return false
      const tabId = resolveTabId(rawTab)
      if (!tabId) {
        throw new Error(
          `Unknown tab "${rawTab}". Valid tabs: app, preview, terminal, trace.`
        )
      }
      const layout = currentLayout()
      const owner = findGroupByTab(layout, tabId)
      if (!owner) {
        throw new Error(`Tab "${tabId}" is not mounted in the workbench.`)
      }
      store.set({ activePaneId: owner.id })
      roving.remember(tabId)
      const next = focusTabInTree(layout, tabId)
      if (next === layout) return true
      return commitLayout(
        next,
        { reason, event, tabId, paneId: owner.id },
        "none"
      )
    }

    const dockTab = (
      rawTab: string,
      targetPaneId: string,
      zone: DropZone,
      reason: SplitWorkbenchChangeReason = "imperative",
      event?: Event
    ) => {
      if (store.get().disabled) return false
      const tabId = resolveTabId(rawTab)
      if (!tabId) {
        throw new Error(
          `Unknown tab "${rawTab}". Valid tabs: app, preview, terminal, trace.`
        )
      }
      if (!isDropZone(zone)) {
        throw new Error(
          `Invalid drop zone "${String(zone)}". Use left, right, top, bottom, or center.`
        )
      }
      const layout = currentLayout()
      const target = findGroup(layout, targetPaneId)
      if (!target) {
        const ids = collectGroups(layout)
          .map((g) => g.id)
          .join(", ")
        throw new Error(`Unknown pane "${targetPaneId}". Active panes: ${ids}.`)
      }
      if (!canDockTab(layout, tabId, targetPaneId, zone)) {
        return false
      }
      const next = dockTabInTree(layout, tabId, targetPaneId, zone)
      if (layoutsEqual(layout, next)) return false
      const ownerAfter = findGroupByTab(next, tabId)
      if (ownerAfter) {
        store.set({ activePaneId: ownerAfter.id })
      }
      roving.remember(tabId)
      const ok = commitLayout(
        next,
        { reason, event, tabId, paneId: targetPaneId, zone },
        "record"
      )
      if (ok) {
        const active =
          typeof document !== "undefined" ? document.activeElement : null
        const prevEl = context.element("tab", tabId)
        if (prevEl && active === prevEl) {
          keepFocus(() => context.element("tab", tabId))
        }
        announce(
          `${TAB_BY_ID[tabId].title} ${DROP_ZONE_LABELS[zone].toLowerCase()}`,
          { priority: "polite" }
        )
      }
      return ok
    }

    const setSplitRatio = (
      splitId: string,
      rawRatio: number,
      reason: SplitWorkbenchChangeReason = "imperative",
      event?: Event
    ) => {
      if (store.get().disabled) return false
      const layout = currentLayout()
      const split = findSplit(layout, splitId)
      if (!split) {
        const ids = collectSplits(layout)
          .map((s) => s.id)
          .join(", ")
        throw new Error(
          ids
            ? `Unknown split "${splitId}". Active splits: ${ids}.`
            : `No active splits exist in the current layout.`
        )
      }
      const normalized =
        typeof rawRatio === "number" && rawRatio > 1 ? rawRatio / 100 : rawRatio
      const clamped = clampRatio(normalized)
      const next = setSplitRatioInTree(layout, splitId, clamped)
      if (next === layout) return true
      const historyMode = reason === "step-key" ? "group" : "record"
      return commitLayout(
        next,
        { reason, event, splitId, ratio: clamped },
        historyMode,
        `key-resize:${splitId}`
      )
    }

    const applyPreset = (
      preset: PresetId,
      reason: SplitWorkbenchChangeReason = "preset",
      event?: Event
    ) => {
      if (store.get().disabled) return false
      if (!isPresetId(preset)) {
        throw new Error(
          `Unknown preset "${String(preset)}". Valid presets: single, two-col, debug-3.`
        )
      }
      const next = createPresetLayout(preset)
      if (layoutsEqual(currentLayout(), next)) return true
      const firstGroup = collectGroups(next)[0]
      if (firstGroup) {
        store.set({ activePaneId: firstGroup.id })
      }
      const ok = commitLayout(next, { reason, event, preset }, "record")
      if (ok) {
        announce(`Applied ${PRESET_LABELS[preset]} layout`, {
          priority: "polite",
        })
      }
      return ok
    }

    const undoLayout = (event?: Event) => {
      if (store.get().disabled) return false
      const restored = undoStack.undo()
      if (!restored) return false
      const cloned = cloneLayout(restored)
      const ok = commitLayout(cloned, { reason: "undo", event }, "none")
      if (ok) {
        announce("Undid layout change", { priority: "polite" })
      }
      return ok
    }

    const redoLayout = (event?: Event) => {
      if (store.get().disabled) return false
      const restored = undoStack.redo()
      if (!restored) return false
      const cloned = cloneLayout(restored)
      const ok = commitLayout(cloned, { reason: "redo", event }, "none")
      if (ok) {
        announce("Redid layout change", { priority: "polite" })
      }
      return ok
    }

    const hitTestMountedPanes = (
      clientX: number,
      clientY: number
    ): { paneId: string; zone: DropZone } | null => {
      const candidates: [string, HTMLElement][] = []
      const seen = new Set<string>()
      for (const [paneId, el] of paneRegistry.entries()) {
        if (el.isConnected) {
          candidates.push([paneId, el])
          seen.add(paneId)
        }
      }
      if (rootEl) {
        const domPanes = rootEl.querySelectorAll<HTMLElement>("[data-pane-id]")
        for (const el of domPanes) {
          const id = el.getAttribute("data-pane-id")
          if (id && !seen.has(id) && el.getAttribute("data-slot") === "split-workbench-pane") {
            candidates.push([id, el])
            seen.add(id)
          }
        }
      }
      for (const [paneId, el] of candidates) {
        const rect = el.getBoundingClientRect()
        const zone = hitTestDropZone(clientX, clientY, rect)
        if (zone) {
          return { paneId, zone }
        }
      }
      return null
    }

    const startTabDrag = (
      event: PointerEvent,
      tabEl: HTMLElement,
      tabId: TabId,
      sourcePaneId: string
    ) => {
      if (store.get().disabled) return
      if (event.pointerType === "mouse" && event.button !== 0) return

      activeDragCleanup?.()

      const win = tabEl.ownerDocument.defaultView ?? window
      const doc = tabEl.ownerDocument
      const pointerId = event.pointerId
      const startX = event.clientX
      const startY = event.clientY
      let active = false
      let finished = false
      let lastHit: { paneId: string; zone: DropZone } | null = null

      const cleanup = () => {
        if (finished) return
        finished = true
        win.removeEventListener("pointermove", onPointerMove)
        win.removeEventListener("pointerup", onPointerUp)
        win.removeEventListener("pointercancel", onPointerCancel)
        tabEl.removeEventListener("lostpointercapture", onLostCapture)
        doc.removeEventListener("keydown", onKeyDown, true)
        try {
          if (tabEl.hasPointerCapture?.(pointerId)) {
            tabEl.releasePointerCapture(pointerId)
          }
        } catch {}
        if (activeDragCleanup === cleanup) {
          activeDragCleanup = null
        }
      }

      const cancelDrag = () => {
        cleanup()
        setDragState(null)
      }

      const evaluateAt = (clientX: number, clientY: number) => {
        updateGhostPosition(clientX, clientY)
        const hit = hitTestMountedPanes(clientX, clientY)
        lastHit = hit
        const validDrop = hit
          ? canDockTab(currentLayout(), tabId, hit.paneId, hit.zone)
          : false
        setDragState({
          tabId,
          sourcePaneId,
          x: clientX,
          y: clientY,
          active: true,
          targetPaneId: hit?.paneId ?? null,
          dropZone: hit?.zone ?? null,
          validDrop,
        })
      }

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (
          pointerId !== undefined &&
          moveEvent.pointerId !== undefined &&
          moveEvent.pointerId !== pointerId
        ) {
          return
        }
        if (!active) {
          const dist = Math.hypot(
            moveEvent.clientX - startX,
            moveEvent.clientY - startY
          )
          if (dist < DRAG_THRESHOLD_PX) return
          active = true
          try {
            tabEl.setPointerCapture?.(pointerId)
          } catch {}
        }
        evaluateAt(moveEvent.clientX, moveEvent.clientY)
      }

      const onPointerUp = (upEvent: PointerEvent) => {
        if (
          pointerId !== undefined &&
          upEvent.pointerId !== undefined &&
          upEvent.pointerId !== pointerId
        ) {
          return
        }
        const wasActive = active
        if (wasActive) {
          const upHit = hitTestMountedPanes(upEvent.clientX, upEvent.clientY)
          if (upHit) lastHit = upHit
        }
        cleanup()
        setDragState(null)

        if (!wasActive) return

        suppressTabClick = true
        win.setTimeout(() => {
          suppressTabClick = false
        }, 0)

        if (lastHit && canDockTab(currentLayout(), tabId, lastHit.paneId, lastHit.zone)) {
          const hit = lastHit
          withSource(pointerSource(upEvent), () => {
            dockTab(tabId, hit.paneId, hit.zone, "drag", upEvent)
          })
        }
      }

      const onPointerCancel = () => {
        cancelDrag()
      }

      const onLostCapture = () => {
        if (!finished && active) {
          cancelDrag()
        }
      }

      const onKeyDown = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key === "Escape") {
          keyEvent.preventDefault()
          keyEvent.stopPropagation()
          cancelDrag()
        }
      }

      activeDragCleanup = cleanup
      win.addEventListener("pointermove", onPointerMove)
      win.addEventListener("pointerup", onPointerUp)
      win.addEventListener("pointercancel", onPointerCancel)
      tabEl.addEventListener("lostpointercapture", onLostCapture)
      doc.addEventListener("keydown", onKeyDown, true)
    }

    const startGutterResize = (
      event: PointerEvent,
      gutterEl: HTMLElement,
      splitId: string,
      direction: SplitDirection
    ) => {
      if (store.get().disabled) return
      if (event.pointerType === "mouse" && event.button !== 0) return

      event.preventDefault()
      event.stopPropagation()

      activeResizeCleanup?.()

      const win = gutterEl.ownerDocument.defaultView ?? window
      const doc = gutterEl.ownerDocument
      const pointerId = event.pointerId
      const startLayout = cloneLayout(currentLayout())
      const startSplit = findSplit(startLayout, splitId)
      if (!startSplit) return

      let finished = false
      let latestRatio = startSplit.ratio

      try {
        gutterEl.setPointerCapture?.(pointerId)
      } catch {}

      store.set({ resize: { splitId, direction, ratio: latestRatio } })

      const computeRatio = (e: PointerEvent): number | null => {
        const splitEl = splitRegistry.get(splitId) ?? gutterEl.parentElement
        if (!splitEl) return null
        const rect = splitEl.getBoundingClientRect()
        if (direction === "horizontal") {
          if (rect.width <= 0) return null
          const rtl = isRTL(splitEl)
          const raw = rtl
            ? (rect.right - e.clientX) / rect.width
            : (e.clientX - rect.left) / rect.width
          return clampRatio(raw)
        }
        if (rect.height <= 0) return null
        return clampRatio((e.clientY - rect.top) / rect.height)
      }

      const cleanup = () => {
        if (finished) return
        finished = true
        win.removeEventListener("pointermove", onPointerMove)
        win.removeEventListener("pointerup", onPointerUp)
        win.removeEventListener("pointercancel", onPointerCancel)
        gutterEl.removeEventListener("lostpointercapture", onLostCapture)
        doc.removeEventListener("keydown", onKeyDown, true)
        try {
          if (gutterEl.hasPointerCapture?.(pointerId)) {
            gutterEl.releasePointerCapture(pointerId)
          }
        } catch {}
        if (activeResizeCleanup === cleanup) {
          activeResizeCleanup = null
        }
      }

      const revertResize = (
        reason: SplitWorkbenchChangeReason,
        cancelEvent?: Event
      ) => {
        cleanup()
        store.set({ resize: null })
        if (!layoutsEqual(currentLayout(), startLayout)) {
          commitLayout(
            startLayout,
            {
              reason,
              event: cancelEvent,
              splitId,
              ratio: startSplit.ratio,
            },
            "none"
          )
        }
      }

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (
          pointerId !== undefined &&
          moveEvent.pointerId !== undefined &&
          moveEvent.pointerId !== pointerId
        ) {
          return
        }
        const nextRatio = computeRatio(moveEvent)
        if (nextRatio === null) return
        latestRatio = nextRatio
        store.set({ resize: { splitId, direction, ratio: nextRatio } })
        const nextLayout = setSplitRatioInTree(currentLayout(), splitId, nextRatio)
        if (nextLayout !== currentLayout()) {
          withSource(pointerSource(moveEvent), () => {
            commitLayout(
              nextLayout,
              {
                reason: "drag",
                event: moveEvent,
                splitId,
                ratio: nextRatio,
              },
              "none"
            )
          })
        }
      }

      const onPointerUp = (upEvent: PointerEvent) => {
        if (
          pointerId !== undefined &&
          upEvent.pointerId !== undefined &&
          upEvent.pointerId !== pointerId
        ) {
          return
        }
        const endRatio = computeRatio(upEvent)
        if (endRatio !== null) {
          latestRatio = endRatio
        }
        cleanup()
        store.set({ resize: null })

        const finalLayout = setSplitRatioInTree(startLayout, splitId, latestRatio)
        if (!layoutsEqual(startLayout, finalLayout)) {
          withSource(pointerSource(upEvent), () => {
            commitLayout(
              finalLayout,
              {
                reason: "drag",
                event: upEvent,
                splitId,
                ratio: latestRatio,
              },
              "record"
            )
          })
        }
      }

      const onPointerCancel = (cancelEvent: PointerEvent) => {
        revertResize("drag", cancelEvent)
      }

      const onLostCapture = () => {
        if (!finished) {
          revertResize("imperative")
        }
      }

      const onKeyDown = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key === "Escape") {
          keyEvent.preventDefault()
          keyEvent.stopPropagation()
          withSource("keyboard", () => {
            revertResize("escape-key", keyEvent)
          })
        }
      }

      activeResizeCleanup = cleanup
      win.addEventListener("pointermove", onPointerMove)
      win.addEventListener("pointerup", onPointerUp)
      win.addEventListener("pointercancel", onPointerCancel)
      gutterEl.addEventListener("lostpointercapture", onLostCapture)
      doc.addEventListener("keydown", onKeyDown, true)
    }

    const gutterKeydown = (
      event: KeyboardEvent,
      el: HTMLElement,
      splitId: string,
      direction: SplitDirection
    ) => {
      if (store.get().disabled) return
      const split = findSplit(currentLayout(), splitId)
      if (!split) return

      const step = event.shiftKey ? KEY_RESIZE_LARGE_STEP : KEY_RESIZE_STEP
      const rtl = isRTL(el)
      let nextRatio: number | null = null

      if (direction === "horizontal") {
        if (event.key === "ArrowLeft") {
          nextRatio = split.ratio + (rtl ? step : -step)
        } else if (event.key === "ArrowRight") {
          nextRatio = split.ratio + (rtl ? -step : step)
        }
      } else {
        if (event.key === "ArrowUp") {
          nextRatio = split.ratio - step
        } else if (event.key === "ArrowDown") {
          nextRatio = split.ratio + step
        }
      }

      if (event.key === "Home") {
        nextRatio = MIN_SPLIT_RATIO
      } else if (event.key === "End") {
        nextRatio = MAX_SPLIT_RATIO
      } else if (event.key === "Enter") {
        nextRatio = 0.5
      }

      if (nextRatio === null) return
      event.preventDefault()
      withSource("keyboard", () => {
        setSplitRatio(splitId, nextRatio, "step-key", event)
      })
    }

    const tabKeydown = (event: KeyboardEvent, el: HTMLElement) => {
      if (store.get().disabled) return
      const moved = roving.keydown(event, el)
      if (moved) {
        withSource("keyboard", () => {
          focusTab(moved.key, "tab-press", event)
        })
      }
    }

    const listItems = () => {
      const groups = collectGroups(currentLayout())
      return groups.flatMap((group) =>
        group.tabs.map((tabId) => ({
          value: tabId,
          label: `${TAB_BY_ID[tabId].title} (${group.id})`,
        }))
      )
    }

    context.onDestroy(() => {
      activeDragCleanup?.()
      activeResizeCleanup?.()
      rootEl = null
      ghostEl = null
    })

    return {
      roving,
      recovery,
      setLayout,
      dockTab,
      setSplitRatio,
      applyPreset,
      focusTab,
      undoLayout,
      redoLayout,
      listItems,
      startTabDrag,
      startGutterResize,
      gutterKeydown,
      tabKeydown,
      shouldSuppressTabClick: () => suppressTabClick,
      bindRoot: (el: HTMLElement) => {
        rootEl = el
        return () => {
          if (rootEl === el) rootEl = null
        }
      },
      bindGhost: (el: HTMLElement) => {
        ghostEl = el
        return () => {
          if (ghostEl === el) ghostEl = null
        }
      },
      bindPane: (id: string, el: HTMLElement) => paneRegistry.bind(id, el),
      bindSplit: (id: string, el: HTMLElement) => {
        const unbind = splitRegistry.bind(id, el)
        const writeRatio = () => {
          const split = findSplit(currentLayout(), id)
          if (split) {
            el.style.setProperty(
              "--split-ratio",
              `${(split.ratio * 100).toFixed(2)}%`
            )
          }
        }
        writeRatio()
        const unsubscribe = store.subscribe(writeRatio)
        return () => {
          unsubscribe()
          unbind()
        }
      },
    }
  },
  slots: (slot) => ({
    root: slot<{}, SplitWorkbenchRootState>({
      role: "group",
      state: (state) => ({
        layout: state.layout,
        drag: state.drag,
        resize: state.resize,
        canUndo: state.canUndo,
        canRedo: state.canRedo,
        activePaneId: state.activePaneId,
        disabled: state.disabled,
      }),
      attrs: (state) => ({
        "data-dragging": state.drag?.active ? "" : undefined,
        "data-resizing": state.resize ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      bind: (el, { api }) => api.bindRoot(el),
    }),
    split: slot<SplitSlotProps>({
      props: {
        value: "string",
        direction: "string",
        ratio: "number",
      },
      attrs: (state, { props }) => ({
        "data-split-id": props.value,
        "data-direction": props.direction,
        "data-resizing": state.resize?.splitId === props.value ? "" : undefined,
      }),
      bind: (el, { api, props }) => api.bindSplit(props.value, el),
    }),
    pane: slot<PaneSlotProps, SplitWorkbenchPaneState>({
      props: { value: "string" },
      state: (state, { props }) => {
        const isHovered =
          state.drag?.active === true &&
          state.drag.targetPaneId === props.value
        return {
          active: state.activePaneId === props.value,
          dropZone:
            isHovered && state.drag?.validDrop
              ? (state.drag.dropZone ?? null)
              : null,
          validDrop: isHovered && Boolean(state.drag?.validDrop),
          isDragSource:
            state.drag?.active === true &&
            state.drag.sourcePaneId === props.value,
        }
      },
      attrs: (state, { props }) => {
        const showZone =
          state.drag?.active &&
          state.drag.validDrop &&
          state.drag.targetPaneId === props.value
            ? state.drag.dropZone ?? undefined
            : undefined
        return {
          "data-pane-id": props.value,
          "data-active-pane":
            state.activePaneId === props.value ? "" : undefined,
          "data-drop-zone": showZone,
          "data-drag-source":
            state.drag?.active && state.drag.sourcePaneId === props.value
              ? ""
              : undefined,
        }
      },
      bind: (el, { api, props }) => api.bindPane(props.value, el),
    }),
    tablist: slot<TablistSlotProps>({
      role: "tablist",
      keys: { none: "Tab parts handle arrow keys via createRovingFocus." },
      props: {
        value: "string",
        paneId: "string",
      },
      attrs: (_state, { props }) => ({
        "aria-orientation": "horizontal",
        "data-pane-id": props.paneId,
      }),
    }),
    tab: slot<TabSlotProps, SplitWorkbenchTabState>({
      role: "tab",
      focus: "roving",
      props: {
        value: "string",
        paneId: "string",
        label: "string",
      },
      state: (state, { props }) => {
        const group = findGroup(state.layout, props.paneId)
        return {
          selected: group?.activeTab === props.value,
          dragging:
            state.drag?.active === true && state.drag.tabId === props.value,
        }
      },
      attrs: (state, part) => {
        const group = findGroup(state.layout, part.props.paneId)
        const selected = group?.activeTab === part.props.value
        const dragging =
          state.drag?.active === true && state.drag.tabId === part.props.value
        return {
          id: `${part.id}-tab-${idPart(part.props.value)}`,
          type: "button",
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-selected": String(selected),
          "aria-controls": `${part.id}-panel-${idPart(part.props.paneId)}`,
          "data-tab-id": part.props.value,
          "data-pane-id": part.props.paneId,
          "data-selected": selected ? "" : undefined,
          "data-dragging": dragging ? "" : undefined,
        }
      },
      press: ({ api, props }, event) => {
        if (api.shouldSuppressTabClick()) return
        api.focusTab(props.value, "tab-press", event)
      },
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.tabKeydown(event, el)
        },
        pointerdown: (event, { el, api, props }) => {
          if (el) {
            api.startTabDrag(event, el, props.value, props.paneId)
          }
        },
      },
      bind: (el, part) => {
        const unbindRoving = part.api.roving.bind(el, part)
        const unbindRecovery = part.api.recovery.bind(el, part)
        return () => {
          unbindRecovery()
          unbindRoving()
        }
      },
    }),
    panel: slot<PanelSlotProps>({
      role: "tabpanel",
      props: {
        value: "string",
        paneId: "string",
      },
      attrs: (state, { id, props }) => {
        const group = findGroup(state.layout, props.paneId)
        return {
          id: `${id}-panel-${idPart(props.paneId)}`,
          "aria-labelledby": group
            ? `${id}-tab-${idPart(group.activeTab)}`
            : undefined,
          "data-pane-id": props.paneId,
        }
      },
    }),
    gutter: slot<GutterSlotProps, SplitWorkbenchGutterState>({
      role: "separator",
      props: {
        value: "string",
        splitId: "string",
        direction: "string",
        ratio: "number",
      },
      state: (state, { props }) => ({
        direction: props.direction,
        ratio: props.ratio,
        resizing: state.resize?.splitId === props.splitId,
      }),
      attrs: (state, { props }) => {
        const pct = Math.round(props.ratio * 100)
        return {
          tabindex: state.disabled ? undefined : "0",
          "aria-orientation":
            props.direction === "horizontal" ? "vertical" : "horizontal",
          "aria-valuemin": String(Math.round(MIN_SPLIT_RATIO * 100)),
          "aria-valuemax": String(Math.round(MAX_SPLIT_RATIO * 100)),
          "aria-valuenow": String(pct),
          "aria-valuetext": `${pct}%`,
          "data-split-id": props.splitId,
          "data-direction": props.direction,
          "data-resizing":
            state.resize?.splitId === props.splitId ? "" : undefined,
        }
      },
      on: {
        pointerdown: (event, { el, api, props }) => {
          if (el) {
            api.startGutterResize(event, el, props.splitId, props.direction)
          }
        },
        keydown: (event, { el, api, props }) => {
          if (el) {
            api.gutterKeydown(event, el, props.splitId, props.direction)
          }
        },
        dblclick: (_event, { api, props }) => {
          withSource("mouse", () => {
            api.setSplitRatio(props.splitId, 0.5, "imperative")
          })
        },
      },
    }),
    dropzone: slot<DropzoneSlotProps>({
      props: {
        value: "string",
        paneId: "string",
      },
      attrs: (state, { props }) => {
        const zone =
          state.drag?.active &&
          state.drag.validDrop &&
          state.drag.targetPaneId === props.paneId
            ? state.drag.dropZone ?? undefined
            : undefined
        return {
          "aria-hidden": "true",
          "data-zone": zone,
          "data-active": zone ? "" : undefined,
        }
      },
    }),
    ghost: slot({
      attrs: (state) => ({
        "aria-hidden": "true",
        "data-visible": state.drag?.active ? "" : undefined,
        "data-valid": state.drag?.active && state.drag.validDrop ? "" : undefined,
        "data-zone":
          state.drag?.active && state.drag.validDrop
            ? (state.drag.dropZone ?? undefined)
            : undefined,
      }),
      bind: (el, { api }) => api.bindGhost(el),
    }),
  }),
  agent: {
    actions: [
      "dockTab",
      "setSplitRatio",
      "applyPreset",
      "focusTab",
      "undoLayout",
    ],
    items: (api) => api.listItems(),
  },
})
