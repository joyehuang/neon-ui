import { cellsToText, textToCells, type CellBounds } from "@ui-sdk/core"

export type ActiveWorkloadKind = "train" | "infer" | "eval"
export type WorkloadKind = "empty" | ActiveWorkloadKind

export type GpuLane = {
  readonly id: string
  readonly label: string
  readonly rack: string
}

export const GRID_ROWS = 6
export const GRID_COLS = 12

export const GPU_LANES: readonly GpuLane[] = [
  { id: "h100-a", label: "H100-A", rack: "NVL-01" },
  { id: "h100-b", label: "H100-B", rack: "NVL-02" },
  { id: "h100-c", label: "H100-C", rack: "NVL-03" },
  { id: "h100-d", label: "H100-D", rack: "NVL-04" },
  { id: "h100-e", label: "H100-E", rack: "NVL-05" },
  { id: "h100-f", label: "H100-F", rack: "NVL-06" },
] as const

export const TIME_SLOTS = [
  "T01",
  "T02",
  "T03",
  "T04",
  "T05",
  "T06",
  "T07",
  "T08",
  "T09",
  "T10",
  "T11",
  "T12",
] as const

export const WORKLOAD_META: Record<
  WorkloadKind,
  {
    readonly code: string
    readonly tsv: string
    readonly label: string
  }
> = {
  empty: { code: "·", tsv: ".", label: "IDLE" },
  train: { code: "TRN", tsv: "TRAIN", label: "TRAIN" },
  infer: { code: "INF", tsv: "INFER", label: "INFER" },
  eval: { code: "EVL", tsv: "EVAL", label: "EVAL" },
}

export const INITIAL_GRID: readonly (readonly WorkloadKind[])[] = [
  [
    "train",
    "train",
    "empty",
    "empty",
    "infer",
    "empty",
    "empty",
    "train",
    "eval",
    "empty",
    "infer",
    "empty",
  ],
  [
    "infer",
    "infer",
    "empty",
    "empty",
    "empty",
    "empty",
    "train",
    "empty",
    "infer",
    "empty",
    "empty",
    "eval",
  ],
  [
    "train",
    "train",
    "empty",
    "empty",
    "empty",
    "empty",
    "empty",
    "train",
    "empty",
    "infer",
    "infer",
    "empty",
  ],
  [
    "empty",
    "train",
    "eval",
    "empty",
    "empty",
    "empty",
    "empty",
    "eval",
    "empty",
    "train",
    "empty",
    "infer",
  ],
  [
    "eval",
    "train",
    "train",
    "empty",
    "empty",
    "infer",
    "empty",
    "infer",
    "empty",
    "train",
    "eval",
    "empty",
  ],
  [
    "infer",
    "eval",
    "empty",
    "empty",
    "train",
    "train",
    "empty",
    "empty",
    "eval",
    "empty",
    "empty",
    "train",
  ],
] as const

export function cloneGrid(
  source: readonly (readonly WorkloadKind[])[]
): WorkloadKind[][] {
  return source.map((row) => [...row])
}

export function normalizeGrid(
  source: readonly (readonly WorkloadKind[])[],
  rows: number,
  cols: number
): WorkloadKind[][] {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      const value = source[r]?.[c]
      if (value === "train" || value === "infer" || value === "eval") {
        return value
      }
      return "empty"
    })
  )
}

export function parseWorkloadToken(raw: string): WorkloadKind {
  const token = raw.trim().toUpperCase()
  if (token === "TRAIN" || token === "TRN") return "train"
  if (token === "INFER" || token === "INF") return "infer"
  if (token === "EVAL" || token === "EVL") return "eval"
  return "empty"
}

export type LaneStats = {
  readonly occupied: number
  readonly packedPrefix: number
  readonly displaced: number
  readonly bubbles: number
  readonly packed: boolean
}

export type ClusterTelemetry = {
  readonly totalCells: number
  readonly occupied: number
  readonly utilizationPercent: number
  readonly displaced: number
  readonly bubbles: number
  readonly fragmentationPercent: number
  readonly counts: Record<ActiveWorkloadKind, number>
  readonly lanes: readonly LaneStats[]
}

export function computeLaneStats(row: readonly WorkloadKind[]): LaneStats {
  let occupied = 0
  let packedPrefix = 0
  let hitGap = false
  let lastOccupied = -1

  for (let c = 0; c < row.length; c++) {
    if (row[c] !== "empty") {
      occupied += 1
      lastOccupied = c
      if (!hitGap) {
        packedPrefix += 1
      }
    } else {
      hitGap = true
    }
  }

  const displaced = occupied - packedPrefix
  const bubbles = lastOccupied >= 0 ? lastOccupied + 1 - occupied : 0

  return {
    occupied,
    packedPrefix,
    displaced,
    bubbles,
    packed: displaced === 0,
  }
}

