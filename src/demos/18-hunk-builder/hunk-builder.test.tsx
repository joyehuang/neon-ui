import {
  checkDirection,
  checkServer,
  mount,
  settle,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { stageChanges } from "@ui-sdk/react/history"
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, test, vi } from "vitest"
import { INITIAL_LISTS, SMART_SORT_PLAN } from "./data"
import { hunkBuilder } from "./hunk-builder"
import { Demo, meta } from "./index"

const agent = createAgent()

const PRIMITIVE_MARKUP = `
  <root aria-label="Test Hunk Builder">
    <tray value="unstaged">
      <bucket value="unstaged" aria-label="Unstaged Hunks">
        <hunk value="hunk-auth" bucket="unstaged" index="0" aria-label="auth.ts">auth.ts</hunk>
        <hunk value="hunk-focus" bucket="unstaged" index="1" aria-label="focus.css">focus.css</hunk>
      </bucket>
    </tray>
    <tray value="feat-oauth">
      <bucket value="feat-oauth" aria-label="feat: oauth pkce"></bucket>
    </tray>
    <tray value="fix-focus">
      <bucket value="fix-focus" aria-label="fix: focus ring"></bucket>
    </tray>
    <tray value="chore-cleanup">
      <bucket value="chore-cleanup" aria-label="chore: cleanup"></bucket>
    </tray>
    <ghost></ghost>
  </root>
`

function mockBucketRects() {
  return vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: HTMLElement) {
      const bucketId = this.getAttribute("data-bucket-id")
      if (bucketId === "unstaged") return new DOMRect(0, 0, 420, 760)
      if (bucketId === "feat-oauth") return new DOMRect(460, 0, 440, 220)
      if (bucketId === "fix-focus") return new DOMRect(460, 240, 440, 220)
      if (bucketId === "chore-cleanup") return new DOMRect(460, 480, 440, 220)
      if (this.hasAttribute("data-hunk-id")) {
        return new DOMRect(20, 40, 380, 96)
      }
      return new DOMRect(0, 0, 120, 36)
    })
}

function dragCardTo(
  card: HTMLElement,
  from: { x: number; y: number },
  to: { x: number; y: number },
  options: { pointerId?: number; cancelWith?: "escape" | "cancel" | "lostcapture" } = {}
) {
  const pointerId = options.pointerId ?? 7
  fireEvent.pointerDown(card, {
    pointerId,
    pointerType: "mouse",
    button: 0,
    clientX: from.x,
    clientY: from.y,
  })
  fireEvent.pointerMove(window, {
    pointerId,
    pointerType: "mouse",
    clientX: from.x + 12,
    clientY: from.y + 4,
  })
  fireEvent.pointerMove(window, {
    pointerId,
    pointerType: "mouse",
    clientX: to.x,
    clientY: to.y,
  })
  if (options.cancelWith === "escape") {
    fireEvent.keyDown(window, { key: "Escape" })
    return
  }
  if (options.cancelWith === "cancel") {
    fireEvent.pointerCancel(window, { pointerId, pointerType: "mouse" })
    return
  }
  if (options.cancelWith === "lostcapture") {
    fireEvent(card, new Event("lostpointercapture"))
    return
  }
  fireEvent.pointerUp(window, {
    pointerId,
    pointerType: "mouse",
    clientX: to.x,
    clientY: to.y,
  })
}

