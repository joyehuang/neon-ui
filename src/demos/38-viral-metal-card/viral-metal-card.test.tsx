import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { CARD_SPEC, computeTiltMetrics } from "./data"
import { Demo, meta } from "./index"
import { metalCard } from "./metal-card"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

let approveConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const PRIMITIVE_MARKUP = `
  <root aria-label="Titanium Payment Card" tabindex="0">
    <viewport>
      <tilt>
        <card>
          <front>Front Face</front>
          <back>Back Security Controls</back>
        </card>
      </tilt>
    </viewport>
  </root>
`

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("computeTiltMetrics", () => {
  test("clamps normalized pointer coords and produces tilt, glare, and foil metrics", () => {
    const rest = computeTiltMetrics(0, 0)
    expect(rest.tiltX).toBe(0)
    expect(rest.tiltY).toBe(0)
    expect(rest.glareX).toBe(50)
    expect(rest.glareY).toBe(50)

    const corner = computeTiltMetrics(2, -2)
    expect(corner.tiltX).toBe(14)
    expect(corner.tiltY).toBe(16)
    expect(corner.glareX).toBe(92)
    expect(corner.glareY).toBe(8)
  })
})

describe("metalCard primitive", () => {
  test("flips faces, syncs aria-hidden + inert, honors cancel(), handles Escape/Arrows, and tracks pointer tilt", async () => {
    const onValueChange = vi.fn(
      (next: string, details: { cancel: () => void }) => {
        if (next === "back" && onValueChange.mock.calls.length === 1) {
          details.cancel()
        }
      }
    )
    const view = mount(metalCard, { onValueChange }, PRIMITIVE_MARKUP)
    try {
      const front = view.part("front")!
      const back = view.part("back")!
      const viewport = view.part("viewport")!

      expect(view.state.value).toBe("front")
      expect(front.hasAttribute("inert")).toBe(false)
      expect(back.hasAttribute("inert")).toBe(true)
      expect(back.getAttribute("aria-hidden")).toBe("true")

      expect(view.api.setFace("back")).toBe(false)
      expect(view.state.value).toBe("front")

      expect(view.api.flip()).toBe(true)
      expect(view.state.value).toBe("back")
      expect(front.hasAttribute("inert")).toBe(true)
      expect(front.getAttribute("aria-hidden")).toBe("true")
      expect(back.hasAttribute("inert")).toBe(false)
      expect(back.getAttribute("aria-hidden")).toBeNull()

      expect(() => view.api.setValue("sideways")).toThrow(/Unknown card face/)

      view.root.focus()
      await view.keys("Escape")
      expect(view.state.value).toBe("front")

      await view.keys("ArrowRight")
      expect(view.state.value).toBe("back")

      await view.keys("ArrowLeft")
      expect(view.state.value).toBe("front")

      viewport.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: 380,
          clientY: 40,
          bubbles: true,
        })
      )
      expect(viewport.hasAttribute("data-tilting")).toBe(true)
      expect(viewport.style.getPropertyValue("--tilt-x")).not.toBe("0deg")
      expect(viewport.style.getPropertyValue("--glare-x")).not.toBe("50%")

      viewport.dispatchEvent(new PointerEvent("pointerleave", { bubbles: true }))
      expect(viewport.hasAttribute("data-tilting")).toBe(false)
      expect(viewport.style.getPropertyValue("--tilt-x")).toBe("0deg")
      expect(viewport.style.getPropertyValue("--glare-x")).toBe("50%")
    } finally {
      view.unmount()
    }
  })

  test("renders on server and passes LTR/RTL direction checks", async () => {
    const html = checkServer(metalCard, {}, PRIMITIVE_MARKUP)
    expect(html).toContain('role="region"')
    expect(html).toContain('data-face="front"')
    expect(html).toContain('aria-hidden="true"')

    await checkDirection(metalCard, {}, PRIMITIVE_MARKUP)
  })
})

