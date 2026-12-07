import {
  announce,
  createChange,
  createFocusRecovery,
  createRovingFocus,
  createTransfer,
  definePrimitive,
  keepFocus,
  sourceOf,
  type ChangeDetails,
  type TransferDraft,
  type TransferLists,
} from "@ui-sdk/core"
import { withSource } from "@ui-sdk/core/observe"
import {
  BUCKETS,
  BUCKET_BY_ID,
  BUCKET_IDS,
  COMMIT_BUCKETS,
  HUNKS,
  HUNK_BY_ID,
  INITIAL_LISTS,
  INITIAL_SUBJECTS,
  buildSmartSortPlan,
  cloneLists,
  computeDiffTotals,
  findHunkBucket,
  moveHunkInLists,
  shortCommitSha,
  type BucketId,
  type CommitBucketId,
  type CommittedRecord,
} from "./data"

export type HunkBuilderValueReason =
  | "drag"
  | "move-key"
  | "imperative"
  | "smart-sort"
  | "commit-bucket"
  | "reset"

export type HunkBuilderPreviewReason =
  | "stage-preview"
  | "smart-sort"
  | "commit-bucket"
  | "reset"
  | "imperative"

export type HunkBuilderSubjectReason = "input" | "reset" | "imperative"
export type HunkBuilderCommitReason = "commit-bucket" | "reset" | "imperative"

export type PointerDragState = {
  readonly hunkId: string
  readonly fromBucket: BucketId
  readonly hoveredBucket: BucketId | null
  readonly insertIndex: number
}

export type HunkBuilderOptions = {
  value?: TransferLists
  defaultValue?: TransferLists
  onValueChange?: (
    value: TransferLists,
    details: ChangeDetails<HunkBuilderValueReason> & {
      key?: string
      from?: string
      to?: string
      index?: number
    }
  ) => void
  preview?: Record<string, string>
  defaultPreview?: Record<string, string>
  onPreviewChange?: (
    value: Record<string, string>,
    details: ChangeDetails<HunkBuilderPreviewReason>
  ) => void
  subjects?: Record<CommitBucketId, string>
  defaultSubjects?: Record<CommitBucketId, string>
  onSubjectsChange?: (
    value: Record<CommitBucketId, string>,
    details: ChangeDetails<HunkBuilderSubjectReason>
  ) => void
  committed?: CommittedRecord[]
  defaultCommitted?: CommittedRecord[]
  onCommittedChange?: (
    value: CommittedRecord[],
    details: ChangeDetails<HunkBuilderCommitReason>
  ) => void
  disabled?: boolean
}

export type HunkBuilderState = {
  value: TransferLists
  moving: TransferDraft | null
  pointerDrag: PointerDragState | null
  preview: Record<string, string>
  subjects: Record<CommitBucketId, string>
  committed: CommittedRecord[]
  focused: string | null
  disabled: boolean
}

export type HunkBuilderRootState = {
  lists: TransferLists
  moving: TransferDraft | null
  pointerDrag: PointerDragState | null
  preview: Record<string, string>
  subjects: Record<CommitBucketId, string>
  committed: CommittedRecord[]
  disabled: boolean
}

type TrayProps = {
  value: string
}

type BucketProps = {
  value: string
}

type HunkProps = {
  value: string
  bucket: string
  index: number
}

export type HunkBuilderTrayState = {
  dropActive: boolean
  over: boolean
  source: boolean
  empty: boolean
  count: number
}

export type HunkBuilderHunkState = {
  moving: boolean
  dragging: boolean
  previewTarget: CommitBucketId | null
}

export type HunkBuilderGhostState = {
  active: boolean
  hunkId: string | null
  hoveredBucket: BucketId | null
}

const DRAG_THRESHOLD_PX = 5

function isPlainLists(input: unknown): input is TransferLists {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false
  for (const val of Object.values(input)) {
    if (!Array.isArray(val) || !val.every((item) => typeof item === "string")) {
      return false
    }
  }
  return true
}

function isPlainPreview(input: unknown): input is Record<string, string> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false
  for (const [k, v] of Object.entries(input)) {
    if (typeof k !== "string" || typeof v !== "string") return false
  }
  return true
}

function isCommitBucketId(id: string): id is CommitBucketId {
  return COMMIT_BUCKETS.some((bucket) => bucket.id === id)
}

function isBucketId(id: string): id is BucketId {
  return BUCKET_IDS.includes(id as BucketId)
}

