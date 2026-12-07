"use client"

import { createFocusRecovery } from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  createTreeController,
  Tree,
  TreeGroup,
  TreeItem,
  TreeItemIndicator,
  TreeItemLabel,
  type TreeItemData,
} from "@ui-sdk/react/tree"
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react"
import { flushSync } from "react-dom"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  BURIED_LEGACY_TARGETS,
  buildInitialStatuses,
  computeRecoveryTarget,
  countFolderStats,
  DEFAULT_SELECTED_FILE,
  DEPRECATED_PRUNE_TARGET,
  FILE_SPECS,
  findNodeInTree,
  INITIAL_EXPANDED,
  INITIAL_TREE,
  pruneRepoTree,
  toTreeItemData,
  type DiffLine,
  type NodeStatus,
  type RecoveryCandidate,
  type RepoNode,
} from "./data"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "54-agent-tree-refactor",
  number: "A07",
  title: "AST Tree · Focus Recovery & Surgery",
  subtitle:
    "Editorial monorepo AST explorer where pruning a focused file recovers focus straight to the next sibling via createFocusRecovery while 1-call agent.act() expands buried legacy folders and migrates files in batch.",
  inspiredBy: "Zed Editor · Linear · GitHub File Tree",
  uiSdkBehaviors: ["Tree", "createFocusRecovery", "Button", "createAgent"],
  agentHighlight:
    "A single agent.act() batch expands collapsed legacy/adapters folders, selects 3 buried legacy files in sequence, and applies their AST migrations while keeping focus telemetry locked.",
} as const

type RecoveryEventRecord = {
  readonly lostValue: string
  readonly recoveredValue: string
  readonly strategy: RecoveryCandidate["strategy"]
  readonly droppedToBody: boolean
  readonly trigger: "keyboard" | "button" | "demo"
}

type AgentBatchRecord = {
  readonly ok: boolean
  readonly elapsedMs: number
  readonly stepCount: number
  readonly migratedCount: number
  readonly summary: string
}

type PendingPrune = {
  readonly removed: string
  readonly target: RecoveryCandidate | null
  readonly trigger: "keyboard" | "button" | "demo"
}

type ActiveFocusReadout = {
  readonly role: string
  readonly label: string
  readonly isBody: boolean
}

function ChevronIcon() {
  return (
    <svg
      className="atr-chevron-svg"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4.25 2.5L7.75 6L4.25 9.5" />
    </svg>
  )
}

function FolderSvg({ open }: { open: boolean }) {
  return open ? (
    <svg
      className="atr-folder-svg"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h3l1.4 1.6H12.5A1.5 1.5 0 0 1 14 6.1v.9H3.4l-1.1 5.5A1.2 1.2 0 0 1 2 11.7V4.5Z" />
      <path d="M3.2 7h11.1l-1.2 5.1a1.2 1.2 0 0 1-1.17.9H3.1a1 1 0 0 1-.98-1.22L3.2 7Z" />
    </svg>
  ) : (
    <svg
      className="atr-folder-svg"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 4.4A1.4 1.4 0 0 1 3.4 3h3.1l1.4 1.6h4.7A1.4 1.4 0 0 1 14 6v6.2a1.4 1.4 0 0 1-1.4 1.4H3.4A1.4 1.4 0 0 1 2 12.2V4.4Z" />
    </svg>
  )
}

function SparkIcon() {
  return (
    <svg
      className="atr-btn-svg"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 1.5L8.4 5.2L12.2 6.6L8.4 8L7 11.8L5.6 8L1.8 6.6L5.6 5.2L7 1.5Z" />
    </svg>
  )
}

function ResetIcon() {
  return (
    <svg
      className="atr-btn-svg"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.6 5.2A4.8 4.8 0 1 1 3.4 10" />
      <path d="M2.4 2.6v2.8h2.8" />
    </svg>
  )
}

function ArchiveIcon() {
  return (
    <svg
      className="atr-btn-svg"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="2.4" width="10" height="2.4" rx="0.6" />
      <path d="M3 4.8v6.1a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.8" />
      <path d="M5.6 7.8h2.8" />
    </svg>
  )
}

function readActiveElement(): ActiveFocusReadout {
  if (typeof document === "undefined") {
    return { role: "treeitem", label: DEFAULT_SELECTED_FILE, isBody: false }
  }
  const active = document.activeElement as HTMLElement | null
  if (!active || active === document.body || active === document.documentElement) {
    return { role: "document.body", label: "No active control", isBody: true }
  }
  const treeVal = active.getAttribute("data-node-value")
  if (treeVal) {
    return { role: "treeitem", label: treeVal, isBody: false }
  }
  const role = active.getAttribute("role") ?? active.tagName.toLowerCase()
  const label =
    active.getAttribute("aria-label") ??
    active.textContent?.trim().slice(0, 36) ??
    active.tagName.toLowerCase()
  return { role, label, isBody: false }
}

function shortFileName(path: string): string {
  const idx = path.lastIndexOf("/")
  return idx >= 0 ? path.slice(idx + 1) : path
}

