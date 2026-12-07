import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { cellsToText, textToCells } from "@ui-sdk/core"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import {
  INITIAL_GRID,
  cloneGrid,
  computeClusterTelemetry,
  defragGrid,
  parseTsvBlock,
  serializeBoundsToTsv,
  type WorkloadKind,
} from "./data"
import { gridMatrix } from "./grid-matrix"
import { Demo, meta } from "./index"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

const agent = createAgent()

const SMALL_GRID: WorkloadKind[][] = [
  ["train", "empty", "infer", "empty"],
  ["empty", "eval", "empty", "train"],
  ["empty", "empty", "infer", "empty"],
]

const SMALL_MARKUP = `
<root aria-label="Test compute matrix">
  <header-row>
    <corner-header>LANE</corner-header>
    <col-header id="T01" col="0">T01</col-header>
    <col-header id="T02" col="1">T02</col-header>
    <col-header id="T03" col="2">T03</col-header>
    <col-header id="T04" col="3">T04</col-header>
  </header-row>
  <row id="r0" rowIndex="0">
    <row-header id="rh0" row="0">H100-A</row-header>
    <cell id="0:0" row="0" col="0">TRN</cell>
    <cell id="0:1" row="0" col="1">·</cell>
    <cell id="0:2" row="0" col="2">INF</cell>
    <cell id="0:3" row="0" col="3">·</cell>
  </row>
  <row id="r1" rowIndex="1">
    <row-header id="rh1" row="1">H100-B</row-header>
    <cell id="1:0" row="1" col="0">·</cell>
    <cell id="1:1" row="1" col="1">EVL</cell>
    <cell id="1:2" row="1" col="2">·</cell>
    <cell id="1:3" row="1" col="3">TRN</cell>
  </row>
  <row id="r2" rowIndex="2">
    <row-header id="rh2" row="2">H100-C</row-header>
    <cell id="2:0" row="2" col="0">·</cell>
    <cell id="2:1" row="2" col="1">·</cell>
    <cell id="2:2" row="2" col="2">INF</cell>
    <cell id="2:3" row="2" col="3">·</cell>
  </row>
</root>
`

describe("compute matrix data model", () => {
  test("baseline starts at 68% fragmentation and defragGrid packs to 0%", () => {
    const before = computeClusterTelemetry(INITIAL_GRID)
    expect(before.totalCells).toBe(72)
    expect(before.occupied).toBe(34)
    expect(before.fragmentationPercent).toBe(68)
    expect(before.bubbles).toBeGreaterThan(0)

    const packed = defragGrid(INITIAL_GRID)
    const after = computeClusterTelemetry(packed)
    expect(after.occupied).toBe(before.occupied)
    expect(after.fragmentationPercent).toBe(0)
    expect(after.bubbles).toBe(0)
    expect(after.lanes.every((lane) => lane.packed)).toBe(true)
  })

  test("cellsToText and textToCells round-trip 2D workload selections", () => {
    const tsv = serializeBoundsToTsv(SMALL_GRID, {
      top: 0,
      left: 0,
      bottom: 1,
      right: 2,
    })
    expect(tsv).toBe(
      cellsToText([
        ["TRAIN", ".", "INFER"],
        [".", "EVAL", "."],
      ])
    )
    expect(textToCells(tsv)).toEqual([
      ["TRAIN", ".", "INFER"],
      [".", "EVAL", "."],
    ])
    expect(parseTsvBlock(tsv)).toEqual([
      ["train", "empty", "infer"],
      ["empty", "eval", "empty"],
    ])
  })
})