// Guards element registries when React mounts a relocated hunk before unmounting its old bucket node.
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

export const hunkBuilder = definePrimitive({
  name: "hunk-builder",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    preview: "value",
    defaultPreview: "value",
    onPreviewChange: "callback",
    subjects: "value",
    defaultSubjects: "value",
    onSubjectsChange: "callback",
    committed: "value",
    defaultCommitted: "value",
    onCommittedChange: "callback",
    disabled: "boolean",
  },
  controlled: ["value", "preview", "subjects", "committed"],
  state: (options: HunkBuilderOptions): HunkBuilderState => ({
    value: cloneLists(options.value ?? options.defaultValue ?? INITIAL_LISTS),
    moving: null,
    pointerDrag: null,
    preview: { ...(options.preview ?? options.defaultPreview ?? {}) },
    subjects: {
      ...INITIAL_SUBJECTS,
      ...(options.subjects ?? options.defaultSubjects ?? {}),
    },
    committed: [...(options.committed ?? options.defaultCommitted ?? [])],
    focused: null,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.preview !== undefined ? { preview: options.preview } : {}),
    ...(options.subjects !== undefined ? { subjects: options.subjects } : {}),
    ...(options.committed !== undefined
      ? { committed: options.committed }
      : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    // Tracks pending controlled updates across synchronous multi-step agent.act() batches.
    let pendingValue: TransferLists | null = null
    let pendingPreview: Record<string, string> | null = null
    let pendingSubjects: Record<CommitBucketId, string> | null = null
    let pendingCommitted: CommittedRecord[] | null = null

    context.onOptions(() => {
      pendingValue = null
      pendingPreview = null
      pendingSubjects = null
      pendingCommitted = null
    })

    const currentValue = () => pendingValue ?? store.get().value
    const currentPreview = () => pendingPreview ?? store.get().preview
    const currentSubjects = () => pendingSubjects ?? store.get().subjects
    const currentCommitted = () => pendingCommitted ?? store.get().committed

    let rootEl: HTMLElement | null = null
    let ghostEl: HTMLElement | null = null
    let activeDragCleanup: (() => void) | null = null

    const bucketLabelOf = (bucketId: string) => {
      if (isCommitBucketId(bucketId)) {
        return currentSubjects()[bucketId] || BUCKET_BY_ID[bucketId].label
      }
      return BUCKET_BY_ID[bucketId as BucketId]?.label ?? bucketId
    }

    const hunkLabelOf = (hunkId: string) => {
      const hunk = HUNK_BY_ID[hunkId]
      return hunk ? `${hunk.file} (+${hunk.additions} -${hunk.deletions})` : hunkId
    }

    const commitValue = (
      next: TransferLists,
      details: {
        reason: HunkBuilderValueReason
        event?: Event
        key?: string
        from?: string
        to?: string
        index?: number
      }
    ) => {
      const prev = pendingValue
      pendingValue = next
      const ok = change("value", next, details as never)
      if (!ok) pendingValue = prev
      return ok
    }

    const commitPreview = (
      next: Record<string, string>,
      reason: HunkBuilderPreviewReason = "imperative"
    ) => {
      const prev = pendingPreview
      pendingPreview = next
      const ok = change("preview", next, { reason } as never)
      if (!ok) pendingPreview = prev
      return ok
    }

    const commitSubjects = (
      next: Record<CommitBucketId, string>,
      reason: HunkBuilderSubjectReason = "imperative"
    ) => {
      const prev = pendingSubjects
      pendingSubjects = next
      const ok = change("subjects", next, { reason } as never)
      if (!ok) pendingSubjects = prev
      return ok
    }

    const commitCommitted = (
      next: CommittedRecord[],
      reason: HunkBuilderCommitReason = "imperative"
    ) => {
      const prev = pendingCommitted
      pendingCommitted = next
      const ok = change("committed", next, { reason } as never)
      if (!ok) pendingCommitted = prev
      return ok
    }

    const transfer = createTransfer(context, {
      key: "value",
      draft: "moving",
      order: () => [...BUCKET_IDS],
      disabled: () => store.get().disabled,
      label: hunkLabelOf,
      listLabel: bucketLabelOf,
      createAutoScroll: false,
      set: (next, details) => commitValue(next, details),
    })

    const roving = createRovingFocus<HunkBuilderState, HunkProps>(context, {
      slot: "hunk",
      key: "focused",
      orientation: () => "both",
      loop: () => false,
      disabled: () => store.get().disabled,
    })

    const recovery = createFocusRecovery<HunkProps>({
      fallback: (lost) => {
        const relocated = context.element("hunk", lost.key)
        if (relocated && relocated.isConnected) return relocated

        const lists = transfer.lists(store.get())
        const sameBucket = lists[lost.props.bucket] ?? []
        if (sameBucket.length > 0) {
          const neighborKey =
            sameBucket[lost.props.index] ?? sameBucket[sameBucket.length - 1]
          const neighborEl = neighborKey
            ? context.element("hunk", neighborKey)
            : undefined
          if (neighborEl && neighborEl.isConnected) return neighborEl
        }

        return roving.items()[0]?.el
      },
    })

    const clearGhostPosition = () => {
      if (!ghostEl) return
      ghostEl.style.removeProperty("--ghost-x")
      ghostEl.style.removeProperty("--ghost-y")
      ghostEl.style.removeProperty("--ghost-w")
    }

    const hitTestBucket = (
      clientX: number,
      clientY: number,
      hunkId: string
    ): { bucketId: BucketId | null; insertIndex: number } => {
      if (!rootEl) return { bucketId: null, insertIndex: 0 }
      const containers = rootEl.querySelectorAll<HTMLElement>("[data-bucket-id]")
      let matchedEl: HTMLElement | null = null
      let matchedId: BucketId | null = null

      for (const el of containers) {
        const rawId = el.getAttribute("data-bucket-id")
        if (!rawId || !isBucketId(rawId)) continue
        const rect = el.getBoundingClientRect()
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          matchedEl = el
          matchedId = rawId
          break
        }
      }

      if (!matchedEl || !matchedId) {
        return { bucketId: null, insertIndex: 0 }
      }

      const cards = Array.from(
        matchedEl.querySelectorAll<HTMLElement>("[data-hunk-id]")
      ).filter((el) => el.getAttribute("data-hunk-id") !== hunkId)

      let insertIndex = cards.length
      for (let i = 0; i < cards.length; i += 1) {
        const rect = cards[i].getBoundingClientRect()
        if (clientY < rect.top + rect.height / 2) {
          insertIndex = i
          break
        }
      }

      return { bucketId: matchedId, insertIndex }
    }

    const cancelPointerDrag = (shouldAnnounce = false) => {
      const activeHunk = store.get().pointerDrag?.hunkId
      if (activeDragCleanup) {
        const cleanup = activeDragCleanup
        activeDragCleanup = null
        cleanup()
      }
      if (store.get().pointerDrag !== null) {
        store.set({ pointerDrag: null })
      }
      clearGhostPosition()
      if (shouldAnnounce && activeHunk) {
        announce(`Canceled dragging ${hunkLabelOf(activeHunk)}`, {
          priority: "polite",
        })
      }
    }

    context.onDestroy(() => {
      cancelPointerDrag(false)
    })

    const moveHunk = (hunkId: string, toBucket: string, index?: number) => {
      if (store.get().disabled) return false
      if (!isBucketId(toBucket)) {
        throw new Error(
          `No bucket "${toBucket}". Buckets: ${BUCKET_IDS.join(", ")}.`
        )
      }
      if (!HUNK_BY_ID[hunkId]) {
        throw new Error(`Unknown hunk "${hunkId}".`)
      }
      const lists = currentValue()
      const from = findHunkBucket(lists, hunkId)
      if (!from) {
        throw new Error(`Hunk "${hunkId}" is already committed.`)
      }
      const next = moveHunkInLists(lists, hunkId, toBucket, index)
      const targetIndex = next[toBucket]?.indexOf(hunkId) ?? 0
      const ok = commitValue(next, {
        reason: "imperative",
        key: hunkId,
        from,
        to: toBucket,
        index: targetIndex,
      })
      if (ok) {
        const preview = currentPreview()
        if (hunkId in preview) {
          const pruned = { ...preview }
          delete pruned[hunkId]
          commitPreview(pruned, "imperative")
        }
        const active =
          typeof document !== "undefined" ? document.activeElement : null
        const prevEl = context.element("hunk", hunkId)
        if (prevEl && active && (active === prevEl || prevEl.contains(active))) {
          keepFocus(() => context.element("hunk", hunkId))
        }
      }
      return ok
    }

    const dropPointerHunk = (
      hunkId: string,
      fromBucket: BucketId,
      toBucket: BucketId,
      insertIndex: number,
      event: Event
    ) => {
      const lists = currentValue()
      const currentList = lists[toBucket] ?? []
      const currentIndex = currentList.indexOf(hunkId)
      if (fromBucket === toBucket && currentIndex === insertIndex) {
        return false
      }
      const next = moveHunkInLists(lists, hunkId, toBucket, insertIndex)
      const pointerSource = sourceOf(event)
      const ok = withSource(pointerSource, () =>
        commitValue(next, {
          reason: "drag",
          event,
          key: hunkId,
          from: fromBucket,
          to: toBucket,
          index: insertIndex,
        })
      )
      if (ok) {
        const preview = currentPreview()
        if (hunkId in preview) {
          const pruned = { ...preview }
          delete pruned[hunkId]
          withSource(pointerSource, () => commitPreview(pruned, "imperative"))
        }
        announce(
          toBucket === "unstaged"
            ? `Returned ${hunkLabelOf(hunkId)} to Unstaged Hunks`
            : `Moved ${hunkLabelOf(hunkId)} to ${bucketLabelOf(toBucket)}`,
          { priority: "polite" }
        )
      }
      return ok
    }

    const hunkPointerDown = (
      event: PointerEvent,
      el: HTMLElement,
      hunkId: string
    ) => {
      if (store.get().disabled) return
      if (event.pointerType === "mouse" && event.button !== 0) return
      const target = event.target as Element | null
      if (target?.closest("button, input, select, textarea, a, [data-no-drag]")) {
        return
      }
      const fromBucket = findHunkBucket(currentValue(), hunkId)
      if (!fromBucket) return

      cancelPointerDrag(false)

      const pointerId = event.pointerId
      const startX = event.clientX
      const startY = event.clientY
      const rect = el.getBoundingClientRect()
      const offsetX =
        rect.width > 0 ? Math.max(0, Math.min(startX - rect.left, rect.width)) : 24
      const offsetY =
        rect.height > 0
          ? Math.max(0, Math.min(startY - rect.top, rect.height))
          : 20
      const cardWidth = rect.width > 0 ? rect.width : 340
      const doc = el.ownerDocument
      const win = doc.defaultView ?? window

      let active = false
      let hoveredBucket: BucketId | null = null
      let insertIndex = 0
      let finished = false

      const updateGhost = (clientX: number, clientY: number) => {
        if (!ghostEl) return
        ghostEl.style.setProperty("--ghost-x", `${Math.round(clientX - offsetX)}px`)
        ghostEl.style.setProperty("--ghost-y", `${Math.round(clientY - offsetY)}px`)
        ghostEl.style.setProperty("--ghost-w", `${Math.round(cardWidth)}px`)
      }

      const teardown = () => {
        if (finished) return
        finished = true
        win.removeEventListener("pointermove", onPointerMove)
        win.removeEventListener("pointerup", onPointerUp)
        win.removeEventListener("pointercancel", onPointerCancel)
        win.removeEventListener("keydown", onKeyDown, true)
        win.removeEventListener("blur", onWindowBlur)
        el.removeEventListener("lostpointercapture", onLostCapture)
        try {
          el.releasePointerCapture?.(pointerId)
        } catch {
          // Pointer capture may not be active in synthetic/jsdom events.
        }
        if (activeDragCleanup === teardown) {
          activeDragCleanup = null
        }
      }

      const onPointerMove = (move: PointerEvent) => {
        if (move.pointerId !== pointerId) return
        const dx = move.clientX - startX
        const dy = move.clientY - startY
        if (!active) {
          if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
          active = true
        }
        move.preventDefault()
        updateGhost(move.clientX, move.clientY)
        const hit = hitTestBucket(move.clientX, move.clientY, hunkId)
        if (
          hoveredBucket !== hit.bucketId ||
          insertIndex !== hit.insertIndex ||
          store.get().pointerDrag === null
        ) {
          hoveredBucket = hit.bucketId
          insertIndex = hit.insertIndex
          store.set({
            pointerDrag: {
              hunkId,
              fromBucket,
              hoveredBucket,
              insertIndex,
            },
          })
        }
      }

      const onPointerUp = (up: PointerEvent) => {
        if (up.pointerId !== pointerId) return
        const wasActive = active
        let finalBucket = hoveredBucket
        let finalIndex = insertIndex
        if (wasActive) {
          const hit = hitTestBucket(up.clientX, up.clientY, hunkId)
          if (hit.bucketId) {
            finalBucket = hit.bucketId
            finalIndex = hit.insertIndex
          }
        }
        teardown()
        if (store.get().pointerDrag !== null) {
          store.set({ pointerDrag: null })
        }
        clearGhostPosition()
        if (wasActive && finalBucket) {
          dropPointerHunk(hunkId, fromBucket, finalBucket, finalIndex, up)
        }
      }

      const onPointerCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return
        cancelPointerDrag(active)
      }

      const onLostCapture = () => {
        if (!finished) {
          cancelPointerDrag(active)
        }
      }

      const onKeyDown = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key !== "Escape") return
        keyEvent.preventDefault()
        keyEvent.stopPropagation()
        cancelPointerDrag(active)
      }

      const onWindowBlur = () => {
        cancelPointerDrag(active)
      }

      activeDragCleanup = teardown
      try {
        el.setPointerCapture?.(pointerId)
      } catch {
        // jsdom and detached nodes reject setPointerCapture.
      }
      win.addEventListener("pointermove", onPointerMove)
      win.addEventListener("pointerup", onPointerUp)
      win.addEventListener("pointercancel", onPointerCancel)
      win.addEventListener("keydown", onKeyDown, true)
      win.addEventListener("blur", onWindowBlur)
      el.addEventListener("lostpointercapture", onLostCapture)
    }

    const smartSort = () => {
      if (store.get().disabled) return false
      const lists = currentValue()
      const stagedPreview = currentPreview()
      const plan: Record<string, CommitBucketId> = {}
      if (Object.keys(stagedPreview).length > 0) {
        for (const [hunkId, target] of Object.entries(stagedPreview)) {
          if (isCommitBucketId(target) && findHunkBucket(lists, hunkId)) {
            plan[hunkId] = target
          }
        }
      } else {
        Object.assign(plan, buildSmartSortPlan(lists))
      }

      if (Object.keys(plan).length === 0) {
        commitPreview({}, "smart-sort")
        return true
      }

      let next = cloneLists(lists)
      for (const [hunkId, targetBucket] of Object.entries(plan)) {
        next = moveHunkInLists(next, hunkId, targetBucket)
      }
      const ok = commitValue(next, { reason: "smart-sort" })
      if (ok) {
        commitPreview({}, "smart-sort")
        announce(
          `Smart sorted ${Object.keys(plan).length} hunks into virtual commits`,
          { priority: "polite" }
        )
      }
      return ok
    }

    const commitBucket = (bucketId: string) => {
      if (store.get().disabled) return false
      if (!isCommitBucketId(bucketId)) {
        throw new Error(
          `Cannot commit bucket "${bucketId}". Choose one of: ${COMMIT_BUCKETS.map((b) => b.id).join(", ")}.`
        )
      }
      const lists = currentValue()
      const hunkIds = [...(lists[bucketId] ?? [])]
      if (hunkIds.length === 0) {
        throw new Error(
          `Commit basket "${bucketLabelOf(bucketId)}" has no hunks to stage.`
        )
      }
      const subject =
        currentSubjects()[bucketId]?.trim() || BUCKET_BY_ID[bucketId].defaultSubject
      const totals = computeDiffTotals(hunkIds)
      const existing = currentCommitted()
      const record: CommittedRecord = {
        sha: shortCommitSha(subject, hunkIds, existing.length + 1),
        bucketId,
        subject,
        hunkIds,
        additions: totals.additions,
        deletions: totals.deletions,
      }
      const nextLists = cloneLists(lists)
      nextLists[bucketId] = []
      const okLists = commitValue(nextLists, {
        reason: "commit-bucket",
        from: bucketId,
        to: "committed",
      })
      if (!okLists) return false

      const nextCommitted = [record, ...existing]
      commitCommitted(nextCommitted, "commit-bucket")

      const preview = currentPreview()
      const pruned = { ...preview }
      let changedPreview = false
      for (const id of hunkIds) {
        if (id in pruned) {
          delete pruned[id]
          changedPreview = true
        }
      }
      if (changedPreview) {
        commitPreview(pruned, "commit-bucket")
      }
      announce(
        `Staged commit ${record.sha}: ${subject} (${hunkIds.length} hunks)`,
        { priority: "polite" }
      )
      return true
    }

    const resetAll = () => {
      if (store.get().disabled) return false
      cancelPointerDrag(false)
      const ok = commitValue(cloneLists(INITIAL_LISTS), { reason: "reset" })
      if (!ok) return false
      commitPreview({}, "reset")
      commitSubjects({ ...INITIAL_SUBJECTS }, "reset")
      commitCommitted([], "reset")
      announce("Reset working tree to 7 unstaged hunks", { priority: "polite" })
      return true
    }

    const setValue = (next: TransferLists) => {
      if (store.get().disabled) return false
      if (!isPlainLists(next)) {
        throw new Error("Hunk builder value must be a bucket-to-hunk-IDs map.")
      }
      return commitValue(cloneLists(next), { reason: "imperative" })
    }

    const setPreview = (next: Record<string, string>) => {
      if (store.get().disabled) return false
      if (!isPlainPreview(next)) {
        throw new Error("Preview must be a map of hunk IDs to commit bucket IDs.")
      }
      const clean: Record<string, string> = {}
      for (const [hunkId, bucketId] of Object.entries(next)) {
        if (!HUNK_BY_ID[hunkId]) {
          throw new Error(`Unknown hunk "${hunkId}" in preview.`)
        }
        if (!isCommitBucketId(bucketId)) {
          throw new Error(`Invalid preview bucket "${bucketId}".`)
        }
        clean[hunkId] = bucketId
      }
      return commitPreview(clean, "stage-preview")
    }

    const setSubject = (bucketId: string, subject: string) => {
      if (store.get().disabled) return false
      if (!isCommitBucketId(bucketId)) {
        throw new Error(`Unknown commit bucket "${bucketId}".`)
      }
      return commitSubjects(
        {
          ...currentSubjects(),
          [bucketId]: String(subject),
        },
        "imperative"
      )
    }

    const allItems = () => {
      const lists = currentValue()
      return HUNKS.map((hunk) => {
        const bucket = findHunkBucket(lists, hunk.id)
        return {
          value: hunk.id,
          label: `${hunk.file} (+${hunk.additions} -${hunk.deletions}) · ${
            bucket ? bucketLabelOf(bucket) : "Committed"
          }`,
        }
      })
    }

    const hunkKeydown = (
      event: KeyboardEvent,
      el: HTMLElement,
      key: string
    ) => {
      if (transfer.moving(store.get(), key)) {
        withSource("keyboard", () => transfer.keydown(event, key))
        return
      }
      if (event.target === el && (event.key === " " || event.key === "Enter")) {
        withSource("keyboard", () => transfer.keydown(event, key))
        return
      }
      roving.keydown(event, el)
    }

    const bindTransferItem = createExclusiveBind<string>((el, key) =>
      transfer.bindItem(el, key)
    )

    const bindRoot = (el: HTMLElement) => {
      rootEl = el
      return () => {
        if (rootEl === el) rootEl = null
      }
    }

    const bindGhost = (el: HTMLElement) => {
      ghostEl = el
      return () => {
        if (ghostEl === el) ghostEl = null
      }
    }

    return {
      transfer,
      roving,
      recovery,
      bindTransferItem,
      bindRoot,
      bindGhost,
      hunkKeydown,
      hunkPointerDown,
      moveHunk,
      smartSort,
      commitBucket,
      resetAll,
      setValue,
      setPreview,
      setSubject,
      allItems,
    }
  },
  slots: (slot) => ({
    root: slot<{}, HunkBuilderRootState>({
      role: "group",
      state: (state, { api }) => ({
        lists: api.transfer.lists(state),
        moving: state.moving,
        pointerDrag: state.pointerDrag,
        preview: state.preview,
        subjects: state.subjects,
        committed: state.committed,
        disabled: state.disabled,
      }),
      attrs: (state) => ({
        "data-moving": state.moving ? "" : undefined,
        "data-dragging": state.pointerDrag ? "" : undefined,
        "data-preview-active":
          Object.keys(state.preview).length > 0 ? "" : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      bind: (el, { api }) => api.bindRoot(el),
    }),
    tray: slot<TrayProps, HunkBuilderTrayState>({
      props: { value: "string" },
      state: (state, { api, key }) => {
        const lists = api.transfer.lists(state)
        const count = lists[key]?.length ?? 0
        const keyboardOver =
          state.moving !== null &&
          (state.moving.lists[key]?.includes(state.moving.key) ?? false)
        const pointerOver = state.pointerDrag?.hoveredBucket === key
        const source =
          state.moving?.from === key || state.pointerDrag?.fromBucket === key
        return {
          dropActive: pointerOver || keyboardOver,
          over: keyboardOver,
          source,
          empty: count === 0,
          count,
        }
      },
      attrs: (state, { api, key }) => {
        const lists = api.transfer.lists(state)
        const count = lists[key]?.length ?? 0
        const keyboardOver =
          state.moving !== null &&
          (state.moving.lists[key]?.includes(state.moving.key) ?? false)
        const pointerOver = state.pointerDrag?.hoveredBucket === key
        const source =
          state.moving?.from === key || state.pointerDrag?.fromBucket === key
        return {
          "data-bucket-id": key,
          "data-kind": key === "unstaged" ? "unstaged" : "commit",
          "data-drop-active": pointerOver || keyboardOver ? "" : undefined,
          "data-over": keyboardOver ? "" : undefined,
          "data-source": source ? "" : undefined,
          "data-empty": count === 0 ? "" : undefined,
        }
      },
    }),
    bucket: slot<BucketProps>({
      role: "list",
      props: { value: "string" },
      attrs: (state, { api, key }) => {
        const lists = api.transfer.lists(state)
        const count = lists[key]?.length ?? 0
        const keyboardOver =
          state.moving !== null &&
          (state.moving.lists[key]?.includes(state.moving.key) ?? false)
        const pointerOver = state.pointerDrag?.hoveredBucket === key
        return {
          "data-bucket-list": key,
          "data-drop-active": pointerOver || keyboardOver ? "" : undefined,
          "data-empty": count === 0 ? "" : undefined,
        }
      },
      bind: (el, { api, key }) => api.transfer.bindList(el, key),
    }),
    hunk: slot<HunkProps, HunkBuilderHunkState>({
      role: "listitem",
      props: {
        value: "string",
        bucket: "string",
        index: "number",
      },
      state: (state, { api, key }) => ({
        moving: api.transfer.moving(state, key),
        dragging: state.pointerDrag?.hunkId === key,
        previewTarget:
          (state.preview[key] as CommitBucketId | undefined) ?? null,
      }),
      attrs: (state, part) => {
        const moving = part.api.transfer.moving(state, part.key)
        const dragging = state.pointerDrag?.hunkId === part.key
        const bucketItems =
          part.api.transfer.lists(state)[part.props.bucket] ?? []
        const pos = bucketItems.indexOf(part.key)
        const previewTarget = state.preview[part.key]
        return {
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-posinset": pos >= 0 ? String(pos + 1) : undefined,
          "aria-setsize": bucketItems.length
            ? String(bucketItems.length)
            : undefined,
          "data-hunk-id": part.key,
          "data-bucket": part.props.bucket,
          "data-moving": moving ? "" : undefined,
          "data-dragging": dragging ? "" : undefined,
          "data-preview-target": previewTarget ?? undefined,
        }
      },
      on: {
        keydown: (event, { el, api, key }) => {
          if (el) api.hunkKeydown(event, el, key)
        },
        pointerdown: (event, { el, api, key }) => {
          if (el) api.hunkPointerDown(event, el, key)
        },
      },
      bind: (el, part) => {
        const cleanups = [
          part.api.bindTransferItem(el, part.key),
          part.api.roving.bind(el, part),
          part.api.recovery.bind(el, part),
        ]
        return () => {
          for (const cleanup of cleanups) cleanup()
        }
      },
    }),
    ghost: slot<{}, HunkBuilderGhostState>({
      state: (state) => ({
        active: state.pointerDrag !== null,
        hunkId: state.pointerDrag?.hunkId ?? null,
        hoveredBucket: state.pointerDrag?.hoveredBucket ?? null,
      }),
      attrs: (state) => ({
        "aria-hidden": "true",
        "data-active": state.pointerDrag ? "true" : "false",
        "data-hunk-id": state.pointerDrag?.hunkId ?? undefined,
      }),
      bind: (el, { api }) => api.bindGhost(el),
    }),
  }),
  agent: {
    actions: [
      "moveHunk",
      "smartSort",
      "commitBucket",
      "resetAll",
      "setValue",
      "setPreview",
      "setSubject",
    ],
    items: (api) => api.allItems(),
  },
})

export { BUCKETS }
