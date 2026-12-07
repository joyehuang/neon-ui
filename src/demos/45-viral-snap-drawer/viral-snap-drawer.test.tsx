import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import {
  applyRubberBand,
  computeScaleBack,
  DEMO_DURATION_MS,
  projectSnapDetent,
  sampleDemoReel,
} from "./data"
import { Demo, meta } from "./index"
import { snapDrawer } from "./snap-drawer"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

let approveConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

afterEach(() => {
  approveConfirm = false
  cleanup()
  vi.useRealTimers()
})

describe("45-viral-snap-drawer · physics math", () => {
  test("computes 3D scale-back (1.00 → 0.92) and corner radius (16px → 24px)", () => {
    const closed = computeScaleBack(0)
    expect(closed.bgScale).toBe(1)
    expect(closed.bgRadiusPx).toBe(16)
    expect(closed.progress).toBe(0)

    const full = computeScaleBack(88)
    expect(full.bgScale).toBe(0.92)
    expect(full.bgRadiusPx).toBe(24)
    expect(full.progress).toBe(1)

    const rubber = applyRubberBand(120)
    expect(rubber.heightPct).toBeGreaterThan(88)
    expect(rubber.heightPct).toBeLessThan(96.5)
    expect(rubber.overDragPct).toBeGreaterThan(0)
    expect(computeScaleBack(rubber.heightPct).bgScale).toBeLessThan(0.92)
  })

  test("projects velocity-assisted detent snapping and demo reel phases", () => {
    expect(projectSnapDetent(30, 520, 580)).toBe("half")
    expect(projectSnapDetent(26, 40, 580)).toBe("peek")
    expect(projectSnapDetent(64, 980, 580)).toBe("full")
    expect(projectSnapDetent(72, -1100, 580)).toBe("peek")

    expect(sampleDemoReel(0.05).detent).toBe("closed")
    expect(sampleDemoReel(0.22).detent).toBe("peek")
    expect(sampleDemoReel(0.4).detent).toBe("half")
    expect(sampleDemoReel(0.55).overDragging).toBe(true)
    expect(sampleDemoReel(0.7).detent).toBe("full")
    expect(sampleDemoReel(0.98).detent).toBe("peek")
  })
})

describe("45-viral-snap-drawer · primitive", () => {
  const markup = `
    <root aria-label="Flight Boarding Sheet">
      <viewport></viewport>
      <backdrop></backdrop>
      <sheet>
        <handle aria-label="Sheet Height Handle"></handle>
        <content></content>
      </sheet>
    </root>
  `

  test("keyboard arrows, Home, End, Enter, and Escape move detents and emit reasons", async () => {
    const view = mount(snapDrawer, { defaultValue: "peek" }, markup)
    try {
      const handle = view.part("handle")!
      expect(handle.getAttribute("role")).toBe("slider")
      expect(handle.getAttribute("aria-valuenow")).toBe("22")

      await view.keys("Tab", "ArrowUp")
      expect(view.state.value).toBe("half")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        value: "half",
        reason: "detent-key",
        source: "keyboard",
      })

      await view.keys("End")
      expect(view.state.value).toBe("full")

      await view.keys("Escape")
      expect(view.state.value).toBe("peek")

      await view.keys("Home")
      expect(view.state.value).toBe("closed")

      await view.keys("Enter")
      expect(view.state.value).toBe("peek")
    } finally {
      view.unmount()
    }
  })

  test("supports cancellation via details.cancel()", () => {
    const view = mount(
      snapDrawer,
      {
        defaultValue: "peek",
        onValueChange: (_next, details) => {
          details.cancel()
        },
      },
      markup
    )
    try {
      const accepted = view.api.setDetent("full")
      expect(accepted).toBe(false)
      expect(view.state.value).toBe("peek")
    } finally {
      view.unmount()
    }
  })

  test("renders cleanly on the server and works in LTR and RTL", async () => {
    checkServer(snapDrawer, { defaultValue: "peek" }, markup)
    await checkDirection(snapDrawer, { defaultValue: "peek" }, markup)
  })
})

