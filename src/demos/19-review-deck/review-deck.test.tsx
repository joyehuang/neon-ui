import {
  checkDirection,
  checkServer,
  mount,
  settle,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, test } from "vitest"
import { REVIEW_CARDS } from "./data"
import { Demo, meta } from "./index"
import { reviewDeck } from "./review-deck"

const agent = createAgent()

const PRIMITIVE_MARKUP = `
  <root aria-label="AI Code Review Deck">
    <deck aria-label="Pending review patches">
      <card value="rc-01" depth="0" aria-label="PR-418">
        <drawer value="rc-01">Rationale 1</drawer>
      </card>
      <card value="rc-02" depth="1" aria-label="PR-419">
        <drawer value="rc-02">Rationale 2</drawer>
      </card>
    </deck>
    <empty>Complete</empty>
  </root>
`

function dragPointer(
  el: HTMLElement,
  points: { startX: number; startY: number; endX: number; endY: number },
  options?: { release?: boolean; cancel?: boolean; escape?: boolean }
) {
  const { startX, startY, endX, endY } = points
  fireEvent(
    el,
    new PointerEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      button: 0,
      pointerId: 7,
      pointerType: "mouse",
      clientX: startX,
      clientY: startY,
    })
  )
  fireEvent(
    window,
    new PointerEvent("pointermove", {
      bubbles: true,
      cancelable: true,
      pointerId: 7,
      pointerType: "mouse",
      clientX: endX,
      clientY: endY,
    })
  )
  if (options?.escape) {
    fireEvent.keyDown(window, { key: "Escape" })
    return
  }
  if (options?.cancel) {
    fireEvent(
      window,
      new PointerEvent("pointercancel", {
        bubbles: true,
        cancelable: true,
        pointerId: 7,
        pointerType: "mouse",
        clientX: endX,
        clientY: endY,
      })
    )
    return
  }
  if (options?.release !== false) {
    fireEvent(
      window,
      new PointerEvent("pointerup", {
        bubbles: true,
        cancelable: true,
        pointerId: 7,
        pointerType: "mouse",
        clientX: endX,
        clientY: endY,
      })
    )
  }
}

describe("reviewDeck primitive", () => {
  test("renders cleanly on the server and mirrors horizontal arrows in RTL", async () => {
    checkServer(reviewDeck, {}, PRIMITIVE_MARKUP)
    await checkDirection(reviewDeck, {}, PRIMITIVE_MARKUP)
  })

  test("supports decideCard, autoApplySafe halting on high risk, undoLast, and resetDeck", () => {
    const view = mount(reviewDeck, {}, PRIMITIVE_MARKUP)
    try {
      expect(() => view.api.decideCard("unknown-id", "applied")).toThrow(
        /Unknown review card/
      )

      const swept = view.api.autoApplySafe()
      expect(swept.applied).toEqual(["rc-01", "rc-02", "rc-03"])
      expect(swept.haltedOn).toBe("rc-04")
      expect(view.state.value["rc-01"]).toBe("applied")
      expect(view.state.value["rc-02"]).toBe("applied")
      expect(view.state.value["rc-03"]).toBe("applied")
      expect(view.state.value["rc-04"]).toBe("pending")

      expect(view.api.undoLast()).toBe(true)
      expect(view.state.value["rc-01"]).toBe("pending")
      expect(view.state.value["rc-02"]).toBe("pending")
      expect(view.state.value["rc-03"]).toBe("pending")

      expect(view.api.decideCard("rc-01", "dismissed")).toBe(true)
      expect(view.state.value["rc-01"]).toBe("dismissed")

      expect(view.api.resetDeck()).toBe(true)
      expect(view.state.value["rc-01"]).toBe("pending")
      expect(view.state.canUndo).toBe(false)
    } finally {
      view.unmount()
    }
  })
})

