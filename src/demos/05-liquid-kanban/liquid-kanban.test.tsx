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
import { Demo, meta } from "./index"
import { liquidKanban } from "./liquid-kanban"

const agent = createAgent()

const PRIMITIVE_MARKUP = `
  <root aria-label="Test Kanban">
    <lane value="intake" aria-label="Signal Intake">
      <card value="gpu-blur" lane="intake" index="0" aria-label="Zero-Copy Glass Shader">
        <actions id="gpu-blur-start" card="gpu-blur" side="start">
          <action id="gpu-blur-boost" card="gpu-blur" kind="boost">Boost</action>
        </actions>
        <actions id="gpu-blur-end" card="gpu-blur" side="end">
          <action id="gpu-blur-archive" card="gpu-blur" kind="archive">Archive</action>
        </actions>
        <content value="gpu-blur">
          <handle value="gpu-blur">Grip</handle>
          Zero-Copy Glass Shader
        </content>
      </card>
      <card value="token-lattice" lane="intake" index="1" aria-label="Streaming Token Lattice">
        <actions id="token-lattice-start" card="token-lattice" side="start">
          <action id="token-lattice-boost" card="token-lattice" kind="boost">Boost</action>
        </actions>
        <actions id="token-lattice-end" card="token-lattice" side="end">
          <action id="token-lattice-archive" card="token-lattice" kind="archive">Archive</action>
        </actions>
        <content value="token-lattice">
          <handle value="token-lattice">Grip</handle>
          Streaming Token Lattice
        </content>
      </card>
    </lane>
    <lane value="orbit" aria-label="Active Orbit">
      <card value="edge-cache" lane="orbit" index="0" aria-label="Edge Delta Sync Engine">
        <actions id="edge-cache-start" card="edge-cache" side="start">
          <action id="edge-cache-boost" card="edge-cache" kind="boost">Boost</action>
        </actions>
        <actions id="edge-cache-end" card="edge-cache" side="end">
          <action id="edge-cache-archive" card="edge-cache" kind="archive">Archive</action>
        </actions>
        <content value="edge-cache">
          <handle value="edge-cache">Grip</handle>
          Edge Delta Sync Engine
        </content>
      </card>
    </lane>
    <lane value="shipped" aria-label="Shipped"></lane>
  </root>
`

