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
  buildAgentMissionSteps,
  buildVisionTimeline,
  getScenarioById,
  VISION_TOTAL_CALLS,
  VISION_TOTAL_MS,
  VISION_TOTAL_TOKENS,
} from "./data"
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

async function advanceFakeTime(totalMs: number, chunkMs = 40) {
  let remaining = totalMs
  while (remaining > 0) {
    const step = Math.min(chunkMs, remaining)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(step)
    })
    remaining -= step
  }
}

describe("A01 Speed Race · ui-sdk vs Browser-Use", () => {
  test("exports required metadata and keeps agent.snapshot() unique to Left Lane controls", () => {
    expect(meta.id).toBe("48-agent-speed-race")
    expect(meta.number).toBe("A01")
    expect(meta.title).toBe("Speed Race · ui-sdk vs Browser-Use")
    expect(meta.inspiredBy).toBe("Vercel Speed Benchmarks · F1 Telemetry")
    expect(meta.uiSdkBehaviors).toEqual([
      "createAgent (act)",
      "Tabs (reveals)",
      "Select",
      "SegmentedControl",
      "Slider",
      "Switch",
    ])
    expect(meta.subtitle.length).toBeGreaterThan(10)
    expect(meta.agentHighlight.length).toBeGreaterThan(10)

    const { container } = render(<Demo agent={sharedAgent} />)

    const visionLane = container.querySelector('[data-lane="vision"]')
    expect(visionLane?.hasAttribute("data-agent-hidden")).toBe(true)

    expect(screen.queryByRole("switch", { name: "Canary Gate" })).toBeNull()

    const visible = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    expect(visible).toHaveLength(5)
    for (const entry of visible) {
      expect(
        entry.label,
        `${entry.component} (${entry.ref}) is missing a label`
      ).toBeTruthy()
    }

    const labels = visible.map((entry) => entry.label)
    expect(new Set(labels).size).toBe(labels.length)
    expect(labels).toEqual(
      expect.arrayContaining([
        "Target Region",
        "Compute Tier",
        "Replica Count",
        "Config Panels",
        "Trigger Deploy",
      ])
    )

    const regionSnap = visible.find((entry) => entry.label === "Target Region")
    expect(regionSnap?.items?.map((item) => item.label)).toEqual([
      "US East (iad1)",
      "Frankfurt (fra1)",
      "Tokyo (hnd1)",
      "Sydney (syd1)",
    ])

    const tierSnap = visible.find((entry) => entry.label === "Compute Tier")
    expect(tierSnap?.items?.map((item) => item.label)).toEqual([
      "Hobby",
      "Pro",
      "Enterprise",
    ])
  })

  test("real agent.act() penetrates the closed Advanced tab and mutates all 5 controls in 1 call", async () => {
    render(<Demo agent={sharedAgent} />)

    const scenario = getScenarioById("edge-canary")
    expect(screen.queryByRole("switch", { name: "Canary Gate" })).toBeNull()

    const result = await sharedAgent.act({
      steps: buildAgentMissionSteps(scenario),
    })

    expect(result.ok, result.error?.message).toBe(true)
    expect(result.steps).toHaveLength(5)

    const leftLane = document.querySelector<HTMLElement>(
      '[data-lane="ui-sdk"]'
    )!
    expect(
      within(leftLane).getByRole("combobox", { name: "Target Region" })
        .textContent
    ).toContain("Tokyo (hnd1)")
    expect(
      within(leftLane)
        .getByRole("radio", { name: "Enterprise" })
        .getAttribute("aria-checked")
    ).toBe("true")
    expect(
      within(leftLane).getByRole<HTMLInputElement>("slider", {
        name: "Replica Count",
      }).value
    ).toBe("16")

    const advancedTab = within(leftLane).getByRole("tab", { name: "Advanced" })
    expect(advancedTab.getAttribute("aria-selected")).toBe("true")

    const canarySwitch = within(leftLane).getByRole("switch", {
      name: "Canary Gate",
    })
    expect(canarySwitch.getAttribute("aria-checked")).toBe("true")
    expect(
      within(leftLane).getByText(/DEPLOYED · rel-hnd1-canary-v42/i)
    ).toBeTruthy()
  })

  test("Play Demo runs live twin-lane race and Stop + unmount clean up all timers", async () => {
    vi.useFakeTimers()
    const { container, unmount } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>(".demo-speed-race")!
    const leftLane = container.querySelector<HTMLElement>(
      '[data-lane="ui-sdk"]'
    )!
    const visionLane = container.querySelector<HTMLElement>(
      '[data-lane="vision"]'
    )!

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    await advanceFakeTime(600, 40)

    expect(root.getAttribute("data-demo-playing")).toBe("true")
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()
    expect(leftLane.getAttribute("data-status")).toBe("finished")
    expect(
      within(leftLane).getByText("FINISHED · 1 CALL · 0 SCREENSHOTS")
    ).toBeTruthy()
    expect(
      within(leftLane)
        .getByRole("switch", { name: "Canary Gate" })
        .getAttribute("aria-checked")
    ).toBe("true")
    expect(visionLane.getAttribute("data-status")).toBe("running")

    const timeline = buildVisionTimeline(getScenarioById("edge-canary"))
    expect(timeline).toHaveLength(VISION_TOTAL_CALLS)
    expect(timeline.at(-1)?.endMs).toBe(VISION_TOTAL_MS)
    expect(timeline.at(-1)?.totalTokens).toBe(VISION_TOTAL_TOKENS)

    await advanceFakeTime(3100, 200)
    expect(visionLane.getAttribute("data-phase")).toBe("misclick")
    expect(
      within(visionLane).getByText("Misclick retry · hunting hidden Canary...")
    ).toBeTruthy()

    await advanceFakeTime(VISION_TOTAL_MS, 400)
    expect(visionLane.getAttribute("data-status")).toBe("finished")
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
    expect(within(visionLane).getByText(/42,800 \/ 42,800 tok/i)).toBeTruthy()
    expect(
      visionLane.querySelector('.sr-receipt[data-deployed="true"]')
    ).toBeTruthy()
    expect(vi.getTimerCount()).toBe(0)

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    await advanceFakeTime(720, 40)
    expect(root.getAttribute("data-demo-playing")).toBe("true")
    expect(leftLane.getAttribute("data-status")).toBe("finished")
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
    expect(leftLane.getAttribute("data-status")).toBe("idle")
    expect(visionLane.getAttribute("data-status")).toBe("idle")
    expect(screen.queryByRole("switch", { name: "Canary Gate" })).toBeNull()
    await advanceFakeTime(60, 30)
    expect(vi.getTimerCount()).toBe(0)
    await advanceFakeTime(2000, 500)
    expect(leftLane.getAttribute("data-status")).toBe("idle")
    expect(visionLane.getAttribute("data-status")).toBe("idle")
    expect(vi.getTimerCount()).toBe(0)

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    await advanceFakeTime(720, 40)
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  test("Run ui-sdk Only, scenario switch (SOC2 Audit Lock), and Reset Race work cleanly", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    await user.click(screen.getByRole("button", { name: "SOC2 Audit Lock" }))
    const leftLane = document.querySelector<HTMLElement>(
      '[data-lane="ui-sdk"]'
    )!
    expect(
      within(leftLane)
        .getByRole("radio", { name: "Pro" })
        .getAttribute("aria-checked")
    ).toBe("true")

    await user.click(screen.getByRole("button", { name: "Run ui-sdk Only" }))

    await waitFor(() => {
      expect(leftLane.getAttribute("data-status")).toBe("finished")
    })

    expect(
      within(leftLane).getByRole("combobox", { name: "Target Region" })
        .textContent
    ).toContain("Frankfurt (fra1)")
    expect(
      within(leftLane)
        .getByRole("radio", { name: "Enterprise" })
        .getAttribute("aria-checked")
    ).toBe("true")
    expect(
      within(leftLane).getByRole<HTMLInputElement>("slider", {
        name: "Replica Count",
      }).value
    ).toBe("8")
    expect(
      within(leftLane)
        .getByRole("switch", { name: "Canary Gate" })
        .getAttribute("aria-checked")
    ).toBe("false")
    expect(
      within(leftLane).getByText(/DEPLOYED · rel-fra1-soc2-v19/i)
    ).toBeTruthy()

    await user.click(
      screen.getByRole("button", { name: "Inspect ActResult" })
    )
    expect(document.querySelector(".sr-json-pre")?.textContent).toContain(
      '"ok": true'
    )

    await user.click(screen.getByRole("button", { name: "Reset Race" }))
    expect(leftLane.getAttribute("data-status")).toBe("idle")
    expect(screen.queryByRole("switch", { name: "Canary Gate" })).toBeNull()
  })

  test("supports manual interaction on every Left Lane control and works without external agent prop", async () => {
    const user = userEvent.setup()
    render(<Demo />)

    const leftLane = document.querySelector<HTMLElement>(
      '[data-lane="ui-sdk"]'
    )!

    await user.click(within(leftLane).getByRole("radio", { name: "Pro" }))
    expect(
      within(leftLane)
        .getByRole("radio", { name: "Pro" })
        .getAttribute("aria-checked")
    ).toBe("true")

    const slider = within(leftLane).getByRole<HTMLInputElement>("slider", {
      name: "Replica Count",
    })
    slider.focus()
    await user.keyboard("{ArrowRight}")
    expect(slider.value).toBe("3")

    await user.click(within(leftLane).getByRole("tab", { name: "Advanced" }))
    const canarySwitch = within(leftLane).getByRole("switch", {
      name: "Canary Gate",
    })
    expect(canarySwitch.getAttribute("aria-checked")).toBe("false")
    await user.click(canarySwitch)
    expect(canarySwitch.getAttribute("aria-checked")).toBe("true")

    await user.click(
      within(leftLane).getByRole("button", { name: "Trigger Deploy" })
    )
    expect(
      within(leftLane).getByText(/DEPLOYED · rel-hnd1-canary-v42/i)
    ).toBeTruthy()
  })
})
