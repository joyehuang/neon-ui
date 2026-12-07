import {
  checkDirection,
  checkServer,
  mount,
  settle,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { createHistory } from "@ui-sdk/react/history"
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, test, vi } from "vitest"
import { INITIAL_PR_DAG, SPLIT_BUCKET_ID } from "./data"
import { Demo, meta } from "./index"
import { prDag } from "./pr-dag"

const agent = createAgent()

const PRIMITIVE_MARKUP = `
  <root aria-label="Test PR DAG">
    <card value="pr-301" aria-label="PR #301 core-schema">
      <files value="pr-301" aria-label="Files in #301">
        <file value="pr-301::schema.sql" prId="pr-301" fileName="schema.sql" draggable="true">schema.sql</file>
        <file value="pr-301::types.ts" prId="pr-301" fileName="types.ts" draggable="true">types.ts</file>
        <file value="pr-301::migration.ts" prId="pr-301" fileName="migration.ts" draggable="true">migration.ts</file>
      </files>
    </card>
    <card value="pr-302" parentId="pr-301" aria-label="PR #302 web-auth">
      <files value="pr-302" aria-label="Files in #302">
        <file value="pr-302::oauth.ts" prId="pr-302" fileName="oauth.ts" draggable="true">oauth.ts</file>
        <file value="pr-302::session.ts" prId="pr-302" fileName="session.ts" draggable="true">session.ts</file>
        <file value="pr-302::Avatar.tsx" prId="pr-302" fileName="Avatar.tsx" draggable="true">Avatar.tsx</file>
      </files>
    </card>
    <card value="pr-303" parentId="pr-302" aria-label="PR #303 web-settings">
      <files value="pr-303" aria-label="Files in #303">
        <file value="pr-303::Settings.tsx" prId="pr-303" fileName="Settings.tsx" draggable="false">Settings.tsx</file>
      </files>
    </card>
    <card value="pr-304" parentId="pr-301" aria-label="PR #304 cli-bridge">
      <files value="pr-304" aria-label="Files in #304">
        <file value="pr-304::cli.ts" prId="pr-304" fileName="cli.ts" draggable="true">cli.ts</file>
        <file value="pr-304::config.ts" prId="pr-304" fileName="config.ts" draggable="true">config.ts</file>
      </files>
    </card>
    <split value="${SPLIT_BUCKET_ID}" aria-label="Split into new child PR"></split>
  </root>
`

function dispatchPointer(
  target: Element | Document | Window,
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  coords: { clientX: number; clientY: number; pointerId?: number }
) {
  const evt = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    pointerId: coords.pointerId ?? 1,
    pointerType: "mouse",
    clientX: coords.clientX,
    clientY: coords.clientY,
  })
  fireEvent(target, evt)
}

function mockStageRects() {
  return vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: HTMLElement) {
      const dropKind = this.getAttribute("data-drop-kind")
      const targetPr = this.getAttribute("data-target-pr")
      const prId = this.getAttribute("data-pr-id")

      if (dropKind === "file-split") {
        return new DOMRect(920, 40, 220, 340)
      }
      if (dropKind === "pr-chain") {
        if (targetPr === "pr-301") return new DOMRect(20, 210, 120, 44)
        if (targetPr === "pr-302") return new DOMRect(320, 110, 120, 44)
        if (targetPr === "pr-303") return new DOMRect(620, 110, 120, 44)
        if (targetPr === "pr-304") return new DOMRect(320, 310, 120, 44)
      }
      if (dropKind === "pr-fork") {
        if (targetPr === "pr-301") return new DOMRect(150, 210, 120, 44)
        if (targetPr === "pr-302") return new DOMRect(450, 110, 120, 44)
        if (targetPr === "pr-303") return new DOMRect(750, 110, 120, 44)
        if (targetPr === "pr-304") return new DOMRect(450, 310, 120, 44)
      }
      if (dropKind === "file-move") {
        if (targetPr === "pr-301") return new DOMRect(20, 210, 250, 44)
        if (targetPr === "pr-302") return new DOMRect(320, 110, 250, 44)
        if (targetPr === "pr-303") return new DOMRect(620, 110, 250, 44)
        if (targetPr === "pr-304") return new DOMRect(320, 310, 250, 44)
      }
      if (this.getAttribute("data-slot") === "pr-dag-card") {
        if (prId === "pr-301") return new DOMRect(20, 120, 260, 150)
        if (prId === "pr-302") return new DOMRect(320, 20, 260, 150)
        if (prId === "pr-303") return new DOMRect(620, 20, 260, 150)
        if (prId === "pr-304") return new DOMRect(320, 220, 260, 150)
        return new DOMRect(620, 220, 260, 150)
      }
      if (this.classList.contains("prd-canvas-region")) {
        return new DOMRect(0, 0, 900, 400)
      }
      return new DOMRect(0, 0, 120, 32)
    })
}

