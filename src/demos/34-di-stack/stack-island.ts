import {
  animateIn,
  announce,
  createChange,
  createController,
  createFocusRecovery,
  createRovingFocus,
  createUndoStack,
  definePrimitive,
  isRTL,
  matchesShortcut,
  selects,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  ALERT_TEMPLATES,
  BURST_SEQUENCES,
  getDemoStageMeta,
  INITIAL_ALERTS,
  insertAlertWithPriority,
  MAX_VISIBLE_ALERTS,
  ROTATING_FEED_KEYS,
  sortAlertsWithCriticalPriority,
  type AlertItem,
  type AlertPresetKey,
  type AlertSeverity,
  type DemoPhase,
} from "./data"

// Custom reasons extend ReasonVocabulary for alert bursts, reset, and choreography.
export type StackIslandReason =
  | "imperative"
  | "trigger-press"
  | "escape-key"
  | "remove-press"
  | "clear-press"
  | "swipe"
  | "action"
  | "undo"
  | "push-alert"
  | "burst"
  | "critical-inject"
  | "clear-non-critical"
  | "reset-stack"
  | "demo-start"
  | "demo-stop"
  | "demo-step"
  | "demo-complete"

export type PushAlertInput =
  | string
  | {
      id?: string
      preset?: AlertPresetKey
      title?: string
      summary?: string
      service?: string
      tag?: string
      severity?: AlertSeverity
      time?: string
    }

export type StackIslandPublicState = {
  readonly alerts: readonly AlertItem[]
  readonly visibleAlerts: readonly AlertItem[]
  readonly overflowCount: number
  readonly expanded: boolean
  readonly playing: boolean
  readonly canUndo: boolean
  readonly hasCritical: boolean
  readonly criticalCount: number
  readonly warningCount: number
  readonly successCount: number
  readonly incoming: boolean
  readonly incomingSeq: number
  readonly promotedId: string | null
  readonly swipingId: string | null
  readonly swipeReadyId: string | null
  readonly exitingId: string | null
  readonly demoPhase: DemoPhase
  readonly demoCaption: string
  readonly lastDismissedTitle: string | null
  readonly disabled: boolean
}

export type StackIslandController = {
  getAlerts: () => readonly AlertItem[]
  pushAlert: (
    input?: PushAlertInput,
    options?: { event?: Event; reason?: StackIslandReason }
  ) => AlertItem | null
  dismissAlert: (
    idOrTitle?: string,
    options?: { event?: Event; reason?: StackIslandReason }
  ) => boolean
  clearNonCritical: (options?: {
    event?: Event
    reason?: StackIslandReason
  }) => boolean
  clearAll: (options?: {
    event?: Event
    reason?: StackIslandReason
  }) => boolean
  undoDismiss: (options?: {
    event?: Event
    reason?: StackIslandReason
  }) => boolean
  setExpanded: (
    next: boolean,
    options?: { event?: Event; reason?: StackIslandReason }
  ) => boolean
  toggleExpanded: (options?: {
    event?: Event
    reason?: StackIslandReason
  }) => boolean
  fireBurst: (options?: { immediate?: boolean; event?: Event }) => boolean
  injectCritical: (options?: { event?: Event }) => AlertItem | null
  resetStack: (options?: { event?: Event }) => boolean
  playDemo: (options?: { event?: Event }) => boolean
  stopDemo: (options?: { event?: Event }) => boolean
}

export function createStackIslandController() {
  return createController<StackIslandController>()
}

export type StackIslandOptions = {
  alerts?: readonly AlertItem[]
  defaultAlerts?: readonly AlertItem[]
  onAlertsChange?: (
    alerts: readonly AlertItem[],
    details: ChangeDetails<StackIslandReason>
  ) => void
  expanded?: boolean
  defaultExpanded?: boolean
  onExpandedChange?: (
    expanded: boolean,
    details: ChangeDetails<StackIslandReason>
  ) => void
  playing?: boolean
  defaultPlaying?: boolean
  onPlayingChange?: (
    playing: boolean,
    details: ChangeDetails<StackIslandReason>
  ) => void
  disabled?: boolean
  stepMs?: number
  burstGapMs?: number
  controller?: ReturnType<typeof createStackIslandController>
}

type StackIslandState = {
  alerts: readonly AlertItem[]
  expanded: boolean
  playing: boolean
  focusedAlert: string | null
  swipingId: string | null
  swipeReadyId: string | null
  exitingId: string | null
  incoming: boolean
  incomingSeq: number
  promotedId: string | null
  demoPhase: DemoPhase
  demoCaption: string
  canUndo: boolean
  lastDismissedTitle: string | null
  disabled: boolean
  stepMs: number
  burstGapMs: number
}

type RowSlotProps = {
  value: string
  index: number
  size: number
  severity: AlertSeverity
}

type DismissSlotProps = {
  value: string
}

const SWIPE_DEADZONE_PX = 6
export const SWIPE_DISMISS_THRESHOLD_PX = 70
const DEFAULT_STEP_MS = 1150
const DEFAULT_BURST_GAP_MS = 140
const INCOMING_PULSE_MS = 420
const PROMOTED_PULSE_MS = 1350

