import {
  createChange,
  createMove,
  createPreview,
  createRovingFocus,
  createViewport,
  css,
  definePrimitive,
  live,
  selects,
  spatialMove,
  type ChangeDetails,
  type MoveDraft,
  type MovePoint,
  type MoveReason,
  type PreviewReason,
  type SpatialRect,
  type Viewport,
  type ViewportReason,
} from "@ui-sdk/core"
import {
  boundingRectOf,
  CARD_HEIGHT,
  CARD_WIDTH,
  computeSpatialNeighbors,
  EXHIBITS,
  exhibitRectOf,
  FLOOR_BOUNDS,
  GALLERY_LAYOUTS,
  positionsForLayout,
  type GalleryLayoutId,
  type SpatialExhibit,
  type SpatialNeighbors,
} from "./exhibits"

// "layout-preset" is a domain-specific layout transition reason beyond ReasonVocabulary.
export type SpatialGalleryLayoutReason = "layout-preset" | "imperative"
export type SpatialGallerySelectReason = "item-press" | "escape-key" | "imperative"
export type SpatialGalleryMoveReason = MoveReason | "layout-preset"

export type SpatialGalleryController = {
  focusExhibit: (exhibitIdOrTitle: string) => boolean
  moveExhibit: (exhibitIdOrTitle: string, x: number, y: number) => boolean
  setLayout: (layoutId: string) => boolean
  setZoom: (zoom: number) => boolean
  panTo: (x: number, y: number) => boolean
  fitAll: () => boolean
  resetFloor: () => boolean
  selectExhibit: (id: string | null) => boolean
  neighbors: (id: string) => SpatialNeighbors
  getViewport: () => Viewport
}

export type SpatialGalleryOptions = {
  exhibits?: SpatialExhibit[]
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (
    value: string | null,
    details: ChangeDetails<SpatialGallerySelectReason>
  ) => void
  layout?: GalleryLayoutId
  defaultLayout?: GalleryLayoutId
  onLayoutChange?: (
    layout: GalleryLayoutId,
    details: ChangeDetails<SpatialGalleryLayoutReason>
  ) => void
  positions?: Record<string, MovePoint>
  defaultPositions?: Record<string, MovePoint>
  onPositionsChange?: (
    positions: Record<string, MovePoint>,
    details: ChangeDetails<SpatialGalleryMoveReason>
  ) => void
  viewport?: Viewport
  defaultViewport?: Viewport
  onViewportChange?: (
    viewport: Viewport,
    details: ChangeDetails<ViewportReason>
  ) => void
  onPreviewChange?: (
    preview: string | null,
    details: ChangeDetails<PreviewReason>
  ) => void
  disabled?: boolean
  controller?: SpatialGalleryController
}

type SpatialGalleryState = {
  exhibits: SpatialExhibit[]
  value: string | null
  layout: GalleryLayoutId
  positions: Record<string, MovePoint>
  viewport: Viewport
  focused: string | null
  preview: string | null
  moving: MoveDraft | null
  flying: boolean
  disabled: boolean
}

type ExhibitSlotProps = {
  value: string
  disabled?: boolean
}

const MIN_ZOOM = 0.4
const MAX_ZOOM = 1.8
const DEFAULT_VIEWPORT: Viewport = { x: 24, y: 18, zoom: 0.78 }

function normalizeText(input: string): string {
  return input.trim().toLowerCase()
}

