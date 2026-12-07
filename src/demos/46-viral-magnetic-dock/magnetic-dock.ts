import {
  announce,
  createChange,
  createController,
  createFocusRecovery,
  createReorder,
  createRovingFocus,
  definePrimitive,
  isRTL,
  keepFocus,
  selects,
  type ChangeDetails,
  type ChangeSource,
  type ReorderDraft,
  type ReorderReason,
} from "@ui-sdk/core"
import {
  DEFAULT_ACTIVE_APP,
  DEFAULT_DOCK_ORDER,
  DEFAULT_MAGNIFICATION,
  DEFAULT_MAGNIFICATION_RADIUS,
  DEFAULT_RUNNING_APPS,
  DOCK_APPS,
} from "./data"

export type MagneticDockLaunchReason =
  | "item-press"
  | "app-launch"
  | "app-quit"
  | "demo-step"
  | "reset"
  | "imperative"

export type MagneticDockOrderReason =
  | ReorderReason
  | "demo-step"
  | "reset"

export type MagneticDockItemData = {
  readonly value: string
  readonly label: string
  readonly disabled?: boolean
}

export type MagneticDockController = {
  launchApp: (
    appId: string,
    options?: { event?: Event; reason?: MagneticDockLaunchReason }
  ) => boolean
  quitApp: (
    appId: string,
    options?: { event?: Event; reason?: MagneticDockLaunchReason }
  ) => boolean
  toggleApp: (
    appId: string,
    options?: { event?: Event; reason?: MagneticDockLaunchReason }
  ) => boolean
  moveApp: (
    appId: string,
    toIndex: number,
    options?: { event?: Event; reason?: MagneticDockOrderReason }
  ) => boolean
  setOrder: (
    nextOrder: readonly string[],
    options?: { event?: Event; reason?: MagneticDockOrderReason }
  ) => boolean
  resetDock: (options?: {
    event?: Event
    reason?: MagneticDockLaunchReason & MagneticDockOrderReason
  }) => boolean
  applyProximityAtFraction: (fraction: number) => {
    clientX: number
    relX: number
    peakApp: string | null
    peakScale: number
  } | null
  getItemCenterFraction: (appId: string) => number
  resetProximity: () => void
  focusApp: (appId: string) => void
  getState: () => MagneticDockPublicState
}

export function createMagneticDockController() {
  return createController<MagneticDockController>()
}

export type MagneticDockOptions = {
  order?: readonly string[]
  defaultOrder?: readonly string[]
  onOrderChange?: (
    order: string[],
    details: ChangeDetails<MagneticDockOrderReason>
  ) => void
  activeApp?: string | null
  defaultActiveApp?: string | null
  onActiveAppChange?: (
    activeApp: string | null,
    details: ChangeDetails<MagneticDockLaunchReason>
  ) => void
  runningApps?: readonly string[]
  defaultRunningApps?: readonly string[]
  onRunningAppsChange?: (
    runningApps: string[],
    details: ChangeDetails<MagneticDockLaunchReason>
  ) => void
  items?: readonly MagneticDockItemData[]
  maxScale?: number
  magnificationRadius?: number
  loop?: boolean
  disabled?: boolean
  controller?: MagneticDockController
}

export type MagneticDockPublicState = {
  order: string[]
  activeApp: string | null
  runningApps: string[]
  focused: string | null
  hoveredApp: string | null
  bouncingApp: string | null
  draggingKey: string | null
  reorderingKey: string | null
  lastEvent: string
  lastSource: string
}

type MagneticDockState = {
  order: string[]
  activeApp: string | null
  runningApps: string[]
  moving: ReorderDraft | null
  focused: string | null
  hoveredApp: string | null
  bouncingApp: string | null
  bouncePhase: "a" | "b"
  items: readonly MagneticDockItemData[]
  maxScale: number
  magnificationRadius: number
  loop: boolean
  disabled: boolean
  lastEvent: string
  lastSource: string
}

type DockItemProps = {
  value: string
  disabled?: boolean
}

type DockValueProps = {
  value: string
}

const DEFAULT_ITEMS: readonly MagneticDockItemData[] = DOCK_APPS.map((app) => ({
  value: app.id,
  label: app.label,
}))

