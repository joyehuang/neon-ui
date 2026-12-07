import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { describe, expect, test } from "vitest"
import { commandConsole } from "./command-console"
import { Demo, meta } from "./index"
import { routingMatrix } from "./routing-matrix"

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

const agent = createAgent()

describe("commandConsole primitive (createInputHistory + createStickToBottom)", () => {
  const markup = `
    <root aria-label="Console">
      <composer><textarea aria-label="Prompt"></textarea></composer>
      <stream aria-label="Logs"><div>line 1</div></stream>
      <jump>Jump to latest</jump>
    </root>
  `

  test("ArrowUp/ArrowDown recalls prompt history and restores draft", async () => {
    const view = mount(
      commandConsole,
      {
        defaultValue: "draft now",
        history: ["/lockdown-audit", "/deploy-turbo"],
      },
      markup
    )
    try {
      const textarea = view.root.querySelector("textarea")!
      textarea.value = "draft now"
      textarea.focus()

      await view.keys("ArrowUp")
      expect(view.state.value).toBe("/deploy-turbo")
      expect(view.changes.at(-1)).toMatchObject({
        key: "value",
        reason: "history-key",
      })

      await view.keys("ArrowUp")
      expect(view.state.value).toBe("/lockdown-audit")

      await view.keys("ArrowDown")
      expect(view.state.value).toBe("/deploy-turbo")

      await view.keys("ArrowDown")
      expect(view.state.value).toBe("draft now")
    } finally {
      view.unmount()
    }
  })

  test("skips history recall while trigger menu is open", async () => {
    const view = mount(
      commandConsole,
      {
        defaultValue: "/dep",
        history: ["/lockdown-audit"],
        menuOpen: true,
      },
      markup
    )
    try {
      const textarea = view.root.querySelector("textarea")!
      textarea.value = "/dep"
      textarea.focus()

      await view.keys("ArrowUp")
      expect(view.state.value).toBe("/dep")
    } finally {
      view.unmount()
    }
  })

  test("stickToBottom toggles following and jump button visibility", async () => {
    const view = mount(commandConsole, {}, markup)
    try {
      const stream = view.part("stream")!
      const jump = view.part("jump")!

      expect(view.state.following).toBe(true)
      expect(stream.hasAttribute("data-following")).toBe(true)
      expect(jump.hasAttribute("data-visible")).toBe(false)

      view.api.releaseFollow()
      await view.settle()
      expect(view.state.following).toBe(false)
      expect(jump.hasAttribute("data-visible")).toBe(true)

      await view.click(jump)
      await view.settle()
      expect(view.state.following).toBe(true)
      expect(jump.hasAttribute("data-visible")).toBe(false)
    } finally {
      view.unmount()
    }
  })

  test("renders cleanly on the server", () => {
    checkServer(commandConsole, { defaultValue: "/deploy-turbo" }, markup)
  })
})

describe("routingMatrix primitive (2D grid roving focus)", () => {
  const matrixMarkup = `
    <root aria-label="Edge Routing Matrix">
      <row id="r1">
        <cell value="edge-cache" row="r1" column="c1">Edge Cache</cell>
        <cell value="gpu-mesh" row="r1" column="c2">GPU Mesh</cell>
        <cell value="auto-scale" row="r1" column="c3">Auto-Scale</cell>
      </row>
      <row id="r2">
        <cell value="waf-shield" row="r2" column="c1">WAF Shield</cell>
        <cell value="zero-trust" row="r2" column="c2">Zero-Trust</cell>
        <cell value="canary-gate" row="r2" column="c3">Canary Gate</cell>
      </row>
    </root>
  `

  test("2D arrow keys navigate cells and Space/Enter toggle active state", async () => {
    const view = mount(
      routingMatrix,
      { defaultValue: ["edge-cache"] },
      matrixMarkup
    )
    try {
      const tabbable = view.root.querySelectorAll('[tabindex="0"]')
      expect(tabbable).toHaveLength(1)

      await view.keys("Tab", "ArrowRight", "ArrowDown", "Space")
      expect(view.state.value).toEqual(["edge-cache", "zero-trust"])
      expect(view.part("cell", "zero-trust")!.getAttribute("aria-selected")).toBe(
        "true"
      )

      await view.keys("ArrowLeft", "Enter")
      expect(view.state.value).toEqual([
        "edge-cache",
        "zero-trust",
        "waf-shield",
      ])

      await view.keys("End", "Space")
      expect(view.state.value).toEqual([
        "edge-cache",
        "zero-trust",
        "waf-shield",
        "canary-gate",
      ])

      await view.keys("Home", "ArrowUp")
      expect(view.part("cell", "edge-cache")!.getAttribute("tabindex")).toBe("0")

      view.api.clearAll()
      await view.settle()
      expect(view.state.value).toEqual([])
    } finally {
      view.unmount()
    }
  })

  test("supports server rendering and RTL arrow inversion", async () => {
    checkServer(routingMatrix, { defaultValue: ["edge-cache"] }, matrixMarkup)
    await checkDirection(
      routingMatrix,
      { defaultValue: ["edge-cache"] },
      matrixMarkup
    )
  })
})

