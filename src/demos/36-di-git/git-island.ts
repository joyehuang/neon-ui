import {
  animateIn,
  announce,
  bindDrag,
  createChange,
  createController,
  createRovingFocus,
  createUndoStack,
  definePrimitive,
  isRTL,
  selects,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  BRANCH_LIST,
  cloneRepo,
  createInitialRepo,
  DEFAULT_BRANCH,
  getBranchSpec,
  type BranchId,
  type GitRepoSnapshot,
} from "./data"

export type GitIslandReason =
  | "imperative"
  | "trigger-press"
  | "escape-key"
  | "outside-press"
  | "branch-select"
  | "squash-click"
  | "squash-drag"
  | "squash-key"
  | "undo-squash"
  | "push-commit"
  | "demo-play"
  | "demo-stop"
  | "reset"

export type GitIslandController = {
  setExpanded: (
    expanded: boolean,
    options?: { event?: Event; reason?: GitIslandReason }
  ) => boolean
  switchBranch: (
    branch: string,
    options?: { event?: Event; reason?: GitIslandReason }
  ) => boolean
  squashCommits: (options?: {
    event?: Event
    reason?: GitIslandReason
  }) => boolean
  undoSquash: (options?: {
    event?: Event
    reason?: GitIslandReason
  }) => boolean
  pushSquashed: (options?: {
    event?: Event
    reason?: GitIslandReason
    timestamp?: string
  }) => boolean
  playDemo: (options?: { event?: Event; reason?: GitIslandReason }) => boolean
  stopDemo: (options?: { event?: Event; reason?: GitIslandReason }) => boolean
  setCompressPct: (pct: number) => void
  resetRepo: (options?: { reason?: GitIslandReason }) => void
}

export function createGitIslandController() {
  return createController<GitIslandController>()
}

export type GitIslandOptions = {
  expanded?: boolean
  defaultExpanded?: boolean
  onExpandedChange?: (
    expanded: boolean,
    details: ChangeDetails<GitIslandReason>
  ) => void
  branch?: BranchId
  defaultBranch?: BranchId
  onBranchChange?: (
    branch: BranchId,
    details: ChangeDetails<GitIslandReason>
  ) => void
  repo?: GitRepoSnapshot
  defaultRepo?: GitRepoSnapshot
  onRepoChange?: (
    repo: GitRepoSnapshot,
    details: ChangeDetails<GitIslandReason>
  ) => void
  playing?: boolean
  defaultPlaying?: boolean
  onPlayingChange?: (
    playing: boolean,
    details: ChangeDetails<GitIslandReason>
  ) => void
  disabled?: boolean
  controller?: ReturnType<typeof createGitIslandController>
}

export type GitIslandState = {
  expanded: boolean
  branch: BranchId
  focusedBranch: string | null
  repo: GitRepoSnapshot
  playing: boolean
  compressPct: number
  dragging: boolean
  fuseReady: boolean
  justFused: boolean
  canUndo: boolean
  disabled: boolean
}

type BranchPartProps = {
  value: BranchId
}

export const FUSE_THRESHOLD = 0.82
const FALLBACK_TRACK_WIDTH = 260
const KEYBOARD_STEP = 0.2

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))