const BOUNCE_DURATION_MS = 920
const BASE_LIFT_AT_DEFAULT_SCALE = 16
const DEFAULT_SCALE_DELTA = 0.72

function sameStringArray(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false
  }
  return true
}

function moveInOrder(
  order: readonly string[],
  key: string,
  toIndex: number
): string[] {
  const without = order.filter((entry) => entry !== key)
  const clamped = Math.max(0, Math.min(without.length, toIndex))
  without.splice(clamped, 0, key)
  return without
}

function normalizeOrder(
  candidate: readonly string[] | undefined,
  fallback: readonly string[]
): string[] {
  if (!candidate || candidate.length === 0) return [...fallback]
  const seen = new Set<string>()
  const next: string[] = []
  for (const id of candidate) {
    if (!seen.has(id)) {
      seen.add(id)
      next.push(id)
    }
  }
  for (const id of fallback) {
    if (!seen.has(id)) {
      seen.add(id)
      next.push(id)
    }
  }
  return next
}

export const magneticDock = definePrimitive({
  name: "magnetic-dock",
  options: {
    order: "list",
    defaultOrder: "list",
    onOrderChange: "callback",
    activeApp: "string",
    defaultActiveApp: "string",
    onActiveAppChange: "callback",
    runningApps: "list",
    defaultRunningApps: "list",
    onRunningAppsChange: "callback",
    items: "list",
    maxScale: "number",
    magnificationRadius: "number",
    loop: "boolean",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["order", "activeApp", "runningApps"],
  state: (options: MagneticDockOptions): MagneticDockState => {
    const items = options.items ?? DEFAULT_ITEMS
    const fallbackOrder =
      items.length > 0 ? items.map((item) => item.value) : [...DEFAULT_DOCK_ORDER]
    const order = normalizeOrder(
      options.order ?? options.defaultOrder,
      fallbackOrder
    )
    const defaultRunning = options.runningApps ?? options.defaultRunningApps
    const runningApps = defaultRunning
      ? defaultRunning.filter((id) => order.includes(id))
      : DEFAULT_RUNNING_APPS.filter((id) => order.includes(id))
    const initialActive =
      options.activeApp !== undefined
        ? options.activeApp
        : options.defaultActiveApp !== undefined
          ? options.defaultActiveApp
          : order.includes(DEFAULT_ACTIVE_APP)
            ? DEFAULT_ACTIVE_APP
            : runningApps[0] ?? order[0] ?? null

    return {
      order,
      activeApp: initialActive,
      runningApps: [...runningApps],
      moving: null,
      focused: null,
      hoveredApp: null,
      bouncingApp: null,
      bouncePhase: "a",
      items,
      maxScale: options.maxScale ?? DEFAULT_MAGNIFICATION,
      magnificationRadius:
        options.magnificationRadius ?? DEFAULT_MAGNIFICATION_RADIUS,
      loop: options.loop ?? false,
      disabled: options.disabled ?? false,
      lastEvent: "Ready",
      lastSource: "ready",
    }
  },
  sync: (options) => ({
    ...(options.order !== undefined ? { order: [...options.order] } : {}),
    ...(options.activeApp !== undefined ? { activeApp: options.activeApp } : {}),
    ...(options.runningApps !== undefined
      ? { runningApps: [...options.runningApps] }
      : {}),
    ...(options.items !== undefined ? { items: options.items } : {}),
    ...(options.maxScale !== undefined ? { maxScale: options.maxScale } : {}),
    ...(options.magnificationRadius !== undefined
      ? { magnificationRadius: options.magnificationRadius }
      : {}),
    ...(options.loop !== undefined ? { loop: options.loop } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    let bounceTimer: ReturnType<typeof setTimeout> | null = null
    let suppressClickTimer: ReturnType<typeof setTimeout> | null = null
    let suppressNextClick = false
    let restingCenters: Map<string, number> | null = null
    let restingRootWidth = 0
    let wasPointerDragging = false

    const clearBounceTimer = () => {
      if (bounceTimer !== null) {
        clearTimeout(bounceTimer)
        bounceTimer = null
      }
    }

    const scheduleSuppressReset = () => {
      if (suppressClickTimer !== null) clearTimeout(suppressClickTimer)
      suppressClickTimer = setTimeout(() => {
        suppressNextClick = false
        suppressClickTimer = null
      }, 0)
    }

    const invalidateGeometry = () => {
      restingCenters = null
      restingRootWidth = 0
    }

    const allItems = (): { value: string; label: string }[] => {
      const state = store.get()
      const currentOrder = reorder.order(state)
      const byValue = new Map(state.items.map((item) => [item.value, item.label]))
      return currentOrder.map((id) => ({
        value: id,
        label: byValue.get(id) ?? context.element("item", id)?.textContent?.trim() ?? id,
      }))
    }

    const labelFor = (appId: string): string => {
      const found = store.get().items.find((item) => item.value === appId)
      return found?.label ?? appId
    }

    const resolveAppId = (candidate: string): string => {
      const list = allItems()
      if (list.length === 0) return candidate
      const exact = list.find((item) => item.value === candidate)
      if (exact) return exact.value
      const normalized = candidate.trim().toLowerCase()
      const byValueCI = list.find(
        (item) => item.value.trim().toLowerCase() === normalized
      )
      if (byValueCI) return byValueCI.value
      const byLabel = list.find(
        (item) => item.label.trim().toLowerCase() === normalized
      )
      if (byLabel) return byLabel.value
      throw new Error(
        `Unknown app "${candidate}". Available: ${list.map((item) => item.label).join(", ")}.`
      )
    }

    const isItemDisabled = (appId: string): boolean => {
      if (store.get().disabled) return true
      const fromData = store.get().items.find((item) => item.value === appId)
      if (fromData?.disabled) return true
      const props = context.props<DockItemProps>("item", appId)
      return Boolean(props?.disabled)
    }

    const triggerBounce = (appId: string) => {
      clearBounceTimer()
      const nextPhase = store.get().bouncePhase === "a" ? "b" : "a"
      store.set({
        bouncingApp: appId,
        bouncePhase: nextPhase,
      })
      bounceTimer = setTimeout(() => {
        bounceTimer = null
        if (store.get().bouncingApp === appId) {
          store.set({ bouncingApp: null })
        }
      }, BOUNCE_DURATION_MS)
    }

    const recordTelemetry = (summary: string, source?: ChangeSource | string) => {
      store.set({
        lastEvent: summary,
        ...(source ? { lastSource: source } : {}),
      })
    }

    const commitOrder = (
      nextOrder: string[],
      details: { reason: MagneticDockOrderReason; event?: Event }
    ): boolean => {
      const ok = change("order", nextOrder, {
        reason: details.reason,
        event: details.event,
      })
      if (!ok) return false
      invalidateGeometry()
      const movingKey = store.get().moving?.key
      if (movingKey) {
        const idx = nextOrder.indexOf(movingKey)
        if (idx >= 0) {
          recordTelemetry(`Moved ${labelFor(movingKey)} → #${idx + 1}`)
        }
      }
      return true
    }

    const reorder = createReorder<MagneticDockState, DockItemProps>(context, {
      slot: "item",
      key: "order",
      draft: "moving",
      orientation: () => "horizontal",
      disabled: (item) => store.get().disabled || Boolean(item.props.disabled),
      label: (key) => labelFor(key),
      set: (nextOrder, details) => {
        if (details.reason === "drag") {
          suppressNextClick = true
          scheduleSuppressReset()
        }
        const ok = commitOrder(nextOrder, details)
        if (ok && details.reason === "move-key") {
          const movedKey = store.get().moving?.key ?? store.get().focused
          if (movedKey) {
            keepFocus(() => context.element("item", movedKey))
          }
        }
        return ok
      },
    })

    const roving = createRovingFocus<MagneticDockState, DockItemProps>(context, {
      slot: "item",
      key: "focused",
      orientation: () => "horizontal",
      loop: () => store.get().loop,
      disabled: (item) => store.get().disabled || Boolean(item.props.disabled),
      preferred: (item) => item.key === store.get().activeApp,
      claims: (state, item) =>
        state.activeApp === null || item.key === state.activeApp,
    })

    const recovery = createFocusRecovery<DockItemProps>({
      fallback: (lost) => {
        const order = reorder.order(store.get())
        const at = order.indexOf(lost.key)
        const nextKey = order[at] ?? order[at - 1] ?? order[0]
        return nextKey ? context.element("item", nextKey) : undefined
      },
    })

    const resetProximity = (rootEl?: HTMLElement) => {
      const targetRoot = rootEl ?? context.element("root")
      invalidateGeometry()
      targetRoot?.removeAttribute("data-magnifying")
      for (const item of roving.items()) {
        item.el.style.setProperty("--dock-scale", "1")
        item.el.style.setProperty("--dock-lift", "0px")
        item.el.style.setProperty("--dock-proximity", "0")
      }
      if (store.get().hoveredApp !== null) {
        store.set({ hoveredApp: null })
      }
    }

    const unsubscribeMoving = store.subscribe(() => {
      const next = store.get()
      const pointerNow = Boolean(next.moving?.pointer)
      if (next.moving !== null) {
        if (context.element("root")?.hasAttribute("data-magnifying")) {
          resetProximity()
        } else {
          invalidateGeometry()
        }
      } else if (wasPointerDragging && !pointerNow) {
        suppressNextClick = true
        scheduleSuppressReset()
        invalidateGeometry()
      }
      wasPointerDragging = pointerNow
    })

    context.onDestroy(() => {
      unsubscribeMoving()
      clearBounceTimer()
      if (suppressClickTimer !== null) {
        clearTimeout(suppressClickTimer)
        suppressClickTimer = null
      }
    })

    const applyProximity = (
      rootEl: HTMLElement,
      clientX: number
    ): { peakApp: string | null; peakScale: number } => {
      const state = store.get()
      if (state.disabled || state.moving !== null) {
        return { peakApp: null, peakScale: 1 }
      }
      const { maxScale, magnificationRadius } = state
      const rootRect = rootEl.getBoundingClientRect()
      const boundItems = roving.items()

      // Capture resting offsets once on entry so layout width changes never cause feedback jitter.
      if (restingCenters === null && rootRect.width > 0) {
        const map = new Map<string, number>()
        const rootMid = rootRect.left + rootRect.width / 2
        let validCount = 0
        for (const item of boundItems) {
          const rect = item.el.getBoundingClientRect()
          if (rect.width > 0) {
            map.set(item.key, rect.left + rect.width / 2 - rootMid)
            validCount += 1
          }
        }
        if (validCount === boundItems.length && validCount > 0) {
          restingCenters = map
          restingRootWidth = rootRect.width
        }
      }

      rootEl.setAttribute("data-magnifying", "")
      if (rootRect.width > 0) {
        const rawPct = ((clientX - rootRect.left) / rootRect.width) * 100
        const clamped = Math.max(0, Math.min(100, rawPct))
        rootEl.style.setProperty("--dock-pointer-x", `${clamped.toFixed(1)}%`)
      }

      const rootMid = rootRect.left + rootRect.width / 2
      const mappedX =
        restingCenters !== null && restingRootWidth > 0 && rootRect.width > 0
          ? rootMid +
            ((clientX - rootRect.left) / rootRect.width - 0.5) * restingRootWidth
          : clientX

      const liftPeak =
        maxScale > 1
          ? ((maxScale - 1) / DEFAULT_SCALE_DELTA) * BASE_LIFT_AT_DEFAULT_SCALE
          : 0

      let closestKey: string | null = null
      let closestDist = Infinity
      let peakScale = 1

      for (const item of boundItems) {
        const cachedOffset = restingCenters?.get(item.key)
        const rect = item.el.getBoundingClientRect()
        const center =
          cachedOffset !== undefined
            ? rootMid + cachedOffset
            : rect.left + rect.width / 2
        const dist = Math.abs(mappedX - center)

        if (dist < closestDist) {
          closestDist = dist
          closestKey = item.key
        }

        if (dist < magnificationRadius && magnificationRadius > 0) {
          const norm = dist / magnificationRadius
          const gauss = Math.exp(-3.4 * norm * norm)
          const cosineTap = (Math.cos(norm * Math.PI) + 1) / 2
          const proximity = gauss * (0.35 + 0.65 * cosineTap)
          const scale = 1 + (maxScale - 1) * proximity
          const lift = -(proximity * liftPeak)
          if (scale > peakScale) peakScale = scale
          item.el.style.setProperty("--dock-scale", scale.toFixed(3))
          item.el.style.setProperty("--dock-lift", `${lift.toFixed(2)}px`)
          item.el.style.setProperty("--dock-proximity", proximity.toFixed(3))
        } else {
          item.el.style.setProperty("--dock-scale", "1")
          item.el.style.setProperty("--dock-lift", "0px")
          item.el.style.setProperty("--dock-proximity", "0")
        }
      }

      const hovered =
        closestDist <= Math.max(58, magnificationRadius * 0.42)
          ? closestKey
          : null
      if (store.get().hoveredApp !== hovered) {
        store.set({ hoveredApp: hovered })
      }
      return { peakApp: hovered, peakScale }
    }

    const applyProximityAtFraction = (fraction: number) => {
      const rootEl = context.element("root")
      if (!rootEl) return null
      const clamped = Math.max(0, Math.min(1, fraction))
      const rect = rootEl.getBoundingClientRect()
      const width = rect.width > 0 ? rect.width : 580
      const left = rect.width > 0 ? rect.left : 0
      const clientX = left + width * clamped
      const result = applyProximity(rootEl, clientX)
      return {
        clientX,
        relX: clamped,
        peakApp: result.peakApp,
        peakScale: result.peakScale,
      }
    }

    const getItemCenterFraction = (appId: string): number => {
      const resolved = resolveAppId(appId)
      const order = reorder.order(store.get())
      const idx = order.indexOf(resolved)
      const fallback =
        order.length > 0 ? (Math.max(0, idx) + 0.5) / order.length : 0.5
      const rootEl = context.element("root")
      const itemEl = context.element("item", resolved)
      if (!rootEl || !itemEl) return fallback
      const rootRect = rootEl.getBoundingClientRect()
      const itemRect = itemEl.getBoundingClientRect()
      if (rootRect.width <= 0 || itemRect.width <= 0) return fallback
      return Math.max(
        0.04,
        Math.min(0.96, (itemRect.left + itemRect.width / 2 - rootRect.left) / rootRect.width)
      )
    }

    const launchApp = (
      appId: string,
      options?: { event?: Event; reason?: MagneticDockLaunchReason }
    ): boolean => {
      const resolved = resolveAppId(appId)
      if (isItemDisabled(resolved)) return false
      const reason = options?.reason ?? "app-launch"
      const state = store.get()
      const alreadyRunning = state.runningApps.includes(resolved)
      const nextRunning = alreadyRunning
        ? state.runningApps
        : [...state.runningApps, resolved]

      if (!alreadyRunning) {
        const runningOk = change("runningApps", nextRunning, {
          reason,
          event: options?.event,
        })
        if (!runningOk) return false
      }

      const activeOk = change("activeApp", resolved, {
        reason,
        event: options?.event,
      })
      if (!activeOk) return false

      roving.remember(resolved)
      triggerBounce(resolved)
      recordTelemetry(
        alreadyRunning
          ? `Focused ${labelFor(resolved)}`
          : `Launched ${labelFor(resolved)}`
      )
      announce(
        alreadyRunning
          ? `${labelFor(resolved)} focused.`
          : `${labelFor(resolved)} launched.`
      )
      return true
    }

    const quitApp = (
      appId: string,
      options?: { event?: Event; reason?: MagneticDockLaunchReason }
    ): boolean => {
      const resolved = resolveAppId(appId)
      if (isItemDisabled(resolved)) return false
      const state = store.get()
      if (!state.runningApps.includes(resolved)) return false
      const reason = options?.reason ?? "app-quit"
      const nextRunning = state.runningApps.filter((id) => id !== resolved)
      const runningOk = change("runningApps", nextRunning, {
        reason,
        event: options?.event,
      })
      if (!runningOk) return false

      if (state.activeApp === resolved) {
        const fallbackActive = nextRunning[nextRunning.length - 1] ?? null
        change("activeApp", fallbackActive, {
          reason,
          event: options?.event,
        })
      }

      if (store.get().bouncingApp === resolved) {
        clearBounceTimer()
        store.set({ bouncingApp: null })
      }
      recordTelemetry(`Quit ${labelFor(resolved)}`)
      announce(`${labelFor(resolved)} quit.`)
      return true
    }

    const toggleApp = (
      appId: string,
      options?: { event?: Event; reason?: MagneticDockLaunchReason }
    ): boolean => {
      const resolved = resolveAppId(appId)
      if (isItemDisabled(resolved)) return false
      const state = store.get()
      const isRunning = state.runningApps.includes(resolved)
      if (isRunning && state.activeApp === resolved) {
        return quitApp(resolved, {
          event: options?.event,
          reason: options?.reason ?? "item-press",
        })
      }
      return launchApp(resolved, {
        event: options?.event,
        reason: options?.reason ?? "item-press",
      })
    }

    const moveApp = (
      appId: string,
      toIndex: number,
      options?: { event?: Event; reason?: MagneticDockOrderReason }
    ): boolean => {
      const resolved = resolveAppId(appId)
      if (isItemDisabled(resolved)) return false
      const current = reorder.order(store.get())
      if (
        typeof toIndex !== "number" ||
        !Number.isInteger(toIndex) ||
        toIndex < 0 ||
        toIndex >= current.length
      ) {
        throw new Error(
          `Target index ${String(toIndex)} must be an integer between 0 and ${current.length - 1}.`
        )
      }
      const next = moveInOrder(current, resolved, toIndex)
      if (sameStringArray(current, next)) {
        roving.remember(resolved)
        recordTelemetry(`${labelFor(resolved)} already at #${toIndex + 1}`)
        return true
      }
      const ok = commitOrder(next, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (!ok) return false
      roving.remember(resolved)
      recordTelemetry(`Moved ${labelFor(resolved)} → #${toIndex + 1}`)
      announce(
        `Moved ${labelFor(resolved)} to position ${toIndex + 1} of ${next.length}.`
      )
      return true
    }

    const setOrder = (
      nextOrder: readonly string[],
      options?: { event?: Event; reason?: MagneticDockOrderReason }
    ): boolean => {
      if (store.get().disabled) return false
      const resolvedList = nextOrder.map((entry) => resolveAppId(entry))
      const normalized = normalizeOrder(resolvedList, store.get().order)
      if (sameStringArray(store.get().order, normalized)) return false
      const ok = commitOrder(normalized, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (ok) {
        recordTelemetry("Reordered dock sequence")
      }
      return ok
    }

    const resetDock = (options?: {
      event?: Event
      reason?: MagneticDockLaunchReason & MagneticDockOrderReason
    }): boolean => {
      if (store.get().disabled) return false
      const state = store.get()
      const defaultOrder = state.items.map((item) => item.value)
      const defaultRunning = DEFAULT_RUNNING_APPS.filter((id) =>
        defaultOrder.includes(id)
      )
      const defaultActive = defaultOrder.includes(DEFAULT_ACTIVE_APP)
        ? DEFAULT_ACTIVE_APP
        : defaultRunning[0] ?? defaultOrder[0] ?? null
      const reason = options?.reason ?? "reset"

      if (state.moving) reorder.cancel()
      resetProximity()
      clearBounceTimer()
      store.set({ bouncingApp: null })

      const orderOk = change("order", [...defaultOrder], {
        reason,
        event: options?.event,
      })
      const runningOk = change("runningApps", [...defaultRunning], {
        reason,
        event: options?.event,
      })
      const activeOk = change("activeApp", defaultActive, {
        reason,
        event: options?.event,
      })
      invalidateGeometry()
      if (defaultActive) roving.remember(defaultActive)
      recordTelemetry("Restored default layout")
      announce("Dock layout restored to defaults.")
      return orderOk || runningOk || activeOk
    }

    const pressItem = (key: string, event?: Event) => {
      if (store.get().disabled) return
      if (suppressNextClick) {
        suppressNextClick = false
        return
      }
      if (store.get().moving !== null) return
      roving.focus(key)
      toggleApp(key, { event, reason: "item-press" })
    }

    const keydown = (event: KeyboardEvent, el: HTMLElement, key: string) => {
      if (store.get().disabled) return

      if (store.get().moving !== null) {
        if (reorder.keydown(event, key)) return
      }

      if (
        event.altKey &&
        (event.key === "ArrowLeft" ||
          event.key === "ArrowRight" ||
          event.key === "Home" ||
          event.key === "End")
      ) {
        event.preventDefault()
        const order = reorder.order(store.get())
        const idx = order.indexOf(key)
        if (idx === -1) return
        const rtl = isRTL(el)
        let targetIdx = idx
        if (event.key === "Home") {
          targetIdx = 0
        } else if (event.key === "End") {
          targetIdx = order.length - 1
        } else {
          const step = (event.key === "ArrowRight" ? 1 : -1) * (rtl ? -1 : 1)
          targetIdx = Math.max(0, Math.min(order.length - 1, idx + step))
        }
        if (targetIdx !== idx) {
          moveApp(key, targetIdx, { event, reason: "move-key" })
          keepFocus(() => context.element("item", key))
        }
        return
      }

      if (event.shiftKey && event.key === " ") {
        event.preventDefault()
        resetProximity()
        reorder.grab(key)
        return
      }

      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault()
        toggleApp(key, { event, reason: "item-press" })
        return
      }

      roving.keydown(event, el)
    }

    const focusApp = (appId: string) => {
      const resolved = resolveAppId(appId)
      roving.focus(resolved)
    }

    const getState = (): MagneticDockPublicState => {
      const state = store.get()
      return {
        order: reorder.order(state),
        activeApp: state.activeApp,
        runningApps: [...state.runningApps],
        focused: state.focused,
        hoveredApp: state.hoveredApp,
        bouncingApp: state.bouncingApp,
        draggingKey: state.moving?.pointer ? state.moving.key : null,
        reorderingKey: state.moving ? state.moving.key : null,
        lastEvent: state.lastEvent,
        lastSource: state.lastSource,
      }
    }

    return {
      roving,
      reorder,
      recovery,
      allItems,
      launchApp,
      quitApp,
      toggleApp,
      moveApp,
      setOrder,
      resetDock,
      applyProximity,
      applyProximityAtFraction,
      getItemCenterFraction,
      resetProximity,
      pressItem,
      keydown,
      focusApp,
      getState,
      onPointerDown(event: PointerEvent, key: string) {
        suppressNextClick = false
        if (store.get().disabled || event.button !== 0) return
        reorder.pointerdown(event, key)
      },
      invalidateGeometry,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "toolbar",
      keys: {
        none: "Each dock icon handles horizontal arrow focus, Enter/Space launch toggle, Alt+Arrow reordering, and Shift+Space reorder mode.",
      },
      attrs: (state) => ({
        "aria-orientation": "horizontal",
        "aria-roledescription": "magnetic application dock",
        "data-active-app": state.activeApp ?? undefined,
        "data-hovered-app": state.hoveredApp ?? undefined,
        "data-dragging": state.moving?.pointer ? "" : undefined,
        "data-reordering": state.moving ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      state: (state, part) => ({
        order: part.api.reorder.order(state),
        activeApp: state.activeApp,
        runningApps: state.runningApps,
        focused: state.focused,
        hoveredApp: state.hoveredApp,
        bouncingApp: state.bouncingApp,
        reorderingKey: state.moving?.key ?? null,
        draggingKey: state.moving?.pointer ? state.moving.key : null,
        lastEvent: state.lastEvent,
      }),
      bind: (el, { api }) => {
        const onPointerMove = (event: PointerEvent) => {
          if (event.pointerType === "touch") return
          api.applyProximity(el, event.clientX)
        }
        const onPointerLeave = () => {
          api.resetProximity(el)
        }
        const resizeObserver =
          typeof ResizeObserver !== "undefined"
            ? new ResizeObserver(() => {
                if (!el.hasAttribute("data-magnifying")) {
                  api.invalidateGeometry()
                }
              })
            : null
        resizeObserver?.observe(el)
        el.addEventListener("pointermove", onPointerMove)
        el.addEventListener("pointerleave", onPointerLeave)
        el.addEventListener("pointercancel", onPointerLeave)
        return () => {
          resizeObserver?.disconnect()
          el.removeEventListener("pointermove", onPointerMove)
          el.removeEventListener("pointerleave", onPointerLeave)
          el.removeEventListener("pointercancel", onPointerLeave)
        }
      },
    }),
    item: slot<
      DockItemProps,
      {
        active: boolean
        running: boolean
        focused: boolean
        hovered: boolean
        grabbed: boolean
        dragging: boolean
        bouncing: boolean
        disabled: boolean
        index: number
      }
    >({
      role: "button",
      focus: "roving",
      props: {
        value: "string",
        disabled: "boolean",
      },
      selects: selects({
        activeApp: ({ key }) => [key],
        focused: ({ key }) => [key, null],
        hoveredApp: ({ key }) => [key, null],
        bouncingApp: ({ key }) => [key, null],
      }),
      state: (state, part) => {
        const order = part.api.reorder.order(state)
        const active = state.activeApp === part.key
        const running = state.runningApps.includes(part.key)
        const grabbed = part.api.reorder.moving(state, part.key)
        const dragging = part.api.reorder.dragging(state, part.key)
        return {
          active,
          running,
          focused: state.focused === part.key,
          hovered: state.hoveredApp === part.key,
          grabbed,
          dragging,
          bouncing: state.bouncingApp === part.key,
          disabled: state.disabled || Boolean(part.props.disabled),
          index: order.indexOf(part.key),
        }
      },
      attrs: (state, part) => {
        const order = part.api.reorder.order(state)
        const index = order.indexOf(part.key)
        const active = state.activeApp === part.key
        const running = state.runningApps.includes(part.key)
        const grabbed = part.api.reorder.moving(state, part.key)
        const dragging = part.api.reorder.dragging(state, part.key)
        const bouncing = state.bouncingApp === part.key
        const disabled = state.disabled || Boolean(part.props.disabled)
        return {
          type: "button",
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-pressed": String(running),
          "aria-disabled": disabled ? "true" : undefined,
          "data-app": part.key,
          "data-index": index >= 0 ? String(index) : undefined,
          "data-active": active ? "" : undefined,
          "data-running": running ? "" : undefined,
          "data-focused": state.focused === part.key ? "" : undefined,
          "data-hovered": state.hoveredApp === part.key ? "" : undefined,
          "data-grabbed": grabbed ? "" : undefined,
          "data-dragging": dragging ? "" : undefined,
          "data-bouncing": bouncing ? "" : undefined,
          "data-bounce-phase": bouncing ? state.bouncePhase : undefined,
          "data-disabled": disabled ? "" : undefined,
        }
      },
      press: ({ key, api }, event) => {
        api.pressItem(key, event)
      },
      on: {
        keydown: (event, { el, key, api }) => {
          if (el) api.keydown(event, el, key)
        },
        pointerdown: (event, { key, api }) => {
          api.onPointerDown(event, key)
        },
      },
      bind: (el, part) => {
        el.style.setProperty("--dock-scale", "1")
        el.style.setProperty("--dock-lift", "0px")
        el.style.setProperty("--dock-proximity", "0")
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
    tooltip: slot<DockValueProps, { visible: boolean; grabbed: boolean }>({
      props: {
        value: "string",
      },
      selects: selects({
        hoveredApp: ({ key }) => [key, null],
        focused: ({ key }) => [key, null],
      }),
      state: (state, part) => ({
        visible:
          state.hoveredApp === part.key ||
          state.focused === part.key ||
          part.api.reorder.moving(state, part.key),
        grabbed: part.api.reorder.moving(state, part.key),
      }),
      attrs: (state, part) => {
        const grabbed = part.api.reorder.moving(state, part.key)
        const visible = state.hoveredApp === part.key || grabbed
        return {
          "data-visible": visible ? "" : undefined,
          "data-grabbed": grabbed ? "" : undefined,
        }
      },
    }),
    indicator: slot<DockValueProps, { active: boolean; running: boolean }>({
      props: {
        value: "string",
      },
      selects: selects({
        activeApp: ({ key }) => [key],
      }),
      state: (state, part) => ({
        active: state.activeApp === part.key,
        running: state.runningApps.includes(part.key),
      }),
      attrs: (state, part) => ({
        "aria-hidden": "true",
        "data-active": state.activeApp === part.key ? "" : undefined,
        "data-running": state.runningApps.includes(part.key) ? "" : undefined,
      }),
    }),
    separator: slot({
      role: "separator",
      attrs: () => ({
        "aria-orientation": "vertical",
      }),
    }),
  }),
  agent: {
    actions: [
      "launchApp",
      "quitApp",
      "toggleApp",
      "moveApp",
      "setOrder",
      "resetDock",
    ],
    items: (api) => api.allItems(),
  },
})
