import {
  checkDirection,
  checkServer,
  mount,
  settle,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, test, vi } from "vitest"
import { Demo, meta } from "./index"
import { mergeZipper } from "./merge-zipper"

let allowConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || allowConfirm,
})

const PRIMITIVE_MARKUP = `
  <root aria-label="Test Merge Zipper">
    <hunk value="session-ttl">
      <track value="session-ttl">
        <zone id="session-ttl-current" hunk="session-ttl" target="current">Current</zone>
        <zone id="session-ttl-both" hunk="session-ttl" target="both">Both</zone>
        <zone id="session-ttl-incoming" hunk="session-ttl" target="incoming">Incoming</zone>
        <thumb value="session-ttl" aria-label="Hunk 1 zipper"></thumb>
      </track>
      <order-toggle id="session-ttl-order" hunk="session-ttl">Flip</order-toggle>
      <order-row id="session-ttl-row-cur" hunk="session-ttl" side="current">Current</order-row>
      <order-row id="session-ttl-row-inc" hunk="session-ttl" side="incoming">Incoming</order-row>
    </hunk>
    <hunk value="token-refresh-guard">
      <track value="token-refresh-guard">
        <zone id="token-refresh-guard-current" hunk="token-refresh-guard" target="current">Current</zone>
        <zone id="token-refresh-guard-both" hunk="token-refresh-guard" target="both">Both</zone>
        <zone id="token-refresh-guard-incoming" hunk="token-refresh-guard" target="incoming">Incoming</zone>
        <thumb value="token-refresh-guard" aria-label="Hunk 2 zipper"></thumb>
      </track>
    </hunk>
    <hunk value="error-telemetry">
      <track value="error-telemetry">
        <thumb value="error-telemetry" aria-label="Hunk 3 zipper"></thumb>
      </track>
    </hunk>
    <hunk value="export-surface">
      <track value="export-surface">
        <thumb value="export-surface" aria-label="Hunk 4 zipper"></thumb>
      </track>
    </hunk>
  </root>
`

function mockZipperRects() {
  return vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: HTMLElement) {
      const slot = this.getAttribute("data-slot")
      if (slot === "merge-zipper-track") {
        return new DOMRect(0, 0, 300, 72)
      }
      if (slot === "merge-zipper-order-row") {
        return new DOMRect(0, 0, 280, 34)
      }
      return new DOMRect(0, 0, 300, 40)
    })
}

afterEach(() => {
  allowConfirm = false
  vi.restoreAllMocks()
})

