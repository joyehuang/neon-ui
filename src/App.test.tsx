import { settle } from "@ui-sdk/core/testing"
import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, test, vi } from "vitest"
import { App } from "./App"
import {
  AGENTIC_DEMOS,
  ARCHIVE_DEMOS,
  COLLECTION_LABELS,
  DEFAULT_DEMO_ID,
  GALLERY_DEMOS,
  getGalleryDemo,
  ISLANDS_DEMOS,
  LAB_DEMOS,
  resolveDemoId,
  SYNTH_DECK_DEMO_ID,
  VIRAL_DEMOS,
} from "./gallery-registry"
import { createDeckAgent, registerDeckWebMCP } from "./lib/agent"
import { SynthDeckApp } from "./SynthDeckApp"

if (typeof Range !== "undefined" && !Range.prototype.getBoundingClientRect) {
  Range.prototype.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      width: 0,
      height: 16,
      top: 0,
      right: 0,
      bottom: 16,
      left: 0,
      toJSON: () => ({}),
    }) as DOMRect
}
if (typeof Range !== "undefined" && !Range.prototype.getClientRects) {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
}

let allowConfirm = false
let lastConfirmPrompt: string | undefined
const agent = createDeckAgent((step) => {
  if (!step.confirm) return true
  lastConfirmPrompt = step.confirm
  return allowConfirm
})

beforeEach(() => {
  allowConfirm = false
  lastConfirmPrompt = undefined
  window.history.replaceState(null, "", "#")
  document.documentElement.dir = "ltr"
  delete document.documentElement.dataset.surface
})