describe("liquidKanban primitive", () => {
  test("renders cleanly on the server and supports LTR/RTL directions", async () => {
    checkServer(
      liquidKanban,
      {
        defaultValue: {
          intake: ["gpu-blur", "token-lattice"],
          orbit: ["edge-cache"],
          shipped: [],
        },
      },
      PRIMITIVE_MARKUP
    )

    await checkDirection(
      liquidKanban,
      {
        defaultValue: {
          intake: ["gpu-blur", "token-lattice"],
          orbit: ["edge-cache"],
          shipped: [],
        },
      },
      PRIMITIVE_MARKUP
    )
  })

  test("keyboard Space + Arrows transfers a card across lanes with announcements and cancel", async () => {
    const view = mount(
      liquidKanban,
      {
        defaultValue: {
          intake: ["gpu-blur", "token-lattice"],
          orbit: ["edge-cache"],
          shipped: [],
        },
      },
      PRIMITIVE_MARKUP
    )

    try {
      const firstCard = view.part("card", "gpu-blur")!
      const secondCard = view.part("card", "token-lattice")!
      expect(firstCard.getAttribute("tabindex")).toBe("0")
      expect(secondCard.getAttribute("tabindex")).toBe("-1")

      await view.keys("Tab", "ArrowDown")
      expect(document.activeElement).toBe(secondCard)
      await view.keys("ArrowUp")
      expect(document.activeElement).toBe(firstCard)

      await view.keys("Space", "ArrowRight")
      expect(firstCard.hasAttribute("data-moving")).toBe(true)
      expect(view.part("lane", "orbit")?.hasAttribute("data-over")).toBe(true)
      await view.keys("Escape")
      expect(view.state.value.intake).toContain("gpu-blur")
      expect(view.changes).toHaveLength(0)

      await view.keys("Space", "ArrowRight", "Space")
      expect(view.state.value.orbit).toContain("gpu-blur")
      expect(view.state.value.intake).not.toContain("gpu-blur")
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

  test("swipe actions reveal Boost/Archive trays via keyboard and update state", async () => {
    const view = mount(
      liquidKanban,
      {
        defaultValue: {
          intake: ["gpu-blur", "token-lattice"],
          orbit: ["edge-cache"],
          shipped: [],
        },
        defaultBoosted: [],
      },
      PRIMITIVE_MARKUP
    )

    try {
      const card = view.part("card", "gpu-blur")!
      const startTray = view.part("actions", "gpu-blur-start")!
      const endTray = view.part("actions", "gpu-blur-end")!
      const boostBtn = view.part("action", "gpu-blur-boost")!

      expect(startTray.hasAttribute("inert")).toBe(true)
      expect(endTray.hasAttribute("inert")).toBe(true)

      await view.keys("Tab", "ArrowRight")
      expect(card.getAttribute("data-swipe-open")).toBe("start")
      expect(startTray.hasAttribute("inert")).toBe(false)
      expect(endTray.hasAttribute("inert")).toBe(true)
      expect(document.activeElement).toBe(boostBtn)

      await view.click(boostBtn)
      expect(view.state.boosted).toContain("gpu-blur")
      expect(card.hasAttribute("data-boosted")).toBe(true)
      expect(card.getAttribute("data-swipe-open")).toBeNull()
      expect(document.activeElement).toBe(card)

      await view.keys("ArrowLeft")
      expect(card.getAttribute("data-swipe-open")).toBe("end")
      expect(endTray.hasAttribute("inert")).toBe(false)
      await view.keys("Escape")
      expect(card.getAttribute("data-swipe-open")).toBeNull()
      expect(document.activeElement).toBe(card)
    } finally {
      view.unmount()
    }
  })

  test("api methods validate inputs, respect maxPerLane, and archive cards", () => {
    const view = mount(
      liquidKanban,
      {
        defaultValue: {
          intake: ["gpu-blur", "token-lattice"],
          orbit: ["edge-cache"],
          shipped: [],
        },
        defaultBoosted: [],
        maxPerLane: { orbit: 1 },
      },
      PRIMITIVE_MARKUP
    )

    try {
      expect(() => view.api.moveCard("gpu-blur", "invalid-lane")).toThrow(
        /No lane "invalid-lane"/
      )
      expect(() => view.api.moveCard("missing-card", "shipped")).toThrow(
        /Unknown card/
      )
      expect(() => view.api.moveCard("gpu-blur", "orbit")).toThrow(/at capacity/)

      expect(view.api.moveCard("gpu-blur", "shipped", 0)).toBe(true)
      expect(view.state.value.shipped).toEqual(["gpu-blur"])

      expect(view.api.boostCard("gpu-blur", true)).toBe(true)
      expect(view.state.boosted).toContain("gpu-blur")

      expect(view.api.archiveCard("token-lattice")).toBe(true)
      expect(view.state.value.intake).toEqual([])
    } finally {
      view.unmount()
    }
  })

  test("mouse dragging from card surface moves a card across lanes without triggering swipe or getting stuck", async () => {
    const view = mount(
      liquidKanban,
      {
        defaultValue: {
          intake: ["gpu-blur", "token-lattice"],
          orbit: ["edge-cache"],
          shipped: [],
        },
      },
      PRIMITIVE_MARKUP
    )

    try {
      const intakeLane = view.part("lane", "intake")!
      const orbitLane = view.part("lane", "orbit")!
      const shippedLane = view.part("lane", "shipped")!
      const gpuCard = view.part("card", "gpu-blur")!
      const gpuContent = view.part("content", "gpu-blur")!
      const tokenCard = view.part("card", "token-lattice")!
      const edgeCard = view.part("card", "edge-cache")!

      intakeLane.getBoundingClientRect = () => new DOMRect(0, 0, 300, 500)
      orbitLane.getBoundingClientRect = () => new DOMRect(340, 0, 300, 500)
      shippedLane.getBoundingClientRect = () => new DOMRect(680, 0, 300, 500)
      gpuCard.getBoundingClientRect = () => new DOMRect(10, 20, 280, 120)
      tokenCard.getBoundingClientRect = () => new DOMRect(10, 160, 280, 120)
      edgeCard.getBoundingClientRect = () => new DOMRect(350, 160, 280, 120)

      fireEvent(
        gpuContent,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 120,
          clientY: 80,
          pointerId: 61,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 460,
          clientY: 84,
          pointerId: 61,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()

      expect(view.state.moving?.key).toBe("gpu-blur")
      expect(view.state.swiping).toBeNull()
      expect(view.state.swipeOpen).toBeNull()
      expect(gpuCard.hasAttribute("data-dragging")).toBe(true)
      expect(orbitLane.hasAttribute("data-over")).toBe(true)

      fireEvent(
        document,
        new PointerEvent("pointerup", {
          bubbles: true,
          button: 0,
          buttons: 0,
          clientX: 460,
          clientY: 84,
          pointerId: 61,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()

      expect(view.state.moving).toBeNull()
      expect(view.state.swiping).toBeNull()
      expect(view.state.swipeOpen).toBeNull()
      expect(gpuCard.hasAttribute("data-dragging")).toBe(false)
      expect(orbitLane.hasAttribute("data-over")).toBe(false)
      expect(view.state.value.orbit).toContain("gpu-blur")
      expect(view.state.value.intake).not.toContain("gpu-blur")
      expect(document.querySelector("[data-drag-preview]")).toBeNull()

      fireEvent(
        gpuContent,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 460,
          clientY: 80,
          pointerId: 62,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 780,
          clientY: 85,
          pointerId: 62,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()
      expect(view.state.moving?.key).toBe("gpu-blur")

      fireEvent.keyDown(document, { key: "Escape" })
      await view.settle()

      expect(view.state.moving).toBeNull()
      expect(view.state.value.orbit).toContain("gpu-blur")
      expect(view.state.value.shipped).not.toContain("gpu-blur")
      expect(document.querySelector("[data-drag-preview]")).toBeNull()

      fireEvent(
        gpuContent,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 460,
          clientY: 80,
          pointerId: 63,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 780,
          clientY: 85,
          pointerId: 63,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()
      fireEvent(
        document,
        new PointerEvent("pointercancel", {
          bubbles: true,
          pointerId: 63,
          pointerType: "mouse",
          isPrimary: true,
        })
      )
      await view.settle()

      expect(view.state.moving).toBeNull()
      expect(gpuCard.hasAttribute("data-dragging")).toBe(false)
      expect(view.state.value.orbit).toContain("gpu-blur")
      expect(document.querySelector("[data-drag-preview]")).toBeNull()
    } finally {
      view.unmount()
    }
  })

  test("touch swipe requires >24px horizontal intent with |dx| > 2*|dy| and clears on pointercancel and Escape", async () => {
    const view = mount(
      liquidKanban,
      {
        defaultValue: {
          intake: ["gpu-blur", "token-lattice"],
          orbit: ["edge-cache"],
          shipped: [],
        },
      },
      PRIMITIVE_MARKUP
    )

    try {
      const card = view.part("card", "gpu-blur")!
      const content = view.part("content", "gpu-blur")!
      const startTray = view.part("actions", "gpu-blur-start")!
      const endTray = view.part("actions", "gpu-blur-end")!
      card.getBoundingClientRect = () => new DOMRect(0, 0, 320, 120)
      startTray.getBoundingClientRect = () => new DOMRect(0, 0, 96, 120)
      endTray.getBoundingClientRect = () => new DOMRect(224, 0, 96, 120)

      fireEvent(
        content,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 100,
          clientY: 60,
          pointerId: 71,
          pointerType: "touch",
          isPrimary: true,
        })
      )
      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 118,
          clientY: 60,
          pointerId: 71,
          pointerType: "touch",
          isPrimary: true,
        })
      )
      expect(view.state.swiping).toBeNull()

      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 130,
          clientY: 80,
          pointerId: 71,
          pointerType: "touch",
          isPrimary: true,
        })
      )
      expect(view.state.swiping).toBeNull()

      fireEvent(
        document,
        new PointerEvent("pointerup", {
          bubbles: true,
          button: 0,
          buttons: 0,
          clientX: 130,
          clientY: 80,
          pointerId: 71,
          pointerType: "touch",
          isPrimary: true,
        })
      )

      fireEvent(
        content,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 100,
          clientY: 60,
          pointerId: 72,
          pointerType: "touch",
          isPrimary: true,
        })
      )
      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 170,
          clientY: 64,
          pointerId: 72,
          pointerType: "touch",
          isPrimary: true,
        })
      )
      expect(view.state.swiping?.key).toBe("gpu-blur")

      fireEvent(
        document,
        new PointerEvent("pointercancel", {
          bubbles: true,
          pointerId: 72,
          pointerType: "touch",
          isPrimary: true,
        })
      )
      await view.settle()
      expect(view.state.swiping).toBeNull()
      expect(view.state.swipeOpen).toBeNull()

      fireEvent(
        content,
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          buttons: 1,
          clientX: 100,
          clientY: 60,
          pointerId: 73,
          pointerType: "touch",
          isPrimary: true,
        })
      )
      fireEvent(
        document,
        new PointerEvent("pointermove", {
          bubbles: true,
          buttons: 1,
          clientX: 168,
          clientY: 62,
          pointerId: 73,
          pointerType: "touch",
          isPrimary: true,
        })
      )
      expect(view.state.swiping?.key).toBe("gpu-blur")

      fireEvent.keyDown(document, { key: "Escape" })
      await view.settle()
      expect(view.state.swiping).toBeNull()
      expect(view.state.swipeOpen).toBeNull()
    } finally {
      view.unmount()
    }
  })
})

