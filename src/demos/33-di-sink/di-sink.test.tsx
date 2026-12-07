import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import {
  buildContextManifest,
  CORE_ASSET_IDS,
  DESK_ASSETS,
  resolveAssetId,
} from "./data"
import { Demo, meta } from "./index"
import { sinkIsland } from "./sink-island"

const sharedAgent = createAgent()

const PRIMITIVE_MARKUP = `
  <root aria-label="Asset Drop Sink">
    <stage>
      <island>
        <pill aria-label="Toggle staged shelf">Shelf</pill>
        <tray aria-label="Staged tray">
          <eject value="hero.svg" aria-label="Eject hero.svg">Eject</eject>
          <eject value="schema.sql" aria-label="Eject schema.sql">Eject</eject>
        </tray>
      </island>
      <desk aria-label="Studio desk assets">
        <asset value="hero.svg">hero.svg</asset>
        <asset value="schema.sql">schema.sql</asset>
        <asset value="trace.json">trace.json</asset>
        <asset value="tokens.css">tokens.css</asset>
        <asset value="patch.diff">patch.diff</asset>
      </desk>
      <ghost></ghost>
    </stage>
  </root>
`

function mockStageAndIslandRects(root: ParentNode) {
  const stage = root.querySelector('[data-slot="sink-island-stage"]')
  const island = root.querySelector('[data-slot="sink-island-island"]')
  if (!stage || !island) {
    throw new Error("Expected stage and island slots to be mounted")
  }
  vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 1080, 600)
  )
  vi.spyOn(island, "getBoundingClientRect").mockReturnValue(
    new DOMRect(422, 14, 236, 42)
  )
  return { stage: stage as HTMLElement, island: island as HTMLElement }
}

