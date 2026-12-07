import {
  announce,
  createChange,
  createController,
  createRovingFocus,
  definePrimitive,
  dispatch,
  selects,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  DEFAULT_PROGRESS,
  DEFAULT_REGION,
  EDGE_REGIONS,
  clampProgress,
  getFrontierRegionId,
  getNextRolloutStage,
  getRegionById,
  getRegionStatus,
  resolveRegionId,
  type DemoPhase,
  type RegionId,
} from "./data"

export type OrbitIslandReason =
  | "trigger-press"
  | "item-press"
  | "list-navigation"
  | "escape-key"
  | "advance-rollout"
  | "scrub-progress"
  | "halt-rollout"
  | "reset-rollout"
  | "play-demo"
  | "stop-demo"
  | "imperative"

export type OrbitIslandController = {
  setExpanded: (
    next: boolean,
    options?: { event?: Event; reason?: OrbitIslandReason }
  ) => boolean
  toggleExpanded: (options?: {
    event?: Event
    reason?: OrbitIslandReason
  }) => boolean
  selectRegion: (
    region: string,
    options?: { event?: Event; reason?: OrbitIslandReason }
  ) => boolean
  setProgress: (
    progress: number,
    options?: { event?: Event; reason?: OrbitIslandReason; syncRegion?: boolean }
  ) => boolean
  advanceRollout: (options?: {
    event?: Event
    reason?: OrbitIslandReason
  }) => boolean
  haltRollout: (options?: {
    event?: Event
    reason?: OrbitIslandReason
  }) => boolean
  resetRollout: (options?: {
    event?: Event
    reason?: OrbitIslandReason
  }) => boolean
  playDemo: (options?: {
    event?: Event
    reason?: OrbitIslandReason
  }) => boolean
  stopDemo: (options?: {
    event?: Event
    reason?: OrbitIslandReason
  }) => boolean
}

export function createOrbitIslandController() {
  return createController<OrbitIslandController>()
}

export type OrbitIslandOptions = {
  expanded?: boolean
  defaultExpanded?: boolean
  onExpandedChange?: (
    expanded: boolean,
    details: ChangeDetails<OrbitIslandReason>
  ) => void
  selectedRegion?: RegionId
  defaultSelectedRegion?: RegionId
  onSelectedRegionChange?: (
    region: RegionId,
    details: ChangeDetails<OrbitIslandReason>
  ) => void
  progress?: number
  defaultProgress?: number
  onProgressChange?: (
    progress: number,
    details: ChangeDetails<OrbitIslandReason>
  ) => void
  halted?: boolean
  defaultHalted?: boolean
  onHaltedChange?: (
    halted: boolean,
    details: ChangeDetails<OrbitIslandReason>
  ) => void
  playing?: boolean
  defaultPlaying?: boolean
  onPlayingChange?: (
    playing: boolean,
    details: ChangeDetails<OrbitIslandReason>
  ) => void
  demoPhase?: DemoPhase
  defaultDemoPhase?: DemoPhase
  onDemoPhaseChange?: (
    phase: DemoPhase,
    details: ChangeDetails<OrbitIslandReason>
  ) => void
  onAdvanceRollout?: (
    progress: number,
    details: ChangeDetails<OrbitIslandReason>
  ) => void
  onHaltRollout?: (
    halted: boolean,
    details: ChangeDetails<OrbitIslandReason>
  ) => void
  onResetRollout?: (
    progress: number,
    details: ChangeDetails<OrbitIslandReason>
  ) => void
  onPlayDemo?: (
    playing: boolean,
    details: ChangeDetails<OrbitIslandReason>
  ) => void
  onStopDemo?: (
    playing: boolean,
    details: ChangeDetails<OrbitIslandReason>
  ) => void
  disabled?: boolean
  controller?: ReturnType<typeof createOrbitIslandController>
}

type OrbitIslandState = {
  expanded: boolean
  selectedRegion: RegionId
  focusedRegion: string | null
  progress: number
  halted: boolean
  playing: boolean
  demoPhase: DemoPhase
  disabled: boolean
}

type RegionNodeProps = {
  value: RegionId
}