describe("hunkBuilder primitive", () => {
  test("renders cleanly on the server and supports LTR/RTL directions", async () => {
    const initial = {
      unstaged: ["hunk-auth", "hunk-focus"],
      "feat-oauth": [],
      "fix-focus": [],
      "chore-cleanup": [],
    }
    checkServer(hunkBuilder, { defaultValue: initial }, PRIMITIVE_MARKUP)
    await checkDirection(hunkBuilder, { defaultValue: initial }, PRIMITIVE_MARKUP)
  })

  test("keyboard Space + Arrows transfers hunks between buckets with Enter drop, Escape cancel, and live announcements", async () => {
    const view = mount(
      hunkBuilder,
      {
        defaultValue: {
          unstaged: ["hunk-auth", "hunk-focus"],
          "feat-oauth": [],
          "fix-focus": [],
          "chore-cleanup": [],
        },
      },
      PRIMITIVE_MARKUP
    )

    try {
      const authHunk = view.part("hunk", "hunk-auth")!
      const focusHunk = view.part("hunk", "hunk-focus")!
      expect(authHunk.getAttribute("tabindex")).toBe("0")
      expect(focusHunk.getAttribute("tabindex")).toBe("-1")

      await view.keys("Tab", "ArrowDown")
      expect(document.activeElement).toBe(focusHunk)
      await view.keys("ArrowUp")
      expect(document.activeElement).toBe(authHunk)

      await view.keys("Space", "ArrowRight")
      expect(authHunk.hasAttribute("data-moving")).toBe(true)
      expect(view.part("tray", "feat-oauth")?.hasAttribute("data-drop-active")).toBe(
        true
      )
      await view.keys("Escape")
      expect(view.state.value.unstaged).toContain("hunk-auth")
      expect(view.changes).toHaveLength(0)

      await view.keys("Space", "ArrowRight", "Enter")
      expect(view.state.value["feat-oauth"]).toContain("hunk-auth")
      expect(view.state.value.unstaged).not.toContain("hunk-auth")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "move-key",
        source: "keyboard",
      })
      expect(view.announced.length).toBeGreaterThan(0)
    } finally {
      view.unmount()
    }
  })

  test("API validates inputs and supports moveHunk, smartSort, commitBucket, and resetAll", () => {
    const view = mount(
      hunkBuilder,
      { defaultValue: INITIAL_LISTS },
      PRIMITIVE_MARKUP
    )

    try {
      expect(() => view.api.moveHunk("hunk-auth", "bad-bucket")).toThrow(
        /No bucket/
      )
      expect(() => view.api.moveHunk("missing-hunk", "feat-oauth")).toThrow(
        /Unknown hunk/
      )
      expect(() => view.api.commitBucket("feat-oauth")).toThrow(/no hunks/)
      expect(() => view.api.commitBucket("unstaged")).toThrow(/Cannot commit/)

      expect(view.api.smartSort()).toBe(true)
      expect(view.state.value.unstaged).toEqual([])
      expect(view.state.value["feat-oauth"]).toEqual([
        "hunk-auth",
        "hunk-pkce",
        "hunk-router",
      ])
      expect(view.state.value["fix-focus"]).toEqual([
        "hunk-focus",
        "hunk-button",
      ])
      expect(view.state.value["chore-cleanup"]).toEqual([
        "hunk-deps",
        "hunk-readme",
      ])

      expect(view.api.commitBucket("feat-oauth")).toBe(true)
      expect(view.state.value["feat-oauth"]).toEqual([])
      expect(view.state.committed).toHaveLength(1)
      expect(view.state.committed[0]).toMatchObject({
        bucketId: "feat-oauth",
        subject: "feat: oauth pkce",
        additions: 51,
        deletions: 6,
      })

      expect(view.api.resetAll()).toBe(true)
      expect(view.state.value.unstaged).toHaveLength(7)
      expect(view.state.committed).toHaveLength(0)
    } finally {
      view.unmount()
    }
  })
})

