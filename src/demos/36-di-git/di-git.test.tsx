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
import {
  createGitIslandController,
  gitIsland,
} from "./git-island"
import { Demo, meta } from "./index"

let approvePushConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || approvePushConfirm,
})

const GIT_ISLAND_MARKUP = `
  <root aria-label="Git Dynamic Island">
    <shell>
      <pill aria-label="Expand Git Dynamic Island">feat/island-kit</pill>
      <workbench>
        <branch value="feat/island-kit">feat/island-kit</branch>
        <branch value="fix/drag-capture">fix/drag-capture</branch>
        <branch value="main">main</branch>
        <compressor aria-label="Commit Squash Compressor">Compress</compressor>
      </workbench>
    </shell>
  </root>
`

afterEach(() => {
  vi.useRealTimers()
})

describe("gitIsland primitive", () => {
  test("expands, switches branches, squashes 3 commits into 1, and rolls back via createUndoStack", () => {
    const controller = createGitIslandController()
    const view = mount(gitIsland, { controller }, GIT_ISLAND_MARKUP)
    try {
      expect(view.state.expanded).toBe(false)
      expect(view.state.branch).toBe("feat/island-kit")
      expect(view.part("pill")?.isConnected).toBe(true)
      expect(view.part("workbench")?.isConnected).toBe(false)

      expect(view.api.setExpanded(true)).toBe(true)
      expect(view.state.expanded).toBe(true)
      expect(view.part("workbench")?.isConnected).toBe(true)
      expect(view.root.hasAttribute("data-expanded")).toBe(true)

      expect(view.api.squashCommits()).toBe(true)
      expect(view.state.repo["feat/island-kit"].squashed).toBe(true)
      expect(view.state.canUndo).toBe(true)
      expect(view.root.hasAttribute("data-squashed")).toBe(true)
      expect(view.root.style.getPropertyValue("--compress-pct")).toBe("1.0000")

      expect(view.api.switchBranch("main")).toBe(true)
      expect(view.state.branch).toBe("main")
      expect(view.root.hasAttribute("data-protected")).toBe(true)
      expect(view.api.squashCommits()).toBe(false)

      expect(view.api.switchBranch("feat/island-kit")).toBe(true)
      expect(view.api.undoSquash()).toBe(true)
      expect(view.state.repo["feat/island-kit"].squashed).toBe(false)
      expect(view.state.canUndo).toBe(false)
      expect(view.root.style.getPropertyValue("--compress-pct")).toBe("0.0000")

      expect(() => view.api.switchBranch("nonexistent")).toThrow(
        'Unknown Git branch "nonexistent"'
      )
    } finally {
      view.unmount()
    }
  })

  test("pointer drag on compressor updates --compress-pct, springs back below threshold, and fuses past threshold", () => {
    const view = mount(
      gitIsland,
      { defaultExpanded: true },
      GIT_ISLAND_MARKUP
    )
    try {
      const compressor = view.part("compressor")!
      expect(compressor.getAttribute("role")).toBe("slider")
      vi.spyOn(compressor, "getBoundingClientRect").mockReturnValue({
        left: 0,
        top: 0,
        right: 320,
        bottom: 34,
        width: 320,
        height: 34,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      })

      compressor.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          buttons: 1,
          pointerId: 1,
          clientX: 40,
          clientY: 20,
          bubbles: true,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          buttons: 1,
          pointerId: 1,
          clientX: 140,
          clientY: 20,
          bubbles: true,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointerup", {
          buttons: 0,
          pointerId: 1,
          clientX: 140,
          clientY: 20,
          bubbles: true,
        })
      )
      expect(view.state.repo["feat/island-kit"].squashed).toBe(false)
      expect(view.state.compressPct).toBe(0)
      expect(view.root.style.getPropertyValue("--compress-pct")).toBe("0.0000")

      compressor.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          buttons: 1,
          pointerId: 2,
          clientX: 40,
          clientY: 20,
          bubbles: true,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          buttons: 1,
          pointerId: 2,
          clientX: 300,
          clientY: 20,
          bubbles: true,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointerup", {
          buttons: 0,
          pointerId: 2,
          clientX: 300,
          clientY: 20,
          bubbles: true,
        })
      )
      expect(view.state.repo["feat/island-kit"].squashed).toBe(true)
      expect(view.changes.at(-1)).toMatchObject({
        key: "repo",
        reason: "squash-drag",
      })
    } finally {
      view.unmount()
    }
  })

  test("keyboard arrows increment compression, Escape collapses, and primitive passes SSR and RTL checks", async () => {
    const view = mount(
      gitIsland,
      { defaultExpanded: true },
      GIT_ISLAND_MARKUP
    )
    try {
      const compressor = view.part("compressor")!
      compressor.focus()
      await view.keys("ArrowRight", "ArrowRight")
      expect(view.state.compressPct).toBeCloseTo(0.4, 2)
      expect(compressor.getAttribute("aria-valuenow")).toBe("40")

      await view.keys("Home")
      expect(view.state.compressPct).toBe(0)

      await view.keys("End")
      expect(view.state.repo["feat/island-kit"].squashed).toBe(true)

      await view.keys("Escape")
      expect(view.state.expanded).toBe(false)
    } finally {
      view.unmount()
    }

    checkServer(gitIsland, { defaultExpanded: true }, GIT_ISLAND_MARKUP)
    await checkDirection(
      gitIsland,
      { defaultExpanded: true },
      GIT_ISLAND_MARKUP
    )
  })
})

