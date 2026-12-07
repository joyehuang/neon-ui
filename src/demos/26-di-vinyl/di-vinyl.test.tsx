import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { describe, expect, test, vi } from "vitest"
import { VINYL_TRACKS } from "./data"
import { Demo, meta } from "./index"
import {
  createVinylIslandController,
  repeatStepButton,
  vinylIsland,
} from "./vinyl-island"

const sharedAgent = createAgent()

const VINYL_MARKUP = `
  <root aria-label="Vinyl Dynamic Island">
    <chassis>
      <idle>Idle</idle>
      <compact>
        <trigger aria-label="Expand Vinyl Turntable">Compact</trigger>
      </compact>
      <expanded>
        <scrubber aria-label="Track Playback Position"></scrubber>
      </expanded>
    </chassis>
  </root>
`

const REPEAT_MARKUP = `<root aria-label="Volume Up">+</root>`

describe("vinylIsland & repeatStepButton primitives", () => {
  test("manages idle/compact/expanded modes, play/pause, track skip recoil nudge, seek, and volume bounds", () => {
    vi.useFakeTimers()
    try {
      const controller = createVinylIslandController()
      const view = mount(
        vinylIsland,
        { defaultMode: "compact", defaultVolume: 72, controller },
        VINYL_MARKUP
      )
      try {
        expect(view.state.mode).toBe("compact")
        expect(view.state.expanded).toBe(false)
        expect(view.state.open).toBe(false)
        expect(view.part("compact")?.isConnected).toBe(true)
        expect(view.part("expanded")?.isConnected).toBe(false)

        expect(controller.setExpanded(true)).toBe(true)
        expect(view.state.expanded).toBe(true)
        expect(view.state.open).toBe(true)
        expect(view.root.getAttribute("data-mode")).toBe("expanded")
        expect(view.part("expanded")?.isConnected).toBe(true)

        expect(controller.togglePlay()).toBe(true)
        expect(view.state.playing).toBe(false)
        expect(view.root.hasAttribute("data-playing")).toBe(false)

        expect(controller.togglePlay()).toBe(true)
        expect(view.state.playing).toBe(true)
        expect(view.root.hasAttribute("data-playing")).toBe(true)

        expect(controller.nextTrack()).toBe(true)
        expect(view.state.trackIndex).toBe(1)
        expect(view.root.getAttribute("data-nudge")).toBe("next")
        expect(view.part("chassis")?.getAttribute("data-nudge")).toBe("next")
        const phase1 = view.part("chassis")?.getAttribute("data-nudge-phase")

        expect(controller.prevTrack()).toBe(true)
        expect(view.state.trackIndex).toBe(0)
        expect(view.root.getAttribute("data-nudge")).toBe("prev")
        expect(view.part("chassis")?.getAttribute("data-nudge-phase")).not.toBe(
          phase1
        )

        vi.advanceTimersByTime(400)
        expect(view.root.hasAttribute("data-nudge")).toBe(false)

        expect(controller.seek(120)).toBe(true)
        expect(view.state.position).toBe(120)
        expect(view.part("scrubber")?.getAttribute("aria-valuenow")).toBe("120")

        expect(controller.stepVolume(20)).toBe(true)
        expect(view.state.volume).toBe(92)
        expect(controller.stepVolume(20)).toBe(true)
        expect(view.state.volume).toBe(100)
        expect(controller.stepVolume(4)).toBe(false)

        expect(controller.playDemo()).toBe(true)
        expect(view.state.demoRunning).toBe(true)
        expect(controller.stopDemo()).toBe(true)
        expect(view.state.demoRunning).toBe(false)
      } finally {
        view.unmount()
      }
    } finally {
      vi.useRealTimers()
    }
  })

  test("scrubber handles real pointer drag with --scrub-pct, Escape cancel, and keyboard seeking", async () => {
    const view = mount(
      vinylIsland,
      { defaultMode: "expanded", defaultPosition: 20 },
      VINYL_MARKUP
    )
    try {
      const scrubber = view.part("scrubber")!
      vi.spyOn(scrubber, "getBoundingClientRect").mockReturnValue({
        x: 100,
        y: 50,
        left: 100,
        top: 50,
        right: 300,
        bottom: 80,
        width: 200,
        height: 30,
        toJSON: () => ({}),
      } as DOMRect)

      scrubber.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 3,
          clientX: 200,
          clientY: 65,
          bubbles: true,
        })
      )
      expect(scrubber.hasAttribute("data-scrubbing")).toBe(true)
      expect(scrubber.style.getPropertyValue("--scrub-pct")).toBe("50.00%")
      expect(view.state.position).toBeCloseTo(VINYL_TRACKS[0].durationSec * 0.5, 1)

      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 3,
          clientX: 250,
          clientY: 65,
          bubbles: true,
        })
      )
      expect(scrubber.style.getPropertyValue("--scrub-pct")).toBe("75.00%")
      expect(view.state.position).toBeCloseTo(VINYL_TRACKS[0].durationSec * 0.75, 1)

      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 3,
          clientX: 250,
          clientY: 65,
          bubbles: true,
        })
      )
      expect(scrubber.hasAttribute("data-scrubbing")).toBe(false)

      scrubber.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 4,
          clientX: 120,
          clientY: 65,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      )
      expect(scrubber.hasAttribute("data-scrubbing")).toBe(false)
      expect(view.state.position).toBeCloseTo(VINYL_TRACKS[0].durationSec * 0.75, 1)

      scrubber.focus()
      await view.keys("Home")
      expect(view.state.position).toBe(0)
      await view.keys("ArrowRight")
      expect(view.state.position).toBe(5)
      await view.keys("End")
      expect(view.state.position).toBe(VINYL_TRACKS[0].durationSec)
    } finally {
      view.unmount()
    }
  })

  test("repeatStepButton triggers bindRepeat hold-to-step continuously while pressed", () => {
    vi.useFakeTimers()
    try {
      const steps: number[] = []
      const view = mount(
        repeatStepButton,
        {
          delay: 300,
          repeat: 60,
          onStep: ({ count }) => {
            steps.push(count)
          },
        },
        REPEAT_MARKUP
      )
      try {
        view.root.dispatchEvent(
          new PointerEvent("pointerdown", {
            button: 0,
            pointerId: 7,
            pointerType: "mouse",
            bubbles: true,
          })
        )
        expect(steps).toEqual([1])
        vi.advanceTimersByTime(300 + 60 * 3 + 10)
        expect(steps.length).toBeGreaterThanOrEqual(4)

        view.root.dispatchEvent(
          new PointerEvent("pointerup", {
            pointerId: 7,
            pointerType: "mouse",
            bubbles: true,
          })
        )
        const countAfterRelease = steps.length
        vi.advanceTimersByTime(300)
        expect(steps.length).toBe(countAfterRelease)
      } finally {
        view.unmount()
      }
    } finally {
      vi.useRealTimers()
    }
  })

  test("renders safely on the server and works in both LTR and RTL", async () => {
    checkServer(vinylIsland, { defaultMode: "expanded" }, VINYL_MARKUP)
    await checkDirection(vinylIsland, { defaultMode: "expanded" }, VINYL_MARKUP)
    checkServer(repeatStepButton, {}, REPEAT_MARKUP)
  })
})

