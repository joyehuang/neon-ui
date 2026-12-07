import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { parseTranscriptTokens, resolveVoicePreset, VOICE_PRESETS } from "./data"
import { Demo, meta } from "./index"
import { voiceIsland } from "./voice-island"

let approveConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const PRIMITIVE_MARKUP = `
  <root aria-label="Fluid Voice Island">
    <island>
      <wave></wave>
      <transcript></transcript>
      <tokens></tokens>
      <receipt>Dispatched</receipt>
    </island>
    <trigger aria-label="Hold to Speak Microphone">Hold to Speak</trigger>
    <presets aria-label="Voice Command Presets">
      <preset value="deploy-canary">Deploy canary to fra1 and watch p99</preset>
      <preset value="squash-commits">Squash last 3 commits and open PR</preset>
      <preset value="rollback-staging">Rollback staging database snapshot</preset>
    </presets>
  </root>
`

afterEach(() => {
  vi.useRealTimers()
})

describe("voice preset parser helpers", () => {
  test("resolves presets by id, short label, or utterance and unlocks tokens progressively", () => {
    const deploy = resolveVoicePreset("deploy-canary")
    expect(deploy?.id).toBe("deploy-canary")
    expect(resolveVoicePreset("Squash last 3 commits and open PR")?.id).toBe(
      "squash-commits"
    )
    expect(resolveVoicePreset("rollback")?.id).toBe("rollback-staging")
    expect(resolveVoicePreset("unknown-intent")).toBeNull()

    expect(parseTranscriptTokens(deploy!, 0, "listening")).toHaveLength(0)
    expect(parseTranscriptTokens(deploy!, 1, "transcribing")).toHaveLength(1)
    expect(parseTranscriptTokens(deploy!, 4, "transcribing")).toHaveLength(2)
    expect(parseTranscriptTokens(deploy!, 7, "parsed")).toHaveLength(3)
  })
})

