import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  checkDirection,
  checkPattern,
  checkServer,
  mount,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { describe, expect, test, vi } from "vitest"
import { Demo, meta } from "./index"
import { timerIsland } from "./timer-island"

const sharedAgent = createAgent()

const PRIMITIVE_MARKUP = `
  <root aria-label="Perimeter Timer Island">
    <pill>
      <compact>
        <compactTrigger aria-label="Expand Perimeter Timer">25:00</compactTrigger>
      </compact>
      <expanded>
        <scrub aria-label="Duration Dial"></scrub>
      </expanded>
    </pill>
  </root>
`

describe("timerIsland primitive", () => {
  test("supports expand/collapse, setSeconds, start/pause, urgent pulse, reset, and Escape collapse", async () => {
    const view = mount(timerIsland, { defaultSeconds: 1500 }, PRIMITIVE_MARKUP)
    try {
      expect(view.state.expanded).toBe(false)
      expect(view.state.seconds).toBe(1500)
      expect(view.state.remainingSeconds).toBe(1500)
      expect(view.root.style.getPropertyValue("--timer-progress")).toBe("1.0000")
      expect(view.part("compact")?.isConnected).toBe(true)
      expect(view.part("expanded")?.isConnected).toBe(false)

      expect(view.api.setExpanded(true)).toBe(true)
      expect(view.state.expanded).toBe(true)
      expect(view.part("expanded")?.isConnected).toBe(true)
      expect(view.part("compact")?.isConnected).toBe(false)

      expect(view.api.setSeconds(300)).toBe(true)
      expect(view.state.seconds).toBe(300)
      expect(view.state.remainingSeconds).toBe(300)

      expect(view.api.start()).toBe(true)
      expect(view.state.running).toBe(true)
      expect(view.root.hasAttribute("data-running")).toBe(true)

      expect(view.api.pause()).toBe(true)
      expect(view.state.running).toBe(false)
      expect(view.root.hasAttribute("data-running")).toBe(false)

      expect(view.api.triggerUrgent()).toBe(true)
      expect(view.state.remainingSeconds).toBe(5)
      expect(view.state.running).toBe(true)
      expect(view.root.hasAttribute("data-urgent")).toBe(true)
      expect(view.root.getAttribute("data-phase")).toBe("urgent")

      expect(view.api.reset()).toBe(true)
      expect(view.state.running).toBe(false)
      expect(view.state.remainingSeconds).toBe(view.state.seconds)
      expect(view.root.hasAttribute("data-urgent")).toBe(false)

      await view.keys("Escape")
      expect(view.state.expanded).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("scrub slot handles real pointer dragging, keyboard arrows, and slider WAI-ARIA pattern", async () => {
    const view = mount(
      timerIsland,
      { defaultExpanded: true, defaultSeconds: 1500 },
      PRIMITIVE_MARKUP
    )
    try {
      const scrub = view.part("scrub")!
      expect(scrub.getAttribute("role")).toBe("slider")
      expect(scrub.getAttribute("aria-valuenow")).toBe("1500")

      await checkPattern(scrub, "slider")

      vi.spyOn(scrub, "getBoundingClientRect").mockReturnValue({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 360,
        bottom: 28,
        width: 360,
        height: 28,
        toJSON: () => ({}),
      } as DOMRect)

      scrub.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 7,
          clientX: 180,
          clientY: 14,
          bubbles: true,
        })
      )
      expect(scrub.hasAttribute("data-scrubbing")).toBe(true)
      expect(view.state.seconds).toBe(905)

      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 7,
          clientX: 72,
          clientY: 14,
          bubbles: true,
        })
      )
      expect(view.state.seconds).toBe(365)
      expect(scrub.style.getPropertyValue("--scrub-pct")).not.toBe("")

      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 7,
          clientX: 72,
          clientY: 14,
          bubbles: true,
        })
      )
      expect(scrub.hasAttribute("data-scrubbing")).toBe(false)

      scrub.focus()
      await view.keys("ArrowRight")
      expect(view.state.seconds).toBe(370)
      await view.keys("ArrowLeft")
      expect(view.state.seconds).toBe(365)
      await view.keys("Home")
      expect(view.state.seconds).toBe(5)
      await view.keys("End")
      expect(view.state.seconds).toBe(1800)
    } finally {
      view.unmount()
    }
  })

  test("live countdown sweeps --timer-progress smoothly, triggers urgent state at 5s, and completes cleanly", () => {
    vi.useFakeTimers()
    const view = mount(timerIsland, { defaultSeconds: 8 }, PRIMITIVE_MARKUP)
    try {
      vi.advanceTimersByTime(0)
      expect(vi.getTimerCount()).toBe(0)

      view.api.start()
      expect(vi.getTimerCount()).toBe(1)

      vi.advanceTimersByTime(500)
      expect(view.root.style.getPropertyValue("--timer-progress")).toBe("0.9375")
      expect(view.state.remainingSeconds).toBe(8)

      vi.advanceTimersByTime(2500)
      expect(view.state.remainingSeconds).toBe(5)
      expect(view.root.hasAttribute("data-urgent")).toBe(true)

      vi.advanceTimersByTime(5000)
      expect(view.state.remainingSeconds).toBe(0)
      expect(view.state.completed).toBe(true)
      expect(view.state.running).toBe(false)
      expect(view.state.expanded).toBe(true)
      expect(view.root.style.getPropertyValue("--timer-progress")).toBe("0.0000")
      vi.advanceTimersByTime(1000)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      view.unmount()
      vi.useRealTimers()
    }
  })

  test("renders cleanly on server and passes RTL direction check", async () => {
    const html = checkServer(
      timerIsland,
      { defaultExpanded: true, defaultSeconds: 900 },
      PRIMITIVE_MARKUP
    )
    expect(html).toContain('role="region"')
    expect(html).toContain('role="slider"')
    expect(html).toContain('aria-valuenow="900"')

    await checkDirection(
      timerIsland,
      { defaultExpanded: true, defaultSeconds: 900 },
      PRIMITIVE_MARKUP
    )
  })
})

