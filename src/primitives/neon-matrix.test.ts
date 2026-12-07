import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { describe, expect, test, vi } from "vitest"
import { neonMatrix } from "./neon-matrix"

const ROWS = [
  { id: "lead" as const, label: "Lead", freq: 523.25 },
  { id: "arp" as const, label: "Arp", freq: 392 },
]

const COLS = [
  { id: "1" as const, label: "1", index: 0 },
  { id: "2" as const, label: "2", index: 1 },
]

const MARKUP = `
  <root aria-label="Neon Sequencer Grid">
    <row id="lead">
      <cell value="lead:1" row="lead" column="1">Lead 1</cell>
      <cell value="lead:2" row="lead" column="2">Lead 2</cell>
    </row>
    <row id="arp">
      <cell value="arp:1" row="arp" column="1">Arp 1</cell>
      <cell value="arp:2" row="arp" column="2">Arp 2</cell>
    </row>
  </root>
`

describe("neonMatrix primitive", () => {
  test("roving focus moves in 2D and toggles pads with Space, Enter, and click", async () => {
    const view = mount(
      neonMatrix,
      { rows: ROWS, columns: COLS, defaultValue: ["lead:1"] },
      MARKUP
    )
    try {
      const cells = Array.from(view.root.querySelectorAll('[role="gridcell"]'))
      expect(cells).toHaveLength(4)
      expect(cells.filter((el) => el.getAttribute("tabindex") === "0")).toHaveLength(1)
      expect(view.part("cell", "lead:1")?.getAttribute("aria-selected")).toBe("true")
      expect(view.part("cell", "arp:2")?.getAttribute("aria-selected")).toBe("false")

      await view.keys("Tab")
      expect(document.activeElement).toBe(view.part("cell", "lead:1"))

      await view.keys("ArrowRight", "ArrowDown")
      expect(document.activeElement).toBe(view.part("cell", "arp:2"))

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("cell", "arp:2"))

      await view.keys("Space")
      expect(view.state.value).toEqual(["lead:1", "arp:2"])
      expect(view.part("cell", "arp:2")?.getAttribute("aria-selected")).toBe("true")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "item-press",
        source: "keyboard",
      })

      await view.keys("Home", "ArrowUp", "Enter")
      expect(document.activeElement).toBe(view.part("cell", "lead:1"))
      expect(view.state.value).toEqual(["arp:2"])

      await view.click(view.part("cell", "arp:1")!)
      expect(view.state.value).toEqual(["arp:2", "arp:1"])
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "item-press",
        source: "mouse",
      })
    } finally {
      view.unmount()
    }
  })

  test("cancel() prevents value updates and reports details", async () => {
    const onValueChange = vi.fn((_next, details) => {
      details.cancel()
    })
    const view = mount(
      neonMatrix,
      { rows: ROWS, columns: COLS, defaultValue: ["lead:1"], onValueChange },
      MARKUP
    )
    try {
      await view.click(view.part("cell", "lead:2")!)
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(view.state.value).toEqual(["lead:1"])
    } finally {
      view.unmount()
    }
  })

  test("agent actions togglePad, setValue, and clearAll work and validate pad keys", () => {
    const view = mount(
      neonMatrix,
      { rows: ROWS, columns: COLS, defaultValue: [] },
      MARKUP
    )
    try {
      view.api.setValue(["lead:1", "arp:2"])
      expect(view.state.value).toEqual(["lead:1", "arp:2"])

      view.api.togglePad("lead:1")
      expect(view.state.value).toEqual(["arp:2"])

      view.api.clearAll()
      expect(view.state.value).toEqual([])

      expect(() => view.api.togglePad("bad:99")).toThrow('Unknown pad "bad:99".')
    } finally {
      view.unmount()
    }
  })

  test("renders cleanly on server and mirrors horizontal arrows in RTL", async () => {
    const html = checkServer(neonMatrix, { rows: ROWS, columns: COLS }, MARKUP)
    expect(html).toContain('role="grid"')
    expect(html).toContain('role="gridcell"')

    await checkDirection(neonMatrix, { rows: ROWS, columns: COLS }, MARKUP)
  })
})