describe("mergeZipper primitive", () => {
  test("renders cleanly on server and supports LTR and RTL directions", async () => {
    checkServer(mergeZipper, {}, PRIMITIVE_MARKUP)
    await checkDirection(mergeZipper, {}, PRIMITIVE_MARKUP)
  })

  test("supports roving vertical focus across hunks and horizontal keyboard zipping", async () => {
    const view = mount(mergeZipper, {}, PRIMITIVE_MARKUP)
    try {
      const thumb1 = view.part("thumb", "session-ttl")!
      const thumb2 = view.part("thumb", "token-refresh-guard")!

      expect(thumb1.getAttribute("tabindex")).toBe("0")
      expect(thumb2.getAttribute("tabindex")).toBe("-1")

      await view.keys("Tab", "ArrowLeft")
      expect(view.state.sessionTtl).toBe("current")
      expect(thumb1.getAttribute("aria-valuenow")).toBe("0")
      expect(view.changes.at(-1)).toMatchObject({
        key: "sessionTtl",
        value: "current",
        reason: "arrow-key",
        source: "keyboard",
      })

      await view.keys("ArrowRight")
      expect(view.state.sessionTtl).toBe("both:current-first")
      expect(thumb1.getAttribute("aria-valuenow")).toBe("1")

      await view.keys("ArrowRight")
      expect(view.state.sessionTtl).toBe("incoming")
      expect(thumb1.getAttribute("aria-valuenow")).toBe("2")

      await view.keys("ArrowDown")
      expect(document.activeElement).toBe(thumb2)
      expect(thumb2.getAttribute("tabindex")).toBe("0")

      await view.keys("2")
      expect(view.state.tokenRefreshGuard).toBe("both:current-first")
      await view.keys("Home")
      expect(view.state.tokenRefreshGuard).toBe("current")
      await view.keys("End")
      expect(view.state.tokenRefreshGuard).toBe("incoming")
    } finally {
      view.unmount()
    }
  })

  test("api actions validate inputs, flip both order, resolve remaining semantically, and enforce full resolution on commit", () => {
    const view = mount(mergeZipper, {}, PRIMITIVE_MARKUP)
    try {
      expect(() =>
        view.api.resolveHunk("missing-hunk" as never, "current")
      ).toThrow(/Unknown hunk/)
      expect(() => view.api.commitMerge()).toThrow(/4 conflicts unresolved/)

      expect(view.api.resolveHunk("session-ttl", "both")).toBe(true)
      expect(view.state.sessionTtl).toBe("both:current-first")

      expect(view.api.setBothOrder("session-ttl", "incoming-first")).toBe(true)
      expect(view.state.sessionTtl).toBe("both:incoming-first")

      const resolved = view.api.semanticResolveRemaining()
      expect(resolved).toEqual([
        "token-refresh-guard",
        "error-telemetry",
        "export-surface",
      ])
      expect(view.state.sessionTtl).toBe("both:incoming-first")
      expect(view.state.tokenRefreshGuard).toBe("semantic")

      expect(view.api.commitMerge()).toBe(true)
      expect(view.state.committed).toBe(true)

      expect(view.api.resetConflicts()).toBe(true)
      expect(view.state.sessionTtl).toBe("unresolved")
      expect(view.state.committed).toBe(false)
    } finally {
      view.unmount()
    }
  })
})

