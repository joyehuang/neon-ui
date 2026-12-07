import {
  createChange,
  createController,
  createRovingFocus,
  createVirtualizer,
  css,
  definePrimitive,
  selects,
  type ChangeDetails,
  type VirtualItem,
} from "@ui-sdk/core"
import type { HeatLevel, TelemetrySpan } from "./data"

export type TelemetryFilter = "all" | "critical" | "warm" | "optimal"

// "jump" and "filter" are domain-specific reasons beyond ReasonVocabulary.
export type TelemetryStreamReason =
  | "item-press"
  | "list-navigation"
  | "imperative"
  | "jump"
  | "filter"

export type TelemetryStreamController = {
  selectSpan: (spanId: string) => boolean
  jumpToIndex: (oneBasedIndex: number) => boolean
  jumpToSlowest: () => boolean
  setFilter: (nextFilter: TelemetryFilter) => boolean
}

export function createTelemetryStreamController() {
  return createController<TelemetryStreamController>()
}

export type TelemetryStreamOptions = {
  items: TelemetrySpan[]
  rowHeight?: number
  overscan?: number
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (
    value: string | null,
    details: ChangeDetails<TelemetryStreamReason>
  ) => void
  filter?: TelemetryFilter
  defaultFilter?: TelemetryFilter
  onFilterChange?: (
    filter: TelemetryFilter,
    details: ChangeDetails<TelemetryStreamReason>
  ) => void
  controller?: TelemetryStreamController
}

type TelemetryStreamState = {
  items: TelemetrySpan[]
  filtered: TelemetrySpan[]
  filter: TelemetryFilter
  rowHeight: number
  overscan: number
  value: string | null
  focused: string | null
  visibleItems: VirtualItem[]
  totalSize: number
}

type RowProps = {
  value: string
  index: number
  start: number
  size: number
}

const VALID_FILTERS: readonly TelemetryFilter[] = [
  "all",
  "critical",
  "warm",
  "optimal",
]

function filterSpans(
  items: readonly TelemetrySpan[],
  filter: TelemetryFilter
): TelemetrySpan[] {
  if (filter === "all") return items as TelemetrySpan[]
  if (filter === "critical") return items.filter((s) => s.heat === "critical")
  if (filter === "warm") {
    return items.filter((s) => s.heat === "warm" || s.heat === "critical")
  }
  return items.filter((s) => s.heat === "optimal")
}

function initialWindow(
  filtered: readonly TelemetrySpan[],
  rowHeight: number,
  overscan: number
): VirtualItem[] {
  const count = Math.min(filtered.length, Math.max(12, overscan * 2))
  return Array.from({ length: count }, (_, index) => ({
    index,
    key: filtered[index].id,
    start: index * rowHeight,
    size: rowHeight,
  }))
}

