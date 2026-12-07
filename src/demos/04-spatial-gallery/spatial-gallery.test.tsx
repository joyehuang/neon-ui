import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { stageChanges } from "@ui-sdk/react/history"
import { describe, expect, test } from "vitest"
import {
  computeSpatialNeighbors,
  EXHIBITS,
  positionsForLayout,
} from "./exhibits"
import { Demo, meta } from "./index"
import { spatialGallery } from "./spatial-gallery"

const agent = createAgent()

function galleryMarkup() {
  return `<root aria-label="Spatial Exhibition Floor"><pane><world>${EXHIBITS.map(
    (item) => `<exhibit value="${item.id}">${item.title}</exhibit>`
  ).join("")}</world></pane></root>`
}

describe("spatialGallery primitive", () => {
  test("spatialMove leaps geometrically in 2D space regardless of DOM order", async () => {
    const view = mount(spatialGallery, { defaultLayout: "salon" }, galleryMarkup())
    try {
      await view.keys("Tab")
      expect(document.activeElement).toBe(view.part("exhibit", "chromolith"))

      // DOM #2 is lumen-strata at bottom-right; visually right of chromolith is DOM #6 (iris-caustics).
      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("exhibit", "iris-caustics"))
      expect(view.state.preview).toBe("iris-caustics")

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("exhibit", "helios-meridian"))

      await view.keys("ArrowLeft")
      expect(document.activeElement).toBe(view.part("exhibit", "iris-caustics"))
      await view.keys("ArrowLeft")
      expect(document.activeElement).toBe(view.part("exhibit", "chromolith"))

      await view.keys("ArrowDown")
      expect(document.activeElement).toBe(view.part("exhibit", "torus-echo"))

      await view.keys("ArrowUp")
      expect(document.activeElement).toBe(view.part("exhibit", "chromolith"))

      const tabbable = EXHIBITS.filter(
        (item) => view.part("exhibit", item.id)?.getAttribute("tabindex") === "0"
      )
      expect(tabbable).toHaveLength(1)

      await view.keys("ArrowRight", "Enter")
      expect(view.state.value).toBe("iris-caustics")
      expect(
        view.part("exhibit", "iris-caustics")?.getAttribute("aria-selected")
      ).toBe("true")
      expect(view.state.preview).toBeNull()

      await view.keys("Escape")
      expect(view.state.value).toBeNull()
    } finally {
      view.unmount()
    }
  })

  test("nearestInDirection computes accurate 2D compass neighbors", () => {
    const salon = positionsForLayout("salon")
    const fromChromolith = computeSpatialNeighbors("chromolith", salon, EXHIBITS)
    expect(fromChromolith.east).toBe("iris-caustics")
    expect(fromChromolith.south).toBe("torus-echo")
    expect(fromChromolith.west).toBeNull()

    const fromLoom = computeSpatialNeighbors("obsidian-loom", salon, EXHIBITS)
    expect(fromLoom.north).toBe("iris-caustics")
    expect(fromLoom.east).toBe("aether-tessellation")
    expect(fromLoom.south).toBe("vesper-orbit")
  })

  test("createViewport zooms with keys/api and pans to coordinates", async () => {
    const view = mount(spatialGallery, { defaultLayout: "salon" }, galleryMarkup())
    try {
      const startZoom = view.state.viewport.zoom
      expect(startZoom).toBeCloseTo(0.78, 2)
      expect(view.api.setZoom(1.4)).toBe(true)
      expect(view.state.viewport.zoom).toBe(1.4)

      await view.keys("Tab")
      await view.keys("0")
      expect(view.state.viewport.zoom).toBe(1)

      // "+" is parsed as a modifier separator by mount's keys helper; dispatch the literal key event.
      fireEvent.keyDown(view.part("exhibit", "chromolith")!, { key: "+" })
      expect(view.state.viewport.zoom).toBeGreaterThan(1)

      await view.keys("-")
      expect(view.state.viewport.zoom).toBeLessThanOrEqual(1.05)

      const beforePan = { ...view.state.viewport }
      expect(view.api.panTo(820, 460)).toBe(true)
      expect(view.state.viewport.x).not.toBe(beforePan.x)
      expect(view.state.viewport.y).not.toBe(beforePan.y)
    } finally {
      view.unmount()
    }
  })

  test("createMove nudges via keyboard, drags via pointer, and clamps to bounds", async () => {
    const view = mount(spatialGallery, { defaultLayout: "salon" }, galleryMarkup())
    try {
      await view.keys("Tab")
      const before = { ...view.state.positions.chromolith }

      await view.keys("Alt+ArrowRight")
      expect(view.state.positions.chromolith.x).toBe(before.x + 16)
      const posChange = [...view.changes]
        .reverse()
        .find((entry) => entry.key === "positions")
      expect(posChange).toMatchObject({
        key: "positions",
        reason: "move-key",
        source: "keyboard",
      })

      await view.keys("Alt+Shift+ArrowDown")
      expect(view.state.positions.chromolith.y).toBe(
        Math.round((before.y + 64) / 16) * 16
      )

      expect(view.api.moveExhibit("chromolith", 620, 340)).toBe(true)
      expect(view.state.positions.chromolith).toEqual({ x: 620, y: 340 })

      expect(view.api.moveExhibit("chromolith", 99999, -500)).toBe(true)
      expect(view.state.positions.chromolith).toEqual({ x: 1120, y: 24 })

      const beforeDrag = { ...view.state.positions["iris-caustics"] }
      const card = view.part("exhibit", "iris-caustics")!
      await view.drag(card, { by: { x: 78, y: 39 } })
      expect(view.state.positions["iris-caustics"].x).toBeGreaterThan(beforeDrag.x)
      expect(view.state.positions["iris-caustics"].y).toBeGreaterThan(beforeDrag.y)
      const dragChange = [...view.changes]
        .reverse()
        .find((entry) => entry.key === "positions")
      expect(dragChange).toMatchObject({
        key: "positions",
        reason: "drag",
        source: "mouse",
      })
    } finally {
      view.unmount()
    }
  })

  test("renders cleanly on the server without DOM APIs", () => {
    checkServer(spatialGallery, { defaultLayout: "salon" }, galleryMarkup())
  })

  test("preserves physical 2D arrow directions in RTL and honors Home/End", async () => {
    document.documentElement.dir = "rtl"
    const view = mount(spatialGallery, { defaultLayout: "salon" }, galleryMarkup())
    try {
      await view.keys("Tab")
      expect(document.activeElement).toBe(view.part("exhibit", "chromolith"))

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("exhibit", "iris-caustics"))

      await view.keys("End")
      expect(document.activeElement).toBe(
        view.part("exhibit", EXHIBITS[EXHIBITS.length - 1].id)
      )

      await view.keys("Home")
      expect(document.activeElement).toBe(view.part("exhibit", EXHIBITS[0].id))
    } finally {
      view.unmount()
      document.documentElement.dir = "ltr"
    }
  })

  test("cancels position changes when onPositionsChange calls details.cancel()", () => {
    const view = mount(
      spatialGallery,
      {
        defaultLayout: "salon",
        onPositionsChange: (_next, details) => {
          details.cancel()
        },
      },
      galleryMarkup()
    )
    try {
      const before = { ...view.state.positions.chromolith }
      expect(view.api.moveExhibit("chromolith", 700, 400)).toBe(false)
      expect(view.state.positions.chromolith).toEqual(before)
    } finally {
      view.unmount()
    }
  })
})