describe("Demo I09: Dynamic Island · Perimeter Timer", () => {
  test("exports required meta contract and renders compact pill with stadium SVG perimeter ring", () => {
    expect(meta.id).toBe("31-di-timer")
    expect(meta.number).toBe("I09")
    expect(meta.title).toBe("Dynamic Island · Perimeter Timer")
    expect(meta.inspiredBy).toBe("Apple Timer Live Activity · Braun Clock")

    const { container } = render(<Demo agent={sharedAgent} />)
    expect(screen.getByTestId("compact-clock").textContent).toBe("25:00")
    expect(
      screen.getByRole("button", { name: "Expand Perimeter Timer" })
    ).toBeTruthy()
    expect(screen.getByRole("button", { name: /Play Demo/i })).toBeTruthy()

    const perimeterArc = container.querySelector("rect.ti-perimeter-arc")
    expect(perimeterArc).toBeTruthy()
    expect(perimeterArc?.getAttribute("rx")).toBe("22")
    expect(perimeterArc?.getAttribute("ry")).toBe("22")
    expect(perimeterArc?.getAttribute("pathLength")).toBe("100")

    const root = container.querySelector(".ti-island-root") as HTMLElement
    expect(root.style.getPropertyValue("--timer-progress")).toBe("1.0000")
  })

  test("expands dial, switches presets, bumps +1m, pointer-scrubs duration, and toggles Start/Pause and Urgent Pulse", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    await user.click(
      screen.getByRole("button", { name: "Expand Perimeter Timer" })
    )
    expect(screen.getByTestId("expanded-clock").textContent).toBe("25:00")

    await user.click(screen.getByRole("button", { name: "15s Sprint" }))
    expect(screen.getByTestId("expanded-clock").textContent).toBe("00:15")

    await user.click(screen.getByRole("button", { name: "5m" }))
    expect(screen.getByTestId("expanded-clock").textContent).toBe("05:00")

    await user.click(screen.getByRole("button", { name: "15m" }))
    expect(screen.getByTestId("expanded-clock").textContent).toBe("15:00")

    await user.click(screen.getByRole("button", { name: "Add 1 Minute (+1m)" }))
    expect(screen.getByTestId("expanded-clock").textContent).toBe("16:00")

    const scrub = screen.getByRole("slider", { name: "Duration Dial" })
    vi.spyOn(scrub, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 400,
      bottom: 28,
      width: 400,
      height: 28,
      toJSON: () => ({}),
    } as DOMRect)

    fireEvent.pointerDown(scrub, {
      button: 0,
      pointerId: 3,
      clientX: 100,
      clientY: 14,
    })
    fireEvent.pointerMove(window, {
      pointerId: 3,
      clientX: 200,
      clientY: 14,
    })
    fireEvent.pointerUp(window, {
      pointerId: 3,
      clientX: 200,
      clientY: 14,
    })
    expect(screen.getByTestId("expanded-clock").textContent).toBe("15:05")

    const playToggle = screen.getByRole("button", {
      name: "Start or Pause Timer",
    })
    await user.click(playToggle)
    expect(playToggle.getAttribute("aria-pressed")).toBe("true")
    expect(playToggle.textContent).toBe("Pause")
    expect(
      container.querySelector(".ti-island-root")?.hasAttribute("data-running")
    ).toBe(true)

    await user.click(playToggle)
    expect(playToggle.getAttribute("aria-pressed")).toBe("false")
    expect(playToggle.textContent).toBe("Start")

    await user.click(
      screen.getByRole("button", { name: "Test Final 5s Urgent Pulse" })
    )
    expect(screen.getByTestId("expanded-clock").textContent).toBe("00:05")
    expect(
      container.querySelector(".ti-island-root")?.hasAttribute("data-urgent")
    ).toBe(true)
  })

  test("Play Demo runs full choreography through urgent pulse and completion chime, and Stop leaks zero timers", () => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"],
    })
    try {
      const { container, unmount } = render(<Demo agent={sharedAgent} />)
      const islandRoot = container.querySelector(".ti-island-root") as HTMLElement

      act(() => {
        vi.advanceTimersByTime(0)
      })
      expect(vi.getTimerCount()).toBe(0)

      fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
      expect(islandRoot.hasAttribute("data-demo")).toBe(true)
      expect(islandRoot.hasAttribute("data-expanded")).toBe(true)
      expect(islandRoot.getAttribute("data-demo-stage")).toBe("expand-dial")
      expect(vi.getTimerCount()).toBeGreaterThan(0)

      act(() => {
        vi.advanceTimersByTime(600)
      })
      expect(screen.getByTestId("expanded-clock").textContent).toBe("00:15")

      act(() => {
        vi.advanceTimersByTime(500)
      })
      expect(islandRoot.hasAttribute("data-expanded")).toBe(false)
      expect(islandRoot.getAttribute("data-demo-stage")).toBe("collapse-sprint")
      expect(islandRoot.hasAttribute("data-running")).toBe(true)

      act(() => {
        vi.advanceTimersByTime(2200)
      })
      expect(islandRoot.getAttribute("data-demo-stage")).toBe("urgent-pulse")
      expect(islandRoot.hasAttribute("data-urgent")).toBe(true)
      const urgentProgress = Number.parseFloat(
        islandRoot.style.getPropertyValue("--timer-progress")
      )
      expect(urgentProgress).toBeGreaterThan(0)
      expect(urgentProgress).toBeLessThanOrEqual(0.35)

      act(() => {
        vi.advanceTimersByTime(2600)
      })
      expect(islandRoot.getAttribute("data-demo-stage")).toBe("completed-chime")
      expect(islandRoot.hasAttribute("data-completed")).toBe(true)
      expect(islandRoot.hasAttribute("data-expanded")).toBe(true)
      expect(screen.getByTestId("expanded-clock").textContent).toBe("00:00")

      act(() => {
        vi.advanceTimersByTime(2400)
      })
      expect(islandRoot.hasAttribute("data-demo")).toBe(false)
      expect(islandRoot.hasAttribute("data-completed")).toBe(false)
      expect(islandRoot.hasAttribute("data-expanded")).toBe(false)
      expect(screen.getByTestId("compact-clock").textContent).toBe("25:00")
      act(() => {
        vi.advanceTimersByTime(1000)
      })
      expect(vi.getTimerCount()).toBe(0)

      fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
      expect(vi.getTimerCount()).toBeGreaterThan(0)
      fireEvent.click(screen.getByRole("button", { name: /Stop/i }))
      expect(islandRoot.hasAttribute("data-demo")).toBe(false)
      expect(islandRoot.hasAttribute("data-running")).toBe(false)
      const clockAfterStop = screen.getByTestId("expanded-clock").textContent
      act(() => {
        vi.advanceTimersByTime(10000)
      })
      expect(islandRoot.hasAttribute("data-demo")).toBe(false)
      expect(islandRoot.hasAttribute("data-completed")).toBe(false)
      expect(screen.getByTestId("expanded-clock").textContent).toBe(
        clockAfterStop
      )
      expect(vi.getTimerCount()).toBe(0)

      unmount()
      act(() => {
        vi.advanceTimersByTime(1000)
      })
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  test("agent.snapshot() names every mounted control and agent.act() drives timer-island and expanded controls", async () => {
    const { container } = render(<Demo agent={sharedAgent} />)
    const islandRoot = container.querySelector(".ti-island-root") as HTMLElement

    const visibleCollapsed = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of visibleCollapsed) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }

    const islandEntry = visibleCollapsed.find(
      (entry) => entry.label === "Perimeter Timer Island"
    )
    expect(islandEntry).toBeTruthy()
    for (const actionName of [
      "setExpanded",
      "setSeconds",
      "start",
      "pause",
      "reset",
      "triggerUrgent",
      "playDemo",
      "stopDemo",
    ]) {
      expect(islandEntry?.actions).toContain(actionName)
    }

    const actResult = await sharedAgent.act({
      steps: [
        {
          ref: "Perimeter Timer Island",
          action: "setExpanded",
          args: [true],
        },
        {
          ref: "Perimeter Timer Island",
          action: "setSeconds",
          args: [300],
        },
        {
          ref: "Add 1 Minute (+1m)",
          action: "press",
        },
        {
          ref: "Start or Pause Timer",
          action: "setPressed",
          args: [true],
        },
      ],
    })
    expect(actResult.ok, actResult.error?.message).toBe(true)
    expect(islandRoot.hasAttribute("data-expanded")).toBe(true)
    expect(islandRoot.hasAttribute("data-running")).toBe(true)
    expect(screen.getByTestId("expanded-clock").textContent).toBe("06:00")

    const visibleExpanded = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const entry of visibleExpanded) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }

    const urgentResult = await sharedAgent.act({
      steps: [
        {
          ref: "Test Final 5s Urgent Pulse",
          action: "press",
        },
        {
          ref: "Perimeter Timer Island",
          action: "pause",
        },
      ],
    })
    expect(urgentResult.ok, urgentResult.error?.message).toBe(true)
    expect(islandRoot.hasAttribute("data-urgent")).toBe(true)
    expect(islandRoot.hasAttribute("data-running")).toBe(false)
    expect(screen.getByTestId("expanded-clock").textContent).toBe("00:05")

    const demoResult = await sharedAgent.act({
      steps: [
        { ref: "Perimeter Timer Island", action: "playDemo" },
        { ref: "Perimeter Timer Island", action: "stopDemo" },
        { ref: "Perimeter Timer Island", action: "reset" },
      ],
    })
    expect(demoResult.ok, demoResult.error?.message).toBe(true)
    expect(islandRoot.hasAttribute("data-demo")).toBe(false)
    expect(islandRoot.hasAttribute("data-urgent")).toBe(false)
  })
})