describe("26-di-vinyl Demo", () => {
  test("exports required metadata and renders cleanly with and without external agent", () => {
    expect(meta.id).toBe("26-di-vinyl")
    expect(meta.number).toBe("I04")
    expect(meta.title).toBe("Dynamic Island · Vinyl Spectrum")
    expect(meta.inspiredBy).toBe("Apple Music Island · Teenage Engineering TP-7")
    expect(meta.uiSdkBehaviors.length).toBeGreaterThan(0)
    expect(meta.agentHighlight.length).toBeGreaterThan(0)

    const { unmount } = render(<Demo agent={sharedAgent} />)
    const island = screen.getByRole("region", { name: "Vinyl Dynamic Island" })
    expect(island.getAttribute("data-mode")).toBe("compact")
    expect(screen.getByText("09:41")).toBeTruthy()
    expect(screen.getByRole("button", { name: "▶ Play Demo" })).toBeTruthy()
    unmount()

    render(<Demo />)
    expect(
      screen.getByRole("region", { name: "Vinyl Dynamic Island" })
    ).toBeTruthy()
  })

  test("expands/collapses turntable, toggles play/pause, nudges on prev/next track, and scrubs waveform via pointer", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const island = screen.getByRole("region", { name: "Vinyl Dynamic Island" })
    const chassis = container.querySelector<HTMLElement>(".dv-chassis")!
    expect(island.getAttribute("data-mode")).toBe("compact")
    expect(island.hasAttribute("data-playing")).toBe(true)

    await user.click(
      screen.getByRole("button", { name: "Expand Vinyl Turntable" })
    )
    expect(island.getAttribute("data-mode")).toBe("expanded")
    expect(screen.getByRole("heading", { name: "Gantz Graf" })).toBeTruthy()

    const playToggle = screen.getByRole("button", { name: "Play / Pause" })
    expect(playToggle.getAttribute("aria-pressed")).toBe("true")
    await user.click(playToggle)
    expect(playToggle.getAttribute("aria-pressed")).toBe("false")
    expect(island.hasAttribute("data-playing")).toBe(false)
    expect(
      container.querySelector(".dv-disc-full")?.hasAttribute("data-playing")
    ).toBe(false)

    playToggle.focus()
    await user.keyboard(" ")
    expect(playToggle.getAttribute("aria-pressed")).toBe("true")
    expect(island.hasAttribute("data-playing")).toBe(true)

    await user.click(screen.getByRole("button", { name: "Next Track" }))
    expect(screen.getByRole("heading", { name: "Data.Matrix" })).toBeTruthy()
    expect(chassis.getAttribute("data-nudge")).toBe("next")

    await user.click(screen.getByRole("button", { name: "Previous Track" }))
    expect(screen.getByRole("heading", { name: "Gantz Graf" })).toBeTruthy()
    expect(chassis.getAttribute("data-nudge")).toBe("prev")

    const scrubber = screen.getByRole("slider", {
      name: "Track Playback Position",
    })
    vi.spyOn(scrubber, "getBoundingClientRect").mockReturnValue({
      x: 50,
      y: 100,
      left: 50,
      top: 100,
      right: 250,
      bottom: 130,
      width: 200,
      height: 30,
      toJSON: () => ({}),
    } as DOMRect)

    fireEvent(
      scrubber,
      new PointerEvent("pointerdown", {
        button: 0,
        pointerId: 12,
        clientX: 150,
        clientY: 115,
        bubbles: true,
      })
    )
    fireEvent(
      window,
      new PointerEvent("pointermove", {
        pointerId: 12,
        clientX: 200,
        clientY: 115,
        bubbles: true,
      })
    )
    expect(scrubber.style.getPropertyValue("--scrub-pct")).toBe("75.00%")
    expect(scrubber.getAttribute("aria-valuenow")).toBe(
      String(Math.round(VINYL_TRACKS[0].durationSec * 0.75))
    )
    fireEvent(
      window,
      new PointerEvent("pointerup", {
        pointerId: 12,
        clientX: 200,
        clientY: 115,
        bubbles: true,
      })
    )
    expect(scrubber.hasAttribute("data-scrubbing")).toBe(false)

    await user.click(screen.getByRole("button", { name: "Collapse Turntable" }))
    expect(island.getAttribute("data-mode")).toBe("compact")
  })

  test("bindRepeat volume controls step on single press and continuously repeat while held", async () => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "requestAnimationFrame",
        "cancelAnimationFrame",
      ],
    })
    try {
      render(<Demo agent={sharedAgent} />)
      await act(async () => {
        fireEvent.click(
          screen.getByRole("button", { name: "Expand Vinyl Turntable" })
        )
        await Promise.resolve()
      })

      const volUp = screen.getByRole("button", { name: "Volume Up" })
      const volDown = screen.getByRole("button", { name: "Volume Down" })
      expect(screen.getAllByText("72%").length).toBeGreaterThan(0)

      await act(async () => {
        volUp.dispatchEvent(
          new PointerEvent("pointerdown", {
            button: 0,
            pointerId: 20,
            pointerType: "mouse",
            bubbles: true,
          })
        )
        await vi.advanceTimersByTimeAsync(320 + 70 * 3 + 15)
        volUp.dispatchEvent(
          new PointerEvent("pointerup", {
            pointerId: 20,
            pointerType: "mouse",
            bubbles: true,
          })
        )
      })
      expect(screen.getAllByText("92%").length).toBeGreaterThan(0)

      await act(async () => {
        volDown.dispatchEvent(
          new PointerEvent("pointerdown", {
            button: 0,
            pointerId: 21,
            pointerType: "mouse",
            bubbles: true,
          })
        )
        volDown.dispatchEvent(
          new PointerEvent("pointerup", {
            pointerId: 21,
            pointerType: "mouse",
            bubbles: true,
          })
        )
      })
      expect(screen.getAllByText("88%").length).toBeGreaterThan(0)
    } finally {
      vi.useRealTimers()
    }
  })

  test("Play Demo auto-choreographs full 7-step vinyl sequence and Stop cancels cleanly", async () => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "requestAnimationFrame",
        "cancelAnimationFrame",
      ],
    })
    try {
      const { container } = render(<Demo agent={sharedAgent} />)
      const island = screen.getByRole("region", { name: "Vinyl Dynamic Island" })
      const chassis = container.querySelector<HTMLElement>(".dv-chassis")!

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "▶ Play Demo" }))
        await Promise.resolve()
      })
      expect(screen.getByRole("button", { name: "■ Stop" })).toBeTruthy()
      expect(island.getAttribute("data-mode")).toBe("idle")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(950)
      })
      expect(island.getAttribute("data-mode")).toBe("compact")
      expect(island.hasAttribute("data-playing")).toBe(true)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1200)
      })
      expect(island.getAttribute("data-mode")).toBe("expanded")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2750)
      })
      expect(screen.getByRole("heading", { name: "Data.Matrix" })).toBeTruthy()
      expect(chassis.getAttribute("data-nudge")).toBe("next")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1350)
      })
      expect(island.hasAttribute("data-playing")).toBe(false)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1300)
      })
      expect(island.hasAttribute("data-playing")).toBe(true)
      expect(island.getAttribute("data-mode")).toBe("compact")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1200)
      })
      expect(screen.getByRole("button", { name: "▶ Play Demo" })).toBeTruthy()

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "▶ Play Demo" }))
        await Promise.resolve()
      })
      expect(island.getAttribute("data-mode")).toBe("idle")

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "■ Stop" }))
        await Promise.resolve()
      })
      expect(screen.getByRole("button", { name: "▶ Play Demo" })).toBeTruthy()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000)
      })
      expect(island.getAttribute("data-mode")).toBe("idle")
    } finally {
      vi.useRealTimers()
    }
  })

  test("agent snapshot names every control and agent.act() penetrates collapsed pill via reveals: true", async () => {
    render(<Demo agent={sharedAgent} />)

    const island = screen.getByRole("region", { name: "Vinyl Dynamic Island" })
    expect(island.getAttribute("data-mode")).toBe("compact")
    expect(screen.queryByRole("button", { name: "Next Track" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Volume Up" })).toBeNull()

    const visibleEntries = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of visibleEntries) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no label`
      ).toBeTruthy()
    }

    const labels = visibleEntries.map((entry) => entry.label)
    expect(labels).toContain("Vinyl Dynamic Island")
    expect(labels).toContain("▶ Play Demo")

    const penetrateResult = await sharedAgent.act({
      steps: [
        { ref: "Next Track", action: "press" },
        { ref: "Volume Up", action: "press" },
      ],
    })
    expect(penetrateResult.ok, penetrateResult.error?.message).toBe(true)

    await waitFor(() => {
      expect(island.getAttribute("data-mode")).toBe("expanded")
      expect(screen.getByRole("heading", { name: "Data.Matrix" })).toBeTruthy()
      expect(screen.getAllByText("76%").length).toBeGreaterThan(0)
    })

    const expandedEntries = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const entry of expandedEntries) {
      expect(
        entry.label,
        `expanded ${entry.component} ${entry.ref} has no label`
      ).toBeTruthy()
    }

    const directResult = await sharedAgent.act({
      steps: [
        { ref: "Vinyl Dynamic Island", action: "seek", args: [95] },
        { ref: "Vinyl Dynamic Island", action: "stepVolume", args: [-8] },
        { ref: "Vinyl Dynamic Island", action: "togglePlay" },
        { ref: "Vinyl Dynamic Island", action: "setExpanded", args: [false] },
      ],
    })
    expect(directResult.ok, directResult.error?.message).toBe(true)

    await waitFor(() => {
      expect(island.getAttribute("data-mode")).toBe("compact")
      expect(island.hasAttribute("data-playing")).toBe(false)
      expect(screen.getAllByText("68%").length).toBeGreaterThan(0)
    })
  })

  test("hardware console sleeves, mode switches, Escape collapse, and Agent: Switch & Boost button work end-to-end", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const island = screen.getByRole("region", { name: "Vinyl Dynamic Island" })
    expect(island.getAttribute("data-mode")).toBe("compact")

    await user.click(screen.getByRole("button", { name: "Mode: Deck" }))
    expect(island.getAttribute("data-mode")).toBe("expanded")

    await user.click(
      screen.getByRole("button", { name: "Load Xerrox by Alva Noto" })
    )
    expect(screen.getByRole("heading", { name: "Xerrox" })).toBeTruthy()
    expect(island.getAttribute("data-sleeve")).toBe("sage")

    const collapseBtn = screen.getByRole("button", { name: "Collapse Turntable" })
    collapseBtn.focus()
    await user.keyboard("{Escape}")
    expect(island.getAttribute("data-mode")).toBe("compact")

    await user.click(screen.getByRole("button", { name: "Mode: Idle" }))
    expect(island.getAttribute("data-mode")).toBe("idle")

    await user.click(screen.getByRole("button", { name: "Mode: Compact" }))
    expect(island.getAttribute("data-mode")).toBe("compact")

    await user.click(
      screen.getByRole("button", { name: "Agent: Switch & Boost" })
    )
    await waitFor(() => {
      expect(island.getAttribute("data-mode")).toBe("expanded")
      expect(
        screen.getByRole("status", { name: "Agent Bridge Status" }).textContent
      ).toContain("reveals: true")
    })
  })
})
