import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { describe, expect, test, vi } from "vitest"
import {
  computeOpticalCssVars,
  DEFAULT_OPTICS,
  getDialParamSpec,
  offsetPxForValue,
} from "./data"
import { dialIsland } from "./dial-island"
import { Demo, meta } from "./index"

const sharedAgent = createAgent()

const PRIMITIVE_MARKUP = `
  <root aria-label="Jog-Wheel Dial Island">
    <island>
      <trigger aria-label="Expand Optics Jog-Wheel">EV +0.8</trigger>
      <panel aria-label="Jog-Wheel Optical Controls">
        <ruler aria-label="Optical Jog-Wheel Ruler">Scale</ruler>
      </panel>
    </island>
  </root>
`

describe("optical math & data helpers", () => {
  test("computes live CSS variables and iris closing curve from optics values", () => {
    const wide = computeOpticalCssVars({
      exposure: -1.5,
      aperture: 1.4,
      warmth: 3200,
    })
    const stopped = computeOpticalCssVars({
      exposure: 1.8,
      aperture: 8.0,
      warmth: 6400,
    })

    expect(wide["--opt-ev"]).toBe("-1.50")
    expect(stopped["--opt-ev"]).toBe("1.80")
    expect(Number(stopped["--opt-brightness"])).toBeGreaterThan(
      Number(wide["--opt-brightness"])
    )
    expect(parseFloat(stopped["--opt-iris-angle"])).toBeGreaterThan(
      parseFloat(wide["--opt-iris-angle"])
    )
    expect(parseFloat(stopped["--opt-dof-blur"])).toBeLessThan(
      parseFloat(wide["--opt-dof-blur"])
    )
    expect(Number(wide["--opt-cool-alpha"])).toBeGreaterThan(0)
    expect(Number(stopped["--opt-warm-alpha"])).toBeGreaterThan(0)
  })
})

