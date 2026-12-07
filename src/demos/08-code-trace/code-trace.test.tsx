import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import { describe, expect, test } from "vitest"
import {
  INITIAL_PIPELINE_EXPANDED,
  INITIAL_PIPELINE_ROWS,
  PIPELINE_GROUPS,
  PIPELINE_LABELS,
  PIPELINE_LOCKED,
  SLOWEST_TELEMETRY_SPAN,
  TELEMETRY_SPANS,
} from "./data"
import { Demo, meta } from "./index"
import { pipelineTree } from "./pipeline-tree"
import { telemetryStream } from "./telemetry-stream"

const sharedAgent = createAgent()

describe("pipelineTree primitive (createTreeReorder + createTreeCollection)", () => {
  const sampleRows = [
    { key: "stage-a", depth: 0 },
    { key: "step-1", depth: 1 },
    { key: "step-2", depth: 1 },
    { key: "stage-b", depth: 0 },
    { key: "step-3", depth: 1 },
  ]
  const sampleLabels = {
    "stage-a": "Stage A",
    "step-1": "Step One",
    "step-2": "Step Two",
    "stage-b": "Stage B",
    "step-3": "Step Three",
  }
  const sampleMarkup = `<root aria-label="Pipeline">
    <row value="stage-a"><toggle value="stage-a">></toggle>Stage A</row>
    <row value="step-1">Step One</row>
    <row value="step-2">Step Two</row>
    <row value="stage-b"><toggle value="stage-b">></toggle>Stage B</row>
    <row value="step-3">Step Three</row>
  </root>`

  test("renders safely on the server and mirrors arrow keys in RTL", async () => {
    const html = checkServer(
      pipelineTree,
      {
        defaultRows: sampleRows,
        defaultExpanded: ["stage-a", "stage-b"],
        labels: sampleLabels,
        groups: ["stage-a", "stage-b"],
      },
      sampleMarkup
    )
    expect(html).toContain('role="tree"')
    expect(html).toContain('role="treeitem"')
    expect(html).toContain('aria-level="2"')

    await checkDirection(
      pipelineTree,
      {
        defaultRows: sampleRows,
        defaultExpanded: [],
        labels: sampleLabels,
        groups: ["stage-a", "stage-b"],
      },
      `<root aria-label="Pipeline">
        <row value="stage-a">Stage A</row>
        <row value="stage-b">Stage B</row>
      </root>`
    )
  })

  test("supports keyboard expand/collapse, roving focus, and keyboard reordering with Escape cancel", async () => {
    const view = mount(
      pipelineTree,
      {
        defaultRows: sampleRows,
        defaultExpanded: ["stage-a", "stage-b"],
        labels: sampleLabels,
        groups: ["stage-a", "stage-b"],
        locked: ["stage-a"],
        maxDepth: 2,
      },
      sampleMarkup
    )

    try {
      const rows = Array.from(view.root.querySelectorAll('[role="treeitem"]'))
      const tabbables = rows.filter((el) => el.getAttribute("tabindex") === "0")
      expect(tabbables).toHaveLength(1)

      await view.keys("Tab")
      expect(document.activeElement).toBe(view.part("row", "stage-a"))

      await view.keys("ArrowLeft")
      expect(view.state.expanded).not.toContain("stage-a")
      expect(view.part("row", "stage-a")?.getAttribute("aria-expanded")).toBe(
        "false"
      )

      await view.keys("ArrowRight")
      expect(view.state.expanded).toContain("stage-a")
      expect(view.part("row", "stage-a")?.getAttribute("aria-expanded")).toBe(
        "true"
      )

      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("row", "step-1"))

      await view.keys("Space", "ArrowDown", "Escape")
      expect(view.state.rows.map((r) => r.key)).toEqual([
        "stage-a",
        "step-1",
        "step-2",
        "stage-b",
        "step-3",
      ])

      await view.keys("Space", "ArrowDown", "Space")
      expect(view.state.rows.map((r) => r.key)).toEqual([
        "stage-a",
        "step-2",
        "step-1",
        "stage-b",
        "step-3",
      ])
      expect(
        view.changes.some(
          (entry) =>
            entry.key === "rows" &&
            entry.reason === "move-key" &&
            entry.source === "keyboard"
        )
      ).toBe(true)

      expect(view.api.indent("step-1")).toBe(true)
      expect(
        view.state.rows.find((row) => row.key === "step-1")?.depth
      ).toBe(2)

      expect(view.api.outdent("step-1")).toBe(true)
      expect(
        view.state.rows.find((row) => row.key === "step-1")?.depth
      ).toBe(1)

      expect(() => view.api.moveRow("stage-a", null, 0)).toThrow(/locked/i)
      expect(view.api.resetRows()).toBe(true)
      expect(view.state.rows.map((r) => r.key)).toEqual([
        "stage-a",
        "step-1",
        "step-2",
        "stage-b",
        "step-3",
      ])
    } finally {
      view.unmount()
    }
  })

  test("toggles branch expansion when clicking the toggle chevron", async () => {
    const view = mount(
      pipelineTree,
      {
        defaultRows: INITIAL_PIPELINE_ROWS,
        defaultExpanded: INITIAL_PIPELINE_EXPANDED,
        labels: PIPELINE_LABELS,
        groups: PIPELINE_GROUPS,
        locked: PIPELINE_LOCKED,
      },
      `<root aria-label="Pipeline">
        <row value="stage-acquire"><toggle value="stage-acquire">></toggle>Acquire</row>
        <row value="dom-snapshot">Snapshot</row>
      </root>`
    )
    try {
      const toggle = view.part("toggle", "stage-acquire")!
      await view.click(toggle)
      expect(view.state.expanded).not.toContain("stage-acquire")
      await view.click(toggle)
      expect(view.state.expanded).toContain("stage-acquire")
    } finally {
      view.unmount()
    }
  })
})