describe("gridMatrix primitive", () => {
  test("passes checkServer and checkDirection for LTR and RTL", async () => {
    const html = checkServer(
      gridMatrix,
      { defaultValue: cloneGrid(SMALL_GRID) },
      SMALL_MARKUP
    )
    expect(html).toContain('role="grid"')
    expect(html).toContain('role="gridcell"')
    expect(html).toContain('tabindex="0"')

    await checkDirection(
      gridMatrix,
      { defaultValue: cloneGrid(SMALL_GRID) },
      SMALL_MARKUP
    )
  })

  test("Arrow keys, Home, and End move single roving focus cleanly", async () => {
    const view = mount(
      gridMatrix,
      { defaultValue: cloneGrid(SMALL_GRID) },
      SMALL_MARKUP
    )
    try {
      await view.keys("Tab")
      expect(document.activeElement).toBe(view.part("cell", "0:0"))
      expect(view.part("cell", "0:0")?.getAttribute("tabindex")).toBe("0")
      expect(view.part("cell", "0:1")?.getAttribute("tabindex")).toBe("-1")

      await view.keys("ArrowRight", "ArrowDown")
      expect(document.activeElement).toBe(view.part("cell", "1:1"))
      expect(view.state.active).toEqual({ row: 1, col: 1 })
      expect(view.part("cell", "1:1")?.getAttribute("tabindex")).toBe("0")
      expect(view.part("cell", "0:0")?.getAttribute("tabindex")).toBe("-1")

      await view.keys("End")
      expect(view.state.active).toEqual({ row: 1, col: 3 })

      await view.keys("Home")
      expect(view.state.active).toEqual({ row: 1, col: 0 })

      await view.keys("Control+End")
      expect(view.state.active).toEqual({ row: 2, col: 3 })

      await view.keys("Control+Home")
      expect(view.state.active).toEqual({ row: 0, col: 0 })
    } finally {
      view.unmount()
    }
  })

  test("Shift+Arrow extends 2D cell range with edge attributes and Escape clears", async () => {
    const view = mount(
      gridMatrix,
      { defaultValue: cloneGrid(SMALL_GRID) },
      SMALL_MARKUP
    )
    try {
      await view.keys("Tab", "Shift+ArrowRight", "Shift+ArrowRight", "Shift+ArrowDown")
      expect(view.api.getBounds()).toEqual({
        top: 0,
        left: 0,
        bottom: 1,
        right: 2,
      })
      expect(view.part("cell", "0:0")?.hasAttribute("data-selected")).toBe(true)
      expect(view.part("cell", "1:2")?.hasAttribute("data-selected")).toBe(true)
      expect(view.part("cell", "0:3")?.hasAttribute("data-selected")).toBe(false)
      expect(view.part("cell", "0:0")?.getAttribute("data-range-edge")).toContain("top")
      expect(view.part("cell", "0:0")?.getAttribute("data-range-edge")).toContain("left")
      expect(view.part("cell", "1:2")?.getAttribute("data-range-edge")).toContain("bottom")
      expect(view.part("cell", "1:2")?.getAttribute("data-range-edge")).toContain("right")

      expect(view.api.rangeTsv()).toBe("TRAIN\t.\tINFER\n.\tEVAL\t.")

      await view.keys("Escape")
      expect(view.state.range).toBeNull()
      expect(view.part("cell", "1:2")?.hasAttribute("data-selected")).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("Space and Enter toggle cell state and defragCluster compacts lanes to 0%", async () => {
    const view = mount(
      gridMatrix,
      { defaultValue: cloneGrid(SMALL_GRID), defaultBrush: "infer" },
      SMALL_MARKUP
    )
    try {
      await view.keys("Tab")
      expect(view.state.value[0][0]).toBe("train")

      await view.keys("Space")
      expect(view.state.value[0][0]).toBe("empty")
      expect(view.part("cell", "0:0")?.getAttribute("data-kind")).toBe("empty")

      await view.keys("Enter")
      expect(view.state.value[0][0]).toBe("infer")
      expect(view.part("cell", "0:0")?.getAttribute("data-kind")).toBe("infer")

      await view.keys("ArrowRight")
      await view.keys("Space")
      expect(view.state.value[0][1]).toBe("infer")

      view.api.defragCluster()
      expect(computeClusterTelemetry(view.state.value).fragmentationPercent).toBe(0)
      expect(view.state.value[1][0]).toBe("eval")
      expect(view.state.value[1][1]).toBe("train")
      expect(view.state.value[2][0]).toBe("infer")
    } finally {
      view.unmount()
    }
  })
})

describe("A08 2D Grid Matrix Demo", () => {
  test("exports gallery metadata and renders 72 cells at 68% fragmentation", () => {
    expect(meta.id).toBe("55-agent-grid-matrix")
    expect(meta.number).toBe("A08")
    expect(meta.title).toBe("2D Grid Matrix · Range & Defrag")
    expect(meta.uiSdkBehaviors).toContain("createGridFocus")
    expect(meta.uiSdkBehaviors).toContain("createCellRange")
    expect(meta.uiSdkBehaviors).toContain("cellsToText")

    render(<Demo agent={agent} />)
    expect(screen.getAllByRole("gridcell")).toHaveLength(72)
    expect(screen.getByTestId("frag-readout").textContent).toBe("68%")
  })

  test("agent.snapshot() names every control and agent.act() defrags cluster to 0%", async () => {
    const writeTextSpy = vi.fn()
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextSpy },
      configurable: true,
    })

    render(<Demo agent={agent} />)

    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no label`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const expected of [
      "GPU Compute Matrix",
      "Play Demo",
      "Start Sweep",
      "Workload Brush",
      "Paint Block",
      "Clear Block",
      "Duplicate Selection",
      "Agent: Defrag & Pack Cluster",
      "Restore Fragmented",
    ]) {
      expect(labels, `${expected} is missing from snapshot`).toContain(expected)
    }

    const matrixEntry = components.find(
      (entry) => entry.label === "GPU Compute Matrix"
    )
    expect(matrixEntry?.actions).toContain("defragCluster")

    expect(screen.getByTestId("frag-readout").textContent).toBe("68%")

    const result = await agent.act({
      steps: [{ ref: "GPU Compute Matrix", action: "defragCluster" }],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(screen.getByTestId("frag-readout").textContent).toBe("0%")
    expect(screen.getByTestId("agent-log").getAttribute("data-source")).toBe(
      "agent"
    )
    expect(writeTextSpy).not.toHaveBeenCalled()
  })

  test("keyboard Shift+Arrow selects 2D range, updates TSV preview, and Paint/Clear/Duplicate mutate grid", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    const firstCell = screen.getByRole("gridcell", { name: /H100-A T01/i })
    firstCell.focus()
    expect(document.activeElement).toBe(firstCell)

    await user.keyboard("{Shift>}{ArrowRight}{ArrowDown}{/Shift}")
    expect(screen.getByTestId("range-chip").textContent).toContain(
      "H100-A..B × T01..T02"
    )
    expect(screen.getByTestId("tsv-preview").textContent).toBe(
      "TRAIN\tTRAIN\nINFER\tINFER"
    )

    await user.click(screen.getByRole("button", { name: "Clear Block" }))
    expect(screen.getByTestId("tsv-preview").textContent).toBe(".\t.\n.\t.")

    await user.click(screen.getByRole("button", { name: "Paint Block" }))
    expect(screen.getByTestId("tsv-preview").textContent).toBe(
      "INFER\tINFER\nINFER\tINFER"
    )

    await user.click(
      screen.getByRole("button", { name: "Duplicate Selection" })
    )
    expect(screen.getByTestId("range-chip").textContent).toContain(
      "H100-A..B × T03..T04"
    )
    expect(screen.getByTestId("tsv-preview").textContent).toBe(
      "INFER\tINFER\nINFER\tINFER"
    )
  })

  test("Play Demo runs 8.5s choreography to 0% defrag and Stop Demo halts cleanly", async () => {
    vi.useFakeTimers()
    const writeTextSpy = vi.fn()
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextSpy },
      configurable: true,
    })

    render(<Demo agent={agent} />)

    const playBtn = screen.getByRole("button", { name: "Play Demo" })
    fireEvent.click(playBtn)

    const stopBtn = screen.getByRole("button", { name: "Stop Demo" })
    expect(stopBtn).toBeTruthy()
    expect(
      screen.getByRole("status", { name: "Demo choreography stage" }).textContent
    ).toContain("PLAYHEAD SWEEP")

    act(() => {
      vi.advanceTimersByTime(2600)
    })
    expect(screen.getByTestId("range-chip").textContent).toContain(
      "H100-B..D × T04..T07"
    )

    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByTestId("tsv-preview").textContent).toContain(
      "INFER\tINFER\tINFER\tINFER"
    )

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1800)
    })
    expect(screen.getByTestId("frag-readout").textContent).toBe("0%")

    fireEvent.click(screen.getByRole("button", { name: "Stop Demo" }))
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
    expect(writeTextSpy).not.toHaveBeenCalled()
  })

  test("Agent Defrag button, Restore Fragmented, row/column headers, brush switch, and RTL arrows work end-to-end", async () => {
    const user = userEvent.setup()
    render(
      <div dir="rtl">
        <Demo agent={agent} />
      </div>
    )

    expect(screen.getByTestId("frag-readout").textContent).toBe("68%")

    const agentBtn = screen.getByRole("button", {
      name: "Agent: Defrag & Pack Cluster",
    })
    await user.click(agentBtn)
    await waitFor(() => {
      expect(screen.getByTestId("frag-readout").textContent).toBe("0%")
    })

    await user.click(
      screen.getByRole("button", { name: "Restore Fragmented" })
    )
    expect(screen.getByTestId("frag-readout").textContent).toBe("68%")

    const rowHeader = screen.getByRole("rowheader", { name: /H100-B/i })
    fireEvent.pointerDown(rowHeader)
    expect(screen.getByTestId("range-chip").textContent).toContain(
      "H100-B × T01..T12"
    )

    const colHeader = screen.getByRole("columnheader", { name: /T04/i })
    fireEvent.pointerDown(colHeader)
    expect(screen.getByTestId("range-chip").textContent).toContain(
      "H100-A..F × T04"
    )

    const brushResult = await agent.act({
      steps: [{ ref: "Workload Brush", action: "setValue", args: ["TRAIN"] }],
    })
    expect(brushResult.ok, brushResult.error?.message).toBe(true)

    await user.click(screen.getByRole("button", { name: "Paint Block" }))
    expect(screen.getByTestId("tsv-preview").textContent).toBe(
      "TRAIN\nTRAIN\nTRAIN\nTRAIN\nTRAIN\nTRAIN"
    )

    const cell01 = screen.getByRole("gridcell", { name: /H100-A T02/i })
    fireEvent.pointerDown(cell01)
    cell01.focus()
    await user.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(
      screen.getByRole("gridcell", { name: /H100-A T01/i })
    )
  })
})
