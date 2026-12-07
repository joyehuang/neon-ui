import {
  createChange,
  createRovingFocus,
  definePrimitive,
  selects,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  MATRIX_COLS,
  MATRIX_ROWS,
  type StepColumn,
  type TrackRow,
} from "../types"

// "pattern-preset" and "clear" are domain-specific reasons beyond ReasonVocabulary.
export type NeonMatrixChangeReason =
  | "item-press"
  | "list-navigation"
  | "imperative"
  | "clear"
  | "pattern-preset"

export type NeonMatrixOptions = {
  value?: string[]
  defaultValue?: string[]
  onValueChange?: (
    value: string[],
    details: ChangeDetails<NeonMatrixChangeReason>
  ) => void
  rows?: TrackRow[]
  columns?: StepColumn[]
  activeStep?: number
  disabled?: boolean
}

type NeonMatrixState = {
  value: string[]
  focused: string | null
  rows: TrackRow[]
  columns: StepColumn[]
  activeStep: number
  disabled: boolean
}

type RowProps = {
  id: string
}

type CellProps = {
  value: string
  row: string
  column: string
}

const cellKey = (row: string, column: string) => `${row}:${column}`

const toggleInList = (list: string[], key: string): string[] =>
  list.includes(key) ? list.filter((item) => item !== key) : [...list, key]

export const neonMatrix = definePrimitive({
  name: "neon-matrix",
  options: {
    value: "list",
    defaultValue: "list",
    onValueChange: "callback",
    rows: "list",
    columns: "list",
    activeStep: "number",
    disabled: "boolean",
  },
  controlled: ["value"],
  state: (options: NeonMatrixOptions): NeonMatrixState => ({
    value: options.value ?? options.defaultValue ?? [],
    focused: null,
    rows: options.rows ?? MATRIX_ROWS,
    columns: options.columns ?? MATRIX_COLS,
    activeStep: options.activeStep ?? -1,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.rows !== undefined ? { rows: options.rows } : {}),
    ...(options.columns !== undefined ? { columns: options.columns } : {}),
    ...(options.activeStep !== undefined
      ? { activeStep: options.activeStep }
      : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    const roving = createRovingFocus<NeonMatrixState, CellProps>(context, {
      slot: "cell",
      key: "focused",
      disabled: () => store.get().disabled,
      claims: (_state, item) => {
        const { rows, columns } = store.get()
        const first = rows[0] && columns[0] ? cellKey(rows[0].id, columns[0].id) : ""
        return item.key === first
      },
      move: (event, { from, rtl }) => {
        const { rows, columns } = store.get()
        if (!rows.length || !columns.length) return undefined

        const row = rows.findIndex((r) => r.id === from.props.row)
        const column = columns.findIndex((c) => c.id === from.props.column)
        if (row === -1 || column === -1) return undefined

        const corner = event.ctrlKey || event.metaKey
        const lastRow = rows.length - 1
        const lastColumn = columns.length - 1

        const to = (
          {
            ArrowRight: [row, column + (rtl ? -1 : 1)],
            ArrowLeft: [row, column + (rtl ? 1 : -1)],
            ArrowDown: [row + 1, column],
            ArrowUp: [row - 1, column],
            Home: corner ? [0, 0] : [row, 0],
            End: corner ? [lastRow, lastColumn] : [row, lastColumn],
          } as Record<string, [number, number]>
        )[event.key]

        if (!to) return undefined
        // Clamp at grid edges so arrow keys stay handled and do not scroll the page.
        return rows[to[0]] && columns[to[1]]
          ? cellKey(rows[to[0]].id, columns[to[1]].id)
          : from.key
      },
    })

    const allItems = () => {
      const { rows, columns } = store.get()
      return rows.flatMap((row) =>
        columns.map((col) => ({
          value: cellKey(row.id, col.id),
          label: `${row.label} Step ${col.label}`,
        }))
      )
    }

    const validKeySet = () => new Set(allItems().map((item) => item.value))

    const togglePad = (
      padKey: string,
      options?: { event?: Event; reason?: NeonMatrixChangeReason }
    ) => {
      const { disabled, value } = store.get()
      if (disabled) return false
      if (!validKeySet().has(padKey)) {
        throw new Error(`Unknown pad "${padKey}".`)
      }
      const next = toggleInList(value, padKey)
      return change("value", next, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const setValue = (
      padKeys: string[],
      options?: { event?: Event; reason?: NeonMatrixChangeReason }
    ) => {
      const { disabled } = store.get()
      if (disabled) return false
      const valid = validKeySet()
      for (const key of padKeys) {
        if (!valid.has(key)) {
          throw new Error(`Unknown pad "${key}".`)
        }
      }
      const deduped = Array.from(new Set(padKeys))
      return change("value", deduped, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const clearAll = (options?: {
      event?: Event
      reason?: NeonMatrixChangeReason
    }) => {
      if (store.get().disabled) return false
      return change("value", [], {
        reason: options?.reason ?? "clear",
        event: options?.event,
      })
    }

    return {
      roving,
      allItems,
      togglePad,
      setValue,
      clearAll,
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault()
          togglePad(key, { event, reason: "item-press" })
          return
        }
        roving.keydown(event, el)
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "grid",
      keys: { none: "Each gridcell handles arrow navigation, Home, End, Space, and Enter." },
      attrs: (state) => ({
        "aria-multiselectable": "true",
        "aria-rowcount": String(state.rows.length),
        "aria-colcount": String(state.columns.length),
        "data-disabled": state.disabled ? "" : undefined,
      }),
    }),
    row: slot<RowProps>({
      role: "row",
      props: { id: "string" },
    }),
    cell: slot<CellProps, { active: boolean; playing: boolean; disabled: boolean }>({
      role: "gridcell",
      focus: "roving",
      props: {
        value: "string",
        row: "string",
        column: "string",
      },
      selects: selects({
        value: (part) => [part.key],
        focused: ({ key }) => [key, null],
        activeStep: (part) => [Number(part.props.column) - 1],
      }),
      state: (state, part) => ({
        active: state.value.includes(part.key),
        playing:
          state.activeStep >= 0 &&
          state.columns[state.activeStep]?.id === part.props.column,
        disabled: state.disabled,
      }),
      attrs: (state, part) => {
        const active = state.value.includes(part.key)
        const playing =
          state.activeStep >= 0 &&
          state.columns[state.activeStep]?.id === part.props.column
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-selected": String(active),
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-active": active ? "" : undefined,
          "data-playing": playing ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
          "data-row": part.props.row,
          "data-col": part.props.column,
        }
      },
      press: ({ key, api }, event) => {
        api.roving.focus(key)
        api.togglePad(key, { event, reason: "item-press" })
      },
      on: {
        keydown: (event, { el, key, api }) => {
          if (el) api.keydown(event, el, key)
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: {
    actions: ["togglePad", "setValue", "clearAll"],
    items: (api) => api.allItems(),
  },
})
