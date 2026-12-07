import {
  createChange,
  createController,
  createFocusRecovery,
  createRovingFocus,
  createTreeCollection,
  createTreeReorder,
  createTypeahead,
  css,
  definePrimitive,
  isRTL,
  isTypeaheadKey,
  labelOf,
  selects,
  subtreeEnd,
  type ChangeDetails,
  type TreeCollection,
  type TreeCollectionNode,
  type TreeReorderDraft,
  type TreeReorderReason,
  type TreeReorderRow,
} from "@ui-sdk/core"

// "reset" is a domain-specific reason beyond TreeReorderReason.
export type PipelineTreeRowsReason = TreeReorderReason | "reset"
export type PipelineTreeExpandedReason =
  | "trigger-press"
  | "list-navigation"
  | "imperative"
export type PipelineTreeValueReason =
  | "item-press"
  | "list-navigation"
  | "imperative"

export type PipelineTreeController = {
  expand: (keyOrLabel: string) => boolean
  collapse: (keyOrLabel: string) => boolean
  toggleExpand: (keyOrLabel: string) => boolean
  expandAll: () => boolean
  collapseAll: () => boolean
  select: (keyOrLabel: string | null) => boolean
  moveRow: (
    keyOrLabel: string,
    beforeOrLabel: string | null,
    depth?: number
  ) => boolean
  indent: (keyOrLabel: string) => boolean
  outdent: (keyOrLabel: string) => boolean
  moveUp: (keyOrLabel: string) => boolean
  moveDown: (keyOrLabel: string) => boolean
  resetRows: () => boolean
}

export function createPipelineTreeController() {
  return createController<PipelineTreeController>()
}

export type PipelineTreeOptions = {
  rows?: TreeReorderRow[]
  defaultRows?: TreeReorderRow[]
  onRowsChange?: (
    rows: TreeReorderRow[],
    details: ChangeDetails<PipelineTreeRowsReason>
  ) => void
  expanded?: string[]
  defaultExpanded?: string[]
  onExpandedChange?: (
    expanded: string[],
    details: ChangeDetails<PipelineTreeExpandedReason>
  ) => void
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (
    value: string | null,
    details: ChangeDetails<PipelineTreeValueReason>
  ) => void
  labels?: Record<string, string>
  groups?: string[]
  locked?: string[]
  maxDepth?: number
  indentPx?: number
  controller?: PipelineTreeController
}

export type VisiblePipelineRow = {
  key: string
  depth: number
  level: number
  parent: string | null
  branch: boolean
  expanded: boolean
  position: { index: number; size: number }
}

type PipelineTreeState = {
  rows: TreeReorderRow[]
  initialRows: TreeReorderRow[]
  moving: TreeReorderDraft | null
  expanded: string[]
  value: string | null
  focused: string | null
  labels: Record<string, string>
  groups: string[]
  locked: string[]
  maxDepth: number
  indentPx: number
}

type RowProps = {
  value: string
}

type ToggleProps = {
  value: string
}

function buildCollection(
  rows: readonly TreeReorderRow[],
  groups: readonly string[]
): TreeCollection {
  const groupSet = new Set(groups)
  const stack: { key: string; depth: number }[] = []
  const nodes: TreeCollectionNode[] = []

  for (const row of rows) {
    while (stack.length > 0 && stack[stack.length - 1].depth >= row.depth) {
      stack.pop()
    }
    const parent = stack.length > 0 ? stack[stack.length - 1].key : null
    nodes.push({
      key: row.key,
      parent,
      branch: groupSet.has(row.key) ? true : undefined,
    })
    stack.push({ key: row.key, depth: row.depth })
  }

  return createTreeCollection(nodes)
}

