import type { CellBounds, GridCell } from "@ui-sdk/core"

export type SheetCol = {
  id: string
  letter: string
  label: string
  unit: string
  kind: "quarter" | "total" | "avg" | "delta"
}

export type SheetRow = {
  id: string
  code: string
  label: string
  tier: string
  kind: "cluster" | "total"
}

export type EvaluatedCell = {
  raw: string
  isFormula: boolean
  value: number | null
  text: string
  error: string | null
  kind: "number" | "percent" | "text" | "error"
}

export type RangeStats = {
  refLabel: string
  count: number
  numericCount: number
  sum: number
  avg: number
  min: number
  max: number
}

export const SHEET_COLS: SheetCol[] = [
  { id: "q1", letter: "A", label: "Q1", unit: "$M", kind: "quarter" },
  { id: "q2", letter: "B", label: "Q2", unit: "$M", kind: "quarter" },
  { id: "q3", letter: "C", label: "Q3", unit: "$M", kind: "quarter" },
  { id: "q4", letter: "D", label: "Q4", unit: "$M", kind: "quarter" },
  { id: "total", letter: "E", label: "TOTAL", unit: "$M", kind: "total" },
  { id: "avg", letter: "F", label: "AVG", unit: "$M", kind: "avg" },
  { id: "delta", letter: "G", label: "Q1→Q4 Δ", unit: "%", kind: "delta" },
]

export const SHEET_ROWS: SheetRow[] = [
  { id: "h200", code: "H200-A", label: "Inference Pod", tier: "FP8", kind: "cluster" },
  { id: "b200", code: "B200-B", label: "Blackwell Fabric", tier: "NVL72", kind: "cluster" },
  { id: "gb200", code: "GB200-X", label: "Superchip Mesh", tier: "NVL144", kind: "cluster" },
  { id: "tpu6", code: "TPU-V6", label: "Trillium Matrix", tier: "BF16", kind: "cluster" },
  { id: "edge", code: "EDGE-N", label: "Photonics Edge", tier: "INT4", kind: "cluster" },
  { id: "fleet", code: "FLEET", label: "Cluster Total", tier: "AGG", kind: "total" },
]

export const INITIAL_MATRIX: string[][] = [
  ["118.4", "134.2", "151.8", "172.0", "=SUM(A1:D1)", "=AVG(A1:D1)", "=DELTA(A1,D1)"],
  ["146.0", "168.5", "194.2", "224.8", "=SUM(A2:D2)", "=AVG(A2:D2)", "=DELTA(A2,D2)"],
  ["182.5", "214.0", "249.6", "288.4", "=SUM(A3:D3)", "=AVG(A3:D3)", "=DELTA(A3,D3)"],
  ["96.2", "108.4", "121.5", "138.0", "=SUM(A4:D4)", "=AVG(A4:D4)", "=DELTA(A4,D4)"],
  ["54.8", "62.4", "71.0", "82.6", "=SUM(A5:D5)", "=AVG(A5:D5)", "=DELTA(A5,D5)"],
  ["=SUM(A1:A5)", "=SUM(B1:B5)", "=SUM(C1:C5)", "=SUM(D1:D5)", "=SUM(E1:E5)", "=AVG(F1:F5)", "=DELTA(A6,D6)"],
]

export const Q4_HYPER_GROWTH_BLOCK: string[][] = [
  ["184.0", "248.6"],
  ["242.5", "336.0"],
  ["318.0", "446.4"],
  ["152.0", "208.5"],
  ["92.4", "134.8"],
]

