import {
  animateIn,
  animateOut,
  bindRepeat,
  createChange,
  createController,
  definePrimitive,
  isRTL,
  sourceOf,
  type ChangeDetails,
  type RepeatDetails,
} from "@ui-sdk/core"
import {
  DEFAULT_POSITION_SEC,
  DEFAULT_VOLUME,
  MAX_VOLUME,
  MIN_VOLUME,
  VINYL_TRACKS,
  formatSeconds,
  type VinylTrack,
} from "./data"

export type VinylIslandMode = "idle" | "compact" | "expanded"

export type VinylNudgeDirection = "prev" | "next" | null

export type VinylChangeReason =
  | "imperative"
  | "trigger-press"
  | "escape-key"
  | "scrub-drag"
  | "scrub-key"
  | "track-next"
  | "track-prev"
  | "track-select"
  | "toggle-play"
  | "volume-step"
  | "demo-step"
  | "demo-stop"

export type VinylIslandController = {
  setExpanded: (
    expanded: boolean,
    options?: { event?: Event; reason?: VinylChangeReason }
  ) => boolean
  setOpen: (
    open: boolean,
    options?: { event?: Event; reason?: VinylChangeReason }
  ) => boolean
  setMode: (
    mode: VinylIslandMode,
    options?: { event?: Event; reason?: VinylChangeReason }
  ) => boolean
  togglePlay: (options?: { event?: Event; reason?: VinylChangeReason }) => boolean
  setPlaying: (
    playing: boolean,
    options?: { event?: Event; reason?: VinylChangeReason }
  ) => boolean
  nextTrack: (options?: { event?: Event; reason?: VinylChangeReason }) => boolean
  prevTrack: (options?: { event?: Event; reason?: VinylChangeReason }) => boolean
  selectTrack: (
    trackIndexOrId: number | string,
    options?: { event?: Event; reason?: VinylChangeReason }
  ) => boolean
  seek: (
    seconds: number,
    options?: { event?: Event; reason?: VinylChangeReason }
  ) => boolean
  stepVolume: (
    delta: number,
    options?: { event?: Event; reason?: VinylChangeReason }
  ) => boolean
  playDemo: (options?: { event?: Event; reason?: VinylChangeReason }) => boolean
  stopDemo: (options?: { event?: Event; reason?: VinylChangeReason }) => boolean
}

export function createVinylIslandController() {
  return createController<VinylIslandController>()
}

export type VinylIslandOptions = {
  expanded?: boolean
  defaultExpanded?: boolean
  onExpandedChange?: (
    expanded: boolean,
    details: ChangeDetails<VinylChangeReason>
  ) => void
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (
    open: boolean,
    details: ChangeDetails<VinylChangeReason>
  ) => void
  mode?: VinylIslandMode
  defaultMode?: VinylIslandMode
  onModeChange?: (
    mode: VinylIslandMode,
    details: ChangeDetails<VinylChangeReason>
  ) => void
  playing?: boolean
  defaultPlaying?: boolean
  onPlayingChange?: (
    playing: boolean,
    details: ChangeDetails<VinylChangeReason>
  ) => void
  trackIndex?: number
  defaultTrackIndex?: number
  onTrackIndexChange?: (
    trackIndex: number,
    details: ChangeDetails<VinylChangeReason>
  ) => void
  position?: number
  defaultPosition?: number
  onPositionChange?: (
    position: number,
    details: ChangeDetails<VinylChangeReason>
  ) => void
  volume?: number
  defaultVolume?: number
  onVolumeChange?: (
    volume: number,
    details: ChangeDetails<VinylChangeReason>
  ) => void
  demoRunning?: boolean
  defaultDemoRunning?: boolean
  onDemoRunningChange?: (
    demoRunning: boolean,
    details: ChangeDetails<VinylChangeReason>
  ) => void
  onNudgeChange?: (nudge: VinylNudgeDirection) => void
  onScrubbingChange?: (scrubbing: boolean) => void
  tracks?: readonly VinylTrack[]
  disabled?: boolean
  controller?: ReturnType<typeof createVinylIslandController>
}