describe("Demo X1: Git Hunk Commit Builder", () => {
  test("exports required metadata and renders all 7 unstaged diff hunks and 3 virtual commit baskets", async () => {
    expect(meta.id).toBe("18-hunk-builder")
    expect(meta.number).toBe("X1")
    expect(meta.title).toBe("Git Hunk · Commit Builder")
    expect(meta.inspiredBy).toBe("GitButler · Tower · Linear")
    expect(meta.uiSdkBehaviors).toEqual(
      expect.arrayContaining([
        "definePrimitive",
        "createTransfer",
        "createRovingFocus",
        "createHistory",
        "stageChanges",
        "undoSource",
      ])
    )

    render(<Demo agent={agent} />)
    await act(settle)

    const unstagedList = screen.getByRole("list", { name: "Unstaged Hunks" })
    const hunks = within(unstagedList).getAllByRole("listitem")
    expect(hunks).toHaveLength(7)

    for (const file of [
      "auth.ts",
      "pkce.ts",
      "focus.css",
      "router.ts",
      "deps.json",
      "Button.tsx",
      "README.md",
    ]) {
      expect(
        within(unstagedList).getByRole("listitem", {
          name: new RegExp(file.replace(".", "\\.")),
        })
      ).toBeTruthy()
    }

    expect(screen.getByRole("list", { name: "feat: oauth pkce" })).toBeTruthy()
    expect(screen.getByRole("list", { name: "fix: focus ring" })).toBeTruthy()
    expect(screen.getByRole("list", { name: "chore: cleanup" })).toBeTruthy()
  })

  test("real pointer drag moves a hunk from Unstaged into a Commit basket, highlights drop target with floating ghost, and drags back to Unstaged", async () => {
    const rectSpy = mockBucketRects()
    try {
      render(<Demo agent={agent} />)
      await act(settle)

      const unstagedList = screen.getByRole("list", { name: "Unstaged Hunks" })
      const oauthList = screen.getByRole("list", { name: "feat: oauth pkce" })
      const authCard = within(unstagedList).getByRole("listitem", {
        name: /auth\.ts/,
      })
      const oauthTray = document.querySelector<HTMLElement>(
        '[data-bucket-id="feat-oauth"]'
      )!
      const unstagedTray = document.querySelector<HTMLElement>(
        '[data-bucket-id="unstaged"]'
      )!
      const ghostEl = document.querySelector<HTMLElement>(".hb-drag-ghost")!

      fireEvent.pointerDown(authCard, {
        pointerId: 1,
        pointerType: "mouse",
        button: 0,
        clientX: 120,
        clientY: 80,
      })
      fireEvent.pointerMove(window, {
        pointerId: 1,
        pointerType: "mouse",
        clientX: 122,
        clientY: 82,
      })
      expect(ghostEl.getAttribute("data-active")).toBe("false")
      fireEvent.pointerUp(window, {
        pointerId: 1,
        pointerType: "mouse",
        clientX: 122,
        clientY: 82,
      })
      expect(within(unstagedList).getByRole("listitem", { name: /auth\.ts/ })).toBeTruthy()

      fireEvent.pointerDown(authCard, {
        pointerId: 2,
        pointerType: "mouse",
        button: 0,
        clientX: 120,
        clientY: 80,
      })
      fireEvent.pointerMove(window, {
        pointerId: 2,
        pointerType: "mouse",
        clientX: 600,
        clientY: 100,
      })

      expect(authCard.hasAttribute("data-dragging")).toBe(true)
      expect(oauthTray.hasAttribute("data-drop-active")).toBe(true)
      expect(ghostEl.getAttribute("data-active")).toBe("true")
      expect(ghostEl.style.getPropertyValue("--ghost-x")).toMatch(/px$/)
      expect(ghostEl.style.getPropertyValue("--ghost-y")).toMatch(/px$/)

      fireEvent.pointerUp(window, {
        pointerId: 2,
        pointerType: "mouse",
        clientX: 600,
        clientY: 100,
      })

      expect(ghostEl.getAttribute("data-active")).toBe("false")
      expect(oauthTray.hasAttribute("data-drop-active")).toBe(false)
      expect(
        within(oauthList).getByRole("listitem", { name: /auth\.ts/ })
      ).toBeTruthy()
      expect(
        within(unstagedList).queryByRole("listitem", { name: /auth\.ts/ })
      ).toBeNull()
      expect(within(oauthTray).getByText("1 file")).toBeTruthy()

      const movedAuth = within(oauthList).getByRole("listitem", {
        name: /auth\.ts/,
      })
      fireEvent.pointerDown(movedAuth, {
        pointerId: 3,
        pointerType: "mouse",
        button: 0,
        clientX: 600,
        clientY: 100,
      })
      fireEvent.pointerMove(window, {
        pointerId: 3,
        pointerType: "mouse",
        clientX: 150,
        clientY: 140,
      })
      expect(unstagedTray.hasAttribute("data-drop-active")).toBe(true)

      fireEvent.pointerUp(window, {
        pointerId: 3,
        pointerType: "mouse",
        clientX: 150,
        clientY: 140,
      })

      expect(unstagedTray.hasAttribute("data-drop-active")).toBe(false)
      expect(
        within(unstagedList).getByRole("listitem", { name: /auth\.ts/ })
      ).toBeTruthy()
      expect(
        within(oauthList).queryByRole("listitem", { name: /auth\.ts/ })
      ).toBeNull()
    } finally {
      rectSpy.mockRestore()
    }
  })

  test("pointer drag cleans up cleanly on Escape, pointercancel, and lostpointercapture", async () => {
    const rectSpy = mockBucketRects()
    try {
      render(<Demo agent={agent} />)
      await act(settle)

      const unstagedList = screen.getByRole("list", { name: "Unstaged Hunks" })
      const oauthTray = document.querySelector<HTMLElement>(
        '[data-bucket-id="feat-oauth"]'
      )!
      const ghostEl = document.querySelector<HTMLElement>(".hb-drag-ghost")!
      const pkceCard = within(unstagedList).getByRole("listitem", {
        name: /pkce\.ts/,
      })

      for (const cancelWith of ["escape", "cancel", "lostcapture"] as const) {
        dragCardTo(
          pkceCard,
          { x: 100, y: 120 },
          { x: 600, y: 90 },
          { cancelWith }
        )
        expect(ghostEl.getAttribute("data-active")).toBe("false")
        expect(oauthTray.hasAttribute("data-drop-active")).toBe(false)
        expect(pkceCard.hasAttribute("data-dragging")).toBe(false)
        expect(
          within(unstagedList).getByRole("listitem", { name: /pkce\.ts/ })
        ).toBeTruthy()
      }
    } finally {
      rectSpy.mockRestore()
    }
  })

  test("keyboard transfer moves a hunk into a Commit basket with Space + ArrowRight + Enter", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    await act(settle)

    const unstagedList = screen.getByRole("list", { name: "Unstaged Hunks" })
    const oauthList = screen.getByRole("list", { name: "feat: oauth pkce" })
    const authCard = within(unstagedList).getByRole("listitem", {
      name: /auth\.ts/,
    })

    authCard.focus()
    await user.keyboard(" {ArrowRight}{Enter}")
    await act(settle)

    const moved = within(oauthList).getByRole("listitem", { name: /auth\.ts/ })
    expect(moved).toBeTruthy()
    expect(document.activeElement).toBe(moved)
  })

  test("agent.snapshot() names every control and agent.act() executes moveHunk, commitBucket, and resetAll", async () => {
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
    expect(labels).toContain("Git Hunk Commit Builder")
    expect(labels).toContain("Commit message (oauth pkce)")
    expect(labels).toContain("Stage commit (oauth pkce)")
    expect(labels).toContain("Route auth.ts")
    expect(labels).not.toContain("Agent: Smart Sort Hunks")

    const boardEntry = components.find(
      (entry) => entry.label === "Git Hunk Commit Builder"
    )
    expect(boardEntry?.actions).toEqual(
      expect.arrayContaining([
        "moveHunk",
        "smartSort",
        "commitBucket",
        "resetAll",
        "setPreview",
      ])
    )

    const queryResult = await agent.query({ within: "Git Hunk Commit Builder" })
    expect("error" in queryResult).toBe(false)
    if (!("error" in queryResult)) {
      expect(queryResult[0]?.items?.map((item) => item.value)).toContain(
        "hunk-auth"
      )
    }

    const moveRes = await agent.act({
      steps: [
        {
          ref: "Git Hunk Commit Builder",
          action: "moveHunk",
          args: ["hunk-auth", "feat-oauth", 0],
        },
        {
          ref: "Git Hunk Commit Builder",
          action: "commitBucket",
          args: ["feat-oauth"],
        },
      ],
    })
    expect(moveRes.ok, moveRes.error?.message).toBe(true)
    expect(screen.getByText("Staged Commits (1)")).toBeTruthy()

    const resetRes = await agent.act({
      steps: [{ ref: "Git Hunk Commit Builder", action: "resetAll" }],
    })
    expect(resetRes.ok, resetRes.error?.message).toBe(true)
    const unstagedList = screen.getByRole("list", { name: "Unstaged Hunks" })
    expect(within(unstagedList).getAllByRole("listitem")).toHaveLength(7)
  })

  test("KILLER FLOW: stageChanges() Ghost Preview -> Discard -> Commit AI Sort -> manual pointer drag -> undoSource('agent') preserves human move", async () => {
    const user = userEvent.setup()
    const rectSpy = mockBucketRects()

    try {
      render(<Demo agent={agent} />)
      await act(settle)

      const unstagedList = screen.getByRole("list", { name: "Unstaged Hunks" })
      const oauthList = screen.getByRole("list", { name: "feat: oauth pkce" })
      const focusList = screen.getByRole("list", { name: "fix: focus ring" })
      const cleanupList = screen.getByRole("list", { name: "chore: cleanup" })

      await user.click(
        screen.getByRole("button", { name: "Agent: Smart Sort Hunks" })
      )
      await screen.findByText(/Ghost Preview · 7 hunks/, undefined, {
        timeout: 5000,
      })

      expect(within(unstagedList).getAllByRole("listitem")).toHaveLength(7)
      expect(screen.getAllByText("→ feat: oauth pkce")).toHaveLength(3)
      expect(screen.getAllByText("→ fix: focus ring")).toHaveLength(2)
      expect(screen.getAllByText("→ chore: cleanup")).toHaveLength(2)

      await user.click(screen.getByRole("button", { name: "Discard" }))
      await screen.findByText(/Discarded AI Smart Sort preview/, undefined, {
        timeout: 5000,
      })
      expect(screen.queryByText("→ feat: oauth pkce")).toBeNull()
      expect(within(unstagedList).getAllByRole("listitem")).toHaveLength(7)

      await user.click(
        screen.getByRole("button", { name: "Agent: Smart Sort Hunks" })
      )
      await screen.findByText(/Ghost Preview · 7 hunks/, undefined, {
        timeout: 5000,
      })
      await user.click(screen.getByRole("button", { name: "Commit AI Sort" }))
      await screen.findByText(/Committed AI Smart Sort/, undefined, {
        timeout: 5000,
      })

      expect(within(unstagedList).queryAllByRole("listitem")).toHaveLength(0)
      expect(within(oauthList).getAllByRole("listitem")).toHaveLength(3)
      expect(within(focusList).getAllByRole("listitem")).toHaveLength(2)
      expect(within(cleanupList).getAllByRole("listitem")).toHaveLength(2)

      const readmeCard = within(cleanupList).getByRole("listitem", {
        name: /README\.md/,
      })
      dragCardTo(readmeCard, { x: 600, y: 540 }, { x: 600, y: 100 })
      await act(settle)

      expect(
        within(oauthList).getByRole("listitem", { name: /README\.md/ })
      ).toBeTruthy()
      expect(within(oauthList).getAllByRole("listitem")).toHaveLength(4)

      const undoBtn = screen.getByRole("button", { name: /Undo ONLY Agent/ })
      await user.click(undoBtn)
      await screen.findByText(
        /Reverted 7 agent hunk moves · 1 human move preserved/,
        undefined,
        { timeout: 5000 }
      )

      expect(within(unstagedList).getAllByRole("listitem")).toHaveLength(6)
      expect(
        within(oauthList).getByRole("listitem", { name: /README\.md/ })
      ).toBeTruthy()
      expect(within(oauthList).getAllByRole("listitem")).toHaveLength(1)
      expect(within(focusList).queryAllByRole("listitem")).toHaveLength(0)
      expect(within(cleanupList).queryAllByRole("listitem")).toHaveLength(0)
    } finally {
      rectSpy.mockRestore()
    }
  })

  test("editing commit subject, staging commit, and unstaging restores hunks cleanly", async () => {
    const user = userEvent.setup()
    const rectSpy = mockBucketRects()
    try {
      render(<Demo agent={agent} />)
      await act(settle)

      const subjectInput = screen.getByRole("textbox", {
        name: "Commit message (oauth pkce)",
      }) as HTMLInputElement
      await user.clear(subjectInput)
      await user.type(subjectInput, "feat(auth): enforce pkce s256")
      expect(subjectInput.value).toBe("feat(auth): enforce pkce s256")

      const stageBtn = screen.getByRole("button", {
        name: "Stage commit (oauth pkce)",
      })
      expect(stageBtn.hasAttribute("disabled")).toBe(true)

      const unstagedList = screen.getByRole("list", { name: "Unstaged Hunks" })
      const authCard = within(unstagedList).getByRole("listitem", {
        name: /auth\.ts/,
      })
      dragCardTo(authCard, { x: 100, y: 80 }, { x: 600, y: 100 })
      await act(settle)

      expect(stageBtn.hasAttribute("disabled")).toBe(false)
      await user.click(stageBtn)
      await screen.findByText("Staged Commits (1)", undefined, {
        timeout: 5000,
      })
      const ledger = screen.getByLabelText("Staged commits")
      expect(within(ledger).getByText("feat(auth): enforce pkce s256")).toBeTruthy()

      await user.click(screen.getByRole("button", { name: "Unstage" }))
      await screen.findByText(/Unstaged commit/, undefined, {
        timeout: 5000,
      })
      const renamedList = screen.getByRole("list", {
        name: "feat(auth): enforce pkce s256",
      })
      expect(
        within(renamedList).getByRole("listitem", { name: /auth\.ts/ })
      ).toBeTruthy()
    } finally {
      rectSpy.mockRestore()
    }
  })

  test("direct stageChanges(agent) stages preview badges and reverts cleanly", async () => {
    render(<Demo agent={agent} />)
    await act(settle)

    const staged = await stageChanges(agent, [
      {
        ref: "Git Hunk Commit Builder",
        key: "preview",
        value: SMART_SORT_PLAN,
      },
    ])
    expect(staged.applied).toHaveLength(1)
    expect(screen.getAllByText("→ feat: oauth pkce")).toHaveLength(3)

    const failed = await staged.revert()
    expect(failed).toEqual([])
    expect(screen.queryByText("→ feat: oauth pkce")).toBeNull()
  })
})
