import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  checkDirection,
  checkPattern,
  checkServer,
  mount,
  settle,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { DEFAULT_DOCK_ORDER, DOCK_APPS } from "./data"
import { Demo, meta } from "./index"
import { magneticDock } from "./magnetic-dock"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

const sharedAgent = createAgent()

const SAMPLE_ITEMS = DOCK_APPS.slice(0, 4).map((app) => ({
  value: app.id,
  label: app.label,
}))

const SAMPLE_MARKUP = `
  <root aria-label="Magnetic App Dock">
    <item value="arc"><tooltip value="arc">Arc</tooltip><indicator value="arc" /></item>
    <item value="figma"><tooltip value="figma">Figma</tooltip><indicator value="figma" /></item>
    <item value="linear"><tooltip value="linear">Linear</tooltip><indicator value="linear" /></item>
    <item value="terminal"><tooltip value="terminal">Terminal</tooltip><indicator value="terminal" /></item>
  </root>
`

function getDockButtons(toolbar: HTMLElement): HTMLButtonElement[] {
  return Array.from(
    toolbar.querySelectorAll<HTMLButtonElement>('[data-slot="magnetic-dock-item"]')
  )
}

function getDockOrder(toolbar: HTMLElement): string[] {
  return getDockButtons(toolbar).map((btn) => btn.getAttribute("data-app") ?? "")
}

describe("V09 Magnetic Dock metadata", () => {
  test("exports exact gallery metadata contract", () => {
    expect(meta.id).toBe("46-viral-magnetic-dock")
    expect(meta.number).toBe("V09")
    expect(meta.title).toBe("Magnetic Dock · Gaussian Reorder")
    expect(meta.inspiredBy).toBe("macOS Dock · Rauno Freiberg Craft")
    expect(meta.subtitle.length).toBeGreaterThan(20)
    expect(meta.agentHighlight.length).toBeGreaterThan(20)
    expect(meta.uiSdkBehaviors).toEqual([
      "definePrimitive",
      "createReorder",
      "createRovingFocus",
      "Slider",
      "createAgent",
    ])
  })
})

