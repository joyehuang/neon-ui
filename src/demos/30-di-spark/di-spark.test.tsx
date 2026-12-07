import { act, fireEvent, render, screen } from "@testing-library/react"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import {
  DEFAULT_SCRUB_INDEX,
  HEALTHY_SAMPLES,
  SAMPLE_COUNT,
  SPIKE_PEAK_INDEX,
  SPIKED_SAMPLES,
} from "./data"
import { Demo, meta } from "./index"
import { sparkIsland } from "./spark-island"

const sharedAgent = createAgent()

const PRIMITIVE_MARKUP = `
  <root aria-label="Telemetry Spark Island">
    <island>
      <pill aria-label="Expand Telemetry Oscilloscope">p99 42ms</pill>
      <oscilloscope aria-label="Latency Oscilloscope Scrubber"></oscilloscope>
    </island>
  </root>
`

afterEach(() => {
  vi.useRealTimers()
  document.documentElement.dir = "ltr"
})

describe("sparkIsland primitive", () => {
  test("pill click expands, Escape collapses and returns focus to pill", async () => {
    const view = mount(sparkIsland, {}, PRIMITIVE_MARKUP)
    try {
      const pill = view.part("pill")!
      expect(view.state.expanded).toBe(false)
      expect(pill.getAttribute("aria-expanded")).toBe("false")
      expect(pill.getAttribute("aria-disabled")).toBeNull()

      await view.click(pill)
      expect(view.state.expanded).toBe(true)
      expect(pill.getAttribute("aria-expanded")).toBe("true")
      expect(view.root.hasAttribute("data-expanded")).toBe(true)

      const scope = view.part("oscilloscope")!
      scope.focus()
      await view.keys("Escape")
      expect(view.state.expanded).toBe(false)
      expect(document.activeElement).toBe(pill)
    } finally {
      view.unmount()
    }
  })

  test("keyboard arrows, PageUp/PageDown, Home/End step samples and update CSS crosshair vars", async () => {
    const view = mount(
      sparkIsland,
      { defaultExpanded: true, defaultScrubIndex: 10 },
      PRIMITIVE_MARKUP
    )
    try {
      const scope = view.part("oscilloscope")!
      expect(scope.getAttribute("role")).toBe("slider")
      expect(scope.getAttribute("tabindex")).toBe("0")
      expect(scope.getAttribute("aria-valuenow")).toBe("10")
      expect(scope.style.getPropertyValue("--crosshair-x")).not.toBe("")
      expect(scope.style.getPropertyValue("--dot-y")).not.toBe("")

      scope.focus()
      await view.keys("ArrowRight")
      expect(view.state.scrubIndex).toBe(11)
      expect(scope.getAttribute("aria-valuenow")).toBe("11")

      await view.keys("ArrowLeft")
      expect(view.state.scrubIndex).toBe(10)

      await view.keys("PageUp")
      expect(view.state.scrubIndex).toBe(14)

      await view.keys("PageDown")
      expect(view.state.scrubIndex).toBe(10)

      await view.keys("Home")
      expect(view.state.scrubIndex).toBe(0)
      expect(scope.style.getPropertyValue("--crosshair-x")).toBe("0.000%")

      await view.keys("End")
      expect(view.state.scrubIndex).toBe(SAMPLE_COUNT - 1)
      expect(scope.style.getPropertyValue("--crosshair-x")).toBe("100.000%")
    } finally {
      view.unmount()
    }
  })

  test("pointer drag and hover scrub across oscilloscope update scrubIndex and CSS vars", () => {
    const view = mount(
      sparkIsland,
      { defaultExpanded: true, defaultSpiked: true, defaultScrubIndex: 0 },
      PRIMITIVE_MARKUP
    )
    try {
      const scope = view.part("oscilloscope")!
      vi.spyOn(scope, "getBoundingClientRect").mockReturnValue({
        x: 100,
        y: 20,
        left: 100,
        top: 20,
        right: 410,
        bottom: 132,
        width: 310,
        height: 112,
        toJSON: () => ({}),
      })

      fireEvent.pointerMove(scope, {
        clientX: 100 + 220,
        pointerId: 1,
        pointerType: "mouse",
      })
      expect(view.state.scrubIndex).toBe(SPIKE_PEAK_INDEX)
      expect(scope.style.getPropertyValue("--crosshair-x")).toBe("70.968%")

      fireEvent.pointerDown(scope, {
        button: 0,
        clientX: 100 + 50,
        pointerId: 2,
        pointerType: "mouse",
      })
      expect(view.state.scrubbing).toBe(true)
      expect(view.state.scrubIndex).toBe(5)

      fireEvent.pointerMove(scope, {
        clientX: 100 + 220,
        pointerId: 2,
        pointerType: "mouse",
      })
      expect(view.state.scrubIndex).toBe(SPIKE_PEAK_INDEX)

      fireEvent.pointerUp(scope, {
        clientX: 100 + 220,
        pointerId: 2,
        pointerType: "mouse",
      })
      expect(view.state.scrubbing).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("injectSpike, mitigate, setMetric, cancel(), SSR, and RTL behave correctly", async () => {
    const onSpikedChange = vi.fn((_next, details) => {
      details.cancel()
    })
    const cancelledView = mount(
      sparkIsland,
      { onSpikedChange },
      PRIMITIVE_MARKUP
    )
    try {
      expect(cancelledView.api.injectSpike()).toBe(false)
      expect(cancelledView.state.spiked).toBe(false)
    } finally {
      cancelledView.unmount()
    }

    const view = mount(sparkIsland, {}, PRIMITIVE_MARKUP)
    try {
      expect(view.api.injectSpike()).toBe(true)
      expect(view.state.spiked).toBe(true)
      expect(view.state.spikeFlash).toBe(true)

      expect(view.api.setMetric("Error Rate")).toBe(true)
      expect(view.state.metric).toBe("error-rate")

      expect(view.api.setMetric("throughput")).toBe(true)
      expect(view.state.metric).toBe("throughput")

      expect(() => view.api.setMetric("unknown")).toThrow()

      expect(view.api.mitigate()).toBe(true)
      expect(view.state.spiked).toBe(false)
      expect(view.state.spikeFlash).toBe(false)
    } finally {
      view.unmount()
    }

    checkServer(sparkIsland, { defaultExpanded: true }, PRIMITIVE_MARKUP)
    await checkDirection(
      sparkIsland,
      { defaultExpanded: true, defaultScrubIndex: 10 },
      `<root aria-label="Telemetry Spark Island"><island><oscilloscope aria-label="Latency Oscilloscope Scrubber"></oscilloscope></island></root>`
    )

    document.documentElement.dir = "rtl"
    const rtlView = mount(
      sparkIsland,
      { defaultExpanded: true, defaultScrubIndex: 12 },
      PRIMITIVE_MARKUP
    )
    try {
      rtlView.part("oscilloscope")!.focus()
      await rtlView.keys("ArrowLeft")
      expect(rtlView.state.scrubIndex).toBe(13)
      await rtlView.keys("ArrowRight")
      expect(rtlView.state.scrubIndex).toBe(12)
    } finally {
      rtlView.unmount()
    }
  })

  test("playDemo choreographs all 6 stages and stopDemo cancels immediately", () => {
    vi.useFakeTimers()
    const view = mount(sparkIsland, {}, PRIMITIVE_MARKUP)
    try {
      expect(view.api.playDemo()).toBe(true)
      expect(view.state.demoPlaying).toBe(true)
      expect(view.state.demoStep).toBe("compact-pulse")
      expect(view.state.expanded).toBe(false)
      expect(view.state.spiked).toBe(false)

      vi.advanceTimersByTime(1050)
      expect(view.state.demoStep).toBe("spike-flash")
      expect(view.state.spiked).toBe(true)

      vi.advanceTimersByTime(1100)
      expect(view.state.demoStep).toBe("expand-scope")
      expect(view.state.expanded).toBe(true)

      vi.advanceTimersByTime(1700)
      expect(view.state.demoStep).toBe("scrub-peak")
      expect(view.state.scrubIndex).toBe(SPIKE_PEAK_INDEX)

      vi.advanceTimersByTime(1000)
      expect(view.state.demoStep).toBe("switch-error")
      expect(view.state.metric).toBe("error-rate")

      vi.advanceTimersByTime(1400)
      expect(view.state.demoStep).toBe("mitigate")
      expect(view.state.spiked).toBe(false)
      expect(view.state.metric).toBe("latency")

      vi.advanceTimersByTime(1500)
      expect(view.state.demoPlaying).toBe(false)
      expect(view.state.demoStep).toBe("idle")

      view.api.playDemo()
      vi.advanceTimersByTime(1050)
      expect(view.state.spiked).toBe(true)
      view.api.stopDemo()
      expect(view.state.demoPlaying).toBe(false)
      expect(view.state.demoStep).toBe("idle")

      vi.advanceTimersByTime(8000)
      expect(view.state.expanded).toBe(false)
    } finally {
      view.unmount()
    }
  })
})

describe("Demo 30 · Dynamic Island Telemetry Spark", () => {
  test("exports required I08 meta contract", () => {
    expect(meta.id).toBe("30-di-spark")
    expect(meta.number).toBe("I08")
    expect(meta.title).toBe("Dynamic Island · Telemetry Spark")
    expect(meta.inspiredBy).toBe("Vercel Observability · Linear · Dynamic Island")
    expect(meta.uiSdkBehaviors.length).toBeGreaterThan(0)
    expect(meta.agentHighlight.length).toBeGreaterThan(0)
  })

  test("renders compact pill, expands oscilloscope, and scrubs active sample readout via pointer", () => {
    render(<Demo agent={sharedAgent} />)

    const pill = screen.getByRole("button", {
      name: "Expand Telemetry Oscilloscope",
    })
    expect(pill.textContent).toContain("p99")
    expect(pill.textContent).toContain("42ms")
    expect(pill.getAttribute("aria-expanded")).toBe("false")

    fireEvent.click(pill)

    const scope = screen.getByRole("slider", {
      name: "Latency Oscilloscope Scrubber",
    })
    expect(scope.getAttribute("aria-valuenow")).toBe(
      String(DEFAULT_SCRUB_INDEX)
    )

    vi.spyOn(scope, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 310,
      bottom: 112,
      width: 310,
      height: 112,
      toJSON: () => ({}),
    })

    const targetIndex = 7
    const targetSample = HEALTHY_SAMPLES[targetIndex]
    fireEvent.pointerDown(scope, {
      button: 0,
      clientX: targetIndex * 10,
      pointerId: 4,
      pointerType: "mouse",
    })
    fireEvent.pointerMove(scope, {
      clientX: targetIndex * 10,
      pointerId: 4,
      pointerType: "mouse",
    })
    fireEvent.pointerUp(scope, {
      clientX: targetIndex * 10,
      pointerId: 4,
      pointerType: "mouse",
    })

    expect(scope.getAttribute("aria-valuenow")).toBe(String(targetIndex))
    expect(scope.style.getPropertyValue("--crosshair-x")).toBe("22.581%")
    expect(scope.style.getPropertyValue("--dot-y")).not.toBe("")

    const inspector = screen.getByRole("status", {
      name: "Scrubbed Sample Telemetry",
    })
    expect(inspector.textContent).toContain(targetSample.timestamp)
    expect(inspector.textContent).toContain(
      `${targetSample.p50Ms}ms / ${targetSample.p99Ms}ms`
    )
    expect(inspector.textContent).toContain(targetSample.region)
    expect(inspector.textContent).toContain("204 NO CONTENT")

    const nextIndex = 8
    const nextSample = HEALTHY_SAMPLES[nextIndex]
    fireEvent.pointerMove(scope, {
      clientX: nextIndex * 10,
      pointerId: 4,
      pointerType: "mouse",
    })
    expect(scope.getAttribute("aria-valuenow")).toBe(String(nextIndex))
    expect(inspector.textContent).toContain(nextSample.timestamp)
    expect(inspector.textContent).toContain("200 OK")

    scope.focus()
    fireEvent.keyDown(scope, { key: "ArrowRight" })
    expect(scope.getAttribute("aria-valuenow")).toBe("9")

    fireEvent.keyDown(scope, { key: "Escape" })
    const restoredPill = screen.getByRole("button", {
      name: "Expand Telemetry Oscilloscope",
    })
    expect(document.activeElement).toBe(restoredPill)
  })

  test("Inject Spike flashes amber/crimson 284ms peak and Mitigate restores healthy baseline", () => {
    render(<Demo agent={sharedAgent} />)

    const root = screen.getByRole("region", { name: "Telemetry Spark Island" })
    const injectCompactBtn = screen.getByRole("button", {
      name: "Inject Spike",
    })
    fireEvent.click(injectCompactBtn)

    expect(root.hasAttribute("data-spiked")).toBe(true)
    expect(root.hasAttribute("data-spike-flash")).toBe(true)

    const pill = screen.getByRole("button", {
      name: "Expand Telemetry Oscilloscope",
    })
    expect(pill.textContent).toContain("284ms")

    fireEvent.click(pill)

    const scope = screen.getByRole("slider", {
      name: "Latency Oscilloscope Scrubber",
    })
    vi.spyOn(scope, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 310,
      bottom: 112,
      width: 310,
      height: 112,
      toJSON: () => ({}),
    })
    fireEvent.pointerMove(scope, {
      clientX: SPIKE_PEAK_INDEX * 10,
      pointerId: 5,
      pointerType: "mouse",
    })

    const spikePeak = SPIKED_SAMPLES[SPIKE_PEAK_INDEX]
    const inspector = screen.getByRole("status", {
      name: "Scrubbed Sample Telemetry",
    })
    expect(inspector.textContent).toContain(spikePeak.timestamp)
    expect(inspector.textContent).toContain("88ms / 284ms")
    expect(inspector.textContent).toContain("fra1")
    expect(inspector.textContent).toContain("502 BAD GW")

    const mitigateBtn = screen.getByRole("button", { name: "Mitigate" })
    expect(mitigateBtn.getAttribute("aria-disabled")).toBeNull()
    fireEvent.click(mitigateBtn)

    expect(root.hasAttribute("data-spiked")).toBe(false)
    expect(inspector.textContent).toContain("200 OK")
  })

  test("metric switcher toggles Latency, Error Rate, and Throughput curves", () => {
    render(<Demo agent={sharedAgent} />)

    fireEvent.click(
      screen.getByRole("button", { name: "Expand Telemetry Oscilloscope" })
    )
    fireEvent.click(screen.getByRole("button", { name: "Inject Spike" }))

    const scope = screen.getByRole("slider", {
      name: "Latency Oscilloscope Scrubber",
    })
    vi.spyOn(scope, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 310,
      bottom: 112,
      width: 310,
      height: 112,
      toJSON: () => ({}),
    })
    fireEvent.pointerMove(scope, {
      clientX: SPIKE_PEAK_INDEX * 10,
      pointerId: 6,
      pointerType: "mouse",
    })

    const errorRadio = screen.getByRole("radio", { name: "Error Rate" })
    fireEvent.click(errorRadio)
    expect(scope.getAttribute("data-metric")).toBe("error-rate")
    expect(scope.textContent).toContain("1.5% SLO")
    expect(scope.textContent).toContain("4.82%")

    const throughputRadio = screen.getByRole("radio", { name: "Throughput" })
    fireEvent.click(throughputRadio)
    expect(scope.getAttribute("data-metric")).toBe("throughput")
    expect(scope.textContent).toContain("9.5k floor")
    expect(scope.textContent).toContain("7.4k/s")

    const latencyRadio = screen.getByRole("radio", { name: "Latency" })
    fireEvent.click(latencyRadio)
    expect(scope.getAttribute("data-metric")).toBe("latency")
    expect(scope.textContent).toContain("284ms")
  })

  test("Play Demo and Stop button runs and halts choreographed sequence", () => {
    vi.useFakeTimers()
    render(<Demo agent={sharedAgent} />)

    const root = screen.getByRole("region", { name: "Telemetry Spark Island" })
    const playBtn = screen.getByRole("button", { name: "Play Demo" })
    fireEvent.click(playBtn)

    expect(root.hasAttribute("data-demo-playing")).toBe(true)
    const stopBtn = screen.getByRole("button", { name: "Stop" })
    expect(stopBtn).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1050)
    })
    expect(root.hasAttribute("data-spiked")).toBe(true)

    act(() => {
      vi.advanceTimersByTime(1100)
    })
    expect(root.hasAttribute("data-expanded")).toBe(true)

    act(() => {
      vi.advanceTimersByTime(1750)
    })
    expect(
      screen
        .getByRole("slider", { name: "Latency Oscilloscope Scrubber" })
        .getAttribute("aria-valuenow")
    ).toBe(String(SPIKE_PEAK_INDEX))

    fireEvent.click(stopBtn)
    expect(root.hasAttribute("data-demo-playing")).toBe(false)
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
  })

  test("an agent can inspect every control and orchestrate Telemetry Spark Island via agent.act()", async () => {
    render(<Demo agent={sharedAgent} />)

    const visibleComponents = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of visibleComponents) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }

    const islandEntry = visibleComponents.find(
      (entry) => entry.label === "Telemetry Spark Island"
    )
    expect(islandEntry).toBeTruthy()
    expect(islandEntry?.actions).toEqual(
      expect.arrayContaining([
        "setExpanded",
        "setMetric",
        "scrubIndex",
        "injectSpike",
        "mitigate",
        "playDemo",
        "stopDemo",
      ])
    )

    const result = await sharedAgent.act({
      steps: [
        { ref: "Telemetry Spark Island", action: "injectSpike", args: [] },
        { ref: "Telemetry Spark Island", action: "setExpanded", args: [true] },
        {
          ref: "Telemetry Spark Island",
          action: "scrubIndex",
          args: [SPIKE_PEAK_INDEX],
        },
        {
          ref: "Telemetry Spark Island",
          action: "setMetric",
          args: ["error-rate"],
        },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)

    const scope = screen.getByRole("slider", {
      name: "Latency Oscilloscope Scrubber",
    })
    expect(scope.getAttribute("aria-valuenow")).toBe(String(SPIKE_PEAK_INDEX))
    expect(scope.getAttribute("data-metric")).toBe("error-rate")

    const inspector = screen.getByRole("status", {
      name: "Scrubbed Sample Telemetry",
    })
    expect(inspector.textContent).toContain("88ms / 284ms")
    expect(inspector.textContent).toContain("fra1")
    expect(inspector.textContent).toContain("502 BAD GW")

    const expandedComponents = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")
    for (const entry of expandedComponents) {
      expect(
        entry.label,
        `Expanded ${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }

    const mitigateResult = await sharedAgent.act({
      steps: [
        { ref: "Telemetry Spark Island", action: "mitigate", args: [] },
        {
          ref: "Telemetry Spark Island",
          action: "setMetric",
          args: ["latency"],
        },
      ],
    })
    expect(mitigateResult.ok, mitigateResult.error?.message).toBe(true)
    expect(
      screen
        .getByRole("region", { name: "Telemetry Spark Island" })
        .hasAttribute("data-spiked")
    ).toBe(false)
  })
})