describe("Demo 04 spatial gallery & agent bridge", () => {
  test("exports required metadata contract", () => {
    expect(meta.id).toBe("04-spatial-gallery")
    expect(meta.number).toBe("04")
    expect(meta.uiSdkBehaviors).toEqual([
      "createViewport",
      "spatialMove",
      "nearestInDirection",
      "createMove",
    ])
  })

  test("agent.snapshot() names every visible control and hides the Agent Arena", () => {
    render(<Demo agent={agent} />)

    const visible = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of visible) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible name`
      ).toBeTruthy()
    }

    const labels = visible.map((entry) => entry.label)
    for (const required of [
      "Spatial Exhibition Floor",
      "Exhibition Layout",
      "Floor Zoom",
      "Compass Vectors",
      "Fit All Exhibits",
      "Reset Exhibition",
    ]) {
      expect(labels, `${required} is missing from snapshot`).toContain(required)
    }

    const floor = visible.find((e) => e.label === "Spatial Exhibition Floor")
    expect(floor).toBeDefined()
    expect(floor?.actions).toEqual([
      "focusExhibit",
      "moveExhibit",
      "setLayout",
      "setZoom",
      "panTo",
    ])
    expect(floor?.items?.length).toBe(EXHIBITS.length)

    expect(labels).not.toContain("Agent: Curate Constellation Layout")
    expect(labels).not.toContain("Stage AI Monolith Curation")
  })

  test("agent.act() mutates layout, exhibit coordinates, focus, zoom, and pan", async () => {
    render(<Demo agent={agent} />)

    const floorEntry = agent
      .snapshot()
      .find((entry) => !entry.offPage && entry.label === "Spatial Exhibition Floor")
    const targetItem = floorEntry?.items?.find(
      (item) => item.label === "Iris Caustics"
    )
    expect(targetItem).toBeDefined()

    const result = await agent.act({
      steps: [
        {
          ref: "Spatial Exhibition Floor",
          action: "setLayout",
          args: ["constellation"],
        },
        {
          ref: "Spatial Exhibition Floor",
          action: "moveExhibit",
          args: [targetItem!.value, 540, 280],
        },
        {
          ref: "Spatial Exhibition Floor",
          action: "focusExhibit",
          args: [targetItem!.value],
        },
        {
          ref: "Spatial Exhibition Floor",
          action: "setZoom",
          args: [1.24],
        },
        {
          ref: "Spatial Exhibition Floor",
          action: "panTo",
          args: [540, 280],
        },
      ],
    })

    expect(result.ok, result.error?.message).toBe(true)
    expect(result.steps).toHaveLength(5)

    const floorEl = screen.getByRole("listbox", {
      name: "Spatial Exhibition Floor",
    })
    expect(floorEl.getAttribute("data-layout")).toBe("constellation")

    const irisCard = screen.getByRole("option", { name: /Iris Caustics/i })
    expect(irisCard.getAttribute("aria-selected")).toBe("true")
    expect(irisCard.textContent).toContain("(540, 280)")
    expect(screen.getAllByText(/SOURCE: AGENT/i).length).toBeGreaterThanOrEqual(1)
  })

  test("stageChanges previews AI layout + zoom and reverts cleanly", async () => {
    render(<Demo agent={agent} />)

    const floorEl = screen.getByRole("listbox", {
      name: "Spatial Exhibition Floor",
    })
    const zoomSlider = screen.getByRole("slider", {
      name: "Floor Zoom",
    }) as HTMLInputElement
    const chromolithCard = screen.getByRole("option", {
      name: /Chromatic Monolith/i,
    })
    expect(floorEl.getAttribute("data-layout")).toBe("salon")
    expect(chromolithCard.textContent).toContain("(96, 92)")
    expect(zoomSlider.value).toBe("78")

    const staged = await stageChanges(agent, [
      { ref: "Spatial Exhibition Floor", key: "layout", value: "monolith" },
      { ref: "Floor Zoom", value: 112 },
    ])

    expect(staged.applied).toHaveLength(2)
    expect(floorEl.getAttribute("data-layout")).toBe("monolith")
    expect(chromolithCard.textContent).toContain("(72, 110)")
    expect(zoomSlider.value).toBe("112")

    const unReverted = await staged.revert()
    expect(unReverted).toEqual([])
    expect(floorEl.getAttribute("data-layout")).toBe("salon")
    expect(chromolithCard.textContent).toContain("(96, 92)")
    expect(zoomSlider.value).toBe("78")
  })

  test("keyboard spatial navigation, compass buttons, and arena macros work in mounted Demo", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    const chromolith = screen.getByRole("option", { name: /Chromatic Monolith/i })
    const iris = screen.getByRole("option", { name: /Iris Caustics/i })

    chromolith.focus()
    expect(document.activeElement).toBe(chromolith)

    await user.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(iris)

    await user.keyboard("{Enter}")
    expect(iris.getAttribute("aria-selected")).toBe("true")

    const goEast = screen.getByRole("button", { name: /Go East/i })
    fireEvent.click(goEast)
    const helios = screen.getByRole("option", { name: /Helios Meridian/i })
    expect(helios.getAttribute("aria-selected")).toBe("true")

    fireEvent.click(
      screen.getByRole("button", { name: "Agent: Curate Constellation Layout" })
    )
    await waitFor(() => {
      expect(
        screen
          .getByRole("listbox", { name: "Spatial Exhibition Floor" })
          .getAttribute("data-layout")
      ).toBe("constellation")
    })

    const found = await agent.query({
      within: "Spatial Exhibition Floor",
      text: "Iris",
    })
    expect(Array.isArray(found)).toBe(true)
    if (Array.isArray(found)) {
      expect(found[0]?.items).toEqual([
        { value: "iris-caustics", label: "Iris Caustics" },
      ])
    }

    fireEvent.click(
      screen.getByRole("button", { name: "Stage AI Monolith Curation" })
    )
    const revertBtn = await screen.findByRole("button", {
      name: "Revert to Original",
    })
    expect(
      screen
        .getByRole("listbox", { name: "Spatial Exhibition Floor" })
        .getAttribute("data-layout")
    ).toBe("monolith")

    fireEvent.click(revertBtn)
    await waitFor(() => {
      expect(
        screen
          .getByRole("listbox", { name: "Spatial Exhibition Floor" })
          .getAttribute("data-layout")
      ).toBe("constellation")
    })

    const gradientIds = Array.from(
      document.querySelectorAll("linearGradient[id], radialGradient[id]")
    ).map((el) => el.id)
    expect(gradientIds).toHaveLength((EXHIBITS.length + 1) * 2)
    expect(new Set(gradientIds).size).toBe(gradientIds.length)

    fireEvent.click(
      screen.getByRole("button", { name: "Stage AI Monolith Curation" })
    )
    await screen.findByRole("button", { name: "Revert to Original" })

    fireEvent.click(screen.getByRole("button", { name: "Reset Exhibition" }))
    await waitFor(() => {
      expect(
        screen
          .getByRole("listbox", { name: "Spatial Exhibition Floor" })
          .getAttribute("data-layout")
      ).toBe("salon")
      expect(
        screen.queryByRole("button", { name: "Revert to Original" })
      ).toBeNull()
    })

    // Staging again after accepting Monolith at 112% produces 0 diffs and must not show Revert.
    fireEvent.click(
      screen.getByRole("button", { name: "Stage AI Monolith Curation" })
    )
    const acceptBtn = await screen.findByRole("button", {
      name: "Accept Staged Layout",
    })
    fireEvent.click(acceptBtn)
    fireEvent.click(
      screen.getByRole("button", { name: "Stage AI Monolith Curation" })
    )
    await waitFor(() => {
      expect(screen.getByText(/no changes to stage/i)).toBeTruthy()
      expect(
        screen.queryByRole("button", { name: "Revert to Original" })
      ).toBeNull()
    })
  })
})