describe("prDag primitive", () => {
  test("renders cleanly on the server and supports LTR/RTL directions", async () => {
    checkServer(prDag, { defaultValue: INITIAL_PR_DAG }, PRIMITIVE_MARKUP)
    await checkDirection(
      prDag,
      { defaultValue: INITIAL_PR_DAG },
      PRIMITIVE_MARKUP
    )
  })

  test("roving focus navigates parent, child, and sibling PRs via arrow keys", async () => {
    const view = mount(
      prDag,
      { defaultValue: INITIAL_PR_DAG },
      PRIMITIVE_MARKUP
    )

    try {
      const card301 = view.part("card", "pr-301")!
      const card302 = view.part("card", "pr-302")!
      const card303 = view.part("card", "pr-303")!
      const card304 = view.part("card", "pr-304")!

      expect(card301.getAttribute("tabindex")).toBe("0")
      expect(card302.getAttribute("tabindex")).toBe("-1")

      await view.keys("Tab")
      expect(document.activeElement).toBe(card301)

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(card302)

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(card303)

      await view.keys("ArrowLeft")
      expect(document.activeElement).toBe(card302)

      await view.keys("ArrowDown")
      expect(document.activeElement).toBe(card304)

      await view.keys("ArrowUp")
      expect(document.activeElement).toBe(card302)

      await view.keys("Home")
      expect(document.activeElement).toBe(card301)
    } finally {
      view.unmount()
    }
  })

  test("api enforces cycle prevention, splits files, moves files, and supports undo/redo", () => {
    const view = mount(
      prDag,
      { defaultValue: INITIAL_PR_DAG },
      PRIMITIVE_MARKUP
    )

    try {
      expect(() => view.api.reparentPR("pr-302", "pr-303", "fork")).toThrow(
        /Cycle prevented/
      )
      expect(() => view.api.reparentPR("pr-301", "pr-304", "fork")).toThrow(
        /Root PR cannot be reparented/
      )
      expect(() => view.api.splitFileToPR("pr-303", "Settings.tsx")).toThrow(
        /at least 2 files/
      )

      expect(view.api.splitFileToPR("pr-302", "Avatar.tsx")).toBe(true)
      const splitNode = view.state.value.nodes.find((n) => n.number === 305)
      expect(splitNode).toMatchObject({
        id: "pr-305",
        branch: "split/avatar",
        parentId: "pr-302",
      })
      expect(
        view.state.value.nodes
          .find((n) => n.id === "pr-302")
          ?.files.map((f) => f.name)
      ).toEqual(["oauth.ts", "session.ts"])

      expect(view.api.reparentPR("pr-304", "pr-302", "chain")).toBe(true)
      expect(
        view.state.value.nodes.find((n) => n.id === "pr-304")?.parentId
      ).toBe("pr-302")
      expect(
        view.state.value.nodes.find((n) => n.id === "pr-303")?.parentId
      ).toBe("pr-304")

      expect(view.api.undo()).toBe(true)
      expect(
        view.state.value.nodes.find((n) => n.id === "pr-304")?.parentId
      ).toBe("pr-301")

      expect(view.api.redo()).toBe(true)
      expect(
        view.state.value.nodes.find((n) => n.id === "pr-304")?.parentId
      ).toBe("pr-302")
    } finally {
      view.unmount()
    }
  })

  test("keyboard createTransfer grabs a file pill and splits it into a new child PR", async () => {
    const view = mount(
      prDag,
      { defaultValue: INITIAL_PR_DAG },
      PRIMITIVE_MARKUP
    )

    try {
      const avatarPill = view.part("file", "pr-302::Avatar.tsx")!
      avatarPill.focus()
      await view.keys("Space", "ArrowRight", "ArrowRight", "ArrowRight", "Space")

      const splitNode = view.state.value.nodes.find((n) => n.number === 305)
      expect(splitNode).toMatchObject({
        id: "pr-305",
        branch: "split/avatar",
        parentId: "pr-302",
      })
      expect(view.announced.length).toBeGreaterThan(0)
    } finally {
      view.unmount()
    }
  })
})

