import type { TransferLists } from "@ui-sdk/core"

export type PrStatus = "ready" | "needs-rebase" | "draft"

export type PrFile = {
  readonly id: string
  readonly name: string
  readonly additions: number
  readonly deletions: number
}

export type PrNode = {
  readonly id: string
  readonly number: number
  readonly branch: string
  readonly title: string
  readonly parentId: string | null
  readonly status: PrStatus
  readonly files: readonly PrFile[]
  readonly createdBy?: "seed" | "human" | "agent"
}

export type PrDagState = {
  readonly nodes: readonly PrNode[]
  readonly nextNumber: number
}

export type ReparentMode = "chain" | "fork"

export type DagOperationInput =
  | {
      readonly source: "human" | "agent"
      readonly kind: "reparent"
      readonly prId: string
      readonly targetId: string
      readonly mode: ReparentMode
      readonly summary: string
    }
  | {
      readonly source: "human" | "agent"
      readonly kind: "split"
      readonly sourcePrId: string
      readonly fileName: string
      readonly newBranch?: string
      readonly summary: string
    }
  | {
      readonly source: "human" | "agent"
      readonly kind: "move-file"
      readonly sourcePrId: string
      readonly targetPrId: string
      readonly fileName: string
      readonly summary: string
    }
  | {
      readonly source: "human" | "agent"
      readonly kind: "rebase"
      readonly prId: string
      readonly summary: string
    }

export type DagOperation = DagOperationInput & {
  readonly id: string
}

export const SPLIT_BUCKET_ID = "__split__"
export const FILE_KEY_SEP = "::"

export const INITIAL_PR_DAG: PrDagState = {
  nextNumber: 305,
  nodes: [
    {
      id: "pr-301",
      number: 301,
      branch: "core-schema",
      title: "Core relational schema & shared types",
      parentId: null,
      status: "ready",
      createdBy: "seed",
      files: [
        { id: "schema.sql", name: "schema.sql", additions: 84, deletions: 6 },
        { id: "types.ts", name: "types.ts", additions: 52, deletions: 11 },
        { id: "migration.ts", name: "migration.ts", additions: 38, deletions: 0 },
      ],
    },
    {
      id: "pr-302",
      number: 302,
      branch: "web-auth",
      title: "OAuth session guard & profile avatar",
      parentId: "pr-301",
      status: "ready",
      createdBy: "seed",
      files: [
        { id: "oauth.ts", name: "oauth.ts", additions: 96, deletions: 14 },
        { id: "session.ts", name: "session.ts", additions: 61, deletions: 9 },
        { id: "Avatar.tsx", name: "Avatar.tsx", additions: 74, deletions: 3 },
      ],
    },
    {
      id: "pr-303",
      number: 303,
      branch: "web-settings",
      title: "Workspace preferences panel",
      parentId: "pr-302",
      status: "needs-rebase",
      createdBy: "seed",
      files: [
        { id: "Settings.tsx", name: "Settings.tsx", additions: 118, deletions: 22 },
      ],
    },
    {
      id: "pr-304",
      number: 304,
      branch: "cli-bridge",
      title: "CLI transport bridge & local config",
      parentId: "pr-301",
      status: "ready",
      createdBy: "seed",
      files: [
        { id: "cli.ts", name: "cli.ts", additions: 68, deletions: 12 },
        { id: "config.ts", name: "config.ts", additions: 29, deletions: 4 },
      ],
    },
  ],
}

export function cloneDag(dag: PrDagState): PrDagState {
  return {
    nextNumber: dag.nextNumber,
    nodes: dag.nodes.map((node) => ({
      ...node,
      files: node.files.map((file) => ({ ...file })),
    })),
  }
}

export function isValidDagState(input: unknown): input is PrDagState {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false
  const candidate = input as Partial<PrDagState>
  if (
    typeof candidate.nextNumber !== "number" ||
    !Number.isFinite(candidate.nextNumber) ||
    !Array.isArray(candidate.nodes) ||
    candidate.nodes.length === 0
  ) {
    return false
  }
  return candidate.nodes.every(
    (node) =>
      node &&
      typeof node === "object" &&
      typeof node.id === "string" &&
      typeof node.number === "number" &&
      typeof node.branch === "string" &&
      (node.parentId === null || typeof node.parentId === "string") &&
      Array.isArray(node.files)
  )
}

