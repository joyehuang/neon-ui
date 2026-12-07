import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { describe, expect, test, vi } from "vitest"
import { DOCK_APPS, ISLAND_MODES } from "./data"
import { dynamicIsland } from "./dynamic-island"
import { Demo, meta } from "./index"
import { magneticDock } from "./magnetic-dock"

let approveConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const DOCK_ITEMS = DOCK_APPS.slice(0, 3).map(({ value, label }) => ({
  value,
  label,
}))

const DOCK_MARKUP = `
  <root aria-label="Magnetic App Dock">
    <item value="studio" running="true">Shader Studio</item>
    <item value="terminal" running="true">Warp Console</item>
    <item value="cloud">Cluster Grid</item>
  </root>
`

const ISLAND_ITEMS = ISLAND_MODES.map(({ value, label }) => ({ value, label }))

const ISLAND_MARKUP = `
  <root aria-label="Dynamic Island">
    <tablist aria-label="Dynamic Island Modes">
      <mode value="compact">Pill</mode>
      <mode value="audio-wave">Equalizer</mode>
      <mode value="deploy-progress">Rollout</mode>
      <mode value="agent-copilot">Sentinel</mode>
    </tablist>
    <panel value="compact">Compact Pill</panel>
    <panel value="audio-wave">
      <step value="down" aria-label="Volume Down">-</step>
      <step value="up" aria-label="Volume Up">+</step>
    </panel>
    <panel value="deploy-progress">Rollout Panel</panel>
    <panel value="agent-copilot">Sentinel Panel</panel>
  </root>
`

describe("magneticDock primitive", () => {
  test("horizontal roving focus, Home/End, Space/Enter/click, and cancel", async () => {
    const view = mount(
      magneticDock,
      { items: DOCK_ITEMS, defaultValue: "studio" },
      DOCK_MARKUP
    )
    try {
      const items = Array.from(view.root.querySelectorAll('[role="button"]'))
      expect(items).toHaveLength(3)
      expect(
        items.filter((el) => el.getAttribute("tabindex") === "0")
      ).toHaveLength(1)
      expect(view.part("item", "studio")?.getAttribute("aria-pressed")).toBe("true")
      expect(view.part("item", "terminal")?.getAttribute("aria-pressed")).toBe("false")

      await view.keys("Tab")
      expect(document.activeElement).toBe(view.part("item", "studio"))

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("item", "terminal"))

      await view.keys("End")
      expect(document.activeElement).toBe(view.part("item", "cloud"))

      await view.keys("Space")
      expect(view.state.value).toBe("cloud")
      expect(view.part("item", "cloud")?.getAttribute("aria-pressed")).toBe("true")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "item-press",
        source: "keyboard",
      })

      await view.keys("Home", "Enter")
      expect(document.activeElement).toBe(view.part("item", "studio"))
      expect(view.state.value).toBe("studio")

      await view.click(view.part("item", "terminal")!)
      expect(view.state.value).toBe("terminal")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "item-press",
        source: "mouse",
      })
    } finally {
      view.unmount()
    }
  })

  test("cancel() prevents dock value changes and validates agent actions", async () => {
    const onValueChange = vi.fn((_next, details) => {
      details.cancel()
    })
    const view = mount(
      magneticDock,
      { items: DOCK_ITEMS, defaultValue: "studio", onValueChange },
      DOCK_MARKUP
    )
    try {
      await view.click(view.part("item", "terminal")!)
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(view.state.value).toBe("studio")
      expect(() => view.api.launchApp("nonexistent")).toThrow(
        'Unknown app "nonexistent"'
      )
    } finally {
      view.unmount()
    }
  })

  test("pointer proximity writes --dock-scale in bind and resets on pointerleave", () => {
    const view = mount(
      magneticDock,
      { items: DOCK_ITEMS, defaultValue: "studio", maxScale: 1.6, magnificationRadius: 150 },
      DOCK_MARKUP
    )
    try {
      const studio = view.part("item", "studio")!
      const terminal = view.part("item", "terminal")!
      const cloud = view.part("item", "cloud")!

      vi.spyOn(view.root, "getBoundingClientRect").mockReturnValue(
        new DOMRect(0, 0, 300, 60)
      )
      vi.spyOn(studio, "getBoundingClientRect").mockReturnValue(
        new DOMRect(20, 0, 50, 50)
      )
      vi.spyOn(terminal, "getBoundingClientRect").mockReturnValue(
        new DOMRect(120, 0, 50, 50)
      )
      vi.spyOn(cloud, "getBoundingClientRect").mockReturnValue(
        new DOMRect(240, 0, 50, 50)
      )

      view.root.dispatchEvent(
        new PointerEvent("pointermove", { clientX: 45, pointerType: "mouse", bubbles: true })
      )
      expect(view.root.hasAttribute("data-magnifying")).toBe(true)
      expect(Number(studio.style.getPropertyValue("--dock-scale"))).toBeCloseTo(1.6, 2)
      expect(Number(terminal.style.getPropertyValue("--dock-scale"))).toBeGreaterThan(1)
      expect(Number(cloud.style.getPropertyValue("--dock-scale"))).toBe(1)

      view.root.dispatchEvent(new PointerEvent("pointerleave", { bubbles: true }))
      expect(view.root.hasAttribute("data-magnifying")).toBe(false)
      expect(studio.style.getPropertyValue("--dock-scale")).toBe("1")
    } finally {
      view.unmount()
    }
  })

  test("renders on server and mirrors horizontal arrows in RTL", async () => {
    const html = checkServer(
      magneticDock,
      { items: DOCK_ITEMS, defaultValue: "studio" },
      DOCK_MARKUP
    )
    expect(html).toContain('role="toolbar"')
    expect(html).toContain('aria-orientation="horizontal"')
    expect(html).toContain('aria-pressed="true"')

    await checkDirection(
      magneticDock,
      { items: DOCK_ITEMS, defaultValue: "studio" },
      DOCK_MARKUP
    )
  })
})

