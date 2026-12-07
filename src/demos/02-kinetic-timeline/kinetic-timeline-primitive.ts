import {
  announce,
  bindDrag,
  createChange,
  createController,
  createFocusRecovery,
  createRovingFocus,
  createSpans,
  createUndoStack,
  css,
  definePrimitive,
  isRTL,
  isSpanFree,
  matchesShortcut,
  stackSpans,
  type ChangeDetails,
  type SpanAction,
  type SpansDraft,
  type SpansReason,
} from "@ui-sdk/core"
import {
  createTrackDefaultClip,
  DEFAULT_TRACKS,
  formatSecondsShort,
  formatTimecode,
  INITIAL_CLIPS,
  isClipActiveAt,
  TIMELINE_DURATION,
  TIMELINE_STEP,
  type TimelineClip,
  type TimelineTrack,
} from "./types"

export type KineticTimelineClipsReason =
  | SpansReason
  | "undo"
  | "redo"

export type KineticTimelinePlayheadReason =
  | "drag"
  | "step-key"
  | "track-press"
  | "item-press"
  | "timeout"
  | "imperative"

export type KineticTimelinePlayingReason =
  | "toggle-press"
  | "timeout"
  | "imperative"

export type KineticTimelineController = {
  moveClip: (clipRef: string, start: number, track?: string) => boolean
  resizeClip: (clipRef: string, startOrEnd: number, maybeEnd?: number) => boolean
  setClips: (nextClips: TimelineClip[]) => boolean
  setPlayhead: (
    time: number,
    options?: { event?: Event; reason?: KineticTimelinePlayheadReason }
  ) => boolean
  togglePlay: (event?: Event) => boolean
  undo: (event?: Event) => boolean
  redo: (event?: Event) => boolean
  canUndo: () => boolean
  canRedo: () => boolean
  selectClip: (clipId: string | null) => void
  clearCollision: () => void
}

export const createKineticTimelineController = () =>
  createController<KineticTimelineController>()

export type KineticTimelineOptions = {
  clips?: TimelineClip[]
  defaultClips?: TimelineClip[]
  onClipsChange?: (
    clips: TimelineClip[],
    details: ChangeDetails<KineticTimelineClipsReason> & {
      id?: string
      action?: SpanAction
    }
  ) => void
  playhead?: number
  defaultPlayhead?: number
  onPlayheadChange?: (
    playhead: number,
    details: ChangeDetails<KineticTimelinePlayheadReason>
  ) => void
  playing?: boolean
  defaultPlaying?: boolean
  onPlayingChange?: (
    playing: boolean,
    details: ChangeDetails<KineticTimelinePlayingReason>
  ) => void
  tracks?: TimelineTrack[]
  duration?: number
  step?: number
  overlap?: boolean
  disabled?: boolean
  controller?: KineticTimelineController
}

type KineticTimelineState = {
  clips: TimelineClip[]
  draft: SpansDraft<TimelineClip> | null
  playhead: number
  playing: boolean
  tracks: TimelineTrack[]
  duration: number
  step: number
  overlap: boolean
  disabled: boolean
  focusedClip: string | null
  selectedClip: string | null
  canUndo: boolean
  canRedo: boolean
  collisionMessage: string | null
  scrubbing: boolean
}

type TrackProps = {
  value: string
}

type ClipProps = {
  value: string
}

type HandleProps = {
  clip: string
  edge: "start" | "end"
}

const cloneClips = (clips: readonly TimelineClip[]): TimelineClip[] =>
  clips.map((clip) => ({ ...clip }))

const snapValue = (value: number, step: number, min: number, max: number): number => {
  const snapped = Math.round(value / step) * step
  return Math.max(min, Math.min(max, snapped))
}

const clipSort = (a: TimelineClip, b: TimelineClip, trackOrder: string[]) => {
  const ta = trackOrder.indexOf(a.track)
  const tb = trackOrder.indexOf(b.track)
  if (ta !== tb) return ta - tb
  if (a.start !== b.start) return a.start - b.start
  return a.id.localeCompare(b.id)
}