export function makeFileKey(prId: string, fileName: string): string {
  return `${prId}${FILE_KEY_SEP}${fileName}`
}

export function parseFileKey(key: string): { prId: string; fileName: string } | null {
  const idx = key.indexOf(FILE_KEY_SEP)
  if (idx <= 0 || idx >= key.length - FILE_KEY_SEP.length) return null
  return {
    prId: key.slice(0, idx),
    fileName: key.slice(idx + FILE_KEY_SEP.length),
  }
}

export function findNode(dag: PrDagState, prId: string): PrNode | undefined {
  return dag.nodes.find((node) => node.id === prId)
}

export function getRootNode(dag: PrDagState): PrNode | undefined {
  return dag.nodes.find((node) => node.parentId === null) ?? dag.nodes[0]
}

export function getChildren(dag: PrDagState, parentId: string): PrNode[] {
  return dag.nodes.filter((node) => node.parentId === parentId)
}

export function getDepthMap(dag: PrDagState): Map<string, number> {
  const byId = new Map(dag.nodes.map((node) => [node.id, node]))
  const depths = new Map<string, number>()

  for (const node of dag.nodes) {
    let depth = 0
    let cursor: PrNode | undefined = node
    const seen = new Set<string>()
    while (cursor?.parentId && !seen.has(cursor.id)) {
      seen.add(cursor.id)
      depth += 1
      cursor = byId.get(cursor.parentId)
    }
    depths.set(node.id, depth)
  }

  return depths
}

export function isDescendant(
  dag: PrDagState,
  ancestorId: string,
  candidateId: string
): boolean {
  if (ancestorId === candidateId) return false
  const byId = new Map(dag.nodes.map((node) => [node.id, node]))
  let cursor = byId.get(candidateId)
  const visited = new Set<string>()

  while (cursor?.parentId) {
    if (cursor.parentId === ancestorId) return true
    if (visited.has(cursor.id)) break
    visited.add(cursor.id)
    cursor = byId.get(cursor.parentId)
  }

  return false
}

export function canReparentPR(
  dag: PrDagState,
  prId: string,
  targetId: string,
  mode: ReparentMode
): { ok: true } | { ok: false; reason: string } {
  const pr = findNode(dag, prId)
  if (!pr) return { ok: false, reason: `Unknown PR "${prId}".` }
  const target = findNode(dag, targetId)
  if (!target) return { ok: false, reason: `Unknown target PR "${targetId}".` }
  if (pr.parentId === null) {
    return { ok: false, reason: "Root PR cannot be reparented." }
  }
  if (prId === targetId) {
    return { ok: false, reason: "Cannot attach a PR onto itself." }
  }
  if (isDescendant(dag, prId, targetId)) {
    return {
      ok: false,
      reason: `Cycle prevented: #${target.number} ${target.branch} is a descendant of #${pr.number} ${pr.branch}.`,
    }
  }
  if (mode === "fork" && pr.parentId === targetId) {
    return {
      ok: false,
      reason: `#${pr.number} ${pr.branch} is already forked under #${target.number}.`,
    }
  }
  if (mode === "chain" && pr.parentId === targetId) {
    const siblings = getChildren(dag, targetId).filter((child) => child.id !== prId)
    if (siblings.length === 0) {
      return {
        ok: false,
        reason: `#${pr.number} ${pr.branch} is already chained after #${target.number}.`,
      }
    }
  }
  return { ok: true }
}

export function reparentPrInDag(
  dag: PrDagState,
  prId: string,
  targetId: string,
  mode: ReparentMode
): { ok: true; next: PrDagState } | { ok: false; reason: string } {
  const check = canReparentPR(dag, prId, targetId, mode)
  if (!check.ok) return check

  const existingChildrenOfTarget =
    mode === "chain"
      ? new Set(
          getChildren(dag, targetId)
            .filter((child) => child.id !== prId)
            .map((child) => child.id)
        )
      : new Set<string>()

  const nextNodes = dag.nodes.map((node) => {
    if (node.id === prId) {
      return {
        ...node,
        parentId: targetId,
        status: "needs-rebase" as const,
      }
    }
    if (existingChildrenOfTarget.has(node.id)) {
      return {
        ...node,
        parentId: prId,
        status: "needs-rebase" as const,
      }
    }
    return node
  })

  return {
    ok: true,
    next: {
      nextNumber: dag.nextNumber,
      nodes: nextNodes,
    },
  }
}

