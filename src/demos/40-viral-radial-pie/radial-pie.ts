import {
  announce,
  bindDrag,
  createChange,
  createController,
  createRovingFocus,
  createTypeahead,
  createUndoStack,
  definePrimitive,
  dispatch,
  isTypeaheadKey,
  labelOf,
  matchesShortcut,
  type ChangeDetails,
  type ChangeSource,
} from "@ui-sdk/core"
import {
  clampPieOrigin,
  DEFAULT_CANVAS_HEIGHT,
  DEFAULT_CANVAS_WIDTH,
  foldArtboardOperations,
  getCommandSpec,
  isCommandActiveOnArtboard,
  isPieCommandId,
  PIE_COMMANDS,
  PIE_MAX_NEEDLE_PX,
  polarToCommand,
  type ArtboardState,
  type OperationSource,
  type PieCommandId,
  type PieOperation,
} from "./data"
import {
  playBloomSound,
  playCancelSound,
  playCommitSound,
  playDetentSound,
  playRewindSound,
} from "./sound"

export type RadialPieReason =
  | "pie-flick"
  | "item-press"
  | "trigger-press"
  | "keyboard-open"
  | "outside-press"
  | "escape-key"
  | "drag-cancel"
  | "undo"
  | "redo"
  | "undo-source"
  | "reset"
  | "demo-start"
  | "demo-stop"
  | "imperative"

export type RadialPieCommandEvent = {
  readonly command: PieCommandId
  readonly source: OperationSource
  readonly operation: PieOperation
  readonly artboard: ArtboardState
}

export type RadialPieController = {
  openMenu: (options?: {
    x?: number
    y?: number
    reason?: RadialPieReason
    event?: Event
  }) => boolean
  closeMenu: (options?: { reason?: RadialPieReason; event?: Event }) => boolean
  applyCommand: (
    command: string,
    options?: {
      reason?: RadialPieReason
      event?: Event
      source?: OperationSource
    }
  ) => boolean
  undo: (options?: { event?: Event }) => boolean
  redo: (options?: { event?: Event }) => boolean
  undoBySource: (
    source?: OperationSource,
    options?: { event?: Event }
  ) => number
  resetArtboard: (options?: {
    event?: Event
    source?: OperationSource
    clearHistory?: boolean
  }) => boolean
  playDemo: (options?: { reason?: RadialPieReason; event?: Event }) => boolean
  stopDemo: (options?: { reason?: RadialPieReason; event?: Event }) => boolean
  openDemoAt: (xPct: number, yPct: number) => void
  aimDemoPolar: (dx: number, dy: number) => void
  commitDemoCommand: (command: PieCommandId) => boolean
  getArtboard: () => ArtboardState
  getOperations: () => readonly PieOperation[]
}

export function createRadialPieController() {
  return createController<RadialPieController>()
}

export type RadialPieOptions = {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (
    open: boolean,
    details: ChangeDetails<RadialPieReason>
  ) => void
  operations?: readonly PieOperation[]
  defaultOperations?: readonly PieOperation[]
  onOperationsChange?: (
    operations: readonly PieOperation[],
    details: ChangeDetails<RadialPieReason>
  ) => void
  playing?: boolean
  defaultPlaying?: boolean
  onPlayingChange?: (
    playing: boolean,
    details: ChangeDetails<RadialPieReason>
  ) => void
  onCommandApplied?: (
    payload: RadialPieCommandEvent,
    details: ChangeDetails<RadialPieReason>
  ) => void
  disabled?: boolean
  controller?: ReturnType<typeof createRadialPieController>
}

export type RadialPieState = {
  open: boolean
  dragging: boolean
  armed: boolean
  canceling: boolean
  pieX: number
  pieY: number
  needleAngleDeg: number
  needleLen: number
  tetherLen: number
  activeCommand: PieCommandId | null
  focusedWedge: string | null
  lastCommand: PieCommandId | null
  lastCommitCommand: PieCommandId | null
  lastCommitSource: OperationSource | null
  operations: readonly PieOperation[]
  artboard: ArtboardState
  canUndo: boolean
  canRedo: boolean
  userOpCount: number
  agentOpCount: number
  revertedAgentCount: number
  playing: boolean
  commitPulse: number
  disabled: boolean
}

type WedgeProps = {
  value: PieCommandId
  index: number
}

function cloneOperations(ops: readonly PieOperation[]): PieOperation[] {
  return ops.map((op) => ({ ...op }))
}

function countOperationMetrics(ops: readonly PieOperation[]) {
  let userOpCount = 0
  let agentOpCount = 0
  let revertedAgentCount = 0
  for (const op of ops) {
    if (op.source === "agent") {
      if (op.reverted) revertedAgentCount += 1
      else agentOpCount += 1
    } else if (!op.reverted) {
      userOpCount += 1
    }
  }
  return { userOpCount, agentOpCount, revertedAgentCount }
}

const IGNORE_CANVAS_DOWN_SELECTOR =
  '[data-slot="radial-pie-menu"], [data-slot="radial-pie-trigger"], [data-no-pie], [data-orbit-surface], [role="slider"], button, a, input'

