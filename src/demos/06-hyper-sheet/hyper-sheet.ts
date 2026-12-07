import {
  announce,
  byCell,
  byCellRange,
  cellsToText,
  createCellRange,
  createChange,
  createGridFocus,
  createInlineEdit,
  createUndoStack,
  definePrimitive,
  matchesShortcut,
  selects,
  textToCells,
  type CellBounds,
  type CellRange,
  type CellRangeReason,
  type ChangeDetails,
  type GridCell,
} from "@ui-sdk/core"
import {
  INITIAL_MATRIX,
  cellRefToCoord,
  cloneMatrix,
  coordToCellRef,
  parseRangeRef,
} from "./formula"

export type HyperSheetValueChangeReason =
  | "input-commit"
  | "paste"
  | "clear-press"
  | "undo"
  | "redo"
  | "imperative"

export type HyperSheetRangeChangeReason = CellRangeReason

export type HyperSheetController = {
  setValue: (matrix: string[][]) => boolean
  setCell: (
    rowOrRef: number | string,
    colOrValue: number | string,
    maybeValue?: string
  ) => boolean
  setRange: (
    rowOrRef: number | string,
    colOrValues: number | string[][] | string,
    maybeValues?: string[][] | string
  ) => boolean
  selectRange: (
    topOrRef: number | string,
    left?: number,
    bottom?: number,
    right?: number
  ) => boolean
  undo: (event?: Event) => boolean
  redo: (event?: Event) => boolean
  copyText: () => string
  exportTsv: () => string
  pasteText: (tsv: string, event?: Event) => boolean
  clearRange: (event?: Event) => boolean
  startEdit: (id?: string) => boolean
  getBounds: () => CellBounds | null
  getActive: () => GridCell | null
  canUndo: () => boolean
  canRedo: () => boolean
}

export type HyperSheetOptions = {
  value?: string[][]
  defaultValue?: string[][]
  onValueChange?: (
    value: string[][],
    details: ChangeDetails<HyperSheetValueChangeReason>
  ) => void
  onRangeChange?: (
    range: CellRange | null,
    details: ChangeDetails<HyperSheetRangeChangeReason>
  ) => void
  onActiveChange?: (cell: GridCell | null) => void
  onHistoryChange?: (status: { canUndo: boolean; canRedo: boolean }) => void
  rows?: number
  cols?: number
  disabled?: boolean
  controller?: HyperSheetController
}

type HyperSheetState = {
  value: string[][]
  rows: number
  cols: number
  active: GridCell | null
  range: CellRange | null
  editing: string | null
  canUndo: boolean
  canRedo: boolean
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

type InputProps = {
  id: string
}

const cellId = (row: number, col: number) => `${row}:${col}`

const parseCellId = (id: string): GridCell | null => {
  const [rStr, cStr] = id.split(":")
  const row = Number(rStr)
  const col = Number(cStr)
  if (!Number.isInteger(row) || !Number.isInteger(col)) return null
  return { row, col }
}

const normalizeMatrix = (
  source: readonly (readonly string[])[],
  rows: number,
  cols: number
): string[][] =>
  Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => String(source[r]?.[c] ?? ""))
  )