export function deriveSplitBranchName(
  fileName: string,
  existingBranches: readonly string[]
): string {
  const base = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  const stem = `split/${base || "patch"}`
  if (!existingBranches.includes(stem)) return stem
  let suffix = 2
  while (existingBranches.includes(`${stem}-${suffix}`)) {
    suffix += 1
  }
  return `${stem}-${suffix}`
}

export function splitFileToNewPR(
  dag: PrDagState,
  sourcePrId: string,
  fileName: string,
  createdBy: "human" | "agent" = "human",
  customBranch?: string
): { ok: true; next: PrDagState; created: PrNode } | { ok: false; reason: string } {
  const source = findNode(dag, sourcePrId)
  if (!source) {
    return { ok: false, reason: `Unknown PR "${sourcePrId}".` }
  }
  if (source.files.length < 2) {
    return {
      ok: false,
      reason: `Cannot split ${fileName}: #${source.number} ${source.branch} needs at least 2 files.`,
    }
  }

  const file =
    source.files.find((item) => item.name === fileName || item.id === fileName) ??
    source.files.find(
      (item) => item.name.toLowerCase() === fileName.toLowerCase()
    )
  if (!file) {
    return {
      ok: false,
      reason: `File "${fileName}" is not in #${source.number} ${source.branch}.`,
    }
  }

  const nextNum = dag.nextNumber
  const existingBranches = dag.nodes.map((node) => node.branch)
  const branch =
    customBranch && customBranch.trim().length > 0
      ? customBranch.trim()
      : deriveSplitBranchName(file.name, existingBranches)

  const created: PrNode = {
    id: `pr-${nextNum}`,
    number: nextNum,
    branch,
    title: `Extracted ${file.name} from #${source.number}`,
    parentId: source.id,
    status: "ready",
    createdBy,
    files: [{ ...file }],
  }

  const nextNodes = dag.nodes.map((node) =>
    node.id === source.id
      ? {
          ...node,
          files: node.files.filter((item) => item.id !== file.id),
        }
      : node
  )

  return {
    ok: true,
    created,
    next: {
      nextNumber: nextNum + 1,
      nodes: [...nextNodes, created],
    },
  }
}

export function moveFileBetweenPrsInDag(
  dag: PrDagState,
  sourcePrId: string,
  targetPrId: string,
  fileName: string
): { ok: true; next: PrDagState } | { ok: false; reason: string } {
  if (sourcePrId === targetPrId) {
    return { ok: false, reason: "File is already inside that PR." }
  }
  const source = findNode(dag, sourcePrId)
  const target = findNode(dag, targetPrId)
  if (!source) return { ok: false, reason: `Unknown source PR "${sourcePrId}".` }
  if (!target) return { ok: false, reason: `Unknown target PR "${targetPrId}".` }
  if (source.files.length < 2) {
    return {
      ok: false,
      reason: `Cannot move last remaining file out of #${source.number} ${source.branch}.`,
    }
  }

  const file =
    source.files.find((item) => item.name === fileName || item.id === fileName) ??
    source.files.find(
      (item) => item.name.toLowerCase() === fileName.toLowerCase()
    )
  if (!file) {
    return {
      ok: false,
      reason: `File "${fileName}" is not in #${source.number} ${source.branch}.`,
    }
  }

  const nextNodes = dag.nodes.map((node) => {
    if (node.id === source.id) {
      return {
        ...node,
        files: node.files.filter((item) => item.id !== file.id),
      }
    }
    if (node.id === target.id) {
      return {
        ...node,
        status: node.parentId === null ? node.status : ("needs-rebase" as const),
        files: [...node.files, { ...file }],
      }
    }
    return node
  })

  return {
    ok: true,
    next: {
      nextNumber: dag.nextNumber,
      nodes: nextNodes,
    },
  }
}

