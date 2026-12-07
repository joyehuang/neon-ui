import {
  animateIn,
  announce,
  createChange,
  createController,
  createFocusRecovery,
  createRovingFocus,
  definePrimitive,
  selects,
  sourceOf,
  type ChangeDetails,
  type ChangeSource,
} from "@ui-sdk/core"
import {
  buildContextManifest,
  DEMO_FLIGHT_IDS,
  DESK_ASSETS,
  resolveAssetId,
  type AssetId,
  type BundleManifest,
} from "./data"

export type SinkIslandReason =
  | "imperative"
  | "drag-drop"
  | "item-press"
  | "trigger-press"
  | "escape-key"
  | "clear-tray"
  | "bundle-tray"
  | "demo-step"

export type DemoPhase =
  | "idle"
  | "flying"
  | "expanded"
  | "bundled"
  | "settling"

export type SinkIslandController = {
  stageAsset: (
    asset: string,
    options?: { event?: Event; reason?: SinkIslandReason }
  ) => boolean
  ejectAsset: (
    asset: string,
    options?: { event?: Event; reason?: SinkIslandReason }
  ) => boolean
  clearTray: (options?: {
    event?: Event
    reason?: SinkIslandReason
  }) => boolean
  bundleTray: (options?: {
    event?: Event
    reason?: SinkIslandReason
    copy?: boolean
  }) => BundleManifest | null
  setExpanded: (
    expanded: boolean,
    options?: { event?: Event; reason?: SinkIslandReason }
  ) => boolean
  playDemo: () => boolean
  stopDemo: () => boolean
}

export function createSinkIslandController() {
  return createController<SinkIslandController>()
}

export type SinkIslandOptions = {
  stagedIds?: readonly AssetId[]
  defaultStagedIds?: readonly AssetId[]
  onStagedIdsChange?: (
    stagedIds: AssetId[],
    details: ChangeDetails<SinkIslandReason>
  ) => void
  expanded?: boolean
  defaultExpanded?: boolean
  onExpandedChange?: (
    expanded: boolean,
    details: ChangeDetails<SinkIslandReason>
  ) => void
  onBundle?: (
    manifest: BundleManifest,
    details: { source: ChangeSource; reason: SinkIslandReason }
  ) => void
  disabled?: boolean
  controller?: ReturnType<typeof createSinkIslandController>
}

export type SinkIslandState = {
  stagedIds: readonly AssetId[]
  expanded: boolean
  draggingId: AssetId | null
  dropHot: boolean
  demoRunning: boolean
  demoPhase: DemoPhase
  bundledRev: number
  lastManifest: BundleManifest | null
  focusedAsset: string | null
  disabled: boolean
}

type AssetSlotProps = {
  value: AssetId
}

type EjectSlotProps = {
  value: AssetId
}

const DRAG_THRESHOLD_PX = 4
const PROXIMITY_EXTRA_Y = 95
const PROXIMITY_PAD_X = 220
const FALLBACK_HOT_Y = 165
const FALLBACK_STAGE_WIDTH = 960
const FALLBACK_STAGE_HEIGHT = 560
const USER_GESTURE_SOURCES: ReadonlySet<string> = new Set([
  "mouse",
  "touch",
  "pen",
  "keyboard",
  "virtual",
])

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

function isPointInDropProximity(
  clientX: number,
  clientY: number,
  islandEl: HTMLElement | undefined,
  stageEl: HTMLElement | undefined
): { hot: boolean; proximity: number } {
  const islandRect = islandEl?.getBoundingClientRect()
  const stageRect = stageEl?.getBoundingClientRect()

  if (!islandRect || (islandRect.width === 0 && islandRect.height === 0)) {
    const hot = clientY <= FALLBACK_HOT_Y
    const proximity = clamp(1 - Math.max(0, clientY - 40) / 180, 0, 1)
    return { hot, proximity }
  }

  const overlapsIsland =
    clientX >= islandRect.left - 24 &&
    clientX <= islandRect.right + 24 &&
    clientY >= islandRect.top - 24 &&
    clientY <= islandRect.bottom + 24

  const minX =
    stageRect && stageRect.width > 0
      ? Math.min(islandRect.left - PROXIMITY_PAD_X, stageRect.left + 12)
      : islandRect.left - PROXIMITY_PAD_X
  const maxX =
    stageRect && stageRect.width > 0
      ? Math.max(islandRect.right + PROXIMITY_PAD_X, stageRect.right - 12)
      : islandRect.right + PROXIMITY_PAD_X

  const hotThresholdY = islandRect.bottom + PROXIMITY_EXTRA_Y
  const inProximityBand =
    clientY <= hotThresholdY &&
    clientY >= islandRect.top - 72 &&
    clientX >= minX &&
    clientX <= maxX

  const hot = overlapsIsland || inProximityBand
  const distY = Math.max(0, clientY - islandRect.bottom)
  const proximity = hot
    ? 1
    : clamp(1 - (distY - PROXIMITY_EXTRA_Y) / 180, 0, 0.92)

  return { hot, proximity }
}