function strategyLabel(strategy: RecoveryCandidate["strategy"]): string {
  switch (strategy) {
    case "next-sibling":
      return "NEXT SIBLING"
    case "prev-sibling":
      return "PREV SIBLING"
    case "parent-branch":
      return "PARENT FOLDER"
    case "first-visible":
      return "FIRST VISIBLE"
  }
}

function DiffCodeView({
  lines,
  filePath,
  migrated,
}: {
  lines: readonly DiffLine[]
  filePath: string
  migrated: boolean
}) {
  return (
    <div
      className="atr-code-frame"
      data-migrated={migrated ? "" : undefined}
      aria-label={`AST diff preview for ${filePath}`}
    >
      {lines.map((line, idx) => (
        <div
          key={`${filePath}-${line.line}-${line.kind}-${idx}`}
          className="atr-code-row"
          data-kind={line.kind}
        >
          <span className="atr-line-no" aria-hidden="true">
            {line.line}
          </span>
          <span className="atr-line-sign" aria-hidden="true">
            {line.kind === "add" ? "+" : line.kind === "del" ? "−" : " "}
          </span>
          <code className="atr-line-code">
            {line.tokens.map((tok, tokIdx) => (
              <span
                key={`${idx}-${tokIdx}`}
                className="atr-tok"
                data-tok={tok.kind}
              >
                {tok.text}
              </span>
            ))}
          </code>
        </div>
      ))}
    </div>
  )
}

type TreeItemRowProps = {
  node: RepoNode
  statuses: Readonly<Record<string, NodeStatus>>
  recoveredId: string | null
  justMigratedSet: ReadonlySet<string>
  registerItem: (
    value: string,
    parent: string | null,
    el: HTMLElement | null
  ) => () => void
  onItemKeyDown: (event: KeyboardEvent<HTMLDivElement>, node: RepoNode) => void
}

