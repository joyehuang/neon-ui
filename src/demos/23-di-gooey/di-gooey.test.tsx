import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { computeViscosityPhysics } from "./data"
import { createGooeyIslandController, gooeyIsland } from "./gooey-island"
import { Demo, meta } from "./index"

const sharedAgent = createAgent()

const GOOEY_MARKUP = `
  <root aria-label="Gooey Dynamic Island">
    <primary>
      <trigger aria-label="Expand Gooey Dynamic Island">Studio.wav</trigger>
      <panel aria-label="Gooey Liquid Controls">Controls</panel>
    </primary>
    <satellite aria-label="Satellite Droplet">Drop</satellite>
  </root>
`

afterEach(() => {
  vi.restoreAllMocks()
})

describe("gooeyIsland primitive", () => {
  test("renders on the server and works in LTR and RTL", async () => {
    checkServer(gooeyIsland, {}, GOOEY_MARKUP)
    await checkDirection(gooeyIsland, {}, GOOEY_MARKUP)
  })

  test("switches across all 4 modes and writes live CSS vars via setProperty", () => {
    const view = mount(gooeyIsland, { defaultMode: "merged" }, GOOEY_MARKUP)
    try {
      expect(view.state.mode).toBe("merged")
      expect(view.root.getAttribute("data-mode")).toBe("merged")
      expect(view.root.style.getPropertyValue("--sat-x")).toBe("0px")
      expect(view.part("panel")?.isConnected).toBe(false)

      expect(view.api.setMode("stretching")).toBe(true)
      expect(view.state.mode).toBe("stretching")
      expect(Number.parseFloat(view.root.style.getPropertyValue("--sat-x"))).toBeGreaterThan(20)
      expect(
        Number.parseFloat(view.root.style.getPropertyValue("--bridge-scale"))
      ).toBeGreaterThan(0)

      expect(view.api.setMode("split")).toBe(true)
      expect(view.state.mode).toBe("split")
      expect(view.root.hasAttribute("data-detached")).toBe(true)
      expect(view.root.style.getPropertyValue("--bridge-scale")).toBe("0")
      expect(Number.parseFloat(view.root.style.getPropertyValue("--sat-x"))).toBeGreaterThanOrEqual(76)

      expect(view.api.setMode("expanded")).toBe(true)
      expect(view.state.mode).toBe("expanded")
      expect(view.part("panel")?.isConnected).toBe(true)

      expect(() => view.api.setMode("invalid")).toThrow(
        'Unknown Gooey Island mode "invalid"'
      )
    } finally {
      view.unmount()
    }
  })

  test("pointer drag stretches viscous bridge, snaps cleanly at >=56px, and re-absorbs below 42px", () => {
    const view = mount(gooeyIsland, { defaultMode: "merged" }, GOOEY_MARKUP)
    try {
      const satellite = view.part("satellite")!

      satellite.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 1,
          clientX: 200,
          clientY: 40,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 1,
          clientX: 236,
          clientY: 44,
          bubbles: true,
        })
      )

      expect(view.state.mode).toBe("stretching")
      expect(view.root.hasAttribute("data-dragging")).toBe(true)
      expect(view.root.style.getPropertyValue("--sat-x")).toBe("36px")
      expect(
        Number.parseFloat(view.root.style.getPropertyValue("--bridge-scale"))
      ).toBeGreaterThan(0)

      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 1,
          clientX: 236,
          clientY: 44,
          bubbles: true,
        })
      )
      expect(view.state.mode).toBe("merged")
      expect(view.root.style.getPropertyValue("--sat-x")).toBe("0px")
      expect(view.root.hasAttribute("data-dragging")).toBe(false)

      satellite.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 2,
          clientX: 200,
          clientY: 40,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 2,
          clientX: 264,
          clientY: 40,
          bubbles: true,
        })
      )
      expect(view.state.mode).toBe("split")
      expect(view.root.style.getPropertyValue("--bridge-scale")).toBe("0")

      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 2,
          clientX: 264,
          clientY: 40,
          bubbles: true,
        })
      )
      expect(view.state.mode).toBe("split")
      expect(view.changes.at(-1)).toMatchObject({
        key: "mode",
        value: "split",
        reason: "drag-snap",
      })

      const startSplitX = view.state.offsetX
      satellite.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 3,
          clientX: 280,
          clientY: 40,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 3,
          clientX: 280 - (startSplitX - 48),
          clientY: 40,
          bubbles: true,
        })
      )
      expect(view.state.mode).toBe("split")

      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 3,
          clientX: 280 - (startSplitX - 30),
          clientY: 40,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 3,
          clientX: 280 - (startSplitX - 30),
          clientY: 40,
          bubbles: true,
        })
      )
      expect(view.state.mode).toBe("merged")
      expect(view.root.style.getPropertyValue("--sat-x")).toBe("0px")
      expect(view.changes.at(-1)).toMatchObject({
        key: "mode",
        value: "merged",
        reason: "drag-reabsorb",
      })
    } finally {
      view.unmount()
    }
  })

  test("Escape cancels an active pointer drag and collapses expanded mode", async () => {
    const view = mount(gooeyIsland, { defaultMode: "merged" }, GOOEY_MARKUP)
    try {
      const satellite = view.part("satellite")!
      satellite.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 4,
          clientX: 100,
          clientY: 40,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 4,
          clientX: 142,
          clientY: 40,
          bubbles: true,
        })
      )
      expect(view.state.mode).toBe("stretching")

      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
      expect(view.state.mode).toBe("merged")
      expect(view.root.hasAttribute("data-dragging")).toBe(false)
      expect(view.root.style.getPropertyValue("--sat-x")).toBe("0px")

      view.api.setMode("expanded")
      expect(view.state.mode).toBe("expanded")
      await view.keys("Escape")
      expect(view.state.mode).toBe("merged")
    } finally {
      view.unmount()
    }
  })

  test("keyboard arrows, End, Home, and controller API operate the satellite", async () => {
    const controller = createGooeyIslandController()
    const view = mount(
      gooeyIsland,
      { defaultMode: "merged", controller },
      GOOEY_MARKUP
    )
    try {
      const satellite = view.part("satellite")!
      satellite.focus()

      await view.keys("ArrowRight")
      expect(view.state.mode).toBe("stretching")
      expect(view.state.offsetX).toBe(14)

      await view.keys("End")
      expect(view.state.mode).toBe("split")

      await view.keys("Home")
      expect(view.state.mode).toBe("merged")

      expect(controller.setOffset(74, 0)).toBe(true)
      expect(view.state.mode).toBe("split")
      expect(controller.setMode("merged")).toBe(true)
      expect(view.state.mode).toBe("merged")
    } finally {
      view.unmount()
    }
  })

  test("playDemo drives rAF choreography through stretch, split, expanded, and cancels cleanly on stopDemo", () => {
    let now = 1000
    vi.spyOn(performance, "now").mockImplementation(() => now)
    const frameRef: { current: FrameRequestCallback | null } = { current: null }
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {
      frameRef.current = null
    })
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      frameRef.current = cb
      return 99
    })

    const view = mount(gooeyIsland, { defaultMode: "merged" }, GOOEY_MARKUP)
    try {
      expect(view.api.playDemo()).toBe(true)
      expect(view.state.playing).toBe(true)

      now = 2400
      frameRef.current?.(now)
      expect(view.state.mode).toBe("stretching")
      expect(view.state.demoPhase).toBe("Slow Viscous Stretch")

      now = 3600
      frameRef.current?.(now)
      expect(view.state.mode).toBe("split")
      expect(view.state.demoPhase).toBe("Snap Detach")

      now = 4600
      frameRef.current?.(now)
      expect(view.state.mode).toBe("split")
      expect(view.state.demoPhase).toBe("Orbital Bounce")

      now = 6800
      frameRef.current?.(now)
      expect(view.state.mode).toBe("expanded")
      expect(view.state.demoPhase).toBe("Expand Liquid Card")

      expect(view.api.stopDemo()).toBe(true)
      expect(view.state.playing).toBe(false)
      expect(cancelSpy).toHaveBeenCalled()
    } finally {
      view.unmount()
    }
  })
})

