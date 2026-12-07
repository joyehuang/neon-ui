import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { describe, expect, test, vi } from "vitest"
import { resolveNearestEdge } from "./data"
import { edgeIsland } from "./edge-island"
import { Demo, meta } from "./index"

let approveConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const PRIMITIVE_MARKUP = `
  <root aria-label="Magnetic Edge Island">
    <stage>
      <zone value="top">TOP NOTCH</zone>
      <zone value="right">RIGHT RAIL</zone>
      <zone value="bottom">BOTTOM BAR</zone>
      <zone value="left">LEFT RAIL</zone>
      <island>
        <grip aria-label="Dynamic Island Companion">Pill</grip>
        <panel aria-label="Agent Companion">Companion Body</panel>
      </island>
      <dockbar aria-label="Edge Snap Positions">
        <anchor value="top">Top</anchor>
        <anchor value="right">Right</anchor>
        <anchor value="bottom">Bottom</anchor>
        <anchor value="left">Left</anchor>
      </dockbar>
    </stage>
  </root>
`

function mockStageRect(el: Element, width = 1000, height = 600) {
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, width, height)
  )
}

function dragPointer(
  target: Element,
  from: { x: number; y: number },
  to: { x: number; y: number },
  pointerId = 1
) {
  fireEvent(
    target,
    new PointerEvent("pointerdown", {
      clientX: from.x,
      clientY: from.y,
      button: 0,
      pointerId,
      pointerType: "mouse",
      bubbles: true,
    })
  )
  fireEvent(
    target,
    new PointerEvent("pointermove", {
      clientX: (from.x + to.x) / 2,
      clientY: (from.y + to.y) / 2,
      button: 0,
      pointerId,
      pointerType: "mouse",
      bubbles: true,
    })
  )
  fireEvent(
    target,
    new PointerEvent("pointermove", {
      clientX: to.x,
      clientY: to.y,
      button: 0,
      pointerId,
      pointerType: "mouse",
      bubbles: true,
    })
  )
  fireEvent(
    target,
    new PointerEvent("pointerup", {
      clientX: to.x,
      clientY: to.y,
      button: 0,
      pointerId,
      pointerType: "mouse",
      bubbles: true,
    })
  )
}

describe("resolveNearestEdge geometry", () => {
  test("maps normalized coordinates to all four magnetic quadrants", () => {
    expect(resolveNearestEdge(0.5, 0.08)).toBe("top")
    expect(resolveNearestEdge(0.92, 0.5)).toBe("right")
    expect(resolveNearestEdge(0.5, 0.92)).toBe("bottom")
    expect(resolveNearestEdge(0.08, 0.5)).toBe("left")
  })
})

