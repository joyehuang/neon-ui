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
import { Demo, meta } from "./index"
import { prDeck } from "./pr-deck"

const agent = createAgent()

const PRIMITIVE_MARKUP = `
  <root aria-label="Test PR Deck">
    <stage aria-label="Test PR Stack">
      <card value="pr-214" depth="0" aria-label="PR #214 Fix token refresh race">PR #214</card>
      <card value="pr-215" depth="1" aria-label="PR #215 Add PKCE verifier">PR #215</card>
      <card value="pr-216" depth="2" aria-label="PR #216 Migrate webhook signer">PR #216</card>
    </stage>
  </root>
`

describe("prDeck primitive", () => {
  test("renders cleanly on the server and mirrors horizontal review arrows in RTL", async () => {
    checkServer(prDeck, {}, PRIMITIVE_MARKUP)
    await checkDirection(prDeck, {}, PRIMITIVE_MARKUP)
  })

  test("keyboard arrows cycle cards, review front PR, toggle fan layout, and undo", async () => {
    const view = mount(prDeck, {}, PRIMITIVE_MARKUP)
    try {
      const card214 = view.part("card", "pr-214")!
      const card215 = view.part("card", "pr-215")!
      expect(card214.getAttribute("tabindex")).toBe("0")
      expect(card215.getAttribute("tabindex")).toBe("-1")

      await view.keys("Tab", "ArrowDown")
      expect(view.state.value.order[0]).toBe("pr-215")

      await view.keys("ArrowUp")
      expect(view.state.value.order[0]).toBe("pr-214")

      await view.keys("ArrowRight")
      expect(view.state.value.decisions["pr-214"]).toBe("approved")
      expect(view.state.value.order[0]).toBe("pr-215")
      expect(view.announced.some((msg) => /approved/i.test(msg))).toBe(true)

      await view.keys("z")
      expect(view.state.value.decisions["pr-214"]).toBe("pending")
      expect(view.state.value.order[0]).toBe("pr-214")

      await view.keys("f")
      expect(view.state.layout).toBe("fan")
      await view.keys("f")
      expect(view.state.layout).toBe("stack")
    } finally {
      view.unmount()
    }
  })

  test("clicking a background card pulls it to front and validates api inputs", async () => {
    const view = mount(prDeck, {}, PRIMITIVE_MARKUP)
    try {
      await view.click(view.part("card", "pr-216")!)
      expect(view.state.value.order[0]).toBe("pr-216")

      expect(() => view.api.bringToFront("pr-999")).toThrow(/Unknown PR/)
      expect(() => view.api.reviewPR("pr-214", "invalid" as never)).toThrow(
        /Invalid decision/
      )
      expect(() => view.api.setLayout("grid" as never)).toThrow(
        /Invalid layout/
      )
    } finally {
      view.unmount()
    }
  })
})

