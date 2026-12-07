import {
  createChange,
  createRovingFocus,
  definePrimitive,
  selects,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  ROUTING_COLS,
  ROUTING_NODES,
  ROUTING_ROWS,
  type RoutingNode,
  type RoutingNodeId,
} from "./types"

export type RoutingMatrixChangeReason = "item-press" | "imperative" | "clear"

export type RoutingMatrixOptions = {
  value?: RoutingNodeId[]
  defaultValue?: RoutingNodeId[]
  onValueChange?: (
    value: RoutingNodeId[],
    details: ChangeDetails<RoutingMatrixChangeReason>
  ) => void
  disabled?: boolean
}

type RoutingMatrixState = {
  value: RoutingNodeId[]
  focused: string | null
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

const NODE_BY_ID = new Map<string, RoutingNode>(
  ROUTING_NODES.map((node) => [node.id, node])
)

const NODE_BY_LABEL = new Map<string, RoutingNode>(
  ROUTING_NODES.map((node) => [node.label.toLowerCase(), node])
)

function resolveNodeId(input: string): RoutingNodeId {
  const byId = NODE_BY_ID.get(input)
  if (byId) return byId.id
  const byLabel = NODE_BY_LABEL.get(input.trim().toLowerCase())
  if (byLabel) return byLabel.id
  throw new Error(`Unknown routing node "${input}".`)
}

function toggleInList(
  list: RoutingNodeId[],
  target: RoutingNodeId
): RoutingNodeId[] {
  return list.includes(target)
    ? list.filter((item) => item !== target)
    : [...list, target]
}

export const routingMatrix = definePrimitive({
  name: "routing-matrix",
  options: {
    value: "list",
    defaultValue: "list",
    onValueChange: "callback",
    disabled: "boolean",
  },
  controlled: ["value"],
  state: (options: RoutingMatrixOptions): RoutingMatrixState => ({
    value: options.value ?? options.defaultValue ?? [],
    focused: null,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const { store } = context

    const roving = createRovingFocus<RoutingMatrixState, CellProps>(context, {
      slot: "cell",
      key: "focused",
      disabled: () => store.get().disabled,
      claims: (_state, item) => item.key === ROUTING_NODES[0].id,
      move: (event, { from, rtl }) => {
        const row = ROUTING_ROWS.findIndex((r) => r.id === from.props.row)
        const col = ROUTING_COLS.findIndex((c) => c.id === from.props.column)
        if (row === -1 || col === -1) return undefined

        const corner = event.ctrlKey || event.metaKey
        const lastRow = ROUTING_ROWS.length - 1
        const lastCol = ROUTING_COLS.length - 1

        const targetCoord = (
          {
            ArrowRight: [row, col + (rtl ? -1 : 1)],
            ArrowLeft: [row, col + (rtl ? 1 : -1)],
            ArrowDown: [row + 1, col],
            ArrowUp: [row - 1, col],
            Home: corner ? [0, 0] : [row, 0],
            End: corner ? [lastRow, lastCol] : [row, lastCol],
          } as Record<string, [number, number]>
        )[event.key]

        if (!targetCoord) return undefined
        const targetRow = ROUTING_ROWS[targetCoord[0]]
        const targetCol = ROUTING_COLS[targetCoord[1]]
        if (!targetRow || !targetCol) return from.key
        const node = ROUTING_NODES.find(
          (n) => n.row === targetRow.id && n.col === targetCol.id
        )
        return node ? node.id : from.key
      },
    })

    const allItems = () =>
      ROUTING_NODES.map((node) => ({
        value: node.id,
        label: node.label,
      }))

    const toggleNode = (
      nodeInput: string,
      opts?: { event?: Event; reason?: RoutingMatrixChangeReason }
    ) => {
      if (store.get().disabled) return false
      const nodeId = resolveNodeId(nodeInput)
      const next = toggleInList(store.get().value, nodeId)
      return change("value", next, {
        reason: opts?.reason ?? "imperative",
        event: opts?.event,
      })
    }

    const setValue = (
      nodes: string[] | string,
      opts?: { event?: Event; reason?: RoutingMatrixChangeReason }
    ) => {
      if (store.get().disabled) return false
      const list = Array.isArray(nodes) ? nodes : [nodes]
      const resolved = Array.from(new Set(list.map(resolveNodeId)))
      return change("value", resolved, {
        reason: opts?.reason ?? "imperative",
        event: opts?.event,
      })
    }

    const clearAll = (opts?: { event?: Event }) => {
      if (store.get().disabled) return false
      return change("value", [], {
        reason: "clear",
        event: opts?.event,
      })
    }

    return {
      roving,
      allItems,
      toggleNode,
      setValue,
      clearAll,
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault()
          toggleNode(key, { event, reason: "item-press" })
          return
        }
        roving.keydown(event, el)
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "grid",
      keys: {
        none: "Grid cells handle arrow navigation, Home, End, Space, and Enter.",
      },
      attrs: (state) => ({
        "aria-multiselectable": "true",
        "aria-rowcount": String(ROUTING_ROWS.length),
        "aria-colcount": String(ROUTING_COLS.length),
        "data-disabled": state.disabled ? "" : undefined,
      }),
    }),
    row: slot<RowProps>({
      role: "row",
      props: { id: "string" },
    }),
    cell: slot<CellProps, { active: boolean; disabled: boolean }>({
      role: "gridcell",
      focus: "roving",
      props: {
        value: "string",
        row: "string",
        column: "string",
      },
      selects: selects({
        value: (part) => [part.key as RoutingNodeId],
        focused: ({ key }) => [key, null],
      }),
      state: (state, part) => ({
        active: state.value.includes(part.key as RoutingNodeId),
        disabled: state.disabled,
      }),
      attrs: (state, part) => {
        const active = state.value.includes(part.key as RoutingNodeId)
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-selected": String(active),
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-active": active ? "" : undefined,
          "data-disabled": state.disabled ? "" : undefined,
          "data-node": part.props.value,
        }
      },
      press: ({ key, api }, event) => {
        api.roving.focus(key)
        api.toggleNode(key, { event, reason: "item-press" })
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
    actions: ["setValue", "toggleNode", "clearAll"],
    items: (api) => api.allItems(),
  },
})
