"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  createHistory,
  stageChanges,
  type HistoryEntry,
} from "@ui-sdk/react/history"
import { withSource } from "@ui-sdk/react/observe"
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react"
import {
  INITIAL_PR_DAG,
  SPLIT_BUCKET_ID,
  canReparentPR,
  cloneDag,
  computeAgentOptimizationPlan,
  computeDagStats,
  computeFallbackLayout,
  deriveSplitBranchName,
  findNode,
  getChildren,
  getRootNode,
  isDescendant,
  makeFileKey,
  replayOperations,
  type DagOperation,
  type DagOperationInput,
  type PrDagState,
  type PrNode,
} from "./data"
import {
  PrDag,
  PrDagCard,
  PrDagFileList,
  PrDagFilePill,
  PrDagSplitZone,
} from "./parts"
import {
  createPrDagController,
  type PrDagValueChangeDetails,
} from "./pr-dag"
import "./styles.css"

export const meta = {
  id: "13-pr-dag",
  number: "S3",
  title: "Stacked PR · Branching DAG",
  subtitle:
    "Horizontal branching Pull Request tree with pointer drag-and-drop to chain serially, fork parallel tracks, or peel individual file pills into brand-new stacked child PRs.",
  inspiredBy: "GitButler · Graphite DAG · Figma Flows",
  uiSdkBehaviors: [
    "createTransfer",
    "createUndoStack",
    "createRovingFocus",
    "createFocusRecovery",
    "stageChanges",
    "undoSource",
  ],
  agentHighlight:
    "Preview fat-PR file extraction + parallel fork via stageChanges() before Commit/Discard, or mutate the DAG in 1 agent.act() call and selectively roll back ONLY AI graph changes with undoSource('agent').",
} as const

type ActiveDrag =
  | {
      kind: "pr"
      prId: string
      label: string
    }
  | {
      kind: "file"
      prId: string
      fileName: string
      previewBranch: string
      previewNumber: number
    }

type DropTarget =
  | { kind: "pr-chain"; targetPrId: string }
  | { kind: "pr-fork"; targetPrId: string }
  | { kind: "file-move"; targetPrId: string }
  | { kind: "file-split" }
  | { kind: "cycle-blocked"; targetPrId: string; reason: string }

type EdgeGeometry = {
  id: string
  d: string
  x1: number
  y1: number
  x2: number
  y2: number
  status: PrNode["status"]
  staged: boolean
}

type StagedSession = {
  summary: string
  addedPrIds: readonly string[]
  movedPrIds: readonly string[]
  ops: readonly DagOperationInput[]
  revert: () => Promise<unknown>
}

type ProvenanceRecord = DagOperation & {
  reverted?: boolean
}

type StatusBanner = {
  text: string
  tone: "idle" | "ready" | "agent" | "error"
}

type DemoStepInfo = {
  readonly index: number
  readonly total: number
  readonly label: string
}

const DRAG_THRESHOLD_PX = 5