describe("Demo S2: Stacked PR · 3D Card Deck", () => {
  test("exports expected demo metadata and renders all 5 PR cards in depth order", async () => {
    expect(meta.id).toBe("12-pr-deck")
    expect(meta.number).toBe("S2")
    expect(meta.title).toBe("Stacked PR · 3D Card Deck")
    expect(meta.inspiredBy).toBe("Apple Wallet · Arc Peek · Linear")

    render(<Demo agent={agent} />)
    await act(settle)

    const stage = screen.getByRole("list", { name: "Active Pull Request Stack" })
    const cards = within(stage).getAllByRole("listitem")
    expect(cards).toHaveLength(5)
    expect(cards[0].getAttribute("data-pr-id")).toBe("pr-214")
    expect(cards[0].getAttribute("data-depth")).toBe("0")
    expect(cards[0].hasAttribute("data-front")).toBe(true)
    expect(cards[2].getAttribute("data-pr-id")).toBe("pr-216")
    expect(cards[2].getAttribute("data-depth")).toBe("2")
  })

  test("clicking any peeking background card promotes it to front (depth 0)", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    await act(settle)

    const stage = screen.getByRole("list", { name: "Active Pull Request Stack" })
    const card216 = within(stage).getByRole("listitem", {
      name: /PR #216 Migrate webhook signer/,
    })
    expect(card216.getAttribute("data-depth")).toBe("2")

    await user.click(card216)
    await act(settle)

    const promoted = within(stage).getByRole("listitem", {
      name: /PR #216 Migrate webhook signer.*front card/,
    })
    expect(promoted.getAttribute("data-depth")).toBe("0")
    expect(promoted.hasAttribute("data-front")).toBe(true)
  })

  test("pointer drag snaps back below threshold, approves past +95px right, and cancels on Escape", async () => {
    render(<Demo agent={agent} />)
    await act(settle)

    const stage = screen.getByRole("list", { name: "Active Pull Request Stack" })
    const frontCard = within(stage).getByRole("listitem", {
      name: /PR #214 Fix token refresh race.*front card/,
    })

    fireEvent.pointerDown(frontCard, {
      clientX: 200,
      clientY: 200,
      pointerId: 1,
      button: 0,
      pointerType: "mouse",
    })
    fireEvent.pointerMove(frontCard, {
      clientX: 255,
      clientY: 204,
      pointerId: 1,
      pointerType: "mouse",
    })
    expect(frontCard.hasAttribute("data-dragging")).toBe(true)
    expect(frontCard.style.getPropertyValue("--drag-x")).toBe("55.0px")
    expect(frontCard.getAttribute("data-intent")).toBeNull()

    fireEvent.pointerUp(frontCard, {
      clientX: 255,
      clientY: 204,
      pointerId: 1,
      pointerType: "mouse",
    })
    expect(frontCard.hasAttribute("data-dragging")).toBe(false)
    expect(frontCard.style.getPropertyValue("--drag-x")).toBe("0px")
    expect(
      within(stage).getByRole("listitem", {
        name: /PR #214 Fix token refresh race.*front card/,
      })
    ).toBeTruthy()

    fireEvent.pointerDown(frontCard, {
      clientX: 200,
      clientY: 200,
      pointerId: 2,
      button: 0,
      pointerType: "mouse",
    })
    fireEvent.pointerMove(frontCard, {
      clientX: 330,
      clientY: 200,
      pointerId: 2,
      pointerType: "mouse",
    })
    expect(frontCard.getAttribute("data-intent")).toBe("approve")
    fireEvent.keyDown(window, { key: "Escape" })
    expect(frontCard.hasAttribute("data-dragging")).toBe(false)
    expect(frontCard.getAttribute("data-intent")).toBeNull()
    expect(
      within(stage).getByRole("listitem", {
        name: /PR #214 Fix token refresh race.*front card/,
      })
    ).toBeTruthy()

    fireEvent.pointerDown(frontCard, {
      clientX: 200,
      clientY: 200,
      pointerId: 3,
      button: 0,
      pointerType: "mouse",
    })
    fireEvent.pointerMove(frontCard, {
      clientX: 335,
      clientY: 205,
      pointerId: 3,
      pointerType: "mouse",
    })
    expect(frontCard.getAttribute("data-intent")).toBe("approve")

    fireEvent.pointerUp(frontCard, {
      clientX: 335,
      clientY: 205,
      pointerId: 3,
      pointerType: "mouse",
    })
    await act(settle)

    expect(
      within(stage).queryByRole("listitem", {
        name: /PR #214 Fix token refresh race/,
      })
    ).toBeNull()
    const nextFront = within(stage).getByRole("listitem", {
      name: /PR #215 Add PKCE verifier.*front card/,
    })
    expect(nextFront.getAttribute("data-depth")).toBe("0")
  })

  test("pointer drag down past +85px defers front PR to the back of the stack", async () => {
    render(<Demo agent={agent} />)
    await act(settle)

    const stage = screen.getByRole("list", { name: "Active Pull Request Stack" })
    const frontCard = within(stage).getByRole("listitem", {
      name: /PR #214 Fix token refresh race.*front card/,
    })

    fireEvent.pointerDown(frontCard, {
      clientX: 220,
      clientY: 160,
      pointerId: 4,
      button: 0,
      pointerType: "mouse",
    })
    fireEvent.pointerMove(frontCard, {
      clientX: 226,
      clientY: 270,
      pointerId: 4,
      pointerType: "mouse",
    })
    expect(frontCard.getAttribute("data-intent")).toBe("defer")

    fireEvent.pointerUp(frontCard, {
      clientX: 226,
      clientY: 270,
      pointerId: 4,
      pointerType: "mouse",
    })
    await act(settle)

    const cards = within(stage).getAllByRole("listitem")
    expect(cards[0].getAttribute("data-pr-id")).toBe("pr-215")
    expect(cards[4].getAttribute("data-pr-id")).toBe("pr-214")
    expect(cards[4].getAttribute("data-depth")).toBe("4")
  })

  test("Fan Out toggle pill and keyboard controls (ArrowDown, ArrowLeft, f, z) work cleanly", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    await act(settle)

    const fanOutRadio = screen.getByRole("radio", { name: "Fan Out" })
    const stackViewRadio = screen.getByRole("radio", { name: "Stack View" })
    const stage = screen.getByRole("list", { name: "Active Pull Request Stack" })

    await user.click(fanOutRadio)
    await act(settle)
    expect(stage.getAttribute("data-layout")).toBe("fan")
    expect(fanOutRadio.getAttribute("aria-checked")).toBe("true")

    await user.click(stackViewRadio)
    await act(settle)
    expect(stage.getAttribute("data-layout")).toBe("stack")

    const frontCard = within(stage).getByRole("listitem", {
      name: /PR #214 Fix token refresh race.*front card/,
    })
    frontCard.focus()

    await user.keyboard("f")
    await act(settle)
    expect(stage.getAttribute("data-layout")).toBe("fan")

    await user.keyboard("{ArrowDown}")
    await act(settle)
    expect(
      within(stage).getByRole("listitem", {
        name: /PR #215 Add PKCE verifier.*front card/,
      })
    ).toBeTruthy()

    await user.keyboard("{ArrowLeft}")
    await act(settle)
    expect(
      within(stage).queryByRole("listitem", {
        name: /PR #215 Add PKCE verifier/,
      })
    ).toBeNull()

    await user.keyboard("z")
    await act(settle)
    expect(
      within(stage).getByRole("listitem", {
        name: /PR #215 Add PKCE verifier.*front card/,
      })
    ).toBeTruthy()
  })

  test("agent.snapshot() exposes named controls, Agent Pre-Review surfaces #216, and Undo ONLY Agent preserves human reviews", async () => {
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

    const labels = components.map((entry) => entry.label)
    expect(labels).toContain("Stacked PR Deck")
    expect(labels).toContain("Deck Layout")
    expect(labels).toContain("Review #216 Migrate webhook signer")
    expect(labels).not.toContain("Agent: Pre-Review Safe PRs")

    const deckEntry = components.find(
      (entry) => entry.label === "Stacked PR Deck"
    )
    expect(deckEntry?.actions).toEqual(
      expect.arrayContaining([
        "bringToFront",
        "reviewPR",
        "setLayout",
        "undoReview",
      ])
    )

    const stage = screen.getByRole("list", { name: "Active Pull Request Stack" })

    const card215 = within(stage).getByRole("listitem", {
      name: /PR #215 Add PKCE verifier/,
    })
    await user.click(card215)
    await act(settle)
    await user.click(screen.getByRole("button", { name: "Approve Front PR" }))
    await act(settle)
    expect(
      within(stage).queryByRole("listitem", {
        name: /PR #215 Add PKCE verifier/,
      })
    ).toBeNull()

    await user.click(
      screen.getByRole("button", { name: "Agent: Pre-Review Safe PRs" })
    )
    await screen.findByText(/Agent approved 3 safe PRs/i)

    const frontSecurity = within(stage).getByRole("listitem", {
      name: /PR #216 Migrate webhook signer.*front card/,
    })
    expect(frontSecurity.getAttribute("data-depth")).toBe("0")
    expect(within(stage).getAllByRole("listitem")).toHaveLength(1)

    fireEvent.pointerDown(frontSecurity, {
      clientX: 300,
      clientY: 200,
      pointerId: 9,
      button: 0,
      pointerType: "mouse",
    })
    fireEvent.pointerMove(frontSecurity, {
      clientX: 160,
      clientY: 200,
      pointerId: 9,
      pointerType: "mouse",
    })
    expect(frontSecurity.getAttribute("data-intent")).toBe("changes")
    fireEvent.pointerUp(frontSecurity, {
      clientX: 160,
      clientY: 200,
      pointerId: 9,
      pointerType: "mouse",
    })
    await act(settle)

    expect(screen.getByText("All 5 Pull Requests Reviewed")).toBeTruthy()

    const undoAgentBtn = screen.getByRole("button", {
      name: /Undo ONLY Agent/,
    })
    await user.click(undoAgentBtn)
    await screen.findByText(/Reverted 3 agent reviews/i)

    const remainingIds = within(stage)
      .getAllByRole("listitem")
      .map((card) => card.getAttribute("data-pr-id"))
    expect(remainingIds).toEqual(
      expect.arrayContaining(["pr-214", "pr-217", "pr-218"])
    )
    expect(remainingIds).toHaveLength(3)
    expect(remainingIds).not.toContain("pr-215")
    expect(remainingIds).not.toContain("pr-216")

    const actResult = await agent.act({
      steps: [
        { ref: "Stacked PR Deck", action: "setLayout", args: ["fan"] },
        { ref: "Stacked PR Deck", action: "bringToFront", args: ["pr-218"] },
      ],
    })
    expect(actResult.ok, actResult.error?.message).toBe(true)
    expect(stage.getAttribute("data-layout")).toBe("fan")
    expect(
      within(stage).getByRole("listitem", {
        name: /PR #218 Update API changelog.*front card/,
      })
    ).toBeTruthy()
  })

  test("focus recovery moves focus to next front card on keyboard approve and lostpointercapture cleans up drag", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    await act(settle)

    const stage = screen.getByRole("list", { name: "Active Pull Request Stack" })
    const frontCard = within(stage).getByRole("listitem", {
      name: /PR #214 Fix token refresh race.*front card/,
    })

    fireEvent.pointerDown(frontCard, {
      clientX: 200,
      clientY: 200,
      pointerId: 11,
      button: 0,
      pointerType: "mouse",
    })
    fireEvent.pointerMove(frontCard, {
      clientX: 320,
      clientY: 200,
      pointerId: 11,
      pointerType: "mouse",
    })
    expect(frontCard.hasAttribute("data-dragging")).toBe(true)
    expect(frontCard.getAttribute("data-intent")).toBe("approve")

    fireEvent(frontCard, new Event("lostpointercapture"))
    expect(frontCard.hasAttribute("data-dragging")).toBe(false)
    expect(frontCard.getAttribute("data-intent")).toBeNull()
    expect(frontCard.style.getPropertyValue("--drag-x")).toBe("0px")

    frontCard.focus()
    expect(document.activeElement).toBe(frontCard)
    await user.keyboard("{ArrowRight}")
    await act(settle)

    const nextFront = within(stage).getByRole("listitem", {
      name: /PR #215 Add PKCE verifier.*front card/,
    })
    expect(document.activeElement).toBe(nextFront)
    expect(document.activeElement).not.toBe(document.body)
  })
})