describe("ui-sdk · craft Gallery Shell", () => {
  test("resolves all 58 demos by id or number (case-insensitive) and defaults to 38-viral-metal-card", () => {
    expect(VIRAL_DEMOS).toHaveLength(10)
    expect(AGENTIC_DEMOS).toHaveLength(10)
    expect(ISLANDS_DEMOS).toHaveLength(15)
    expect(LAB_DEMOS).toHaveLength(12)
    expect(ARCHIVE_DEMOS).toHaveLength(11)
    expect(GALLERY_DEMOS).toHaveLength(58)
    expect(COLLECTION_LABELS).toEqual({
      viral: "Viral",
      agentic: "Agentic",
      islands: "Islands",
      lab: "Lab",
      archive: "Archive",
    })
    expect(DEFAULT_DEMO_ID).toBe("38-viral-metal-card")

    expect(resolveDemoId()).toBe("38-viral-metal-card")
    expect(resolveDemoId("#")).toBe("38-viral-metal-card")
    expect(resolveDemoId("#unknown")).toBe("38-viral-metal-card")

    for (const entry of GALLERY_DEMOS) {
      expect(resolveDemoId(entry.meta.id)).toBe(entry.meta.id)
      expect(resolveDemoId(`#${entry.meta.id.toUpperCase()}`)).toBe(
        entry.meta.id
      )
      expect(resolveDemoId(`#${entry.meta.number}`)).toBe(entry.meta.id)
      expect(resolveDemoId(`#${entry.meta.number.toLowerCase()}`)).toBe(
        entry.meta.id
      )
    }

    expect(resolveDemoId("#V01")).toBe("38-viral-metal-card")
    expect(resolveDemoId("#v10")).toBe("47-viral-drum-wheel")
    expect(resolveDemoId("#A01")).toBe("48-agent-speed-race")
    expect(resolveDemoId("#a10")).toBe("57-agent-zero-to-rtl")
    expect(resolveDemoId("#I01")).toBe("23-di-gooey")
    expect(resolveDemoId("#i15")).toBe("37-di-voice")
    expect(resolveDemoId("#S1")).toBe("11-pr-spine")
    expect(resolveDemoId("#D1")).toBe("15-island-live")
    expect(resolveDemoId("#X3")).toBe("20-split-panes")
    expect(resolveDemoId("#x5")).toBe("22-time-scrub")
    expect(resolveDemoId("#03")).toBe("03-orbital-wheel")
    expect(resolveDemoId("#00")).toBe(SYNTH_DECK_DEMO_ID)
    expect(resolveDemoId("#00-synth-deck")).toBe(SYNTH_DECK_DEMO_ID)
  })

  test("mounts default V01 (38-viral-metal-card) with Viral bar, dark surface, Info popover, pure agent.snapshot(), live agent.act(), and data-agent-confirm gate", async () => {
    const user = userEvent.setup()
    const defaultEntry = getGalleryDemo(DEFAULT_DEMO_ID)
    const { container } = render(<App agent={agent} />)
    await act(settle)

    const banner = screen.getByRole("banner", { name: "Gallery navigation" })
    expect(
      within(banner).getByRole("heading", { level: 1, name: /ui-sdk.*craft/i })
    ).toBeTruthy()
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-demo")
    ).toBe("38-viral-metal-card")
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-collection")
    ).toBe("viral")
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-surface")
    ).toBe("dark")
    expect(document.documentElement.dataset.surface).toBe("dark")

    const viralBtn = within(banner).getByRole("button", { name: "Viral" })
    const agenticBtn = within(banner).getByRole("button", { name: "Agentic" })
    const islandsBtn = within(banner).getByRole("button", { name: "Islands" })
    const labBtn = within(banner).getByRole("button", { name: "Lab" })
    const archiveBtn = within(banner).getByRole("button", { name: "Archive" })
    expect(viralBtn.getAttribute("aria-pressed")).toBe("true")
    expect(agenticBtn.getAttribute("aria-pressed")).toBe("false")
    expect(islandsBtn.getAttribute("aria-pressed")).toBe("false")
    expect(labBtn.getAttribute("aria-pressed")).toBe("false")
    expect(archiveBtn.getAttribute("aria-pressed")).toBe("false")

    const nav = within(banner).getByRole("navigation", {
      name: "Demo switcher",
    })
    expect(
      nav.querySelector(".gallery-switcher")?.getAttribute("data-collection")
    ).toBe("viral")
    expect(within(nav).getAllByRole("link")).toHaveLength(10)
    expect(
      within(nav)
        .getByRole("link", { name: /V01\s*Card/ })
        .getAttribute("aria-current")
    ).toBe("page")
    expect(within(nav).queryByRole("link", { name: /A01\s*Race/ })).toBeNull()
    expect(within(nav).queryByRole("link", { name: /I01\s*Goo/ })).toBeNull()
    expect(within(nav).queryByRole("link", { name: /S1\s*Spine/ })).toBeNull()
    expect(within(nav).queryByRole("link", { name: /01\s*Shader/ })).toBeNull()

    expect(screen.queryByText(defaultEntry.meta.agentHighlight)).toBeNull()

    await user.click(within(banner).getByRole("button", { name: "Info" }))
    await act(settle)

    const popover = screen.getByRole("dialog", {
      name: defaultEntry.meta.title,
    })
    expect(within(popover).getByText("Specimen V01")).toBeTruthy()
    expect(within(popover).getByText("Viral Craft")).toBeTruthy()
    expect(within(popover).getByText(defaultEntry.meta.inspiredBy)).toBeTruthy()
    expect(
      within(popover).getByText(defaultEntry.meta.agentHighlight)
    ).toBeTruthy()
    for (const behavior of defaultEntry.meta.uiSdkBehaviors) {
      expect(within(popover).getByText(behavior)).toBeTruthy()
    }

    const visibleWhilePopoverOpen = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    const openLabels = visibleWhilePopoverOpen.map((entry) => entry.label)
    expect(openLabels).not.toContain("Viral")
    expect(openLabels).not.toContain("Agentic")
    expect(openLabels).not.toContain("Islands")
    expect(openLabels).not.toContain("Lab")
    expect(openLabels).not.toContain("Archive")
    expect(openLabels).not.toContain("Info")
    expect(openLabels).not.toContain("Close info")
    expect(openLabels).not.toContain("Previous demo")
    expect(openLabels).not.toContain("Next demo")
    expect(openLabels).not.toContain("RTL")
    expect(openLabels).not.toContain("X-Ray")
    expect(openLabels).not.toContain("Showcase demos")

    await user.click(within(popover).getByRole("button", { name: "Close info" }))
    await act(settle)
    expect(
      screen.queryByRole("dialog", { name: defaultEntry.meta.title })
    ).toBeNull()

    const visible = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    expect(visible.length).toBeGreaterThan(0)
    for (const entry of visible) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`
      ).toBeTruthy()
    }

    const penetrateAct = await agent.act({
      steps: [
        { ref: "Vault Passkey", action: "setValue", args: ["739204"] },
        { ref: "International Spend", action: "setChecked", args: [true] },
      ],
    })
    expect(penetrateAct.ok, penetrateAct.error?.message).toBe(true)

    const otpEntry = agent
      .snapshot()
      .find((entry) => entry.label === "Vault Passkey")
    expect(otpEntry?.value).toBe("[redacted]")

    const freezeStep = {
      steps: [{ ref: "Freeze Titanium Card", action: "press" }],
    }
    const denied = await agent.act(freezeStep)
    expect(denied.ok).toBe(false)
    expect(lastConfirmPrompt).toBeTruthy()

    allowConfirm = true
    const approved = await agent.act(freezeStep)
    expect(approved.ok, approved.error?.message).toBe(true)
  })

  test(
    "switches cleanly across all 58 demos in Viral, Agentic, Islands, Lab, and Archive with collection memory, surface sync, hash sync, and pure snapshots",
    async () => {
      const user = userEvent.setup()
      const { container } = render(<App agent={agent} />)
      await act(settle)

      const banner = screen.getByRole("banner", { name: "Gallery navigation" })
      const nav = within(banner).getByRole("navigation", {
        name: "Demo switcher",
      })

      const assertPureSnapshot = (demoId: string) => {
        const visible = agent
          .snapshot()
          .filter((item) => !item.offPage && item.component !== "more")

        expect(
          visible.length,
          `${demoId} exposed no agent controls`
        ).toBeGreaterThan(0)
        for (const item of visible) {
          expect(
            item.label,
            `${demoId}: ${item.component} ${item.ref} has no name`
          ).toBeTruthy()
        }

        const labels = visible.map((item) => item.label)
        expect(labels).not.toContain("Viral")
        expect(labels).not.toContain("Agentic")
        expect(labels).not.toContain("Islands")
        expect(labels).not.toContain("Lab")
        expect(labels).not.toContain("Archive")
        expect(labels).not.toContain("Previous demo")
        expect(labels).not.toContain("Next demo")
        expect(labels).not.toContain("Info")
        expect(labels).not.toContain("RTL")
        expect(labels).not.toContain("X-Ray")
        expect(labels).not.toContain("Showcase demos")
        return labels
      }

      for (const entry of VIRAL_DEMOS) {
        const link = within(nav).getByRole("link", {
          name: new RegExp(`${entry.meta.number}\\s*${entry.shortTitle}`),
        })
        await user.click(link)
        await act(settle)

        expect(window.location.hash).toBe(`#${entry.meta.id}`)
        expect(link.getAttribute("aria-current")).toBe("page")
        expect(
          container
            .querySelector(".gallery-shell")
            ?.getAttribute("data-surface")
        ).toBe(entry.surface)
        expect(document.documentElement.dataset.surface).toBe(entry.surface)
        assertPureSnapshot(entry.meta.id)
      }

      await user.click(within(banner).getByRole("button", { name: "Agentic" }))
      await act(settle)

      expect(window.location.hash).toBe("#48-agent-speed-race")
      expect(
        within(banner)
          .getByRole("button", { name: "Agentic" })
          .getAttribute("aria-pressed")
      ).toBe("true")
      expect(within(nav).getAllByRole("link")).toHaveLength(10)

      await user.click(within(banner).getByRole("button", { name: "Info" }))
      await act(settle)
      const agenticPopover = screen.getByRole("dialog", {
        name: AGENTIC_DEMOS[0].meta.title,
      })
      expect(within(agenticPopover).getByText("Specimen A01")).toBeTruthy()
      expect(within(agenticPopover).getByText("Agentic SDK")).toBeTruthy()
      await user.click(
        within(agenticPopover).getByRole("button", { name: "Close info" })
      )
      await act(settle)

      for (const entry of AGENTIC_DEMOS) {
        const link = within(nav).getByRole("link", {
          name: new RegExp(`${entry.meta.number}\\s*${entry.shortTitle}`),
        })
        await user.click(link)
        await act(settle)

        expect(window.location.hash).toBe(`#${entry.meta.id}`)
        expect(link.getAttribute("aria-current")).toBe("page")
        expect(
          container
            .querySelector(".gallery-shell")
            ?.getAttribute("data-surface")
        ).toBe(entry.surface)
        expect(document.documentElement.dataset.surface).toBe(entry.surface)
        assertPureSnapshot(entry.meta.id)
      }

      await user.click(within(banner).getByRole("button", { name: "Islands" }))
      await act(settle)

      expect(window.location.hash).toBe("#23-di-gooey")
      expect(
        within(banner)
          .getByRole("button", { name: "Islands" })
          .getAttribute("aria-pressed")
      ).toBe("true")
      expect(within(nav).getAllByRole("link")).toHaveLength(15)

      await user.click(within(banner).getByRole("button", { name: "Info" }))
      await act(settle)
      const islandsPopover = screen.getByRole("dialog", {
        name: ISLANDS_DEMOS[0].meta.title,
      })
      expect(within(islandsPopover).getByText("Specimen I01")).toBeTruthy()
      expect(within(islandsPopover).getByText("Dynamic Islands")).toBeTruthy()
      await user.click(
        within(islandsPopover).getByRole("button", { name: "Close info" })
      )
      await act(settle)

      for (const entry of ISLANDS_DEMOS) {
        const link = within(nav).getByRole("link", {
          name: new RegExp(`${entry.meta.number}\\s*${entry.shortTitle}`),
        })
        await user.click(link)
        await act(settle)

        expect(window.location.hash).toBe(`#${entry.meta.id}`)
        expect(link.getAttribute("aria-current")).toBe("page")
        expect(
          container
            .querySelector(".gallery-shell")
            ?.getAttribute("data-surface")
        ).toBe(entry.surface)
        expect(document.documentElement.dataset.surface).toBe(entry.surface)
        assertPureSnapshot(entry.meta.id)
      }

      await user.click(within(banner).getByRole("button", { name: "Lab" }))
      await act(settle)

      expect(window.location.hash).toBe("#11-pr-spine")
      expect(
        within(banner)
          .getByRole("button", { name: "Lab" })
          .getAttribute("aria-pressed")
      ).toBe("true")
      expect(within(nav).getAllByRole("link")).toHaveLength(12)

      await user.click(within(banner).getByRole("button", { name: "Info" }))
      await act(settle)
      const labPopover = screen.getByRole("dialog", {
        name: LAB_DEMOS[0].meta.title,
      })
      expect(within(labPopover).getByText("Specimen S1")).toBeTruthy()
      expect(within(labPopover).getByText("Craft Lab")).toBeTruthy()
      await user.click(
        within(labPopover).getByRole("button", { name: "Close info" })
      )
      await act(settle)

      for (const entry of LAB_DEMOS) {
        const link = within(nav).getByRole("link", {
          name: new RegExp(`${entry.meta.number}\\s*${entry.shortTitle}`),
        })
        await user.click(link)
        await act(settle)

        expect(window.location.hash).toBe(`#${entry.meta.id}`)
        expect(link.getAttribute("aria-current")).toBe("page")
        expect(
          container
            .querySelector(".gallery-shell")
            ?.getAttribute("data-surface")
        ).toBe(entry.surface)
        expect(document.documentElement.dataset.surface).toBe(entry.surface)
        assertPureSnapshot(entry.meta.id)
      }

      await user.click(within(banner).getByRole("button", { name: "Archive" }))
      await act(settle)

      expect(window.location.hash).toBe("#01-canvas-flow")
      expect(
        within(banner)
          .getByRole("button", { name: "Archive" })
          .getAttribute("aria-pressed")
      ).toBe("true")
      expect(within(nav).getAllByRole("link")).toHaveLength(11)

      await user.click(within(banner).getByRole("button", { name: "Info" }))
      await act(settle)
      const archivePopover = screen.getByRole("dialog", {
        name: ARCHIVE_DEMOS[0].meta.title,
      })
      expect(within(archivePopover).getByText("Specimen 01")).toBeTruthy()
      expect(within(archivePopover).getByText("Archive")).toBeTruthy()
      await user.click(
        within(archivePopover).getByRole("button", { name: "Close info" })
      )
      await act(settle)

      for (const entry of ARCHIVE_DEMOS) {
        const link = within(nav).getByRole("link", {
          name: new RegExp(`${entry.meta.number}\\s*${entry.shortTitle}`),
        })
        await user.click(link)
        await act(settle)

        expect(window.location.hash).toBe(`#${entry.meta.id}`)
        expect(link.getAttribute("aria-current")).toBe("page")
        expect(
          container
            .querySelector(".gallery-shell")
            ?.getAttribute("data-surface")
        ).toBe(entry.surface)
        expect(document.documentElement.dataset.surface).toBe(entry.surface)
        const labels = assertPureSnapshot(entry.meta.id)

        if (entry.meta.id === SYNTH_DECK_DEMO_ID) {
          expect(labels.filter((label) => label === "RTL Layout")).toHaveLength(
            1
          )
          expect(labels.filter((label) => label === "DOM X-Ray")).toHaveLength(
            1
          )
        }
      }

      const demo00Act = await agent.act({
        steps: [
          { ref: "Patch Name", action: "setValue", args: ["GALLERY PULSE"] },
        ],
      })
      expect(demo00Act.ok, demo00Act.error?.message).toBe(true)
      expect(screen.getByLabelText<HTMLInputElement>("Patch Name").value).toBe(
        "GALLERY PULSE"
      )

      await user.click(within(banner).getByRole("button", { name: "Viral" }))
      await act(settle)
      expect(window.location.hash).toBe("#47-viral-drum-wheel")
      expect(
        within(nav)
          .getByRole("link", { name: /V10\s*Wheel/ })
          .getAttribute("aria-current")
      ).toBe("page")

      await user.click(within(banner).getByRole("button", { name: "Agentic" }))
      await act(settle)
      expect(window.location.hash).toBe("#57-agent-zero-to-rtl")
      expect(
        within(nav)
          .getByRole("link", { name: /A10\s*Morph/ })
          .getAttribute("aria-current")
      ).toBe("page")

      await user.click(within(banner).getByRole("button", { name: "Islands" }))
      await act(settle)
      expect(window.location.hash).toBe("#37-di-voice")
      expect(
        within(nav)
          .getByRole("link", { name: /I15\s*Vox/ })
          .getAttribute("aria-current")
      ).toBe("page")

      await user.click(within(banner).getByRole("button", { name: "Lab" }))
      await act(settle)
      expect(window.location.hash).toBe("#22-time-scrub")
      expect(
        within(nav)
          .getByRole("link", { name: /X5\s*Scrub/ })
          .getAttribute("aria-current")
      ).toBe("page")

      await user.click(within(banner).getByRole("button", { name: "Archive" }))
      await act(settle)
      expect(window.location.hash).toBe(`#${SYNTH_DECK_DEMO_ID}`)
      expect(
        within(nav)
          .getByRole("link", { name: /00\s*Synth/ })
          .getAttribute("aria-current")
      ).toBe("page")
    },
    30_000
  )

  test("syncs global RTL switch, DOM X-Ray attribute, Prev/Next stepper, and cross-collection URL hash navigation", async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, "", "#48-agent-speed-race")

    const { container } = render(<App agent={agent} />)
    await act(settle)

    const banner = screen.getByRole("banner", { name: "Gallery navigation" })
    const nav = within(banner).getByRole("navigation", {
      name: "Demo switcher",
    })
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-collection")
    ).toBe("agentic")
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-surface")
    ).toBe("dark")
    expect(
      within(nav)
        .getByRole("link", { name: /A01\s*Race/ })
        .getAttribute("aria-current")
    ).toBe("page")

    const rtlSwitch = within(banner).getByRole("switch", { name: "RTL" })
    await user.click(rtlSwitch)
    expect(document.documentElement.dir).toBe("rtl")

    const xraySwitch = within(banner).getByRole("switch", { name: "X-Ray" })
    await user.click(xraySwitch)
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-xray")
    ).toBe("on")

    await user.click(within(banner).getByRole("button", { name: "Next demo" }))
    await act(settle)
    expect(window.location.hash).toBe("#49-agent-surgical-undo")
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-surface")
    ).toBe("light")

    await user.click(
      within(banner).getByRole("button", { name: "Previous demo" })
    )
    await act(settle)
    expect(window.location.hash).toBe("#48-agent-speed-race")
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-surface")
    ).toBe("dark")

    act(() => {
      window.location.hash = "#23-di-gooey"
      window.dispatchEvent(new HashChangeEvent("hashchange"))
    })
    await act(settle)
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-collection")
    ).toBe("islands")
    expect(
      within(banner)
        .getByRole("button", { name: "Islands" })
        .getAttribute("aria-pressed")
    ).toBe("true")
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-surface")
    ).toBe("light")
    expect(
      within(nav)
        .getByRole("link", { name: /I01\s*Goo/ })
        .getAttribute("aria-current")
    ).toBe("page")

    act(() => {
      window.location.hash = "#15-island-live"
      window.dispatchEvent(new HashChangeEvent("hashchange"))
    })
    await act(settle)
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-collection")
    ).toBe("lab")
    expect(
      within(banner)
        .getByRole("button", { name: "Lab" })
        .getAttribute("aria-pressed")
    ).toBe("true")
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-surface")
    ).toBe("light")
    expect(
      within(nav)
        .getByRole("link", { name: /D1\s*Live/ })
        .getAttribute("aria-current")
    ).toBe("page")

    act(() => {
      window.location.hash = "#01-canvas-flow"
      window.dispatchEvent(new HashChangeEvent("hashchange"))
    })
    await act(settle)
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-collection")
    ).toBe("archive")
    expect(
      within(banner)
        .getByRole("button", { name: "Archive" })
        .getAttribute("aria-pressed")
    ).toBe("true")
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-surface")
    ).toBe("dark")
    expect(
      within(nav)
        .getByRole("link", { name: /01\s*Shader/ })
        .getAttribute("aria-current")
    ).toBe("page")

    act(() => {
      window.location.hash = "#V05"
      window.dispatchEvent(new HashChangeEvent("hashchange"))
    })
    await act(settle)
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-collection")
    ).toBe("viral")
    expect(
      within(banner)
        .getByRole("button", { name: "Viral" })
        .getAttribute("aria-pressed")
    ).toBe("true")
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-surface")
    ).toBe("dark")
    expect(
      within(nav)
        .getByRole("link", { name: /V05\s*⌘K/ })
        .getAttribute("aria-current")
    ).toBe("page")

    act(() => {
      window.location.hash = "#X3"
      window.dispatchEvent(new HashChangeEvent("hashchange"))
    })
    await act(settle)
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-collection")
    ).toBe("lab")
    expect(
      within(banner)
        .getByRole("button", { name: "Lab" })
        .getAttribute("aria-pressed")
    ).toBe("true")
    expect(
      container.querySelector(".gallery-shell")?.getAttribute("data-surface")
    ).toBe("dark")
    expect(
      within(nav)
        .getByRole("link", { name: /X3\s*Split/ })
        .getAttribute("aria-current")
    ).toBe("page")
  })

  test("registers WebMCP tools on document.modelContext when Gallery mounts", async () => {
    const tools = new Map<string, { execute: (input: object) => unknown }>()
    const registerTool = vi.fn(
      async (tool: { name: string; execute: (input: object) => unknown }) => {
        tools.set(tool.name, tool)
      }
    )
    Object.assign(document, {
      modelContext: { registerTool },
    })

    const { unmount } = render(
      <App agent={agent} initialDemoId={DEFAULT_DEMO_ID} />
    )
    await act(settle)

    try {
      expect(tools.has("snapshot")).toBe(true)
      expect(tools.has("act")).toBe(true)
      expect(tools.has("query")).toBe(true)
      const result = await tools.get("snapshot")!.execute({})
      expect(Array.isArray(result)).toBe(true)
    } finally {
      unmount()
      delete (document as { modelContext?: unknown }).modelContext
    }
  })
})