describe("Demo V01: Titanium Card · Secret Vault", () => {
  test("exports required meta contract and names every visible control in agent.snapshot()", () => {
    expect(meta.id).toBe("38-viral-metal-card")
    expect(meta.number).toBe("V01")
    expect(meta.title).toBe("Titanium Card · Secret Vault")
    expect(meta.inspiredBy).toBe("Apple Card · Stripe Founders · Linear")
    expect(meta.uiSdkBehaviors).toEqual([
      "OtpInput (secret)",
      "definePrimitive (reveals: true)",
      "Switch",
      "data-agent-confirm",
      "createAgent",
    ])
    expect(meta.subtitle.length).toBeGreaterThan(10)
    expect(meta.agentHighlight.length).toBeGreaterThan(10)

    render(<Demo agent={sharedAgent} />)

    const visible = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of visible) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible name`
      ).toBeTruthy()
    }

    const labels = visible.map((entry) => entry.label)
    expect(labels).toContain("Titanium Payment Card")
    expect(labels).toContain("Vault Passkey")
    expect(labels).toContain("Inspect Back")
    expect(labels).toContain("Play Demo")
    expect(labels).toContain("Test Agent Freeze Gate")
    expect(labels).toContain("Run Agent Penetrate")
    expect(labels).not.toContain("International Spend")

    const cardEntry = visible.find(
      (entry) => entry.label === "Titanium Payment Card"
    )
    expect(cardEntry?.actions).toContain("setValue")
    expect(cardEntry?.actions).toContain("setFace")
    expect(cardEntry?.actions).toContain("flip")

    const otpEntry = visible.find((entry) => entry.label === "Vault Passkey")
    expect(otpEntry?.component).toBe("otp-input")
    expect(otpEntry?.actions).toContain("setValue")
    expect(otpEntry?.actions).toContain("clear")
  })

  test("flips 3D card, renders SwitchThumb on both back switches, toggles CVV, and unlocks PAN via OTPInput", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const root = container.querySelector('[data-slot="metal-card"]')!
    const body = container.querySelector('[data-slot="metal-card-card"]')!
    expect(root.getAttribute("data-face")).toBe("front")
    expect(body.getAttribute("data-face")).toBe("front")
    expect(screen.queryByText("4532")).toBeNull()

    const otpInput = screen.getByLabelText("Vault Passkey")
    await user.click(otpInput)
    await user.keyboard("739204")

    const slots = container.querySelectorAll('[data-slot="otp-input-slot"]')
    expect(slots).toHaveLength(6)
    expect(Array.from(slots).map((s) => s.textContent).join("")).toBe("739204")
    expect(root.hasAttribute("data-unlocked")).toBe(true)
    expect(screen.getByText("4532")).toBeTruthy()
    expect(screen.getByText("8910")).toBeTruthy()
    expect(screen.getByText("7341")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Lock Vault" }))
    expect(root.hasAttribute("data-unlocked")).toBe(false)
    expect(screen.queryByText("4532")).toBeNull()

    await user.click(screen.getByRole("button", { name: "Inspect Back" }))
    expect(root.getAttribute("data-face")).toBe("back")
    expect(body.getAttribute("data-face")).toBe("back")

    const intlSwitch = screen.getByRole("switch", {
      name: "International Spend",
    })
    const contactlessSwitch = screen.getByRole("switch", {
      name: "Contactless",
    })
    const intlThumb = intlSwitch.querySelector('[data-slot="switch-thumb"]')
    const contactlessThumb = contactlessSwitch.querySelector(
      '[data-slot="switch-thumb"]'
    )
    expect(intlThumb).toBeTruthy()
    expect(contactlessThumb).toBeTruthy()
    expect(intlSwitch.getAttribute("aria-checked")).toBe("false")
    expect(contactlessSwitch.getAttribute("aria-checked")).toBe("true")

    intlSwitch.focus()
    await user.keyboard(" ")
    expect(intlSwitch.getAttribute("aria-checked")).toBe("true")
    expect(intlThumb?.hasAttribute("data-checked")).toBe(true)

    contactlessSwitch.focus()
    await user.keyboard(" ")
    expect(contactlessSwitch.getAttribute("aria-checked")).toBe("false")
    expect(contactlessThumb?.hasAttribute("data-checked")).toBe(false)

    expect(screen.queryByText(CARD_SPEC.cvvValue)).toBeNull()
    await user.click(screen.getByRole("button", { name: "Reveal CVV" }))
    expect(screen.getByText(CARD_SPEC.cvvValue)).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Hide CVV" }))
    expect(screen.queryByText(CARD_SPEC.cvvValue)).toBeNull()

    const freezeBtn = screen.getByRole("button", {
      name: "Freeze Titanium Card",
    })
    expect(freezeBtn.getAttribute("data-agent-confirm")).toBe(
      CARD_SPEC.freezeConfirm
    )

    await user.click(screen.getByRole("button", { name: "Return to Front" }))
    expect(root.getAttribute("data-face")).toBe("front")
    expect(screen.getByText("INTL 0% FX")).toBeTruthy()
  })

  test("Play Demo runs full 9s choreography, stops cleanly, and leaks zero timers on unmount", () => {
    vi.useFakeTimers()
    const { container, unmount } = render(<Demo agent={sharedAgent} />)
    const wrapper = container.querySelector(".demo-viral-metal-card")!
    const root = container.querySelector('[data-slot="metal-card"]')!
    const viewport = container.querySelector<HTMLElement>(
      '[data-slot="metal-card-viewport"]'
    )!

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    })
    expect(wrapper.hasAttribute("data-demo-playing")).toBe(true)
    expect(wrapper.getAttribute("data-demo-phase")).toBe("tilt")
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()
    expect(viewport.style.getPropertyValue("--tilt-x")).not.toBe("0deg")

    act(() => {
      vi.advanceTimersByTime(3100)
    })
    expect(wrapper.getAttribute("data-demo-phase")).toBe("unlock")
    expect(root.hasAttribute("data-unlocked")).toBe(true)
    expect(screen.getByText("4532")).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1400)
    })
    expect(wrapper.getAttribute("data-demo-phase")).toBe("flip-back")
    expect(root.getAttribute("data-face")).toBe("back")

    act(() => {
      vi.advanceTimersByTime(1250)
    })
    expect(wrapper.getAttribute("data-demo-phase")).toBe("intl")
    expect(
      screen
        .getByRole("switch", { name: "International Spend" })
        .getAttribute("aria-checked")
    ).toBe("true")

    act(() => {
      vi.advanceTimersByTime(1300)
    })
    expect(wrapper.getAttribute("data-demo-phase")).toBe("redaction")
    expect(
      container.querySelector(".mc-inspector-card[data-audit-pulse]")
    ).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(2200)
    })
    expect(wrapper.hasAttribute("data-demo-playing")).toBe(false)
    expect(wrapper.getAttribute("data-demo-phase")).toBe("idle")
    expect(root.getAttribute("data-face")).toBe("front")
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    })
    act(() => {
      vi.advanceTimersByTime(1600)
    })
    expect(wrapper.hasAttribute("data-demo-playing")).toBe(true)

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    })
    expect(wrapper.hasAttribute("data-demo-playing")).toBe(false)
    expect(wrapper.getAttribute("data-demo-phase")).toBe("idle")
    const faceAtStop = root.getAttribute("data-face")

    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(root.getAttribute("data-face")).toBe(faceAtStop)
    expect(wrapper.hasAttribute("data-demo-playing")).toBe(false)

    const errorSpy = vi.spyOn(console, "error")
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    })
    unmount()
    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(errorSpy).not.toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  test("agent.act() fills secret OTP without exposing digits, penetrates 3D card via reveals: true, and enforces data-agent-confirm", async () => {
    approveConfirm = false
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="metal-card"]')!

    const secretPin = "937412"
    const fillResult = await sharedAgent.act({
      steps: [
        { ref: "Vault Passkey", action: "setValue", args: [secretPin] },
      ],
    })
    expect(fillResult.ok, fillResult.error?.message).toBe(true)
    expect(root.hasAttribute("data-unlocked")).toBe(true)
    expect(screen.getByText("4532")).toBeTruthy()

    const snapshotAfterFill = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    const otpEntry = snapshotAfterFill.find(
      (entry) => entry.label === "Vault Passkey"
    )
    expect(otpEntry?.value).toBe("[redacted]")
    expect(JSON.stringify(snapshotAfterFill)).not.toContain(secretPin)
    expect(JSON.stringify(fillResult)).not.toContain(secretPin)

    const peekPre = screen.getByLabelText("Live Agent Snapshot JSON")
    expect(peekPre.textContent).toContain('"[redacted]"')
    expect(peekPre.textContent).not.toContain(secretPin)

    expect(root.getAttribute("data-face")).toBe("front")
    const penetrateResult = await sharedAgent.act({
      steps: [
        { ref: "International Spend", action: "setChecked", args: [true] },
      ],
    })
    expect(penetrateResult.ok, penetrateResult.error?.message).toBe(true)
    expect(root.getAttribute("data-face")).toBe("back")
    expect(
      screen
        .getByRole("switch", { name: "International Spend" })
        .getAttribute("aria-checked")
    ).toBe("true")

    const refused = await sharedAgent.act({
      steps: [{ ref: "Freeze Titanium Card", action: "press" }],
    })
    expect(refused.ok).toBe(false)
    expect(refused.error?.message).toMatch(/said no|Needs a person/i)
    expect(root.hasAttribute("data-frozen")).toBe(false)

    approveConfirm = true
    const approved = await sharedAgent.act({
      steps: [{ ref: "Freeze Titanium Card", action: "press" }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(root.hasAttribute("data-frozen")).toBe(true)
    expect(screen.getByRole("button", { name: "Unfreeze Card" })).toBeTruthy()
  })

  test("renders standalone without external agent prop and interactive Test Agent Freeze Gate asks human approval", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo />)
    const root = container.querySelector('[data-slot="metal-card"]')!

    await user.click(
      screen.getByRole("button", { name: "Test Agent Freeze Gate" })
    )
    const alert = await screen.findByRole("alert")
    expect(alert.textContent).toContain(CARD_SPEC.freezeConfirm)

    await user.click(screen.getByRole("button", { name: "Deny Agent" }))
    expect(root.hasAttribute("data-frozen")).toBe(false)

    await user.click(
      screen.getByRole("button", { name: "Test Agent Freeze Gate" })
    )
    await screen.findByRole("alert")
    await user.click(screen.getByRole("button", { name: "Approve Freeze" }))
    expect(root.hasAttribute("data-frozen")).toBe(true)
  })
})