export const AI_WHAT_IF_MATRIX: string[][] = [
  ["132.0", "158.5", "196.0", "254.0", "=SUM(A1:D1)", "=AVG(A1:D1)", "=DELTA(A1,D1)"],
  ["174.0", "218.0", "278.5", "362.0", "=SUM(A2:D2)", "=AVG(A2:D2)", "=DELTA(A2,D2)"],
  ["220.0", "284.0", "358.0", "472.0", "=SUM(A3:D3)", "=AVG(A3:D3)", "=DELTA(A3,D3)"],
  ["108.0", "126.5", "154.0", "192.0", "=SUM(A4:D4)", "=AVG(A4:D4)", "=DELTA(A4,D4)"],
  ["64.5", "79.0", "98.5", "128.0", "=SUM(A5:D5)", "=AVG(A5:D5)", "=DELTA(A5,D5)"],
  ["=SUM(A1:A5)", "=SUM(B1:B5)", "=SUM(C1:C5)", "=SUM(D1:D5)", "=SUM(E1:E5)", "=AVG(F1:F5)", "=DELTA(A6,D6)"],
]

export const SAMPLE_TSV_PATCH = "165.0\t192.5\n210.0\t268.4"

export function cloneMatrix(matrix: readonly (readonly string[])[]): string[][] {
  return matrix.map((row) => [...row])
}

export function colIndexToLetter(col: number): string {
  let n = col + 1
  let out = ""
  while (n > 0) {
    const rem = (n - 1) % 26
    out = String.fromCharCode(65 + rem) + out
    n = Math.floor((n - 1) / 26)
  }
  return out
}

export function coordToCellRef(row: number, col: number): string {
  return `${colIndexToLetter(col)}${row + 1}`
}

export function cellRefToCoord(ref: string): GridCell | null {
  const match = /^\s*([A-Za-z]+)(\d+)\s*$/.exec(ref)
  if (!match) return null
  const letters = match[1].toUpperCase()
  const rowNum = Number(match[2])
  if (!Number.isInteger(rowNum) || rowNum < 1) return null
  let col = 0
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64)
  }
  return { row: rowNum - 1, col: col - 1 }
}

export function parseRangeRef(ref: string): CellBounds | null {
  const parts = ref.split(":")
  if (parts.length === 1) {
    const cell = cellRefToCoord(parts[0])
    if (!cell) return null
    return { top: cell.row, left: cell.col, bottom: cell.row, right: cell.col }
  }
  if (parts.length === 2) {
    const start = cellRefToCoord(parts[0])
    const end = cellRefToCoord(parts[1])
    if (!start || !end) return null
    return {
      top: Math.min(start.row, end.row),
      left: Math.min(start.col, end.col),
      bottom: Math.max(start.row, end.row),
      right: Math.max(start.col, end.col),
    }
  }
  return null
}

export function formatBoundsRef(bounds: CellBounds | null): string {
  if (!bounds) return "—"
  const start = coordToCellRef(bounds.top, bounds.left)
  const end = coordToCellRef(bounds.bottom, bounds.right)
  return start === end ? start : `${start}:${end}`
}

type Token =
  | { type: "number"; value: number }
  | { type: "ident"; value: string }
  | { type: "op"; value: "+" | "-" | "*" | "/" }
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "comma" }
  | { type: "colon" }

function tokenize(source: string): Token[] | null {
  const tokens: Token[] = []
  let i = 0
  while (i < source.length) {
    const ch = source[i]
    if (ch === " " || ch === "\t") {
      i++
      continue
    }
    if ((ch >= "0" && ch <= "9") || ch === ".") {
      let end = i
      let dots = 0
      while (end < source.length) {
        const c = source[end]
        if (c === ".") dots++
        else if (c < "0" || c > "9") break
        if (dots > 1) return null
        end++
      }
      const num = Number(source.slice(i, end))
      if (!Number.isFinite(num)) return null
      tokens.push({ type: "number", value: num })
      i = end
      continue
    }
    if ((ch >= "A" && ch <= "Z") || (ch >= "a" && ch <= "z")) {
      let end = i
      while (end < source.length && /[A-Za-z0-9_]/.test(source[end])) end++
      tokens.push({ type: "ident", value: source.slice(i, end).toUpperCase() })
      i = end
      continue
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/") {
      tokens.push({ type: "op", value: ch })
      i++
      continue
    }
    if (ch === "(") {
      tokens.push({ type: "lparen" })
      i++
      continue
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" })
      i++
      continue
    }
    if (ch === ",") {
      tokens.push({ type: "comma" })
      i++
      continue
    }
    if (ch === ":") {
      tokens.push({ type: "colon" })
      i++
      continue
    }
    return null
  }
  return tokens
}

