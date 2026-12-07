import {
  checkDirection,
  checkPattern,
  checkServer,
  mount,
  settle,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, test } from "vitest"
import {
  DEFAULT_FRAME_INDEX,
  INITIAL_FRAMES,
  REGRESSION_FRAME_ID,
  type TimelineFrame,
} from "./data"
import { Demo, meta } from "./index"
import { timeScrubber } from "./time-scrubber"

const agent = createAgent()

const FIXTURE_FRAMES: TimelineFrame[] = INITIAL_FRAMES.slice(0, 6).map((f) => ({
  ...f,
  patch: { ...f.patch },
}))

const PRIMITIVE_MARKUP = `
  <root aria-label="Time-Travel Scrubber">
    <ruler>
      <playhead aria-label="Timeline Playhead"></playhead>
      <marker value="f-01">01</marker>
      <marker value="f-02">02</marker>
      <marker value="f-03">03</marker>
      <marker value="f-04">04</marker>
      <marker value="f-05">05</marker>
      <marker value="f-06">06</marker>
    </ruler>
  </root>
`

describe("timeScrubber primitive", () => {
  test("checkServer, checkDirection, and WAI-ARIA slider checkPattern pass cleanly", async () => {
    const html = checkServer(
      timeScrubber,
      { defaultFrames: FIXTURE_FRAMES, defaultCurrentIndex: 2 },
      PRIMITIVE_MARKUP
    )
    expect(html).toContain('role="region"')
    expect(html).toContain('role="slider"')
    expect(html).toContain('aria-valuenow="3"')
    expect(html).toContain('aria-valuemax="6"')

    await checkDirection(
      timeScrubber,
      { defaultFrames: FIXTURE_FRAMES, defaultCurrentIndex: 2 },
      PRIMITIVE_MARKUP
    )

    const view = mount(
      timeScrubber,
      { defaultFrames: FIXTURE_FRAMES, defaultCurrentIndex: 2 },
      PRIMITIVE_MARKUP
    )
    try {
      const playhead = view.part("playhead")!
      await checkPattern(playhead, "slider")
    } finally {
      view.unmount()
    }
  })

  test("keyboard Arrow, PageUp/PageDown, Home/End, Space, and undo/redo work on primitive", async () => {
    const view = mount(
      timeScrubber,
      { defaultFrames: FIXTURE_FRAMES, defaultCurrentIndex: 2 },
      PRIMITIVE_MARKUP
    )
    try {
      const playhead = view.part("playhead")!
      playhead.focus()

      await view.keys("ArrowRight")
      expect(view.state.currentIndex).toBe(3)

      await view.keys("ArrowLeft")
      expect(view.state.currentIndex).toBe(2)

      await view.keys("End")
      expect(view.state.currentIndex).toBe(5)

      await view.keys("Home")
      expect(view.state.currentIndex).toBe(0)

      await view.keys("PageUp")
      expect(view.state.currentIndex).toBe(3)

      await view.keys("PageDown")
      expect(view.state.currentIndex).toBe(0)

      await view.keys(" ")
      expect(view.state.playing).toBe(true)
      await view.keys(" ")
      expect(view.state.playing).toBe(false)

      expect(view.api.cherryUndoAgent()).toBe(true)
      expect(view.state.frames.every((f) => f.source === "human")).toBe(true)
      expect(view.state.canUndo).toBe(true)

      expect(view.api.undo()).toBe(true)
      expect(view.state.frames).toHaveLength(6)
      expect(view.state.canRedo).toBe(true)

      expect(view.api.redo()).toBe(true)
      expect(view.state.frames.every((f) => f.source === "human")).toBe(true)
    } finally {
      view.unmount()
    }
  })
})