type VinylIslandState = {
  mode: VinylIslandMode
  expanded: boolean
  open: boolean
  exitingExpanded: boolean
  instantPanel: boolean
  playing: boolean
  trackIndex: number
  position: number
  volume: number
  scrubbing: boolean
  nudge: VinylNudgeDirection
  nudgePhase: "a" | "b"
  demoRunning: boolean
  tracks: readonly VinylTrack[]
  disabled: boolean
}

const NUDGE_DURATION_MS = 360

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))

const normalizeTrackIndex = (index: number, count: number) => {
  if (count <= 0) return 0
  return ((Math.trunc(index) % count) + count) % count
}

const trackAt = (tracks: readonly VinylTrack[], index: number): VinylTrack =>
  tracks[normalizeTrackIndex(index, tracks.length)] ?? VINYL_TRACKS[0]

export const vinylIsland = definePrimitive({
  name: "vinyl-island",
  options: {
    expanded: "boolean",
    defaultExpanded: "boolean",
    onExpandedChange: "callback",
    open: "boolean",
    defaultOpen: "boolean",
    onOpenChange: "callback",
    mode: "string",
    defaultMode: "string",
    onModeChange: "callback",
    playing: "boolean",
    defaultPlaying: "boolean",
    onPlayingChange: "callback",
    trackIndex: "number",
    defaultTrackIndex: "number",
    onTrackIndexChange: "callback",
    position: "number",
    defaultPosition: "number",
    onPositionChange: "callback",
    volume: "number",
    defaultVolume: "number",
    onVolumeChange: "callback",
    demoRunning: "boolean",
    defaultDemoRunning: "boolean",
    onDemoRunningChange: "callback",
    onNudgeChange: "callback",
    onScrubbingChange: "callback",
    tracks: "list",
    disabled: "boolean",
    controller: "value",
  },
  controlled: [
    "expanded",
    "open",
    "mode",
    "playing",
    "trackIndex",
    "position",
    "volume",
    "demoRunning",
  ],
  state: (options: VinylIslandOptions): VinylIslandState => {
    const tracks = options.tracks?.length ? options.tracks : VINYL_TRACKS
    const initialMode: VinylIslandMode =
      options.mode ??
      options.defaultMode ??
      (options.expanded ?? options.defaultExpanded ?? options.open ?? options.defaultOpen
        ? "expanded"
        : "compact")
    const initialExpanded = initialMode === "expanded"
    const initialTrackIndex = normalizeTrackIndex(
      options.trackIndex ?? options.defaultTrackIndex ?? 0,
      tracks.length
    )
    const activeTrack = trackAt(tracks, initialTrackIndex)
    return {
      mode: initialMode,
      expanded: initialExpanded,
      open: initialExpanded,
      exitingExpanded: false,
      instantPanel: false,
      playing: options.playing ?? options.defaultPlaying ?? true,
      trackIndex: initialTrackIndex,
      position: clamp(
        options.position ?? options.defaultPosition ?? DEFAULT_POSITION_SEC,
        0,
        activeTrack.durationSec
      ),
      volume: clamp(
        options.volume ?? options.defaultVolume ?? DEFAULT_VOLUME,
        MIN_VOLUME,
        MAX_VOLUME
      ),
      scrubbing: false,
      nudge: null,
      nudgePhase: "a",
      demoRunning: options.demoRunning ?? options.defaultDemoRunning ?? false,
      tracks,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => {
    const patch: Partial<VinylIslandState> = {}
    if (options.tracks !== undefined && options.tracks.length > 0) {
      patch.tracks = options.tracks
    }
    if (options.disabled !== undefined) {
      patch.disabled = options.disabled
    }
    if (options.mode !== undefined) {
      patch.mode = options.mode
      patch.expanded = options.mode === "expanded"
      patch.open = options.mode === "expanded"
    }
    if (options.expanded !== undefined) {
      patch.expanded = options.expanded
      patch.open = options.expanded
      if (options.mode === undefined) {
        patch.mode = options.expanded ? "expanded" : "compact"
      }
    }
    if (options.open !== undefined) {
      patch.open = options.open
      patch.expanded = options.open
      if (options.mode === undefined) {
        patch.mode = options.open ? "expanded" : "compact"
      }
    }
    if (options.playing !== undefined) {
      patch.playing = options.playing
    }
    if (options.trackIndex !== undefined) {
      const count = options.tracks?.length ?? VINYL_TRACKS.length
      patch.trackIndex = normalizeTrackIndex(options.trackIndex, count)
    }
    if (options.position !== undefined) {
      patch.position = Math.max(0, options.position)
    }
    if (options.volume !== undefined) {
      patch.volume = clamp(Math.round(options.volume), MIN_VOLUME, MAX_VOLUME)
    }
    if (options.demoRunning !== undefined) {
      patch.demoRunning = options.demoRunning
    }
    return patch
  },
  api: (context) => {
    const change = createChange(context)
    const store = context.store
    let nudgeTimer: ReturnType<typeof setTimeout> | null = null

    const clearNudgeTimer = () => {
      if (nudgeTimer !== null) {
        clearTimeout(nudgeTimer)
        nudgeTimer = null
      }
    }

    const triggerNudge = (direction: "prev" | "next") => {
      clearNudgeTimer()
      const nextPhase = store.get().nudgePhase === "a" ? "b" : "a"
      store.set({ nudge: direction, nudgePhase: nextPhase })
      context.options().onNudgeChange?.(direction)
      nudgeTimer = setTimeout(() => {
        nudgeTimer = null
        if (store.get().nudge !== null) {
          store.set({ nudge: null })
          context.options().onNudgeChange?.(null)
        }
      }, NUDGE_DURATION_MS)
    }

    const setMode = (
      nextMode: VinylIslandMode,
      options?: { event?: Event; reason?: VinylChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (
        nextMode !== "idle" &&
        nextMode !== "compact" &&
        nextMode !== "expanded"
      ) {
        throw new Error(
          `Unknown vinyl island mode "${String(nextMode)}". Modes: idle, compact, expanded.`
        )
      }
      const nextExpanded = nextMode === "expanded"
      const reason = options?.reason ?? "imperative"
      const isAgent = (sourceOf() as string) === "agent"
      const wasExpanded = state.expanded

      if (state.mode === nextMode && state.expanded === nextExpanded && state.open === nextExpanded) {
        return true
      }

      const modeAccepted = change("mode", nextMode, {
        reason,
        event: options?.event,
      })
      if (!modeAccepted) return false

      change("expanded", nextExpanded, {
        reason,
        event: options?.event,
      })
      change("open", nextExpanded, {
        reason,
        event: options?.event,
      })

      const shouldAnimateExit =
        wasExpanded &&
        !nextExpanded &&
        !isAgent &&
        Boolean(context.element("expanded"))

      store.set({
        mode: nextMode,
        expanded: nextExpanded,
        open: nextExpanded,
        instantPanel: isAgent,
        exitingExpanded: nextExpanded ? false : shouldAnimateExit,
      })

      return true
    }

    const setExpanded = (
      expanded: boolean,
      options?: { event?: Event; reason?: VinylChangeReason }
    ): boolean => setMode(expanded ? "expanded" : "compact", options)

    const setOpen = (
      open: boolean,
      options?: { event?: Event; reason?: VinylChangeReason }
    ): boolean => setExpanded(open, options)

    const setPlaying = (
      playing: boolean,
      options?: { event?: Event; reason?: VinylChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.playing === playing) return true
      const accepted = change("playing", playing, {
        reason: options?.reason ?? "toggle-play",
        event: options?.event,
      })
      if (accepted) {
        store.set({ playing })
      }
      return accepted
    }

    const togglePlay = (options?: {
      event?: Event
      reason?: VinylChangeReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.mode === "idle") {
        setMode("compact", {
          event: options?.event,
          reason: options?.reason ?? "toggle-play",
        })
        return setPlaying(true, {
          event: options?.event,
          reason: options?.reason ?? "toggle-play",
        })
      }
      return setPlaying(!state.playing, {
        event: options?.event,
        reason: options?.reason ?? "toggle-play",
      })
    }

    const seek = (
      seconds: number,
      options?: { event?: Event; reason?: VinylChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const track = trackAt(state.tracks, state.trackIndex)
      const clamped = clamp(seconds, 0, track.durationSec)
      const rounded = Math.round(clamped * 10) / 10
      const accepted = change("position", rounded, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        store.set({ position: rounded })
      }
      return accepted
    }

    const selectTrack = (
      trackIndexOrId: number | string,
      options?: {
        event?: Event
        reason?: VinylChangeReason
        nudge?: "prev" | "next"
      }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      let resolvedIndex = state.trackIndex
      if (typeof trackIndexOrId === "number") {
        resolvedIndex = normalizeTrackIndex(trackIndexOrId, state.tracks.length)
      } else {
        const lower = trackIndexOrId.trim().toLowerCase()
        const idx = state.tracks.findIndex(
          (t) =>
            t.id.toLowerCase() === lower ||
            t.title.toLowerCase() === lower ||
            t.artist.toLowerCase() === lower
        )
        if (idx < 0) {
          throw new Error(
            `Unknown vinyl track "${trackIndexOrId}". Tracks: ${state.tracks.map((t) => t.title).join(", ")}.`
          )
        }
        resolvedIndex = idx
      }

      const reason = options?.reason ?? "track-select"
      const accepted = change("trackIndex", resolvedIndex, {
        reason,
        event: options?.event,
      })
      if (!accepted) return false

      store.set({ trackIndex: resolvedIndex })
      seek(0, { event: options?.event, reason })
      if (options?.nudge) {
        triggerNudge(options.nudge)
      }
      return true
    }

    const nextTrack = (options?: {
      event?: Event
      reason?: VinylChangeReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const nextIndex = normalizeTrackIndex(
        state.trackIndex + 1,
        state.tracks.length
      )
      return selectTrack(nextIndex, {
        event: options?.event,
        reason: options?.reason ?? "track-next",
        nudge: "next",
      })
    }

    const prevTrack = (options?: {
      event?: Event
      reason?: VinylChangeReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const prevIndex = normalizeTrackIndex(
        state.trackIndex - 1,
        state.tracks.length
      )
      return selectTrack(prevIndex, {
        event: options?.event,
        reason: options?.reason ?? "track-prev",
        nudge: "prev",
      })
    }

    const stepVolume = (
      delta: number,
      options?: { event?: Event; reason?: VinylChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const step = Number.isFinite(delta) ? delta : 0
      const nextVolume = clamp(
        Math.round(state.volume + step),
        MIN_VOLUME,
        MAX_VOLUME
      )
      if (nextVolume === state.volume) return false
      const accepted = change("volume", nextVolume, {
        reason: options?.reason ?? "volume-step",
        event: options?.event,
      })
      if (accepted) {
        store.set({ volume: nextVolume })
      }
      return accepted
    }

    const playDemo = (options?: {
      event?: Event
      reason?: VinylChangeReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.demoRunning) return true
      const accepted = change("demoRunning", true, {
        reason: options?.reason ?? "demo-step",
        event: options?.event,
      })
      if (accepted) {
        store.set({ demoRunning: true })
      }
      return accepted
    }

    const stopDemo = (options?: {
      event?: Event
      reason?: VinylChangeReason
    }): boolean => {
      const state = store.get()
      if (!state.demoRunning) return true
      const accepted = change("demoRunning", false, {
        reason: options?.reason ?? "demo-stop",
        event: options?.event,
      })
      if (accepted) {
        store.set({ demoRunning: false })
      }
      return accepted
    }

    const setScrubbing = (scrubbing: boolean) => {
      if (store.get().scrubbing !== scrubbing) {
        store.set({ scrubbing })
        context.options().onScrubbingChange?.(scrubbing)
      }
    }

    const finishExpandedExit = () => {
      if (store.get().exitingExpanded) {
        store.set({ exitingExpanded: false })
      }
    }

    const cleanupTimers = () => {
      clearNudgeTimer()
    }

    return {
      setExpanded,
      setOpen,
      setMode,
      togglePlay,
      setPlaying,
      nextTrack,
      prevTrack,
      selectTrack,
      seek,
      stepVolume,
      playDemo,
      stopDemo,
      setScrubbing,
      finishExpandedExit,
      cleanupTimers,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => {
        const track = trackAt(state.tracks, state.trackIndex)
        return {
          "data-mode": state.mode,
          "data-expanded": state.expanded ? "" : undefined,
          "data-open": state.open ? "" : undefined,
          "data-playing": state.playing ? "" : undefined,
          "data-scrubbing": state.scrubbing ? "" : undefined,
          "data-nudge": state.nudge ?? undefined,
          "data-nudge-phase": state.nudge ? state.nudgePhase : undefined,
          "data-demo-running": state.demoRunning ? "" : undefined,
          "data-track-id": track.id,
          "data-sleeve": track.sleeveTone,
          "data-disabled": state.disabled ? "" : undefined,
        }
      },
      bind: (el, { api, store }) => {
        const onKeyDown = (event: KeyboardEvent) => {
          if (event.key === "Escape" && store.get().expanded && !store.get().scrubbing) {
            event.preventDefault()
            api.setExpanded(false, { event, reason: "escape-key" })
          }
        }
        el.addEventListener("keydown", onKeyDown)
        return () => {
          el.removeEventListener("keydown", onKeyDown)
          api.cleanupTimers()
        }
      },
    }),

    chassis: slot({
      attrs: (state) => {
        const track = trackAt(state.tracks, state.trackIndex)
        return {
          "data-mode": state.mode,
          "data-expanded": state.expanded ? "" : undefined,
          "data-playing": state.playing ? "" : undefined,
          "data-scrubbing": state.scrubbing ? "" : undefined,
          "data-nudge": state.nudge ?? undefined,
          "data-nudge-phase": state.nudge ? state.nudgePhase : undefined,
          "data-track-id": track.id,
          "data-sleeve": track.sleeveTone,
        }
      },
    }),

    idle: slot({
      present: (state) => state.mode === "idle" && !state.exitingExpanded,
      attrs: () => ({
        "data-panel": "idle",
      }),
    }),

    compact: slot({
      present: (state) => state.mode === "compact" && !state.exitingExpanded,
      attrs: (state) => ({
        "data-panel": "compact",
        "data-playing": state.playing ? "" : undefined,
      }),
    }),

    trigger: slot({
      role: "button",
      focus: "native",
      press: ({ api }, event) => {
        api.setExpanded(true, { event, reason: "trigger-press" })
      },
      attrs: (state) => ({
        type: "button",
        "aria-expanded": state.expanded ? "true" : "false",
        "aria-disabled": state.disabled ? "true" : undefined,
      }),
    }),

    expanded: slot({
      present: (state) => state.expanded || state.exitingExpanded,
      attrs: (state) => ({
        "data-panel": "expanded",
        "data-open": state.expanded ? "" : undefined,
        "data-closed": state.expanded ? undefined : "",
        "data-agent-hidden": state.expanded ? undefined : "",
      }),
      bind: (el, { api, store }) => {
        let stopAnim = store.get().instantPanel ? () => {} : animateIn(el)
        let exitingNow = false

        const unsub = store.subscribe(() => {
          const { expanded, exitingExpanded, instantPanel } = store.get()
          if (!expanded && exitingExpanded && !exitingNow) {
            exitingNow = true
            stopAnim()
            stopAnim = animateOut(el, () => api.finishExpandedExit())
          } else if (expanded) {
            el.inert = false
            el.removeAttribute("data-ending-style")
            if (exitingNow) {
              exitingNow = false
              stopAnim()
              stopAnim = instantPanel ? () => {} : animateIn(el)
            }
          }
        })

        return () => {
          unsub()
          stopAnim()
          el.inert = false
          el.removeAttribute("data-ending-style")
        }
      },
    }),

    scrubber: slot({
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
      ],
      attrs: (state) => {
        const track = trackAt(state.tracks, state.trackIndex)
        const now = Math.round(clamp(state.position, 0, track.durationSec))
        return {
          tabindex: state.disabled ? "-1" : "0",
          "aria-valuemin": "0",
          "aria-valuemax": String(track.durationSec),
          "aria-valuenow": String(now),
          "aria-valuetext": `${formatSeconds(now)} of ${formatSeconds(track.durationSec)}`,
          "aria-orientation": "horizontal",
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-scrubbing": state.scrubbing ? "" : undefined,
        }
      },
      on: {
        keydown: (event, { el, api, store }) => {
          const state = store.get()
          if (state.disabled) return
          const track = trackAt(state.tracks, state.trackIndex)
          const rtlDir = el && isRTL(el) ? -1 : 1
          const step = event.shiftKey ? 15 : 5
          let next: number | null = null

          if (event.key === "ArrowRight") {
            next = state.position + step * rtlDir
          } else if (event.key === "ArrowLeft") {
            next = state.position - step * rtlDir
          } else if (event.key === "ArrowUp") {
            next = state.position + step
          } else if (event.key === "ArrowDown") {
            next = state.position - step
          } else if (event.key === "PageUp") {
            next = state.position + 20
          } else if (event.key === "PageDown") {
            next = state.position - 20
          } else if (event.key === "Home") {
            next = 0
          } else if (event.key === "End") {
            next = track.durationSec
          }

          if (next !== null) {
            event.preventDefault()
            api.seek(next, { event, reason: "scrub-key" })
          }
        },
      },
      bind: (el, { api, store }) => {
        const win = el.ownerDocument.defaultView ?? window
        let activePointerId: number | null = null
        let startPosition = 0

        const writeScrubPct = (position: number, durationSec: number) => {
          const pct =
            durationSec > 0 ? clamp((position / durationSec) * 100, 0, 100) : 0
          el.style.setProperty("--scrub-pct", `${pct.toFixed(2)}%`)
        }

        const syncVar = () => {
          const state = store.get()
          const track = trackAt(state.tracks, state.trackIndex)
          writeScrubPct(state.position, track.durationSec)
        }

        const positionFromClientX = (clientX: number): number | null => {
          const rect = el.getBoundingClientRect()
          if (rect.width <= 0) return null
          const rawRatio = clamp((clientX - rect.left) / rect.width, 0, 1)
          const ratio = isRTL(el) ? 1 - rawRatio : rawRatio
          const state = store.get()
          const track = trackAt(state.tracks, state.trackIndex)
          return ratio * track.durationSec
        }

        const releaseDrag = () => {
          if (activePointerId !== null) {
            const pid = activePointerId
            activePointerId = null
            try {
              if (el.hasPointerCapture?.(pid)) {
                el.releasePointerCapture(pid)
              }
            } catch {
              // Synthetic test events may lack active pointer capture.
            }
          }
          api.setScrubbing(false)
          win.removeEventListener("pointermove", onPointerMove)
          win.removeEventListener("pointerup", onPointerUp)
          win.removeEventListener("pointercancel", onPointerCancel)
          win.removeEventListener("keydown", onEscape)
        }

        const onPointerMove = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const targetSec = positionFromClientX(event.clientX)
          if (targetSec === null) return
          const state = store.get()
          const track = trackAt(state.tracks, state.trackIndex)
          writeScrubPct(targetSec, track.durationSec)
          api.seek(targetSec, { event, reason: "scrub-drag" })
        }

        const onPointerUp = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const targetSec = positionFromClientX(event.clientX)
          if (targetSec !== null) {
            const state = store.get()
            const track = trackAt(state.tracks, state.trackIndex)
            writeScrubPct(targetSec, track.durationSec)
            api.seek(targetSec, { event, reason: "scrub-drag" })
          }
          releaseDrag()
        }

        const onPointerCancel = (event: PointerEvent) => {
          if (activePointerId !== null && event.pointerId === activePointerId) {
            releaseDrag()
          }
        }

        const onLostCapture = () => {
          if (activePointerId !== null) {
            releaseDrag()
          }
        }

        const onEscape = (event: KeyboardEvent) => {
          if (event.key === "Escape" && activePointerId !== null) {
            event.preventDefault()
            api.seek(startPosition, { event, reason: "escape-key" })
            releaseDrag()
          }
        }

        const onPointerDown = (event: PointerEvent) => {
          if (event.pointerType === "mouse" && event.button !== 0) return
          if (store.get().disabled) return
          event.stopPropagation()

          activePointerId = event.pointerId
          startPosition = store.get().position
          api.setScrubbing(true)

          try {
            el.setPointerCapture(event.pointerId)
          } catch {
            // Synthetic test events may lack a registered pointer id.
          }

          const targetSec = positionFromClientX(event.clientX)
          if (targetSec !== null) {
            const state = store.get()
            const track = trackAt(state.tracks, state.trackIndex)
            writeScrubPct(targetSec, track.durationSec)
            api.seek(targetSec, { event, reason: "scrub-drag" })
          }

          win.addEventListener("pointermove", onPointerMove)
          win.addEventListener("pointerup", onPointerUp)
          win.addEventListener("pointercancel", onPointerCancel)
          win.addEventListener("keydown", onEscape)
        }

        syncVar()
        const unsub = store.subscribe(syncVar)
        el.addEventListener("pointerdown", onPointerDown)
        el.addEventListener("lostpointercapture", onLostCapture)

        return () => {
          releaseDrag()
          unsub()
          el.removeEventListener("pointerdown", onPointerDown)
          el.removeEventListener("lostpointercapture", onLostCapture)
          el.style.removeProperty("--scrub-pct")
        }
      },
    }),
  }),
  agent: {
    actions: [
      "setExpanded",
      "setOpen",
      "togglePlay",
      "nextTrack",
      "prevTrack",
      "seek",
      "stepVolume",
      "playDemo",
      "stopDemo",
    ],
    reveals: true,
  },
})

export type RepeatStepButtonOptions = {
  delay?: number
  repeat?: number
  disabled?: boolean
  onStep?: (details: { count: number; source: RepeatDetails["input"] | "agent" }) => boolean | void
  onHoldChange?: (holding: boolean) => void
}

type RepeatStepButtonState = {
  delay: number
  repeat: number
  disabled: boolean
  holding: boolean
  repeatCount: number
}

export const repeatStepButton = definePrimitive({
  name: "repeat-step-button",
  options: {
    delay: "number",
    repeat: "number",
    disabled: "boolean",
    onStep: "callback",
    onHoldChange: "callback",
  },
  state: (options: RepeatStepButtonOptions): RepeatStepButtonState => ({
    delay: options.delay ?? 320,
    repeat: options.repeat ?? 70,
    disabled: options.disabled ?? false,
    holding: false,
    repeatCount: 0,
  }),
  sync: (options) => ({
    ...(options.delay !== undefined ? { delay: options.delay } : {}),
    ...(options.repeat !== undefined ? { repeat: options.repeat } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const store = context.store

    const press = (): boolean => {
      if (store.get().disabled) return false
      const result = context.options().onStep?.({ count: 1, source: "agent" })
      return result !== false
    }

    const setHolding = (holding: boolean, repeatCount: number) => {
      store.set({ holding, repeatCount })
      context.options().onHoldChange?.(holding)
    }

    const runStep = (details: RepeatDetails): boolean | void => {
      if (store.get().disabled) return false
      store.set({ repeatCount: details.count })
      return context.options().onStep?.({
        count: details.count,
        source: details.input,
      })
    }

    return {
      press,
      setHolding,
      runStep,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "button",
      focus: "native",
      press: {
        none: "bindRepeat manages pointer, keyboard, and click step-repeat; agents invoke press.",
      },
      attrs: (state) => ({
        type: "button",
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
        "data-holding-active": state.holding ? "" : undefined,
        "data-repeat-count":
          state.repeatCount > 0 ? String(state.repeatCount) : undefined,
      }),
      bind: (el, { api, store }) => {
        const unbind = bindRepeat(el, {
          delay: store.get().delay,
          repeat: store.get().repeat,
          keys: [" ", "Enter"],
          disabled: () => store.get().disabled,
          onPress: () => {
            api.setHolding(true, 0)
          },
          onStep: (details) => api.runStep(details),
          onEnd: () => {
            api.setHolding(false, 0)
          },
        })
        return () => {
          unbind()
        }
      },
    }),
  }),
  agent: {
    actions: ["press"],
  },
})
