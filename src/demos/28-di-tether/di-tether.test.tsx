import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { Demo, meta } from "./index"
import { tetherIsland } from "./tether-island"

const sharedAgent = createAgent()

const TETHER_MARKUP = `
  <root aria-label="Dynamic Island Tether">
    <stage>
      <guide value="peek">Zone 1</guide>
      <guide value="sheet">Zone 2</guide>
      <guide value="detached">Zone 3</guide>
      <tether>
        <svg viewBox="0 0 600 480">
          <path data-tether-neck="" d=""></path>
          <path data-tether-filament="" d=""></path>
          <path data-tether-magnet="" d=""></path>
        </svg>
      </tether>
      <island>
        <handle aria-label="Pull Dynamic Island Tether">Grip</handle>
        <panel value="docked">Docked</panel>
        <panel value="peek">Peek</panel>
        <panel value="sheet">Sheet</panel>
        <panel value="detached">Detached</panel>
      </island>
    </stage>
  </root>
`

function dragElement(
  el: HTMLElement,
  opts: {
    pointerId: number
    startX?: number
    startY?: number
    dx?: number
    dy: number
    cancel?: "pointercancel" | "escape"
  }
) {
  const startX = opts.startX ?? 300
  const startY = opts.startY ?? 30
  const dx = opts.dx ?? 0

  el.dispatchEvent(
    new PointerEvent("pointerdown", {
      button: 0,
      pointerId: opts.pointerId,
      clientX: startX,
      clientY: startY,
      bubbles: true,
    })
  )

  window.dispatchEvent(
    new PointerEvent("pointermove", {
      pointerId: opts.pointerId,
      clientX: startX + dx,
      clientY: startY + opts.dy,
      bubbles: true,
    })
  )

  if (opts.cancel === "pointercancel") {
    window.dispatchEvent(
      new PointerEvent("pointercancel", {
        pointerId: opts.pointerId,
        bubbles: true,
      })
    )
    return
  }

  if (opts.cancel === "escape") {
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
      })
    )
    return
  }

  window.dispatchEvent(
    new PointerEvent("pointerup", {
      pointerId: opts.pointerId,
      clientX: startX + dx,
      clientY: startY + opts.dy,
      bubbles: true,
    })
  )
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("tetherIsland primitive", () => {
  test("renders on server and supports both LTR and RTL directions", async () => {
    checkServer(tetherIsland, {}, TETHER_MARKUP)
    await checkDirection(tetherIsland, {}, TETHER_MARKUP)
  })

  test("pointer drags into Zone 1 (peek), Zone 2 (sheet), Zone 3 (detached), and pulls up to re-dock", () => {
    const view = mount(tetherIsland, { defaultDetent: "docked" }, TETHER_MARKUP)
    try {
      const island = view.part("island")!
      const neck = view.part("tether")!.querySelector("[data-tether-neck]")!

      island.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 1,
          clientX: 300,
          clientY: 30,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 1,
          clientX: 320,
          clientY: 105,
          bubbles: true,
        })
      )

      expect(island.style.getPropertyValue("--pull-x")).toBe("20.0px")
      expect(island.style.getPropertyValue("--pull-y")).toBe("75.0px")
      expect(island.hasAttribute("data-dragging")).toBe(true)
      expect(island.getAttribute("data-pull-zone")).toBe("peek")
      expect(neck.getAttribute("d")).toMatch(/^M .+ Q .+ Z$/)
      expect(view.part("guide", "peek")?.hasAttribute("data-active")).toBe(true)

      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 1,
          clientX: 320,
          clientY: 105,
          bubbles: true,
        })
      )

      expect(view.state.detent).toBe("peek")
      expect(island.style.getPropertyValue("--pull-x")).toBe("")
      expect(island.style.getPropertyValue("--pull-y")).toBe("")
      expect(view.part("panel", "peek")?.isConnected).toBe(true)

      view.api.reDock()
      expect(view.state.detent).toBe("docked")

      dragElement(island, { pointerId: 2, dx: -18, dy: 142 })
      expect(view.state.detent).toBe("sheet")
      expect(view.part("panel", "sheet")?.isConnected).toBe(true)
      expect(view.part("guide", "sheet")?.hasAttribute("data-active")).toBe(
        true
      )

      view.api.reDock()
      island.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 3,
          clientX: 300,
          clientY: 30,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 3,
          clientX: 312,
          clientY: 226,
          bubbles: true,
        })
      )
      expect(view.root.hasAttribute("data-snapped")).toBe(true)
      expect(neck.getAttribute("d")).toBe("")

      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 3,
          clientX: 312,
          clientY: 226,
          bubbles: true,
        })
      )
      expect(view.state.detent).toBe("detached")
      expect(view.part("panel", "detached")?.isConnected).toBe(true)

      dragElement(island, { pointerId: 4, startY: 250, dy: -82 })
      expect(view.state.detent).toBe("docked")
      expect(view.changes.at(-1)).toMatchObject({
        key: "detent",
        value: "docked",
        reason: "pull-redock",
      })
    } finally {
      view.unmount()
    }
  })

  test("small pull (<48px) springs back to docked and pointercancel / Escape cleanly abort drag", () => {
    const view = mount(tetherIsland, { defaultDetent: "docked" }, TETHER_MARKUP)
    try {
      const island = view.part("island")!

      dragElement(island, { pointerId: 10, dx: 12, dy: 30 })
      expect(view.state.detent).toBe("docked")
      expect(island.style.getPropertyValue("--pull-x")).toBe("")
      expect(island.style.getPropertyValue("--pull-y")).toBe("")
      expect(island.hasAttribute("data-dragging")).toBe(false)

      dragElement(island, {
        pointerId: 11,
        dy: 145,
        cancel: "pointercancel",
      })
      expect(view.state.detent).toBe("docked")
      expect(island.hasAttribute("data-dragging")).toBe(false)
      expect(island.style.getPropertyValue("--pull-y")).toBe("")

      dragElement(island, {
        pointerId: 12,
        dy: 195,
        cancel: "escape",
      })
      expect(view.state.detent).toBe("docked")
      expect(island.hasAttribute("data-dragging")).toBe(false)
      expect(view.root.hasAttribute("data-snapped")).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("keyboard ArrowDown, ArrowUp, and Escape step detents and re-dock", async () => {
    const view = mount(tetherIsland, { defaultDetent: "docked" }, TETHER_MARKUP)
    try {
      const handle = view.part("handle")!
      handle.focus()

      await view.keys("ArrowDown")
      expect(view.state.detent).toBe("peek")

      await view.keys("ArrowDown")
      expect(view.state.detent).toBe("sheet")

      await view.keys("ArrowDown")
      expect(view.state.detent).toBe("detached")

      await view.keys("ArrowUp")
      expect(view.state.detent).toBe("sheet")

      await view.keys("Escape")
      expect(view.state.detent).toBe("docked")

      expect(() => view.api.setDetent("invalid-zone")).toThrow(
        'Unknown tether detent "invalid-zone"'
      )
    } finally {
      view.unmount()
    }
  })

  test("playDemo runs rAF choreography through peek -> sheet -> detached -> docked and stopDemo cancels cleanly", () => {
    vi.useFakeTimers()
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame")
    const view = mount(tetherIsland, { defaultDetent: "docked" }, TETHER_MARKUP)
    try {
      expect(view.api.playDemo()).toBe(true)
      expect(view.state.demoPlaying).toBe(true)

      vi.advanceTimersByTime(1100)
      expect(view.state.detent).toBe("peek")

      vi.advanceTimersByTime(1600)
      expect(view.state.detent).toBe("sheet")

      vi.advanceTimersByTime(1750)
      expect(view.state.detent).toBe("detached")
      expect(view.root.hasAttribute("data-snapped")).toBe(true)

      vi.advanceTimersByTime(1600)
      expect(view.state.detent).toBe("docked")
      expect(view.state.demoPlaying).toBe(false)

      expect(view.api.playDemo()).toBe(true)
      expect(view.state.demoPlaying).toBe(true)
      vi.advanceTimersByTime(600)
      expect(view.api.stopDemo()).toBe(true)
      expect(view.state.demoPlaying).toBe(false)
      expect(cancelSpy).toHaveBeenCalled()
    } finally {
      view.unmount()
    }
  })
})

describe("28-di-tether Demo integration", () => {
  test("exports required metadata and renders light studio stage with 3 detent guides", () => {
    expect(meta.id).toBe("28-di-tether")
    expect(meta.number).toBe("I06")
    expect(meta.title).toBe("Dynamic Island · Elastic Tether")
    expect(meta.inspiredBy).toBe("Apple Rubber-Band Physics · Springs")
    expect(meta.uiSdkBehaviors.length).toBeGreaterThan(3)
    expect(meta.agentHighlight.length).toBeGreaterThan(10)

    const { container } = render(<Demo agent={sharedAgent} />)
    expect(
      screen.getByRole("region", { name: "Dynamic Island Tether" })
    ).toBeTruthy()
    expect(screen.getByText("ZONE 1 · PEEK")).toBeTruthy()
    expect(screen.getByText("ZONE 2 · SHEET")).toBeTruthy()
    expect(screen.getByText("ZONE 3 · DETACH")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
    expect(container.querySelector("[data-tether-neck]")).toBeTruthy()
  })

  test("real pointer drags on Demo transition across Peek, Sheet, Detached + Re-Dock, and small pull snaps back", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = screen.getByRole("region", { name: "Dynamic Island Tether" })
    const island = container.querySelector<HTMLElement>(
      '[data-slot="tether-island-island"]'
    )!

    act(() => {
      dragElement(island, { pointerId: 21, dy: 28 })
    })
    expect(root.getAttribute("data-detent")).toBe("docked")

    act(() => {
      dragElement(island, { pointerId: 22, dx: 15, dy: 72 })
    })
    expect(root.getAttribute("data-detent")).toBe("peek")
    expect(screen.getByText("ZONE 1 · QUICK PEEK")).toBeTruthy()

    act(() => {
      dragElement(island, { pointerId: 23, startY: 92, dy: 76 })
    })
    expect(root.getAttribute("data-detent")).toBe("sheet")
    expect(screen.getByText("ZONE 2 · FULL SHEET")).toBeTruthy()

    act(() => {
      dragElement(island, { pointerId: 24, startY: 156, dy: 72 })
    })
    expect(root.getAttribute("data-detent")).toBe("detached")
    expect(root.hasAttribute("data-snapped")).toBe(true)

    const redockBtn = screen.getByRole("button", { name: "Re-Dock to Notch" })
    await user.click(redockBtn)
    expect(root.getAttribute("data-detent")).toBe("docked")
    expect(root.hasAttribute("data-snapped")).toBe(false)
  })

  test("keyboard ArrowDown / ArrowUp / Escape work on rendered Demo handle", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const root = screen.getByRole("region", { name: "Dynamic Island Tether" })
    const handle = screen.getByRole("button", {
      name: "Pull Dynamic Island Tether",
    })
    handle.focus()

    await user.keyboard("{ArrowDown}")
    expect(root.getAttribute("data-detent")).toBe("peek")
    expect(document.activeElement).toBe(handle)

    await user.keyboard("{ArrowDown}")
    expect(root.getAttribute("data-detent")).toBe("sheet")

    await user.keyboard("{ArrowDown}")
    expect(root.getAttribute("data-detent")).toBe("detached")

    await user.keyboard("{ArrowUp}")
    expect(root.getAttribute("data-detent")).toBe("sheet")

    await user.keyboard("{Escape}")
    expect(root.getAttribute("data-detent")).toBe("docked")
  })

  test("Play Demo / Stop button runs and stops rAF lifecycle with zero leaks on unmount", () => {
    vi.useFakeTimers()
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame")
    const { unmount } = render(<Demo agent={sharedAgent} />)

    const root = screen.getByRole("region", { name: "Dynamic Island Tether" })
    const playBtn = screen.getByRole("button", { name: "Play Demo" })
    fireEvent.click(playBtn)

    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()
    expect(root.hasAttribute("data-demo-playing")).toBe(true)

    act(() => {
      vi.advanceTimersByTime(1150)
    })
    expect(root.getAttribute("data-detent")).toBe("peek")

    fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(root.hasAttribute("data-demo-playing")).toBe(true)
    unmount()
    expect(cancelSpy).toHaveBeenCalled()
  })

  test("agent can inspect snapshot, step detents, operate sheet controls, play/stop demo, and reDock", async () => {
    render(<Demo agent={sharedAgent} />)

    const snapshot = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of snapshot) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`
      ).toBeTruthy()
    }

    const tetherEntry = snapshot.find(
      (entry) => entry.label === "Dynamic Island Tether"
    )
    expect(tetherEntry).toBeTruthy()
    expect(tetherEntry?.actions).toEqual(
      expect.arrayContaining(["setDetent", "reDock", "playDemo", "stopDemo"])
    )

    const labels = snapshot.map((entry) => entry.label)
    for (const expected of [
      "Dynamic Island Tether",
      "Play Demo",
      "Agent Bridge",
      "Docked Pill",
    ]) {
      expect(labels, `${expected} is missing from snapshot`).toContain(expected)
    }

    const stepToSheet = await sharedAgent.act({
      steps: [
        {
          ref: "Dynamic Island Tether",
          action: "setDetent",
          args: ["peek"],
        },
        {
          ref: "Dynamic Island Tether",
          action: "setDetent",
          args: ["sheet"],
        },
        { ref: "Focus Mode", action: "toggle" },
        { ref: "Live Telemetry", action: "toggle" },
      ],
    })
    expect(stepToSheet.ok, stepToSheet.error?.message).toBe(true)

    const root = screen.getByRole("region", { name: "Dynamic Island Tether" })
    expect(root.getAttribute("data-detent")).toBe("sheet")
    expect(
      screen.getByRole("button", { name: "Focus Mode" }).getAttribute("aria-pressed")
    ).toBe("true")
    expect(
      screen.getByRole("switch", { name: "Live Telemetry" }).getAttribute("aria-checked")
    ).toBe("false")

    const detachAndRedock = await sharedAgent.act({
      steps: [
        {
          ref: "Dynamic Island Tether",
          action: "setDetent",
          args: ["detached"],
        },
        { ref: "Capture Snapshot", action: "press" },
        { ref: "Dynamic Island Tether", action: "reDock" },
      ],
    })
    expect(detachAndRedock.ok, detachAndRedock.error?.message).toBe(true)
    expect(root.getAttribute("data-detent")).toBe("docked")

    const demoViaAgent = await sharedAgent.act({
      steps: [
        { ref: "Dynamic Island Tether", action: "playDemo" },
        { ref: "Dynamic Island Tether", action: "stopDemo" },
      ],
    })
    expect(demoViaAgent.ok, demoViaAgent.error?.message).toBe(true)
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
  })
})
