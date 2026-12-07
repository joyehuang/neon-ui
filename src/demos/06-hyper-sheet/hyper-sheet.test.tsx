import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { cellsToText, textToCells } from "@ui-sdk/core"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { stageChanges } from "@ui-sdk/react/history"
import { describe, expect, test } from "vitest"
import {
  AI_WHAT_IF_MATRIX,
  INITIAL_MATRIX,
  cloneMatrix,
  computeRangeStats,
  evaluateMatrix,
} from "./formula"
import { hyperSheet } from "./hyper-sheet"
import { Demo, meta } from "./index"

const agent = createAgent()

const SMALL_MATRIX = [
  ["10", "20", "=SUM(A1:B1)"],
  ["30", "40", "=AVG(A2:B2)"],
  ["=SUM(A1:A2)", "=SUM(B1:B2)", "=DELTA(A1,B2)"],
]

const SMALL_MARKUP = `
<root aria-label="Test sheet">
  <header-row>
    <col-header id="c0" col="0">A</col-header>
    <col-header id="c1" col="1">B</col-header>
    <col-header id="c2" col="2">C</col-header>
  </header-row>
  <row id="r0" rowIndex="0">
    <row-header id="rh0" row="0">R1</row-header>
    <cell id="0:0" row="0" col="0">10<input id="0:0" /></cell>
    <cell id="0:1" row="0" col="1">20<input id="0:1" /></cell>
    <cell id="0:2" row="0" col="2">=SUM(A1:B1)<input id="0:2" /></cell>
  </row>
  <row id="r1" rowIndex="1">
    <row-header id="rh1" row="1">R2</row-header>
    <cell id="1:0" row="1" col="0">30<input id="1:0" /></cell>
    <cell id="1:1" row="1" col="1">40<input id="1:1" /></cell>
    <cell id="1:2" row="1" col="2">=AVG(A2:B2)<input id="1:2" /></cell>
  </row>
  <row id="r2" rowIndex="2">
    <row-header id="rh2" row="2">R3</row-header>
    <cell id="2:0" row="2" col="0">=SUM(A1:A2)<input id="2:0" /></cell>
    <cell id="2:1" row="2" col="1">=SUM(B1:B2)<input id="2:1" /></cell>
    <cell id="2:2" row="2" col="2">=DELTA(A1,B2)<input id="2:2" /></cell>
  </row>
</root>
`

describe("formula engine", () => {
  test("evaluates SUM, AVG, DELTA, chained formulas, cycles, and div-by-zero", () => {
    const evaluated = evaluateMatrix(INITIAL_MATRIX)
    expect(evaluated[0][4].value).toBeCloseTo(576.4, 1)
    expect(evaluated[0][5].value).toBeCloseTo(144.1, 1)
    expect(evaluated[0][6].text).toBe("+45.3%")
    expect(evaluated[5][0].value).toBeCloseTo(597.9, 1)
    expect(evaluated[5][4].value).toBeCloseTo(2979.3, 1)

    const stats = computeRangeStats(evaluated, { top: 0, left: 0, bottom: 1, right: 1 })
    expect(stats.refLabel).toBe("A1:B2")
    expect(stats.count).toBe(4)
    expect(stats.sum).toBeCloseTo(567.1, 1)

    const cyclic = evaluateMatrix([
      ["=B1+1", "=A1+1"],
      ["10", "=A2/0"],
    ])
    expect(cyclic[0][0].error).toBe("#CYCLE!")
    expect(cyclic[1][1].error).toBe("#DIV/0!")
  })
})

