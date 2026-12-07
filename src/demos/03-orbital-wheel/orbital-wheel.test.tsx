import { act, fireEvent, render, screen } from "@testing-library/react"
import {
  checkDirection,
  checkPattern,
  checkServer,
  mount,
  settle,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { stageChanges } from "@ui-sdk/react/history"
import { describe, expect, test, vi } from "vitest"
import { Demo, meta } from "./index"
import { igniteTrigger } from "./primitives/ignite-trigger"
import { orbitalWheel } from "./primitives/orbital-wheel"
import { plasmaPad } from "./primitives/plasma-pad"

let approveConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const WHEEL_ITEMS = [
  { value: "nebula-pulse", label: "Nebula Pulse" },
  { value: "solar-corona", label: "Solar Corona" },
  { value: "locked-mode", label: "Locked Mode", disabled: true },
  { value: "void-singularity", label: "Void Singularity" },
]

const WHEEL_MARKUP = `
  <root aria-label="Shader Mode">
    <item value="nebula-pulse">Nebula Pulse</item>
    <item value="solar-corona">Solar Corona</item>
    <item value="locked-mode" disabled="true">Locked Mode</item>
    <item value="void-singularity">Void Singularity</item>
  </root>
`

const HORIZONTAL_WHEEL_MARKUP = `
  <root aria-label="Shader Strip">
    <item value="a">Alpha</item>
    <item value="b">Beta</item>
    <item value="c">Gamma</item>
  </root>
`

const PAD_MARKUP = `
  <root aria-label="XY Plasma Field">
    <surface>
      <thumb aria-label="XY Plasma Field"></thumb>
    </surface>
  </root>
`

const IGNITE_MARKUP = `
  <root aria-label="Overdrive Core Ignition">
    <ring></ring>
    Hold to Ignite
  </root>
`

describe("orbitalWheel primitive", () => {
  test("supports arrow navigation, Home/End, typeahead, click, disabled skip, and cancel", async () => {
    const view = mount(
      orbitalWheel,
      { items: WHEEL_ITEMS, defaultValue: "nebula-pulse" },
      WHEEL_MARKUP
    )
    try {
      const options = Array.from(view.root.querySelectorAll('[role="option"]'))
      expect(options).toHaveLength(4)
      expect(options.filter((el) => el.getAttribute("tabindex") === "0")).toHaveLength(1)
      expect(view.part("item", "nebula-pulse")?.getAttribute("aria-selected")).toBe("true")

      await view.keys("Tab")
      expect(document.activeElement).toBe(view.part("item", "nebula-pulse"))

      await view.keys("ArrowDown")
      expect(view.state.value).toBe("solar-corona")
      expect(view.part("item", "solar-corona")?.getAttribute("aria-selected")).toBe("true")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "list-navigation",
        source: "keyboard",
      })

      await view.keys("ArrowDown")
      expect(view.state.value).toBe("void-singularity")

      await view.keys("Home")
      expect(view.state.value).toBe("nebula-pulse")

      await view.keys("End")
      expect(view.state.value).toBe("void-singularity")

      await view.type("s")
      expect(view.state.value).toBe("solar-corona")

      await view.click(view.part("item", "nebula-pulse")!)
      expect(view.state.value).toBe("nebula-pulse")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "item-press",
        source: "mouse",
      })

      expect(view.api.setValue("locked-mode")).toBe(false)
      expect(() => view.api.setValue("nonexistent")).toThrow('Unknown wheel item "nonexistent"')

      await checkPattern(view.root, "listbox")
    } finally {
      view.unmount()
    }
  })

  test("cancel() prevents selection change", async () => {
    const onValueChange = vi.fn((_next, details) => details.cancel())
    const view = mount(
      orbitalWheel,
      { items: WHEEL_ITEMS, defaultValue: "nebula-pulse", onValueChange },
      WHEEL_MARKUP
    )
    try {
      await view.click(view.part("item", "solar-corona")!)
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(view.state.value).toBe("nebula-pulse")
    } finally {
      view.unmount()
    }
  })

  test("bindScrollPicker writes --picker-offset onto rendered options", async () => {
    const view = mount(
      orbitalWheel,
      { items: WHEEL_ITEMS, defaultValue: "nebula-pulse" },
      WHEEL_MARKUP
    )
    try {
      await view.settle()
      const first = view.part("item", "nebula-pulse")!
      expect(first.style.getPropertyValue("--picker-offset")).not.toBe("")
    } finally {
      view.unmount()
    }
  })

  test("passes checkServer and checkDirection in horizontal orientation", async () => {
    const html = checkServer(
      orbitalWheel,
      { items: WHEEL_ITEMS, defaultValue: "nebula-pulse" },
      WHEEL_MARKUP
    )
    expect(html).toContain('role="listbox"')
    expect(html).toContain('role="option"')
    expect(html).toContain('aria-selected="true"')

    await checkDirection(
      orbitalWheel,
      { orientation: "horizontal", defaultValue: "b" },
      HORIZONTAL_WHEEL_MARKUP
    )
  })

  test("drum pointer drag updates scroll/selection and cleans up data-dragging on pointerup and pointercancel", async () => {
    const view = mount(
      orbitalWheel,
      { items: WHEEL_ITEMS, defaultValue: "nebula-pulse" },
      WHEEL_MARKUP
    )
    try {
      const list = view.root
      Object.defineProperty(list, "clientHeight", { value: 224, configurable: true })
      Object.defineProperty(list, "scrollHeight", { value: 356, configurable: true })
      list.getBoundingClientRect = () =>
        new DOMRect(0, 0, 200, 224)
      const options = Array.from(list.querySelectorAll<HTMLElement>('[role="option"]'))
      options.forEach((opt, index) => {
        opt.getBoundingClientRect = () =>
          new DOMRect(0, 90 + index * 44 - list.scrollTop, 200, 44)
      })
      list.scrollTo = ((opts?: ScrollToOptions | number, y?: number) => {
        if (typeof opts === "object" && opts !== null && typeof opts.top === "number") {
          list.scrollTop = opts.top
        } else if (typeof y === "number") {
          list.scrollTop = y
        }
      }) as typeof list.scrollTo

      fireEvent(
        list,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 40,
          clientY: 160,
          pointerId: 31,
          pointerType: "touch",
          isPrimary: true,
        })
      )
      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 40,
          clientY: 112,
          pointerId: 31,
          pointerType: "touch",
          isPrimary: true,
        })
      )
      expect(list.hasAttribute("data-dragging")).toBe(true)
      expect(list.scrollTop).toBe(48)

      fireEvent(
        document,
        new PointerEvent("pointerup", {
          bubbles: true,
          button: 0,
          buttons: 0,
          clientX: 40,
          clientY: 112,
          pointerId: 31,
          pointerType: "touch",
          isPrimary: true,
        })
      )
      await view.settle()
      expect(list.hasAttribute("data-dragging")).toBe(false)
      expect(view.state.value).toBe("solar-corona")

      fireEvent(
        list,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 40,
          clientY: 160,
          pointerId: 32,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 40,
          clientY: 120,
          pointerId: 32,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      expect(list.hasAttribute("data-dragging")).toBe(true)

      fireEvent(
        document,
        new PointerEvent("pointercancel", {
          bubbles: true,
          pointerId: 32,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()
      expect(list.hasAttribute("data-dragging")).toBe(false)
    } finally {
      view.unmount()
    }
  })
})

