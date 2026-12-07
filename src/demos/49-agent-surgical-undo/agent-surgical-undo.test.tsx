import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { Demo, meta } from "./index"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}

globalThis.__UI_SDK_STRICT__ = true

const sharedAgent = createAgent()

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function isDisabled(el: HTMLElement): boolean {
  return (
    (el as HTMLButtonElement).disabled ||
    el.getAttribute("aria-disabled") === "true" ||
    el.hasAttribute("data-disabled")
  )
}

function sliderValue(el: HTMLElement): string {
  return (el as HTMLInputElement).value
}

describe("49-agent-surgical-undo", () => {
  test("exports required metadata and exposes every control with a clean label in agent.snapshot()", () => {
    expect(meta.id).toBe("49-agent-surgical-undo")
    expect(meta.number).toBe("A02")
    expect(meta.title).toBe("Surgical Undo · Rollback ONLY AI")

    render(<Demo agent={sharedAgent} />)

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} is missing an accessible label`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const expected of [
      "Headline Scale",
      "Corner Radius",
      "Grid Columns",
      "Surface Theme",
      "Signal Accent",
      "Play Demo",
      "Let AI Redesign (4 edits)",
      "Undo ONLY Agent (0)",
      "Undo",
      "Redo",
      "Reset",
    ]) {
      expect(labels, `${expected} missing from agent snapshot`).toContain(
        expected
      )
    }
  })

  test("Human edits A & Accent -> Agent edits B, C, Surface & overwrites Accent via agent.act() -> Undo ONLY Agent reverts ONLY Agent edits while preserving Human edits", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const cornerSlider = screen.getByRole("slider", { name: "Corner Radius" })
    const scaleSlider = screen.getByRole("slider", { name: "Headline Scale" })
    const surfaceSwitch = screen.getByRole("switch", { name: "Surface Theme" })
    const emeraldRadio = screen.getByRole("radio", { name: "Emerald" })
    const orangeRadio = screen.getByRole("radio", { name: "Orange" })
    const col2Radio = screen.getByRole("radio", { name: "2" })
    const col3Radio = screen.getByRole("radio", { name: "3" })

    cornerSlider.focus()
    await user.keyboard("{ArrowRight}{ArrowRight}")
    await user.click(emeraldRadio)

    expect(sliderValue(cornerSlider)).toBe("12")
    expect(emeraldRadio.getAttribute("aria-checked")).toBe("true")
    expect(
      isDisabled(screen.getByRole("button", { name: "Undo ONLY Agent (0)" }))
    ).toBe(true)

    let actResult: Awaited<ReturnType<typeof sharedAgent.act>> | undefined
    await act(async () => {
      actResult = await sharedAgent.act({
        steps: [
          { ref: "Headline Scale", action: "setValue", args: [52] },
          { ref: "Grid Columns", action: "setValue", args: ["3"] },
          { ref: "Surface Theme", action: "setChecked", args: [true] },
          { ref: "Signal Accent", action: "setValue", args: ["orange"] },
        ],
      })
    })

    expect(actResult?.ok, actResult?.error?.message).toBe(true)
    expect(sliderValue(scaleSlider)).toBe("52")
    expect(col3Radio.getAttribute("aria-checked")).toBe("true")
    expect(surfaceSwitch.getAttribute("aria-checked")).toBe("true")
    expect(orangeRadio.getAttribute("aria-checked")).toBe("true")
    expect(sliderValue(cornerSlider)).toBe("12")

    const surgicalBtn = await screen.findByRole("button", {
      name: "Undo ONLY Agent (4)",
    })
    expect(isDisabled(surgicalBtn)).toBe(false)

    await user.click(surgicalBtn)

    await waitFor(() => {
      expect(sliderValue(scaleSlider)).toBe("38")
      expect(col2Radio.getAttribute("aria-checked")).toBe("true")
      expect(surfaceSwitch.getAttribute("aria-checked")).toBe("false")
      expect(emeraldRadio.getAttribute("aria-checked")).toBe("true")
      expect(sliderValue(cornerSlider)).toBe("12")
      const zeroBtn = screen.getByRole("button", {
        name: "Undo ONLY Agent (0)",
      })
      expect(isDisabled(zeroBtn)).toBe(true)
    })

    const revertedNodes = container.querySelectorAll(
      '.su-tape-node[data-state="reverted"]'
    )
    const intactHumanNodes = container.querySelectorAll(
      '.su-tape-node[data-actor="human"]:not([data-state="reverted"])'
    )
    expect(revertedNodes.length).toBe(4)
    expect(intactHumanNodes.length).toBeGreaterThanOrEqual(2)
  })

  test("Let AI Redesign button, normal Undo/Redo, and Reset operate cleanly", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const scaleSlider = screen.getByRole("slider", { name: "Headline Scale" })
    const surfaceSwitch = screen.getByRole("switch", { name: "Surface Theme" })
    const orangeRadio = screen.getByRole("radio", { name: "Orange" })
    const inkRadio = screen.getByRole("radio", { name: "Ink" })

    await user.click(
      screen.getByRole("button", { name: "Let AI Redesign (4 edits)" })
    )

    const undoBtn = screen.getByRole("button", { name: "Undo" })
    const redoBtn = screen.getByRole("button", { name: "Redo" })

    await waitFor(() => {
      expect(sliderValue(scaleSlider)).toBe("52")
      expect(surfaceSwitch.getAttribute("aria-checked")).toBe("true")
      expect(orangeRadio.getAttribute("aria-checked")).toBe("true")
      expect(isDisabled(undoBtn)).toBe(false)
    })
    expect(isDisabled(redoBtn)).toBe(true)

    const resetBtn = screen.getByRole("button", { name: "Reset" })

    await user.click(undoBtn)
    await waitFor(() => {
      expect(inkRadio.getAttribute("aria-checked")).toBe("true")
      expect(isDisabled(redoBtn)).toBe(false)
    })

    await user.click(redoBtn)
    await waitFor(() => {
      expect(orangeRadio.getAttribute("aria-checked")).toBe("true")
      expect(isDisabled(resetBtn)).toBe(false)
    })

    await user.click(resetBtn)
    await waitFor(() => {
      expect(sliderValue(scaleSlider)).toBe("38")
      expect(surfaceSwitch.getAttribute("aria-checked")).toBe("false")
      expect(inkRadio.getAttribute("aria-checked")).toBe("true")
      expect(screen.getByText("POS 0/0")).toBeTruthy()
    })
  })

  test("Human edit made AFTER Agent edit on the same control survives Undo ONLY Agent", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const scaleSlider = screen.getByRole("slider", { name: "Headline Scale" })
    const surfaceSwitch = screen.getByRole("switch", { name: "Surface Theme" })
    const col1Radio = screen.getByRole("radio", { name: "1" })
    const col3Radio = screen.getByRole("radio", { name: "3" })

    await user.click(
      screen.getByRole("button", { name: "Let AI Redesign (4 edits)" })
    )
    await waitFor(() => {
      expect(col3Radio.getAttribute("aria-checked")).toBe("true")
      expect(
        isDisabled(screen.getByRole("button", { name: "Undo ONLY Agent (4)" }))
      ).toBe(false)
    })

    await user.click(col1Radio)
    expect(col1Radio.getAttribute("aria-checked")).toBe("true")

    await user.click(
      screen.getByRole("button", { name: "Undo ONLY Agent (4)" })
    )

    await waitFor(() => {
      expect(sliderValue(scaleSlider)).toBe("38")
      expect(surfaceSwitch.getAttribute("aria-checked")).toBe("false")
      expect(col1Radio.getAttribute("aria-checked")).toBe("true")
      expect(
        isDisabled(screen.getByRole("button", { name: "Undo ONLY Agent (0)" }))
      ).toBe(true)
    })
  })

  test("Play Demo runs human edits, agent edits, and surgical rollback, and Stop cancels cleanly", async () => {
    vi.useFakeTimers()
    const { container } = render(<Demo agent={sharedAgent} />)

    const playBtn = screen.getByRole("button", { name: "Play Demo" })
    const cornerSlider = screen.getByRole("slider", { name: "Corner Radius" })
    const scaleSlider = screen.getByRole("slider", { name: "Headline Scale" })
    const surfaceSwitch = screen.getByRole("switch", { name: "Surface Theme" })
    const emeraldRadio = screen.getByRole("radio", { name: "Emerald" })
    const orangeRadio = screen.getByRole("radio", { name: "Orange" })

    fireEvent.click(playBtn)
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2400)
    })
    expect(sliderValue(cornerSlider)).toBe("22")
    expect(emeraldRadio.getAttribute("aria-checked")).toBe("true")

    const humanNodesAfterStage2 = container.querySelectorAll(
      '.su-tape-node[data-actor="human"]'
    )
    expect(humanNodesAfterStage2.length).toBe(2)

    fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000)
    })
    expect(sliderValue(scaleSlider)).toBe("38")
    expect(surfaceSwitch.getAttribute("aria-checked")).toBe("false")
    expect(emeraldRadio.getAttribute("aria-checked")).toBe("true")

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4300)
    })
    expect(sliderValue(scaleSlider)).toBe("52")
    expect(surfaceSwitch.getAttribute("aria-checked")).toBe("true")
    expect(orangeRadio.getAttribute("aria-checked")).toBe("true")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(sliderValue(scaleSlider)).toBe("38")
    expect(surfaceSwitch.getAttribute("aria-checked")).toBe("false")
    expect(emeraldRadio.getAttribute("aria-checked")).toBe("true")
    expect(sliderValue(cornerSlider)).toBe("22")
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
  })

  test("keyboard interactions, timeline tape click-to-seek, and standalone Demo without external agent work cleanly", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo />)

    const surfaceSwitch = screen.getByRole("switch", { name: "Surface Theme" })
    const col2Radio = screen.getByRole("radio", { name: "2" })
    const col3Radio = screen.getByRole("radio", { name: "3" })

    surfaceSwitch.focus()
    await user.keyboard(" ")
    expect(surfaceSwitch.getAttribute("aria-checked")).toBe("true")

    col2Radio.focus()
    await user.keyboard("{ArrowRight}")
    expect(col3Radio.getAttribute("aria-checked")).toBe("true")

    const originBtn = container.querySelector<HTMLButtonElement>(".su-tape-origin")
    expect(originBtn).toBeTruthy()
    await user.click(originBtn!)

    await waitFor(() => {
      expect(surfaceSwitch.getAttribute("aria-checked")).toBe("false")
      expect(col2Radio.getAttribute("aria-checked")).toBe("true")
      expect(screen.getByText("POS 0/2")).toBeTruthy()
      expect(isDisabled(screen.getByRole("button", { name: "Redo" }))).toBe(
        false
      )
    })

    const rootEl = container.querySelector<HTMLElement>(".demo-surgical-undo")!
    fireEvent.keyDown(rootEl, {
      key: "Z",
      code: "KeyZ",
      ctrlKey: true,
      shiftKey: true,
    })

    await waitFor(() => {
      expect(surfaceSwitch.getAttribute("aria-checked")).toBe("true")
      expect(screen.getByText("POS 1/2")).toBeTruthy()
      expect(isDisabled(screen.getByRole("button", { name: "Undo" }))).toBe(
        false
      )
    })

    fireEvent.keyDown(rootEl, { key: "z", code: "KeyZ", ctrlKey: true })
    await waitFor(() => {
      expect(surfaceSwitch.getAttribute("aria-checked")).toBe("false")
      expect(screen.getByText("POS 0/2")).toBeTruthy()
    })
  })
})