export const pipelineTree = definePrimitive({
  name: "pipeline-tree",
  options: {
    rows: "value",
    defaultRows: "value",
    onRowsChange: "callback",
    expanded: "list",
    defaultExpanded: "list",
    onExpandedChange: "callback",
    value: "string",
    defaultValue: "string",
    onValueChange: "callback",
    labels: "value",
    groups: "list",
    locked: "list",
    maxDepth: "number",
    indentPx: "number",
    controller: "value",
  },
  controlled: ["rows", "expanded", "value"],
  state: (options: PipelineTreeOptions): PipelineTreeState => {
    const startRows = options.rows ?? options.defaultRows ?? []
    return {
      rows: startRows,
      initialRows: startRows.map((row) => ({ ...row })),
      moving: null,
      expanded: options.expanded ?? options.defaultExpanded ?? [],
      value: options.value ?? options.defaultValue ?? startRows[0]?.key ?? null,
      focused: null,
      labels: options.labels ?? {},
      groups: options.groups ?? [],
      locked: options.locked ?? [],
      maxDepth: options.maxDepth ?? 2,
      indentPx: options.indentPx ?? 24,
    }
  },
  sync: (options) => ({
    ...(options.rows !== undefined ? { rows: options.rows } : {}),
    ...(options.expanded !== undefined ? { expanded: options.expanded } : {}),
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.labels !== undefined ? { labels: options.labels } : {}),
    ...(options.groups !== undefined ? { groups: options.groups } : {}),
    ...(options.locked !== undefined ? { locked: options.locked } : {}),
    ...(options.maxDepth !== undefined ? { maxDepth: options.maxDepth } : {}),
    ...(options.indentPx !== undefined ? { indentPx: options.indentPx } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store
    const typeahead = createTypeahead()

    let cachedRowsRef: readonly TreeReorderRow[] | null = null
    let cachedGroupsRef: readonly string[] | null = null
    let cachedCollection: TreeCollection | null = null

    const collectionFor = (state: PipelineTreeState): TreeCollection => {
      const currentRows = tree.rows(state)
      if (
        cachedCollection &&
        cachedRowsRef === currentRows &&
        cachedGroupsRef === state.groups
      ) {
        return cachedCollection
      }
      cachedRowsRef = currentRows
      cachedGroupsRef = state.groups
      cachedCollection = buildCollection(currentRows, state.groups)
      return cachedCollection
    }

    const resolveKey = (keyOrLabel: string): string | undefined => {
      const state = store.get()
      const currentRows = tree.rows(state)
      if (currentRows.some((row) => row.key === keyOrLabel)) {
        return keyOrLabel
      }
      const lower = keyOrLabel.trim().toLowerCase()
      const match = currentRows.find((row) => {
        const text = (state.labels[row.key] ?? row.key).toLowerCase()
        return text === lower || text.includes(lower)
      })
      return match?.key
    }

    const ensureExpanded = (branchKey: string) => {
      const { expanded } = store.get()
      if (!expanded.includes(branchKey)) {
        change("expanded", [...expanded, branchKey], { reason: "imperative" })
      }
    }

    const tree = createTreeReorder<PipelineTreeState>(context, {
      key: "rows",
      draft: "moving",
      set: (nextRows, details) => {
        const applied = change("rows", nextRows, details)
        if (applied && details.parent !== null) {
          ensureExpanded(details.parent)
        }
        return applied
      },
      indent: () => store.get().indentPx,
      maxDepth: () => store.get().maxDepth,
      disabled: (key) => store.get().locked.includes(key),
      label: (key) => store.get().labels[key],
      preview: true,
    })

    const visibleKeys = (state = store.get()): readonly string[] => {
      const col = collectionFor(state)
      return col.visible(state.expanded)
    }

    const visibleRows = (state = store.get()): VisiblePipelineRow[] => {
      const currentRows = tree.rows(state)
      const col = collectionFor(state)
      const shown = new Set(col.visible(state.expanded))
      const expandedSet = new Set(state.expanded)
      const out: VisiblePipelineRow[] = []

      for (const row of currentRows) {
        if (!shown.has(row.key)) continue
        const branch = col.isBranch(row.key)
        out.push({
          key: row.key,
          depth: row.depth,
          level: col.level(row.key),
          parent: col.parent(row.key),
          branch,
          expanded: branch && expandedSet.has(row.key),
          position: col.position(row.key),
        })
      }

      return out
    }

    const rowMeta = (state: PipelineTreeState, key: string) => {
      const currentRows = tree.rows(state)
      const col = collectionFor(state)
      const row = currentRows.find((entry) => entry.key === key)
      const branch = col.isBranch(key)
      return {
        depth: row?.depth ?? Math.max(0, col.level(key) - 1),
        level: col.level(key),
        parent: col.parent(key),
        branch,
        expanded: branch && state.expanded.includes(key),
        position: col.position(key),
      }
    }

    const expand = (
      keyOrLabel: string,
      options?: { reason?: PipelineTreeExpandedReason; event?: Event }
    ) => {
      const key = resolveKey(keyOrLabel)
      if (!key) throw new Error(`Unknown pipeline node "${keyOrLabel}".`)
      const state = store.get()
      const col = collectionFor(state)
      if (!col.isBranch(key) || state.expanded.includes(key)) return false
      return change("expanded", [...state.expanded, key], {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const collapse = (
      keyOrLabel: string,
      options?: { reason?: PipelineTreeExpandedReason; event?: Event }
    ) => {
      const key = resolveKey(keyOrLabel)
      if (!key) throw new Error(`Unknown pipeline node "${keyOrLabel}".`)
      const state = store.get()
      if (!state.expanded.includes(key)) return false
      const col = collectionFor(state)
      const descendants = new Set(col.descendants(key))
      const next = state.expanded.filter((item) => item !== key)
      const applied = change("expanded", next, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (applied && state.focused && descendants.has(state.focused)) {
        roving.focus(key)
      }
      return applied
    }

    const toggleExpand = (
      keyOrLabel: string,
      options?: { reason?: PipelineTreeExpandedReason; event?: Event }
    ) => {
      const key = resolveKey(keyOrLabel)
      if (!key) throw new Error(`Unknown pipeline node "${keyOrLabel}".`)
      return store.get().expanded.includes(key)
        ? collapse(key, options)
        : expand(key, options)
    }

    const expandAll = (options?: {
      reason?: PipelineTreeExpandedReason
      event?: Event
    }) => {
      const state = store.get()
      const col = collectionFor(state)
      const branches = tree
        .rows(state)
        .map((row) => row.key)
        .filter((key) => col.isBranch(key))
      return change("expanded", branches, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const collapseAll = (options?: {
      reason?: PipelineTreeExpandedReason
      event?: Event
    }) => {
      const state = store.get()
      const applied = change("expanded", [], {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (applied && state.focused) {
        const col = collectionFor(store.get())
        const ancestors = col.ancestors(state.focused)
        if (ancestors.length > 0) {
          roving.focus(ancestors[0])
        }
      }
      return applied
    }

    const select = (
      keyOrLabel: string | null,
      options?: { reason?: PipelineTreeValueReason; event?: Event }
    ) => {
      if (keyOrLabel === null) {
        return change("value", null, {
          reason: options?.reason ?? "imperative",
          event: options?.event,
        })
      }
      const key = resolveKey(keyOrLabel)
      if (!key) throw new Error(`Unknown pipeline node "${keyOrLabel}".`)
      return change("value", key, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const moveRow = (
      keyOrLabel: string,
      beforeOrLabel: string | null,
      depth?: number
    ) => {
      const key = resolveKey(keyOrLabel)
      if (!key) throw new Error(`Unknown pipeline node "${keyOrLabel}".`)
      if (store.get().locked.includes(key)) {
        throw new Error(`Pipeline node "${key}" is locked and cannot be moved.`)
      }
      let before: string | null = null
      if (beforeOrLabel !== null) {
        const resolved = resolveKey(beforeOrLabel)
        if (!resolved) {
          throw new Error(`Unknown target node "${beforeOrLabel}".`)
        }
        before = resolved
      }
      const currentRows = tree.rows(store.get())
      const fallbackDepth =
        depth ??
        (before !== null
          ? (currentRows.find((row) => row.key === before)?.depth ?? 0)
          : 0)
      return tree.move(key, before, fallbackDepth)
    }

    const indent = (keyOrLabel: string) => {
      const key = resolveKey(keyOrLabel)
      if (!key) throw new Error(`Unknown pipeline node "${keyOrLabel}".`)
      const state = store.get()
      if (state.locked.includes(key)) return false
      const currentRows = tree.rows(state)
      const idx = currentRows.findIndex((row) => row.key === key)
      if (idx <= 0) return false
      const end = subtreeEnd(currentRows, idx)
      const before = currentRows[end]?.key ?? null
      return tree.move(key, before, currentRows[idx].depth + 1)
    }

    const outdent = (keyOrLabel: string) => {
      const key = resolveKey(keyOrLabel)
      if (!key) throw new Error(`Unknown pipeline node "${keyOrLabel}".`)
      const state = store.get()
      if (state.locked.includes(key)) return false
      const currentRows = tree.rows(state)
      const idx = currentRows.findIndex((row) => row.key === key)
      if (idx === -1 || currentRows[idx].depth === 0) return false
      const col = collectionFor(state)
      const parentKey = col.parent(key)
      const targetDepth = currentRows[idx].depth - 1
      if (parentKey === null) {
        const end = subtreeEnd(currentRows, idx)
        return tree.move(key, currentRows[end]?.key ?? null, targetDepth)
      }
      const parentIdx = currentRows.findIndex((row) => row.key === parentKey)
      const parentEnd =
        parentIdx === -1
          ? subtreeEnd(currentRows, idx)
          : subtreeEnd(currentRows, parentIdx)
      const before = currentRows[parentEnd]?.key ?? null
      return tree.move(key, before, targetDepth)
    }

    const moveUp = (keyOrLabel: string) => {
      const key = resolveKey(keyOrLabel)
      if (!key) throw new Error(`Unknown pipeline node "${keyOrLabel}".`)
      const state = store.get()
      if (state.locked.includes(key)) return false
      const visible = visibleKeys(state)
      const visIdx = visible.indexOf(key)
      if (visIdx <= 0) return false
      const prevKey = visible[visIdx - 1]
      const currentRows = tree.rows(state)
      const prevRow = currentRows.find((row) => row.key === prevKey)
      if (!prevRow) return false
      return tree.move(key, prevKey, prevRow.depth)
    }

    const moveDown = (keyOrLabel: string) => {
      const key = resolveKey(keyOrLabel)
      if (!key) throw new Error(`Unknown pipeline node "${keyOrLabel}".`)
      const state = store.get()
      if (state.locked.includes(key)) return false
      const currentRows = tree.rows(state)
      const idx = currentRows.findIndex((row) => row.key === key)
      if (idx === -1) return false
      const end = subtreeEnd(currentRows, idx)
      if (end >= currentRows.length) return false
      const nextRow = currentRows[end]
      const col = collectionFor(state)
      const nextIsOpenBranch =
        col.isBranch(nextRow.key) &&
        state.expanded.includes(nextRow.key) &&
        col.children(nextRow.key).length > 0
      if (nextIsOpenBranch) {
        const firstChild = currentRows[end + 1]
        if (firstChild) {
          return tree.move(key, firstChild.key, firstChild.depth)
        }
      }
      const afterNext = subtreeEnd(currentRows, end)
      return tree.move(key, currentRows[afterNext]?.key ?? null, nextRow.depth)
    }

    const resetRows = () => {
      const state = store.get()
      return change(
        "rows",
        state.initialRows.map((row) => ({ ...row })),
        { reason: "reset" }
      )
    }

    const roving = createRovingFocus<PipelineTreeState, RowProps>(context, {
      slot: "row",
      key: "focused",
      focusable: (item) => visibleKeys().includes(item.key),
      preferred: (item) => item.key === store.get().value,
      claims: (state, item) => {
        const shown = visibleKeys(state)
        const target =
          state.value && shown.includes(state.value) ? state.value : shown[0]
        return item.key === target
      },
      move: (event, { from }) => {
        const shown = visibleKeys()
        const idx = shown.indexOf(from.key)
        if (idx === -1) return undefined
        if (event.key === "ArrowDown") {
          return shown[Math.min(shown.length - 1, idx + 1)] ?? from.key
        }
        if (event.key === "ArrowUp") {
          return shown[Math.max(0, idx - 1)] ?? from.key
        }
        if (event.key === "Home") {
          return shown[0] ?? from.key
        }
        if (event.key === "End") {
          return shown[shown.length - 1] ?? from.key
        }
        return undefined
      },
    })

    const recovery = createFocusRecovery<RowProps>({
      fallback: (lost) => {
        const state = store.get()
        const col = collectionFor(state)
        const shown = visibleKeys(state)
        const ancestor = col
          .ancestors(lost.key)
          .reverse()
          .find((key) => shown.includes(key))
        const target = ancestor ?? shown[0]
        return target ? context.element("row", target) : undefined
      },
    })

    const allItems = () => {
      const state = store.get()
      return tree.rows(state).map((row) => ({
        value: row.key,
        label: state.labels[row.key] ?? row.key,
      }))
    }

    const handleKeyDown = (
      event: KeyboardEvent,
      el: HTMLElement,
      key: string
    ) => {
      if (tree.keydown(event, key)) {
        return
      }

      const state = store.get()
      const col = collectionFor(state)
      const rtl = isRTL(el)
      const openKey = rtl ? "ArrowLeft" : "ArrowRight"
      const closeKey = rtl ? "ArrowRight" : "ArrowLeft"

      if (event.key === openKey) {
        event.preventDefault()
        if (col.isBranch(key)) {
          if (!state.expanded.includes(key)) {
            expand(key, { reason: "list-navigation", event })
          } else {
            const firstChild = col.children(key)[0]
            if (firstChild) roving.focus(firstChild)
          }
        }
        return
      }

      if (event.key === closeKey) {
        event.preventDefault()
        if (col.isBranch(key) && state.expanded.includes(key)) {
          collapse(key, { reason: "list-navigation", event })
        } else {
          const parentKey = col.parent(key)
          if (parentKey) roving.focus(parentKey)
        }
        return
      }

      if (event.key === "*") {
        event.preventDefault()
        const parentKey = col.parent(key)
        const siblings = col
          .children(parentKey)
          .filter((child) => col.isBranch(child))
        const merged = Array.from(new Set([...state.expanded, ...siblings]))
        change("expanded", merged, { reason: "list-navigation", event })
        return
      }

      if (isTypeaheadKey(event) && (event.key !== " " || typeahead.active())) {
        const items = roving.items()
        const index = typeahead(
          event.key,
          items.map((item) => labelOf(item.el)),
          items.findIndex((item) => item.el === el)
        )
        if (index !== -1) {
          event.preventDefault()
          roving.focus(items[index].key)
        }
        return
      }

      roving.keydown(event, el)
    }

    return {
      tree,
      roving,
      recovery,
      visibleRows,
      rowMeta,
      allItems,
      expand,
      collapse,
      toggleExpand,
      expandAll,
      collapseAll,
      select,
      moveRow,
      indent,
      outdent,
      moveUp,
      moveDown,
      resetRows,
      handleKeyDown,
    }
  },
  slots: (slot) => ({
    root: slot<
      {},
      {
        rows: VisiblePipelineRow[]
        moving: TreeReorderDraft | null
        expanded: string[]
        value: string | null
        totalCount: number
      }
    >({
      role: "tree",
      keys: {
        none: "Each treeitem row handles arrow navigation, Home, End, asterisk, typeahead, and keyboard reorder.",
      },
      state: (state, { api }) => ({
        rows: api.visibleRows(state),
        moving: state.moving,
        expanded: state.expanded,
        value: state.value,
        totalCount: api.tree.rows(state).length,
      }),
      attrs: (state) => ({
        "aria-orientation": "vertical",
        "data-moving": state.moving ? "" : undefined,
      }),
    }),
    row: slot<
      RowProps,
      {
        depth: number
        level: number
        branch: boolean
        expanded: boolean
        selected: boolean
        moving: boolean
        dragging: boolean
        locked: boolean
      }
    >({
      role: "treeitem",
      focus: "roving",
      props: { value: "string" },
      selects: selects({
        focused: ({ key }) => [key, null],
        value: ({ key }) => [key, null],
      }),
      state: (state, { api, key }) => {
        const meta = api.rowMeta(state, key)
        return {
          depth: meta.depth,
          level: meta.level,
          branch: meta.branch,
          expanded: meta.expanded,
          selected: state.value === key,
          moving: api.tree.moving(state, key),
          dragging: api.tree.dragging(state, key),
          locked: state.locked.includes(key),
        }
      },
      attrs: (state, part) => {
        const meta = part.api.rowMeta(state, part.key)
        const moving = part.api.tree.moving(state, part.key)
        const dragging = part.api.tree.dragging(state, part.key)
        const locked = state.locked.includes(part.key)
        const selected = state.value === part.key
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-level": String(meta.level),
          "aria-posinset": String(meta.position.index),
          "aria-setsize": String(meta.position.size),
          "aria-selected": String(selected),
          "aria-expanded": meta.branch ? String(meta.expanded) : undefined,
          "data-depth": String(meta.depth),
          "data-level": String(meta.level),
          "data-branch": meta.branch ? "" : undefined,
          "data-expanded": meta.branch && meta.expanded ? "" : undefined,
          "data-selected": selected ? "" : undefined,
          "data-moving": moving ? "" : undefined,
          "data-dragging": dragging ? "" : undefined,
          "data-locked": locked ? "" : undefined,
          style: css({ "--tree-depth": String(meta.depth) }),
        }
      },
      press: ({ key, api }, event) => {
        api.roving.focus(key)
        api.select(key, { reason: "item-press", event })
      },
      on: {
        keydown: (event, { el, api, key }) => {
          if (el) api.handleKeyDown(event, el, key)
        },
        pointerdown: (event, { api, key }) => {
          api.tree.pointerdown(event, key)
        },
      },
      bind: (el, part) => {
        const cleanups = [
          part.api.tree.bind(el, part.key),
          part.api.roving.bind(el, part),
          part.api.recovery.bind(el, part),
        ]
        return () => {
          for (const cleanup of cleanups) cleanup()
        }
      },
    }),
    toggle: slot<ToggleProps, { branch: boolean; expanded: boolean }>({
      props: { value: "string" },
      state: (state, { api, props }) => {
        const meta = api.rowMeta(state, props.value)
        return { branch: meta.branch, expanded: meta.expanded }
      },
      attrs: (state, { api, props }) => {
        const meta = api.rowMeta(state, props.value)
        return {
          "aria-hidden": "true",
          "data-branch": meta.branch ? "" : undefined,
          "data-expanded": meta.branch && meta.expanded ? "" : undefined,
        }
      },
      on: {
        // Stop pointerdown so clicking the chevron toggles without starting a drag.
        pointerdown: (event) => {
          event.stopPropagation()
        },
        click: (event, { api, props }) => {
          event.stopPropagation()
          api.toggleExpand(props.value, { reason: "trigger-press", event })
        },
      },
    }),
  }),
  agent: {
    actions: [
      "moveRow",
      "indent",
      "outdent",
      "moveUp",
      "moveDown",
      "expand",
      "collapse",
      "expandAll",
      "collapseAll",
      "select",
      "resetRows",
    ],
    items: (api) => api.allItems(),
  },
})
