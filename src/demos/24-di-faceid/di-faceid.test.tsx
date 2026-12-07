import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { describe, expect, test, vi } from "vitest"
import {
  DEFAULT_SCAN_DURATION_MS,
  DEMO_FINISH_MS,
  PASSKEY_PAYLOAD,
} from "./data"
import { createFaceIdController, faceidIsland } from "./faceid-island"
import { Demo, meta } from "./index"

let approveConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const FACEID_MARKUP = `
  <root aria-label="Dynamic Island FaceID">
    <housing>
      <panel value="idle"><trigger aria-label="Wake FaceID Notch">Face ID</trigger></panel>
      <panel value="scanning">Scanning</panel>
      <panel value="verified">Verified</panel>
      <panel value="failed">Failed</panel>
      <panel value="approved-sheet">Signed</panel>
    </housing>
  </root>
`

describe("faceidIsland primitive", () => {
  test("renders idle pill, supports SSR and RTL, and transitions scan -> verified cleanly", async () => {
    const html = checkServer(faceidIsland, {}, FACEID_MARKUP)
    expect(html).toContain('role="region"')
    expect(html).toContain('data-state="idle"')

    vi.useFakeTimers()
    const view = mount(faceidIsland, {}, FACEID_MARKUP)
    try {
      expect(view.state.value).toBe("idle")
      expect(view.root.getAttribute("data-state")).toBe("idle")
      expect(view.part("panel", "idle")?.isConnected).toBe(true)
      expect(view.part("panel", "scanning")?.isConnected).toBe(false)

      expect(view.api.startScan()).toBe(true)
      expect(view.state.value).toBe("scanning")
      expect(view.root.getAttribute("data-state")).toBe("scanning")
      expect(view.part("panel", "scanning")?.isConnected).toBe(true)
      expect(view.api.pendingTimers()).toBe(1)

      vi.advanceTimersByTime(DEFAULT_SCAN_DURATION_MS)
      expect(view.state.value).toBe("verified")
      expect(view.root.getAttribute("data-state")).toBe("verified")
      expect(view.api.pendingTimers()).toBe(0)

      expect(view.api.reset()).toBe(true)
      expect(view.state.value).toBe("idle")

      expect(view.api.startScan()).toBe(true)
      expect(view.state.value).toBe("scanning")
      expect(view.api.verify()).toBe(true)
      expect(view.state.value).toBe("verified")
      expect(view.api.pendingTimers()).toBe(0)
    } finally {
      view.unmount()
      vi.useRealTimers()
    }
  })

  test("simulateFail enters failed shake state and alternates shakeCycle on consecutive failures", () => {
    const view = mount(
      faceidIsland,
      { scanDurationMs: 0 },
      FACEID_MARKUP
    )
    try {
      expect(view.root.getAttribute("data-shake-cycle")).toBe("a")
      expect(view.api.simulateFail()).toBe(true)
      expect(view.state.value).toBe("failed")
      expect(view.root.getAttribute("data-state")).toBe("failed")
      expect(view.root.getAttribute("data-shake-cycle")).toBe("b")
      expect(view.part("housing")?.getAttribute("data-shake-cycle")).toBe("b")

      expect(view.api.simulateFail()).toBe(true)
      expect(view.state.value).toBe("failed")
      expect(view.root.getAttribute("data-shake-cycle")).toBe("a")
    } finally {
      view.unmount()
    }
  })

  test("playDemo choreographs all 6 phases and stopDemo/unmount leave zero timer leaks", () => {
    vi.useFakeTimers()
    const onValueChange = vi.fn()
    const onDemoStepChange = vi.fn()
    const controller = createFaceIdController()
    const view = mount(
      faceidIsland,
      { controller, onValueChange, onDemoStepChange },
      FACEID_MARKUP
    )
    try {
      expect(controller.playDemo()).toBe(true)
      expect(view.state.demoPlaying).toBe(true)
      expect(view.state.value).toBe("idle")
      expect(view.root.getAttribute("data-demo-step")).toBe("1")
      expect(view.api.pendingTimers()).toBe(6)

      vi.advanceTimersByTime(650)
      expect(view.state.value).toBe("scanning")
      expect(view.root.getAttribute("data-demo-step")).toBe("2")

      vi.advanceTimersByTime(1350)
      expect(view.state.value).toBe("failed")
      expect(view.root.getAttribute("data-demo-step")).toBe("3")

      vi.advanceTimersByTime(1450)
      expect(view.state.value).toBe("scanning")
      expect(view.root.getAttribute("data-demo-step")).toBe("4")

      vi.advanceTimersByTime(1250)
      expect(view.state.value).toBe("verified")
      expect(view.root.getAttribute("data-demo-step")).toBe("5")

      vi.advanceTimersByTime(1550)
      expect(view.state.value).toBe("idle")
      expect(view.root.getAttribute("data-demo-step")).toBe("6")

      vi.advanceTimersByTime(DEMO_FINISH_MS - 6250)
      expect(view.state.demoPlaying).toBe(false)
      expect(view.root.hasAttribute("data-demo-playing")).toBe(false)
      expect(view.api.pendingTimers()).toBe(0)

      expect(controller.playDemo()).toBe(true)
      vi.advanceTimersByTime(650)
      expect(view.state.value).toBe("scanning")
      expect(view.api.pendingTimers()).toBeGreaterThan(0)

      expect(controller.stopDemo()).toBe(true)
      expect(view.state.demoPlaying).toBe(false)
      expect(view.api.pendingTimers()).toBe(0)

      const callsAtStop = onValueChange.mock.calls.length
      const stepsAtStop = onDemoStepChange.mock.calls.length
      vi.advanceTimersByTime(10000)
      expect(view.state.value).toBe("scanning")
      expect(onValueChange.mock.calls.length).toBe(callsAtStop)
      expect(onDemoStepChange.mock.calls.length).toBe(stepsAtStop)

      expect(controller.playDemo()).toBe(true)
      expect(view.api.pendingTimers()).toBeGreaterThan(0)
    } finally {
      view.unmount()
      const callsAfterUnmount = onValueChange.mock.calls.length
      vi.advanceTimersByTime(10000)
      expect(onValueChange.mock.calls.length).toBe(callsAfterUnmount)
      vi.useRealTimers()
    }
  })

  test("keyboard trigger press starts scan and Escape resets to idle", async () => {
    const view = mount(faceidIsland, { scanDurationMs: 0 }, FACEID_MARKUP)
    try {
      const trigger = view.part("trigger")!
      trigger.focus()
      await view.keys("Enter")
      expect(view.state.value).toBe("scanning")

      await view.keys("Escape")
      expect(view.state.value).toBe("idle")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        value: "idle",
        reason: "escape-key",
      })
    } finally {
      view.unmount()
    }
  })
})

