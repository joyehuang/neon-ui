import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { ENCLAVE_KEYS, INNERMOST_TARGET_LABELS } from "./data"
import { Demo, meta } from "./index"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

const agent = createAgent()

afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

describe("A03 · X-Ray Vault · 4-Layer Penetration", () => {
  test("exports complete GalleryDemoMeta and boots with all 4 layers sealed and named snapshot entries", () => {
    expect(meta.id).toBe("50-agent-xray-vault")
    expect(meta.number).toBe("A03")
    expect(meta.title).toBe("X-Ray Vault · 4-Layer Penetration")
    expect(meta.inspiredBy).toBe("Apple X-Ray Blueprint · ui-sdk reveals")
    expect(meta.uiSdkBehaviors).toEqual([
      "Accordion (reveals)",
      "Tabs (reveals)",
      "Collapsible (reveals)",
      "Switch",
      "Slider",
      "createAgent",
    ])
    expect(meta.subtitle.length).toBeGreaterThan(20)
    expect(meta.agentHighlight.length).toBeGreaterThan(20)

    render(<Demo agent={agent} />)

    expect(screen.queryByRole("switch", { name: "Quantum Shield" })).toBeNull()
    expect(screen.queryByRole("slider", { name: "Entropy Bits" })).toBeNull()
    expect(
      screen.queryByRole("button", { name: "Rotate Enclave Key" })
    ).toBeNull()

    const visible = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    expect(visible.length).toBe(1)
    for (const entry of visible) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }
    expect(visible.map((entry) => entry.label)).toContain("Vault Perimeter")
    expect(screen.getByText(/1 mounted · 3\/3 buried/i)).toBeTruthy()
  })

  test("penetrates all 4 closed layers via one real agent.act() call to flip Quantum Shield and exposes every named control", async () => {
    render(<Demo agent={agent} />)

    expect(screen.queryByRole("switch", { name: "Quantum Shield" })).toBeNull()

    const result = await agent.act({
      steps: [
        {
          ref: "Hardware Enclave Controls",
          action: "setOpen",
          args: [true],
        },
        {
          ref: "Quantum Shield",
          action: "setChecked",
          args: [true],
        },
      ],
    })

    expect(result.ok, result.error?.message).toBe(true)

    const shieldSwitch = await screen.findByRole("switch", {
      name: "Quantum Shield",
    })
    expect(shieldSwitch.getAttribute("aria-checked")).toBe("true")
    expect(
      screen.getByRole("tab", { name: "Deep Vault" }).getAttribute("aria-selected")
    ).toBe("true")
    expect(
      screen
        .getByRole("button", { name: "Hardware Enclave Controls" })
        .getAttribute("aria-expanded")
    ).toBe("true")

    const visible = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of visible) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }

    const labels = visible.map((entry) => entry.label)
    for (const expectedLabel of [
      "Vault Perimeter",
      "Security Core Sectors",
      "Hardware Enclave Controls",
      ...INNERMOST_TARGET_LABELS,
    ]) {
      expect(labels, `${expectedLabel} missing from snapshot`).toContain(
        expectedLabel
      )
    }

    await waitFor(() => {
      expect(screen.getAllByText("REVEALED BY AGENT").length).toBe(3)
      expect(screen.getByText("MUTATED BY AGENT")).toBeTruthy()
      expect(screen.getByText(/6 mounted · 0\/3 buried/i)).toBeTruthy()
    })
  })

  test("penetrates collapsed layers via real agent.act() to set Entropy Bits to 256 and rotate the enclave key", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    const entropyResult = await agent.act({
      steps: [
        { ref: "Security Core", action: "open" },
        { ref: "Entropy Bits", action: "setValue", args: [256] },
      ],
    })
    expect(entropyResult.ok, entropyResult.error?.message).toBe(true)

    const slider = (await screen.findByRole("slider", {
      name: "Entropy Bits",
    })) as HTMLInputElement
    expect(slider.value).toBe("256")

    await user.click(
      screen.getByRole("button", { name: "Collapse All 4 Layers" })
    )
    expect(screen.queryByRole("slider", { name: "Entropy Bits" })).toBeNull()

    const rotateResult = await agent.act({
      steps: [
        {
          ref: "Hardware Enclave Controls",
          action: "setOpen",
          args: [true],
        },
        { ref: "Rotate Enclave Key", action: "press" },
      ],
    })
    expect(rotateResult.ok, rotateResult.error?.message).toBe(true)

    await waitFor(() => {
      expect(screen.getByText(ENCLAVE_KEYS[1].fingerprint)).toBeTruthy()
    })
  })

  test("one-call UI trigger buttons collapse, penetrate via real agent.act(), and re-seal cleanly", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    await user.click(
      screen.getByRole("button", {
        name: /1-Call Deep Penetrate: Flip Quantum Shield/i,
      })
    )

    await waitFor(
      () => {
        const shield = screen.getByRole("switch", { name: "Quantum Shield" })
        expect(shield.getAttribute("aria-checked")).toBe("true")
      },
      { timeout: 3000 }
    )

    const root = screen.getByRole("region", {
      name: "X-Ray Vault 4-Layer Penetration",
    })
    expect(root.getAttribute("data-laser")).toBe("active")

    await user.click(
      screen.getByRole("button", {
        name: /1-Call Deep Penetrate: Set Entropy 256/i,
      })
    )

    await waitFor(
      () => {
        const slider = screen.getByRole("slider", {
          name: "Entropy Bits",
        }) as HTMLInputElement
        expect(slider.value).toBe("256")
      },
      { timeout: 3000 }
    )

    await user.click(
      screen.getByRole("button", { name: "Collapse All 4 Layers" })
    )

    expect(screen.queryByRole("switch", { name: "Quantum Shield" })).toBeNull()
    expect(root.getAttribute("data-mode")).toBe("sealed")
  })

  test("Play Demo starts choreography, pulses scanline, and Stop cancels all timers cleanly", async () => {
    vi.useFakeTimers()
    render(<Demo agent={agent} />)

    const playButton = screen.getByRole("button", { name: /Play Demo/i })
    await act(async () => {
      playButton.click()
    })

    const stopButton = screen.getByRole("button", { name: /Stop/i })
    expect(stopButton.getAttribute("data-playing")).toBe("true")
    expect(
      screen.getByText(/01\/06 · Collapsing all 4 vault layers/i)
    ).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(800)
    })

    const root = screen.getByRole("region", {
      name: "X-Ray Vault 4-Layer Penetration",
    })
    expect(root.getAttribute("data-scanning")).toBe("true")
    expect(
      screen.getByText(/02\/06 · X-Ray scanline sweeping sealed layers/i)
    ).toBeTruthy()

    await act(async () => {
      stopButton.click()
    })

    expect(screen.getByRole("button", { name: /Play Demo/i })).toBeTruthy()
    expect(root.getAttribute("data-scanning")).toBe("false")
    expect(vi.getTimerCount()).toBe(0)
  })

  test("manual keyboard and pointer traversal distinguishes manual open from agent penetration", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    await user.click(screen.getByRole("button", { name: "Security Core" }))
    await user.click(screen.getByRole("tab", { name: "Deep Vault" }))
    await user.click(
      screen.getByRole("button", { name: "Hardware Enclave Controls" })
    )

    const shield = screen.getByRole("switch", { name: "Quantum Shield" })
    shield.focus()
    await user.keyboard(" ")

    expect(shield.getAttribute("aria-checked")).toBe("true")
    expect(screen.getAllByText("OPEN · MANUAL").length).toBe(3)
    expect(screen.getByText("EXPOSED · MANUAL")).toBeTruthy()
    expect(screen.queryByText("REVEALED BY AGENT")).toBeNull()
  })
})