export function markPrRebasedInDag(
  dag: PrDagState,
  prId: string
): { ok: true; next: PrDagState } | { ok: false; reason: string } {
  const node = findNode(dag, prId)
  if (!node) return { ok: false, reason: `Unknown PR "${prId}".` }
  if (node.status === "ready") {
    return { ok: true, next: dag }
  }
  return {
    ok: true,
    next: {
      nextNumber: dag.nextNumber,
      nodes: dag.nodes.map((item) =>
        item.id === prId ? { ...item, status: "ready" as const } : item
      ),
    },
  }
}

export function dagToFileLists(dag: PrDagState): TransferLists {
  const lists: TransferLists = {}
  for (const node of dag.nodes) {
    lists[node.id] = node.files.map((file) => makeFileKey(node.id, file.name))
  }
  lists[SPLIT_BUCKET_ID] = []
  return lists
}

export function applyDagOperation(
  dag: PrDagState,
  op: DagOperation
): PrDagState {
  if (op.kind === "reparent") {
    const res = reparentPrInDag(dag, op.prId, op.targetId, op.mode)
    return res.ok ? res.next : dag
  }
  if (op.kind === "split") {
    const res = splitFileToNewPR(
      dag,
      op.sourcePrId,
      op.fileName,
      op.source,
      op.newBranch
    )
    return res.ok ? res.next : dag
  }
  if (op.kind === "move-file") {
    const res = moveFileBetweenPrsInDag(
      dag,
      op.sourcePrId,
      op.targetPrId,
      op.fileName
    )
    return res.ok ? res.next : dag
  }
  if (op.kind === "rebase") {
    const res = markPrRebasedInDag(dag, op.prId)
    return res.ok ? res.next : dag
  }
  return dag
}

export function replayOperations(
  baseDag: PrDagState,
  ops: readonly DagOperation[]
): PrDagState {
  let cursor = cloneDag(baseDag)
  for (const op of ops) {
    cursor = applyDagOperation(cursor, op)
  }
  return cursor
}

export type AgentOptimizationPlan = {
  readonly nextDag: PrDagState
  readonly addedPrIds: readonly string[]
  readonly movedPrIds: readonly string[]
  readonly ops: readonly DagOperationInput[]
  readonly summary: string
}

export function computeAgentOptimizationPlan(
  dag: PrDagState
): AgentOptimizationPlan | null {
  let working = cloneDag(dag)
  const addedPrIds: string[] = []
  const movedPrIds: string[] = []
  const ops: DagOperationInput[] = []
  const summaryParts: string[] = []

  const webAuth = findNode(working, "pr-302")
  const hasAvatar = webAuth?.files.some((file) => file.name === "Avatar.tsx")

  if (webAuth && hasAvatar && webAuth.files.length >= 2) {
    const splitRes = splitFileToNewPR(working, "pr-302", "Avatar.tsx", "agent")
    if (splitRes.ok) {
      working = splitRes.next
      addedPrIds.push(splitRes.created.id)
      ops.push({
        source: "agent",
        kind: "split",
        sourcePrId: "pr-302",
        fileName: "Avatar.tsx",
        newBranch: splitRes.created.branch,
        summary: `Split Avatar.tsx from #302 into #${splitRes.created.number} ${splitRes.created.branch}`,
      })
      summaryParts.push(
        `Split Avatar.tsx → #${splitRes.created.number} ${splitRes.created.branch}`
      )
    }
  } else {
    const fatCandidate =
      [...working.nodes]
        .filter((node) => node.files.length >= 2)
        .sort((a, b) => {
          const aNonRoot = a.parentId === null ? 0 : 1
          const bNonRoot = b.parentId === null ? 0 : 1
          if (bNonRoot !== aNonRoot) return bNonRoot - aNonRoot
          return b.files.length - a.files.length
        })[0] ?? null

    if (fatCandidate) {
      const targetFile = fatCandidate.files[fatCandidate.files.length - 1]
      const splitRes = splitFileToNewPR(
        working,
        fatCandidate.id,
        targetFile.name,
        "agent"
      )
      if (splitRes.ok) {
        working = splitRes.next
        addedPrIds.push(splitRes.created.id)
        ops.push({
          source: "agent",
          kind: "split",
          sourcePrId: fatCandidate.id,
          fileName: targetFile.name,
          newBranch: splitRes.created.branch,
          summary: `Split ${targetFile.name} from #${fatCandidate.number} into #${splitRes.created.number} ${splitRes.created.branch}`,
        })
        summaryParts.push(
          `Split ${targetFile.name} → #${splitRes.created.number} ${splitRes.created.branch}`
        )
      }
    }
  }

  const root = getRootNode(working)
  if (root) {
    const webSettings = findNode(working, "pr-303")
    if (
      webSettings &&
      webSettings.parentId !== root.id &&
      canReparentPR(working, "pr-303", root.id, "fork").ok
    ) {
      const forkRes = reparentPrInDag(working, "pr-303", root.id, "fork")
      if (forkRes.ok) {
        working = forkRes.next
        movedPrIds.push("pr-303")
        ops.push({
          source: "agent",
          kind: "reparent",
          prId: "pr-303",
          targetId: root.id,
          mode: "fork",
          summary: `Forked #303 web-settings in parallel under #${root.number} ${root.branch}`,
        })
        summaryParts.push(`Forked #303 parallel under #${root.number}`)
      }
    } else {
      const depths = getDepthMap(working)
      const deepCandidate = working.nodes.find(
        (node) =>
          !addedPrIds.includes(node.id) &&
          (depths.get(node.id) ?? 0) >= 2 &&
          canReparentPR(working, node.id, root.id, "fork").ok
      )
      if (deepCandidate) {
        const forkRes = reparentPrInDag(
          working,
          deepCandidate.id,
          root.id,
          "fork"
        )
        if (forkRes.ok) {
          working = forkRes.next
          movedPrIds.push(deepCandidate.id)
          ops.push({
            source: "agent",
            kind: "reparent",
            prId: deepCandidate.id,
            targetId: root.id,
            mode: "fork",
            summary: `Forked #${deepCandidate.number} ${deepCandidate.branch} parallel under #${root.number}`,
          })
          summaryParts.push(
            `Forked #${deepCandidate.number} parallel under #${root.number}`
          )
        }
      }
    }
  }

  if (ops.length === 0) return null

  return {
    nextDag: working,
    addedPrIds,
    movedPrIds,
    ops,
    summary: summaryParts.join(" · "),
  }
}