type EvalOutcome =
  | { ok: true; value: number; kind: "number" | "percent" }
  | { ok: false; error: string }

function formatNumber(n: number): string {
  const rounded = Math.round(n * 10) / 10
  return rounded.toLocaleString("en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}

export function formatPercent(n: number): string {
  const rounded = Math.round(n * 10) / 10
  const prefix = rounded > 0 ? "+" : ""
  return `${prefix}${rounded.toFixed(1)}%`
}

export function evaluateMatrix(matrix: readonly (readonly string[])[]): EvaluatedCell[][] {
  const rowCount = matrix.length
  const colCount = matrix[0]?.length ?? 0
  const memo = new Map<string, EvalOutcome>()
  const visiting = new Set<string>()

  const resolveCell = (row: number, col: number): EvalOutcome => {
    if (row < 0 || row >= rowCount || col < 0 || col >= colCount) {
      return { ok: false, error: "#REF!" }
    }
    const key = `${row}:${col}`
    const cached = memo.get(key)
    if (cached) return cached
    if (visiting.has(key)) return { ok: false, error: "#CYCLE!" }

    const raw = (matrix[row]?.[col] ?? "").trim()
    if (!raw) {
      const zero: EvalOutcome = { ok: true, value: 0, kind: "number" }
      memo.set(key, zero)
      return zero
    }
    if (!raw.startsWith("=")) {
      const cleaned = raw.replace(/[$,%\s,]/g, "")
      const parsed = Number(cleaned)
      if (cleaned !== "" && Number.isFinite(parsed)) {
        const kind = raw.endsWith("%") ? "percent" : "number"
        const res: EvalOutcome = { ok: true, value: parsed, kind }
        memo.set(key, res)
        return res
      }
      return { ok: false, error: "#VALUE!" }
    }

    visiting.add(key)
    const outcome = evaluateFormula(raw.slice(1))
    visiting.delete(key)
    memo.set(key, outcome)
    return outcome
  }

  const evaluateFormula = (expr: string): EvalOutcome => {
    const tokens = tokenize(expr)
    if (!tokens || tokens.length === 0) return { ok: false, error: "#ERR!" }
    let pos = 0
    let kindHint: "number" | "percent" = "number"

    const peek = () => tokens[pos]
    const consume = () => tokens[pos++]

    const readRange = (startIdent: string, endIdent: string): number[] | string => {
      const start = cellRefToCoord(startIdent)
      const end = cellRefToCoord(endIdent)
      if (!start || !end) return "#REF!"
      const top = Math.min(start.row, end.row)
      const bottom = Math.max(start.row, end.row)
      const left = Math.min(start.col, end.col)
      const right = Math.max(start.col, end.col)
      const values: number[] = []
      for (let r = top; r <= bottom; r++) {
        for (let c = left; c <= right; c++) {
          const cell = resolveCell(r, c)
          if (!cell.ok) return cell.error
          values.push(cell.value)
        }
      }
      return values
    }

    const parseExpr = (): EvalOutcome => {
      let left = parseTerm()
      if (!left.ok) return left
      while (peek()?.type === "op" && (peek() as { value: string }).value.match(/^[+-]$/)) {
        const op = (consume() as { type: "op"; value: "+" | "-" }).value
        const right = parseTerm()
        if (!right.ok) return right
        left = {
          ok: true,
          value: op === "+" ? left.value + right.value : left.value - right.value,
          kind: kindHint,
        }
      }
      return left
    }

    const parseTerm = (): EvalOutcome => {
      let left = parseUnary()
      if (!left.ok) return left
      while (peek()?.type === "op" && (peek() as { value: string }).value.match(/^[*/]$/)) {
        const op = (consume() as { type: "op"; value: "*" | "/" }).value
        const right = parseUnary()
        if (!right.ok) return right
        if (op === "/" && right.value === 0) return { ok: false, error: "#DIV/0!" }
        left = {
          ok: true,
          value: op === "*" ? left.value * right.value : left.value / right.value,
          kind: kindHint,
        }
      }
      return left
    }

    const parseUnary = (): EvalOutcome => {
      const tok = peek()
      if (tok?.type === "op" && (tok.value === "+" || tok.value === "-")) {
        consume()
        const inner = parseUnary()
        if (!inner.ok) return inner
        return {
          ok: true,
          value: tok.value === "-" ? -inner.value : inner.value,
          kind: inner.kind,
        }
      }
      return parsePrimary()
    }

    const parsePrimary = (): EvalOutcome => {
      const tok = peek()
      if (!tok) return { ok: false, error: "#ERR!" }

      if (tok.type === "number") {
        consume()
        return { ok: true, value: tok.value, kind: "number" }
      }

      if (tok.type === "lparen") {
        consume()
        const inner = parseExpr()
        if (!inner.ok) return inner
        if (peek()?.type !== "rparen") return { ok: false, error: "#ERR!" }
        consume()
        return inner
      }

      if (tok.type === "ident") {
        consume()
        if (peek()?.type === "lparen") {
          return parseCall(tok.value)
        }
        const coord = cellRefToCoord(tok.value)
        if (!coord) return { ok: false, error: "#REF!" }
        return resolveCell(coord.row, coord.col)
      }

      return { ok: false, error: "#ERR!" }
    }

    const parseCall = (fnName: string): EvalOutcome => {
      consume()
      const args: number[] = []
      if (peek()?.type !== "rparen") {
        while (true) {
          const cur = peek()
          const next = tokens[pos + 1]
          const after = tokens[pos + 2]
          if (
            cur?.type === "ident" &&
            next?.type === "colon" &&
            after?.type === "ident"
          ) {
            pos += 3
            const rangeVals = readRange(cur.value, after.value)
            if (typeof rangeVals === "string") return { ok: false, error: rangeVals }
            args.push(...rangeVals)
          } else {
            const val = parseExpr()
            if (!val.ok) return val
            args.push(val.value)
          }
          if (peek()?.type === "comma") {
            consume()
            continue
          }
          break
        }
      }
      if (peek()?.type !== "rparen") return { ok: false, error: "#ERR!" }
      consume()

      if (fnName === "SUM") {
        return { ok: true, value: args.reduce((acc, v) => acc + v, 0), kind: "number" }
      }
      if (fnName === "AVG" || fnName === "AVERAGE") {
        if (args.length === 0) return { ok: false, error: "#DIV/0!" }
        return {
          ok: true,
          value: args.reduce((acc, v) => acc + v, 0) / args.length,
          kind: "number",
        }
      }
      if (fnName === "MIN") {
        if (args.length === 0) return { ok: false, error: "#ERR!" }
        return { ok: true, value: Math.min(...args), kind: "number" }
      }
      if (fnName === "MAX") {
        if (args.length === 0) return { ok: false, error: "#ERR!" }
        return { ok: true, value: Math.max(...args), kind: "number" }
      }
      if (fnName === "DELTA") {
        if (args.length !== 2) return { ok: false, error: "#ERR!" }
        if (args[0] === 0) return { ok: false, error: "#DIV/0!" }
        kindHint = "percent"
        return {
          ok: true,
          value: ((args[1] - args[0]) / Math.abs(args[0])) * 100,
          kind: "percent",
        }
      }
      return { ok: false, error: "#NAME?" }
    }

    const result = parseExpr()
    if (!result.ok) return result
    if (pos !== tokens.length) return { ok: false, error: "#ERR!" }
    return { ok: true, value: result.value, kind: kindHint }
  }

  return matrix.map((row, r) =>
    row.map((raw, c) => {
      const trimmed = raw.trim()
      const isFormula = trimmed.startsWith("=")
      if (!trimmed) {
        return { raw, isFormula: false, value: null, text: "—", error: null, kind: "text" }
      }
      if (!isFormula) {
        const cleaned = trimmed.replace(/[$,%\s,]/g, "")
        const num = Number(cleaned)
        if (cleaned !== "" && Number.isFinite(num)) {
          const isPercent = trimmed.endsWith("%") || SHEET_COLS[c]?.kind === "delta"
          return {
            raw,
            isFormula: false,
            value: num,
            text: isPercent ? formatPercent(num) : formatNumber(num),
            error: null,
            kind: isPercent ? "percent" : "number",
          }
        }
        return { raw, isFormula: false, value: null, text: trimmed, error: null, kind: "text" }
      }

      const outcome = resolveCell(r, c)
      if (!outcome.ok) {
        return {
          raw,
          isFormula: true,
          value: null,
          text: outcome.error,
          error: outcome.error,
          kind: "error",
        }
      }
      const isPercent = outcome.kind === "percent" || SHEET_COLS[c]?.kind === "delta"
      return {
        raw,
        isFormula: true,
        value: outcome.value,
        text: isPercent ? formatPercent(outcome.value) : formatNumber(outcome.value),
        error: null,
        kind: isPercent ? "percent" : "number",
      }
    })
  )
}

export function computeRangeStats(
  evaluated: readonly (readonly EvaluatedCell[])[],
  bounds: CellBounds | null
): RangeStats {
  if (!bounds) {
    return {
      refLabel: "—",
      count: 0,
      numericCount: 0,
      sum: 0,
      avg: 0,
      min: 0,
      max: 0,
    }
  }
  let count = 0
  const nums: number[] = []
  for (let r = bounds.top; r <= bounds.bottom; r++) {
    for (let c = bounds.left; c <= bounds.right; c++) {
      const cell = evaluated[r]?.[c]
      if (!cell) continue
      count++
      if (cell.value !== null && cell.kind !== "error") {
        nums.push(cell.value)
      }
    }
  }
  const sum = nums.reduce((acc, v) => acc + v, 0)
  return {
    refLabel: formatBoundsRef(bounds),
    count,
    numericCount: nums.length,
    sum,
    avg: nums.length > 0 ? sum / nums.length : 0,
    min: nums.length > 0 ? Math.min(...nums) : 0,
    max: nums.length > 0 ? Math.max(...nums) : 0,
  }
}

export function sparklineGeometry(
  values: number[],
  width = 76,
  height = 20
): { line: string; area: string; lastX: number; lastY: number } {
  const safe = values.length > 0 ? values : [0]
  const min = Math.min(...safe)
  const max = Math.max(...safe)
  const span = max - min || 1
  const padY = 3
  const usableH = height - padY * 2
  const coords = safe.map((v, i) => {
    const x = safe.length === 1 ? width / 2 : (i / (safe.length - 1)) * (width - 4) + 2
    const y = padY + usableH - ((v - min) / span) * usableH
    return [Number(x.toFixed(1)), Number(y.toFixed(1))] as const
  })
  const line = coords.map(([x, y]) => `${x},${y}`).join(" ")
  const firstX = coords[0][0]
  const [lastX, lastY] = coords[coords.length - 1]
  const area = `${firstX},${height} ${line} ${lastX},${height}`
  return { line, area, lastX, lastY }
}

export function diffMatrices(
  before: readonly (readonly string[])[],
  after: readonly (readonly string[])[]
): { changed: number; cells: Map<string, { before: string; after: string }> } {
  const cells = new Map<string, { before: string; after: string }>()
  for (let r = 0; r < after.length; r++) {
    for (let c = 0; c < (after[r]?.length ?? 0); c++) {
      const prev = before[r]?.[c] ?? ""
      const next = after[r]?.[c] ?? ""
      if (prev !== next) {
        cells.set(`${r}:${c}`, { before: prev, after: next })
      }
    }
  }
  return { changed: cells.size, cells }
}
