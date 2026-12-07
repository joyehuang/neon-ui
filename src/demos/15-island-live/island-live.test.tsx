import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { describe, expect, test, vi } from "vitest"
import { Demo, meta } from "./index"
import {
  createIslandLiveController,
  holdConfirm,
  islandLive,
} from "./island-live"

let approveConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const ISLAND_MARKUP = `
  <root aria-label="Dynamic Island">
    <primary>
      <panel value="idle">Idle</panel>
      <panel value="compact">Compact</panel>
      <panel value="split">Split</panel>
      <panel value="expanded">Expanded</panel>
      <panel value="danger">Danger</panel>
      <panel value="receipt">Receipt</panel>
    </primary>
    <secondary aria-label="Parallel CI Alert">2</secondary>
  </root>
`

const HOLD_MARKUP = `<root>Hold to Approve Force-Push</root>`

describe("islandLive primitive", () => {
  test("morphs across all 6 states and mounts secondary pill only in split", () => {
    const view = mount(islandLive, { defaultValue: "idle" }, ISLAND_MARKUP)
    try {
      expect(view.root.getAttribute("data-state")).toBe("idle")
      expect(view.part("panel", "idle")?.isConnected).toBe(true)
      expect(view.part("secondary")?.isConnected).toBe(false)

      const sequence = [
        "compact",
        "split",
        "expanded",
        "danger",
        "receipt",
      ] as const

      for (const next of sequence) {
        expect(view.api.setValue(next)).toBe(true)
        expect(view.state.value).toBe(next)
        expect(view.root.getAttribute("data-state")).toBe(next)
        expect(view.part("panel", next)?.isConnected).toBe(true)
        expect(view.part("secondary")?.isConnected).toBe(next === "split")
      }

      expect(view.root.hasAttribute("data-expanded")).toBe(true)
      expect(() => view.api.setValue("nonexistent")).toThrow(
        'Unknown Dynamic Island state "nonexistent"'
      )
    } finally {
      view.unmount()
    }
  })

  test("pull-down (>36px) expands compact island and pull-up (<-36px) collapses it with full CSS var cleanup", () => {
    const view = mount(islandLive, { defaultValue: "compact" }, ISLAND_MARKUP)
    try {
      const primary = view.part("primary")!

      primary.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 1,
          clientX: 100,
          clientY: 40,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 1,
          clientX: 100,
          clientY: 60,
          bubbles: true,
        })
      )
      expect(primary.style.getPropertyValue("--pull-y")).toBe("20.0px")
      expect(primary.hasAttribute("data-pulling")).toBe(true)
      expect(primary.hasAttribute("data-pull-ready")).toBe(false)

      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 1,
          clientX: 100,
          clientY: 60,
          bubbles: true,
        })
      )
      expect(view.state.value).toBe("compact")
      expect(primary.style.getPropertyValue("--pull-y")).toBe("")

      primary.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 2,
          clientX: 100,
          clientY: 40,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 2,
          clientX: 100,
          clientY: 92,
          bubbles: true,
        })
      )
      expect(primary.getAttribute("data-pull-ready")).toBe("expand")
      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 2,
          clientX: 100,
          clientY: 92,
          bubbles: true,
        })
      )
      expect(view.state.value).toBe("expanded")
      expect(primary.style.getPropertyValue("--pull-y")).toBe("")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        value: "expanded",
        reason: "pull-expand",
      })

      primary.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 3,
          clientX: 100,
          clientY: 160,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 3,
          clientX: 100,
          clientY: 108,
          bubbles: true,
        })
      )
      expect(primary.getAttribute("data-pull-ready")).toBe("collapse")
      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 3,
          clientX: 100,
          clientY: 108,
          bubbles: true,
        })
      )
      expect(view.state.value).toBe("compact")
      expect(primary.style.getPropertyValue("--pull-y")).toBe("")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        value: "compact",
        reason: "pull-collapse",
      })
    } finally {
      view.unmount()
    }
  })

  test("swipe-right (>60px) dismisses detached secondary pill and click focuses CI details", () => {
    const view = mount(islandLive, { defaultValue: "split" }, ISLAND_MARKUP)
    try {
      const secondary = view.part("secondary")!
      expect(secondary.isConnected).toBe(true)

      secondary.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 10,
          clientX: 200,
          clientY: 40,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 10,
          clientX: 274,
          clientY: 42,
          bubbles: true,
        })
      )
      expect(secondary.style.getPropertyValue("--pill-x")).toBe("74.0px")
      expect(secondary.hasAttribute("data-dismiss-ready")).toBe(true)

      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 10,
          clientX: 274,
          clientY: 42,
          bubbles: true,
        })
      )
      expect(view.state.value).toBe("compact")
      expect(secondary.style.getPropertyValue("--pill-x")).toBe("")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        value: "compact",
        reason: "pill-dismiss",
      })

      view.api.setValue("split")
      const secondaryAgain = view.part("secondary")!
      secondaryAgain.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 11,
          clientX: 200,
          clientY: 40,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 11,
          clientX: 202,
          clientY: 41,
          bubbles: true,
        })
      )
      expect(view.state.value).toBe("expanded")
      expect(view.state.focusView).toBe("ci")
      expect(view.root.getAttribute("data-focus-view")).toBe("ci")
    } finally {
      view.unmount()
    }
  })

  test("Escape key and outside pointerdown collapse expanded island cleanly", async () => {
    const view = mount(islandLive, { defaultValue: "expanded" }, ISLAND_MARKUP)
    try {
      document.body.dispatchEvent(
        new PointerEvent("pointerdown", { button: 0, pointerId: 1, bubbles: true })
      )
      expect(view.state.value).toBe("compact")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "outside-press",
      })

      view.api.setValue("danger")
      expect(view.state.value).toBe("danger")
      await view.keys("Escape")
      expect(view.state.value).toBe("compact")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "escape-key",
      })
    } finally {
      view.unmount()
    }
  })

  test("renders cleanly on server and supports RTL direction", async () => {
    const html = checkServer(
      islandLive,
      { defaultValue: "split" },
      ISLAND_MARKUP
    )
    expect(html).toContain('role="region"')
    expect(html).toContain('data-state="split"')
    expect(html).toContain("data-split")

    await checkDirection(islandLive, { defaultValue: "split" }, ISLAND_MARKUP)
  })

  test("pointercancel cleans up pull and secondary drag CSS variables cleanly", () => {
    const view = mount(islandLive, { defaultValue: "split" }, ISLAND_MARKUP)
    try {
      const primary = view.part("primary")!
      primary.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 30,
          clientX: 100,
          clientY: 40,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 30,
          clientX: 100,
          clientY: 85,
          bubbles: true,
        })
      )
      expect(primary.style.getPropertyValue("--pull-y")).not.toBe("")
      window.dispatchEvent(
        new PointerEvent("pointercancel", { pointerId: 30, bubbles: true })
      )
      expect(primary.style.getPropertyValue("--pull-y")).toBe("")
      expect(view.state.value).toBe("split")

      const secondary = view.part("secondary")!
      secondary.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 31,
          clientX: 200,
          clientY: 40,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 31,
          clientX: 280,
          clientY: 40,
          bubbles: true,
        })
      )
      expect(secondary.style.getPropertyValue("--pill-x")).toBe("80.0px")
      window.dispatchEvent(
        new PointerEvent("pointercancel", { pointerId: 31, bubbles: true })
      )
      expect(secondary.style.getPropertyValue("--pill-x")).toBe("")
      expect(view.state.value).toBe("split")
    } finally {
      view.unmount()
    }
  })
})

