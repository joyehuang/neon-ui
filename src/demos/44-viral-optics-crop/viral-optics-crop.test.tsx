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
import { ARTWORK_DATA_URL, ARTWORK_HEIGHT, ARTWORK_WIDTH } from "./artwork"
import { computeFittedCrop, DEMO_DURATION_MS } from "./data"
import { Demo, meta } from "./index"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

const sharedAgent = createAgent()

function simulateCropperImageLoad(container: HTMLElement) {
  const viewport = container.querySelector<HTMLElement>(
    '[data-slot="image-cropper-viewport"]'
  )
  const img = container.querySelector<HTMLImageElement>(
    '[data-slot="image-cropper-image"]'
  )
  if (!viewport || !img) {
    throw new Error("ImageCropper viewport or image not found")
  }
  vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 600,
    bottom: 400,
    width: 600,
    height: 400,
    toJSON: () => ({}),
  })
  Object.defineProperty(img, "complete", { configurable: true, value: true })
  Object.defineProperty(img, "naturalWidth", {
    configurable: true,
    value: ARTWORK_WIDTH,
  })
  Object.defineProperty(img, "naturalHeight", {
    configurable: true,
    value: ARTWORK_HEIGHT,
  })
  fireEvent.load(img)
}

afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

describe("V07 · Optics Cropper metadata and offline artwork", () => {
  test("exports required GalleryDemoMeta and offline inline SVG data URL", () => {
    expect(meta.id).toBe("44-viral-optics-crop")
    expect(meta.number).toBe("V07")
    expect(meta.title).toBe("Optics Cropper · Darkroom Frame")
    expect(meta.inspiredBy).toBe("Leica M11 · Apple Photos · Halide")
    expect(meta.uiSdkBehaviors).toEqual([
      "ImageCropper",
      "SegmentedControl",
      "Slider",
      "Switch",
      "createAgent",
    ])
    expect(ARTWORK_DATA_URL.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(
      true
    )
    expect(ARTWORK_DATA_URL).not.toContain("http://")
    expect(ARTWORK_DATA_URL).not.toContain("https://")

    const square = computeFittedCrop(1, 1.25)
    expect(square).toMatchObject({ x: 350, y: 100, width: 800, height: 800 })
  })
})

describe("V07 · Optics Cropper interactions", () => {
  test("switches aspect ratios via SegmentedControl click and keyboard", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    simulateCropperImageLoad(container)

    const root = container.querySelector(".demo-optics-crop")!
    expect(root.getAttribute("data-aspect")).toBe("1:1")
    expect(screen.getByTestId("telemetry-aspect").textContent).toBe("1:1")

    const portrait = screen.getByRole("radio", { name: "4:5 Portrait" })
    await user.click(portrait)
    expect(root.getAttribute("data-aspect")).toBe("4:5")
    expect(screen.getByTestId("telemetry-aspect").textContent).toBe("4:5")

    await user.keyboard("{ArrowRight}")
    expect(root.getAttribute("data-aspect")).toBe("16:9")
    expect(screen.getByTestId("telemetry-aspect").textContent).toBe("16:9")

    await user.click(screen.getByRole("radio", { name: "2.39:1 Cinema" }))
    expect(root.getAttribute("data-aspect")).toBe("2.39:1")
    expect(screen.getByTestId("telemetry-aspect").textContent).toBe("2.39:1")
  })

  test("adjusts Lens Zoom and Horizon Tilt sliders and reflects CSS variables + telemetry", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    simulateCropperImageLoad(container)

    const root = container.querySelector<HTMLElement>(".demo-optics-crop")!
    const zoomInput = screen.getByRole("slider", { name: "Lens Zoom" })
    const tiltInput = screen.getByRole("slider", { name: "Horizon Tilt" })

    const initialWh = screen.getByTestId("telemetry-wh").textContent
    zoomInput.focus()
    expect(document.activeElement).toBe(zoomInput)
    await user.keyboard("{ArrowRight}")
    expect(screen.getByTestId("telemetry-zoom").textContent).toBe("1.30×")
    await user.keyboard("{PageUp}")
    expect(screen.getByTestId("telemetry-zoom").textContent).toBe("1.55×")
    expect(screen.getByTestId("telemetry-wh").textContent).not.toBe(initialWh)

    tiltInput.focus()
    await user.keyboard("{PageUp}")
    expect(screen.getByTestId("telemetry-angle").textContent).toBe("+2.5°")
    expect(root.style.getPropertyValue("--oc-tilt")).toBe("2.5deg")

    await user.keyboard("{ArrowLeft}")
    expect(screen.getByTestId("telemetry-angle").textContent).toBe("+2.0°")
  })

  test("toggles Composition Grid and Golden Spiral switches with Space and supports ImageCropper keyboard nudging", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    simulateCropperImageLoad(container)

    const root = container.querySelector<HTMLElement>(".demo-optics-crop")!
    const gridSwitch = screen.getByRole("switch", { name: "Composition Grid" })
    const spiralSwitch = screen.getByRole("switch", { name: "Golden Spiral" })

    expect(root.getAttribute("data-grid-mode")).toBe("thirds")
    gridSwitch.focus()
    await user.keyboard(" ")
    expect(root.getAttribute("data-grid-mode")).toBe("off")

    spiralSwitch.focus()
    await user.keyboard(" ")
    expect(root.getAttribute("data-grid-mode")).toBe("golden")
    expect(gridSwitch.getAttribute("aria-checked")).toBe("true")

    const selection = container.querySelector<HTMLElement>(
      '[data-slot="image-cropper-selection"]'
    )!
    const xBefore = Number.parseInt(
      screen.getByTestId("telemetry-x").textContent ?? "0",
      10
    )
    selection.focus()
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}")
    const xAfter = Number.parseInt(
      screen.getByTestId("telemetry-x").textContent ?? "0",
      10
    )
    expect(xAfter).toBeGreaterThan(xBefore)

    await user.click(screen.getByRole("button", { name: "Turn 90°" }))
    expect(screen.getByTestId("telemetry-angle").textContent).toContain("90°")

    await user.click(screen.getByRole("button", { name: "Mirror H" }))
    expect(root.style.getPropertyValue("--oc-prev-flip-x")).toBe("-1")

    await user.click(screen.getByRole("button", { name: "Reset Optics" }))
    expect(root.getAttribute("data-aspect")).toBe("1:1")
    expect(screen.getByTestId("telemetry-zoom").textContent).toBe("1.25×")
    expect(screen.getByTestId("telemetry-angle").textContent).toBe("0.0°")
    expect(root.style.getPropertyValue("--oc-prev-flip-x")).toBe("1")
    expect(root.getAttribute("data-grid-mode")).toBe("thirds")
  })

  test("Play Demo runs 8.5s choreography across ratios/zoom/tilt and Stop cancels immediately", async () => {
    vi.useFakeTimers()
    const { container } = render(<Demo agent={sharedAgent} />)
    simulateCropperImageLoad(container)

    const root = container.querySelector<HTMLElement>(".demo-optics-crop")!
    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))

    expect(root.getAttribute("data-playing")).toBe("true")
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()
    expect(screen.getByTestId("telemetry-aspect").textContent).toBe("1:1")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1150)
    })
    expect(screen.getByTestId("telemetry-aspect").textContent).toBe("4:5")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1900)
    })
    expect(screen.getByTestId("telemetry-zoom").textContent).toBe("1.65×")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1250)
    })
    expect(screen.getByTestId("telemetry-angle").textContent).toBe("+4.0°")
    expect(root.getAttribute("data-grid-mode")).toBe("golden")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100)
    })
    expect(screen.getByTestId("telemetry-aspect").textContent).toBe("16:9")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600)
    })
    expect(screen.getByTestId("telemetry-aspect").textContent).toBe("2.39:1")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(DEMO_DURATION_MS)
    })
    expect(root.getAttribute("data-playing")).toBe("false")
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(root.getAttribute("data-playing")).toBe("true")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1150)
    })
    expect(screen.getByTestId("telemetry-aspect").textContent).toBe("4:5")

    fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    expect(root.getAttribute("data-playing")).toBe("false")
    expect(vi.getTimerCount()).toBe(0)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000)
    })
    expect(screen.getByTestId("telemetry-aspect").textContent).toBe("4:5")
  })
})

