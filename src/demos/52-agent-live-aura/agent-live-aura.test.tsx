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
import { Demo, meta } from "./index"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

afterEach(cleanup)

const sharedAgent = createAgent()

describe("Demo A05: Live Co-Op Aura · sourceOf() & cancel()", () => {
  test("exports required meta contract and renders 4-channel TX-6 mixer deck", () => {
    expect(meta.id).toBe("52-agent-live-aura")
    expect(meta.number).toBe("A05")
    expect(meta.title).toBe("Live Co-Op Aura · sourceOf() & cancel()")
    expect(meta.inspiredBy).toBe("Teenage Engineering TX-6 · Figma Co-Op")
    expect(meta.uiSdkBehaviors).toEqual([
      "details.source",
      "details.cancel()",
      "Slider",
      "Switch",
      "SegmentedControl",
      "createAgent",
    ])
    expect(meta.subtitle.length).toBeGreaterThan(10)
    expect(meta.agentHighlight.length).toBeGreaterThan(10)

    const { container } = render(<Demo agent={sharedAgent} />)
    const channels = container.querySelectorAll<HTMLElement>(".la-channel")
    expect(channels.length).toBe(4)

    for (const ch of channels) {
      expect(ch.getAttribute("data-aura")).toBe("idle")
    }

    expect(screen.getByTestId("count-human").textContent).toBe("0")
    expect(screen.getByTestId("count-agent").textContent).toBe("0")
    expect(screen.getByTestId("count-cancelled").textContent).toBe("0")
  })

  test("names every mounted control in agent.snapshot()", () => {
    render(<Demo agent={sharedAgent} />)

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible name`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const expectedLabel of [
      "Gain",
      "Warmth",
      "Spatial Width",
      "Limiter",
      "Pad -12dB",
      "Tube Drive",
      "Mid-Side",
      "True Peak",
      "Preamp Bus",
      "Tape Stage",
      "Haas Field",
      "Brickwall",
      "Mastering Profile",
      "Block Agent Writes",
      "Run Co-Op Agent",
      "Play Demo",
      "Reset Mix",
    ]) {
      expect(labels, `${expectedLabel} is missing from snapshot`).toContain(
        expectedLabel
      )
    }
  })

  test("illuminates Emerald HUMAN aura on human edits and International Orange AGENT aura on agent.act()", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const gainSlider = screen.getByRole<HTMLInputElement>("slider", {
      name: "Gain",
    })
    gainSlider.focus()
    await user.keyboard("{ArrowUp}{ArrowUp}")

    const gainCard = container.querySelector<HTMLElement>(
      '.la-channel[data-channel="gain"]'
    )!
    expect(gainSlider.value).toBe("54")
    expect(gainCard.getAttribute("data-aura")).toBe("human")
    expect(gainCard.textContent).toContain("HUMAN")
    expect(Number(screen.getByTestId("count-human").textContent)).toBeGreaterThan(
      0
    )

    const padToggle = screen.getByRole("button", { name: "Pad -12dB" })
    await user.click(padToggle)
    expect(padToggle.getAttribute("aria-pressed")).toBe("true")

    const preampSwitch = screen.getByRole("switch", { name: "Preamp Bus" })
    preampSwitch.focus()
    await user.keyboard(" ")
    expect(preampSwitch.getAttribute("aria-checked")).toBe("false")

    const agentResult = await sharedAgent.act({
      steps: [
        { ref: "Spatial Width", action: "setValue", args: [82] },
        { ref: "Limiter", action: "setValue", args: [86] },
        { ref: "Mid-Side", action: "setPressed", args: [true] },
        { ref: "Haas Field", action: "setChecked", args: [true] },
        { ref: "Mastering Profile", action: "setValue", args: ["club"] },
      ],
    })
    expect(agentResult.ok, agentResult.error?.message).toBe(true)

    const spatialSlider = screen.getByRole<HTMLInputElement>("slider", {
      name: "Spatial Width",
    })
    const limiterSlider = screen.getByRole<HTMLInputElement>("slider", {
      name: "Limiter",
    })
    expect(spatialSlider.value).toBe("82")
    expect(limiterSlider.value).toBe("86")

    const spatialCard = container.querySelector<HTMLElement>(
      '.la-channel[data-channel="spatial"]'
    )!
    const limiterCard = container.querySelector<HTMLElement>(
      '.la-channel[data-channel="limiter"]'
    )!
    expect(spatialCard.getAttribute("data-aura")).toBe("agent")
    expect(spatialCard.textContent).toContain("AGENT")
    expect(spatialCard.textContent).toContain("[AGENT]")
    expect(limiterCard.getAttribute("data-aura")).toBe("agent")
    expect(limiterCard.textContent).toContain("A86")

    const midSideToggle = screen.getByRole("button", { name: "Mid-Side" })
    expect(midSideToggle.getAttribute("aria-pressed")).toBe("true")
    const haasSwitch = screen.getByRole("switch", { name: "Haas Field" })
    expect(haasSwitch.getAttribute("aria-checked")).toBe("true")
    const clubRadio = screen.getByRole("radio", { name: "Club" })
    expect(clubRadio.getAttribute("aria-checked")).toBe("true")

    expect(Number(screen.getByTestId("count-agent").textContent)).toBe(5)
    expect(screen.getByTestId("count-cancelled").textContent).toBe("0")
  })

  test("enabling Block Agent Writes causes details.cancel() to reject agent.act() mutations while allowing human changes", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const blockSwitch = screen.getByRole("switch", {
      name: "Block Agent Writes",
    })
    expect(blockSwitch.getAttribute("aria-checked")).toBe("false")
    await user.click(blockSwitch)
    expect(blockSwitch.getAttribute("aria-checked")).toBe("true")

    const guardRail = container.querySelector<HTMLElement>(".la-guard-rail")!
    expect(guardRail.hasAttribute("data-armed")).toBe(true)

    const blockedSlider = await sharedAgent.act({
      steps: [{ ref: "Gain", action: "setValue", args: [94] }],
    })
    expect(blockedSlider.ok).toBe(false)

    const gainSlider = screen.getByRole<HTMLInputElement>("slider", {
      name: "Gain",
    })
    expect(gainSlider.value).toBe("52")

    const gainCard = container.querySelector<HTMLElement>(
      '.la-channel[data-channel="gain"]'
    )!
    expect(gainCard.getAttribute("data-aura")).toBe("cancelled")
    expect(gainCard.textContent).toContain("CANCELLED")
    expect(gainCard.textContent).toContain("✕94")

    const blockedToggle = await sharedAgent.act({
      steps: [{ ref: "Tube Drive", action: "setPressed", args: [true] }],
    })
    expect(blockedToggle.ok).toBe(false)
    expect(
      screen.getByRole("button", { name: "Tube Drive" }).getAttribute(
        "aria-pressed"
      )
    ).toBe("false")

    const blockedBus = await sharedAgent.act({
      steps: [{ ref: "Tape Stage", action: "setChecked", args: [false] }],
    })
    expect(blockedBus.ok).toBe(false)
    expect(
      screen.getByRole("switch", { name: "Tape Stage" }).getAttribute(
        "aria-checked"
      )
    ).toBe("true")

    const blockedProfile = await sharedAgent.act({
      steps: [{ ref: "Mastering Profile", action: "setValue", args: ["tape"] }],
    })
    expect(blockedProfile.ok).toBe(false)
    expect(
      screen.getByRole("radio", { name: "Studio" }).getAttribute("aria-checked")
    ).toBe("true")

    const blockedDisarm = await sharedAgent.act({
      steps: [
        { ref: "Block Agent Writes", action: "setChecked", args: [false] },
      ],
    })
    expect(blockedDisarm.ok).toBe(false)
    expect(blockSwitch.getAttribute("aria-checked")).toBe("true")

    expect(Number(screen.getByTestId("count-cancelled").textContent)).toBe(5)
    expect(screen.getByTestId("count-agent").textContent).toBe("0")

    const telemetryList = screen.getByRole("list", {
      name: "Telemetry events",
    })
    expect(within(telemetryList).getAllByText("[CANCELLED]").length).toBeGreaterThan(
      0
    )

    gainSlider.focus()
    await user.keyboard("{ArrowUp}{ArrowUp}{ArrowUp}")
    expect(gainSlider.value).toBe("55")
    expect(gainCard.getAttribute("data-aura")).toBe("human")

    await user.click(screen.getByRole("radio", { name: "Tape" }))
    expect(
      screen.getByRole("radio", { name: "Tape" }).getAttribute("aria-checked")
    ).toBe("true")

    await user.click(screen.getByRole("switch", { name: "Tape Stage" }))
    expect(
      screen.getByRole("switch", { name: "Tape Stage" }).getAttribute(
        "aria-checked"
      )
    ).toBe("false")
  })

  test("Play Demo runs 9s duet choreography and Stop cancels cleanly with zero leaked timers", async () => {
    vi.useFakeTimers()
    try {
      const { container, unmount } = render(<Demo agent={sharedAgent} />)
      const root = container.querySelector<HTMLElement>(".demo-live-aura")!

      fireEvent.click(screen.getByRole("button", { name: /Play Demo/ }))
      expect(root.hasAttribute("data-demo-running")).toBe(true)
      expect(screen.getByRole("button", { name: /Stop/ })).toBeTruthy()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000)
      })
      const gainCard = container.querySelector<HTMLElement>(
        '.la-channel[data-channel="gain"]'
      )!
      expect(gainCard.getAttribute("data-aura")).toBe("human")
      expect(
        Number(screen.getByTestId("count-human").textContent)
      ).toBeGreaterThanOrEqual(4)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000)
      })
      const spatialCard = container.querySelector<HTMLElement>(
        '.la-channel[data-channel="spatial"]'
      )!
      expect(spatialCard.getAttribute("data-aura")).toBe("agent")
      expect(
        Number(screen.getByTestId("count-agent").textContent)
      ).toBeGreaterThanOrEqual(3)

      fireEvent.click(screen.getByRole("button", { name: /Stop/ }))
      expect(root.hasAttribute("data-demo-running")).toBe(false)
      expect(screen.getByRole("button", { name: /Play Demo/ })).toBeTruthy()
      expect(vi.getTimerCount()).toBe(0)

      fireEvent.click(screen.getByRole("button", { name: /Play Demo/ }))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10500)
      })
      expect(root.hasAttribute("data-demo-running")).toBe(false)
      expect(root.hasAttribute("data-agent-blocked")).toBe(true)
      expect(
        Number(screen.getByTestId("count-human").textContent)
      ).toBeGreaterThanOrEqual(6)
      expect(
        Number(screen.getByTestId("count-agent").textContent)
      ).toBeGreaterThanOrEqual(4)
      expect(
        Number(screen.getByTestId("count-cancelled").textContent)
      ).toBeGreaterThanOrEqual(2)
      expect(vi.getTimerCount()).toBe(0)

      unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  test("Run Co-Op Agent applies orange agent pass when open, bounces when guarded, and Reset Mix restores defaults", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const runAgentBtn = screen.getByRole("button", { name: "Run Co-Op Agent" })
    await user.click(runAgentBtn)

    const spatialSlider = screen.getByRole<HTMLInputElement>("slider", {
      name: "Spatial Width",
    })
    const limiterSlider = screen.getByRole<HTMLInputElement>("slider", {
      name: "Limiter",
    })
    await waitFor(() => {
      expect(spatialSlider.value).toBe("82")
      expect(limiterSlider.value).toBe("86")
      expect(Number(screen.getByTestId("count-agent").textContent)).toBe(4)
      expect(runAgentBtn.hasAttribute("data-pending")).toBe(false)
    })
    expect(
      container
        .querySelector<HTMLElement>('.la-channel[data-channel="spatial"]')!
        .getAttribute("data-aura")
    ).toBe("agent")

    await user.click(screen.getByRole("switch", { name: "Block Agent Writes" }))
    await user.click(runAgentBtn)

    await waitFor(
      () => {
        expect(Number(screen.getByTestId("count-cancelled").textContent)).toBe(
          2
        )
        expect(runAgentBtn.hasAttribute("data-pending")).toBe(false)
      },
      { timeout: 5000 }
    )
    expect(
      screen.getByRole<HTMLInputElement>("slider", { name: "Gain" }).value
    ).toBe("52")
    expect(
      screen.getByRole<HTMLInputElement>("slider", { name: "Warmth" }).value
    ).toBe("38")
    expect(
      container
        .querySelector<HTMLElement>('.la-channel[data-channel="gain"]')!
        .getAttribute("data-aura")
    ).toBe("cancelled")
    expect(
      container
        .querySelector<HTMLElement>('.la-channel[data-channel="warmth"]')!
        .getAttribute("data-aura")
    ).toBe("cancelled")

    await user.click(screen.getByRole("button", { name: "Reset Mix" }))
    expect(spatialSlider.value).toBe("44")
    expect(limiterSlider.value).toBe("68")
    expect(
      screen
        .getByRole("switch", { name: "Block Agent Writes" })
        .getAttribute("aria-checked")
    ).toBe("false")
    expect(screen.getByTestId("count-human").textContent).toBe("0")
    expect(screen.getByTestId("count-agent").textContent).toBe("0")
    expect(screen.getByTestId("count-cancelled").textContent).toBe("0")
  })
})