describe("Demo S3: Stacked PR Branching DAG & File Split", () => {
  test("exports expected demo metadata and renders initial branching DAG with Bezier connectors", () => {
    expect(meta.id).toBe("13-pr-dag")
    expect(meta.number).toBe("S3")
    expect(meta.title).toBe("Stacked PR · Branching DAG")
    expect(meta.inspiredBy).toBe("GitButler · Graphite DAG · Figma Flows")
    expect(meta.uiSdkBehaviors).toEqual(
      expect.arrayContaining([
        "createTransfer",
        "createUndoStack",
        "createRovingFocus",
        "stageChanges",
        "undoSource",
      ])
    )

    const { container } = render(<Demo agent={agent} />)

    expect(screen.getByText("core-schema")).toBeTruthy()
    expect(screen.getByText("web-auth")).toBeTruthy()
    expect(screen.getByText("web-settings")).toBeTruthy()
    expect(screen.getByText("cli-bridge")).toBeTruthy()
    expect(screen.getByText("schema.sql")).toBeTruthy()
    expect(screen.getByText("Avatar.tsx")).toBeTruthy()
    expect(screen.getByText("Settings.tsx")).toBeTruthy()
    expect(
      screen.getByText("+ Drop any file pill here to Split into new child PR")
    ).toBeTruthy()

    const edgeIds = Array.from(
      container.querySelectorAll<SVGPathElement>("path[data-edge-id]")
    ).map((el) => el.getAttribute("data-edge-id"))
    expect(edgeIds).toEqual(
      expect.arrayContaining([
        "pr-301->pr-302",
        "pr-302->pr-303",
        "pr-301->pr-304",
      ])
    )
  })

  test("real pointer drag reparents a PR card via Fork Parallel and Chain After, and Escape cancels cleanly", async () => {
    const rectSpy = mockStageRects()
    try {
      const { container } = render(<Demo agent={agent} />)
      await act(settle)

      const card304 = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-card"][data-pr-id="pr-304"]'
      )!
      expect(card304).toBeTruthy()

      dispatchPointer(card304, "pointerdown", { clientX: 380, clientY: 250 })
      dispatchPointer(window, "pointermove", { clientX: 480, clientY: 130 })

      const ghost = container.querySelector<HTMLElement>(".prd-drag-ghost")!
      expect(ghost.hidden).toBe(false)
      expect(ghost.style.getPropertyValue("--ghost-x")).toBe("494px")
      expect(ghost.style.getPropertyValue("--ghost-y")).toBe("144px")

      const forkPad = container.querySelector<HTMLElement>(
        '[data-drop-kind="pr-fork"][data-target-pr="pr-302"]'
      )!
      expect(forkPad).toBeTruthy()
      expect(forkPad.hasAttribute("data-drop-active")).toBe(true)

      dispatchPointer(window, "pointerup", { clientX: 480, clientY: 130 })
      await act(settle)

      expect(ghost.hidden).toBe(true)
      const edgeIdsAfterFork = Array.from(
        container.querySelectorAll<SVGPathElement>("path[data-edge-id]")
      ).map((el) => el.getAttribute("data-edge-id"))
      expect(edgeIdsAfterFork).toContain("pr-302->pr-304")
      expect(edgeIdsAfterFork).toContain("pr-302->pr-303")

      const updated304 = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-card"][data-pr-id="pr-304"]'
      )!
      dispatchPointer(updated304, "pointerdown", { clientX: 380, clientY: 250 })
      dispatchPointer(window, "pointermove", { clientX: 360, clientY: 130 })
      dispatchPointer(window, "pointerup", { clientX: 360, clientY: 130 })
      await act(settle)

      const edgeIdsAfterChain = Array.from(
        container.querySelectorAll<SVGPathElement>("path[data-edge-id]")
      ).map((el) => el.getAttribute("data-edge-id"))
      expect(edgeIdsAfterChain).toContain("pr-302->pr-304")
      expect(edgeIdsAfterChain).toContain("pr-304->pr-303")

      const card303 = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-card"][data-pr-id="pr-303"]'
      )!
      dispatchPointer(card303, "pointerdown", { clientX: 650, clientY: 80 })
      dispatchPointer(window, "pointermove", { clientX: 200, clientY: 225 })
      expect(ghost.hidden).toBe(false)
      fireEvent.keyDown(window, { key: "Escape" })
      expect(ghost.hidden).toBe(true)
      expect(
        Array.from(
          container.querySelectorAll<SVGPathElement>("path[data-edge-id]")
        ).map((el) => el.getAttribute("data-edge-id"))
      ).toContain("pr-304->pr-303")

      dispatchPointer(card303, "pointerdown", { clientX: 650, clientY: 80 })
      dispatchPointer(window, "pointermove", { clientX: 200, clientY: 225 })
      expect(ghost.hidden).toBe(false)
      dispatchPointer(window, "pointercancel", { clientX: 200, clientY: 225 })
      expect(ghost.hidden).toBe(true)

      dispatchPointer(card303, "pointerdown", { clientX: 650, clientY: 80 })
      dispatchPointer(window, "pointermove", { clientX: 200, clientY: 225 })
      expect(ghost.hidden).toBe(false)
      fireEvent(card303, new Event("lostpointercapture"))
      expect(ghost.hidden).toBe(true)
    } finally {
      rectSpy.mockRestore()
    }
  })

  test("real pointer drag of a file pill onto Split Zone extracts #305 split/avatar, and onto another PR moves the file", async () => {
    const rectSpy = mockStageRects()
    try {
      const { container } = render(<Demo agent={agent} />)
      await act(settle)

      const avatarPill = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-file"][data-file-name="Avatar.tsx"]'
      )!
      expect(avatarPill.getAttribute("data-draggable")).toBe("true")

      dispatchPointer(avatarPill, "pointerdown", { clientX: 400, clientY: 110 })
      dispatchPointer(window, "pointermove", { clientX: 980, clientY: 180 })

      const splitZone = container.querySelector<HTMLElement>(
        '[data-drop-kind="file-split"]'
      )!
      expect(splitZone.hasAttribute("data-drop-active")).toBe(true)

      dispatchPointer(window, "pointerup", { clientX: 980, clientY: 180 })
      await act(settle)

      const newPrCard = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-card"][data-pr-id="pr-305"]'
      )!
      expect(newPrCard).toBeTruthy()
      expect(within(newPrCard).getByText("split/avatar")).toBeTruthy()
      expect(within(newPrCard).getByText("Avatar.tsx")).toBeTruthy()

      const pr302Card = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-card"][data-pr-id="pr-302"]'
      )!
      expect(within(pr302Card).queryByText("Avatar.tsx")).toBeNull()

      const edgeIds = Array.from(
        container.querySelectorAll<SVGPathElement>("path[data-edge-id]")
      ).map((el) => el.getAttribute("data-edge-id"))
      expect(edgeIds).toContain("pr-302->pr-305")

      const configPill = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-file"][data-file-name="config.ts"]'
      )!
      dispatchPointer(configPill, "pointerdown", { clientX: 380, clientY: 290 })
      dispatchPointer(window, "pointermove", { clientX: 680, clientY: 125 })
      dispatchPointer(window, "pointerup", { clientX: 680, clientY: 125 })
      await act(settle)

      const pr303Card = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-card"][data-pr-id="pr-303"]'
      )!
      expect(within(pr303Card).getByText("config.ts")).toBeTruthy()
    } finally {
      rectSpy.mockRestore()
    }
  })

  test("cycle prevention blocks dragging a parent PR onto its own descendant", async () => {
    const rectSpy = mockStageRects()
    try {
      const { container } = render(<Demo agent={agent} />)
      await act(settle)

      const card302 = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-card"][data-pr-id="pr-302"]'
      )!
      dispatchPointer(card302, "pointerdown", { clientX: 380, clientY: 80 })
      dispatchPointer(window, "pointermove", { clientX: 680, clientY: 80 })

      const card303 = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-card"][data-pr-id="pr-303"]'
      )!
      expect(card303.hasAttribute("data-cycle-blocked")).toBe(true)

      dispatchPointer(window, "pointerup", { clientX: 680, clientY: 80 })
      await act(settle)

      expect(screen.getByText(/Cycle prevented/i)).toBeTruthy()
      const edgeIds = Array.from(
        container.querySelectorAll<SVGPathElement>("path[data-edge-id]")
      ).map((el) => el.getAttribute("data-edge-id"))
      expect(edgeIds).toContain("pr-301->pr-302")
      expect(edgeIds).toContain("pr-302->pr-303")
      expect(edgeIds).not.toContain("pr-303->pr-302")
    } finally {
      rectSpy.mockRestore()
    }
  })

  test("keyboard roving focus moves across PR cards in rendered Demo", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={agent} />)
    await act(settle)

    const card301 = container.querySelector<HTMLElement>(
      '[data-slot="pr-dag-card"][data-pr-id="pr-301"]'
    )!
    const card302 = container.querySelector<HTMLElement>(
      '[data-slot="pr-dag-card"][data-pr-id="pr-302"]'
    )!
    const card304 = container.querySelector<HTMLElement>(
      '[data-slot="pr-dag-card"][data-pr-id="pr-304"]'
    )!

    card301.focus()
    await user.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(card302)

    await user.keyboard("{ArrowDown}")
    expect(document.activeElement).toBe(card304)

    await user.keyboard("{ArrowLeft}")
    expect(document.activeElement).toBe(card301)
  })

  test("agent.snapshot(), stageChanges() preview Commit/Discard, agent.act(), and selective Undo ONLY Agent preserve human edits", async () => {
    const user = userEvent.setup()
    const rectSpy = mockStageRects()
    try {
      const { container } = render(<Demo agent={agent} />)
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

      const dagEntry = components.find(
        (entry) => entry.label === "Stacked PR Branching DAG"
      )
      expect(dagEntry).toBeTruthy()
      expect(dagEntry?.actions).toEqual(
        expect.arrayContaining([
          "setValue",
          "reparentPR",
          "splitFileToPR",
          "moveFileBetweenPRs",
          "resetDag",
        ])
      )
      expect(components.map((entry) => entry.label)).not.toContain(
        "Agent: Split Fat PR & Parallelize"
      )

      const cycleAttempt = await agent.act({
        steps: [
          {
            ref: "Stacked PR Branching DAG",
            action: "reparentPR",
            args: ["pr-302", "pr-303", "fork"],
          },
        ],
      })
      expect(cycleAttempt.ok).toBe(false)

      await user.click(
        screen.getByRole("button", {
          name: "Agent: Split Fat PR & Parallelize",
        })
      )
      await screen.findByText("stageChanges() Preview")
      expect(screen.getByText("split/avatar")).toBeTruthy()

      await user.click(screen.getByRole("button", { name: "Discard" }))
      await act(settle)
      expect(screen.queryByText("split/avatar")).toBeNull()

      const migrationPill = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-file"][data-file-name="migration.ts"]'
      )!
      dispatchPointer(migrationPill, "pointerdown", {
        clientX: 120,
        clientY: 210,
      })
      dispatchPointer(window, "pointermove", { clientX: 980, clientY: 180 })
      dispatchPointer(window, "pointerup", { clientX: 980, clientY: 180 })
      await act(settle)
      expect(screen.getByText("split/migration")).toBeTruthy()

      const actRes = await agent.act({
        steps: [
          {
            ref: "Stacked PR Branching DAG",
            action: "splitFileToPR",
            args: ["pr-302", "Avatar.tsx"],
          },
          {
            ref: "Stacked PR Branching DAG",
            action: "reparentPR",
            args: ["pr-303", "pr-301", "fork"],
          },
        ],
      })
      expect(actRes.ok, actRes.error?.message).toBe(true)
      expect(screen.getByText("split/avatar")).toBeTruthy()
      expect(
        Array.from(
          container.querySelectorAll<SVGPathElement>("path[data-edge-id]")
        ).map((el) => el.getAttribute("data-edge-id"))
      ).toContain("pr-301->pr-303")

      const configPill = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-file"][data-file-name="config.ts"]'
      )!
      dispatchPointer(configPill, "pointerdown", { clientX: 380, clientY: 290 })
      dispatchPointer(window, "pointermove", { clientX: 400, clientY: 125 })
      dispatchPointer(window, "pointerup", { clientX: 400, clientY: 125 })
      await act(settle)

      await user.click(
        screen.getByRole("button", { name: /Undo ONLY Agent/i })
      )
      await screen.findByText(/Undid 2 agent changes/)

      expect(screen.queryByText("split/avatar")).toBeNull()
      expect(screen.getByText("split/migration")).toBeTruthy()

      const pr302Card = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-card"][data-pr-id="pr-302"]'
      )!
      expect(within(pr302Card).getByText("Avatar.tsx")).toBeTruthy()
      expect(within(pr302Card).getByText("config.ts")).toBeTruthy()

      const finalEdges = Array.from(
        container.querySelectorAll<SVGPathElement>("path[data-edge-id]")
      ).map((el) => el.getAttribute("data-edge-id"))
      expect(finalEdges).toContain("pr-302->pr-303")
      expect(finalEdges).not.toContain("pr-301->pr-303")
    } finally {
      rectSpy.mockRestore()
    }
  })

  test("standalone createHistory(agent).undoSource('agent') natively restores pre-agent DAG", async () => {
    const history = createHistory(agent, { coalesce: false })
    try {
      const { container } = render(<Demo agent={agent} />)
      await act(settle)

      const res = await agent.act({
        steps: [
          {
            ref: "Stacked PR Branching DAG",
            action: "splitFileToPR",
            args: ["pr-302", "Avatar.tsx"],
          },
        ],
      })
      expect(res.ok, res.error?.message).toBe(true)
      expect(screen.getByText("split/avatar")).toBeTruthy()

      const failed = await history.undoSource("agent")
      expect(failed).toEqual([])
      expect(screen.queryByText("split/avatar")).toBeNull()

      const pr302Card = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-card"][data-pr-id="pr-302"]'
      )!
      expect(within(pr302Card).getByText("Avatar.tsx")).toBeTruthy()
    } finally {
      history.destroy()
    }
  })

  test("Play Demo runs full 4-step DAG choreography (flight split #305, chain/fork #304, Agent preview & commit)", async () => {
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
      expect(container.querySelector(".prd-demo-bar")?.textContent).toContain(
        "1/4"
      )

      const avatarPill = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-file"][data-file-name="Avatar.tsx"]'
      )!
      const splitZone = container.querySelector<HTMLElement>(
        '[data-drop-kind="file-split"]'
      )!
      expect(avatarPill.hasAttribute("data-demo-flight")).toBe(true)
      expect(splitZone.hasAttribute("data-drop-active")).toBe(true)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(980)
      })
      const flightPill = container.querySelector<HTMLElement>(
        ".prd-demo-flight-pill"
      )!
      expect(flightPill.hidden).toBe(false)
      expect(flightPill.style.getPropertyValue("--flight-x")).not.toBe("")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(500)
      })
      expect(flightPill.hidden).toBe(true)
      expect(
        container.querySelector('[data-slot="pr-dag-card"][data-pr-id="pr-305"]')
      ).toBeTruthy()
      expect(screen.getByText("split/avatar")).toBeTruthy()
      expect(
        container.querySelector('path[data-edge-id="pr-302->pr-305"]')
      ).toBeTruthy()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(900)
      })
      const chainedEdge = container.querySelector<SVGPathElement>(
        'path[data-edge-id="pr-302->pr-304"]'
      )
      expect(chainedEdge).toBeTruthy()
      expect(chainedEdge?.getAttribute("data-status")).toBe("needs-rebase")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1280)
      })
      const forkedEdge = container.querySelector<SVGPathElement>(
        'path[data-edge-id="pr-301->pr-304"]'
      )
      expect(forkedEdge).toBeTruthy()
      expect(forkedEdge?.getAttribute("data-status")).toBe("ready")

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1200)
      })
      expect(screen.getByText("stageChanges() Preview")).toBeTruthy()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(1250)
      })
      expect(screen.queryByText("stageChanges() Preview")).toBeNull()
      expect(playBtn.hasAttribute("data-playing")).toBe(false)
      expect(playBtn.textContent).toContain("Play Demo")
      expect(container.querySelector(".prd-demo-bar")).toBeNull()

      unmount()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })

  test("Stop button, manual drag, and unmount cancel Play Demo immediately without leaking timers", async () => {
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
        await vi.advanceTimersByTimeAsync(960)
      })
      const flightPill = container.querySelector<HTMLElement>(
        ".prd-demo-flight-pill"
      )!
      expect(playBtn.hasAttribute("data-playing")).toBe(true)
      expect(flightPill.hidden).toBe(false)

      await act(async () => {
        fireEvent.click(playBtn)
        await Promise.resolve()
      })
      expect(playBtn.hasAttribute("data-playing")).toBe(false)
      expect(flightPill.hidden).toBe(true)
      expect(flightPill.style.getPropertyValue("--flight-x")).toBe("")
      expect(vi.getTimerCount()).toBe(0)
      expect(screen.queryByText("split/avatar")).toBeNull()

      await act(async () => {
        fireEvent.click(playBtn)
        await vi.advanceTimersByTimeAsync(200)
      })
      expect(playBtn.hasAttribute("data-playing")).toBe(true)

      const card304 = container.querySelector<HTMLElement>(
        '[data-slot="pr-dag-card"][data-pr-id="pr-304"]'
      )!
      await act(async () => {
        dispatchPointer(card304, "pointerdown", { clientX: 380, clientY: 250 })
        dispatchPointer(window, "pointercancel", { clientX: 380, clientY: 250 })
        await Promise.resolve()
      })
      expect(playBtn.hasAttribute("data-playing")).toBe(false)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000)
      })
      expect(screen.queryByText("split/avatar")).toBeNull()
      expect(vi.getTimerCount()).toBe(0)

      await act(async () => {
        fireEvent.click(playBtn)
        await vi.advanceTimersByTimeAsync(150)
      })
      unmount()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000)
      })
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})
