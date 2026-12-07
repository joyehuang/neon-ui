import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { describe, expect, test, vi } from "vitest"
import { CANONICAL_STACK_ORDER, PR_LAYERS, evaluateStackOrder } from "./data"
import { Demo, meta } from "./index"
import { prDock } from "./pr-dock"

let approveConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const PRIMITIVE_MARKUP = `
  <root aria-label="PR Stack Dock">
    <item value="pr-401">#401 token-schema</item>
    <item value="pr-402">#402 rate-limiter</item>
    <item value="pr-403">#403 middleware</item>
    <item value="pr-404">#404 telemetry</item>
    <item value="pr-405">#405 canary-rollout</item>
  </root>
`

function mockHorizontalPillRects(items: Element[], root?: Element | null) {
  if (root) {
    vi.spyOn(root, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 500, 680, 72)
    )
  }
  items.forEach((el, idx) => {
    vi.spyOn(el, "getBoundingClientRect").mockReturnValue(
      new DOMRect(12 + idx * 132, 508, 124, 56)
    )
  })
}

describe("prDock primitive", () => {
  test("horizontal roving focus, Home/End, Enter select, Space reorder, Escape cancel, and undo/redo", async () => {
    const view = mount(prDock, {}, PRIMITIVE_MARKUP)
    try {
      const items = Array.from(view.root.querySelectorAll('[role="option"]'))
      expect(items).toHaveLength(5)
      expect(
        items.filter((el) => el.getAttribute("tabindex") === "0")
      ).toHaveLength(1)
      expect(view.part("item", "pr-402")?.getAttribute("aria-selected")).toBe("true")
      expect(view.part("item", "pr-402")?.getAttribute("tabindex")).toBe("0")

      await view.keys("Tab")
      expect(document.activeElement).toBe(view.part("item", "pr-402"))

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("item", "pr-403"))

      await view.keys("Enter")
      expect(view.state.activePr).toBe("pr-403")
      expect(view.part("item", "pr-403")?.getAttribute("aria-selected")).toBe("true")

      await view.keys("Space")
      expect(view.root.hasAttribute("data-reordering")).toBe(true)
      expect(view.part("item", "pr-403")?.hasAttribute("data-grabbed")).toBe(true)

      await view.keys("ArrowLeft")
      await view.keys("Escape")
      expect(view.root.hasAttribute("data-reordering")).toBe(false)
      expect(view.state.order).toEqual([...CANONICAL_STACK_ORDER])

      await view.keys("Space", "ArrowLeft", "Space")
      expect(view.state.order).toEqual([
        "pr-401",
        "pr-403",
        "pr-402",
        "pr-404",
        "pr-405",
      ])
      expect(view.root.hasAttribute("data-conflicted")).toBe(true)
      expect(view.part("item", "pr-403")?.hasAttribute("data-conflicted")).toBe(true)
      expect(view.state.canUndo).toBe(true)

      await view.keys("Control+z")
      expect(view.state.order).toEqual([...CANONICAL_STACK_ORDER])
      expect(view.root.hasAttribute("data-conflicted")).toBe(false)
      expect(view.state.canRedo).toBe(true)

      await view.keys("Control+Shift+z")
      expect(view.state.order).toEqual([
        "pr-401",
        "pr-403",
        "pr-402",
        "pr-404",
        "pr-405",
      ])
      expect(view.root.hasAttribute("data-conflicted")).toBe(true)

      await view.keys("Home")
      expect(document.activeElement).toBe(view.part("item", "pr-401"))
      await view.keys("End")
      expect(document.activeElement).toBe(view.part("item", "pr-405"))
    } finally {
      view.unmount()
    }
  })

  test("proximity magnification writes --dock-scale on hover and resets on pointerleave", () => {
    const view = mount(prDock, { maxScale: 1.2, magnificationRadius: 190 }, PRIMITIVE_MARKUP)
    try {
      const items = PR_LAYERS.map((pr) => view.part("item", pr.id)!)
      mockHorizontalPillRects(items, view.root)

      view.root.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: 206,
          pointerType: "mouse",
          bubbles: true,
        })
      )
      expect(view.root.hasAttribute("data-magnifying")).toBe(true)
      expect(Number(items[1].style.getPropertyValue("--dock-scale"))).toBeCloseTo(1.2, 2)
      expect(Number(items[2].style.getPropertyValue("--dock-scale"))).toBeGreaterThan(1)
      expect(Number(items[4].style.getPropertyValue("--dock-scale"))).toBe(1)

      view.root.dispatchEvent(new PointerEvent("pointerleave", { bubbles: true }))
      expect(view.root.hasAttribute("data-magnifying")).toBe(false)
      expect(items[1].style.getPropertyValue("--dock-scale")).toBe("1")
      expect(items[1].style.getPropertyValue("--dock-lift")).toBe("0px")
    } finally {
      view.unmount()
    }
  })

  test("horizontal pointer drag respects 5px threshold, cleans up on cancel/Escape/lostpointercapture, and reorders on drop", () => {
    const view = mount(prDock, {}, PRIMITIVE_MARKUP)
    try {
      const items = PR_LAYERS.map((pr) => view.part("item", pr.id)!)
      mockHorizontalPillRects(items, view.root)
      const pr403 = view.part("item", "pr-403")!
      const pr402 = view.part("item", "pr-402")!

      pr403.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 7,
          clientX: 338,
          clientY: 530,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 7,
          clientX: 335,
          clientY: 530,
          bubbles: true,
        })
      )
      expect(pr403.hasAttribute("data-dragging")).toBe(false)
      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 7,
          clientX: 335,
          clientY: 530,
          bubbles: true,
        })
      )
      expect(view.state.order).toEqual([...CANONICAL_STACK_ORDER])

      pr403.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 8,
          clientX: 338,
          clientY: 530,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 8,
          clientX: 160,
          clientY: 530,
          bubbles: true,
        })
      )
      expect(pr403.hasAttribute("data-dragging")).toBe(true)
      expect(pr403.style.getPropertyValue("--drag-x")).toBe("-178.0px")
      expect(pr402.hasAttribute("data-drop-before")).toBe(true)

      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
      expect(pr403.hasAttribute("data-dragging")).toBe(false)
      expect(pr403.style.getPropertyValue("--drag-x")).toBe("0px")
      expect(view.state.order).toEqual([...CANONICAL_STACK_ORDER])

      pr403.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 9,
          clientX: 338,
          clientY: 530,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 9,
          clientX: 150,
          clientY: 530,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointercancel", {
          pointerId: 9,
          clientX: 150,
          clientY: 530,
          bubbles: true,
        })
      )
      expect(pr403.hasAttribute("data-dragging")).toBe(false)
      expect(view.state.order).toEqual([...CANONICAL_STACK_ORDER])

      pr403.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 10,
          clientX: 338,
          clientY: 530,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 10,
          clientX: 150,
          clientY: 530,
          bubbles: true,
        })
      )
      pr403.dispatchEvent(new Event("lostpointercapture"))
      expect(pr403.hasAttribute("data-dragging")).toBe(false)
      expect(view.state.order).toEqual([...CANONICAL_STACK_ORDER])

      pr403.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 11,
          clientX: 338,
          clientY: 530,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 11,
          clientX: 150,
          clientY: 530,
          bubbles: true,
        })
      )
      window.dispatchEvent(
        new PointerEvent("pointerup", {
          pointerId: 11,
          clientX: 150,
          clientY: 530,
          bubbles: true,
        })
      )
      expect(view.state.order).toEqual([
        "pr-401",
        "pr-403",
        "pr-402",
        "pr-404",
        "pr-405",
      ])
      expect(view.state.activePr).toBe("pr-403")
      expect(view.changes.some((c) => c.key === "order" && c.reason === "drag")).toBe(
        true
      )
    } finally {
      view.unmount()
    }
  })

  test("validates unknown PR refs and blocks shipping with conflicts", () => {
    const view = mount(prDock, {}, PRIMITIVE_MARKUP)
    try {
      expect(() => view.api.selectPR("#999")).toThrow('Unknown PR "#999"')
      expect(() => view.api.reorderStack("#403", 99)).toThrow("Target index 99")

      view.api.reorderStack("#403", 0)
      expect(evaluateStackOrder(view.state.order).isClean).toBe(false)
      expect(() => view.api.shipStack()).toThrow(/unresolved conflict/i)

      expect(view.api.resolveConflict()).toBe(true)
      expect(view.state.order).toEqual([...CANONICAL_STACK_ORDER])
      expect(view.api.shipStack()).toBe(true)
      expect(view.state.shipped).toBe(true)
    } finally {
      view.unmount()
    }
  })

  test("renders on server and mirrors horizontal arrows in RTL", async () => {
    const html = checkServer(prDock, {}, PRIMITIVE_MARKUP)
    expect(html).toContain('role="listbox"')
    expect(html).toContain('role="option"')
    expect(html).toContain('aria-orientation="horizontal"')
    expect(html).toContain('aria-selected="true"')

    await checkDirection(prDock, {}, PRIMITIVE_MARKUP)
  })
})