describe("voiceIsland primitive", () => {
  test("streams words into parsed tokens, dispatches receipt, resets on Escape, and cleans up timers", async () => {
    vi.useFakeTimers()
    const onExecute = vi.fn()
    const view = mount(
      voiceIsland,
      { defaultPresetId: "deploy-canary", onExecute, wordIntervalMs: 50 },
      PRIMITIVE_MARKUP
    )
    try {
      expect(view.state.phase).toBe("dormant")
      expect(view.part("receipt")?.isConnected).toBe(false)

      view.api.selectPreset("squash-commits")
      expect(view.state.presetId).toBe("squash-commits")
      expect(view.state.phase).toBe("listening")

      await vi.advanceTimersByTimeAsync(250)
      expect(view.state.phase).toBe("transcribing")
      expect(view.state.visibleWords).toBeGreaterThanOrEqual(1)

      await vi.advanceTimersByTimeAsync(700)
      expect(view.state.phase).toBe("parsed")
      expect(view.state.visibleWords).toBe(VOICE_PRESETS[1].words.length)

      expect(view.api.executeCommand()).toBe(true)
      expect(view.state.phase).toBe("dispatched")
      expect(view.part("receipt")?.isConnected).toBe(true)
      expect(onExecute).toHaveBeenCalledTimes(1)

      fireEvent.keyDown(view.root, { key: "Escape" })
      expect(view.state.phase).toBe("dormant")
      expect(view.part("receipt")?.isConnected).toBe(false)
      expect(document.activeElement).toBe(view.part("trigger"))
    } finally {
      view.unmount()
    }
    await vi.advanceTimersByTimeAsync(2000)
    expect(onExecute).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  test("presets toolbar uses horizontal roving focus and supports server render + RTL", async () => {
    const html = checkServer(
      voiceIsland,
      { defaultPresetId: "deploy-canary" },
      PRIMITIVE_MARKUP
    )
    expect(html).toContain('role="region"')
    expect(html).toContain('data-phase="dormant"')
    expect(html).toContain('role="toolbar"')

    await checkDirection(
      voiceIsland,
      { defaultPresetId: "deploy-canary" },
      PRIMITIVE_MARKUP
    )

    const view = mount(
      voiceIsland,
      { defaultPresetId: "deploy-canary" },
      PRIMITIVE_MARKUP
    )
    try {
      const buttons = Array.from(
        view.root.querySelectorAll('[data-slot="voice-island-preset"]')
      )
      expect(buttons).toHaveLength(3)
      expect(
        buttons.filter((el) => el.getAttribute("tabindex") === "0")
      ).toHaveLength(1)

      const first = view.part("preset", "deploy-canary")!
      first.focus()
      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("preset", "squash-commits"))
      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(
        view.part("preset", "rollback-staging")
      )
      await view.keys("Enter")
      expect(view.state.presetId).toBe("rollback-staging")
      expect(view.state.phase).toBe("listening")
    } finally {
      view.unmount()
    }
  })

  test("hold-to-speak bindHold charges while held and starts streaming once delay completes", async () => {
    vi.useFakeTimers()
    const view = mount(
      voiceIsland,
      { defaultPresetId: "deploy-canary", holdDelay: 250, wordIntervalMs: 40 },
      PRIMITIVE_MARKUP
    )
    try {
      const trigger = view.part("trigger")!
      fireEvent(
        trigger,
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 3,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      expect(view.state.holding).toBe(true)
      expect(view.state.phase).toBe("listening")
      expect(trigger.hasAttribute("data-holding")).toBe(true)

      await vi.advanceTimersByTimeAsync(260)
      expect(view.state.held).toBe(true)
      expect(view.state.holding).toBe(false)

      fireEvent(
        trigger,
        new PointerEvent("pointerup", {
          button: 0,
          pointerId: 3,
          pointerType: "mouse",
          bubbles: true,
        })
      )

      await vi.advanceTimersByTimeAsync(800)
      expect(view.state.phase).toBe("parsed")
    } finally {
      view.unmount()
    }
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe("Dynamic Island · Fluid Voice Ribbon demo", () => {
  test("exports required metadata and renders dormant obsidian island safely without Canvas 2D", () => {
    expect(meta.id).toBe("37-di-voice")
    expect(meta.number).toBe("I15")
    expect(meta.title).toBe("Dynamic Island · Fluid Voice Ribbon")
    expect(meta.inspiredBy).toBe(
      "Apple Siri Ribbon · Wispr Flow · Dynamic Island"
    )

    const { container } = render(<Demo />)
    const root = container.querySelector('[data-slot="voice-island"]')!
    expect(root.getAttribute("data-phase")).toBe("dormant")
    expect(
      screen.getByRole("button", { name: "Hold to Speak Microphone" })
    ).toBeTruthy()
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
    expect(container.querySelector("canvas.dv-wave-canvas")).toBeTruthy()
  })

  test("clicking a voice preset streams words, snaps structured command chips, and executes into Command Dispatched receipt", async () => {
    vi.useFakeTimers()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="voice-island"]')!

    const canaryBtn = screen.getByRole("button", {
      name: /Deploy canary to fra1 and watch p99/i,
    })
    fireEvent.click(canaryBtn)
    expect(root.getAttribute("data-phase")).toBe("listening")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(250)
    })
    expect(root.getAttribute("data-phase")).toBe("transcribing")
    expect(screen.getByText("Deploy")).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100)
    })
    expect(root.getAttribute("data-phase")).toBe("parsed")
    const tokensEl = container.querySelector<HTMLElement>(
      '[data-slot="voice-island-tokens"]'
    )!
    expect(within(tokensEl).getByText("ACTION:")).toBeTruthy()
    expect(within(tokensEl).getByText("deploy")).toBeTruthy()
    expect(within(tokensEl).getByText("TARGET:")).toBeTruthy()
    expect(within(tokensEl).getByText("fra1")).toBeTruthy()
    expect(within(tokensEl).getByText("GUARD:")).toBeTruthy()
    expect(within(tokensEl).getByText("p99 < 120ms")).toBeTruthy()

    const execBtn = screen.getByRole("button", { name: "Execute Command" })
    expect(execBtn.getAttribute("data-agent-confirm")).toContain("fra1")
    fireEvent.click(execBtn)

    expect(root.getAttribute("data-phase")).toBe("dispatched")
    const receiptEl = container.querySelector<HTMLElement>(
      '[data-slot="voice-island-receipt"]'
    )!
    expect(within(receiptEl).getByText("Command Dispatched ✓")).toBeTruthy()
    expect(
      within(receiptEl).getByText(/Canary v2\.14\.8 live on fra1/i)
    ).toBeTruthy()
  })

  test("Play Demo choreographs the complete voice lifecycle and Stop/unmount leaks zero timers or rAF", async () => {
    vi.useFakeTimers()
    const rafSpy = vi.spyOn(window, "requestAnimationFrame")
    const cancelSpy = vi.spyOn(window, "cancelAnimationFrame")

    const { container, unmount } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="voice-island"]')!

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(root.hasAttribute("data-demo-playing")).toBe(true)
    expect(screen.getByRole("button", { name: "Stop Demo" })).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(120)
    })
    expect(root.getAttribute("data-phase")).toBe("listening")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(700)
    })
    expect(root.getAttribute("data-phase")).toBe("transcribing")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100)
    })
    expect(root.getAttribute("data-phase")).toBe("parsed")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100)
    })
    expect(root.getAttribute("data-phase")).toBe("dispatched")
    expect(screen.getByText("Command Dispatched ✓")).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500)
    })
    expect(root.getAttribute("data-phase")).toBe("dormant")
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
    expect(vi.getTimerCount()).toBe(0)

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(root.hasAttribute("data-demo-playing")).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Stop Demo" }))
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
    expect(root.getAttribute("data-phase")).toBe("dormant")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })
    expect(root.getAttribute("data-phase")).toBe("dormant")
    expect(vi.getTimerCount()).toBe(0)

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    unmount()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })
    expect(vi.getTimerCount()).toBe(0)
    expect(cancelSpy.mock.calls.length).toBeGreaterThanOrEqual(
      rafSpy.mock.calls.length
    )

    rafSpy.mockRestore()
    cancelSpy.mockRestore()
  })

  test("keyboard access moves through voice presets, activates via Enter, and resets on Escape", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="voice-island"]')!

    const firstPreset = screen.getByRole("button", {
      name: /Deploy canary to fra1 and watch p99/i,
    })
    const secondPreset = screen.getByRole("button", {
      name: /Squash last 3 commits and open PR/i,
    })
    const trigger = screen.getByRole("button", {
      name: "Hold to Speak Microphone",
    })

    firstPreset.focus()
    await user.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(secondPreset)

    await user.keyboard("{Enter}")
    expect(root.getAttribute("data-preset")).toBe("squash-commits")
    expect(root.getAttribute("data-phase")).toBe("listening")

    await user.keyboard("{Escape}")
    expect(root.getAttribute("data-phase")).toBe("dormant")
    expect(document.activeElement).toBe(trigger)
  })

  test("agent.snapshot() names every control and agent.act() gates Execute Command behind data-agent-confirm", async () => {
    approveConfirm = false
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="voice-island"]')!

    const entries = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const entry of entries) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} is missing a label`
      ).toBeTruthy()
    }
    const labels = entries.map((entry) => entry.label)
    expect(labels).toContain("Fluid Voice Island")
    expect(labels).toContain("Play Demo")
    expect(labels).toContain("Reset Session")

    const islandEntry = entries.find(
      (entry) => entry.label === "Fluid Voice Island"
    )
    expect(islandEntry?.actions).toEqual(
      expect.arrayContaining([
        "startListening",
        "selectPreset",
        "executeCommand",
        "reset",
        "playDemo",
        "stopDemo",
      ])
    )

    const selectRes = await sharedAgent.act({
      steps: [
        {
          ref: "Fluid Voice Island",
          action: "selectPreset",
          args: ["Rollback staging database snapshot"],
        },
      ],
    })
    expect(selectRes.ok, selectRes.error?.message).toBe(true)
    expect(root.getAttribute("data-preset")).toBe("rollback-staging")

    const refused = await sharedAgent.act({
      steps: [{ ref: "Execute Command", action: "press" }],
    })
    expect(refused.ok).toBe(false)
    expect(refused.error?.message).toMatch(/said no|Needs a person/i)
    expect(root.getAttribute("data-phase")).not.toBe("dispatched")

    approveConfirm = true
    const approved = await sharedAgent.act({
      steps: [{ ref: "Execute Command", action: "press" }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(root.getAttribute("data-phase")).toBe("dispatched")
    const receiptEl = container.querySelector<HTMLElement>(
      '[data-slot="voice-island-receipt"]'
    )!
    expect(within(receiptEl).getByText("Command Dispatched ✓")).toBeTruthy()
    expect(
      within(receiptEl).getByText(/staging-db restored to snap_0941z/i)
    ).toBeTruthy()

    const resetRes = await sharedAgent.act({
      steps: [{ ref: "Fluid Voice Island", action: "reset" }],
    })
    expect(resetRes.ok, resetRes.error?.message).toBe(true)
    expect(root.getAttribute("data-phase")).toBe("dormant")
  })

  test("Canvas 2D renderer draws pearl, amber, and emerald harmonic ribbons and cancels rAF on unmount", () => {
    const strokes: string[] = []
    const mockCtx = {
      clearRect: vi.fn(),
      setTransform: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(() => {
        strokes.push(mockCtx.strokeStyle)
      }),
      strokeStyle: "",
      fillStyle: "",
      lineWidth: 1,
      lineJoin: "round",
      lineCap: "round",
    }
    const getCtxSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(mockCtx as unknown as CanvasRenderingContext2D)

    const queued: FrameRequestCallback[] = []
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb) => {
        queued.push(cb)
        return queued.length
      })
    const cancelSpy = vi
      .spyOn(window, "cancelAnimationFrame")
      .mockImplementation(() => {})

    try {
      const { unmount } = render(<Demo />)
      expect(queued.length).toBeGreaterThanOrEqual(1)
      queued[0](16)

      expect(strokes).toContain("rgba(255, 255, 255, 0.88)")
      expect(strokes).toContain("rgba(245, 158, 11, 0.55)")
      expect(strokes).toContain("rgba(34, 197, 94, 0.45)")

      unmount()
      expect(cancelSpy).toHaveBeenCalled()
    } finally {
      getCtxSpy.mockRestore()
      rafSpy.mockRestore()
      cancelSpy.mockRestore()
    }
  })
})
