import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { INITIAL_ALERTS } from "./data"
import { Demo, meta } from "./index"
import { stackIsland } from "./stack-island"

const sharedAgent = createAgent()

const PRIMITIVE_MARKUP = `
  <root aria-label="Alert Cascade Island">
    <shell>
      <trigger aria-label="Toggle Alert Cascade">Toggle</trigger>
      <cascade aria-label="Alert Stack">
        <list aria-label="Active Alerts">
          <row value="alert-deploy-ready" index="0" size="3" severity="success">
            Deploy Ready
            <dismiss value="alert-deploy-ready" aria-label="Dismiss Deploy Ready">X</dismiss>
          </row>
          <row value="alert-pr-approved" index="1" size="3" severity="success">
            PR #412 Approved
            <dismiss value="alert-pr-approved" aria-label="Dismiss PR #412 Approved">X</dismiss>
          </row>
          <row value="alert-ci-flake" index="2" size="3" severity="warning">
            CI Flake
            <dismiss value="alert-ci-flake" aria-label="Dismiss CI Flake">X</dismiss>
          </row>
        </list>
      </cascade>
    </shell>
  </root>
`

const DIRECTION_MARKUP = `
  <root aria-label="Alert Cascade Island">
    <cascade aria-label="Alert Stack">
      <list aria-label="Active Alerts">
        <row value="alert-deploy-ready" index="0" size="2" severity="success">
          Deploy Ready
          <dismiss value="alert-deploy-ready" aria-label="Dismiss Deploy Ready">X</dismiss>
        </row>
        <row value="alert-ci-flake" index="1" size="2" severity="warning">
          CI Flake
          <dismiss value="alert-ci-flake" aria-label="Dismiss CI Flake">X</dismiss>
        </row>
      </list>
    </cascade>
  </root>
`

function swipeHorizontal(
  target: Element,
  fromX: number,
  toX: number,
  pointerId = 1
) {
  fireEvent(
    target,
    new PointerEvent("pointerdown", {
      clientX: fromX,
      clientY: 120,
      button: 0,
      pointerId,
      pointerType: "mouse",
      bubbles: true,
    })
  )
  fireEvent(
    target,
    new PointerEvent("pointermove", {
      clientX: Math.round((fromX + toX) / 2),
      clientY: 120,
      button: 0,
      pointerId,
      pointerType: "mouse",
      bubbles: true,
    })
  )
  fireEvent(
    target,
    new PointerEvent("pointermove", {
      clientX: toX,
      clientY: 120,
      button: 0,
      pointerId,
      pointerType: "mouse",
      bubbles: true,
    })
  )
  fireEvent(
    target,
    new PointerEvent("pointerup", {
      clientX: toX,
      clientY: 120,
      button: 0,
      pointerId,
      pointerType: "mouse",
      bubbles: true,
    })
  )
}

afterEach(() => {
  vi.useRealTimers()
})