export type DagStats = {
  readonly prCount: number
  readonly trackCount: number
  readonly fileCount: number
  readonly readyCount: number
  readonly rebaseCount: number
  readonly maxDepth: number
}

export function computeDagStats(dag: PrDagState): DagStats {
  const parentIds = new Set(
    dag.nodes
      .map((node) => node.parentId)
      .filter((id): id is string => id !== null)
  )
  const depths = getDepthMap(dag)
  let maxDepth = 0
  for (const depth of depths.values()) {
    if (depth > maxDepth) maxDepth = depth
  }

  const leafCount = dag.nodes.filter((node) => !parentIds.has(node.id)).length
  const fileCount = dag.nodes.reduce((sum, node) => sum + node.files.length, 0)
  const readyCount = dag.nodes.filter((node) => node.status === "ready").length
  const rebaseCount = dag.nodes.filter(
    (node) => node.status === "needs-rebase"
  ).length

  return {
    prCount: dag.nodes.length,
    trackCount: Math.max(1, leafCount),
    fileCount,
    readyCount,
    rebaseCount,
    maxDepth,
  }
}

export type FallbackRect = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export function computeFallbackLayout(
  dag: PrDagState
): Map<string, FallbackRect> {
  const CARD_W = 264
  const CARD_H = 148
  const GAP_X = 64
  const GAP_Y = 26
  const PAD = 24
  const rects = new Map<string, FallbackRect>()
  const root = getRootNode(dag)
  if (!root) return rects

  let nextLeafRow = 0
  const place = (node: PrNode, depth: number): number => {
    const children = getChildren(dag, node.id)
    let centerRow: number
    if (children.length === 0) {
      centerRow = nextLeafRow
      nextLeafRow += 1
    } else {
      const childRows = children.map((child) => place(child, depth + 1))
      centerRow = (childRows[0] + childRows[childRows.length - 1]) / 2
    }
    rects.set(node.id, {
      x: PAD + depth * (CARD_W + GAP_X),
      y: PAD + centerRow * (CARD_H + GAP_Y),
      width: CARD_W,
      height: CARD_H,
    })
    return centerRow
  }

  place(root, 0)
  return rects
}