export const spatialGallery = definePrimitive({
  name: "spatial-gallery",
  options: {
    exhibits: "list",
    value: "string",
    defaultValue: "string",
    onValueChange: "callback",
    layout: "string",
    defaultLayout: "string",
    onLayoutChange: "callback",
    positions: "value",
    defaultPositions: "value",
    onPositionsChange: "callback",
    viewport: "value",
    defaultViewport: "value",
    onViewportChange: "callback",
    onPreviewChange: "callback",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["value", "layout", "positions", "viewport"],
  live: ["viewport", "moving", "flying"],
  state: (options: SpatialGalleryOptions): SpatialGalleryState => {
    const initialLayout = options.layout ?? options.defaultLayout ?? "salon"
    return {
      exhibits: options.exhibits ?? EXHIBITS,
      value: options.value ?? options.defaultValue ?? null,
      layout: initialLayout,
      positions:
        options.positions ??
        options.defaultPositions ??
        positionsForLayout(initialLayout),
      viewport: options.viewport ?? options.defaultViewport ?? DEFAULT_VIEWPORT,
      focused: null,
      preview: null,
      moving: null,
      flying: false,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => ({
    ...(options.exhibits !== undefined ? { exhibits: options.exhibits } : {}),
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.layout !== undefined ? { layout: options.layout } : {}),
    ...(options.positions !== undefined ? { positions: options.positions } : {}),
    ...(options.viewport !== undefined ? { viewport: options.viewport } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store
    let flyTimer: ReturnType<typeof setTimeout> | undefined
    let suppressPressUntil = 0

    const clearFlyTimer = () => {
      if (flyTimer !== undefined) {
        clearTimeout(flyTimer)
        flyTimer = undefined
      }
    }

    const startFly = () => {
      clearFlyTimer()
      store.set({ flying: true })
      flyTimer = setTimeout(() => {
        flyTimer = undefined
        store.set({ flying: false })
      }, 480)
    }

    const stopFly = () => {
      clearFlyTimer()
      if (store.get().flying) {
        store.set({ flying: false })
      }
    }

    let wasMoving = false
    context.onDestroy(
      store.subscribe(() => {
        const isMoving = store.get().moving !== null
        if (wasMoving && !isMoving) {
          suppressPressUntil = Date.now() + 120
        }
        wasMoving = isMoving
      })
    )
    context.onDestroy(clearFlyTimer)

    const rectForKey = (el: HTMLElement | undefined, key: string): SpatialRect => {
      const { positions, exhibits } = store.get()
      const known = exhibitRectOf(key, positions, exhibits)
      if (known) return known
      if (el) {
        const box = el.getBoundingClientRect()
        return { left: box.left, top: box.top, right: box.right, bottom: box.bottom }
      }
      return { left: 0, top: 0, right: CARD_WIDTH, bottom: CARD_HEIGHT }
    }

    const viewport = createViewport<SpatialGalleryState>(context, {
      key: "viewport",
      surface: () => context.element("root"),
      minZoom: () => MIN_ZOOM,
      maxZoom: () => MAX_ZOOM,
      set: (value, details) => change("viewport", value, details),
      message: (zoom) => `Exhibition floor zoom ${Math.round(zoom * 100)} percent`,
    })

    const roving = createRovingFocus<SpatialGalleryState, ExhibitSlotProps>(
      context,
      {
        slot: "exhibit",
        key: "focused",
        disabled: (item) => store.get().disabled || !!item.props.disabled,
        claims: (state, item) => state.value === null || item.key === state.value,
        move: spatialMove({
          rect: (el, key) => rectForKey(el, key),
        }),
      }
    )

    const move = createMove<SpatialGalleryState>(context, {
      key: "positions",
      draft: "moving",
      set: (value, details) => change("positions", value, details),
      step: () => 16,
      largeStep: () => 64,
      scale: () => viewport.get().zoom,
      bounds: () => FLOOR_BOUNDS,
      disabled: (key) => {
        if (store.get().disabled) return true
        return Boolean(context.props<ExhibitSlotProps>("exhibit", key)?.disabled)
      },
      label: (key) =>
        store.get().exhibits.find((item) => item.id === key)?.title ?? key,
    })

    const flyToRect = (
      rect: SpatialRect,
      options?: { minZoom?: number; reason?: ViewportReason; event?: Event }
    ) => {
      const surface = context.element("root")
      const width = surface?.clientWidth || 960
      const height = surface?.clientHeight || 560
      const current = viewport.get()
      const targetZoom = Math.min(
        MAX_ZOOM,
        Math.max(options?.minZoom ?? current.zoom, current.zoom)
      )
      const cx = (rect.left + rect.right) / 2
      const cy = (rect.top + rect.bottom) / 2
      startFly()
      return viewport.setViewport(
        {
          x: Math.round(width / 2 - cx * targetZoom),
          y: Math.round(height / 2 - cy * targetZoom),
          zoom: Number(targetZoom.toFixed(2)),
        },
        { reason: options?.reason ?? "imperative", event: options?.event }
      )
    }

    const preview = createPreview<SpatialGalleryState>(context, {
      key: "preview",
      slot: "exhibit",
      value: () => store.get().value,
      set: (value, details) => change("preview", value, details),
      choose: (key, details) => {
        const applied = change("value", key, details)
        if (applied) {
          const rect = rectForKey(context.element("exhibit", key), key)
          flyToRect(rect, { minZoom: 0.92, reason: "imperative" })
        }
        return applied
      },
      disabled: (key) =>
        store.get().disabled ||
        Boolean(context.props<ExhibitSlotProps>("exhibit", key)?.disabled),
      label: (key) =>
        store.get().exhibits.find((item) => item.id === key)?.title ?? key,
    })

    const resolveExhibitId = (input: string): string => {
      const { exhibits } = store.get()
      const target = normalizeText(String(input ?? ""))
      const match = exhibits.find(
        (item) =>
          normalizeText(item.id) === target ||
          normalizeText(item.title) === target ||
          normalizeText(item.code) === target
      )
      if (!match) {
        const valid = exhibits.map((item) => `${item.title} (${item.id})`).join(", ")
        throw new Error(`Unknown exhibit "${input}". Available exhibits: ${valid}.`)
      }
      return match.id
    }

    const resolveLayoutId = (input: string): GalleryLayoutId => {
      const target = normalizeText(String(input ?? ""))
      const match = GALLERY_LAYOUTS.find(
        (item) =>
          normalizeText(item.id) === target || normalizeText(item.label) === target
      )
      if (!match) {
        const valid = GALLERY_LAYOUTS.map((item) => item.id).join(", ")
        throw new Error(`Unknown layout "${input}". Layouts: ${valid}.`)
      }
      return match.id
    }

    const fitAll = (reason: ViewportReason = "imperative") => {
      const { positions, exhibits } = store.get()
      const rect = boundingRectOf(positions, exhibits)
      startFly()
      const surface = context.element("root")
      if (surface && surface.clientWidth > 0 && surface.clientHeight > 0) {
        return viewport.fit(rect, { padding: 56, maxZoom: 1 }, { reason })
      }
      const w = 960
      const h = 560
      const padding = 56
      const rectW = Math.max(1, rect.right - rect.left)
      const rectH = Math.max(1, rect.bottom - rect.top)
      const zoom = Math.min(
        1,
        Math.max(
          MIN_ZOOM,
          Number(Math.min((w - padding * 2) / rectW, (h - padding * 2) / rectH).toFixed(2))
        )
      )
      const cx = (rect.left + rect.right) / 2
      const cy = (rect.top + rect.bottom) / 2
      return viewport.setViewport(
        {
          x: Math.round(w / 2 - cx * zoom),
          y: Math.round(h / 2 - cy * zoom),
          zoom,
        },
        { reason }
      )
    }

    const focusExhibit = (exhibitIdOrTitle: string) => {
      if (store.get().disabled) return false
      const id = resolveExhibitId(exhibitIdOrTitle)
      roving.focus(id)
      preview.clear({ reason: "imperative" })
      const selected = change("value", id, { reason: "imperative" })
      const rect = rectForKey(context.element("exhibit", id), id)
      flyToRect(rect, { minZoom: 0.96, reason: "imperative" })
      return selected
    }

    const moveExhibit = (exhibitIdOrTitle: string, x: number, y: number) => {
      if (store.get().disabled) return false
      const id = resolveExhibitId(exhibitIdOrTitle)
      const nx = Number(x)
      const ny = Number(y)
      if (!Number.isFinite(nx) || !Number.isFinite(ny)) {
        throw new Error(`Coordinates must be finite numbers, received (${x}, ${y}).`)
      }
      return move.moveTo(id, { x: Math.round(nx), y: Math.round(ny) }, { reason: "imperative" })
    }

    const setLayout = (layoutId: string) => {
      if (store.get().disabled) return false
      const nextLayout = resolveLayoutId(layoutId)
      const layoutApplied = change("layout", nextLayout, {
        reason: "layout-preset",
      })
      if (!layoutApplied) return false
      const nextPositions = positionsForLayout(nextLayout)
      change("positions", nextPositions, { reason: "layout-preset" })
      const rect = boundingRectOf(nextPositions, store.get().exhibits)
      const cx = (rect.left + rect.right) / 2
      const cy = (rect.top + rect.bottom) / 2
      const surface = context.element("root")
      const w = surface?.clientWidth || 960
      const h = surface?.clientHeight || 560
      const { zoom } = viewport.get()
      startFly()
      viewport.setViewport(
        {
          x: Math.round(w / 2 - cx * zoom),
          y: Math.round(h / 2 - cy * zoom),
          zoom,
        },
        { reason: "imperative" }
      )
      return true
    }

    const setZoom = (zoom: number) => {
      if (store.get().disabled) return false
      const numeric = Number(zoom)
      if (!Number.isFinite(numeric) || numeric <= 0) {
        throw new Error(
          `Zoom must be a number between ${MIN_ZOOM} and ${MAX_ZOOM}, received "${zoom}".`
        )
      }
      const clamped = Number(
        Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, numeric)).toFixed(2)
      )
      startFly()
      return viewport.zoomTo(clamped, undefined, { reason: "imperative" })
    }

    const panTo = (x: number, y: number) => {
      if (store.get().disabled) return false
      const nx = Number(x)
      const ny = Number(y)
      if (!Number.isFinite(nx) || !Number.isFinite(ny)) {
        throw new Error(`Pan target must be finite numbers, received (${x}, ${y}).`)
      }
      const surface = context.element("root")
      const w = surface?.clientWidth || 960
      const h = surface?.clientHeight || 560
      const { zoom } = viewport.get()
      startFly()
      return viewport.setViewport(
        {
          x: Math.round(w / 2 - nx * zoom),
          y: Math.round(h / 2 - ny * zoom),
          zoom,
        },
        { reason: "imperative" }
      )
    }

    const resetFloor = () => {
      if (store.get().disabled) return false
      const layoutApplied = change("layout", "salon", { reason: "layout-preset" })
      if (!layoutApplied) return false
      change("positions", positionsForLayout("salon"), { reason: "layout-preset" })
      change("value", null, { reason: "imperative" })
      preview.clear({ reason: "imperative" })
      startFly()
      viewport.setViewport(DEFAULT_VIEWPORT, { reason: "imperative" })
      return true
    }

    const selectExhibit = (id: string | null) => {
      if (store.get().disabled) return false
      if (id === null) {
        return change("value", null, { reason: "imperative" })
      }
      return focusExhibit(id)
    }

    const allItems = () =>
      store.get().exhibits.map((item) => ({
        value: item.id,
        label: item.title,
      }))

    const neighbors = (id: string) => {
      const { positions, exhibits } = store.get()
      return computeSpatialNeighbors(id, positions, exhibits)
    }

    const getViewport = () => viewport.get()

    const handleExhibitKeydown = (
      event: KeyboardEvent,
      el: HTMLElement | undefined,
      key: string
    ) => {
      if (move.keydown(event, key)) {
        stopFly()
        const rect = rectForKey(el, key)
        viewport.reveal(rect, { padding: 48 }, { reason: "imperative" })
        return
      }
      if (event.key === "Escape") {
        if (store.get().preview !== null) {
          preview.keydown(event, key)
          return
        }
        if (store.get().value !== null) {
          event.preventDefault()
          change("value", null, { reason: "escape-key", event })
          return
        }
      }
      if (preview.keydown(event, key)) {
        return
      }
      if (el) {
        const moved = roving.keydown(event, el)
        if (moved) {
          preview.show(moved.key, { reason: "list-navigation", event })
        }
      }
    }

    const handleExhibitFocus = (
      event: FocusEvent,
      el: HTMLElement | undefined,
      key: string
    ) => {
      const rect = rectForKey(el, key)
      startFly()
      viewport.reveal(rect, { padding: 56 }, { reason: "focus-in", event })
    }

    const handleExhibitPress = (key: string, event?: Event) => {
      if (store.get().disabled) return
      roving.focus(key)
      if (Date.now() < suppressPressUntil) {
        change("value", key, { reason: "item-press", event })
        return
      }
      preview.choose(key, { event })
    }

    return {
      viewport,
      roving,
      move,
      preview,
      allItems,
      focusExhibit,
      moveExhibit,
      setLayout,
      setZoom,
      panTo,
      fitAll,
      resetFloor,
      selectExhibit,
      neighbors,
      getViewport,
      stopFly,
      handleExhibitKeydown,
      handleExhibitFocus,
      handleExhibitPress,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "listbox",
      keys: [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Home",
        "End",
        "Enter",
        " ",
        "Escape",
        "+",
        "-",
        "0",
      ],
      attrs: (state) => ({
        "aria-roledescription": "spatial exhibition floor",
        "data-layout": state.layout,
        "data-disabled": state.disabled ? "" : undefined,
        style: css({
          position: "relative",
          overflow: "clip",
          "touch-action": "none",
        }),
      }),
      on: {
        wheel: (event, { api }) => {
          api.stopFly()
          api.viewport.wheel(event)
        },
        pointerdown: (event, { api }) => {
          const target = event.target as HTMLElement | null
          if (target?.closest('[data-slot="spatial-gallery-exhibit"]')) return
          api.stopFly()
          api.viewport.pointerdown(event)
        },
        keydown: (event, { api }) => {
          if (api.viewport.keydown(event)) {
            api.stopFly()
          }
        },
        focusout: (event, { el, api }) => {
          if (el?.contains(event.relatedTarget as Node)) return
          api.preview.clear({ reason: "focus-out", event })
        },
      },
    }),
    pane: slot({
      role: "none",
      attrs: () => ({
        style: css({
          position: "absolute",
          inset: "0",
          overflow: "scroll",
          "scrollbar-width": "none",
          "touch-action": "none",
          "pointer-events": "none",
        }),
      }),
      bind: (el, { api }) => api.viewport.bindFindable(el),
    }),
    world: slot({
      role: "none",
      attrs: () => ({
        style: css({
          position: "absolute",
          left: "0",
          top: "0",
          "pointer-events": "auto",
        }),
      }),
      live: live((state, { api }) => ({
        style: api.viewport.style(state),
        "data-flying": state.flying ? "" : undefined,
      })),
    }),
    exhibit: slot<
      ExhibitSlotProps,
      {
        selected: boolean
        focused: boolean
        previewing: boolean
        dragging: boolean
        disabled: boolean
        x: number
        y: number
      }
    >({
      role: "option",
      focus: "roving",
      props: {
        value: "string",
        disabled: "boolean",
      },
      selects: selects({
        value: ({ key }) => [key],
        focused: ({ key }) => [key, null],
        preview: ({ key }) => [key, null],
        positions: ({ key }) => [key],
      }),
      state: (state, part) => {
        const pos = state.positions[part.key] ?? { x: 0, y: 0 }
        return {
          selected: state.value === part.key,
          focused: state.focused === part.key,
          previewing: state.preview === part.key,
          dragging: part.api.move.dragging(state, part.key),
          disabled: state.disabled || !!part.props.disabled,
          x: pos.x,
          y: pos.y,
        }
      },
      attrs: (state, part) => {
        const pos = state.positions[part.key] ?? { x: 0, y: 0 }
        const selected = state.value === part.key
        const focused = state.focused === part.key
        const previewing = state.preview === part.key
        const disabled = state.disabled || !!part.props.disabled
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-selected": String(selected),
          "aria-disabled": disabled ? "true" : undefined,
          "aria-roledescription": "exhibit card",
          "data-selected": selected ? "" : undefined,
          "data-focused": focused ? "" : undefined,
          "data-previewing": previewing ? "" : undefined,
          "data-disabled": disabled ? "" : undefined,
          style: css({
            position: "absolute",
            left: `${pos.x}px`,
            top: `${pos.y}px`,
            "touch-action": "none",
          }),
        }
      },
      live: live((state, { api, key }) => ({
        "data-dragging": api.move.dragging(state, key) ? "" : undefined,
        style: api.move.style(state, key),
      })),
      press: ({ key, api }, event) => api.handleExhibitPress(key, event),
      on: {
        focus: (event, { el, key, api }) =>
          api.handleExhibitFocus(event, el, key),
        keydown: (event, { el, key, api }) =>
          api.handleExhibitKeydown(event, el, key),
        pointerdown: (event, { el, key, api }) => {
          event.stopPropagation()
          api.stopFly()
          api.roving.remember(key)
          if (el) api.move.pointerdown(event, key, el)
        },
        pointerenter: (event, { key, store, api }) => {
          if (store.get().moving) return
          api.preview.show(key, { reason: "item-hover", event })
        },
        pointerleave: (event, { store, api }) => {
          if (store.get().moving) return
          api.preview.clear({ reason: "item-hover", event })
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: {
    actions: ["focusExhibit", "moveExhibit", "setLayout", "setZoom", "panTo"],
    items: (api) => api.allItems(),
  },
})
