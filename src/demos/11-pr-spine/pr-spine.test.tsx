import {
  checkDirection,
  checkServer,
  mount,
  settle,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, test, vi } from "vitest"
import { Demo, meta } from "./index"
import { prSpine } from "./pr-spine"

let allowConfirm = false
let seenConfirm: string | undefined

const agent = createAgent({
  allow: (step) => {
    if (step.confirm) {
      seenConfirm = step.confirm
      return allowConfirm
    }
    return true
  },
})

const PRIMITIVE_MARKUP = `
  <root aria-label="Test PR Spine">
    <list aria-label="Pull requests">
      <card value="pr-101" index="0" aria-label="PR #101 feat/db-schema">
        <toggle value="pr-101" aria-label="Toggle #101">Toggle</toggle>
        <diff value="pr-101">Diff 101</diff>
      </card>
      <card value="pr-102" index="1" aria-label="PR #102 feat/auth-api">
        <toggle value="pr-102" aria-label="Toggle #102">Toggle</toggle>
        <squashAction id="pr-102-sq" source="pr-102" target="pr-101" aria-label="Squash #102 into #101">Squash</squashAction>
        <diff value="pr-102">Diff 102</diff>
      </card>
      <card value="pr-103" index="2" aria-label="PR #103 feat/login-ui">
        <toggle value="pr-103" aria-label="Toggle #103">Toggle</toggle>
        <squashAction id="pr-103-sq" source="pr-103" target="pr-102" aria-label="Squash #103 into #102">Squash</squashAction>
        <diff value="pr-103">Diff 103</diff>
      </card>
    </list>
  </root>
`

function mockCardRects() {
  return vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-slot") === "pr-spine-card") {
        const list = this.parentElement
        const cards = list
          ? Array.from(
              list.querySelectorAll<HTMLElement>('[data-slot="pr-spine-card"]')
            )
          : []
        const idx = Math.max(0, cards.indexOf(this))
        return new DOMRect(0, idx * 100, 640, 80)
      }
      return new DOMRect(0, 0, 640, 40)
    })
}

function getRenderedPrIds(): string[] {
  const list = screen.getByRole("list", {
    name: "Pull request dependency stack",
  })
  return within(list)
    .getAllByRole("listitem")
    .map((el) => el.getAttribute("data-pr") ?? "")
}

