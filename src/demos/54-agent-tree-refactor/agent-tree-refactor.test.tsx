import { settle } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, test, vi } from "vitest"
import { Demo, meta } from "./index"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

const agent = createAgent()

function getTreeItem(container: HTMLElement, value: string): HTMLElement | null {
  return container.querySelector<HTMLElement>(
    `[role="treeitem"][data-node-value="${value}"]`
  )
}

describe("A07 · AST Tree · Focus Recovery & Surgery", () => {
  test("exports gallery metadata and renders editorial monorepo tree with inspector & telemetry", () => {
    expect(meta.id).toBe("54-agent-tree-refactor")
    expect(meta.number).toBe("A07")
    expect(meta.title).toBe("AST Tree · Focus Recovery & Surgery")
    expect(meta.inspiredBy).toBe("Zed Editor · Linear · GitHub File Tree")
    expect(meta.uiSdkBehaviors).toEqual([
      "Tree",
      "createFocusRecovery",
      "Button",
      "createAgent",
    ])

    const { container } = render(<Demo agent={agent} />)

    const tree = screen.getByRole("tree", { name: "Monorepo File Tree" })
    expect(tree).toBeTruthy()
    expect(getTreeItem(container, "packages")?.getAttribute("aria-expanded")).toBe("true")
    expect(getTreeItem(container, "packages/core")?.getAttribute("aria-expanded")).toBe("false")
    expect(getTreeItem(container, "apps/web")?.getAttribute("aria-expanded")).toBe("true")
    expect(getTreeItem(container, "legacy")?.getAttribute("aria-expanded")).toBe("false")

    expect(
      getTreeItem(container, "apps/web/workbench.tsx")?.getAttribute("aria-selected")
    ).toBe("true")
    expect(screen.getByText(/0 BODY DROPS · LOCKED/i)).toBeTruthy()
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "Agent: Migrate 3 Buried Legacy Files" })
    ).toBeTruthy()
    expect(screen.getByRole("button", { name: "Restore Monorepo" })).toBeTruthy()
  })

  test("supports WAI-ARIA TreeView arrow expand/collapse, child traversal, typeahead, and Home/End", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={agent} />)

    const packagesFolder = getTreeItem(container, "packages")!
    const coreFolder = getTreeItem(container, "packages/core")!
    expect(coreFolder).toBeTruthy()
    expect(coreFolder.getAttribute("aria-expanded")).toBe("false")

    packagesFolder.focus()
    await user.keyboard("{ArrowDown}")
    expect(document.activeElement).toBe(coreFolder)

    await user.keyboard("{ArrowRight}")
    expect(coreFolder.getAttribute("aria-expanded")).toBe("true")
    const routerItem = getTreeItem(container, "packages/core/router.ts")!
    expect(routerItem).toBeTruthy()

    await user.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(routerItem)
    expect(routerItem.getAttribute("aria-selected")).toBe("true")
    const inspector = screen.getByLabelText("File AST and Patch Inspector")
    expect(within(inspector).getAllByText("createRouter").length).toBeGreaterThanOrEqual(2)

    await user.keyboard("{ArrowLeft}")
    expect(document.activeElement).toBe(coreFolder)

    await user.keyboard("{ArrowLeft}")
    expect(coreFolder.getAttribute("aria-expanded")).toBe("false")

    await user.keyboard("{End}")
    expect(document.activeElement).toBe(getTreeItem(container, "legacy"))

    await user.keyboard("{Home}")
    expect(document.activeElement).toBe(packagesFolder)

    await user.keyboard("s")
    expect(document.activeElement).toBe(getTreeItem(container, "services"))
  })

  test("recovers focus to next sibling without dropping to document.body on Delete and Archive Selected File", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={agent} />)

    await user.click(screen.getByRole("button", { name: "Expand All" }))

    const polyfillItem = getTreeItem(container, "legacy/adapters/polyfill.ts")!
    const xmlBridgeItem = getTreeItem(container, "legacy/adapters/xml-bridge.ts")!
    const v1ClientItem = getTreeItem(container, "legacy/adapters/v1-client.ts")!
    expect(polyfillItem).toBeTruthy()
    expect(xmlBridgeItem).toBeTruthy()

    await user.click(polyfillItem)
    expect(document.activeElement).toBe(polyfillItem)

    await user.keyboard("{Delete}")
    await act(settle)

    expect(getTreeItem(container, "legacy/adapters/polyfill.ts")).toBeNull()
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement).toBe(xmlBridgeItem)

    const telemetry = screen.getByLabelText("Focus Anchor Telemetry")
    expect(within(telemetry).getByText("0 BODY DROPS · LOCKED")).toBeTruthy()
    expect(within(telemetry).getByText(/NEXT SIBLING/i)).toBeTruthy()
    expect(within(telemetry).getByText(/1 hop · 0 drops/i)).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Archive Selected File" }))
    await act(settle)

    expect(getTreeItem(container, "legacy/adapters/xml-bridge.ts")).toBeNull()
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement).toBe(v1ClientItem)
    expect(within(telemetry).getByText(/2 hops · 0 drops/i)).toBeTruthy()

    const lastSibling = getTreeItem(container, "legacy/adapters/adapters.test.ts")!
    const prevSibling = getTreeItem(container, "legacy/adapters/dom-shim.ts")!
    await user.click(lastSibling)
    await user.keyboard("{Delete}")
    await act(settle)

    expect(getTreeItem(container, "legacy/adapters/adapters.test.ts")).toBeNull()
    expect(document.activeElement).toBe(prevSibling)
    expect(within(telemetry).getByText(/PREV SIBLING/i)).toBeTruthy()
    expect(within(telemetry).getByText(/3 hops · 0 drops/i)).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Restore Monorepo" }))
    expect(getTreeItem(container, "legacy/adapters/polyfill.ts")).toBeNull()
    await user.click(screen.getByRole("button", { name: "Expand All" }))
    expect(getTreeItem(container, "legacy/adapters/polyfill.ts")).toBeTruthy()
    expect(getTreeItem(container, "legacy/adapters/xml-bridge.ts")).toBeTruthy()
  })

  test("Agent: Migrate 3 Buried Legacy Files expands collapsed legacy/adapters and migrates all 3 files in 1 batch", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo agent={agent} />)

    expect(getTreeItem(container, "legacy")?.getAttribute("aria-expanded")).toBe("false")
    expect(getTreeItem(container, "legacy/adapters/xml-bridge.ts")).toBeNull()

    await user.click(
      screen.getByRole("button", { name: "Agent: Migrate 3 Buried Legacy Files" })
    )

    await waitFor(() => {
      expect(screen.getByText(/1-call agent\.act\(\)/i)).toBeTruthy()
    })

    expect(screen.getByText("3/3 migrated")).toBeTruthy()
    expect(getTreeItem(container, "legacy")?.getAttribute("aria-expanded")).toBe("true")
    expect(getTreeItem(container, "legacy/adapters")?.getAttribute("aria-expanded")).toBe("true")

    for (const target of [
      "legacy/adapters/xml-bridge.ts",
      "legacy/adapters/v1-client.ts",
      "legacy/adapters/dom-shim.ts",
    ]) {
      const row = getTreeItem(container, target)
      expect(row, `${target} should be visible after agent batch`).toBeTruthy()
      expect(row?.getAttribute("data-node-status")).toBe("migrated")
    }

    expect(
      getTreeItem(container, "legacy/adapters/polyfill.ts")?.getAttribute("data-node-status")
    ).toBe("legacy")
  })

  test("Play Demo runs 8.5s choreography and Stop halts timers cleanly", async () => {
    vi.useFakeTimers()
    const { container } = render(<Demo agent={agent} />)

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(650)
    })
    expect(getTreeItem(container, "packages/core")?.getAttribute("aria-expanded")).toBe("true")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1150)
    })
    expect(
      getTreeItem(container, "packages/core/router.ts")?.getAttribute("aria-selected")
    ).toBe("true")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2600)
    })
    expect(getTreeItem(container, "legacy/adapters")?.getAttribute("aria-expanded")).toBe("true")
    expect(
      getTreeItem(container, "legacy/adapters/xml-bridge.ts")?.getAttribute("data-node-status")
    ).toBe("migrated")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2600)
    })
    expect(getTreeItem(container, "legacy/adapters/polyfill.ts")).toBeNull()
    expect(document.activeElement).toBe(
      getTreeItem(container, "legacy/adapters/xml-bridge.ts")
    )

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600)
    })
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000)
    })
    expect(getTreeItem(container, "packages/core")?.getAttribute("aria-expanded")).toBe("false")
  })

  test("exposes every control in agent.snapshot() and executes direct agent.act() tree + patch steps", async () => {
    const { container } = render(<Demo agent={agent} />)

    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const expectedLabel of [
      "Monorepo File Tree",
      "Play Demo",
      "Agent: Migrate 3 Buried Legacy Files",
      "Restore Monorepo",
      "Expand All",
      "Collapse All",
      "Apply AST Patch",
      "Archive Selected File",
    ]) {
      expect(labels, `${expectedLabel} missing from snapshot`).toContain(
        expectedLabel
      )
    }

    const queried = await agent.query({ within: "Monorepo File Tree" })
    expect(Array.isArray(queried)).toBe(true)
    if (Array.isArray(queried)) {
      const itemValues = (queried[0]?.items ?? []).map((item) => item.value)
      expect(itemValues).toContain("legacy/adapters/xml-bridge.ts")
      expect(itemValues).toContain("legacy/adapters/polyfill.ts")
    }

    const result = await agent.act({
      steps: [
        { ref: "Monorepo File Tree", action: "expand", args: ["packages/core"] },
        {
          ref: "Monorepo File Tree",
          action: "setValue",
          args: ["packages/core/router.ts"],
        },
        { ref: "Monorepo File Tree", action: "expand", args: ["legacy"] },
        {
          ref: "Monorepo File Tree",
          action: "expand",
          args: ["legacy/adapters"],
        },
        {
          ref: "Monorepo File Tree",
          action: "setValue",
          args: ["legacy/adapters/v1-client.ts"],
        },
        { ref: "Apply AST Patch", action: "press" },
      ],
    })

    expect(result.ok, result.error?.message).toBe(true)
    expect(getTreeItem(container, "packages/core")?.getAttribute("aria-expanded")).toBe("true")
    expect(
      getTreeItem(container, "legacy/adapters/v1-client.ts")?.getAttribute(
        "data-node-status"
      )
    ).toBe("migrated")
  })
})