export const kineticTimeline = definePrimitive({
  name: "kinetic-timeline",
  options: {
    clips: "value",
    defaultClips: "value",
    onClipsChange: "callback",
    playhead: "number",
    defaultPlayhead: "number",
    onPlayheadChange: "callback",
    playing: "boolean",
    defaultPlaying: "boolean",
    onPlayingChange: "callback",
    tracks: "value",
    duration: "number",
    step: "number",
    overlap: "boolean",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["clips", "playhead", "playing"],
  state: (options: KineticTimelineOptions): KineticTimelineState => {
    const initialClips = cloneClips(
      options.clips ?? options.defaultClips ?? INITIAL_CLIPS
    )
    return {
      clips: initialClips,
      draft: null,
      playhead: options.playhead ?? options.defaultPlayhead ?? 25,
      playing: options.playing ?? options.defaultPlaying ?? false,
      tracks: options.tracks ?? DEFAULT_TRACKS,
      duration: options.duration ?? TIMELINE_DURATION,
      step: options.step ?? TIMELINE_STEP,
      overlap: options.overlap ?? false,
      disabled: options.disabled ?? false,
      focusedClip: null,
      selectedClip: initialClips[0]?.id ?? null,
      canUndo: false,
      canRedo: false,
      collisionMessage: null,
      scrubbing: false,
    }
  },
  sync: (options) => ({
    ...(options.clips !== undefined ? { clips: cloneClips(options.clips) } : {}),
    ...(options.playhead !== undefined ? { playhead: options.playhead } : {}),
    ...(options.playing !== undefined ? { playing: options.playing } : {}),
    ...(options.tracks !== undefined ? { tracks: options.tracks } : {}),
    ...(options.duration !== undefined ? { duration: options.duration } : {}),
    ...(options.step !== undefined ? { step: options.step } : {}),
    ...(options.overlap !== undefined ? { overlap: options.overlap } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const store = context.store
    const change = createChange(context)
    const history = createUndoStack<TimelineClip[]>(cloneClips(store.get().clips), {
      limit: 60,
    })

    let createdCount = 0
    let activeScrubCleanup: (() => void) | undefined

    context.onDestroy(() => {
      activeScrubCleanup?.()
    })

    const syncHistoryFlags = () => {
      store.set({
        canUndo: history.canUndo(),
        canRedo: history.canRedo(),
      })
    }

    const reportCollision = (message: string) => {
      store.set({ collisionMessage: message })
      announce(message, { priority: "assertive" })
    }

    const findReplacementClip = (
      previousClips: readonly TimelineClip[],
      nextClips: readonly TimelineClip[],
      removedId: string | null,
      tracks: readonly TimelineTrack[]
    ): string | null => {
      if (!nextClips.length) return null
      const remaining = new Set(nextClips.map((clip) => clip.id))
      if (removedId && remaining.has(removedId)) return removedId
      const order = tracks.map((track) => track.id)
      const sortedPrev = [...previousClips].sort((a, b) =>
        clipSort(a, b, order)
      )
      const at = removedId
        ? sortedPrev.findIndex((clip) => clip.id === removedId)
        : -1
      if (at !== -1) {
        const after = sortedPrev
          .slice(at + 1)
          .find((clip) => remaining.has(clip.id))
        if (after) return after.id
        const before = sortedPrev
          .slice(0, at)
          .reverse()
          .find((clip) => remaining.has(clip.id))
        if (before) return before.id
      }
      return nextClips[0]?.id ?? null
    }

    let rovingRef: ReturnType<
      typeof createRovingFocus<KineticTimelineState, ClipProps>
    > | null = null

    const commitClips = (
      nextClips: TimelineClip[],
      details: {
        reason: KineticTimelineClipsReason
        event?: Event
        id?: string
        action?: SpanAction
      },
      recordHistory = true
    ): boolean => {
      const prevState = store.get()
      const cloned = cloneClips(nextClips)
      const applied = change("clips", cloned, details)
      if (!applied) return false
      if (recordHistory) {
        history.record(cloned)
      }
      const nextSelected = findReplacementClip(
        prevState.clips,
        cloned,
        prevState.selectedClip,
        prevState.tracks
      )
      const nextFocused =
        prevState.focusedClip &&
        cloned.some((clip) => clip.id === prevState.focusedClip)
          ? prevState.focusedClip
          : nextSelected
      store.set({
        selectedClip: nextSelected,
        focusedClip: nextFocused,
        collisionMessage: null,
        canUndo: history.canUndo(),
        canRedo: history.canRedo(),
      })
      if (nextFocused && nextFocused !== prevState.focusedClip) {
        rovingRef?.remember(nextFocused)
      }
      return true
    }

    const spans = createSpans<KineticTimelineState, TimelineClip>(context, {
      key: "clips",
      draft: "draft",
      axis: "x",
      min: () => 0,
      max: () => store.get().duration,
      step: () => store.get().step,
      minSize: () => store.get().step * 2,
      maxSize: () => Math.min(90, store.get().duration),
      size: () => store.get().step * 4,
      tracks: () => store.get().tracks.map((track) => track.id),
      // Keep createSpans permissive so toggling overlap at runtime works; set() enforces isSpanFree.
      overlap: true,
      createAutoScroll: false,
      disabled: (clip) => store.get().disabled || Boolean(clip.locked),
      create: (span) => {
        if (store.get().disabled) return null
        createdCount += 1
        return createTrackDefaultClip(span, createdCount)
      },
      label: (clip) =>
        `${clip.title}, ${clip.track} ${formatSecondsShort(clip.start)} to ${formatSecondsShort(clip.end)}`,
      set: (nextClips, details) => {
        const state = store.get()
        if (!state.overlap && details.action !== "delete") {
          const target = nextClips.find((c) => c.id === details.id)
          if (target && !isSpanFree(nextClips, target)) {
            reportCollision(
              `Collision blocked on ${target.track} at ${formatSecondsShort(target.start)}–${formatSecondsShort(target.end)}`
            )
            return false
          }
        }
        return commitClips(nextClips, details, true)
      },
    })

    const roving = createRovingFocus<KineticTimelineState, ClipProps>(context, {
      slot: "clip",
      key: "focusedClip",
      disabled: () => store.get().disabled,
      claims: (state, item) =>
        state.selectedClip &&
        state.clips.some((clip) => clip.id === state.selectedClip)
          ? item.key === state.selectedClip
          : state.clips[0]?.id === item.key,
      move: (event, { from }) => {
        const { clips, tracks } = store.get()
        if (!clips.length) return undefined
        const order = tracks.map((t) => t.id)
        const sorted = [...clips].sort((a, b) => clipSort(a, b, order))
        const index = sorted.findIndex((clip) => clip.id === from.key)
        if (index === -1) return undefined

        if (event.key === "Home") return sorted[0]?.id ?? from.key
        if (event.key === "End") return sorted[sorted.length - 1]?.id ?? from.key
        if (event.key === "]" || event.key === "PageDown") {
          return sorted[(index + 1) % sorted.length]?.id ?? from.key
        }
        if (event.key === "[" || event.key === "PageUp") {
          return (
            sorted[(index - 1 + sorted.length) % sorted.length]?.id ?? from.key
          )
        }
        return undefined
      },
    })
    rovingRef = roving

    const recovery = createFocusRecovery<ClipProps>({
      fallback: () => {
        const target = store.get().selectedClip ?? store.get().clips[0]?.id
        return target ? context.element("clip", target) : undefined
      },
    })

    const findClip = (clipRef: string): TimelineClip | undefined => {
      const clips = store.get().clips
      const exact = clips.find((clip) => clip.id === clipRef)
      if (exact) return exact
      const lowered = clipRef.trim().toLowerCase()
      return clips.find((clip) => clip.title.toLowerCase() === lowered)
    }

    const setPlayhead = (
      time: number,
      options?: { event?: Event; reason?: KineticTimelinePlayheadReason }
    ): boolean => {
      const { duration, disabled } = store.get()
      if (disabled && options?.event) return false
      const clamped = Math.max(0, Math.min(duration, Math.round(time)))
      return change("playhead", clamped, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const togglePlay = (event?: Event): boolean => {
      const { playing, disabled } = store.get()
      if (disabled && event) return false
      return change("playing", !playing, {
        reason: event ? "toggle-press" : "imperative",
        event,
      })
    }

    const selectClip = (clipId: string | null) => {
      store.set({ selectedClip: clipId })
      if (clipId) {
        roving.remember(clipId)
      }
    }

    const moveClip = (
      clipRef: string,
      start: number,
      track?: string
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const current = findClip(clipRef)
      if (!current) return false

      const targetTrack = track ?? current.track
      if (!state.tracks.some((t) => t.id === targetTrack)) return false

      const length = current.end - current.start
      const nextStart = snapValue(
        start,
        state.step,
        0,
        Math.max(0, state.duration - length)
      )
      const nextEnd = nextStart + length
      const proposed: TimelineClip = {
        ...current,
        track: targetTrack,
        start: nextStart,
        end: nextEnd,
      }

      if (!state.overlap && !isSpanFree(state.clips, proposed)) {
        reportCollision(
          `Collision blocked: ${current.title} cannot overlap on ${targetTrack} (${formatSecondsShort(nextStart)}–${formatSecondsShort(nextEnd)}).`
        )
        return false
      }

      const nextClips = state.clips.map((clip) =>
        clip.id === current.id ? proposed : clip
      )
      selectClip(current.id)
      return commitClips(nextClips, {
        reason: "imperative",
        id: current.id,
        action: "move",
      })
    }

    const resizeClip = (
      clipRef: string,
      startOrEnd: number,
      maybeEnd?: number
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const current = findClip(clipRef)
      if (!current) return false

      const minSize = state.step * 2
      const maxSize = Math.min(90, state.duration)
      const rawStart = maybeEnd === undefined ? current.start : startOrEnd
      const rawEnd = maybeEnd === undefined ? startOrEnd : maybeEnd

      let nextStart = snapValue(rawStart, state.step, 0, state.duration - minSize)
      let nextEnd = snapValue(rawEnd, state.step, nextStart + minSize, state.duration)

      if (nextEnd - nextStart > maxSize) {
        nextEnd = nextStart + maxSize
      }
      if (nextEnd - nextStart < minSize) {
        nextStart = Math.max(0, nextEnd - minSize)
      }

      const proposed: TimelineClip = {
        ...current,
        start: nextStart,
        end: nextEnd,
      }

      if (!state.overlap && !isSpanFree(state.clips, proposed)) {
        reportCollision(
          `Collision blocked: ${current.title} resize overlaps another clip on ${current.track}.`
        )
        return false
      }

      const nextClips = state.clips.map((clip) =>
        clip.id === current.id ? proposed : clip
      )
      selectClip(current.id)
      return commitClips(nextClips, {
        reason: "imperative",
        id: current.id,
        action: "resize",
      })
    }

    const setClips = (nextClips: TimelineClip[]): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (!Array.isArray(nextClips)) return false

      const minSize = state.step
      const normalized: TimelineClip[] = []

      for (const raw of nextClips) {
        if (!state.tracks.some((t) => t.id === raw.track)) return false
        const start = snapValue(raw.start, state.step, 0, state.duration - minSize)
        const end = snapValue(raw.end, state.step, start + minSize, state.duration)
        const candidate: TimelineClip = { ...raw, start, end }
        if (!state.overlap && !isSpanFree(normalized, candidate)) {
          reportCollision(
            `Collision blocked in setClips on ${candidate.track} for ${candidate.title}.`
          )
          return false
        }
        normalized.push(candidate)
      }

      return commitClips(normalized, { reason: "imperative" })
    }

    const undo = (event?: Event): boolean => {
      if (store.get().disabled) return false
      const previous = history.undo()
      if (previous === undefined) {
        syncHistoryFlags()
        return false
      }
      const ok = commitClips(previous, { reason: "undo", event }, false)
      syncHistoryFlags()
      if (ok) {
        announce("Undid timeline cut")
      }
      return ok
    }

    const redo = (event?: Event): boolean => {
      if (store.get().disabled) return false
      const next = history.redo()
      if (next === undefined) {
        syncHistoryFlags()
        return false
      }
      const ok = commitClips(next, { reason: "redo", event }, false)
      syncHistoryFlags()
      if (ok) {
        announce("Redid timeline cut")
      }
      return ok
    }

    const scrubFromPointer = (
      el: HTMLElement,
      clientX: number,
      event: PointerEvent,
      reason: "track-press" | "drag"
    ) => {
      const rect = el.getBoundingClientRect()
      if (rect.width <= 0) return
      const ratio = (clientX - rect.left) / rect.width
      const directional = isRTL(el) ? 1 - ratio : ratio
      const time = directional * store.get().duration
      setPlayhead(time, { event, reason })
    }

    const startRulerScrub = (event: PointerEvent, el: HTMLElement) => {
      if (store.get().disabled || event.button !== 0) return
      event.preventDefault()
      scrubFromPointer(el, event.clientX, event, "track-press")
      store.set({ scrubbing: true })
      activeScrubCleanup?.()
      activeScrubCleanup = bindDrag(el, event, {
        onMove: ({ x, event: moveEvent }) => {
          scrubFromPointer(el, x, moveEvent, "drag")
        },
        onEnd: () => {
          store.set({ scrubbing: false })
          activeScrubCleanup = undefined
        },
      })
    }

    const handlePlayheadKeydown = (event: KeyboardEvent, el: HTMLElement) => {
      const state = store.get()
      if (state.disabled) return
      const rtl = isRTL(el)
      const step = state.step
      const large = step * 3

      if (event.key === " ") {
        event.preventDefault()
        togglePlay(event)
        return
      }

      let next: number | undefined
      if (event.key === "ArrowRight") {
        next = state.playhead + (rtl ? -step : step)
      } else if (event.key === "ArrowLeft") {
        next = state.playhead + (rtl ? step : -step)
      } else if (event.key === "PageUp") {
        next = state.playhead + large
      } else if (event.key === "PageDown") {
        next = state.playhead - large
      } else if (event.key === "Home") {
        next = 0
      } else if (event.key === "End") {
        next = state.duration
      }

      if (next !== undefined) {
        event.preventDefault()
        setPlayhead(next, { event, reason: "step-key" })
      }
    }

    const handleClipKeydown = (
      event: KeyboardEvent,
      el: HTMLElement,
      clipId: string
    ) => {
      const state = store.get()
      if (state.disabled) return

      if (matchesShortcut(event, "mod+shift+z")) {
        event.preventDefault()
        redo(event)
        return
      }
      if (matchesShortcut(event, "mod+z")) {
        event.preventDefault()
        undo(event)
        return
      }

      if (event.key === " ") {
        event.preventDefault()
        togglePlay(event)
        return
      }

      const clip = state.clips.find((c) => c.id === clipId)
      if (!clip) return

      if (event.key === "Enter") {
        event.preventDefault()
        selectClip(clipId)
        setPlayhead(clip.start, { event, reason: "item-press" })
        return
      }

      // Alt+Shift+Arrow adjusts the start edge for bi-directional keyboard resizing.
      if (
        event.altKey &&
        event.shiftKey &&
        (event.key === "ArrowLeft" || event.key === "ArrowRight")
      ) {
        event.preventDefault()
        if (clip.locked) return
        const rtl = isRTL(el)
        const dir = (event.key === "ArrowRight" ? 1 : -1) * (rtl ? -1 : 1)
        const candidateStart = clip.start + dir * state.step
        const minSize = state.step * 2
        if (candidateStart < 0 || clip.end - candidateStart < minSize) return
        const proposed: TimelineClip = { ...clip, start: candidateStart }
        if (!state.overlap && !isSpanFree(state.clips, proposed)) {
          reportCollision(
            `Collision blocked: ${clip.title} start edge overlaps neighbor on ${clip.track}.`
          )
          return
        }
        const nextClips = state.clips.map((item) =>
          item.id === clip.id ? proposed : item
        )
        commitClips(nextClips, {
          reason: "move-key",
          event,
          id: clip.id,
          action: "resize",
        })
        return
      }

      const movedFocus = roving.keydown(event, el)
      if (movedFocus) {
        selectClip(movedFocus.key)
        return
      }

      spans.keydown(event, clipId)
    }

    const clipItems = () =>
      store.get().clips.map((clip) => ({
        value: clip.id,
        label: `${clip.title} (${clip.track} ${formatSecondsShort(clip.start)}–${formatSecondsShort(clip.end)})`,
      }))

    const laneFor = (state: KineticTimelineState, clip: TimelineClip) => {
      const trackSpans = spans.spansOn(state, clip.track)
      const lanes = stackSpans(trackSpans)
      return lanes.get(clip.id) ?? { lane: 0, lanes: 1 }
    }

    return {
      spans,
      roving,
      recovery,
      clipItems,
      laneFor,
      selectClip,
      clearCollision: () => store.set({ collisionMessage: null }),
      moveClip,
      resizeClip,
      setClips,
      setPlayhead,
      togglePlay,
      undo,
      redo,
      canUndo: () => history.canUndo(),
      canRedo: () => history.canRedo(),
      startRulerScrub,
      handlePlayheadKeydown,
      handleClipKeydown,
      handleRootKeydown(event: KeyboardEvent) {
        if (store.get().disabled) return
        if (matchesShortcut(event, "mod+shift+z")) {
          event.preventDefault()
          redo(event)
        } else if (matchesShortcut(event, "mod+z")) {
          event.preventDefault()
          undo(event)
        }
      },
    }
  },
  slots: (slot) => ({
    root: slot<
      {},
      {
        clips: TimelineClip[]
        playhead: number
        playing: boolean
        selectedClip: string | null
        canUndo: boolean
        canRedo: boolean
        collisionMessage: string | null
      }
    >({
      role: "region",
      state: (state, { api }) => ({
        clips: api.spans.spans(state),
        playhead: state.playhead,
        playing: state.playing,
        selectedClip: state.selectedClip,
        canUndo: state.canUndo,
        canRedo: state.canRedo,
        collisionMessage: state.collisionMessage,
      }),
      attrs: (state) => ({
        "data-playing": state.playing ? "" : undefined,
        "data-scrubbing": state.scrubbing ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
        "data-overlap": state.overlap ? "allow" : "avoid",
        "data-can-undo": state.canUndo ? "" : undefined,
        "data-can-redo": state.canRedo ? "" : undefined,
        "data-collision": state.collisionMessage ? "" : undefined,
        style: css({
          "--playhead-pct": `${(state.playhead / Math.max(1, state.duration)) * 100}%`,
        }),
      }),
      on: {
        keydown: (event, { api }) => api.handleRootKeydown(event),
      },
      bind: (_el, part) => {
        const onBlur = () => part.api.spans.cancel()
        window.addEventListener("blur", onBlur)
        return () => window.removeEventListener("blur", onBlur)
      },
    }),
    ruler: slot({
      attrs: (state) => ({
        "data-scrubbing": state.scrubbing ? "" : undefined,
      }),
      on: {
        pointerdown: (event, { el, api }) => {
          if (el) api.startRulerScrub(event, el)
        },
      },
    }),
    playhead: slot({
      role: "slider",
      focus: "tab-stop",
      keys: ["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown", " "],
      attrs: (state) => ({
        tabindex: state.disabled ? "-1" : "0",
        "aria-orientation": "horizontal",
        "aria-valuemin": "0",
        "aria-valuemax": String(state.duration),
        "aria-valuenow": String(state.playhead),
        "aria-valuetext": formatTimecode(state.playhead),
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-playing": state.playing ? "" : undefined,
        "data-scrubbing": state.scrubbing ? "" : undefined,
      }),
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.handlePlayheadKeydown(event, el)
        },
      },
    }),
    tracks: slot({
      role: "grid",
      keys: {
        none: "Timeline clips handle arrow movement, resizing, focus cycling, and delete.",
      },
      attrs: (state) => ({
        "aria-rowcount": String(state.tracks.length),
      }),
    }),
    track: slot<
      TrackProps,
      { active: boolean; clipCount: number; clips: TimelineClip[] }
    >({
      role: "row",
      props: { value: "string" },
      state: (state, { api, key }) => {
        const trackClips = api.spans.spansOn(state, key)
        return {
          active: trackClips.some((clip) => isClipActiveAt(clip, state.playhead)),
          clipCount: trackClips.length,
          clips: trackClips,
        }
      },
      attrs: (state, { api, key }) => {
        const trackClips = api.spans.spansOn(state, key)
        const rowIndex = state.tracks.findIndex((t) => t.id === key)
        const active = trackClips.some((clip) =>
          isClipActiveAt(clip, state.playhead)
        )
        const trackMeta = state.tracks[rowIndex]
        return {
          "aria-rowindex": rowIndex >= 0 ? String(rowIndex + 1) : undefined,
          "data-track": key,
          "data-tone": trackMeta?.tone,
          "data-track-live": active ? "" : undefined,
        }
      },
      on: {
        pointerdown: (event, { api, key }) => {
          api.spans.trackPointerdown(event, key)
        },
      },
      bind: (el, { api, key }) => api.spans.bindTrack(el, key),
    }),
    clip: slot<
      ClipProps,
      {
        clip: TimelineClip | undefined
        active: boolean
        selected: boolean
        dragging: boolean
        resizing: boolean
        drawing: boolean
        lane: number
        lanes: number
      }
    >({
      role: "gridcell",
      focus: "roving",
      props: { value: "string" },
      present: (state, { api, key }) =>
        api.spans.spans(state).some((clip) => clip.id === key),
      state: (state, { api, key }) => {
        const clip = api.spans.spans(state).find((c) => c.id === key)
        const laneInfo = clip ? api.laneFor(state, clip) : { lane: 0, lanes: 1 }
        const action = api.spans.action(state, key)
        return {
          clip,
          active: clip ? isClipActiveAt(clip, state.playhead) : false,
          selected: state.selectedClip === key,
          dragging: action === "move",
          resizing: action === "resize",
          drawing: action === "draw",
          lane: laneInfo.lane,
          lanes: laneInfo.lanes,
        }
      },
      attrs: (state, part) => {
        const { api, key } = part
        const clip = api.spans.spans(state).find((c) => c.id === key)
        const spanAttrs = api.spans.spanAttrs(state, key)
        const duration = Math.max(1, state.duration)
        const startPct = clip ? (clip.start / duration) * 100 : 0
        const widthPct = clip ? ((clip.end - clip.start) / duration) * 100 : 0
        const laneInfo = clip ? api.laneFor(state, clip) : { lane: 0, lanes: 1 }
        const active = clip ? isClipActiveAt(clip, state.playhead) : false
        const selected = state.selectedClip === key
        const trackMeta = state.tracks.find((t) => t.id === clip?.track)

        return {
          ...spanAttrs,
          tabindex: api.roving.tabIndex(state, part),
          "aria-selected": String(selected),
          "aria-disabled":
            state.disabled || clip?.locked ? "true" : undefined,
          "aria-label": clip
            ? `${clip.title}, ${trackMeta?.label ?? clip.track}, ${formatSecondsShort(clip.start)} to ${formatSecondsShort(clip.end)}`
            : key,
          "data-active": active ? "" : undefined,
          "data-selected": selected ? "" : undefined,
          "data-locked": clip?.locked ? "" : undefined,
          "data-track": clip?.track,
          "data-tone": trackMeta?.tone,
          "data-effect": clip?.effect,
          style: css({
            "--clip-start": `${startPct}%`,
            "--clip-width": `${widthPct}%`,
            "--clip-lane": String(laneInfo.lane),
            "--clip-lanes": String(laneInfo.lanes),
          }),
        }
      },
      on: {
        pointerdown: (event, { api, key }) => {
          api.selectClip(key)
          api.roving.focus(key)
          api.spans.spanPointerdown(event, key)
        },
        focus: (_event, { api, key }) => {
          api.selectClip(key)
        },
        keydown: (event, { el, api, key }) => {
          if (el) api.handleClipKeydown(event, el, key)
        },
      },
      bind: (el, part) => {
        const cleanups = [
          part.api.spans.bindSpan(el, part.key),
          part.api.roving.bind(el, part),
          part.api.recovery.bind(el, part),
        ]
        return () => cleanups.forEach((cleanup) => cleanup())
      },
    }),
    handle: slot<HandleProps>({
      props: {
        clip: "string",
        edge: "string",
      },
      attrs: (_state, { props }) => ({
        "data-span-edge": props.edge,
        "aria-hidden": "true",
      }),
    }),
  }),
  agent: {
    actions: [
      "moveClip",
      "resizeClip",
      "setClips",
      "setPlayhead",
      "togglePlay",
      "undo",
      "redo",
    ],
    items: (api) => api.clipItems(),
  },
})