export function computeClusterTelemetry(
  grid: readonly (readonly WorkloadKind[])[]
): ClusterTelemetry {
  const rows = grid.length
  const cols = grid[0]?.length ?? 0
  const totalCells = rows * cols
  const counts: Record<ActiveWorkloadKind, number> = {
    train: 0,
    infer: 0,
    eval: 0,
  }
  const lanes: LaneStats[] = []

  let occupied = 0
  let displaced = 0
  let bubbles = 0

  for (let r = 0; r < rows; r++) {
    const row = grid[r]
    for (let c = 0; c < row.length; c++) {
      const cell = row[c]
      if (cell !== "empty") {
        counts[cell] += 1
      }
    }
    const stat = computeLaneStats(row)
    lanes.push(stat)
    occupied += stat.occupied
    displaced += stat.displaced
    bubbles += stat.bubbles
  }

  const fragmentationPercent =
    occupied === 0 ? 0 : Math.round((displaced / occupied) * 100)
  const utilizationPercent =
    totalCells === 0 ? 0 : Math.round((occupied / totalCells) * 100)

  return {
    totalCells,
    occupied,
    utilizationPercent,
    displaced,
    bubbles,
    fragmentationPercent,
    counts,
    lanes,
  }
}

export function defragGrid(
  grid: readonly (readonly WorkloadKind[])[]
): WorkloadKind[][] {
  return grid.map((row) => {
    const active = row.filter((cell) => cell !== "empty")
    const padding = Array<WorkloadKind>(row.length - active.length).fill(
      "empty"
    )
    return [...active, ...padding]
  })
}

export function paintGridBlock(
  grid: readonly (readonly WorkloadKind[])[],
  bounds: CellBounds,
  kind: WorkloadKind
): WorkloadKind[][] {
  const next = cloneGrid(grid)
  for (let r = bounds.top; r <= bounds.bottom; r++) {
    if (!next[r]) continue
    for (let c = bounds.left; c <= bounds.right; c++) {
      if (c >= 0 && c < next[r].length) {
        next[r][c] = kind
      }
    }
  }
  return next
}

export function duplicateGridBlock(
  grid: readonly (readonly WorkloadKind[])[],
  bounds: CellBounds
): { readonly grid: WorkloadKind[][]; readonly targetBounds: CellBounds } {
  const rows = grid.length
  const cols = grid[0]?.length ?? 0
  const height = bounds.bottom - bounds.top + 1
  const width = bounds.right - bounds.left + 1

  let destTop = bounds.top
  let destLeft = bounds.right + 1

  if (destLeft >= cols) {
    if (bounds.bottom + 1 < rows) {
      destTop = bounds.bottom + 1
      destLeft = bounds.left
    } else {
      destTop = bounds.top
      destLeft = Math.max(0, bounds.left - width)
    }
  }

  const next = cloneGrid(grid)
  let maxRow = destTop
  let maxCol = destLeft

  for (let dr = 0; dr < height; dr++) {
    const srcRow = bounds.top + dr
    const targetRow = destTop + dr
    if (targetRow >= rows) break
    for (let dc = 0; dc < width; dc++) {
      const srcCol = bounds.left + dc
      const targetCol = destLeft + dc
      if (targetCol >= cols) break
      next[targetRow][targetCol] = grid[srcRow][srcCol]
      maxRow = Math.max(maxRow, targetRow)
      maxCol = Math.max(maxCol, targetCol)
    }
  }

  return {
    grid: next,
    targetBounds: {
      top: destTop,
      left: destLeft,
      bottom: maxRow,
      right: maxCol,
    },
  }
}

export function serializeBoundsToTsv(
  grid: readonly (readonly WorkloadKind[])[],
  bounds: CellBounds
): string {
  const rows: string[][] = []
  for (let r = bounds.top; r <= bounds.bottom; r++) {
    const line: string[] = []
    for (let c = bounds.left; c <= bounds.right; c++) {
      const cell = grid[r]?.[c] ?? "empty"
      line.push(WORKLOAD_META[cell].tsv)
    }
    rows.push(line)
  }
  return cellsToText(rows)
}

export function parseTsvBlock(tsv: string): WorkloadKind[][] {
  return textToCells(tsv).map((row) => row.map(parseWorkloadToken))
}

export function formatBoundsLabel(bounds: CellBounds | null): string {
  if (!bounds) return "H100-A:T01"
  const startLane = GPU_LANES[bounds.top]?.label ?? `R${bounds.top + 1}`
  const endLane = GPU_LANES[bounds.bottom]?.label ?? `R${bounds.bottom + 1}`
  const startSlot = TIME_SLOTS[bounds.left] ?? `T${bounds.left + 1}`
  const endSlot = TIME_SLOTS[bounds.right] ?? `T${bounds.right + 1}`
  if (bounds.top === bounds.bottom && bounds.left === bounds.right) {
    return `${startLane}:${startSlot}`
  }
  const laneSpan =
    bounds.top === bounds.bottom
      ? startLane
      : `${startLane}..${endLane.replace("H100-", "")}`
  const slotSpan =
    bounds.left === bounds.right ? startSlot : `${startSlot}..${endSlot}`
  return `${laneSpan} × ${slotSpan}`
}

export function countBoundsCells(bounds: CellBounds | null): number {
  if (!bounds) return 1
  return (bounds.bottom - bounds.top + 1) * (bounds.right - bounds.left + 1)
}