describe("Demo X4: 3-Way Merge · Interactive Zipper", () => {
  test("exports required metadata and renders all 4 conflict hunks and live merged output", async () => {
    expect(meta.id).toBe("21-merge-zipper")
    expect(meta.number).toBe("X4")
    expect(meta.title).toBe("3-Way Merge · Interactive Zipper")
    expect(meta.inspiredBy).toBe("Kaleidoscope · Zed Diff · Teenage Engineering")
    expect(meta.uiSdkBehaviors).toEqual(
      expect.arrayContaining([
        "definePrimitive",
        "createRovingFocus",
        "createHistory",
        "undoSource",
        "stageChanges",
        "data-agent-confirm",
      ])
    )

    render(<Demo agent={sharedAgent} />)
    await act(settle)

    expect(screen.getByText("Hunk 1: Session TTL")).toBeTruthy()
    expect(screen.getByText("Hunk 2: Token Refresh Guard")).toBeTruthy()
    expect(screen.getByText("Hunk 3: Error Telemetry")).toBeTruthy()
    expect(screen.getByText("Hunk 4: Export Surface")).toBeTruthy()
    expect(screen.getByText("0 / 4 Resolved")).toBeTruthy()

    const outputPanel = screen.getByRole("complementary", {
      name: /Merged Output for auth-session\.ts/i,
    })
    expect(within(outputPanel).getByText(/<<<<<<< HEAD · Current \(Session TTL\)/)).toBeTruthy()
  })

  test("real pointer drag of zipper thumb slides smoothly via --zip-x across current -> both -> incoming and cancels cleanly on Escape", async () => {
    mockZipperRects()
    render(<Demo agent={sharedAgent} />)
    await act(settle)

    const thumb1 = screen.getByRole("slider", {
      name: "Hunk 1: Session TTL zipper slider",
    })
    const track1 = thumb1.closest('[data-slot="merge-zipper-track"]') as HTMLElement
    const outputPanel = screen.getByRole("complementary", {
      name: /Merged Output for auth-session\.ts/i,
    })

    fireEvent.pointerDown(thumb1, { pointerId: 1, button: 0, clientX: 150 })
    expect(track1.hasAttribute("data-dragging")).toBe(true)

    fireEvent.pointerMove(document, { pointerId: 1, clientX: 24 })
    expect(track1.style.getPropertyValue("--zip-x")).toBe("8.00%")
    expect(track1.getAttribute("data-drag-zone")).toBe("current")

    fireEvent.pointerUp(document, { pointerId: 1, clientX: 24 })
    expect(track1.hasAttribute("data-dragging")).toBe(false)
    expect(track1.style.getPropertyValue("--zip-x")).toBe("")
    expect(thumb1.getAttribute("aria-valuenow")).toBe("0")
    expect(thumb1.getAttribute("data-position")).toBe("current")
    expect(screen.getByText("1 / 4 Resolved")).toBeTruthy()
    expect(
      within(outputPanel).getByText(/export const SLIDING_EXTENSION_MS/)
    ).toBeTruthy()
    expect(
      within(outputPanel).queryByText(/export const REFRESH_LEEWAY_MS/)
    ).toBeNull()

    fireEvent.pointerDown(thumb1, { pointerId: 2, button: 0, clientX: 24 })
    fireEvent.pointerMove(document, { pointerId: 2, clientX: 150 })
    expect(track1.style.getPropertyValue("--zip-x")).toBe("50.00%")
    fireEvent.pointerUp(document, { pointerId: 2, clientX: 150 })

    expect(thumb1.getAttribute("data-position")).toBe("both")
    expect(
      screen.getByRole("button", { name: "Flip block order for Hunk 1: Session TTL" })
    ).toBeTruthy()

    fireEvent.pointerDown(thumb1, { pointerId: 3, button: 0, clientX: 150 })
    fireEvent.pointerMove(document, { pointerId: 3, clientX: 285 })
    expect(track1.style.getPropertyValue("--zip-x")).toBe("95.00%")
    fireEvent.pointerUp(document, { pointerId: 3, clientX: 285 })

    expect(thumb1.getAttribute("data-position")).toBe("incoming")
    expect(thumb1.getAttribute("aria-valuenow")).toBe("2")
    expect(
      within(outputPanel).getByText(/export const REFRESH_LEEWAY_MS/)
    ).toBeTruthy()
    expect(
      within(outputPanel).queryByText(/export const SLIDING_EXTENSION_MS/)
    ).toBeNull()

    fireEvent.pointerDown(thumb1, { pointerId: 4, button: 0, clientX: 285 })
    fireEvent.pointerMove(document, { pointerId: 4, clientX: 15 })
    expect(track1.hasAttribute("data-dragging")).toBe(true)
    fireEvent.keyDown(document, { key: "Escape" })
    expect(track1.hasAttribute("data-dragging")).toBe(false)
    expect(track1.style.getPropertyValue("--zip-x")).toBe("")
    expect(thumb1.getAttribute("data-position")).toBe("incoming")

    fireEvent.pointerDown(thumb1, { pointerId: 5, button: 0, clientX: 285 })
    fireEvent.pointerMove(document, { pointerId: 5, clientX: 15 })
    fireEvent.pointerCancel(document, { pointerId: 5 })
    expect(track1.hasAttribute("data-dragging")).toBe(false)
    expect(track1.style.getPropertyValue("--zip-x")).toBe("")
    expect(thumb1.getAttribute("data-position")).toBe("incoming")
  })

  test("flips block order in Both mode via button and vertical pointer drag, immediately reordering Merged Output", async () => {
    const user = userEvent.setup()
    mockZipperRects()
    render(<Demo agent={sharedAgent} />)
    await act(settle)

    const bothBtn = screen.getByRole("button", {
      name: "Hunk 1: Session TTL: choose Both",
    })
    await user.click(bothBtn)

    const outputPanel = screen.getByRole("complementary", {
      name: /Merged Output for auth-session\.ts/i,
    })
    const getCodeText = () => outputPanel.textContent ?? ""

    expect(getCodeText().indexOf("SLIDING_EXTENSION_MS")).toBeGreaterThan(-1)
    expect(getCodeText().indexOf("REFRESH_LEEWAY_MS")).toBeGreaterThan(-1)
    expect(getCodeText().indexOf("SLIDING_EXTENSION_MS")).toBeLessThan(
      getCodeText().indexOf("REFRESH_LEEWAY_MS")
    )

    const flipBtn = screen.getByRole("button", {
      name: "Flip block order for Hunk 1: Session TTL",
    })
    expect(flipBtn.textContent).toContain("Current first")

    await user.click(flipBtn)
    expect(flipBtn.textContent).toContain("Incoming first")
    expect(getCodeText().indexOf("REFRESH_LEEWAY_MS")).toBeLessThan(
      getCodeText().indexOf("SLIDING_EXTENSION_MS")
    )

    const topOrderRow = document.querySelector(
      '[data-slot="merge-zipper-order-row"][data-hunk="session-ttl"][data-rank="first"]'
    ) as HTMLElement
    expect(topOrderRow).toBeTruthy()
    expect(topOrderRow.getAttribute("data-side")).toBe("incoming")

    fireEvent.pointerDown(topOrderRow, { pointerId: 9, button: 0, clientY: 100 })
    fireEvent.pointerMove(document, { pointerId: 9, clientY: 128 })
    expect(topOrderRow.style.getPropertyValue("--row-drag-y")).toBe("28px")
    fireEvent.pointerUp(document, { pointerId: 9, clientY: 128 })

    expect(topOrderRow.style.getPropertyValue("--row-drag-y")).toBe("")
    expect(flipBtn.textContent).toContain("Current first")
    expect(getCodeText().indexOf("SLIDING_EXTENSION_MS")).toBeLessThan(
      getCodeText().indexOf("REFRESH_LEEWAY_MS")
    )
  })

  test("keyboard navigation moves between hunks and zips choices cleanly", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)
    await act(settle)

    const thumb1 = screen.getByRole("slider", {
      name: "Hunk 1: Session TTL zipper slider",
    })
    const thumb2 = screen.getByRole("slider", {
      name: "Hunk 2: Token Refresh Guard zipper slider",
    })

    thumb1.focus()
    await user.keyboard("1")
    expect(thumb1.getAttribute("data-position")).toBe("current")

    await user.keyboard("{ArrowRight}")
    expect(thumb1.getAttribute("data-position")).toBe("both")

    await user.keyboard("{ArrowDown}")
    expect(document.activeElement).toBe(thumb2)

    await user.keyboard("3")
    expect(thumb2.getAttribute("data-position")).toBe("incoming")
    expect(screen.getByText("2 / 4 Resolved")).toBeTruthy()
  })

  test("agent snapshot names every control, stages semantic merges via stageChanges, supports undoSource('agent'), and enforces data-agent-confirm", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)
    await act(settle)

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    expect(labels).toContain("3-Way Merge Zipper")
    expect(labels).toContain("Merge Resolution Progress")
    expect(labels).toContain("Reset Conflicts")
    expect(labels).toContain("Commit Merge")

    const zipperEntry = components.find(
      (entry) => entry.label === "3-Way Merge Zipper"
    )!
    expect(zipperEntry.actions).toEqual(
      expect.arrayContaining([
        "resolveHunk",
        "setBothOrder",
        "semanticResolveRemaining",
        "commitMerge",
        "resetConflicts",
      ])
    )
    const commitEntry = components.find((entry) => entry.label === "Commit Merge")!
    expect(commitEntry.confirm).toBe(
      "Commit resolved auth-session.ts merge to branch?"
    )

    await user.click(
      screen.getByRole("button", { name: "Hunk 1: Session TTL: choose Current" })
    )
    expect(screen.getByText("1 / 4 Resolved")).toBeTruthy()

    const stageBtn = screen.getByRole("button", {
      name: /Agent: Semantic Resolve Remaining/i,
    })
    await user.click(stageBtn)

    await waitFor(() => {
      expect(screen.getByText("4 / 4 Resolved")).toBeTruthy()
      expect(
        screen.getByRole("button", { name: "Commit AI Merge" })
      ).toBeTruthy()
      expect(screen.getByRole("button", { name: "Discard" })).toBeTruthy()
    })

    const stagedRows = document.querySelectorAll(
      '.mz-code-row[data-origin="semantic"][data-staged="true"]'
    )
    expect(stagedRows.length).toBeGreaterThan(0)

    await user.click(screen.getByRole("button", { name: "Discard" }))
    await waitFor(() => {
      expect(screen.getByText("1 / 4 Resolved")).toBeTruthy()
      expect(screen.queryByRole("button", { name: "Discard" })).toBeNull()
    })
    expect(
      screen
        .getByRole("slider", { name: "Hunk 1: Session TTL zipper slider" })
        .getAttribute("data-position")
    ).toBe("current")
    expect(
      screen
        .getByRole("slider", {
          name: "Hunk 2: Token Refresh Guard zipper slider",
        })
        .getAttribute("data-position")
    ).toBe("unresolved")

    await user.click(stageBtn)
    await waitFor(() => {
      expect(screen.getByText("4 / 4 Resolved")).toBeTruthy()
      expect(
        screen.getByRole("button", { name: "Commit AI Merge" })
      ).toBeTruthy()
    })
    await user.click(screen.getByRole("button", { name: "Commit AI Merge" }))
    expect(screen.queryByRole("button", { name: "Discard" })).toBeNull()
    expect(screen.getByText("4 / 4 Resolved")).toBeTruthy()

    await user.click(
      screen.getByRole("button", {
        name: "Hunk 4: Export Surface: choose Incoming",
      })
    )
    const undoAgentBtn = await screen.findByRole("button", {
      name: /Undo ONLY Agent \(2\)/i,
    })
    await user.click(undoAgentBtn)

    await waitFor(() => {
      expect(screen.getByText("2 / 4 Resolved")).toBeTruthy()
    })
    expect(
      screen
        .getByRole("slider", { name: "Hunk 1: Session TTL zipper slider" })
        .getAttribute("data-position")
    ).toBe("current")
    expect(
      screen
        .getByRole("slider", {
          name: "Hunk 2: Token Refresh Guard zipper slider",
        })
        .getAttribute("data-position")
    ).toBe("unresolved")
    expect(
      screen
        .getByRole("slider", { name: "Hunk 3: Error Telemetry zipper slider" })
        .getAttribute("data-position")
    ).toBe("unresolved")
    expect(
      screen
        .getByRole("slider", { name: "Hunk 4: Export Surface zipper slider" })
        .getAttribute("data-position")
    ).toBe("incoming")

    const resolveRes = await sharedAgent.act({
      steps: [
        { ref: "3-Way Merge Zipper", action: "semanticResolveRemaining" },
      ],
    })
    expect(resolveRes.ok, resolveRes.error?.message).toBe(true)
    expect(screen.getByText("4 / 4 Resolved")).toBeTruthy()

    allowConfirm = false
    const denied = await sharedAgent.act({
      steps: [{ ref: "Commit Merge", action: "press" }],
    })
    expect(denied.ok).toBe(false)
    expect(screen.queryByText("Merge Committed")).toBeNull()

    allowConfirm = true
    const approved = await sharedAgent.act({
      steps: [{ ref: "Commit Merge", action: "press" }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(screen.getByText("Merge Committed")).toBeTruthy()
  })
})