describe("holdConfirm primitive (bindHold)", () => {
  test("requires full 0.8s hold for pointer and keyboard, rejecting short taps and canceled presses", () => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"],
    })
    const onConfirm = vi.fn()
    const onShortPress = vi.fn()
    const view = mount(
      holdConfirm,
      { delay: 800, onConfirm, onShortPress },
      HOLD_MARKUP
    )
    try {
      const btn = view.root

      btn.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 1,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      expect(btn.hasAttribute("data-holding")).toBe(true)
      vi.advanceTimersByTime(300)
      btn.dispatchEvent(
        new PointerEvent("pointerup", {
          button: 0,
          pointerId: 1,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      expect(onConfirm).not.toHaveBeenCalled()
      expect(onShortPress).toHaveBeenCalledTimes(1)
      expect(btn.style.getPropertyValue("--hold-progress")).toBe("0.0000")

      btn.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 2,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      vi.advanceTimersByTime(820)
      expect(onConfirm).toHaveBeenCalledTimes(1)
      expect(onConfirm).toHaveBeenLastCalledWith({ source: "mouse" })
      expect(btn.hasAttribute("data-held")).toBe(true)
      expect(btn.style.getPropertyValue("--hold-progress")).toBe("1.0000")

      btn.dispatchEvent(
        new PointerEvent("pointerup", {
          button: 0,
          pointerId: 2,
          pointerType: "mouse",
          bubbles: true,
        })
      )

      btn.focus()
      btn.dispatchEvent(
        new KeyboardEvent("keydown", { key: " ", bubbles: true })
      )
      vi.advanceTimersByTime(820)
      expect(onConfirm).toHaveBeenCalledTimes(2)
      expect(onConfirm).toHaveBeenLastCalledWith({ source: "keyboard" })
      btn.dispatchEvent(
        new KeyboardEvent("keyup", { key: " ", bubbles: true })
      )
    } finally {
      view.unmount()
      vi.useRealTimers()
    }
  })

  test("renders holdConfirm cleanly on server", () => {
    const html = checkServer(holdConfirm, { delay: 800 }, HOLD_MARKUP)
    expect(html).toContain('role="button"')
    expect(html).toContain('type="button"')
  })
})