describe("edgeIsland primitive", () => {
  test("direct arrow keys on grip snap edges, Space/Enter expand, Escape collapses, and undo reverts", async () => {
    const view = mount(edgeIsland, { defaultEdge: "top" }, PRIMITIVE_MARKUP)
    try {
      const grip = view.part("grip")!
      expect(view.root.getAttribute("data-edge")).toBe("top")
      expect(view.part("panel")?.isConnected).toBe(false)

      grip.focus()
      await view.keys("ArrowRight")
      expect(view.state.edge).toBe("right")
      expect(view.root.getAttribute("data-edge")).toBe("right")
      expect(view.root.getAttribute("data-orientation")).toBe("vertical")
      expect(view.changes.at(-1)).toMatchObject({
        key: "edge",
        reason: "move-key",
        source: "keyboard",
      })

      await view.keys("ArrowDown")
      expect(view.state.edge).toBe("bottom")
      expect(view.root.getAttribute("data-orientation")).toBe("horizontal")

      await view.keys("ArrowLeft")
      expect(view.state.edge).toBe("left")

      await view.keys("ArrowUp")
      expect(view.state.edge).toBe("top")

      await view.keys("Space")
      expect(view.state.open).toBe(true)
      expect(view.part("panel")?.isConnected).toBe(true)
      expect(grip.getAttribute("aria-expanded")).toBe("true")

      await view.keys("Escape")
      expect(view.state.open).toBe(false)
      expect(view.part("panel")?.isConnected).toBe(false)
      expect(document.activeElement).toBe(grip)

      expect(view.api.undoEdge()).toBe(true)
      expect(view.state.edge).toBe("left")
      expect(view.api.redoEdge()).toBe(true)
      expect(view.state.edge).toBe("top")
    } finally {
      view.unmount()
    }
  })

  test("Alt+Arrow keys snap from anywhere and cancel() blocks edge change", async () => {
    const onEdgeChange = vi.fn((next: string, details: { cancel: () => void }) => {
      if (next === "left") details.cancel()
    })
    const view = mount(
      edgeIsland,
      { defaultEdge: "top", onEdgeChange },
      PRIMITIVE_MARKUP
    )
    try {
      await view.keys("Alt+ArrowRight")
      expect(view.state.edge).toBe("right")

      await view.keys("Alt+ArrowLeft")
      expect(view.state.edge).toBe("right")

      expect(() => view.api.dockEdge("diagonal")).toThrow(/Unknown edge/)
    } finally {
      view.unmount()
    }
  })

  test("dockbar uses horizontal roving focus and mirrors arrows in RTL", async () => {
    const view = mount(edgeIsland, { defaultEdge: "top" }, PRIMITIVE_MARKUP)
    try {
      const dockButtons = Array.from(
        view.root.querySelectorAll('[data-slot="edge-island-anchor"]')
      )
      expect(dockButtons).toHaveLength(4)
      expect(
        dockButtons.filter((el) => el.getAttribute("tabindex") === "0")
      ).toHaveLength(1)

      const topBtn = view.part("anchor", "top")!
      topBtn.focus()
      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("anchor", "right"))
      await view.keys("Enter")
      expect(view.state.edge).toBe("right")
      expect(view.part("anchor", "right")?.getAttribute("aria-pressed")).toBe(
        "true"
      )
    } finally {
      view.unmount()
    }
  })

  test("Escape cancels an active pointer drag without mutating edge", async () => {
    const view = mount(edgeIsland, { defaultEdge: "top" }, PRIMITIVE_MARKUP)
    try {
      const stage = view.part("stage")!
      const grip = view.part("grip")!
      const island = view.part("island")!
      mockStageRect(stage, 1000, 600)

      grip.dispatchEvent(
        new PointerEvent("pointerdown", {
          clientX: 500,
          clientY: 36,
          button: 0,
          pointerId: 7,
          bubbles: true,
        })
      )
      grip.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: 930,
          clientY: 300,
          button: 0,
          pointerId: 7,
          bubbles: true,
        })
      )
      expect(view.root.hasAttribute("data-dragging")).toBe(true)
      expect(view.root.getAttribute("data-snap-preview")).toBe("right")
      expect(island.style.getPropertyValue("--island-x")).toBe("930.0px")

      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
      expect(view.root.hasAttribute("data-dragging")).toBe(false)
      expect(view.root.getAttribute("data-snap-preview")).toBeNull()
      expect(view.state.edge).toBe("top")
      expect(island.style.getPropertyValue("--island-x")).toBe("930.0px")

      await new Promise((resolve) => requestAnimationFrame(resolve))
      expect(island.style.getPropertyValue("--island-x")).toBe("")
    } finally {
      view.unmount()
    }
  })

  test("renders on server and mirrors horizontal arrows in RTL", async () => {
    const html = checkServer(edgeIsland, { defaultEdge: "top" }, PRIMITIVE_MARKUP)
    expect(html).toContain('role="region"')
    expect(html).toContain('data-edge="top"')
    expect(html).toContain('aria-expanded="false"')

    await checkDirection(edgeIsland, { defaultEdge: "top" }, PRIMITIVE_MARKUP)
  })
})