describe("stackIsland primitive", () => {
  test("renders cleanly on server and supports LTR/RTL", async () => {
    checkServer(stackIsland, { defaultExpanded: true }, PRIMITIVE_MARKUP)
    await checkDirection(
      stackIsland,
      { defaultExpanded: true },
      DIRECTION_MARKUP
    )
  })

  test("expands, moves vertical roving focus, deletes with keyboard, recovers focus, and undoes", async () => {
    const view = mount(
      stackIsland,
      { defaultAlerts: INITIAL_ALERTS },
      PRIMITIVE_MARKUP
    )
    try {
      const trigger = view.part("trigger")!
      expect(view.state.expanded).toBe(false)
      expect(view.part("cascade")?.isConnected).toBe(false)

      await view.click(trigger)
      expect(view.state.expanded).toBe(true)
      expect(view.part("cascade")?.isConnected).toBe(true)

      const rows = Array.from(
        view.root.querySelectorAll<HTMLElement>('[data-slot="stack-island-row"]')
      )
      expect(rows).toHaveLength(3)
      expect(
        rows.filter((el) => el.getAttribute("tabindex") === "0")
      ).toHaveLength(1)

      rows[0].focus()
      await view.keys("ArrowDown")
      expect(document.activeElement).toBe(rows[1])
      await view.keys("End")
      expect(document.activeElement).toBe(rows[2])
      await view.keys("Home")
      expect(document.activeElement).toBe(rows[0])

      await view.keys("Delete")
      expect(view.state.alerts.map((a) => a.id)).toEqual([
        "alert-pr-approved",
        "alert-ci-flake",
      ])
      expect(view.state.canUndo).toBe(true)

      await view.keys("Escape")
      expect(view.state.expanded).toBe(false)
      expect(document.activeElement).toBe(trigger)

      expect(view.api.undoDismiss()).toBe(true)
      expect(view.state.alerts).toHaveLength(3)
      expect(view.state.canUndo).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("promotes critical 502 alert to slot #1, pins critical above later regular alerts, and preserves critical on clearNonCritical", () => {
    const view = mount(
      stackIsland,
      { defaultAlerts: INITIAL_ALERTS },
      PRIMITIVE_MARKUP
    )
    try {
      const critical = view.api.pushAlert("502 Edge Spike")
      expect(critical?.severity).toBe("critical")
      expect(view.state.alerts[0].title).toBe("502 Edge Spike")
      expect(view.root.hasAttribute("data-has-critical")).toBe(true)
      expect(view.root.hasAttribute("data-incoming")).toBe(true)

      view.api.pushAlert("Cache Warmup Done")
      expect(view.state.alerts[0].title).toBe("502 Edge Spike")
      expect(view.state.alerts[1].title).toBe("Cache Warmup Done")

      const secondCritical = view.api.pushAlert("502 Origin Reset")
      expect(secondCritical?.severity).toBe("critical")
      expect(view.state.alerts[0].title).toBe("502 Origin Reset")
      expect(view.state.alerts[1].title).toBe("502 Edge Spike")

      expect(view.api.clearNonCritical()).toBe(true)
      expect(view.state.alerts).toHaveLength(2)
      expect(
        view.state.alerts.every((alert) => alert.severity === "critical")
      ).toBe(true)

      expect(view.api.undoDismiss()).toBe(true)
      expect(view.state.alerts).toHaveLength(6)
    } finally {
      view.unmount()
    }
  })
})

describe("Dynamic Island · Alert Cascade Demo", () => {
  test("exports required metadata and renders compact multi-dot pill", () => {
    expect(meta.id).toBe("34-di-stack")
    expect(meta.number).toBe("I12")
    expect(meta.title).toBe("Dynamic Island · Alert Cascade")

    render(<Demo />)

    const region = screen.getByRole("region", { name: "Alert Cascade Island" })
    expect(region.getAttribute("data-collapsed")).toBe("")
    expect(region.getAttribute("data-visible-count")).toBe("3")

    const trigger = screen.getByRole("button", { name: "Toggle Alert Cascade" })
    expect(trigger.getAttribute("aria-expanded")).toBe("false")
    expect(trigger.textContent).toContain("Deploy Ready")
    expect(trigger.textContent).toContain("3")

    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "Fire 3-Alert Burst" })
    ).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "Inject Critical 502" })
    ).toBeTruthy()
    expect(screen.getByRole("button", { name: "Reset Stack" })).toBeTruthy()
  })

  test("fires 3-alert burst, auto-promotes critical 502 to top, and expands spring cascade", async () => {
    vi.useFakeTimers()
    render(<Demo />)

    const region = screen.getByRole("region", { name: "Alert Cascade Island" })
    const burstBtn = screen.getByRole("button", { name: "Fire 3-Alert Burst" })
    const criticalBtn = screen.getByRole("button", {
      name: "Inject Critical 502",
    })
    const trigger = screen.getByRole("button", { name: "Toggle Alert Cascade" })

    fireEvent.click(burstBtn)
    expect(region.hasAttribute("data-incoming")).toBe(true)

    act(() => {
      vi.advanceTimersByTime(400)
    })
    expect(trigger.textContent).toContain("6")

    fireEvent.click(criticalBtn)
    expect(region.hasAttribute("data-has-critical")).toBe(true)
    expect(trigger.textContent).toContain("502 Edge Spike")

    fireEvent.click(trigger)
    expect(trigger.getAttribute("aria-expanded")).toBe("true")
    expect(region.getAttribute("data-expanded")).toBe("")

    const rows = screen.getAllByRole("listitem")
    expect(rows).toHaveLength(4)
    expect(rows[0].getAttribute("data-severity")).toBe("critical")
    expect(rows[0].textContent).toContain("502 Edge Spike")
  })

  test("pointer swipe-right (>70px) dismisses a single row, short drag snaps back, and Undo restores", async () => {
    const user = userEvent.setup()
    render(<Demo />)

    await user.click(
      screen.getByRole("button", { name: "Toggle Alert Cascade" })
    )
    const initialRows = screen.getAllByRole("listitem")
    expect(initialRows).toHaveLength(3)

    const secondRow = initialRows[1]
    expect(secondRow.textContent).toContain("PR #412 Approved")

    swipeHorizontal(secondRow, 60, 100)
    expect(screen.getAllByRole("listitem")).toHaveLength(3)
    expect(secondRow.style.getPropertyValue("--row-x")).toBe("")

    fireEvent(
      secondRow,
      new PointerEvent("pointerdown", {
        clientX: 60,
        clientY: 120,
        button: 0,
        pointerId: 2,
        pointerType: "mouse",
        bubbles: true,
      })
    )
    fireEvent(
      secondRow,
      new PointerEvent("pointermove", {
        clientX: 165,
        clientY: 120,
        button: 0,
        pointerId: 2,
        pointerType: "mouse",
        bubbles: true,
      })
    )
    expect(secondRow.style.getPropertyValue("--row-x")).toBe("105.0px")
    expect(secondRow.hasAttribute("data-swiping")).toBe(true)
    expect(secondRow.hasAttribute("data-swipe-ready")).toBe(true)

    fireEvent(
      secondRow,
      new PointerEvent("pointerup", {
        clientX: 165,
        clientY: 120,
        button: 0,
        pointerId: 2,
        pointerType: "mouse",
        bubbles: true,
      })
    )

    const remainingRows = screen.getAllByRole("listitem")
    expect(remainingRows).toHaveLength(2)
    expect(
      remainingRows.some((el) => el.textContent?.includes("PR #412 Approved"))
    ).toBe(false)

    const undoBtn = screen.getByRole("button", { name: "Undo Dismiss" })
    expect(undoBtn.getAttribute("aria-disabled")).toBeNull()
    await user.click(undoBtn)

    const restoredRows = screen.getAllByRole("listitem")
    expect(restoredRows).toHaveLength(3)
    expect(
      restoredRows.some((el) => el.textContent?.includes("PR #412 Approved"))
    ).toBe(true)
    expect(undoBtn.getAttribute("aria-disabled")).toBe("true")
  })

  test("focus recovers to next row on Delete and to trigger when stack empties", async () => {
    const user = userEvent.setup()
    render(<Demo />)

    const trigger = screen.getByRole("button", { name: "Toggle Alert Cascade" })
    await user.click(trigger)

    const rows = screen.getAllByRole("listitem")
    rows[0].focus()
    expect(document.activeElement).toBe(rows[0])

    await user.keyboard("{Delete}")
    const afterFirst = screen.getAllByRole("listitem")
    expect(afterFirst).toHaveLength(2)
    expect(document.activeElement).toBe(afterFirst[0])

    await user.keyboard("{Backspace}")
    const afterSecond = screen.getAllByRole("listitem")
    expect(afterSecond).toHaveLength(1)
    expect(document.activeElement).toBe(afterSecond[0])

    await user.keyboard("{Delete}")
    expect(screen.queryAllByRole("listitem")).toHaveLength(0)
    expect(document.activeElement).toBe(trigger)
  })

  test("Escape cancels active swipe without dismissing, and Clear All / Reset Stack / row dismiss button work", async () => {
    const user = userEvent.setup()
    render(<Demo />)

    await user.click(
      screen.getByRole("button", { name: "Toggle Alert Cascade" })
    )
    const rows = screen.getAllByRole("listitem")
    const firstRow = rows[0]

    fireEvent(
      firstRow,
      new PointerEvent("pointerdown", {
        clientX: 40,
        clientY: 120,
        button: 0,
        pointerId: 5,
        pointerType: "mouse",
        bubbles: true,
      })
    )
    fireEvent(
      firstRow,
      new PointerEvent("pointermove", {
        clientX: 150,
        clientY: 120,
        button: 0,
        pointerId: 5,
        pointerType: "mouse",
        bubbles: true,
      })
    )
    expect(firstRow.hasAttribute("data-swipe-ready")).toBe(true)

    fireEvent.keyDown(document, { key: "Escape", bubbles: true })
    expect(firstRow.hasAttribute("data-swiping")).toBe(false)
    expect(firstRow.style.getPropertyValue("--row-x")).toBe("")
    expect(screen.getAllByRole("listitem")).toHaveLength(3)

    await user.click(
      screen.getByRole("button", { name: "Dismiss Deploy Ready" })
    )
    expect(screen.getAllByRole("listitem")).toHaveLength(2)

    await user.click(screen.getByRole("button", { name: "Clear All" }))
    expect(screen.queryAllByRole("listitem")).toHaveLength(0)
    expect(screen.getByText("All Clear")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Undo Dismiss" }))
    expect(screen.getAllByRole("listitem")).toHaveLength(2)

    await user.click(screen.getByRole("button", { name: "Reset Stack" }))
    const trigger = screen.getByRole("button", { name: "Toggle Alert Cascade" })
    expect(trigger.getAttribute("aria-expanded")).toBe("false")
    expect(trigger.textContent).toContain("3")
  })

  test("Play Demo runs full choreography and Stop cleanly halts with zero leaked timers", () => {
    vi.useFakeTimers()
    const { unmount } = render(<Demo />)

    const region = screen.getByRole("region", { name: "Alert Cascade Island" })
    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))

    expect(region.hasAttribute("data-playing")).toBe(true)
    expect(region.getAttribute("data-demo-phase")).toBe("quiet")
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1400)
    })
    expect(region.getAttribute("data-demo-phase")).toBe("burst")
    expect(region.getAttribute("data-visible-count")).toBe("3")

    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(region.getAttribute("data-demo-phase")).toBe("critical")
    expect(region.hasAttribute("data-has-critical")).toBe(true)

    act(() => {
      vi.advanceTimersByTime(1300)
    })
    expect(region.getAttribute("data-demo-phase")).toBe("expand")
    expect(region.hasAttribute("data-expanded")).toBe(true)
    expect(screen.getAllByRole("listitem")).toHaveLength(4)

    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(region.getAttribute("data-demo-phase")).toBe("dismiss")
    expect(screen.getAllByRole("listitem")).toHaveLength(3)

    act(() => {
      vi.advanceTimersByTime(2500)
    })
    expect(region.hasAttribute("data-playing")).toBe(false)
    expect(region.hasAttribute("data-expanded")).toBe(false)
    expect(region.getAttribute("data-demo-phase")).toBe("complete")
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(region.hasAttribute("data-playing")).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    expect(region.hasAttribute("data-playing")).toBe(false)
    expect(region.getAttribute("data-demo-phase")).toBe("idle")

    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(region.hasAttribute("data-playing")).toBe(false)
    expect(region.hasAttribute("data-expanded")).toBe(false)
    expect(region.getAttribute("data-demo-phase")).toBe("idle")

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    unmount()
    act(() => {
      vi.advanceTimersByTime(10000)
    })
  })

  test("agent bridge sees every control by name and executes stack-island actions via agent.act()", async () => {
    render(<Demo agent={sharedAgent} />)

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const expected of [
      "Alert Cascade Island",
      "Play Demo",
      "Fire 3-Alert Burst",
      "Inject Critical 502",
      "Reset Stack",
    ]) {
      expect(labels, `${expected} missing from snapshot`).toContain(expected)
    }

    const islandEntry = components.find(
      (entry) => entry.label === "Alert Cascade Island"
    )
    expect(islandEntry?.actions).toEqual(
      expect.arrayContaining([
        "pushAlert",
        "dismissAlert",
        "clearNonCritical",
        "undoDismiss",
        "setExpanded",
        "playDemo",
        "stopDemo",
      ])
    )

    const result = await sharedAgent.act({
      steps: [
        {
          ref: "Alert Cascade Island",
          action: "pushAlert",
          args: ["502 Edge Spike"],
        },
        {
          ref: "Alert Cascade Island",
          action: "setExpanded",
          args: [true],
        },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)

    const rowsAfterPush = screen.getAllByRole("listitem")
    expect(rowsAfterPush).toHaveLength(4)
    expect(rowsAfterPush[0].textContent).toContain("502 Edge Spike")

    const triage = await sharedAgent.act({
      steps: [
        {
          ref: "Alert Cascade Island",
          action: "dismissAlert",
          args: ["Deploy Ready"],
        },
        {
          ref: "Alert Cascade Island",
          action: "undoDismiss",
        },
        {
          ref: "Alert Cascade Island",
          action: "clearNonCritical",
        },
      ],
    })
    expect(triage.ok, triage.error?.message).toBe(true)
    const rowsAfterClear = screen.getAllByRole("listitem")
    expect(rowsAfterClear).toHaveLength(1)
    expect(rowsAfterClear[0].textContent).toContain("502 Edge Spike")

    const playback = await sharedAgent.act({
      steps: [
        { ref: "Alert Cascade Island", action: "playDemo" },
        { ref: "Alert Cascade Island", action: "stopDemo" },
      ],
    })
    expect(playback.ok, playback.error?.message).toBe(true)
    const region = screen.getByRole("region", { name: "Alert Cascade Island" })
    expect(region.hasAttribute("data-playing")).toBe(false)
  })
})