describe("23-di-gooey Demo integration", () => {
  test("exports meta contract and renders real SVG gooey filter separated from crisp foreground", () => {
    expect(meta.id).toBe("23-di-gooey")
    expect(meta.number).toBe("I01")
    expect(meta.title).toBe("Dynamic Island · Gooey Metaball")

    const { container } = render(<Demo agent={sharedAgent} />)

    const filter = container.querySelector("svg defs filter")
    expect(filter).not.toBeNull()
    const filterId = filter?.getAttribute("id")
    expect(filterId).toMatch(/^di-goo-/)

    const blur = filter?.querySelector("feGaussianBlur")
    expect(blur?.getAttribute("stdDeviation")).toBe("10")

    const matrix = filter?.querySelector("feColorMatrix")
    expect(matrix?.getAttribute("values")).toBe(
      "1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -10"
    )

    const backdrop = container.querySelector<HTMLElement>(".dg-goo-backdrop")
    expect(backdrop?.style.getPropertyValue("--goo-filter")).toBe(
      `url(#${filterId})`
    )

    const foreground = container.querySelector<HTMLElement>(
      ".dg-foreground-layer"
    )
    expect(foreground).not.toBeNull()
    expect(foreground?.style.getPropertyValue("--goo-filter")).toBe("")
  })

  test("surface tension presets update SVG feGaussianBlur stdDeviation and snap distance", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const blur = () => container.querySelector("feGaussianBlur")
    expect(blur()?.getAttribute("stdDeviation")).toBe("10")

    await user.click(screen.getByRole("button", { name: "Syrup" }))
    const syrup = computeViscosityPhysics(88)
    expect(blur()?.getAttribute("stdDeviation")).toBe(String(syrup.stdDeviation))
    expect(screen.getByText(`${syrup.snapDistance}px Snap`)).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Low" }))
    const low = computeViscosityPhysics(15)
    expect(blur()?.getAttribute("stdDeviation")).toBe(String(low.stdDeviation))
    expect(screen.getByText(`${low.snapDistance}px Snap`)).toBeTruthy()
  })

  test("real pointer drag on rendered satellite stretches, snaps to split, and re-absorbs to merged", () => {
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>('[data-slot="gooey-island"]')!
    const satellite = screen.getByRole("button", { name: "Satellite Droplet" })

    expect(root.getAttribute("data-mode")).toBe("merged")

    fireEvent.pointerDown(satellite, {
      button: 0,
      pointerId: 7,
      clientX: 300,
      clientY: 60,
    })
    fireEvent(
      window,
      new PointerEvent("pointermove", {
        pointerId: 7,
        clientX: 332,
        clientY: 64,
        bubbles: true,
      })
    )
    expect(root.getAttribute("data-mode")).toBe("stretching")
    expect(root.style.getPropertyValue("--sat-x")).toBe("32px")

    fireEvent(
      window,
      new PointerEvent("pointermove", {
        pointerId: 7,
        clientX: 368,
        clientY: 60,
        bubbles: true,
      })
    )
    fireEvent(
      window,
      new PointerEvent("pointerup", {
        pointerId: 7,
        clientX: 368,
        clientY: 60,
        bubbles: true,
      })
    )
    expect(root.getAttribute("data-mode")).toBe("split")
    expect(satellite.getAttribute("aria-pressed")).toBe("true")

    fireEvent.pointerDown(satellite, {
      button: 0,
      pointerId: 8,
      clientX: 380,
      clientY: 60,
    })
    fireEvent(
      window,
      new PointerEvent("pointermove", {
        pointerId: 8,
        clientX: 315,
        clientY: 60,
        bubbles: true,
      })
    )
    fireEvent(
      window,
      new PointerEvent("pointerup", {
        pointerId: 8,
        clientX: 315,
        clientY: 60,
        bubbles: true,
      })
    )
    expect(root.getAttribute("data-mode")).toBe("merged")
    expect(root.style.getPropertyValue("--sat-x")).toBe("0px")
  })

  test("Play Demo and Stop buttons manage choreography lifecycle cleanly", async () => {
    let now = 500
    vi.spyOn(performance, "now").mockImplementation(() => now)
    const frameRef: { current: FrameRequestCallback | null } = { current: null }
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      frameRef.current = cb
      return 12
    })
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {
      frameRef.current = null
    })

    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>('[data-slot="gooey-island"]')!

    await user.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()
    expect(root.hasAttribute("data-playing")).toBe(true)

    act(() => {
      now = 2100
      frameRef.current?.(now)
    })
    expect(root.getAttribute("data-mode")).toBe("stretching")

    act(() => {
      now = 3300
      frameRef.current?.(now)
    })
    expect(root.getAttribute("data-mode")).toBe("split")

    await user.click(screen.getByRole("button", { name: "Stop" }))
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
    expect(root.hasAttribute("data-playing")).toBe(false)
  })

  test("keyboard interaction moves satellite drop and expands/collapses island", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>('[data-slot="gooey-island"]')!
    const satellite = screen.getByRole("button", { name: "Satellite Droplet" })

    satellite.focus()
    await user.keyboard("{End}")
    expect(root.getAttribute("data-mode")).toBe("split")

    await user.keyboard("{Home}")
    expect(root.getAttribute("data-mode")).toBe("merged")

    const trigger = screen.getByRole("button", {
      name: "Expand Gooey Dynamic Island",
    })
    trigger.focus()
    await user.keyboard("{Enter}")
    expect(root.getAttribute("data-mode")).toBe("expanded")
    expect(
      screen.getByRole("region", { name: "Gooey Liquid Controls" })
    ).toBeTruthy()

    await user.keyboard("{Escape}")
    expect(root.getAttribute("data-mode")).toBe("merged")
  })

  test("an agent can inspect every control, call gooey-island actions, and penetrate via reveals: true", async () => {
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>('[data-slot="gooey-island"]')!

    const components = sharedAgent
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
      "Gooey Dynamic Island",
      "Play Demo",
      "Surface Tension",
      "Low",
      "Mercury",
      "Syrup",
      "Merged",
      "Split",
      "Expanded",
      "Run Agent Mission",
    ]) {
      expect(labels, `${expected} is missing from snapshot`).toContain(expected)
    }

    const islandEntry = components.find(
      (entry) => entry.label === "Gooey Dynamic Island"
    )
    expect(islandEntry?.actions).toEqual(
      expect.arrayContaining(["setMode", "setOffset", "playDemo", "stopDemo"])
    )

    const splitResult = await sharedAgent.act({
      steps: [
        { ref: "Gooey Dynamic Island", action: "setOffset", args: [82, 0] },
      ],
    })
    expect(splitResult.ok, splitResult.error?.message).toBe(true)
    expect(root.getAttribute("data-mode")).toBe("split")

    const tensionResult = await sharedAgent.act({
      steps: [{ ref: "Surface Tension", action: "setValue", args: [85] }],
    })
    expect(tensionResult.ok, tensionResult.error?.message).toBe(true)

    const demoResult = await sharedAgent.act({
      steps: [
        { ref: "Gooey Dynamic Island", action: "playDemo" },
        { ref: "Gooey Dynamic Island", action: "stopDemo" },
        { ref: "Gooey Dynamic Island", action: "setMode", args: ["merged"] },
      ],
    })
    expect(demoResult.ok, demoResult.error?.message).toBe(true)
    expect(root.getAttribute("data-mode")).toBe("merged")

    const penetrateResult = await sharedAgent.act({
      steps: [{ ref: "Auto-Reabsorb", action: "setChecked", args: [false] }],
    })
    expect(penetrateResult.ok, penetrateResult.error?.message).toBe(true)
    expect(root.getAttribute("data-mode")).toBe("expanded")
    const autoReabsorbSwitch = screen.getByRole("switch", {
      name: "Auto-Reabsorb",
    })
    expect(autoReabsorbSwitch.getAttribute("aria-checked")).toBe("false")
  })
})