describe("Demo D1: Dynamic Island · Dual-Pill Live", () => {
  test("exports meta contract and names every visible control in agent.snapshot()", () => {
    expect(meta.id).toBe("15-island-live")
    expect(meta.number).toBe("D1")
    expect(meta.title).toBe("Dynamic Island · Dual-Pill Live")

    render(<Demo agent={sharedAgent} />)

    const visible = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of visible) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }

    const islandEntry = visible.find((e) => e.label === "Dynamic Island")
    expect(islandEntry).toBeTruthy()
    expect(islandEntry?.actions).toContain("setValue")
    expect(islandEntry?.items?.length).toBe(6)

    expect(
      visible.some((entry) => entry.label?.includes("Penetrate Collapsed"))
    ).toBe(false)
  })

  test("5-key console morphs all states including Dual-Pill Split, gestures work live, and bindHold executes force-push", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const islandRegion = screen.getByRole("region", { name: "Dynamic Island" })
    expect(islandRegion.getAttribute("data-state")).toBe("compact")

    await user.click(screen.getByRole("button", { name: "Idle" }))
    expect(islandRegion.getAttribute("data-state")).toBe("idle")

    await user.click(screen.getByRole("button", { name: /Agent Coding/i }))
    expect(islandRegion.getAttribute("data-state")).toBe("compact")

    await user.click(screen.getByRole("button", { name: /Parallel CI Alert/i }))
    expect(islandRegion.getAttribute("data-state")).toBe("split")
    const detachedPill = screen.getByRole("button", {
      name: /Parallel CI Alert — 2 warnings/i,
    })
    expect(detachedPill).toBeTruthy()

    fireEvent(
      detachedPill,
      new PointerEvent("pointerdown", {
        button: 0,
        pointerId: 5,
        clientX: 200,
        clientY: 40,
        bubbles: true,
      })
    )
    fireEvent(
      window,
      new PointerEvent("pointermove", {
        pointerId: 5,
        clientX: 280,
        clientY: 40,
        bubbles: true,
      })
    )
    fireEvent(
      window,
      new PointerEvent("pointerup", {
        pointerId: 5,
        clientX: 280,
        clientY: 40,
        bubbles: true,
      })
    )
    expect(islandRegion.getAttribute("data-state")).toBe("compact")

    const primary = container.querySelector<HTMLElement>(".il-primary")!
    fireEvent(
      primary,
      new PointerEvent("pointerdown", {
        button: 0,
        pointerId: 6,
        clientX: 120,
        clientY: 30,
        bubbles: true,
      })
    )
    fireEvent(
      window,
      new PointerEvent("pointermove", {
        pointerId: 6,
        clientX: 120,
        clientY: 85,
        bubbles: true,
      })
    )
    fireEvent(
      window,
      new PointerEvent("pointerup", {
        pointerId: 6,
        clientX: 120,
        clientY: 85,
        bubbles: true,
      })
    )
    expect(islandRegion.getAttribute("data-state")).toBe("expanded")

    const autoMergeSwitch = screen.getByRole("switch", { name: "Auto-Merge" })
    autoMergeSwitch.focus()
    await user.keyboard(" ")
    expect(autoMergeSwitch.getAttribute("aria-checked")).toBe("true")

    const pauseToggle = screen.getByRole("button", { name: "Pause Agent" })
    pauseToggle.focus()
    await user.keyboard(" ")
    expect(pauseToggle.getAttribute("aria-pressed")).toBe("true")

    await user.click(screen.getByRole("button", { name: /Force-Push Gate/i }))
    expect(islandRegion.getAttribute("data-state")).toBe("danger")

    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"],
    })
    try {
      const holdBtn = screen.getByRole("button", {
        name: "Hold to Approve Force-Push",
      })
      act(() => {
        holdBtn.dispatchEvent(
          new PointerEvent("pointerdown", {
            button: 0,
            pointerId: 9,
            pointerType: "mouse",
            bubbles: true,
          })
        )
        vi.advanceTimersByTime(820)
      })
      expect(islandRegion.getAttribute("data-state")).toBe("receipt")
      expect(screen.getByText(/Force-Push Executed · 8f2a9c1/)).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  test("agent.act() penetrates collapsed Dynamic Island via reveals: true to toggle Auto-Merge", async () => {
    approveConfirm = false
    render(<Demo agent={sharedAgent} />)

    const islandRegion = screen.getByRole("region", { name: "Dynamic Island" })
    expect(islandRegion.getAttribute("data-state")).toBe("compact")
    expect(screen.queryByRole("switch", { name: "Auto-Merge" })).toBeNull()

    const result = await sharedAgent.act({
      steps: [{ ref: "Auto-Merge", action: "setChecked", args: [true] }],
    })

    expect(result.ok, result.error?.message).toBe(true)
    await waitFor(() => {
      expect(islandRegion.getAttribute("data-state")).toBe("expanded")
      expect(
        screen
          .getByRole("switch", { name: "Auto-Merge" })
          .getAttribute("aria-checked")
      ).toBe("true")
    })
  })

  test("data-agent-confirm gates Hold to Approve Force-Push until human allows it", async () => {
    approveConfirm = false
    render(<Demo agent={sharedAgent} />)

    const islandRegion = screen.getByRole("region", { name: "Dynamic Island" })
    expect(islandRegion.getAttribute("data-state")).toBe("compact")

    const refused = await sharedAgent.act({
      steps: [{ ref: "Hold to Approve Force-Push", action: "confirm" }],
    })
    expect(refused.ok).toBe(false)
    expect(refused.error?.message).toMatch(/said no|Needs a person/i)
    expect(islandRegion.getAttribute("data-state")).not.toBe("receipt")

    approveConfirm = true
    const approved = await sharedAgent.act({
      steps: [{ ref: "Hold to Approve Force-Push", action: "confirm" }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    await waitFor(() => {
      expect(islandRegion.getAttribute("data-state")).toBe("receipt")
      expect(screen.getByText(/Force-Push Executed · 8f2a9c1/)).toBeTruthy()
    })
  })

  test("Key 05 collapses island and executes 1 agent.act() penetration, and Reject/CI controls work", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const islandRegion = screen.getByRole("region", { name: "Dynamic Island" })

    await user.click(screen.getByRole("button", { name: /Parallel CI Alert/i }))
    const detachedPill = screen.getByRole("button", {
      name: /Parallel CI Alert — 2 warnings/i,
    })
    fireEvent(
      detachedPill,
      new PointerEvent("pointerdown", {
        button: 0,
        pointerId: 40,
        clientX: 200,
        clientY: 40,
        bubbles: true,
      })
    )
    fireEvent(
      window,
      new PointerEvent("pointerup", {
        pointerId: 40,
        clientX: 201,
        clientY: 40,
        bubbles: true,
      })
    )
    expect(islandRegion.getAttribute("data-state")).toBe("expanded")
    expect(islandRegion.getAttribute("data-focus-view")).toBe("ci")
    await user.click(screen.getByRole("button", { name: "Acknowledge CI" }))
    expect(screen.getByText("Acknowledged")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: /Force-Push Gate/i }))
    expect(islandRegion.getAttribute("data-state")).toBe("danger")
    await user.click(screen.getByRole("button", { name: "Reject Force-Push" }))
    expect(islandRegion.getAttribute("data-state")).toBe("compact")

    await user.click(
      screen.getByRole("button", { name: /Agent: Penetrate Collapsed Island/i })
    )
    await waitFor(() => {
      expect(islandRegion.getAttribute("data-state")).toBe("expanded")
      expect(
        screen
          .getByRole("switch", { name: "Auto-Merge" })
          .getAttribute("aria-checked")
      ).toBe("true")
    })
  })

  test("renders cleanly without an external agent prop", () => {
    render(<Demo />)
    expect(
      screen.getByRole("region", { name: "Dynamic Island" })
    ).toBeTruthy()
  })

  test("ignores sub-5px pointer jitter before activating drag visuals and cleanly resets on cancel", () => {
    const view = mount(islandLive, { defaultValue: "compact" }, ISLAND_MARKUP)
    try {
      const primary = view.part("primary")!

      primary.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 50,
          clientX: 100,
          clientY: 40,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 50,
          clientX: 100,
          clientY: 44,
          bubbles: true,
        })
      )
      expect(primary.hasAttribute("data-pulling")).toBe(false)
      expect(primary.style.getPropertyValue("--pull-y")).toBe("")

      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 50,
          clientX: 100,
          clientY: 64,
          bubbles: true,
        })
      )
      expect(primary.hasAttribute("data-pulling")).toBe(true)
      expect(primary.style.getPropertyValue("--pull-y")).toBe("24.0px")

      window.dispatchEvent(
        new PointerEvent("pointercancel", { pointerId: 50, bubbles: true })
      )
      expect(primary.hasAttribute("data-pulling")).toBe(false)
      expect(primary.style.getPropertyValue("--pull-y")).toBe("")
      expect(view.state.value).toBe("compact")
    } finally {
      view.unmount()
    }
  })

  test("controller drives compact-to-split smoothly, SwitchThumb renders in Auto-Merge, and paused syncs across split mode", async () => {
    const user = userEvent.setup()
    const controller = createIslandLiveController()
    const ctrlView = mount(
      islandLive,
      { defaultValue: "compact", controller },
      ISLAND_MARKUP
    )
    try {
      expect(controller.setValue("split")).toBe(true)
      expect(ctrlView.state.value).toBe("split")
      expect(ctrlView.part("secondary")?.isConnected).toBe(true)
      expect(controller.setValue("compact")).toBe(true)
      expect(ctrlView.state.value).toBe("compact")
    } finally {
      ctrlView.unmount()
    }

    const { container, unmount } = render(<Demo agent={sharedAgent} />)
    await user.click(screen.getByRole("button", { name: /Expand Live Diff/i }))
    const autoMergeSwitch = screen.getByRole("switch", { name: "Auto-Merge" })
    expect(
      autoMergeSwitch.querySelector('[data-slot="switch-thumb"]')
    ).not.toBeNull()

    await user.click(screen.getByRole("button", { name: "Pause Agent" }))
    await user.click(screen.getByRole("button", { name: /Parallel CI Alert/i }))
    const splitPanel = container.querySelector(".il-panel-split")
    expect(splitPanel?.textContent).toContain("agent paused")
    unmount()

    render(<Demo />)
    await user.click(screen.getByRole("button", { name: "Test Confirm Gate" }))
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "data-agent-confirm Gate"
      )
    })
    await user.click(screen.getByRole("button", { name: "Deny Agent" }))
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull()
    })
  })

  test("Play Demo choreographs all 6 states with rAF hold progress sweep and settles cleanly back to compact", async () => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "requestAnimationFrame",
        "cancelAnimationFrame",
      ],
    })
    try {
      const { container, unmount } = render(<Demo agent={sharedAgent} />)
      const islandRegion = screen.getByRole("region", {
        name: "Dynamic Island",
      })
      const playBtn = screen.getByRole("button", { name: /Play Demo/i })
      expect(playBtn.hasAttribute("data-island-keep-open")).toBe(true)
      expect(playBtn.hasAttribute("data-agent-hidden")).toBe(true)

      await act(async () => {
        fireEvent.click(playBtn)
        await Promise.resolve()
      })

      expect(playBtn.hasAttribute("data-playing")).toBe(true)
      expect(playBtn.textContent).toContain("Stop")
      expect(islandRegion.getAttribute("data-state")).toBe("idle")
      expect(container.querySelector(".il-demo-step-badge")?.textContent).toContain(
        "1/6"
      )

      await act(async () => {
        await vi.advanceTimersByTimeAsync(660)
      })
      expect(islandRegion.getAttribute("data-state")).toBe("compact")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(960)
      })
      expect(islandRegion.getAttribute("data-state")).toBe("split")
      expect(
        screen.getByRole("button", { name: /Parallel CI Alert — 2 warnings/i })
      ).toBeTruthy()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1310)
      })
      expect(islandRegion.getAttribute("data-state")).toBe("expanded")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(600)
      })
      const rateLimiterChip = Array.from(
        container.querySelectorAll<HTMLButtonElement>(".il-file-chip")
      ).find((chip) => chip.textContent?.includes("rate-limiter.ts"))
      expect(rateLimiterChip?.hasAttribute("data-active")).toBe(true)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(600)
      })
      expect(
        screen
          .getByRole("switch", { name: "Auto-Merge" })
          .getAttribute("aria-checked")
      ).toBe("true")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(750)
      })
      expect(islandRegion.getAttribute("data-state")).toBe("danger")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(560)
      })
      const holdBtn = container.querySelector<HTMLElement>(".il-hold-btn")
      expect(holdBtn?.hasAttribute("data-holding-active")).toBe(true)
      const midProgress = Number(
        holdBtn?.style.getPropertyValue("--hold-progress")
      )
      expect(midProgress).toBeGreaterThan(0.1)
      expect(midProgress).toBeLessThan(1)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(600)
      })
      expect(islandRegion.getAttribute("data-state")).toBe("receipt")
      expect(screen.getByText(/Force-Push Executed · 8f2a9c1/)).toBeTruthy()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1400)
      })
      expect(islandRegion.getAttribute("data-state")).toBe("compact")
      expect(playBtn.hasAttribute("data-playing")).toBe(false)
      expect(playBtn.textContent).toContain("Play Demo")
      expect(container.querySelector(".il-demo-step-badge")).toBeNull()

      unmount()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  test("Stop button, manual console click, and unmount cancel Play Demo immediately without leaking timers", async () => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "requestAnimationFrame",
        "cancelAnimationFrame",
      ],
    })
    try {
      const { unmount } = render(<Demo agent={sharedAgent} />)
      const islandRegion = screen.getByRole("region", {
        name: "Dynamic Island",
      })
      const playBtn = screen.getByRole("button", { name: /Play Demo/i })

      await act(async () => {
        fireEvent.click(playBtn)
        await vi.advanceTimersByTimeAsync(700)
      })
      expect(islandRegion.getAttribute("data-state")).toBe("compact")
      expect(playBtn.hasAttribute("data-playing")).toBe(true)

      await act(async () => {
        fireEvent.click(playBtn)
        await Promise.resolve()
      })
      expect(playBtn.hasAttribute("data-playing")).toBe(false)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000)
      })
      expect(islandRegion.getAttribute("data-state")).toBe("compact")

      await act(async () => {
        fireEvent.click(playBtn)
        await Promise.resolve()
      })
      expect(playBtn.hasAttribute("data-playing")).toBe(true)

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /Parallel CI Alert/i }))
        await Promise.resolve()
      })
      expect(playBtn.hasAttribute("data-playing")).toBe(false)
      expect(islandRegion.getAttribute("data-state")).toBe("split")

      await act(async () => {
        fireEvent.click(playBtn)
        await vi.advanceTimersByTimeAsync(100)
      })
      expect(playBtn.hasAttribute("data-playing")).toBe(true)

      unmount()
      expect(vi.getTimerCount()).toBe(0)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000)
      })
    } finally {
      vi.useRealTimers()
    }
  })
})
