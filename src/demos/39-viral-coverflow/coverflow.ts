import {
  animateIn,
  announce,
  bindDrag,
  createChange,
  createController,
  createRovingFocus,
  definePrimitive,
  dragThreshold,
  isRTL,
  selects,
  sourceOf,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  DEFAULT_ALBUM_INDEX,
  resolveAlbumIndex,
  VINYL_ALBUMS,
  type AlbumId,
  type VinylAlbum,
} from "./data"

export type CoverflowChangeReason =
  | "imperative"
  | "item-press"
  | "arrow-key"
  | "home-key"
  | "end-key"
  | "drag-flick"
  | "wheel-glide"
  | "disc-toggle"
  | "escape-key"
  | "demo-step"
  | "demo-stop"

export type CoverflowController = {
  selectAlbum: (
    albumOrIndex: string | number,
    options?: { event?: Event; reason?: CoverflowChangeReason }
  ) => boolean
  toggleDisc: (
    force?: boolean,
    options?: { event?: Event; reason?: CoverflowChangeReason }
  ) => boolean
  setOpen: (
    open: boolean,
    options?: { event?: Event; reason?: CoverflowChangeReason }
  ) => boolean
  step: (
    delta: number,
    options?: { event?: Event; reason?: CoverflowChangeReason }
  ) => boolean
  playDemo: (options?: { event?: Event; reason?: CoverflowChangeReason }) => boolean
  stopDemo: (options?: { event?: Event; reason?: CoverflowChangeReason }) => boolean
  focusActive: () => void
  getActiveIndex: () => number
  isDiscOpen: () => boolean
}

export function createCoverflowController() {
  return createController<CoverflowController>()
}

export type CoverflowOptions = {
  albums?: readonly VinylAlbum[]
  activeIndex?: number
  defaultActiveIndex?: number
  onActiveIndexChange?: (
    index: number,
    details: ChangeDetails<CoverflowChangeReason>
  ) => void
  discOpen?: boolean
  defaultDiscOpen?: boolean
  onDiscOpenChange?: (
    open: boolean,
    details: ChangeDetails<CoverflowChangeReason>
  ) => void
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (
    open: boolean,
    details: ChangeDetails<CoverflowChangeReason>
  ) => void
  demoRunning?: boolean
  defaultDemoRunning?: boolean
  onDemoRunningChange?: (
    running: boolean,
    details: ChangeDetails<CoverflowChangeReason>
  ) => void
  instantTray?: boolean
  disabled?: boolean
  controller?: CoverflowController
}

type CoverflowState = {
  albums: readonly VinylAlbum[]
  activeIndex: number
  discOpen: boolean
  open: boolean
  instantTray: boolean
  focused: string | null
  dragging: boolean
  dragPosition: number
  demoRunning: boolean
  disabled: boolean
}

type SleeveSlotProps = {
  value: AlbumId
  index: number
  disabled?: boolean
}

const DRAG_PX_PER_SLEEVE = 172
const WHEEL_STEP_THRESHOLD = 52
const WHEEL_COOLDOWN_MS = 140
const FLICK_VELOCITY_PROJECTION = 0.16
const MAX_FLICK_VELOCITY = 6.5

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function clampAlbumIndex(index: number, count: number): number {
  if (count <= 0) return 0
  return clamp(Math.round(index), 0, count - 1)
}

function albumAt(albums: readonly VinylAlbum[], index: number): VinylAlbum {
  return albums[clampAlbumIndex(index, albums.length)] ?? VINYL_ALBUMS[0]
}