const SWIPE_IGNORE_SELECTOR =
  'button, a, input, select, textarea, [data-slot="stack-island-dismiss"], [data-no-swipe]'

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"
}

function toPublicState(state: StackIslandState): StackIslandPublicState {
  const visibleAlerts = state.alerts.slice(0, MAX_VISIBLE_ALERTS)
  let criticalCount = 0
  let warningCount = 0
  let successCount = 0
  for (const alert of state.alerts) {
    if (alert.severity === "critical") criticalCount += 1
    else if (alert.severity === "warning") warningCount += 1
    else successCount += 1
  }
  return {
    alerts: state.alerts,
    visibleAlerts,
    overflowCount: Math.max(0, state.alerts.length - visibleAlerts.length),
    expanded: state.expanded,
    playing: state.playing,
    canUndo: state.canUndo,
    hasCritical: criticalCount > 0,
    criticalCount,
    warningCount,
    successCount,
    incoming: state.incoming,
    incomingSeq: state.incomingSeq,
    promotedId: state.promotedId,
    swipingId: state.swipingId,
    swipeReadyId: state.swipeReadyId,
    exitingId: state.exitingId,
    demoPhase: state.demoPhase,
    demoCaption: state.demoCaption,
    lastDismissedTitle: state.lastDismissedTitle,
    disabled: state.disabled,
  }
}

function visibleCountOf(alerts: readonly AlertItem[]): number {
  return Math.min(alerts.length, MAX_VISIBLE_ALERTS)
}

function hasCriticalAlert(alerts: readonly AlertItem[]): boolean {
  return alerts.some((alert) => alert.severity === "critical")
}

function findTemplateByHint(hint: string): AlertPresetKey | null {
  const normalized = hint.trim().toLowerCase()
  if (!normalized) return null
  if (normalized in ALERT_TEMPLATES) return normalized as AlertPresetKey
  if (normalized.includes("origin reset")) return "origin-reset"
  if (
    normalized.includes("502") ||
    normalized === "critical" ||
    normalized.includes("edge spike")
  ) {
    return "edge-502"
  }
  if (normalized.includes("deploy")) return "deploy-ready"
  if (normalized.includes("412") || normalized.includes("approved")) {
    return "pr-approved"
  }
  if (normalized.includes("419") || normalized.includes("merged")) {
    return "pr-merged"
  }
  if (normalized.includes("flake") || normalized === "ci") return "ci-flake"
  if (normalized.includes("cache")) return "cache-warmup"
  if (normalized.includes("pool") || normalized.includes("saturation")) {
    return "pool-saturation"
  }
  return null
}

