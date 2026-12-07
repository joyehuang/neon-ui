import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import {
  analyzeColor,
  buildTonalRamp,
  DEMO_TRAP_HEX,
  interpolateOklchHex,
  solveAccessibleHex,
  SWISS_SWATCHES,
} from "./color-engine"
import { Demo, meta } from "./index"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

const sharedAgent = createAgent()

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("V04 Color Prism · color science engine", () => {
  test("exports exact gallery metadata contract", () => {
    expect(meta.id).toBe("41-viral-color-prism")
    expect(meta.number).toBe("V04")
    expect(meta.title).toBe("Color Prism · AAA Auto-Fix")
    expect(meta.uiSdkBehaviors).toEqual([
      "ColorPicker",
      "@ui-sdk/core/color",
      "Slider",
      "Button",
      "createAgent",
    ])
  })

  test("computes WCAG 2.1 contrast ratios and grades against paper and obsidian", () => {
    const trap = analyzeColor("#fbbf24")
    expect(trap.paperRatio).toBeCloseTo(1.67, 1)
    expect(trap.paperGrade).toBe("FAIL")
    expect(trap.obsidianRatio).toBeGreaterThan(10)
    expect(trap.obsidianGrade).toBe("AAA")
    expect(trap.optimalInk).toBe("#09090b")

    const demoTrap = analyzeColor(DEMO_TRAP_HEX)
    expect(demoTrap.paperRatio).toBeGreaterThan(2.0)
    expect(demoTrap.paperRatio).toBeLessThan(2.25)
    expect(demoTrap.paperGrade).toBe("FAIL")

    const cobalt = analyzeColor("#1d4ed8")
    expect(cobalt.paperRatio).toBeGreaterThan(6.5)
    expect(cobalt.paperGrade).toBe("AA")
    expect(cobalt.optimalInk).toBe("#ffffff")
  })

  test("solves hue-preserving WCAG AAA hexes on both paper and obsidian", () => {
    for (const swatch of SWISS_SWATCHES) {
      const paperFix = solveAccessibleHex(swatch.hex, "paper", 7.0)
      expect(paperFix.afterRatio).toBeGreaterThanOrEqual(7.0)
      expect(paperFix.hueDelta).toBeLessThan(12)
      expect(analyzeColor(paperFix.afterHex).paperGrade).toBe("AAA")

      const obsidianFix = solveAccessibleHex(swatch.hex, "obsidian", 7.0)
      expect(obsidianFix.afterRatio).toBeGreaterThanOrEqual(7.0)
      expect(analyzeColor(obsidianFix.afterHex).obsidianGrade).toBe("AAA")
    }

    const demoFix = solveAccessibleHex(DEMO_TRAP_HEX, "paper", 7.0)
    expect(demoFix.alreadyCompliant).toBe(false)
    expect(demoFix.afterRatio).toBeGreaterThanOrEqual(7.2)
    expect(demoFix.deltaE).toBeGreaterThan(0.1)
  })

  test("generates 9 perceptual OKLCH tonal steps and smooth OKLCH interpolation", () => {
    const ramp = buildTonalRamp("#ff4d00")
    expect(ramp).toHaveLength(9)
    expect(ramp.map((step) => step.step)).toEqual([
      100, 200, 300, 400, 500, 600, 700, 800, 900,
    ])
    for (let i = 1; i < ramp.length; i += 1) {
      expect(ramp[i].lightness).toBeLessThan(ramp[i - 1].lightness)
    }
    expect(ramp.filter((step) => step.isClosest)).toHaveLength(1)

    const mid = interpolateOklchHex("#ff4d00", "#1d4ed8", 0.5)
    expect(mid).toMatch(/^#[0-9a-f]{6}$/)
    expect(mid).not.toBe("#ff4d00")
    expect(mid).not.toBe("#1d4ed8")
  })
})

describe("V04 Color Prism · interactive studio & agent bridge", () => {
  test("updates CSS custom properties, swatches, hex input, tonal ramp, and guarded clipboard", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>(".demo-color-prism")!

    expect(root.style.getPropertyValue("--prism-hex")).toBe("#ff4d00")
    expect(root.style.getPropertyValue("--prism-ramp-100")).toMatch(
      /^#[0-9a-f]{6}$/
    )
    expect(root.style.getPropertyValue("--prism-ramp-900")).toMatch(
      /^#[0-9a-f]{6}$/
    )

    const swatchesRegion = screen.getByRole("listbox", {
      name: "Swiss poster swatches",
    })
    const trapOption = within(swatchesRegion).getByRole("option", {
      name: /Pale Trap/i,
    })
    await user.click(trapOption)

    expect(root.style.getPropertyValue("--prism-hex")).toBe("#fbbf24")
    expect(screen.getByTestId("paper-contrast-grade").textContent).toBe("FAIL")

    const hexInput = screen.getByLabelText<HTMLInputElement>("Hex or CSS color")
    await user.clear(hexInput)
    await user.type(hexInput, "#1d4ed8{Enter}")
    expect(root.style.getPropertyValue("--prism-hex")).toBe("#1d4ed8")
    expect(screen.getByTestId("paper-contrast-grade").textContent).toBe(
      "AA PASS"
    )

    const expectedTone800 = root.style.getPropertyValue("--prism-ramp-800")
    const tone800 = screen.getByRole("button", { name: "Tone 800" })
    await user.click(tone800)
    expect(root.style.getPropertyValue("--prism-hex")).toBe(expectedTone800)

    const copyButton = screen.getByRole("button", { name: "Copy CSS Tokens" })
    await user.click(copyButton)
    expect(copyButton.textContent).toContain("Copied CSS")
  })

  test("repairs low-contrast Pale Trap yellow to AAA via Agent: Fix Contrast to AAA", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>(".demo-color-prism")!

    const trapOption = screen.getByRole("option", { name: /Pale Trap/i })
    await user.click(trapOption)
    expect(root.style.getPropertyValue("--prism-hex")).toBe("#fbbf24")
    expect(screen.getByTestId("paper-contrast-grade").textContent).toBe("FAIL")

    const fixButton = screen.getByRole("button", {
      name: "Agent: Fix Contrast to AAA",
    })
    await user.click(fixButton)

    const statusBadge = await screen.findByRole("status", {
      name: "AAA auto-fix status",
    })
    const repairedHex = root.style.getPropertyValue("--prism-hex")
    expect(repairedHex).not.toBe("#fbbf24")
    expect(analyzeColor(repairedHex).paperRatio).toBeGreaterThanOrEqual(7.0)
    expect(screen.getByTestId("paper-contrast-grade").textContent).toBe(
      "AAA PASS"
    )
    expect(statusBadge.textContent).toContain("AAA AUTO-FIXED")
  })

  test("Play Demo sweeps editorial palettes, hits FAIL yellow, auto-repairs to AAA, and Stop halts cleanly", async () => {
    vi.useFakeTimers()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>(".demo-color-prism")!

    const playBtn = screen.getByRole("button", { name: "Play Demo" })
    fireEvent.click(playBtn)

    expect(root.hasAttribute("data-playing")).toBe(true)
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(6200)
    })
    expect(root.style.getPropertyValue("--prism-hex")).toBe(DEMO_TRAP_HEX)
    expect(screen.getByTestId("paper-contrast-grade").textContent).toBe("FAIL")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(750)
    })

    const repairedHex = root.style.getPropertyValue("--prism-hex")
    expect(analyzeColor(repairedHex).paperRatio).toBeGreaterThanOrEqual(7.0)
    expect(screen.getByTestId("paper-contrast-grade").textContent).toBe(
      "AAA PASS"
    )
    expect(
      screen.getByRole("status", { name: "AAA auto-fix status" }).textContent
    ).toContain("AAA AUTO-FIXED")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })
    expect(root.hasAttribute("data-playing")).toBe(false)
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(root.hasAttribute("data-playing")).toBe(true)

    fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    expect(root.hasAttribute("data-playing")).toBe(false)
    const stoppedHex = root.style.getPropertyValue("--prism-hex")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000)
    })
    expect(root.style.getPropertyValue("--prism-hex")).toBe(stoppedHex)
  })

  test("exposes named controls in agent.snapshot() and completes agent.act() steps", async () => {
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>(".demo-color-prism")!

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} is missing a label`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const expectedLabel of [
      "Spectral Color",
      "Target Contrast Floor",
      "Play Demo",
      "Agent: Fix Contrast to AAA",
      "Audit on Paper",
      "Audit on Obsidian",
      "Copy CSS Tokens",
      "Tone 100",
      "Tone 500",
      "Tone 900",
    ]) {
      expect(labels, `${expectedLabel} missing from snapshot`).toContain(
        expectedLabel
      )
    }

    const trapResult = await sharedAgent.act({
      steps: [
        { ref: "Spectral Color", action: "setValue", args: ["#fbbf24"] },
        { ref: "Target Contrast Floor", action: "setValue", args: [8.0] },
      ],
    })
    expect(trapResult.ok, trapResult.error?.message).toBe(true)
    expect(root.style.getPropertyValue("--prism-hex")).toBe("#fbbf24")
    expect(screen.getByTestId("paper-contrast-grade").textContent).toBe("FAIL")

    const expectedFix = solveAccessibleHex("#fbbf24", "paper", 8.0)
    const fixResult = await sharedAgent.act({
      steps: [
        {
          ref: "Spectral Color",
          action: "setValue",
          args: [expectedFix.afterHex],
        },
        { ref: "Audit on Obsidian", action: "press" },
      ],
    })
    expect(fixResult.ok, fixResult.error?.message).toBe(true)
    expect(root.style.getPropertyValue("--prism-hex")).toBe(
      expectedFix.afterHex
    )
    expect(analyzeColor(expectedFix.afterHex).paperRatio).toBeGreaterThanOrEqual(
      8.0
    )
    expect(root.getAttribute("data-audit-surface")).toBe("obsidian")
  })

  test("supports ColorPicker keyboard navigation, Obsidian AAA repair, and standalone agent mount", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo />)
    const root = container.querySelector<HTMLElement>(".demo-color-prism")!

    const areaThumb = container.querySelector<HTMLElement>(
      '[data-slot="color-picker-area-thumb"]'
    )!
    areaThumb.focus()
    const initialHex = root.style.getPropertyValue("--prism-hex")
    await user.keyboard("{Shift>}{ArrowLeft}{/Shift}")
    expect(root.style.getPropertyValue("--prism-hex")).not.toBe(initialHex)

    const hueThumb = container.querySelector<HTMLElement>(
      '[data-slot="color-picker-slider-thumb"]'
    )!
    hueThumb.focus()
    const beforeHueHex = root.style.getPropertyValue("--prism-hex")
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}")
    expect(root.style.getPropertyValue("--prism-hex")).not.toBe(beforeHueHex)

    await user.click(screen.getByRole("button", { name: "Audit on Obsidian" }))
    expect(root.getAttribute("data-audit-surface")).toBe("obsidian")

    const hexInput = screen.getByLabelText<HTMLInputElement>("Hex or CSS color")
    await user.clear(hexInput)
    await user.type(hexInput, "#221b18{Enter}")
    expect(screen.getByTestId("obsidian-contrast-grade").textContent).toBe(
      "FAIL"
    )

    await user.click(
      screen.getByRole("button", { name: "Agent: Fix Contrast to AAA" })
    )
    await screen.findByRole("status", { name: "AAA auto-fix status" })
    const repairedObsidianHex = root.style.getPropertyValue("--prism-hex")
    expect(
      analyzeColor(repairedObsidianHex).obsidianRatio
    ).toBeGreaterThanOrEqual(7.0)
    expect(screen.getByTestId("obsidian-contrast-grade").textContent).toBe(
      "AAA PASS"
    )
  })
})