describe("dialIsland primitive", () => {
  test("expands, scrubs via keyboard and pointer drag with elastic overscroll, and collapses on Escape", async () => {
    const view = mount(dialIsland, {}, PRIMITIVE_MARKUP)
    try {
      expect(view.state.expanded).toBe(false)
      expect(view.state.value).toBe(DEFAULT_OPTICS.exposure)
      expect(view.part("panel")?.isConnected).toBe(false)

      const trigger = view.part("trigger")!
      trigger.click()
      expect(view.state.expanded).toBe(true)
      expect(view.part("panel")?.isConnected).toBe(true)

      const ruler = view.part("ruler")!
      expect(ruler.getAttribute("role")).toBe("slider")
      expect(ruler.getAttribute("aria-valuenow")).toBe("0.8")
      expect(ruler.style.getPropertyValue("--ruler-offset")).toBe(
        `${offsetPxForValue(getDialParamSpec("exposure"), 0.8).toFixed(2)}px`
      )

      ruler.focus()
      await view.keys("ArrowRight")
      expect(view.state.value).toBe(0.9)
      await view.keys("ArrowLeft")
      await view.keys("ArrowLeft")
      expect(view.state.value).toBe(0.7)

      await view.keys("End")
      expect(view.state.value).toBe(3)
      await view.keys("Home")
      expect(view.state.value).toBe(-3)

      ruler.dispatchEvent(
        new PointerEvent("pointerdown", {
          clientX: 200,
          clientY: 40,
          button: 0,
          pointerId: 4,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      ruler.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: 280,
          clientY: 40,
          button: 0,
          pointerId: 4,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      expect(ruler.hasAttribute("data-scrubbing")).toBe(true)
      expect(ruler.getAttribute("data-overscroll")).toBe("min")
      expect(
        parseFloat(ruler.style.getPropertyValue("--ruler-overscroll"))
      ).toBeGreaterThan(0)

      ruler.dispatchEvent(
        new PointerEvent("pointerup", {
          clientX: 280,
          clientY: 40,
          button: 0,
          pointerId: 4,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      expect(ruler.hasAttribute("data-scrubbing")).toBe(false)
      expect(ruler.style.getPropertyValue("--ruler-overscroll")).toBe("0.00px")

      await view.keys("Escape")
      expect(view.state.expanded).toBe(false)
      expect(view.part("panel")?.isConnected).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("renders cleanly on server and mirrors slider arrows in RTL", async () => {
    const html = checkServer(
      dialIsland,
      { defaultExpanded: true },
      PRIMITIVE_MARKUP
    )
    expect(html).toContain('role="region"')
    expect(html).toContain('role="slider"')
    expect(html).toContain('aria-valuenow="0.8"')

    await checkDirection(
      dialIsland,
      { defaultExpanded: true },
      PRIMITIVE_MARKUP
    )
  })
})

describe("Demo I10: Dynamic Island · Jog-Wheel Dial", () => {
  test("exports required meta contract and renders compact EV +0.8 readout", () => {
    expect(meta.id).toBe("32-di-dial")
    expect(meta.number).toBe("I10")
    expect(meta.title).toBe("Dynamic Island · Jog-Wheel Dial")
    expect(meta.inspiredBy).toBe(
      "Apple Camera Control · Leica · Teenage Engineering"
    )

    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>(".demo-di-dial")!
    expect(root.style.getPropertyValue("--opt-ev")).toBe("0.80")
    expect(root.style.getPropertyValue("--opt-aperture")).toBe("2.80")
    expect(root.style.getPropertyValue("--opt-warmth")).toBe("5200")

    const trigger = screen.getByRole("button", {
      name: "Expand Optics Jog-Wheel",
    })
    expect(trigger.textContent).toContain("EV +0.8")
    expect(screen.queryByRole("slider")).toBeNull()
  })

  test("expands, pointer-drags jog-wheel ruler to scrub live EV readout, switches parameters, and handles keyboard arrows", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>(".demo-di-dial")!

    await user.click(
      screen.getByRole("button", { name: "Expand Optics Jog-Wheel" })
    )

    const ruler = screen.getByRole("slider", {
      name: "Exposure EV Jog-Wheel Ruler",
    })
    expect(ruler.getAttribute("aria-valuenow")).toBe("0.8")

    // Dragging the machined ruler strip left pulls higher ticks under the center needle.
    fireEvent(
      ruler,
      new PointerEvent("pointerdown", {
        clientX: 300,
        clientY: 36,
        button: 0,
        pointerId: 2,
        pointerType: "mouse",
        bubbles: true,
      })
    )
    fireEvent(
      ruler,
      new PointerEvent("pointermove", {
        clientX: 245,
        clientY: 36,
        button: 0,
        pointerId: 2,
        pointerType: "mouse",
        bubbles: true,
      })
    )
    fireEvent(
      ruler,
      new PointerEvent("pointerup", {
        clientX: 245,
        clientY: 36,
        button: 0,
        pointerId: 2,
        pointerType: "mouse",
        bubbles: true,
      })
    )

    expect(ruler.getAttribute("aria-valuenow")).toBe("1.3")
    expect(root.style.getPropertyValue("--opt-ev")).toBe("1.30")
    expect(ruler.style.getPropertyValue("--ruler-offset")).toBe(
      `${offsetPxForValue(getDialParamSpec("exposure"), 1.3).toFixed(2)}px`
    )

    ruler.focus()
    await user.keyboard("{ArrowRight}")
    expect(ruler.getAttribute("aria-valuenow")).toBe("1.4")
    await user.keyboard("{ArrowLeft}{ArrowLeft}")
    expect(ruler.getAttribute("aria-valuenow")).toBe("1.2")

    fireEvent.wheel(ruler, { deltaY: 60 })
    expect(ruler.getAttribute("aria-valuenow")).toBe("1.4")

    await user.click(screen.getByRole("radio", { name: "Aperture f/" }))
    const apertureRuler = screen.getByRole("slider", {
      name: "Aperture f/ Jog-Wheel Ruler",
    })
    expect(apertureRuler.getAttribute("aria-valuenow")).toBe("2.8")
    apertureRuler.focus()
    await user.keyboard("{ArrowRight}")
    expect(apertureRuler.getAttribute("aria-valuenow")).toBe("3")
    expect(root.style.getPropertyValue("--opt-aperture")).toBe("3.00")

    await user.click(screen.getByRole("radio", { name: "Warmth K" }))
    const warmthRuler = screen.getByRole("slider", {
      name: "Warmth K Jog-Wheel Ruler",
    })
    expect(warmthRuler.getAttribute("aria-valuenow")).toBe("5200")
    warmthRuler.focus()
    await user.keyboard("{ArrowRight}")
    expect(warmthRuler.getAttribute("aria-valuenow")).toBe("5300")
    expect(root.style.getPropertyValue("--opt-warmth")).toBe("5300")

    await user.click(screen.getByRole("button", { name: "Reset Optics" }))
    expect(root.style.getPropertyValue("--opt-ev")).toBe("0.80")
    expect(root.style.getPropertyValue("--opt-aperture")).toBe("2.80")
    expect(root.style.getPropertyValue("--opt-warmth")).toBe("5200")
  })

  test("Play Demo runs choreographed sequence and Stop cancels cleanly with zero leaked timers", async () => {
    vi.useFakeTimers()
    try {
      const { container, unmount } = render(<Demo agent={sharedAgent} />)
      const root = container.querySelector<HTMLElement>(".demo-di-dial")!

      fireEvent.click(screen.getByRole("button", { name: /Play Demo/ }))
      expect(screen.getByRole("button", { name: /Stop Demo/ })).toBeTruthy()
      expect(root.hasAttribute("data-playing-demo")).toBe(true)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1200)
      })
      expect(root.hasAttribute("data-expanded")).toBe(true)
      expect(root.getAttribute("data-param")).toBe("exposure")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1700)
      })
      expect(Number(root.style.getPropertyValue("--opt-ev"))).toBeGreaterThan(
        1.0
      )

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1700)
      })
      expect(root.getAttribute("data-param")).toBe("aperture")
      expect(
        Number(root.style.getPropertyValue("--opt-aperture"))
      ).toBeGreaterThanOrEqual(4.5)

      fireEvent.click(screen.getByRole("button", { name: /Stop Demo/ }))
      expect(root.hasAttribute("data-playing-demo")).toBe(false)
      expect(screen.getByRole("button", { name: /Play Demo/ })).toBeTruthy()
      const stoppedAperture = root.style.getPropertyValue("--opt-aperture")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000)
      })
      expect(root.style.getPropertyValue("--opt-aperture")).toBe(stoppedAperture)
      expect(vi.getTimerCount()).toBe(0)

      fireEvent.click(screen.getByRole("button", { name: /Play Demo/ }))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(9500)
      })
      expect(root.hasAttribute("data-playing-demo")).toBe(false)
      expect(root.hasAttribute("data-expanded")).toBe(false)
      expect(root.style.getPropertyValue("--opt-warmth")).toBe("6400")
      expect(vi.getTimerCount()).toBe(0)

      unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  test("names every control in agent.snapshot(), supports agent.act() optics control, and penetrates collapsed island via reveals: true", async () => {
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>(".demo-di-dial")!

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
    expect(labels).toContain("Jog-Wheel Dial Island")
    expect(labels).toContain("Reset Optics")

    const islandEntry = components.find(
      (entry) => entry.label === "Jog-Wheel Dial Island"
    )
    expect(islandEntry?.actions).toEqual(
      expect.arrayContaining([
        "setExpanded",
        "setParam",
        "setValue",
        "resetOptics",
        "playDemo",
        "stopDemo",
      ])
    )

    expect(screen.queryByRole("radiogroup", { name: "Optical Parameter" })).toBeNull()

    const penetrate = await sharedAgent.act({
      steps: [
        { ref: "Optical Parameter", action: "setValue", args: ["Aperture f/"] },
      ],
    })
    expect(penetrate.ok, penetrate.error?.message).toBe(true)
    expect(root.hasAttribute("data-expanded")).toBe(true)
    expect(root.getAttribute("data-param")).toBe("aperture")

    const adjust = await sharedAgent.act({
      steps: [
        { ref: "Jog-Wheel Dial Island", action: "setValue", args: [8] },
        { ref: "Jog-Wheel Dial Island", action: "setParam", args: ["warmth"] },
        { ref: "Jog-Wheel Dial Island", action: "setValue", args: [6400] },
      ],
    })
    expect(adjust.ok, adjust.error?.message).toBe(true)
    expect(root.style.getPropertyValue("--opt-aperture")).toBe("8.00")
    expect(root.style.getPropertyValue("--opt-warmth")).toBe("6400")

    const reset = await sharedAgent.act({
      steps: [
        { ref: "Jog-Wheel Dial Island", action: "resetOptics" },
        { ref: "Jog-Wheel Dial Island", action: "setExpanded", args: [false] },
      ],
    })
    expect(reset.ok, reset.error?.message).toBe(true)
    expect(root.style.getPropertyValue("--opt-aperture")).toBe("2.80")
    expect(root.style.getPropertyValue("--opt-warmth")).toBe("5200")
    expect(root.hasAttribute("data-expanded")).toBe(false)
  })
})