export const gitIsland = definePrimitive({
  name: "git-island",
  options: {
    expanded: "boolean",
    defaultExpanded: "boolean",
    onExpandedChange: "callback",
    branch: "string",
    defaultBranch: "string",
    onBranchChange: "callback",
    repo: "value",
    defaultRepo: "value",
    onRepoChange: "callback",
    playing: "boolean",
    defaultPlaying: "boolean",
    onPlayingChange: "callback",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["expanded", "branch", "repo", "playing"],
  state: (options: GitIslandOptions): GitIslandState => ({
    expanded: options.expanded ?? options.defaultExpanded ?? false,
    branch: options.branch ?? options.defaultBranch ?? DEFAULT_BRANCH,
    focusedBranch: null,
    repo: cloneRepo(options.repo ?? options.defaultRepo ?? createInitialRepo()),
    playing: options.playing ?? options.defaultPlaying ?? false,
    compressPct: 0,
    dragging: false,
    fuseReady: false,
    justFused: false,
    canUndo: false,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.expanded !== undefined ? { expanded: options.expanded } : {}),
    ...(options.branch !== undefined ? { branch: options.branch } : {}),
    ...(options.repo !== undefined ? { repo: cloneRepo(options.repo) } : {}),
    ...(options.playing !== undefined ? { playing: options.playing } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store
    const roving = createRovingFocus<GitIslandState, BranchPartProps>(context, {
      slot: "branch",
      key: "focusedBranch",
      orientation: () => "horizontal",
      loop: () => true,
      remember: false,
      preferred: (item) => item.key === store.get().branch,
      claims: (state, item) => item.key === state.branch,
    })
    const undoStack = createUndoStack<GitRepoSnapshot>(
      cloneRepo(store.get().repo),
      { limit: 32 }
    )
    let fuseTimer: ReturnType<typeof setTimeout> | null = null

    const clearFuseTimer = () => {
      if (fuseTimer !== null) {
        globalThis.clearTimeout(fuseTimer)
        fuseTimer = null
      }
    }

    context.onDestroy(() => {
      clearFuseTimer()
    })

    const resolveBranch = (candidate: string): BranchId => {
      const exact = BRANCH_LIST.find((item) => item.id === candidate)
      if (exact) return exact.id
      const lower = candidate.trim().toLowerCase()
      const byShort = BRANCH_LIST.find(
        (item) =>
          item.label.toLowerCase() === lower ||
          item.shortLabel.toLowerCase() === lower
      )
      if (byShort) return byShort.id
      throw new Error(
        `Unknown Git branch "${candidate}". Branches: ${BRANCH_LIST.map((b) => b.label).join(", ")}.`
      )
    }

    const allBranches = () =>
      BRANCH_LIST.map((item) => ({
        value: item.id,
        label: item.label,
      }))

    const setCompressPct = (pct: number) => {
      const clamped = clamp(pct, 0, 1)
      store.set({
        compressPct: clamped,
        fuseReady: clamped >= FUSE_THRESHOLD,
      })
    }

    const setDragVisual = (dragging: boolean, pct: number) => {
      const clamped = clamp(pct, 0, 1)
      store.set({
        dragging,
        compressPct: clamped,
        fuseReady: dragging && clamped >= FUSE_THRESHOLD,
      })
    }

    const setExpanded = (
      expanded: boolean,
      options?: { event?: Event; reason?: GitIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.expanded === expanded) return true
      const accepted = change("expanded", expanded, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted && !expanded) {
        const branchState = store.get().repo[store.get().branch]
        store.set({
          dragging: false,
          fuseReady: false,
          compressPct: branchState.squashed ? 1 : 0,
        })
      }
      return accepted
    }

    const switchBranch = (
      candidate: string,
      options?: { event?: Event; reason?: GitIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const resolved = resolveBranch(candidate)
      if (state.branch === resolved) return true
      const accepted = change("branch", resolved, {
        reason: options?.reason ?? "branch-select",
        event: options?.event,
      })
      if (accepted) {
        const nextBranchState = store.get().repo[resolved]
        clearFuseTimer()
        store.set({
          dragging: false,
          fuseReady: false,
          justFused: false,
          compressPct: nextBranchState.squashed ? 1 : 0,
        })
        announce(`Switched to branch ${resolved}`)
      }
      return accepted
    }

    const squashCommits = (options?: {
      event?: Event
      reason?: GitIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const spec = getBranchSpec(state.branch)
      const current = state.repo[state.branch]
      if (spec.protected || !spec.squashedCommit || current.squashed) {
        return false
      }
      const nextRepo = cloneRepo(state.repo)
      nextRepo[state.branch] = {
        squashed: true,
        pushed: false,
        pushedAt: null,
      }
      const accepted = change("repo", nextRepo, {
        reason: options?.reason ?? "squash-click",
        event: options?.event,
      })
      if (accepted) {
        undoStack.record(cloneRepo(nextRepo))
        clearFuseTimer()
        store.set({
          compressPct: 1,
          dragging: false,
          fuseReady: false,
          justFused: true,
          canUndo: undoStack.canUndo(),
        })
        fuseTimer = globalThis.setTimeout(() => {
          fuseTimer = null
          store.set({ justFused: false })
        }, 720)
        announce(
          `Squashed ${spec.commits.length} commits into ${spec.squashedCommit.sha}`
        )
      }
      return accepted
    }

    const undoSquash = (options?: {
      event?: Event
      reason?: GitIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (!undoStack.canUndo()) return false
      const previous = undoStack.undo()
      if (!previous) return false
      const restored = cloneRepo(previous)
      const accepted = change("repo", restored, {
        reason: options?.reason ?? "undo-squash",
        event: options?.event,
      })
      if (accepted) {
        clearFuseTimer()
        const activeBranchState = restored[store.get().branch]
        store.set({
          compressPct: activeBranchState.squashed ? 1 : 0,
          dragging: false,
          fuseReady: false,
          justFused: false,
          canUndo: undoStack.canUndo(),
        })
        announce("Undid commit squash")
      }
      return accepted
    }

    const pushSquashed = (options?: {
      event?: Event
      reason?: GitIslandReason
      timestamp?: string
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const current = state.repo[state.branch]
      if (!current.squashed || current.pushed) return false
      const nextRepo = cloneRepo(state.repo)
      nextRepo[state.branch] = {
        squashed: true,
        pushed: true,
        pushedAt: options?.timestamp ?? "just now",
      }
      const accepted = change("repo", nextRepo, {
        reason: options?.reason ?? "push-commit",
        event: options?.event,
      })
      if (accepted) {
        const spec = getBranchSpec(state.branch)
        announce(
          `Pushed ${spec.squashedCommit?.sha ?? "squashed commit"} to origin/${state.branch}`
        )
      }
      return accepted
    }

    const playDemo = (options?: {
      event?: Event
      reason?: GitIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.playing) return true
      return change("playing", true, {
        reason: options?.reason ?? "demo-play",
        event: options?.event,
      })
    }

    const stopDemo = (options?: {
      event?: Event
      reason?: GitIslandReason
    }): boolean => {
      const state = store.get()
      if (!state.playing) return true
      return change("playing", false, {
        reason: options?.reason ?? "demo-stop",
        event: options?.event,
      })
    }

    const resetRepo = (options?: { reason?: GitIslandReason }) => {
      clearFuseTimer()
      const fresh = createInitialRepo()
      undoStack.reset(cloneRepo(fresh))
      change("repo", fresh, {
        reason: options?.reason ?? "reset",
      })
      store.set({
        compressPct: 0,
        dragging: false,
        fuseReady: false,
        justFused: false,
        canUndo: false,
      })
    }

    return {
      setExpanded,
      switchBranch,
      squashCommits,
      undoSquash,
      pushSquashed,
      playDemo,
      stopDemo,
      setCompressPct,
      setDragVisual,
      resetRepo,
      allBranches,
      roving,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => {
        const spec = getBranchSpec(state.branch)
        const branchState = state.repo[state.branch]
        return {
          "data-expanded": state.expanded ? "" : undefined,
          "data-collapsed": state.expanded ? undefined : "",
          "data-branch": state.branch,
          "data-squashed": branchState.squashed ? "" : undefined,
          "data-pushed": branchState.pushed ? "" : undefined,
          "data-protected": spec.protected ? "" : undefined,
          "data-dragging": state.dragging ? "" : undefined,
          "data-fuse-ready": state.fuseReady ? "" : undefined,
          "data-just-fused": state.justFused ? "" : undefined,
          "data-playing": state.playing ? "" : undefined,
          "data-can-undo": state.canUndo ? "" : undefined,
        }
      },
      bind: (el, { api, store }) => {
        const doc = el.ownerDocument
        const syncCssVars = () => {
          const { compressPct } = store.get()
          el.style.setProperty("--compress-pct", compressPct.toFixed(4))
        }
        syncCssVars()
        const unsub = store.subscribe(syncCssVars)

        const onKeyDown = (event: KeyboardEvent) => {
          if (event.key !== "Escape") return
          const state = store.get()
          if (!state.expanded || state.dragging) return
          event.preventDefault()
          api.setExpanded(false, { event, reason: "escape-key" })
        }

        const onOutsidePointerDown = (event: PointerEvent) => {
          const state = store.get()
          if (!state.expanded || state.playing) return
          const target = event.target as HTMLElement | null
          if (!target) return
          if (el.contains(target)) return
          if (target.closest("[data-island-keep-open]")) return
          api.setExpanded(false, { event, reason: "outside-press" })
        }

        doc.addEventListener("keydown", onKeyDown)
        doc.addEventListener("pointerdown", onOutsidePointerDown)

        return () => {
          unsub()
          el.style.removeProperty("--compress-pct")
          doc.removeEventListener("keydown", onKeyDown)
          doc.removeEventListener("pointerdown", onOutsidePointerDown)
        }
      },
    }),

    shell: slot({
      attrs: (state) => {
        const branchState = state.repo[state.branch]
        return {
          "data-expanded": state.expanded ? "" : undefined,
          "data-branch": state.branch,
          "data-squashed": branchState.squashed ? "" : undefined,
          "data-pushed": branchState.pushed ? "" : undefined,
          "data-dragging": state.dragging ? "" : undefined,
          "data-fuse-ready": state.fuseReady ? "" : undefined,
          "data-just-fused": state.justFused ? "" : undefined,
        }
      },
    }),

    pill: slot({
      role: "button",
      focus: "native",
      present: (state) => !state.expanded,
      attrs: (state) => {
        const branchState = state.repo[state.branch]
        return {
          type: "button",
          "aria-expanded": String(state.expanded),
          "data-branch": state.branch,
          "data-squashed": branchState.squashed ? "" : undefined,
          "data-pushed": branchState.pushed ? "" : undefined,
        }
      },
      press: ({ api }, event) => {
        api.setExpanded(true, { event, reason: "trigger-press" })
      },
    }),

    workbench: slot({
      present: (state) => state.expanded,
      attrs: (state) => {
        const branchState = state.repo[state.branch]
        return {
          "data-open": state.expanded ? "" : undefined,
          "data-branch": state.branch,
          "data-squashed": branchState.squashed ? "" : undefined,
          "data-pushed": branchState.pushed ? "" : undefined,
        }
      },
      bind: (el) => {
        const stopAnim = animateIn(el)
        return () => {
          stopAnim()
        }
      },
    }),

    branch: slot<BranchPartProps>({
      props: {
        value: "string",
      },
      role: "button",
      focus: "roving",
      keys: ["ArrowLeft", "ArrowRight", "Home", "End"],
      selects: selects({
        branch: ({ key }) => [key as BranchId],
        focusedBranch: ({ key }) => [key, null],
      }),
      attrs: (state, part) => {
        const active = state.branch === part.key
        const spec = getBranchSpec(part.key as BranchId)
        const branchState = state.repo[spec.id]
        return {
          type: "button",
          tabIndex: part.api.roving.tabIndex(state, part),
          "aria-pressed": String(active),
          "data-active": active ? "" : undefined,
          "data-squashed": branchState.squashed ? "" : undefined,
          "data-protected": spec.protected ? "" : undefined,
        }
      },
      press: ({ api, key }, event) => {
        api.switchBranch(key, { event, reason: "branch-select" })
      },
      on: {
        keydown: (event, { el, api }) => {
          if (!el) return
          const moved = api.roving.keydown(event, el)
          if (moved && moved.key !== moved.from) {
            api.switchBranch(moved.key, { event, reason: "branch-select" })
          }
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),

    compressor: slot({
      role: "slider",
      focus: "tab-stop",
      keys: [
        "ArrowRight",
        "ArrowLeft",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
        "PageUp",
        "PageDown",
        "Enter",
      ],
      attrs: (state) => {
        const spec = getBranchSpec(state.branch)
        const branchState = state.repo[state.branch]
        const disabled =
          state.disabled || Boolean(spec.protected) || branchState.squashed
        const pct = Math.round(state.compressPct * 100)
        return {
          tabIndex: disabled ? "-1" : "0",
          "aria-orientation": "horizontal",
          "aria-valuemin": "0",
          "aria-valuemax": "100",
          "aria-valuenow": String(pct),
          "aria-valuetext": branchState.squashed
            ? `Fused into ${spec.squashedCommit?.sha ?? "atomic commit"}`
            : `${pct}% compressed`,
          "aria-disabled": disabled ? "true" : undefined,
          "data-dragging": state.dragging ? "" : undefined,
          "data-fuse-ready": state.fuseReady ? "" : undefined,
          "data-squashed": branchState.squashed ? "" : undefined,
        }
      },
      on: {
        keydown: (event, { api, el, store }) => {
          const state = store.get()
          const spec = getBranchSpec(state.branch)
          if (
            state.disabled ||
            spec.protected ||
            state.repo[state.branch].squashed
          ) {
            return
          }
          const rtl = el ? isRTL(el) : false
          const incKey = rtl ? "ArrowLeft" : "ArrowRight"
          const decKey = rtl ? "ArrowRight" : "ArrowLeft"

          if (event.key === incKey || event.key === "ArrowUp") {
            event.preventDefault()
            const next = clamp(state.compressPct + KEYBOARD_STEP, 0, 1)
            if (next >= FUSE_THRESHOLD) {
              api.squashCommits({ event, reason: "squash-key" })
            } else {
              api.setCompressPct(next)
            }
          } else if (event.key === decKey || event.key === "ArrowDown") {
            event.preventDefault()
            api.setCompressPct(clamp(state.compressPct - KEYBOARD_STEP, 0, 1))
          } else if (event.key === "PageUp") {
            event.preventDefault()
            const next = clamp(state.compressPct + 0.5, 0, 1)
            if (next >= FUSE_THRESHOLD) {
              api.squashCommits({ event, reason: "squash-key" })
            } else {
              api.setCompressPct(next)
            }
          } else if (event.key === "PageDown" || event.key === "Home") {
            event.preventDefault()
            api.setCompressPct(0)
          } else if (event.key === "End" || event.key === "Enter") {
            event.preventDefault()
            api.squashCommits({ event, reason: "squash-key" })
          }
        },
      },
      bind: (el, { api, store }) => {
        let stopDrag: (() => void) | null = null

        const onPointerDown = (down: PointerEvent) => {
          if (down.pointerType === "mouse" && down.button !== 0) return
          const state = store.get()
          const spec = getBranchSpec(state.branch)
          if (
            state.disabled ||
            spec.protected ||
            state.repo[state.branch].squashed
          ) {
            return
          }

          const rect = el.getBoundingClientRect()
          const rtl = isRTL(el)
          const hasLayout = rect.width > 24
          const travel = hasLayout
            ? Math.max(40, rect.width - 34)
            : FALLBACK_TRACK_WIDTH
          const startX = down.clientX
          const basePct = state.compressPct

          const computePct = (clientX: number) => {
            if (hasLayout) {
              const raw = rtl
                ? (rect.right - 17 - clientX) / travel
                : (clientX - (rect.left + 17)) / travel
              return clamp(raw, 0, 1)
            }
            const dx = (clientX - startX) * (rtl ? -1 : 1)
            return clamp(basePct + dx / travel, 0, 1)
          }

          let latestPct = hasLayout ? computePct(down.clientX) : basePct
          api.setDragVisual(true, latestPct)

          stopDrag?.()
          stopDrag = bindDrag(el, down, {
            threshold: 0,
            cancelOnEscape: true,
            onMove: ({ x }) => {
              latestPct = computePct(x)
              api.setDragVisual(true, latestPct)
            },
            onEnd: (upEvent, canceled) => {
              stopDrag = null
              if (canceled) {
                api.setDragVisual(false, 0)
                return
              }
              const hasUpCoord =
                upEvent.clientX !== 0 || upEvent.clientY !== 0 || startX === 0
              const endPct = hasUpCoord
                ? computePct(upEvent.clientX)
                : latestPct
              if (endPct >= FUSE_THRESHOLD) {
                api.squashCommits({ event: upEvent, reason: "squash-drag" })
              } else {
                api.setDragVisual(false, 0)
              }
            },
          })
        }

        el.addEventListener("pointerdown", onPointerDown)
        return () => {
          stopDrag?.()
          stopDrag = null
          el.removeEventListener("pointerdown", onPointerDown)
        }
      },
    }),
  }),
  agent: {
    actions: [
      "setExpanded",
      "switchBranch",
      "squashCommits",
      "undoSquash",
      "playDemo",
      "stopDemo",
    ],
    items: (api) => api.allBranches(),
    reveals: true,
  },
})
