import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { agentTools, createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { EDGE_POPS } from "./data"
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

function getLiveSnapshot() {
  return agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more")
}

describe("A06: WebMCP Wiretap · 3-Tool Protocol Studio", () => {
  test("exports GalleryDemoMeta contract and displays real agentTools with JSON Schema badges", async () => {
    expect(meta.id).toBe("53-agent-webmcp-studio")
    expect(meta.number).toBe("A06")
    expect(meta.title).toBe("WebMCP Wiretap · 3-Tool Protocol")
    expect(meta.inspiredBy).toBe("WebMCP · Model Context Protocol · Raycast")
    expect(meta.uiSdkBehaviors).toEqual([
      "agentTools",
      "agent.snapshot()",
      "agent.query()",
      "agent.act()",
      "Combobox",
      "Slider",
      "Switch",
    ])
    expect(meta.subtitle.length).toBeGreaterThan(20)
    expect(meta.agentHighlight.length).toBeGreaterThan(20)

    const toolNames = agentTools.map((tool) => tool.name)
    expect(toolNames).toEqual(
      expect.arrayContaining(["snapshot", "query", "act"])
    )

    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    const registry = screen.getByRole("group", {
      name: "Registered WebMCP agentTools",
    })
    expect(registry.textContent).toContain("snapshot()")
    expect(registry.textContent).toContain("query()")
    expect(registry.textContent).toContain("act()")
    expect(registry.textContent).toContain("steps*")

    await user.click(screen.getByRole("button", { name: /03\s*act\(\)/i }))
    const schemaPre = screen.getByLabelText("act JSON Schema")
    expect(schemaPre.textContent).toContain('"steps"')
    expect(schemaPre.textContent).toContain('"action"')
  })

  test("agent.snapshot() lists only the 6 named left-pane cluster controls with zero unnamed entries", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    const components = getLiveSnapshot()
    expect(components.length).toBe(6)

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible name`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const expected of [
      "Primary Region",
      "Runtime Tier",
      "Autoscaler Nodes",
      "Zero-Downtime Drain",
      "Traffic Canary",
      "Apply Cluster Plan",
    ]) {
      expect(labels, `${expected} is missing from snapshot`).toContain(expected)
    }

    expect(labels).not.toContain("Reset")
    expect(labels).not.toContain("▶ Play Demo")

    const byLabel = new Map(components.map((entry) => [entry.label, entry]))
    expect(byLabel.get("Primary Region")?.actions).toContain("setValue")
    expect(byLabel.get("Primary Region")?.items?.length).toBe(8)
    expect(byLabel.get("Autoscaler Nodes")?.actions).toContain("setValue")
    expect(byLabel.get("Autoscaler Nodes")?.min).toBe(2)
    expect(byLabel.get("Autoscaler Nodes")?.max).toBe(32)
    expect(byLabel.get("Runtime Tier")?.actions).toContain("setValue")
    expect(byLabel.get("Zero-Downtime Drain")?.actions).toContain("setChecked")
    expect(byLabel.get("Traffic Canary")?.actions).toContain("setChecked")
    expect(byLabel.get("Apply Cluster Plan")?.actions).toContain("press")

    const compressionMeter = screen.getByLabelText(
      "Live token compression meter"
    )
    const ratioMatch = compressionMeter.textContent?.match(/(\d+)× Smaller/)
    expect(ratioMatch).toBeTruthy()
    expect(Number(ratioMatch?.[1])).toBeGreaterThanOrEqual(30)

    await user.click(
      screen.getByRole("button", { name: /1\.\s*Call snapshot\(\)/i })
    )
    const packetPre = screen.getByLabelText("Live WebMCP packet payload")
    expect(packetPre.textContent).toContain('"Primary Region"')
    expect(packetPre.textContent).toContain('"Autoscaler Nodes"')
    expect(screen.getByLabelText("Wiretap packet stream").textContent).toContain(
      "SNAPSHOT"
    )
  })

  test("agent.query({ text: 'Region' }) returns Primary Region with all 8 global POPs and launcher highlights it", async () => {
    render(<Demo agent={agent} />)

    const found = await agent.query({ text: "Region" })
    expect(Array.isArray(found)).toBe(true)
    if (!Array.isArray(found)) {
      throw new Error(found.error)
    }

    const regionEntry = found.find(
      (entry) => !entry.offPage && entry.label === "Primary Region"
    )
    expect(regionEntry).toBeDefined()
    expect(regionEntry?.component).toBe("combobox")

    const withinFound = await agent.query({ within: "Primary Region" })
    expect(Array.isArray(withinFound)).toBe(true)
    if (!Array.isArray(withinFound)) {
      throw new Error(withinFound.error)
    }
    const items = withinFound[0]?.items ?? []
    expect(items.length).toBe(8)
    for (const pop of EDGE_POPS) {
      expect(items.some((item) => item.value === pop.value)).toBe(true)
    }

    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: /2\.\s*Call query/i })
    )

    await waitFor(() => {
      const regionCard = document.querySelector('[data-control="region"]')
      expect(regionCard?.getAttribute("data-wiretap-state")).toBe("queried")
    })
    expect(
      screen.getByLabelText("Live WebMCP packet payload").textContent
    ).toContain("Primary Region")
  })

  test("agent.act() mutates all left-pane controls and launcher #3 executes the 4-step protocol packet", async () => {
    render(<Demo agent={agent} />)

    const directResult = await agent.act({
      steps: [
        { ref: "Primary Region", action: "setValue", args: ["hnd1"] },
        { ref: "Runtime Tier", action: "setValue", args: ["Compute"] },
        { ref: "Autoscaler Nodes", action: "setValue", args: [12] },
        { ref: "Zero-Downtime Drain", action: "setChecked", args: [false] },
        { ref: "Traffic Canary", action: "setChecked", args: [true] },
        { ref: "Apply Cluster Plan", action: "press" },
      ],
    })
    expect(directResult.ok, directResult.error?.message).toBe(true)

    const regionInput = screen.getByRole<HTMLInputElement>("combobox", {
      name: "Primary Region",
    })
    expect(regionInput.value).toContain("hnd1")
    expect(
      screen.getByRole("radio", { name: "Compute" }).getAttribute("aria-checked")
    ).toBe("true")
    expect(
      screen.getByRole<HTMLInputElement>("slider", {
        name: "Autoscaler Nodes",
      }).value
    ).toBe("12")
    expect(
      screen
        .getByRole("switch", { name: "Zero-Downtime Drain" })
        .getAttribute("aria-checked")
    ).toBe("false")
    expect(
      screen
        .getByRole("switch", { name: "Traffic Canary" })
        .getAttribute("aria-checked")
    ).toBe("true")
    expect(screen.getByText("rev #42")).toBeTruthy()

    const user = userEvent.setup()
    await user.click(screen.getByRole("button", { name: /3\.\s*Call act/i }))

    await waitFor(() => {
      expect(regionInput.value).toContain("fra1")
      expect(
        screen.getByRole("radio", { name: "GPU" }).getAttribute("aria-checked")
      ).toBe("true")
      expect(
        screen.getByRole<HTMLInputElement>("slider", {
          name: "Autoscaler Nodes",
        }).value
      ).toBe("16")
      expect(
        screen
          .getByRole("switch", { name: "Traffic Canary" })
          .getAttribute("aria-checked")
      ).toBe("true")
      expect(
        screen.getByRole("button", { name: /^Diff \([1-9]\d*\)$/ })
      ).toBeTruthy()
    })

    await user.click(screen.getByRole("button", { name: /^Diff \([1-9]\d*\)$/ }))
    const diffList = screen.getByRole("list", {
      name: "Snapshot diff verification",
    })
    expect(diffList.textContent).toContain("fra1")
    expect(diffList.textContent).toContain("GPU")
    expect(diffList.textContent).toContain("16")
  })

  test("keyboard Space toggles both cluster switches and Reset restores defaults", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    const drainSwitch = screen.getByRole("switch", {
      name: "Zero-Downtime Drain",
    })
    const canarySwitch = screen.getByRole("switch", {
      name: "Traffic Canary",
    })

    expect(drainSwitch.getAttribute("aria-checked")).toBe("true")
    expect(canarySwitch.getAttribute("aria-checked")).toBe("false")

    drainSwitch.focus()
    await user.keyboard(" ")
    expect(drainSwitch.getAttribute("aria-checked")).toBe("false")

    canarySwitch.focus()
    await user.keyboard(" ")
    expect(canarySwitch.getAttribute("aria-checked")).toBe("true")

    await user.click(screen.getByRole("button", { name: "Reset" }))
    expect(drainSwitch.getAttribute("aria-checked")).toBe("true")
    expect(canarySwitch.getAttribute("aria-checked")).toBe("false")
  })

  test("Play Demo runs the full 8.5s WebMCP 3-tool protocol loop and Stop halts playback cleanly", async () => {
    vi.useFakeTimers()
    render(<Demo agent={agent} />)

    const playBtn = screen.getByRole("button", { name: "▶ Play Demo" })
    fireEvent.click(playBtn)

    expect(screen.getByRole("button", { name: "■ Stop" })).toBeTruthy()

    await vi.advanceTimersByTimeAsync(500)
    expect(screen.getByText("01 · SNAPSHOT")).toBeTruthy()

    await vi.advanceTimersByTimeAsync(1900)
    expect(screen.getByText("02 · QUERY")).toBeTruthy()

    await vi.advanceTimersByTimeAsync(2000)
    expect(screen.getByText("03 · ACT")).toBeTruthy()

    await vi.advanceTimersByTimeAsync(2500)
    expect(screen.getByText("04 · VERIFIED DIFF")).toBeTruthy()

    const regionInput = screen.getByRole<HTMLInputElement>("combobox", {
      name: "Primary Region",
    })
    expect(regionInput.value).toContain("fra1")
    expect(
      screen.getByRole("radio", { name: "GPU" }).getAttribute("aria-checked")
    ).toBe("true")
    expect(
      screen.getByRole<HTMLInputElement>("slider", {
        name: "Autoscaler Nodes",
      }).value
    ).toBe("16")
    expect(
      screen
        .getByRole("switch", { name: "Traffic Canary" })
        .getAttribute("aria-checked")
    ).toBe("true")

    await vi.advanceTimersByTimeAsync(2000)
    expect(screen.getByRole("button", { name: "▶ Play Demo" })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "▶ Play Demo" }))
    expect(screen.getByRole("button", { name: "■ Stop" })).toBeTruthy()
    expect(regionInput.value).toContain("iad1")

    fireEvent.click(screen.getByRole("button", { name: "■ Stop" }))
    expect(screen.getByRole("button", { name: "▶ Play Demo" })).toBeTruthy()

    await vi.advanceTimersByTimeAsync(9000)
    expect(regionInput.value).toContain("iad1")
    expect(
      screen.getByRole("radio", { name: "Edge" }).getAttribute("aria-checked")
    ).toBe("true")
  })
})