describe("prSpine primitive", () => {
  test("renders cleanly on the server and works in LTR and RTL", async () => {
    checkServer(
      prSpine,
      { defaultValue: ["pr-101", "pr-102", "pr-103"] },
      PRIMITIVE_MARKUP
    )
    await checkDirection(
      prSpine,
      { defaultValue: ["pr-101", "pr-102", "pr-103"] },
      PRIMITIVE_MARKUP
    )
  })

  test("keyboard Space picks up, Arrows move, Enter drops, Escape cancels, and Enter toggles diff", async () => {
    const view = mount(
      prSpine,
      {
        defaultValue: ["pr-101", "pr-102", "pr-103", "pr-104", "pr-105"],
        defaultSquashed: { "pr-104": "pr-103", "pr-105": "pr-103" },
      },
      PRIMITIVE_MARKUP
    )

    try {
      const card101 = view.part("card", "pr-101")!
      const card102 = view.part("card", "pr-102")!
      const card103 = view.part("card", "pr-103")!
      const diff102 = view.part("diff", "pr-102")!

      expect(card101.getAttribute("tabindex")).toBe("0")
      expect(card102.getAttribute("tabindex")).toBe("-1")

      await view.keys("Tab", "ArrowDown")
      expect(document.activeElement).toBe(card102)

      await view.keys("Enter")
      expect(view.state.expanded).toContain("pr-102")
      expect(diff102.hasAttribute("hidden")).toBe(false)

      await view.keys("Enter")
      expect(view.state.expanded).not.toContain("pr-102")
      expect(diff102.hasAttribute("hidden")).toBe(true)

      await view.keys("ArrowDown")
      expect(document.activeElement).toBe(card103)

      await view.keys("Space", "ArrowUp")
      expect(card103.hasAttribute("data-moving")).toBe(true)
      await view.keys("Escape")
      expect(card103.hasAttribute("data-moving")).toBe(false)
      expect(view.state.activeOrder).toEqual(["pr-101", "pr-102", "pr-103"])

      await view.keys("Space", "ArrowUp", "Enter")
      expect(view.state.activeOrder).toEqual(["pr-101", "pr-103", "pr-102"])
      expect(card103.getAttribute("data-rebase")).toBe("needed")
      expect(card103.hasAttribute("data-conflict")).toBe(true)
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "move-key",
        source: "keyboard",
      })
    } finally {
      view.unmount()
    }
  })

  test("api methods reorder, squash, rebase, expand, and gate merge on clean stack", () => {
    const view = mount(
      prSpine,
      { defaultValue: ["pr-101", "pr-102", "pr-103", "pr-104", "pr-105"] },
      PRIMITIVE_MARKUP
    )

    try {
      expect(() => view.api.reorderPR("pr-999", 0)).toThrow(
        /Unknown pull request/
      )
      expect(() => view.api.squashPR("pr-102", "pr-102")).toThrow(
        /Cannot squash/
      )

      expect(view.api.reorderPR("pr-103", 1)).toBe(true)
      expect(view.state.activeOrder).toEqual([
        "pr-101",
        "pr-103",
        "pr-102",
        "pr-104",
        "pr-105",
      ])

      expect(() => view.api.mergeStack()).toThrow(/need rebase/i)

      expect(view.api.rebaseStack()).toBe(true)
      expect(view.state.activeOrder).toEqual([
        "pr-101",
        "pr-102",
        "pr-103",
        "pr-104",
        "pr-105",
      ])

      expect(view.api.squashPR("pr-105", "pr-104")).toBe(true)
      expect(view.state.squashed).toEqual({ "pr-105": "pr-104" })
      expect(view.state.activeOrder).toEqual([
        "pr-101",
        "pr-102",
        "pr-103",
        "pr-104",
      ])

      expect(view.api.toggleExpand("pr-101")).toBe(true)
      expect(view.state.expanded).toEqual(["pr-101"])

      expect(view.api.mergeStack()).toBe(true)
      expect(view.state.merged).toBe(true)
    } finally {
      view.unmount()
    }
  })
})

