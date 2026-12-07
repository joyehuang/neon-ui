import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { segmentedControl } from "@ui-sdk/core/segmented-control"
import { slider } from "@ui-sdk/core/slider"
import { tabs } from "@ui-sdk/core/tabs"
import { checkDirection } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { PARITY_AGENT_STEPS } from "./data"
import { Demo, meta } from "./index"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

const sharedAgent = createAgent()

afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

describe("57-agent-zero-to-rtl · Mirror Chamber", () => {
  test("exports required A10 gallery metadata", () => {
    expect(meta.id).toBe("57-agent-zero-to-rtl")
    expect(meta.number).toBe("A10")
    expect(meta.title).toBe("Mirror Chamber · Zero-Provider RTL")
    expect(meta.uiSdkBehaviors).toEqual([
      "Zero-Provider RTL",
      "Tabs",
      "Slider",
      "SegmentedControl",
      "Popover",
      "Switch",
      "createAgent",
    ])
  })

  test("core primitives pass checkDirection for native LTR/RTL mirroring", async () => {
    await checkDirection(
      tabs,
      { defaultValue: "overview" },
      `<root><list aria-label="Chamber View"><tab value="overview">Overview</tab><tab value="typography">Typography</tab><tab value="motion">Motion</tab></list></root>`
    )
    await checkDirection(
      slider,
      { defaultValue: 50, min: 0, max: 100, step: 5 },
      `<root><control><track><indicator></indicator><thumb><thumb-input aria-label="Spatial Exposure"></thumb-input></thumb></track></control></root>`
    )
    await checkDirection(
      segmentedControl,
      { defaultValue: "compact" },
      `<root aria-label="Layout Rhythm"><indicator></indicator><item value="compact">Compact</item><item value="balanced">Balanced</item><item value="editorial">Editorial</item></root>`
    )
  })

  test("mirrors ArrowRight and ArrowLeft across Tabs, Slider, and SegmentedControl with zero providers", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const chamber = screen.getByRole("region", {
      name: "Zero-Provider RTL Mirror Chamber",
    })
    expect(chamber.getAttribute("dir")).toBe("ltr")

    const overviewTab = screen.getByRole("tab", { name: "Overview" })
    const typographyTab = screen.getByRole("tab", { name: "Typography" })
    const motionTab = screen.getByRole("tab", { name: "Motion" })

    overviewTab.focus()
    await user.keyboard("{ArrowRight}")
    expect(typographyTab.getAttribute("aria-selected")).toBe("true")
    await user.keyboard("{ArrowLeft}")
    expect(overviewTab.getAttribute("aria-selected")).toBe("true")

    const exposureSlider = screen.getByRole("slider", {
      name: "Spatial Exposure",
    }) as HTMLInputElement
    expect(Number(exposureSlider.value)).toBe(35)
    exposureSlider.focus()
    await user.keyboard("{ArrowRight}")
    expect(Number(exposureSlider.value)).toBe(40)
    await user.keyboard("{ArrowLeft}")
    expect(Number(exposureSlider.value)).toBe(35)

    const compactRadio = screen.getByRole("radio", { name: "Compact" })
    const balancedRadio = screen.getByRole("radio", { name: "Balanced" })
    const editorialRadio = screen.getByRole("radio", { name: "Editorial" })
    compactRadio.focus()
    await user.keyboard("{ArrowRight}")
    expect(balancedRadio.getAttribute("aria-checked")).toBe("true")
    await user.keyboard("{ArrowLeft}")
    expect(compactRadio.getAttribute("aria-checked")).toBe("true")

    const axisBtn = screen.getByRole("button", { name: /Mirror Axis/i })
    await user.click(axisBtn)
    expect(chamber.getAttribute("dir")).toBe("rtl")
    expect(screen.getByText('<section dir="rtl">')).toBeTruthy()

    overviewTab.focus()
    await user.keyboard("{ArrowLeft}")
    expect(typographyTab.getAttribute("aria-selected")).toBe("true")
    await user.keyboard("{ArrowRight}")
    expect(overviewTab.getAttribute("aria-selected")).toBe("true")
    await user.keyboard("{ArrowRight}")
    expect(motionTab.getAttribute("aria-selected")).toBe("true")

    exposureSlider.focus()
    await user.keyboard("{ArrowLeft}")
    expect(Number(exposureSlider.value)).toBe(40)
    await user.keyboard("{ArrowRight}")
    expect(Number(exposureSlider.value)).toBe(35)

    compactRadio.focus()
    await user.keyboard("{ArrowLeft}")
    expect(balancedRadio.getAttribute("aria-checked")).toBe("true")
    await user.keyboard("{ArrowRight}")
    expect(compactRadio.getAttribute("aria-checked")).toBe("true")
    await user.keyboard("{ArrowRight}")
    expect(editorialRadio.getAttribute("aria-checked")).toBe("true")
  })

  test("toggles Auto-Mirror Layout switch and opens Inspector popover in both LTR and RTL", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const autoMirrorSwitch = screen.getByRole("switch", {
      name: "Auto-Mirror Layout",
    })
    expect(autoMirrorSwitch.getAttribute("aria-checked")).toBe("false")
    autoMirrorSwitch.focus()
    await user.keyboard(" ")
    expect(autoMirrorSwitch.getAttribute("aria-checked")).toBe("true")

    const inspectorBtn = screen.getByRole("button", { name: "Inspector" })
    await user.click(inspectorBtn)
    const ltrDialog = await screen.findByRole("dialog", { name: "Inspector" })
    expect(ltrDialog.getAttribute("data-side")).toBe("bottom")
    expect(ltrDialog.getAttribute("data-align")).toBe("start")
    expect(ltrDialog.textContent).toContain("Left Edge Anchored")

    await user.click(screen.getByRole("button", { name: "Close Inspector" }))
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Inspector" })).toBeNull()
    })

    await user.click(screen.getByRole("button", { name: /Mirror Axis/i }))
    await user.click(inspectorBtn)
    const rtlDialog = await screen.findByRole("dialog", { name: "Inspector" })
    expect(rtlDialog.getAttribute("data-side")).toBe("bottom")
    expect(rtlDialog.getAttribute("data-align")).toBe("start")
    expect(rtlDialog.textContent).toContain("Right Edge Anchored")

    await user.keyboard("{Escape}")
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Inspector" })).toBeNull()
    })
  })

  test("runs byte-identical agent.act() script cleanly in both dir=ltr and dir=rtl", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const chamber = screen.getByRole("region", {
      name: "Zero-Provider RTL Mirror Chamber",
    })
    expect(chamber.getAttribute("dir")).toBe("ltr")

    const ltrResult = await sharedAgent.act({
      steps: [...PARITY_AGENT_STEPS],
    })
    expect(ltrResult.ok, ltrResult.error?.message).toBe(true)
    expect(
      screen.getByRole("tab", { name: "Typography" }).getAttribute("aria-selected")
    ).toBe("true")
    expect(
      Number(
        (
          screen.getByRole("slider", {
            name: "Spatial Exposure",
          }) as HTMLInputElement
        ).value
      )
    ).toBe(75)
    expect(
      screen.getByRole("radio", { name: "Editorial" }).getAttribute("aria-checked")
    ).toBe("true")
    expect(
      screen
        .getByRole("switch", { name: "Auto-Mirror Layout" })
        .getAttribute("aria-checked")
    ).toBe("true")

    await user.click(screen.getByRole("button", { name: "Reset Lab" }))
    await user.click(screen.getByRole("button", { name: /Mirror Axis/i }))
    expect(chamber.getAttribute("dir")).toBe("rtl")

    const rtlResult = await sharedAgent.act({
      steps: [...PARITY_AGENT_STEPS],
    })
    expect(rtlResult.ok, rtlResult.error?.message).toBe(true)
    expect(
      screen.getByRole("tab", { name: "Typography" }).getAttribute("aria-selected")
    ).toBe("true")
    expect(
      Number(
        (
          screen.getByRole("slider", {
            name: "Spatial Exposure",
          }) as HTMLInputElement
        ).value
      )
    ).toBe(75)
    expect(
      screen.getByRole("radio", { name: "Editorial" }).getAttribute("aria-checked")
    ).toBe("true")
    expect(
      screen
        .getByRole("switch", { name: "Auto-Mirror Layout" })
        .getAttribute("aria-checked")
    ).toBe("true")
  })

  test("Verify Agent Parity (LTR + RTL) button verifies both axes and lights up parity banner", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    await user.click(
      screen.getByRole("button", { name: "Verify Agent Parity (LTR + RTL)" })
    )

    await waitFor(
      () => {
        expect(
          screen.getByText("100% LTR + RTL PARITY VERIFIED · 0 PROVIDERS")
        ).toBeTruthy()
      },
      { timeout: 3000 }
    )

    const chamber = screen.getByRole("region", {
      name: "Zero-Provider RTL Mirror Chamber",
    })
    expect(chamber.getAttribute("dir")).toBe("rtl")
  })

  test("Play Demo starts choreography and Stop Demo halts cleanly", async () => {
    vi.useFakeTimers()
    render(<Demo agent={sharedAgent} />)

    const playBtn = screen.getByRole("button", { name: "Play Demo" })
    fireEvent.click(playBtn)

    const stopBtn = screen.getByRole("button", { name: "Stop Demo" })
    expect(stopBtn).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })

    fireEvent.click(stopBtn)
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    const chamber = screen.getByRole("region", {
      name: "Zero-Provider RTL Mirror Chamber",
    })
    const dirWhenStopped = chamber.getAttribute("dir")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(9000)
    })

    expect(chamber.getAttribute("dir")).toBe(dirWhenStopped)
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
  })

  test("Play Demo cleanly resets Tabs and SegmentedControl DOM state at Step 05 in RTL", async () => {
    vi.useFakeTimers()
    render(<Demo agent={sharedAgent} />)

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))

    for (let i = 0; i < 60; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100)
      })
      if (screen.queryByText("05 · Reset Baseline Inside RTL")) break
    }

    expect(screen.getByText("05 · Reset Baseline Inside RTL")).toBeTruthy()

    const attrBadge = document.querySelector(".mc-attr-badge")!
    const axisBtn = document.querySelector(".mc-axis-btn")!
    const sides = document.querySelectorAll(".mc-axis-side")

    expect(attrBadge.getAttribute("data-dir")).toBe("rtl")
    expect(axisBtn.getAttribute("data-dir")).toBe("rtl")
    expect(sides[0]?.hasAttribute("data-active")).toBe(false)
    expect(sides[1]?.hasAttribute("data-active")).toBe(true)
    expect(screen.getByRole("tab", { name: "Overview" }).getAttribute("aria-selected")).toBe("true")
    expect(screen.getByRole("tab", { name: "Typography" }).getAttribute("aria-selected")).toBe("false")
    expect(screen.getByRole("radio", { name: "Compact" }).getAttribute("aria-checked")).toBe("true")
    expect(screen.getByRole("radio", { name: "Editorial" }).getAttribute("aria-checked")).toBe("false")

    const chamber = screen.getByRole("region", {
      name: "Zero-Provider RTL Mirror Chamber",
    })
    expect(
      chamber.querySelector(".mc-chamber-chip")?.getAttribute("dir")
    ).toBe("ltr")
    expect(
      chamber.querySelector(".mc-metric-tag")?.getAttribute("dir")
    ).toBe("ltr")
    expect(
      chamber.querySelector(".mc-seg-meta")?.getAttribute("dir")
    ).toBe("ltr")
    expect(
      chamber.querySelector(".mc-popover-label bdi")?.getAttribute("dir")
    ).toBe("ltr")
    expect(
      chamber.querySelector(".mc-panel-summary bdi")?.getAttribute("dir")
    ).toBe("ltr")
    expect(
      chamber.querySelector(".mc-module-hint bdi")?.getAttribute("dir")
    ).toBe("ltr")

    fireEvent.click(screen.getByRole("button", { name: "Stop Demo" }))
  })

  test("agent.snapshot() lists every interactive control with a non-empty label", () => {
    render(<Demo agent={sharedAgent} />)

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
      "Chamber View",
      "Spatial Exposure",
      "Layout Rhythm",
      "Auto-Mirror Layout",
      "Inspector",
      "Verify Agent Parity (LTR + RTL)",
      "Play Demo",
      "Reset Lab",
    ]) {
      expect(labels, `${expected} missing from agent.snapshot()`).toContain(
        expected
      )
    }

    expect(labels.some((label) => label?.includes("Mirror Axis"))).toBe(true)

    const byLabel = (name: string) =>
      components.find((entry) => entry.label === name)
    expect(byLabel("Chamber View")?.actions).toContain("setValue")
    expect(byLabel("Spatial Exposure")?.actions).toContain("setValue")
    expect(byLabel("Layout Rhythm")?.actions).toContain("setValue")
    expect(byLabel("Auto-Mirror Layout")?.actions).toContain("setChecked")
    expect(byLabel("Inspector")?.actions).toContain("setOpen")
    expect(byLabel("Play Demo")?.actions).toContain("press")
    expect(byLabel("Verify Agent Parity (LTR + RTL)")?.actions).toContain(
      "press"
    )
  })

  test("re-measures TabsIndicator and SegmentedControlIndicator when native dir flips without changing value", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const chamber = screen.getByRole("region", {
      name: "Zero-Provider RTL Mirror Chamber",
    })
    const tabsList = screen.getByRole("tablist", { name: "Chamber View" })
    const overviewTab = screen.getByRole("tab", { name: "Overview" })
    const segRoot = chamber.querySelector<HTMLElement>(
      '[data-slot="segmented-control"]'
    )!
    const compactItem = screen.getByRole("radio", { name: "Compact" })
    const sliderIndicator = chamber.querySelector<HTMLElement>(
      '[data-slot="slider-indicator"]'
    )!

    const mockBox = (
      el: HTMLElement,
      getBox: () => { left: number; width: number; height: number }
    ) => {
      vi.spyOn(el, "getBoundingClientRect").mockImplementation(() => {
        const { left, width, height } = getBox()
        return {
          left,
          top: 0,
          right: left + width,
          bottom: height,
          width,
          height,
          x: left,
          y: 0,
          toJSON: () => ({}),
        } as DOMRect
      })
      Object.defineProperty(el, "offsetLeft", {
        configurable: true,
        get: () => getBox().left,
      })
      Object.defineProperty(el, "offsetWidth", {
        configurable: true,
        get: () => getBox().width,
      })
      Object.defineProperty(el, "offsetHeight", {
        configurable: true,
        get: () => getBox().height,
      })
      Object.defineProperty(el, "clientWidth", {
        configurable: true,
        get: () => getBox().width,
      })
      Object.defineProperty(el, "clientHeight", {
        configurable: true,
        get: () => getBox().height,
      })
    }

    mockBox(tabsList, () => ({ left: 0, width: 308, height: 38 }))
    mockBox(overviewTab, () =>
      chamber.getAttribute("dir") === "rtl"
        ? { left: 204, width: 100, height: 32 }
        : { left: 4, width: 100, height: 32 }
    )
    mockBox(segRoot, () => ({ left: 0, width: 308, height: 38 }))
    mockBox(compactItem, () =>
      chamber.getAttribute("dir") === "rtl"
        ? { left: 204, width: 100, height: 32 }
        : { left: 4, width: 100, height: 32 }
    )

    expect(sliderIndicator.style.insetInlineStart).toBe("0%")

    await user.click(screen.getByRole("button", { name: /Mirror Axis/i }))
    expect(chamber.getAttribute("dir")).toBe("rtl")

    await waitFor(() => {
      const tabsIndicator = chamber.querySelector<HTMLElement>(
        '[data-slot="tabs-indicator"]'
      )!
      const segIndicator = chamber.querySelector<HTMLElement>(
        '[data-slot="segmented-control-indicator"]'
      )!
      expect(tabsIndicator.style.getPropertyValue("--active-tab-left")).toBe(
        "204px"
      )
      expect(
        segIndicator.style.getPropertyValue("--segmented-control-indicator-left")
      ).toBe("204px")
    })

    await user.click(screen.getByRole("button", { name: /Mirror Axis/i }))
    expect(chamber.getAttribute("dir")).toBe("ltr")

    await waitFor(() => {
      const tabsIndicator = chamber.querySelector<HTMLElement>(
        '[data-slot="tabs-indicator"]'
      )!
      const segIndicator = chamber.querySelector<HTMLElement>(
        '[data-slot="segmented-control-indicator"]'
      )!
      expect(tabsIndicator.style.getPropertyValue("--active-tab-left")).toBe(
        "4px"
      )
      expect(
        segIndicator.style.getPropertyValue("--segmented-control-indicator-left")
      ).toBe("4px")
    })
  })
})
