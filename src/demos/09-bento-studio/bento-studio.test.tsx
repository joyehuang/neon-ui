import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { colorDistance, parseColor } from "@ui-sdk/react/color"
import { stageChanges } from "@ui-sdk/react/history"
import { describe, expect, test, vi } from "vitest"
import { BENTO_PRESETS, DEFAULT_BENTO_LAYOUT } from "./bento-data"
import { bentoGrid } from "./bento-grid"
import { Demo, meta } from "./index"

const PRIMITIVE_MARKUP = `
  <root aria-label="Bento Grid Architect">
    <tile value="aurora" span="2x2" shader="aurora">Aurora Mesh</tile>
    <tile value="spotlight" span="2x1" shader="spotlight">Magnetic Spotlight</tile>
    <tile value="kinetic-ring" span="1x1" shader="prism">Kinetic Stat Ring</tile>
    <tile value="pulse-wave" span="1x1" shader="hologram">Live Pulse Wave</tile>
    <tile value="tilt-badge" span="2x1" shader="prism">3D Tilt Badge</tile>
    <tile value="floating-matrix" span="2x1" shader="obsidian">Floating Matrix</tile>
  </root>
`

describe("bentoGrid primitive", () => {
  test("spatialMove navigates 2D asymmetric Bento tiles with one roving tab stop", async () => {
    const view = mount(bentoGrid, { defaultValue: DEFAULT_BENTO_LAYOUT }, PRIMITIVE_MARKUP)
    try {
      const tiles = Array.from(view.root.querySelectorAll('[role="option"]'))
      expect(tiles).toHaveLength(6)
      expect(tiles.filter((el) => el.getAttribute("tabindex") === "0")).toHaveLength(1)

      await view.keys("Tab")
      expect(document.activeElement).toBe(view.part("tile", "aurora"))

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("tile", "kinetic-ring"))

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("tile", "pulse-wave"))

      await view.keys("ArrowLeft")
      expect(document.activeElement).toBe(view.part("tile", "kinetic-ring"))

      await view.keys("ArrowUp")
      expect(document.activeElement).toBe(view.part("tile", "spotlight"))

      // spatialMove prioritizes straight-ahead alignment (dx=0) over off-axis tiles.
      await view.keys("ArrowDown")
      expect(document.activeElement).toBe(view.part("tile", "floating-matrix"))

      await view.keys("ArrowLeft")
      expect(document.activeElement).toBe(view.part("tile", "tilt-badge"))

      await view.keys("ArrowUp")
      expect(document.activeElement).toBe(view.part("tile", "aurora"))

      await view.keys("End")
      expect(document.activeElement).toBe(view.part("tile", "floating-matrix"))

      await view.keys("Home")
      expect(document.activeElement).toBe(view.part("tile", "aurora"))
    } finally {
      view.unmount()
    }
  })

  test("multi-selection supports Space, Shift+Arrow, Cmd/Shift+Click, and Ctrl+A", async () => {
    const view = mount(bentoGrid, { defaultValue: DEFAULT_BENTO_LAYOUT }, PRIMITIVE_MARKUP)
    try {
      await view.keys("Tab", "Space")
      expect(view.state.selected).toEqual(["aurora"])
      expect(view.part("tile", "aurora")?.getAttribute("aria-selected")).toBe("true")
      expect(view.part("tile", "aurora")?.hasAttribute("data-selected")).toBe(true)

      await view.keys("Shift+ArrowRight")
      expect(view.state.selected).toEqual(["aurora", "spotlight", "kinetic-ring"])

      const pulseEl = view.part("tile", "pulse-wave")!
      fireEvent.click(pulseEl, { metaKey: true })
      expect(view.state.selected).toEqual(["aurora", "spotlight", "kinetic-ring", "pulse-wave"])

      const tiltEl = view.part("tile", "tilt-badge")!
      fireEvent.click(tiltEl, { shiftKey: true })
      expect(view.state.selected).toContain("tilt-badge")

      await view.keys("Control+a")
      expect(view.state.selected).toHaveLength(6)

      await view.keys("Control+a")
      expect(view.state.selected).toEqual([])

      fireEvent.click(view.part("tile", "kinetic-ring")!)
      expect(view.state.selected).toEqual(["kinetic-ring"])
    } finally {
      view.unmount()
    }
  })

  test("keyboard reorder shows live drop indicators, supports Escape cancel, and commits group moves", async () => {
    const view = mount(bentoGrid, { defaultValue: DEFAULT_BENTO_LAYOUT }, PRIMITIVE_MARKUP)
    try {
      await view.keys("Tab", "Enter")
      expect(view.root.hasAttribute("data-reordering")).toBe(true)
      expect(view.part("tile", "aurora")?.hasAttribute("data-grabbed")).toBe(true)
      expect(view.part("tile", "aurora")?.getAttribute("data-drop-slot")).toBe("1")
      expect(view.part("tile", "spotlight")?.hasAttribute("data-drop-before")).toBe(true)

      await view.keys("ArrowRight")
      expect(view.part("tile", "aurora")?.getAttribute("data-drop-slot")).toBe("2")
      expect(view.part("tile", "spotlight")?.hasAttribute("data-drop-after")).toBe(true)

      await view.keys("Escape")
      expect(view.root.hasAttribute("data-reordering")).toBe(false)
      expect(view.state.value.map((t) => t.id)).toEqual(DEFAULT_BENTO_LAYOUT.map((t) => t.id))

      await view.keys("Enter", "ArrowRight", "Enter")
      expect(view.state.value[0].id).toBe("spotlight")
      expect(view.state.value[1].id).toBe("aurora")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "move-key",
        source: "keyboard",
      })

      fireEvent.click(view.part("tile", "spotlight")!)
      fireEvent.click(view.part("tile", "aurora")!, { metaKey: true })
      expect(view.state.selected).toEqual(["spotlight", "aurora"])

      await view.keys("Enter")
      expect(view.part("tile", "spotlight")?.hasAttribute("data-moving")).toBe(true)
      expect(view.part("tile", "aurora")?.hasAttribute("data-moving")).toBe(true)
      await view.keys("End", "Enter")
      expect(view.state.value.slice(-2).map((t) => t.id)).toEqual(["spotlight", "aurora"])
    } finally {
      view.unmount()
    }
  })

  test("cancel() stops layout changes and API methods validate inputs", () => {
    const onValueChange = vi.fn((_next, details) => {
      details.cancel()
    })
    const view = mount(
      bentoGrid,
      { defaultValue: DEFAULT_BENTO_LAYOUT, onValueChange },
      PRIMITIVE_MARKUP
    )
    try {
      view.api.resizeTile("aurora", "1x1")
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(view.state.value[0].span).toBe("2x2")

      expect(() => view.api.reorderTile("unknown", 0)).toThrow('Unknown tile "unknown"')
      expect(() => view.api.reorderTile("aurora", 99)).toThrow("Target index 99")
      expect(() => view.api.resizeTile("aurora", "9x9" as "1x1")).toThrow('Invalid span "9x9"')
      expect(() => view.api.applyPreset("missing")).toThrow('Unknown preset "missing"')
    } finally {
      view.unmount()
    }
  })

  test("renders cleanly on server and mirrors horizontal arrows in RTL", async () => {
    const html = checkServer(bentoGrid, { defaultValue: DEFAULT_BENTO_LAYOUT }, PRIMITIVE_MARKUP)
    expect(html).toContain('role="listbox"')
    expect(html).toContain('role="option"')
    expect(html).toContain('aria-multiselectable="true"')

    await checkDirection(bentoGrid, { defaultValue: DEFAULT_BENTO_LAYOUT }, PRIMITIVE_MARKUP)
  })
})

