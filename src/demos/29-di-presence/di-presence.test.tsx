import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { DEMO_BEATS, DEMO_FINISH_MS } from "./data"
import { Demo, meta } from "./index"
import { presenceIsland } from "./presence-island"

let approveConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const PRIMITIVE_MARKUP = `
  <root aria-label="Live Huddle Island">
    <capsule>
      <trigger aria-label="Expand live huddle">3 live</trigger>
      <panel aria-label="Huddle controls">
        <collapse aria-label="Collapse Huddle">Close</collapse>
        <roster aria-label="Huddle teammates">
          <member value="maya">Maya</member>
          <member value="ken">Ken</member>
          <member value="sora">Sora</member>
        </roster>
      </panel>
    </capsule>
  </root>
`

afterEach(() => {
  vi.useRealTimers()
  approveConfirm = false
})

describe("presenceIsland primitive", () => {
  test("expands on trigger press, collapses on Escape and outside pointerdown, and supports all API actions", async () => {
    const view = mount(presenceIsland, {}, PRIMITIVE_MARKUP)
    try {
      expect(view.state.expanded).toBe(false)
      expect(view.state.open).toBe(false)
      expect(view.part("trigger")?.isConnected).toBe(true)
      expect(view.part("panel")?.isConnected).toBe(false)

      await view.click(view.part("trigger")!)
      expect(view.state.expanded).toBe(true)
      expect(view.state.open).toBe(true)
      expect(view.root.hasAttribute("data-expanded")).toBe(true)
      expect(view.part("panel")?.isConnected).toBe(true)

      expect(view.api.setSpeaker("sora")).toBe(true)
      expect(view.state.speakerId).toBe("sora")
      expect(view.root.getAttribute("data-speaker")).toBe("sora")

      expect(view.api.followMember("ken")).toBe(true)
      expect(view.state.followingId).toBe("ken")
      expect(view.root.getAttribute("data-following")).toBe("ken")
      expect(view.part("member", "ken")?.getAttribute("aria-pressed")).toBe(
        "true"
      )

      expect(view.api.toggleMute()).toBe(true)
      expect(view.state.muted).toBe(true)
      expect(view.root.hasAttribute("data-muted")).toBe(true)

      expect(view.api.toggleShare()).toBe(true)
      expect(view.state.sharing).toBe(true)
      expect(view.root.hasAttribute("data-sharing")).toBe(true)

      expect(view.api.playDemo()).toBe(true)
      expect(view.state.demoPlaying).toBe(true)
      expect(view.api.stopDemo()).toBe(true)
      expect(view.state.demoPlaying).toBe(false)

      expect(() => view.api.setSpeaker("nobody")).toThrow(
        'Unknown huddle teammate "nobody"'
      )
      expect(() => view.api.followMember("nobody")).toThrow(
        'Unknown huddle teammate "nobody"'
      )

      await view.keys("Escape")
      expect(view.state.expanded).toBe(false)
      expect(view.changes.at(-1)).toMatchObject({
        key: "expanded",
        value: false,
        reason: "escape-key",
      })

      view.api.setOpen(true)
      expect(view.state.expanded).toBe(true)
      document.body.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 1,
          bubbles: true,
        })
      )
      expect(view.state.expanded).toBe(false)
      expect(view.changes.at(-1)).toMatchObject({
        key: "expanded",
        value: false,
        reason: "outside-press",
      })
    } finally {
      view.unmount()
    }
  })

  test("roving focus moves horizontally across teammate cards and toggles follow on Space/Enter", async () => {
    const view = mount(
      presenceIsland,
      { defaultExpanded: true, defaultSpeakerId: "maya" },
      PRIMITIVE_MARKUP
    )
    try {
      const maya = view.part("member", "maya")!
      const ken = view.part("member", "ken")!
      const sora = view.part("member", "sora")!

      const tabStops = [maya, ken, sora].filter(
        (el) => el.getAttribute("tabindex") === "0"
      )
      expect(tabStops).toHaveLength(1)
      expect(tabStops[0]).toBe(maya)

      maya.focus()
      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(ken)
      expect(ken.getAttribute("tabindex")).toBe("0")
      expect(maya.getAttribute("tabindex")).toBe("-1")

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(sora)

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(maya)

      await view.keys("End")
      expect(document.activeElement).toBe(sora)

      await view.keys("Space")
      expect(view.state.followingId).toBe("sora")
      expect(sora.getAttribute("aria-pressed")).toBe("true")

      await view.keys("Home", "Enter")
      expect(view.state.followingId).toBe("maya")
      expect(maya.getAttribute("aria-pressed")).toBe("true")
      expect(sora.getAttribute("aria-pressed")).toBe("false")
    } finally {
      view.unmount()
    }
  })

  test("renders cleanly on server and supports RTL direction", async () => {
    const html = checkServer(
      presenceIsland,
      { defaultExpanded: true, defaultSpeakerId: "sora" },
      PRIMITIVE_MARKUP
    )
    expect(html).toContain('role="region"')
    expect(html).toContain("data-expanded")
    expect(html).toContain('data-speaker="sora"')

    const rtlRosterMarkup = `
      <root aria-label="Live Huddle Island">
        <capsule>
          <panel aria-label="Huddle controls">
            <roster aria-label="Huddle teammates">
              <member value="maya">Maya</member>
              <member value="ken">Ken</member>
              <member value="sora">Sora</member>
            </roster>
          </panel>
        </capsule>
      </root>
    `
    await checkDirection(
      presenceIsland,
      { defaultExpanded: true, defaultSpeakerId: "maya" },
      rtlRosterMarkup
    )
  })
})

