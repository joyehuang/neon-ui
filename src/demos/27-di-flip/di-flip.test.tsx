import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { computeTelemetry } from "./data"
import { flipIsland } from "./flip-island"
import { Demo, meta } from "./index"

let approveConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const PRIMITIVE_MARKUP = `
  <root aria-label="3D Origami Flip Island">
    <pill aria-label="Toggle 3D Flip Island">v2.14.0 · fra1</pill>
    <panel aria-label="3D Flip Island Card">
      <card>
        <front>Front Telemetry</front>
        <back>Back Controls</back>
      </card>
    </panel>
  </root>
`

function dragHorizontally(
  target: Element,
  fromX: number,
  toX: number,
  pointerId = 1,
  y = 180
) {
  fireEvent(
    target,
    new PointerEvent("pointerdown", {
      clientX: fromX,
      clientY: y,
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
      clientY: y,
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
      clientY: y,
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
      clientY: y,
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

describe("computeTelemetry", () => {
  test("reflects traffic split, canary lock, and rollback fallback", () => {
    const base = computeTelemetry({
      split: "10%",
      canaryLock: false,
      rolledBack: false,
    })
    expect(base.version).toBe("v2.14.0")
    expect(base.latencyText).toBe("28ms")
    expect(base.errorRateText).toBe("0.01%")

    const locked = computeTelemetry({
      split: "50%",
      canaryLock: true,
      rolledBack: false,
    })
    expect(locked.statusLabel).toBe("CANARY LOCKED")
    expect(locked.errorRateText).toBe("0.00%")
    expect(locked.splitBadge).toBe("50% · Locked")

    const fallback = computeTelemetry({
      split: "50%",
      canaryLock: true,
      rolledBack: true,
    })
    expect(fallback.version).toBe("v2.13.9")
    expect(fallback.statusLabel).toBe("ROLLED BACK")
  })
})

describe("flipIsland primitive", () => {
  test("expands, flips faces, collapses on Escape returning focus to pill, and honors cancel()", async () => {
    const onFaceChange = vi.fn(
      (next: string, details: { cancel: () => void }) => {
        if (next === "back" && onFaceChange.mock.calls.length === 1) {
          details.cancel()
        }
      }
    )
    const view = mount(flipIsland, { onFaceChange }, PRIMITIVE_MARKUP)
    try {
      const pill = view.part("pill")!
      expect(view.state.expanded).toBe(false)
      expect(view.part("panel")?.isConnected).toBe(false)

      pill.focus()
      await view.keys("Space")
      expect(view.state.expanded).toBe(true)
      expect(view.part("panel")?.isConnected).toBe(true)
      expect(pill.getAttribute("aria-expanded")).toBe("true")
      expect(view.part("front")?.hasAttribute("inert")).toBe(false)
      expect(view.part("back")?.hasAttribute("inert")).toBe(true)

      expect(view.api.setFace("back")).toBe(false)
      expect(view.state.face).toBe("front")

      expect(view.api.flip()).toBe(true)
      expect(view.state.face).toBe("back")
      expect(view.root.getAttribute("data-face")).toBe("back")
      expect(view.part("front")?.hasAttribute("inert")).toBe(true)
      expect(view.part("back")?.hasAttribute("inert")).toBe(false)

      expect(() => view.api.setFace("sideways")).toThrow(/Unknown flip face/)

      await view.keys("Escape")
      expect(view.state.expanded).toBe(false)
      expect(view.part("panel")?.isConnected).toBe(false)
      expect(document.activeElement).toBe(pill)
    } finally {
      view.unmount()
    }
  })

  test("horizontal pointer drag updates --flip-deg live, snaps back <=65px, flips >65px, and cancels on Escape", () => {
    const view = mount(
      flipIsland,
      { defaultExpanded: true, defaultFace: "front" },
      PRIMITIVE_MARKUP
    )
    try {
      const card = view.part("card")!

      card.dispatchEvent(
        new PointerEvent("pointerdown", {
          clientX: 300,
          clientY: 160,
          button: 0,
          pointerId: 3,
          bubbles: true,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: 345,
          clientY: 160,
          button: 0,
          pointerId: 3,
          bubbles: true,
        })
      )
      expect(card.hasAttribute("data-dragging")).toBe(true)
      expect(card.hasAttribute("data-drag-ready")).toBe(false)
      expect(card.style.getPropertyValue("--flip-deg")).not.toBe("")
      expect(parseFloat(card.style.getPropertyValue("--flip-deg"))).toBeGreaterThan(
        20
      )
      expect(parseFloat(card.style.getPropertyValue("--flip-deg"))).toBeLessThan(
        60
      )

      document.dispatchEvent(
        new PointerEvent("pointerup", {
          clientX: 345,
          clientY: 160,
          button: 0,
          pointerId: 3,
          bubbles: true,
        })
      )
      expect(view.state.face).toBe("front")
      expect(card.hasAttribute("data-dragging")).toBe(false)
      expect(card.style.getPropertyValue("--flip-deg")).toBe("")

      card.dispatchEvent(
        new PointerEvent("pointerdown", {
          clientX: 300,
          clientY: 160,
          button: 0,
          pointerId: 4,
          bubbles: true,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: 410,
          clientY: 160,
          button: 0,
          pointerId: 4,
          bubbles: true,
        })
      )
      expect(card.hasAttribute("data-drag-ready")).toBe(true)
      expect(parseFloat(card.style.getPropertyValue("--flip-deg"))).toBeGreaterThan(
        80
      )

      document.dispatchEvent(
        new PointerEvent("pointerup", {
          clientX: 410,
          clientY: 160,
          button: 0,
          pointerId: 4,
          bubbles: true,
        })
      )
      expect(view.state.face).toBe("back")
      expect(card.style.getPropertyValue("--flip-deg")).toBe("")
      expect(view.changes.at(-1)).toMatchObject({
        key: "face",
        value: "back",
        reason: "drag-flip",
      })

      card.dispatchEvent(
        new PointerEvent("pointerdown", {
          clientX: 400,
          clientY: 160,
          button: 0,
          pointerId: 5,
          bubbles: true,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: 290,
          clientY: 160,
          button: 0,
          pointerId: 5,
          bubbles: true,
        })
      )
      expect(card.hasAttribute("data-dragging")).toBe(true)
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
      expect(card.hasAttribute("data-dragging")).toBe(false)
      expect(card.style.getPropertyValue("--flip-deg")).toBe("")
      expect(view.state.face).toBe("back")
    } finally {
      view.unmount()
    }
  })

  test("playDemo and stopDemo run full sequence and cancel timers cleanly", () => {
    vi.useFakeTimers()
    const steps: string[] = []
    const view = mount(
      flipIsland,
      {
        demoStepMs: 200,
        onDemoStep: (step) => steps.push(step),
      },
      PRIMITIVE_MARKUP
    )
    try {
      expect(view.api.playDemo()).toBe(true)
      expect(view.state.demoPlaying).toBe(true)
      expect(steps).toEqual(["compact"])

      vi.advanceTimersByTime(150)
      expect(view.state.expanded).toBe(true)
      expect(view.state.face).toBe("front")

      vi.advanceTimersByTime(220)
      expect(view.state.face).toBe("back")

      expect(view.api.stopDemo()).toBe(true)
      expect(view.state.demoPlaying).toBe(false)
      const countAfterStop = steps.length
      vi.advanceTimersByTime(2000)
      expect(steps.length).toBe(countAfterStop)
    } finally {
      view.unmount()
    }
  })

  test("renders on server and supports LTR and RTL direction checks", async () => {
    const html = checkServer(flipIsland, {}, PRIMITIVE_MARKUP)
    expect(html).toContain('role="region"')
    expect(html).toContain('data-face="front"')
    expect(html).toContain('aria-expanded="false"')

    await checkDirection(flipIsland, {}, PRIMITIVE_MARKUP)
  })
})

describe("Demo I05: Dynamic Island · 3D Origami Flip", () => {
  test("exports required meta contract and names every visible control in agent.snapshot()", () => {
    expect(meta.id).toBe("27-di-flip")
    expect(meta.number).toBe("I05")
    expect(meta.title).toBe("Dynamic Island · 3D Origami Flip")
    expect(meta.inspiredBy).toBe("Apple Passbook Flip · Rauno 3D Micro-UI")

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
    expect(labels).toContain("3D Origami Flip Island")
    expect(labels).toContain("Play Demo")

    const islandEntry = visible.find(
      (entry) => entry.label === "3D Origami Flip Island"
    )
    expect(islandEntry?.actions).toContain("setExpanded")
    expect(islandEntry?.actions).toContain("setFace")
    expect(islandEntry?.actions).toContain("flip")
    expect(islandEntry?.actions).toContain("playDemo")
    expect(islandEntry?.actions).toContain("stopDemo")
  })

  test("expands, flips via button click, renders SwitchThumb on Back Controls, and updates Front Telemetry", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const root = container.querySelector('[data-slot="flip-island"]')!
    expect(root.hasAttribute("data-expanded")).toBe(false)
    expect(screen.queryByRole("switch", { name: "Canary Lock" })).toBeNull()

    const pill = screen.getByRole("button", { name: "Toggle 3D Flip Island" })
    await user.click(pill)
    expect(root.hasAttribute("data-expanded")).toBe(true)
    expect(root.getAttribute("data-face")).toBe("front")
    expect(screen.getAllByText(/v2\.14\.0 · fra1/).length).toBeGreaterThanOrEqual(
      1
    )
    expect(screen.getAllByText("28ms").length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText("0.01%")).toBeTruthy()

    const flipToControlsBtn = screen.getByRole("button", {
      name: /Flip to Controls/i,
    })
    await user.click(flipToControlsBtn)
    expect(root.getAttribute("data-face")).toBe("back")

    const canarySwitch = screen.getByRole("switch", { name: "Canary Lock" })
    const switchThumb = canarySwitch.querySelector('[data-slot="switch-thumb"]')
    expect(switchThumb).toBeTruthy()
    expect(canarySwitch.getAttribute("aria-checked")).toBe("false")

    canarySwitch.focus()
    await user.keyboard(" ")
    expect(canarySwitch.getAttribute("aria-checked")).toBe("true")
    expect(switchThumb?.hasAttribute("data-checked")).toBe(true)

    const split50 = screen.getByRole("radio", { name: "50%" })
    await user.click(split50)
    expect(split50.getAttribute("aria-checked")).toBe("true")

    const rollbackBtn = screen.getByRole("button", {
      name: "Instant Rollback",
    })
    expect(rollbackBtn.getAttribute("data-agent-confirm")).toBeTruthy()

    await user.click(
      screen.getByRole("button", { name: /Flip to Telemetry/i })
    )
    expect(root.getAttribute("data-face")).toBe("front")
    expect(screen.getByText("CANARY LOCKED")).toBeTruthy()
    expect(screen.getAllByText("50% · Locked").length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText("0.00%")).toBeTruthy()
  })

  test("real horizontal pointer drag (>65px) rotates 3D card live and flips both directions", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    await user.click(
      screen.getByRole("button", { name: "Toggle 3D Flip Island" })
    )

    const root = container.querySelector('[data-slot="flip-island"]')!
    const card = container.querySelector<HTMLElement>(
      '[data-slot="flip-island-card"]'
    )!
    expect(root.getAttribute("data-face")).toBe("front")

    fireEvent(
      card,
      new PointerEvent("pointerdown", {
        clientX: 200,
        clientY: 180,
        button: 0,
        pointerId: 11,
        pointerType: "mouse",
        bubbles: true,
      })
    )
    fireEvent(
      card,
      new PointerEvent("pointermove", {
        clientX: 305,
        clientY: 180,
        button: 0,
        pointerId: 11,
        pointerType: "mouse",
        bubbles: true,
      })
    )
    expect(card.hasAttribute("data-dragging")).toBe(true)
    expect(card.hasAttribute("data-drag-ready")).toBe(true)
    expect(card.style.getPropertyValue("--flip-deg")).toBe("90.0deg")

    fireEvent(
      card,
      new PointerEvent("pointerup", {
        clientX: 305,
        clientY: 180,
        button: 0,
        pointerId: 11,
        pointerType: "mouse",
        bubbles: true,
      })
    )
    expect(root.getAttribute("data-face")).toBe("back")
    expect(card.hasAttribute("data-dragging")).toBe(false)
    expect(card.style.getPropertyValue("--flip-deg")).toBe("")

    const canarySwitch = screen.getByRole("switch", { name: "Canary Lock" })
    dragHorizontally(canarySwitch, 260, 120, 13)
    expect(root.getAttribute("data-face")).toBe("back")

    dragHorizontally(card, 320, 210, 12)
    expect(root.getAttribute("data-face")).toBe("front")
    expect(card.style.getPropertyValue("--flip-deg")).toBe("")
  })

  test("Play Demo / Stop button runs full choreography and stops cleanly with zero leaked timers", () => {
    vi.useFakeTimers()
    const { container, unmount } = render(<Demo agent={sharedAgent} />)
    const stageWrapper = container.querySelector<HTMLElement>(".demo-di-flip")!
    const root = container.querySelector('[data-slot="flip-island"]')!
    expect(stageWrapper.style.getPropertyValue("--throughput-pct")).toBe("42%")

    const playBtn = screen.getByRole("button", { name: "Play Demo" })
    act(() => {
      fireEvent.click(playBtn)
    })

    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()
    expect(root.hasAttribute("data-demo-playing")).toBe(true)
    expect(root.hasAttribute("data-expanded")).toBe(false)

    act(() => {
      vi.advanceTimersByTime(750)
    })
    expect(root.hasAttribute("data-expanded")).toBe(true)
    expect(root.getAttribute("data-face")).toBe("front")

    act(() => {
      vi.advanceTimersByTime(1250)
    })
    expect(root.getAttribute("data-face")).toBe("back")

    act(() => {
      vi.advanceTimersByTime(1200)
    })
    expect(
      screen.getByRole("switch", { name: "Canary Lock" }).getAttribute(
        "aria-checked"
      )
    ).toBe("true")
    expect(
      screen.getByRole("radio", { name: "50%" }).getAttribute("aria-checked")
    ).toBe("true")
    expect(stageWrapper.style.getPropertyValue("--throughput-pct")).toBe("82%")

    act(() => {
      vi.advanceTimersByTime(1400)
    })
    expect(root.getAttribute("data-face")).toBe("front")
    expect(screen.getByText("CANARY LOCKED")).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(2200)
    })
    expect(root.hasAttribute("data-expanded")).toBe(false)
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    })
    act(() => {
      vi.advanceTimersByTime(750)
    })
    expect(root.hasAttribute("data-expanded")).toBe(true)
    expect(root.getAttribute("data-face")).toBe("front")
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    })
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
    expect(root.getAttribute("data-demo-step")).toBe("idle")
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(root.hasAttribute("data-expanded")).toBe(true)
    expect(root.getAttribute("data-face")).toBe("front")
    expect(root.hasAttribute("data-demo-playing")).toBe(false)

    const consoleErrorSpy = vi.spyOn(console, "error")
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    })
    unmount()
    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    consoleErrorSpy.mockRestore()
  })

  test("agent.act() penetrates collapsed island via reveals: true and gates Instant Rollback behind data-agent-confirm", async () => {
    approveConfirm = false
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="flip-island"]')!

    expect(root.hasAttribute("data-expanded")).toBe(false)
    expect(screen.queryByRole("switch", { name: "Canary Lock" })).toBeNull()

    const configureResult = await sharedAgent.act({
      steps: [
        { ref: "Canary Lock", action: "setChecked", args: [true] },
        { ref: "Traffic Split", action: "setValue", args: ["50%"] },
      ],
    })
    expect(configureResult.ok, configureResult.error?.message).toBe(true)
    expect(root.hasAttribute("data-expanded")).toBe(true)
    expect(root.getAttribute("data-face")).toBe("back")
    expect(
      screen.getByRole("switch", { name: "Canary Lock" }).getAttribute(
        "aria-checked"
      )
    ).toBe("true")
    expect(
      screen.getByRole("radio", { name: "50%" }).getAttribute("aria-checked")
    ).toBe("true")

    const refused = await sharedAgent.act({
      steps: [{ ref: "Instant Rollback", action: "press" }],
    })
    expect(refused.ok).toBe(false)
    expect(refused.error?.message).toMatch(/said no|Needs a person/i)
    expect(screen.getAllByText(/v2\.14\.0/).length).toBeGreaterThanOrEqual(1)

    approveConfirm = true
    const approved = await sharedAgent.act({
      steps: [{ ref: "Instant Rollback", action: "press" }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(screen.getAllByText(/v2\.13\.9/).length).toBeGreaterThanOrEqual(1)

    const flipBackToFront = await sharedAgent.act({
      steps: [{ ref: "3D Origami Flip Island", action: "flip" }],
    })
    expect(flipBackToFront.ok, flipBackToFront.error?.message).toBe(true)
    expect(root.getAttribute("data-face")).toBe("front")
    expect(screen.getByText("ROLLED BACK")).toBeTruthy()

    const actionsResult = await sharedAgent.act({
      steps: [
        { ref: "3D Origami Flip Island", action: "setFace", args: ["back"] },
        { ref: "3D Origami Flip Island", action: "setFace", args: ["front"] },
        { ref: "3D Origami Flip Island", action: "playDemo" },
        { ref: "3D Origami Flip Island", action: "stopDemo" },
        { ref: "3D Origami Flip Island", action: "setExpanded", args: [true] },
      ],
    })
    expect(actionsResult.ok, actionsResult.error?.message).toBe(true)
    expect(root.hasAttribute("data-expanded")).toBe(true)
    expect(root.getAttribute("data-face")).toBe("front")
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
  })

  test("renders cleanly without an external agent prop", () => {
    render(<Demo />)
    expect(
      screen.getByRole("region", { name: "3D Origami Flip Island" })
    ).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "Toggle 3D Flip Island" })
    ).toBeTruthy()
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
  })
})
