import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  checkDirection,
  checkPattern,
  checkServer,
  mount,
} from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, it, vi } from "vitest"
import { CITY_OPTIONS, computeSolarHorizon } from "./data"
import { drumWheel } from "./drum-wheel"
import { Demo, meta } from "./index"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

const sharedAgent = createAgent()

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const PRIMITIVE_MARKUP = `
  <root>
    <label>City</label>
    <decrement>-</decrement>
    <listbox>
      <option value="Tokyo" label="Tokyo">Tokyo</option>
      <option value="Zurich" label="Zurich">Zurich</option>
      <option value="San Francisco" label="San Francisco">San Francisco</option>
      <option value="London" label="London">London</option>
    </listbox>
    <increment>+</increment>
  </root>
`

describe("drumWheel primitive (@ui-sdk/core)", () => {
  it("passes checkServer, checkDirection, and WAI-ARIA listbox pattern", async () => {
    const baseOptions = {
      label: "City",
      items: CITY_OPTIONS.slice(0, 4),
      defaultValue: "Zurich",
    }

    checkServer(drumWheel, baseOptions, PRIMITIVE_MARKUP)

    const directionMarkup = `
      <root>
        <label>City</label>
        <listbox>
          <option value="Tokyo" label="Tokyo">Tokyo</option>
          <option value="Zurich" label="Zurich">Zurich</option>
          <option value="San Francisco" label="San Francisco">San Francisco</option>
          <option value="London" label="London">London</option>
        </listbox>
      </root>
    `

    await checkDirection(
      drumWheel,
      { ...baseOptions, orientation: "horizontal" },
      directionMarkup
    )

    const view = mount(drumWheel, baseOptions, PRIMITIVE_MARKUP)
    try {
      const listbox = view.root.querySelector<HTMLElement>('[role="listbox"]')!
      await checkPattern(listbox, "listbox")
    } finally {
      view.unmount()
    }
  })

  it("navigates with ArrowDown, ArrowUp, Home, End, and typeahead", async () => {
    const view = mount(
      drumWheel,
      {
        label: "City",
        items: CITY_OPTIONS.slice(0, 4),
        defaultValue: "Zurich",
      },
      PRIMITIVE_MARKUP
    )
    try {
      const zurich = view.part("option", "Zurich")!
      zurich.focus()
      expect(view.state.value).toBe("Zurich")

      await view.keys("ArrowDown")
      expect(view.state.value).toBe("San Francisco")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        value: "San Francisco",
        reason: "list-navigation",
      })

      await view.keys("End")
      expect(view.state.value).toBe("London")

      await view.keys("Home")
      expect(view.state.value).toBe("Tokyo")

      await view.keys("ArrowDown")
      expect(view.state.value).toBe("Zurich")

      await view.keys("l")
      expect(view.state.value).toBe("London")
    } finally {
      view.unmount()
    }
  })

  it("supports bindRepeat press-and-hold stepping and stops at bounds", () => {
    vi.useFakeTimers()
    const view = mount(
      drumWheel,
      {
        label: "City",
        items: CITY_OPTIONS.slice(0, 4),
        defaultValue: "Tokyo",
        repeatDelay: 200,
        repeatInterval: 50,
      },
      PRIMITIVE_MARKUP
    )
    try {
      const dec = view.part("decrement")!
      const inc = view.part("increment")!
      expect(dec.getAttribute("aria-disabled")).toBe("true")
      expect(inc.getAttribute("aria-disabled")).toBeNull()

      fireEvent.pointerDown(inc, { pointerId: 1, button: 0, pointerType: "mouse" })
      expect(view.state.value).toBe("Zurich")
      expect(inc.hasAttribute("data-holding")).toBe(true)

      vi.advanceTimersByTime(200)
      expect(view.state.value).toBe("San Francisco")
      expect(inc.hasAttribute("data-held")).toBe(true)

      vi.advanceTimersByTime(60)
      expect(view.state.value).toBe("London")
      expect(inc.getAttribute("aria-disabled")).toBe("true")

      fireEvent.pointerUp(inc, { pointerId: 1, button: 0, pointerType: "mouse" })
      expect(view.state.value).toBe("London")
    } finally {
      view.unmount()
    }
  })

  it("honors details.cancel() in onValueChange", () => {
    const view = mount(
      drumWheel,
      {
        label: "City",
        items: CITY_OPTIONS.slice(0, 4),
        defaultValue: "Zurich",
        onValueChange: (_value, details) => {
          details.cancel()
        },
      },
      PRIMITIVE_MARKUP
    )
    try {
      const london = view.part("option", "London")!
      fireEvent.click(london)
      expect(view.state.value).toBe("Zurich")
    } finally {
      view.unmount()
    }
  })
})

