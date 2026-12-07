import {
  announce,
  byCell,
  byCellRange,
  cellsToText,
  createCellRange,
  createChange,
  createController,
  createGridFocus,
  definePrimitive,
  selects,
  type CellBounds,
  type CellRange,
  type CellRangeReason,
  type ChangeDetails,
  type GridCell,
} from "@ui-sdk/core"
import {
  GPU_LANES,
  GRID_COLS,
  GRID_ROWS,
  INITIAL_GRID,
  TIME_SLOTS,
  WORKLOAD_META,
  cloneGrid,
  computeClusterTelemetry,
  defragGrid,
  duplicateGridBlock,
  formatBoundsLabel,
  normalizeGrid,
  paintGridBlock,
  parseTsvBlock,
  serializeBoundsToTsv,
  type ActiveWorkloadKind,
  type WorkloadKind,
} from "./data"

export type GridMatrixValueReason =
  | "toggle-cell"
  | "paint-block"
  | "clear-block"
  | "duplicate-block"
  | "defrag"
  | "paste"
  | "reset"
  | "imperative"

export type GridMatrixBrushReason = "item-press" | "imperative"

export type GridMatrixController = {
  defragCluster: () => boolean
  selectRange: (
    top: number,
    left: number,
    bottom?: number,
    right?: number
  ) => boolean
  clearSelection: () => boolean
  paintRange: (kind?: ActiveWorkloadKind) => boolean
  clearRange: () => boolean
  duplicateRange: () => boolean
  toggleCell: (
    row: number,
    col: number,
    kind?: WorkloadKind
  ) => boolean
  resetCluster: () => boolean
  setBrush: (brush: ActiveWorkloadKind) => boolean
  setValue: (matrix: WorkloadKind[][]) => boolean
  rangeTsv: () => string
  exportTsv: () => string
  pasteTsv: (tsv: string) => boolean
  getBounds: () => CellBounds | null
  getActive: () => GridCell | null
}

export function createGridMatrixController() {
  return createController<GridMatrixController>()
}

export type GridMatrixOptions = {
  value?: WorkloadKind[][]
  defaultValue?: WorkloadKind[][]
  onValueChange?: (
    value: WorkloadKind[][],
    details: ChangeDetails<GridMatrixValueReason>
  ) => void
  brush?: ActiveWorkloadKind
  defaultBrush?: ActiveWorkloadKind
  onBrushChange?: (
    brush: ActiveWorkloadKind,
    details: ChangeDetails<GridMatrixBrushReason>
  ) => void
  onRangeChange?: (
    range: CellRange | null,
    details: ChangeDetails<CellRangeReason>
  ) => void
  onActiveChange?: (cell: GridCell | null) => void
  rows?: number
  cols?: number
  playheadCol?: number | null
  defragFlash?: boolean
  disabled?: boolean
  controller?: GridMatrixController
}

type GridMatrixState = {
  value: WorkloadKind[][]
  rows: number
  cols: number
  brush: ActiveWorkloadKind
  active: GridCell | null
  range: CellRange | null
  playheadCol: number | null
  defragFlash: boolean
  disabled: boolean
}

type ColHeaderProps = {
  id: string
  col: number
}

type RowProps = {
  id: string
  rowIndex: number
}

type RowHeaderProps = {
  id: string
  row: number
}

type CellProps = {
  id: string
  row: number
  col: number
}

export const cellId = (row: number, col: number) => `${row}:${col}`

