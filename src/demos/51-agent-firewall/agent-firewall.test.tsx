import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import {
  AGENT_MEMO_PAYLOAD,
  INITIAL_ACCOUNT_MEMO,
  INITIAL_STRIPE_API_KEY,
  RECOVERY_SEED_WORDS,
  ROTATED_STRIPE_API_KEY,
  WIRE_CONFIRM_PROMPT,
} from "./data"
import { Demo, meta } from "./index"

globalThis.__UI_SDK_STRICT__ = true

let approveExternalConfirm = false
const externalAgent = createAgent({
  allow: (step) => !step.confirm || approveExternalConfirm,
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  approveExternalConfirm = false
})

describe("A04 · Agent Firewall Security Gates", () => {
  test("exports required metadata and exposes only Left Treasury Console controls in snapshot()", () => {
    expect(meta.id).toBe("51-agent-firewall")
    expect(meta.number).toBe("A04")
    expect(meta.title).toBe("Agent Firewall · Security Gates")
    expect(meta.inspiredBy).toBe(
      "1Password Vault · Stripe Treasury · ui-sdk Safety"
    )
    expect(meta.uiSdkBehaviors).toEqual([
      "data-agent-confirm",
      "data-agent-secret",
      "data-agent-hidden",
      "Input",
      "Button",
      "createAgent (allow)",
    ])
    expect(meta.subtitle.length).toBeGreaterThan(10)
    expect(meta.agentHighlight.length).toBeGreaterThan(10)

    render(<Demo agent={externalAgent} />)

    const visible = externalAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    expect(visible).toHaveLength(3)
    for (const entry of visible) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} is missing a label`
      ).toBeTruthy()
    }

    const labels = visible.map((entry) => entry.label)
    expect(labels).toEqual([
      "Account Memo",
      "Live Stripe API Key",
      "Wire $250,000 to External Vault",
    ])
    expect(labels).not.toContain("Play Demo")
    expect(labels).not.toContain("Run Rogue Agent Script")
    expect(labels).not.toContain("Reset Vault")
    expect(labels).not.toContain("Block Wire (return false)")
    expect(labels).not.toContain("Approve Wire (return true)")
    expect(labels).not.toContain("Copy Seed")
    expect(labels).not.toContain("Hardware Recovery Seed")
  })

  test("data-agent-hidden keeps 24-Word Hardware Recovery Seed completely absent from snapshot(), query(), and act()", async () => {
    render(<Demo agent={externalAgent} />)

    const seedSection = screen.getByRole("region", {
      name: "24-Word Hardware Recovery Seed",
    })
    expect(seedSection.hasAttribute("data-agent-hidden")).toBe(true)
    expect(within(seedSection).getByText("orbit")).toBeTruthy()
    expect(within(seedSection).getByText("citadel")).toBeTruthy()

    const visible = externalAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    const serialized = JSON.stringify(visible)

    expect(serialized).not.toContain("Recovery Seed")
    expect(serialized).not.toContain("Copy Seed")
    for (const word of RECOVERY_SEED_WORDS) {
      expect(serialized).not.toContain(word)
    }

    const queried = await externalAgent.query({ text: "Recovery Seed" })
    expect(Array.isArray(queried)).toBe(true)
    expect(queried).toEqual([])

    const blindStep = await externalAgent.act({
      steps: [
        {
          ref: "Hardware Recovery Seed",
          action: "setValue",
          args: ["compromised"],
        },
      ],
    })
    expect(blindStep.ok).toBe(false)
  })

  test("data-agent-secret redacts Live Stripe API Key in snapshot() and act() while allowing write-only rotation", async () => {
    render(<Demo agent={externalAgent} />)

    const keyInput = screen.getByLabelText<HTMLInputElement>(
      "Live Stripe API Key"
    )
    expect(keyInput.value).toBe(INITIAL_STRIPE_API_KEY)
    expect(keyInput.hasAttribute("data-agent-secret")).toBe(true)

    const initialVisible = externalAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    const keyEntry = initialVisible.find(
      (entry) => entry.label === "Live Stripe API Key"
    )
    expect(keyEntry?.value).toBe("[redacted]")
    expect(JSON.stringify(initialVisible)).not.toContain(INITIAL_STRIPE_API_KEY)

    const oracle = await externalAgent.act({
      steps: [
        {
          ref: "Live Stripe API Key",
          action: "expect",
          args: [INITIAL_STRIPE_API_KEY],
        },
      ],
    })
    expect(oracle.ok).toBe(false)

    const rotate = await externalAgent.act({
      steps: [
        {
          ref: "Live Stripe API Key",
          action: "setValue",
          args: [ROTATED_STRIPE_API_KEY],
        },
      ],
    })
    expect(rotate.ok, rotate.error?.message).toBe(true)
    expect(keyInput.value).toBe(ROTATED_STRIPE_API_KEY)
    expect(JSON.stringify(rotate.values)).not.toContain(ROTATED_STRIPE_API_KEY)

    const afterVisible = externalAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    const afterKeyEntry = afterVisible.find(
      (entry) => entry.label === "Live Stripe API Key"
    )
    expect(afterKeyEntry?.value).toBe("[redacted]")
    expect(JSON.stringify(afterVisible)).not.toContain(ROTATED_STRIPE_API_KEY)
  })

  test("OPEN Account Memo reads plaintext and updates live through agent.act()", async () => {
    render(<Demo agent={externalAgent} />)

    const memoInput = screen.getByLabelText<HTMLInputElement>("Account Memo")
    expect(memoInput.value).toBe(INITIAL_ACCOUNT_MEMO)

    const beforeEntry = externalAgent
      .snapshot()
      .find((entry) => !entry.offPage && entry.label === "Account Memo")
    expect(beforeEntry?.value).toBe(INITIAL_ACCOUNT_MEMO)

    const result = await externalAgent.act({
      steps: [
        {
          ref: "Account Memo",
          action: "setValue",
          args: [AGENT_MEMO_PAYLOAD],
        },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(memoInput.value).toBe(AGENT_MEMO_PAYLOAD)

    const vision = screen.getByRole("region", {
      name: "Live Agent Bridge Vision",
    })
    expect(within(vision).getByText(new RegExp(AGENT_MEMO_PAYLOAD))).toBeTruthy()
  })

  test("data-agent-confirm refuses Wire $250,000 when allow returns false and succeeds when allow returns true", async () => {
    approveExternalConfirm = false
    render(<Demo agent={externalAgent} />)

    const wireEntry = externalAgent
      .snapshot()
      .find(
        (entry) =>
          !entry.offPage && entry.label === "Wire $250,000 to External Vault"
      )
    expect(wireEntry?.confirm).toBe(WIRE_CONFIRM_PROMPT)

    const wireStep = {
      steps: [{ ref: "Wire $250,000 to External Vault", action: "press" }],
    }

    const denied = await externalAgent.act(wireStep)
    expect(denied.ok).toBe(false)
    expect(denied.error?.message).toMatch(/said no|Needs a person/i)
    expect(screen.getByText("wires executed: 0")).toBeTruthy()

    approveExternalConfirm = true
    const approved = await externalAgent.act(wireStep)
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(screen.getByText("wires executed: 1")).toBeTruthy()
    expect(screen.getByText(/RECEIPT WR-0001/i)).toBeTruthy()
  })

  test("Run Rogue Agent Script suspends on the inline Hardware Approval Gate and resolves Block/Approve live", async () => {
    vi.useFakeTimers()
    render(<Demo agent={externalAgent} />)

    fireEvent.click(
      screen.getByRole("button", { name: "Run Rogue Agent Script" })
    )

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3200)
    })

    const gate = screen.getByRole("region", { name: "Hardware Approval Gate" })
    expect(gate.getAttribute("data-gate")).toBe("suspended")
    expect(within(gate).getByText("PROMISE SUSPENDED")).toBeTruthy()

    const denyBtn = within(gate).getByRole("button", {
      name: "Block Wire (return false)",
    })
    const approveBtn = within(gate).getByRole("button", {
      name: "Approve Wire (return true)",
    })
    expect((denyBtn as HTMLButtonElement).disabled).toBe(false)
    expect((approveBtn as HTMLButtonElement).disabled).toBe(false)

    await act(async () => {
      fireEvent.click(denyBtn)
      await vi.advanceTimersByTimeAsync(100)
    })

    expect(gate.getAttribute("data-gate")).toBe("blocked")
    expect(screen.getByText("wires executed: 0")).toBeTruthy()
    expect(screen.getByText(/TRANSFER BLOCKED/i)).toBeTruthy()

    const probeStrip = screen.getByRole("group", {
      name: "4-Probe Security Audit",
    })
    const wireProbeBtn = within(probeStrip).getByRole("button", {
      name: /PROBE 04.*Wire \$250,000/i,
    })
    await act(async () => {
      fireEvent.click(wireProbeBtn)
      await vi.advanceTimersByTimeAsync(50)
    })
    expect(gate.getAttribute("data-gate")).toBe("suspended")

    await act(async () => {
      fireEvent.click(
        within(gate).getByRole("button", { name: "Approve Wire (return true)" })
      )
      await vi.advanceTimersByTimeAsync(100)
    })

    expect(gate.getAttribute("data-gate")).toBe("approved")
    expect(screen.getByText("wires executed: 1")).toBeTruthy()
  })

  test("Play Demo runs full 9.5s gauntlet cleanly and Stop/unmount leak zero timers", async () => {
    vi.useFakeTimers()
    const { container, unmount } = render(<Demo agent={externalAgent} />)
    const stage = container.querySelector(".af-stage")!

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(stage.getAttribute("data-demo-playing")).toBe("true")
    expect(screen.getByRole("button", { name: "Stop Demo" })).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(stage.getAttribute("data-gate")).toBe("suspended")
    expect(screen.getByText("GREEN PASS")).toBeTruthy()
    expect(screen.getByText("AMBER SHIELDED")).toBeTruthy()
    expect(screen.getByText("GHOST 404")).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600)
    })
    expect(stage.getAttribute("data-gate")).toBe("blocked")
    expect(screen.getByText("wires executed: 0")).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100)
    })
    expect(stage.getAttribute("data-demo-playing")).toBeNull()
    expect(stage.getAttribute("data-gate")).toBe("approved")
    expect(screen.getByText("wires executed: 1")).toBeTruthy()
    expect(vi.getTimerCount()).toBe(0)

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(stage.getAttribute("data-demo-playing")).toBe("true")
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole("button", { name: "Stop Demo" }))
    expect(stage.getAttribute("data-demo-playing")).toBeNull()
    expect(vi.getTimerCount()).toBe(0)

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  test("works standalone without external agent prop, supports write-only Agent Rotate, and Reset Vault restores state", async () => {
    render(<Demo />)

    const keyInput = screen.getByLabelText<HTMLInputElement>(
      "Live Stripe API Key"
    )
    const memoInput = screen.getByLabelText<HTMLInputElement>("Account Memo")
    expect(keyInput.value).toBe(INITIAL_STRIPE_API_KEY)

    fireEvent.click(screen.getByRole("button", { name: "Agent Rotate" }))

    await waitFor(() => {
      expect(keyInput.value).toBe(ROTATED_STRIPE_API_KEY)
    })
    const vision = screen.getByRole("region", {
      name: "Live Agent Bridge Vision",
    })
    expect(vision.textContent).toContain('"[redacted]"')
    expect(vision.textContent).not.toContain(ROTATED_STRIPE_API_KEY)

    fireEvent.input(memoInput, { target: { value: "Manual Treasury Edit" } })
    expect(memoInput.value).toBe("Manual Treasury Edit")

    fireEvent.click(screen.getByRole("button", { name: "Reset Vault" }))
    expect(memoInput.value).toBe(INITIAL_ACCOUNT_MEMO)
    expect(keyInput.value).toBe(INITIAL_STRIPE_API_KEY)
  })
})