describe("Demo 00 — OP-00 Tactile Synth Deck interface & agent readiness", () => {
  test("agent discovers named controls, respects secrets/hidden regions, acts, and enforces confirm gate", async () => {
    allowConfirm = false
    const { container } = render(<SynthDeckApp agent={agent} />)
    await act(settle)

    expect(
      container.querySelector(".neon-app")?.getAttribute("data-surface")
    ).toBe("light")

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
    for (const expectedLabel of [
      "Audio Engine",
      "RTL Layout",
      "DOM X-Ray",
      "Command Palette",
      "Core Purge",
      "Reactor Output Load",
      "Neon Sequencer Grid",
      "Toggle Playback",
      "Randomize Groove",
      "Patch Name",
      "Synth Voice",
      "Visual Mode",
      "Tempo BPM",
      "Filter Cutoff",
      "Glow Intensity",
      "Neon Aura Color",
      "Overdrive Boost",
      "Patch Vibe Score",
      "Vault Access Key",
    ]) {
      expect(labels, `${expectedLabel} is missing from snapshot`).toContain(
        expectedLabel
      )
    }

    const matrixEntry = components.find(
      (entry) => entry.label === "Neon Sequencer Grid"
    )
    expect(matrixEntry?.actions).toEqual(
      expect.arrayContaining(["togglePad", "setValue", "clearAll"])
    )

    expect(labels).not.toContain("Block Agent Tempo Changes")
    expect(labels).not.toContain("Run Cyber Overdrive Macro")
    const hiddenQuery = await agent.query({ text: "NEON-9942-X" })
    expect(Array.isArray(hiddenQuery) ? hiddenQuery : []).toHaveLength(0)

    const voiceQuery = await agent.query({ within: "Synth Voice" })
    expect("error" in voiceQuery).toBe(false)
    if (!("error" in voiceQuery)) {
      expect(voiceQuery[0]?.items?.map((item) => item.label)).toContain("Acid 303")
    }

    const gridQuery = await agent.query({ within: "Neon Sequencer Grid" })
    expect("error" in gridQuery).toBe(false)
    const firstPadValue =
      !("error" in gridQuery) && gridQuery[0]?.items?.[0]?.value
        ? gridQuery[0].items[0].value
        : "lead:1"

    const actResult = await agent.act({
      steps: [
        { ref: "Patch Name", action: "setValue", args: ["CYBER NOVA"] },
        { ref: "Synth Voice", action: "setValue", args: ["Acid 303"] },
        { ref: "Visual Mode", action: "setValue", args: ["Cyber Grid"] },
        { ref: "Tempo BPM", action: "setValue", args: [152] },
        { ref: "Overdrive Boost", action: "setChecked", args: [true] },
        { ref: "Patch Vibe Score", action: "setValue", args: [5] },
        {
          ref: "Neon Sequencer Grid",
          action: "setValue",
          args: [[firstPadValue, "bass:4"]],
        },
        {
          ref: "Vault Access Key",
          action: "setValue",
          args: ["top-secret-key-42"],
        },
      ],
    })
    expect(actResult.ok, actResult.error?.message).toBe(true)

    expect(screen.getByLabelText<HTMLInputElement>("Patch Name").value).toBe(
      "CYBER NOVA"
    )
    expect(
      screen
        .getByRole("gridcell", { name: "Bass Step 4" })
        .getAttribute("aria-selected")
    ).toBe("true")

    const postSecretSnapshot = agent.snapshot()
    const secretEntry = postSecretSnapshot.find(
      (entry) => entry.label === "Vault Access Key"
    )
    expect(secretEntry?.value).toBe("[redacted]")
    expect(JSON.stringify(postSecretSnapshot)).not.toContain("top-secret-key-42")

    const purgeCall = {
      steps: [{ ref: "Core Purge", action: "press", args: ["Wipe All Pads"] }],
    }
    const refused = await agent.act(purgeCall)
    expect(refused.ok).toBe(false)
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(
      screen
        .getByRole("gridcell", { name: "Bass Step 4" })
        .getAttribute("aria-selected")
    ).toBe("true")

    allowConfirm = true
    const approved = await agent.act(purgeCall)
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(
      screen
        .getByRole("gridcell", { name: "Bass Step 4" })
        .getAttribute("aria-selected")
    ).toBe("false")
  })

  test("keyboard wiring, RTL direction, AlertDialog cancel, Command Palette, and Tempo Guard cancel()", async () => {
    const user = userEvent.setup()
    render(<SynthDeckApp agent={agent} />)
    await act(settle)

    const rtlSwitch = screen.getByRole("switch", { name: "RTL Layout" })
    rtlSwitch.focus()
    await user.keyboard(" ")
    expect(document.documentElement.dir).toBe("rtl")

    const purgeTrigger = screen.getByRole("button", { name: "Core Purge" })
    await user.click(purgeTrigger)
    await act(settle)
    expect(
      screen.getByRole("alertdialog", { name: "Confirm Core Purge" })
    ).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Keep Current Patch" }))
    await act(settle)
    expect(screen.queryByRole("alertdialog")).toBeNull()
    expect(document.activeElement).toBe(purgeTrigger)

    await user.click(screen.getByRole("button", { name: "Command Palette" }))
    await act(settle)
    expect(
      screen.getByRole("dialog", { name: "Cyber Command Palette" })
    ).toBeTruthy()
    const commandSearch = screen.getByRole("combobox", {
      name: "Search deck commands",
    })
    await user.type(commandSearch, "Randomize")
    await user.keyboard("{Enter}")
    await act(settle)
    expect(screen.queryByRole("dialog")).toBeNull()

    await user.click(screen.getByRole("tab", { name: "Change Telemetry" }))
    const guardSwitch = screen.getByRole("switch", {
      name: /Block Agent Tempo Changes/,
    })
    await user.click(guardSwitch)

    const blockedTempo = await agent.act({
      steps: [{ ref: "Tempo BPM", action: "setValue", args: [172] }],
    })
    expect(blockedTempo.ok).toBe(false)
    expect(screen.getAllByText(/cancelled/i).length).toBeGreaterThan(0)
  })

  test("WebMCP registerDeckWebMCP registers snapshot, act, and query on document.modelContext", async () => {
    const tools = new Map<string, { execute: (input: object) => unknown }>()
    const registerTool = vi.fn(
      async (tool: { name: string; execute: (input: object) => unknown }) => {
        tools.set(tool.name, tool)
      }
    )
    Object.assign(document, {
      modelContext: { registerTool },
    })

    render(<SynthDeckApp agent={agent} />)
    await act(settle)

    const unregister = registerDeckWebMCP(agent)
    try {
      expect(tools.has("snapshot")).toBe(true)
      expect(tools.has("act")).toBe(true)
      expect(tools.has("query")).toBe(true)
      const result = await tools.get("snapshot")!.execute({})
      expect(Array.isArray(result)).toBe(true)
    } finally {
      unregister()
      delete (document as { modelContext?: unknown }).modelContext
    }
  })
})