describe("Demo X5 · Agent Time-Travel Scrubber", () => {
  test("exports exact meta contract and renders initial preview, diff, and 12 timeline markers", () => {
    expect(meta.id).toBe("22-time-scrub")
    expect(meta.number).toBe("X5")
    expect(meta.title).toBe("Agent Time-Travel · Scrubber")
    expect(meta.inspiredBy).toBe("Teenage Engineering TP-7 · Final Cut Pro · Loom")
    expect(meta.uiSdkBehaviors.length).toBeGreaterThan(0)
    expect(meta.agentHighlight.length).toBeGreaterThan(0)

    render(<Demo agent={agent} />)

    const slider = screen.getByRole("slider", { name: "Timeline Playhead" })
    expect(slider.getAttribute("aria-valuemin")).toBe("1")
    expect(slider.getAttribute("aria-valuemax")).toBe("12")
    expect(slider.getAttribute("aria-valuenow")).toBe(
      String(DEFAULT_FRAME_INDEX + 1)
    )

    const preview = screen.getByLabelText("Live Checkout Card Preview")
    expect(preview.textContent).toContain("TP-7 Field Suite")
    expect(preview.textContent).toContain("FIELD20")
    expect(preview.textContent).toContain("Express Pay")

    const diffRegion = screen.getByRole("region", {
      name: "CheckoutCard Frame Diff",
    })
    expect(diffRegion.textContent).toContain('PromoRow code="FIELD20"')

    for (let i = 1; i <= 12; i += 1) {
      const padded = String(i).padStart(2, "0")
      expect(
        screen.getByRole("button", { name: new RegExp(`Jump to Frame ${padded}`) })
      ).toBeTruthy()
    }
  })

  test("real pointer scrubbing across ruler updates --scrub-pct, playhead, preview, and diff", async () => {
    const { container } = render(<Demo agent={agent} />)
    const ruler = container.querySelector<HTMLElement>(
      '[data-slot="time-scrubber-ruler"]'
    )!
    const slider = screen.getByRole("slider", { name: "Timeline Playhead" })
    const preview = screen.getByLabelText("Live Checkout Card Preview")
    const diffRegion = screen.getByRole("region", {
      name: "CheckoutCard Frame Diff",
    })

    ruler.getBoundingClientRect = () =>
      ({
        left: 100,
        right: 1200,
        top: 500,
        bottom: 612,
        width: 1100,
        height: 112,
        x: 100,
        y: 500,
        toJSON: () => ({}),
      }) as DOMRect

    await act(async () => {
      ruler.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          button: 0,
          buttons: 1,
          pointerId: 1,
          clientX: 100,
          clientY: 550,
        })
      )
    })
    expect(slider.getAttribute("aria-valuenow")).toBe("1")
    expect(ruler.hasAttribute("data-scrubbing")).toBe(true)
    expect(ruler.style.getPropertyValue("--scrub-pct")).toBe("0.000%")
    expect(preview.textContent).toContain("OP-7 Tape License")

    await act(async () => {
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          cancelable: true,
          buttons: 1,
          pointerId: 1,
          clientX: 122,
          clientY: 550,
        })
      )
      await new Promise((resolve) => window.requestAnimationFrame(resolve))
      await settle()
    })
    expect(ruler.style.getPropertyValue("--scrub-pct")).toBe("2.000%")
    expect(slider.getAttribute("aria-valuenow")).toBe("1")

    await act(async () => {
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          cancelable: true,
          buttons: 1,
          pointerId: 1,
          clientX: 800,
          clientY: 550,
        })
      )
      await new Promise((resolve) => window.requestAnimationFrame(resolve))
      await settle()
    })

    await waitFor(() => {
      expect(slider.getAttribute("aria-valuenow")).toBe("8")
    })
    expect(preview.getAttribute("data-density")).toBe("broken-zero")
    expect(preview.textContent).toContain("VALIDATION BROKEN")
    expect(diffRegion.textContent).toContain("p-0 gap-0 /* REGRESSION */")

    await act(async () => {
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          cancelable: true,
          buttons: 1,
          pointerId: 1,
          clientX: 1200,
          clientY: 550,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointerup", {
          bubbles: true,
          cancelable: true,
          button: 0,
          buttons: 0,
          pointerId: 1,
          clientX: 1200,
          clientY: 550,
        })
      )
      await settle()
    })

    expect(ruler.hasAttribute("data-scrubbing")).toBe(false)
    expect(slider.getAttribute("aria-valuenow")).toBe("12")
    expect(ruler.style.getPropertyValue("--scrub-pct")).toBe("100.000%")
    expect(preview.textContent).toContain("Annual · Team Pro")

    await act(async () => {
      fireEvent.wheel(ruler, { deltaY: -100 })
    })
    expect(slider.getAttribute("aria-valuenow")).toBe("11")

    await act(async () => {
      ruler.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          button: 0,
          buttons: 1,
          pointerId: 2,
          clientX: 500,
          clientY: 550,
        })
      )
    })
    expect(ruler.hasAttribute("data-scrubbing")).toBe(true)
    await act(async () => {
      fireEvent.keyDown(window, { key: "Escape" })
    })
    expect(ruler.hasAttribute("data-scrubbing")).toBe(false)

    await act(async () => {
      slider.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          button: 0,
          buttons: 1,
          pointerId: 3,
          clientX: 400,
          clientY: 550,
        })
      )
    })
    expect(ruler.hasAttribute("data-scrubbing")).toBe(true)
    await act(async () => {
      ruler.dispatchEvent(new Event("lostpointercapture"))
    })
    expect(ruler.hasAttribute("data-scrubbing")).toBe(false)
  })

  test("keyboard ArrowRight, Home, End, and direct bookmark pin clicks seek frames", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    const slider = screen.getByRole("slider", { name: "Timeline Playhead" })
    const preview = screen.getByLabelText("Live Checkout Card Preview")

    slider.focus()
    await user.keyboard("{ArrowRight}")
    expect(slider.getAttribute("aria-valuenow")).toBe("7")
    expect(preview.textContent).toContain("256-bit TLS")

    await user.keyboard("{Home}")
    expect(slider.getAttribute("aria-valuenow")).toBe("1")
    expect(preview.textContent).toContain("OP-7 Tape License")

    await user.keyboard("{End}")
    expect(slider.getAttribute("aria-valuenow")).toBe("12")
    expect(preview.textContent).toContain("Annual · Team Pro")

    await user.click(
      screen.getByRole("button", { name: /Jump to Frame 04/i })
    )
    expect(slider.getAttribute("aria-valuenow")).toBe("4")
    expect(preview.getAttribute("data-tone")).toBe("warm-sand")
  })

  test("Cherry-Undo Agent Steps removes only agent edits and preserves every human edit", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    const slider = screen.getByRole("slider", { name: "Timeline Playhead" })
    const preview = screen.getByLabelText("Live Checkout Card Preview")

    slider.focus()
    await user.keyboard("{End}")
    expect(preview.getAttribute("data-density")).toBe("broken-zero")
    expect(preview.textContent).toContain("Express Pay")
    expect(preview.textContent).toContain("FIELD20")

    await user.click(
      screen.getByRole("button", { name: /Cherry-Undo Agent Steps/i })
    )

    expect(slider.getAttribute("aria-valuemax")).toBe("6")
    expect(slider.getAttribute("aria-valuenow")).toBe("6")

    expect(preview.getAttribute("data-density")).toBe("comfortable")
    expect(preview.textContent).not.toContain("Express Pay")
    expect(preview.textContent).not.toContain("FIELD20")
    expect(preview.textContent).not.toContain("VALIDATION BROKEN")

    expect(preview.textContent).toContain("TP-7 Field Suite")
    expect(preview.textContent).toContain("Annual · Team Pro")
    expect(preview.textContent).toContain("Complete Order · $151.20")
    expect(preview.textContent).toContain("256-bit TLS")
    expect(preview.getAttribute("data-tone")).toBe("warm-sand")

    await user.click(screen.getByRole("button", { name: "Undo Timeline Edit" }))
    expect(slider.getAttribute("aria-valuemax")).toBe("12")
  })

  test("Fork from Frame truncates future frames and injects a fresh human tweak commit", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    const slider = screen.getByRole("slider", { name: "Timeline Playhead" })
    const preview = screen.getByLabelText("Live Checkout Card Preview")
    const diffRegion = screen.getByRole("region", {
      name: "CheckoutCard Frame Diff",
    })

    await user.click(screen.getByRole("button", { name: /Jump to Frame 04/i }))
    expect(slider.getAttribute("aria-valuenow")).toBe("4")

    await user.click(screen.getByRole("button", { name: "Fork from Frame" }))

    expect(slider.getAttribute("aria-valuemax")).toBe("5")
    expect(slider.getAttribute("aria-valuenow")).toBe("5")
    expect(preview.textContent).toContain("Confirm Studio License")
    expect(preview.textContent).toContain("Human verified · Safe fork")
    expect(diffRegion.textContent).toContain("Confirm Studio License")
  })

  test("agent snapshot names every control and 1 agent.act() call jumps to Frame 08 & applies Patch 13", async () => {
    render(<Demo agent={agent} />)

    const components = agent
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
      "Time-Travel Scrubber",
      "Playback Toggle",
      "Step Back",
      "Step Forward",
      "Fork from Frame",
      "Undo Timeline Edit",
      "Reset Tape Deck",
      "Agent: Jump to Regression & Patch",
    ]) {
      expect(labels, `${expectedLabel} is missing from snapshot`).toContain(
        expectedLabel
      )
    }

    const scrubberEntry = components.find(
      (entry) => entry.label === "Time-Travel Scrubber"
    )
    expect(scrubberEntry).toBeTruthy()
    expect(scrubberEntry?.actions).toEqual(
      expect.arrayContaining([
        "seekFrame",
        "cherryUndoAgent",
        "patchRegression",
        "togglePlayback",
        "resetTimeline",
      ])
    )

    const result = await agent.act({
      steps: [
        {
          ref: "Time-Travel Scrubber",
          action: "seekFrame",
          args: [REGRESSION_FRAME_ID],
        },
        {
          ref: "Time-Travel Scrubber",
          action: "patchRegression",
          args: [],
        },
      ],
    })

    expect(result.ok, result.error?.message).toBe(true)

    const slider = screen.getByRole("slider", { name: "Timeline Playhead" })
    const preview = screen.getByLabelText("Live Checkout Card Preview")
    const diffRegion = screen.getByRole("region", {
      name: "CheckoutCard Frame Diff",
    })

    await waitFor(() => {
      expect(slider.getAttribute("aria-valuemax")).toBe("13")
      expect(slider.getAttribute("aria-valuenow")).toBe("13")
    })

    expect(preview.getAttribute("data-density")).toBe("comfortable")
    expect(preview.hasAttribute("data-regression")).toBe(false)
    expect(preview.textContent).toContain("Luhn & CVC verified · Patched")
    expect(diffRegion.textContent).toContain('accent="emerald"')

    const resetResult = await agent.act({
      steps: [
        {
          ref: "Time-Travel Scrubber",
          action: "resetTimeline",
          args: [],
        },
      ],
    })
    expect(resetResult.ok, resetResult.error?.message).toBe(true)
    await waitFor(() => {
      expect(slider.getAttribute("aria-valuemax")).toBe("12")
      expect(slider.getAttribute("aria-valuenow")).toBe(
        String(DEFAULT_FRAME_INDEX + 1)
      )
    })

    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: "Agent: Jump to Regression & Patch" })
    )
    await waitFor(() => {
      expect(slider.getAttribute("aria-valuemax")).toBe("13")
      expect(slider.getAttribute("aria-valuenow")).toBe("13")
    })
    expect(preview.textContent).toContain("Luhn & CVC verified · Patched")
  })
})
