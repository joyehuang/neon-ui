import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { Demo, meta } from "./index"
import { streamIsland } from "./stream-island"

let allowConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || allowConfirm,
})

const PRIMITIVE_MARKUP = `
  <root aria-label="Agent Stream Island">
    <capsule aria-label="Stream Surface">
      <pause aria-label="Pause stream">Pause</pause>
      <list aria-label="Tool call cascade">
        <row value="t1" status="done">read_file</row>
        <detail value="t1">read output</detail>
        <row value="t2" status="done">edit_file</row>
        <detail value="t2">edit diff</detail>
        <row value="t3" status="running">run_tests</row>
        <detail value="t3">test output</detail>
      </list>
      <approve>Hold to Approve</approve>
      <reject>Reject</reject>
    </capsule>
    <composer aria-label="Prompt composer">
      <input aria-label="Command prompt" />
    </composer>
  </root>
`

afterEach(() => {
  vi.useRealTimers()
  allowConfirm = false
})

describe("streamIsland primitive", () => {
  test("createInputHistory recalls history on ArrowUp/ArrowDown and Enter runs prompt", async () => {
    const onRunPrompt = vi.fn()
    const view = mount(
      streamIsland,
      {
        defaultPrompt: "unsent draft",
        history: ["first task", "second task"],
        onRunPrompt,
      },
      PRIMITIVE_MARKUP
    )
    try {
      const input = view.root.querySelector("input")!
      input.value = "unsent draft"
      input.focus()

      await view.keys("ArrowUp")
      expect(view.state.prompt).toBe("second task")
      expect(view.changes.at(-1)).toMatchObject({
        key: "prompt",
        reason: "history-key",
      })

      await view.keys("ArrowUp")
      expect(view.state.prompt).toBe("first task")

      await view.keys("ArrowDown")
      expect(view.state.prompt).toBe("second task")

      await view.keys("ArrowDown")
      expect(view.state.prompt).toBe("unsent draft")

      input.value = "patch auth token"
      fireEvent.input(input)
      await view.keys("Enter")
      expect(view.state.phase).toBe("listening")
      expect(onRunPrompt).toHaveBeenCalledWith(
        "patch auth token",
        expect.objectContaining({ reason: "submit" })
      )
    } finally {
      view.unmount()
    }
  })

  test("createRovingFocus navigates tool rows and Space/Enter/Escape toggle diff details", async () => {
    const view = mount(
      streamIsland,
      { defaultPhase: "streaming" },
      PRIMITIVE_MARKUP
    )
    try {
      const rows = Array.from(
        view.root.querySelectorAll('[data-slot="stream-island-row"]')
      )
      expect(rows).toHaveLength(3)
      expect(
        rows.filter((el) => el.getAttribute("tabindex") === "0")
      ).toHaveLength(1)

      const firstRow = view.part("row", "t1")!
      firstRow.focus()
      expect(firstRow.getAttribute("aria-expanded")).toBe("false")

      await view.keys("ArrowDown")
      expect(document.activeElement).toBe(view.part("row", "t2"))

      await view.keys("Enter")
      expect(view.state.expandedToolId).toBe("t2")
      expect(view.part("row", "t2")?.getAttribute("aria-expanded")).toBe("true")
      expect(view.part("detail", "t2")?.isConnected).toBe(true)

      await view.keys("End")
      expect(document.activeElement).toBe(view.part("row", "t3"))

      await view.keys("Home")
      expect(document.activeElement).toBe(view.part("row", "t1"))

      await view.keys("Space")
      expect(view.state.expandedToolId).toBe("t1")

      await view.keys("Escape")
      expect(view.state.expandedToolId).toBeNull()
    } finally {
      view.unmount()
    }
  })

  test("bindHold requires full hold duration to approve, sets short-press hint, and reject cancels gate", async () => {
    vi.useFakeTimers()
    const onApprove = vi.fn()
    const onReject = vi.fn()
    const view = mount(
      streamIsland,
      {
        defaultPhase: "approval",
        holdDelay: 500,
        onApprove,
        onReject,
      },
      PRIMITIVE_MARKUP
    )
    try {
      const holdBtn = view.part("approve")!
      expect(holdBtn.getAttribute("aria-disabled")).toBeNull()

      fireEvent.pointerDown(holdBtn, { button: 0, pointerId: 1, pointerType: "mouse" })
      vi.advanceTimersByTime(120)
      fireEvent.pointerUp(holdBtn, { button: 0, pointerId: 1, pointerType: "mouse" })

      expect(view.state.phase).toBe("approval")
      expect(holdBtn.getAttribute("data-hint")).toBe("hold")
      expect(onApprove).not.toHaveBeenCalled()

      fireEvent.pointerDown(holdBtn, { button: 0, pointerId: 2, pointerType: "mouse" })
      vi.advanceTimersByTime(560)
      fireEvent.pointerUp(holdBtn, { button: 0, pointerId: 2, pointerType: "mouse" })

      expect(view.state.phase).toBe("complete")
      expect(onApprove).toHaveBeenCalledTimes(1)
    } finally {
      view.unmount()
      vi.useRealTimers()
    }

    const view2 = mount(
      streamIsland,
      { defaultPhase: "approval", onReject },
      PRIMITIVE_MARKUP
    )
    try {
      await view2.click(view2.part("reject")!)
      expect(view2.state.phase).toBe("rejected")
      expect(onReject).toHaveBeenCalledTimes(1)
    } finally {
      view2.unmount()
    }
  })

  test("pauseStream, resumeStream, setSpeed, cancel(), SSR, and RTL work cleanly", async () => {
    const onPausedChange = vi.fn((_next, details) => {
      details.cancel()
    })
    const view = mount(
      streamIsland,
      { defaultPhase: "streaming", defaultSpeed: 1, onPausedChange },
      PRIMITIVE_MARKUP
    )
    try {
      expect(view.api.pauseStream()).toBe(false)
      expect(view.state.paused).toBe(false)

      expect(view.api.setSpeed(2.25)).toBe(true)
      expect(view.state.speed).toBe(2.25)
      expect(view.root.style.getPropertyValue("--stream-speed")).toBe("2.25")
      expect(view.api.setSpeed(10)).toBe(true)
      expect(view.state.speed).toBe(2.5)
      expect(() => view.api.setSpeed(Number.NaN)).toThrow()
    } finally {
      view.unmount()
    }

    checkServer(streamIsland, { defaultPhase: "streaming" }, PRIMITIVE_MARKUP)

    document.documentElement.dir = "rtl"
    const rtlView = mount(
      streamIsland,
      { defaultPhase: "streaming" },
      PRIMITIVE_MARKUP
    )
    try {
      rtlView.part("row", "t1")!.focus()
      await rtlView.keys("ArrowDown", "Enter")
      expect(rtlView.state.expandedToolId).toBe("t2")
    } finally {
      rtlView.unmount()
      document.documentElement.dir = "ltr"
    }
  })
})