describe("Demo 10: Agent Terminal & Browser-Use Live Race", () => {
  test("exports meta contract and renders with zero unnamed snapshot controls", () => {
    expect(meta.id).toBe("10-agent-terminal")
    expect(meta.number).toBe("10")
    expect(meta.uiSdkBehaviors).toContain("TriggerMenu")
    expect(meta.uiSdkBehaviors).toContain("TokenInput")
    expect(meta.uiSdkBehaviors).toContain("createInputHistory")
    expect(meta.uiSdkBehaviors).toContain("createStickToBottom")
    expect(meta.uiSdkBehaviors).toContain("createHistory")
    expect(meta.uiSdkBehaviors).toContain("undoSource")

    render(<Demo agent={agent} />)

    const active = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more")

    for (const entry of active) {
      expect(
        entry.label,
        `${entry.component} (${entry.ref}) is missing a label`
      ).toBeTruthy()
    }

    const labels = active.map((entry) => entry.label)
    for (const required of [
      "Mission Terminal",
      "Prompt Composer",
      "Model Engine",
      "Execution Mode",
      "Reasoning Budget",
      "Zero-Trust Sandbox",
      "Edge Routing Matrix",
      "Deploy API Secret",
    ]) {
      expect(labels, `${required} missing from snapshot`).toContain(required)
    }

    const matrixEntry = active.find(
      (entry) => entry.label === "Edge Routing Matrix"
    )
    expect(matrixEntry?.actions).toContain("setValue")
    expect(matrixEntry?.items?.length).toBe(6)
  })

  test("TokenInput + TriggerMenu + createInputHistory recall and insert mission tags", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    const editor = screen.getByRole("textbox", { name: "Prompt Composer" })
    await user.click(editor)
    await user.keyboard("{ArrowUp}")

    await waitFor(() => {
      const tokens = document.querySelectorAll('[data-slot="token-input-token"]')
      expect(tokens.length).toBeGreaterThanOrEqual(2)
    })

    const removeButtons = document.querySelectorAll(
      '[data-slot="token-input-token-remove"]'
    )
    const initialCount = removeButtons.length
    fireEvent.mouseDown(removeButtons[0])
    fireEvent.click(removeButtons[0])

    await waitFor(() => {
      expect(
        document.querySelectorAll('[data-slot="token-input-token"]').length
      ).toBeLessThan(initialCount)
    })
  })

  test("TriggerMenu opens on / trigger and inserts mission token", async () => {
    render(<Demo agent={agent} />)

    const editor = screen.getByRole("textbox", { name: "Prompt Composer" })
    editor.focus()

    await act(async () => {
      editor.textContent = "/"
      const range = document.createRange()
      range.setStart(editor.firstChild!, 1)
      range.collapse(true)
      const sel = window.getSelection()!
      sel.removeAllRanges()
      sel.addRange(range)
      fireEvent.input(editor, { inputType: "insertText", data: "/" })
    })

    await waitFor(() => {
      expect(screen.getByText("/deploy-turbo", { selector: ".at-menu-item-title" })).toBeTruthy()
    })

    const option = screen
      .getByText("/deploy-turbo", { selector: ".at-menu-item-title" })
      .closest('[data-slot="trigger-menu-item"]')!
    fireEvent.mouseDown(option)
    fireEvent.click(option)

    await waitFor(() => {
      const missionToken = document.querySelector(
        '[data-slot="token-input-token"][data-token-type="mission"]'
      )
      expect(missionToken?.textContent).toContain("/deploy-turbo")
    })
  })

  test("runs real agent.act() race, redacts Deploy API Secret, and supports undoSource('agent') + stageChanges", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    const humanModeOption = screen.getByRole("radio", { name: "Autonomous" })
    await user.click(humanModeOption)
    expect(humanModeOption.getAttribute("aria-checked")).toBe("true")

    const raceResult = await agent.act({
      steps: [
        { ref: "Model Engine", action: "setValue", args: ["Gemini 2.5 Pro"] },
        { ref: "Reasoning Budget", action: "setValue", args: [90] },
        { ref: "Zero-Trust Sandbox", action: "setChecked", args: [true] },
        {
          ref: "Edge Routing Matrix",
          action: "setValue",
          args: [["edge-cache", "gpu-mesh", "zero-trust"]],
        },
        {
          ref: "Deploy API Secret",
          action: "setValue",
          args: ["sk-super-secret-token-777"],
        },
      ],
    })

    expect(raceResult.ok, raceResult.error?.message).toBe(true)
    expect(JSON.stringify(raceResult)).not.toContain(
      "sk-super-secret-token-777"
    )

    const secretSnap = agent
      .snapshot()
      .find((entry) => !entry.offPage && entry.label === "Deploy API Secret")
    expect(secretSnap?.value).toBe("[redacted]")

    const secretInput = screen.getByLabelText<HTMLInputElement>(
      "Deploy API Secret"
    )
    expect(secretInput.value).toBe("sk-super-secret-token-777")

    const switchEl = screen.getByRole("switch", { name: "Zero-Trust Sandbox" })
    expect(switchEl.getAttribute("aria-checked")).toBe("true")

    const gpuCell = screen.getByRole("gridcell", { name: /GPU Mesh/i })
    expect(gpuCell.getAttribute("aria-selected")).toBe("true")

    const undoAgentBtn = screen.getByRole("button", {
      name: /Undo Only Agent Changes/i,
    })
    await user.click(undoAgentBtn)

    await waitFor(() => {
      expect(switchEl.getAttribute("aria-checked")).toBe("false")
      expect(gpuCell.getAttribute("aria-selected")).toBe("false")
    })
    expect(humanModeOption.getAttribute("aria-checked")).toBe("true")

    const stageBtn = screen.getByRole("button", {
      name: /Stage Canary Preview/i,
    })
    await user.click(stageBtn)

    await waitFor(() => {
      expect(switchEl.getAttribute("aria-checked")).toBe("true")
      expect(screen.getByText(/Staged 5 controls via stageChanges/i)).toBeTruthy()
    })

    const revertStagedBtn = screen.getByRole("button", {
      name: /Revert Preview/i,
    })
    await user.click(revertStagedBtn)

    await waitFor(() => {
      expect(screen.queryByText(/Staged 5 controls/i)).toBeNull()
      expect(switchEl.getAttribute("aria-checked")).toBe("false")
    })

    await user.click(stageBtn)
    await waitFor(() => {
      expect(screen.getByText(/Staged 5 controls via stageChanges/i)).toBeTruthy()
      expect(switchEl.getAttribute("aria-checked")).toBe("true")
    })

    await user.click(
      screen.getByRole("button", { name: /Undo Only Agent Changes/i })
    )
    await waitFor(() => {
      expect(screen.queryByText(/Staged \d+ controls/i)).toBeNull()
      expect(switchEl.getAttribute("aria-checked")).toBe("false")
    })
  })

  test("Launch Race button executes live ui-sdk bridge race and renders ActResult JSON", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)

    await user.click(screen.getByRole("button", { name: "Launch Race" }))

    await waitFor(() => {
      const uiLane = document.querySelector('[data-lane="ui-sdk"]')
      expect(uiLane?.getAttribute("data-race-status")).toBe("finished")
      expect(screen.queryByText("Grinding Step 0/12")).toBeNull()
    })

    const jsonPre = document.querySelector(".at-json-pre")
    expect(jsonPre?.textContent).toContain('"ok": true')
    expect(
      screen.getByRole("switch", { name: "Zero-Trust Sandbox" }).getAttribute(
        "aria-checked"
      )
    ).toBe("true")

    const stepBack = screen.getByRole("button", { name: "Step Back" })
    await user.click(stepBack)
    await waitFor(() => {
      const posBadge = screen.getByText(/Pos \d+\/\d+/)
      expect(posBadge.textContent).toMatch(/Pos 4\/5/)
    })
  })

  test("TriggerMenu supports @ controls and # presets and Demo works without external agent prop", async () => {
    render(<Demo />)

    const editor = screen.getByRole("textbox", { name: "Prompt Composer" })
    editor.focus()

    await act(async () => {
      editor.textContent = "@"
      const range = document.createRange()
      range.setStart(editor.firstChild!, 1)
      range.collapse(true)
      const sel = window.getSelection()!
      sel.removeAllRanges()
      sel.addRange(range)
      fireEvent.input(editor, { inputType: "insertText", data: "@" })
    })

    await waitFor(() => {
      expect(
        screen.getByText("@Model Engine", { selector: ".at-menu-item-title" })
      ).toBeTruthy()
    })

    const controlOpt = screen
      .getByText("@Model Engine", { selector: ".at-menu-item-title" })
      .closest('[data-slot="trigger-menu-item"]')!
    fireEvent.mouseDown(controlOpt)
    fireEvent.click(controlOpt)

    await waitFor(() => {
      expect(
        document.querySelector(
          '[data-slot="token-input-token"][data-token-type="control"]'
        )?.textContent
      ).toContain("@Model Engine")
    })
  })

  test("Mission Terminal primitive actions execute directly through agent.act()", async () => {
    render(<Demo agent={agent} />)

    const result = await agent.act({
      steps: [
        {
          ref: "Mission Terminal",
          action: "setValue",
          args: ["/autonomous-burst"],
        },
        { ref: "Mission Terminal", action: "submit" },
      ],
    })

    expect(result.ok, result.error?.message).toBe(true)

    await waitFor(() => {
      const uiLane = document.querySelector('[data-lane="ui-sdk"]')
      expect(uiLane?.getAttribute("data-race-status")).toBe("finished")
      expect(
        screen.getByRole("radio", { name: "Autonomous" }).getAttribute(
          "aria-checked"
        )
      ).toBe("true")
    })
  })
})