describe("V07 · Optics Cropper agent bridge", () => {
  test("names every component in agent.snapshot(), executes agent.act(), and runs 1-call Agent button", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)
    simulateCropperImageLoad(container)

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
      "Darkroom Cropper",
      "Aspect Ratio",
      "Lens Zoom",
      "Horizon Tilt",
      "Composition Grid",
      "Golden Spiral",
      "Play Demo",
      "Agent: Frame 16:9 X Banner",
      "Reset Optics",
    ]) {
      expect(labels, `${expected} missing from agent.snapshot()`).toContain(
        expected
      )
    }

    const directResult = await sharedAgent.act({
      steps: [
        { ref: "Aspect Ratio", action: "setValue", args: ["4:5"] },
        { ref: "Lens Zoom", action: "setValue", args: [1.8] },
        { ref: "Horizon Tilt", action: "setValue", args: [-3.5] },
        { ref: "Golden Spiral", action: "setChecked", args: [true] },
      ],
    })
    expect(directResult.ok, directResult.error?.message).toBe(true)
    expect(screen.getByTestId("telemetry-aspect").textContent).toBe("4:5")
    expect(screen.getByTestId("telemetry-zoom").textContent).toBe("1.80×")
    expect(screen.getByTestId("telemetry-angle").textContent).toBe("-3.5°")
    expect(
      container.querySelector(".demo-optics-crop")?.getAttribute("data-grid-mode")
    ).toBe("golden")

    await user.click(
      screen.getByRole("button", { name: "Agent: Frame 16:9 X Banner" })
    )
    await waitFor(() => {
      expect(screen.getByTestId("telemetry-aspect").textContent).toBe("16:9")
      expect(screen.getByTestId("telemetry-zoom").textContent).toBe("1.45×")
      expect(screen.getByTestId("telemetry-angle").textContent).toBe("0.0°")
      expect(
        screen.getByRole("status", { name: "Optical bridge status" }).textContent
      ).toContain("AGENT OK")
    })
  })
})