describe("telemetryStream primitive (createVirtualizer)", () => {
  test("renders safely on the server with windowed slice of 1,000 spans", () => {
    const html = checkServer(
      telemetryStream,
      { items: TELEMETRY_SPANS, rowHeight: 36, overscan: 4 },
      `<root aria-label="Telemetry Stream"><spacer><row value="span-0001" index="0" start="0" size="36">span-0001</row></spacer></root>`
    )
    expect(html).toContain('role="listbox"')
    expect(html).toContain('role="option"')
    expect(html).toContain('aria-setsize="1000"')
  })

  test("windows 1,000 rows, updates on scroll, and navigates via keyboard", async () => {
    const view = mount(
      telemetryStream,
      { items: TELEMETRY_SPANS, rowHeight: 36, overscan: 4 },
      `<root aria-label="Telemetry Stream"><spacer><row value="span-0001" index="0" start="0" size="36">span-0001</row><row value="span-0002" index="1" start="36" size="36">span-0002</row></spacer></root>`
    )
    try {
      Object.defineProperty(view.root, "clientHeight", {
        configurable: true,
        value: 360,
      })
      view.api.virtual.refresh()
      expect(view.state.visibleItems.length).toBeLessThan(30)
      expect(view.state.totalSize).toBe(36000)

      await view.keys("Tab", "ArrowDown", "Enter")
      expect(view.state.value).toBe("span-0002")
      expect(
        view.changes.some(
          (entry) => entry.key === "value" && entry.source === "keyboard"
        )
      ).toBe(true)

      view.root.scrollTop = 18000
      fireEvent.scroll(view.root)
      await view.settle()
      expect(
        view.state.visibleItems.some((item) => item.index > 450)
      ).toBe(true)
      expect(view.state.visibleItems.length).toBeLessThan(30)

      expect(view.api.jumpToSlowest()).toBe(true)
      expect(view.state.value).toBe(SLOWEST_TELEMETRY_SPAN.id)

      expect(view.api.setFilter("critical")).toBe(true)
      expect(view.state.filtered.length).toBeLessThan(1000)
      expect(
        view.state.filtered.every((span) => span.heat === "critical")
      ).toBe(true)
    } finally {
      view.unmount()
    }
  })
})