export const coverflow = definePrimitive({
  name: "coverflow",
  options: {
    albums: "value",
    activeIndex: "number",
    defaultActiveIndex: "number",
    onActiveIndexChange: "callback",
    discOpen: "boolean",
    defaultDiscOpen: "boolean",
    onDiscOpenChange: "callback",
    open: "boolean",
    defaultOpen: "boolean",
    onOpenChange: "callback",
    demoRunning: "boolean",
    defaultDemoRunning: "boolean",
    onDemoRunningChange: "callback",
    instantTray: "boolean",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["activeIndex", "discOpen", "open", "demoRunning"],
  live: ["dragPosition"],
  state: (options: CoverflowOptions): CoverflowState => {
    const albums =
      options.albums && options.albums.length > 0 ? options.albums : VINYL_ALBUMS
    const initialIndex = clampAlbumIndex(
      options.activeIndex ?? options.defaultActiveIndex ?? DEFAULT_ALBUM_INDEX,
      albums.length
    )
    const initialOpen =
      options.discOpen ??
      options.open ??
      options.defaultDiscOpen ??
      options.defaultOpen ??
      false
    return {
      albums,
      activeIndex: initialIndex,
      discOpen: initialOpen,
      open: initialOpen,
      instantTray: options.instantTray ?? false,
      focused: null,
      dragging: false,
      dragPosition: initialIndex,
      demoRunning: options.demoRunning ?? options.defaultDemoRunning ?? false,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => {
    const patch: Partial<CoverflowState> = {}
    const count =
      options.albums && options.albums.length > 0
        ? options.albums.length
        : VINYL_ALBUMS.length
    if (options.albums !== undefined && options.albums.length > 0) {
      patch.albums = options.albums
    }
    if (options.activeIndex !== undefined) {
      const clamped = clampAlbumIndex(options.activeIndex, count)
      patch.activeIndex = clamped
      patch.dragPosition = clamped
    }
    if (options.discOpen !== undefined) {
      patch.discOpen = options.discOpen
      patch.open = options.discOpen
    } else if (options.open !== undefined) {
      patch.open = options.open
      patch.discOpen = options.open
    }
    if (options.demoRunning !== undefined) {
      patch.demoRunning = options.demoRunning
    }
    if (options.instantTray !== undefined) {
      patch.instantTray = options.instantTray
    }
    if (options.disabled !== undefined) {
      patch.disabled = options.disabled
    }
    return patch
  },
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    const roving = createRovingFocus<CoverflowState, SleeveSlotProps>(context, {
      slot: "sleeve",
      key: "focused",
      orientation: () => "horizontal",
      loop: () => false,
      remember: false,
      disabled: (item) => store.get().disabled || Boolean(item.props.disabled),
      preferred: (item) => {
        const state = store.get()
        return item.key === albumAt(state.albums, state.activeIndex).id
      },
      claims: (state, item) =>
        item.key === albumAt(state.albums, state.activeIndex).id,
    })

    const setOpen = (
      nextOpen: boolean,
      options?: { event?: Event; reason?: CoverflowChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const target = Boolean(nextOpen)
      const isAgent = (sourceOf() as string) === "agent"
      if (state.discOpen === target && state.open === target) {
        if (isAgent && target && !state.instantTray) {
          store.set({ instantTray: true })
        }
        return true
      }

      const prevInstant = state.instantTray
      const reason = options?.reason ?? "disc-toggle"
      store.set({ instantTray: isAgent })

      const accepted = change("discOpen", target, {
        reason,
        event: options?.event,
      })
      if (!accepted) {
        store.set({ instantTray: prevInstant })
        return false
      }

      change("open", target, {
        reason,
        event: options?.event,
      })

      store.set({
        discOpen: target,
        open: target,
        instantTray: Boolean(context.options().instantTray ?? isAgent),
      })

      if (reason !== "demo-step") {
        const active = albumAt(state.albums, state.activeIndex)
        announce(
          target
            ? `${active.title} vinyl spinning at 33⅓ RPM, liner notes opened.`
            : `${active.title} vinyl retracted.`
        )
      }
      return true
    }

    const selectByIndex = (
      nextIndex: number,
      options?: { event?: Event; reason?: CoverflowChangeReason; keepDisc?: boolean }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const clamped = clampAlbumIndex(nextIndex, state.albums.length)
      const reason = options?.reason ?? "imperative"
      const activeAlbum = albumAt(state.albums, clamped)

      if (clamped !== state.activeIndex) {
        const accepted = change("activeIndex", clamped, {
          reason,
          event: options?.event,
        })
        if (!accepted) return false

        store.set({
          activeIndex: clamped,
          dragPosition: clamped,
        })

        if (state.discOpen && !options?.keepDisc) {
          setOpen(false, { event: options?.event, reason })
        }

        if (reason !== "demo-step") {
          announce(
            `${activeAlbum.title} by ${activeAlbum.artist}, album ${clamped + 1} of ${state.albums.length}.`
          )
        }
      } else if (state.dragPosition !== clamped) {
        store.set({ dragPosition: clamped })
      }

      roving.remember(activeAlbum.id)
      return true
    }

    const selectAlbum = (
      albumOrIndex: string | number,
      options?: { event?: Event; reason?: CoverflowChangeReason }
    ): boolean => {
      const state = store.get()
      const idx = resolveAlbumIndex(albumOrIndex, state.albums)
      return selectByIndex(idx, {
        event: options?.event,
        reason: options?.reason ?? "imperative",
      })
    }

    const toggleDisc = (
      force?: boolean,
      options?: { event?: Event; reason?: CoverflowChangeReason }
    ): boolean => {
      const state = store.get()
      const next = typeof force === "boolean" ? force : !state.discOpen
      return setOpen(next, {
        event: options?.event,
        reason: options?.reason ?? "disc-toggle",
      })
    }

    const step = (
      delta: number,
      options?: { event?: Event; reason?: CoverflowChangeReason }
    ): boolean => {
      const state = store.get()
      if (!Number.isFinite(delta) || delta === 0) return false
      const target = clampAlbumIndex(
        state.activeIndex + Math.trunc(delta),
        state.albums.length
      )
      return selectByIndex(target, {
        event: options?.event,
        reason: options?.reason ?? "imperative",
      })
    }

    const playDemo = (options?: {
      event?: Event
      reason?: CoverflowChangeReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.demoRunning) return true
      const accepted = change("demoRunning", true, {
        reason: options?.reason ?? "demo-step",
        event: options?.event,
      })
      if (!accepted) return false
      store.set({ demoRunning: true })
      announce("Playing 3D vinyl coverflow choreography.")
      return true
    }

    const stopDemo = (options?: {
      event?: Event
      reason?: CoverflowChangeReason
    }): boolean => {
      const state = store.get()
      if (!state.demoRunning) return true
      const accepted = change("demoRunning", false, {
        reason: options?.reason ?? "demo-stop",
        event: options?.event,
      })
      if (!accepted) return false
      store.set({ demoRunning: false })
      return true
    }

    const setDragState = (dragging: boolean, dragPosition: number) => {
      store.set({ dragging, dragPosition })
    }

    const focusActive = () => {
      const state = store.get()
      const active = albumAt(state.albums, state.activeIndex)
      roving.focus(active.id)
    }

    const allAlbums = () =>
      store.get().albums.map((album) => ({
        value: album.id,
        label: album.title,
      }))

    return {
      roving,
      selectAlbum,
      selectByIndex,
      toggleDisc,
      setOpen,
      step,
      playDemo,
      stopDemo,
      setDragState,
      focusActive,
      getActiveIndex: () => store.get().activeIndex,
      isDiscOpen: () => store.get().discOpen,
      allAlbums,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => {
        const active = albumAt(state.albums, state.activeIndex)
        return {
          "aria-roledescription": "3D coverflow carousel",
          "data-active-index": String(state.activeIndex),
          "data-active-album": active.id,
          "data-disc-open": state.discOpen ? "" : undefined,
          "data-dragging": state.dragging ? "" : undefined,
          "data-demo-running": state.demoRunning ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
        }
      },
    }),

    stage: slot({
      attrs: (state) => ({
        "data-dragging": state.dragging ? "" : undefined,
        "data-disc-open": state.discOpen ? "" : undefined,
      }),
      bind: (el, { api, store }) => {
        let stopDrag: (() => void) | null = null
        let wheelAccum = 0
        let lastWheelStepAt = 0

        const onPointerDown = (down: PointerEvent) => {
          if (down.pointerType === "mouse" && down.button !== 0) return
          const state = store.get()
          if (state.disabled) return

          const targetEl = down.target as HTMLElement | null
          if (
            targetEl?.closest(
              'button, [role="switch"], [data-slot="coverflow-tray"]'
            )
          ) {
            return
          }

          const startX = down.clientX
          const startIndex = state.activeIndex
          const count = state.albums.length
          const maxIndex = Math.max(0, count - 1)
          let dragStarted = false
          let lastX = startX
          let lastTime = down.timeStamp || performance.now()
          let velocitySlotsPerSec = 0
          let currentPos = startIndex

          stopDrag?.()
          stopDrag = bindDrag(el, down, {
            threshold: dragThreshold,
            cancelOnEscape: true,
            onStart: () => {
              if (store.get().disabled) return false
              if (store.get().demoRunning) {
                api.stopDemo({ event: down, reason: "drag-flick" })
              }
              dragStarted = true
              api.setDragState(true, startIndex)
              return true
            },
            onMove: ({ x, event }) => {
              const rtl = isRTL(el)
              const now = event.timeStamp || performance.now()
              const dt = Math.max(8, now - lastTime) / 1000
              const dx = x - lastX
              const dir = rtl ? -1 : 1
              const instantVel = ((-dx / DRAG_PX_PER_SLEEVE) * dir) / dt
              velocitySlotsPerSec = clamp(
                velocitySlotsPerSec * 0.45 + instantVel * 0.55,
                -MAX_FLICK_VELOCITY,
                MAX_FLICK_VELOCITY
              )
              lastX = x
              lastTime = now

              const totalDelta = ((startX - x) / DRAG_PX_PER_SLEEVE) * dir
              const rawPos = startIndex + totalDelta
              if (rawPos < 0) {
                currentPos = rawPos * 0.28
              } else if (rawPos > maxIndex) {
                currentPos = maxIndex + (rawPos - maxIndex) * 0.28
              } else {
                currentPos = rawPos
              }
              api.setDragState(true, currentPos)
            },
            onEnd: (upEvent, canceled) => {
              stopDrag = null
              if (!dragStarted) return
              if (canceled) {
                api.setDragState(false, startIndex)
                return
              }
              const projected =
                currentPos + velocitySlotsPerSec * FLICK_VELOCITY_PROJECTION
              const targetIndex = clampAlbumIndex(projected, count)
              api.setDragState(false, targetIndex)
              api.selectByIndex(targetIndex, {
                event: upEvent,
                reason: "drag-flick",
              })
            },
          })
        }

        const onWheel = (event: WheelEvent) => {
          const state = store.get()
          if (state.disabled) return
          const horizontal = Math.abs(event.deltaX) >= Math.abs(event.deltaY)
          const rawDelta = horizontal ? event.deltaX : event.deltaY
          if (rawDelta === 0) return

          const rtl = isRTL(el)
          const signedDelta = horizontal && rtl ? -rawDelta : rawDelta
          const atStart = state.activeIndex === 0 && signedDelta < 0
          const atEnd =
            state.activeIndex >= state.albums.length - 1 && signedDelta > 0

          if (atStart || atEnd) {
            wheelAccum = 0
            return
          }

          event.preventDefault()
          const now = performance.now()
          if (now - lastWheelStepAt < WHEEL_COOLDOWN_MS) return

          wheelAccum += signedDelta
          if (Math.abs(wheelAccum) >= WHEEL_STEP_THRESHOLD) {
            const direction = wheelAccum > 0 ? 1 : -1
            wheelAccum = 0
            lastWheelStepAt = now
            if (state.demoRunning) {
              api.stopDemo({ event, reason: "wheel-glide" })
            }
            api.step(direction, { event, reason: "wheel-glide" })
          }
        }

        el.addEventListener("pointerdown", onPointerDown)
        el.addEventListener("wheel", onWheel, { passive: false })
        return () => {
          stopDrag?.()
          stopDrag = null
          el.removeEventListener("pointerdown", onPointerDown)
          el.removeEventListener("wheel", onWheel)
        }
      },
    }),

    track: slot({
      role: "listbox",
      keys: {
        none: "ArrowLeft, ArrowRight, Home, End, Enter, Space, and Escape are handled on roving sleeve options.",
      },
      attrs: () => ({
        "aria-orientation": "horizontal",
      }),
    }),

    sleeve: slot<SleeveSlotProps>({
      role: "option",
      focus: "roving",
      keys: ["ArrowLeft", "ArrowRight", "Home", "End", "Enter", " ", "Escape"],
      props: {
        value: "string",
        index: "number",
        disabled: "boolean",
      },
      selects: selects({
        focused: ({ key }) => [key, null],
      }),
      attrs: (state, part) => {
        const isActive = part.props.index === state.activeIndex
        const isDisabled = state.disabled || Boolean(part.props.disabled)
        const isDiscOpen = isActive && state.discOpen
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-selected": isActive ? "true" : "false",
          "aria-posinset": String(part.props.index + 1),
          "aria-setsize": String(state.albums.length),
          "aria-disabled": isDisabled ? "true" : undefined,
          "data-active": isActive ? "" : undefined,
          "data-disc-open": isDiscOpen ? "" : undefined,
          "data-dragging": state.dragging ? "" : undefined,
          "data-album": part.props.value,
          "data-index": String(part.props.index),
        }
      },
      press: ({ api, store, props }, event) => {
        const state = store.get()
        if (state.disabled || props.disabled) return
        if (state.demoRunning) {
          api.stopDemo({ event, reason: "item-press" })
        }
        if (props.index === state.activeIndex) {
          api.toggleDisc(undefined, { event, reason: "disc-toggle" })
        } else {
          api.selectByIndex(props.index, { event, reason: "item-press" })
          api.roving.focus(props.value)
        }
      },
      on: {
        keydown: (event, { el, api, store, props }) => {
          const state = store.get()
          if (state.disabled || props.disabled || !el) return

          if (event.key === "Escape" && state.discOpen) {
            event.preventDefault()
            api.setOpen(false, { event, reason: "escape-key" })
            api.focusActive()
            return
          }

          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            if (state.demoRunning) {
              api.stopDemo({ event, reason: "item-press" })
            }
            if (props.index === state.activeIndex) {
              api.toggleDisc(undefined, { event, reason: "disc-toggle" })
            } else {
              api.selectByIndex(props.index, { event, reason: "item-press" })
            }
            return
          }

          const moved = api.roving.keydown(event, el)
          if (moved) {
            if (state.demoRunning) {
              api.stopDemo({ event, reason: "arrow-key" })
            }
            const reason: CoverflowChangeReason =
              event.key === "Home"
                ? "home-key"
                : event.key === "End"
                  ? "end-key"
                  : "arrow-key"
            api.selectAlbum(moved.key, { event, reason })
          }
        },
      },
      bind: (el, part) => {
        const { store, api } = part
        const unbindRoving = api.roving.bind(el, part)

        const syncGeometry = () => {
          const state = store.get()
          const index = part.props.index
          const rtl = isRTL(el)
          const pos = state.dragging ? state.dragPosition : state.activeIndex
          const rawOffset = (index - pos) * (rtl ? -1 : 1)
          const absOffset = Math.abs(rawOffset)
          const sign = rawOffset === 0 ? 0 : rawOffset > 0 ? 1 : -1
          const side = Math.min(1, absOffset)
          const zIndex = Math.max(1, Math.round(50 - absOffset * 10))
          const isCenter = index === state.activeIndex
          let discShift = 0
          if (state.discOpen && !state.dragging) {
            if (isCenter) {
              discShift = rtl ? 42 : -42
            } else if (rawOffset > 0) {
              discShift = rtl ? -48 : 48
            }
          }

          el.style.setProperty("--cf-offset", rawOffset.toFixed(4))
          el.style.setProperty("--cf-abs", absOffset.toFixed(4))
          el.style.setProperty("--cf-sign", String(sign))
          el.style.setProperty("--cf-side", side.toFixed(4))
          el.style.setProperty("--cf-z", String(zIndex))
          el.style.setProperty("--cf-disc-shift", `${discShift}px`)
        }

        syncGeometry()
        const unsubscribe = store.subscribe(syncGeometry)
        const docEl = el.ownerDocument?.documentElement
        let dirObserver: MutationObserver | null = null
        if (docEl && typeof MutationObserver !== "undefined") {
          dirObserver = new MutationObserver(syncGeometry)
          dirObserver.observe(docEl, {
            attributes: true,
            attributeFilter: ["dir"],
          })
        }
        return () => {
          dirObserver?.disconnect()
          unsubscribe()
          unbindRoving()
          el.style.removeProperty("--cf-offset")
          el.style.removeProperty("--cf-abs")
          el.style.removeProperty("--cf-sign")
          el.style.removeProperty("--cf-side")
          el.style.removeProperty("--cf-z")
          el.style.removeProperty("--cf-disc-shift")
        }
      },
    }),

    tray: slot({
      role: "region",
      present: (state) => state.discOpen,
      attrs: (state) => ({
        "data-open": state.discOpen ? "" : undefined,
        "data-instant": state.instantTray ? "" : undefined,
      }),
      bind: (el, { store }) => {
        const stopAnim =
          store.get().instantTray || (sourceOf() as string) === "agent"
            ? () => {}
            : animateIn(el)
        return () => {
          stopAnim()
        }
      },
    }),
  }),
  agent: {
    actions: [
      "selectAlbum",
      "toggleDisc",
      "setOpen",
      "step",
      "playDemo",
      "stopDemo",
    ],
    items: (api) => api.allAlbums(),
    reveals: true,
  },
})