function dropTargetEqual(a: DropTarget | null, b: DropTarget | null): boolean {
  if (a === b) return true
  if (!a || !b || a.kind !== b.kind) return false
  if (a.kind === "file-split") return true
  if (a.kind === "cycle-blocked" && b.kind === "cycle-blocked") {
    return a.targetPrId === b.targetPrId
  }
  if ("targetPrId" in a && "targetPrId" in b) {
    return a.targetPrId === b.targetPrId
  }
  return false
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [controller] = useState(() => createPrDagController())
  const [dag, setDag] = useState<PrDagState>(() => cloneDag(INITIAL_PR_DAG))
  const [selectedPrId, setSelectedPrId] = useState<string | null>("pr-301")
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null)
  const [hoverTarget, setHoverTarget] = useState<DropTarget | null>(null)
  const [stagedSession, setStagedSession] = useState<StagedSession | null>(null)
  const [provenance, setProvenance] = useState<ProvenanceRecord[]>([])
  const [historyEntries, setHistoryEntries] = useState<readonly HistoryEntry[]>(
    []
  )
  const [logOpen, setLogOpen] = useState(false)
  const [status, setStatus] = useState<StatusBanner>({
    text: "Drag any non-root PR onto another to Chain or Fork · Drag any file pill onto Split Zone to extract a child PR.",
    tone: "idle",
  })
  const [isPlaying, setIsPlaying] = useState(false)
  const [demoStep, setDemoStep] = useState<DemoStepInfo | null>(null)
  const [demoFlightFile, setDemoFlightFile] = useState<string | null>(null)
  const [demoSplitZoneActive, setDemoSplitZoneActive] = useState(false)
  const [demoFlightActive, setDemoFlightActive] = useState(false)

  const [edges, setEdges] = useState<EdgeGeometry[]>([])
  const [stageBox, setStageBox] = useState({ width: 920, height: 360 })

  const dagRef = useRef(dag)
  dagRef.current = dag
  const rootRegionRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const ghostRef = useRef<HTMLDivElement | null>(null)
  const flightPillRef = useRef<HTMLDivElement | null>(null)
  const cardElsRef = useRef(new Map<string, HTMLElement>())
  const historyRef = useRef<ReturnType<typeof createHistory> | null>(null)
  const stagedRef = useRef<StagedSession | null>(null)
  const stagedActionRef = useRef(false)
  const restoringRef = useRef(false)
  const opSeqRef = useRef(0)
  const activeDragCleanupRef = useRef<(() => void) | null>(null)
  const activeDragRef = useRef<ActiveDrag | null>(null)
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null)
  const hoverTargetRef = useRef<DropTarget | null>(null)
  const provenanceRef = useRef<ProvenanceRecord[]>(provenance)
  provenanceRef.current = provenance
  const demoAbortRef = useRef<AbortController | null>(null)
  const demoTimersRef = useRef<Set<number>>(new Set())
  const demoRafRef = useRef<number | null>(null)

  useEffect(() => {
    const history = createHistory(agent, {
      within: () => rootRegionRef.current,
      keys: ["value"],
      coalesce: false,
    })
    historyRef.current = history
    const sync = () => setHistoryEntries([...history.entries()])
    sync()
    const unsubscribe = history.subscribe(sync)
    return () => {
      unsubscribe()
      history.destroy()
      historyRef.current = null
    }
  }, [agent])

  const stopDemoPlayback = useCallback((statusText?: string) => {
    const activeController = demoAbortRef.current
    demoAbortRef.current = null
    if (activeController && !activeController.signal.aborted) {
      activeController.abort()
    }
    for (const timerId of demoTimersRef.current) {
      window.clearTimeout(timerId)
    }
    demoTimersRef.current.clear()
    if (demoRafRef.current !== null) {
      window.cancelAnimationFrame(demoRafRef.current)
      demoRafRef.current = null
    }
    const flightEl = flightPillRef.current
    if (flightEl) {
      flightEl.style.removeProperty("--flight-x")
      flightEl.style.removeProperty("--flight-y")
    }
    setIsPlaying(false)
    setDemoStep(null)
    setDemoFlightFile(null)
    setDemoSplitZoneActive(false)
    setDemoFlightActive(false)
    if (statusText) {
      setStatus({ text: statusText, tone: "idle" })
    }
  }, [])

  useEffect(() => {
    return () => {
      activeDragCleanupRef.current?.()
      stopDemoPlayback()
    }
  }, [stopDemoPlayback])

  const registerCardEl = useCallback(
    (prId: string) => (el: HTMLElement | null) => {
      if (el) {
        cardElsRef.current.set(prId, el)
      } else {
        cardElsRef.current.delete(prId)
      }
    },
    []
  )

  const recomputeConnectors = useCallback(() => {
    const canvasEl = canvasRef.current
    const current = dagRef.current
    const fallback = computeFallbackLayout(current)
    const canvasRect = canvasEl?.getBoundingClientRect()
    const hasMeasuredStage =
      Boolean(canvasRect) &&
      (canvasRect?.width ?? 0) > 10 &&
      (canvasRect?.height ?? 0) > 10

    const nextEdges: EdgeGeometry[] = []
    let maxW = hasMeasuredStage ? canvasRect!.width : 900
    let maxH = hasMeasuredStage ? canvasRect!.height : 340

    const stagedIds = new Set([
      ...(stagedRef.current?.addedPrIds ?? []),
      ...(stagedRef.current?.movedPrIds ?? []),
    ])

    for (const node of current.nodes) {
      if (!node.parentId) continue
      const parentEl = cardElsRef.current.get(node.parentId)
      const childEl = cardElsRef.current.get(node.id)
      const pRect = parentEl?.getBoundingClientRect()
      const cRect = childEl?.getBoundingClientRect()
      const measured =
        hasMeasuredStage &&
        pRect &&
        cRect &&
        pRect.width > 0 &&
        cRect.width > 0

      let x1: number
      let y1: number
      let x2: number
      let y2: number

      if (measured && canvasRect) {
        const rtlFlow = pRect.left > cRect.left
        x1 = (rtlFlow ? pRect.left : pRect.right) - canvasRect.left
        y1 = pRect.top + pRect.height / 2 - canvasRect.top
        x2 = (rtlFlow ? cRect.right : cRect.left) - canvasRect.left
        y2 = cRect.top + cRect.height / 2 - canvasRect.top
      } else {
        const pf = fallback.get(node.parentId)
        const cf = fallback.get(node.id)
        if (!pf || !cf) continue
        x1 = pf.x + pf.width
        y1 = pf.y + pf.height / 2
        x2 = cf.x
        y2 = cf.y + cf.height / 2
        maxW = Math.max(maxW, cf.x + cf.width + 32)
        maxH = Math.max(maxH, cf.y + cf.height + 32)
      }

      const dx = x2 - x1
      const c1x = x1 + dx * 0.52
      const c2x = x2 - dx * 0.52
      const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${c1x.toFixed(1)} ${y1.toFixed(1)}, ${c2x.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`

      nextEdges.push({
        id: `${node.parentId}->${node.id}`,
        d,
        x1,
        y1,
        x2,
        y2,
        status: node.status,
        staged: stagedIds.has(node.id),
      })
    }

    setStageBox({
      width: Math.max(1, Math.round(maxW)),
      height: Math.max(1, Math.round(maxH)),
    })
    setEdges(nextEdges)
  }, [])

  useLayoutEffect(() => {
    recomputeConnectors()
    const canvasEl = canvasRef.current
    if (!canvasEl || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(() => recomputeConnectors())
    observer.observe(canvasEl)
    return () => observer.disconnect()
  }, [dag, stagedSession, recomputeConnectors])

  const appendProvenance = useCallback((op: DagOperationInput) => {
    opSeqRef.current += 1
    const entry: ProvenanceRecord = {
      ...op,
      id: `op-${opSeqRef.current}`,
    }
    setProvenance((prev) => [...prev, entry])
  }, [])

  const handleDagChange = useCallback(
    (next: PrDagState, details: PrDagValueChangeDetails) => {
      dagRef.current = next
      setDag(next)

      if (restoringRef.current || stagedActionRef.current) {
        return
      }

      if (details.reason === "reset") {
        setProvenance([])
        setStatus({
          text: "Reset PR DAG to clean branching baseline.",
          tone: "idle",
        })
        return
      }

      const src: "agent" | "human" =
        details.source === "agent" ? "agent" : "human"

      if (details.operation) {
        appendProvenance({
          ...details.operation,
          source: src,
        })
        setStatus({
          text: details.operation.summary,
          tone: src === "agent" ? "agent" : "ready",
        })
      }
    },
    [appendProvenance]
  )

  const resolveDropTarget = useCallback(
    (drag: ActiveDrag, clientX: number, clientY: number): DropTarget | null => {
      const container = stageRef.current
      if (!container) return null

      const classifyElement = (el: HTMLElement | null): DropTarget | null => {
        if (!el) return null
        const dropEl = el.closest("[data-drop-kind]") as HTMLElement | null
        if (!dropEl) return null
        const dropKind = dropEl.getAttribute("data-drop-kind")
        const targetPrId = dropEl.getAttribute("data-target-pr") ?? ""

        if (drag.kind === "pr") {
          if (dropKind === "pr-chain" && targetPrId) {
            const check = canReparentPR(
              dagRef.current,
              drag.prId,
              targetPrId,
              "chain"
            )
            return check.ok
              ? { kind: "pr-chain", targetPrId }
              : { kind: "cycle-blocked", targetPrId, reason: check.reason }
          }
          if (dropKind === "pr-fork" && targetPrId) {
            const check = canReparentPR(
              dagRef.current,
              drag.prId,
              targetPrId,
              "fork"
            )
            return check.ok
              ? { kind: "pr-fork", targetPrId }
              : { kind: "cycle-blocked", targetPrId, reason: check.reason }
          }
          if (dropKind === "pr-card-target" && targetPrId) {
            const checkFork = canReparentPR(
              dagRef.current,
              drag.prId,
              targetPrId,
              "fork"
            )
            if (checkFork.ok) return { kind: "pr-fork", targetPrId }
            const checkChain = canReparentPR(
              dagRef.current,
              drag.prId,
              targetPrId,
              "chain"
            )
            if (checkChain.ok) return { kind: "pr-chain", targetPrId }
            return {
              kind: "cycle-blocked",
              targetPrId,
              reason: checkFork.reason,
            }
          }
        }

        if (drag.kind === "file") {
          if (dropKind === "file-split") {
            return { kind: "file-split" }
          }
          if (
            (dropKind === "file-move" || dropKind === "pr-card-target") &&
            targetPrId &&
            targetPrId !== drag.prId
          ) {
            return { kind: "file-move", targetPrId }
          }
        }

        return null
      }

      // Prefer exact bounding-rect hit testing so pointer capture never obscures the hovered zone.
      const candidates = Array.from(
        container.querySelectorAll<HTMLElement>("[data-drop-kind]")
      )
      const rectHits: { el: HTMLElement; area: number; priority: number }[] = []

      for (const candidate of candidates) {
        const rect = candidate.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) continue
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          const dk = candidate.getAttribute("data-drop-kind") ?? ""
          const priority =
            dk === "pr-chain" ||
            dk === "pr-fork" ||
            dk === "file-split" ||
            dk === "file-move"
              ? 2
              : 1
          rectHits.push({
            el: candidate,
            area: rect.width * rect.height,
            priority,
          })
        }
      }

      if (rectHits.length > 0) {
        rectHits.sort((a, b) =>
          b.priority !== a.priority ? b.priority - a.priority : a.area - b.area
        )
        for (const hit of rectHits) {
          const matched = classifyElement(hit.el)
          if (matched) return matched
        }
      }

      if (typeof document.elementsFromPoint === "function") {
        const stack = document.elementsFromPoint(clientX, clientY)
        for (const node of stack) {
          if (node instanceof HTMLElement) {
            const matched = classifyElement(node)
            if (matched) return matched
          }
        }
      }

      if (typeof document.elementFromPoint === "function") {
        const top = document.elementFromPoint(clientX, clientY)
        if (top instanceof HTMLElement) {
          return classifyElement(top)
        }
      }

      return null
    },
    []
  )

  const parkGhost = useCallback(() => {
    const ghost = ghostRef.current
    if (!ghost) return
    ghost.style.setProperty("--ghost-x", "-9999px")
    ghost.style.setProperty("--ghost-y", "-9999px")
  }, [])

  const updateGhostPosition = useCallback((x: number, y: number) => {
    const ghost = ghostRef.current
    if (!ghost) return
    ghost.style.setProperty("--ghost-x", `${Math.round(x + 14)}px`)
    ghost.style.setProperty("--ghost-y", `${Math.round(y + 14)}px`)
  }, [])

  const startPointerDrag = useCallback(
    (event: ReactPointerEvent<HTMLElement>, drag: ActiveDrag) => {
      if (event.button !== 0 && event.pointerType === "mouse") return
      if (demoAbortRef.current) {
        stopDemoPlayback("Demo paused by manual drag.")
      }
      if (stagedRef.current) return

      activeDragCleanupRef.current?.()

      const captureEl = event.currentTarget
      const pointerId = event.pointerId
      const startX = event.clientX
      const startY = event.clientY
      let started = false
      let finished = false

      const cleanup = () => {
        if (finished) return
        finished = true
        window.removeEventListener("pointermove", onPointerMove)
        window.removeEventListener("pointerup", onPointerUp)
        window.removeEventListener("pointercancel", onCancel)
        window.removeEventListener("keydown", onKeyDown, true)
        captureEl.removeEventListener("lostpointercapture", onCancel)
        try {
          if (captureEl.hasPointerCapture?.(pointerId)) {
            captureEl.releasePointerCapture(pointerId)
          }
        } catch {
          // Pointer capture may already be released or unsupported in synthetic environments.
        }
        activeDragCleanupRef.current = null
        activeDragRef.current = null
        lastPointerRef.current = null
        hoverTargetRef.current = null
        setActiveDrag(null)
        setHoverTarget(null)
        parkGhost()
      }

      const setHoverIfChanged = (next: DropTarget | null) => {
        if (!dropTargetEqual(hoverTargetRef.current, next)) {
          hoverTargetRef.current = next
          setHoverTarget(next)
        }
      }

      const onPointerMove = (moveEvent: PointerEvent) => {
        if (finished) return
        const dx = moveEvent.clientX - startX
        const dy = moveEvent.clientY - startY

        if (!started) {
          if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
          started = true
          try {
            captureEl.setPointerCapture(pointerId)
          } catch {
            // Synthetic pointer events in tests or detached nodes may refuse pointer capture.
          }
          activeDragRef.current = drag
          setActiveDrag(drag)
        }

        lastPointerRef.current = { x: moveEvent.clientX, y: moveEvent.clientY }
        updateGhostPosition(moveEvent.clientX, moveEvent.clientY)
        const target = resolveDropTarget(
          drag,
          moveEvent.clientX,
          moveEvent.clientY
        )
        setHoverIfChanged(target)
      }

      const onCancel = () => {
        const wasStarted = started
        cleanup()
        if (wasStarted) {
          setStatus({ text: "Drag canceled.", tone: "idle" })
        }
      }

      const onKeyDown = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key === "Escape") {
          keyEvent.preventDefault()
          keyEvent.stopPropagation()
          onCancel()
        }
      }

      const onPointerUp = (upEvent: PointerEvent) => {
        if (finished) return
        const wasStarted = started
        const liveTarget = wasStarted
          ? resolveDropTarget(drag, upEvent.clientX, upEvent.clientY) ??
            hoverTargetRef.current
          : null

        cleanup()

        if (!wasStarted) {
          if (drag.kind === "pr") {
            withSource("mouse", () =>
              controller.selectPR(drag.prId, "press", upEvent)
            )
          }
          return
        }

        if (!liveTarget) {
          setStatus({ text: "Dropped outside a valid target.", tone: "idle" })
          return
        }

        if (liveTarget.kind === "cycle-blocked") {
          setStatus({ text: liveTarget.reason, tone: "error" })
          return
        }

        try {
          withSource("mouse", () => {
            if (drag.kind === "pr" && liveTarget.kind === "pr-chain") {
              controller.reparentPR(
                drag.prId,
                liveTarget.targetPrId,
                "chain",
                upEvent,
                "human"
              )
            } else if (drag.kind === "pr" && liveTarget.kind === "pr-fork") {
              controller.reparentPR(
                drag.prId,
                liveTarget.targetPrId,
                "fork",
                upEvent,
                "human"
              )
            } else if (drag.kind === "file" && liveTarget.kind === "file-split") {
              controller.splitFileToPR(
                drag.prId,
                drag.fileName,
                undefined,
                upEvent,
                "human"
              )
            } else if (drag.kind === "file" && liveTarget.kind === "file-move") {
              controller.moveFileBetweenPRs(
                drag.prId,
                liveTarget.targetPrId,
                drag.fileName,
                upEvent,
                "human"
              )
            }
          })
        } catch (err) {
          const message =
            err instanceof Error ? err.message : "Could not complete drop."
          setStatus({ text: message, tone: "error" })
        }
      }

      activeDragCleanupRef.current = cleanup
      window.addEventListener("pointermove", onPointerMove)
      window.addEventListener("pointerup", onPointerUp)
      window.addEventListener("pointercancel", onCancel)
      window.addEventListener("keydown", onKeyDown, true)
      captureEl.addEventListener("lostpointercapture", onCancel)
    },
    [
      controller,
      parkGhost,
      resolveDropTarget,
      stopDemoPlayback,
      updateGhostPosition,
    ]
  )

  useLayoutEffect(() => {
    if (!activeDrag || !lastPointerRef.current) return
    const { x, y } = lastPointerRef.current
    const refined = resolveDropTarget(activeDrag, x, y)
    if (!dropTargetEqual(hoverTargetRef.current, refined)) {
      hoverTargetRef.current = refined
      setHoverTarget(refined)
    }
  }, [activeDrag, resolveDropTarget])

  const waitDemoMs = useCallback((ms: number, signal: AbortSignal) => {
    return new Promise<boolean>((resolve) => {
      if (signal.aborted) {
        resolve(false)
        return
      }
      const onAbort = () => {
        window.clearTimeout(timerId)
        demoTimersRef.current.delete(timerId)
        resolve(false)
      }
      const timerId = window.setTimeout(() => {
        demoTimersRef.current.delete(timerId)
        signal.removeEventListener("abort", onAbort)
        resolve(!signal.aborted)
      }, ms)
      demoTimersRef.current.add(timerId)
      signal.addEventListener("abort", onAbort, { once: true })
    })
  }, [])

  const animateDemoFileFlight = useCallback(
    (durationMs: number, signal: AbortSignal) => {
      return new Promise<boolean>((resolve) => {
        if (signal.aborted) {
          resolve(false)
          return
        }
        const stageEl = stageRef.current
        const flightEl = flightPillRef.current
        const sourceEl = stageEl?.querySelector<HTMLElement>(
          '[data-slot="pr-dag-file"][data-file-name="Avatar.tsx"]'
        )
        const splitEl = stageEl?.querySelector<HTMLElement>(
          '[data-drop-kind="file-split"]'
        )

        const stageRect = stageEl?.getBoundingClientRect()
        const sourceRect = sourceEl?.getBoundingClientRect()
        const splitRect = splitEl?.getBoundingClientRect()
        const scrollLeft = stageEl?.scrollLeft ?? 0

        const hasGeometry =
          stageRect &&
          sourceRect &&
          splitRect &&
          stageRect.width > 10 &&
          sourceRect.width > 10 &&
          splitRect.width > 10

        const fromX = hasGeometry
          ? sourceRect.left - stageRect.left + scrollLeft
          : 360
        const fromY = hasGeometry ? sourceRect.top - stageRect.top : 112
        const toX = hasGeometry
          ? splitRect.left - stageRect.left + scrollLeft + splitRect.width / 2 - 64
          : 760
        const toY = hasGeometry
          ? splitRect.top - stageRect.top + splitRect.height / 2 - 18
          : 170

        if (flightEl) {
          flightEl.style.setProperty("--flight-x", `${fromX.toFixed(1)}px`)
          flightEl.style.setProperty("--flight-y", `${fromY.toFixed(1)}px`)
        }

        let startTs: number | null = null
        let settled = false

        const finish = (completed: boolean) => {
          if (settled) return
          settled = true
          if (demoRafRef.current !== null) {
            window.cancelAnimationFrame(demoRafRef.current)
            demoRafRef.current = null
          }
          signal.removeEventListener("abort", onAbort)
          if (flightPillRef.current) {
            flightPillRef.current.style.removeProperty("--flight-x")
            flightPillRef.current.style.removeProperty("--flight-y")
          }
          resolve(completed)
        }

        const onAbort = () => finish(false)
        signal.addEventListener("abort", onAbort, { once: true })

        const tick = (ts: number) => {
          if (signal.aborted) {
            finish(false)
            return
          }
          if (startTs === null) startTs = ts
          const t = Math.min(1, Math.max(0, (ts - startTs) / Math.max(1, durationMs)))
          const eased = 1 - Math.pow(1 - t, 3)
          const arcLift = -Math.sin(t * Math.PI) * 28
          const x = fromX + (toX - fromX) * eased
          const y = fromY + (toY - fromY) * eased + arcLift
          const el = flightPillRef.current
          if (el) {
            el.style.setProperty("--flight-x", `${x.toFixed(1)}px`)
            el.style.setProperty("--flight-y", `${y.toFixed(1)}px`)
          }
          if (t >= 1) {
            finish(true)
          } else {
            demoRafRef.current = window.requestAnimationFrame(tick)
          }
        }

        demoRafRef.current = window.requestAnimationFrame(tick)
      })
    },
    []
  )

  const stageAgentSplitAndParallelize = useCallback(async () => {
    if (stagedRef.current) {
      stagedActionRef.current = true
      try {
        await stagedRef.current.revert()
      } finally {
        stagedActionRef.current = false
      }
      stagedRef.current = null
      setStagedSession(null)
    }

    const plan = computeAgentOptimizationPlan(dagRef.current)
    if (!plan) {
      setStatus({
        text: "All PRs are already lean and parallelized.",
        tone: "ready",
      })
      return false
    }

    stagedActionRef.current = true
    try {
      const staged = await stageChanges(agent, [
        { ref: "Stacked PR Branching DAG", value: plan.nextDag },
      ])
      if (staged.applied.length === 0) {
        setStatus({
          text: "Could not stage AI optimization preview.",
          tone: "error",
        })
        return false
      }
      const session: StagedSession = {
        summary: plan.summary,
        addedPrIds: plan.addedPrIds,
        movedPrIds: plan.movedPrIds,
        ops: plan.ops,
        revert: staged.revert,
      }
      stagedRef.current = session
      setStagedSession(session)
      setStatus({
        text: `Staged preview: ${plan.summary} — review highlighted PRs, then Commit or Discard.`,
        tone: "agent",
      })
      return true
    } finally {
      stagedActionRef.current = false
    }
  }, [agent])

  const previewAgentSplitAndParallelize = useCallback(async () => {
    if (demoAbortRef.current) stopDemoPlayback()
    await stageAgentSplitAndParallelize()
  }, [stageAgentSplitAndParallelize, stopDemoPlayback])

  const commitStagedPreviewInternal = useCallback(() => {
    const session = stagedRef.current
    if (!session) return false
    stagedRef.current = null
    setStagedSession(null)
    for (const op of session.ops) {
      appendProvenance(op)
    }
    setStatus({
      text: `Committed AI plan: ${session.summary}.`,
      tone: "agent",
    })
    return true
  }, [appendProvenance])

  const commitStagedPreview = useCallback(() => {
    if (demoAbortRef.current) stopDemoPlayback()
    commitStagedPreviewInternal()
  }, [commitStagedPreviewInternal, stopDemoPlayback])

  const discardStagedPreview = useCallback(async () => {
    if (demoAbortRef.current) stopDemoPlayback()
    const session = stagedRef.current
    if (!session) return
    stagedRef.current = null
    setStagedSession(null)
    stagedActionRef.current = true
    try {
      await session.revert()
    } finally {
      stagedActionRef.current = false
    }
    setStatus({
      text: "Discarded staged AI split & parallelization preview.",
      tone: "idle",
    })
  }, [stopDemoPlayback])

  const runUndoAgentOnly = useCallback(async () => {
    if (demoAbortRef.current) stopDemoPlayback()
    if (stagedRef.current) {
      await discardStagedPreview()
      return
    }

    const history = historyRef.current
    const currentProv = provenanceRef.current
    const activeAgentProv = currentProv.filter(
      (entry) => entry.source === "agent" && !entry.reverted
    )
    const lastAgentIdx = currentProv.reduce(
      (acc, entry, idx) =>
        entry.source === "agent" && !entry.reverted ? idx : acc,
      -1
    )
    const hasPostAgentHuman =
      lastAgentIdx >= 0 &&
      currentProv
        .slice(lastAgentIdx + 1)
        .some((entry) => entry.source === "human" && !entry.reverted)

    restoringRef.current = true
    try {
      if (history) {
        await history.undoSource("agent")
      }
      if (hasPostAgentHuman) {
        const keptHumanOps = currentProv.filter(
          (entry) => entry.source === "human" && !entry.reverted
        )
        const replayed = replayOperations(INITIAL_PR_DAG, keptHumanOps)
        withSource("programmatic", () => controller.setValue(replayed))
      }
    } finally {
      restoringRef.current = false
    }

    const revertedCount =
      activeAgentProv.length > 0
        ? activeAgentProv.length
        : historyEntries.filter(
            (entry) => entry.source === "agent" && !entry.reverted
          ).length
    const preservedHumanCount = currentProv.filter(
      (entry) => entry.source === "human" && !entry.reverted
    ).length

    setProvenance((prev) =>
      prev.map((entry) =>
        entry.source === "agent" ? { ...entry, reverted: true } : entry
      )
    )
    setStatus({
      text: `Undid ${revertedCount} agent change${revertedCount === 1 ? "" : "s"} via undoSource('agent') · ${preservedHumanCount} human edit${preservedHumanCount === 1 ? "" : "s"} preserved.`,
      tone: "ready",
    })
  }, [controller, discardStagedPreview, historyEntries, stopDemoPlayback])

  const resetDagBaseline = useCallback(() => {
    stagedRef.current = null
    setStagedSession(null)
    historyRef.current?.clear()
    setHistoryEntries([])
    withSource("mouse", () => controller.resetDag())
  }, [controller])

  const handleReset = useCallback(() => {
    if (demoAbortRef.current) stopDemoPlayback()
    resetDagBaseline()
  }, [resetDagBaseline, stopDemoPlayback])

  const startDemoPlayback = useCallback(async () => {
    stopDemoPlayback()
    const controllerAbort = new AbortController()
    const { signal } = controllerAbort
    demoAbortRef.current = controllerAbort
    setIsPlaying(true)

    resetDagBaseline()

    setDemoStep({
      index: 1,
      total: 4,
      label: "Pulse Avatar.tsx & Split Drop Zone",
    })
    setDemoFlightFile(makeFileKey("pr-302", "Avatar.tsx"))
    setDemoSplitZoneActive(true)
    setStatus({
      text: "Demo 1/4 · Targeting Avatar.tsx inside #302 web-auth for Split Drop Zone…",
      tone: "agent",
    })
    if (!(await waitDemoMs(850, signal))) return

    setDemoStep({
      index: 2,
      total: 4,
      label: "Glide Avatar.tsx → Split #305 split/avatar",
    })
    setDemoFlightActive(true)
    const flightOk = await animateDemoFileFlight(520, signal)
    setDemoFlightActive(false)
    setDemoFlightFile(null)
    setDemoSplitZoneActive(false)
    if (!flightOk || signal.aborted) return

    withSource("mouse", () =>
      controller.splitFileToPR("pr-302", "Avatar.tsx", undefined, undefined, "human")
    )
    if (!(await waitDemoMs(830, signal))) return

    setDemoStep({
      index: 3,
      total: 4,
      label: "Chain #304 after #302 → Needs Rebase",
    })
    withSource("mouse", () =>
      controller.reparentPR("pr-304", "pr-302", "chain", undefined, "human")
    )
    if (!(await waitDemoMs(1250, signal))) return

    setDemoStep({
      index: 3,
      total: 4,
      label: "Fork #304 parallel under #301 → Ready",
    })
    withSource("mouse", () => {
      controller.reparentPR("pr-304", "pr-301", "fork", undefined, "human")
      controller.markRebased("pr-304", undefined, "human")
    })
    if (!(await waitDemoMs(1150, signal))) return

    setDemoStep({
      index: 4,
      total: 4,
      label: "Agent: Split Fat PR & Parallelize",
    })
    await stageAgentSplitAndParallelize()
    if (signal.aborted) return
    if (!(await waitDemoMs(1200, signal))) return

    commitStagedPreviewInternal()
    if (demoAbortRef.current === controllerAbort) {
      demoAbortRef.current = null
      setIsPlaying(false)
      setDemoStep(null)
      setDemoFlightFile(null)
      setDemoSplitZoneActive(false)
      setDemoFlightActive(false)
    }
  }, [
    animateDemoFileFlight,
    commitStagedPreviewInternal,
    controller,
    resetDagBaseline,
    stageAgentSplitAndParallelize,
    stopDemoPlayback,
    waitDemoMs,
  ])

  const stats = useMemo(() => computeDagStats(dag), [dag])
  const rootNode = useMemo(() => getRootNode(dag), [dag])

  const activeAgentCount = useMemo(() => {
    const provCount = provenance.filter(
      (entry) => entry.source === "agent" && !entry.reverted
    ).length
    if (provCount > 0) return provCount
    if (stagedSession) return 0
    return historyEntries.filter(
      (entry) => entry.source === "agent" && !entry.reverted
    ).length
  }, [provenance, historyEntries, stagedSession])

  const stagedNewSet = useMemo(
    () => new Set(stagedSession?.addedPrIds ?? []),
    [stagedSession]
  )
  const stagedMovedSet = useMemo(
    () => new Set(stagedSession?.movedPrIds ?? []),
    [stagedSession]
  )

  const ghostActionBadge = useMemo(() => {
    if (!activeDrag) return ""
    if (!hoverTarget) {
      return activeDrag.kind === "file"
        ? "Drop on PR or Split Zone"
        : "Hover PR to Chain or Fork"
    }
    if (hoverTarget.kind === "cycle-blocked") {
      return "Cycle blocked"
    }
    if (hoverTarget.kind === "file-split" && activeDrag.kind === "file") {
      return `Split → #${activeDrag.previewNumber} ${activeDrag.previewBranch}`
    }
    if (hoverTarget.kind === "file-move") {
      const target = findNode(dag, hoverTarget.targetPrId)
      return target ? `Move to #${target.number}` : "Move file"
    }
    if (hoverTarget.kind === "pr-chain") {
      const target = findNode(dag, hoverTarget.targetPrId)
      return target ? `Chain after #${target.number}` : "Chain After"
    }
    if (hoverTarget.kind === "pr-fork") {
      const target = findNode(dag, hoverTarget.targetPrId)
      return target ? `Fork under #${target.number}` : "Fork Parallel"
    }
    return ""
  }, [activeDrag, hoverTarget, dag])

  const renderTreeNode = (node: PrNode) => {
    const children = getChildren(dag, node.id)
    const isRoot = node.parentId === null
    const canSplitOrMoveFiles = node.files.length >= 2

    const isDraggingSelf =
      activeDrag?.kind === "pr" && activeDrag.prId === node.id
    const isCycleBlocked =
      activeDrag?.kind === "pr" &&
      activeDrag.prId !== node.id &&
      isDescendant(dag, activeDrag.prId, node.id)
    const showPrDropZones =
      activeDrag?.kind === "pr" && !isDraggingSelf && !isCycleBlocked

    const chainCheck = showPrDropZones
      ? canReparentPR(dag, activeDrag.prId, node.id, "chain")
      : { ok: false, reason: "" }
    const forkCheck = showPrDropZones
      ? canReparentPR(dag, activeDrag.prId, node.id, "fork")
      : { ok: false, reason: "" }

    const isChainHovered =
      hoverTarget?.kind === "pr-chain" && hoverTarget.targetPrId === node.id
    const isForkHovered =
      hoverTarget?.kind === "pr-fork" && hoverTarget.targetPrId === node.id

    const showFileMoveZone =
      activeDrag?.kind === "file" && activeDrag.prId !== node.id
    const isFileMoveHovered =
      hoverTarget?.kind === "file-move" && hoverTarget.targetPrId === node.id

    const stagedTag = stagedNewSet.has(node.id)
      ? "new"
      : stagedMovedSet.has(node.id)
        ? "moved"
        : undefined

    return (
      <div key={node.id} className="prd-tree-node">
        <PrDagCard
          ref={registerCardEl(node.id)}
          value={node.id}
          parentId={node.parentId ?? undefined}
          aria-label={`PR #${node.number} ${node.branch}, ${node.files.length} file${node.files.length === 1 ? "" : "s"}, ${node.status === "ready" ? "ready" : "needs rebase"}`}
          className="prd-card"
          data-drop-kind="pr-card-target"
          data-target-pr={node.id}
          data-dragging-self={isDraggingSelf ? "" : undefined}
          data-cycle-blocked={isCycleBlocked ? "" : undefined}
          data-file-target-active={isFileMoveHovered ? "" : undefined}
          data-staged={stagedTag}
          onPointerDown={(event) => {
            const target = event.target as HTMLElement | null
            if (target?.closest('[data-slot="pr-dag-file"], button')) {
              return
            }
            if (isRoot) {
              withSource("mouse", () =>
                controller.selectPR(node.id, "press", event.nativeEvent)
              )
              return
            }
            startPointerDrag(event, {
              kind: "pr",
              prId: node.id,
              label: `#${node.number} ${node.branch}`,
            })
          }}
        >
          {stagedTag ? (
            <span className="prd-staged-tag">
              {stagedTag === "new"
                ? "Staged · New Child PR"
                : "Staged · Forked Parallel"}
            </span>
          ) : null}

          <div className="prd-card-header">
            <div className="prd-card-id-group">
              {isRoot ? (
                <span className="prd-root-pin">BASE</span>
              ) : (
                <span className="prd-grip" aria-hidden="true">
                  ⋮⋮
                </span>
              )}
              <span className="prd-pr-num">#{node.number}</span>
              <span className="prd-branch">{node.branch}</span>
            </div>

            {node.status === "needs-rebase" ? (
              <Button
                className="prd-status-btn"
                aria-label={`Rebase PR #${node.number} ${node.branch}`}
                onClick={(event) => {
                  event.stopPropagation()
                  if (demoAbortRef.current) stopDemoPlayback()
                  withSource("mouse", () =>
                    controller.markRebased(node.id, event.nativeEvent, "human")
                  )
                }}
              >
                <span className="prd-status-dot" aria-hidden="true" />
                Needs Rebase
              </Button>
            ) : (
              <span className="prd-status-pill" data-status={node.status}>
                <span className="prd-status-dot" aria-hidden="true" />
                Ready
              </span>
            )}
          </div>

          <p className="prd-card-title">{node.title}</p>

          <PrDagFileList
            value={node.id}
            aria-label={`Files in PR #${node.number} ${node.branch}`}
            className="prd-file-list"
          >
            {node.files.map((file) => {
              const pillKey = makeFileKey(node.id, file.name)
              const isDraggingPill =
                activeDrag?.kind === "file" &&
                activeDrag.prId === node.id &&
                activeDrag.fileName === file.name
              const previewBranch = deriveSplitBranchName(
                file.name,
                dag.nodes.map((item) => item.branch)
              )

              return (
                <PrDagFilePill
                  key={pillKey}
                  value={pillKey}
                  prId={node.id}
                  fileName={file.name}
                  draggable={canSplitOrMoveFiles}
                  aria-label={
                    canSplitOrMoveFiles
                      ? `File ${file.name} in #${node.number} ${node.branch}, drag to move or split`
                      : `File ${file.name} in #${node.number} ${node.branch}, single file locked`
                  }
                  className="prd-file-pill"
                  data-dragging-pill={isDraggingPill ? "" : undefined}
                  data-demo-flight={demoFlightFile === pillKey ? "" : undefined}
                  onPointerDown={(event) => {
                    event.stopPropagation()
                    if (!canSplitOrMoveFiles) return
                    startPointerDrag(event, {
                      kind: "file",
                      prId: node.id,
                      fileName: file.name,
                      previewBranch,
                      previewNumber: dag.nextNumber,
                    })
                  }}
                >
                  <span className="prd-file-grip" aria-hidden="true">
                    {canSplitOrMoveFiles ? "⋮⋮" : "•"}
                  </span>
                  <span className="prd-file-name">{file.name}</span>
                  <span className="prd-file-stat">+{file.additions}</span>
                </PrDagFilePill>
              )
            })}
          </PrDagFileList>

          {showPrDropZones ? (
            <div className="prd-drop-zones">
              <div
                className="prd-drop-pad"
                data-drop-kind="pr-chain"
                data-target-pr={node.id}
                data-drop-active={isChainHovered ? "" : undefined}
                data-disabled={chainCheck.ok ? undefined : ""}
              >
                <span>→ Chain After</span>
                <span className="prd-drop-pad-sub">Linear child</span>
              </div>
              <div
                className="prd-drop-pad"
                data-drop-kind="pr-fork"
                data-target-pr={node.id}
                data-drop-active={isForkHovered ? "" : undefined}
                data-disabled={forkCheck.ok ? undefined : ""}
              >
                <span>⑂ Fork Parallel</span>
                <span className="prd-drop-pad-sub">Sibling branch</span>
              </div>
            </div>
          ) : null}

          {isCycleBlocked ? (
            <div className="prd-cycle-banner">
              Cycle blocked · descendant of dragged PR
            </div>
          ) : null}

          {showFileMoveZone ? (
            <div
              className="prd-file-drop-pad"
              data-drop-kind="file-move"
              data-target-pr={node.id}
              data-drop-active={isFileMoveHovered ? "" : undefined}
            >
              + Move {activeDrag.fileName} into #{node.number}
            </div>
          ) : null}
        </PrDagCard>

        {children.length > 0 ? (
          <div className="prd-children-col">
            {children.map((child) => renderTreeNode(child))}
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div className="demo-pr-dag">
      <header className="prd-masthead">
        <div className="prd-masthead-left">
          <span className="prd-index">{meta.number}</span>
          <h2 className="prd-title">{meta.title}</h2>
          <span className="prd-cue">
            Drag PR to Chain/Fork · Drag file pill to Split child PR · Arrows navigate
          </span>
        </div>

        <div className="prd-masthead-right">
          <button
            type="button"
            className="prd-play-btn"
            data-playing={isPlaying ? "" : undefined}
            data-agent-hidden=""
            aria-pressed={isPlaying}
            onClick={() => {
              if (isPlaying) {
                stopDemoPlayback("Demo playback stopped.")
              } else {
                void startDemoPlayback()
              }
            }}
          >
            <span className="prd-play-icon" aria-hidden="true">
              {isPlaying ? "■" : "▶"}
            </span>
            <span>{isPlaying ? "Stop" : "Play Demo"}</span>
          </button>

          <div className="prd-telemetry" aria-label="PR stack metrics">
          <span className="prd-metric">
            <span className="prd-metric-label">PRs</span>
            <strong className="prd-metric-val">
              {String(stats.prCount).padStart(2, "0")}
            </strong>
          </span>
          <span className="prd-metric-sep" aria-hidden="true" />
          <span className="prd-metric">
            <span className="prd-metric-label">Tracks</span>
            <strong className="prd-metric-val">
              {String(stats.trackCount).padStart(2, "0")}
            </strong>
          </span>
          <span className="prd-metric-sep" aria-hidden="true" />
          <span className="prd-metric">
            <span className="prd-metric-label">Files</span>
            <strong className="prd-metric-val">
              {String(stats.fileCount).padStart(2, "0")}
            </strong>
          </span>
          <span className="prd-metric-sep" aria-hidden="true" />
          <span className="prd-metric" data-tone="ready">
            <span className="prd-metric-label">Ready</span>
            <strong className="prd-metric-val">
              {String(stats.readyCount).padStart(2, "0")}
            </strong>
          </span>
          <span className="prd-metric-sep" aria-hidden="true" />
          <span className="prd-metric" data-tone="rebase">
            <span className="prd-metric-label">Rebase</span>
            <strong className="prd-metric-val">
              {String(stats.rebaseCount).padStart(2, "0")}
            </strong>
          </span>
        </div>
        </div>
      </header>

      {demoStep ? (
        <div
          className="prd-demo-bar"
          role="status"
          aria-live="polite"
          data-agent-hidden=""
        >
          <div className="prd-demo-bar-main">
            <span className="prd-demo-dot" aria-hidden="true" />
            <span className="prd-demo-step-count">
              {demoStep.index}/{demoStep.total}
            </span>
            <span className="prd-demo-step-label">{demoStep.label}…</span>
          </div>
          <div className="prd-demo-pips" aria-hidden="true">
            {[1, 2, 3, 4].map((stepNum) => (
              <span
                key={stepNum}
                className="prd-demo-pip"
                data-state={
                  stepNum < demoStep.index
                    ? "done"
                    : stepNum === demoStep.index
                      ? "active"
                      : "idle"
                }
              />
            ))}
          </div>
        </div>
      ) : null}

      <div ref={rootRegionRef}>
        <PrDag
          controller={controller}
          aria-label="Stacked PR Branching DAG"
          value={dag}
          selected={selectedPrId}
          onValueChange={handleDagChange}
          onSelectedChange={(next) => setSelectedPrId(next)}
          className="prd-root"
        >
          {({ canUndo, canRedo, movingFile }) => (
            <>
              <div ref={stageRef} className="prd-stage">
                <div ref={canvasRef} className="prd-canvas-region">
                  <svg
                    className="prd-connectors"
                    viewBox={`0 0 ${stageBox.width} ${stageBox.height}`}
                    aria-hidden="true"
                  >
                    {edges.map((edge) => (
                      <g key={edge.id}>
                        <path
                          className="prd-edge-path"
                          d={edge.d}
                          data-edge-id={edge.id}
                          data-status={edge.status}
                          data-staged={edge.staged ? "" : undefined}
                        />
                        <circle
                          className="prd-edge-port"
                          cx={edge.x1}
                          cy={edge.y1}
                          r={3.5}
                          data-status={edge.status}
                          data-staged={edge.staged ? "" : undefined}
                        />
                        <circle
                          className="prd-edge-port"
                          cx={edge.x2}
                          cy={edge.y2}
                          r={3.5}
                          data-status={edge.status}
                          data-staged={edge.staged ? "" : undefined}
                        />
                      </g>
                    ))}
                  </svg>

                  <div className="prd-tree-root">
                    {rootNode ? renderTreeNode(rootNode) : null}
                  </div>
                </div>

                <PrDagSplitZone
                  value={SPLIT_BUCKET_ID}
                  aria-label="Drop any file pill here to Split into new child PR"
                  className="prd-split-zone"
                  data-drop-kind="file-split"
                  data-armed={
                    activeDrag?.kind === "file" ||
                    movingFile !== null ||
                    demoSplitZoneActive
                      ? ""
                      : undefined
                  }
                  data-drop-active={
                    hoverTarget?.kind === "file-split" || demoSplitZoneActive
                      ? ""
                      : undefined
                  }
                >
                  <span className="prd-split-icon" aria-hidden="true">
                    +
                  </span>
                  <p className="prd-split-heading">
                    + Drop any file pill here to Split into new child PR
                  </p>
                  <p className="prd-split-sub">
                    {activeDrag?.kind === "file"
                      ? `Creates #${activeDrag.previewNumber} ${activeDrag.previewBranch} under #${findNode(dag, activeDrag.prId)?.number ?? ""}`
                      : demoSplitZoneActive
                        ? "Extracting Avatar.tsx → #305 split/avatar under #302"
                        : "Peel any file from a PR with 2+ files (e.g. Avatar.tsx)"}
                  </p>
                </PrDagSplitZone>

                <div
                  ref={flightPillRef}
                  className="prd-demo-flight-pill"
                  hidden={!demoFlightActive}
                  aria-hidden="true"
                >
                  {demoFlightActive ? (
                    <>
                      <span className="prd-file-grip">⋮⋮</span>
                      <span>Avatar.tsx</span>
                      <span className="prd-ghost-tag">Split → #305</span>
                    </>
                  ) : null}
                </div>
              </div>

              <div
                ref={ghostRef}
                className="prd-drag-ghost"
                hidden={activeDrag === null}
                aria-hidden="true"
              >
                <span>
                  {activeDrag?.kind === "file"
                    ? activeDrag.fileName
                    : activeDrag?.label ?? ""}
                </span>
                {ghostActionBadge ? (
                  <span className="prd-ghost-tag">{ghostActionBadge}</span>
                ) : null}
              </div>

              <section
                className="prd-dock"
                data-agent-hidden=""
                aria-label="DAG Agent Controls and Provenance"
              >
                {stagedSession ? (
                  <div className="prd-staged-bar" role="status">
                    <div className="prd-staged-copy">
                      <span className="prd-staged-pill">
                        stageChanges() Preview
                      </span>
                      <span>{stagedSession.summary}</span>
                    </div>
                    <div className="prd-staged-actions">
                      <Button
                        className="prd-btn prd-btn-accent"
                        onClick={commitStagedPreview}
                      >
                        Commit Preview
                      </Button>
                      <Button
                        className="prd-btn"
                        onClick={() => void discardStagedPreview()}
                      >
                        Discard
                      </Button>
                    </div>
                  </div>
                ) : null}

                <div className="prd-dock-bar">
                  <div className="prd-dock-group">
                    <Button
                      className="prd-btn prd-btn-primary"
                      onClick={() => void previewAgentSplitAndParallelize()}
                    >
                      Agent: Split Fat PR &amp; Parallelize
                    </Button>
                    <Button
                      className="prd-btn prd-btn-undo-agent"
                      disabled={activeAgentCount === 0 && !stagedSession}
                      onClick={() => void runUndoAgentOnly()}
                    >
                      Undo ONLY Agent ({activeAgentCount})
                    </Button>
                  </div>

                  <div className="prd-dock-group">
                    <Button
                      className="prd-btn"
                      disabled={!canUndo || Boolean(stagedSession)}
                      onClick={() => {
                        if (demoAbortRef.current) stopDemoPlayback()
                        withSource("mouse", () => controller.undo())
                      }}
                    >
                      Undo
                    </Button>
                    <Button
                      className="prd-btn"
                      disabled={!canRedo || Boolean(stagedSession)}
                      onClick={() => {
                        if (demoAbortRef.current) stopDemoPlayback()
                        withSource("mouse", () => controller.redo())
                      }}
                    >
                      Redo
                    </Button>
                    <span className="prd-dock-sep" aria-hidden="true" />
                    <Button
                      className="prd-btn"
                      aria-expanded={logOpen}
                      onClick={() => setLogOpen((prev) => !prev)}
                    >
                      Log ({provenance.length})
                    </Button>
                    <Button className="prd-btn" onClick={handleReset}>
                      Reset
                    </Button>
                  </div>
                </div>

                <div
                  className="prd-status-strip"
                  data-tone={status.tone}
                  role="status"
                >
                  <span>{status.text}</span>
                </div>

                {logOpen ? (
                  <div className="prd-log-panel">
                    <div className="prd-log-head">
                      <span>
                        DAG Provenance · <code>createHistory(agent)</code> +{" "}
                        <code>undoSource(&quot;agent&quot;)</code>
                      </span>
                      <span>
                        Human:{" "}
                        {
                          provenance.filter(
                            (entry) => entry.source === "human" && !entry.reverted
                          ).length
                        }{" "}
                        · Agent: {activeAgentCount}
                      </span>
                    </div>
                    {provenance.length === 0 ? (
                      <div className="prd-log-row">
                        Drag a PR or file pill, run Agent: Split Fat PR &amp;
                        Parallelize, then test Undo ONLY Agent.
                      </div>
                    ) : (
                      <ol className="prd-log-list">
                        {[...provenance].reverse().map((entry) => (
                          <li
                            key={entry.id}
                            className="prd-log-row"
                            data-reverted={entry.reverted ? "" : undefined}
                          >
                            <span
                              className="prd-log-source"
                              data-source={entry.source}
                            >
                              {entry.source === "agent" ? "AGENT" : "HUMAN"}
                            </span>
                            <span>{entry.summary}</span>
                            {entry.reverted ? (
                              <span className="prd-log-reverted">REVERTED</span>
                            ) : null}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                ) : null}
              </section>
            </>
          )}
        </PrDag>
      </div>
    </div>
  )
}
