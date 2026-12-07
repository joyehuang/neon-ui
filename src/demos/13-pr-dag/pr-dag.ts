import {
  announce,
  createChange,
  createController,
  createFocusRecovery,
  createRovingFocus,
  createTransfer,
  createUndoStack,
  definePrimitive,
  keepFocus,
  matchesShortcut,
  type ChangeDetails,
  type TransferDraft,
  type TransferLists,
} from "@ui-sdk/core"
import { withSource } from "@ui-sdk/core/observe"
import {
  INITIAL_PR_DAG,
  SPLIT_BUCKET_ID,
  canReparentPR,
  cloneDag,
  dagToFileLists,
  findNode,
  getChildren,
  getDepthMap,
  getRootNode,
  isValidDagState,
  markPrRebasedInDag,
  moveFileBetweenPrsInDag,
  parseFileKey,
  reparentPrInDag,
  splitFileToNewPR,
  type DagOperationInput,
  type PrDagState,
  type ReparentMode,
} from "./data"

export type PrDagChangeReason =
  | "drag"
  | "move-key"
  | "reparent"
  | "split"
  | "move-file"
  | "rebase"
  | "reset"
  | "undo"
  | "redo"
  | "imperative"

export type PrDagSelectedReason = "press" | "arrow-key" | "imperative"

export type PrDagValueChangeDetails = ChangeDetails<PrDagChangeReason> & {
  operation?: DagOperationInput
}

export type PrDagController = {
  setValue: (next: PrDagState) => boolean
  selectPR: (
    prId: string,
    reason?: PrDagSelectedReason,
    event?: Event
  ) => boolean
  reparentPR: (
    prId: string,
    targetId: string,
    mode?: ReparentMode,
    event?: Event,
    sourceOverride?: "human" | "agent"
  ) => boolean
  splitFileToPR: (
    sourcePrId: string,
    fileName: string,
    customBranch?: string,
    event?: Event,
    sourceOverride?: "human" | "agent"
  ) => boolean
  moveFileBetweenPRs: (
    sourcePrId: string,
    targetPrId: string,
    fileName: string,
    event?: Event,
    sourceOverride?: "human" | "agent"
  ) => boolean
  markRebased: (
    prId: string,
    event?: Event,
    sourceOverride?: "human" | "agent"
  ) => boolean
  resetDag: (event?: Event) => boolean
  undo: (event?: Event) => boolean
  redo: (event?: Event) => boolean
}

export function createPrDagController(): PrDagController {
  return createController<PrDagController>()
}

export type PrDagOptions = {
  value?: PrDagState
  defaultValue?: PrDagState
  onValueChange?: (value: PrDagState, details: PrDagValueChangeDetails) => void
  selected?: string | null
  defaultSelected?: string | null
  onSelectedChange?: (
    value: string | null,
    details: ChangeDetails<PrDagSelectedReason>
  ) => void
  disabled?: boolean
  controller?: PrDagController
}

export type PrDagInternalState = {
  value: PrDagState
  fileLists: TransferLists
  movingFile: TransferDraft | null
  selected: string | null
  focused: string | null
  canUndo: boolean
  canRedo: boolean
  disabled: boolean
}

export type PrDagRootState = {
  dag: PrDagState
  selected: string | null
  movingFile: TransferDraft | null
  canUndo: boolean
  canRedo: boolean
  disabled: boolean
}

type CardProps = {
  value: string
  parentId?: string
}

type FileListProps = {
  value: string
}

type FilePillProps = {
  value: string
  prId: string
  fileName: string
  draggable: boolean
}

type SplitZoneProps = {
  value: string
}

function createExclusiveBind<Key>(
  attach: (el: HTMLElement, key: Key) => () => void
) {
  const active = new Map<Key, { el: HTMLElement; unbind: () => void }>()
  return (el: HTMLElement, key: Key) => {
    const prev = active.get(key)
    if (prev) {
      active.delete(key)
      prev.unbind()
    }
    const unbind = attach(el, key)
    active.set(key, { el, unbind })
    return () => {
      const current = active.get(key)
      if (current?.el === el) {
        active.delete(key)
        current.unbind()
      }
    }
  }
}