describe("Demo I02: Dynamic Island · FaceID Squircle", () => {
  test("exports meta contract and names every visible control in agent.snapshot()", () => {
    expect(meta.id).toBe("24-di-faceid")
    expect(meta.number).toBe("I02")
    expect(meta.title).toBe("Dynamic Island · FaceID Squircle")
    expect(meta.inspiredBy).toBe("Apple FaceID · Passkey Hardware Auth")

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
    for (const required of [
      "Dynamic Island FaceID",
      "Play Demo",
      "Authenticate Passkey",
      "Simulate Mismatch",
      "Reset Notch",
      "Sign with Passkey",
    ]) {
      expect(labels, `${required} is missing from snapshot`).toContain(required)
    }

    const islandEntry = visible.find((e) => e.label === "Dynamic Island FaceID")
    expect(islandEntry?.actions).toEqual(
      expect.arrayContaining([
        "startScan",
        "simulateFail",
        "verify",
        "reset",
        "playDemo",
        "stopDemo",
      ])
    )
  })

  test("scan -> verified transition, simulate fail -> shake + Retry, and cursor gaze parallax", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    })
    try {
      const { container } = render(<Demo agent={sharedAgent} />)
      const region = screen.getByRole("region", {
        name: "Dynamic Island FaceID",
      })
      const bezel = container.querySelector<HTMLElement>("[data-gaze-surface]")!

      expect(region.getAttribute("data-state")).toBe("idle")

      await user.click(
        screen.getByRole("button", { name: "Authenticate Passkey" })
      )
      expect(region.getAttribute("data-state")).toBe("scanning")

      fireEvent.pointerMove(bezel, { clientX: 540, clientY: 60 })
      expect(bezel.style.getPropertyValue("--gaze-x")).not.toBe("")
      expect(bezel.style.getPropertyValue("--gaze-y")).not.toBe("")

      fireEvent.pointerLeave(bezel)
      expect(bezel.style.getPropertyValue("--gaze-x")).toBe("0.00deg")
      expect(bezel.style.getPropertyValue("--gaze-y")).toBe("0.00deg")

      act(() => {
        vi.advanceTimersByTime(DEFAULT_SCAN_DURATION_MS)
      })
      expect(region.getAttribute("data-state")).toBe("verified")
      expect(screen.getByText("Passkey Verified")).toBeTruthy()

      await user.click(
        screen.getByRole("button", { name: "Simulate Mismatch" })
      )
      expect(region.getAttribute("data-state")).toBe("failed")
      const retryBtn = screen.getByRole("button", { name: "Retry" })
      expect(retryBtn).toBeTruthy()

      await user.click(retryBtn)
      expect(region.getAttribute("data-state")).toBe("scanning")

      await user.click(screen.getByRole("button", { name: "Reset Notch" }))
      expect(region.getAttribute("data-state")).toBe("idle")
      act(() => {
        vi.advanceTimersByTime(5000)
      })
      expect(region.getAttribute("data-state")).toBe("idle")
    } finally {
      vi.useRealTimers()
    }
  })

  test("Play Demo / Stop lifecycle steps cleanly and unmounts with zero timer leaks", () => {
    vi.useFakeTimers()
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    try {
      const { unmount } = render(<Demo agent={sharedAgent} />)
      const region = screen.getByRole("region", {
        name: "Dynamic Island FaceID",
      })
      const status = screen.getByRole("status", {
        name: "FaceID Island Status",
      })

      fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
      expect(region.hasAttribute("data-demo-playing")).toBe(true)
      expect(status.textContent).toContain("1/6 · Idle Pill")
      expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()

      act(() => {
        vi.advanceTimersByTime(650)
      })
      expect(region.getAttribute("data-state")).toBe("scanning")
      expect(status.textContent).toContain("2/6 · FaceID Scan")

      act(() => {
        vi.advanceTimersByTime(1350)
      })
      expect(region.getAttribute("data-state")).toBe("failed")
      expect(status.textContent).toContain("3/6 · Simulate Fail (Head Shake!)")

      fireEvent.click(screen.getByRole("button", { name: "Stop" }))
      expect(region.hasAttribute("data-demo-playing")).toBe(false)
      expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

      act(() => {
        vi.advanceTimersByTime(10000)
      })
      expect(region.getAttribute("data-state")).toBe("failed")
      expect(region.hasAttribute("data-demo-playing")).toBe(false)

      fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
      act(() => {
        vi.advanceTimersByTime(DEMO_FINISH_MS)
      })
      expect(region.getAttribute("data-state")).toBe("idle")
      expect(region.hasAttribute("data-demo-playing")).toBe(false)
      expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

      fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
      unmount()
      act(() => {
        vi.advanceTimersByTime(10000)
      })
      expect(errorSpy).not.toHaveBeenCalled()
    } finally {
      errorSpy.mockRestore()
      vi.useRealTimers()
    }
  })

  test("keyboard navigation activates idle notch trigger, Escape resets, and Space signs passkey", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const region = screen.getByRole("region", { name: "Dynamic Island FaceID" })
    const wakeBtn = screen.getByRole("button", { name: "Wake FaceID Notch" })

    wakeBtn.focus()
    await user.keyboard("{Enter}")
    expect(region.getAttribute("data-state")).toBe("scanning")

    await user.keyboard("{Escape}")
    expect(region.getAttribute("data-state")).toBe("idle")

    const signBtn = screen.getByRole("button", { name: "Sign with Passkey" })
    signBtn.focus()
    await user.keyboard(" ")
    expect(region.getAttribute("data-state")).toBe("approved-sheet")
    expect(screen.getByText(`Sig ${PASSKEY_PAYLOAD.signatureHash}`)).toBeTruthy()

    const dismissBtn = screen.getByRole("button", { name: "Dismiss Receipt" })
    dismissBtn.focus()
    await user.keyboard("{Enter}")
    expect(region.getAttribute("data-state")).toBe("idle")
  })

  test("agent.act() operates faceid-island actions and enforces data-agent-confirm on Sign with Passkey", async () => {
    approveConfirm = false
    render(<Demo agent={sharedAgent} />)
    const region = screen.getByRole("region", { name: "Dynamic Island FaceID" })

    const scanRes = await sharedAgent.act({
      steps: [
        { ref: "Dynamic Island FaceID", action: "startScan" },
        { ref: "Dynamic Island FaceID", action: "verify" },
      ],
    })
    expect(scanRes.ok, scanRes.error?.message).toBe(true)
    expect(region.getAttribute("data-state")).toBe("verified")

    const failRes = await sharedAgent.act({
      steps: [{ ref: "Dynamic Island FaceID", action: "simulateFail" }],
    })
    expect(failRes.ok, failRes.error?.message).toBe(true)
    expect(region.getAttribute("data-state")).toBe("failed")

    const resetRes = await sharedAgent.act({
      steps: [{ ref: "Dynamic Island FaceID", action: "reset" }],
    })
    expect(resetRes.ok, resetRes.error?.message).toBe(true)
    expect(region.getAttribute("data-state")).toBe("idle")

    const demoStartRes = await sharedAgent.act({
      steps: [{ ref: "Dynamic Island FaceID", action: "playDemo" }],
    })
    expect(demoStartRes.ok, demoStartRes.error?.message).toBe(true)
    expect(region.hasAttribute("data-demo-playing")).toBe(true)

    const demoStopRes = await sharedAgent.act({
      steps: [{ ref: "Dynamic Island FaceID", action: "stopDemo" }],
    })
    expect(demoStopRes.ok, demoStopRes.error?.message).toBe(true)
    expect(region.hasAttribute("data-demo-playing")).toBe(false)

    const refused = await sharedAgent.act({
      steps: [{ ref: "Sign with Passkey", action: "press" }],
    })
    expect(refused.ok).toBe(false)
    expect(refused.error?.message).toMatch(/said no|Needs a person/i)
    expect(region.getAttribute("data-state")).not.toBe("approved-sheet")

    approveConfirm = true
    const approved = await sharedAgent.act({
      steps: [{ ref: "Sign with Passkey", action: "press" }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    await waitFor(() => {
      expect(region.getAttribute("data-state")).toBe("approved-sheet")
      expect(
        screen.getByText(`Sig ${PASSKEY_PAYLOAD.signatureHash}`)
      ).toBeTruthy()
    })
  })

  test("local agent fallback displays data-agent-confirm approval banner when requesting protected sign", async () => {
    const user = userEvent.setup()
    render(<Demo />)

    const region = screen.getByRole("region", { name: "Dynamic Island FaceID" })
    await user.click(
      screen.getByRole("button", { name: /Agent: Request Protected Sign/i })
    )

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "data-agent-confirm Gate"
      )
    })

    await user.click(screen.getByRole("button", { name: "Deny Agent" }))
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull()
    })
    expect(region.getAttribute("data-state")).toBe("idle")

    await user.click(
      screen.getByRole("button", { name: /Agent: Request Protected Sign/i })
    )
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeTruthy()
    })
    await user.click(
      screen.getByRole("button", { name: "Approve Passkey Sign" })
    )
    await waitFor(() => {
      expect(region.getAttribute("data-state")).toBe("approved-sheet")
    })
  })

  test("renders and operates cleanly inside an RTL container", async () => {
    const user = userEvent.setup()
    render(
      <div dir="rtl">
        <Demo agent={sharedAgent} />
      </div>
    )
    const region = screen.getByRole("region", { name: "Dynamic Island FaceID" })
    expect(region.getAttribute("data-state")).toBe("idle")

    await user.click(
      screen.getByRole("button", { name: "Authenticate Passkey" })
    )
    expect(region.getAttribute("data-state")).toBe("scanning")
    await user.keyboard("{Escape}")
    expect(region.getAttribute("data-state")).toBe("idle")
  })
})
