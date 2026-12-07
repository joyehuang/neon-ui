import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  checkDirection,
  checkPattern,
  checkServer,
  mount,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import {
  clampPieOrigin,
  INITIAL_ARTBOARD,
  PIE_COMMANDS,
  PIE_SAFE_PAD_X,
  PIE_SAFE_PAD_Y,
  polarToCommand,
  projectSculpture,
  SPECIMEN_VARIANTS,
} from "./data"
import { Demo, meta } from "./index"
import { radialPie } from "./radial-pie"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

const sharedAgent = createAgent()

const PIE_MARKUP = `
  <root aria-label="Radial Pie Artboard">
    <canvas aria-label="Vector Drafting Canvas">
      <trigger aria-label="Open Radial Pie Menu">Pie Menu</trigger>
      <menu>
        <wedge value="rotate" index="0">Rotate +45°</wedge>
        <wedge value="extrude" index="1">Explode View</wedge>
        <wedge value="wireframe" index="2">Blueprint CAD</wedge>
        <wedge value="accent" index="3">Accent Orange</wedge>
        <wedge value="mirror" index="4">Mirror X</wedge>
        <wedge value="clone" index="5">Clone Orbit</wedge>
        <wedge value="grid" index="6">Grid Snap</wedge>
        <wedge value="reset" index="7">Reset View</wedge>
      </menu>
    </canvas>
  </root>
`

const PIE_MENU_ONLY_MARKUP = `
  <root aria-label="Radial Pie Artboard">
    <menu>
      <wedge value="rotate" index="0">Rotate +45°</wedge>
      <wedge value="extrude" index="1">Explode View</wedge>
      <wedge value="wireframe" index="2">Blueprint CAD</wedge>
      <wedge value="accent" index="3">Accent Orange</wedge>
      <wedge value="mirror" index="4">Mirror X</wedge>
      <wedge value="clone" index="5">Clone Orbit</wedge>
      <wedge value="grid" index="6">Grid Snap</wedge>
      <wedge value="reset" index="7">Reset View</wedge>
    </menu>
  </root>
`

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe("V03 polar math & 3D specimen projection", () => {
  test("clamps radial pie center inside artboard bounds so wedges never clip", () => {
    const topLeft = clampPieOrigin(10, 12, 980, 560)
    expect(topLeft.x).toBe(PIE_SAFE_PAD_X)
    expect(topLeft.y).toBe(PIE_SAFE_PAD_Y)

    const bottomRight = clampPieOrigin(975, 555, 980, 560)
    expect(bottomRight.x).toBe(980 - PIE_SAFE_PAD_X)
    expect(bottomRight.y).toBe(560 - PIE_SAFE_PAD_Y)
  })

  test("resolves all 8 compass flick vectors and respects center deadzone", () => {
    expect(polarToCommand(8, -8).command).toBeNull()
    expect(polarToCommand(0, -60).command?.id).toBe("rotate")
    expect(polarToCommand(55, -55).command?.id).toBe("extrude")
    expect(polarToCommand(60, 0).command?.id).toBe("wireframe")
    expect(polarToCommand(55, 55).command?.id).toBe("accent")
    expect(polarToCommand(0, 60).command?.id).toBe("mirror")
    expect(polarToCommand(-55, 55).command?.id).toBe("clone")
    expect(polarToCommand(-60, 0).command?.id).toBe("grid")
    expect(polarToCommand(-55, -55).command?.id).toBe("reset")
  })

  test("projects all 9 iconic hardware variants with distinct geometry, depth-sorted layers, interleaved details, and previews", () => {
    const expectedPrefix: Record<(typeof SPECIMEN_VARIANTS)[number]["id"], string> = {
      "leica-m6": "cam-",
      "hasselblad-500c": "hb-",
      "fuji-x100vi": "fj-",
      "keycult-65": "kb-",
      "hhkb-pro": "hh-",
      "op1-field": "op1-",
      "gameboy-dmg": "gb-",
      playdate: "pd-",
      "analogue-pocket": "ap-",
    }

    for (const spec of SPECIMEN_VARIANTS) {
      const assembled = projectSculpture(INITIAL_ARTBOARD, 0, 0, {
        model: spec.category,
        variant: spec.id,
      })
      expect(assembled.layers.length, spec.id).toBeGreaterThanOrEqual(5)
      expect(
        assembled.layers.every((l) => l.key.startsWith(expectedPrefix[spec.id])),
        `${spec.id} layers should belong to its own 3D CAD geometry`
      ).toBe(true)
      expect(assembled.elevationCallout, spec.id).toBeNull()
      const totalDetails = assembled.layers.reduce(
        (sum, l) =>
          sum +
          l.details.lines.length +
          l.details.circles.length +
          l.details.polys.length,
        0
      )
      expect(totalDetails, `${spec.id} should project surface details`).toBeGreaterThan(0)

      const exploded = projectSculpture(
        { ...INITIAL_ARTBOARD, extruded: true, cloneOrbit: 6 },
        0,
        1,
        { model: spec.category, variant: spec.id }
      )
      expect(exploded.struts.length, spec.id).toBeGreaterThanOrEqual(2)
      expect(exploded.elevationCallout?.label, spec.id).toBe(spec.explodeLabel)
      expect(exploded.backSatellites.length, spec.id).toBeGreaterThan(0)
      expect(exploded.frontSatellites.length, spec.id).toBeGreaterThan(0)
    }

    const previewRotate = projectSculpture(INITIAL_ARTBOARD, 0, 0, {
      variant: "leica-m6",
      previewCommand: "rotate",
    })
    expect(previewRotate.previewArcPath).toBeTruthy()
  })
})