describe("Demo 09 Bento Studio & Agent Bridge", () => {
  const agent = createAgent()

  test("exports required metadata and every visible control is named in agent.snapshot()", () => {
    expect(meta.id).toBe("09-bento-studio")
    expect(meta.number).toBe("09")
    expect(meta.uiSdkBehaviors).toEqual([
      "createReorder",
      "createSelection",
      "spatialMove",
      "ColorPicker(OKLCH)",
      "stageChanges",
    ])

    render(<Demo agent={agent} />)

    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const expected of [
      "Bento Grid Architect",
      "OKLCH Aura Studio",
      "Gamut Envelope",
      "Tile Span Size",
      "Tile Shader Surface",
      "Select All Tiles",
      "Clear Tile Selection",
      "Reset Default Grid",
    ]) {
      expect(labels, `${expected} is missing from snapshot`).toContain(expected)
    }

    expect(labels).not.toContain("Preview AI Editorial Layout")
    expect(labels).not.toContain("Preview AI Cyber Hero")

    const gridEntry = components.find((entry) => entry.label === "Bento Grid Architect")
    expect(gridEntry?.actions).toEqual([
      "setValue",
      "reorderTile",
      "resizeTile",
      "applyPreset",
    ])
    expect(gridEntry?.items?.length).toBe(6)
  })

  test("agent.act() mutates Bento geometry, preset, and OKLCH ColorPicker directly", async () => {
    render(<Demo agent={agent} />)
    const grid = screen.getByRole("listbox", { name: "Bento Grid Architect" })

    const result = await agent.act({
      steps: [
        { ref: "Bento Grid Architect", action: "reorderTile", args: ["floating-matrix", 0] },
        { ref: "Bento Grid Architect", action: "resizeTile", args: ["floating-matrix", "2x2"] },
        { ref: "OKLCH Aura Studio", action: "setValue", args: ["oklch(0.76 0.21 158)"] },
      ],
    })

    expect(result.ok, result.error?.message).toBe(true)

    const tiles = within(grid).getAllByRole("option")
    expect(tiles[0].textContent).toContain("Floating Matrix")
    expect(tiles[0].getAttribute("data-span")).toBe("2x2")
    expect(screen.getByText(/SRC: AGENT/i)).toBeTruthy()

    const presetResult = await agent.act({
      steps: [{ ref: "Bento Grid Architect", action: "applyPreset", args: ["editorial"] }],
    })
    expect(presetResult.ok, presetResult.error?.message).toBe(true)
    expect(within(grid).getAllByRole("option")[0].textContent).toContain("Magnetic Spotlight")
  })

  test("stageChanges AI Redesign Previewer stages Bento + OKLCH live and supports Revert and Accept", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    const grid = screen.getByRole("listbox", { name: "Bento Grid Architect" })

    const initialFirstTile = within(grid).getAllByRole("option")[0]
    expect(initialFirstTile.textContent).toContain("Aurora Mesh")
    const oklchInput = screen.getByLabelText<HTMLInputElement>("OKLCH CSS Value")
    const initialColor = oklchInput.value

    await user.click(screen.getByRole("button", { name: "Preview AI Editorial Layout" }))

    await waitFor(() => {
      expect(screen.getByText(/STAGED PREVIEW ACTIVE/i)).toBeTruthy()
    })
    expect(within(grid).getAllByRole("option")[0].textContent).toContain("Magnetic Spotlight")
    expect(within(grid).getAllByRole("option")[0].getAttribute("data-span")).toBe("2x2")
    expect(oklchInput.value).not.toBe(initialColor)

    await user.click(screen.getByRole("button", { name: "Revert to Original" }))

    await waitFor(() => {
      expect(screen.queryByText(/STAGED PREVIEW ACTIVE/i)).toBeNull()
    })
    expect(within(grid).getAllByRole("option")[0].textContent).toContain("Aurora Mesh")
    expect(within(grid).getAllByRole("option")[0].getAttribute("data-span")).toBe("2x2")
    expect(colorDistance(parseColor(oklchInput.value)!, parseColor(initialColor)!)).toBeLessThan(
      0.01
    )

    await user.click(screen.getByRole("button", { name: "Preview AI Cyber Hero" }))
    await waitFor(() => {
      expect(screen.getByText(/STAGED PREVIEW ACTIVE/i)).toBeTruthy()
    })
    expect(within(grid).getAllByRole("option")[0].textContent).toContain("Kinetic Stat Ring")
    expect(within(grid).getAllByRole("option")[0].getAttribute("data-span")).toBe("2x2")

    await user.click(screen.getByRole("button", { name: "Accept AI Redesign" }))
    await waitFor(() => {
      expect(screen.queryByText(/STAGED PREVIEW ACTIVE/i)).toBeNull()
    })
    expect(within(grid).getAllByRole("option")[0].textContent).toContain("Kinetic Stat Ring")
  })

  test("switching staged previews directly preserves original baseline and Reset Default Grid clears staged banner", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    const grid = screen.getByRole("listbox", { name: "Bento Grid Architect" })
    const oklchInput = screen.getByLabelText<HTMLInputElement>("OKLCH CSS Value")
    const originalColor = oklchInput.value

    await user.click(screen.getByRole("button", { name: "Preview AI Editorial Layout" }))
    await waitFor(() => {
      expect(screen.getByText(/STAGED PREVIEW ACTIVE/i)).toBeTruthy()
    })
    expect(within(grid).getAllByRole("option")[0].textContent).toContain("Magnetic Spotlight")

    await user.click(screen.getByRole("button", { name: "Preview AI Cyber Hero" }))
    await waitFor(() => {
      const banner = screen.getByRole("status")
      expect(banner.textContent).toContain("AI Cyber Hero")
    })
    expect(within(grid).getAllByRole("option")[0].textContent).toContain("Kinetic Stat Ring")
    const banner = screen.getByRole("status")
    expect(banner.textContent).toContain(originalColor)
    expect(banner.textContent).not.toContain(BENTO_PRESETS.editorial.oklch)

    await user.click(screen.getByRole("button", { name: "Revert to Original" }))
    await waitFor(() => {
      expect(screen.queryByText(/STAGED PREVIEW ACTIVE/i)).toBeNull()
    })
    expect(within(grid).getAllByRole("option")[0].textContent).toContain("Aurora Mesh")
    expect(within(grid).getAllByRole("option")[0].getAttribute("data-span")).toBe("2x2")
    expect(colorDistance(parseColor(oklchInput.value)!, parseColor(originalColor)!)).toBeLessThan(
      0.01
    )

    await user.click(screen.getByRole("button", { name: "Preview AI Editorial Layout" }))
    await waitFor(() => {
      expect(screen.getByText(/STAGED PREVIEW ACTIVE/i)).toBeTruthy()
    })
    await user.click(screen.getByRole("button", { name: "Reset Default Grid" }))
    await waitFor(() => {
      expect(screen.queryByText(/STAGED PREVIEW ACTIVE/i)).toBeNull()
    })
    expect(within(grid).getAllByRole("option")[0].textContent).toContain("Aurora Mesh")
    expect(colorDistance(parseColor(oklchInput.value)!, parseColor(originalColor)!)).toBeLessThan(
      0.01
    )
  })

  test("direct stageChanges API stages and reverts both Bento Grid Architect and OKLCH Aura Studio", async () => {
    render(<Demo agent={agent} />)
    const grid = screen.getByRole("listbox", { name: "Bento Grid Architect" })

    const originalColor = screen.getByLabelText<HTMLInputElement>("OKLCH CSS Value").value
    const staged = await stageChanges(agent, [
      { ref: "Bento Grid Architect", value: BENTO_PRESETS.editorial.layout },
      { ref: "OKLCH Aura Studio", value: BENTO_PRESETS.editorial.oklch },
    ])

    expect(staged.applied).toHaveLength(2)
    expect(within(grid).getAllByRole("option")[0].textContent).toContain("Magnetic Spotlight")

    const unapplied = await staged.revert()
    expect(unapplied).toEqual([])
    expect(within(grid).getAllByRole("option")[0].textContent).toContain("Aurora Mesh")
    expect(
      colorDistance(
        parseColor(screen.getByLabelText<HTMLInputElement>("OKLCH CSS Value").value)!,
        parseColor(originalColor)!
      )
    ).toBeLessThan(0.01)
  })

  test("batch toolbar multi-select resizes spans and swaps shaders across all selected tiles", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    const grid = screen.getByRole("listbox", { name: "Bento Grid Architect" })

    await user.click(screen.getByRole("button", { name: "Select All Tiles" }))
    expect(
      within(grid)
        .getAllByRole("option")
        .every((tile) => tile.getAttribute("aria-selected") === "true")
    ).toBe(true)

    await user.click(screen.getByRole("radio", { name: "1×1" }))
    expect(
      within(grid)
        .getAllByRole("option")
        .every((tile) => tile.getAttribute("data-span") === "1x1")
    ).toBe(true)

    await user.click(screen.getByRole("radio", { name: "Hologram" }))
    expect(
      within(grid)
        .getAllByRole("option")
        .every((tile) => tile.getAttribute("data-shader") === "hologram")
    ).toBe(true)

    await user.click(screen.getByRole("button", { name: "Reset Default Grid" }))
    expect(within(grid).getAllByRole("option")[0].getAttribute("data-span")).toBe("2x2")
    expect(within(grid).getAllByRole("option")[0].getAttribute("data-shader")).toBe("aurora")
  })

  test("renders cleanly without an external agent prop using lazy initialization", async () => {
    const user = userEvent.setup()
    render(<Demo />)
    const grid = screen.getByRole("listbox", { name: "Bento Grid Architect" })
    expect(within(grid).getAllByRole("option")).toHaveLength(6)

    await user.click(screen.getByRole("button", { name: "Inspect Agent Snapshot" }))
    const pre = screen.getByLabelText("Live Agent Snapshot JSON")
    expect(pre.textContent).toContain("Bento Grid Architect")
    expect(pre.textContent).toContain("OKLCH Aura Studio")
  })
})