describe("magneticDock primitive", () => {
  test("horizontal roving focus, Home/End, launch toggle, bounce, and cancel()", async () => {
    const view = mount(
      magneticDock,
      {
        items: SAMPLE_ITEMS,
        defaultOrder: ["arc", "figma", "linear", "terminal"],
        defaultRunningApps: ["arc", "figma"],
        defaultActiveApp: "figma",
      },
      SAMPLE_MARKUP
    )
    try {
      const items = getDockButtons(view.root)
      expect(items).toHaveLength(4)
      expect(
        items.filter((el) => el.getAttribute("tabindex") === "0")
      ).toHaveLength(1)
      expect(view.part("item", "figma")?.getAttribute("aria-pressed")).toBe("true")
      expect(view.part("item", "linear")?.getAttribute("aria-pressed")).toBe("false")

      await view.keys("Tab")
      expect(document.activeElement).toBe(view.part("item", "figma"))

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("item", "linear"))

      await view.keys("End")
      expect(document.activeElement).toBe(view.part("item", "terminal"))

      await view.keys("Home")
      expect(document.activeElement).toBe(view.part("item", "arc"))

      await view.keys("ArrowRight", "ArrowRight", "Enter")
      expect(view.state.activeApp).toBe("linear")
      expect(view.state.runningApps).toContain("linear")
      expect(view.part("item", "linear")?.hasAttribute("data-bouncing")).toBe(true)
      expect(view.part("item", "linear")?.getAttribute("aria-pressed")).toBe("true")
      expect(view.changes.at(-1)).toMatchObject({
        key: "activeApp",
        reason: "item-press",
        source: "keyboard",
      })

      await view.keys("Space")
      expect(view.state.runningApps).not.toContain("linear")
      expect(view.part("item", "linear")?.getAttribute("aria-pressed")).toBe("false")

      await view.click(view.part("item", "terminal")!)
      expect(view.state.activeApp).toBe("terminal")
      expect(view.state.runningApps).toContain("terminal")
    } finally {
      view.unmount()
    }
  })

  test("cancel() prevents activeApp and order mutations and validates app names", async () => {
    const onOrderChange = vi.fn((_next, details) => {
      details.cancel()
    })
    const onActiveAppChange = vi.fn((_next, details) => {
      details.cancel()
    })
    const view = mount(
      magneticDock,
      {
        items: SAMPLE_ITEMS,
        defaultOrder: ["arc", "figma", "linear", "terminal"],
        defaultRunningApps: ["arc", "figma"],
        defaultActiveApp: "figma",
        onOrderChange,
        onActiveAppChange,
      },
      SAMPLE_MARKUP
    )
    try {
      expect(view.api.moveApp("terminal", 0)).toBe(false)
      expect(onOrderChange).toHaveBeenCalledTimes(1)
      expect(view.state.order).toEqual(["arc", "figma", "linear", "terminal"])

      await view.click(view.part("item", "arc")!)
      expect(onActiveAppChange).toHaveBeenCalledTimes(1)
      expect(view.state.activeApp).toBe("figma")

      expect(() => view.api.launchApp("ghost-app")).toThrow(
        'Unknown app "ghost-app"'
      )
      expect(() => view.api.moveApp("terminal", 99)).toThrow("Target index 99")
    } finally {
      view.unmount()
    }
  })

  test("keyboard Alt+ArrowLeft/Right and Shift+Space createReorder mode reorder icons and keep focus", async () => {
    const view = mount(
      magneticDock,
      {
        items: SAMPLE_ITEMS,
        defaultOrder: ["arc", "figma", "linear", "terminal"],
        defaultRunningApps: ["arc", "figma"],
        defaultActiveApp: "figma",
      },
      SAMPLE_MARKUP
    )
    try {
      await view.keys("Tab")
      expect(document.activeElement).toBe(view.part("item", "figma"))

      await view.keys("Alt+ArrowRight")
      expect(view.state.order).toEqual(["arc", "linear", "figma", "terminal"])
      expect(document.activeElement).toBe(view.part("item", "figma"))

      await view.keys("Alt+ArrowLeft")
      expect(view.state.order).toEqual(["arc", "figma", "linear", "terminal"])
      expect(document.activeElement).toBe(view.part("item", "figma"))

      await view.keys("Alt+End")
      expect(view.state.order).toEqual(["arc", "linear", "terminal", "figma"])

      await view.keys("Alt+Home")
      expect(view.state.order).toEqual(["figma", "arc", "linear", "terminal"])

      await view.keys("Shift+Space")
      expect(view.state.moving?.key).toBe("figma")
      await view.keys("ArrowRight")
      expect(view.api.reorder.order(view.state)).toEqual([
        "arc",
        "figma",
        "linear",
        "terminal",
      ])
      await view.keys("Escape")
      expect(view.state.moving).toBeNull()
      expect(view.state.order).toEqual(["figma", "arc", "linear", "terminal"])

      expect(view.api.moveApp("Terminal", 0)).toBe(true)
      expect(view.state.order[0]).toBe("terminal")
    } finally {
      view.unmount()
    }
  })

  test("pointer proximity writes Gaussian --dock-scale (1.0->1.72) & --dock-lift (0px->-16px) and resets on leave", () => {
    const view = mount(
      magneticDock,
      {
        items: SAMPLE_ITEMS,
        defaultOrder: ["arc", "figma", "linear", "terminal"],
        maxScale: 1.72,
        magnificationRadius: 192,
      },
      SAMPLE_MARKUP
    )
    try {
      const arc = view.part("item", "arc")!
      const figma = view.part("item", "figma")!
      const linear = view.part("item", "linear")!
      const terminal = view.part("item", "terminal")!

      vi.spyOn(view.root, "getBoundingClientRect").mockReturnValue(
        new DOMRect(0, 0, 320, 78)
      )
      vi.spyOn(arc, "getBoundingClientRect").mockReturnValue(
        new DOMRect(20, 12, 52, 52)
      )
      vi.spyOn(figma, "getBoundingClientRect").mockReturnValue(
        new DOMRect(84, 12, 52, 52)
      )
      vi.spyOn(linear, "getBoundingClientRect").mockReturnValue(
        new DOMRect(148, 12, 52, 52)
      )
      vi.spyOn(terminal, "getBoundingClientRect").mockReturnValue(
        new DOMRect(212, 12, 52, 52)
      )

      view.root.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: 110,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      expect(view.root.hasAttribute("data-magnifying")).toBe(true)
      expect(Number(figma.style.getPropertyValue("--dock-scale"))).toBeCloseTo(
        1.72,
        2
      )
      expect(
        parseFloat(figma.style.getPropertyValue("--dock-lift"))
      ).toBeCloseTo(-16, 1)
      expect(Number(arc.style.getPropertyValue("--dock-scale"))).toBeGreaterThan(
        1.2
      )
      expect(
        Number(linear.style.getPropertyValue("--dock-scale"))
      ).toBeGreaterThan(1.2)
      expect(figma.hasAttribute("data-hovered")).toBe(true)

      view.root.dispatchEvent(
        new PointerEvent("pointerleave", { bubbles: true })
      )
      expect(view.root.hasAttribute("data-magnifying")).toBe(false)
      expect(figma.style.getPropertyValue("--dock-scale")).toBe("1")
      expect(figma.style.getPropertyValue("--dock-lift")).toBe("0px")
      expect(figma.hasAttribute("data-hovered")).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("renders cleanly on server, satisfies toolbar APG pattern, and mirrors horizontal arrows in RTL", async () => {
    checkServer(
      magneticDock,
      { items: SAMPLE_ITEMS, defaultOrder: ["arc", "figma", "linear", "terminal"] },
      SAMPLE_MARKUP
    )
    await checkDirection(
      magneticDock,
      { items: SAMPLE_ITEMS, defaultOrder: ["arc", "figma", "linear", "terminal"] },
      SAMPLE_MARKUP
    )
    const view = mount(
      magneticDock,
      { items: SAMPLE_ITEMS, defaultOrder: ["arc", "figma", "linear", "terminal"] },
      SAMPLE_MARKUP
    )
    try {
      await checkPattern(view.root, "toolbar")
    } finally {
      view.unmount()
    }
  })
})

describe("V09 Magnetic Dock Demo integration", () => {
  test("keyboard arrow focus, launch toggle, Alt+Arrow reorder, and magnification slider", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const toolbar = screen.getByRole("toolbar", { name: "Magnetic App Dock" })
    expect(getDockOrder(toolbar)).toEqual([...DEFAULT_DOCK_ORDER])

    const figmaBtn = within(toolbar).getByRole("button", { name: "Figma" })
    const synthBtn = within(toolbar).getByRole("button", { name: "Synth" })
    expect(figmaBtn.getAttribute("tabindex")).toBe("0")
    expect(figmaBtn.getAttribute("aria-pressed")).toBe("true")
    expect(synthBtn.getAttribute("aria-pressed")).toBe("false")

    figmaBtn.focus()
    await user.keyboard("{ArrowRight}")
    const linearBtn = within(toolbar).getByRole("button", { name: "Linear" })
    expect(document.activeElement).toBe(linearBtn)

    await user.keyboard("{Enter}")
    expect(linearBtn.getAttribute("aria-pressed")).toBe("true")
    expect(linearBtn.hasAttribute("data-running")).toBe(true)
    expect(linearBtn.hasAttribute("data-bouncing")).toBe(true)
    expect(
      screen.getByRole("heading", { level: 3, name: "Linear" })
    ).toBeTruthy()

    await user.keyboard("{Alt>}{ArrowLeft}{/Alt}")
    expect(getDockOrder(toolbar).slice(0, 4)).toEqual([
      "arc",
      "linear",
      "figma",
      "terminal",
    ])
    expect(document.activeElement).toBe(
      within(toolbar).getByRole("button", { name: "Linear" })
    )

    await user.click(within(toolbar).getByRole("button", { name: "Linear" }))
    expect(
      within(toolbar).getByRole("button", { name: "Linear" }).getAttribute("aria-pressed")
    ).toBe("false")

    const magSlider = screen.getByRole("slider", {
      name: "Magnification Strength",
    }) as HTMLInputElement
    expect(Number(magSlider.value)).toBeCloseTo(1.72, 2)
    magSlider.focus()
    await user.keyboard("{End}")
    expect(Number(magSlider.value)).toBeCloseTo(2.0, 2)
    await user.keyboard("{Home}")
    expect(Number(magSlider.value)).toBeCloseTo(1.0, 2)
  })

  test("pointer drag-to-reorder reorders icons via createReorder without misfiring launch toggle", async () => {
    render(<Demo agent={sharedAgent} />)
    const toolbar = screen.getByRole("toolbar", { name: "Magnetic App Dock" })
    const buttons = getDockButtons(toolbar)

    vi.spyOn(toolbar, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 580, 78)
    )
    buttons.forEach((btn, idx) => {
      vi.spyOn(btn, "getBoundingClientRect").mockReturnValue(
        new DOMRect(16 + idx * 62, 12, 52, 52)
      )
    })

    const vaultBtn = within(toolbar).getByRole("button", { name: "Vault" })
    expect(vaultBtn.getAttribute("aria-pressed")).toBe("false")

    const pointerEvt = (
      type: string,
      clientX: number,
      clientY: number,
      button = 0
    ) => {
      const ev = new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX,
        clientY,
        button,
        buttons: type === "pointerup" ? 0 : 1,
        pointerId: 1,
        pointerType: "mouse",
      })
      Object.defineProperty(ev, "isPrimary", { value: true })
      return ev
    }

    fireEvent(vaultBtn, pointerEvt("pointerdown", 16 + 8 * 62 + 26, 36, 0))
    fireEvent(document, pointerEvt("pointermove", 16 + 0 * 62 + 10, 36, 0))
    await act(settle)

    expect(
      within(toolbar).getByRole("button", { name: "Vault" }).hasAttribute("data-dragging")
    ).toBe(true)

    fireEvent(document, pointerEvt("pointerup", 16 + 0 * 62 + 10, 36, 0))
    // Browsers fire a trailing click synchronously in the same turn after pointerup.
    fireEvent.click(within(toolbar).getByRole("button", { name: "Vault" }))
    await act(settle)

    expect(getDockOrder(toolbar)[0]).toBe("vault")
    expect(
      within(toolbar).getByRole("button", { name: "Vault" }).getAttribute("aria-pressed")
    ).toBe("false")

    fireEvent(
      within(toolbar).getByRole("button", { name: "Vault" }),
      pointerEvt("pointerdown", 42, 36, 0)
    )
    fireEvent.click(within(toolbar).getByRole("button", { name: "Vault" }))
    expect(
      within(toolbar).getByRole("button", { name: "Vault" }).getAttribute("aria-pressed")
    ).toBe("true")
  })

  test("Play Demo runs 8.5s choreography (wave, launch Synth & Linear, slide Vault to #1) and Stop cancels cleanly", () => {
    vi.useFakeTimers()
    const { unmount } = render(<Demo agent={sharedAgent} />)

    const toolbar = screen.getByRole("toolbar", { name: "Magnetic App Dock" })
    const playBtn = screen.getByRole("button", { name: "Play Demo" })

    fireEvent.click(playBtn)
    const stopBtn = screen.getByRole("button", { name: "Stop Demo" })
    expect(stopBtn.hasAttribute("data-playing")).toBe(true)

    act(() => {
      vi.advanceTimersByTime(3600)
    })
    expect(
      within(toolbar).getByRole("button", { name: "Synth" }).getAttribute("aria-pressed")
    ).toBe("true")

    act(() => {
      vi.advanceTimersByTime(5200)
    })
    expect(
      within(toolbar).getByRole("button", { name: "Linear" }).getAttribute("aria-pressed")
    ).toBe("true")
    expect(getDockOrder(toolbar)[0]).toBe("vault")
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(getDockOrder(toolbar)[0]).toBe("arc")
    fireEvent.click(screen.getByRole("button", { name: "Stop Demo" }))
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(9000)
    })
    expect(getDockOrder(toolbar)[0]).toBe("arc")
    unmount()
  })

  test("agent.snapshot() names every control and agent.act() moves Terminal to #1 and launches Synth in 1 call", async () => {
    render(<Demo agent={sharedAgent} />)

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible name`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const expected of [
      "Magnetic App Dock",
      "Magnification Strength",
      "Play Demo",
      "Agent: Move Terminal to index 0 and launch Synth",
      "Restore Layout",
      "Terminate Process",
    ]) {
      expect(labels, `${expected} missing from agent.snapshot()`).toContain(
        expected
      )
    }

    const dockEntry = components.find(
      (entry) => entry.label === "Magnetic App Dock"
    )
    expect(dockEntry?.actions).toEqual(
      expect.arrayContaining([
        "launchApp",
        "quitApp",
        "toggleApp",
        "moveApp",
        "setOrder",
        "resetDock",
      ])
    )
    expect(dockEntry?.items?.length).toBe(9)

    const result = await sharedAgent.act({
      steps: [
        { ref: "Magnetic App Dock", action: "moveApp", args: ["Terminal", 0] },
        { ref: "Magnetic App Dock", action: "launchApp", args: ["Synth"] },
        { ref: "Magnification Strength", action: "setValue", args: [1.92] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)

    const toolbar = screen.getByRole("toolbar", { name: "Magnetic App Dock" })
    expect(getDockOrder(toolbar)[0]).toBe("terminal")
    expect(
      within(toolbar).getByRole("button", { name: "Synth" }).getAttribute("aria-pressed")
    ).toBe("true")
    expect(
      screen.getByRole("heading", { level: 3, name: "Synth" })
    ).toBeTruthy()
    const magSlider = screen.getByRole("slider", {
      name: "Magnification Strength",
    }) as HTMLInputElement
    expect(Number(magSlider.value)).toBeCloseTo(1.92, 2)

    const user = userEvent.setup()
    await user.click(screen.getByRole("button", { name: "Restore Layout" }))
    expect(getDockOrder(toolbar)).toEqual([...DEFAULT_DOCK_ORDER])
    expect(Number(magSlider.value)).toBeCloseTo(1.72, 2)

    await user.click(
      screen.getByRole("button", {
        name: "Agent: Move Terminal to index 0 and launch Synth",
      })
    )
    await waitFor(() => {
      expect(getDockOrder(toolbar)[0]).toBe("terminal")
      expect(
        within(toolbar)
          .getByRole("button", { name: "Synth" })
          .getAttribute("aria-pressed")
      ).toBe("true")
    })

    await user.click(screen.getByRole("button", { name: "Terminate Process" }))
    expect(
      within(toolbar).getByRole("button", { name: "Synth" }).getAttribute("aria-pressed")
    ).toBe("false")
  })
})