describe("Demo 08: Code-Trace Observatory integration & agent readiness", () => {
  test("exports exact demo meta contract", () => {
    expect(meta.id).toBe("08-code-trace")
    expect(meta.number).toBe("08")
    expect(meta.uiSdkBehaviors).toEqual([
      "Waterfall",
      "createTreeReorder",
      "createVirtualizer",
      "Resizable",
    ])
  })

  test("supports Waterfall zoom/expand, virtualized 1,000-span DOM windowing, and Pipeline Tree controls", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    expect(screen.getByText("56,000 ms")).toBeTruthy()
    expect(screen.getByText("17 calls")).toBeTruthy()
    expect(screen.getByText("291.0k tok")).toBeTruthy()

    const waterfallEl = screen.getByRole("treegrid", {
      name: "Execution Trace Waterfall",
    })
    const initialRowCount = within(waterfallEl).getAllByRole("row").length
    expect(initialRowCount).toBeGreaterThan(8)

    await user.click(screen.getByRole("button", { name: "Collapse All Spans" }))
    expect(within(waterfallEl).getAllByRole("row").length).toBe(2)

    await user.click(screen.getByRole("button", { name: "Expand All Spans" }))
    expect(within(waterfallEl).getAllByRole("row").length).toBeGreaterThan(15)

    await user.click(screen.getByRole("button", { name: "Zoom In Timeline" }))
    expect(screen.getByText(/2\.0x\)/)).toBeTruthy()

    await user.click(
      screen.getByRole("button", { name: "Focus Slowest Bottleneck" })
    )
    expect(screen.getByText(/Re-dragged with \+26px horizontal offset/)).toBeTruthy()

    await user.click(
      screen.getByRole("button", { name: "Reset Timeline Range" })
    )
    expect(screen.getByText(/1\.0x\)/)).toBeTruthy()

    const streamEl = screen.getByRole("listbox", {
      name: "Live Telemetry Stream",
    })
    const renderedOptions = within(streamEl).getAllByRole("option")
    expect(renderedOptions.length).toBeGreaterThan(0)
    expect(renderedOptions.length).toBeLessThan(40)
    expect(renderedOptions[0].getAttribute("aria-setsize")).toBe("1000")

    await user.click(
      screen.getByRole("button", { name: "Jump to Slowest Stream Span" })
    )
    expect(
      screen.getByText(new RegExp(`Selected: ${SLOWEST_TELEMETRY_SPAN.id}`))
    ).toBeTruthy()

    const treeEl = screen.getByRole("tree", {
      name: "Execution Pipeline Tree",
    })
    const itemsBefore = within(treeEl)
      .getAllByRole("treeitem")
      .map((el) => el.textContent)
    await user.click(
      screen.getByRole("button", { name: "Raise Selected Step" })
    )
    const itemsAfter = within(treeEl)
      .getAllByRole("treeitem")
      .map((el) => el.textContent)
    expect(itemsAfter).not.toEqual(itemsBefore)

    await user.click(
      screen.getByRole("button", { name: "Restore Pipeline Order" })
    )
    const itemsRestored = within(treeEl)
      .getAllByRole("treeitem")
      .map((el) => el.textContent)
    expect(itemsRestored).toEqual(itemsBefore)
  })

  test("exposes every visible control with unique labels in agent.snapshot() and executes real batched agent.act() steps", async () => {
    render(<Demo agent={sharedAgent} />)

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const required of [
      "Trace Run",
      "Shared 56s Axis Scale",
      "Execution Trace Waterfall",
      "Execution Pipeline Tree",
      "Live Telemetry Stream",
      "Telemetry Severity Filter",
      "Focus Slowest Bottleneck",
      "Zoom In Timeline",
      "Reset Timeline Range",
      "Expand All Spans",
      "Collapse All Spans",
    ]) {
      expect(labels, `${required} missing from snapshot`).toContain(required)
    }

    expect(
      labels.some((label) => label?.includes("Agent Macro:"))
    ).toBe(false)

    const treeEntry = components.find(
      (entry) => entry.label === "Execution Pipeline Tree"
    )
    expect(treeEntry?.actions).toContain("moveRow")

    const streamEntry = components.find(
      (entry) => entry.label === "Live Telemetry Stream"
    )
    expect(streamEntry?.actions).toContain("jumpToSlowest")

    const actResult = await sharedAgent.act({
      steps: [
        { ref: "Trace Run", action: "setValue", args: ["ui-sdk Bridge Run"] },
        { ref: "Shared 56s Axis Scale", action: "setChecked", args: [true] },
        { ref: "Execution Trace Waterfall", action: "expandAll" },
        { ref: "Live Telemetry Stream", action: "jumpToSlowest" },
        {
          ref: "Execution Pipeline Tree",
          action: "moveRow",
          args: ["policy-guard", "bottleneck-rank", 1],
        },
        {
          ref: "Execution Pipeline Tree",
          action: "select",
          args: ["policy-guard"],
        },
      ],
    })

    expect(actResult.ok, actResult.error?.message).toBe(true)
    expect(screen.getByText("13,000 ms")).toBeTruthy()
    expect(screen.getByText("2 calls")).toBeTruthy()
    expect(screen.getByText("21.8k tok")).toBeTruthy()
    expect(screen.getByText("56s Scale Lock")).toBeTruthy()
    expect(
      screen.getByText(new RegExp(`Selected: ${SLOWEST_TELEMETRY_SPAN.id}`))
    ).toBeTruthy()
    expect(screen.getByText(/last source: agent/i)).toBeTruthy()

    const treeEl = screen.getByRole("tree", {
      name: "Execution Pipeline Tree",
    })
    const renderedTreeLabels = within(treeEl)
      .getAllByRole("treeitem")
      .map((el) => el.textContent ?? "")
    const guardIdx = renderedTreeLabels.findIndex((t) =>
      t.includes("guard.checkPermissions()")
    )
    const rankIdx = renderedTreeLabels.findIndex((t) =>
      t.includes("profiler.rankHotspots()")
    )
    expect(guardIdx).toBeGreaterThan(-1)
    expect(rankIdx).toBeGreaterThan(-1)
    expect(guardIdx).toBeLessThan(rankIdx)

    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: "Inspect Live Snapshot" })
    )
    expect(screen.getByText("Last agent.act() result")).toBeTruthy()

    await user.click(
      screen.getByRole("button", {
        name: "Agent Macro: Diagnose Slowest Bottleneck (4 steps)",
      })
    )
    expect(await screen.findByText("ACT OK")).toBeTruthy()
    expect(screen.getByText("56,000 ms")).toBeTruthy()
  })
})