export const stackIsland = definePrimitive({
  name: "stack-island",
  options: {
    alerts: "list",
    defaultAlerts: "list",
    onAlertsChange: "callback",
    expanded: "boolean",
    defaultExpanded: "boolean",
    onExpandedChange: "callback",
    playing: "boolean",
    defaultPlaying: "boolean",
    onPlayingChange: "callback",
    disabled: "boolean",
    stepMs: "number",
    burstGapMs: "number",
    controller: "value",
  },
  controlled: ["alerts", "expanded", "playing"],
  state: (options: StackIslandOptions): StackIslandState => {
    const initialAlerts = sortAlertsWithCriticalPriority(
      options.alerts ?? options.defaultAlerts ?? INITIAL_ALERTS
    )
    return {
      alerts: initialAlerts,
      expanded: options.expanded ?? options.defaultExpanded ?? false,
      playing: options.playing ?? options.defaultPlaying ?? false,
      focusedAlert: null,
      swipingId: null,
      swipeReadyId: null,
      exitingId: null,
      incoming: false,
      incomingSeq: 0,
      promotedId: null,
      demoPhase: "idle",
      demoCaption: getDemoStageMeta("idle").caption,
      canUndo: false,
      lastDismissedTitle: null,
      disabled: options.disabled ?? false,
      stepMs: options.stepMs ?? DEFAULT_STEP_MS,
      burstGapMs: options.burstGapMs ?? DEFAULT_BURST_GAP_MS,
    }
  },
  sync: (options) => ({
    ...(options.alerts !== undefined
      ? { alerts: sortAlertsWithCriticalPriority(options.alerts) }
      : {}),
    ...(options.expanded !== undefined ? { expanded: options.expanded } : {}),
    ...(options.playing !== undefined ? { playing: options.playing } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
    ...(options.stepMs !== undefined ? { stepMs: options.stepMs } : {}),
    ...(options.burstGapMs !== undefined
      ? { burstGapMs: options.burstGapMs }
      : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const { store } = context
    const undoStack = createUndoStack<readonly AlertItem[]>(store.get().alerts, {
      limit: 30,
    })

    let idCounter = 1
    let feedCursor = 0
    let burstCursor = 0
    let criticalCursor = 0
    let incomingTimer: ReturnType<typeof setTimeout> | null = null
    let promotedTimer: ReturnType<typeof setTimeout> | null = null
    const scheduledTimers = new Set<ReturnType<typeof setTimeout>>()
    let lastVisibleIds: string[] = store
      .get()
      .alerts.slice(0, MAX_VISIBLE_ALERTS)
      .map((item) => item.id)

    const clearScheduledTimers = () => {
      for (const timer of scheduledTimers) {
        clearTimeout(timer)
      }
      scheduledTimers.clear()
    }

    const scheduleTimer = (fn: () => void, ms: number) => {
      const timer = setTimeout(() => {
        scheduledTimers.delete(timer)
        fn()
      }, ms)
      scheduledTimers.add(timer)
      return timer
    }

    const clearPulseTimers = () => {
      if (incomingTimer !== null) {
        clearTimeout(incomingTimer)
        incomingTimer = null
      }
      if (promotedTimer !== null) {
        clearTimeout(promotedTimer)
        promotedTimer = null
      }
    }

    context.onDestroy(() => {
      clearScheduledTimers()
      clearPulseTimers()
    })

    const syncUndoFlag = () => {
      const nextCanUndo = undoStack.canUndo()
      if (store.get().canUndo !== nextCanUndo) {
        store.set({ canUndo: nextCanUndo })
      }
    }

    const pulseIncoming = (promotedAlertId: string | null) => {
      if (incomingTimer !== null) {
        clearTimeout(incomingTimer)
        incomingTimer = null
      }
      const nextSeq = store.get().incomingSeq + 1
      store.set({
        incoming: true,
        incomingSeq: nextSeq,
        ...(promotedAlertId !== null ? { promotedId: promotedAlertId } : {}),
      })
      incomingTimer = setTimeout(() => {
        incomingTimer = null
        if (store.get().incoming) {
          store.set({ incoming: false })
        }
      }, INCOMING_PULSE_MS)

      if (promotedAlertId !== null) {
        if (promotedTimer !== null) {
          clearTimeout(promotedTimer)
          promotedTimer = null
        }
        promotedTimer = setTimeout(() => {
          promotedTimer = null
          if (store.get().promotedId === promotedAlertId) {
            store.set({ promotedId: null })
          }
        }, PROMOTED_PULSE_MS)
      }
    }

    const roving = createRovingFocus<StackIslandState, RowSlotProps>(context, {
      slot: "row",
      key: "focusedAlert",
      orientation: () => "vertical",
      loop: () => true,
      disabled: () => store.get().disabled,
      claims: (state, item) =>
        state.focusedAlert === null || item.key === state.focusedAlert,
    })

    const recovery = createFocusRecovery<RowSlotProps>({
      fallback: (lost) => {
        const currentVisible = store.get().alerts.slice(0, MAX_VISIBLE_ALERTS)
        const currentIds = new Set(currentVisible.map((item) => item.id))
        const at = lastVisibleIds.indexOf(lost.key)
        const nextId =
          (at >= 0
            ? lastVisibleIds.slice(at + 1).find((id) => currentIds.has(id)) ??
              lastVisibleIds
                .slice(0, at)
                .reverse()
                .find((id) => currentIds.has(id))
            : undefined) ?? currentVisible[0]?.id

        if (nextId) {
          roving.remember(nextId)
          return context.element("row", nextId)
        }
        return context.element("trigger")
      },
    })

    const snapshotVisibleOrder = () => {
      lastVisibleIds = store
        .get()
        .alerts.slice(0, MAX_VISIBLE_ALERTS)
        .map((item) => item.id)
    }

    const buildAlert = (input?: PushAlertInput): AlertItem => {
      if (input === undefined) {
        const key = ROTATING_FEED_KEYS[feedCursor % ROTATING_FEED_KEYS.length]
        feedCursor += 1
        const template = ALERT_TEMPLATES[key]
        return {
          id: `alert-${key}-${idCounter++}`,
          title: template.title,
          summary: template.summary,
          service: template.service,
          tag: template.tag,
          severity: template.severity,
          time: "just now",
        }
      }

      if (typeof input === "string") {
        const presetKey = findTemplateByHint(input)
        if (presetKey) {
          const template = ALERT_TEMPLATES[presetKey]
          return {
            id: `alert-${presetKey}-${idCounter++}`,
            title: template.title,
            summary: template.summary,
            service: template.service,
            tag: template.tag,
            severity: template.severity,
            time: "just now",
          }
        }
        const trimmed = input.trim() || "Live Event"
        return {
          id: `alert-custom-${idCounter++}`,
          title: trimmed,
          summary: "Streamed event captured in Dynamic Island stack",
          service: "event-bus",
          tag: "EVENT",
          severity: "success",
          time: "just now",
        }
      }

      const presetKey =
        input.preset ?? (input.title ? findTemplateByHint(input.title) : null)
      const fallback = presetKey
        ? ALERT_TEMPLATES[presetKey]
        : ALERT_TEMPLATES["deploy-ready"]
      const severity: AlertSeverity =
        input.severity === "critical" ||
        input.severity === "warning" ||
        input.severity === "success"
          ? input.severity
          : fallback.severity

      return {
        id:
          input.id?.trim() ||
          `alert-${presetKey ?? severity}-${idCounter++}`,
        title: input.title?.trim() || fallback.title,
        summary: input.summary?.trim() || fallback.summary,
        service: input.service?.trim() || fallback.service,
        tag: input.tag?.trim() || fallback.tag,
        severity,
        time: input.time?.trim() || "just now",
      }
    }

    const setDemoStage = (phase: DemoPhase) => {
      const meta = getDemoStageMeta(phase)
      store.set({ demoPhase: phase, demoCaption: meta.caption })
    }

    const getAlerts = (): readonly AlertItem[] => store.get().alerts

    const pushAlert = (
      input?: PushAlertInput,
      options?: { event?: Event; reason?: StackIslandReason }
    ): AlertItem | null => {
      const state = store.get()
      if (state.disabled) return null
      const alert = buildAlert(input)
      snapshotVisibleOrder()
      const nextAlerts = insertAlertWithPriority(state.alerts, alert)
      const accepted = change("alerts", nextAlerts, {
        reason: options?.reason ?? "push-alert",
        event: options?.event,
      })
      if (!accepted) return null
      if (undoStack.canUndo()) {
        undoStack.map((entry) => insertAlertWithPriority(entry, alert))
      } else {
        undoStack.reset(nextAlerts)
      }
      syncUndoFlag()
      pulseIncoming(alert.severity === "critical" ? alert.id : null)
      announce(
        alert.severity === "critical"
          ? `Critical alert promoted to top: ${alert.title}`
          : `Alert received: ${alert.title}`
      )
      return alert
    }

    const resolveTargetAlert = (
      alerts: readonly AlertItem[],
      idOrTitle?: string
    ): AlertItem | undefined => {
      if (alerts.length === 0) return undefined
      if (!idOrTitle) return alerts[0]
      const exact = alerts.find((item) => item.id === idOrTitle)
      if (exact) return exact
      const normalized = idOrTitle.trim().toLowerCase()
      return alerts.find(
        (item) =>
          item.title.toLowerCase() === normalized ||
          item.title.toLowerCase().includes(normalized)
      )
    }

    const dismissAlert = (
      idOrTitle?: string,
      options?: { event?: Event; reason?: StackIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const target = resolveTargetAlert(state.alerts, idOrTitle)
      if (!target) return false
      snapshotVisibleOrder()
      const nextAlerts = state.alerts.filter((item) => item.id !== target.id)
      const accepted = change("alerts", nextAlerts, {
        reason: options?.reason ?? "remove-press",
        event: options?.event,
      })
      if (!accepted) return false
      undoStack.record(nextAlerts)
      store.set({
        canUndo: undoStack.canUndo(),
        lastDismissedTitle: target.title,
        swipingId: state.swipingId === target.id ? null : state.swipingId,
        swipeReadyId:
          state.swipeReadyId === target.id ? null : state.swipeReadyId,
        exitingId: state.exitingId === target.id ? null : state.exitingId,
        promotedId: state.promotedId === target.id ? null : state.promotedId,
      })
      announce(`Dismissed alert: ${target.title}`)
      return true
    }

    const clearNonCritical = (options?: {
      event?: Event
      reason?: StackIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const nextAlerts = state.alerts.filter(
        (item) => item.severity === "critical"
      )
      if (nextAlerts.length === state.alerts.length) return false
      snapshotVisibleOrder()
      const clearedCount = state.alerts.length - nextAlerts.length
      const accepted = change("alerts", nextAlerts, {
        reason: options?.reason ?? "clear-non-critical",
        event: options?.event,
      })
      if (!accepted) return false
      undoStack.record(nextAlerts)
      store.set({
        canUndo: undoStack.canUndo(),
        lastDismissedTitle: `${clearedCount} non-critical alerts`,
        swipingId: null,
        swipeReadyId: null,
        exitingId: null,
      })
      announce(`Cleared ${clearedCount} non-critical alerts`)
      return true
    }

    const clearAll = (options?: {
      event?: Event
      reason?: StackIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled || state.alerts.length === 0) return false
      snapshotVisibleOrder()
      const clearedCount = state.alerts.length
      const accepted = change("alerts", [], {
        reason: options?.reason ?? "clear-press",
        event: options?.event,
      })
      if (!accepted) return false
      undoStack.record([])
      store.set({
        canUndo: undoStack.canUndo(),
        lastDismissedTitle: `${clearedCount} alerts`,
        swipingId: null,
        swipeReadyId: null,
        exitingId: null,
        promotedId: null,
      })
      announce(`Cleared all ${clearedCount} alerts`)
      return true
    }

    const undoDismiss = (options?: {
      event?: Event
      reason?: StackIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled || !undoStack.canUndo()) return false
      const restored = undoStack.undo()
      if (!restored) return false
      snapshotVisibleOrder()
      const sorted = sortAlertsWithCriticalPriority(restored)
      const defaultReason: StackIslandReason =
        options?.event instanceof KeyboardEvent ||
        options?.event instanceof InputEvent ||
        options?.event === undefined
          ? "undo"
          : "action"
      const accepted = change("alerts", sorted, {
        reason: options?.reason ?? defaultReason,
        event: options?.event,
      })
      if (!accepted) return false
      store.set({
        canUndo: undoStack.canUndo(),
        lastDismissedTitle: null,
        exitingId: null,
      })
      announce(`Restored alerts (${sorted.length} active)`)
      return true
    }

    const setExpanded = (
      next: boolean,
      options?: { event?: Event; reason?: StackIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (typeof next !== "boolean") {
        throw new Error("setExpanded expects a boolean.")
      }
      if (state.expanded === next) return true
      const accepted = change("expanded", next, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        if (!next) {
          store.set({ swipingId: null, swipeReadyId: null })
          if (options?.reason === "escape-key") {
            context.element("trigger")?.focus()
          }
        }
        announce(next ? "Alert cascade expanded" : "Alert cascade collapsed")
      }
      return accepted
    }

    const toggleExpanded = (options?: {
      event?: Event
      reason?: StackIslandReason
    }): boolean => setExpanded(!store.get().expanded, options)

    const fireBurst = (options?: {
      immediate?: boolean
      event?: Event
    }): boolean => {
      if (store.get().disabled) return false
      const sequence =
        BURST_SEQUENCES[burstCursor % BURST_SEQUENCES.length]
      burstCursor += 1
      const gap = options?.immediate ? 0 : Math.max(0, store.get().burstGapMs)

      if (gap === 0) {
        for (const preset of sequence) {
          pushAlert({ preset }, { event: options?.event, reason: "burst" })
        }
        return true
      }

      pushAlert({ preset: sequence[0] }, { event: options?.event, reason: "burst" })
      sequence.slice(1).forEach((preset, idx) => {
        scheduleTimer(() => {
          pushAlert({ preset }, { reason: "burst" })
        }, gap * (idx + 1))
      })
      return true
    }

    const injectCritical = (options?: { event?: Event }): AlertItem | null => {
      const key: AlertPresetKey =
        criticalCursor % 2 === 0 ? "edge-502" : "origin-reset"
      criticalCursor += 1
      return pushAlert(
        { preset: key },
        { event: options?.event, reason: "critical-inject" }
      )
    }

    const stopDemo = (options?: {
      event?: Event
      reason?: StackIslandReason
    }): boolean => {
      clearScheduledTimers()
      const state = store.get()
      store.set({
        exitingId: null,
        swipingId: null,
        swipeReadyId: null,
      })
      setDemoStage("idle")
      if (!state.playing) return true
      const accepted = change("playing", false, {
        reason: options?.reason ?? "demo-stop",
        event: options?.event,
      })
      if (accepted) {
        announce("Alert cascade demo stopped")
      }
      return accepted
    }

    const resetStack = (options?: { event?: Event }): boolean => {
      if (store.get().disabled) return false
      if (store.get().playing) {
        stopDemo({ event: options?.event })
      } else {
        clearScheduledTimers()
      }
      clearPulseTimers()
      snapshotVisibleOrder()
      const fresh = INITIAL_ALERTS.map((item) => ({ ...item }))
      const accepted = change("alerts", fresh, {
        reason: "reset-stack",
        event: options?.event,
      })
      if (!accepted) return false
      if (store.get().expanded) {
        change("expanded", false, {
          reason: "reset-stack",
          event: options?.event,
        })
      }
      undoStack.reset(fresh)
      store.set({
        canUndo: false,
        lastDismissedTitle: null,
        incoming: false,
        promotedId: null,
        swipingId: null,
        swipeReadyId: null,
        exitingId: null,
      })
      setDemoStage("idle")
      announce("Alert stack reset to initial events")
      return true
    }

    const playDemo = (options?: { event?: Event }): boolean => {
      if (store.get().disabled) return false
      clearScheduledTimers()
      clearPulseTimers()
      const step = Math.max(40, store.get().stepMs)
      const burstGap = Math.max(20, Math.min(340, Math.round(step * 0.3)))
      const exitDuration = Math.max(20, Math.min(320, Math.round(step * 0.28)))

      if (!store.get().playing) {
        const started = change("playing", true, {
          reason: "demo-start",
          event: options?.event,
        })
        if (!started) return false
      }

      setDemoStage("quiet")
      if (store.get().expanded) {
        change("expanded", false, { reason: "demo-step" })
      }
      change("alerts", [], { reason: "demo-step" })
      undoStack.reset([])
      store.set({
        canUndo: false,
        lastDismissedTitle: null,
        promotedId: null,
        exitingId: null,
        swipingId: null,
        swipeReadyId: null,
      })
      announce("Starting Alert Cascade choreography")

      let deployId: string | null = null
      let criticalId: string | null = null

      scheduleTimer(() => {
        if (!store.get().playing) return
        setDemoStage("burst")
        const first = pushAlert(
          { preset: "deploy-ready" },
          { reason: "demo-step" }
        )
        deployId = first?.id ?? null
        scheduleTimer(() => {
          if (!store.get().playing) return
          pushAlert({ preset: "pr-approved" }, { reason: "demo-step" })
        }, burstGap)
        scheduleTimer(() => {
          if (!store.get().playing) return
          pushAlert({ preset: "ci-flake" }, { reason: "demo-step" })
        }, burstGap * 2)
      }, Math.round(step * 0.5))

      scheduleTimer(() => {
        if (!store.get().playing) return
        setDemoStage("critical")
        const critical = pushAlert(
          { preset: "edge-502" },
          { reason: "demo-step" }
        )
        criticalId = critical?.id ?? null
      }, Math.round(step * 1.85))

      scheduleTimer(() => {
        if (!store.get().playing) return
        setDemoStage("expand")
        setExpanded(true, { reason: "demo-step" })
      }, Math.round(step * 2.95))

      scheduleTimer(() => {
        if (!store.get().playing) return
        setDemoStage("dismiss")
        const target =
          (deployId
            ? store.get().alerts.find((item) => item.id === deployId)
            : undefined) ??
          store.get().alerts.find((item) => item.severity === "success")
        if (!target) return
        store.set({ exitingId: target.id })
        scheduleTimer(() => {
          if (!store.get().playing) return
          dismissAlert(target.id, { reason: "demo-step" })
        }, exitDuration)
      }, Math.round(step * 4.25))

      scheduleTimer(() => {
        if (!store.get().playing) return
        setDemoStage("collapse")
        const target =
          (criticalId
            ? store.get().alerts.find((item) => item.id === criticalId)
            : undefined) ??
          store.get().alerts.find((item) => item.severity === "critical")
        if (target) {
          dismissAlert(target.id, { reason: "demo-step" })
        }
        setExpanded(false, { reason: "demo-step" })
      }, Math.round(step * 5.55))

      scheduleTimer(() => {
        if (!store.get().playing) return
        setDemoStage("complete")
        change("playing", false, { reason: "demo-complete" })
        announce("Alert cascade choreography complete")
      }, Math.round(step * 6.35))

      return true
    }

    const setSwipeState = (id: string | null, ready: boolean) => {
      const state = store.get()
      const nextReady = id && ready ? id : null
      if (state.swipingId !== id || state.swipeReadyId !== nextReady) {
        store.set({ swipingId: id, swipeReadyId: nextReady })
      }
    }

    const clearSwipeState = (id: string) => {
      const state = store.get()
      if (state.swipingId === id || state.swipeReadyId === id) {
        store.set({
          swipingId: state.swipingId === id ? null : state.swipingId,
          swipeReadyId: state.swipeReadyId === id ? null : state.swipeReadyId,
        })
      }
    }

    const keydownRoot = (event: KeyboardEvent) => {
      if (store.get().disabled) return
      if (
        event.key === "Escape" &&
        store.get().swipingId === null &&
        store.get().expanded
      ) {
        event.preventDefault()
        setExpanded(false, { event, reason: "escape-key" })
        return
      }
      if (!isEditableTarget(event.target) && matchesShortcut(event, "mod+z")) {
        if (undoStack.canUndo()) {
          event.preventDefault()
          undoDismiss({ event, reason: "undo" })
        }
      }
    }

    const keydownRow = (
      event: KeyboardEvent,
      el: HTMLElement,
      alertId: string
    ) => {
      if (store.get().disabled) return
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault()
        dismissAlert(alertId, { event, reason: "remove-press" })
        return
      }
      const endKey = isRTL(el) ? "ArrowLeft" : "ArrowRight"
      if (event.key === endKey) {
        const dismissBtn = context.element("dismiss", alertId)
        if (dismissBtn) {
          event.preventDefault()
          dismissBtn.focus()
          return
        }
      }
      roving.keydown(event, el)
    }

    const keydownDismiss = (
      event: KeyboardEvent,
      el: HTMLElement,
      alertId: string
    ) => {
      if (store.get().disabled) return
      const startKey = isRTL(el) ? "ArrowRight" : "ArrowLeft"
      if (event.key === startKey) {
        const rowEl = context.element("row", alertId)
        if (rowEl) {
          event.preventDefault()
          rowEl.focus()
        }
      }
    }

    return {
      roving,
      recovery,
      getAlerts,
      pushAlert,
      dismissAlert,
      clearNonCritical,
      clearAll,
      undoDismiss,
      setExpanded,
      toggleExpanded,
      fireBurst,
      injectCritical,
      resetStack,
      playDemo,
      stopDemo,
      setSwipeState,
      clearSwipeState,
      keydownRoot,
      keydownRow,
      keydownDismiss,
    }
  },
  slots: (slot) => ({
    root: slot<{}, StackIslandPublicState>({
      role: "region",
      state: (state) => toPublicState(state),
      attrs: (state) => {
        const visibleCount = visibleCountOf(state.alerts)
        const hasCritical = hasCriticalAlert(state.alerts)
        return {
          "data-expanded": state.expanded ? "" : undefined,
          "data-collapsed": state.expanded ? undefined : "",
          "data-has-critical": hasCritical ? "" : undefined,
          "data-incoming": state.incoming ? "" : undefined,
          "data-playing": state.playing ? "" : undefined,
          "data-demo-phase": state.demoPhase,
          "data-visible-count": String(visibleCount),
          "data-empty": visibleCount === 0 ? "" : undefined,
          "data-can-undo": state.canUndo ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
        }
      },
      on: {
        keydown: (event, { api }) => {
          api.keydownRoot(event)
        },
      },
    }),
    shell: slot<{}, StackIslandPublicState>({
      state: (state) => toPublicState(state),
      attrs: (state) => {
        const visibleCount = visibleCountOf(state.alerts)
        const hasCritical = hasCriticalAlert(state.alerts)
        return {
          "data-expanded": state.expanded ? "" : undefined,
          "data-collapsed": state.expanded ? undefined : "",
          "data-has-critical": hasCritical ? "" : undefined,
          "data-incoming": state.incoming ? "" : undefined,
          "data-playing": state.playing ? "" : undefined,
          "data-visible-count": String(visibleCount),
          "data-empty": visibleCount === 0 ? "" : undefined,
          "data-swiping": state.swipingId !== null ? "" : undefined,
        }
      },
    }),
    trigger: slot<{}, StackIslandPublicState>({
      role: "button",
      focus: "native",
      state: (state) => toPublicState(state),
      attrs: (state, part) => {
        const visibleCount = visibleCountOf(state.alerts)
        const hasCritical = hasCriticalAlert(state.alerts)
        return {
          type: "button",
          "aria-expanded": String(state.expanded),
          "aria-controls": `${part.id}-cascade`,
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-expanded": state.expanded ? "" : undefined,
          "data-has-critical": hasCritical ? "" : undefined,
          "data-incoming": state.incoming ? "" : undefined,
          "data-empty": visibleCount === 0 ? "" : undefined,
        }
      },
      press: ({ api }, event) => {
        api.toggleExpanded({ event, reason: "trigger-press" })
      },
    }),
    cascade: slot<{}, StackIslandPublicState>({
      role: "region",
      present: (state) => state.expanded,
      state: (state) => toPublicState(state),
      attrs: (state, part) => {
        const visibleCount = visibleCountOf(state.alerts)
        return {
          id: `${part.id}-cascade`,
          "data-open": state.expanded ? "" : undefined,
          "data-visible-count": String(visibleCount),
          "data-has-critical": hasCriticalAlert(state.alerts) ? "" : undefined,
          "data-empty": visibleCount === 0 ? "" : undefined,
        }
      },
      bind: (el) => animateIn(el),
    }),
    list: slot({
      role: "list",
      attrs: (state) => {
        const visibleCount = visibleCountOf(state.alerts)
        return {
          "data-visible-count": String(visibleCount),
          "data-empty": visibleCount === 0 ? "" : undefined,
        }
      },
    }),
    row: slot<
      RowSlotProps,
      {
        swiping: boolean
        swipeReady: boolean
        promoted: boolean
        exiting: boolean
        severity: AlertSeverity
      }
    >({
      role: "listitem",
      props: {
        value: "string",
        index: "number",
        size: "number",
        severity: "string",
      },
      selects: selects({
        focusedAlert: ({ key }) => [key, null],
        swipingId: ({ key }) => [key, null],
        swipeReadyId: ({ key }) => [key, null],
        promotedId: ({ key }) => [key, null],
        exitingId: ({ key }) => [key, null],
      }),
      state: (state, part) => ({
        swiping: state.swipingId === part.key,
        swipeReady: state.swipeReadyId === part.key,
        promoted: state.promotedId === part.key,
        exiting: state.exitingId === part.key,
        severity: part.props.severity,
      }),
      attrs: (state, part) => ({
        id: `${part.id}-row-${part.key}`,
        tabindex: part.api.roving.tabIndex(state, part),
        "aria-posinset": String(part.props.index + 1),
        "aria-setsize": String(part.props.size),
        "data-severity": part.props.severity,
        "data-index": String(part.props.index),
        "data-promoted": state.promotedId === part.key ? "" : undefined,
        "data-swiping": state.swipingId === part.key ? "" : undefined,
        "data-swipe-ready": state.swipeReadyId === part.key ? "" : undefined,
        "data-exiting": state.exitingId === part.key ? "" : undefined,
      }),
      on: {
        keydown: (event, { el, key, api }) => {
          if (el) api.keydownRow(event, el, key)
        },
      },
      bind: (el, part) => {
        const unbindRoving = part.api.roving.bind(el, part)
        const unbindRecovery = part.api.recovery.bind(el, part)
        const doc = el.ownerDocument

        let activePointerId: number | null = null
        let startX = 0
        let startY = 0
        let lastDx = 0
        let swiping = false
        let verticalRejected = false

        const writeRowOffset = (offsetX: number, progress: number) => {
          el.style.setProperty("--row-x", `${offsetX.toFixed(1)}px`)
          el.style.setProperty("--row-swipe-progress", progress.toFixed(3))
        }

        const clearRowOffset = () => {
          el.style.removeProperty("--row-x")
          el.style.removeProperty("--row-swipe-progress")
        }

        const releaseCapture = (pointerId: number) => {
          try {
            if (
              typeof el.hasPointerCapture === "function" &&
              el.hasPointerCapture(pointerId)
            ) {
              el.releasePointerCapture(pointerId)
            }
          } catch {
            // Pointer capture can throw in jsdom or after pointer ends.
          }
        }

        const detachListeners = () => {
          doc.removeEventListener("pointermove", onPointerMove, true)
          doc.removeEventListener("pointerup", onPointerUp, true)
          doc.removeEventListener("pointercancel", onPointerCancel, true)
          doc.removeEventListener("keydown", onEscapeKey, true)
          el.removeEventListener("lostpointercapture", onLostCapture)
        }

        const finishSession = (pointerId: number | null) => {
          detachListeners()
          if (pointerId !== null) releaseCapture(pointerId)
          activePointerId = null
          swiping = false
          verticalRejected = false
          lastDx = 0
        }

        const cancelSwipe = () => {
          const wasSwiping = swiping
          const pid = activePointerId
          finishSession(pid)
          clearRowOffset()
          if (wasSwiping) {
            part.api.clearSwipeState(part.key)
          }
        }

        const onPointerMove = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          if (verticalRejected) return

          const dx = event.clientX - startX
          const dy = event.clientY - startY

          if (!swiping) {
            const absX = Math.abs(dx)
            const absY = Math.abs(dy)
            if (absX < SWIPE_DEADZONE_PX && absY < SWIPE_DEADZONE_PX) {
              return
            }
            if (absY > absX * 1.15) {
              verticalRejected = true
              finishSession(activePointerId)
              return
            }
            swiping = true
            try {
              el.setPointerCapture(event.pointerId)
            } catch {
              // Document listeners continue tracking if capture is unsupported.
            }
          }

          lastDx = dx
          const offsetX = dx >= 0 ? Math.min(dx, 260) : dx * 0.18
          const progress = clamp(dx / 120, 0, 1)
          const ready = dx > SWIPE_DISMISS_THRESHOLD_PX
          writeRowOffset(offsetX, progress)
          part.api.setSwipeState(part.key, ready)
        }

        const onPointerUp = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const wasSwiping = swiping
          const releaseDx =
            event.clientX === 0 && event.clientY === 0
              ? lastDx
              : event.clientX - startX
          const finalDx = wasSwiping ? releaseDx : 0
          const pid = activePointerId
          finishSession(pid)

          if (wasSwiping && finalDx > SWIPE_DISMISS_THRESHOLD_PX) {
            writeRowOffset(320, 1)
            part.api.dismissAlert(part.key, {
              event,
              reason: "swipe",
            })
            return
          }

          clearRowOffset()
          if (wasSwiping) {
            part.api.clearSwipeState(part.key)
          }
        }

        const onPointerCancel = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          cancelSwipe()
        }

        const onLostCapture = () => {
          if (activePointerId !== null && swiping) {
            cancelSwipe()
          }
        }

        const onEscapeKey = (event: KeyboardEvent) => {
          if (event.key !== "Escape" || !swiping) return
          event.preventDefault()
          event.stopPropagation()
          cancelSwipe()
        }

        const onPointerDown = (event: PointerEvent) => {
          if (part.store.get().disabled) return
          if (event.button !== 0) return
          if (
            event.target instanceof Element &&
            event.target.closest(SWIPE_IGNORE_SELECTOR)
          ) {
            return
          }
          if (activePointerId !== null) cancelSwipe()
          activePointerId = event.pointerId
          startX = event.clientX
          startY = event.clientY
          lastDx = 0
          swiping = false
          verticalRejected = false
          doc.addEventListener("pointermove", onPointerMove, true)
          doc.addEventListener("pointerup", onPointerUp, true)
          doc.addEventListener("pointercancel", onPointerCancel, true)
          doc.addEventListener("keydown", onEscapeKey, true)
          el.addEventListener("lostpointercapture", onLostCapture)
        }

        el.addEventListener("pointerdown", onPointerDown)
        return () => {
          el.removeEventListener("pointerdown", onPointerDown)
          cancelSwipe()
          unbindRecovery()
          unbindRoving()
        }
      },
    }),
    dismiss: slot<DismissSlotProps>({
      role: "button",
      focus: "native",
      props: {
        value: "string",
      },
      attrs: (state, part) => ({
        type: "button",
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-alert-id": part.key,
      }),
      press: ({ api, key }, event) => {
        api.dismissAlert(key, { event, reason: "remove-press" })
      },
      on: {
        keydown: (event, { el, key, api }) => {
          if (el) api.keydownDismiss(event, el, key)
        },
      },
    }),
  }),
  agent: {
    actions: [
      "pushAlert",
      "dismissAlert",
      "clearNonCritical",
      "undoDismiss",
      "setExpanded",
      "playDemo",
      "stopDemo",
    ],
    items: (api) =>
      api.getAlerts().map((alert) => ({
        value: alert.id,
        label: alert.title,
      })),
  },
})