export const gridMatrix = definePrimitive({
  name: "grid-matrix",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    brush: "string",
    defaultBrush: "string",
    onBrushChange: "callback",
    onRangeChange: "callback",
    onActiveChange: "callback",
    rows: "number",
    cols: "number",
    playheadCol: "value",
    defragFlash: "boolean",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["value", "brush"],
  state: (options: GridMatrixOptions): GridMatrixState => {
    const initial = options.value ?? options.defaultValue ?? INITIAL_GRID
    const rows = options.rows ?? initial.length ?? GRID_ROWS
    const cols = options.cols ?? initial[0]?.length ?? GRID_COLS
    return {
      value: normalizeGrid(initial, rows, cols),
      rows,
      cols,
      brush: options.brush ?? options.defaultBrush ?? "infer",
      active: null,
      range: null,
      playheadCol: options.playheadCol ?? null,
      defragFlash: options.defragFlash ?? false,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => {
    const next: Partial<GridMatrixState> = {}
    if (options.value !== undefined) {
      const rows = options.rows ?? options.value.length
      const cols = options.cols ?? options.value[0]?.length ?? 0
      next.value = normalizeGrid(options.value, rows, cols)
      next.rows = rows
      next.cols = cols
    } else {
      if (options.rows !== undefined) next.rows = options.rows
      if (options.cols !== undefined) next.cols = options.cols
    }
    if (options.brush !== undefined) next.brush = options.brush
    if (options.playheadCol !== undefined) next.playheadCol = options.playheadCol
    if (options.defragFlash !== undefined) next.defragFlash = options.defragFlash
    if (options.disabled !== undefined) next.disabled = options.disabled
    return next
  },
  api: (context) => {
    const { store } = context
    const change = createChange(context)

    const grid = createGridFocus(context, {
      key: "active",
      rows: () => store.get().rows,
      cols: () => store.get().cols,
      pageSize: () => Math.max(1, store.get().rows),
      disabled: () => store.get().disabled,
      onMove: (cell) => {
        context.options().onActiveChange?.(cell)
      },
    })

    const range = createCellRange(context, {
      key: "range",
      grid,
      rows: () => store.get().rows,
      cols: () => store.get().cols,
      set: (nextRange, details) => change("range", nextRange, details),
    })

    const commitGrid = (
      nextMatrix: WorkloadKind[][],
      reason: GridMatrixValueReason,
      event?: Event
    ): boolean => {
      const { rows, cols, disabled } = store.get()
      if (disabled) return false
      const normalized = normalizeGrid(nextMatrix, rows, cols)
      return change("value", normalized, { reason, event })
    }

    const activeBounds = (): CellBounds => {
      const state = store.get()
      const current = range.bounds(state)
      if (current) return current
      const fallback = state.active ?? { row: 0, col: 0 }
      return {
        top: fallback.row,
        left: fallback.col,
        bottom: fallback.row,
        right: fallback.col,
      }
    }

    const setBrush = (
      brush: ActiveWorkloadKind,
      event?: Event
    ): boolean => {
      if (brush !== "train" && brush !== "infer" && brush !== "eval") {
        throw new Error(`Invalid workload brush "${String(brush)}".`)
      }
      return change("brush", brush, {
        reason: event ? "item-press" : "imperative",
        event,
      })
    }

    const setValue = (matrix: WorkloadKind[][]): boolean => {
      if (!Array.isArray(matrix) || !matrix.every((row) => Array.isArray(row))) {
        throw new Error("setValue expects a 2D WorkloadKind[][] matrix.")
      }
      return commitGrid(matrix, "imperative")
    }

    const selectRange = (
      top: number,
      left: number,
      bottom = top,
      right = left
    ): boolean => {
      const { rows, cols } = store.get()
      const t = Math.min(top, bottom)
      const l = Math.min(left, right)
      const b = Math.max(top, bottom)
      const r = Math.max(left, right)
      if (t < 0 || l < 0 || b >= rows || r >= cols) {
        throw new Error(`Range (${t},${l})..(${b},${r}) out of bounds.`)
      }
      const nextActive = { row: t, col: l }
      store.set({ active: nextActive })
      context.options().onActiveChange?.(nextActive)
      return range.select(
        { anchor: { row: t, col: l }, end: { row: b, col: r } },
        { reason: "imperative" }
      )
    }

    const clearSelection = (): boolean => {
      return range.select(null, { reason: "imperative" })
    }

    const toggleCell = (
      row: number,
      col: number,
      kind?: WorkloadKind,
      event?: Event
    ): boolean => {
      const state = store.get()
      if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) {
        throw new Error(`Cell (${row}, ${col}) out of bounds.`)
      }
      const next = cloneGrid(state.value)
      const current = next[row][col]
      const target: WorkloadKind =
        kind !== undefined
          ? kind
          : current === "empty"
            ? state.brush
            : "empty"
      next[row][col] = target
      const ok = commitGrid(next, "toggle-cell", event)
      if (ok) {
        const lane = GPU_LANES[row]?.label ?? `R${row + 1}`
        const slotName = TIME_SLOTS[col] ?? `T${col + 1}`
        announce(`${lane} ${slotName} set to ${WORKLOAD_META[target].label}`)
      }
      return ok
    }

    const paintRange = (
      kind?: ActiveWorkloadKind,
      event?: Event
    ): boolean => {
      const state = store.get()
      const targetKind = kind ?? state.brush
      const bounds = activeBounds()
      const next = paintGridBlock(state.value, bounds, targetKind)
      const ok = commitGrid(next, "paint-block", event)
      if (ok) {
        announce(
          `Painted ${formatBoundsLabel(bounds)} with ${WORKLOAD_META[targetKind].label}`
        )
      }
      return ok
    }

    const clearRange = (event?: Event): boolean => {
      const state = store.get()
      const bounds = activeBounds()
      const next = paintGridBlock(state.value, bounds, "empty")
      const ok = commitGrid(next, "clear-block", event)
      if (ok) {
        announce(`Cleared ${formatBoundsLabel(bounds)}`)
      }
      return ok
    }

    const duplicateRange = (event?: Event): boolean => {
      const state = store.get()
      const bounds = activeBounds()
      const { grid: next, targetBounds } = duplicateGridBlock(
        state.value,
        bounds
      )
      const ok = commitGrid(next, "duplicate-block", event)
      if (ok) {
        const nextActive = { row: targetBounds.top, col: targetBounds.left }
        store.set({ active: nextActive })
        context.options().onActiveChange?.(nextActive)
        range.select(
          {
            anchor: { row: targetBounds.top, col: targetBounds.left },
            end: { row: targetBounds.bottom, col: targetBounds.right },
          },
          { reason: "imperative" }
        )
        announce(`Duplicated selection to ${formatBoundsLabel(targetBounds)}`)
      }
      return ok
    }

    const defragCluster = (): boolean => {
      const state = store.get()
      const before = computeClusterTelemetry(state.value)
      const next = defragGrid(state.value)
      const ok = commitGrid(next, "defrag")
      if (ok) {
        range.select(null, { reason: "imperative" })
        announce(
          `Cluster defragmented: fragmentation dropped from ${before.fragmentationPercent}% to 0%`
        )
      }
      return ok
    }

    const resetCluster = (): boolean => {
      const ok = commitGrid(cloneGrid(INITIAL_GRID), "reset")
      if (ok) {
        range.select(null, { reason: "imperative" })
        announce("Restored fragmented 68% baseline cluster")
      }
      return ok
    }

    const rangeTsv = (): string => {
      const state = store.get()
      const bounds = activeBounds()
      return serializeBoundsToTsv(state.value, bounds)
    }

    const exportTsv = (): string => {
      const state = store.get()
      const rows = state.value.map((row) =>
        row.map((cell) => WORKLOAD_META[cell].tsv)
      )
      return cellsToText(rows)
    }

    const pasteTsv = (tsv: string, event?: Event): boolean => {
      const parsed = parseTsvBlock(tsv)
      if (parsed.length === 0) return false
      const state = store.get()
      const origin = activeBounds()
      const next = cloneGrid(state.value)
      let maxRow = origin.top
      let maxCol = origin.left
      for (let r = 0; r < parsed.length; r++) {
        const destRow = origin.top + r
        if (destRow >= state.rows) break
        for (let c = 0; c < parsed[r].length; c++) {
          const destCol = origin.left + c
          if (destCol >= state.cols) break
          next[destRow][destCol] = parsed[r][c]
          maxRow = Math.max(maxRow, destRow)
          maxCol = Math.max(maxCol, destCol)
        }
      }
      const pasteEvent =
        typeof ClipboardEvent !== "undefined" && event instanceof ClipboardEvent
          ? event
          : undefined
      const ok = commitGrid(next, "paste", pasteEvent)
      if (ok) {
        range.select(
          {
            anchor: { row: origin.top, col: origin.left },
            end: { row: maxRow, col: maxCol },
          },
          { reason: "imperative" }
        )
      }
      return ok
    }

    const handleCopy = (event: ClipboardEvent) => {
      const text = rangeTsv()
      if (!text) return
      event.preventDefault()
      event.clipboardData?.setData("text/plain", text)
      announce("Copied selected matrix block as TSV")
    }

    const handlePaste = (event: ClipboardEvent) => {
      if (store.get().disabled) return
      const text = event.clipboardData?.getData("text/plain")
      if (!text) return
      event.preventDefault()
      pasteTsv(text, event)
    }

    const cellKeydown = (
      event: KeyboardEvent,
      props: CellProps
    ) => {
      if (store.get().disabled) return

      if (
        (event.key === "Delete" || event.key === "Backspace") &&
        !event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        event.preventDefault()
        clearRange(event)
        return
      }

      if (
        (event.key === " " || event.key === "Enter") &&
        !event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        event.preventDefault()
        toggleCell(props.row, props.col, undefined, event)
        return
      }

      range.keydown(event)
    }

    return {
      grid,
      range,
      defragCluster,
      selectRange,
      clearSelection,
      paintRange,
      clearRange,
      duplicateRange,
      toggleCell,
      resetCluster,
      setBrush,
      setValue,
      rangeTsv,
      exportTsv,
      pasteTsv,
      getBounds: () => range.bounds(store.get()),
      getActive: () => store.get().active,
      handleCopy,
      handlePaste,
      cellKeydown,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "grid",
      keys: {
        none: "Focus stays on gridcells whose keydown handles navigation, range selection, and toggling.",
      },
      attrs: (state) => ({
        "aria-multiselectable": "true",
        "aria-rowcount": String(state.rows + 1),
        "aria-colcount": String(state.cols + 1),
        "data-playhead-active": state.playheadCol !== null ? "" : undefined,
        "data-defrag-flash": state.defragFlash ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        copy: (event, { api }) => api.handleCopy(event),
        paste: (event, { api }) => api.handlePaste(event),
      },
    }),
    "header-row": slot({
      role: "row",
      attrs: () => ({
        "aria-rowindex": "1",
      }),
    }),
    "corner-header": slot({
      role: "columnheader",
      attrs: (state, { api }) => {
        const bounds = api.range.bounds(state)
        const allSelected =
          bounds !== null &&
          bounds.top === 0 &&
          bounds.left === 0 &&
          bounds.bottom === state.rows - 1 &&
          bounds.right === state.cols - 1
        return {
          "aria-colindex": "1",
          "aria-selected": String(allSelected),
          "data-selected": allSelected ? "" : undefined,
        }
      },
      on: {
        pointerdown: (event, { api }) => {
          event.preventDefault()
          api.range.selectAll({ reason: "item-press", event })
        },
      },
    }),
    "col-header": slot<ColHeaderProps>({
      role: "columnheader",
      props: { id: "string", col: "number" },
      attrs: (state, { props, api }) => {
        const bounds = api.range.bounds(state)
        const selected =
          bounds !== null &&
          bounds.top === 0 &&
          bounds.bottom === state.rows - 1 &&
          props.col >= bounds.left &&
          props.col <= bounds.right
        const isHit = state.playheadCol === props.col
        const isTrail =
          state.playheadCol !== null &&
          (state.playheadCol - 1 + state.cols) % state.cols === props.col
        return {
          "aria-colindex": String(props.col + 2),
          "aria-selected": String(selected),
          "data-selected": selected ? "" : undefined,
          "data-playhead-hit": isHit ? "" : undefined,
          "data-playhead-trail": isTrail ? "" : undefined,
        }
      },
      on: {
        pointerdown: (event, { api, props }) => {
          event.preventDefault()
          api.range.selectColumns(props.col, props.col, {
            reason: "item-press",
            event,
          })
        },
      },
    }),
    row: slot<RowProps>({
      role: "row",
      props: { id: "string", rowIndex: "number" },
      attrs: (_state, { props }) => ({
        "aria-rowindex": String(props.rowIndex + 2),
      }),
    }),
    "row-header": slot<RowHeaderProps>({
      role: "rowheader",
      props: { id: "string", row: "number" },
      attrs: (state, { props, api }) => {
        const bounds = api.range.bounds(state)
        const selected =
          bounds !== null &&
          bounds.left === 0 &&
          bounds.right === state.cols - 1 &&
          props.row >= bounds.top &&
          props.row <= bounds.bottom
        return {
          "aria-colindex": "1",
          "aria-rowindex": String(props.row + 2),
          "aria-selected": String(selected),
          "data-selected": selected ? "" : undefined,
        }
      },
      on: {
        pointerdown: (event, { api, props }) => {
          event.preventDefault()
          api.range.selectRows(props.row, props.row, {
            reason: "item-press",
            event,
          })
        },
      },
    }),
    cell: slot<
      CellProps,
      { active: boolean; selected: boolean; kind: WorkloadKind; hit: boolean }
    >({
      role: "gridcell",
      focus: "roving",
      props: { id: "string", row: "number", col: "number" },
      selects: selects({
        active: byCell,
        range: byCellRange,
      }),
      keys: [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Home",
        "End",
        "mod+Home",
        "mod+End",
        "PageUp",
        "PageDown",
        "shift+ArrowUp",
        "shift+ArrowDown",
        "shift+ArrowLeft",
        "shift+ArrowRight",
        "shift+Home",
        "shift+End",
        "shift+ ",
        "mod+ ",
        "mod+a",
        "Escape",
        " ",
        "Enter",
        "Delete",
        "Backspace",
      ],
      state: (state, { props, api }) => ({
        active: api.grid.isActive(state, props),
        selected: api.range.contains(state, props),
        kind: state.value[props.row]?.[props.col] ?? "empty",
        hit: state.playheadCol === props.col,
      }),
      attrs: (state, { props, api }) => {
        const kind = state.value[props.row]?.[props.col] ?? "empty"
        const isHit = state.playheadCol === props.col
        const isTrail =
          state.playheadCol !== null &&
          (state.playheadCol - 1 + state.cols) % state.cols === props.col
        const lane = GPU_LANES[props.row]?.label ?? `R${props.row + 1}`
        const slotLabel = TIME_SLOTS[props.col] ?? `T${props.col + 1}`
        return {
          tabindex: api.grid.tabIndex(state, props),
          ...api.range.cellAttrs(state, props),
          "aria-rowindex": String(props.row + 2),
          "aria-colindex": String(props.col + 2),
          "aria-label": `${lane} ${slotLabel} ${WORKLOAD_META[kind].label}`,
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-active": api.grid.isActive(state, props) ? "" : undefined,
          "data-kind": kind,
          "data-occupied": kind !== "empty" ? "" : undefined,
          "data-playhead-hit": isHit ? "" : undefined,
          "data-playhead-trail": isTrail ? "" : undefined,
          "data-defrag-flash":
            state.defragFlash && kind !== "empty" ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
        }
      },
      on: {
        keydown: (event, { api, props }) => api.cellKeydown(event, props),
        pointerdown: (event, { api, props }) =>
          api.range.pointerdown(event, props),
        dblclick: (event, { api, props }) =>
          api.toggleCell(props.row, props.col, undefined, event),
      },
      bind: (el, { api, props }) => api.range.bind(el, props),
    }),
  }),
  agent: {
    actions: [
      "defragCluster",
      "selectRange",
      "paintRange",
      "clearRange",
      "duplicateRange",
      "toggleCell",
      "resetCluster",
      "setBrush",
      "setValue",
    ],
  },
})