describe("Demo S1: Stacked PR · Vertical Spine", () => {
  test("exports expected metadata and renders initial stack with collapsed inspector", async () => {
    expect(meta.id).toBe("11-pr-spine")
    expect(meta.number).toBe("S1")
    expect(meta.title).toBe("Stacked PR · Vertical Spine")
    expect(meta.inspiredBy).toBe("Graphite · Linear · GitHub")
    expect(meta.uiSdkBehaviors).toEqual(
      expect.arrayContaining([
        "createReorder",
        "createRovingFocus",
        "createHistory",
        "stageChanges",
        "undoSource",
      ])
    )

    render(<Demo agent={agent} />)
    await act(settle)

    expect(screen.getByText("main")).toBeTruthy()
    expect(getRenderedPrIds()).toEqual([
      "pr-101",
      "pr-102",
      "pr-103",
      "pr-104",
      "pr-105",
    ])
    expect(screen.getByText("Stack Clean")).toBeTruthy()
    expect(screen.queryByText(/Provenance · createHistory/)).toBeNull()
  })

  test("whole-card pointer click toggles inline diff accordion, and real pointer drag reorders with Needs Rebase cascade", async () => {
    const rectSpy = mockCardRects()
    try {
      render(<Demo agent={agent} />)
      await act(settle)

      const card101 = screen.getByRole("listitem", {
        name: /#101 feat\/db-schema/,
      })
      fireEvent.pointerDown(card101, {
        button: 0,
        pointerId: 1,
        clientX: 120,
        clientY: 40,
      })
      fireEvent.pointerMove(window, {
        pointerId: 1,
        clientX: 121,
        clientY: 42,
      })
      fireEvent.pointerUp(window, {
        pointerId: 1,
        clientX: 121,
        clientY: 42,
      })
      await act(settle)

      expect(card101.getAttribute("data-expanded")).toBe("")
      expect(
        screen.getByText("migrations/20261128_auth_sessions.sql")
      ).toBeTruthy()

      const card103 = screen.getByRole("listitem", {
        name: /#103 feat\/login-ui/,
      })
      const card102 = screen.getByRole("listitem", {
        name: /#102 feat\/auth-api/,
      })

      fireEvent.pointerDown(card103, {
        button: 0,
        pointerId: 2,
        clientX: 150,
        clientY: 240,
      })
      // Move above card102's middle 40% squash zone (card102 top=100, height=80 -> top 30% is 100..124).
      fireEvent.pointerMove(window, {
        pointerId: 2,
        clientX: 150,
        clientY: 110,
      })
      await act(settle)

      expect(card103.hasAttribute("data-dragging")).toBe(true)
      expect(card103.style.getPropertyValue("--drag-y")).toBe("-130px")
      expect(card102.getAttribute("data-drop-indicator")).toBe("before")

      fireEvent.pointerUp(window, {
        pointerId: 2,
        clientX: 150,
        clientY: 110,
      })
      await act(settle)

      expect(card103.hasAttribute("data-dragging")).toBe(false)
      expect(card103.style.getPropertyValue("--drag-y")).toBe("")
      expect(getRenderedPrIds()).toEqual([
        "pr-101",
        "pr-103",
        "pr-102",
        "pr-104",
        "pr-105",
      ])

      const reordered103 = screen.getByRole("listitem", {
        name: /#103 feat\/login-ui/,
      })
      const reordered104 = screen.getByRole("listitem", {
        name: /#104 test\/e2e-auth/,
      })
      const reordered105 = screen.getByRole("listitem", {
        name: /#105 docs\/auth-guide/,
      })
      expect(reordered103.getAttribute("data-rebase")).toBe("needed")
      expect(reordered104.getAttribute("data-rebase")).toBe("needed")
      expect(reordered105.getAttribute("data-rebase")).toBe("needed")
      expect(screen.getByText("3 Needs Rebase")).toBeTruthy()

      // Escape during pointer drag cancels cleanly without mutating stack.
      fireEvent.pointerDown(reordered104, {
        button: 0,
        pointerId: 3,
        clientX: 150,
        clientY: 340,
      })
      fireEvent.pointerMove(window, {
        pointerId: 3,
        clientX: 150,
        clientY: 20,
      })
      await act(settle)
      expect(reordered104.hasAttribute("data-dragging")).toBe(true)

      fireEvent.keyDown(window, { key: "Escape" })
      await act(settle)
      expect(reordered104.hasAttribute("data-dragging")).toBe(false)
      expect(reordered104.style.getPropertyValue("--drag-y")).toBe("")

      // pointercancel and lostpointercapture always clear drag state cleanly.
      fireEvent.pointerDown(reordered104, {
        button: 0,
        pointerId: 5,
        clientX: 150,
        clientY: 340,
      })
      fireEvent.pointerMove(window, {
        pointerId: 5,
        clientX: 150,
        clientY: 20,
      })
      await act(settle)
      expect(reordered104.hasAttribute("data-dragging")).toBe(true)
      fireEvent.pointerCancel(window, { pointerId: 5 })
      await act(settle)
      expect(reordered104.hasAttribute("data-dragging")).toBe(false)
      expect(reordered104.style.getPropertyValue("--drag-y")).toBe("")

      fireEvent.pointerDown(reordered104, {
        button: 0,
        pointerId: 6,
        clientX: 150,
        clientY: 340,
      })
      fireEvent.pointerMove(window, {
        pointerId: 6,
        clientX: 150,
        clientY: 20,
      })
      await act(settle)
      expect(reordered104.hasAttribute("data-dragging")).toBe(true)
      fireEvent(reordered104, new Event("lostpointercapture"))
      await act(settle)
      expect(reordered104.hasAttribute("data-dragging")).toBe(false)
      expect(reordered104.style.getPropertyValue("--drag-y")).toBe("")

      expect(getRenderedPrIds()).toEqual([
        "pr-101",
        "pr-103",
        "pr-102",
        "pr-104",
        "pr-105",
      ])
    } finally {
      rectSpy.mockRestore()
    }
  })

  test("pointer drag onto middle 40% of another card highlights squash target and merges files/lines on drop", async () => {
    const rectSpy = mockCardRects()
    try {
      render(<Demo agent={agent} />)
      await act(settle)

      const card105 = screen.getByRole("listitem", {
        name: /#105 docs\/auth-guide/,
      })
      const card104 = screen.getByRole("listitem", {
        name: /#104 test\/e2e-auth/,
      })

      fireEvent.pointerDown(card105, {
        button: 0,
        pointerId: 4,
        clientX: 160,
        clientY: 440,
      })
      // card104 sits at top=300, height=80 -> middle 40% is 324..356; 340 hits dead center.
      fireEvent.pointerMove(window, {
        pointerId: 4,
        clientX: 160,
        clientY: 340,
      })
      await act(settle)

      expect(card104.hasAttribute("data-squash-target")).toBe(true)
      expect(screen.getByText("Drop to Squash into #104")).toBeTruthy()

      fireEvent.pointerUp(window, {
        pointerId: 4,
        clientX: 160,
        clientY: 340,
      })
      await act(settle)

      expect(getRenderedPrIds()).toEqual([
        "pr-101",
        "pr-102",
        "pr-103",
        "pr-104",
      ])
      expect(screen.getByText("Squashed #105")).toBeTruthy()
      expect(within(card104).getByText("+126")).toBeTruthy()
      expect(within(card104).getByText("-11")).toBeTruthy()
      expect(within(card104).getByText("docs/auth-guide.md")).toBeTruthy()
    } finally {
      rectSpy.mockRestore()
    }
  })

  test("keyboard reorder works in Demo and Rebase Stack restores topological order", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    await act(settle)

    const card103 = screen.getByRole("listitem", {
      name: /#103 feat\/login-ui/,
    })
    card103.focus()
    await user.keyboard(" {ArrowUp}{Enter}")
    await act(settle)

    expect(getRenderedPrIds()).toEqual([
      "pr-101",
      "pr-103",
      "pr-102",
      "pr-104",
      "pr-105",
    ])
    expect(screen.getByText("3 Needs Rebase")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Rebase Stack" }))
    await act(settle)

    expect(getRenderedPrIds()).toEqual([
      "pr-101",
      "pr-102",
      "pr-103",
      "pr-104",
      "pr-105",
    ])
    expect(screen.getByText("Stack Clean")).toBeTruthy()
  })

  test("agent.snapshot(), agent.act(), stageChanges() Ghost Preview, undoSource('agent'), and data-agent-confirm gate", async () => {
    const user = userEvent.setup()
    allowConfirm = false
    seenConfirm = undefined

    render(<Demo agent={agent} />)
    await act(settle)

    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    expect(labels).toContain("PR Stack Spine")
    expect(labels).toContain("Rebase Stack")
    expect(labels).toContain("Merge Stack to main")
    expect(labels).not.toContain("Agent: Auto-Restack (Preview)")

    const spineEntry = components.find(
      (entry) => entry.label === "PR Stack Spine"
    )
    expect(spineEntry?.actions).toEqual(
      expect.arrayContaining([
        "reorderPR",
        "squashPR",
        "rebaseStack",
        "toggleExpand",
        "mergeStack",
      ])
    )

    const card103 = screen.getByRole("listitem", {
      name: /#103 feat\/login-ui/,
    })
    card103.focus()
    await user.keyboard(" {ArrowUp}{Enter}")
    await act(settle)
    expect(getRenderedPrIds()).toEqual([
      "pr-101",
      "pr-103",
      "pr-102",
      "pr-104",
      "pr-105",
    ])

    await user.click(
      screen.getByRole("button", { name: "Agent: Auto-Restack (Preview)" })
    )
    await screen.findByText("GHOST PREVIEW")
    expect(screen.getByText("GHOST SQUASH")).toBeTruthy()
    expect(getRenderedPrIds()).toEqual([
      "pr-101",
      "pr-102",
      "pr-103",
      "pr-104",
    ])

    await user.click(screen.getByRole("button", { name: "Discard" }))
    await waitFor(() => {
      expect(screen.queryByText("GHOST PREVIEW")).toBeNull()
    })
    expect(getRenderedPrIds()).toEqual([
      "pr-101",
      "pr-103",
      "pr-102",
      "pr-104",
      "pr-105",
    ])

    await user.click(
      screen.getByRole("button", { name: "Agent: Auto-Restack (Preview)" })
    )
    await screen.findByText("GHOST PREVIEW")
    await user.click(screen.getByRole("button", { name: "Commit Staged" }))
    await act(settle)
    expect(getRenderedPrIds()).toEqual([
      "pr-101",
      "pr-102",
      "pr-103",
      "pr-104",
    ])

    await user.click(
      screen.getByRole("button", { name: "Toggle diff for #101 feat/db-schema" })
    )
    await act(settle)
    expect(
      screen
        .getByRole("listitem", { name: /#101 feat\/db-schema/ })
        .hasAttribute("data-expanded")
    ).toBe(true)

    await user.click(
      screen.getByRole("button", { name: /Undo Agent Only/ })
    )
    await screen.findByText(/via undoSource\('agent'\)/)
    expect(getRenderedPrIds()).toEqual([
      "pr-101",
      "pr-103",
      "pr-102",
      "pr-104",
      "pr-105",
    ])
    expect(
      screen
        .getByRole("listitem", { name: /#101 feat\/db-schema/ })
        .hasAttribute("data-expanded")
    ).toBe(true)

    await user.click(screen.getByRole("button", { name: "Inspector" }))
    expect(screen.getByText(/Provenance · createHistory/)).toBeTruthy()
    await waitFor(() => {
      expect(screen.getAllByText("REVERTED").length).toBeGreaterThanOrEqual(1)
    })

    const actMulti = await agent.act({
      steps: [
        { ref: "PR Stack Spine", action: "rebaseStack" },
        { ref: "PR Stack Spine", action: "toggleExpand", args: ["pr-102"] },
      ],
    })
    expect(actMulti.ok, actMulti.error?.message).toBe(true)
    expect(getRenderedPrIds()).toEqual([
      "pr-101",
      "pr-102",
      "pr-103",
      "pr-104",
      "pr-105",
    ])
    expect(
      screen
        .getByRole("listitem", { name: /#102 feat\/auth-api/ })
        .hasAttribute("data-expanded")
    ).toBe(true)

    const mergeStep = {
      steps: [{ ref: "Merge Stack to main", action: "press" }],
    }
    const denied = await agent.act(mergeStep)
    expect(denied.ok).toBe(false)
    expect(seenConfirm).toBe(
      "Merge all ready PRs in this stack into main?"
    )
    expect(screen.queryByText(/Merged to main/)).toBeNull()

    allowConfirm = true
    const approved = await agent.act(mergeStep)
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(screen.getByText("Merged to main")).toBeTruthy()
  })

  test("Play Demo runs full 5-step choreography (lift, reorder cascade, diff expand, Ghost Preview, commit) and finishes cleanly", async () => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "requestAnimationFrame",
        "cancelAnimationFrame",
      ],
    })
    try {
      const { container, unmount } = render(<Demo agent={agent} />)
      const playBtn = screen.getByRole("button", { name: /Play Demo/i })

      await act(async () => {
        fireEvent.click(playBtn)
        await Promise.resolve()
      })

      expect(playBtn.hasAttribute("data-playing")).toBe(true)
      expect(playBtn.textContent).toContain("Stop")
      const card104 = screen.getByRole("listitem", {
        name: /#104 test\/e2e-auth/,
      })
      expect(card104.hasAttribute("data-demo-active")).toBe(true)
      expect(container.querySelector(".ps-demo-banner")?.textContent).toContain(
        "1/5"
      )

      await act(async () => {
        await vi.advanceTimersByTimeAsync(720)
      })
      expect(getRenderedPrIds()).toEqual([
        "pr-101",
        "pr-104",
        "pr-102",
        "pr-103",
        "pr-105",
      ])
      expect(screen.getByText("2 Needs Rebase")).toBeTruthy()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1260)
      })
      const card102 = screen.getByRole("listitem", {
        name: /#102 feat\/auth-api/,
      })
      expect(card102.hasAttribute("data-expanded")).toBe(true)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1290)
      })
      for (let i = 0; i < 6; i += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(40)
        })
      }
      expect(card102.hasAttribute("data-expanded")).toBe(false)
      expect(screen.getByText("GHOST PREVIEW")).toBeTruthy()
      expect(screen.getByText("GHOST SQUASH")).toBeTruthy()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500)
      })
      expect(screen.queryByText("GHOST PREVIEW")).toBeNull()
      expect(screen.getByText("Stack Clean")).toBeTruthy()
      expect(getRenderedPrIds()).toEqual([
        "pr-101",
        "pr-102",
        "pr-103",
        "pr-104",
      ])

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1200)
      })
      expect(playBtn.hasAttribute("data-playing")).toBe(false)
      expect(playBtn.textContent).toContain("Play Demo")
      expect(container.querySelector(".ps-demo-banner")).toBeNull()

      unmount()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500)
      })
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  test("Stop button, manual card pointerdown, and unmount cancel Play Demo immediately without leaking timers", async () => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "requestAnimationFrame",
        "cancelAnimationFrame",
      ],
    })
    try {
      const { unmount } = render(<Demo agent={agent} />)
      const playBtn = screen.getByRole("button", { name: /Play Demo/i })

      await act(async () => {
        fireEvent.click(playBtn)
        await vi.advanceTimersByTimeAsync(200)
      })
      expect(playBtn.hasAttribute("data-playing")).toBe(true)

      await act(async () => {
        fireEvent.click(playBtn)
        await Promise.resolve()
      })
      expect(playBtn.hasAttribute("data-playing")).toBe(false)
      expect(vi.getTimerCount()).toBe(0)
      expect(getRenderedPrIds()).toEqual([
        "pr-101",
        "pr-102",
        "pr-103",
        "pr-104",
        "pr-105",
      ])

      await act(async () => {
        fireEvent.click(playBtn)
        await vi.advanceTimersByTimeAsync(200)
      })
      expect(playBtn.hasAttribute("data-playing")).toBe(true)

      const card101 = screen.getByRole("listitem", {
        name: /#101 feat\/db-schema/,
      })
      await act(async () => {
        fireEvent.pointerDown(card101, {
          button: 0,
          pointerId: 77,
          clientX: 120,
          clientY: 40,
        })
        fireEvent.pointerCancel(window, { pointerId: 77 })
        await Promise.resolve()
      })
      expect(playBtn.hasAttribute("data-playing")).toBe(false)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000)
      })
      expect(getRenderedPrIds()).toEqual([
        "pr-101",
        "pr-102",
        "pr-103",
        "pr-104",
        "pr-105",
      ])
      expect(vi.getTimerCount()).toBe(0)

      await act(async () => {
        fireEvent.click(playBtn)
        await vi.advanceTimersByTimeAsync(150)
      })
      unmount()
      expect(vi.getTimerCount()).toBe(0)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000)
      })
    } finally {
      vi.useRealTimers()
    }
  })
})