describe("Demo S4: Stacked PR · Floating Stack Bar", () => {
  test("exports meta contract, renders initial #402 diff studio, and names every control in agent.snapshot()", () => {
    expect(meta.id).toBe("14-pr-dock")
    expect(meta.number).toBe("S4")
    expect(meta.title).toBe("Stacked PR · Floating Stack Bar")
    expect(meta.inspiredBy).toBe("Cursor ADE · Zed · macOS Dock")

    render(<Demo agent={sharedAgent} />)

    expect(screen.getByText("Stack 2/5")).toBeTruthy()
    expect(screen.getByText("#402 feat/rate-limiter")).toBeTruthy()
    expect(screen.getByText("+38")).toBeTruthy()
    expect(screen.getByText("-9")).toBeTruthy()
    expect(screen.getByText("src/edge/rate-limiter.ts")).toBeTruthy()
    expect(screen.getAllByText(/SlidingWindowLimiter/).length).toBeGreaterThanOrEqual(1)

    const dock = screen.getByRole("listbox", { name: "PR Stack Dock" })
    const options = within(dock).getAllByRole("option")
    expect(options).toHaveLength(5)
    expect(options[1].getAttribute("aria-selected")).toBe("true")

    const visible = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of visible) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} is missing an accessible label`
      ).toBeTruthy()
    }

    const labels = visible.map((entry) => entry.label)
    for (const expected of [
      "PR Stack Dock",
      "Undo stack change",
      "Redo stack change",
      "Agent: Auto-Fix Conflicts",
      "Ship Stack",
    ]) {
      expect(labels, `${expected} missing from snapshot`).toContain(expected)
    }

    const dockEntry = visible.find((entry) => entry.label === "PR Stack Dock")
    expect(dockEntry?.actions).toEqual([
      "selectPR",
      "reorderStack",
      "resolveConflict",
      "shipStack",
    ])
    expect(dockEntry?.items).toHaveLength(5)

    const shipEntry = visible.find((entry) => entry.label === "Ship Stack")
    expect(shipEntry?.confirm).toBe(
      "Push and merge all 5 stacked PRs to main?"
    )
  })

  test("clicking PR pills cleanly switches the active unified code diff", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const dock = screen.getByRole("listbox", { name: "PR Stack Dock" })
    const options = within(dock).getAllByRole("option")

    await user.click(options[2])
    expect(screen.getByText("Stack 3/5")).toBeTruthy()
    expect(screen.getByText("#403 feat/edge-middleware")).toBeTruthy()
    expect(screen.getByText("src/edge/middleware.ts")).toBeTruthy()
    expect(
      screen.getAllByText(/createEdgeRateLimitMiddleware/).length
    ).toBeGreaterThanOrEqual(1)

    await user.click(options[4])
    expect(screen.getByText("Stack 5/5")).toBeTruthy()
    expect(screen.getByText("#405 feat/canary-rollout")).toBeTruthy()
    expect(screen.getByText("src/edge/canary-config.ts")).toBeTruthy()
  })

  test("real horizontal pointer drag reorders PR stack, triggers live red conflict hunk, and resolves via agent.act() to emerald resolved", async () => {
    const { container } = render(<Demo agent={sharedAgent} />)

    const dock = screen.getByRole("listbox", { name: "PR Stack Dock" })
    const options = within(dock).getAllByRole("option")
    mockHorizontalPillRects(options, dock)

    const pr403 = options[2]
    expect(pr403.getAttribute("data-pr")).toBe("pr-403")

    act(() => {
      fireEvent(
        pr403,
        new PointerEvent("pointerdown", {
          button: 0,
          pointerId: 42,
          clientX: 338,
          clientY: 530,
          bubbles: true,
        })
      )
      fireEvent(
        window,
        new PointerEvent("pointermove", {
          pointerId: 42,
          clientX: 148,
          clientY: 530,
          bubbles: true,
        })
      )
    })

    expect(pr403.hasAttribute("data-dragging")).toBe(true)
    expect(options[1].hasAttribute("data-drop-before")).toBe(true)

    act(() => {
      fireEvent(
        window,
        new PointerEvent("pointerup", {
          pointerId: 42,
          clientX: 148,
          clientY: 530,
          bubbles: true,
        })
      )
    })

    await waitFor(() => {
      const reordered = within(dock).getAllByRole("option")
      expect(reordered[1].getAttribute("data-pr")).toBe("pr-403")
      expect(reordered[2].getAttribute("data-pr")).toBe("pr-402")
    })

    const conflictHunk = container.querySelector(
      '[data-hunk-state="conflict"]'
    )
    expect(conflictHunk).toBeTruthy()
    expect(screen.getByText("CONFLICT")).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "Resolve with Agent" })
    ).toBeTruthy()

    const resolveResult = await sharedAgent.act({
      steps: [{ ref: "PR Stack Dock", action: "resolveConflict" }],
    })
    expect(resolveResult.ok, resolveResult.error?.message).toBe(true)

    await waitFor(() => {
      expect(container.querySelector('[data-hunk-state="conflict"]')).toBeNull()
      expect(
        container.querySelector('[data-hunk-state="resolved"]')
      ).toBeTruthy()
      const restored = within(dock).getAllByRole("option")
      expect(restored.map((el) => el.getAttribute("data-pr"))).toEqual([
        ...CANONICAL_STACK_ORDER,
      ])
    })
    expect(screen.getByText("RESOLVED BY AGENT")).toBeTruthy()
  })

  test("keyboard navigation moves focus, switches diffs, and reorders with Space + Arrows + Undo", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const dock = screen.getByRole("listbox", { name: "PR Stack Dock" })
    const pr402 = within(dock).getAllByRole("option")[1]
    pr402.focus()

    await user.keyboard("{ArrowRight}{Enter}")
    expect(screen.getByText("#403 feat/edge-middleware")).toBeTruthy()

    await user.keyboard(" {ArrowLeft} ")
    await waitFor(() => {
      expect(screen.getByText("CONFLICT")).toBeTruthy()
    })

    const undoBtn = screen.getByRole("button", { name: "Undo stack change" })
    expect(undoBtn.getAttribute("aria-disabled")).toBeNull()
    await user.click(undoBtn)

    await waitFor(() => {
      expect(screen.queryByText("CONFLICT")).toBeNull()
    })
  })

  test("data-agent-confirm gates Ship Stack until human approves", async () => {
    approveConfirm = false
    render(<Demo agent={sharedAgent} />)

    const refused = await sharedAgent.act({
      steps: [{ ref: "Ship Stack", action: "press" }],
    })
    expect(refused.ok).toBe(false)
    expect(refused.error?.message).toMatch(/said no|Needs a person/i)
    expect(screen.queryByText("Stack merged to main")).toBeNull()

    approveConfirm = true
    const approved = await sharedAgent.act({
      steps: [{ ref: "Ship Stack", action: "press" }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)

    await waitFor(() => {
      expect(screen.getByText("Stack merged to main")).toBeTruthy()
    })

    const user = userEvent.setup()
    await user.click(screen.getByRole("button", { name: "Reset Stack" }))
    expect(screen.queryByText("Stack merged to main")).toBeNull()
  })

  test("Agent: Auto-Fix Conflicts and Resolve with Agent buttons resolve conflicts in 1 agent.act() call", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={sharedAgent} />)

    const reorderResult = await sharedAgent.act({
      steps: [
        { ref: "PR Stack Dock", action: "reorderStack", args: ["#404", 1] },
      ],
    })
    expect(reorderResult.ok, reorderResult.error?.message).toBe(true)

    await waitFor(() => {
      expect(container.querySelector('[data-hunk-state="conflict"]')).toBeTruthy()
    })

    await user.click(screen.getByRole("button", { name: "Resolve with Agent" }))

    await waitFor(() => {
      expect(container.querySelector('[data-hunk-state="conflict"]')).toBeNull()
      expect(container.querySelector('[data-hunk-state="resolved"]')).toBeTruthy()
    })

    const selectResult = await sharedAgent.act({
      steps: [{ ref: "PR Stack Dock", action: "selectPR", args: ["#401"] }],
    })
    expect(selectResult.ok, selectResult.error?.message).toBe(true)
    await waitFor(() => {
      expect(screen.getByText("#401 feat/token-schema")).toBeTruthy()
    })
  })

  test("renders cleanly without an external agent prop", () => {
    render(<Demo />)
    expect(screen.getByRole("listbox", { name: "PR Stack Dock" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Ship Stack" })).toBeTruthy()
  })
})