export const hyperSheet = definePrimitive({
  name: "hyper-sheet",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    onRangeChange: "callback",
    onActiveChange: "callback",
    onHistoryChange: "callback",
    rows: "number",
    cols: "number",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["value"],
  state: (options: HyperSheetOptions): HyperSheetState => {
    const initial = options.value ?? options.defaultValue ?? INITIAL_MATRIX
    const rows = options.rows ?? initial.length
    const cols = options.cols ?? initial[0]?.length ?? 0
    return {
      value: normalizeMatrix(initial, rows, cols),
      rows,
      cols,
      active: null,
      range: null,
      editing: null,
      canUndo: false,
      canRedo: false,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => {
    const next: Partial<HyperSheetState> = {}
    if (options.value !== undefined) {
      const rows = options.rows ?? options.value.length
      const cols = options.cols ?? options.value[0]?.length ?? 0
      next.value = normalizeMatrix(options.value, rows, cols)
      next.rows = rows
      next.cols = cols
    } else {
      if (options.rows !== undefined) next.rows = options.rows
      if (options.cols !== undefined) next.cols = options.cols
    }
    if (options.disabled !== undefined) next.disabled = options.disabled
    return next
  },
  api: (context) => {
    const { store } = context
    const change = createChange(context)
    const undoStack = createUndoStack(cloneMatrix(store.get().value), { limit: 100 })

    const syncUndoFlags = () => {
      const status = {
        canUndo: undoStack.canUndo(),
        canRedo: undoStack.canRedo(),
      }
      store.set(status)
      context.options().onHistoryChange?.(status)
    }

    const commitMatrix = (
      nextMatrix: string[][],
      details: {
        reason: HyperSheetValueChangeReason
        event?: Event
        record?: boolean
      }
    ): boolean => {
      if (store.get().disabled) return false
      const { rows, cols } = store.get()
      const normalized = normalizeMatrix(nextMatrix, rows, cols)
      const accepted = change("value", normalized, {
        reason: details.reason,
        event: details.event,
      })
      if (accepted) {
        if (details.record !== false) {
          undoStack.record(cloneMatrix(normalized))
        }
        syncUndoFlags()
      }
      return accepted
    }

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

    const edit = createInlineEdit(context, {
      key: "editing",
      disabled: () => store.get().disabled,
      value: (id) => {
        const coord = parseCellId(id)
        if (!coord) return ""
        return store.get().value[coord.row]?.[coord.col] ?? ""
      },
      commit: (id, text, details) => {
        const coord = parseCellId(id)
        if (!coord) return false
        const current = store.get().value
        if (current[coord.row]?.[coord.col] === text) return true
        const next = cloneMatrix(current)
        next[coord.row][coord.col] = text
        return commitMatrix(next, {
          reason: "input-commit",
          event: details.event,
        })
      },
    })

    const setValue = (matrix: string[][]): boolean => {
      if (!Array.isArray(matrix) || !matrix.every((row) => Array.isArray(row))) {
        throw new Error("setValue expects a 2D string[][] cell matrix.")
      }
      return commitMatrix(matrix, { reason: "imperative" })
    }

    const setCell = (
      rowOrRef: number | string,
      colOrValue: number | string,
      maybeValue?: string
    ): boolean => {
      let row: number
      let col: number
      let text: string
      if (typeof rowOrRef === "string") {
        const coord = cellRefToCoord(rowOrRef)
        if (!coord) {
          throw new Error(`Invalid cell reference "${rowOrRef}". Expected A1 notation.`)
        }
        row = coord.row
        col = coord.col
        text = String(colOrValue ?? "")
      } else {
        row = Number(rowOrRef)
        col = Number(colOrValue)
        text = String(maybeValue ?? "")
      }
      const { rows, cols, value } = store.get()
      if (row < 0 || row >= rows || col < 0 || col >= cols) {
        throw new Error(
          `Cell (${row}, ${col}) out of bounds for ${rows}x${cols} sheet.`
        )
      }
      const next = cloneMatrix(value)
      next[row][col] = text
      const ok = commitMatrix(next, { reason: "imperative" })
      if (ok) {
        const nextActive = { row, col }
        store.set({ active: nextActive })
        context.options().onActiveChange?.(nextActive)
      }
      return ok
    }

    const setRange = (
      rowOrRef: number | string,
      colOrValues: number | string[][] | string,
      maybeValues?: string[][] | string
    ): boolean => {
      let top: number
      let left: number
      let rawBlock: string[][] | string
      if (typeof rowOrRef === "string") {
        const parsed = parseRangeRef(rowOrRef)
        if (!parsed) {
          throw new Error(`Invalid range start "${rowOrRef}".`)
        }
        top = parsed.top
        left = parsed.left
        rawBlock = colOrValues as string[][] | string
      } else {
        top = Number(rowOrRef)
        left = Number(colOrValues)
        rawBlock = maybeValues as string[][] | string
      }
      const block =
        typeof rawBlock === "string"
          ? textToCells(rawBlock)
          : Array.isArray(rawBlock)
            ? rawBlock
            : null
      if (!block || !block.every((r) => Array.isArray(r))) {
        throw new Error("setRange expects a 2D string[][] block or TSV string.")
      }
      const { rows, cols, value } = store.get()
      if (top < 0 || top >= rows || left < 0 || left >= cols) {
        throw new Error(`Range origin (${top}, ${left}) out of bounds.`)
      }
      const next = cloneMatrix(value)
      let maxRow = top
      let maxCol = left
      for (let r = 0; r < block.length; r++) {
        const destRow = top + r
        if (destRow >= rows) break
        for (let c = 0; c < block[r].length; c++) {
          const destCol = left + c
          if (destCol >= cols) break
          next[destRow][destCol] = String(block[r][c] ?? "")
          maxRow = Math.max(maxRow, destRow)
          maxCol = Math.max(maxCol, destCol)
        }
      }
      const ok = commitMatrix(next, { reason: "paste" })
      if (ok) {
        range.select(
          { anchor: { row: top, col: left }, end: { row: maxRow, col: maxCol } },
          { reason: "imperative" }
        )
        const nextActive = { row: top, col: left }
        store.set({ active: nextActive })
        context.options().onActiveChange?.(nextActive)
      }
      return ok
    }

    const selectRange = (
      topOrRef: number | string,
      left?: number,
      bottom?: number,
      right?: number
    ): boolean => {
      let bounds: CellBounds | null
      if (typeof topOrRef === "string") {
        bounds = parseRangeRef(topOrRef)
        if (!bounds) {
          throw new Error(`Invalid range reference "${topOrRef}".`)
        }
      } else {
        const t = Number(topOrRef)
        const l = Number(left ?? 0)
        const b = Number(bottom ?? t)
        const r = Number(right ?? l)
        bounds = {
          top: Math.min(t, b),
          left: Math.min(l, r),
          bottom: Math.max(t, b),
          right: Math.max(l, r),
        }
      }
      const { rows, cols } = store.get()
      if (
        bounds.top < 0 ||
        bounds.left < 0 ||
        bounds.bottom >= rows ||
        bounds.right >= cols
      ) {
        throw new Error(`Range out of bounds for ${rows}x${cols} sheet.`)
      }
      const nextActive = { row: bounds.top, col: bounds.left }
      store.set({ active: nextActive })
      context.options().onActiveChange?.(nextActive)
      return range.select(
        {
          anchor: { row: bounds.top, col: bounds.left },
          end: { row: bounds.bottom, col: bounds.right },
        },
        { reason: "imperative" }
      )
    }

    const undo = (event?: Event): boolean => {
      const previous = undoStack.undo()
      if (previous === undefined) return false
      const ok = commitMatrix(previous, { reason: "undo", event, record: false })
      if (ok) announce("Undid sheet edit")
      return ok
    }

    const redo = (event?: Event): boolean => {
      const next = undoStack.redo()
      if (next === undefined) return false
      const ok = commitMatrix(next, { reason: "redo", event, record: false })
      if (ok) announce("Redid sheet edit")
      return ok
    }

    const copyText = (): string => {
      const state = store.get()
      return range.text(state, ({ row, col }) => state.value[row]?.[col] ?? "")
    }

    const exportTsv = (): string => cellsToText(store.get().value)

    const pasteText = (tsv: string, event?: Event): boolean => {
      const parsed = textToCells(tsv)
      if (parsed.length === 0) return false
      const state = store.get()
      const origin = range.bounds(state) ?? {
        top: state.active?.row ?? 0,
        left: state.active?.col ?? 0,
        bottom: state.active?.row ?? 0,
        right: state.active?.col ?? 0,
      }
      const next = cloneMatrix(state.value)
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
      // jsdom lacks ClipboardEvent; omit non-ClipboardEvent instances so strict event checks pass.
      const pasteEvent =
        typeof ClipboardEvent !== "undefined" && event instanceof ClipboardEvent
          ? event
          : undefined
      const ok = commitMatrix(next, { reason: "paste", event: pasteEvent })
      if (ok) {
        range.select(
          {
            anchor: { row: origin.top, col: origin.left },
            end: { row: maxRow, col: maxCol },
          },
          { reason: "imperative" }
        )
        announce(
          `Pasted ${parsed.length} by ${parsed[0]?.length ?? 0} cells at ${coordToCellRef(origin.top, origin.left)}`
        )
      }
      return ok
    }

    const clearRange = (event?: Event): boolean => {
      const state = store.get()
      const bounds = range.bounds(state)
      if (!bounds) return false
      const next = cloneMatrix(state.value)
      let changed = false
      for (let r = bounds.top; r <= bounds.bottom; r++) {
        for (let c = bounds.left; c <= bounds.right; c++) {
          if (next[r][c] !== "") {
            next[r][c] = ""
            changed = true
          }
        }
      }
      if (!changed) return false
      return commitMatrix(next, { reason: "clear-press", event })
    }

    const startEdit = (id?: string): boolean => {
      const state = store.get()
      const target =
        id ??
        (state.active ? cellId(state.active.row, state.active.col) : cellId(0, 0))
      const coord = parseCellId(target)
      if (coord) {
        store.set({ active: coord })
        context.options().onActiveChange?.(coord)
      }
      return edit.start(target, { reason: "imperative" })
    }

    const moveAfterTab = (shift: boolean, event: KeyboardEvent, fromId?: string | null) => {
      const state = store.get()
      const origin = (fromId ? parseCellId(fromId) : null) ?? state.active ?? { row: 0, col: 0 }
      const nextCol = origin.col + (shift ? -1 : 1)
      if (nextCol >= 0 && nextCol < state.cols) {
        grid.focus({ row: origin.row, col: nextCol }, { reason: "list-navigation", event })
      } else if (!shift && origin.row + 1 < state.rows) {
        grid.focus({ row: origin.row + 1, col: 0 }, { reason: "list-navigation", event })
      } else if (shift && origin.row - 1 >= 0) {
        grid.focus(
          { row: origin.row - 1, col: state.cols - 1 },
          { reason: "list-navigation", event }
        )
      }
    }

    const handleCopy = (event: ClipboardEvent) => {
      if (store.get().editing !== null) return
      const text = copyText()
      if (!text) return
      event.preventDefault()
      event.clipboardData?.setData("text/plain", text)
      announce("Copied selected cells")
    }

    const handlePaste = (event: ClipboardEvent) => {
      if (store.get().editing !== null || store.get().disabled) return
      const text = event.clipboardData?.getData("text/plain")
      if (!text) return
      event.preventDefault()
      pasteText(text, event)
    }

    const cellKeydown = (event: KeyboardEvent, el: HTMLElement | undefined, key: string) => {
      const state = store.get()
      // Ignore events bubbling up from the inline editor input inside the cell.
      if (state.editing !== null || (el && event.target !== el)) return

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
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault()
        clearRange(event)
        return
      }
      if (range.keydown(event)) return
      edit.keydown(event, key)
    }

    return {
      grid,
      range,
      edit,
      setValue,
      setCell,
      setRange,
      selectRange,
      undo,
      redo,
      copyText,
      exportTsv,
      pasteText,
      clearRange,
      startEdit,
      getBounds: () => range.bounds(store.get()),
      getActive: () => store.get().active,
      canUndo: () => undoStack.canUndo(),
      canRedo: () => undoStack.canRedo(),
      moveAfterTab,
      handleCopy,
      handlePaste,
      cellKeydown,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "grid",
      keys: {
        none: "Focus stays on gridcells whose keydown handles navigation, range selection, inline edit, and undo.",
      },
      attrs: (state) => ({
        "aria-multiselectable": "true",
        "aria-rowcount": String(state.rows + 1),
        "aria-colcount": String(state.cols + 1),
        "data-editing": state.editing !== null ? "" : undefined,
        "data-can-undo": state.canUndo ? "" : undefined,
        "data-can-redo": state.canRedo ? "" : undefined,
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
        return {
          "aria-colindex": String(props.col + 2),
          "aria-selected": String(selected),
          "data-selected": selected ? "" : undefined,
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
      { active: boolean; selected: boolean; editing: boolean; formula: boolean }
    >({
      role: "gridcell",
      focus: "roving",
      props: { id: "string", row: "number", col: "number" },
      selects: selects({
        active: byCell,
        range: byCellRange,
        editing: ({ key }) => [key, null],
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
        "Enter",
        "F2",
        "Delete",
        "Backspace",
        "mod+z",
        "mod+shift+z",
      ],
      state: (state, { props, key, api }) => ({
        active: api.grid.isActive(state, props),
        selected: api.range.contains(state, props),
        editing: state.editing === key,
        formula: (state.value[props.row]?.[props.col] ?? "").trim().startsWith("="),
      }),
      attrs: (state, { props, key, api }) => {
        const raw = (state.value[props.row]?.[props.col] ?? "").trim()
        return {
          tabindex: api.grid.tabIndex(state, props),
          ...api.range.cellAttrs(state, props),
          "aria-rowindex": String(props.row + 2),
          "aria-colindex": String(props.col + 2),
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-active": api.grid.isActive(state, props) ? "" : undefined,
          "data-editing": state.editing === key ? "" : undefined,
          "data-formula": raw.startsWith("=") ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
        }
      },
      on: {
        keydown: (event, { el, key, api }) => api.cellKeydown(event, el, key),
        pointerdown: (event, { api, props, key, store }) => {
          if (store.get().editing === key) return
          api.range.pointerdown(event, props)
        },
        dblclick: (event, { api, key, props, store }) => {
          store.set({ active: { row: props.row, col: props.col } })
          api.edit.dblclick(event, key)
        },
      },
      bind: (el, { api, props }) => api.range.bind(el, props),
    }),
    input: slot<InputProps>({
      role: "textbox",
      focus: "native",
      props: { id: "string" },
      present: (state, { key }) => state.editing === key,
      attrs: () => ({
        type: "text",
        "aria-label": "Edit cell value",
      }),
      on: {
        keydown: (event, { api, store }) => {
          if (event.key === "Tab") {
            const editedId = store.get().editing
            if (api.edit.inputKeydown(event)) {
              event.preventDefault()
              api.moveAfterTab(event.shiftKey, event, editedId)
            }
            return
          }
          api.edit.inputKeydown(event)
        },
        focusout: (event, { api }) => {
          api.edit.end("focus-out", event)
        },
      },
      bind: (el, { api }) => api.edit.bindInput(el as HTMLInputElement),
    }),
  }),
  agent: {
    actions: ["setValue", "setCell", "setRange", "selectRange", "undo"],
  },
})

export { cellId }
