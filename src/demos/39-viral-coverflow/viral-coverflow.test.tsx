import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { coverflow } from "./coverflow"
import {
  DEFAULT_ALBUM_INDEX,
  formatTrackTime,
  resolveAlbumIndex,
  VINYL_ALBUMS,
} from "./data"
import { Demo, meta } from "./index"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

const sharedAgent = createAgent()

const PRIMITIVE_MARKUP = `
  <root aria-label="Vinyl Coverflow Carousel">
    <stage>
      <track aria-label="Archival vinyl sleeves">
        <sleeve value="takt-modul" index="0">Takt &amp; Modul</sleeve>
        <sleeve value="helvetia-phase" index="1">Helvetia Phase</sleeve>
        <sleeve value="nullpunkt" index="2">Nullpunkt</sleeve>
        <sleeve value="klangwerk-iv" index="3">Klangwerk IV</sleeve>
        <sleeve value="sine-architecture" index="4">Sine Architecture</sleeve>
        <sleeve value="raster-study" index="5">Raster Study 09</sleeve>
        <sleeve value="carbon-nocturne" index="6">Carbon Nocturne</sleeve>
      </track>
    </stage>
    <tray aria-label="Album liner notes tray">Liner notes</tray>
  </root>
`

function sendPointer(
  target: Element | Document,
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  x: number,
  y: number,
  pointerId = 1
) {
  fireEvent(
    target,
    new PointerEvent(type, {
      clientX: x,
      clientY: y,
      button: 0,
      buttons: type === "pointerup" || type === "pointercancel" ? 0 : 1,
      pointerId,
      pointerType: "mouse",
      bubbles: true,
    })
  )
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("39-viral-coverflow data helpers", () => {
  test("resolves albums by id, title, catalog code, artist, or numeric index", () => {
    expect(resolveAlbumIndex("takt-modul")).toBe(0)
    expect(resolveAlbumIndex("Klangwerk IV")).toBe(3)
    expect(resolveAlbumIndex("ZH-064")).toBe(3)
    expect(resolveAlbumIndex("M. Takahashi")).toBe(4)
    expect(resolveAlbumIndex(6)).toBe(6)
    expect(() => resolveAlbumIndex("Unknown Record")).toThrow(/Unknown album/)
    expect(formatTrackTime(125)).toBe("02:05")
  })
})

describe("coverflow primitive", () => {
  test("navigates with ArrowLeft, ArrowRight, Home, End and toggles disc via Enter/Space/Escape", async () => {
    const view = mount(coverflow, {}, PRIMITIVE_MARKUP)
    try {
      expect(view.state.activeIndex).toBe(DEFAULT_ALBUM_INDEX)
      expect(view.state.discOpen).toBe(false)
      expect(view.part("tray")?.isConnected).toBe(false)

      const sleeves = VINYL_ALBUMS.map((a) => view.part("sleeve", a.id)!)
      expect(
        sleeves.filter((el) => el.getAttribute("tabindex") === "0")
      ).toHaveLength(1)
      expect(sleeves[1].getAttribute("tabindex")).toBe("0")
      expect(sleeves[1].getAttribute("aria-selected")).toBe("true")
      expect(sleeves[1].style.getPropertyValue("--cf-offset")).toBe("0.0000")
      expect(sleeves[0].style.getPropertyValue("--cf-sign")).toBe("-1")
      expect(sleeves[2].style.getPropertyValue("--cf-sign")).toBe("1")

      sleeves[1].focus()
      await view.keys("ArrowRight")
      expect(view.state.activeIndex).toBe(2)
      expect(document.activeElement).toBe(sleeves[2])
      expect(sleeves[2].getAttribute("aria-selected")).toBe("true")
      expect(sleeves[2].style.getPropertyValue("--cf-offset")).toBe("0.0000")
      expect(view.changes.at(-1)).toMatchObject({
        key: "activeIndex",
        reason: "arrow-key",
      })

      await view.keys("ArrowLeft")
      expect(view.state.activeIndex).toBe(1)
      expect(document.activeElement).toBe(sleeves[1])

      await view.keys("End")
      expect(view.state.activeIndex).toBe(6)
      expect(document.activeElement).toBe(sleeves[6])
      expect(view.changes.at(-1)).toMatchObject({
        key: "activeIndex",
        reason: "end-key",
      })

      await view.keys("Home")
      expect(view.state.activeIndex).toBe(0)
      expect(document.activeElement).toBe(sleeves[0])
      expect(view.changes.at(-1)).toMatchObject({
        key: "activeIndex",
        reason: "home-key",
      })

      await view.keys("Enter")
      expect(view.state.discOpen).toBe(true)
      expect(view.part("tray")?.isConnected).toBe(true)
      expect(sleeves[0].hasAttribute("data-disc-open")).toBe(true)

      await view.keys("Escape")
      expect(view.state.discOpen).toBe(false)
      expect(view.part("tray")?.isConnected).toBe(false)
      expect(document.activeElement).toBe(sleeves[0])

      await view.keys("Space")
      expect(view.state.discOpen).toBe(true)
      expect(view.part("tray")?.isConnected).toBe(true)

      sleeves[3].click()
      expect(view.state.activeIndex).toBe(3)
      expect(view.state.discOpen).toBe(false)
      expect(view.part("tray")?.isConnected).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("honors details.cancel() in onActiveIndexChange and onDiscOpenChange", () => {
    const view = mount(
      coverflow,
      {
        defaultActiveIndex: 1,
        onActiveIndexChange: (next, details) => {
          if (next === 4) details.cancel()
        },
        onDiscOpenChange: (open, details) => {
          if (open) details.cancel()
        },
      },
      PRIMITIVE_MARKUP
    )
    try {
      expect(view.api.selectAlbum("Sine Architecture")).toBe(false)
      expect(view.state.activeIndex).toBe(1)
      expect(view.api.selectAlbum("Klangwerk IV")).toBe(true)
      expect(view.state.activeIndex).toBe(3)
      expect(view.api.toggleDisc(true)).toBe(false)
      expect(view.state.discOpen).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("renders cleanly on server and works in both LTR and RTL directions", async () => {
    checkServer(coverflow, {}, PRIMITIVE_MARKUP)
    await checkDirection(coverflow, { defaultActiveIndex: 1 }, PRIMITIVE_MARKUP)
  })
})

describe("39-viral-coverflow Demo interface", () => {
  test("renders meta, all 7 bespoke sleeves, and responds to arrow keys and sleeve clicks", async () => {
    const user = userEvent.setup()
    expect(meta.id).toBe("39-viral-coverflow")
    expect(meta.number).toBe("V02")
    expect(meta.title).toBe("3D Vinyl Coverflow")

    const { container } = render(<Demo agent={sharedAgent} />)

    expect(screen.getByRole("heading", { name: meta.title })).toBeTruthy()
    const options = screen.getAllByRole("option")
    expect(options).toHaveLength(7)
    expect(options[1].getAttribute("aria-selected")).toBe("true")
    expect(options[1].style.getPropertyValue("--cf-offset")).toBe("0.0000")

    options[1].focus()
    await user.keyboard("{ArrowRight}")
    expect(options[2].getAttribute("aria-selected")).toBe("true")
    expect(options[2].style.getPropertyValue("--cf-offset")).toBe("0.0000")
    expect(options[1].style.getPropertyValue("--cf-offset")).toBe("-1.0000")

    await user.click(options[3])
    expect(options[3].getAttribute("aria-selected")).toBe("true")
    expect(
      container
        .querySelector('[data-slot="coverflow"]')
        ?.getAttribute("data-active-album")
    ).toBe("klangwerk-iv")

    await user.click(options[3])
    const tray = screen.getByRole("region", { name: "Album liner notes tray" })
    expect(tray).toBeTruthy()
    expect(
      options[3].querySelector(".cf-vinyl-carrier")?.hasAttribute("data-ejected")
    ).toBe(true)
    expect(
      options[3].querySelector(".cf-vinyl-rotor")?.hasAttribute("data-spinning")
    ).toBe(true)

    const hiResSwitch = within(tray).getByRole("switch", {
      name: "Hi-Res 24-bit",
    })
    expect(hiResSwitch.getAttribute("aria-checked")).toBe("false")
    expect(
      hiResSwitch.querySelector('[data-slot="switch-thumb"]')
    ).not.toBeNull()

    hiResSwitch.focus()
    await user.keyboard(" ")
    expect(hiResSwitch.getAttribute("aria-checked")).toBe("true")
    expect(within(tray).getByText("24-BIT / 192 kHz")).toBeTruthy()
  })

  test("supports bindDrag horizontal drag and wheel glide across the 3D stage", async () => {
    const { container } = render(<Demo agent={sharedAgent} />)
    const stage = container.querySelector<HTMLElement>(
      '[data-slot="coverflow-stage"]'
    )!
    const options = screen.getAllByRole("option")
    expect(options[1].getAttribute("aria-selected")).toBe("true")

    sendPointer(stage, "pointerdown", 600, 200)
    sendPointer(document, "pointermove", 410, 200)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25))
    })
    expect(stage.hasAttribute("data-dragging")).toBe(true)
    const liveOffset = Number.parseFloat(
      options[1].style.getPropertyValue("--cf-offset")
    )
    expect(liveOffset).toBeLessThan(-0.5)

    sendPointer(document, "pointerup", 410, 200)
    fireEvent.click(options[1])
    expect(stage.hasAttribute("data-dragging")).toBe(false)
    const selectedAfterDrag = options.findIndex(
      (opt) => opt.getAttribute("aria-selected") === "true"
    )
    expect(selectedAfterDrag).toBeGreaterThanOrEqual(2)

    fireEvent.wheel(stage, { deltaX: -90, deltaY: 0 })
    const selectedAfterWheel = options.findIndex(
      (opt) => opt.getAttribute("aria-selected") === "true"
    )
    expect(selectedAfterWheel).toBe(selectedAfterDrag - 1)
  })

  test("Play Demo choreographs 4-sleeve glide, vinyl spin, liner notes, and cancels cleanly on Stop and unmount", async () => {
    vi.useFakeTimers()
    const { container, unmount } = render(<Demo agent={sharedAgent} />)

    fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
    expect(screen.getByRole("button", { name: /Stop/i })).toBeTruthy()
    expect(screen.getByRole("status", { name: "Coverflow status" }).textContent).toContain(
      "1/5"
    )

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2600)
    })
    const root = container.querySelector('[data-slot="coverflow"]')!
    expect(root.getAttribute("data-active-index")).toBe("3")
    expect(screen.getByRole("status", { name: "Coverflow status" }).textContent).toContain(
      "2/5"
    )

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(root.hasAttribute("data-disc-open")).toBe(true)
    expect(screen.getByRole("region", { name: "Album liner notes tray" })).toBeTruthy()
    expect(screen.getByRole("status", { name: "Coverflow status" }).textContent).toContain(
      "3/5"
    )

    fireEvent.click(screen.getByRole("button", { name: /Stop/i }))
    expect(screen.getByRole("button", { name: /Play Demo/i })).toBeTruthy()
    const indexAfterStop = root.getAttribute("data-active-index")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000)
    })
    expect(root.getAttribute("data-active-index")).toBe(indexAfterStop)

    fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    unmount()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000)
    })
    expect(vi.getTimerCount()).toBe(0)
  })

  test("agent.snapshot() names every control & lists all 7 albums, and agent.act() jumps + reveals Hi-Res 24-bit", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible name`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const expected of [
      "Vinyl Coverflow Carousel",
      "Play Demo",
      "Agent: Jump & Spin Track",
      "Previous Album",
      "Next Album",
      "Eject Disc",
    ]) {
      expect(labels, `${expected} missing from snapshot`).toContain(expected)
    }

    const coverflowEntry = components.find(
      (entry) => entry.label === "Vinyl Coverflow Carousel"
    )
    expect(coverflowEntry).toBeDefined()
    expect(coverflowEntry?.actions).toEqual(
      expect.arrayContaining([
        "selectAlbum",
        "toggleDisc",
        "step",
        "playDemo",
        "stopDemo",
      ])
    )
    const itemLabels = (coverflowEntry?.items ?? []).map((item) =>
      typeof item === "string" ? item : item.label
    )
    expect(itemLabels).toHaveLength(7)
    expect(itemLabels).toContain("Klangwerk IV")
    expect(labels).not.toContain("Hi-Res 24-bit")

    const targetAlbumLabel = itemLabels.find((name) => name === "Klangwerk IV")!
    const directToggle = await sharedAgent.act({
      steps: [
        {
          ref: "Vinyl Coverflow Carousel",
          action: "selectAlbum",
          args: [targetAlbumLabel],
        },
        {
          ref: "Vinyl Coverflow Carousel",
          action: "toggleDisc",
          args: [true],
        },
      ],
    })
    expect(directToggle.ok, directToggle.error?.message).toBe(true)
    const directTray = screen.getByRole("region", {
      name: "Album liner notes tray",
    })
    expect(directTray.hasAttribute("data-instant")).toBe(true)
    expect(directTray.hasAttribute("data-starting-style")).toBe(false)

    await user.click(screen.getByRole("button", { name: "Close Liner Notes" }))
    expect(
      screen.queryByRole("region", { name: "Album liner notes tray" })
    ).toBeNull()

    const actResult = await sharedAgent.act({
      steps: [
        {
          ref: "Vinyl Coverflow Carousel",
          action: "selectAlbum",
          args: ["Nullpunkt"],
        },
        {
          ref: "Hi-Res 24-bit",
          action: "setChecked",
          args: [true],
        },
      ],
    })
    expect(actResult.ok, actResult.error?.message).toBe(true)

    const tray = screen.getByRole("region", { name: "Album liner notes tray" })
    expect(tray.hasAttribute("data-starting-style")).toBe(false)
    expect(
      screen.getAllByRole("option")[2].getAttribute("aria-selected")
    ).toBe("true")
    expect(
      within(tray)
        .getByRole("switch", { name: "Hi-Res 24-bit" })
        .getAttribute("aria-checked")
    ).toBe("true")

    await user.click(screen.getByRole("button", { name: "Close Liner Notes" }))
    expect(
      screen.queryByRole("region", { name: "Album liner notes tray" })
    ).toBeNull()

    await user.click(
      screen.getByRole("button", { name: /Agent: Jump & Spin Track/i })
    )
    const revealedTray = await screen.findByRole("region", {
      name: "Album liner notes tray",
    })
    expect(
      screen.getAllByRole("option")[3].getAttribute("aria-selected")
    ).toBe("true")
    expect(
      within(revealedTray)
        .getByRole("switch", { name: "Hi-Res 24-bit" })
        .getAttribute("aria-checked")
    ).toBe("true")
  })
})
