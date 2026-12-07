import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  checkDirection,
  checkPattern,
  checkServer,
  mount,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { Demo, meta } from "./index"
import { orbitIsland } from "./orbit-island"

let allowConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || allowConfirm,
})

const PRIMITIVE_MARKUP = `
  <root aria-label="Orbital Rollout Island">
    <shell aria-label="Dynamic Island Surface">
      <pill aria-label="Expand Orbital Island">SFO to SYD</pill>
      <panel aria-label="Orbital Rollout Telemetry">
        <nodelist aria-label="Global edge regions">
          <node value="sfo">SFO San Francisco</node>
          <node value="iad">IAD Ashburn</node>
          <node value="fra">FRA Frankfurt</node>
          <node value="hnd">HND Tokyo</node>
          <node value="syd">SYD Sydney</node>
        </nodelist>
      </panel>
    </shell>
  </root>
`

afterEach(() => {
  vi.useRealTimers()
  allowConfirm = false
  document.documentElement.dir = "ltr"
})

describe("orbitIsland primitive", () => {
  test("expands on pill press, supports roving radio navigation, and collapses on Escape", async () => {
    const view = mount(
      orbitIsland,
      { defaultExpanded: false, defaultProgress: 50, defaultSelectedRegion: "fra" },
      PRIMITIVE_MARKUP
    )
    try {
      expect(view.state.expanded).toBe(false)
      expect(view.part("pill")?.isConnected).toBe(true)
      expect(view.part("panel")?.isConnected).toBe(false)
      expect(view.root.style.getPropertyValue("--orbit-progress")).toBe("0.5000")

      await view.click(view.part("pill")!)
      expect(view.state.expanded).toBe(true)
      expect(view.part("panel")?.isConnected).toBe(true)
      expect(view.part("pill")?.isConnected).toBe(false)

      const nodelist = view.part("nodelist")!
      await checkPattern(nodelist, "radio-group")

      const nodes = Array.from(
        view.root.querySelectorAll('[data-slot="orbit-island-node"]')
      )
      expect(nodes).toHaveLength(5)
      expect(
        nodes.filter((el) => el.getAttribute("tabindex") === "0")
      ).toHaveLength(1)

      view.part("node", "sfo")!.focus()
      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("node", "iad"))
      expect(view.state.selectedRegion).toBe("iad")
      expect(view.part("node", "iad")?.getAttribute("aria-checked")).toBe("true")

      await view.keys("End")
      expect(document.activeElement).toBe(view.part("node", "syd"))
      expect(view.state.selectedRegion).toBe("syd")

      await view.keys("Home")
      expect(document.activeElement).toBe(view.part("node", "sfo"))
      expect(view.state.selectedRegion).toBe("sfo")

      await view.keys("Escape")
      expect(view.state.expanded).toBe(false)
      expect(view.changes.at(-1)).toMatchObject({
        key: "expanded",
        value: false,
        reason: "escape-key",
      })
    } finally {
      view.unmount()
    }
  })

  test("advances across all 5 regions, halts, resets, plays/stops demo, and supports cancel()", () => {
    const onHaltedChange = vi.fn((next: boolean, details: { cancel: () => void }) => {
      if (next) details.cancel()
    })
    const cancelView = mount(
      orbitIsland,
      { defaultExpanded: true, onHaltedChange },
      PRIMITIVE_MARKUP
    )
    try {
      expect(cancelView.api.haltRollout()).toBe(false)
      expect(cancelView.state.halted).toBe(false)
    } finally {
      cancelView.unmount()
    }

    const view = mount(
      orbitIsland,
      { defaultExpanded: true, defaultProgress: 50, defaultSelectedRegion: "fra" },
      PRIMITIVE_MARKUP
    )
    try {
      expect(view.api.resetRollout()).toBe(true)
      expect(view.state.progress).toBe(0)
      expect(view.state.selectedRegion).toBe("sfo")

      expect(view.api.advanceRollout()).toBe(true)
      expect(view.state.progress).toBe(25)
      expect(view.state.selectedRegion).toBe("iad")

      expect(view.api.advanceRollout()).toBe(true)
      expect(view.state.progress).toBe(50)
      expect(view.state.selectedRegion).toBe("fra")

      expect(view.api.advanceRollout()).toBe(true)
      expect(view.state.progress).toBe(75)
      expect(view.state.selectedRegion).toBe("hnd")

      expect(view.api.advanceRollout()).toBe(true)
      expect(view.state.progress).toBe(100)
      expect(view.state.selectedRegion).toBe("syd")
      expect(view.root.hasAttribute("data-live")).toBe(true)

      expect(view.api.advanceRollout()).toBe(false)

      expect(view.api.playDemo()).toBe(true)
      expect(view.state.playing).toBe(true)
      expect(view.state.demoPhase).toBe("ignition")
      expect(view.state.progress).toBe(0)

      expect(view.api.haltRollout()).toBe(true)
      expect(view.state.halted).toBe(true)
      expect(view.state.playing).toBe(false)
      expect(view.api.advanceRollout()).toBe(false)

      expect(view.api.stopDemo()).toBe(true)
      expect(view.state.playing).toBe(false)

      expect(() => view.api.selectRegion("unknown-pop")).toThrow(
        'Unknown edge region "unknown-pop"'
      )
      expect(() => view.api.setProgress(Number.NaN)).toThrow()
    } finally {
      view.unmount()
    }
  })

  test("renders cleanly on the server and mirrors roving arrows in RTL", async () => {
    checkServer(
      orbitIsland,
      { defaultExpanded: true, defaultProgress: 50 },
      PRIMITIVE_MARKUP
    )
    await checkDirection(
      orbitIsland,
      { defaultExpanded: true, defaultProgress: 50, defaultSelectedRegion: "sfo" },
      PRIMITIVE_MARKUP
    )
  })
})