function sendPointer(
  target: Element,
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  x: number,
  y: number,
  pointerId = 1
) {
  fireEvent(
    target,
    new PointerEvent(type, {
      clientX: x,
      clientY: y,
      button: 0,
      pointerId,
      pointerType: "mouse",
      bubbles: true,
    })
  )
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("33-di-sink data utilities", () => {
  test("resolves assets by filename, path, or basename and builds context manifest", () => {
    expect(resolveAssetId("hero.svg")).toBe("hero.svg")
    expect(resolveAssetId("db/schema.sql")).toBe("schema.sql")
    expect(resolveAssetId("patch")).toBe("patch.diff")
    expect(() => resolveAssetId("missing.bin")).toThrow(/Unknown asset/)

    const manifest = buildContextManifest(["hero.svg", "schema.sql"])
    expect(manifest.fileCount).toBe(2)
    expect(manifest.totalKb).toBe("22.8 KB")
    expect(manifest.totalTokens).toBe(950)
    expect(manifest.text).toContain("assets/hero.svg")
    expect(manifest.text).toContain("db/schema.sql")
  })
})

describe("sinkIsland primitive", () => {
  test("stages, expands, bundles, ejects, and clears via API and keyboard", async () => {
    const view = mount(sinkIsland, {}, PRIMITIVE_MARKUP)
    try {
      expect(view.state.stagedIds).toEqual([])
      expect(view.part("tray")?.isConnected).toBe(false)

      const firstAsset = view.part("asset", "hero.svg")!
      firstAsset.focus()
      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(view.part("asset", "schema.sql"))

      await view.keys("Enter")
      expect(view.state.stagedIds).toEqual(["schema.sql"])
      expect(view.changes.at(-1)).toMatchObject({
        key: "stagedIds",
        reason: "item-press",
      })

      expect(view.api.stageAsset("hero.svg")).toBe(true)
      expect(view.state.stagedIds).toEqual(["schema.sql", "hero.svg"])

      view.part("pill")!.click()
      expect(view.state.expanded).toBe(true)
      expect(view.part("tray")?.isConnected).toBe(true)

      const manifest = view.api.bundleTray()
      expect(manifest?.fileCount).toBe(2)
      expect(view.root.hasAttribute("data-bundled")).toBe(true)

      await view.keys("Escape")
      expect(view.state.expanded).toBe(false)
      expect(document.activeElement).toBe(view.part("pill"))

      expect(view.api.ejectAsset("hero.svg")).toBe(true)
      expect(view.state.stagedIds).toEqual(["schema.sql"])

      expect(view.api.clearTray()).toBe(true)
      expect(view.state.stagedIds).toEqual([])
    } finally {
      view.unmount()
    }
  })

  test("honors details.cancel() in onStagedIdsChange", () => {
    const view = mount(
      sinkIsland,
      {
        defaultStagedIds: [],
        onStagedIdsChange: (next, details) => {
          if (next.includes("trace.json")) details.cancel()
        },
      },
      PRIMITIVE_MARKUP
    )
    try {
      expect(view.api.stageAsset("trace.json")).toBe(false)
      expect(view.state.stagedIds).toEqual([])
      expect(view.api.stageAsset("hero.svg")).toBe(true)
      expect(view.state.stagedIds).toEqual(["hero.svg"])
    } finally {
      view.unmount()
    }
  })

  test("renders cleanly on server and supports LTR and RTL directions", async () => {
    checkServer(sinkIsland, {}, PRIMITIVE_MARKUP)
    await checkDirection(
      sinkIsland,
      {},
      `
        <root aria-label="Asset Drop Sink">
          <desk aria-label="Studio desk assets">
            <asset value="hero.svg">hero.svg</asset>
            <asset value="schema.sql">schema.sql</asset>
            <asset value="patch.diff">patch.diff</asset>
          </desk>
        </root>
      `
    )
  })
})

describe("33-di-sink Demo interface", () => {
  test("renders meta, notch shelf, and all 5 physical developer assets on desk", () => {
    expect(meta.id).toBe("33-di-sink")
    expect(meta.number).toBe("I11")
    expect(meta.title).toBe("Dynamic Island · Asset Drop Sink")

    render(<Demo agent={sharedAgent} />)

    expect(
      screen.getByRole("heading", { name: meta.title })
    ).toBeTruthy()
    for (const asset of DESK_ASSETS) {
      expect(
        screen.getByRole("button", { name: new RegExp(asset.filename, "i") })
      ).toBeTruthy()
    }
    expect(screen.getByRole("button", { name: /Play Demo/i })).toBeTruthy()
    expect(
      screen.getByRole("button", { name: /Stage All Core Assets/i })
    ).toBeTruthy()
  })

  test("real pointer drag upward swells the magnetic drop mouth and stages the asset", () => {
    const { container } = render(<Demo agent={sharedAgent} />)
    const { island } = mockStageAndIslandRects(container)

    const heroTile = screen.getByRole("button", { name: /hero\.svg/i })
    const ghost = container.querySelector<HTMLElement>(
      '[data-slot="sink-island-ghost"]'
    )!

    sendPointer(heroTile, "pointerdown", 180, 440)
    sendPointer(heroTile, "pointermove", 260, 320)

    expect(ghost.hasAttribute("data-active")).toBe(true)
    expect(ghost.style.getPropertyValue("--ghost-x")).toBe("260px")
    expect(ghost.style.getPropertyValue("--ghost-y")).toBe("320px")
    expect(island.hasAttribute("data-drop-hot")).toBe(false)
    expect(island.getAttribute("data-mode")).toBe("aware")

    // Island bottom is 56px; entering y <= 151px triggers the 95px magnetic proximity zone.
    sendPointer(heroTile, "pointermove", 540, 120)

    expect(island.hasAttribute("data-drop-hot")).toBe(true)
    expect(island.getAttribute("data-mode")).toBe("drop-hot")
    expect(screen.getByText("Drop to Stage")).toBeTruthy()
    expect(ghost.style.getPropertyValue("--ghost-x")).toBe("540px")
    expect(ghost.style.getPropertyValue("--ghost-y")).toBe("120px")

    sendPointer(heroTile, "pointerup", 540, 120)

    expect(island.hasAttribute("data-drop-hot")).toBe(false)
    expect(ghost.hasAttribute("data-active")).toBe(false)
    expect(island.getAttribute("data-staged-count")).toBe("1")
    expect(island.getAttribute("data-mode")).toBe("compact")
    expect(screen.getByText("1 staged")).toBeTruthy()
    expect(
      container.querySelector('[data-empty-bay="hero.svg"]')
    ).not.toBeNull()
    expect(
      screen.queryByRole("button", { name: /Drag or stage hero\.svg/i })
    ).toBeNull()
  })

  test("dropping outside proximity zone or pressing Escape cancels drag without staging", () => {
    const { container } = render(<Demo agent={sharedAgent} />)
    const { island } = mockStageAndIslandRects(container)

    const traceTile = screen.getByRole("button", { name: /trace\.json/i })
    sendPointer(traceTile, "pointerdown", 540, 440)
    sendPointer(traceTile, "pointermove", 540, 310)
    expect(island.hasAttribute("data-drop-hot")).toBe(false)
    sendPointer(traceTile, "pointerup", 540, 310)
    // Synthetic click immediately following pointerup must be suppressed.
    fireEvent.click(traceTile)

    expect(island.getAttribute("data-staged-count")).toBe("0")
    expect(
      screen.getByRole("button", { name: /Drag or stage trace\.json/i })
    ).toBeTruthy()

    sendPointer(traceTile, "pointerdown", 540, 440)
    sendPointer(traceTile, "pointermove", 540, 110)
    expect(island.hasAttribute("data-drop-hot")).toBe(true)

    fireEvent.keyDown(document, { key: "Escape" })
    expect(island.hasAttribute("data-drop-hot")).toBe(false)
    expect(island.getAttribute("data-staged-count")).toBe("0")
  })

  test("expanding staged tray lets user eject an asset back to desk, bundle context, and clear all", async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    })

    const { container } = render(<Demo agent={sharedAgent} />)
    const { island } = mockStageAndIslandRects(container)

    for (const id of ["hero.svg", "schema.sql", "patch.diff"]) {
      const tile = screen.getByRole("button", {
        name: new RegExp(`Drag or stage ${id}`, "i"),
      })
      sendPointer(tile, "pointerdown", 300, 450)
      sendPointer(tile, "pointermove", 540, 96)
      sendPointer(tile, "pointerup", 540, 96)
    }

    expect(island.getAttribute("data-staged-count")).toBe("3")
    expect(screen.getByText("3 staged")).toBeTruthy()

    const pill = screen.getByRole("button", { name: /Toggle staged shelf/i })
    await user.click(pill)

    const tray = screen.getByRole("region", { name: "Staged assets tray" })
    expect(tray).toBeTruthy()
    expect(within(tray).getByText("hero.svg")).toBeTruthy()
    expect(within(tray).getByText("schema.sql")).toBeTruthy()
    expect(within(tray).getByText("patch.diff")).toBeTruthy()

    await user.click(
      within(tray).getByRole("button", { name: "Bundle Context" })
    )
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText.mock.calls[0][0]).toContain("assets/hero.svg")
    expect(writeText.mock.calls[0][0]).toContain("db/schema.sql")
    expect(writeText.mock.calls[0][0]).toContain("patches/patch.diff")
    expect(
      within(tray).getByRole("status", { name: "Bundle confirmation" })
        .textContent
    ).toContain("Copied ✓")

    await user.click(
      within(tray).getByRole("button", { name: "Eject schema.sql" })
    )
    expect(island.getAttribute("data-staged-count")).toBe("2")
    expect(
      screen.getByRole("button", { name: /Drag or stage schema\.sql/i })
    ).toBeTruthy()

    await user.click(within(tray).getByRole("button", { name: "Clear All" }))
    expect(island.getAttribute("data-staged-count")).toBe("0")
    expect(
      screen.queryByRole("region", { name: "Staged assets tray" })
    ).toBeNull()
    for (const asset of DESK_ASSETS) {
      expect(
        screen.getByRole("button", {
          name: new RegExp(`Drag or stage ${asset.filename}`, "i"),
        })
      ).toBeTruthy()
    }
  })

  test("Play Demo runs full ghost flight choreography and Stop / unmount cancels cleanly", async () => {
    vi.useFakeTimers()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    })
    let now = 0
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      return window.setTimeout(() => {
        now += 80
        cb(now)
      }, 16)
    })
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      window.clearTimeout(id)
    })

    const { container, unmount } = render(<Demo agent={sharedAgent} />)
    const { island } = mockStageAndIslandRects(container)

    fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
    expect(screen.getByRole("button", { name: /Stop/i })).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(190)
    })
    const ghost = container.querySelector<HTMLElement>(
      '[data-slot="sink-island-ghost"]'
    )!
    expect(ghost.hasAttribute("data-active")).toBe(true)
    expect(island.hasAttribute("data-drop-hot")).toBe(true)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000)
    })

    expect(island.getAttribute("data-staged-count")).toBe("3")
    expect(island.getAttribute("data-mode")).toBe("compact")
    expect(screen.getByRole("button", { name: /Play Demo/i })).toBeTruthy()
    expect(screen.getAllByText(/Copied ✓/).length).toBeGreaterThan(0)
    expect(writeText).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(180)
    })
    fireEvent.click(screen.getByRole("button", { name: /Stop/i }))

    expect(screen.getByRole("button", { name: /Play Demo/i })).toBeTruthy()
    expect(island.hasAttribute("data-drop-hot")).toBe(false)
    const countAfterStop = island.getAttribute("data-staged-count")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(island.getAttribute("data-staged-count")).toBe(countAfterStop)
    expect(island.hasAttribute("data-drop-hot")).toBe(false)
    expect(vi.getTimerCount()).toBe(0)

    fireEvent.click(screen.getByRole("button", { name: /Play Demo/i }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(160)
    })
    unmount()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(vi.getTimerCount()).toBe(0)
  })

  test("agent snapshot names every control and agent.act() + Stage All Core Assets work end-to-end", async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    })
    render(<Demo agent={sharedAgent} />)

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible name`
      ).toBeTruthy()
    }

    const sinkEntry = components.find(
      (entry) => entry.label === "Asset Drop Sink"
    )
    expect(sinkEntry).toBeDefined()
    expect(sinkEntry?.actions).toEqual(
      expect.arrayContaining([
        "stageAsset",
        "ejectAsset",
        "clearTray",
        "bundleTray",
        "setExpanded",
        "playDemo",
        "stopDemo",
      ])
    )

    const result = await sharedAgent.act({
      steps: [
        ...CORE_ASSET_IDS.map((assetId) => ({
          ref: "Asset Drop Sink",
          action: "stageAsset",
          args: [assetId],
        })),
        { ref: "Asset Drop Sink", action: "setExpanded", args: [true] },
        { ref: "Asset Drop Sink", action: "bundleTray", args: [] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)

    const tray = screen.getByRole("region", { name: "Staged assets tray" })
    expect(within(tray).getByText("hero.svg")).toBeTruthy()
    expect(within(tray).getByText("schema.sql")).toBeTruthy()
    expect(within(tray).getByText("patch.diff")).toBeTruthy()
    expect(
      within(tray).getByRole("status", { name: "Bundle confirmation" })
        .textContent
    ).toContain("Copied ✓")

    const ejectResult = await sharedAgent.act({
      steps: [
        { ref: "Asset Drop Sink", action: "ejectAsset", args: ["hero.svg"] },
      ],
    })
    expect(ejectResult.ok, ejectResult.error?.message).toBe(true)
    expect(
      screen.getByRole("button", { name: /Drag or stage hero\.svg/i })
    ).toBeTruthy()

    await user.click(
      screen.getByRole("button", { name: /Stage All Core Assets/i })
    )
    expect(
      within(
        screen.getByRole("region", { name: "Staged assets tray" })
      ).getByText("hero.svg")
    ).toBeTruthy()
    expect(writeText).not.toHaveBeenCalled()
  })
})
