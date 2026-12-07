import { checkServer, mount, settle } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, test, vi } from "vitest"
import { Demo, meta } from "./index"
import { shaderCanvas } from "./shader-canvas"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true
afterEach(() => {
  cleanup()
})

const MARKUP = `
  <root aria-label="Spatial Shader Canvas">
    <surface>
      <world>
        <edges></edges>
        <node value="osc-1">
          Wave Oscillator
          <port value="osc-1:out" node="osc-1" direction="out" aria-label="Wave Oscillator output port"></port>
          <handle id="osc-1-se" node="osc-1" handle="se" aria-label="Resize Wave Oscillator corner"></handle>
        </node>
        <node value="noise-1">
          Simplex Noise Warp
          <port value="noise-1:in" node="noise-1" direction="in" aria-label="Simplex Noise Warp input port"></port>
          <port value="noise-1:out" node="noise-1" direction="out" aria-label="Simplex Noise Warp output port"></port>
          <handle id="noise-1-se" node="noise-1" handle="se" aria-label="Resize Simplex Noise Warp corner"></handle>
        </node>
        <node value="prism-1">
          Chromatic Prism
          <port value="prism-1:in" node="prism-1" direction="in" aria-label="Chromatic Prism input port"></port>
          <port value="prism-1:out" node="prism-1" direction="out" aria-label="Chromatic Prism output port"></port>
          <handle id="prism-1-se" node="prism-1" handle="se" aria-label="Resize Chromatic Prism corner"></handle>
        </node>
        <node value="bloom-1">
          Bloom Output
          <port value="bloom-1:in" node="bloom-1" direction="in" aria-label="Bloom Output input port"></port>
          <handle id="bloom-1-se" node="bloom-1" handle="se" aria-label="Resize Bloom Output corner"></handle>
        </node>
      </world>
      <lasso></lasso>
    </surface>
  </root>
`

const rectOf = (left: number, top: number, width: number, height: number): DOMRect =>
  ({
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  }) as DOMRect

const demoAgent = createAgent()