describe("Demo 35 · Dynamic Island Orbital Arc (I13)", () => {
  test("exports required I13 meta contract", () => {
    expect(meta.id).toBe("35-di-orbit")
    expect(meta.number).toBe("I13")
    expect(meta.title).toBe("Dynamic Island · Orbital Arc")
    expect(meta.inspiredBy).toBe("Flighty Live Activity · Vercel Global Edge")
    expect(meta.uiSdkBehaviors).toContain("createRovingFocus")
    expect(meta.uiSdkBehaviors).toContain("data-agent-confirm")
  })

  test("renders compact pill, expands to SVG orbital arc, and inspects nodes by click and roving keys", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const islandRoot = screen.getByRole("region", {
      name: "Orbital Rollout Island",
    })
    expect(islandRoot.hasAttribute("data-collapsed")).toBe(true)

    const pill = screen.getByRole("button", { name: "Expand Orbital Island" })
    expect(pill.textContent).toContain("SFO")
    expect(pill.textContent).toContain("SYD")
    expect(pill.textContent).toContain("3/5")

    await user.click(pill)
    expect(islandRoot.hasAttribute("data-expanded")).toBe(true)

    const radiogroup = screen.getByRole("radiogroup", {
      name: "Global edge regions",
    })
    expect(radiogroup).toBeTruthy()

    const hndNode = screen.getByRole("radio", { name: "HND Tokyo" })
    await user.click(hndNode)
    expect(hndNode.getAttribute("aria-checked")).toBe("true")
    expect(islandRoot.textContent).toContain("hnd1 · ap-northeast-1")
    expect(islandRoot.textContent).toContain("14ms")

    await user.keyboard("{ArrowRight}")
    const sydNode = screen.getByRole("radio", { name: "SYD Sydney" })
    expect(document.activeElement).toBe(sydNode)
    expect(sydNode.getAttribute("aria-checked")).toBe("true")
    expect(islandRoot.textContent).toContain("syd1 · ap-southeast-1")

    await user.keyboard("{ArrowLeft}{ArrowLeft}")
    const fraNode = screen.getByRole("radio", { name: "FRA Frankfurt" })
    expect(document.activeElement).toBe(fraNode)
    expect(fraNode.getAttribute("aria-checked")).toBe("true")
  })

  test("resets and advances rollout through all 5 regions SFO -> IAD -> FRA -> HND -> SYD", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    await user.click(
      screen.getByRole("button", { name: "Expand Orbital Island" })
    )
    await user.click(screen.getByRole("button", { name: "Reset Rollout" }))

    const islandRoot = screen.getByRole("region", {
      name: "Orbital Rollout Island",
    })
    expect(
      screen.getByRole("radio", { name: "SFO San Francisco" }).getAttribute("data-status")
    ).toBe("live")
    expect(
      screen.getByRole("radio", { name: "IAD Ashburn" }).getAttribute("data-status")
    ).toBe("queued")
    expect(islandRoot.textContent).toContain("1/5")

    const advanceBtn = screen.getByRole("button", { name: "Advance Stage" })

    await user.click(advanceBtn)
    expect(
      screen.getByRole("radio", { name: "IAD Ashburn" }).getAttribute("data-status")
    ).toBe("live")
    expect(islandRoot.textContent).toContain("2/5")

    await user.click(advanceBtn)
    expect(
      screen.getByRole("radio", { name: "FRA Frankfurt" }).getAttribute("data-status")
    ).toBe("live")
    expect(islandRoot.textContent).toContain("3/5")

    await user.click(advanceBtn)
    expect(
      screen.getByRole("radio", { name: "HND Tokyo" }).getAttribute("data-status")
    ).toBe("live")
    expect(islandRoot.textContent).toContain("4/5")

    await user.click(advanceBtn)
    expect(
      screen.getByRole("radio", { name: "SYD Sydney" }).getAttribute("data-status")
    ).toBe("live")
    expect(islandRoot.hasAttribute("data-live")).toBe(true)
    expect(islandRoot.textContent).toContain("5/5")
    expect(
      screen.getByRole("button", { name: "Global Live ✓" }).getAttribute("aria-disabled")
    ).toBe("true")
  })

  test("Play Demo choreographs Ignition -> Orbital Sweep -> Global Live -> Compact Pill and Stop clears timers", () => {
    vi.useFakeTimers()
    const { unmount } = render(<Demo agent={sharedAgent} />)

    const islandRoot = screen.getByRole("region", {
      name: "Orbital Rollout Island",
    })

    fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
    expect(islandRoot.hasAttribute("data-expanded")).toBe(true)
    expect(islandRoot.hasAttribute("data-playing")).toBe(true)
    expect(screen.getByText("STAGE 1/4 · SFO IGNITION")).toBeTruthy()
    expect(screen.getByRole("button", { name: /Stop/i })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(520 + 26 * 50)
    })
    expect(
      screen.getByRole("radio", { name: "FRA Frankfurt" }).getAttribute("aria-checked")
    ).toBe("true")
    expect(screen.getByText(/STAGE 2\/4 · ORBITAL SWEEP/i)).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(26 * 50)
    })
    expect(islandRoot.hasAttribute("data-live")).toBe(true)
    expect(screen.getByText("STAGE 3/4 · GLOBAL LIVE ✓")).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(980)
    })
    expect(islandRoot.hasAttribute("data-collapsed")).toBe(true)
    expect(screen.getByText("STAGE 4/4 · COMPACT PILL")).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(550)
    })
    expect(islandRoot.hasAttribute("data-playing")).toBe(false)
    expect(screen.getByRole("button", { name: /Play Demo/i })).toBeTruthy()
    expect(vi.getTimerCount()).toBe(0)

    fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
    act(() => {
      vi.advanceTimersByTime(700)
    })
    const pctAtStop = islandRoot.style.getPropertyValue("--orbit-pct")
    fireEvent.click(screen.getByRole("button", { name: /Stop/i }))
    expect(islandRoot.hasAttribute("data-playing")).toBe(false)
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(islandRoot.style.getPropertyValue("--orbit-pct")).toBe(pctAtStop)
    expect(islandRoot.hasAttribute("data-playing")).toBe(false)
    expect(vi.getTimerCount()).toBe(0)

    fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
    act(() => {
      vi.advanceTimersByTime(600)
    })
    unmount()
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(vi.getTimerCount()).toBe(0)
  })

  test("Rollout progress slider scrubs arc progress and syncs frontier POP", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    await user.click(
      screen.getByRole("button", { name: "Expand Orbital Island" })
    )
    const slider = screen.getByRole<HTMLInputElement>("slider", {
      name: "Rollout progress",
    })
    expect(slider.value).toBe("50")
    expect(slider.getAttribute("aria-valuetext")).toBe("50%")

    slider.focus()
    await user.keyboard("{End}")
    expect(slider.value).toBe("100")
    expect(slider.getAttribute("aria-valuetext")).toBe("100%")

    const islandRoot = screen.getByRole("region", {
      name: "Orbital Rollout Island",
    })
    expect(islandRoot.hasAttribute("data-live")).toBe(true)
    expect(
      screen.getByRole("radio", { name: "SYD Sydney" }).getAttribute("aria-checked")
    ).toBe("true")

    await user.keyboard("{Home}")
    expect(slider.value).toBe("0")
    expect(slider.getAttribute("aria-valuetext")).toBe("0%")
    expect(
      screen.getByRole("radio", { name: "SFO San Francisco" }).getAttribute("aria-checked")
    ).toBe("true")
  })

  test("agent.snapshot() names every control, agent.act() drives rollout, and data-agent-confirm gates Halt", async () => {
    render(<Demo agent={sharedAgent} />)

    const visibleCollapsed = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of visibleCollapsed) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`
      ).toBeTruthy()
    }

    const islandEntry = visibleCollapsed.find(
      (entry) => entry.label === "Orbital Rollout Island"
    )
    expect(islandEntry?.actions).toEqual(
      expect.arrayContaining([
        "setExpanded",
        "selectRegion",
        "advanceRollout",
        "haltRollout",
        "resetRollout",
        "playDemo",
        "stopDemo",
      ])
    )
    const hndChoice = islandEntry?.items?.find((item) => item.value === "hnd")
    expect(hndChoice).toBeTruthy()

    const stepResult = await sharedAgent.act({
      steps: [
        { ref: "Orbital Rollout Island", action: "setExpanded", args: [true] },
        {
          ref: "Orbital Rollout Island",
          action: "selectRegion",
          args: [hndChoice!.value],
        },
        { ref: "Orbital Rollout Island", action: "advanceRollout" },
      ],
    })
    expect(stepResult.ok, stepResult.error?.message).toBe(true)

    const islandRoot = screen.getByRole("region", {
      name: "Orbital Rollout Island",
    })
    expect(islandRoot.hasAttribute("data-expanded")).toBe(true)
    expect(islandRoot.textContent).toContain("4/5")

    const visibleExpanded = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const entry of visibleExpanded) {
      expect(
        entry.label,
        `expanded ${entry.component} ${entry.ref} has no name`
      ).toBeTruthy()
    }
    const expandedLabels = visibleExpanded.map((entry) => entry.label)
    for (const expected of [
      "Orbital Rollout Island",
      "Rollout progress",
      "Advance Stage",
      "Halt Global Rollout",
      "Reset Rollout",
    ]) {
      expect(expandedLabels, `${expected} missing from snapshot`).toContain(
        expected
      )
    }

    const haltBtn = screen.getByRole("button", { name: "Halt Global Rollout" })
    expect(haltBtn.getAttribute("data-agent-confirm")).toBe(
      "Halt global edge rollout across all 5 POPs and freeze propagation?"
    )

    const bypassResult = await sharedAgent.act({
      steps: [{ ref: "Orbital Rollout Island", action: "haltRollout" }],
    })
    expect(bypassResult.ok).toBe(true)
    expect(islandRoot.hasAttribute("data-halted")).toBe(false)

    allowConfirm = false
    const refusedHalt = await sharedAgent.act({
      steps: [{ ref: "Halt Global Rollout", action: "press" }],
    })
    expect(refusedHalt.ok).toBe(false)
    expect(islandRoot.hasAttribute("data-halted")).toBe(false)

    allowConfirm = true
    const approvedHalt = await sharedAgent.act({
      steps: [{ ref: "Halt Global Rollout", action: "press" }],
    })
    expect(approvedHalt.ok, approvedHalt.error?.message).toBe(true)
    expect(islandRoot.hasAttribute("data-halted")).toBe(true)
    expect(islandRoot.textContent).toContain("HALTED")
  })
})