describe("45-viral-snap-drawer · Demo UI, drag physics, Play Demo & Agent", () => {
  test("exports expected V08 gallery metadata", () => {
    expect(meta.id).toBe("45-viral-snap-drawer")
    expect(meta.number).toBe("V08")
    expect(meta.title).toBe("Physics Snap Sheet · 3D Scale-Back")
    expect(meta.uiSdkBehaviors).toContain("definePrimitive (reveals: true)")
    expect(meta.uiSdkBehaviors).toContain("bindDrag")
  })

  test("detent buttons snap heights, update CSS custom properties, and reveal progressive tiers", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>('[data-slot="snap-drawer"]')!

    expect(root.getAttribute("data-detent")).toBe("peek")
    expect(root.style.getPropertyValue("--sheet-height")).toBe("22%")
    expect(screen.queryByRole("switch", { name: "Cabin Quiet Mode" })).toBeNull()
    expect(screen.queryByRole("radiogroup", { name: "Seat Assignment" })).toBeNull()

    await user.click(screen.getByRole("button", { name: "Half" }))
    expect(root.getAttribute("data-detent")).toBe("half")
    expect(root.style.getPropertyValue("--sheet-height")).toBe("56%")
    expect(
      Number(root.style.getPropertyValue("--bg-scale"))
    ).toBeCloseTo(0.9491, 3)

    const prioritySwitch = screen.getByRole("switch", {
      name: "Priority Boarding",
    })
    const quietSwitch = screen.getByRole("switch", { name: "Cabin Quiet Mode" })
    expect(prioritySwitch.getAttribute("aria-checked")).toBe("true")
    expect(quietSwitch.getAttribute("aria-checked")).toBe("false")
    expect(screen.queryByRole("radiogroup", { name: "Seat Assignment" })).toBeNull()

    prioritySwitch.focus()
    await user.keyboard(" ")
    expect(prioritySwitch.getAttribute("aria-checked")).toBe("false")

    quietSwitch.focus()
    await user.keyboard(" ")
    expect(quietSwitch.getAttribute("aria-checked")).toBe("true")

    await user.click(screen.getByRole("button", { name: "Full" }))
    expect(root.getAttribute("data-detent")).toBe("full")
    expect(root.style.getPropertyValue("--sheet-height")).toBe("88%")
    expect(root.style.getPropertyValue("--bg-scale")).toBe("0.92")
    expect(root.style.getPropertyValue("--bg-radius")).toBe("24px")

    const windowRadio = screen.getByRole("radio", { name: "Window" })
    await user.click(windowRadio)
    expect(windowRadio.getAttribute("aria-checked")).toBe("true")

    await user.click(screen.getByRole("button", { name: "Closed" }))
    expect(root.getAttribute("data-detent")).toBe("closed")
    expect(root.style.getPropertyValue("--sheet-height")).toBe("0%")
    expect(root.style.getPropertyValue("--bg-scale")).toBe("1")
    expect(root.style.getPropertyValue("--bg-radius")).toBe("16px")

    await user.click(screen.getByRole("button", { name: "Open Pass" }))
    expect(root.getAttribute("data-detent")).toBe("peek")
  })

  test("bindDrag tracks pointer movement, rubber-band over-drag, velocity snap, and Escape cancel", () => {
    vi.useFakeTimers()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>('[data-slot="snap-drawer"]')!
    const handle = container.querySelector<HTMLElement>(
      '[data-slot="snap-drawer-handle"]'
    )!

    act(() => {
      handle.dispatchEvent(
        new PointerEvent("pointerdown", {
          pointerId: 1,
          button: 0,
          buttons: 1,
          clientY: 460,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 1,
          buttons: 1,
          clientY: 16,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      vi.advanceTimersByTime(32)
    })

    expect(root.hasAttribute("data-dragging")).toBe(true)
    expect(root.hasAttribute("data-over-dragging")).toBe(true)
    expect(parseFloat(root.style.getPropertyValue("--sheet-height"))).toBeGreaterThan(
      88
    )
    expect(Number(root.style.getPropertyValue("--bg-scale"))).toBeLessThan(0.92)

    act(() => {
      document.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 1,
          buttons: 0,
          clientY: 16,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      handle.dispatchEvent(new MouseEvent("click", { bubbles: true }))
      vi.advanceTimersByTime(600)
    })
    expect(root.hasAttribute("data-dragging")).toBe(false)
    expect(root.getAttribute("data-detent")).toBe("full")
    expect(root.style.getPropertyValue("--bg-scale")).toBe("0.92")

    act(() => {
      handle.dispatchEvent(
        new PointerEvent("pointerdown", {
          pointerId: 2,
          button: 0,
          buttons: 1,
          clientY: 100,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 2,
          buttons: 1,
          clientY: 380,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      vi.advanceTimersByTime(32)
    })
    expect(root.hasAttribute("data-dragging")).toBe(true)

    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
      document.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 2,
          buttons: 0,
          clientY: 380,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      vi.advanceTimersByTime(600)
    })
    expect(root.hasAttribute("data-dragging")).toBe(false)
    expect(root.getAttribute("data-detent")).toBe("full")
  })

  test("Play Demo runs 8.5s physics choreography, toggles Cabin Quiet Mode, and stops cleanly", () => {
    vi.useFakeTimers()
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    const { container, unmount } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>('[data-slot="snap-drawer"]')!

    const playBtn = screen.getByRole("button", { name: "Play Demo" })
    fireEvent.click(playBtn)

    expect(root.hasAttribute("data-demo-playing")).toBe(true)
    expect(root.getAttribute("data-detent")).toBe("closed")
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(Math.round(DEMO_DURATION_MS * 0.52))
    })
    expect(root.getAttribute("data-detent")).toBe("full")
    expect(Number(root.style.getPropertyValue("--bg-scale"))).toBeLessThanOrEqual(
      0.93
    )

    act(() => {
      vi.advanceTimersByTime(Math.round(DEMO_DURATION_MS * 0.2))
    })
    expect(
      screen
        .getByRole("switch", { name: "Cabin Quiet Mode" })
        .getAttribute("aria-checked")
    ).toBe("true")

    act(() => {
      vi.advanceTimersByTime(Math.round(DEMO_DURATION_MS * 0.35))
    })
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
    expect(root.getAttribute("data-detent")).toBe("peek")
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(root.hasAttribute("data-demo-playing")).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    expect(root.hasAttribute("data-demo-playing")).toBe(false)

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    unmount()
    act(() => {
      vi.advanceTimersByTime(DEMO_DURATION_MS + 500)
    })
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    consoleErrorSpy.mockRestore()
  })

  test("Play Demo right after agent.act() never stalls at Closed or logs Agent snapped sheet", async () => {
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>('[data-slot="snap-drawer"]')!

    const res = await sharedAgent.act({
      steps: [
        { ref: "Cabin Quiet Mode", action: "setChecked", args: [true] },
      ],
    })
    expect(res.ok, res.error?.message).toBe(true)

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))

    expect(root.hasAttribute("data-demo-playing")).toBe(true)
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()
    const statusText = screen.getByRole("status", {
      name: "Agent penetration status",
    }).textContent
    expect(statusText).not.toContain("Agent snapped sheet")
    expect(statusText).toContain("Demo reel")

    act(() => {
      vi.advanceTimersByTime(Math.round(DEMO_DURATION_MS * 0.35))
    })
    expect(root.hasAttribute("data-demo-playing")).toBe(true)
    expect(root.getAttribute("data-detent")).toBe("half")
    expect(Number(root.style.getPropertyValue("--bg-scale"))).toBeLessThan(0.97)

    act(() => {
      vi.advanceTimersByTime(Math.round(DEMO_DURATION_MS * 0.25))
    })
    expect(root.getAttribute("data-detent")).toBe("full")
    expect(root.hasAttribute("data-demo-playing")).toBe(true)

    act(() => {
      vi.advanceTimersByTime(Math.round(DEMO_DURATION_MS * 0.5))
    })
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
    expect(root.getAttribute("data-detent")).toBe("peek")
  })

  test("agent.snapshot() names every control and agent.act() penetrates Closed/Peek drawer via reveals: true", async () => {
    approveConfirm = false
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>('[data-slot="snap-drawer"]')!

    const peekComponents = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const entry of peekComponents) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }
    const peekLabels = peekComponents.map((entry) => entry.label)
    for (const label of [
      "Flight Boarding Sheet",
      "Play Demo",
      "Run Agent Penetration",
      "Closed",
      "Peek",
      "Half",
      "Full",
    ]) {
      expect(peekLabels, `${label} missing from snapshot`).toContain(label)
    }

    const sheetEntry = peekComponents.find(
      (entry) => entry.label === "Flight Boarding Sheet"
    )
    expect(sheetEntry?.actions).toContain("setDetent")
    expect(sheetEntry?.actions).toContain("setOpen")
    expect(sheetEntry?.items?.map((item) => item.label)).toEqual([
      "Closed",
      "Peek",
      "Half",
      "Full",
    ])

    const closeRes = await sharedAgent.act({
      steps: [
        { ref: "Flight Boarding Sheet", action: "setDetent", args: ["Closed"] },
      ],
    })
    expect(closeRes.ok, closeRes.error?.message).toBe(true)
    expect(root.getAttribute("data-detent")).toBe("closed")
    expect(screen.queryByRole("switch", { name: "Cabin Quiet Mode" })).toBeNull()
    expect(screen.queryByRole("radiogroup", { name: "Seat Assignment" })).toBeNull()

    const penetrateRes = await sharedAgent.act({
      steps: [
        { ref: "Cabin Quiet Mode", action: "setChecked", args: [true] },
        { ref: "Seat Assignment", action: "setValue", args: ["Window"] },
      ],
    })
    expect(penetrateRes.ok, penetrateRes.error?.message).toBe(true)
    expect(root.getAttribute("data-detent")).toBe("full")
    expect(
      screen
        .getByRole("switch", { name: "Cabin Quiet Mode" })
        .getAttribute("aria-checked")
    ).toBe("true")
    expect(
      screen
        .getByRole("radio", { name: "Window" })
        .getAttribute("aria-checked")
    ).toBe("true")

    const fullComponents = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const entry of fullComponents) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label in Full detent`
      ).toBeTruthy()
    }
    const fullLabels = fullComponents.map((entry) => entry.label)
    for (const label of [
      "Priority Boarding",
      "Cabin Quiet Mode",
      "Seat Assignment",
      "Upgrade to First",
    ]) {
      expect(fullLabels, `${label} missing in Full detent`).toContain(label)
    }

    const refused = await sharedAgent.act({
      steps: [{ ref: "Upgrade to First", action: "press" }],
    })
    expect(refused.ok).toBe(false)
    expect(refused.error?.message).toMatch(/said no|Needs a person/i)

    approveConfirm = true
    const approved = await sharedAgent.act({
      steps: [{ ref: "Upgrade to First", action: "press" }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(screen.getByText(/First Class Confirmed · Suite 1A/)).toBeTruthy()

    await sharedAgent.act({
      steps: [
        { ref: "Flight Boarding Sheet", action: "setDetent", args: ["Peek"] },
      ],
    })
    expect(root.getAttribute("data-detent")).toBe("peek")
    const fromPeek = await sharedAgent.act({
      steps: [
        { ref: "Cabin Quiet Mode", action: "setChecked", args: [false] },
      ],
    })
    expect(fromPeek.ok, fromPeek.error?.message).toBe(true)
    expect(root.getAttribute("data-detent")).toBe("full")
    expect(
      screen
        .getByRole("switch", { name: "Cabin Quiet Mode" })
        .getAttribute("aria-checked")
    ).toBe("false")

    await sharedAgent.act({
      steps: [
        { ref: "Flight Boarding Sheet", action: "setDetent", args: ["Half"] },
      ],
    })
    expect(root.getAttribute("data-detent")).toBe("half")
    const fromHalf = await sharedAgent.act({
      steps: [
        { ref: "Seat Assignment", action: "setValue", args: ["Middle"] },
      ],
    })
    expect(fromHalf.ok, fromHalf.error?.message).toBe(true)
    expect(root.getAttribute("data-detent")).toBe("full")
    expect(
      screen
        .getByRole("radio", { name: "Middle" })
        .getAttribute("aria-checked")
    ).toBe("true")
  })

  test("on-stage Run Agent Penetration button penetrates from Peek to set Quiet Mode and Window seat", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>('[data-slot="snap-drawer"]')!

    expect(root.getAttribute("data-detent")).toBe("peek")
    await user.click(
      screen.getByRole("button", { name: "Run Agent Penetration" })
    )

    await waitFor(() => {
      expect(root.getAttribute("data-detent")).toBe("full")
      expect(
        screen
          .getByRole("switch", { name: "Cabin Quiet Mode" })
          .getAttribute("aria-checked")
      ).toBe("true")
      expect(
        screen
          .getByRole("radio", { name: "Window" })
          .getAttribute("aria-checked")
      ).toBe("true")
      expect(
        screen.getByRole("status", { name: "Agent penetration status" })
          .textContent
      ).toContain("reveals: true")
    })
  })
})