describe("Demo 05: Liquid Kanban UI, Focus Recovery & Agent Selective Undo", () => {
  test("exports expected demo metadata", () => {
    expect(meta.id).toBe("05-liquid-kanban")
    expect(meta.number).toBe("05")
    expect(meta.uiSdkBehaviors).toEqual(
      expect.arrayContaining([
        "createTransfer",
        "createSwipeActions",
        "createFocusRecovery",
        "createHistory",
        "undoSource",
      ])
    )
  })

  test("focus recovery keeps focus inside the board when a card moves lanes or is archived", async () => {
    const user = userEvent.setup()
    // jsdom reports 0x0 rects; createSwipeActions reads tray width to open via keyboard.
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        const slot = this.getAttribute("data-slot")
        if (slot === "liquid-kanban-actions") {
          return new DOMRect(0, 0, 96, 80)
        }
        if (slot === "liquid-kanban-card") {
          return new DOMRect(0, 0, 320, 120)
        }
        return new DOMRect(0, 0, 240, 40)
      })
    try {
      render(<Demo agent={agent} />)
      await act(settle)

      const intakeLane = screen.getByRole("list", { name: "Signal Intake" })
      const orbitLane = screen.getByRole("list", { name: "Active Orbit" })
      const firstCard = within(intakeLane).getByRole("listitem", {
        name: /Zero-Copy Glass Shader/,
      })

      firstCard.focus()
      await user.keyboard(" {ArrowRight} ")
      await act(settle)

      const movedCard = within(orbitLane).getByRole("listitem", {
        name: /Zero-Copy Glass Shader/,
      })
      expect(document.activeElement).toBe(movedCard)

      await user.keyboard("{ArrowLeft}")
      const archiveBtn = within(movedCard).getByRole("button", {
        name: "Archive Zero-Copy Glass Shader",
      })
      expect(document.activeElement).toBe(archiveBtn)

      await user.click(archiveBtn)
      await act(settle)

      expect(
        within(orbitLane).queryByRole("listitem", {
          name: /Zero-Copy Glass Shader/,
        })
      ).toBeNull()
      const recoveredFocus = document.activeElement as HTMLElement | null
      expect(recoveredFocus).not.toBe(document.body)
      expect(recoveredFocus?.getAttribute("data-slot")).toBe(
        "liquid-kanban-card"
      )
      expect(orbitLane.contains(recoveredFocus)).toBe(true)
    } finally {
      rectSpy.mockRestore()
    }
  })

  test("agent.snapshot() exposes named controls, hides Agent Arena, and agent.act() moves & boosts cards", async () => {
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
    expect(labels).toContain("Kinetic Sprint Board")
    expect(labels).toContain("Route Zero-Copy Glass Shader")
    expect(labels).toContain("Boost Streaming Token Lattice")

    expect(labels).not.toContain("Agent: Auto-Triage Sprint Board")
    expect(labels).not.toContain("Reset Board")

    const boardEntry = components.find(
      (entry) => entry.label === "Kinetic Sprint Board"
    )
    expect(boardEntry?.actions).toEqual(
      expect.arrayContaining(["setValue", "moveCard", "boostCard"])
    )

    const boardQuery = await agent.query({ within: "Kinetic Sprint Board" })
    expect("error" in boardQuery).toBe(false)
    if (!("error" in boardQuery)) {
      expect(boardQuery[0]?.items?.map((item) => item.value)).toContain(
        "token-lattice"
      )
    }

    const result = await agent.act({
      steps: [
        {
          ref: "Kinetic Sprint Board",
          action: "moveCard",
          args: ["token-lattice", "orbit", 0],
        },
        {
          ref: "Kinetic Sprint Board",
          action: "moveCard",
          args: ["edge-cache", "shipped", 0],
        },
        {
          ref: "Kinetic Sprint Board",
          action: "boostCard",
          args: ["token-lattice", true],
        },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)

    const orbitLane = screen.getByRole("list", { name: "Active Orbit" })
    const shippedLane = screen.getByRole("list", { name: "Shipped" })
    expect(
      within(orbitLane).getByRole("listitem", {
        name: /Streaming Token Lattice.*boosted/,
      })
    ).toBeTruthy()
    expect(
      within(shippedLane).getByRole("listitem", {
        name: /Edge Delta Sync Engine/,
      })
    ).toBeTruthy()
  })

  test("KILLER FLOW: undoSource('agent') reverts ONLY AI moves while preserving human moves made before AND after the agent", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    await act(settle)

    const intakeLane = screen.getByRole("list", { name: "Signal Intake" })
    const orbitLane = screen.getByRole("list", { name: "Active Orbit" })
    const shippedLane = screen.getByRole("list", { name: "Shipped" })

    const gpuCard = within(intakeLane).getByRole("listitem", {
      name: /Zero-Copy Glass Shader/,
    })
    gpuCard.focus()
    await user.keyboard(" {ArrowRight} ")
    await act(settle)
    expect(
      within(orbitLane).getByRole("listitem", {
        name: /Zero-Copy Glass Shader/,
      })
    ).toBeTruthy()

    await user.click(
      screen.getByRole("button", { name: "Agent: Auto-Triage Sprint Board" })
    )
    await screen.findByText(/Auto-Triage ran 3 moves/)

    expect(
      within(orbitLane).getByRole("listitem", {
        name: /Streaming Token Lattice.*boosted/,
      })
    ).toBeTruthy()
    expect(
      within(shippedLane).getByRole("listitem", {
        name: /Edge Delta Sync Engine/,
      })
    ).toBeTruthy()

    const swipeCard = within(intakeLane).getByRole("listitem", {
      name: /Tactile Swipe Detents/,
    })
    swipeCard.focus()
    await user.keyboard(" {ArrowRight}{ArrowRight} ")
    await act(settle)
    expect(
      within(shippedLane).getByRole("listitem", {
        name: /Tactile Swipe Detents/,
      })
    ).toBeTruthy()

    const boostGpuSwitch = screen.getByRole("switch", {
      name: "Boost Zero-Copy Glass Shader",
    })
    await user.click(boostGpuSwitch)
    await act(settle)
    expect(boostGpuSwitch.getAttribute("aria-checked")).toBe("true")

    expect(screen.getAllByText("AGENT").length).toBeGreaterThanOrEqual(3)
    expect(screen.getAllByText("HUMAN").length).toBeGreaterThanOrEqual(3)

    const undoBtn = screen.getByRole("button", {
      name: /Undo ONLY Agent Moves/,
    })
    await user.click(undoBtn)
    await screen.findByText(/Reverted 3 agent changes/)

    const revertedTokenCard = within(intakeLane).getByRole("listitem", {
      name: /Streaming Token Lattice/,
    })
    expect(revertedTokenCard.hasAttribute("data-boosted")).toBe(false)
    expect(
      within(orbitLane).getByRole("listitem", {
        name: /Edge Delta Sync Engine/,
      })
    ).toBeTruthy()

    const preservedGpuCard = within(orbitLane).getByRole("listitem", {
      name: /Zero-Copy Glass Shader/,
    })
    expect(preservedGpuCard.hasAttribute("data-boosted")).toBe(true)
    expect(
      within(shippedLane).getByRole("listitem", {
        name: /Tactile Swipe Detents/,
      })
    ).toBeTruthy()

    expect(screen.getAllByText("REVERTED").length).toBeGreaterThanOrEqual(3)
  })

  test("standalone createHistory(agent) works natively on Kinetic Sprint Board value", async () => {
    const user = userEvent.setup()
    const history = createHistory(agent, { coalesce: false })
    try {
      render(<Demo agent={agent} />)
      await act(settle)

      const intakeLane = screen.getByRole("list", { name: "Signal Intake" })
      const orbitLane = screen.getByRole("list", { name: "Active Orbit" })

      const gpuCard = within(intakeLane).getByRole("listitem", {
        name: /Zero-Copy Glass Shader/,
      })
      gpuCard.focus()
      await user.keyboard(" {ArrowRight} ")
      await act(settle)

      const actRes = await agent.act({
        steps: [
          {
            ref: "Kinetic Sprint Board",
            action: "moveCard",
            args: ["token-lattice", "shipped", 0],
          },
        ],
      })
      expect(actRes.ok, actRes.error?.message).toBe(true)

      const failed = await history.undoSource("agent")
      expect(failed).toEqual([])

      expect(
        within(intakeLane).getByRole("listitem", {
          name: /Streaming Token Lattice/,
        })
      ).toBeTruthy()
      expect(
        within(orbitLane).getByRole("listitem", {
          name: /Zero-Copy Glass Shader/,
        })
      ).toBeTruthy()
    } finally {
      history.destroy()
    }
  })

  test("Demo quick Boost and Archive pills work cleanly without interfering with mouse card drag", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    await act(settle)

    const intakeLane = screen.getByRole("list", { name: "Signal Intake" })
    const quickBoost = screen.getByRole("button", {
      name: "Quick boost Zero-Copy Glass Shader",
    })
    await user.click(quickBoost)
    await act(settle)

    expect(
      within(intakeLane).getByRole("listitem", {
        name: /Zero-Copy Glass Shader.*boosted/,
      })
    ).toBeTruthy()

    const quickArchive = screen.getByRole("button", {
      name: "Quick archive Tactile Swipe Detents",
    })
    await user.click(quickArchive)
    await act(settle)

    expect(
      within(intakeLane).queryByRole("listitem", {
        name: /Tactile Swipe Detents/,
      })
    ).toBeNull()
  })
})
