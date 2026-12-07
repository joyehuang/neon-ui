import {
  checkDirection,
  checkServer,
  mount,
  settle,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, test, vi } from "vitest"
import { Demo, meta } from "./index"
import {
  canDockTab,
  clampRatio,
  collectGroups,
  collectSplits,
  countPanes,
  createPresetLayout,
  dockTab,
  findGroup,
  findGroupByTab,
  findSplit,
  hitTestDropZone,
  pruneEmptyGroups,
  setSplitRatioInTree,
  type LayoutNode,
} from "./layout-tree"
import { splitWorkbench } from "./split-workbench"

const agent = createAgent()

const PRIMITIVE_MARKUP = `
  <root aria-label="Test Workbench">
    <split value="split-root" direction="horizontal" ratio="0.56">
      <pane value="pane-editor" aria-label="Pane editor">
        <tablist value="tablist-pane-editor" paneId="pane-editor" aria-label="Editor tabs">
          <tab value="app" paneId="pane-editor" label="App.tsx">App.tsx</tab>
          <tab value="trace" paneId="pane-editor" label="Agent Trace">Agent Trace</tab>
        </tablist>
        <panel value="panel-pane-editor" paneId="pane-editor">Editor body</panel>
        <dropzone value="drop-pane-editor" paneId="pane-editor"></dropzone>
      </pane>
      <gutter value="gutter-split-root" splitId="split-root" direction="horizontal" ratio="0.56" aria-label="Resize main split"></gutter>
      <pane value="pane-side" aria-label="Pane side">
        <tablist value="tablist-pane-side" paneId="pane-side" aria-label="Side tabs">
          <tab value="preview" paneId="pane-side" label="Preview">Preview</tab>
          <tab value="terminal" paneId="pane-side" label="Terminal">Terminal</tab>
        </tablist>
        <panel value="panel-pane-side" paneId="pane-side">Side body</panel>
        <dropzone value="drop-pane-side" paneId="pane-side"></dropzone>
      </pane>
    </split>
    <ghost></ghost>
  </root>
`

describe("layout-tree pure engine", () => {
  test("clamps split ratios between 0.2 and 0.8", () => {
    expect(clampRatio(0.05)).toBe(0.2)
    expect(clampRatio(0.95)).toBe(0.8)
    expect(clampRatio(0.54)).toBe(0.54)
    expect(clampRatio(Number.NaN)).toBe(0.5)
  })

  test("hitTestDropZone classifies 28% edges and center accurately", () => {
    const rect = { left: 100, top: 200, width: 400, height: 300 }
    expect(hitTestDropZone(150, 350, rect)).toBe("left")
    expect(hitTestDropZone(450, 350, rect)).toBe("right")
    expect(hitTestDropZone(300, 230, rect)).toBe("top")
    expect(hitTestDropZone(300, 470, rect)).toBe("bottom")
    expect(hitTestDropZone(300, 350, rect)).toBe("center")
    expect(hitTestDropZone(50, 350, rect)).toBeNull()
  })

  test("dockTab splits edges, merges groups, collapses empty panes, and blocks sole-tab self-split", () => {
    const single = createPresetLayout("single")
    expect(countPanes(single)).toBe(1)

    const splitRight = dockTab(single, "terminal", "pane-main", "right")
    expect(splitRight.type).toBe("split")
    expect(countPanes(splitRight)).toBe(2)
    if (splitRight.type === "split") {
      expect(splitRight.direction).toBe("horizontal")
      expect(splitRight.ratio).toBe(0.5)
    }

    const terminalGroup = findGroupByTab(splitRight, "terminal")!
    expect(terminalGroup.tabs).toEqual(["terminal"])
    expect(canDockTab(splitRight, "terminal", terminalGroup.id, "right")).toBe(false)
    expect(canDockTab(splitRight, "terminal", terminalGroup.id, "left")).toBe(false)
    expect(canDockTab(splitRight, "terminal", terminalGroup.id, "center")).toBe(false)
    expect(dockTab(splitRight, "terminal", terminalGroup.id, "bottom")).toBe(splitRight)

    const merged = dockTab(splitRight, "terminal", "pane-main", "center")
    expect(merged.type).toBe("group")
    expect(countPanes(merged)).toBe(1)
    expect(findGroup(merged, "pane-main")?.tabs).toContain("terminal")
    expect(findGroup(merged, "pane-main")?.activeTab).toBe("terminal")
  })

  test("setSplitRatioInTree and pruneEmptyGroups maintain valid trees", () => {
    const debug = createPresetLayout("debug-3")
    const resized = setSplitRatioInTree(debug, "split-main", 0.99)
    expect(findSplit(resized, "split-main")?.ratio).toBe(0.8)

    const broken: LayoutNode = {
      type: "split",
      id: "split-dead",
      direction: "horizontal",
      ratio: 0.5,
      first: { type: "group", id: "empty", tabs: [], activeTab: "app" },
      second: { type: "group", id: "live", tabs: ["app"], activeTab: "app" },
    }
    const pruned = pruneEmptyGroups(broken)
    expect(pruned?.type).toBe("group")
    expect(pruned?.id).toBe("live")
  })
})