describe("V10 · 3D Drum Wheel Braun Chrono Demo", () => {
  it("exports required gallery metadata", () => {
    expect(meta.id).toBe("47-viral-drum-wheel")
    expect(meta.number).toBe("V10")
    expect(meta.title).toBe("3D Drum Wheel · Braun Chrono")
    expect(meta.inspiredBy).toBe("Braun DN 40 · iOS Picker · Teenage Engineering")
    expect(meta.uiSdkBehaviors).toEqual([
      "definePrimitive",
      "bindScrollPicker",
      "bindRepeat",
      "createAgent",
    ])
    expect(meta.subtitle.length).toBeGreaterThan(10)
    expect(meta.agentHighlight.length).toBeGreaterThan(10)
  })

  it("selects wheel options by click and repeat buttons and updates the Solar Horizon Dial", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    expect(screen.getByText("09:40")).toBeTruthy()
    expect(screen.getByText("UTC−07:00")).toBeTruthy()

    const cityList = screen.getByRole("listbox", { name: "City" })
    const tokyoOption = within(cityList).getByRole("option", { name: /Tokyo/i })
    await user.click(tokyoOption)

    expect(tokyoOption.getAttribute("aria-selected")).toBe("true")
    expect(screen.getByText("UTC+09:00")).toBeTruthy()

    const nextHourBtn = screen.getByRole("button", { name: "Next Hour" })
    await user.click(nextHourBtn)
    expect(screen.getByText("10:40")).toBeTruthy()

    const prevMinuteBtn = screen.getByRole("button", { name: "Previous Minute" })
    await user.click(prevMinuteBtn)
    expect(screen.getByText("10:35")).toBeTruthy()

    const hourList = screen.getByRole("listbox", { name: "Hour" })
    await user.click(within(hourList).getByRole("option", { name: "22" }))
    expect(screen.getByText("22:35")).toBeTruthy()
    expect(screen.getByLabelText("Solar phase MIDNIGHT")).toBeTruthy()
  })

  it("supports keyboard ArrowUp, ArrowDown, Home, and End navigation on the drum wheels", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const minuteList = screen.getByRole("listbox", { name: "Minute" })
    const opt40 = within(minuteList).getByRole("option", { name: "40" })
    opt40.focus()

    await user.keyboard("{ArrowDown}")
    expect(screen.getByText("09:45")).toBeTruthy()

    await user.keyboard("{ArrowUp}")
    expect(screen.getByText("09:40")).toBeTruthy()

    await user.keyboard("{End}")
    expect(screen.getByText("09:55")).toBeTruthy()

    await user.keyboard("{Home}")
    expect(screen.getByText("09:00")).toBeTruthy()
  })

  it("plays the 8.5s choreography across San Francisco, Tokyo, Zurich, London and stops cleanly", () => {
    vi.useFakeTimers()
    render(<Demo agent={sharedAgent} />)

    const playBtn = screen.getByRole("button", { name: "Play Demo" })
    fireEvent.click(playBtn)

    const stopBtn = screen.getByRole("button", { name: "Stop" })
    expect(stopBtn).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(0)
    })
    expect(screen.getByText("09:40")).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(2200)
    })
    expect(screen.getByText("22:15")).toBeTruthy()
    expect(screen.getByText("UTC+09:00")).toBeTruthy()
    expect(screen.getByLabelText("Solar phase MIDNIGHT")).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(2500)
    })
    expect(screen.getByText("18:30")).toBeTruthy()
    expect(screen.getByText("UTC+02:00")).toBeTruthy()
    expect(screen.getByLabelText("Solar phase GOLDEN HOUR")).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(screen.getByText("18:30")).toBeTruthy()
  })

  it("completes the full Play Demo sequence to London 13:00 and resets to Play Demo", () => {
    vi.useFakeTimers()
    render(<Demo agent={sharedAgent} />)

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))

    act(() => {
      vi.advanceTimersByTime(8600)
    })

    expect(screen.getByText("13:00")).toBeTruthy()
    expect(screen.getByText("UTC+01:00")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
  })

  it("exposes all controls in agent.snapshot(), resolves Hour/Minute via query(), and spins all 3 wheels atomically via agent.act()", async () => {
    render(<Demo agent={sharedAgent} />)

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no label`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const required of [
      "City",
      "Hour",
      "Minute",
      "Play Demo",
      "Agent: Sync Zurich Sunset (19:30)",
    ]) {
      expect(labels, `${required} missing from snapshot`).toContain(required)
    }

    const cityEntry = components.find((entry) => entry.label === "City")
    expect(cityEntry?.actions).toContain("setValue")
    expect(cityEntry?.actions).toContain("stepUp")
    expect(cityEntry?.actions).toContain("stepDown")
    expect(cityEntry?.items?.length).toBe(7)

    const zurichItem = cityEntry?.items?.find((item) => item.label === "Zurich")
    expect(zurichItem).toBeTruthy()

    const hourQuery = await sharedAgent.query({ within: "Hour" })
    expect(Array.isArray(hourQuery)).toBe(true)
    const hour19 = Array.isArray(hourQuery)
      ? hourQuery[0]?.items?.find((item) => item.label === "19")
      : undefined
    expect(hour19).toBeTruthy()

    const minuteQuery = await sharedAgent.query({ within: "Minute" })
    expect(Array.isArray(minuteQuery)).toBe(true)
    const minute30 = Array.isArray(minuteQuery)
      ? minuteQuery[0]?.items?.find((item) => item.label === "30")
      : undefined
    expect(minute30).toBeTruthy()

    const result = await sharedAgent.act({
      steps: [
        { ref: "City", action: "setValue", args: [zurichItem!.label] },
        { ref: "Hour", action: "setValue", args: [hour19!.label] },
        { ref: "Minute", action: "setValue", args: [minute30!.label] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)

    expect(screen.getByText("19:30")).toBeTruthy()
    expect(screen.getByText("UTC+02:00")).toBeTruthy()
    expect(screen.getByLabelText("Solar phase GOLDEN HOUR")).toBeTruthy()

    const cityList = screen.getByRole("listbox", { name: "City" })
    expect(
      within(cityList)
        .getByRole("option", { name: /Zurich/i })
        .getAttribute("aria-selected")
    ).toBe("true")
  })

  it("cancels Play Demo immediately when the user takes over manually", () => {
    vi.useFakeTimers()
    render(<Demo agent={sharedAgent} />)

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()

    const cityList = screen.getByRole("listbox", { name: "City" })
    fireEvent.click(within(cityList).getByRole("option", { name: /Sydney/i }))

    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
    expect(screen.getByText("UTC+10:00")).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByText("UTC+10:00")).toBeTruthy()
  })

  it("writes --picker-offset via bindScrollPicker and selects options when scrolled", async () => {
    const callbacks: ResizeObserverCallback[] = []
    const OriginalRO = globalThis.ResizeObserver
    globalThis.ResizeObserver = class {
      constructor(cb: ResizeObserverCallback) {
        callbacks.push(cb)
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver

    const view = mount(
      drumWheel,
      {
        label: "City",
        items: CITY_OPTIONS.slice(0, 4),
        defaultValue: "Tokyo",
      },
      PRIMITIVE_MARKUP
    )
    try {
      const listbox = view.root.querySelector<HTMLElement>('[role="listbox"]')!
      const options = Array.from(
        listbox.querySelectorAll<HTMLElement>('[role="option"]')
      )

      Object.defineProperty(listbox, "clientHeight", {
        configurable: true,
        value: 200,
      })
      Object.defineProperty(listbox, "scrollHeight", {
        configurable: true,
        value: 320,
      })
      listbox.getBoundingClientRect = () =>
        ({
          top: 0,
          bottom: 200,
          left: 0,
          right: 200,
          width: 200,
          height: 200,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        }) as DOMRect

      options.forEach((opt, idx) => {
        Object.defineProperty(opt, "offsetTop", {
          configurable: true,
          value: 80 + idx * 40,
        })
        Object.defineProperty(opt, "offsetHeight", {
          configurable: true,
          value: 40,
        })
        opt.getBoundingClientRect = () =>
          ({
            top: 80 + idx * 40 - listbox.scrollTop,
            bottom: 120 + idx * 40 - listbox.scrollTop,
            left: 0,
            right: 200,
            width: 200,
            height: 40,
            x: 0,
            y: 80 + idx * 40 - listbox.scrollTop,
            toJSON: () => ({}),
          }) as DOMRect
      })

      for (const cb of callbacks) {
        cb([], {} as ResizeObserver)
      }
      await view.settle()

      listbox.scrollTop = 80
      fireEvent.scroll(listbox)
      await view.settle()

      expect(options[2].style.getPropertyValue("--picker-offset")).toBe("0")
      expect(options[1].style.getPropertyValue("--picker-offset")).toBe("-1")
      expect(options[3].style.getPropertyValue("--picker-offset")).toBe("1")
      expect(view.state.value).toBe("San Francisco")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        value: "San Francisco",
        reason: "scroll",
      })
    } finally {
      view.unmount()
      globalThis.ResizeObserver = OriginalRO
    }
  })

  it("suppresses scroll-echo feedback during programmatic value sync and centers scrollTop", async () => {
    const callbacks: ResizeObserverCallback[] = []
    const OriginalRO = globalThis.ResizeObserver
    globalThis.ResizeObserver = class {
      constructor(cb: ResizeObserverCallback) {
        callbacks.push(cb)
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver

    const view = mount(
      drumWheel,
      {
        label: "City",
        items: CITY_OPTIONS.slice(0, 4),
        defaultValue: "Tokyo",
      },
      PRIMITIVE_MARKUP
    )
    try {
      const listbox = view.root.querySelector<HTMLElement>('[role="listbox"]')!
      const options = Array.from(
        listbox.querySelectorAll<HTMLElement>('[role="option"]')
      )

      Object.defineProperty(listbox, "clientHeight", {
        configurable: true,
        value: 200,
      })
      Object.defineProperty(listbox, "scrollHeight", {
        configurable: true,
        value: 320,
      })
      listbox.getBoundingClientRect = () =>
        ({
          top: 0,
          bottom: 200,
          left: 0,
          right: 200,
          width: 200,
          height: 200,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        }) as DOMRect

      options.forEach((opt, idx) => {
        Object.defineProperty(opt, "offsetTop", {
          configurable: true,
          value: 80 + idx * 40,
        })
        Object.defineProperty(opt, "offsetHeight", {
          configurable: true,
          value: 40,
        })
        opt.getBoundingClientRect = () =>
          ({
            top: 80 + idx * 40 - listbox.scrollTop,
            bottom: 120 + idx * 40 - listbox.scrollTop,
            left: 0,
            right: 200,
            width: 200,
            height: 40,
            x: 0,
            y: 80 + idx * 40 - listbox.scrollTop,
            toJSON: () => ({}),
          }) as DOMRect
      })

      for (const cb of callbacks) {
        cb([], {} as ResizeObserver)
      }
      await view.settle()

      view.api.setValue("London")
      expect(view.state.value).toBe("London")

      listbox.scrollTop = 40
      fireEvent.scroll(listbox)
      expect(view.state.value).toBe("London")

      fireEvent.wheel(listbox)
      listbox.scrollTop = 80
      fireEvent.scroll(listbox)
      await view.settle()
      expect(view.state.value).toBe("San Francisco")
    } finally {
      view.unmount()
      globalThis.ResizeObserver = OriginalRO
    }
  })

  it("runs the 1-call Agent Sync Zurich Sunset button to spin all 3 drums", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const syncBtn = screen.getByRole("button", {
      name: "Agent: Sync Zurich Sunset (19:30)",
    })
    await user.click(syncBtn)

    expect(await screen.findByText("19:30")).toBeTruthy()
    expect(screen.getByText("UTC+02:00")).toBeTruthy()
    expect(screen.getByLabelText("Solar phase GOLDEN HOUR")).toBeTruthy()
  })

  it("computes accurate solar telemetry across daylight, night moonrise, and sunset", () => {
    const sfMorning = computeSolarHorizon("San Francisco", "09", "40")
    expect(sfMorning.isNight).toBe(false)
    expect(sfMorning.solarElevation).toBeGreaterThan(20)

    const tokyoNight = computeSolarHorizon("Tokyo", "22", "15")
    expect(tokyoNight.isNight).toBe(true)
    expect(tokyoNight.skyPhase).toBe("midnight")

    const zurichSunset = computeSolarHorizon("Zurich", "19", "30")
    expect(zurichSunset.skyPhase).toBe("golden")
    expect(zurichSunset.solarElevation).toBeGreaterThan(0)
    expect(zurichSunset.solarElevation).toBeLessThan(10)
  })
})
