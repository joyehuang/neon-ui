import {
  announce,
  bindDrag,
  createChange,
  createController,
  createUndoStack,
  css,
  definePrimitive,
  isRTL,
  matchesShortcut,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  createForkFrame,
  DEFAULT_FRAME_INDEX,
  formatFrameNumber,
  INITIAL_FRAMES,
  PATCH_FRAME,
  REGRESSION_FRAME_ID,
  type TimelineFrame,
} from "./data"

export type ScrubberIndexReason =
  | "drag"
  | "track-press"
  | "item-press"
  | "wheel"
  | "step-key"
  | "playback"
  | "cherry-undo"
  | "fork"
  | "patch"
  | "reset"
  | "undo"
  | "redo"
  | "imperative"

export type ScrubberFramesReason =
  | "cherry-undo"
  | "fork"
  | "patch"
  | "reset"
  | "undo"
  | "redo"
  | "imperative"

export type ScrubberPlayingReason =
  | "toggle-press"
  | "end-of-tape"
  | "scrub-start"
  | "imperative"

export type TimelineBranchStatus = "main" | "cherry-pruned" | "forked" | "patched"

export type TimeScrubberSnapshot = {
  frames: TimelineFrame[]
  currentIndex: number
  revertedAgentCount: number
  forkCount: number
  branchStatus: TimelineBranchStatus
}

export type TimeScrubberController = {
  seekFrame: (
    target: number | string,
    options?: { event?: Event; reason?: ScrubberIndexReason }
  ) => boolean
  stepFrame: (delta: number, event?: Event) => boolean
  cherryUndoAgent: (event?: Event) => boolean
  forkFromFrame: (label?: string, event?: Event) => boolean
  patchRegression: (event?: Event) => boolean
  togglePlayback: (event?: Event) => boolean
  resetTimeline: (event?: Event) => boolean
  undo: (event?: Event) => boolean
  redo: (event?: Event) => boolean
  canUndo: () => boolean
  canRedo: () => boolean
}

export const createTimeScrubberController = () =>
  createController<TimeScrubberController>()

export type TimeScrubberOptions = {
  frames?: TimelineFrame[]
  defaultFrames?: TimelineFrame[]
  onFramesChange?: (
    frames: TimelineFrame[],
    details: ChangeDetails<ScrubberFramesReason>
  ) => void
  currentIndex?: number
  defaultCurrentIndex?: number
  onCurrentIndexChange?: (
    index: number,
    details: ChangeDetails<ScrubberIndexReason>
  ) => void
  playing?: boolean
  defaultPlaying?: boolean
  onPlayingChange?: (
    playing: boolean,
    details: ChangeDetails<ScrubberPlayingReason>
  ) => void
  disabled?: boolean
  controller?: TimeScrubberController
}

type TimeScrubberState = {
  frames: TimelineFrame[]
  currentIndex: number
  playing: boolean
  scrubbing: boolean
  scrubPct: number
  revertedAgentCount: number
  forkCount: number
  branchStatus: TimelineBranchStatus
  canUndo: boolean
  canRedo: boolean
  disabled: boolean
  lastActionNote: string
}

type MarkerProps = {
  value: string
}

const cloneFrames = (frames: readonly TimelineFrame[]): TimelineFrame[] =>
  frames.map((frame) => ({ ...frame, patch: { ...frame.patch } }))

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value))

const indexToPct = (index: number, length: number): number => {
  if (length <= 1) return 0
  return (clamp(index, 0, length - 1) / (length - 1)) * 100
}