describe("splitWorkbench primitive", () => {
  test("renders cleanly on server and supports LTR/RTL", async () => {
    checkServer(splitWorkbench, {}, PRIMITIVE_MARKUP)
    await checkDirection(splitWorkbench, {}, PRIMITIVE_MARKUP)
  })

  test("roving focus navigates tabs and keyboard resizes gutter with undo/redo", async () => {
    const view = mount(splitWorkbench, {}, PRIMITIVE_MARKUP)
    try {
      const appTab = view.part("tab", "app")!
      const traceTab = view.part("tab", "trace")!
      const gutter = view.part("gutter", "gutter-split-root")!

      expect(appTab.getAttribute("tabindex")).toBe("0")
      expect(traceTab.getAttribute("tabindex")).toBe("-1")

      await view.keys("Tab", "ArrowRight")
      expect(document.activeElement).toBe(traceTab)
      expect(findGroup(view.state.layout, "pane-editor")?.activeTab).toBe("trace")

      gutter.focus()
      await view.keys("ArrowRight")
      expect(findSplit(view.state.layout, "split-root")?.ratio).toBe(0.61)
      expect(view.state.canUndo).toBe(true)

      await view.keys("Home")
      expect(findSplit(view.state.layout, "split-root")?.ratio).toBe(0.2)

      await view.keys("End")
      expect(findSplit(view.state.layout, "split-root")?.ratio).toBe(0.8)

      expect(view.api.undoLayout()).toBe(true)
      expect(findSplit(view.state.layout, "split-root")?.ratio).toBe(0.56)
      expect(view.api.redoLayout()).toBe(true)
      expect(findSplit(view.state.layout, "split-root")?.ratio).toBe(0.8)
    } finally {
      view.unmount()
    }
  })
})