describe("dynamicIsland primitive", () => {
  test("morphs across modes with arrows, Escape collapses, and panels mount on demand", async () => {
    const view = mount(
      dynamicIsland,
      { modes: ISLAND_ITEMS, defaultValue: "compact", defaultVolume: 64 },
      ISLAND_MARKUP
    )
    try {
      expect(view.root.getAttribute("data-mode")).toBe("compact")
      expect(view.root.hasAttribute("data-expanded")).toBe(false)
      expect(view.part("panel", "compact")?.isConnected).toBe(true)
      expect(view.part("panel", "audio-wave")?.isConnected).toBe(false)

      await view.keys("Tab", "ArrowRight")
      expect(view.state.value).toBe("audio-wave")
      expect(view.root.getAttribute("data-mode")).toBe("audio-wave")
      expect(view.root.hasAttribute("data-expanded")).toBe(true)
      expect(view.part("panel", "audio-wave")?.isConnected).toBe(true)
      expect(view.part("mode", "audio-wave")?.getAttribute("aria-selected")).toBe("true")

      await view.keys("Escape")
      expect(view.state.value).toBe("compact")
      expect(view.root.getAttribute("data-mode")).toBe("compact")
      expect(document.activeElement).toBe(view.part("mode", "compact"))
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "escape-key",
      })
    } finally {
      view.unmount()
    }
  })

  test("bindRepeat kinetic stepper steps on click and repeats while held", async () => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"],
    })
    const view = mount(
      dynamicIsland,
      {
        modes: ISLAND_ITEMS,
        defaultValue: "audio-wave",
        defaultVolume: 60,
        volumeStep: 5,
      },
      ISLAND_MARKUP
    )
    try {
      const upBtn = view.root.querySelector<HTMLElement>('[data-direction="up"]')!
      const downBtn = view.root.querySelector<HTMLElement>('[data-direction="down"]')!
      expect(upBtn).toBeTruthy()
      expect(downBtn).toBeTruthy()

      upBtn.click()
      expect(view.state.volume).toBe(65)
      expect(view.changes.at(-1)).toMatchObject({
        key: "volume",
        reason: "step-repeat",
      })

      downBtn.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 1,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      expect(view.state.volume).toBe(60)
      expect(downBtn.hasAttribute("data-holding")).toBe(true)

      vi.advanceTimersByTime(520)
      expect(view.state.volume).toBeLessThan(60)
      expect(downBtn.hasAttribute("data-held")).toBe(true)

      downBtn.dispatchEvent(
        new PointerEvent("pointerup", {
          button: 0,
          pointerId: 1,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      downBtn.click()
      vi.runOnlyPendingTimers()

      view.api.setVolume(100)
      expect(view.state.volume).toBe(100)
      expect(upBtn.getAttribute("aria-disabled")).toBe("true")
      expect(upBtn.hasAttribute("data-at-bound")).toBe(true)
    } finally {
      view.unmount()
      vi.useRealTimers()
    }
  })

  test("renders cleanly on server and mirrors mode tabs in RTL", async () => {
    const html = checkServer(
      dynamicIsland,
      { modes: ISLAND_ITEMS, defaultValue: "compact" },
      ISLAND_MARKUP
    )
    expect(html).toContain('role="region"')
    expect(html).toContain('role="tablist"')
    expect(html).toContain('role="tab"')
    expect(html).toContain('data-mode="compact"')

    await checkDirection(
      dynamicIsland,
      { modes: ISLAND_ITEMS, defaultValue: "compact" },
      ISLAND_MARKUP
    )
  })
})