describe("Demo X2: AI Code Review Swipe Deck", () => {
  test("exports required demo metadata and renders 8-card tactile review stack", async () => {
    expect(meta.id).toBe("19-review-deck")
    expect(meta.number).toBe("X2")
    expect(meta.title).toBe("AI Code Review · Swipe Deck")
    expect(meta.inspiredBy).toBe("Tinder Physics · Linear · Craft Index Cards")
    expect(meta.uiSdkBehaviors).toEqual(
      expect.arrayContaining([
        "definePrimitive",
        "createFocusRecovery",
        "createUndoStack",
        "createHistory",
        "undoSource",
      ])
    )

    render(<Demo agent={agent} />)
    await act(settle)

    expect(
      screen.getByRole("heading", { name: "AI Code Review · Swipe Deck" })
    ).toBeTruthy()
    const stack = screen.getByRole("list", { name: "Pending review patches" })
    const topCard = within(stack).getByRole("listitem", {
      name: /PR-418: Guard NaN/,
    })
    expect(topCard.getAttribute("data-depth")).toBe("0")
    expect(topCard.getAttribute("tabindex")).toBe("0")
    expect(within(topCard).getByText("LOW RISK")).toBeTruthy()
    expect(within(topCard).getByText(/src\/api\/rate-limit\.ts/)).toBeTruthy()
    expect(screen.getByText("8 / 8")).toBeTruthy()
  })

  test("real pointer drag right (>100px) tracks CSS transform vars, stamps APPLY PATCH, and applies top card", async () => {
    render(<Demo agent={agent} />)
    await act(settle)

    const stack = screen.getByRole("list", { name: "Pending review patches" })
    const firstCard = within(stack).getByRole("listitem", {
      name: /PR-418: Guard NaN/,
    })

    dragPointer(
      firstCard,
      { startX: 200, startY: 220, endX: 325, endY: 215 },
      { release: false }
    )

    expect(firstCard.hasAttribute("data-dragging")).toBe(true)
    expect(firstCard.getAttribute("data-swipe-dir")).toBe("right")
    expect(firstCard.style.getPropertyValue("--card-x")).toBe("125px")
    expect(firstCard.style.getPropertyValue("--card-rot")).toBe("5.63deg")
    expect(
      Number(firstCard.style.getPropertyValue("--stamp-opacity"))
    ).toBeGreaterThanOrEqual(1)

    fireEvent(
      window,
      new PointerEvent("pointerup", {
        bubbles: true,
        cancelable: true,
        pointerId: 7,
        pointerType: "mouse",
        clientX: 325,
        clientY: 215,
      })
    )
    await act(settle)

    expect(
      within(stack).queryByRole("listitem", { name: /PR-418: Guard NaN/ })
    ).toBeNull()
    const nextTop = within(stack).getByRole("listitem", {
      name: /PR-419: Replace O\(n²\)/,
    })
    expect(nextTop.getAttribute("data-depth")).toBe("0")
    expect(screen.getByText("7 / 8")).toBeTruthy()
    expect(
      screen.getByRole("status", { name: "Deck status" }).textContent
    ).toMatch(/Applied PR-418/)
  })

  test("real pointer drag left (<-100px) sets dismiss direction and dismisses top card", async () => {
    render(<Demo agent={agent} />)
    await act(settle)

    const stack = screen.getByRole("list", { name: "Pending review patches" })
    const firstCard = within(stack).getByRole("listitem", {
      name: /PR-418: Guard NaN/,
    })

    dragPointer(
      firstCard,
      { startX: 300, startY: 220, endX: 170, endY: 226 },
      { release: false }
    )

    expect(firstCard.getAttribute("data-swipe-dir")).toBe("left")
    expect(firstCard.style.getPropertyValue("--card-x")).toBe("-130px")
    expect(firstCard.style.getPropertyValue("--card-rot")).toBe("-5.85deg")

    fireEvent(
      window,
      new PointerEvent("pointerup", {
        bubbles: true,
        cancelable: true,
        pointerId: 7,
        pointerType: "mouse",
        clientX: 170,
        clientY: 226,
      })
    )
    await act(settle)

    expect(
      within(stack).queryByRole("listitem", { name: /PR-418: Guard NaN/ })
    ).toBeNull()
    expect(
      screen.getByRole("status", { name: "Deck status" }).textContent
    ).toMatch(/Dismissed PR-418/)
    expect(screen.getByText("7 / 8")).toBeTruthy()
  })

  test("small pointer drag (<30px) snaps back to origin cleanly, and drag up opens inline AI follow-up", async () => {
    render(<Demo agent={agent} />)
    await act(settle)

    const stack = screen.getByRole("list", { name: "Pending review patches" })
    const firstCard = within(stack).getByRole("listitem", {
      name: /PR-418: Guard NaN/,
    })

    dragPointer(firstCard, { startX: 200, startY: 220, endX: 224, endY: 222 })
    await act(settle)

    expect(firstCard.hasAttribute("data-dragging")).toBe(false)
    expect(firstCard.getAttribute("data-swipe-dir")).toBe("")
    expect(firstCard.style.getPropertyValue("--card-x")).toBe("0px")
    expect(firstCard.style.getPropertyValue("--card-y")).toBe("0px")
    expect(firstCard.style.getPropertyValue("--card-rot")).toBe("0deg")
    expect(firstCard.style.getPropertyValue("--stamp-opacity")).toBe("0")
    expect(screen.getByText("8 / 8")).toBeTruthy()

    dragPointer(
      firstCard,
      { startX: 200, startY: 220, endX: 350, endY: 220 },
      { escape: true }
    )
    await act(settle)
    expect(firstCard.hasAttribute("data-dragging")).toBe(false)
    expect(screen.getByText("8 / 8")).toBeTruthy()

    dragPointer(firstCard, { startX: 200, startY: 240, endX: 204, endY: 135 })
    await act(settle)

    expect(within(firstCard).getByText("AI FOLLOW-UP RATIONALE")).toBeTruthy()
    expect(screen.getByText("8 / 8")).toBeTruthy()
  })

  test("keyboard ArrowRight, ArrowUp, z undo, and full deck blitz preserve deterministic focus recovery", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    await act(settle)

    const stack = screen.getByRole("list", { name: "Pending review patches" })
    const card1 = within(stack).getByRole("listitem", {
      name: /PR-418: Guard NaN/,
    })

    card1.focus()
    expect(document.activeElement).toBe(card1)

    await user.keyboard("{ArrowRight}")
    await act(settle)

    const card2 = within(stack).getByRole("listitem", {
      name: /PR-419: Replace O\(n²\)/,
    })
    expect(document.activeElement).toBe(card2)
    expect(document.activeElement).not.toBe(document.body)

    await user.keyboard("{ArrowUp}")
    await act(settle)
    expect(within(card2).getByText("AI FOLLOW-UP RATIONALE")).toBeTruthy()

    await user.keyboard("{Escape}")
    await act(settle)
    expect(within(card2).queryByText("AI FOLLOW-UP RATIONALE")).toBeNull()

    await user.keyboard("z")
    await act(settle)

    const restoredCard1 = within(stack).getByRole("listitem", {
      name: /PR-418: Guard NaN/,
    })
    expect(restoredCard1.getAttribute("data-depth")).toBe("0")
    expect(document.activeElement).toBe(restoredCard1)
    expect(screen.getByText("8 / 8")).toBeTruthy()

    for (let i = 0; i < REVIEW_CARDS.length; i += 1) {
      await user.keyboard("{ArrowRight}")
      await act(settle)
    }

    expect(
      screen.getByRole("heading", {
        name: "All 8 code review patches triaged",
      })
    ).toBeTruthy()
    expect(document.activeElement).not.toBe(document.body)

    const resetBtn = screen.getByRole("button", { name: "Reset Deck" })
    expect(document.activeElement).toBe(resetBtn)

    await user.click(resetBtn)
    await act(settle)

    const resetTop = within(stack).getByRole("listitem", {
      name: /PR-418: Guard NaN/,
    })
    expect(resetTop.getAttribute("data-depth")).toBe("0")
    expect(screen.getByText("8 / 8")).toBeTruthy()
  })

  test("agent.snapshot() names every control, agent.act() Auto-Apply Safe halts on SECURITY, and Undo Agent Only preserves human swipes", async () => {
    const user = userEvent.setup()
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

    const deckEntry = components.find(
      (entry) => entry.label === "AI Code Review Deck"
    )
    expect(deckEntry).toBeTruthy()
    expect(deckEntry?.actions).toEqual(
      expect.arrayContaining([
        "decideCard",
        "autoApplySafe",
        "undoLast",
        "resetDeck",
      ])
    )

    const labels = components.map((entry) => entry.label)
    expect(labels).not.toContain("Agent: Auto-Apply Safe")
    expect(labels).not.toContain("Undo Agent Only")

    const stack = screen.getByRole("list", { name: "Pending review patches" })
    const firstCard = within(stack).getByRole("listitem", {
      name: /PR-418: Guard NaN/,
    })
    dragPointer(firstCard, { startX: 200, startY: 220, endX: 330, endY: 220 })
    await act(settle)
    expect(screen.getByText("7 / 8")).toBeTruthy()

    const actResult = await agent.act({
      steps: [{ ref: "AI Code Review Deck", action: "autoApplySafe" }],
    })
    await act(settle)

    expect(actResult.ok, actResult.error?.message).toBe(true)
    expect(actResult.steps[0]?.result).toEqual({
      applied: ["rc-02", "rc-03"],
      haltedOn: "rc-04",
    })

    const securityTop = within(stack).getByRole("listitem", {
      name: /PR-421: Pin RS256 allowlist/,
    })
    expect(securityTop.getAttribute("data-depth")).toBe("0")
    expect(securityTop.getAttribute("data-risk")).toBe("high")
    expect(within(securityTop).getByText("SECURITY")).toBeTruthy()
    expect(within(securityTop).getByText("HALTED · HUMAN REVIEW")).toBeTruthy()

    securityTop.focus()
    await user.keyboard("{ArrowLeft}")
    await act(settle)
    expect(
      within(stack).queryByRole("listitem", { name: /PR-421: Pin RS256/ })
    ).toBeNull()

    const undoAgentBtn = screen.getByRole("button", {
      name: /Undo Agent Only \(2\)/,
    })
    await user.click(undoAgentBtn)
    await screen.findByText(/Restored 2 agent patches.*preserved 2 human swipes/)

    const restoredCard2 = within(stack).getByRole("listitem", {
      name: /PR-419: Replace O\(n²\)/,
    })
    const restoredCard3 = within(stack).getByRole("listitem", {
      name: /PR-420: Abort in-flight SSE/,
    })
    expect(restoredCard2.getAttribute("data-depth")).toBe("0")
    expect(restoredCard3.getAttribute("data-depth")).toBe("1")

    expect(
      within(stack).queryByRole("listitem", { name: /PR-418: Guard NaN/ })
    ).toBeNull()
    expect(
      within(stack).queryByRole("listitem", { name: /PR-421: Pin RS256/ })
    ).toBeNull()

    expect(screen.getByText("6 / 8")).toBeTruthy()
    expect(
      screen.getByRole("status", { name: "Deck status" }).textContent
    ).toMatch(/Restored 2 agent patches.*preserved 2 human swipes/)
  })
})