describe("shaderCanvas primitive", () => {
  test("renders cleanly on the server with one roving tab stop", () => {
    const html = checkServer(shaderCanvas, {}, MARKUP)
    expect(html).toContain('role="region"')
    expect(html).toContain('role="group"')
    expect(html).toContain('data-slot="shader-canvas-node"')
    expect(html.match(/tabindex="0"/g)).toHaveLength(1)
  })

  test("spatialMove navigates 2D node layout with arrow keys and selects with Space", async () => {
    const view = mount(shaderCanvas, {}, MARKUP)
    try {
      const osc = view.part("node", "osc-1")!
      const noise = view.part("node", "noise-1")!
      const prism = view.part("node", "prism-1")!
      const bloom = view.part("node", "bloom-1")!

      await view.keys("Tab")
      expect(document.activeElement).toBe(osc)

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(noise)

      await view.keys("ArrowDown")
      expect(document.activeElement).toBe(prism)

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(bloom)

      await view.keys("Space")
      expect(view.state.selected).toEqual(["bloom-1"])
      expect(bloom.hasAttribute("data-selected")).toBe(true)

      await view.keys("Escape")
      expect(view.state.selected).toEqual([])
      expect(bloom.hasAttribute("data-selected")).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("createMove nudges nodes with Alt+Arrows and moveNode updates coordinates", async () => {
    const view = mount(shaderCanvas, {}, MARKUP)
    try {
      const startX = view.state.positions["osc-1"].x
      const startY = view.state.positions["osc-1"].y

      await view.keys("Tab", "Alt+ArrowRight", "Alt+Shift+ArrowDown")
      expect(view.state.positions["osc-1"].x).toBe(startX + 16)
      expect(view.state.positions["osc-1"].y).toBe(startY + 64)
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "move-key",
        source: "keyboard",
      })

      view.api.moveNode("osc-1", 120, 140)
      expect(view.state.positions["osc-1"]).toEqual({ x: 120, y: 140 })
    } finally {
      view.unmount()
    }
  })

  test("createResize resizes nodes via handle keyboard arrows and resizeNode API", async () => {
    const view = mount(shaderCanvas, {}, MARKUP)
    try {
      const handle = view.part("handle", "osc-1-se")!
      const startW = view.state.boxes["osc-1"].width
      const startH = view.state.boxes["osc-1"].height

      handle.focus()
      await view.keys("ArrowRight", "Shift+ArrowDown")
      expect(view.state.boxes["osc-1"].width).toBe(startW + 12)
      expect(view.state.boxes["osc-1"].height).toBe(startH + 48)
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "resize-key",
      })

      view.api.resizeNode("osc-1", 260, 170)
      expect(view.state.boxes["osc-1"].width).toBe(260)
      expect(view.state.boxes["osc-1"].height).toBe(170)
    } finally {
      view.unmount()
    }
  })

  test("createConnect wires ports from keyboard and API, and blocks invalid pairs", async () => {
    const view = mount(shaderCanvas, {}, MARKUP)
    try {
      await view.keys("Tab")
      await view.keys("c")
      expect(view.api.connectBehavior.active()).toBe(true)

      view.api.connectBehavior.target("prism-1:in")
      await view.keys("Enter")
      expect(
        view.state.value.edges.some(
          (edge) => edge.from === "osc-1:out" && edge.to === "prism-1:in"
        )
      ).toBe(true)

      expect(() => view.api.connect("osc-1:out", "prism-1:in")).toThrow()
      expect(() => view.api.connect("prism-1:out", "prism-1:in")).toThrow()

      view.api.disconnect("osc-1:out", "prism-1:in")
      expect(
        view.state.value.edges.some(
          (edge) => edge.from === "osc-1:out" && edge.to === "prism-1:in"
        )
      ).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("createLasso marquee drag selects overlapped nodes on the canvas surface", async () => {
    const view = mount(shaderCanvas, { defaultMode: "select" }, MARKUP)
    try {
      const surface = view.part("surface")!
      surface.getBoundingClientRect = () => rectOf(0, 0, 40, 40)
      view.part("node", "osc-1")!.getBoundingClientRect = () =>
        rectOf(40, 90, 200, 120)
      view.part("node", "noise-1")!.getBoundingClientRect = () =>
        rectOf(310, 40, 200, 120)
      view.part("node", "prism-1")!.getBoundingClientRect = () =>
        rectOf(310, 220, 200, 120)
      view.part("node", "bloom-1")!.getBoundingClientRect = () =>
        rectOf(600, 110, 200, 120)

      await view.drag(surface, { by: { x: 340, y: 160 } })
      await view.settle()

      expect(view.state.selected).toEqual(["osc-1", "noise-1"])
      expect(view.changes.at(-1)).toMatchObject({
        key: "selected",
        reason: "lasso",
      })
    } finally {
      view.unmount()
    }
  })

  test("createViewport zooms with keyboard and API, and undo/redo + cancel work", async () => {
    const view = mount(shaderCanvas, {}, MARKUP)
    try {
      await view.keys("Tab")
      fireEvent.keyDown(view.part("node", "osc-1")!, { key: "+" })
      await view.settle()
      expect(view.state.viewport.zoom).toBeGreaterThan(1)

      await view.keys("0")
      expect(view.state.viewport.zoom).toBe(1)

      await view.keys("-")
      expect(view.state.viewport.zoom).toBeLessThan(1)

      view.api.setZoom(1.45)
      expect(view.state.viewport.zoom).toBeCloseTo(1.45, 2)

      view.api.addNode("kaleidoscope", "Mirror Kaleidoscope", 400, 120, "kaleido-1")
      expect(view.state.value.nodes.some((n) => n.id === "kaleido-1")).toBe(true)
      expect(view.api.canUndo()).toBe(true)

      view.api.undo()
      expect(view.state.value.nodes.some((n) => n.id === "kaleido-1")).toBe(false)
      expect(view.api.canRedo()).toBe(true)

      view.api.redo()
      expect(view.state.value.nodes.some((n) => n.id === "kaleido-1")).toBe(true)
    } finally {
      view.unmount()
    }

    const onValueChange = vi.fn((_next, details) => {
      details.cancel()
    })
    const guarded = mount(shaderCanvas, { onValueChange }, MARKUP)
    try {
      guarded.api.moveNode("osc-1", 500, 500)
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(guarded.state.positions["osc-1"].x).not.toBe(500)
    } finally {
      guarded.unmount()
    }
  })

  test("deleting a focused selected node recovers focus and clears selection", async () => {
    const view = mount(shaderCanvas, { defaultSelected: ["prism-1"] }, MARKUP)
    try {
      const prism = view.part("node", "prism-1")!
      prism.focus()
      expect(document.activeElement).toBe(prism)

      await view.keys("Delete")
      await view.settle()

      expect(view.state.value.nodes.some((n) => n.id === "prism-1")).toBe(false)
      expect(view.state.selected).toEqual([])
      expect(document.activeElement).toBe(view.part("node", "osc-1"))
    } finally {
      view.unmount()
    }
  })

  test("pointer dragging a node at zoomed scale tracks 1:1 without panning the viewport or snapping to grid", async () => {
    const view = mount(
      shaderCanvas,
      { defaultMode: "pan", defaultViewport: { x: 40, y: 20, zoom: 1.5 } },
      MARKUP
    )
    try {
      const surface = view.part("surface")!
      const node = view.part("node", "bloom-1")!
      surface.getBoundingClientRect = () => rectOf(100, 50, 640, 420)
      node.getBoundingClientRect = () => rectOf(900, 210, 321, 198)

      const startPos = { ...view.state.positions["bloom-1"] }
      const startViewport = { ...view.state.viewport }

      fireEvent(
        node,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 200,
          clientY: 200,
          pointerId: 11,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 275,
          clientY: 245,
          pointerId: 11,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()

      expect(node.hasAttribute("data-dragging")).toBe(true)
      expect(view.state.moving?.dx).toBeCloseTo(50, 4)
      expect(view.state.moving?.dy).toBeCloseTo(30, 4)
      expect(view.state.viewport).toEqual(startViewport)

      fireEvent(
        document,
        new PointerEvent("pointerup", {
          bubbles: true,
          button: 0,
          buttons: 0,
          clientX: 275,
          clientY: 245,
          pointerId: 11,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()

      expect(node.hasAttribute("data-dragging")).toBe(false)
      expect(view.state.moving).toBeNull()
      expect(view.state.positions["bloom-1"]).toEqual({
        x: startPos.x + 50,
        y: startPos.y + 30,
      })
      expect(view.state.viewport).toEqual(startViewport)

      view.api.setZoom(0.5)
      const zoomedOutViewport = { ...view.state.viewport }
      const beforeZoomOutPos = { ...view.state.positions["bloom-1"] }

      fireEvent(
        node,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 220,
          clientY: 220,
          pointerId: 12,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 235,
          clientY: 210,
          pointerId: 12,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()
      fireEvent(
        document,
        new PointerEvent("pointerup", {
          bubbles: true,
          button: 0,
          buttons: 0,
          clientX: 235,
          clientY: 210,
          pointerId: 12,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()

      expect(view.state.positions["bloom-1"]).toEqual({
        x: beforeZoomOutPos.x + 30,
        y: beforeZoomOutPos.y - 20,
      })
      expect(view.state.viewport).toEqual(zoomedOutViewport)
    } finally {
      view.unmount()
    }
  })

  test("port-to-port connection drag computes zoomed/panned canvas coordinates and cleans up on pointercancel and Escape", async () => {
    const view = mount(
      shaderCanvas,
      { defaultViewport: { x: 60, y: -30, zoom: 1.5 } },
      MARKUP
    )
    try {
      const surface = view.part("surface")!
      const outPort = view.part("port", "osc-1:out")!
      const inPort = view.part("port", "prism-1:in")!
      surface.getBoundingClientRect = () => rectOf(100, 80, 900, 600)
      outPort.getBoundingClientRect = () => rectOf(520, 290, 15, 15)
      inPort.getBoundingClientRect = () => rectOf(616, 494, 15, 15)

      fireEvent(
        outPort,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 527,
          clientY: 297,
          pointerId: 21,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 460,
          clientY: 350,
          pointerId: 21,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()

      expect(view.state.connecting).not.toBeNull()
      expect(view.state.connecting?.x).toBeCloseTo((460 - 100 - 60) / 1.5, 4)
      expect(view.state.connecting?.y).toBeCloseTo((350 - 80 - -30) / 1.5, 4)

      fireEvent(
        document,
        new PointerEvent("pointercancel", {
          bubbles: true,
          pointerId: 21,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()
      expect(view.state.connecting).toBeNull()

      fireEvent(
        outPort,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 527,
          clientY: 297,
          pointerId: 22,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      fireEvent.keyDown(document, { key: "Escape" })
      await view.settle()
      expect(view.state.connecting).toBeNull()

      fireEvent(
        outPort,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 527,
          clientY: 297,
          pointerId: 23,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 622,
          clientY: 500,
          pointerId: 23,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()
      expect(view.state.connecting?.to).toBe("prism-1:in")

      fireEvent(
        document,
        new PointerEvent("pointerup", {
          bubbles: true,
          button: 0,
          buttons: 0,
          clientX: 622,
          clientY: 500,
          pointerId: 23,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()

      expect(view.state.connecting).toBeNull()
      expect(
        view.state.value.edges.some(
          (edge) => edge.from === "osc-1:out" && edge.to === "prism-1:in"
        )
      ).toBe(true)
    } finally {
      view.unmount()
    }
  })
})

describe("Demo 01: Optical Wave Studio", () => {
  test("exports meta contract, renders without Agent UI chrome, and supports standalone full-viewport mode", async () => {
    expect(meta.id).toBe("01-canvas-flow")
    expect(meta.number).toBe("01")
    expect(meta.uiSdkBehaviors).toEqual([
      "createViewport",
      "createMove",
      "createResize",
      "createConnect",
      "createLasso",
      "spatialMove",
    ])

    const { rerender, container } = render(<Demo />)
    await act(settle)
    expect(screen.getByRole("region", { name: "Spatial Shader Canvas" })).toBeTruthy()
    expect(screen.queryByText(/Agent: Build/)).toBeNull()
    expect(screen.queryByText(/Undo Only Agent/)).toBeNull()
    expect(screen.queryByText(/Inspect Live agent\.snapshot/)).toBeNull()
    expect(screen.getByRole("link", { name: /Standalone/ })).toBeTruthy()

    rerender(<Demo standalone />)
    await act(settle)
    const rootEl = container.querySelector(".demo-canvas-flow") as HTMLElement
    expect(rootEl.hasAttribute("data-standalone")).toBe(true)
    expect(screen.getByRole("link", { name: /Gallery/ })).toBeTruthy()
  })

  test("patch presets, 10-effect node spawn buttons, undo/redo, and headless agent.snapshot() work cleanly", async () => {
    const user = userEvent.setup()
    render(<Demo agent={demoAgent} />)
    await act(settle)

    const components = demoAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no label`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const requiredLabel of [
      "Spatial Shader Canvas",
      "Canvas Controls",
      "Pointer Tool",
      "Auto-Arrange Nodes",
      "Fit Canvas View",
      "Zoom In Canvas",
      "Zoom Out Canvas",
      "Undo Graph Edit",
      "Redo Graph Edit",
      "Reset Shader Graph",
      "Shader Palette",
      "Pulse Speed",
      "Chromatic Shift",
    ]) {
      expect(labels, `${requiredLabel} missing from snapshot`).toContain(
        requiredLabel
      )
    }

    await user.click(screen.getByRole("button", { name: "Chromatic Vortex" }))
    await act(settle)
    expect(screen.getByText("Gravity Vortex")).toBeTruthy()
    expect(screen.getByText(/OSC → PRISM → VORTEX → BLOOM/)).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Digital Step" }))
    await act(settle)
    expect(screen.getByText("Digital Quantizer")).toBeTruthy()
    expect(screen.getByText("Glitch Feedback")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Tunnel Spark" }))
    await act(settle)
    expect(screen.getByText("Infinity Tunnel")).toBeTruthy()
    expect(screen.getByText("Photon Swarm")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Kaleido Prism" }))
    await act(settle)
    expect(screen.getByText("Mirror Kaleidoscope")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Add Step Quantizer Node" }))
    await act(settle)
    expect(screen.getByText("Digital Quantizer")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Undo Graph Edit" }))
    await act(settle)
    expect(screen.queryByText("Digital Quantizer")).toBeNull()

    await user.click(screen.getByRole("button", { name: "Redo Graph Edit" }))
    await act(settle)
    expect(screen.getByText("Digital Quantizer")).toBeTruthy()
  })

  test("inline node scrubber updates intensity, Cinema mode toggles, and Play Demo advances and cleans up timers", async () => {
    const user = userEvent.setup()
    const { container, unmount } = render(<Demo agent={demoAgent} />)
    await act(settle)

    const scrubbers = container.querySelectorAll(".cf-node-scrubber")
    expect(scrubbers.length).toBeGreaterThanOrEqual(4)
    const targetScrubber = scrubbers[2] as HTMLElement
    targetScrubber.getBoundingClientRect = () => rectOf(100, 300, 100, 12)

    fireEvent.pointerDown(targetScrubber, {
      clientX: 192,
      pointerId: 51,
      button: 0,
      buttons: 1,
    })
    fireEvent.pointerUp(targetScrubber, {
      clientX: 192,
      pointerId: 51,
      button: 0,
      buttons: 0,
    })
    await act(settle)
    expect(screen.getByText(/RGB Split 92%/)).toBeTruthy()
    expect(targetScrubber.style.getPropertyValue("--cf-scrubber-pct")).toBe(
      "92%"
    )

    await user.click(screen.getByRole("button", { name: "Expand" }))
    await act(settle)
    const monolith = container.querySelector(".cf-monolith") as HTMLElement
    expect(monolith.hasAttribute("data-cinema")).toBe(true)
    await user.click(screen.getByRole("button", { name: "Split View" }))
    await act(settle)
    expect(monolith.hasAttribute("data-cinema")).toBe(false)

    vi.useFakeTimers()
    try {
      fireEvent.click(screen.getByRole("button", { name: /Play Demo/ }))
      expect(screen.getByRole("button", { name: /Stop/ })).toBeTruthy()
      expect(screen.getByText(/01\/06 · Magnetic Cable Splice/)).toBeTruthy()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3150)
      })
      expect(
        screen.getByText(/02\/06 · Vortex Auto-Splice & Spectrum Sweep/)
      ).toBeTruthy()
      expect(screen.getByText("Gravity Vortex")).toBeTruthy()

      fireEvent.click(screen.getByRole("button", { name: /Stop/ }))
      expect(screen.getByRole("button", { name: /Play Demo/ })).toBeTruthy()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(20000)
      })
      expect(screen.queryByText(/03\/06/)).toBeNull()
      expect(screen.queryByText(/06\/06/)).toBeNull()

      fireEvent.click(screen.getByRole("button", { name: /Play Demo/ }))
      expect(screen.getByRole("button", { name: /Stop/ })).toBeTruthy()
      unmount()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(20000)
      })
      expect(screen.queryByText(/03\/06/)).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  test("bidirectional port-to-node click wiring, auto-splice spawn with 1-step undo, and rich OKLCH ColorPicker drive wave chromatics", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={demoAgent} />)
    await act(settle)

    const rootEl = container.querySelector(".demo-canvas-flow") as HTMLElement
    expect(rootEl.style.getPropertyValue("--cf-wave-hex")).toBe("#38bdf8")

    await user.click(screen.getByRole("option", { name: "Solar Plasma" }))
    await act(settle)
    expect(rootEl.style.getPropertyValue("--cf-wave-hex")).toBe("#ff4d00")
    expect(rootEl.style.getPropertyValue("--cf-wave-rgb")).toBe("255, 77, 0")

    const hexInput = screen.getByLabelText("Wave Color Hex") as HTMLInputElement
    await user.clear(hexInput)
    await user.type(hexInput, "#a78bfa{Enter}")
    await act(settle)
    expect(rootEl.style.getPropertyValue("--cf-wave-hex")).toBe("#a78bfa")

    await user.click(screen.getByRole("button", { name: "OKLCH" }))
    await act(settle)
    expect(screen.getByLabelText("Color Chroma")).toBeTruthy()
    expect(container.querySelector(".cf-color-area canvas")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Add Step Quantizer Node" }))
    await act(settle)
    expect(screen.getByText(/OSC → .*STEP.* → BLOOM/)).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Undo Graph Edit" }))
    await act(settle)
    expect(screen.queryByText("Digital Quantizer")).toBeNull()
    expect(screen.getByText(/OSC → NOISE → BLOOM/)).toBeTruthy()

    const prismInPort = screen.getByRole("button", {
      name: "Chromatic Prism input port",
    })
    const oscNodeCard = screen.getByRole("group", { name: "Wave Oscillator" })
    await user.click(prismInPort)
    await act(settle)
    fireEvent.pointerDown(oscNodeCard, {
      bubbles: true,
      button: 0,
      buttons: 1,
      pointerId: 71,
      pointerType: "mouse",
      isPrimary: true,
    })
    await act(settle)
    expect(container.textContent).toContain("3 CABLES")
  })
})