describe("Demo 17 · Dynamic Island Agent Stream", () => {
  test("exports required D3 meta contract", () => {
    expect(meta.id).toBe("17-island-stream")
    expect(meta.number).toBe("D3")
    expect(meta.title).toBe("Dynamic Island · Agent Stream")
    expect(meta.inspiredBy).toBe("Apple Siri Morph · Claude Code · Linear")
    expect(meta.uiSdkBehaviors).toContain("createInputHistory")
    expect(meta.uiSdkBehaviors).toContain("bindHold")
    expect(meta.uiSdkBehaviors).toContain("createRovingFocus")
  })

  test("scenario 1 streams 4-step tool cascade, expands inline diff, and auto-verifies", () => {
    vi.useFakeTimers()
    render(<Demo agent={sharedAgent} />)

    expect(screen.getByText("Agent Ready")).toBeTruthy()

    const chip = screen.getByRole("button", {
      name: "Fix pointer-drag race in Kanban",
    })
    fireEvent.click(chip)

    const root = screen.getByRole("region", { name: "Agent Stream Island" })
    expect(root.getAttribute("data-phase")).toBe("listening")

    act(() => {
      vi.advanceTimersByTime(560)
    })
    expect(root.getAttribute("data-phase")).toBe("thinking")

    act(() => {
      vi.advanceTimersByTime(680)
    })
    expect(root.getAttribute("data-phase")).toBe("streaming")
    expect(screen.getByText("read_file")).toBeTruthy()

    const pauseBtn = screen.getByRole("button", { name: "Pause stream" })
    fireEvent.click(pauseBtn)
    expect(root.hasAttribute("data-paused")).toBe(true)
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(root.getAttribute("data-phase")).toBe("streaming")

    fireEvent.click(screen.getByRole("button", { name: "Resume stream" }))
    expect(root.hasAttribute("data-paused")).toBe(false)

    act(() => {
      vi.advanceTimersByTime(3200)
    })
    expect(root.getAttribute("data-phase")).toBe("complete")
    expect(screen.getByText("Verified · Drag race eliminated")).toBeTruthy()

    const editRow = screen.getByRole("button", {
      name: /edit_file.*liquid-kanban\.ts/i,
    })
    expect(editRow.getAttribute("aria-expanded")).toBe("false")
    fireEvent.click(editRow)
    expect(editRow.getAttribute("aria-expanded")).toBe("true")
    expect(screen.getByText(/const horizontalIntent/)).toBeTruthy()

    fireEvent.keyDown(editRow, { key: "Escape" })
    expect(editRow.getAttribute("aria-expanded")).toBe("false")
  })

  test("prompt input submits custom command and ArrowUp/ArrowDown recalls history", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const input = screen.getByRole<HTMLInputElement>("textbox", {
      name: "Command prompt",
    })
    await user.click(input)
    await user.keyboard("{ArrowUp}")
    expect(input.value).toBe("Benchmark roving tabindex latency across 200 rows")

    await user.keyboard("{ArrowUp}")
    expect(input.value).toBe("Audit focus recovery on modal dismissal")

    await user.keyboard("{ArrowDown}{ArrowDown}")
    expect(input.value).toBe("")

    await user.type(input, "Refactor gesture lock{Enter}")
    const root = screen.getByRole("region", { name: "Agent Stream Island" })
    expect(root.getAttribute("data-phase")).toBe("listening")
    expect(input.value).toBe("")

    await user.click(input)
    await user.keyboard("{ArrowUp}")
    expect(input.value).toBe("Refactor gesture lock")
  })

  test("scenario 2 pauses at Human Approval Gate and approves via bindHold or rejects", () => {
    vi.useFakeTimers()
    render(<Demo agent={sharedAgent} />)

    fireEvent.click(
      screen.getByRole("button", { name: "Migrate OAuth to PKCE + Tests" })
    )
    act(() => {
      vi.advanceTimersByTime(4400)
    })

    const root = screen.getByRole("region", { name: "Agent Stream Island" })
    expect(root.getAttribute("data-phase")).toBe("approval")
    expect(
      screen.getByText("Human Approval Gate · OAuth PKCE Patch")
    ).toBeTruthy()

    const holdBtn = screen.getByRole("button", { name: /Hold to Approve/i })
    fireEvent.pointerDown(holdBtn, { button: 0, pointerId: 1, pointerType: "mouse" })
    act(() => {
      vi.advanceTimersByTime(100)
    })
    fireEvent.pointerUp(holdBtn, { button: 0, pointerId: 1, pointerType: "mouse" })
    expect(root.getAttribute("data-phase")).toBe("approval")
    expect(screen.getByText("Hold 0.65s to confirm")).toBeTruthy()

    fireEvent.pointerDown(holdBtn, { button: 0, pointerId: 2, pointerType: "mouse" })
    act(() => {
      vi.advanceTimersByTime(720)
    })
    fireEvent.pointerUp(holdBtn, { button: 0, pointerId: 2, pointerType: "mouse" })
    expect(root.getAttribute("data-phase")).toBe("complete")
    expect(screen.getByText("Approved · PKCE migration applied")).toBeTruthy()

    fireEvent.click(
      screen.getByRole("button", { name: "Migrate OAuth to PKCE + Tests" })
    )
    act(() => {
      vi.advanceTimersByTime(4400)
    })
    expect(root.getAttribute("data-phase")).toBe("approval")
    fireEvent.click(screen.getByRole("button", { name: "Reject" }))
    expect(root.getAttribute("data-phase")).toBe("rejected")
    expect(screen.getByText("Gate Rejected · Staged Patch Reverted")).toBeTruthy()
  })

  test("scenario 3 enforces data-agent-confirm gate and supports bindHold ship", async () => {
    vi.useFakeTimers()
    render(<Demo agent={sharedAgent} />)

    fireEvent.click(
      screen.getByRole("button", { name: "Deploy Hotfix to Production" })
    )
    act(() => {
      vi.advanceTimersByTime(3600)
    })

    const root = screen.getByRole("region", { name: "Agent Stream Island" })
    expect(root.getAttribute("data-phase")).toBe("approval")
    expect(
      screen.getByText("Production Deploy Gate · Hotfix v2.4.1")
    ).toBeTruthy()

    const confirmBtn = screen.getByRole("button", {
      name: "Confirm Production Ship",
    })
    expect(confirmBtn.getAttribute("data-agent-confirm")).toBe(
      "Deploy hotfix v2.4.1 to production edge cluster?"
    )

    vi.useRealTimers()

    const bypass = await sharedAgent.act({
      steps: [{ ref: "Agent Stream Island", action: "approveStream" }],
    })
    expect(bypass.ok).toBe(true)
    expect(root.getAttribute("data-phase")).toBe("approval")

    allowConfirm = false
    const refused = await sharedAgent.act({
      steps: [{ ref: "Confirm Production Ship", action: "press" }],
    })
    expect(refused.ok).toBe(false)
    expect(root.getAttribute("data-phase")).toBe("approval")

    allowConfirm = true
    const approved = await sharedAgent.act({
      steps: [{ ref: "Confirm Production Ship", action: "press" }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(root.getAttribute("data-phase")).toBe("complete")
    expect(screen.getByText("Shipped · Hotfix v2.4.1 live on edge")).toBeTruthy()
  })

  test("agent.snapshot() names every control and Live agent.act() Sync choreographs stream", async () => {
    render(<Demo agent={sharedAgent} />)

    const visible = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of visible) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no label`
      ).toBeTruthy()
    }

    const islandEntry = visible.find((e) => e.label === "Agent Stream Island")
    expect(islandEntry?.actions).toEqual(
      expect.arrayContaining([
        "runPrompt",
        "pauseStream",
        "resumeStream",
        "approveStream",
        "rejectStream",
        "setSpeed",
      ])
    )

    const labels = visible.map((e) => e.label)
    for (const expectedLabel of [
      "Agent Stream Island",
      "Command prompt",
      "Execute prompt",
      "Live agent.act() Sync",
      "Fix pointer-drag race in Kanban",
      "Migrate OAuth to PKCE + Tests",
      "Deploy Hotfix to Production",
    ]) {
      expect(labels, `${expectedLabel} missing from snapshot`).toContain(
        expectedLabel
      )
    }

    const directAct = await sharedAgent.act({
      steps: [
        { ref: "Agent Stream Island", action: "setSpeed", args: [2] },
        {
          ref: "Agent Stream Island",
          action: "runPrompt",
          args: ["Fix pointer-drag race in Kanban"],
        },
        { ref: "Agent Stream Island", action: "pauseStream" },
      ],
    })
    expect(directAct.ok, directAct.error?.message).toBe(true)

    const root = screen.getByRole("region", { name: "Agent Stream Island" })
    expect(root.getAttribute("data-phase")).toBe("listening")
    expect(root.hasAttribute("data-paused")).toBe(true)

    const resumeAct = await sharedAgent.act({
      steps: [{ ref: "Agent Stream Island", action: "resumeStream" }],
    })
    expect(resumeAct.ok, resumeAct.error?.message).toBe(true)
    expect(root.hasAttribute("data-paused")).toBe(false)

    fireEvent.click(
      screen.getByRole("button", { name: "Live agent.act() Sync" })
    )
    await waitFor(() => {
      expect(screen.getByText(/3 steps synced/i)).toBeTruthy()
    })
    expect(
      screen.getByRole("slider", { name: "Playback speed" }).getAttribute(
        "aria-valuetext"
      )
    ).toBe("1.75x")
    expect(
      screen.getByRole("region", { name: "Agent Stream Island" }).textContent
    ).toContain("Migrate OAuth to PKCE + Tests")
  })

  test("unmounting mid-stream cleans up timers without errors", () => {
    vi.useFakeTimers()
    const { unmount } = render(<Demo agent={sharedAgent} />)
    fireEvent.click(
      screen.getByRole("button", { name: "Fix pointer-drag race in Kanban" })
    )
    act(() => {
      vi.advanceTimersByTime(600)
    })
    unmount()
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(vi.getTimerCount()).toBe(0)
  })
})
