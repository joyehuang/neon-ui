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
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { Demo, meta } from "./index"

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

const sharedAgent = createAgent()

afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

describe("V06 Trigger & Token Spatial Composer", () => {
  test("exports required metadata and renders initial chips, composer, and compiled AST", () => {
    render(<Demo agent={sharedAgent} />)

    expect(meta.id).toBe("43-viral-prompt-composer")
    expect(meta.number).toBe("V06")
    expect(meta.title).toBe("Trigger & Token Spatial Composer")
    expect(meta.inspiredBy).toBe("Linear Composer · Notion Slash · Cursor")
    expect(meta.uiSdkBehaviors).toEqual([
      "TriggerMenu",
      "TokenInput",
      "Button",
      "Field",
      "createAgent",
    ])

    const tokenEditor = screen.getByRole("textbox", { name: "Context tokens" })
    expect(tokenEditor).toBeTruthy()
    expect(within(tokenEditor).getByText("@maya")).toBeTruthy()
    expect(within(tokenEditor).getByText("#pr-412")).toBeTruthy()
    expect(within(tokenEditor).getByText("env:prod")).toBeTruthy()
    expect(within(tokenEditor).getByText("guard:p99<120ms")).toBeTruthy()

    const astCard = screen.getByRole("region", {
      name: "Compiled Structured Dispatch Card",
    })
    expect(within(astCard).getByText("/canary")).toBeTruthy()
    expect(within(astCard).getAllByText("@maya").length).toBeGreaterThanOrEqual(
      1
    )
    expect(
      within(astCard).getAllByText("#pr-412").length
    ).toBeGreaterThanOrEqual(1)
    expect(within(astCard).getByText("env:prod")).toBeTruthy()
    expect(within(astCard).getByText("guard:p99<120ms")).toBeTruthy()
  })

  test("TriggerMenu opens for @, /, and #, filters live, inserts via keyboard and pointer, and updates AST", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const textarea = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Command prompt",
    })
    await user.clear(textarea)
    await user.type(textarea, "Ship ")

    await user.click(screen.getByRole("button", { name: "Insert @" }))
    const mentionList = await screen.findByRole("listbox")
    expect(within(mentionList).getByText("@maya")).toBeTruthy()
    expect(within(mentionList).getByText("@kai")).toBeTruthy()

    await user.type(textarea, "ka")
    await waitFor(() => {
      expect(within(mentionList).getByText("@kai")).toBeTruthy()
      expect(within(mentionList).queryByText("@maya")).toBeNull()
    })

    await user.keyboard("{Enter}")
    await waitFor(() => {
      expect(textarea.value).toContain("@kai ")
    })
    expect(screen.queryByRole("listbox")).toBeNull()

    await user.type(textarea, "with ")
    await user.click(screen.getByRole("button", { name: "Insert /" }))
    const commandList = await screen.findByRole("listbox")
    expect(within(commandList).getByText("/canary")).toBeTruthy()
    expect(within(commandList).getByText("/rollback")).toBeTruthy()
    expect(within(commandList).getByText("/benchmark")).toBeTruthy()
    expect(within(commandList).getByText("/audit")).toBeTruthy()

    await user.type(textarea, "bench")
    await waitFor(() => {
      expect(within(commandList).getByText("/benchmark")).toBeTruthy()
      expect(within(commandList).queryByText("/canary")).toBeNull()
    })

    await user.keyboard("{Enter}")
    await waitFor(() => {
      expect(textarea.value).toContain("/benchmark ")
    })
    expect(screen.queryByRole("listbox")).toBeNull()

    await user.type(textarea, "on ")
    await user.click(screen.getByRole("button", { name: "Insert #" }))
    const refList = await screen.findByRole("listbox")
    expect(within(refList).getByText("#pr-412")).toBeTruthy()
    expect(within(refList).getByText("#build-904")).toBeTruthy()

    await user.click(within(refList).getByText("#build-904"))
    await waitFor(() => {
      expect(textarea.value).toContain("#build-904 ")
    })
    expect(screen.queryByRole("listbox")).toBeNull()

    const astCard = screen.getByRole("region", {
      name: "Compiled Structured Dispatch Card",
    })
    expect(within(astCard).getByText("@kai")).toBeTruthy()
    expect(within(astCard).getByText("/benchmark")).toBeTruthy()
    expect(within(astCard).getByText("#build-904")).toBeTruthy()
  })

  test("Escape dismisses an open TriggerMenu while keeping focus in the composer", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const textarea = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Command prompt",
    })
    await user.clear(textarea)

    await user.click(screen.getByRole("button", { name: "Insert /" }))
    expect(await screen.findByRole("listbox")).toBeTruthy()

    await user.keyboard("{Escape}")
    await waitFor(() => {
      expect(screen.queryByRole("listbox")).toBeNull()
    })
    expect(document.activeElement).toBe(textarea)
  })

  test("TokenInput removes chips via remove button and Backspace, adds chips via preset and Enter, and dispatches", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    const tokenEditor = screen.getByRole("textbox", { name: "Context tokens" })
    expect(
      tokenEditor.querySelectorAll('[data-slot="token-input-token"]').length
    ).toBe(4)

    const removeButtons = tokenEditor.querySelectorAll(
      '[data-slot="token-input-token-remove"]'
    )
    expect(removeButtons.length).toBe(4)
    fireEvent.mouseDown(removeButtons[1]!)
    fireEvent.click(removeButtons[1]!)

    await waitFor(() => {
      expect(
        tokenEditor.querySelectorAll('[data-slot="token-input-token"]').length
      ).toBe(3)
    })
    expect(within(tokenEditor).queryByText("#pr-412")).toBeNull()

    await user.click(screen.getByRole("button", { name: "Add #pr-412 chip" }))
    await waitFor(() => {
      expect(
        tokenEditor.querySelectorAll('[data-slot="token-input-token"]').length
      ).toBe(4)
    })
    expect(within(tokenEditor).getByText("#pr-412")).toBeTruthy()

    await user.click(tokenEditor)
    await user.keyboard("env:staging{Enter}")
    await waitFor(() => {
      expect(within(tokenEditor).getByText("env:staging")).toBeTruthy()
    })
    expect(
      tokenEditor.querySelectorAll('[data-slot="token-input-token"]').length
    ).toBe(5)

    await user.keyboard("{Backspace}")
    await waitFor(() => {
      expect(
        tokenEditor.querySelectorAll('[data-slot="token-input-token"]').length
      ).toBe(4)
    })

    await user.click(screen.getByRole("button", { name: "Dispatch Command" }))
    const astCard = screen.getByRole("region", {
      name: "Compiled Structured Dispatch Card",
    })
    expect(astCard.getAttribute("data-dispatched")).toBe("pulse")
    expect(within(astCard).getByText("DSP-01")).toBeTruthy()
    expect(within(astCard).getByText("env:staging")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Reset" }))
    await waitFor(() => {
      expect(within(tokenEditor).queryByText("env:staging")).toBeNull()
    })
    expect(
      tokenEditor.querySelectorAll('[data-slot="token-input-token"]').length
    ).toBe(4)
  })

  test("Play Demo runs the 8.5s typing choreography and Stop cancels cleanly", async () => {
    vi.useFakeTimers()
    render(<Demo agent={sharedAgent} />)

    const playBtn = screen.getByRole("button", { name: "Play Demo" })
    fireEvent.click(playBtn)

    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()
    const textarea = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Command prompt",
    })

    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(textarea.value).toBe("Ship ")
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()
    expect(screen.queryByText(/Stopped demo on manual/)).toBeNull()

    act(() => {
      vi.advanceTimersByTime(250)
    })
    const mentionPopup = screen.getByRole("listbox")
    expect(within(mentionPopup).getByText("@maya")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1750)
    })
    expect(textarea.value).toContain("@maya ")
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1100)
    })
    const slashPopup = screen.getByRole("listbox")
    expect(within(slashPopup).getByText("/canary")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1400)
    })
    expect(textarea.value).toContain("/canary ")
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(2000)
    })
    const astCard = screen.getByRole("region", {
      name: "Compiled Structured Dispatch Card",
    })
    expect(astCard.getAttribute("data-dispatched")).toBe("pulse")
    expect(screen.queryByText(/Stopped demo on manual/)).toBeNull()
    expect(
      within(astCard).getAllByText("#pr-412").length
    ).toBeGreaterThanOrEqual(1)

    act(() => {
      vi.advanceTimersByTime(1500)
    })
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Play Demo" }))
    act(() => {
      vi.advanceTimersByTime(600)
    })
    const snapshotBeforeStop = textarea.value
    fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(9000)
    })
    expect(textarea.value).toBe(snapshotBeforeStop)
  })

  test("genuine manual typing during Play Demo stops the choreography", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    await user.click(screen.getByRole("button", { name: "Play Demo" }))
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy()

    const textarea = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Command prompt",
    })
    await user.type(textarea, "X")

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Play Demo" })).toBeTruthy()
    })
    expect(screen.getByText("Stopped demo on manual typing")).toBeTruthy()
  })

  test("agent.snapshot() names every control and agent.act() injects tokens, composes prompt, and dispatches", async () => {
    render(<Demo agent={sharedAgent} />)

    const components = sharedAgent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible label`
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const expected of [
      "Context tokens",
      "Command prompt",
      "Dispatch Command",
      "Insert @",
      "Insert /",
      "Insert #",
      "Play Demo",
      "Agent Run",
      "Reset",
    ]) {
      expect(labels, `Missing "${expected}" in snapshot`).toContain(expected)
    }

    const result = await sharedAgent.act({
      steps: [
        {
          ref: "Context tokens",
          action: "setValue",
          args: [
            [
              { type: "env", value: "canary", label: "env:canary" },
              { type: "guard", value: "p99<90ms", label: "guard:p99<90ms" },
              { type: "ref", value: "pr-418", label: "#pr-418" },
            ],
          ],
        },
        {
          ref: "Command prompt",
          action: "setValue",
          args: ["Deploy @sara with /audit #pr-418"],
        },
        { ref: "Dispatch Command", action: "press" },
      ],
    })

    expect(result.ok, result.error?.message).toBe(true)

    const textarea = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Command prompt",
    })
    expect(textarea.value).toBe("Deploy @sara with /audit #pr-418")

    const astCard = screen.getByRole("region", {
      name: "Compiled Structured Dispatch Card",
    })
    expect(within(astCard).getByText("@sara")).toBeTruthy()
    expect(within(astCard).getByText("/audit")).toBeTruthy()
    expect(
      within(astCard).getAllByText("#pr-418").length
    ).toBeGreaterThanOrEqual(1)
    expect(within(astCard).getByText("env:canary")).toBeTruthy()
    expect(within(astCard).getByText("guard:p99<90ms")).toBeTruthy()
    expect(astCard.getAttribute("data-dispatched")).toBe("pulse")
    const receipt = astCard.querySelector(".vpc-wire-receipt")
    expect(receipt?.getAttribute("data-source")).toBe("agent")
  })

  test("Agent Run button executes the live multi-step agent.act() workflow", async () => {
    const user = userEvent.setup()
    render(<Demo agent={sharedAgent} />)

    await user.click(screen.getByRole("button", { name: "Agent Run" }))
    await waitFor(() => {
      expect(screen.getByText(/3 steps/)).toBeTruthy()
    })
    const textarea = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Command prompt",
    })
    expect(textarea.value).toContain("/canary #pr-412")
  })
})