export const prDag = definePrimitive({
  name: "pr-dag",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    selected: "string",
    defaultSelected: "string",
    onSelectedChange: "callback",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["value", "selected"],
  state: (options: PrDagOptions): PrDagInternalState => {
    const initialDag = cloneDag(
      options.value ?? options.defaultValue ?? INITIAL_PR_DAG
    )
    const rootId = getRootNode(initialDag)?.id ?? null
    return {
      value: initialDag,
      fileLists: dagToFileLists(initialDag),
      movingFile: null,
      selected: options.selected ?? options.defaultSelected ?? rootId,
      focused: null,
      canUndo: false,
      canRedo: false,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => ({
    ...(options.value !== undefined
      ? {
          value: options.value,
          fileLists: dagToFileLists(options.value),
        }
      : {}),
    ...(options.selected !== undefined ? { selected: options.selected } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    let pendingValue: PrDagState | null = null
    let pendingHistoryRestore = false

    const undoStack = createUndoStack<PrDagState>(
      cloneDag(store.get().value),
      { limit: 80 }
    )

    context.onOptions(() => {
      pendingValue = null
    })

    const currentDag = () => pendingValue ?? store.get().value

    const syncUndoFlags = () => {
      store.set({
        canUndo: undoStack.canUndo(),
        canRedo: undoStack.canRedo(),
      })
    }

    const commitDag = (
      next: PrDagState,
      details: {
        reason: PrDagChangeReason
        event?: Event
        operation?: DagOperationInput
        recordHistory?: boolean
      }
    ) => {
      const prevPending = pendingValue
      pendingValue = next
      const ok = change("value", next, {
        reason: details.reason,
        event: details.event,
        operation: details.operation,
      } as never)
      if (!ok) {
        pendingValue = prevPending
        return false
      }
      store.set({ fileLists: dagToFileLists(next) })
      if (details.recordHistory !== false && !pendingHistoryRestore) {
        undoStack.record(cloneDag(next))
      }
      syncUndoFlags()
      return true
    }

    const labelOfPR = (prId: string) => {
      if (prId === SPLIT_BUCKET_ID) return "Split into New Child PR"
      const node = findNode(currentDag(), prId)
      return node ? `#${node.number} ${node.branch}` : prId
    }

    const labelOfFileKey = (key: string) => {
      const parsed = parseFileKey(key)
      return parsed ? parsed.fileName : key
    }

    const transfer = createTransfer<PrDagInternalState>(context, {
      key: "fileLists",
      draft: "movingFile",
      order: () => [...currentDag().nodes.map((node) => node.id), SPLIT_BUCKET_ID],
      disabled: (key) => {
        if (store.get().disabled) return true
        const parsed = parseFileKey(key)
        if (!parsed) return true
        const owner = findNode(currentDag(), parsed.prId)
        return !owner || owner.files.length < 2
      },
      accepts: (key, listId) => {
        const parsed = parseFileKey(key)
        if (!parsed) return false
        if (listId === SPLIT_BUCKET_ID) return true
        return findNode(currentDag(), listId) !== undefined
      },
      label: labelOfFileKey,
      listLabel: labelOfPR,
      createAutoScroll: false,
      set: (_nextLists, details) => {
        const parsed = parseFileKey(details.key)
        if (!parsed) return false
        if (details.to === SPLIT_BUCKET_ID) {
          const result = splitFileToNewPR(
            currentDag(),
            parsed.prId,
            parsed.fileName,
            "human"
          )
          if (!result.ok) {
            announce(result.reason, { priority: "assertive" })
            return false
          }
          const ok = commitDag(result.next, {
            reason: details.reason === "move-key" ? "move-key" : "split",
            event: details.event,
            operation: {
              source: "human",
              kind: "split",
              sourcePrId: parsed.prId,
              fileName: parsed.fileName,
              newBranch: result.created.branch,
              summary: `Split ${parsed.fileName} into #${result.created.number} ${result.created.branch}`,
            },
          })
          if (ok) {
            change("selected", result.created.id, {
              reason: "imperative",
            })
            keepFocus(() => context.element("card", result.created.id))
            announce(
              `Split ${parsed.fileName} into new child PR #${result.created.number} ${result.created.branch}`,
              { priority: "polite" }
            )
          }
          return ok
        }

        if (details.to === parsed.prId) return false
        const moved = moveFileBetweenPrsInDag(
          currentDag(),
          parsed.prId,
          details.to,
          parsed.fileName
        )
        if (!moved.ok) {
          announce(moved.reason, { priority: "assertive" })
          return false
        }
        const ok = commitDag(moved.next, {
          reason: details.reason === "move-key" ? "move-key" : "move-file",
          event: details.event,
          operation: {
            source: "human",
            kind: "move-file",
            sourcePrId: parsed.prId,
            targetPrId: details.to,
            fileName: parsed.fileName,
            summary: `Moved ${parsed.fileName} to ${labelOfPR(details.to)}`,
          },
        })
        if (ok) {
          const nextKey = `${details.to}::${parsed.fileName}`
          keepFocus(() => context.element("file", nextKey))
        }
        return ok
      },
    })

    const roving = createRovingFocus<PrDagInternalState, CardProps>(context, {
      slot: "card",
      key: "focused",
      disabled: () => store.get().disabled,
      claims: (state, item) => {
        const root = getRootNode(state.value)
        return root ? item.key === root.id : true
      },
      move: (event, { from, items, rtl }) => {
        const dag = currentDag()
        const current = findNode(dag, from.key)
        if (!current) return undefined

        const toParentKey = rtl ? "ArrowRight" : "ArrowLeft"
        const toChildKey = rtl ? "ArrowLeft" : "ArrowRight"

        if (event.key === toParentKey) {
          return current.parentId ?? from.key
        }

        if (event.key === toChildKey) {
          const children = getChildren(dag, current.id)
          return children[0]?.id ?? from.key
        }

        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          const delta = event.key === "ArrowDown" ? 1 : -1
          const siblings =
            current.parentId !== null
              ? getChildren(dag, current.parentId)
              : [current]

          if (siblings.length > 1) {
            const idx = siblings.findIndex((node) => node.id === current.id)
            const nextIdx = Math.max(0, Math.min(siblings.length - 1, idx + delta))
            return siblings[nextIdx]?.id ?? from.key
          }

          const depths = getDepthMap(dag)
          const myDepth = depths.get(current.id) ?? 0
          const sameDepth = dag.nodes.filter(
            (node) => (depths.get(node.id) ?? 0) === myDepth
          )
          if (sameDepth.length > 1) {
            const idx = sameDepth.findIndex((node) => node.id === current.id)
            const nextIdx = Math.max(0, Math.min(sameDepth.length - 1, idx + delta))
            return sameDepth[nextIdx]?.id ?? from.key
          }

          const flatIdx = items.findIndex((item) => item.key === from.key)
          const nextFlat = Math.max(
            0,
            Math.min(items.length - 1, flatIdx + delta)
          )
          return items[nextFlat]?.key ?? from.key
        }

        if (event.key === "Home") {
          return getRootNode(dag)?.id ?? items[0]?.key
        }

        if (event.key === "End") {
          return items[items.length - 1]?.key
        }

        return undefined
      },
    })

    const cardRecovery = createFocusRecovery<CardProps>({
      fallback: (lost) => {
        const dag = currentDag()
        if (lost.props.parentId) {
          const parentEl = context.element("card", lost.props.parentId)
          if (parentEl && parentEl.isConnected) return parentEl
        }
        const root = getRootNode(dag)
        if (root) {
          const rootEl = context.element("card", root.id)
          if (rootEl && rootEl.isConnected) return rootEl
        }
        return roving.items()[0]?.el
      },
    })

    const fileRecovery = createFocusRecovery<FilePillProps>({
      fallback: (lost) => {
        const ownerCard = context.element("card", lost.props.prId)
        if (ownerCard && ownerCard.isConnected) return ownerCard
        return roving.items()[0]?.el
      },
    })

    const selectPR = (
      prId: string,
      reason: PrDagSelectedReason = "imperative",
      event?: Event
    ) => {
      if (store.get().disabled) return false
      if (!findNode(currentDag(), prId)) {
        throw new Error(`Unknown PR "${prId}".`)
      }
      return change("selected", prId, { reason, event })
    }

    const setValue = (next: PrDagState) => {
      if (store.get().disabled) return false
      if (!isValidDagState(next)) {
        throw new Error("PR DAG value must contain a non-empty nodes array and nextNumber.")
      }
      const cloned = cloneDag(next)
      const ok = commitDag(cloned, { reason: "imperative" })
      if (ok) {
        const selected = store.get().selected
        if (selected && !findNode(cloned, selected)) {
          const root = getRootNode(cloned)
          change("selected", root?.id ?? null, { reason: "imperative" })
        }
      }
      return ok
    }

    const reparentPR = (
      prId: string,
      targetId: string,
      mode: ReparentMode = "fork",
      event?: Event,
      sourceOverride?: "human" | "agent"
    ) => {
      if (store.get().disabled) return false
      const normalizedMode: ReparentMode = mode === "chain" ? "chain" : "fork"
      const dag = currentDag()
      const check = canReparentPR(dag, prId, targetId, normalizedMode)
      if (!check.ok) {
        announce(check.reason, { priority: "assertive" })
        throw new Error(check.reason)
      }
      const result = reparentPrInDag(dag, prId, targetId, normalizedMode)
      if (!result.ok) {
        throw new Error(result.reason)
      }
      const pr = findNode(dag, prId)!
      const target = findNode(dag, targetId)!
      const verb = normalizedMode === "chain" ? "Chained" : "Forked"
      const prep = normalizedMode === "chain" ? "after" : "parallel under"
      const ok = commitDag(result.next, {
        reason: event ? "drag" : "reparent",
        event,
        operation: {
          source: sourceOverride ?? (event ? "human" : "agent"),
          kind: "reparent",
          prId,
          targetId,
          mode: normalizedMode,
          summary: `${verb} #${pr.number} ${pr.branch} ${prep} #${target.number} ${target.branch}`,
        },
      })
      if (ok) {
        change("selected", prId, { reason: "imperative" })
        announce(
          `${verb} #${pr.number} ${pr.branch} ${prep} #${target.number} ${target.branch}`,
          { priority: "polite" }
        )
      }
      return ok
    }

    const splitFileToPR = (
      sourcePrId: string,
      fileName: string,
      customBranch?: string,
      event?: Event,
      sourceOverride?: "human" | "agent"
    ) => {
      if (store.get().disabled) return false
      const dag = currentDag()
      const opSource = sourceOverride ?? (event ? "human" : "agent")
      const result = splitFileToNewPR(
        dag,
        sourcePrId,
        fileName,
        opSource,
        customBranch
      )
      if (!result.ok) {
        announce(result.reason, { priority: "assertive" })
        throw new Error(result.reason)
      }
      const source = findNode(dag, sourcePrId)!
      const ok = commitDag(result.next, {
        reason: event ? "drag" : "split",
        event,
        operation: {
          source: opSource,
          kind: "split",
          sourcePrId,
          fileName,
          newBranch: result.created.branch,
          summary: `Split ${fileName} from #${source.number} into #${result.created.number} ${result.created.branch}`,
        },
      })
      if (ok) {
        change("selected", result.created.id, { reason: "imperative" })
        announce(
          `Split ${fileName} into #${result.created.number} ${result.created.branch}`,
          { priority: "polite" }
        )
      }
      return ok
    }

    const moveFileBetweenPRs = (
      sourcePrId: string,
      targetPrId: string,
      fileName: string,
      event?: Event,
      sourceOverride?: "human" | "agent"
    ) => {
      if (store.get().disabled) return false
      const dag = currentDag()
      const result = moveFileBetweenPrsInDag(
        dag,
        sourcePrId,
        targetPrId,
        fileName
      )
      if (!result.ok) {
        announce(result.reason, { priority: "assertive" })
        throw new Error(result.reason)
      }
      const source = findNode(dag, sourcePrId)!
      const target = findNode(dag, targetPrId)!
      const ok = commitDag(result.next, {
        reason: event ? "drag" : "move-file",
        event,
        operation: {
          source: sourceOverride ?? (event ? "human" : "agent"),
          kind: "move-file",
          sourcePrId,
          targetPrId,
          fileName,
          summary: `Moved ${fileName} from #${source.number} to #${target.number} ${target.branch}`,
        },
      })
      if (ok) {
        change("selected", targetPrId, { reason: "imperative" })
        announce(
          `Moved ${fileName} from #${source.number} to #${target.number} ${target.branch}`,
          { priority: "polite" }
        )
      }
      return ok
    }

    const markRebased = (
      prId: string,
      event?: Event,
      sourceOverride?: "human" | "agent"
    ) => {
      if (store.get().disabled) return false
      const dag = currentDag()
      const result = markPrRebasedInDag(dag, prId)
      if (!result.ok) throw new Error(result.reason)
      const pr = findNode(dag, prId)!
      const ok = commitDag(result.next, {
        reason: "rebase",
        event,
        operation: {
          source: sourceOverride ?? (event ? "human" : "agent"),
          kind: "rebase",
          prId,
          summary: `Rebased #${pr.number} ${pr.branch} onto clean base`,
        },
      })
      if (ok) {
        announce(`Rebased #${pr.number} ${pr.branch}`, { priority: "polite" })
      }
      return ok
    }

    const resetDag = (event?: Event) => {
      if (store.get().disabled) return false
      const fresh = cloneDag(INITIAL_PR_DAG)
      undoStack.reset(cloneDag(fresh))
      const ok = commitDag(fresh, {
        reason: "reset",
        event,
        recordHistory: false,
      })
      if (ok) {
        const root = getRootNode(fresh)
        change("selected", root?.id ?? null, { reason: "imperative" })
        announce("PR DAG reset to initial branching stack", {
          priority: "polite",
        })
      }
      return ok
    }

    const undo = (event?: Event) => {
      if (store.get().disabled) return false
      const prev = undoStack.undo()
      if (!prev) return false
      pendingHistoryRestore = true
      try {
        const ok = commitDag(cloneDag(prev), {
          reason: "undo",
          event,
          recordHistory: false,
        })
        if (ok) announce("Undid PR stack change", { priority: "polite" })
        return ok
      } finally {
        pendingHistoryRestore = false
        syncUndoFlags()
      }
    }

    const redo = (event?: Event) => {
      if (store.get().disabled) return false
      const next = undoStack.redo()
      if (!next) return false
      pendingHistoryRestore = true
      try {
        const ok = commitDag(cloneDag(next), {
          reason: "redo",
          event,
          recordHistory: false,
        })
        if (ok) announce("Redid PR stack change", { priority: "polite" })
        return ok
      } finally {
        pendingHistoryRestore = false
        syncUndoFlags()
      }
    }

    const allItems = () =>
      currentDag().nodes.map((node) => ({
        value: node.id,
        label: `#${node.number} ${node.branch} (${node.files.map((f) => f.name).join(", ")})`,
      }))

    const bindTransferList = createExclusiveBind<string>((el, key) =>
      transfer.bindList(el, key)
    )
    const bindTransferItem = createExclusiveBind<string>((el, key) =>
      transfer.bindItem(el, key)
    )

    const cardKeydown = (event: KeyboardEvent, el: HTMLElement, key: string) => {
      if (event.target !== el) return
      if (matchesShortcut(event, "mod+z")) {
        event.preventDefault()
        withSource("keyboard", () => undo(event))
        return
      }
      if (
        matchesShortcut(event, "mod+shift+z") ||
        matchesShortcut(event, "mod+y")
      ) {
        event.preventDefault()
        withSource("keyboard", () => redo(event))
        return
      }
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault()
        withSource("keyboard", () => selectPR(key, "press", event))
        return
      }
      const moved = roving.keydown(event, el)
      if (moved && moved.key !== moved.from) {
        withSource("keyboard", () => selectPR(moved.key, "arrow-key", event))
      }
    }

    const filePillKeydown = (event: KeyboardEvent, key: string) => {
      if (
        event.key === " " ||
        event.key === "Enter" ||
        transfer.moving(store.get(), key)
      ) {
        withSource("keyboard", () => transfer.keydown(event, key))
        event.stopPropagation()
      }
    }

    return {
      roving,
      transfer,
      cardRecovery,
      fileRecovery,
      bindTransferList,
      bindTransferItem,
      setValue,
      selectPR,
      reparentPR,
      splitFileToPR,
      moveFileBetweenPRs,
      markRebased,
      resetDag,
      undo,
      redo,
      allItems,
      cardKeydown,
      filePillKeydown,
    }
  },
  slots: (slot) => ({
    root: slot<{}, PrDagRootState>({
      role: "group",
      state: (state) => ({
        dag: state.value,
        selected: state.selected,
        movingFile: state.movingFile,
        canUndo: state.canUndo,
        canRedo: state.canRedo,
        disabled: state.disabled,
      }),
      attrs: (state) => ({
        "data-moving-file": state.movingFile ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
    }),
    card: slot<CardProps>({
      role: "region",
      props: {
        value: "string",
        parentId: "string",
      },
      attrs: (state, part) => {
        const node = findNode(state.value, part.key)
        const isRoot = node?.parentId === null
        const isSelected = state.selected === part.key
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "data-pr-id": part.key,
          "data-root": isRoot ? "" : undefined,
          "data-selected": isSelected ? "" : undefined,
          "data-status": node?.status,
        }
      },
      on: {
        keydown: (event, { el, key, api }) => {
          if (el) api.cardKeydown(event, el, key)
        },
        focus: (_event, { key, api }) => {
          api.roving.remember(key)
        },
      },
      bind: (el, part) => {
        const cleanups = [
          part.api.roving.bind(el, part),
          part.api.cardRecovery.bind(el, part),
        ]
        return () => {
          for (const cleanup of cleanups) cleanup()
        }
      },
    }),
    files: slot<FileListProps>({
      role: "list",
      props: {
        value: "string",
      },
      attrs: (state, { key }) => {
        const over =
          state.movingFile !== null &&
          (state.movingFile.lists[key]?.includes(state.movingFile.key) ?? false)
        return {
          "data-pr-files": key,
          "data-transfer-over": over ? "" : undefined,
        }
      },
      bind: (el, { api, key }) => api.bindTransferList(el, key),
    }),
    file: slot<FilePillProps>({
      role: "listitem",
      props: {
        value: "string",
        prId: "string",
        fileName: "string",
        draggable: "boolean",
      },
      attrs: (state, { api, key, props }) => {
        const moving = api.transfer.moving(state, key)
        return {
          tabindex: props.draggable ? "0" : "-1",
          "data-file-name": props.fileName,
          "data-pr-id": props.prId,
          "data-draggable": props.draggable ? "true" : "false",
          "data-locked": props.draggable ? undefined : "",
          "data-moving": moving ? "" : undefined,
        }
      },
      on: {
        keydown: (event, { key, api }) => {
          api.filePillKeydown(event, key)
        },
      },
      bind: (el, part) => {
        const cleanups = [
          part.api.bindTransferItem(el, part.key),
          part.api.fileRecovery.bind(el, part),
        ]
        return () => {
          for (const cleanup of cleanups) cleanup()
        }
      },
    }),
    split: slot<SplitZoneProps>({
      role: "region",
      props: {
        value: "string",
      },
      attrs: (state, { key }) => {
        const over =
          state.movingFile !== null &&
          (state.movingFile.lists[key]?.includes(state.movingFile.key) ?? false)
        return {
          "data-split-zone": "",
          "data-transfer-over": over ? "" : undefined,
        }
      },
      bind: (el, { api, key }) => api.bindTransferList(el, key),
    }),
  }),
  agent: {
    actions: [
      "setValue",
      "reparentPR",
      "splitFileToPR",
      "moveFileBetweenPRs",
      "markRebased",
      "resetDag",
      "selectPR",
      "undo",
      "redo",
    ],
    items: (api) => api.allItems(),
  },
})