describe("Demo X3: IDE Magnetic Split Panes", () => {
  test("exports expected demo metadata", () => {
    expect(meta.id).toBe("20-split-panes")
    expect(meta.number).toBe("X3")
    expect(meta.title).toBe("IDE · Magnetic Split Panes")
    expect(meta.inspiredBy).toBe("Zed · VS Code · Arc Splits")
  })

  test("clicking a tab below drag threshold switches tabs without splitting", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    await act(settle)

    const traceTab = screen.getByRole("tab", { name: /Agent Trace/ })
    expect(traceTab.getAttribute("aria-selected")).toBe("false")

    await user.click(traceTab)
    expect(traceTab.getAttribute("aria-selected")).toBe("true")
    expect(document.querySelectorAll("[data-slot='split-workbench-pane']")).toHaveLength(2)
  })

  test("real pointer drag of a tab to right edge creates horizontal split, then dragging to center merges groups", async () => {
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        const slot = this.getAttribute("data-slot")
        const paneId = this.getAttribute("data-pane-id")
        if (slot === "split-workbench-pane") {
          const splitActive =
            document.querySelectorAll('[data-slot="split-workbench-pane"]')
              .length > 1
          if (paneId === "pane-main") {
            return new DOMRect(0, 0, splitActive ? 500 : 1000, 600)
          }
          if (paneId === "pane-1") return new DOMRect(500, 0, 500, 600)
          return new DOMRect(0, 0, 500, 600)
        }
        return new DOMRect(0, 0, 120, 32)
      })

    try {
      const user = userEvent.setup()
      render(<Demo agent={agent} />)
      await act(settle)

      await user.click(screen.getByRole("button", { name: "Single" }))
      expect(document.querySelectorAll("[data-slot='split-workbench-pane']")).toHaveLength(1)

      const terminalTab = screen.getByRole("tab", { name: /Terminal/ })
      const mainPane = document.querySelector<HTMLElement>(
        '[data-slot="split-workbench-pane"][data-pane-id="pane-main"]'
      )!

      fireEvent.pointerDown(terminalTab, {
        clientX: 200,
        clientY: 16,
        button: 0,
        pointerId: 1,
        pointerType: "mouse",
      })
      fireEvent.pointerMove(window, {
        clientX: 900,
        clientY: 300,
        pointerId: 1,
        pointerType: "mouse",
      })

      expect(mainPane.getAttribute("data-drop-zone")).toBe("right")
      const ghost = document.querySelector<HTMLElement>(
        '[data-slot="split-workbench-ghost"]'
      )!
      expect(ghost.hasAttribute("data-visible")).toBe(true)
      expect(ghost.style.getPropertyValue("--ghost-x")).toBe("900px")
      expect(ghost.style.getPropertyValue("--ghost-y")).toBe("300px")
      expect(within(mainPane).getByText("SPLIT RIGHT")).toBeTruthy()

      fireEvent.pointerUp(window, {
        clientX: 900,
        clientY: 300,
        pointerId: 1,
        pointerType: "mouse",
      })

      expect(ghost.hasAttribute("data-visible")).toBe(false)
      const panesAfterSplit = document.querySelectorAll<HTMLElement>(
        '[data-slot="split-workbench-pane"]'
      )
      expect(panesAfterSplit).toHaveLength(2)
      const splitEl = document.querySelector<HTMLElement>(
        '[data-slot="split-workbench-split"]'
      )!
      expect(splitEl.getAttribute("data-direction")).toBe("horizontal")

      const movedTerminalTab = screen.getByRole("tab", { name: /Terminal/ })
      const terminalPaneId = movedTerminalTab.getAttribute("data-pane-id")!
      expect(terminalPaneId).toBe("pane-1")

      // Sole tab dragged onto its own right edge must not show a drop zone or self-split.
      fireEvent.pointerDown(movedTerminalTab, {
        clientX: 540,
        clientY: 16,
        button: 0,
        pointerId: 2,
        pointerType: "mouse",
      })
      fireEvent.pointerMove(window, {
        clientX: 950,
        clientY: 300,
        pointerId: 2,
        pointerType: "mouse",
      })
      const selfPane = document.querySelector<HTMLElement>(
        `[data-slot="split-workbench-pane"][data-pane-id="${terminalPaneId}"]`
      )!
      expect(selfPane.getAttribute("data-drop-zone")).toBeNull()
      fireEvent.keyDown(document, { key: "Escape" })
      expect(ghost.hasAttribute("data-visible")).toBe(false)

      // Drag terminal tab back to the center of pane-main to merge and auto-collapse pane-1.
      fireEvent.pointerDown(movedTerminalTab, {
        clientX: 540,
        clientY: 16,
        button: 0,
        pointerId: 3,
        pointerType: "mouse",
      })
      fireEvent.pointerMove(window, {
        clientX: 250,
        clientY: 300,
        pointerId: 3,
        pointerType: "mouse",
      })
      const leftPane = document.querySelector<HTMLElement>(
        '[data-slot="split-workbench-pane"][data-pane-id="pane-main"]'
      )!
      expect(leftPane.getAttribute("data-drop-zone")).toBe("center")
      expect(within(leftPane).getByText("DOCK IN GROUP")).toBeTruthy()

      fireEvent.pointerUp(window, {
        clientX: 250,
        clientY: 300,
        pointerId: 3,
        pointerType: "mouse",
      })

      expect(
        document.querySelectorAll('[data-slot="split-workbench-pane"]')
      ).toHaveLength(1)
      expect(
        screen.getByRole("tab", { name: /Terminal/ }).getAttribute("data-pane-id")
      ).toBe("pane-main")
    } finally {
      rectSpy.mockRestore()
    }
  })

  test("split gutter supports pointer drag resize, Escape cancel, and keyboard Arrow resizing", async () => {
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        if (this.getAttribute("data-slot") === "split-workbench-split") {
          return new DOMRect(0, 0, 1000, 600)
        }
        return new DOMRect(0, 0, 500, 600)
      })

    try {
      const user = userEvent.setup()
      render(<Demo agent={agent} />)
      await act(settle)

      const gutter = screen.getByRole("separator", {
        name: /Resize horizontal split/,
      })
      expect(gutter.getAttribute("aria-orientation")).toBe("vertical")
      expect(gutter.getAttribute("aria-valuenow")).toBe("56")

      // Pointer drag to 70% of 1000px split container.
      fireEvent.pointerDown(gutter, {
        clientX: 560,
        clientY: 300,
        button: 0,
        pointerId: 4,
        pointerType: "mouse",
      })
      fireEvent.pointerMove(window, {
        clientX: 700,
        clientY: 300,
        pointerId: 4,
        pointerType: "mouse",
      })
      expect(gutter.getAttribute("aria-valuenow")).toBe("70")

      fireEvent.pointerUp(window, {
        clientX: 700,
        clientY: 300,
        pointerId: 4,
        pointerType: "mouse",
      })
      expect(gutter.getAttribute("aria-valuenow")).toBe("70")
      const splitEl = document.querySelector<HTMLElement>(
        '[data-slot="split-workbench-split"]'
      )!
      expect(splitEl.style.getPropertyValue("--split-ratio")).toBe("70.00%")

      // Escape during pointer drag reverts to pre-drag ratio (70%).
      fireEvent.pointerDown(gutter, {
        clientX: 700,
        clientY: 300,
        button: 0,
        pointerId: 5,
        pointerType: "mouse",
      })
      fireEvent.pointerMove(window, {
        clientX: 300,
        clientY: 300,
        pointerId: 5,
        pointerType: "mouse",
      })
      expect(gutter.getAttribute("aria-valuenow")).toBe("30")
      fireEvent.keyDown(document, { key: "Escape" })
      expect(gutter.getAttribute("aria-valuenow")).toBe("70")

      // pointercancel and lostpointercapture cleanly revert active resize.
      fireEvent.pointerDown(gutter, {
        clientX: 700,
        clientY: 300,
        button: 0,
        pointerId: 6,
        pointerType: "mouse",
      })
      fireEvent.pointerMove(window, {
        clientX: 400,
        clientY: 300,
        pointerId: 6,
        pointerType: "mouse",
      })
      expect(gutter.getAttribute("aria-valuenow")).toBe("40")
      fireEvent.pointerCancel(window, { pointerId: 6, pointerType: "mouse" })
      expect(gutter.getAttribute("aria-valuenow")).toBe("70")

      // Double-clicking gutter resets split cleanly to 50%, keyboard steps by 5%.
      fireEvent.doubleClick(gutter)
      expect(gutter.getAttribute("aria-valuenow")).toBe("50")
      gutter.focus()
      await user.keyboard("{ArrowRight}")
      expect(gutter.getAttribute("aria-valuenow")).toBe("55")

      // Switch to Debug 3-Pane and resize vertical gutter with ArrowDown.
      await user.click(screen.getByRole("button", { name: "Debug 3-Pane" }))
      const vGutter = screen.getByRole("separator", {
        name: /Resize vertical split/,
      })
      expect(vGutter.getAttribute("aria-orientation")).toBe("horizontal")
      expect(vGutter.getAttribute("aria-valuenow")).toBe("58")
      vGutter.focus()
      await user.keyboard("{ArrowDown}")
      expect(vGutter.getAttribute("aria-valuenow")).toBe("63")
    } finally {
      rectSpy.mockRestore()
    }
  })

  test("agent snapshot names every control and agent.act() orchestrates layout with Undo", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    await act(settle)

    const mounted = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const entry of mounted) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no label`
      ).toBeTruthy()
    }

    const labels = mounted.map((entry) => entry.label)
    for (const expected of [
      "IDE Split Workbench",
      "Single",
      "2-Col Review",
      "Debug 3-Pane",
      "Agent: Arrange Debug Layout",
      "Undo",
    ]) {
      expect(labels).toContain(expected)
    }

    const workbench = mounted.find(
      (entry) => entry.label === "IDE Split Workbench"
    )!
    expect(workbench.actions).toEqual(
      expect.arrayContaining([
        "dockTab",
        "setSplitRatio",
        "applyPreset",
        "focusTab",
        "undoLayout",
      ])
    )
    expect(workbench.items?.length).toBe(4)

    // 1-click Agent: Arrange Debug Layout runs agent.act() to create 3 panes.
    await user.click(
      screen.getByRole("button", { name: "Agent: Arrange Debug Layout" })
    )
    await act(settle)

    expect(
      document.querySelectorAll('[data-slot="split-workbench-pane"]')
    ).toHaveLength(3)
    expect(
      screen.getByRole("separator", { name: /Resize vertical split/ })
    ).toBeTruthy()

    // Undo cleanly reverts back to 2-Col Review.
    await user.click(screen.getByRole("button", { name: "Undo" }))
    await act(settle)
    expect(
      document.querySelectorAll('[data-slot="split-workbench-pane"]')
    ).toHaveLength(2)

    // Direct batched agent.act() call: dock Terminal bottom + adjust split ratio + focus trace.
    const result = await agent.act({
      steps: [
        {
          ref: "IDE Split Workbench",
          action: "dockTab",
          args: ["terminal", "pane-side", "bottom"],
        },
        {
          ref: "IDE Split Workbench",
          action: "setSplitRatio",
          args: ["split-root", 0.62],
        },
        {
          ref: "IDE Split Workbench",
          action: "focusTab",
          args: ["trace"],
        },
      ],
    })
    await act(settle)

    expect(result.ok, result.error?.message).toBe(true)
    expect(
      document.querySelectorAll('[data-slot="split-workbench-pane"]')
    ).toHaveLength(3)
    const mainGutter = screen.getByRole("separator", {
      name: /Resize horizontal split/,
    })
    expect(mainGutter.getAttribute("aria-valuenow")).toBe("62")
    expect(
      screen.getByRole("tab", { name: /Agent Trace/ }).getAttribute("aria-selected")
    ).toBe("true")
    expect(collectGroups(createPresetLayout("debug-3"))).toHaveLength(3)
    expect(collectSplits(createPresetLayout("debug-3"))).toHaveLength(2)

    // Agent can also call undoLayout directly.
    const undoRes = await agent.act({
      steps: [{ ref: "IDE Split Workbench", action: "undoLayout" }],
    })
    await act(settle)
    expect(undoRes.ok, undoRes.error?.message).toBe(true)
    expect(mainGutter.getAttribute("aria-valuenow")).toBe("56")
  })
})