describe("Demo 07: Magnetic Dock & Dynamic Island OS", () => {
  test("exports meta contract and names every visible control in agent.snapshot()", () => {
    expect(meta.id).toBe("07-dock-island")
    expect(meta.number).toBe("07")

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

    const labels = visible.map((entry) => entry.label)
    for (const expected of [
      "Magnetic App Dock",
      "Dynamic Island",
      "Window Inspector",
      "Spotlight Search",
      "RTL Layout",
    ]) {
      expect(labels, `${expected} missing from snapshot`).toContain(expected)
    }

    const dockEntry = visible.find((e) => e.label === "Magnetic App Dock")
    expect(dockEntry?.actions).toContain("setValue")
    expect(dockEntry?.items?.length).toBe(6)

    const islandEntry = visible.find((e) => e.label === "Dynamic Island")
    expect(islandEntry?.actions).toContain("setValue")
    expect(islandEntry?.actions).toContain("setVolume")
    expect(islandEntry?.items?.length).toBe(4)

    expect(labels.some((label) => label?.includes("Penetrate"))).toBe(false)
  })

  test("agent.act() switches Dock apps and penetrates collapsed Dynamic Island modes via reveals: true", async () => {
    approveConfirm = false
    const { container } = render(<Demo agent={sharedAgent} />)

    expect(screen.queryByRole("switch", { name: "Spatial Boost" })).toBeNull()

    const result = await sharedAgent.act({
      steps: [
        { ref: "Magnetic App Dock", action: "setValue", args: ["Sonic Deck"] },
        { ref: "Spatial Boost", action: "setChecked", args: [true] },
        { ref: "Dynamic Island", action: "setVolume", args: [88] },
      ],
    })

    expect(result.ok, result.error?.message).toBe(true)
    expect(
      container.querySelector(".demo-dock-island")?.getAttribute("data-app")
    ).toBe("mixer")
    expect(
      screen.getByRole("switch", { name: "Spatial Boost" }).getAttribute("aria-checked")
    ).toBe("true")
    expect(screen.getAllByText(/88%/).length).toBeGreaterThanOrEqual(1)

    const deployResult = await sharedAgent.act({
      steps: [
        { ref: "Dynamic Island", action: "collapse" },
        { ref: "Promote Build", action: "press" },
      ],
    })
    expect(deployResult.ok, deployResult.error?.message).toBe(true)
    await waitFor(() => {
      const stage = container
        .querySelector(".island-deploy-fill")
        ?.getAttribute("data-stage")
      expect(stage, JSON.stringify(deployResult)).toBe("2")
      expect(screen.getByText(/Deploy: Verify/)).toBeTruthy()
    })
  })

  test("data-agent-confirm gates Emergency Lockout inside collapsed Sentinel mode", async () => {
    approveConfirm = false
    const { container } = render(<Demo agent={sharedAgent} />)

    expect(screen.queryByRole("button", { name: "Emergency Lockout" })).toBeNull()

    const refused = await sharedAgent.act({
      steps: [{ ref: "Emergency Lockout", action: "press" }],
    })
    expect(refused.ok).toBe(false)
    expect(refused.error?.message).toMatch(/said no|Needs a person/i)
    expect(
      container.querySelector(".demo-dock-island")?.hasAttribute("data-locked")
    ).toBe(false)

    approveConfirm = true
    const approved = await sharedAgent.act({
      steps: [{ ref: "Emergency Lockout", action: "press" }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    await waitFor(() => {
      expect(
        container.querySelector(".demo-dock-island")?.hasAttribute("data-locked")
      ).toBe(true)
    })
    expect(screen.getByText("KERNEL LOCKOUT ENGAGED")).toBeTruthy()

    const restored = await sharedAgent.act({
      steps: [{ ref: "Restore Access", action: "press" }],
    })
    expect(restored.ok, restored.error?.message).toBe(true)
    await waitFor(() => {
      expect(
        container.querySelector(".demo-dock-island")?.hasAttribute("data-locked")
      ).toBe(false)
    })
  })

  test("human keyboard interaction flips RTL Layout and controls Dynamic Island", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const rtlSwitch = screen.getByRole("switch", { name: "RTL Layout" })
    rtlSwitch.focus()
    await user.keyboard(" ")
    expect(
      container.querySelector(".demo-dock-island")?.getAttribute("dir")
    ).toBe("rtl")

    const eqTab = screen.getByRole("tab", { name: "Equalizer" })
    await user.click(eqTab)
    expect(eqTab.getAttribute("aria-selected")).toBe("true")

    const upBtn = screen.getByRole("button", { name: "Increase Island Volume" })
    await user.click(upBtn)
    expect(screen.getAllByText(/72%/).length).toBeGreaterThanOrEqual(1)

    const spotlightTrigger = screen.getByRole("button", {
      name: /Spotlight Search/,
    })
    await user.click(spotlightTrigger)
    expect(screen.getByRole("dialog", { name: "Spotlight Search" })).toBeTruthy()
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("dialog", { name: "Spotlight Search" })).toBeNull()
  })

  test("renders cleanly without an external agent prop", () => {
    render(<Demo />)
    expect(screen.getByRole("toolbar", { name: "Magnetic App Dock" })).toBeTruthy()
    expect(screen.getByRole("region", { name: "Dynamic Island" })).toBeTruthy()
  })
})