describe("Demo 36 · Dynamic Island · Git Squash Morph", () => {
  test("exports required metadata and renders compact branch pill with 3 live commit pips", () => {
    expect(meta.id).toBe("36-di-git")
    expect(meta.number).toBe("I14")
    expect(meta.title).toBe("Dynamic Island · Git Squash Morph")
    expect(meta.inspiredBy).toBe("GitHub Desktop · Linear · Dynamic Island")

    render(<Demo agent={sharedAgent} />)
    const region = screen.getByRole("region", { name: "Git Dynamic Island" })
    expect(region.hasAttribute("data-collapsed")).toBe(true)
    expect(region.getAttribute("data-branch")).toBe("feat/island-kit")
    expect(screen.getByText("↑3")).toBeTruthy()
  })

  test("expands workbench, switches branches, squashes via click, and restores via Undo Squash", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    await user.click(
      screen.getByRole("button", { name: /Expand Git Dynamic Island/i })
    )
    expect(screen.getByText("a4f9c1")).toBeTruthy()
    expect(screen.getByText("b2e08d")).toBeTruthy()
    expect(screen.getByText("c91f44")).toBeTruthy()
    expect(screen.getByText("wip: morph curve")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "fix/drag-capture" }))
    expect(screen.getByText("d72a10")).toBeTruthy()
    expect(screen.getByText("wip: pointer lock")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "main" }))
    expect(screen.getByText("7c0b55")).toBeTruthy()
    expect(screen.getByText("chore: release v2.4.0")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "feat/island-kit" }))
    await user.click(screen.getByRole("button", { name: "Squash 3 Commits" }))

    await waitFor(
      () => {
        expect(screen.getByText("e8c401")).toBeTruthy()
        expect(screen.getByText("feat: dynamic island kit")).toBeTruthy()
      },
      { timeout: 2500 }
    )

    await user.click(screen.getByRole("button", { name: "Undo Squash" }))
    expect(screen.getByText("a4f9c1")).toBeTruthy()
    expect(screen.getByText("b2e08d")).toBeTruthy()
    expect(screen.getByText("c91f44")).toBeTruthy()
  })

  test("real pointer drag on compressor handle fuses 3 commits into verified atomic SHA e8c401", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    await user.click(
      screen.getByRole("button", { name: /Expand Git Dynamic Island/i })
    )

    const region = screen.getByRole("region", { name: "Git Dynamic Island" })
    const slider = screen.getByRole("slider", {
      name: "Commit Squash Compressor",
    })

    fireEvent(
      slider,
      new PointerEvent("pointerdown", {
        button: 0,
        buttons: 1,
        pointerId: 7,
        clientX: 20,
        clientY: 16,
        bubbles: true,
      })
    )
    fireEvent(
      document,
      new PointerEvent("pointermove", {
        buttons: 1,
        pointerId: 7,
        clientX: 280,
        clientY: 16,
        bubbles: true,
      })
    )
    fireEvent(
      document,
      new PointerEvent("pointerup", {
        buttons: 0,
        pointerId: 7,
        clientX: 280,
        clientY: 16,
        bubbles: true,
      })
    )

    await waitFor(() => {
      expect(region.hasAttribute("data-squashed")).toBe(true)
      expect(screen.getByText("e8c401")).toBeTruthy()
      expect(screen.getByText("feat: dynamic island kit")).toBeTruthy()
    })
  })

  test("Play Demo choreographs full sequence and Stop / unmount cancels cleanly without leaks", () => {
    vi.useFakeTimers()
    const { unmount } = render(<Demo agent={sharedAgent} />)
    const region = screen.getByRole("region", { name: "Git Dynamic Island" })

    const playBtn = screen.getByRole("button", { name: /Play Demo/i })
    fireEvent.click(playBtn)

    expect(region.hasAttribute("data-playing")).toBe(true)
    expect(screen.getByRole("button", { name: /Stop/i })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(region.hasAttribute("data-expanded")).toBe(true)

    act(() => {
      vi.advanceTimersByTime(1900)
    })
    expect(region.hasAttribute("data-squashed")).toBe(true)
    expect(screen.getByText("e8c401")).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1100)
    })
    expect(region.getAttribute("data-branch")).toBe("main")

    const stopBtn = screen.getByRole("button", { name: /Stop/i })
    fireEvent.click(stopBtn)
    expect(region.hasAttribute("data-playing")).toBe(false)
    expect(screen.getByRole("button", { name: /Play Demo/i })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(region.getAttribute("data-branch")).toBe("main")

    fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
    expect(region.hasAttribute("data-playing")).toBe(true)
    unmount()
    expect(() => {
      vi.advanceTimersByTime(7000)
    }).not.toThrow()
  })

  test("agent.snapshot() names every control and agent.act() enforces data-agent-confirm on Push Squashed Commit", async () => {
    approvePushConfirm = false
    render(<Demo agent={sharedAgent} />)

    const initialControls = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const entry of initialControls) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }
    const islandEntry = initialControls.find(
      (entry) => entry.label === "Git Dynamic Island"
    )
    expect(islandEntry).toBeTruthy()
    expect(islandEntry?.actions).toEqual(
      expect.arrayContaining([
        "setExpanded",
        "switchBranch",
        "squashCommits",
        "undoSquash",
        "playDemo",
        "stopDemo",
      ])
    )

    const expandAndSquash = await sharedAgent.act({
      steps: [
        { ref: "Git Dynamic Island", action: "setExpanded", args: [true] },
        { ref: "Git Dynamic Island", action: "squashCommits" },
      ],
    })
    expect(expandAndSquash.ok, expandAndSquash.error?.message).toBe(true)
    expect(screen.getByText("e8c401")).toBeTruthy()

    const expandedControls = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const entry of expandedControls) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }
    expect(expandedControls.map((c) => c.label)).toContain(
      "Push Squashed Commit"
    )

    const refused = await sharedAgent.act({
      steps: [{ ref: "Push Squashed Commit", action: "press" }],
    })
    expect(refused.ok).toBe(false)
    expect(refused.error?.message).toMatch(/said no|Needs a person/i)

    const region = screen.getByRole("region", { name: "Git Dynamic Island" })
    expect(region.hasAttribute("data-pushed")).toBe(false)

    approvePushConfirm = true
    const approved = await sharedAgent.act({
      steps: [{ ref: "Push Squashed Commit", action: "press" }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    await waitFor(() => {
      expect(region.hasAttribute("data-pushed")).toBe(true)
      expect(screen.getByText(/Pushed · e8c401 ✓/)).toBeTruthy()
    })

    const undone = await sharedAgent.act({
      steps: [{ ref: "Git Dynamic Island", action: "undoSquash" }],
    })
    expect(undone.ok, undone.error?.message).toBe(true)
    expect(region.hasAttribute("data-squashed")).toBe(false)
  })

  test("Play Demo runs full 5-step sequence to completion and standalone confirm gate approves/denies cleanly", async () => {
    vi.useFakeTimers()
    const { unmount } = render(<Demo agent={sharedAgent} />)
    const region = screen.getByRole("region", { name: "Git Dynamic Island" })

    fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
    expect(region.hasAttribute("data-playing")).toBe(true)

    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(region.hasAttribute("data-expanded")).toBe(true)
    act(() => {
      vi.advanceTimersByTime(1900)
    })
    expect(region.hasAttribute("data-squashed")).toBe(true)
    act(() => {
      vi.advanceTimersByTime(1100)
    })
    expect(region.getAttribute("data-branch")).toBe("main")
    act(() => {
      vi.advanceTimersByTime(1100)
    })
    expect(region.getAttribute("data-branch")).toBe("feat/island-kit")
    act(() => {
      vi.advanceTimersByTime(900)
    })
    expect(region.hasAttribute("data-playing")).toBe(false)
    expect(region.hasAttribute("data-collapsed")).toBe(true)
    expect(region.getAttribute("data-branch")).toBe("feat/island-kit")
    expect(region.hasAttribute("data-squashed")).toBe(true)
    expect(screen.getByText(/e8c401 ↑1/)).toBeTruthy()
    unmount()

    vi.useRealTimers()
    const user = userEvent.setup()
    render(<Demo />)
    await user.click(
      screen.getByRole("button", { name: "Run Agent Squash and Push Mission" })
    )
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "data-agent-confirm Gate"
      )
    })
    await user.click(screen.getByRole("button", { name: "Approve Push" }))
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull()
      expect(screen.getByText(/Pushed · e8c401 ✓/)).toBeTruthy()
    })
  })

  test("backing out of compressor drag below threshold springs back without squashing", () => {
    const view = mount(
      gitIsland,
      { defaultExpanded: true },
      GIT_ISLAND_MARKUP
    )
    try {
      const compressor = view.part("compressor")!
      vi.spyOn(compressor, "getBoundingClientRect").mockReturnValue({
        left: 0,
        top: 0,
        right: 320,
        bottom: 34,
        width: 320,
        height: 34,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      })
      compressor.dispatchEvent(
        new PointerEvent("pointerdown", {
          button: 0,
          buttons: 1,
          pointerId: 9,
          clientX: 20,
          clientY: 16,
          bubbles: true,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          buttons: 1,
          pointerId: 9,
          clientX: 295,
          clientY: 16,
          bubbles: true,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointermove", {
          buttons: 1,
          pointerId: 9,
          clientX: 80,
          clientY: 16,
          bubbles: true,
        })
      )
      document.dispatchEvent(
        new PointerEvent("pointerup", {
          buttons: 0,
          pointerId: 9,
          clientX: 80,
          clientY: 16,
          bubbles: true,
        })
      )
      expect(view.state.repo["feat/island-kit"].squashed).toBe(false)
      expect(view.state.compressPct).toBe(0)
      expect(view.state.dragging).toBe(false)
    } finally {
      view.unmount()
    }
  })
})