describe("29-di-presence Demo", () => {
  test("exports contract metadata and renders compact pill with avatars and drifting cursors", () => {
    expect(meta.id).toBe("29-di-presence")
    expect(meta.number).toBe("I07")
    expect(meta.title).toBe("Dynamic Island · Live Huddle")
    expect(meta.inspiredBy).toBe(
      "Figma Multiplayer · Slack Huddle · Dynamic Island"
    )
    expect(meta.uiSdkBehaviors.length).toBeGreaterThan(3)

    const { container } = render(<Demo agent={sharedAgent} />)

    expect(
      screen.getByRole("heading", { name: "Dynamic Island · Live Huddle" })
    ).toBeTruthy()
    expect(screen.getByText("MK")).toBeTruthy()
    expect(screen.getByText("KT")).toBeTruthy()
    expect(screen.getByText("SL")).toBeTruthy()
    expect(screen.getByText("3 live")).toBeTruthy()

    expect(
      container.querySelectorAll('.dip-cursor[data-present="true"]')
    ).toHaveLength(3)
    expect(
      container.querySelector('[data-slot="presence-island"]')
    ).toBeTruthy()
    expect(
      container.querySelector('[data-slot="presence-island-panel"]')
    ).toBeNull()
  })

  test("expands huddle, clicks teammate to spotlight cursor, toggles Mic Mute & Share Screen SwitchThumb, and collapses", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const expandTrigger = screen.getByRole("button", {
      name: /Expand live huddle/i,
    })
    await user.click(expandTrigger)

    const root = container.querySelector(".demo-di-presence")!
    expect(root.hasAttribute("data-expanded")).toBe(true)

    const soraCard = screen.getByRole("button", {
      name: "Follow Sora's cursor",
    })
    await user.click(soraCard)

    expect(root.getAttribute("data-following")).toBe("sora")
    expect(soraCard.getAttribute("aria-pressed")).toBe("true")
    expect(
      container
        .querySelector('.dip-cursor[data-member="sora"]')
        ?.hasAttribute("data-followed")
    ).toBe(true)
    expect(
      container
        .querySelector('.dip-board[data-board="motion"]')
        ?.getAttribute("data-spotlight")
    ).toBe("sora")
    expect(screen.getByText(/Following Sora · Spring Spec/i)).toBeTruthy()

    const muteToggle = screen.getByRole("button", { name: "Mic Mute" })
    expect(muteToggle.getAttribute("aria-pressed")).toBe("false")
    await user.click(muteToggle)
    expect(muteToggle.getAttribute("aria-pressed")).toBe("true")
    expect(root.hasAttribute("data-muted")).toBe(true)

    const shareSwitch = screen.getByRole("switch", { name: "Share Screen" })
    const switchThumb = shareSwitch.querySelector('[data-slot="switch-thumb"]')
    expect(switchThumb).toBeTruthy()
    expect(shareSwitch.getAttribute("aria-checked")).toBe("false")
    expect(switchThumb?.hasAttribute("data-unchecked")).toBe(true)

    await user.click(shareSwitch)
    expect(shareSwitch.getAttribute("aria-checked")).toBe("true")
    expect(switchThumb?.hasAttribute("data-checked")).toBe(true)
    expect(root.hasAttribute("data-sharing")).toBe(true)
    expect(screen.getByText("SCREEN SHARE · 60 FPS")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Collapse Huddle" }))
    expect(root.hasAttribute("data-expanded")).toBe(false)
    expect(
      container.querySelector('[data-slot="presence-island-panel"]')
    ).toBeNull()

    await user.click(
      screen.getByRole("button", { name: "Spotlight Maya's cursor" })
    )
    expect(root.getAttribute("data-following")).toBe("maya")

    await user.click(screen.getByRole("button", { name: "Unfollow Cursor" }))
    expect(root.hasAttribute("data-following")).toBe(false)

    await user.click(screen.getByRole("button", { name: /Expand live huddle/i }))
    await user.click(screen.getByRole("button", { name: "Leave Huddle" }))
    expect(root.getAttribute("data-phase")).toBe("solo")
    expect(root.hasAttribute("data-sharing")).toBe(false)

    await user.click(screen.getByRole("button", { name: "Rejoin Huddle" }))
    expect(root.getAttribute("data-phase")).toBe("huddle")
  })

  test("Play Demo choreographs all 7 beats and Stop cancels timers cleanly", () => {
    vi.useFakeTimers()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector(".demo-di-presence")!

    const playBtn = screen.getByRole("button", { name: "Play Demo" })
    fireEvent.click(playBtn)

    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()
    expect(root.getAttribute("data-phase")).toBe("solo")
    expect(root.hasAttribute("data-expanded")).toBe(false)
    expect(root.hasAttribute("data-demo-playing")).toBe(true)

    act(() => {
      vi.advanceTimersByTime(DEMO_BEATS[1].delayMs + 500)
    })
    expect(root.getAttribute("data-phase")).toBe("huddle")
    expect(container.querySelectorAll(".dip-stack-avatar")).toHaveLength(3)

    act(() => {
      vi.advanceTimersByTime(DEMO_BEATS[2].delayMs - DEMO_BEATS[1].delayMs - 500)
    })
    expect(root.hasAttribute("data-expanded")).toBe(true)

    act(() => {
      vi.advanceTimersByTime(DEMO_BEATS[3].delayMs - DEMO_BEATS[2].delayMs)
    })
    expect(
      container
        .querySelector('[data-slot="presence-island"]')
        ?.getAttribute("data-speaker")
    ).toBe("sora")

    act(() => {
      vi.advanceTimersByTime(DEMO_BEATS[4].delayMs - DEMO_BEATS[3].delayMs)
    })
    expect(root.getAttribute("data-following")).toBe("sora")

    act(() => {
      vi.advanceTimersByTime(DEMO_BEATS[5].delayMs - DEMO_BEATS[4].delayMs)
    })
    expect(root.hasAttribute("data-sharing")).toBe(true)

    act(() => {
      vi.advanceTimersByTime(DEMO_BEATS[6].delayMs - DEMO_BEATS[5].delayMs)
    })
    expect(root.hasAttribute("data-expanded")).toBe(false)

    act(() => {
      vi.advanceTimersByTime(DEMO_FINISH_MS - DEMO_BEATS[6].delayMs)
    })
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(root.getAttribute("data-phase")).toBe("solo")

    fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    expect(root.hasAttribute("data-demo-playing")).toBe(false)

    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(root.getAttribute("data-phase")).toBe("solo")
    expect(root.hasAttribute("data-expanded")).toBe(false)
  })

  test("keyboard navigation moves across teammate cards, toggles controls with Space, and collapses on Escape", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const expandTrigger = screen.getByRole("button", {
      name: /Expand live huddle/i,
    })
    expandTrigger.focus()
    await user.keyboard("{Enter}")

    const mayaCard = screen.getByRole("button", {
      name: "Follow Maya's cursor",
    })
    const kenCard = screen.getByRole("button", { name: "Follow Ken's cursor" })
    const soraCard = screen.getByRole("button", {
      name: "Follow Sora's cursor",
    })

    await waitFor(() => expect(document.activeElement).toBe(mayaCard))

    await user.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(kenCard)

    await user.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(soraCard)

    await user.keyboard(" ")
    expect(soraCard.getAttribute("aria-pressed")).toBe("true")

    const muteToggle = screen.getByRole("button", { name: "Mic Mute" })
    muteToggle.focus()
    await user.keyboard(" ")
    expect(muteToggle.getAttribute("aria-pressed")).toBe("true")

    const shareSwitch = screen.getByRole("switch", { name: "Share Screen" })
    shareSwitch.focus()
    await user.keyboard(" ")
    expect(shareSwitch.getAttribute("aria-checked")).toBe("true")

    await user.keyboard("{Escape}")
    expect(
      container.querySelector(".demo-di-presence")?.hasAttribute("data-expanded")
    ).toBe(false)
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: /Expand live huddle/i })
      )
    })
  })

  test("agent snapshot names every component, penetrates collapsed island via reveals: true, and gates Leave Huddle", async () => {
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector(".demo-di-presence")!

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }

    const islandEntry = components.find(
      (entry) => entry.label === "Live Huddle Island"
    )
    expect(islandEntry).toBeTruthy()
    expect(islandEntry?.actions).toEqual(
      expect.arrayContaining([
        "setExpanded",
        "setSpeaker",
        "followMember",
        "toggleMute",
        "toggleShare",
        "playDemo",
        "stopDemo",
      ])
    )

    const directRes = await sharedAgent.act({
      steps: [
        {
          ref: "Live Huddle Island",
          action: "setSpeaker",
          args: ["sora"],
        },
        {
          ref: "Live Huddle Island",
          action: "followMember",
          args: ["ken"],
        },
        {
          ref: "Live Huddle Island",
          action: "toggleMute",
        },
      ],
    })
    expect(directRes.ok, directRes.error?.message).toBe(true)
    expect(root.getAttribute("data-following")).toBe("ken")
    expect(root.hasAttribute("data-muted")).toBe(true)
    expect(root.hasAttribute("data-expanded")).toBe(false)

    const penetrateRes = await sharedAgent.act({
      steps: [
        {
          ref: "Share Screen",
          action: "setChecked",
          args: [true],
        },
      ],
    })
    expect(penetrateRes.ok, penetrateRes.error?.message).toBe(true)
    expect(root.hasAttribute("data-expanded")).toBe(true)
    expect(root.hasAttribute("data-sharing")).toBe(true)
    expect(
      screen.getByRole("switch", { name: "Share Screen" }).getAttribute(
        "aria-checked"
      )
    ).toBe("true")

    const expandedSnapshot = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const entry of expandedSnapshot) {
      expect(
        entry.label,
        `Expanded ${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }
    const expandedLabels = expandedSnapshot.map((entry) => entry.label)
    for (const required of [
      "Live Huddle Island",
      "Mic Mute",
      "Share Screen",
      "Leave Huddle",
      "Play Demo",
    ]) {
      expect(expandedLabels).toContain(required)
    }

    approveConfirm = false
    const refusedLeave = await sharedAgent.act({
      steps: [{ ref: "Leave Huddle", action: "press" }],
    })
    expect(refusedLeave.ok).toBe(false)
    expect(root.getAttribute("data-phase")).toBe("huddle")

    approveConfirm = true
    const approvedLeave = await sharedAgent.act({
      steps: [{ ref: "Leave Huddle", action: "press" }],
    })
    expect(approvedLeave.ok, approvedLeave.error?.message).toBe(true)
    expect(root.getAttribute("data-phase")).toBe("solo")
    expect(root.hasAttribute("data-sharing")).toBe(false)

    const demoAgentRes = await sharedAgent.act({
      steps: [
        { ref: "Live Huddle Island", action: "playDemo" },
        { ref: "Live Huddle Island", action: "stopDemo" },
      ],
    })
    expect(demoAgentRes.ok, demoAgentRes.error?.message).toBe(true)
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
  })
})