describe("hyperSheet primitive", () => {
  test("passes checkServer and checkDirection (LTR and RTL)", async () => {
    const html = checkServer(
      hyperSheet,
      { defaultValue: cloneMatrix(SMALL_MATRIX) },
      SMALL_MARKUP
    )
    expect(html).toContain('role="grid"')
    expect(html).toContain('role="gridcell"')

    await checkDirection(
      hyperSheet,
      { defaultValue: cloneMatrix(SMALL_MATRIX) },
      SMALL_MARKUP
    )
  })

  test("2D grid navigation moves single roving tab stop with arrows, Home, End", async () => {
    const view = mount(
      hyperSheet,
      { defaultValue: cloneMatrix(SMALL_MATRIX) },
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
      expect(view.state.active).toEqual({ row: 1, col: 2 })

      await view.keys("Home")
      expect(view.state.active).toEqual({ row: 1, col: 0 })

      await view.keys("Control+End")
      expect(view.state.active).toEqual({ row: 2, col: 2 })

      await view.keys("Control+Home")
      expect(view.state.active).toEqual({ row: 0, col: 0 })
    } finally {
      view.unmount()
    }
  })

  test("Shift+Arrow block selection sets bounds, data-selected, range edges, and Escape clears", async () => {
    const view = mount(
      hyperSheet,
      { defaultValue: cloneMatrix(SMALL_MATRIX) },
      SMALL_MARKUP
    )
    try {
      await view.keys("Tab", "Shift+ArrowRight", "Shift+ArrowDown")
      expect(view.api.getBounds()).toEqual({ top: 0, left: 0, bottom: 1, right: 1 })
      expect(view.part("cell", "0:0")?.hasAttribute("data-selected")).toBe(true)
      expect(view.part("cell", "1:1")?.hasAttribute("data-selected")).toBe(true)
      expect(view.part("cell", "0:0")?.getAttribute("data-range-edge")).toContain("top")
      expect(view.part("cell", "0:0")?.getAttribute("data-range-edge")).toContain("left")
      expect(view.part("cell", "1:1")?.getAttribute("data-range-edge")).toContain("bottom")
      expect(view.part("cell", "1:1")?.getAttribute("data-range-edge")).toContain("right")
      expect(view.part("cell", "0:2")?.hasAttribute("data-selected")).toBe(false)

      await view.keys("Shift+ ")
      expect(view.api.getBounds()).toEqual({ top: 0, left: 0, bottom: 1, right: 2 })

      await view.keys("Escape")
      expect(view.state.range).toBeNull()
      expect(view.part("cell", "1:1")?.hasAttribute("data-selected")).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("cellsToText, textToCells, copyText, and pasteText round-trip TSV blocks", async () => {
    const tsv = cellsToText([
      ["10", "20"],
      ["30", "40"],
    ])
    expect(tsv).toBe("10\t20\n30\t40")
    expect(textToCells(tsv)).toEqual([
      ["10", "20"],
      ["30", "40"],
    ])

    const view = mount(
      hyperSheet,
      { defaultValue: cloneMatrix(SMALL_MATRIX) },
      SMALL_MARKUP
    )
    try {
      await view.keys("Tab", "Shift+ArrowRight", "Shift+ArrowDown")
      expect(view.api.copyText()).toBe("10\t20\n30\t40")

      await view.keys("Escape", "ArrowRight", "ArrowDown")
      expect(view.state.active).toEqual({ row: 1, col: 1 })

      view.api.pasteText("99\t88\n77\t66")
      expect(view.state.value[1][1]).toBe("99")
      expect(view.state.value[1][2]).toBe("88")
      expect(view.state.value[2][1]).toBe("77")
      expect(view.state.value[2][2]).toBe("66")

      const copyPayload: Record<string, string> = {}
      const copyEvent = new Event("copy", { bubbles: true, cancelable: true })
      Object.defineProperty(copyEvent, "clipboardData", {
        value: { setData: (type: string, data: string) => { copyPayload[type] = data } },
      })
      view.part("cell", "1:1")!.dispatchEvent(copyEvent)
      expect(copyPayload["text/plain"]).toBe("99\t88\n77\t66")

      await view.keys("Escape", "Control+Home")
      const pasteEvent = new Event("paste", { bubbles: true, cancelable: true })
      Object.defineProperty(pasteEvent, "clipboardData", {
        value: { getData: () => "500\t600" },
      })
      view.part("cell", "0:0")!.dispatchEvent(pasteEvent)
      expect(view.state.value[0][0]).toBe("500")
      expect(view.state.value[0][1]).toBe("600")
    } finally {
      view.unmount()
    }
  })

  test("typing a printable character starts inline edit and header clicks select rows/cols", async () => {
    const view = mount(
      hyperSheet,
      { defaultValue: cloneMatrix(SMALL_MATRIX) },
      SMALL_MARKUP
    )
    try {
      await view.keys("Tab", "7")
      expect(view.state.editing).toBe("0:0")
      const editor = view.part("input", "0:0") as HTMLInputElement
      expect(editor.value).toBe("7")
      editor.value = "77"
      await view.keys("Enter")
      expect(view.state.value[0][0]).toBe("77")

      fireEvent.pointerDown(view.part("col-header", "c1")!)
      expect(view.api.getBounds()).toEqual({ top: 0, left: 1, bottom: 2, right: 1 })
      expect(view.part("col-header", "c1")?.getAttribute("aria-selected")).toBe("true")

      fireEvent.pointerDown(view.part("row-header", "rh2")!)
      expect(view.api.getBounds()).toEqual({ top: 2, left: 0, bottom: 2, right: 2 })
      expect(view.part("row-header", "rh2")?.getAttribute("aria-selected")).toBe("true")
    } finally {
      view.unmount()
    }
  })

  test("inline edit commits on Enter, cancels on Escape, moves on Tab, and supports undo/redo", async () => {
    const view = mount(
      hyperSheet,
      { defaultValue: cloneMatrix(SMALL_MATRIX) },
      SMALL_MARKUP
    )
    try {
      await view.keys("Tab", "Enter")
      expect(view.state.editing).toBe("0:0")
      const editor = view.part("input", "0:0") as HTMLInputElement
      expect(editor.isConnected).toBe(true)
      expect(editor.value).toBe("10")

      editor.value = "999"
      await view.keys("Escape")
      expect(view.state.editing).toBeNull()
      expect(view.state.value[0][0]).toBe("10")

      await view.keys("Enter")
      const editor2 = view.part("input", "0:0") as HTMLInputElement
      editor2.value = "250"
      await view.keys("Enter")
      expect(view.state.editing).toBeNull()
      expect(view.state.value[0][0]).toBe("250")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "input-commit",
      })

      const cell01 = view.part("cell", "0:1")!
      fireEvent.dblClick(cell01)
      expect(view.state.editing).toBe("0:1")
      const editor01 = view.part("input", "0:1") as HTMLInputElement
      editor01.value = "350"
      await view.keys("Tab")
      expect(view.state.editing).toBeNull()
      expect(view.state.value[0][1]).toBe("350")
      expect(view.state.active).toEqual({ row: 0, col: 2 })

      expect(view.state.canUndo).toBe(true)
      view.api.undo()
      expect(view.state.value[0][1]).toBe("20")
      expect(view.state.canRedo).toBe(true)
      view.api.redo()
      expect(view.state.value[0][1]).toBe("350")
    } finally {
      view.unmount()
    }
  })
})

describe("Demo 06 Hyper-Sheet agent & UI integration", () => {
  test("exports contract metadata and exposes named controls in agent.snapshot()", async () => {
    expect(meta.id).toBe("06-hyper-sheet")
    expect(meta.number).toBe("06")
    expect(meta.uiSdkBehaviors).toContain("createCellRange")
    expect(meta.uiSdkBehaviors).toContain("stageChanges")

    render(<Demo agent={agent} />)

    const visible = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of visible) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
    }

    const sheet = visible.find((entry) => entry.component === "hyper-sheet")
    expect(sheet).toBeDefined()
    expect(sheet?.label).toBe("Hyper-Sheet Matrix")
    expect(sheet?.actions).toEqual([
      "setValue",
      "setCell",
      "setRange",
      "selectRange",
      "undo",
    ])
    expect(Array.isArray(sheet?.value)).toBe(true)

    const labels = visible.map((entry) => entry.label)
    expect(labels).not.toContain("Agent: Run Q4 Hyper-Growth Scenario")
    expect(labels).not.toContain("Preview AI 2027 Forecast")
  })

  test("agent.act() mutates cells/ranges, recalculates formulas, and undoes", async () => {
    render(<Demo agent={agent} />)

    const actResult = await agent.act({
      steps: [
        { ref: "Hyper-Sheet Matrix", action: "setCell", args: ["A1", "200.0"] },
        {
          ref: "Hyper-Sheet Matrix",
          action: "setRange",
          args: [0, 2, [["250.0", "300.0"]]],
        },
        { ref: "Hyper-Sheet Matrix", action: "selectRange", args: ["A1:D1"] },
      ],
    })
    expect(actResult.ok, actResult.error?.message).toBe(true)

    await waitFor(() => {
      expect(screen.getByText("source: agent")).toBeTruthy()
      expect(screen.getByText("A1:D1")).toBeTruthy()
      expect(
        screen.getByLabelText<HTMLInputElement>("Formula bar expression").value
      ).toBe("200.0")
    })

    const e1Cell = screen.getByRole("gridcell", { name: "H200-A TOTAL E1" })
    expect(e1Cell.textContent).toContain("884.2")

    const cellRes = await agent.act({
      steps: [{ ref: "Hyper-Sheet Matrix", action: "setCell", args: ["B2", "310.0"] }],
    })
    expect(cellRes.ok, cellRes.error?.message).toBe(true)

    await waitFor(() => {
      expect(
        screen.getByLabelText<HTMLInputElement>("Formula bar expression").value
      ).toBe("310.0")
    })

    const undoB2 = await agent.act({
      steps: [{ ref: "Hyper-Sheet Matrix", action: "undo" }],
    })
    expect(undoB2.ok, undoB2.error?.message).toBe(true)

    const undoRes = await agent.act({
      steps: [{ ref: "Hyper-Sheet Matrix", action: "undo" }],
    })
    expect(undoRes.ok, undoRes.error?.message).toBe(true)

    await waitFor(() => {
      expect(e1Cell.textContent).toContain("658.0")
    })
  })

  test("stageChanges previews AI forecast on live grid and reverts cleanly", async () => {
    render(<Demo agent={agent} />)

    const fleetTotalCell = screen.getByRole("gridcell", { name: "FLEET TOTAL E6" })
    expect(fleetTotalCell.textContent).toContain("2,979.3")

    const staged = await stageChanges(agent, [
      { ref: "Hyper-Sheet Matrix", value: cloneMatrix(AI_WHAT_IF_MATRIX) },
    ])
    expect(staged.applied).toHaveLength(1)

    await waitFor(() => {
      expect(fleetTotalCell.textContent).toContain("4,057.5")
    })

    const unresolved = await staged.revert()
    expect(unresolved).toHaveLength(0)

    await waitFor(() => {
      expect(fleetTotalCell.textContent).toContain("2,979.3")
    })
  })

  test("Agent Arena buttons run macro and AI What-If preview/revert/accept end-to-end", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    const fleetTotalCell = screen.getByRole("gridcell", { name: "FLEET TOTAL E6" })
    const initialTotal = fleetTotalCell.textContent

    await user.click(
      screen.getByRole("button", { name: "Agent: Run Q4 Hyper-Growth Scenario" })
    )
    await waitFor(() => {
      expect(fleetTotalCell.textContent).not.toBe(initialTotal)
      expect(screen.getByText("source: agent")).toBeTruthy()
      expect(
        screen.getByLabelText<HTMLInputElement>("Formula bar expression").value
      ).toBe("184.0")
    })

    const afterMacroTotal = fleetTotalCell.textContent
    const previewBtn = screen.getByRole("button", { name: "Preview AI 2027 Forecast" })

    await user.click(previewBtn)
    await waitFor(() => {
      expect(screen.getByText("AI WHAT-IF STAGED")).toBeTruthy()
      expect(fleetTotalCell.textContent).toContain("4,057.5")
      expect(previewBtn.getAttribute("aria-disabled")).toBe("true")
    })

    // Clicking Preview again while staged must be ignored so original baseline is preserved.
    await user.click(previewBtn)
    await user.click(screen.getByRole("button", { name: "Revert to Original" }))
    await waitFor(() => {
      expect(screen.queryByText("AI WHAT-IF STAGED")).toBeNull()
      expect(fleetTotalCell.textContent).toBe(afterMacroTotal)
      expect(previewBtn.getAttribute("aria-disabled")).toBeNull()
    })

    await user.click(
      screen.getByRole("button", { name: "Preview AI 2027 Forecast" })
    )
    await waitFor(() => {
      expect(screen.getByText("AI WHAT-IF STAGED")).toBeTruthy()
    })
    await user.click(screen.getByRole("button", { name: "Accept AI Forecast" }))
    await waitFor(() => {
      expect(screen.queryByText("AI WHAT-IF STAGED")).toBeNull()
      expect(fleetTotalCell.textContent).toContain("4,057.5")
    })
  })
})