function RepoTreeBranch({
  node,
  statuses,
  recoveredId,
  justMigratedSet,
  registerItem,
  onItemKeyDown,
}: TreeItemRowProps) {
  const itemRef = useRef<HTMLDivElement | null>(null)

  useLayoutEffect(() => {
    const el = itemRef.current
    if (!el) return
    return registerItem(node.value, node.parent, el)
  }, [node.parent, node.value, registerItem])

  const fileSpec = node.kind === "file" ? FILE_SPECS[node.value] : undefined
  const fileStatus = fileSpec ? (statuses[node.value] ?? "clean") : undefined
  const folderStats =
    node.kind === "folder" ? countFolderStats(node, statuses) : undefined
  const isRecovered = recoveredId === node.value
  const isJustMigrated = justMigratedSet.has(node.value)

  return (
    <TreeItem
      ref={itemRef}
      value={node.value}
      label={node.label}
      className="atr-tree-item"
      data-node-value={node.value}
      data-node-kind={node.kind}
      data-node-status={fileStatus}
      data-recovered={isRecovered ? "" : undefined}
      data-just-migrated={isJustMigrated ? "" : undefined}
      onKeyDown={(event) => onItemKeyDown(event, node)}
    >
      <TreeItemLabel className="atr-tree-label">
        {(state) => (
          <>
            {node.kind === "folder" ? (
              <>
                <TreeItemIndicator className="atr-tree-indicator">
                  <ChevronIcon />
                </TreeItemIndicator>
                <FolderSvg open={state.expanded} />
                <span className="atr-row-name atr-folder-name">{node.label}</span>
                {folderStats && (
                  <span className="atr-row-meta">
                    {folderStats.legacy > 0 && (
                      <span className="atr-pill atr-pill-legacy">
                        {folderStats.legacy} LEGACY
                      </span>
                    )}
                    {folderStats.legacy === 0 && folderStats.migrated > 0 && (
                      <span className="atr-pill atr-pill-migrated">
                        {folderStats.migrated} MIGRATED
                      </span>
                    )}
                    <span className="atr-folder-count">{folderStats.files}</span>
                  </span>
                )}
              </>
            ) : (
              <>
                {fileSpec && (
                  <span className="atr-file-tag" data-tag={fileSpec.tag}>
                    {fileSpec.tag}
                  </span>
                )}
                <span className="atr-row-name">{node.label}</span>
                <span className="atr-row-meta">
                  {isRecovered && (
                    <span className="atr-pill atr-pill-anchor">ANCHOR</span>
                  )}
                  {fileStatus === "legacy" && (
                    <span className="atr-pill atr-pill-legacy">LEGACY</span>
                  )}
                  {fileStatus === "migrated" && (
                    <span className="atr-pill atr-pill-migrated">MIGRATED</span>
                  )}
                  {fileSpec && (
                    <span className="atr-diff-chip">
                      <span className="atr-diff-add">+{fileSpec.additions}</span>
                      <span className="atr-diff-del">−{fileSpec.deletions}</span>
                    </span>
                  )}
                </span>
              </>
            )}
          </>
        )}
      </TreeItemLabel>
      {node.kind === "folder" && (
        <TreeGroup className="atr-tree-group">
          {(node.children ?? []).map((child) => (
            <RepoTreeBranch
              key={child.value}
              node={child}
              statuses={statuses}
              recoveredId={recoveredId}
              justMigratedSet={justMigratedSet}
              registerItem={registerItem}
              onItemKeyDown={onItemKeyDown}
            />
          ))}
        </TreeGroup>
      )}
    </TreeItem>
  )
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent
  const [treeController] = useState(() => createTreeController())

  const [initialExpanded] = useState<string[]>(() => [...INITIAL_EXPANDED])
  const [expanded, setExpanded] = useState<string[]>(() => [...INITIAL_EXPANDED])
  const [selectedValue, setSelectedValue] = useState<string | null>(
    DEFAULT_SELECTED_FILE
  )
  const [statuses, setStatuses] = useState<Record<string, NodeStatus>>(() =>
    buildInitialStatuses()
  )
  const [archivedIds, setArchivedIds] = useState<string[]>([])
  const [justMigratedIds, setJustMigratedIds] = useState<string[]>([])
  const [recoveredId, setRecoveredId] = useState<string | null>(null)
  const [recoveryCount, setRecoveryCount] = useState<number>(0)
  const [bodyDropCount, setBodyDropCount] = useState<number>(0)
  const [lastRecovery, setLastRecovery] = useState<RecoveryEventRecord | null>(
    null
  )
  const [lastAgentBatch, setLastAgentBatch] = useState<AgentBatchRecord | null>(
    null
  )
  const [activeFocus, setActiveFocus] = useState<ActiveFocusReadout>({
    role: "treeitem",
    label: DEFAULT_SELECTED_FILE,
    isBody: false,
  })
  const [demoPlaying, setDemoPlaying] = useState<boolean>(false)
  const [demoBeat, setDemoBeat] = useState<string>(
    "Ready · Arrow keys browse AST diffs, Delete prunes with sibling Focus Recovery"
  )
  const [lastSource, setLastSource] = useState<string>("idle")

  const archivedSet = useMemo(() => new Set(archivedIds), [archivedIds])
  const justMigratedSet = useMemo(
    () => new Set(justMigratedIds),
    [justMigratedIds]
  )
  const activeNodes = useMemo(
    () => pruneRepoTree(INITIAL_TREE, archivedSet),
    [archivedSet]
  )
  const treeItemData: TreeItemData[] = useMemo(
    () => toTreeItemData(activeNodes),
    [activeNodes]
  )

  const activeNodesRef = useRef(activeNodes)
  activeNodesRef.current = activeNodes
  const selectedRef = useRef<string | null>(selectedValue)
  selectedRef.current = selectedValue
  const statusesRef = useRef(statuses)
  statusesRef.current = statuses
  const archivedSetRef = useRef(archivedSet)
  archivedSetRef.current = archivedSet

  const itemElementsRef = useRef<Map<string, HTMLElement>>(new Map())
  const pendingPruneRef = useRef<PendingPrune | null>(null)
  const recoveryPulseTimerRef = useRef<number | null>(null)
  const migratePulseTimerRef = useRef<number | null>(null)
  const demoTimersRef = useRef<number[]>([])
  const demoRunIdRef = useRef<number>(0)
  const mountedRef = useRef<boolean>(true)
  const rootRef = useRef<HTMLDivElement | null>(null)

  const recordRecovery = useCallback(
    (
      lostValue: string,
      target: RecoveryCandidate,
      trigger: PendingPrune["trigger"],
      recoveredEl: HTMLElement | null
    ) => {
      const missing = !recoveredEl || !recoveredEl.isConnected
      setRecoveredId(target.value)
      setRecoveryCount((count) => count + 1)
      if (missing) {
        setBodyDropCount((count) => count + 1)
      }
      setLastRecovery({
        lostValue,
        recoveredValue: target.value,
        strategy: target.strategy,
        droppedToBody: missing,
        trigger,
      })
      setActiveFocus({
        role: "treeitem",
        label: target.value,
        isBody: missing,
      })
      selectedRef.current = target.value
      setSelectedValue(target.value)
      treeController.setValue(target.value, { reason: "imperative" })

      queueMicrotask(() => {
        if (!mountedRef.current) return
        const active = document.activeElement
        if (active === document.body || active === document.documentElement) {
          setBodyDropCount((count) => count + 1)
          setActiveFocus(readActiveElement())
        } else {
          setActiveFocus(readActiveElement())
        }
      })

      if (recoveryPulseTimerRef.current !== null) {
        window.clearTimeout(recoveryPulseTimerRef.current)
      }
      recoveryPulseTimerRef.current = window.setTimeout(() => {
        if (!mountedRef.current) return
        setRecoveredId(null)
        recoveryPulseTimerRef.current = null
      }, 2400)
    },
    [treeController]
  )

  const [focusRecovery] = useState(() =>
    createFocusRecovery<{ value: string; parent: string | null }>({
      fallback: (lost) => {
        const pending = pendingPruneRef.current
        if (!pending || pending.removed !== lost.key) {
          return undefined
        }
        const candidate =
          pending.target ??
          computeRecoveryTarget(activeNodesRef.current, lost.key)
        pendingPruneRef.current = null
        if (!candidate) return undefined
        const targetEl = itemElementsRef.current.get(candidate.value) ?? null
        if (targetEl && targetEl.isConnected) {
          recordRecovery(lost.key, candidate, pending.trigger, targetEl)
          return targetEl
        }
        return undefined
      },
    })
  )

  const registerItem = useCallback(
    (value: string, parent: string | null, el: HTMLElement | null) => {
      if (!el) return () => {}
      itemElementsRef.current.set(value, el)
      const unbindRecovery = focusRecovery.bind(el, {
        key: value,
        props: { value, parent },
      })
      return () => {
        if (itemElementsRef.current.get(value) === el) {
          itemElementsRef.current.delete(value)
        }
        unbindRecovery()
      }
    },
    [focusRecovery]
  )

  const clearDemoTimers = useCallback(() => {
    for (const id of demoTimersRef.current) {
      window.clearTimeout(id)
    }
    demoTimersRef.current = []
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      demoRunIdRef.current += 1
      clearDemoTimers()
      if (recoveryPulseTimerRef.current !== null) {
        window.clearTimeout(recoveryPulseTimerRef.current)
      }
      if (migratePulseTimerRef.current !== null) {
        window.clearTimeout(migratePulseTimerRef.current)
      }
    }
  }, [clearDemoTimers])

  useEffect(() => {
    const rootEl = rootRef.current
    if (!rootEl) return
    const syncFocus = () => {
      setActiveFocus(readActiveElement())
    }
    rootEl.addEventListener("focusin", syncFocus)
    return () => {
      rootEl.removeEventListener("focusin", syncFocus)
    }
  }, [])

  const pulseMigrated = useCallback((ids: readonly string[]) => {
    setJustMigratedIds((prev) => Array.from(new Set([...prev, ...ids])))
    if (migratePulseTimerRef.current !== null) {
      window.clearTimeout(migratePulseTimerRef.current)
    }
    migratePulseTimerRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return
      setJustMigratedIds([])
      migratePulseTimerRef.current = null
    }, 1800)
  }, [])

  const applyPatchToSelected = useCallback(() => {
    const target = selectedRef.current
    if (!target) return
    const spec = FILE_SPECS[target]
    if (!spec || spec.deprecated) return
    const currentStatus = statusesRef.current[target]
    if (currentStatus === "migrated") return
    const nextStatuses: Record<string, NodeStatus> = {
      ...statusesRef.current,
      [target]: "migrated",
    }
    statusesRef.current = nextStatuses
    setStatuses(nextStatuses)
    pulseMigrated([target])
    setDemoBeat(`AST patch applied to ${target} (LEGACY → MIGRATED)`)
  }, [pulseMigrated])

  const pruneFileNode = useCallback(
    (targetValue: string, trigger: PendingPrune["trigger"]) => {
      const spec = FILE_SPECS[targetValue]
      if (!spec) {
        setDemoBeat("Select a file node to archive (folders remain mounted)")
        return false
      }
      if (archivedSetRef.current.has(targetValue)) return false

      const candidate = computeRecoveryTarget(activeNodesRef.current, targetValue)
      const targetEl = itemElementsRef.current.get(targetValue) ?? null
      if (targetEl && document.activeElement !== targetEl) {
        targetEl.focus()
      }

      pendingPruneRef.current = {
        removed: targetValue,
        target: candidate,
        trigger,
      }

      const nextArchived = [...Array.from(archivedSetRef.current), targetValue]
      archivedSetRef.current = new Set(nextArchived)
      flushSync(() => {
        setArchivedIds(nextArchived)
      })

      // If Tree's internal recovery moved focus before our fallback ran, align focus to the sibling candidate.
      queueMicrotask(() => {
        if (!mountedRef.current) return
        const pending = pendingPruneRef.current
        if (!pending || pending.removed !== targetValue) return
        pendingPruneRef.current = null
        if (!candidate) return
        const siblingEl = itemElementsRef.current.get(candidate.value) ?? null
        if (siblingEl && siblingEl.isConnected) {
          siblingEl.focus()
          recordRecovery(targetValue, candidate, trigger, siblingEl)
        }
      })

      if (candidate) {
        setDemoBeat(
          `Pruned ${shortFileName(targetValue)} → Focus recovered to ${shortFileName(candidate.value)} (${strategyLabel(candidate.strategy)})`
        )
      }
      return true
    },
    [recordRecovery]
  )

  const handleItemKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>, node: RepoNode) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return
      if (node.kind !== "file") {
        event.preventDefault()
        setDemoBeat(`Folder ${node.label}/ cannot be pruned — select a file`)
        return
      }
      event.preventDefault()
      event.stopPropagation()
      setLastSource("keyboard")
      pruneFileNode(node.value, "keyboard")
    },
    [pruneFileNode]
  )

  const handleRestoreMonorepo = useCallback(
    (silent?: boolean) => {
      demoRunIdRef.current += 1
      clearDemoTimers()
      setDemoPlaying(false)
      pendingPruneRef.current = null

      const freshStatuses = buildInitialStatuses()
      statusesRef.current = freshStatuses
      archivedSetRef.current = new Set()
      selectedRef.current = DEFAULT_SELECTED_FILE

      flushSync(() => {
        setArchivedIds([])
        setStatuses(freshStatuses)
        setExpanded([...INITIAL_EXPANDED])
        setSelectedValue(DEFAULT_SELECTED_FILE)
        setJustMigratedIds([])
        setRecoveredId(null)
        setRecoveryCount(0)
        setBodyDropCount(0)
        setLastRecovery(null)
        setLastAgentBatch(null)
      })
      treeController.setExpanded([...INITIAL_EXPANDED], { reason: "imperative" })
      treeController.setValue(DEFAULT_SELECTED_FILE, { reason: "imperative" })
      setLastSource("user")
      if (!silent) {
        setDemoBeat(
          "Monorepo restored · 3 buried legacy files collapsed inside legacy/adapters/"
        )
      }
    },
    [clearDemoTimers, treeController]
  )

  const runAgentMigrateBatch = useCallback(
    async (options?: { fromDemo?: boolean }): Promise<void> => {
      if (!activeAgent) return
      if (!options?.fromDemo) {
        demoRunIdRef.current += 1
        clearDemoTimers()
        setDemoPlaying(false)
      }

      let targets = BURIED_LEGACY_TARGETS.filter(
        (path) =>
          !archivedSetRef.current.has(path) &&
          statusesRef.current[path] !== "migrated"
      )

      if (targets.length === 0) {
        const nextArchived = Array.from(archivedSetRef.current).filter(
          (id) => !BURIED_LEGACY_TARGETS.includes(id)
        )
        const resetStatuses: Record<string, NodeStatus> = {
          ...statusesRef.current,
        }
        for (const path of BURIED_LEGACY_TARGETS) {
          resetStatuses[path] = "legacy"
        }
        archivedSetRef.current = new Set(nextArchived)
        statusesRef.current = resetStatuses
        const collapsed = treeController
          .getExpanded()
          .filter((id) => id !== "legacy" && id !== "legacy/adapters")
        flushSync(() => {
          setArchivedIds(nextArchived)
          setStatuses(resetStatuses)
        })
        treeController.setExpanded(collapsed, { reason: "imperative" })
        targets = [...BURIED_LEGACY_TARGETS]
      }

      const steps: Array<{ ref: string; action: string; args?: unknown[] }> = [
        { ref: "Monorepo File Tree", action: "expand", args: ["legacy"] },
        {
          ref: "Monorepo File Tree",
          action: "expand",
          args: ["legacy/adapters"],
        },
      ]
      for (const path of targets) {
        steps.push({
          ref: "Monorepo File Tree",
          action: "setValue",
          args: [path],
        })
        steps.push({ ref: "Apply AST Patch", action: "press" })
      }

      const started = performance.now()
      const result = await activeAgent.act({ steps })
      const elapsedMs = Math.max(1, Math.round(performance.now() - started))

      if (!mountedRef.current) return

      if (result.ok) {
        pulseMigrated(targets)
        setLastSource("agent")
        setLastAgentBatch({
          ok: true,
          elapsedMs,
          stepCount: steps.length,
          migratedCount: targets.length,
          summary: `1-call agent.act() expanded legacy/adapters & migrated ${targets.length} buried files in ${elapsedMs}ms`,
        })
        setDemoBeat(
          `Agent batch complete (${elapsedMs}ms) · ${targets.length} buried files flipped LEGACY → MIGRATED`
        )
      } else {
        setLastAgentBatch({
          ok: false,
          elapsedMs,
          stepCount: steps.length,
          migratedCount: 0,
          summary: result.error?.message ?? "Agent batch failed",
        })
      }
    },
    [activeAgent, clearDemoTimers, pulseMigrated, treeController]
  )

  const handleStopDemo = useCallback(() => {
    demoRunIdRef.current += 1
    clearDemoTimers()
    setDemoPlaying(false)
    setDemoBeat("Demo stopped · workspace ready for manual exploration")
  }, [clearDemoTimers])

  const handleToggleDemo = useCallback(() => {
    if (demoPlaying) {
      handleStopDemo()
      return
    }

    handleRestoreMonorepo(true)
    const runId = demoRunIdRef.current + 1
    demoRunIdRef.current = runId
    setDemoPlaying(true)
    setDemoBeat("01/05 · Expanding packages/core/")

    const scheduleBeat = (delayMs: number, fn: () => void) => {
      const id = window.setTimeout(() => {
        if (!mountedRef.current || demoRunIdRef.current !== runId) return
        fn()
      }, delayMs)
      demoTimersRef.current.push(id)
    }

    scheduleBeat(600, () => {
      treeController.expand("packages/core", { reason: "imperative" })
      setDemoBeat("01/05 · Expanded packages/core/ with spring chevron")
    })

    scheduleBeat(1700, () => {
      treeController.setValue("packages/core/router.ts", {
        reason: "imperative",
      })
      treeController.focus("packages/core/router.ts")
      setDemoBeat("02/05 · Inspecting packages/core/router.ts (+14 −9)")
    })

    scheduleBeat(3100, () => {
      setDemoBeat(
        "03/05 · Running 1-call Agent: Migrate 3 Buried Legacy Files…"
      )
      void runAgentMigrateBatch({ fromDemo: true })
    })

    scheduleBeat(5400, () => {
      treeController.setValue(DEPRECATED_PRUNE_TARGET, {
        reason: "imperative",
      })
      treeController.focus(DEPRECATED_PRUNE_TARGET)
      setDemoBeat(
        "04/05 · Locking focus anchor on deprecated legacy/adapters/polyfill.ts"
      )
    })

    scheduleBeat(6700, () => {
      pruneFileNode(DEPRECATED_PRUNE_TARGET, "demo")
    })

    scheduleBeat(8500, () => {
      setDemoPlaying(false)
      setDemoBeat(
        "05/05 · Complete · 3 legacy files migrated, polyfill.ts pruned with 0 body drops"
      )
    })
  }, [
    demoPlaying,
    handleRestoreMonorepo,
    handleStopDemo,
    pruneFileNode,
    runAgentMigrateBatch,
    treeController,
  ])

  const allStats = useMemo(() => {
    let totalFiles = 0
    let legacyRemaining = 0
    let migratedCount = 0
    for (const node of activeNodes) {
      const stats = countFolderStats(node, statuses)
      totalFiles += stats.files
      legacyRemaining += stats.legacy
      migratedCount += stats.migrated
    }
    return { totalFiles, legacyRemaining, migratedCount }
  }, [activeNodes, statuses])

  const selectedNode = useMemo(
    () => (selectedValue ? findNodeInTree(activeNodes, selectedValue) : null),
    [activeNodes, selectedValue]
  )
  const selectedFileSpec =
    selectedNode?.kind === "file" ? FILE_SPECS[selectedNode.value] : undefined
  const selectedFileStatus = selectedFileSpec
    ? (statuses[selectedFileSpec.value] ?? "clean")
    : undefined

  const canApplyPatch = Boolean(
    selectedFileSpec &&
      !selectedFileSpec.deprecated &&
      selectedFileStatus === "legacy"
  )
  const canArchiveSelected = Boolean(selectedFileSpec)

  const breadcrumbSegments = useMemo(
    () => (selectedValue ? selectedValue.split("/") : ["monorepo"]),
    [selectedValue]
  )

  const displayedDiffLines = useMemo(() => {
    if (!selectedFileSpec) return []
    if (
      selectedFileStatus === "migrated" &&
      selectedFileSpec.migratedDiffLines
    ) {
      return selectedFileSpec.migratedDiffLines
    }
    return selectedFileSpec.diffLines
  }, [selectedFileSpec, selectedFileStatus])

  return (
    <div
      ref={rootRef}
      className="demo-agent-tree-refactor"
      data-demo-playing={demoPlaying ? "" : undefined}
    >
      <div className="atr-workspace">
        <header className="atr-header">
          <div className="atr-header-brand">
            <span className="atr-code-badge">{meta.number}</span>
            <div className="atr-title-group">
              <h2 className="atr-title">{meta.title}</h2>
              <div className="atr-branch-meta">
                <span className="atr-branch-dot" aria-hidden="true" />
                <span>main</span>
                <span className="atr-meta-sep" aria-hidden="true">
                  ·
                </span>
                <span>{allStats.totalFiles} files</span>
                <span className="atr-meta-sep" aria-hidden="true">
                  ·
                </span>
                <span
                  className="atr-meta-count"
                  data-state={allStats.legacyRemaining > 0 ? "legacy" : "clean"}
                >
                  {allStats.legacyRemaining} legacy
                </span>
                <span className="atr-meta-sep" aria-hidden="true">
                  ·
                </span>
                <span className="atr-meta-migrated">
                  {allStats.migratedCount}/3 migrated
                </span>
              </div>
            </div>
          </div>

          <div className="atr-header-actions">
            <Button
              className="atr-btn atr-btn-play"
              data-playing={demoPlaying ? "" : undefined}
              onClick={handleToggleDemo}
            >
              <span className="atr-play-glyph" aria-hidden="true">
                {demoPlaying ? "■" : "▶"}
              </span>
              <span>{demoPlaying ? "Stop" : "Play Demo"}</span>
            </Button>

            <Button
              className="atr-btn atr-btn-agent"
              onClick={() => runAgentMigrateBatch()}
            >
              <SparkIcon />
              <span>Agent: Migrate 3 Buried Legacy Files</span>
            </Button>

            <Button
              className="atr-btn atr-btn-secondary"
              onClick={() => handleRestoreMonorepo(false)}
            >
              <ResetIcon />
              <span>Restore Monorepo</span>
            </Button>
          </div>
        </header>

        <div className="atr-status-strip" role="status" aria-live="polite">
          <div className="atr-status-left">
            <span
              className="atr-status-led"
              data-source={lastSource}
              data-playing={demoPlaying ? "" : undefined}
              aria-hidden="true"
            />
            <span className="atr-status-text">{demoBeat}</span>
          </div>
          <div className="atr-kbd-hints" aria-hidden="true">
            <span className="atr-kbd-chip">
              <kbd>↑↓</kbd> Browse
            </span>
            <span className="atr-kbd-chip">
              <kbd>←→</kbd> Fold
            </span>
            <span className="atr-kbd-chip">
              <kbd>A–Z</kbd> Typeahead
            </span>
            <span className="atr-kbd-chip">
              <kbd>Del</kbd> Prune
            </span>
          </div>
        </div>

        <div className="atr-split-grid">
          <section
            className="atr-pane atr-tree-pane"
            aria-label="Monorepo Explorer"
          >
            <div className="atr-pane-bar">
              <div className="atr-pane-heading">
                <span className="atr-eyebrow">EXPLORER</span>
                <span className="atr-pane-caption">
                  @ui-sdk/react/tree · WAI-ARIA
                </span>
              </div>
              <div className="atr-pane-mini-actions">
                <Button
                  className="atr-mini-btn"
                  onClick={() => {
                    treeController.expandAll({ reason: "imperative" })
                    setDemoBeat("Expanded all monorepo directories")
                  }}
                >
                  Expand All
                </Button>
                <Button
                  className="atr-mini-btn"
                  onClick={() => {
                    treeController.collapseAll({ reason: "imperative" })
                    setDemoBeat("Collapsed all monorepo directories")
                  }}
                >
                  Collapse All
                </Button>
              </div>
            </div>

            <div className="atr-tree-scroll">
              <Tree
                aria-label="Monorepo File Tree"
                className="atr-tree"
                items={treeItemData}
                controller={treeController}
                mode="single"
                activation="automatic"
                defaultExpanded={initialExpanded}
                onExpandedChange={(nextExpanded, details) => {
                  setExpanded(nextExpanded)
                  setLastSource(details.source)
                }}
                defaultValue={DEFAULT_SELECTED_FILE}
                onValueChange={(nextValue, details) => {
                  const val = typeof nextValue === "string" ? nextValue : null
                  selectedRef.current = val
                  setSelectedValue(val)
                  setLastSource(details.source)
                  if (val && details.source === "keyboard") {
                    setDemoBeat(`Focused ${val}`)
                  }
                }}
                onHighlight={(val) => {
                  setActiveFocus({
                    role: "treeitem",
                    label: val,
                    isBody: false,
                  })
                }}
              >
                {activeNodes.map((node) => (
                  <RepoTreeBranch
                    key={node.value}
                    node={node}
                    statuses={statuses}
                    recoveredId={recoveredId}
                    justMigratedSet={justMigratedSet}
                    registerItem={registerItem}
                    onItemKeyDown={handleItemKeyDown}
                  />
                ))}
              </Tree>
            </div>

            <footer className="atr-tree-footer">
              <span className="atr-tree-footer-stat">
                Expanded: <strong>{expanded.length}</strong> dirs
              </span>
              <span className="atr-tree-footer-stat">
                Pruned: <strong>{archivedIds.length}</strong> files
              </span>
            </footer>
          </section>

          <div className="atr-right-column">
            <section
              className="atr-pane atr-inspector-pane"
              aria-label="File AST and Patch Inspector"
            >
              <div className="atr-pane-bar">
                <div className="atr-breadcrumb">
                  {breadcrumbSegments.map((seg, idx) => (
                    <span key={`${seg}-${idx}`} className="atr-crumb-wrap">
                      {idx > 0 && (
                        <span className="atr-crumb-sep" aria-hidden="true">
                          /
                        </span>
                      )}
                      <span
                        className="atr-crumb"
                        data-last={
                          idx === breadcrumbSegments.length - 1 ? "" : undefined
                        }
                      >
                        {seg}
                      </span>
                    </span>
                  ))}
                </div>

                <div className="atr-inspector-badges">
                  {selectedFileSpec && (
                    <>
                      <span
                        className="atr-file-tag"
                        data-tag={selectedFileSpec.tag}
                      >
                        {selectedFileSpec.tag}
                      </span>
                      {selectedFileStatus === "legacy" && (
                        <span className="atr-pill atr-pill-legacy">
                          {selectedFileSpec.deprecated
                            ? "DEPRECATED"
                            : "LEGACY"}
                        </span>
                      )}
                      {selectedFileStatus === "migrated" && (
                        <span className="atr-pill atr-pill-migrated">
                          MIGRATED
                        </span>
                      )}
                      {selectedFileStatus === "clean" && (
                        <span className="atr-pill atr-pill-clean">CLEAN</span>
                      )}
                      <span className="atr-diff-chip">
                        <span className="atr-diff-add">
                          +{selectedFileSpec.additions}
                        </span>
                        <span className="atr-diff-del">
                          −{selectedFileSpec.deletions}
                        </span>
                      </span>
                    </>
                  )}
                </div>
              </div>

              {selectedFileSpec ? (
                <div className="atr-inspector-body">
                  <div className="atr-ast-overview">
                    <p className="atr-ast-summary">
                      {selectedFileStatus === "migrated" &&
                      selectedFileSpec.migratedSummary
                        ? selectedFileSpec.migratedSummary
                        : selectedFileSpec.astSummary}
                    </p>
                    <div className="atr-symbol-row">
                      <span className="atr-ast-count">
                        {selectedFileSpec.astNodeCount} AST nodes
                      </span>
                      {selectedFileSpec.symbols.map((sym) => (
                        <span key={sym.name} className="atr-symbol-chip">
                          <span className="atr-symbol-kind">{sym.kind}</span>
                          <span className="atr-symbol-name">{sym.name}</span>
                          <span className="atr-symbol-range">{sym.range}</span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <DiffCodeView
                    lines={displayedDiffLines}
                    filePath={selectedFileSpec.value}
                    migrated={selectedFileStatus === "migrated"}
                  />

                  <div className="atr-inspector-actions">
                    <Button
                      className="atr-btn atr-btn-patch"
                      data-available={canApplyPatch ? "" : undefined}
                      onClick={applyPatchToSelected}
                    >
                      Apply AST Patch
                    </Button>

                    <Button
                      className="atr-btn atr-btn-archive"
                      disabled={!canArchiveSelected}
                      onClick={() => {
                        if (!selectedRef.current) return
                        setLastSource("user")
                        pruneFileNode(selectedRef.current, "button")
                      }}
                    >
                      <ArchiveIcon />
                      <span>Archive Selected File</span>
                    </Button>

                    <span className="atr-inspector-tip">
                      {selectedFileSpec.deprecated
                        ? "Zero importers · prune to watch Focus Recovery lock onto next sibling"
                        : selectedFileStatus === "migrated"
                          ? "AST rewrite verified · try pruning with Delete to test Focus Recovery"
                          : "Focus this row and press Delete or click Archive Selected File"}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="atr-folder-inspector">
                  <div className="atr-folder-inspector-card">
                    <span className="atr-eyebrow">DIRECTORY NODE</span>
                    <h3 className="atr-folder-heading">
                      {selectedNode ? `${selectedNode.value}/` : "Monorepo Root"}
                    </h3>
                    <p className="atr-ast-summary">
                      Press <kbd>→</kbd> to expand this folder and enter its
                      first child file, or jump straight to a nested target.
                    </p>
                    {selectedNode?.kind === "folder" && (
                      <div className="atr-folder-children-chips">
                        {(selectedNode.children ?? []).map((child) => (
                          <Button
                            key={child.value}
                            className="atr-mini-btn"
                            onClick={() => {
                              treeController.setValue(child.value, {
                                reason: "imperative",
                              })
                              treeController.reveal(child.value)
                            }}
                          >
                            Open {child.label}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="atr-inspector-actions">
                    <Button
                      className="atr-btn atr-btn-patch"
                      onClick={applyPatchToSelected}
                    >
                      Apply AST Patch
                    </Button>
                    <Button
                      className="atr-btn atr-btn-archive"
                      disabled
                      onClick={() => {}}
                    >
                      <ArchiveIcon />
                      <span>Archive Selected File</span>
                    </Button>
                  </div>
                </div>
              )}
            </section>

            <section
              className="atr-pane atr-telemetry-pane"
              aria-label="Focus Anchor Telemetry"
            >
              <div className="atr-pane-bar">
                <div className="atr-pane-heading">
                  <span className="atr-eyebrow">FOCUS ANCHOR TELEMETRY</span>
                  <span className="atr-pane-caption">createFocusRecovery</span>
                </div>
                <span
                  className="atr-health-pill"
                  data-healthy={bodyDropCount === 0 ? "" : undefined}
                >
                  {bodyDropCount === 0
                    ? "0 BODY DROPS · LOCKED"
                    : `${bodyDropCount} BODY DROPS`}
                </span>
              </div>

              <div className="atr-telemetry-grid">
                <div className="atr-metric-card">
                  <span className="atr-metric-label">DOM activeElement</span>
                  <span
                    className="atr-metric-value"
                    data-alert={activeFocus.isBody ? "" : undefined}
                  >
                    {activeFocus.role}
                  </span>
                  <span className="atr-metric-sub">{activeFocus.label}</span>
                </div>

                <div className="atr-metric-card" data-highlight={lastRecovery ? "" : undefined}>
                  <span className="atr-metric-label">Last Focus Recovery</span>
                  {lastRecovery ? (
                    <>
                      <span className="atr-metric-hop">
                        <span className="atr-hop-lost">
                          {shortFileName(lastRecovery.lostValue)}
                        </span>
                        <span className="atr-hop-arrow" aria-hidden="true">
                          →
                        </span>
                        <span className="atr-hop-found">
                          {shortFileName(lastRecovery.recoveredValue)}
                        </span>
                      </span>
                      <span className="atr-metric-sub">
                        {strategyLabel(lastRecovery.strategy)} · via{" "}
                        {lastRecovery.trigger}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="atr-metric-value">Armed</span>
                      <span className="atr-metric-sub">
                        Prune any focused file to prove zero body drop
                      </span>
                    </>
                  )}
                </div>

                <div className="atr-metric-card">
                  <span className="atr-metric-label">Recovery Ledger</span>
                  <span className="atr-metric-value">
                    {recoveryCount} {recoveryCount === 1 ? "hop" : "hops"} ·{" "}
                    {bodyDropCount} drops
                  </span>
                  <span className="atr-metric-sub">
                    Migrated {allStats.migratedCount}/3 · Pruned{" "}
                    {archivedIds.length}
                  </span>
                </div>
              </div>

              <div
                className="atr-agent-proof"
                data-ok={lastAgentBatch?.ok ? "" : undefined}
              >
                <span className="atr-proof-tag">AGENT.ACT()</span>
                <span className="atr-proof-text">
                  {lastAgentBatch
                    ? lastAgentBatch.summary
                    : "Click Agent: Migrate 3 Buried Legacy Files to execute 1 batch across collapsed legacy/adapters/"}
                </span>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