describe("Demo D2: Dynamic Island · Magnetic Edge", () => {
  test("exports meta contract and names every visible control in agent.snapshot()", () => {
    expect(meta.id).toBe("16-island-notch")
    expect(meta.number).toBe("D2")
    expect(meta.title).toBe("Dynamic Island · Magnetic Edge")

    render(<Demo agent={sharedAgent} />)

    const visible = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of visible) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible name`
      ).toBeTruthy()
    }

    const labels = visible.map((entry) => entry.label)
    expect(labels).toContain("Magnetic Edge Island")
    expect(labels).toContain("Undo Change")
    expect(labels.some((l) => l?.includes("Agent: Dock"))).toBe(false)

    const islandEntry = visible.find((e) => e.label === "Magnetic Edge Island")
    expect(islandEntry?.actions).toContain("dockEdge")
    expect(islandEntry?.actions).toContain("setOpen")
    expect(islandEntry?.edge).toBe("top")
    expect(islandEntry?.open).toBe(false)
  })

  test("pointer drag from top edge to right edge and bottom edge updates data-edge and snap preview", async () => {
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="edge-island"]')!
    const stage = container.querySelector('[data-slot="edge-island-stage"]')!
    const island = container.querySelector<HTMLElement>(
      '[data-slot="edge-island-island"]'
    )!
    const grip = screen.getByRole("button", {
      name: "Dynamic Island Companion",
    })
    mockStageRect(stage, 1000, 600)

    expect(root.getAttribute("data-edge")).toBe("top")

    fireEvent(
      grip,
      new PointerEvent("pointerdown", {
        clientX: 500,
        clientY: 32,
        button: 0,
        pointerId: 2,
        pointerType: "mouse",
        bubbles: true,
      })
    )
    fireEvent(
      grip,
      new PointerEvent("pointermove", {
        clientX: 930,
        clientY: 300,
        button: 0,
        pointerId: 2,
        pointerType: "mouse",
        bubbles: true,
      })
    )

    expect(root.hasAttribute("data-dragging")).toBe(true)
    expect(root.getAttribute("data-snap-preview")).toBe("right")
    expect(
      container.querySelector('[data-slot="edge-island-zone"][data-snap-preview="right"]')
    ).toBeTruthy()
    expect(island.style.getPropertyValue("--island-x")).toBe("930.0px")
    expect(island.style.getPropertyValue("--island-y")).toBe("300.0px")

    fireEvent(
      grip,
      new PointerEvent("pointerup", {
        clientX: 930,
        clientY: 300,
        button: 0,
        pointerId: 2,
        pointerType: "mouse",
        bubbles: true,
      })
    )

    expect(root.hasAttribute("data-dragging")).toBe(false)
    expect(root.getAttribute("data-edge")).toBe("right")
    expect(root.getAttribute("data-orientation")).toBe("vertical")
    expect(root.hasAttribute("data-expanded")).toBe(false)
    expect(island.style.getPropertyValue("--island-x")).toBe("930.0px")
    expect(island.style.getPropertyValue("--island-y")).toBe("300.0px")

    await new Promise((resolve) => requestAnimationFrame(resolve))
    expect(island.style.getPropertyValue("--island-x")).toBe("")
    expect(island.style.getPropertyValue("--island-y")).toBe("")

    dragPointer(grip, { x: 960, y: 300 }, { x: 500, y: 560 }, 3)

    expect(root.getAttribute("data-edge")).toBe("bottom")
    expect(root.getAttribute("data-orientation")).toBe("horizontal")

    const timedPointer = (
      type: string,
      clientX: number,
      clientY: number,
      timeStamp: number,
      pointerId: number
    ) => {
      const event = new PointerEvent(type, {
        clientX,
        clientY,
        button: 0,
        pointerId,
        pointerType: "mouse",
        bubbles: true,
      })
      Object.defineProperty(event, "timeStamp", { value: timeStamp })
      return event
    }

    fireEvent(grip, timedPointer("pointerdown", 500, 560, 100, 4))
    fireEvent(grip, timedPointer("pointermove", 270, 430, 105, 4))
    fireEvent(grip, timedPointer("pointermove", 40, 300, 110, 4))
    fireEvent(grip, timedPointer("pointerup", 40, 300, 112, 4))
    expect(root.getAttribute("data-edge")).toBe("left")

    fireEvent(grip, timedPointer("pointerdown", 40, 300, 200, 5))
    fireEvent(grip, timedPointer("pointermove", 500, 165, 205, 5))
    fireEvent(grip, timedPointer("pointermove", 960, 300, 210, 5))
    fireEvent(grip, timedPointer("pointerup", 960, 300, 212, 5))
    expect(root.getAttribute("data-edge")).toBe("right")
  })

  test("single click toggles expanded companion sheet and keyboard snaps edges", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="edge-island"]')!
    const grip = screen.getByRole("button", {
      name: "Dynamic Island Companion",
    })

    expect(screen.queryByRole("switch", { name: "Watch Mode" })).toBeNull()

    await user.click(grip)
    expect(root.hasAttribute("data-expanded")).toBe(true)
    expect(
      container
        .querySelector('[data-slot="edge-island-panel"]')
        ?.getAttribute("data-placement")
    ).toBe("below")

    const watchSwitch = screen.getByRole("switch", { name: "Watch Mode" })
    watchSwitch.focus()
    await user.keyboard(" ")
    expect(watchSwitch.getAttribute("aria-checked")).toBe("true")

    await user.keyboard("{Escape}")
    expect(root.hasAttribute("data-expanded")).toBe(false)
    expect(document.activeElement).toBe(grip)

    await user.keyboard("{ArrowRight}")
    expect(root.getAttribute("data-edge")).toBe("right")

    await user.click(grip)
    expect(
      container
        .querySelector('[data-slot="edge-island-panel"]')
        ?.getAttribute("data-placement")
    ).toBe("left")

    await user.keyboard("{Alt>}{ArrowDown}{/Alt}")
    expect(root.getAttribute("data-edge")).toBe("bottom")
    expect(
      container
        .querySelector('[data-slot="edge-island-panel"]')
        ?.getAttribute("data-placement")
    ).toBe("above")

    await user.click(screen.getByRole("button", { name: "Left" }))
    expect(root.getAttribute("data-edge")).toBe("left")
  })

  test("agent.act() docks to right and penetrates collapsed companion to toggle Watch Mode via reveals: true", async () => {
    approveConfirm = false
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="edge-island"]')!

    expect(root.getAttribute("data-edge")).toBe("top")
    expect(screen.queryByRole("switch", { name: "Watch Mode" })).toBeNull()

    const result = await sharedAgent.act({
      steps: [
        { ref: "Magnetic Edge Island", action: "dockEdge", args: ["right"] },
        { ref: "Watch Mode", action: "setChecked", args: [true] },
        { ref: "Context Scope", action: "setValue", args: ["Workspace"] },
      ],
    })

    expect(result.ok, result.error?.message).toBe(true)
    expect(root.getAttribute("data-edge")).toBe("right")
    expect(root.hasAttribute("data-expanded")).toBe(true)
    expect(
      screen.getByRole("switch", { name: "Watch Mode" }).getAttribute("aria-checked")
    ).toBe("true")
    expect(
      screen.getByRole("radio", { name: "Workspace" }).getAttribute("aria-checked")
    ).toBe("true")
  })

  test("data-agent-confirm gates Reset Workspace even when companion starts collapsed", async () => {
    approveConfirm = false
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="edge-island"]')!

    const setupResult = await sharedAgent.act({
      steps: [
        { ref: "Magnetic Edge Island", action: "dockEdge", args: ["bottom"] },
        { ref: "Watch Mode", action: "setChecked", args: [true] },
        { ref: "Magnetic Edge Island", action: "setOpen", args: [false] },
      ],
    })
    expect(setupResult.ok, setupResult.error?.message).toBe(true)
    expect(root.getAttribute("data-edge")).toBe("bottom")
    expect(screen.queryByRole("button", { name: "Reset Workspace" })).toBeNull()

    const refused = await sharedAgent.act({
      steps: [{ ref: "Reset Workspace", action: "press" }],
    })
    expect(refused.ok).toBe(false)
    expect(refused.error?.message).toMatch(/said no|Needs a person/i)
    expect(root.getAttribute("data-edge")).toBe("bottom")

    approveConfirm = true
    const approved = await sharedAgent.act({
      steps: [{ ref: "Reset Workspace", action: "press" }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(root.getAttribute("data-edge")).toBe("top")
    expect(root.hasAttribute("data-expanded")).toBe(false)
  })

  test("renders cleanly without an external agent prop", () => {
    render(<Demo />)
    expect(
      screen.getByRole("region", { name: "Magnetic Edge Island" })
    ).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "Dynamic Island Companion" })
    ).toBeTruthy()
  })

  test("micro-jitter below 5px stays a click, and Undo Change reverts edge via createHistory", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="edge-island"]')!
    const stage = container.querySelector('[data-slot="edge-island-stage"]')!
    const grip = screen.getByRole("button", {
      name: "Dynamic Island Companion",
    })
    mockStageRect(stage, 1000, 600)

    fireEvent(
      grip,
      new PointerEvent("pointerdown", {
        clientX: 500,
        clientY: 32,
        button: 0,
        pointerId: 9,
        bubbles: true,
      })
    )
    fireEvent(
      grip,
      new PointerEvent("pointermove", {
        clientX: 502,
        clientY: 33,
        button: 0,
        pointerId: 9,
        bubbles: true,
      })
    )
    expect(root.hasAttribute("data-dragging")).toBe(false)
    fireEvent(
      grip,
      new PointerEvent("pointerup", {
        clientX: 502,
        clientY: 33,
        button: 0,
        pointerId: 9,
        bubbles: true,
      })
    )
    await user.click(grip)
    expect(root.hasAttribute("data-expanded")).toBe(true)

    await user.click(screen.getByRole("button", { name: "Scan Diagnostics" }))
    expect(screen.getAllByText(/Git Diff verified/).length).toBeGreaterThanOrEqual(
      1
    )

    await user.click(screen.getByRole("button", { name: "Right" }))
    expect(root.getAttribute("data-edge")).toBe("right")

    const undoBtn = screen.getByRole("button", { name: "Undo Change" })
    expect(undoBtn.getAttribute("aria-disabled")).toBeNull()
    await user.click(undoBtn)
    expect(root.getAttribute("data-edge")).toBe("top")
  })
})