describe("radialPie primitive", () => {
  test("renders on the server and works in LTR and RTL", async () => {
    checkServer(radialPie, {}, PIE_MARKUP)
    await checkDirection(radialPie, { defaultOpen: true }, PIE_MENU_ONLY_MARKUP)
  })

  test("pointer hold-to-flick opens clamped pie menu, tracks polar needle, and snap-applies on release", async () => {
    const view = mount(radialPie, {}, PIE_MARKUP)
    try {
      const canvas = view.part("canvas")!
      vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
        left: 0,
        top: 0,
        right: 980,
        bottom: 560,
        width: 980,
        height: 560,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      })
      expect(view.state.open).toBe(false)

      canvas.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          buttons: 1,
          pointerId: 1,
          pointerType: "mouse",
          clientX: 16,
          clientY: 18,
          bubbles: true,
        })
      )

      expect(view.state.open).toBe(true)
      expect(view.state.pieX).toBe(PIE_SAFE_PAD_X)
      expect(view.state.pieY).toBe(PIE_SAFE_PAD_Y)

      document.dispatchEvent(
        new PointerEvent("pointermove", {
          buttons: 1,
          pointerId: 1,
          pointerType: "mouse",
          clientX: 16 + 60,
          clientY: 18 - 60,
          bubbles: true,
        })
      )
      await view.settle()
      expect(view.state.activeCommand).toBe("extrude")

      document.dispatchEvent(
        new PointerEvent("pointerup", {
          button: 0,
          buttons: 0,
          pointerId: 1,
          pointerType: "mouse",
          clientX: 16 + 60,
          clientY: 18 - 60,
          bubbles: true,
        })
      )

      expect(view.state.open).toBe(false)
      expect(view.state.artboard.extruded).toBe(true)
    } finally {
      view.unmount()
    }
  })

  test("Space opens pie menu, arrows rove focus across all 8 wedges, Enter applies, and Escape closes", async () => {
    const view = mount(radialPie, {}, PIE_MARKUP)
    try {
      const canvas = view.part("canvas")!
      canvas.focus()
      await view.keys("Space")
      expect(view.state.open).toBe(true)
      expect(view.state.activeCommand).toBe("rotate")

      await view.keys("ArrowRight", "ArrowRight")
      expect(view.state.activeCommand).toBe("wireframe")

      await view.keys("Enter")
      expect(view.state.open).toBe(false)
      expect(view.state.artboard.wireframe).toBe(true)
      expect(document.activeElement).toBe(canvas)

      await view.keys("Space")
      await view.keys("Escape")
      expect(view.state.open).toBe(false)
      expect(document.activeElement).toBe(canvas)
    } finally {
      view.unmount()
    }
  })

  test("number keys 1-8 quick-fire radial commands while menu is open and return focus", async () => {
    const view = mount(radialPie, {}, PIE_MARKUP)
    try {
      const canvas = view.part("canvas")!
      canvas.focus()
      await view.keys("Space")
      await view.keys("4")
      expect(view.state.open).toBe(false)
      expect(view.state.artboard.accentOrange).toBe(true)
      expect(document.activeElement).toBe(canvas)
    } finally {
      view.unmount()
    }
  })

  test("dragging out into a wedge and returning to deadzone enters canceling state and cancels cleanly", async () => {
    const view = mount(radialPie, {}, PIE_MARKUP)
    try {
      const canvas = view.part("canvas")!
      canvas.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          buttons: 1,
          pointerId: 3,
          pointerType: "mouse",
          clientX: 300,
          clientY: 220,
          bubbles: true,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          buttons: 1,
          pointerId: 3,
          pointerType: "mouse",
          clientX: 380,
          clientY: 220,
          bubbles: true,
        })
      )
      await view.settle()
      expect(view.state.activeCommand).toBe("wireframe")

      document.dispatchEvent(
        new PointerEvent("pointermove", {
          buttons: 1,
          pointerId: 3,
          pointerType: "mouse",
          clientX: 304,
          clientY: 222,
          bubbles: true,
        })
      )
      await view.settle()
      expect(view.state.activeCommand).toBeNull()
      expect(view.state.canceling).toBe(true)

      document.dispatchEvent(
        new PointerEvent("pointerup", {
          button: 0,
          buttons: 0,
          pointerId: 3,
          pointerType: "mouse",
          clientX: 304,
          clientY: 222,
          bubbles: true,
        })
      )

      expect(view.state.open).toBe(false)
      expect(view.state.artboard.wireframe).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("Space toggles pie menu from anywhere in studio, ignores key repeat, and never accidentally rotates on second press", async () => {
    const view = mount(radialPie, {}, PIE_MARKUP)
    try {
      expect(view.state.open).toBe(false)

      document.body.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: " ",
          code: "Space",
          bubbles: true,
          cancelable: true,
          repeat: false,
        })
      )
      expect(view.state.open).toBe(true)
      expect(view.state.artboard.rotationDeg).toBe(0)

      for (let i = 0; i < 5; i++) {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: " ",
            code: "Space",
            bubbles: true,
            cancelable: true,
            repeat: true,
          })
        )
      }
      expect(view.state.open).toBe(true)
      expect(view.state.artboard.rotationDeg).toBe(0)

      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: " ",
          code: "Space",
          bubbles: true,
          cancelable: true,
          repeat: false,
        })
      )
      expect(view.state.open).toBe(false)
      expect(view.state.artboard.rotationDeg).toBe(0)
    } finally {
      view.unmount()
    }
  })

  test("open radial pie menu passes WAI-ARIA menu checkPattern", async () => {
    const view = mount(radialPie, {}, PIE_MARKUP)
    try {
      await view.click(view.part("trigger")!)
      await checkPattern(view.part("menu")!, "menu")
    } finally {
      view.unmount()
    }
  })
})