export const radialPie = definePrimitive({
  name: "radial-pie",
  options: {
    open: "boolean",
    defaultOpen: "boolean",
    onOpenChange: "callback",
    operations: "value",
    defaultOperations: "value",
    onOperationsChange: "callback",
    playing: "boolean",
    defaultPlaying: "boolean",
    onPlayingChange: "callback",
    onCommandApplied: "callback",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["open", "operations", "playing"],
  state: (options: RadialPieOptions): RadialPieState => {
    const initialOps = cloneOperations(
      options.operations ?? options.defaultOperations ?? []
    )
    const metrics = countOperationMetrics(initialOps)
    return {
      open: options.open ?? options.defaultOpen ?? false,
      dragging: false,
      armed: false,
      canceling: false,
      pieX: Math.round(DEFAULT_CANVAS_WIDTH / 2),
      pieY: Math.round(DEFAULT_CANVAS_HEIGHT / 2),
      needleAngleDeg: -90,
      needleLen: 0,
      tetherLen: 0,
      activeCommand: null,
      focusedWedge: null,
      lastCommand: initialOps.at(-1)?.command ?? null,
      lastCommitCommand: null,
      lastCommitSource: null,
      operations: initialOps,
      artboard: foldArtboardOperations(initialOps),
      canUndo: false,
      canRedo: false,
      userOpCount: metrics.userOpCount,
      agentOpCount: metrics.agentOpCount,
      revertedAgentCount: metrics.revertedAgentCount,
      playing: options.playing ?? options.defaultPlaying ?? false,
      commitPulse: 0,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => {
    const next: Partial<RadialPieState> = {}
    if (options.open !== undefined) {
      next.open = options.open
    }
    if (options.operations !== undefined) {
      const cloned = cloneOperations(options.operations)
      const metrics = countOperationMetrics(cloned)
      next.operations = cloned
      next.artboard = foldArtboardOperations(cloned)
      next.userOpCount = metrics.userOpCount
      next.agentOpCount = metrics.agentOpCount
      next.revertedAgentCount = metrics.revertedAgentCount
    }
    if (options.playing !== undefined) {
      next.playing = options.playing
    }
    if (options.disabled !== undefined) {
      next.disabled = options.disabled
    }
    return next
  },
  api: (context) => {
    const change = createChange(context)
    const store = context.store
    const undoStack = createUndoStack<readonly PieOperation[]>(
      cloneOperations(store.get().operations),
      { limit: 120 }
    )

    let opSeq = store.get().operations.length
    let activeDragCleanup: (() => void) | null = null
    let lastReturnFocus: "canvas" | "trigger" = "canvas"
    let lastPointerOnCanvas: { x: number; y: number } | null = null
    let keyboardNav = false
    const lastPosCache = { pieX: NaN, pieY: NaN, commitAngleDeg: NaN }
    const typeahead = createTypeahead()

    const roving = createRovingFocus<RadialPieState, WedgeProps>(context, {
      slot: "wedge",
      key: "focusedWedge",
      orientation: () => "both",
      loop: () => true,
      remember: false,
      preferred: (item) => {
        const active = store.get().activeCommand
        return active ? item.key === active : item.key === PIE_COMMANDS[0].id
      },
    })

    const getCanvasDimensions = (): {
      width: number
      height: number
      left: number
      top: number
    } => {
      const canvasEl = context.element("canvas")
      if (!canvasEl) {
        return {
          width: DEFAULT_CANVAS_WIDTH,
          height: DEFAULT_CANVAS_HEIGHT,
          left: 0,
          top: 0,
        }
      }
      const rect = canvasEl.getBoundingClientRect()
      if (rect.width > 10 && rect.height > 10) {
        return {
          width: rect.width,
          height: rect.height,
          left: rect.left,
          top: rect.top,
        }
      }
      return {
        width: DEFAULT_CANVAS_WIDTH,
        height: DEFAULT_CANVAS_HEIGHT,
        left: 0,
        top: 0,
      }
    }

    const setKeyboardNav = (active: boolean) => {
      keyboardNav = active
      const menuEl = context.element("menu")
      if (!menuEl) return
      if (active) menuEl.setAttribute("data-keyboard-focus", "")
      else menuEl.removeAttribute("data-keyboard-focus")
    }

    const writePieCssVars = (params?: {
      pieX?: number
      pieY?: number
      needleAngleDeg?: number
      needleLen?: number
      tetherLen?: number
      activeCommand?: PieCommandId | null
      commitAngleDeg?: number
    }) => {
      const state = store.get()
      const pieX = params?.pieX ?? state.pieX
      const pieY = params?.pieY ?? state.pieY
      const needleAngleDeg = params?.needleAngleDeg ?? state.needleAngleDeg
      const needleLen = params?.needleLen ?? state.needleLen
      const tetherLen = params?.tetherLen ?? state.tetherLen
      const activeCmd =
        params && "activeCommand" in params
          ? params.activeCommand
          : state.activeCommand

      const pullRad = (needleAngleDeg * Math.PI) / 180
      const pullMag = activeCmd ? 7 : 0
      const pullX = (Math.cos(pullRad) * pullMag).toFixed(1)
      const pullY = (Math.sin(pullRad) * pullMag).toFixed(1)

      const menuEl = context.element("menu")
      if (menuEl) {
        menuEl.style.setProperty("--pie-x", `${pieX}px`)
        menuEl.style.setProperty("--pie-y", `${pieY}px`)
        menuEl.style.setProperty("--needle-angle", `${needleAngleDeg.toFixed(1)}deg`)
        menuEl.style.setProperty("--needle-len", `${needleLen.toFixed(1)}px`)
        menuEl.style.setProperty("--tether-len", `${tetherLen.toFixed(1)}px`)
        menuEl.style.setProperty("--pull-x", `${pullX}px`)
        menuEl.style.setProperty("--pull-y", `${pullY}px`)
      }

      const posChanged =
        pieX !== lastPosCache.pieX ||
        pieY !== lastPosCache.pieY ||
        (params?.commitAngleDeg !== undefined &&
          params.commitAngleDeg !== lastPosCache.commitAngleDeg)

      if (posChanged) {
        lastPosCache.pieX = pieX
        lastPosCache.pieY = pieY
        if (params?.commitAngleDeg !== undefined) {
          lastPosCache.commitAngleDeg = params.commitAngleDeg
        }
        const rootEl = context.element("root")
        if (rootEl) {
          rootEl.style.setProperty("--pie-x", `${pieX}px`)
          rootEl.style.setProperty("--pie-y", `${pieY}px`)
          if (params?.commitAngleDeg !== undefined) {
            rootEl.style.setProperty(
              "--commit-angle",
              `${params.commitAngleDeg.toFixed(1)}deg`
            )
          }
        }
      }
    }

    const resolveOperationSource = (
      reason: RadialPieReason,
      event?: Event,
      explicit?: OperationSource
    ): OperationSource => {
      if (explicit) return explicit
      const probe: { source: ChangeSource } = { source: "programmatic" }
      dispatch(
        {
          options: () => ({
            onSourceProbe: (
              _value: unknown,
              details: ChangeDetails<string>
            ) => {
              probe.source = details.source
            },
          }),
        },
        "onSourceProbe",
        reason,
        { reason, event }
      )
      return probe.source === "agent" ? "agent" : "user"
    }

    const syncHistoryState = (
      ops: readonly PieOperation[],
      extra?: Partial<RadialPieState>
    ) => {
      const metrics = countOperationMetrics(ops)
      store.set({
        operations: ops,
        artboard: foldArtboardOperations(ops),
        canUndo: undoStack.canUndo(),
        canRedo: undoStack.canRedo(),
        userOpCount: metrics.userOpCount,
        agentOpCount: metrics.agentOpCount,
        revertedAgentCount: metrics.revertedAgentCount,
        ...extra,
      })
    }

    const cancelActiveDrag = () => {
      activeDragCleanup?.()
      activeDragCleanup = null
    }

    context.onDestroy(() => {
      cancelActiveDrag()
    })

    const restoreFocusAfterClose = () => {
      const target =
        lastReturnFocus === "trigger"
          ? context.element("trigger") ?? context.element("canvas")
          : context.element("canvas") ?? context.element("trigger")
      if (target && target.isConnected) {
        target.focus({ preventScroll: true })
      }
    }

    const getSmartOpenOrigin = (
      dims: { width: number; height: number },
      usePointerOrigin: boolean
    ): { x: number; y: number } => {
      if (usePointerOrigin && lastPointerOnCanvas) {
        const dx = Math.abs(lastPointerOnCanvas.x - dims.width / 2)
        const dy = Math.abs(lastPointerOnCanvas.y - dims.height / 2)
        const clearOfHud = lastPointerOnCanvas.y > 145 && lastPointerOnCanvas.y < dims.height - 135
        if (clearOfHud && (dx > 155 || dy > 125)) {
          return lastPointerOnCanvas
        }
      }
      if (dims.width >= 760) {
        return {
          x: Math.round(dims.width * 0.23),
          y: Math.round(dims.height * 0.54),
        }
      }
      return {
        x: Math.round(dims.width / 2),
        y: Math.round(dims.height / 2),
      }
    }

    const openMenu = (options?: {
      x?: number
      y?: number
      reason?: RadialPieReason
      event?: Event
      dragging?: boolean
      focusWedge?: boolean
      returnTo?: "canvas" | "trigger"
      usePointerOrigin?: boolean
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const dims = getCanvasDimensions()
      const fallbackOrigin = getSmartOpenOrigin(
        dims,
        options?.usePointerOrigin ?? false
      )
      const rawX = options?.x ?? fallbackOrigin.x
      const rawY = options?.y ?? fallbackOrigin.y
      const clamped = clampPieOrigin(rawX, rawY, dims.width, dims.height)
      if (options?.returnTo) {
        lastReturnFocus = options.returnTo
      }

      const initialCmd = options?.dragging ? null : PIE_COMMANDS[0].id
      const initialAngle = options?.dragging ? -90 : PIE_COMMANDS[0].angleDeg
      const initialNeedleLen = options?.dragging ? 0 : 72

      // Write --pie-x/--pie-y before mounting menu so the bloom opens at exact coordinates on frame 0.
      writePieCssVars({
        pieX: clamped.x,
        pieY: clamped.y,
        needleAngleDeg: initialAngle,
        needleLen: initialNeedleLen,
        tetherLen: initialNeedleLen,
        activeCommand: initialCmd,
      })

      store.set({
        pieX: clamped.x,
        pieY: clamped.y,
        dragging: Boolean(options?.dragging),
        armed: Boolean(initialCmd),
        canceling: false,
        activeCommand: initialCmd,
        needleAngleDeg: initialAngle,
        needleLen: initialNeedleLen,
        tetherLen: initialNeedleLen,
      })

      const reason = options?.reason ?? "imperative"
      const ok = change("open", true, { reason, event: options?.event })
      if (!ok) return false

      setKeyboardNav(reason === "keyboard-open")
      if (options?.focusWedge) {
        roving.focus(PIE_COMMANDS[0].id)
      }
      playBloomSound()
      announce("Radial pie menu opened with 8 vector commands.")
      return true
    }

    const closeMenu = (options?: {
      reason?: RadialPieReason
      event?: Event
      restoreFocus?: boolean
    }): boolean => {
      cancelActiveDrag()
      typeahead.reset()
      const state = store.get()
      if (!state.open && !state.dragging) return false

      store.set({
        dragging: false,
        armed: false,
        canceling: false,
        activeCommand: null,
        needleLen: 0,
        tetherLen: 0,
      })
      writePieCssVars({
        needleLen: 0,
        tetherLen: 0,
        activeCommand: null,
      })

      const reason = options?.reason ?? "imperative"
      const ok = change("open", false, { reason, event: options?.event })
      if (ok && options?.restoreFocus) {
        restoreFocusAfterClose()
      }
      if (reason === "drag-cancel" || reason === "escape-key") {
        playCancelSound()
      }
      return ok
    }

    const aimAtCommand = (command: PieCommandId | null) => {
      const prev = store.get().activeCommand
      if (!command) {
        store.set({
          activeCommand: null,
          armed: false,
          needleLen: 0,
          tetherLen: 0,
        })
        writePieCssVars({ activeCommand: null, needleLen: 0, tetherLen: 0 })
        return
      }
      const spec = getCommandSpec(command)
      if (prev !== spec.id) {
        playDetentSound(spec.index)
      }
      store.set({
        activeCommand: spec.id,
        armed: true,
        canceling: false,
        needleAngleDeg: spec.angleDeg,
        needleLen: 82,
        tetherLen: 82,
      })
      writePieCssVars({
        activeCommand: spec.id,
        needleAngleDeg: spec.angleDeg,
        needleLen: 82,
        tetherLen: 82,
      })
    }

    const applyCommand = (
      rawCommand: string,
      options?: {
        reason?: RadialPieReason
        event?: Event
        source?: OperationSource
      }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (!isPieCommandId(rawCommand)) {
        throw new Error(
          `Unknown radial pie command "${rawCommand}". Expected one of: ${PIE_COMMANDS.map((c) => c.id).join(", ")}.`
        )
      }
      const spec = getCommandSpec(rawCommand)
      const reason = options?.reason ?? "imperative"
      const opSource = resolveOperationSource(
        reason,
        options?.event,
        options?.source
      )
      opSeq += 1
      const operation: PieOperation = {
        id: `op-${opSeq}`,
        command: spec.id,
        label: spec.label,
        source: opSource,
        reverted: false,
      }
      const nextOps = [...cloneOperations(store.get().operations), operation]
      const ok = change("operations", nextOps, {
        reason,
        event: options?.event,
      })
      if (!ok) return false

      undoStack.record(cloneOperations(nextOps))
      const nextArtboard = foldArtboardOperations(nextOps)
      writePieCssVars({ commitAngleDeg: spec.angleDeg })
      syncHistoryState(nextOps, {
        lastCommand: spec.id,
        lastCommitCommand: spec.id,
        lastCommitSource: opSource,
        commitPulse: store.get().commitPulse + 1,
      })

      playCommitSound(opSource)

      dispatch(
        context,
        "onCommandApplied",
        {
          command: spec.id,
          source: opSource,
          operation,
          artboard: nextArtboard,
        },
        { reason, event: options?.event }
      )
      announce(
        `${opSource === "agent" ? "Agent" : "Applied"} ${spec.label}.`
      )
      return true
    }

    const undo = (options?: { event?: Event }): boolean => {
      if (store.get().disabled) return false
      const prev = undoStack.undo()
      if (!prev) return false
      const cloned = cloneOperations(prev)
      const ok = change("operations", cloned, {
        reason: "undo",
        event: options?.event,
      })
      if (!ok) return false
      syncHistoryState(cloned, {
        lastCommand: cloned.filter((o) => !o.reverted).at(-1)?.command ?? null,
      })
      playCancelSound()
      announce("Stepped back one radial edit.")
      return true
    }

    const redo = (options?: { event?: Event }): boolean => {
      if (store.get().disabled) return false
      const next = undoStack.redo()
      if (!next) return false
      const cloned = cloneOperations(next)
      const ok = change("operations", cloned, {
        reason: "redo",
        event: options?.event,
      })
      if (!ok) return false
      syncHistoryState(cloned, {
        lastCommand: cloned.filter((o) => !o.reverted).at(-1)?.command ?? null,
      })
      playBloomSound()
      announce("Stepped forward one radial edit.")
      return true
    }

    const undoBySource = (
      source: OperationSource = "agent",
      options?: { event?: Event }
    ): number => {
      const state = store.get()
      if (state.disabled) return 0
      const targetCount = state.operations.filter(
        (op) => op.source === source && !op.reverted
      ).length
      if (targetCount === 0) return 0

      const nextOps = state.operations.map((op) =>
        op.source === source && !op.reverted
          ? { ...op, reverted: true }
          : { ...op }
      )
      const ok = change("operations", nextOps, {
        reason: "undo-source",
        event: options?.event,
      })
      if (!ok) return 0

      undoStack.record(cloneOperations(nextOps))
      const preservedOther = nextOps.filter(
        (op) => op.source !== source && !op.reverted
      ).length
      syncHistoryState(nextOps, {
        lastCommand: nextOps.filter((o) => !o.reverted).at(-1)?.command ?? null,
        commitPulse: store.get().commitPulse + 1,
      })
      playRewindSound()
      announce(
        `Rewound ${targetCount} ${source} edit${targetCount === 1 ? "" : "s"}, keeping ${preservedOther} ${source === "agent" ? "human" : "agent"} edit${preservedOther === 1 ? "" : "s"}.`
      )
      return targetCount
    }

    const resetArtboard = (options?: {
      event?: Event
      source?: OperationSource
      clearHistory?: boolean
    }): boolean => {
      if (store.get().disabled) return false
      if (options?.clearHistory) {
        const empty: PieOperation[] = []
        const ok = change("operations", empty, {
          reason: "reset",
          event: options?.event,
        })
        if (!ok) return false
        undoStack.reset([])
        syncHistoryState(empty, {
          lastCommand: null,
          lastCommitCommand: null,
          lastCommitSource: null,
        })
        announce("Artboard cleared to studio baseline.")
        return true
      }
      return applyCommand("reset", {
        reason: "reset",
        event: options?.event,
        source: options?.source,
      })
    }

    const playDemo = (options?: {
      reason?: RadialPieReason
      event?: Event
    }): boolean => {
      if (store.get().disabled) return false
      return change("playing", true, {
        reason: options?.reason ?? "demo-start",
        event: options?.event,
      })
    }

    const stopDemo = (options?: {
      reason?: RadialPieReason
      event?: Event
    }): boolean => {
      if (store.get().open) {
        closeMenu({ reason: "demo-stop", event: options?.event })
      }
      return change("playing", false, {
        reason: options?.reason ?? "demo-stop",
        event: options?.event,
      })
    }

    const openDemoAt = (xPct: number, yPct: number) => {
      const dims = getCanvasDimensions()
      openMenu({
        x: dims.width * xPct,
        y: dims.height * yPct,
        reason: "demo-start",
        dragging: true,
        focusWedge: false,
      })
    }

    const aimDemoPolar = (dx: number, dy: number) => {
      const prev = store.get().activeCommand
      const polar = polarToCommand(dx, dy)
      const activeId = polar.command?.id ?? null
      if (polar.command && activeId !== prev) {
        playDetentSound(polar.command.index)
      }
      const tetherLen = Math.min(180, polar.distance)
      store.set({
        activeCommand: activeId,
        armed: Boolean(activeId),
        canceling: false,
        needleAngleDeg: polar.angleDeg,
        needleLen: Math.min(PIE_MAX_NEEDLE_PX, polar.needleLen),
        tetherLen,
      })
      writePieCssVars({
        activeCommand: activeId,
        needleAngleDeg: polar.angleDeg,
        needleLen: Math.min(PIE_MAX_NEEDLE_PX, polar.needleLen),
        tetherLen,
      })
    }

    const commitDemoCommand = (command: PieCommandId): boolean => {
      const ok = applyCommand(command, {
        reason: "pie-flick",
        source: "user",
      })
      closeMenu({ reason: "pie-flick" })
      return ok
    }

    const startCanvasPointerFlick = (el: HTMLElement, event: PointerEvent) => {
      if (store.get().disabled) return
      if (event.button !== 0) return
      const target = event.target as HTMLElement | null
      if (target && target.closest(IGNORE_CANVAS_DOWN_SELECTOR)) {
        return
      }

      if (store.get().open && !store.get().dragging) {
        closeMenu({
          reason: "outside-press",
          event,
          restoreFocus: false,
        })
        return
      }

      cancelActiveDrag()
      const dims = getCanvasDimensions()
      const rawX = event.clientX - dims.left
      const rawY = event.clientY - dims.top
      const downClientX = event.clientX
      const downClientY = event.clientY
      const startedAt = Date.now()
      let hadArmed = false

      const opened = openMenu({
        x: rawX,
        y: rawY,
        reason: "trigger-press",
        event,
        dragging: true,
        focusWedge: false,
        returnTo: "canvas",
      })
      if (!opened) return

      activeDragCleanup = bindDrag(el, event, {
        threshold: 0,
        cancelOnEscape: true,
        onMove: (sample) => {
          const prevCmd = store.get().activeCommand
          const dx = sample.x - downClientX
          const dy = sample.y - downClientY
          const polar = polarToCommand(dx, dy)
          if (polar.command) {
            hadArmed = true
          }
          const nextCmd = polar.command?.id ?? null
          if (polar.command && nextCmd !== prevCmd) {
            playDetentSound(polar.command.index)
          } else if (!nextCmd && prevCmd) {
            playCancelSound()
          }
          const tetherLen = Math.min(185, polar.distance)
          store.set({
            activeCommand: nextCmd,
            armed: Boolean(nextCmd),
            canceling: hadArmed && !nextCmd,
            needleAngleDeg: polar.angleDeg,
            needleLen: polar.needleLen,
            tetherLen,
          })
          writePieCssVars({
            activeCommand: nextCmd,
            needleAngleDeg: polar.angleDeg,
            needleLen: polar.needleLen,
            tetherLen,
          })
        },
        onEnd: (endEvent, canceled) => {
          activeDragCleanup = null
          const current = store.get()
          store.set({ dragging: false, canceling: false })

          if (canceled) {
            closeMenu({
              reason: "escape-key",
              event: endEvent,
              restoreFocus: true,
            })
            return
          }

          if (current.activeCommand) {
            const cmd = current.activeCommand
            applyCommand(cmd, { reason: "pie-flick", event: endEvent })
            closeMenu({
              reason: "pie-flick",
              event: endEvent,
              restoreFocus: false,
            })
            return
          }

          if (hadArmed) {
            closeMenu({
              reason: "drag-cancel",
              event: endEvent,
              restoreFocus: false,
            })
            return
          }

          if (Date.now() - startedAt < 420) {
            aimAtCommand(PIE_COMMANDS[0].id)
            roving.focus(PIE_COMMANDS[0].id)
            return
          }

          closeMenu({
            reason: "drag-cancel",
            event: endEvent,
            restoreFocus: false,
          })
        },
      })
    }

    const handleCanvasKeydown = (
      event: KeyboardEvent,
      el: HTMLElement | undefined
    ) => {
      if (store.get().disabled) return
      if (
        matchesShortcut(event, "mod+shift+z") ||
        matchesShortcut(event, "mod+y")
      ) {
        event.preventDefault()
        redo({ event })
        return
      }
      if (matchesShortcut(event, "mod+z")) {
        event.preventDefault()
        undo({ event })
        return
      }
      if (event.key === "Escape" && store.get().open) {
        event.preventDefault()
        closeMenu({ reason: "escape-key", event, restoreFocus: true })
        return
      }
      if (
        (event.key === " " || event.key === "Spacebar") &&
        event.target === el
      ) {
        event.preventDefault()
        if (event.repeat) return
        if (store.get().open) {
          closeMenu({ reason: "escape-key", event, restoreFocus: true })
        } else {
          openMenu({
            reason: "keyboard-open",
            event,
            dragging: false,
            focusWedge: true,
            returnTo: "canvas",
          })
        }
      }
    }

    const handleWedgeKeydown = (
      event: KeyboardEvent,
      el: HTMLElement,
      command: PieCommandId
    ) => {
      if (event.key === "Escape") {
        event.preventDefault()
        event.stopPropagation()
        closeMenu({ reason: "escape-key", event, restoreFocus: true })
        return
      }
      if (event.key === " " || event.key === "Spacebar") {
        event.preventDefault()
        event.stopPropagation()
        if (event.repeat) return
        closeMenu({ reason: "escape-key", event, restoreFocus: true })
        return
      }
      if (event.key === "Enter") {
        event.preventDefault()
        event.stopPropagation()
        if (event.repeat) return
        applyCommand(command, { reason: "item-press", event })
        closeMenu({ reason: "item-press", event, restoreFocus: true })
        return
      }
      if (
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        event.key >= "1" &&
        event.key <= "8"
      ) {
        const idx = Number(event.key) - 1
        const quickSpec = PIE_COMMANDS[idx]
        if (quickSpec) {
          event.preventDefault()
          event.stopPropagation()
          applyCommand(quickSpec.id, { reason: "item-press", event })
          closeMenu({ reason: "item-press", event, restoreFocus: true })
          return
        }
      }
      const moved = roving.keydown(event, el)
      if (moved && isPieCommandId(moved.key)) {
        typeahead.reset()
        setKeyboardNav(true)
        aimAtCommand(moved.key)
        return
      }
      if (isTypeaheadKey(event)) {
        const items = roving.items()
        const currentIndex = items.findIndex((item) => item.el === el)
        const labels = items.map(
          (item) => item.el.getAttribute("aria-label") || labelOf(item.el)
        )
        const matchIndex = typeahead(event.key, labels, currentIndex)
        if (matchIndex !== -1) {
          event.preventDefault()
          const target = items[matchIndex]
          roving.focus(target.key)
          if (isPieCommandId(target.key)) {
            aimAtCommand(target.key)
          }
        }
      }
    }

    const recordCanvasPointer = (x: number, y: number) => {
      lastPointerOnCanvas = { x, y }
    }

    const clearCanvasPointer = () => {
      lastPointerOnCanvas = null
    }

    const syncWedgeHover = (command: PieCommandId) => {
      setKeyboardNav(false)
      aimAtCommand(command)
      const menuEl = context.element("menu")
      if (menuEl && menuEl.contains(document.activeElement)) {
        roving.focus(command)
      }
    }

    const handleGlobalSpace = (event: KeyboardEvent, rootEl: HTMLElement) => {
      if (store.get().disabled) return
      if (event.key !== " " && event.key !== "Spacebar") return
      if (event.metaKey || event.ctrlKey || event.altKey) return

      const target = event.target as HTMLElement | null
      if (
        target &&
        (target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target instanceof HTMLSelectElement ||
          target.isContentEditable)
      ) {
        return
      }
      if (target?.closest('[role="dialog"], [role="alertdialog"]')) {
        return
      }

      const triggerEl = context.element("trigger")
      const insideRoot = Boolean(target && rootEl.contains(target))
      const onPageRoot =
        !target || target === document.body || target === document.documentElement

      if (!insideRoot && !onPageRoot) {
        return
      }

      if (target?.closest('[role="slider"]')) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
      if (event.repeat) return

      const state = store.get()
      if (state.playing) {
        stopDemo({ reason: "demo-stop", event })
      }
      if (store.get().open) {
        closeMenu({ reason: "escape-key", event, restoreFocus: true })
        return
      }
      openMenu({
        reason: "keyboard-open",
        event,
        dragging: false,
        focusWedge: true,
        returnTo: target === triggerEl ? "trigger" : "canvas",
        usePointerOrigin: true,
      })
    }

    const api = {
      roving,
      openMenu,
      closeMenu,
      applyCommand,
      undo,
      redo,
      undoBySource,
      resetArtboard,
      playDemo,
      stopDemo,
      openDemoAt,
      aimDemoPolar,
      commitDemoCommand,
      aimAtCommand,
      syncWedgeHover,
      recordCanvasPointer,
      clearCanvasPointer,
      handleGlobalSpace,
      writePieCssVars,
      startCanvasPointerFlick,
      handleCanvasKeydown,
      handleWedgeKeydown,
      getArtboard: () => store.get().artboard,
      getOperations: () => store.get().operations,
    }

    return api
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      state: (state) => ({
        open: state.open,
        dragging: state.dragging,
        armed: state.armed,
        canceling: state.canceling,
        activeCommand: state.activeCommand,
        lastCommand: state.lastCommand,
        lastCommitCommand: state.lastCommitCommand,
        lastCommitSource: state.lastCommitSource,
        needleAngleDeg: state.needleAngleDeg,
        artboard: state.artboard,
        operations: state.operations,
        canUndo: state.canUndo,
        canRedo: state.canRedo,
        userOpCount: state.userOpCount,
        agentOpCount: state.agentOpCount,
        revertedAgentCount: state.revertedAgentCount,
        playing: state.playing,
        commitPulse: state.commitPulse,
        pieX: state.pieX,
        pieY: state.pieY,
      }),
      attrs: (state) => ({
        "data-open": state.open ? "" : undefined,
        "data-dragging": state.dragging ? "" : undefined,
        "data-armed": state.armed ? "" : undefined,
        "data-canceling": state.canceling ? "" : undefined,
        "data-active-command": state.activeCommand ?? undefined,
        "data-playing": state.playing ? "" : undefined,
        "data-wireframe": state.artboard.wireframe ? "" : undefined,
        "data-extruded": state.artboard.extruded ? "" : undefined,
        "data-accent": state.artboard.accentOrange ? "" : undefined,
        "data-mirror": state.artboard.mirrorX ? "" : undefined,
        "data-grid": state.artboard.gridSnap ? "coarse" : "fine",
        "data-orbit": String(state.artboard.cloneOrbit),
        "data-disabled": state.disabled ? "" : undefined,
      }),
      bind: (el, { api, store }) => {
        api.writePieCssVars()
        const onDocPointerDown = (event: PointerEvent) => {
          const state = store.get()
          if (!state.open || state.dragging) return
          const target = event.target as HTMLElement | null
          if (!target) return
          if (
            target.closest(
              '[data-slot="radial-pie-menu"], [data-slot="radial-pie-trigger"]'
            )
          ) {
            return
          }
          if (
            el.contains(target) &&
            !target.closest(IGNORE_CANVAS_DOWN_SELECTOR)
          ) {
            return
          }
          api.closeMenu({ reason: "outside-press", event })
        }
        const onDocKeydown = (event: KeyboardEvent) => {
          if (event.key === "Escape") {
            const state = store.get()
            if (!state.open || state.dragging) return
            api.closeMenu({ reason: "escape-key", event, restoreFocus: true })
            return
          }
          if (event.key === " " || event.key === "Spacebar") {
            api.handleGlobalSpace(event, el)
          }
        }
        document.addEventListener("pointerdown", onDocPointerDown, true)
        document.addEventListener("keydown", onDocKeydown, true)
        return () => {
          document.removeEventListener("pointerdown", onDocPointerDown, true)
          document.removeEventListener("keydown", onDocKeydown, true)
        }
      },
    }),

    canvas: slot({
      role: "group",
      attrs: (state) => ({
        tabindex: state.disabled ? undefined : "0",
        "data-open": state.open ? "" : undefined,
        "data-dragging": state.dragging ? "" : undefined,
        "data-grid": state.artboard.gridSnap ? "coarse" : "fine",
        "data-wireframe": state.artboard.wireframe ? "" : undefined,
        "data-preview": state.open && state.activeCommand ? state.activeCommand : undefined,
      }),
      on: {
        pointerdown: (event, { el, api }) => {
          if (!el) return
          api.startCanvasPointerFlick(el, event)
        },
        pointermove: (event, { el, api }) => {
          if (!el) return
          const target = event.target as HTMLElement | null
          if (target?.closest(IGNORE_CANVAS_DOWN_SELECTOR)) {
            return
          }
          const rect = el.getBoundingClientRect()
          if (rect.width > 10 && rect.height > 10) {
            api.recordCanvasPointer(
              event.clientX - rect.left,
              event.clientY - rect.top
            )
          }
        },
        pointerleave: (_event, { api }) => {
          api.clearCanvasPointer()
        },
        keydown: (event, { el, api }) => {
          api.handleCanvasKeydown(event, el)
        },
      },
      bind: (el, { api }) => {
        api.writePieCssVars()
        if (keyboardNav) {
          el.setAttribute("data-keyboard-focus", "")
        }
      },
    }),

    trigger: slot({
      role: "button",
      focus: "native",
      attrs: (state, { id }) => ({
        type: "button",
        "aria-haspopup": "menu",
        "aria-expanded": state.open ? "true" : "false",
        "aria-controls": `${id}-menu`,
        "data-open": state.open ? "" : undefined,
        disabled: state.disabled ? "" : undefined,
      }),
      press: ({ api, store }, event) => {
        if (store.get().open) {
          api.closeMenu({
            reason: "trigger-press",
            event,
            restoreFocus: true,
          })
        } else {
          api.openMenu({
            reason: "trigger-press",
            event,
            dragging: false,
            focusWedge: true,
            returnTo: "trigger",
          })
        }
      },
    }),

    menu: slot({
      role: "menu",
      present: (state) => state.open,
      state: (state) => ({
        open: state.open,
        dragging: state.dragging,
        armed: state.armed,
        canceling: state.canceling,
        needleAngleDeg: state.needleAngleDeg,
        activeCommand: state.activeCommand,
        artboard: state.artboard,
        pieX: state.pieX,
        pieY: state.pieY,
      }),
      keys: [
        "ArrowRight",
        "ArrowDown",
        "ArrowLeft",
        "ArrowUp",
        "Home",
        "End",
        "Escape",
        "typeahead",
      ],
      attrs: (state, { id }) => {
        const activeIndex = state.activeCommand
          ? getCommandSpec(state.activeCommand).index
          : -1
        return {
          id: `${id}-menu`,
          "aria-label": "Radial Pie Commands",
          "data-open": state.open ? "" : undefined,
          "data-dragging": state.dragging ? "" : undefined,
          "data-armed": state.armed ? "" : undefined,
          "data-canceling": state.canceling ? "" : undefined,
          "data-active-command": state.activeCommand ?? undefined,
          "data-active-index":
            activeIndex >= 0 ? String(activeIndex) : undefined,
        }
      },
      on: {
        keydown: (event, { api }) => {
          if (event.key === "Escape") {
            event.preventDefault()
            api.closeMenu({ reason: "escape-key", event, restoreFocus: true })
          }
        },
      },
      bind: (el, { api }) => {
        api.writePieCssVars()
        if (keyboardNav) {
          el.setAttribute("data-keyboard-focus", "")
        }
      },
    }),

    wedge: slot<WedgeProps>({
      props: {
        value: "string",
        index: "number",
      },
      role: "menuitem",
      focus: "roving",
      attrs: (state, part) => ({
        type: "button",
        tabindex: part.api.roving.tabIndex(state, part),
        "data-command": part.props.value,
        "data-index": String(part.props.index),
        "data-active":
          state.activeCommand === part.props.value ? "" : undefined,
        "data-toggled": isCommandActiveOnArtboard(
          state.artboard,
          part.props.value
        )
          ? ""
          : undefined,
        "aria-posinset": String(part.props.index + 1),
        "aria-setsize": String(PIE_COMMANDS.length),
      }),
      press: ({ api, props }, event) => {
        api.applyCommand(props.value, { reason: "item-press", event })
        api.closeMenu({ reason: "item-press", event, restoreFocus: true })
      },
      on: {
        keydown: (event, { el, api, props }) => {
          if (!el) return
          api.handleWedgeKeydown(event, el, props.value)
        },
        pointerenter: (_event, { api, store, props }) => {
          if (store.get().dragging) return
          api.syncWedgeHover(props.value)
        },
        focus: (_event, { api, props }) => {
          api.aimAtCommand(props.value)
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: {
    actions: [
      "openMenu",
      "closeMenu",
      "applyCommand",
      "undo",
      "redo",
      "undoBySource",
      "resetArtboard",
      "playDemo",
      "stopDemo",
    ],
    items: () =>
      PIE_COMMANDS.map((cmd) => ({
        value: cmd.id,
        label: cmd.label,
      })),
  },
})