export const sinkIsland = definePrimitive({
  name: "sink-island",
  options: {
    stagedIds: "list",
    defaultStagedIds: "list",
    onStagedIdsChange: "callback",
    expanded: "boolean",
    defaultExpanded: "boolean",
    onExpandedChange: "callback",
    onBundle: "callback",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["stagedIds", "expanded"],
  state: (options: SinkIslandOptions): SinkIslandState => ({
    stagedIds: [...(options.stagedIds ?? options.defaultStagedIds ?? [])],
    expanded: options.expanded ?? options.defaultExpanded ?? false,
    draggingId: null,
    dropHot: false,
    demoRunning: false,
    demoPhase: "idle",
    bundledRev: 0,
    lastManifest: null,
    focusedAsset: null,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.stagedIds !== undefined
      ? { stagedIds: [...options.stagedIds] }
      : {}),
    ...(options.expanded !== undefined ? { expanded: options.expanded } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    let demoRunId = 0
    const activeTimers = new Set<number>()
    let activeRaf: number | null = null

    const clearDemoHandles = () => {
      for (const timer of activeTimers) {
        window.clearTimeout(timer)
      }
      activeTimers.clear()
      if (activeRaf !== null) {
        window.cancelAnimationFrame(activeRaf)
        activeRaf = null
      }
    }

    const scheduleDemo = (ms: number, runId: number, fn: () => void) => {
      const id = window.setTimeout(() => {
        activeTimers.delete(id)
        if (demoRunId !== runId) return
        fn()
      }, ms)
      activeTimers.add(id)
    }

    const writeGhostVars = (x: number, y: number, scale = 1) => {
      const ghost = context.element("ghost")
      if (!ghost) return
      ghost.style.setProperty("--ghost-x", `${Math.round(x)}px`)
      ghost.style.setProperty("--ghost-y", `${Math.round(y)}px`)
      ghost.style.setProperty("--ghost-scale", scale.toFixed(3))
    }

    const clearGhostVars = () => {
      const ghost = context.element("ghost")
      if (ghost) {
        ghost.style.removeProperty("--ghost-x")
        ghost.style.removeProperty("--ghost-y")
        ghost.style.removeProperty("--ghost-scale")
      }
      const island = context.element("island")
      if (island) {
        island.style.removeProperty("--drop-proximity")
      }
    }

    const writeDropProximity = (proximity: number) => {
      const island = context.element("island")
      if (!island) return
      island.style.setProperty("--drop-proximity", proximity.toFixed(3))
    }

    const roving = createRovingFocus<SinkIslandState, AssetSlotProps>(context, {
      slot: "asset",
      key: "focusedAsset",
      orientation: () => "horizontal",
      loop: () => true,
      disabled: () => store.get().disabled || store.get().demoRunning,
    })

    const assetFocusRecovery = createFocusRecovery<AssetSlotProps>({
      fallback: () => {
        const remaining = DESK_ASSETS.find(
          (asset) => !store.get().stagedIds.includes(asset.id)
        )
        return (
          (remaining ? context.element("asset", remaining.id) : undefined) ??
          context.element("pill") ??
          context.element("root")
        )
      },
    })

    const ejectFocusRecovery = createFocusRecovery<EjectSlotProps>({
      fallback: () => {
        const nextStaged = store.get().stagedIds[0]
        return (
          (nextStaged ? context.element("eject", nextStaged) : undefined) ??
          context.element("pill") ??
          context.element("root")
        )
      },
    })

    const stageAsset = (
      candidate: string,
      options?: { event?: Event; reason?: SinkIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const id = resolveAssetId(candidate)
      if (state.stagedIds.includes(id)) return true
      const next = [...state.stagedIds, id]
      const accepted = change("stagedIds", next, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        store.set({ bundledRev: 0 })
        announce(`Staged ${id} in Dynamic Island. ${next.length} staged.`)
      }
      return accepted
    }

    const ejectAsset = (
      candidate: string,
      options?: { event?: Event; reason?: SinkIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const id = resolveAssetId(candidate)
      if (!state.stagedIds.includes(id)) return false
      const next = state.stagedIds.filter((item) => item !== id)
      const accepted = change("stagedIds", next, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        store.set({ bundledRev: 0 })
        announce(`Ejected ${id} back to desk. ${next.length} remaining.`)
      }
      return accepted
    }

    const setExpanded = (
      expanded: boolean,
      options?: { event?: Event; reason?: SinkIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const next = Boolean(expanded)
      if (state.expanded === next) return true
      const accepted = change("expanded", next, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        announce(
          next
            ? `Expanded staged shelf with ${state.stagedIds.length} assets.`
            : "Collapsed staged shelf."
        )
      }
      return accepted
    }

    const toggleExpanded = (options?: {
      event?: Event
      reason?: SinkIslandReason
    }): boolean => {
      return setExpanded(!store.get().expanded, {
        event: options?.event,
        reason: options?.reason ?? "trigger-press",
      })
    }

    const clearTray = (options?: {
      event?: Event
      reason?: SinkIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      let changed = true
      if (state.stagedIds.length > 0) {
        changed = change("stagedIds", [], {
          reason: options?.reason ?? "clear-tray",
          event: options?.event,
        })
      }
      if (changed) {
        store.set({ bundledRev: 0, lastManifest: null })
        if (store.get().expanded) {
          change("expanded", false, {
            reason: options?.reason ?? "clear-tray",
            event: options?.event,
          })
        }
        announce("Cleared staged shelf. All assets returned to desk.")
      }
      return changed
    }

    const bundleTray = (options?: {
      event?: Event
      reason?: SinkIslandReason
      copy?: boolean
    }): BundleManifest | null => {
      const state = store.get()
      if (state.disabled) return null
      if (state.stagedIds.length === 0) {
        announce("Stage at least one asset before bundling context.")
        return null
      }
      const manifest = buildContextManifest(state.stagedIds)
      const source = sourceOf()
      const reason = options?.reason ?? "bundle-tray"
      const shouldCopy =
        options?.copy === true &&
        reason !== "demo-step" &&
        USER_GESTURE_SOURCES.has(source)
      if (shouldCopy) {
        try {
          if (
            typeof navigator !== "undefined" &&
            navigator.clipboard &&
            typeof navigator.clipboard.writeText === "function"
          ) {
            void navigator.clipboard.writeText(manifest.text).catch(() => {})
          }
        } catch {
          // Clipboard permission can throw synchronously in restricted contexts.
        }
      }
      store.set({
        lastManifest: manifest,
        bundledRev: state.bundledRev + 1,
      })
      context.options().onBundle?.(manifest, {
        source,
        reason,
      })
      announce(
        `Bundled ${manifest.fileCount} assets (${manifest.totalKb}) and copied context manifest.`
      )
      return manifest
    }

    const stopDemo = (options?: { silent?: boolean }): boolean => {
      demoRunId += 1
      clearDemoHandles()
      clearGhostVars()
      const state = store.get()
      if (
        !state.demoRunning &&
        state.demoPhase === "idle" &&
        state.draggingId === null &&
        !state.dropHot
      ) {
        return false
      }
      store.set({
        demoRunning: false,
        demoPhase: "idle",
        draggingId: null,
        dropHot: false,
      })
      if (!options?.silent) {
        announce("Stopped interactive demo.")
      }
      return true
    }

    const resolveFlightPoints = (assetId: AssetId, index: number) => {
      const stageEl = context.element("stage")
      const islandEl = context.element("island")
      const assetEl = context.element("asset", assetId)
      const stageRect = stageEl?.getBoundingClientRect()
      const islandRect = islandEl?.getBoundingClientRect()
      const assetRect = assetEl?.getBoundingClientRect()

      const stageLeft = stageRect ? stageRect.left : 0
      const stageTop = stageRect ? stageRect.top : 0
      const stageWidth =
        stageRect && stageRect.width > 0 ? stageRect.width : FALLBACK_STAGE_WIDTH
      const stageHeight =
        stageRect && stageRect.height > 0
          ? stageRect.height
          : FALLBACK_STAGE_HEIGHT

      const startX =
        assetRect && assetRect.width > 0
          ? assetRect.left + assetRect.width / 2 - stageLeft
          : stageWidth * (0.14 + index * 0.34)
      const startY =
        assetRect && assetRect.height > 0
          ? assetRect.top + assetRect.height / 2 - stageTop
          : stageHeight * 0.66

      const targetX =
        islandRect && islandRect.width > 0
          ? islandRect.left + islandRect.width / 2 - stageLeft
          : stageWidth * 0.5
      const targetY =
        islandRect && islandRect.height > 0
          ? islandRect.top + islandRect.height / 2 - stageTop
          : 54

      return { startX, startY, targetX, targetY }
    }

    const playDemo = (): boolean => {
      const state = store.get()
      if (state.disabled) return false

      demoRunId += 1
      const runId = demoRunId
      clearDemoHandles()
      clearGhostVars()

      if (state.expanded) {
        change("expanded", false, { reason: "demo-step" })
      }
      if (state.stagedIds.length > 0) {
        change("stagedIds", [], { reason: "demo-step" })
      }
      store.set({
        demoRunning: true,
        demoPhase: "flying",
        draggingId: null,
        dropHot: false,
        bundledRev: 0,
        lastManifest: null,
      })
      announce("Playing Dynamic Island asset drop choreography.")

      const flyAssetAt = (index: number) => {
        if (demoRunId !== runId) return
        if (index >= DEMO_FLIGHT_IDS.length) {
          scheduleDemo(300, runId, () => {
            store.set({ demoPhase: "expanded" })
            setExpanded(true, { reason: "demo-step" })
            scheduleDemo(650, runId, () => {
              store.set({ demoPhase: "bundled" })
              bundleTray({ reason: "demo-step" })
              scheduleDemo(850, runId, () => {
                store.set({ demoPhase: "settling" })
                setExpanded(false, { reason: "demo-step" })
                scheduleDemo(260, runId, () => {
                  clearGhostVars()
                  store.set({
                    demoRunning: false,
                    demoPhase: "idle",
                    draggingId: null,
                    dropHot: false,
                  })
                  announce("Interactive demo complete.")
                })
              })
            })
          })
          return
        }

        const assetId = DEMO_FLIGHT_IDS[index]
        const { startX, startY, targetX, targetY } = resolveFlightPoints(
          assetId,
          index
        )
        const durationMs = 480
        let startTime: number | null = null

        store.set({
          draggingId: assetId,
          dropHot: false,
          demoPhase: "flying",
        })
        writeGhostVars(startX, startY, 1)
        writeDropProximity(0.18)

        const tick = (now: number) => {
          if (demoRunId !== runId) return
          if (startTime === null) startTime = now
          const raw = clamp((now - startTime) / durationMs, 0, 1)
          const eased = easeOutCubic(raw)
          const arcLift = Math.sin(raw * Math.PI) * 34
          const curX = startX + (targetX - startX) * eased
          const curY = startY + (targetY - startY) * eased - arcLift
          const scale = 1 - eased * 0.14
          const hot = raw >= 0.45

          writeGhostVars(curX, curY, scale)
          writeDropProximity(hot ? 1 : clamp(raw * 1.6, 0.2, 0.92))
          if (store.get().dropHot !== hot) {
            store.set({ dropHot: hot })
          }

          if (raw < 1) {
            activeRaf = window.requestAnimationFrame(tick)
          } else {
            activeRaf = null
            clearGhostVars()
            store.set({ draggingId: null, dropHot: false })
            stageAsset(assetId, { reason: "demo-step" })
            scheduleDemo(220, runId, () => flyAssetAt(index + 1))
          }
        }

        activeRaf = window.requestAnimationFrame(tick)
      }

      scheduleDemo(120, runId, () => flyAssetAt(0))
      return true
    }

    const startAssetDrag = (id: AssetId) => {
      if (store.get().demoRunning) return
      store.set({ draggingId: id, dropHot: false })
    }

    const updateAssetDrag = (hot: boolean, proximity: number) => {
      writeDropProximity(proximity)
      if (store.get().dropHot !== hot) {
        store.set({ dropHot: hot })
      }
    }

    const commitAssetDrag = (
      id: AssetId,
      hot: boolean,
      event: PointerEvent
    ) => {
      clearGhostVars()
      store.set({ draggingId: null, dropHot: false })
      if (hot) {
        stageAsset(id, { event, reason: "drag-drop" })
      } else {
        announce(`Returned ${id} to desk.`)
      }
    }

    const cancelAssetDrag = () => {
      clearGhostVars()
      if (store.get().draggingId !== null || store.get().dropHot) {
        store.set({ draggingId: null, dropHot: false })
      }
    }

    const toStageCoords = (clientX: number, clientY: number) => {
      const stageRect = context.element("stage")?.getBoundingClientRect()
      if (!stageRect || (stageRect.width === 0 && stageRect.height === 0)) {
        return { x: clientX, y: clientY }
      }
      return {
        x: clientX - stageRect.left,
        y: clientY - stageRect.top,
      }
    }

    const checkDropZone = (clientX: number, clientY: number) =>
      isPointInDropProximity(
        clientX,
        clientY,
        context.element("island"),
        context.element("stage")
      )

    const keydownAsset = (event: KeyboardEvent, el: HTMLElement) => {
      if (store.get().disabled || store.get().demoRunning) return
      roving.keydown(event, el)
    }

    return {
      stageAsset,
      ejectAsset,
      clearTray,
      bundleTray,
      setExpanded,
      toggleExpanded,
      playDemo,
      stopDemo,
      roving,
      assetFocusRecovery,
      ejectFocusRecovery,
      startAssetDrag,
      updateAssetDrag,
      commitAssetDrag,
      cancelAssetDrag,
      writeGhostVars,
      toStageCoords,
      checkDropZone,
      keydownAsset,
    }
  },
  slots: (slot) => ({
    root: slot<
      {},
      {
        stagedIds: readonly AssetId[]
        expanded: boolean
        demoRunning: boolean
        dropHot: boolean
        draggingId: AssetId | null
        bundled: boolean
        lastManifest: BundleManifest | null
      }
    >({
      role: "region",
      state: (state) => ({
        stagedIds: state.stagedIds,
        expanded: state.expanded,
        demoRunning: state.demoRunning,
        dropHot: state.dropHot,
        draggingId: state.draggingId,
        bundled: state.bundledRev > 0,
        lastManifest: state.lastManifest,
      }),
      attrs: (state) => ({
        "data-dragging": state.draggingId ? "" : undefined,
        "data-drop-hot": state.dropHot ? "" : undefined,
        "data-expanded": state.expanded ? "" : undefined,
        "data-demo-running": state.demoRunning ? "" : undefined,
        "data-demo-phase": state.demoPhase,
        "data-staged-count": String(state.stagedIds.length),
        "data-bundled": state.bundledRev > 0 ? "" : undefined,
      }),
      bind: (el, part) => {
        const doc = el.ownerDocument
        const onKeyDown = (event: KeyboardEvent) => {
          if (event.key !== "Escape") return
          const state = part.store.get()
          if (state.draggingId) return
          if (!state.expanded) return
          event.preventDefault()
          part.api.setExpanded(false, { event, reason: "escape-key" })
          const pill = el.querySelector<HTMLElement>(
            '[data-slot="sink-island-pill"]'
          )
          pill?.focus()
        }
        doc.addEventListener("keydown", onKeyDown)
        return () => {
          doc.removeEventListener("keydown", onKeyDown)
          part.api.stopDemo({ silent: true })
        }
      },
    }),
    stage: slot({
      attrs: (state) => ({
        "data-dragging": state.draggingId ? "" : undefined,
        "data-drop-hot": state.dropHot ? "" : undefined,
        "data-demo-running": state.demoRunning ? "" : undefined,
      }),
    }),
    island: slot<
      {},
      {
        mode: "idle" | "aware" | "drop-hot" | "compact" | "expanded"
        dropHot: boolean
        dragging: boolean
        draggingId: AssetId | null
        bundled: boolean
      }
    >({
      state: (state) => {
        const mode = state.dropHot
          ? "drop-hot"
          : state.expanded
            ? "expanded"
            : state.draggingId
              ? "aware"
              : state.stagedIds.length > 0
                ? "compact"
                : "idle"
        return {
          mode,
          dropHot: state.dropHot,
          dragging: state.draggingId !== null,
          draggingId: state.draggingId,
          bundled: state.bundledRev > 0,
        }
      },
      attrs: (state) => {
        const mode = state.dropHot
          ? "drop-hot"
          : state.expanded
            ? "expanded"
            : state.draggingId
              ? "aware"
              : state.stagedIds.length > 0
                ? "compact"
                : "idle"
        return {
          "data-mode": mode,
          "data-dragging": state.draggingId ? "" : undefined,
          "data-drop-hot": state.dropHot ? "" : undefined,
          "data-expanded": state.expanded ? "" : undefined,
          "data-staged-count": String(state.stagedIds.length),
          "data-bundled": state.bundledRev > 0 ? "" : undefined,
        }
      },
    }),
    pill: slot({
      role: "button",
      focus: "native",
      attrs: (state, part) => ({
        type: "button",
        "aria-expanded": String(state.expanded),
        "aria-controls": `${part.id}-tray`,
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-expanded": state.expanded ? "" : undefined,
        "data-drop-hot": state.dropHot ? "" : undefined,
        "data-staged-count": String(state.stagedIds.length),
      }),
      press: ({ api }, event) => {
        api.toggleExpanded({ event, reason: "trigger-press" })
      },
    }),
    tray: slot({
      role: "region",
      present: (state) => state.expanded && !state.dropHot,
      attrs: (state, part) => ({
        id: `${part.id}-tray`,
        "data-open": state.expanded ? "" : undefined,
        "data-staged-count": String(state.stagedIds.length),
        "data-bundled": state.bundledRev > 0 ? "" : undefined,
      }),
      bind: (el) => animateIn(el),
    }),
    eject: slot<EjectSlotProps, { staged: boolean }>({
      role: "button",
      focus: "native",
      props: {
        value: "string",
      },
      state: (state, part) => ({
        staged: state.stagedIds.includes(part.key as AssetId),
      }),
      attrs: (state, part) => ({
        type: "button",
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-asset": part.key,
      }),
      press: ({ api, key }, event) => {
        api.ejectAsset(key, { event, reason: "item-press" })
      },
      bind: (el, part) => part.api.ejectFocusRecovery.bind(el, part),
    }),
    desk: slot({
      role: "group",
      attrs: (state) => ({
        "data-remaining": String(DESK_ASSETS.length - state.stagedIds.length),
        "data-dragging": state.draggingId ? "" : undefined,
      }),
    }),
    asset: slot<
      AssetSlotProps,
      { dragging: boolean; staged: boolean; disabled: boolean }
    >({
      role: "button",
      focus: "roving",
      props: {
        value: "string",
      },
      selects: selects({
        draggingId: ({ key }) => [key as AssetId, null],
        focusedAsset: ({ key }) => [key, null],
      }),
      state: (state, part) => ({
        dragging: state.draggingId === part.key,
        staged: state.stagedIds.includes(part.key as AssetId),
        disabled: state.disabled || state.demoRunning,
      }),
      attrs: (state, part) => {
        const assetId = part.key as AssetId
        const isDragging = state.draggingId === assetId
        const isStaged = state.stagedIds.includes(assetId)
        const isDisabled = state.disabled || state.demoRunning
        return {
          type: "button",
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-disabled": isDisabled ? "true" : undefined,
          "data-asset": part.key,
          "data-dragging": isDragging ? "" : undefined,
          "data-staged": isStaged ? "" : undefined,
        }
      },
      press: ({ api, el, key, store }, event) => {
        if (el?.dataset.suppressClick === "1") {
          delete el.dataset.suppressClick
          return
        }
        if (store.get().demoRunning) return
        api.stageAsset(key, { event, reason: "item-press" })
      },
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.keydownAsset(event, el)
        },
      },
      bind: (el, part) => {
        const rovingCleanup = part.api.roving.bind(el, part)
        const recoverCleanup = part.api.assetFocusRecovery.bind(el, part)
        const doc = el.ownerDocument
        let activePointerId: number | null = null
        let startX = 0
        let startY = 0
        let dragStarted = false
        let clearSuppressTimer: number | null = null

        const releaseCapture = (pid: number | null) => {
          if (pid === null) return
          try {
            if (el.hasPointerCapture?.(pid)) {
              el.releasePointerCapture(pid)
            }
          } catch {
            // Pointer capture can throw in jsdom or detached targets.
          }
        }

        const detachListeners = () => {
          doc.removeEventListener("pointermove", onPointerMove, true)
          doc.removeEventListener("pointerup", onPointerUp, true)
          doc.removeEventListener("pointercancel", onPointerCancel, true)
          doc.removeEventListener("keydown", onEscapeKey, true)
          el.removeEventListener("lostpointercapture", onLostCapture)
        }

        const suppressNextClick = () => {
          el.dataset.suppressClick = "1"
          if (clearSuppressTimer !== null) {
            window.clearTimeout(clearSuppressTimer)
          }
          clearSuppressTimer = window.setTimeout(() => {
            delete el.dataset.suppressClick
            clearSuppressTimer = null
          }, 80)
        }

        const abortDrag = () => {
          const pid = activePointerId
          const wasDragging = dragStarted
          activePointerId = null
          dragStarted = false
          detachListeners()
          releaseCapture(pid)
          if (wasDragging) {
            suppressNextClick()
            part.api.cancelAssetDrag()
          }
        }

        const onPointerMove = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const dx = event.clientX - startX
          const dy = event.clientY - startY

          if (!dragStarted) {
            if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
            dragStarted = true
            try {
              el.setPointerCapture?.(event.pointerId)
            } catch {
              // Capture is best-effort for synthetic pointer events.
            }
            part.api.startAssetDrag(part.key as AssetId)
          }

          const coords = part.api.toStageCoords(event.clientX, event.clientY)
          part.api.writeGhostVars(coords.x, coords.y, 1)
          const zone = part.api.checkDropZone(event.clientX, event.clientY)
          part.api.updateAssetDrag(zone.hot, zone.proximity)
        }

        const onPointerUp = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const pid = activePointerId
          const wasDragging = dragStarted
          activePointerId = null
          dragStarted = false
          detachListeners()
          releaseCapture(pid)

          if (wasDragging) {
            suppressNextClick()
            const zone = part.api.checkDropZone(event.clientX, event.clientY)
            part.api.commitAssetDrag(part.key as AssetId, zone.hot, event)
          }
        }

        const onPointerCancel = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          abortDrag()
        }

        const onLostCapture = () => {
          if (activePointerId !== null && dragStarted) {
            abortDrag()
          }
        }

        const onEscapeKey = (event: KeyboardEvent) => {
          if (event.key !== "Escape" || !dragStarted) return
          event.preventDefault()
          event.stopPropagation()
          abortDrag()
          el.focus()
        }

        const onPointerDown = (event: PointerEvent) => {
          const state = part.store.get()
          if (state.disabled || state.demoRunning) return
          if (event.button !== 0) return
          if (state.stagedIds.includes(part.key as AssetId)) return
          if (activePointerId !== null) abortDrag()

          delete el.dataset.suppressClick
          activePointerId = event.pointerId
          startX = event.clientX
          startY = event.clientY
          dragStarted = false
          doc.addEventListener("pointermove", onPointerMove, true)
          doc.addEventListener("pointerup", onPointerUp, true)
          doc.addEventListener("pointercancel", onPointerCancel, true)
          doc.addEventListener("keydown", onEscapeKey, true)
          el.addEventListener("lostpointercapture", onLostCapture)
        }

        el.addEventListener("pointerdown", onPointerDown)
        return () => {
          el.removeEventListener("pointerdown", onPointerDown)
          if (clearSuppressTimer !== null) {
            window.clearTimeout(clearSuppressTimer)
          }
          abortDrag()
          recoverCleanup()
          rovingCleanup()
        }
      },
    }),
    ghost: slot<
      {},
      { draggingId: AssetId | null; dropHot: boolean; demoFlight: boolean }
    >({
      state: (state) => ({
        draggingId: state.draggingId,
        dropHot: state.dropHot,
        demoFlight: state.demoRunning && state.draggingId !== null,
      }),
      attrs: (state) => ({
        "aria-hidden": "true",
        "data-active": state.draggingId ? "" : undefined,
        "data-drop-hot": state.dropHot ? "" : undefined,
        "data-asset": state.draggingId ?? undefined,
        "data-demo-flight":
          state.demoRunning && state.draggingId ? "" : undefined,
      }),
    }),
  }),
  agent: {
    actions: [
      "stageAsset",
      "ejectAsset",
      "clearTray",
      "bundleTray",
      "setExpanded",
      "playDemo",
      "stopDemo",
    ],
    items: () =>
      DESK_ASSETS.map((asset) => ({
        value: asset.id,
        label: asset.filename,
      })),
    reveals: true,
  },
})