export const orbitIsland = definePrimitive({
  name: "orbit-island",
  options: {
    expanded: "boolean",
    defaultExpanded: "boolean",
    onExpandedChange: "callback",
    selectedRegion: "string",
    defaultSelectedRegion: "string",
    onSelectedRegionChange: "callback",
    progress: "number",
    defaultProgress: "number",
    onProgressChange: "callback",
    halted: "boolean",
    defaultHalted: "boolean",
    onHaltedChange: "callback",
    playing: "boolean",
    defaultPlaying: "boolean",
    onPlayingChange: "callback",
    demoPhase: "string",
    defaultDemoPhase: "string",
    onDemoPhaseChange: "callback",
    onAdvanceRollout: "callback",
    onHaltRollout: "callback",
    onResetRollout: "callback",
    onPlayDemo: "callback",
    onStopDemo: "callback",
    disabled: "boolean",
    controller: "value",
  },
  controlled: [
    "expanded",
    "selectedRegion",
    "progress",
    "halted",
    "playing",
    "demoPhase",
  ],
  state: (options: OrbitIslandOptions): OrbitIslandState => ({
    expanded: options.expanded ?? options.defaultExpanded ?? false,
    selectedRegion:
      options.selectedRegion ?? options.defaultSelectedRegion ?? DEFAULT_REGION,
    focusedRegion: null,
    progress: clampProgress(
      options.progress ?? options.defaultProgress ?? DEFAULT_PROGRESS
    ),
    halted: options.halted ?? options.defaultHalted ?? false,
    playing: options.playing ?? options.defaultPlaying ?? false,
    demoPhase: options.demoPhase ?? options.defaultDemoPhase ?? "idle",
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.expanded !== undefined ? { expanded: options.expanded } : {}),
    ...(options.selectedRegion !== undefined
      ? { selectedRegion: options.selectedRegion }
      : {}),
    ...(options.progress !== undefined
      ? { progress: clampProgress(options.progress) }
      : {}),
    ...(options.halted !== undefined ? { halted: options.halted } : {}),
    ...(options.playing !== undefined ? { playing: options.playing } : {}),
    ...(options.demoPhase !== undefined
      ? { demoPhase: options.demoPhase }
      : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const { store } = context

    const roving = createRovingFocus<OrbitIslandState, RegionNodeProps>(
      context,
      {
        slot: "node",
        key: "focusedRegion",
        orientation: () => "both",
        loop: () => true,
        remember: false,
        preferred: (item) => item.key === store.get().selectedRegion,
        claims: (state, item) => item.key === state.selectedRegion,
      }
    )

    const allRegions = () =>
      EDGE_REGIONS.map((region) => ({
        value: region.id,
        label: `${region.code} ${region.city}`,
      }))

    const setExpanded = (
      next: boolean,
      options?: { event?: Event; reason?: OrbitIslandReason }
    ): boolean => {
      if (store.get().disabled) return false
      const target = Boolean(next)
      if (store.get().expanded === target) return true
      const accepted = change("expanded", target, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        announce(
          target
            ? "Expanded global orbital rollout map"
            : "Collapsed orbital rollout to compact pill"
        )
      }
      return accepted
    }

    const toggleExpanded = (options?: {
      event?: Event
      reason?: OrbitIslandReason
    }): boolean => setExpanded(!store.get().expanded, options)

    const selectRegion = (
      candidate: string,
      options?: { event?: Event; reason?: OrbitIslandReason }
    ): boolean => {
      if (store.get().disabled) return false
      const resolved = resolveRegionId(candidate)
      if (!resolved) {
        throw new Error(
          `Unknown edge region "${candidate}". Regions: ${EDGE_REGIONS.map((r) => r.code).join(", ")}.`
        )
      }
      if (store.get().selectedRegion === resolved) return true
      const accepted = change("selectedRegion", resolved, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        const meta = getRegionById(resolved)
        const status = getRegionStatus(
          meta,
          store.get().progress,
          store.get().halted
        )
        announce(`${meta.code} ${meta.city}: ${status}, ${meta.p99Ms}ms p99`)
      }
      return accepted
    }

    const setProgress = (
      next: number,
      options?: {
        event?: Event
        reason?: OrbitIslandReason
        syncRegion?: boolean
      }
    ): boolean => {
      if (store.get().disabled) return false
      if (typeof next !== "number" || Number.isNaN(next)) {
        throw new Error("Rollout progress must be a finite number.")
      }
      const clamped = clampProgress(next)
      const reason = options?.reason ?? "scrub-progress"
      if (store.get().halted && reason === "scrub-progress") {
        change("halted", false, { reason, event: options?.event })
      }
      const accepted =
        store.get().progress === clamped
          ? true
          : change("progress", clamped, { reason, event: options?.event })
      if (accepted && options?.syncRegion) {
        const frontier = getFrontierRegionId(clamped)
        if (store.get().selectedRegion !== frontier) {
          change("selectedRegion", frontier, { reason, event: options?.event })
        }
      }
      return accepted
    }

    const advanceRollout = (options?: {
      event?: Event
      reason?: OrbitIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled || state.halted) return false
      const next = getNextRolloutStage(state.progress)
      if (!next) return false
      const reason = options?.reason ?? "advance-rollout"
      const progressAccepted = change("progress", next.progress, {
        reason,
        event: options?.event,
      })
      if (!progressAccepted) return false
      if (store.get().selectedRegion !== next.region) {
        change("selectedRegion", next.region, { reason, event: options?.event })
      }
      dispatch(context, "onAdvanceRollout", next.progress, {
        reason,
        event: options?.event,
      })
      const regionMeta = getRegionById(next.region)
      announce(
        next.progress === 100
          ? `Global Live across all 5 regions ending at ${regionMeta.code}`
          : `Advanced rollout to ${regionMeta.code} ${regionMeta.city} (${next.progress}%)`
      )
      return true
    }

    const haltRollout = (options?: {
      event?: Event
      reason?: OrbitIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "halt-rollout"
      if (state.playing) {
        change("playing", false, { reason, event: options?.event })
        change("demoPhase", "idle", { reason, event: options?.event })
        dispatch(context, "onStopDemo", false, {
          reason,
          event: options?.event,
        })
      }
      if (store.get().halted) return true
      const accepted = change("halted", true, {
        reason,
        event: options?.event,
      })
      if (!accepted) return false
      dispatch(context, "onHaltRollout", true, {
        reason,
        event: options?.event,
      })
      announce("Global edge rollout halted")
      return true
    }

    const resetRollout = (options?: {
      event?: Event
      reason?: OrbitIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "reset-rollout"
      if (state.playing) {
        change("playing", false, { reason, event: options?.event })
        change("demoPhase", "idle", { reason, event: options?.event })
        dispatch(context, "onStopDemo", false, {
          reason,
          event: options?.event,
        })
      }
      if (store.get().halted) {
        const resumed = change("halted", false, {
          reason,
          event: options?.event,
        })
        if (!resumed) return false
      }
      const progressAccepted =
        store.get().progress === 0
          ? true
          : change("progress", 0, { reason, event: options?.event })
      if (!progressAccepted) return false
      if (store.get().selectedRegion !== "sfo") {
        change("selectedRegion", "sfo", { reason, event: options?.event })
      }
      dispatch(context, "onResetRollout", 0, {
        reason,
        event: options?.event,
      })
      announce("Rollout reset to SFO ignition")
      return true
    }

    const playDemo = (options?: {
      event?: Event
      reason?: OrbitIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "play-demo"
      if (state.halted) {
        const cleared = change("halted", false, {
          reason,
          event: options?.event,
        })
        if (!cleared) return false
      }
      if (!store.get().expanded) {
        change("expanded", true, { reason, event: options?.event })
      }
      if (store.get().progress !== 0) {
        change("progress", 0, { reason, event: options?.event })
      }
      if (store.get().selectedRegion !== "sfo") {
        change("selectedRegion", "sfo", { reason, event: options?.event })
      }
      if (store.get().demoPhase !== "ignition") {
        change("demoPhase", "ignition", { reason, event: options?.event })
      }
      const accepted = store.get().playing
        ? true
        : change("playing", true, { reason, event: options?.event })
      if (!accepted) return false
      dispatch(context, "onPlayDemo", true, {
        reason,
        event: options?.event,
      })
      announce("Playing orbital rollout choreography")
      return true
    }

    const stopDemo = (options?: {
      event?: Event
      reason?: OrbitIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "stop-demo"
      if (state.demoPhase !== "idle") {
        change("demoPhase", "idle", { reason, event: options?.event })
      }
      const accepted = !store.get().playing
        ? true
        : change("playing", false, { reason, event: options?.event })
      if (!accepted) return false
      dispatch(context, "onStopDemo", false, {
        reason,
        event: options?.event,
      })
      announce("Stopped orbital rollout demo")
      return true
    }

    const api = {
      roving,
      allRegions,
      setExpanded,
      toggleExpanded,
      selectRegion,
      setProgress,
      advanceRollout,
      haltRollout,
      resetRollout,
      playDemo,
      stopDemo,
      handleNodeKeydown(event: KeyboardEvent, el: HTMLElement) {
        const moved = roving.keydown(event, el)
        if (moved) {
          selectRegion(moved.key, { event, reason: "list-navigation" })
        }
      },
      handleRootKeydown(event: KeyboardEvent) {
        if (event.key === "Escape" && store.get().expanded) {
          event.preventDefault()
          const collapsed = setExpanded(false, {
            event,
            reason: "escape-key",
          })
          if (collapsed) {
            queueMicrotask(() => {
              context.element("pill")?.focus()
            })
          }
        }
      },
    }

    return api
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "data-expanded": state.expanded ? "" : undefined,
        "data-collapsed": state.expanded ? undefined : "",
        "data-halted": state.halted ? "" : undefined,
        "data-playing": state.playing ? "" : undefined,
        "data-live": state.progress >= 100 && !state.halted ? "" : undefined,
        "data-phase": state.demoPhase,
        "data-selected-region": state.selectedRegion,
      }),
      on: {
        keydown: (event, { api }) => {
          api.handleRootKeydown(event)
        },
      },
      bind: (el, { store }) => {
        const syncVars = () => {
          const { progress } = store.get()
          const ratio = clampProgress(progress) / 100
          el.style.setProperty("--orbit-progress", ratio.toFixed(4))
          el.style.setProperty("--orbit-pct", `${clampProgress(progress)}%`)
        }
        syncVars()
        return store.subscribe(syncVars)
      },
    }),
    shell: slot({
      role: "group",
      attrs: (state) => ({
        "data-expanded": state.expanded ? "" : undefined,
        "data-halted": state.halted ? "" : undefined,
        "data-playing": state.playing ? "" : undefined,
        "data-live": state.progress >= 100 && !state.halted ? "" : undefined,
      }),
    }),
    pill: slot({
      role: "button",
      focus: "native",
      present: (state) => !state.expanded,
      attrs: (state) => ({
        type: "button",
        "aria-expanded": "false",
        "data-halted": state.halted ? "" : undefined,
        "data-live": state.progress >= 100 && !state.halted ? "" : undefined,
      }),
      press: ({ api }, event) => {
        api.setExpanded(true, { event, reason: "trigger-press" })
      },
    }),
    panel: slot({
      role: "group",
      present: (state) => state.expanded,
      attrs: (state) => ({
        "data-open": state.expanded ? "" : undefined,
        "data-halted": state.halted ? "" : undefined,
        "data-live": state.progress >= 100 && !state.halted ? "" : undefined,
      }),
    }),
    nodelist: slot({
      role: "radiogroup",
      keys: {
        none: "ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Home, and End are handled on each radio node via createRovingFocus.",
      },
      attrs: () => ({
        "aria-orientation": "horizontal",
      }),
    }),
    node: slot<RegionNodeProps, { selected: boolean; status: string }>({
      role: "radio",
      focus: "roving",
      props: {
        value: "string",
      },
      selects: selects({
        selectedRegion: ({ key }) => [key as RegionId],
        focusedRegion: ({ key }) => [key, null],
      }),
      state: (state, part) => {
        const region = getRegionById(part.key as RegionId)
        return {
          selected: state.selectedRegion === part.key,
          status: getRegionStatus(region, state.progress, state.halted),
        }
      },
      attrs: (state, part) => {
        const region = getRegionById(part.key as RegionId)
        const selected = state.selectedRegion === part.key
        const status = getRegionStatus(region, state.progress, state.halted)
        const index = EDGE_REGIONS.findIndex((item) => item.id === region.id)
        return {
          type: "button",
          "aria-checked": String(selected),
          "aria-posinset": String(index + 1),
          "aria-setsize": String(EDGE_REGIONS.length),
          tabindex: part.api.roving.tabIndex(state, part),
          "data-region": part.key,
          "data-selected": selected ? "" : undefined,
          "data-status": status,
        }
      },
      press: ({ api, key }, event) => {
        api.roving.focus(key)
        api.selectRegion(key, { event, reason: "item-press" })
      },
      on: {
        keydown: (event, { el, api }) => {
          if (el) {
            api.handleNodeKeydown(event, el)
          }
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: {
    actions: [
      "setExpanded",
      "selectRegion",
      "setProgress",
      "advanceRollout",
      "haltRollout",
      "resetRollout",
      "playDemo",
      "stopDemo",
    ],
    reveals: true,
    items: (api) => api.allRegions(),
  },
})