export const telemetryStream = definePrimitive({
  name: "telemetry-stream",
  options: {
    items: "value",
    rowHeight: "number",
    overscan: "number",
    value: "string",
    defaultValue: "string",
    onValueChange: "callback",
    filter: "string",
    defaultFilter: "string",
    onFilterChange: "callback",
    controller: "value",
  },
  controlled: ["value", "filter"],
  state: (options: TelemetryStreamOptions): TelemetryStreamState => {
    const rowHeight = options.rowHeight ?? 36
    const overscan = options.overscan ?? 6
    const filter = options.filter ?? options.defaultFilter ?? "all"
    const filtered = filterSpans(options.items, filter)
    return {
      items: options.items,
      filtered,
      filter,
      rowHeight,
      overscan,
      value: options.value ?? options.defaultValue ?? filtered[0]?.id ?? null,
      focused: null,
      visibleItems: initialWindow(filtered, rowHeight, overscan),
      totalSize: filtered.length * rowHeight,
    }
  },
  sync: (options) => {
    const patch: Partial<TelemetryStreamState> = {}
    if (options.items !== undefined) patch.items = options.items
    if (options.rowHeight !== undefined) patch.rowHeight = options.rowHeight
    if (options.overscan !== undefined) patch.overscan = options.overscan
    if (options.value !== undefined) patch.value = options.value
    if (options.filter !== undefined) patch.filter = options.filter
    return patch
  },
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    const keepIndexes = (): number[] => {
      const { focused, filtered } = store.get()
      if (!focused) return []
      const idx = filtered.findIndex((span) => span.id === focused)
      return idx === -1 ? [] : [idx]
    }

    const scrollToRow = (index: number, align: "auto" | "center" = "auto") => {
      const el = context.element("root")
      // jsdom lacks Element.prototype.scrollTo; fall back to scrollTop so virtualizer still windows.
      if (el && typeof el.scrollTo !== "function") {
        el.scrollTop = Math.max(0, index * store.get().rowHeight)
        virtual.refresh()
        return
      }
      virtual.scrollToIndex(index, { align })
    }

    const virtual = createVirtualizer({
      count: () => store.get().filtered.length,
      estimate: () => store.get().rowHeight,
      key: (index) => store.get().filtered[index]?.id ?? String(index),
      overscan: store.get().overscan,
      keep: keepIndexes,
    })

    const syncVirtualState = () => {
      const nextItems = virtual.items()
      const nextSize = virtual.size()
      const current = store.get()
      if (
        current.visibleItems !== nextItems ||
        current.totalSize !== nextSize
      ) {
        store.set({ visibleItems: nextItems, totalSize: nextSize })
      }
    }

    context.onDestroy(virtual.subscribe(syncVirtualState))

    let derivedFrom = {
      items: store.get().items,
      filter: store.get().filter,
    }

    context.onDestroy(
      store.subscribe(() => {
        const { items, filter } = store.get()
        if (items === derivedFrom.items && filter === derivedFrom.filter) {
          return
        }
        derivedFrom = { items, filter }
        const nextFiltered = filterSpans(items, filter)
        store.set({ filtered: nextFiltered })
        virtual.refresh()
        syncVirtualState()
      })
    )

    const roving = createRovingFocus<TelemetryStreamState, RowProps>(context, {
      slot: "row",
      key: "focused",
      preferred: (item) => item.key === store.get().value,
      claims: (state, item) => {
        const target =
          state.value && state.filtered.some((s) => s.id === state.value)
            ? state.value
            : state.filtered[0]?.id
        return item.key === target
      },
      move: (event, { from }) => {
        const { filtered } = store.get()
        if (filtered.length === 0) return undefined
        const idx = filtered.findIndex((span) => span.id === from.key)
        if (idx === -1) return undefined

        let nextIdx: number | undefined
        if (event.key === "ArrowDown") {
          nextIdx = Math.min(filtered.length - 1, idx + 1)
        } else if (event.key === "ArrowUp") {
          nextIdx = Math.max(0, idx - 1)
        } else if (event.key === "PageDown") {
          nextIdx = Math.min(filtered.length - 1, idx + 10)
        } else if (event.key === "PageUp") {
          nextIdx = Math.max(0, idx - 10)
        } else if (event.key === "Home") {
          nextIdx = 0
        } else if (event.key === "End") {
          nextIdx = filtered.length - 1
        }

        if (nextIdx === undefined) return undefined
        scrollToRow(nextIdx, "auto")
        syncVirtualState()
        return filtered[nextIdx].id
      },
    })

    const setFilter = (
      nextFilter: TelemetryFilter,
      options?: { reason?: TelemetryStreamReason; event?: Event }
    ) => {
      if (!VALID_FILTERS.includes(nextFilter)) {
        throw new Error(
          `Unknown telemetry filter "${nextFilter}". Filters: ${VALID_FILTERS.join(", ")}.`
        )
      }
      return change("filter", nextFilter, {
        reason: options?.reason ?? "filter",
        event: options?.event,
      })
    }

    const selectSpan = (
      spanId: string,
      options?: { reason?: TelemetryStreamReason; event?: Event }
    ) => {
      let state = store.get()
      let idx = state.filtered.findIndex((span) => span.id === spanId)
      if (idx === -1) {
        const exists = state.items.some((span) => span.id === spanId)
        if (!exists) {
          throw new Error(`Unknown telemetry span "${spanId}".`)
        }
        change("filter", "all", { reason: "filter" })
        state = store.get()
        idx = state.filtered.findIndex((span) => span.id === spanId)
      }
      const applied = change("value", spanId, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (applied && idx !== -1) {
        scrollToRow(idx, "center")
        virtual.refresh()
        syncVirtualState()
      }
      return applied
    }

    const jumpToIndex = (oneBasedIndex: number) => {
      const { filtered } = store.get()
      if (filtered.length === 0) return false
      const clamped = Math.max(
        0,
        Math.min(filtered.length - 1, Math.round(oneBasedIndex) - 1)
      )
      const target = filtered[clamped]
      const applied = change("value", target.id, { reason: "jump" })
      if (applied) {
        store.set({ focused: target.id })
        scrollToRow(clamped, "center")
        virtual.refresh()
        syncVirtualState()
      }
      return applied
    }

    const jumpToSlowest = () => {
      const { filtered } = store.get()
      if (filtered.length === 0) return false
      let slowestIdx = 0
      for (let i = 1; i < filtered.length; i++) {
        if (filtered[i].durationMs > filtered[slowestIdx].durationMs) {
          slowestIdx = i
        }
      }
      const target = filtered[slowestIdx]
      const applied = change("value", target.id, { reason: "jump" })
      if (applied) {
        store.set({ focused: target.id })
        scrollToRow(slowestIdx, "center")
        virtual.refresh()
        syncVirtualState()
      }
      return applied
    }

    const agentItems = () =>
      store.get().filtered.map((span) => ({
        value: span.id,
        label: `${span.id} ${span.service} ${span.operation} (${span.durationMs}ms)`,
      }))

    const handleKeyDown = (
      event: KeyboardEvent,
      el: HTMLElement,
      key: string
    ) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault()
        selectSpan(key, { reason: "item-press", event })
        return
      }
      roving.keydown(event, el)
    }

    return {
      virtual,
      roving,
      syncVirtualState,
      setFilter,
      selectSpan,
      jumpToIndex,
      jumpToSlowest,
      agentItems,
      handleKeyDown,
    }
  },
  slots: (slot) => ({
    root: slot<
      {},
      {
        visibleItems: VirtualItem[]
        filtered: TelemetrySpan[]
        totalCount: number
        totalSize: number
        selected: string | null
        filter: TelemetryFilter
      }
    >({
      role: "listbox",
      keys: {
        none: "Each option row handles ArrowUp, ArrowDown, PageUp, PageDown, Home, End, Enter, and Space.",
      },
      state: (state) => ({
        visibleItems: state.visibleItems,
        filtered: state.filtered,
        totalCount: state.filtered.length,
        totalSize: state.totalSize,
        selected: state.value,
        filter: state.filter,
      }),
      attrs: (state) => ({
        "aria-orientation": "vertical",
        "data-filter": state.filter,
      }),
      bind: (el, part) => {
        const disconnect = part.api.virtual.connect(el)
        part.api.syncVirtualState()
        return disconnect
      },
    }),
    spacer: slot({
      attrs: (state) => ({
        style: css({ "--virtual-height": `${state.totalSize}px` }),
      }),
    }),
    row: slot<RowProps, { selected: boolean; heat: HeatLevel }>({
      role: "option",
      focus: "roving",
      props: {
        value: "string",
        index: "number",
        start: "number",
        size: "number",
      },
      selects: selects({
        focused: ({ key }) => [key, null],
        value: ({ key }) => [key, null],
      }),
      state: (state, part) => ({
        selected: state.value === part.key,
        heat: state.filtered[part.props.index]?.heat ?? "normal",
      }),
      attrs: (state, part) => {
        const selected = state.value === part.key
        const span = state.filtered[part.props.index]
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-selected": String(selected),
          "aria-setsize": String(state.filtered.length),
          "aria-posinset": String(part.props.index + 1),
          "data-selected": selected ? "" : undefined,
          "data-heat": span?.heat,
          "data-source": span?.source,
          style: css({
            "--virtual-start": `${part.props.start}px`,
            "--virtual-size": `${part.props.size}px`,
          }),
        }
      },
      press: ({ key, api }, event) => {
        api.roving.focus(key)
        api.selectSpan(key, { reason: "item-press", event })
      },
      on: {
        keydown: (event, { el, api, key }) => {
          if (el) api.handleKeyDown(event, el, key)
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: {
    actions: ["selectSpan", "jumpToIndex", "jumpToSlowest", "setFilter"],
    items: (api) => api.agentItems(),
  },
})