describe("plasmaPad primitive", () => {
  test("moves in 2D with arrow keys, Shift acceleration, PageUp/PageDown, Home/End, and pointer drag", async () => {
    const onValueCommit = vi.fn()
    const view = mount(
      plasmaPad,
      { defaultValue: { x: 50, y: 50 }, onValueCommit },
      PAD_MARKUP
    )
    try {
      const thumb = view.part("thumb")!
      const surface = view.part("surface")!
      expect(thumb.getAttribute("role")).toBe("slider")
      expect(thumb.getAttribute("aria-valuetext")).toBe("Distortion 50%, Gravity 50%")

      await view.keys("Tab", "ArrowRight", "ArrowUp")
      expect(view.state.value).toEqual({ x: 51, y: 51 })
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "step-key",
        source: "keyboard",
      })

      await view.keys("Shift+ArrowRight", "Shift+ArrowDown")
      expect(view.state.value).toEqual({ x: 61, y: 41 })

      await view.keys("PageUp", "Home")
      expect(view.state.value).toEqual({ x: 0, y: 51 })

      await view.keys("End", "PageDown")
      expect(view.state.value).toEqual({ x: 100, y: 41 })

      vi.spyOn(surface, "getBoundingClientRect").mockReturnValue({
        left: 0,
        top: 0,
        right: 200,
        bottom: 200,
        width: 200,
        height: 200,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      })

      await view.drag(surface, { by: { x: 60, y: -40 } })

      expect(view.state.value).toEqual({ x: 80, y: 70 })
      expect(surface.style.getPropertyValue("--area-x")).toBe("0.8")
      expect(surface.style.getPropertyValue("--area-y")).toBe("0.7")
      expect(onValueCommit).toHaveBeenCalled()

      expect(view.api.center()).toBe(true)
      expect(view.state.value).toEqual({ x: 50, y: 50 })

      expect(view.api.setPoint(25, 75)).toBe(true)
      expect(view.state.value).toEqual({ x: 25, y: 75 })

      expect(() =>
        view.api.setValue({ x: Number.NaN, y: 10 })
      ).toThrow("Expected { x, y } numeric coordinates.")
    } finally {
      view.unmount()
    }
  })

  test("passes checkServer and checkDirection (RTL)", async () => {
    const html = checkServer(
      plasmaPad,
      { defaultValue: { x: 40, y: 60 } },
      PAD_MARKUP
    )
    expect(html).toContain('role="slider"')
    expect(html).toContain('aria-valuetext="Distortion 40%, Gravity 60%"')

    await checkDirection(plasmaPad, { defaultValue: { x: 50, y: 50 } }, PAD_MARKUP)
  })

  test("XY pad tracks pointer drag outside pad bounds, clamps to 0..100, and clears dragging on pointerup and pointercancel", async () => {
    const view = mount(
      plasmaPad,
      { defaultValue: { x: 50, y: 50 } },
      PAD_MARKUP
    )
    try {
      const surface = view.part("surface")!
      const thumb = view.part("thumb")!
      vi.spyOn(surface, "getBoundingClientRect").mockReturnValue({
        left: 100,
        top: 100,
        right: 300,
        bottom: 300,
        width: 200,
        height: 200,
        x: 100,
        y: 100,
        toJSON: () => ({}),
      })

      fireEvent(
        surface,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 200,
          clientY: 200,
          pointerId: 41,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      expect(surface.hasAttribute("data-dragging")).toBe(true)
      expect(thumb.hasAttribute("data-dragging")).toBe(true)

      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 460,
          clientY: 20,
          pointerId: 41,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()
      expect(view.state.value).toEqual({ x: 100, y: 100 })

      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 20,
          clientY: 420,
          pointerId: 41,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()
      expect(view.state.value).toEqual({ x: 0, y: 0 })

      fireEvent(
        document,
        new PointerEvent("pointerup", {
          bubbles: true,
          button: 0,
          buttons: 0,
          clientX: 20,
          clientY: 420,
          pointerId: 41,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()
      expect(surface.hasAttribute("data-dragging")).toBe(false)
      expect(thumb.hasAttribute("data-dragging")).toBe(false)

      fireEvent(
        surface,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 250,
          clientY: 150,
          pointerId: 42,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      expect(surface.hasAttribute("data-dragging")).toBe(true)
      expect(view.state.value).toEqual({ x: 75, y: 75 })

      fireEvent(
        document,
        new PointerEvent("pointercancel", {
          bubbles: true,
          pointerId: 42,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()
      expect(surface.hasAttribute("data-dragging")).toBe(false)
    } finally {
      view.unmount()
    }
  })
})

describe("igniteTrigger primitive", () => {
  test("short press hints without igniting, full pointer & keyboard hold ignites, Escape cancels", () => {
    vi.useFakeTimers()
    const onIgnite = vi.fn()
    const view = mount(
      igniteTrigger,
      { delay: 400, onIgnite },
      IGNITE_MARKUP
    )
    try {
      const btn = view.root

      fireEvent(
        btn,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          clientX: 10,
          clientY: 10,
          pointerId: 1,
          pointerType: "mouse",
        })
      )
      expect(btn.hasAttribute("data-holding")).toBe(true)
      vi.advanceTimersByTime(150)
      fireEvent(
        btn,
        new PointerEvent("pointerup", {
          bubbles: true,
          clientX: 10,
          clientY: 10,
          pointerId: 1,
          pointerType: "mouse",
        })
      )
      expect(view.state.active).toBe(false)
      expect(onIgnite).not.toHaveBeenCalled()
      expect(btn.getAttribute("data-hint")).toBe("hold")

      fireEvent(
        btn,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          clientX: 10,
          clientY: 10,
          pointerId: 2,
          pointerType: "mouse",
        })
      )
      vi.advanceTimersByTime(200)
      fireEvent.keyDown(btn, { key: "Escape" })
      fireEvent(
        btn,
        new PointerEvent("pointerup", {
          bubbles: true,
          clientX: 10,
          clientY: 10,
          pointerId: 2,
          pointerType: "mouse",
        })
      )
      vi.advanceTimersByTime(300)
      expect(view.state.active).toBe(false)
      expect(onIgnite).not.toHaveBeenCalled()

      fireEvent(
        btn,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          clientX: 10,
          clientY: 10,
          pointerId: 3,
          pointerType: "mouse",
        })
      )
      vi.advanceTimersByTime(420)
      expect(view.state.active).toBe(true)
      expect(view.state.ignitions).toBe(1)
      expect(btn.getAttribute("aria-pressed")).toBe("true")
      expect(btn.style.getPropertyValue("--hold-progress")).toBe("1.0000")
      expect(onIgnite).toHaveBeenCalledTimes(1)
      expect(view.changes.at(-1)).toMatchObject({
        key: "active",
        reason: "hold-complete",
      })
      fireEvent(
        btn,
        new PointerEvent("pointerup", {
          bubbles: true,
          clientX: 10,
          clientY: 10,
          pointerId: 3,
          pointerType: "mouse",
        })
      )

      expect(view.api.coolDown()).toBe(true)
      expect(view.state.active).toBe(false)

      btn.focus()
      fireEvent.keyDown(btn, { key: " " })
      vi.advanceTimersByTime(420)
      expect(view.state.active).toBe(true)
      expect(view.state.ignitions).toBe(2)
      fireEvent.keyUp(btn, { key: " " })
      vi.advanceTimersByTime(1000)
    } finally {
      view.unmount()
      vi.useRealTimers()
    }
  })

  test("passes checkServer", () => {
    const html = checkServer(igniteTrigger, { delay: 900 }, IGNITE_MARKUP)
    expect(html).toContain('role="button"')
    expect(html).toContain('aria-pressed="false"')
  })

  test("pointercancel clears holding state and progress without getting stuck", () => {
    vi.useFakeTimers()
    const onIgnite = vi.fn()
    const view = mount(
      igniteTrigger,
      { delay: 400, onIgnite },
      IGNITE_MARKUP
    )
    try {
      const btn = view.root
      fireEvent(
        btn,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 20,
          clientY: 20,
          pointerId: 51,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      expect(btn.hasAttribute("data-holding")).toBe(true)
      expect(btn.hasAttribute("data-charging")).toBe(true)

      vi.advanceTimersByTime(180)
      fireEvent(
        document,
        new PointerEvent("pointercancel", {
          bubbles: true,
          pointerId: 51,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      expect(btn.hasAttribute("data-holding")).toBe(false)
      expect(btn.hasAttribute("data-charging")).toBe(false)
      expect(btn.style.getPropertyValue("--hold-progress")).toBe("0.0000")

      vi.advanceTimersByTime(400)
      expect(view.state.active).toBe(false)
      expect(onIgnite).not.toHaveBeenCalled()
    } finally {
      view.unmount()
      vi.useRealTimers()
    }
  })
})

describe("Demo 03 Orbital Wheel & Agent Bridge", () => {
  test("exports required metadata", () => {
    expect(meta.id).toBe("03-orbital-wheel")
    expect(meta.number).toBe("03")
    expect(meta.uiSdkBehaviors).toEqual([
      "bindScrollPicker",
      "createArea",
      "bindHold",
    ])
  })

  test("agent.snapshot lists every named control cleanly and hides Arena strip", () => {
    render(<Demo agent={sharedAgent} />)

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`
      ).toBeTruthy()
      expect(entry.actions.length > 0 || entry.disabled).toBe(true)
    }

    const labels = components.map((entry) => entry.label)
    for (const expected of [
      "Shader Mode",
      "Harmonic Scale",
      "XY Plasma Field",
      "Overdrive Core Ignition",
      "Orbit Drift",
      "Cool Down Reactor",
      "Reset Console",
    ]) {
      expect(labels, `${expected} missing from snapshot`).toContain(expected)
    }

    expect(labels).not.toContain("Stage AI Preset: Hyper Prism")
    expect(labels).not.toContain("Agent: Solar Corona + XY Macro")

    const shaderEntry = components.find((c) => c.label === "Shader Mode")!
    expect(shaderEntry.actions).toContain("setValue")
    expect(shaderEntry.items?.length).toBeGreaterThanOrEqual(8)

    const padEntry = components.find((c) => c.label === "XY Plasma Field")!
    expect(padEntry.actions).toContain("setValue")

    const igniteEntry = components.find(
      (c) => c.label === "Overdrive Core Ignition"
    )!
    expect(igniteEntry.confirm).toContain("overdrive")
    expect(igniteEntry.actions).toContain("ignite")
  })

  test("agent.act mutates 3D wheels + XY pad atomically and enforces data-agent-confirm gate", async () => {
    approveConfirm = false
    render(<Demo agent={sharedAgent} />)
    await act(settle)

    const snap = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    const shaderItem = snap
      .find((c) => c.label === "Shader Mode")!
      .items!.find((i) => i.label === "Solar Corona")!
    const scaleItem = snap
      .find((c) => c.label === "Harmonic Scale")!
      .items!.find((i) => i.label === "Phrygian Dark")!

    const macroResult = await sharedAgent.act({
      steps: [
        { ref: "Shader Mode", action: "setValue", args: [shaderItem.label] },
        { ref: "Harmonic Scale", action: "setValue", args: [scaleItem.label] },
        { ref: "XY Plasma Field", action: "setValue", args: [{ x: 84, y: 78 }] },
        { ref: "Orbit Drift", action: "setChecked", args: [false] },
      ],
    })

    expect(macroResult.ok, macroResult.error?.message).toBe(true)
    expect(
      screen
        .getByRole("option", { name: "Solar Corona" })
        .getAttribute("aria-selected")
    ).toBe("true")
    expect(
      screen
        .getByRole("option", { name: "Phrygian Dark" })
        .getAttribute("aria-selected")
    ).toBe("true")
    expect(
      screen.getByRole("slider", { name: "XY Plasma Field" }).getAttribute("aria-valuetext")
    ).toBe("Distortion 84%, Gravity 78%")

    const blocked = await sharedAgent.act({
      steps: [{ ref: "Overdrive Core Ignition", action: "ignite" }],
    })
    expect(blocked.ok).toBe(false)
    expect(
      screen
        .getByRole("button", { name: "Overdrive Core Ignition" })
        .getAttribute("aria-pressed")
    ).toBe("false")

    approveConfirm = true
    const approved = await sharedAgent.act({
      steps: [{ ref: "Overdrive Core Ignition", action: "ignite" }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(
      screen
        .getByRole("button", { name: "Overdrive Core Ignition" })
        .getAttribute("aria-pressed")
    ).toBe("true")

    const cooled = await sharedAgent.act({
      steps: [{ ref: "Cool Down Reactor", action: "press" }],
    })
    await act(settle)
    expect(cooled.ok, cooled.error?.message).toBe(true)
    expect(
      screen
        .getByRole("button", { name: "Overdrive Core Ignition" })
        .getAttribute("aria-pressed")
    ).toBe("false")
  })

  test("stageChanges previews AI preset and reverts all controls cleanly", async () => {
    render(<Demo agent={sharedAgent} />)
    await act(settle)

    expect(
      screen
        .getByRole("option", { name: "Nebula Pulse" })
        .getAttribute("aria-selected")
    ).toBe("true")

    const staged = await stageChanges(sharedAgent, [
      { ref: "Shader Mode", value: "hyper-prism" },
      { ref: "Harmonic Scale", value: "lydian-drift" },
      { ref: "XY Plasma Field", value: { x: 74, y: 86 } },
    ])

    expect(staged.applied).toHaveLength(3)
    expect(
      screen
        .getByRole("option", { name: "Hyper Prism" })
        .getAttribute("aria-selected")
    ).toBe("true")
    expect(
      screen.getByRole("slider", { name: "XY Plasma Field" }).getAttribute("aria-valuetext")
    ).toBe("Distortion 74%, Gravity 86%")

    await staged.revert()

    expect(
      screen
        .getByRole("option", { name: "Nebula Pulse" })
        .getAttribute("aria-selected")
    ).toBe("true")
    expect(
      screen.getByRole("slider", { name: "XY Plasma Field" }).getAttribute("aria-valuetext")
    ).toBe("Distortion 50%, Gravity 50%")
  })

  test("standalone Demo without agent prop runs Arena stage & revert buttons", async () => {
    render(<Demo />)
    await act(settle)

    const stageBtn = screen.getByRole("button", {
      name: "Stage AI Preset: Hyper Prism",
    })
    fireEvent.click(stageBtn)

    const revertBtn = await screen.findByRole("button", {
      name: "Revert Changes",
    })
    expect(
      screen
        .getByRole("option", { name: "Hyper Prism" })
        .getAttribute("aria-selected")
    ).toBe("true")

    fireEvent.click(revertBtn)

    await vi.waitFor(() => {
      expect(
        screen
          .getByRole("option", { name: "Nebula Pulse" })
          .getAttribute("aria-selected")
      ).toBe("true")
    })

    fireEvent.click(stageBtn)
    await screen.findByRole("button", { name: "Revert Changes" })

    fireEvent.click(
      screen.getByRole("button", { name: "Agent: Solar Corona + XY Macro" })
    )
    await vi.waitFor(() => {
      expect(
        screen
          .getByRole("option", { name: "Solar Corona" })
          .getAttribute("aria-selected")
      ).toBe("true")
      expect(
        screen.queryByRole("button", { name: "Revert Changes" })
      ).toBeNull()
    })

    fireEvent.click(
      screen.getByRole("button", { name: "Agent: Void Singularity Macro" })
    )
    await vi.waitFor(() => {
      expect(
        screen
          .getByRole("option", { name: "Void Singularity" })
          .getAttribute("aria-selected")
      ).toBe("true")
      expect(
        screen
          .getByRole("slider", { name: "XY Plasma Field" })
          .getAttribute("aria-valuetext")
      ).toBe("Distortion 92%, Gravity 24%")
    })

    const confirmBtn = screen.getByRole("button", {
      name: "Agent: Ignite Overdrive (Confirm Gate)",
    })
    fireEvent.click(confirmBtn)
    const approveBtn = await screen.findByRole("button", {
      name: "Approve Ignition",
    })
    expect(confirmBtn.getAttribute("aria-disabled")).toBe("true")

    fireEvent.click(approveBtn)
    await vi.waitFor(() => {
      expect(
        screen
          .getByRole("button", { name: "Overdrive Core Ignition" })
          .getAttribute("aria-pressed")
      ).toBe("true")
    })

    const coolBtn = screen.getByRole("button", { name: "Cool Down Reactor" })
    coolBtn.focus()
    fireEvent.click(coolBtn)
    await vi.waitFor(() => {
      expect(coolBtn.getAttribute("aria-disabled")).toBe("true")
      expect(document.activeElement).toBe(coolBtn)
    })
  })
})
