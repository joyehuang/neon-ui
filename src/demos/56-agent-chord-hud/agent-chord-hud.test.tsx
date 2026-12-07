import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { CHORD_TIMEOUT_MS, DEMO_DURATION_MS } from "./data"
import { Demo, meta } from "./index"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

afterEach(cleanup)

const sharedAgent = createAgent()

describe("A09 · Chord Studio · Mechanical Key HUD", () => {
  test("exports required meta contract and renders initial 6 issues across Inbox, Priority, and Done", () => {
    expect(meta.id).toBe("56-agent-chord-hud")
    expect(meta.number).toBe("A09")
    expect(meta.title).toBe("Chord Studio · Mechanical Key HUD")
    expect(meta.inspiredBy).toBe("Linear Shortcuts · Vim Chords · Braun Keycaps")
    expect(meta.uiSdkBehaviors).toEqual([
      "Shortcuts (chords)",
      "Listbox",
      "SegmentedControl",
      "Button",
      "createAgent",
    ])

    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>(".demo-agent-chord-hud")!
    expect(root.getAttribute("data-view")).toBe("inbox")

    const options = screen.getAllByRole("option")
    expect(options).toHaveLength(3)
    expect(options[0].textContent).toContain("ENG-412")
    expect(options[0].getAttribute("aria-selected")).toBe("true")

    expect(screen.getByRole("radio", { name: "Inbox" }).getAttribute("aria-checked")).toBe("true")
    expect(screen.getByRole("button", { name: "Key G" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Key S" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Key A" })).toBeTruthy()
    expect(screen.getByRole("status", { name: "Armed Chord Buffer HUD" })).toBeTruthy()
  })

  test("executes real multi-key keyboard chords (g p, j/k, s d, s p, g i, g d, Escape, timeout)", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>(".demo-agent-chord-hud")!
    const hud = screen.getByRole("status", { name: "Armed Chord Buffer HUD" })

    await user.keyboard("g")
    expect(root.getAttribute("data-armed")).toBe("g")
    expect(hud.textContent).toContain("waiting for 2nd key")
    expect(
      screen.getByRole("button", { name: "Key G" }).hasAttribute("data-armed")
    ).toBe(true)
    expect(
      screen
        .getByRole("button", { name: "Key P" })
        .hasAttribute("data-valid-next")
    ).toBe(true)

    await user.keyboard("p")
    expect(root.hasAttribute("data-armed")).toBe(false)
    expect(root.getAttribute("data-view")).toBe("priority")
    expect(
      screen.getByRole("radio", { name: "Priority" }).getAttribute("aria-checked")
    ).toBe("true")

    const priorityOptions = screen.getAllByRole("option")
    expect(priorityOptions).toHaveLength(2)
    expect(priorityOptions[0].textContent).toContain("ENG-404")
    expect(priorityOptions[0].getAttribute("aria-selected")).toBe("true")

    await user.keyboard("j")
    expect(screen.getAllByRole("option")[1].getAttribute("aria-selected")).toBe(
      "true"
    )
    expect(screen.getAllByRole("option")[1].textContent).toContain("ENG-409")

    await user.keyboard("k")
    expect(screen.getAllByRole("option")[0].getAttribute("aria-selected")).toBe(
      "true"
    )

    await user.keyboard("j")
    await user.keyboard("s")
    expect(root.getAttribute("data-armed")).toBe("s")
    expect(hud.textContent).toContain("P · D")

    await user.keyboard("d")
    expect(root.hasAttribute("data-armed")).toBe(false)
    expect(screen.getAllByRole("option")).toHaveLength(1)
    expect(hud.textContent).toContain("ENG-409 moved to Done")

    await user.keyboard("g")
    await user.keyboard("d")
    expect(root.getAttribute("data-view")).toBe("done")
    expect(screen.getAllByRole("option")).toHaveLength(2)
    expect(
      screen
        .getAllByRole("option")
        .some((opt) => opt.textContent?.includes("ENG-409"))
    ).toBe(true)

    await user.keyboard("g")
    await user.keyboard("i")
    expect(root.getAttribute("data-view")).toBe("inbox")

    await user.keyboard("s")
    await user.keyboard("p")
    expect(screen.getAllByRole("option")).toHaveLength(2)
    await user.keyboard("g")
    await user.keyboard("p")
    expect(
      screen
        .getAllByRole("option")
        .some(
          (opt) =>
            opt.textContent?.includes("ENG-412") &&
            opt.getAttribute("data-priority") === "urgent"
        )
    ).toBe(true)

    await user.keyboard("g")
    expect(root.getAttribute("data-armed")).toBe("g")
    await user.keyboard("{Escape}")
    expect(root.hasAttribute("data-armed")).toBe(false)
    expect(hud.textContent).toContain("cancelled")
  })

  test("multi-key chords still fire when focus is inside the Listbox", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>(".demo-agent-chord-hud")!

    const firstOption = screen.getAllByRole("option")[0]
    firstOption.focus()
    expect(document.activeElement).toBe(firstOption)

    await user.keyboard("gp")
    expect(root.getAttribute("data-view")).toBe("priority")
  })

  test("armed chord expires cleanly after timeout", async () => {
    vi.useFakeTimers()
    try {
      const { container } = render(<Demo agent={sharedAgent} />)
      const root = container.querySelector<HTMLElement>(".demo-agent-chord-hud")!
      const hud = screen.getByRole("status", { name: "Armed Chord Buffer HUD" })

      fireEvent.keyDown(document, { key: "g" })
      expect(root.getAttribute("data-armed")).toBe("g")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(CHORD_TIMEOUT_MS + 50)
      })
      expect(root.hasAttribute("data-armed")).toBe(false)
      expect(hud.textContent).toContain("timed out")
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  test("clicking sculpted mechanical keycaps dispatches the real chord sequence", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>(".demo-agent-chord-hud")!

    await user.click(screen.getByRole("button", { name: "Key G" }))
    expect(root.getAttribute("data-armed")).toBe("g")

    await user.click(screen.getByRole("button", { name: "Key P" }))
    expect(root.getAttribute("data-view")).toBe("priority")
    expect(root.hasAttribute("data-armed")).toBe(false)

    await user.click(screen.getByRole("button", { name: "Key J" }))
    expect(screen.getAllByRole("option")[1].getAttribute("aria-selected")).toBe(
      "true"
    )

    await user.click(screen.getByRole("button", { name: "Key S" }))
    expect(root.getAttribute("data-armed")).toBe("s")

    await user.click(screen.getByRole("button", { name: "Key D" }))
    expect(screen.getAllByRole("option")).toHaveLength(1)

    await user.click(screen.getByRole("button", { name: "Key A" }))
    await vi.waitFor(() => {
      expect(root.getAttribute("data-view")).toBe("inbox")
      expect(screen.queryAllByRole("option")).toHaveLength(0)
    })
    expect(screen.getByText(/Inbox Zero/)).toBeTruthy()
    expect(
      screen.getByRole("status", { name: "Armed Chord Buffer HUD" }).textContent
    ).toContain("SRC: AGENT")
  })

  test("Play Demo runs full 8.5s choreography and Stop cancels cleanly with zero leaked timers", async () => {
    vi.useFakeTimers()
    try {
      const { container } = render(<Demo agent={sharedAgent} />)
      const root = container.querySelector<HTMLElement>(".demo-agent-chord-hud")!

      fireEvent.click(screen.getByRole("button", { name: /Play Demo/ }))
      expect(screen.getByRole("button", { name: /Stop Demo/ })).toBeTruthy()
      expect(root.hasAttribute("data-playing-demo")).toBe(true)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(500)
      })
      expect(root.getAttribute("data-armed")).toBe("g")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(750)
      })
      expect(root.getAttribute("data-view")).toBe("priority")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1100)
      })
      expect(screen.getAllByRole("option")[1].getAttribute("aria-selected")).toBe(
        "true"
      )

      fireEvent.click(screen.getByRole("button", { name: /Stop Demo/ }))
      expect(root.hasAttribute("data-playing-demo")).toBe(false)
      expect(screen.getByRole("button", { name: /Play Demo/ })).toBeTruthy()
      expect(vi.getTimerCount()).toBe(0)

      fireEvent.click(screen.getByRole("button", { name: /Play Demo/ }))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(DEMO_DURATION_MS + 300)
      })
      expect(root.hasAttribute("data-playing-demo")).toBe(false)
      expect(root.getAttribute("data-view")).toBe("inbox")
      expect(screen.queryAllByRole("option")).toHaveLength(0)
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  test("agent.snapshot() names every control and agent.act() converges on the same semantic commands", async () => {
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector<HTMLElement>(".demo-agent-chord-hud")!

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
    for (const expected of [
      "Issue View",
      "Issue Queue",
      "Escalate to Urgent",
      "Mark Issue Done",
      "Auto-Triage Inbox",
      "Reset Board",
      "Key G",
      "Key S",
      "Key A",
    ]) {
      expect(labels, `${expected} missing from snapshot`).toContain(expected)
    }

    const stepResult = await sharedAgent.act({
      steps: [
        { ref: "Issue View", action: "setValue", args: ["Priority"] },
        { ref: "Issue Queue", action: "setValue", args: ["ENG-409"] },
        { ref: "Mark Issue Done", action: "press" },
        { ref: "Issue View", action: "setValue", args: ["Done"] },
      ],
    })
    expect(stepResult.ok, stepResult.error?.message).toBe(true)
    expect(root.getAttribute("data-view")).toBe("done")
    expect(screen.getAllByRole("option")).toHaveLength(2)
    expect(
      screen
        .getAllByRole("option")
        .some((opt) => opt.textContent?.includes("ENG-409"))
    ).toBe(true)

    const triageResult = await sharedAgent.act({
      steps: [{ ref: "Auto-Triage Inbox", action: "press" }],
    })
    expect(triageResult.ok, triageResult.error?.message).toBe(true)

    const verifyInbox = await sharedAgent.act({
      steps: [{ ref: "Issue View", action: "setValue", args: ["Inbox"] }],
    })
    expect(verifyInbox.ok, verifyInbox.error?.message).toBe(true)
    expect(screen.queryAllByRole("option")).toHaveLength(0)

    const resetResult = await sharedAgent.act({
      steps: [{ ref: "Reset Board", action: "press" }],
    })
    expect(resetResult.ok, resetResult.error?.message).toBe(true)
    expect(root.getAttribute("data-view")).toBe("inbox")
    expect(screen.getAllByRole("option")).toHaveLength(3)
  })
})
