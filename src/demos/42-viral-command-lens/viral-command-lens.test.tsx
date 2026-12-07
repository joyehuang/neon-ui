import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import {
  computeFuzzyHighlight,
  computeItemScore,
  CONFIRM_FLUSH_MESSAGE,
} from "./data"
import { Demo, meta } from "./index"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

let approveConfirm = false
let lastConfirmMessage: string | undefined
const sharedAgent = createAgent({
  allow: (step) => {
    if (!step.confirm) return true
    lastConfirmMessage = step.confirm
    return approveConfirm
  },
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  approveConfirm = false
  lastConfirmMessage = undefined
})

describe("V05 Command Lens · metadata & text-match helpers", () => {
  test("exports required GalleryDemoMeta contract", () => {
    expect(meta.id).toBe("42-viral-command-lens")
    expect(meta.number).toBe("V05")
    expect(meta.title).toBe("Command Lens · Multi-Page ⌘K")
    expect(meta.inspiredBy).toBe("Raycast · Linear · Paco Coursey cmdk")
    expect(meta.uiSdkBehaviors).toEqual([
      "Command",
      "@ui-sdk/core/text-match",
      "Shortcuts",
      "data-agent-confirm",
      "createAgent",
    ])
    expect(meta.subtitle.length).toBeGreaterThan(15)
    expect(meta.agentHighlight.length).toBeGreaterThan(15)
  })

  test("computeFuzzyHighlight and computeItemScore leverage @ui-sdk/core/text-match", () => {
    const dep = computeFuzzyHighlight("Deploy Region", "dep")
    expect(dep.matched).toBe(true)
    expect(dep.score).toBeGreaterThan(0)
    expect(dep.segments.some((seg) => seg.match && seg.text === "Dep")).toBe(
      true
    )

    const nonContiguous = computeFuzzyHighlight("Turbo Edge", "tbe")
    expect(nonContiguous.matched).toBe(true)
    expect(
      nonContiguous.segments.filter((seg) => seg.match).map((seg) => seg.text)
    ).toEqual(["T", "b", "E"])

    const none = computeFuzzyHighlight("Deploy Region", "zzz")
    expect(none.matched).toBe(false)
    expect(none.score).toBe(0)

    expect(computeItemScore("Deploy Region", ["fra1", "cluster"], "fra1")).toBeGreaterThan(0)
  })
})