export const timeScrubber = definePrimitive({
  name: "time-scrubber",
  options: {
    frames: "value",
    defaultFrames: "value",
    onFramesChange: "callback",
    currentIndex: "number",
    defaultCurrentIndex: "number",
    onCurrentIndexChange: "callback",
    playing: "boolean",
    defaultPlaying: "boolean",
    onPlayingChange: "callback",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["frames", "currentIndex", "playing"],
  state: (options: TimeScrubberOptions): TimeScrubberState => {
    const initialFrames = cloneFrames(
      options.frames ?? options.defaultFrames ?? INITIAL_FRAMES
    )
    const maxIndex = Math.max(0, initialFrames.length - 1)
    const startIdx = clamp(
      options.currentIndex ?? options.defaultCurrentIndex ?? DEFAULT_FRAME_INDEX,
      0,
      maxIndex
    )
    return {
      frames: initialFrames,
      currentIndex: startIdx,
      playing: options.playing ?? options.defaultPlaying ?? false,
      scrubbing: false,
      scrubPct: indexToPct(startIdx, initialFrames.length),
      revertedAgentCount: 0,
      forkCount: 0,
      branchStatus: "main",
      canUndo: false,
      canRedo: false,
      disabled: options.disabled ?? false,
      lastActionNote: "Ready — drag ruler, scroll wheel, or press Arrow keys.",
    }
  },
  sync: (options) => {
    const next: Partial<TimeScrubberState> = {}
    if (options.frames !== undefined) {
      next.frames = cloneFrames(options.frames)
    }
    if (options.currentIndex !== undefined) {
      next.currentIndex = options.currentIndex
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
    const store = context.store
    const change = createChange(context)

    const snapshotFromState = (s: TimeScrubberState): TimeScrubberSnapshot => ({
      frames: cloneFrames(s.frames),
      currentIndex: s.currentIndex,
      revertedAgentCount: s.revertedAgentCount,
      forkCount: s.forkCount,
      branchStatus: s.branchStatus,
    })

    const undoStack = createUndoStack<TimeScrubberSnapshot>(
      snapshotFromState(store.get()),
      { limit: 40 }
    )

    let activeScrubCleanup: (() => void) | undefined
    let activeCaptureCleanup: (() => void) | undefined

    const writeScrubCssVar = (pct: number) => {
      const clampedPct = clamp(pct, 0, 100)
      const value = `${clampedPct.toFixed(3)}%`
      const rulerEl = context.element("ruler")
      const rootEl = context.element("root")
      rulerEl?.style.setProperty("--scrub-pct", value)
      rootEl?.style.setProperty("--scrub-pct", value)
    }

    const syncUndoFlags = () => {
      store.set({
        canUndo: undoStack.canUndo(),
        canRedo: undoStack.canRedo(),
      })
    }

    const endScrubSession = () => {
      activeCaptureCleanup?.()
      activeCaptureCleanup = undefined
      activeScrubCleanup?.()
      activeScrubCleanup = undefined
      const state = store.get()
      const snappedPct = indexToPct(state.currentIndex, state.frames.length)
      if (state.scrubbing || Math.abs(state.scrubPct - snappedPct) > 0.001) {
        store.set({ scrubbing: false, scrubPct: snappedPct })
      }
      writeScrubCssVar(snappedPct)
    }

    context.onDestroy(() => {
      activeCaptureCleanup?.()
      activeScrubCleanup?.()
    })

    const setPlaying = (
      nextPlaying: boolean,
      options?: { event?: Event; reason?: ScrubberPlayingReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.playing === nextPlaying) return true
      return change("playing", nextPlaying, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const resolveTargetIndex = (
      target: number | string,
      frames: readonly TimelineFrame[]
    ): number => {
      if (frames.length === 0) return 0
      if (typeof target === "string") {
        const trimmed = target.trim()
        const byId = frames.findIndex((frame) => frame.id === trimmed)
        if (byId !== -1) return byId
        const numericMatch = trimmed.match(/^(?:f-?)?(\d+)$/i)
        if (numericMatch) {
          const num = Number(numericMatch[1])
          const byNum = frames.findIndex((frame) => frame.indexNumber === num)
          if (byNum !== -1) return byNum
        }
        const lower = trimmed.toLowerCase()
        const byLabel = frames.findIndex((frame) =>
          frame.commitLabel.toLowerCase().includes(lower)
        )
        if (byLabel !== -1) return byLabel
        return clamp(Number(trimmed) || 0, 0, frames.length - 1)
      }
      if (!Number.isFinite(target)) return store.get().currentIndex
      const rounded = Math.round(target)
      if (rounded <= 0) return 0
      const byIndexNumber = frames.findIndex((frame) => frame.indexNumber === rounded)
      if (byIndexNumber !== -1) return byIndexNumber
      return clamp(rounded - 1, 0, frames.length - 1)
    }

    const setIndex = (
      nextIndex: number,
      options?: {
        event?: Event
        reason?: ScrubberIndexReason
        continuousPct?: number
        note?: string
      }
    ): boolean => {
      const state = store.get()
      if (state.disabled || state.frames.length === 0) return false
      const clamped = clamp(Math.round(nextIndex), 0, state.frames.length - 1)
      const pct = options?.continuousPct ?? indexToPct(clamped, state.frames.length)
      writeScrubCssVar(pct)
      if (clamped === state.currentIndex) {
        if (Math.abs(state.scrubPct - pct) > 0.001) {
          store.set({ scrubPct: pct })
        }
        return true
      }
      const ok = change("currentIndex", clamped, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (ok) {
        const frame = store.get().frames[clamped]
        store.set({
          scrubPct: pct,
          lastActionNote:
            options?.note ??
            (frame
              ? `Frame ${formatFrameNumber(frame.indexNumber)} · ${frame.source.toUpperCase()} · ${frame.commitLabel}`
              : state.lastActionNote),
        })
      }
      return ok
    }

    const seekFrame = (
      target: number | string,
      options?: { event?: Event; reason?: ScrubberIndexReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled || state.frames.length === 0) return false
      const nextIndex = resolveTargetIndex(target, state.frames)
      return setIndex(nextIndex, {
        event: options?.event,
        reason: options?.reason ?? "imperative",
      })
    }

    const stepFrame = (delta: number, event?: Event): boolean => {
      const state = store.get()
      if (state.disabled || state.frames.length === 0) return false
      const target = clamp(state.currentIndex + delta, 0, state.frames.length - 1)
      if (target === state.currentIndex) return false
      const isKey = typeof KeyboardEvent !== "undefined" && event instanceof KeyboardEvent
      return setIndex(target, {
        event: isKey ? event : undefined,
        reason: isKey ? "step-key" : "imperative",
      })
    }

    const applyTimelineMutation = (
      nextSnapshot: TimeScrubberSnapshot,
      options: {
        framesReason: ScrubberFramesReason
        indexReason: ScrubberIndexReason
        note: string
        announcement: string
        event?: Event
        recordUndo?: boolean
      }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.playing) {
        setPlaying(false, { reason: "imperative", event: options.event })
      }
      const framesOk = change("frames", cloneFrames(nextSnapshot.frames), {
        reason: options.framesReason,
        event: options.event,
      })
      if (!framesOk) return false

      const clampedIndex = clamp(
        nextSnapshot.currentIndex,
        0,
        Math.max(0, nextSnapshot.frames.length - 1)
      )
      change("currentIndex", clampedIndex, {
        reason: options.indexReason,
        event: options.event,
      })

      const committedSnapshot: TimeScrubberSnapshot = {
        frames: cloneFrames(nextSnapshot.frames),
        currentIndex: clampedIndex,
        revertedAgentCount: nextSnapshot.revertedAgentCount,
        forkCount: nextSnapshot.forkCount,
        branchStatus: nextSnapshot.branchStatus,
      }

      const snappedPct = indexToPct(clampedIndex, nextSnapshot.frames.length)
      store.set({
        scrubPct: snappedPct,
        revertedAgentCount: nextSnapshot.revertedAgentCount,
        forkCount: nextSnapshot.forkCount,
        branchStatus: nextSnapshot.branchStatus,
        lastActionNote: options.note,
      })
      writeScrubCssVar(snappedPct)

      if (options.recordUndo !== false) {
        undoStack.record(committedSnapshot)
      }
      syncUndoFlags()
      announce(options.announcement)
      return true
    }

    const cherryUndoAgent = (event?: Event): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const agentFrames = state.frames.filter((frame) => frame.source === "agent")
      if (agentFrames.length === 0) return false

      const currentFrame = state.frames[state.currentIndex]
      const humanFrames = state.frames.filter((frame) => frame.source === "human")
      if (humanFrames.length === 0) return false

      let nextIndex = humanFrames.length - 1
      if (currentFrame) {
        const atOrBefore = humanFrames.reduce(
          (best, frame, idx) =>
            frame.indexNumber <= currentFrame.indexNumber ? idx : best,
          0
        )
        nextIndex = atOrBefore
      }

      const totalReverted = state.revertedAgentCount + agentFrames.length
      return applyTimelineMutation(
        {
          frames: humanFrames,
          currentIndex: nextIndex,
          revertedAgentCount: totalReverted,
          forkCount: state.forkCount,
          branchStatus: "cherry-pruned",
        },
        {
          framesReason: "cherry-undo",
          indexReason: "cherry-undo",
          note: `Cherry-reverted ${agentFrames.length} agent edits · ${humanFrames.length} human edits preserved.`,
          announcement: `Cherry-reverted ${agentFrames.length} agent edits, keeping ${humanFrames.length} human edits intact.`,
          event,
        }
      )
    }

    const forkFromFrame = (label?: string, event?: Event): boolean => {
      const state = store.get()
      if (state.disabled || state.frames.length === 0) return false

      const baseSlice = cloneFrames(state.frames.slice(0, state.currentIndex + 1))
      const anchorFrame = baseSlice[baseSlice.length - 1]
      const nextForkCount = state.forkCount + 1
      const forkFrame = createForkFrame(
        nextForkCount,
        anchorFrame.indexNumber,
        label
      )
      const nextFrames = [...baseSlice, forkFrame]
      const truncatedCount = state.frames.length - baseSlice.length

      return applyTimelineMutation(
        {
          frames: nextFrames,
          currentIndex: nextFrames.length - 1,
          revertedAgentCount: state.revertedAgentCount,
          forkCount: nextForkCount,
          branchStatus: "forked",
        },
        {
          framesReason: "fork",
          indexReason: "fork",
          note: `Forked from F${formatFrameNumber(anchorFrame.indexNumber)} (dropped ${truncatedCount} future frames) · committed "${forkFrame.commitLabel}".`,
          announcement: `Forked from frame ${anchorFrame.indexNumber} and committed ${forkFrame.commitLabel}.`,
          event,
        }
      )
    }

    const patchRegression = (event?: Event): boolean => {
      const state = store.get()
      if (state.disabled) return false

      const existingPatchIdx = state.frames.findIndex(
        (frame) => frame.id === PATCH_FRAME.id
      )
      if (existingPatchIdx !== -1) {
        return setIndex(existingPatchIdx, {
          event,
          reason: "patch",
          note: `Frame ${formatFrameNumber(PATCH_FRAME.indexNumber)} · ${PATCH_FRAME.commitLabel} already verified.`,
        })
      }

      const hasRegression = state.frames.some(
        (frame) => frame.id === REGRESSION_FRAME_ID
      )
      const baseFrames = hasRegression
        ? cloneFrames(state.frames)
        : cloneFrames(INITIAL_FRAMES)
      const nextFrames = [...baseFrames, { ...PATCH_FRAME, patch: { ...PATCH_FRAME.patch } }]

      return applyTimelineMutation(
        {
          frames: nextFrames,
          currentIndex: nextFrames.length - 1,
          revertedAgentCount: hasRegression ? state.revertedAgentCount : 0,
          forkCount: state.forkCount,
          branchStatus: "patched",
        },
        {
          framesReason: "patch",
          indexReason: "patch",
          note: `Patched Frame 08 regression · landed on Frame 13 (${PATCH_FRAME.commitLabel}).`,
          announcement: "Applied Frame 13 validation patch and landed playhead on verified green state.",
          event,
        }
      )
    }

    const togglePlayback = (event?: Event): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const nextPlaying = !state.playing
      if (nextPlaying && state.currentIndex >= state.frames.length - 1) {
        setIndex(0, { event, reason: "playback" })
      }
      return setPlaying(nextPlaying, { event, reason: "toggle-press" })
    }

    const resetTimeline = (): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const freshFrames = cloneFrames(INITIAL_FRAMES)
      const ok = applyTimelineMutation(
        {
          frames: freshFrames,
          currentIndex: DEFAULT_FRAME_INDEX,
          revertedAgentCount: 0,
          forkCount: 0,
          branchStatus: "main",
        },
        {
          framesReason: "reset",
          indexReason: "reset",
          note: "Reset tape deck to canonical 12-frame master recording.",
          announcement: "Reset timeline to canonical 12-frame recording.",
          recordUndo: false,
        }
      )
      if (ok) {
        undoStack.reset(snapshotFromState(store.get()))
        syncUndoFlags()
      }
      return ok
    }

    const undo = (event?: Event): boolean => {
      const previous = undoStack.undo()
      if (!previous) {
        syncUndoFlags()
        return false
      }
      const keyEvent =
        typeof KeyboardEvent !== "undefined" && event instanceof KeyboardEvent
          ? event
          : undefined
      return applyTimelineMutation(previous, {
        framesReason: "undo",
        indexReason: "undo",
        note: "Undid last timeline mutation.",
        announcement: "Undid last timeline edit.",
        event: keyEvent,
        recordUndo: false,
      })
    }

    const redo = (event?: Event): boolean => {
      const next = undoStack.redo()
      if (!next) {
        syncUndoFlags()
        return false
      }
      const keyEvent =
        typeof KeyboardEvent !== "undefined" && event instanceof KeyboardEvent
          ? event
          : undefined
      return applyTimelineMutation(next, {
        framesReason: "redo",
        indexReason: "redo",
        note: "Redid timeline mutation.",
        announcement: "Redid timeline edit.",
        event: keyEvent,
        recordUndo: false,
      })
    }

    const scrubAtClientX = (
      rulerEl: HTMLElement,
      clientX: number,
      event: PointerEvent,
      reason: "track-press" | "drag"
    ) => {
      const state = store.get()
      if (state.frames.length === 0) return
      const rect = rulerEl.getBoundingClientRect()
      if (rect.width <= 0) return
      const rawRatio = clamp((clientX - rect.left) / rect.width, 0, 1)
      const progress = isRTL(rulerEl) ? 1 - rawRatio : rawRatio
      const continuousPct = progress * 100
      const nearestIndex =
        state.frames.length <= 1
          ? 0
          : Math.round(progress * (state.frames.length - 1))
      writeScrubCssVar(continuousPct)
      setIndex(nearestIndex, {
        event,
        reason,
        continuousPct,
      })
    }

    const startRulerScrub = (event: PointerEvent, rulerEl: HTMLElement) => {
      const state = store.get()
      if (state.disabled || event.button !== 0 || state.frames.length === 0) {
        return
      }
      event.preventDefault()
      if (state.playing) {
        setPlaying(false, { event, reason: "scrub-start" })
      }

      const playheadEl = context.element("playhead")
      playheadEl?.focus({ preventScroll: true })

      endScrubSession()

      try {
        rulerEl.setPointerCapture?.(event.pointerId)
      } catch {
        // jsdom and synthetic events may throw on pointer capture
      }

      const releaseCapture = () => {
        try {
          if (rulerEl.hasPointerCapture?.(event.pointerId)) {
            rulerEl.releasePointerCapture?.(event.pointerId)
          }
        } catch {
          // ignore if capture was already released
        }
      }

      const onLostCapture = () => {
        endScrubSession()
      }
      const onPointerCancel = () => {
        endScrubSession()
      }
      const onWindowKeydown = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key === "Escape") {
          keyEvent.preventDefault()
          endScrubSession()
        }
      }

      rulerEl.addEventListener("lostpointercapture", onLostCapture)
      rulerEl.addEventListener("pointercancel", onPointerCancel)
      window.addEventListener("keydown", onWindowKeydown, { capture: true })

      activeCaptureCleanup = () => {
        rulerEl.removeEventListener("lostpointercapture", onLostCapture)
        rulerEl.removeEventListener("pointercancel", onPointerCancel)
        window.removeEventListener("keydown", onWindowKeydown, { capture: true })
        releaseCapture()
      }

      store.set({ scrubbing: true })
      scrubAtClientX(rulerEl, event.clientX, event, "track-press")

      activeScrubCleanup = bindDrag(rulerEl, event, {
        threshold: 0,
        cancelOnEscape: true,
        onMove: ({ x, event: moveEvent }) => {
          scrubAtClientX(rulerEl, x, moveEvent, "drag")
        },
        onEnd: () => {
          endScrubSession()
        },
      })
    }

    const handleRulerWheel = (event: WheelEvent, rulerEl: HTMLElement) => {
      const state = store.get()
      if (state.disabled || state.frames.length <= 1) return
      const primaryDelta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY
      if (primaryDelta === 0) return
      event.preventDefault()
      const direction = primaryDelta > 0 ? 1 : -1
      const adjusted =
        Math.abs(event.deltaX) > Math.abs(event.deltaY) && isRTL(rulerEl)
          ? -direction
          : direction
      setIndex(state.currentIndex + adjusted, {
        event,
        reason: "wheel",
      })
    }

    const handlePlayheadKeydown = (event: KeyboardEvent, el: HTMLElement) => {
      const state = store.get()
      if (state.disabled || state.frames.length === 0) return
      const rtl = isRTL(el)
      const maxIndex = state.frames.length - 1

      if (event.key === " ") {
        event.preventDefault()
        togglePlayback(event)
        return
      }

      let nextIndex: number | undefined
      if (event.key === "ArrowRight") {
        nextIndex = state.currentIndex + (rtl ? -1 : 1)
      } else if (event.key === "ArrowLeft") {
        nextIndex = state.currentIndex + (rtl ? 1 : -1)
      } else if (event.key === "ArrowUp") {
        nextIndex = state.currentIndex + 1
      } else if (event.key === "ArrowDown") {
        nextIndex = state.currentIndex - 1
      } else if (event.key === "PageUp") {
        nextIndex = state.currentIndex + 3
      } else if (event.key === "PageDown") {
        nextIndex = state.currentIndex - 3
      } else if (event.key === "Home") {
        nextIndex = 0
      } else if (event.key === "End") {
        nextIndex = maxIndex
      }

      if (nextIndex !== undefined) {
        event.preventDefault()
        setIndex(nextIndex, { event, reason: "step-key" })
      }
    }

    const handleRootKeydown = (event: KeyboardEvent) => {
      if (store.get().disabled) return
      if (matchesShortcut(event, "mod+shift+z")) {
        event.preventDefault()
        redo(event)
      } else if (matchesShortcut(event, "mod+z")) {
        event.preventDefault()
        undo(event)
      }
    }

    const frameItems = () =>
      store.get().frames.map((frame) => ({
        value: frame.id,
        label: `${formatFrameNumber(frame.indexNumber)} · ${frame.source === "human" ? "Human" : "Agent"} · ${frame.commitLabel}`,
      }))

    return {
      seekFrame,
      stepFrame,
      cherryUndoAgent,
      forkFromFrame,
      patchRegression,
      togglePlayback,
      resetTimeline,
      undo,
      redo,
      canUndo: () => undoStack.canUndo(),
      canRedo: () => undoStack.canRedo(),
      startRulerScrub,
      endScrubSession,
      handleRulerWheel,
      handlePlayheadKeydown,
      handleRootKeydown,
      writeScrubCssVar,
      frameItems,
      getRulerElement: () => context.element("ruler"),
    }
  },
  slots: (slot) => ({
    root: slot<
      {},
      {
        frames: TimelineFrame[]
        currentIndex: number
        currentFrame: TimelineFrame | undefined
        playing: boolean
        scrubbing: boolean
        scrubPct: number
        revertedAgentCount: number
        forkCount: number
        branchStatus: TimelineBranchStatus
        canUndo: boolean
        canRedo: boolean
        lastActionNote: string
      }
    >({
      role: "region",
      state: (state) => ({
        frames: state.frames,
        currentIndex: state.currentIndex,
        currentFrame: state.frames[state.currentIndex],
        playing: state.playing,
        scrubbing: state.scrubbing,
        scrubPct: state.scrubPct,
        revertedAgentCount: state.revertedAgentCount,
        forkCount: state.forkCount,
        branchStatus: state.branchStatus,
        canUndo: state.canUndo,
        canRedo: state.canRedo,
        lastActionNote: state.lastActionNote,
      }),
      attrs: (state) => ({
        "data-playing": state.playing ? "" : undefined,
        "data-scrubbing": state.scrubbing ? "" : undefined,
        "data-branch": state.branchStatus,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { api }) => api.handleRootKeydown(event),
      },
      bind: (el, part) => {
        const syncVar = () => {
          const s = part.store.get()
          const pct = s.scrubbing
            ? s.scrubPct
            : indexToPct(s.currentIndex, s.frames.length)
          el.style.setProperty("--scrub-pct", `${pct.toFixed(3)}%`)
        }
        syncVar()
        const unsubscribe = part.store.subscribe(syncVar)
        const onWindowBlur = () => part.api.endScrubSession()
        window.addEventListener("blur", onWindowBlur)
        return () => {
          unsubscribe()
          window.removeEventListener("blur", onWindowBlur)
        }
      },
    }),
    ruler: slot({
      attrs: (state) => ({
        "data-scrubbing": state.scrubbing ? "" : undefined,
        "data-playing": state.playing ? "" : undefined,
        "data-frame-count": String(state.frames.length),
      }),
      on: {
        pointerdown: (event, { el, api }) => {
          if (el) api.startRulerScrub(event, el)
        },
        wheel: (event, { el, api }) => {
          if (el) api.handleRulerWheel(event, el)
        },
      },
      bind: (el, part) => {
        const syncVar = () => {
          const s = part.store.get()
          const pct = s.scrubbing
            ? s.scrubPct
            : indexToPct(s.currentIndex, s.frames.length)
          el.style.setProperty("--scrub-pct", `${pct.toFixed(3)}%`)
        }
        syncVar()
        return part.store.subscribe(syncVar)
      },
    }),
    playhead: slot({
      role: "slider",
      focus: "tab-stop",
      keys: [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
        "PageUp",
        "PageDown",
        " ",
      ],
      attrs: (state) => {
        const frame = state.frames[state.currentIndex]
        const framePos = state.currentIndex + 1
        const total = Math.max(1, state.frames.length)
        const valueText = frame
          ? `Frame ${formatFrameNumber(frame.indexNumber)} (${framePos} of ${total}) · ${frame.source} · ${frame.commitLabel}`
          : `Frame ${framePos} of ${total}`
        return {
          tabindex: state.disabled ? "-1" : "0",
          "aria-orientation": "horizontal",
          "aria-valuemin": "1",
          "aria-valuemax": String(total),
          "aria-valuenow": String(framePos),
          "aria-valuetext": valueText,
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-scrubbing": state.scrubbing ? "" : undefined,
          "data-playing": state.playing ? "" : undefined,
          "data-source": frame?.source,
          "data-kind": frame?.kind,
        }
      },
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.handlePlayheadKeydown(event, el)
        },
        pointerdown: (event, { api }) => {
          const rulerEl = api.getRulerElement()
          if (rulerEl) {
            event.stopPropagation()
            api.startRulerScrub(event, rulerEl)
          }
        },
      },
    }),
    marker: slot<
      MarkerProps,
      {
        frame: TimelineFrame | undefined
        active: boolean
        passed: boolean
        index: number
      }
    >({
      role: "button",
      focus: "native",
      props: { value: "string" },
      present: (state, { key }) =>
        state.frames.some((frame) => frame.id === key),
      state: (state, { key }) => {
        const idx = state.frames.findIndex((frame) => frame.id === key)
        return {
          frame: idx >= 0 ? state.frames[idx] : undefined,
          active: idx === state.currentIndex,
          passed: idx >= 0 && idx <= state.currentIndex,
          index: idx,
        }
      },
      attrs: (state, { key }) => {
        const idx = state.frames.findIndex((frame) => frame.id === key)
        const frame = idx >= 0 ? state.frames[idx] : undefined
        const pct = idx >= 0 ? indexToPct(idx, state.frames.length) : 0
        const active = idx === state.currentIndex
        return {
          type: "button",
          "aria-pressed": active ? "true" : "false",
          "aria-label": frame
            ? `Jump to Frame ${formatFrameNumber(frame.indexNumber)} (${frame.source}): ${frame.commitLabel}`
            : `Jump to frame ${key}`,
          "data-active": active ? "" : undefined,
          "data-passed": idx >= 0 && idx <= state.currentIndex ? "" : undefined,
          "data-source": frame?.source,
          "data-kind": frame?.kind,
          style: css({
            "--pin-pct": `${pct.toFixed(3)}%`,
          }),
        }
      },
      press: ({ api, key }, event) => {
        api.seekFrame(key, { event, reason: "item-press" })
      },
      on: {
        pointerdown: (event) => {
          event.stopPropagation()
        },
      },
    }),
  }),
  agent: {
    actions: [
      "seekFrame",
      "cherryUndoAgent",
      "forkFromFrame",
      "patchRegression",
      "togglePlayback",
      "resetTimeline",
      "undo",
      "redo",
    ],
    items: (api) => api.frameItems(),
  },
})