describe("V03 Radial Pie · 3D Flick Studio Demo", () => {
  test("exports GalleryDemoMeta contract", () => {
    expect(meta.id).toBe("40-viral-radial-pie")
    expect(meta.number).toBe("V03")
    expect(meta.title.length).toBeGreaterThan(5)
  })

  test("switches freely across categories and specific hardware editions, preserving chosen variant per category, plus direct dock toggles and undo/redo", async () => {
    const user = userEvent.setup()
    render(<Demo />)

    expect(screen.getByText("M6 // LEICA 50MM SUMMILUX")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Hasselblad 500C" }))
    expect(screen.getByText("500C/M // MEDIUM FORMAT 80MM")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Fuji X100VI" }))
    expect(screen.getByText("X100VI // FUJINON 23MM F/2")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Keyboard" }))
    expect(screen.getByText("NO.2/65 // CNC BRASS CUSTOM")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "OP-1 Field" }))
    expect(screen.getByText("TE-OP1F // PORTABLE SYNTH")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "HHKB Pro" }))
    expect(screen.getByText("PD-KB800 // TOPRE 60% CLASSIC")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Handheld" }))
    expect(screen.getByText("DMG-01 // DOT MATRIX 1989")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Playdate" }))
    expect(screen.getByText("PD-01 // CRANK HANDHELD")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Analogue Pocket" }))
    expect(screen.getByText("AP-01 // FPGA MONOLITH")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Camera" }))
    expect(screen.getByText("X100VI // FUJINON 23MM F/2")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Quick Explode View" }))
    expect(screen.getByText("Exploded")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Quick Accent Orange" }))
    await user.click(screen.getByRole("button", { name: "Quick Blueprint CAD" }))
    expect(screen.getByText(/CAD · EXPLODED/)).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Undo Edit" }))
    expect(screen.getByText(/SOLID · EXPLODED/)).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Redo Edit" }))
    expect(screen.getByText(/CAD · EXPLODED/)).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Reset View" }))
    expect(screen.getByText("Explode")).toBeTruthy()
  })

  test("opens radial pie via trigger, flicks canvas, and supports direct 360° model orbit drag", async () => {
    const user = userEvent.setup()
    render(<Demo />)

    await user.click(screen.getByRole("button", { name: "Open Radial Pie Menu" }))
    expect(screen.getAllByRole("menuitem")).toHaveLength(PIE_COMMANDS.length)

    await user.keyboard("{ArrowRight}{Enter}")
    expect(screen.queryByRole("menu", { name: "Radial Pie Commands" })).toBeNull()
    expect(screen.getByText("Exploded")).toBeTruthy()

    const canvas = screen.getByRole("group", { name: "Vector Drafting Canvas" })
    fireEvent(
      canvas,
      new PointerEvent("pointerdown", {
        button: 0,
        buttons: 1,
        pointerId: 7,
        pointerType: "mouse",
        clientX: 100,
        clientY: 220,
        bubbles: true,
      })
    )
    fireEvent(
      document,
      new PointerEvent("pointermove", {
        buttons: 1,
        pointerId: 7,
        pointerType: "mouse",
        clientX: 100,
        clientY: 140,
        bubbles: true,
      })
    )
    fireEvent(
      document,
      new PointerEvent("pointerup", {
        button: 0,
        buttons: 0,
        pointerId: 7,
        pointerType: "mouse",
        clientX: 100,
        clientY: 140,
        bubbles: true,
      })
    )
    expect(screen.getByText(/45° · SOLID · EXPLODED/)).toBeTruthy()

    const orbitStage = document.querySelector(".rp-orbit-stage")!
    fireEvent(
      orbitStage,
      new PointerEvent("pointerdown", {
        button: 0,
        buttons: 1,
        pointerId: 9,
        clientX: 300,
        clientY: 250,
        bubbles: true,
      })
    )
    fireEvent(
      window,
      new PointerEvent("pointermove", {
        buttons: 1,
        pointerId: 9,
        clientX: 400,
        clientY: 250,
        bubbles: true,
      })
    )
    fireEvent(
      window,
      new PointerEvent("pointerup", {
        button: 0,
        buttons: 0,
        pointerId: 9,
        clientX: 400,
        clientY: 250,
        bubbles: true,
      })
    )
    expect(screen.getByText(/107° · SOLID · EXPLODED/)).toBeTruthy()
  })

  test("Play Demo runs full pure-UIUX showcase across models and Stop cancels cleanly", async () => {
    const user = userEvent.setup()
    let now = 0
    vi.spyOn(performance, "now").mockImplementation(() => now)

    const rafCallbacks = new Map<number, FrameRequestCallback>()
    let rafSeq = 0
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafSeq += 1
      rafCallbacks.set(rafSeq, cb)
      return rafSeq
    })
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      rafCallbacks.delete(id)
    })

    const advanceTo = (targetMs: number) => {
      now = targetMs
      const batch = Array.from(rafCallbacks.entries())
      rafCallbacks.clear()
      act(() => {
        for (const [, cb] of batch) {
          cb(now)
        }
      })
    }

    render(<Demo />)
    await user.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()

    advanceTo(900)
    expect(screen.getByRole("menu", { name: "Radial Pie Commands" })).toBeTruthy()

    advanceTo(1850)
    expect(screen.getByText("Exploded")).toBeTruthy()

    advanceTo(4200)
    expect(screen.getByText("500C/M // MEDIUM FORMAT 80MM")).toBeTruthy()

    advanceTo(5300)
    expect(screen.getByText("TE-OP1F // PORTABLE SYNTH")).toBeTruthy()

    advanceTo(7800)
    expect(screen.getByText("PD-01 // CRANK HANDHELD")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Stop" }))
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
  })

  test("every visible control is cleanly named for accessibility", () => {
    render(<Demo />)
    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    expect(components.length).toBeGreaterThan(0)
    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible name`
      ).toBeTruthy()
    }
  })
})