describe("V05 Command Lens · interactive UX", () => {
  test("fuzzy filters commands with highlighted match segments and shows empty state", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const input = screen.getByRole("combobox", { name: "Command Lens" })
    await user.click(input)
    await user.type(input, "dep")

    const options = screen.getAllByRole("option")
    expect(options).toHaveLength(1)
    const deployOption = options[0]
    expect(deployOption.textContent).toContain("Deploy Region")
    expect(screen.queryByRole("option", { name: /Assign Owner/i })).toBeNull()

    const marks = deployOption.querySelectorAll("mark")
    expect(marks.length).toBeGreaterThan(0)
    expect(marks[0]?.textContent?.toLowerCase()).toBe("dep")

    const trail = screen.getByRole("status", { name: "Keystroke Trail" })
    expect(within(trail).getByText("d")).toBeTruthy()
    expect(within(trail).getByText("e")).toBeTruthy()
    expect(within(trail).getByText("p")).toBeTruthy()

    await user.type(input, "zzzz")
    expect(
      container.querySelector('[data-slot="command-empty"]')?.textContent
    ).toContain("No commands match")
  })

  test("drills into nested pages with breadcrumbs, pops back on Backspace/Escape, and updates live studio badges", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const telemetry = screen.getByRole("region", {
      name: "Live Studio Telemetry",
    })
    expect(within(telemetry).getByText("iad1")).toBeTruthy()
    expect(within(telemetry).getByText("v4.18.2")).toBeTruthy()
    expect(within(telemetry).getByText("Obsidian")).toBeTruthy()
    expect(within(telemetry).getByText("Warm")).toBeTruthy()

    const input = screen.getByRole("combobox", { name: "Command Lens" })
    await user.click(input)
    await user.type(input, "dep")
    await user.keyboard("{Enter}")

    const breadcrumbNav = screen.getByRole("navigation", {
      name: "Command Path",
    })
    expect(within(breadcrumbNav).getByText("Deploy Region")).toBeTruthy()
    expect(
      screen.getByRole("option", { name: /fra1 · Frankfurt/i })
    ).toBeTruthy()

    await user.keyboard("{Backspace}")
    expect(within(breadcrumbNav).queryByText("Deploy Region")).toBeNull()
    expect((input as HTMLInputElement).value).toBe("dep")

    await user.keyboard("{Escape}")
    expect((input as HTMLInputElement).value).toBe("")

    await user.click(screen.getByRole("option", { name: /Deploy Region/i }))
    expect(within(breadcrumbNav).getByText("Deploy Region")).toBeTruthy()
    await user.click(screen.getByRole("option", { name: /fra1 · Frankfurt/i }))

    expect(within(telemetry).getByText("fra1")).toBeTruthy()
    expect(within(telemetry).getByText("v4.18.3")).toBeTruthy()
    expect(within(breadcrumbNav).queryByText("Deploy Region")).toBeNull()

    await user.click(screen.getByRole("option", { name: /Performance Mode/i }))
    expect(within(breadcrumbNav).getByText("Performance Mode")).toBeTruthy()
    await user.click(screen.getByRole("option", { name: /Turbo Edge/i }))
    expect(within(telemetry).getByText("Turbo Edge")).toBeTruthy()

    await user.click(screen.getByRole("option", { name: /Cycle Studio Theme/i }))
    expect(within(telemetry).getByText("Carbon")).toBeTruthy()
  })

  test("focuses Command Lens via Ctrl+K / Cmd+K shortcut", () => {
    render(<Demo agent={sharedAgent} />)
    const input = screen.getByRole("combobox", { name: "Command Lens" })
    const resetBtn = screen.getByRole("button", { name: "Reset Studio" })
    resetBtn.focus()
    expect(document.activeElement).toBe(resetBtn)

    fireEvent.keyDown(document, { key: "k", ctrlKey: true, bubbles: true })
    expect(document.activeElement).toBe(input)

    const trail = screen.getByRole("status", { name: "Keystroke Trail" })
    expect(within(trail).getByText("⌘K")).toBeTruthy()
  })

  test("Play Demo runs 9s choreography and cancels cleanly on Stop and unmount with zero leaked timers", async () => {
    vi.useFakeTimers()
    const { unmount } = render(<Demo agent={sharedAgent} />)

    const telemetry = screen.getByRole("region", {
      name: "Live Studio Telemetry",
    })
    const playBtn = screen.getByRole("button", { name: /Play Demo/i })
    fireEvent.click(playBtn)

    expect(screen.getByRole("button", { name: /Stop Demo/i })).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100)
    })

    const breadcrumbNav = screen.getByRole("navigation", {
      name: "Command Path",
    })
    expect(within(breadcrumbNav).getByText("Deploy Region")).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })
    expect(within(telemetry).getByText("fra1")).toBeTruthy()

    const stopBtn = screen.getByRole("button", { name: /Stop Demo/i })
    fireEvent.click(stopBtn)
    expect(screen.getByRole("button", { name: /Play Demo/i })).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000)
    })
    expect(within(telemetry).getByText("Balanced")).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
    for (const stepMs of [2100, 2000, 2600, 2600]) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(stepMs)
      })
    }
    expect(within(telemetry).getByText("fra1")).toBeTruthy()
    expect(within(telemetry).getByText("Turbo Edge")).toBeTruthy()
    expect(screen.getByRole("button", { name: /Play Demo/i })).toBeTruthy()

    const timersBeforeRestart = vi.getTimerCount()
    fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
    expect(vi.getTimerCount()).toBeGreaterThan(timersBeforeRestart)
    unmount()
    expect(vi.getTimerCount()).toBe(timersBeforeRestart)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12000)
    })
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe("V05 Command Lens · agent.snapshot(), agent.act(), and data-agent-confirm", () => {
  test("agent.snapshot() names every visible control with zero unnamed components", () => {
    render(<Demo agent={sharedAgent} />)

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} (${entry.ref}) is missing an accessible label`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    expect(labels).toContain("Command Lens")
    expect(labels).toContain("Play Demo")
    expect(labels).toContain("Reset Studio")
    expect(labels).toContain("Root Breadcrumb")
    expect(labels.some((label) => label?.includes("Agent:"))).toBe(false)
    expect(labels.some((label) => label?.includes("Test Confirm Gate"))).toBe(
      false
    )
  })

  test("agent.act() drills into Deploy Region and deploys fra1 in one call, and enforces data-agent-confirm on Flush Production Edge Cache", async () => {
    render(<Demo agent={sharedAgent} />)

    const telemetry = screen.getByRole("region", {
      name: "Live Studio Telemetry",
    })

    const deployResult = await sharedAgent.act({
      steps: [
        { ref: "Command Lens", action: "setPages", args: [["deploy"]] },
        { ref: "Command Lens", action: "run", args: ["deploy-fra1"] },
      ],
    })
    expect(deployResult.ok, deployResult.error?.message).toBe(true)
    expect(within(telemetry).getByText("fra1")).toBeTruthy()
    expect(within(telemetry).getByText("v4.18.3")).toBeTruthy()

    approveConfirm = false
    const refusedFlush = await sharedAgent.act({
      steps: [
        { ref: "Command Lens", action: "setPages", args: [["danger"]] },
        { ref: "Command Lens", action: "run", args: ["flush-edge-cache"] },
      ],
    })
    expect(refusedFlush.ok).toBe(false)
    expect(lastConfirmMessage).toBe(CONFIRM_FLUSH_MESSAGE)
    expect(within(telemetry).getByText("Warm")).toBeTruthy()

    approveConfirm = true
    const approvedFlush = await sharedAgent.act({
      steps: [
        { ref: "Command Lens", action: "setPages", args: [["danger"]] },
        { ref: "Command Lens", action: "run", args: ["flush-edge-cache"] },
      ],
    })
    expect(approvedFlush.ok, approvedFlush.error?.message).toBe(true)
    expect(within(telemetry).getByText("Cold (Flushed)")).toBeTruthy()
  })

  test("live Agent: 1-Call Deep Deploy and Test Confirm Gate buttons drive agent.act() end-to-end", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const telemetry = screen.getByRole("region", {
      name: "Live Studio Telemetry",
    })

    const deployBtn = screen.getByRole("button", {
      name: "Agent: 1-Call Deep Deploy (fra1)",
    })
    const confirmBtn = screen.getByRole("button", {
      name: "Test Confirm Gate",
    })

    await user.click(deployBtn)
    await waitFor(() => {
      expect(within(telemetry).getByText("fra1")).toBeTruthy()
      expect(within(telemetry).getByText("v4.18.3")).toBeTruthy()
      expect(confirmBtn.getAttribute("aria-disabled")).toBeNull()
    })

    approveConfirm = false
    await user.click(confirmBtn)
    await waitFor(() => {
      expect(lastConfirmMessage).toBe(CONFIRM_FLUSH_MESSAGE)
      expect(
        screen.getByText(/data-agent-confirm gate blocked flush/i)
      ).toBeTruthy()
      expect(confirmBtn.getAttribute("aria-disabled")).toBeNull()
    })
    expect(within(telemetry).getByText("Warm")).toBeTruthy()

    approveConfirm = true
    await user.click(confirmBtn)
    await waitFor(() => {
      expect(within(telemetry).getByText("Cold (Flushed)")).toBeTruthy()
      expect(confirmBtn.getAttribute("aria-disabled")).toBeNull()
    })

    await user.click(screen.getByRole("button", { name: "Reset Studio" }))
    expect(within(telemetry).getByText("iad1")).toBeTruthy()
    expect(within(telemetry).getByText("Warm")).toBeTruthy()
  })
})
