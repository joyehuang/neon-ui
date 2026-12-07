import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { checkDirection, checkServer, mount } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { afterEach, describe, expect, test, vi } from "vitest"
import { airdropIsland } from "./airdrop-island"
import { Demo, meta } from "./index"

let approveConfirm = false
const sharedAgent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const PRIMITIVE_MARKUP = `
  <root aria-label="AirDrop Dynamic Island">
    <stage>
      <dropzone>
        <island>AirDrop Pill</island>
      </dropzone>
      <tray aria-label="AirDrop File Cards">
        <card value="design-tokens">design-tokens.fig</card>
        <card value="prod-trace">prod-trace.json</card>
        <card value="hero-mesh">hero-mesh.glb</card>
      </tray>
      <ghost></ghost>
    </stage>
  </root>
`

function mockStageAndDropzone(container: HTMLElement) {
  const stage = container.querySelector('[data-slot="airdrop-island-stage"]')!
  const dropzone = container.querySelector(
    '[data-slot="airdrop-island-dropzone"]'
  )!
  vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 1000, 640)
  )
  vi.spyOn(dropzone, "getBoundingClientRect").mockReturnValue(
    new DOMRect(300, 50, 400, 200)
  )
  return { stage, dropzone }
}

function dispatchPointer(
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

describe("meta contract", () => {
  test("exports required Effect I03 metadata", () => {
    expect(meta.id).toBe("25-di-airdrop")
    expect(meta.number).toBe("I03")
    expect(meta.title).toBe("Dynamic Island · AirDrop Beam")
    expect(meta.inspiredBy).toBe("Apple AirDrop · NameDrop Proximity")
    expect(meta.uiSdkBehaviors.length).toBeGreaterThan(0)
    expect(meta.agentHighlight.length).toBeGreaterThan(0)
  })
})

describe("airdropIsland primitive", () => {
  test("renders on the server and mirrors roving focus in RTL", async () => {
    checkServer(airdropIsland, {}, PRIMITIVE_MARKUP)
    await checkDirection(airdropIsland, {}, PRIMITIVE_MARKUP)
  })

  test("roving focus moves across file cards and ArrowUp beams a file", async () => {
    const view = mount(
      airdropIsland,
      { defaultPhase: "idle", transferDurationMs: 200 },
      PRIMITIVE_MARKUP
    )
    try {
      const cards = Array.from(
        view.root.querySelectorAll('[data-slot="airdrop-island-card"]')
      ) as HTMLElement[]
      expect(cards).toHaveLength(3)
      expect(cards[0].getAttribute("tabindex")).toBe("0")
      expect(cards[1].getAttribute("tabindex")).toBe("-1")

      cards[0].focus()
      await view.keys("ArrowRight")
      expect(document.activeElement).toBe(cards[1])
      expect(cards[1].getAttribute("tabindex")).toBe("0")

      await view.keys("End")
      expect(document.activeElement).toBe(cards[2])

      await view.keys("Home")
      expect(document.activeElement).toBe(cards[0])

      await view.keys("ArrowUp")
      expect(view.state.phase).toBe("sending")
      expect(view.state.activeFileId).toBe("design-tokens")
      expect(view.changes.at(-1)).toMatchObject({
        key: "phase",
        reason: "card-press",
        source: "keyboard",
      })

      await vi.waitFor(() => {
        expect(view.state.phase).toBe("verified")
      })
      expect(view.state.progress).toBe(100)
      expect(view.state.completedIds).toContain("design-tokens")
    } finally {
      view.unmount()
    }
  })

  test("supports onPhaseChange cancel(), unknown file error, and clean stopDemo timer teardown", () => {
    vi.useFakeTimers()
    let blockIncoming = true
    const view = mount(
      airdropIsland,
      {
        defaultPhase: "idle",
        transferDurationMs: 400,
        onPhaseChange: (next, details) => {
          if (next === "incoming" && blockIncoming) {
            details.cancel()
          }
        },
      },
      PRIMITIVE_MARKUP
    )
    try {
      expect(view.api.receiveIncoming()).toBe(false)
      expect(view.state.phase).toBe("idle")

      blockIncoming = false
      expect(view.api.receiveIncoming()).toBe(true)
      expect(view.state.phase).toBe("incoming")

      expect(() => view.api.sendFile("nonexistent.bin")).toThrow(/Unknown file/)

      expect(view.api.playDemo()).toBe(true)
      expect(view.state.demoRunning).toBe(true)
      expect(view.state.phase).toBe("pinging")

      expect(view.api.stopDemo()).toBe(true)
      expect(view.state.demoRunning).toBe(false)
      expect(view.state.phase).toBe("idle")

      const changesAfterStop = view.changes.length
      vi.advanceTimersByTime(10000)
      expect(view.state.phase).toBe("idle")
      expect(view.state.demoRunning).toBe(false)
      expect(view.state.transferCount).toBe(0)
      expect(view.changes.length).toBe(changesAfterStop)
    } finally {
      view.unmount()
    }
  })
})

describe("25-di-airdrop Demo", () => {
  test("renders Dynamic Island, radar field, 3 developer file cards, and primary controls", () => {
    const { container } = render(<Demo agent={sharedAgent} />)

    expect(
      screen.getByRole("region", { name: "AirDrop Dynamic Island" })
    ).toBeTruthy()
    expect(screen.getByRole("button", { name: "▶ Play Demo" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Incoming AirDrop" })).toBeTruthy()
    expect(screen.getByText("design-tokens.fig")).toBeTruthy()
    expect(screen.getByText("14.2 MB")).toBeTruthy()
    expect(screen.getByText("prod-trace.json")).toBeTruthy()
    expect(screen.getByText("4.8 MB")).toBeTruthy()
    expect(screen.getByText("hero-mesh.glb")).toBeTruthy()
    expect(screen.getByText("28.4 MB")).toBeTruthy()
    expect(
      container.querySelectorAll('[data-slot="airdrop-island-card"]')
    ).toHaveLength(3)
  })

  test("real pointer drag of a file card upward into the island drop halo triggers 0%→100% beam and Received ✓", () => {
    vi.useFakeTimers()
    const { container } = render(<Demo agent={sharedAgent} />)
    mockStageAndDropzone(container)

    const root = container.querySelector('[data-slot="airdrop-island"]')!
    const island = container.querySelector(
      '[data-slot="airdrop-island-island"]'
    ) as HTMLElement
    const ghost = container.querySelector(
      '[data-slot="airdrop-island-ghost"]'
    ) as HTMLElement
    const heroCard = container.querySelector(
      '[data-slot="airdrop-island-card"][data-file-id="hero-mesh"]'
    )!

    dispatchPointer(heroCard, "pointerdown", 720, 520, 7)
    dispatchPointer(heroCard, "pointermove", 620, 390, 7)

    expect(root.hasAttribute("data-dragging")).toBe(true)
    expect(heroCard.hasAttribute("data-dragging")).toBe(true)
    expect(ghost.hasAttribute("data-active")).toBe(true)
    expect(ghost.style.getPropertyValue("--ghost-x")).toBe("620.0px")
    expect(ghost.style.getPropertyValue("--ghost-y")).toBe("390.0px")
    expect(island.hasAttribute("data-drop-hot")).toBe(false)

    dispatchPointer(heroCard, "pointermove", 500, 140, 7)

    expect(island.hasAttribute("data-drop-hot")).toBe(true)
    expect(ghost.hasAttribute("data-drop-hot")).toBe(true)
    expect(screen.getByText("Release to Beam")).toBeTruthy()

    dispatchPointer(heroCard, "pointerup", 500, 140, 7)

    expect(root.getAttribute("data-phase")).toBe("sending")
    expect(island.hasAttribute("data-drop-hot")).toBe(false)
    expect(ghost.hasAttribute("data-active")).toBe(false)
    expect(screen.getByRole("progressbar", { name: "Transfer Progress" })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(520)
    })
    const midProgress = Number(island.style.getPropertyValue("--beam-progress"))
    expect(midProgress).toBeGreaterThan(0)
    expect(midProgress).toBeLessThan(100)

    act(() => {
      vi.advanceTimersByTime(800)
    })
    expect(root.getAttribute("data-phase")).toBe("verified")
    expect(island.style.getPropertyValue("--beam-progress")).toBe("100")
    expect(screen.getByText("Received ✓")).toBeTruthy()
    expect(heroCard.hasAttribute("data-sent")).toBe(true)
  })

  test("dragging a card outside the drop halo or pressing Escape cancels cleanly without transferring", () => {
    const { container } = render(<Demo agent={sharedAgent} />)
    mockStageAndDropzone(container)

    const root = container.querySelector('[data-slot="airdrop-island"]')!
    const traceCard = container.querySelector(
      '[data-slot="airdrop-island-card"][data-file-id="prod-trace"]'
    )!

    dispatchPointer(traceCard, "pointerdown", 500, 520, 3)
    dispatchPointer(traceCard, "pointermove", 500, 440, 3)
    expect(root.hasAttribute("data-dragging")).toBe(true)
    dispatchPointer(traceCard, "pointerup", 500, 440, 3)

    expect(root.hasAttribute("data-dragging")).toBe(false)
    expect(root.getAttribute("data-phase")).toBe("idle")

    dispatchPointer(traceCard, "pointerdown", 500, 520, 4)
    dispatchPointer(traceCard, "pointermove", 500, 140, 4)
    expect(root.hasAttribute("data-drop-hot")).toBe(true)
    fireEvent.keyDown(document, { key: "Escape" })

    expect(root.hasAttribute("data-dragging")).toBe(false)
    expect(root.hasAttribute("data-drop-hot")).toBe(false)
    expect(root.getAttribute("data-phase")).toBe("idle")
  })

  test("incoming AirDrop flow supports Decline and Accept → 0%→100% → Received ✓", async () => {
    vi.useFakeTimers()
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="airdrop-island"]')!

    fireEvent.click(screen.getByRole("button", { name: "Incoming AirDrop" }))
    expect(root.getAttribute("data-phase")).toBe("incoming")
    expect(screen.getByText("Maya's MacBook Pro")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Decline" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Accept" })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Decline" }))
    expect(root.getAttribute("data-phase")).toBe("declined")
    expect(screen.getByText("Transfer Declined")).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1300)
    })
    expect(root.getAttribute("data-phase")).toBe("idle")

    fireEvent.click(screen.getByRole("button", { name: "Incoming AirDrop" }))
    expect(root.getAttribute("data-phase")).toBe("incoming")

    fireEvent.click(screen.getByRole("button", { name: "Accept" }))
    expect(root.getAttribute("data-phase")).toBe("receiving")

    act(() => {
      vi.advanceTimersByTime(1400)
    })
    expect(root.getAttribute("data-phase")).toBe("verified")
    expect(screen.getByText("Received ✓")).toBeTruthy()
  })

  test("Play Demo choreographs all 5 stages and Stop cancels cleanly with zero timer leaks", () => {
    vi.useFakeTimers()
    const { container, unmount } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="airdrop-island"]')!

    fireEvent.click(screen.getByRole("button", { name: "▶ Play Demo" }))
    expect(root.getAttribute("data-phase")).toBe("pinging")
    expect(root.hasAttribute("data-demo-running")).toBe(true)
    expect(screen.getByRole("button", { name: "■ Stop" })).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(900)
    })
    expect(root.getAttribute("data-phase")).toBe("incoming")
    expect(screen.getByText("Maya's MacBook Pro")).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1200)
    })
    expect(root.getAttribute("data-phase")).toBe("receiving")

    act(() => {
      vi.advanceTimersByTime(1250)
    })
    expect(root.getAttribute("data-phase")).toBe("verified")
    expect(screen.getByText("Received ✓")).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1700)
    })
    expect(root.getAttribute("data-phase")).toBe("idle")
    expect(root.hasAttribute("data-demo-running")).toBe(false)
    expect(screen.getByRole("button", { name: "▶ Play Demo" })).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "▶ Play Demo" }))
    expect(root.hasAttribute("data-demo-running")).toBe(true)

    act(() => {
      vi.advanceTimersByTime(600)
    })
    fireEvent.click(screen.getByRole("button", { name: "■ Stop" }))
    expect(root.getAttribute("data-phase")).toBe("idle")
    expect(root.hasAttribute("data-demo-running")).toBe(false)

    fireEvent.click(screen.getByRole("button", { name: "▶ Play Demo" }))
    act(() => {
      vi.advanceTimersByTime(450)
    })
    expect(root.getAttribute("data-phase")).toBe("pinging")

    fireEvent.click(screen.getByRole("button", { name: "■ Stop" }))
    expect(root.getAttribute("data-phase")).toBe("idle")
    expect(root.hasAttribute("data-demo-running")).toBe(false)

    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(root.getAttribute("data-phase")).toBe("idle")
    expect(root.hasAttribute("data-demo-running")).toBe(false)

    unmount()
  })

  test("agent.snapshot() names every control, agent.act() drives primitive actions, and data-agent-confirm gates Accept", async () => {
    approveConfirm = false
    const { container } = render(<Demo agent={sharedAgent} />)
    const root = container.querySelector('[data-slot="airdrop-island"]')!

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
    expect(labels).toContain("AirDrop Dynamic Island")
    expect(labels).toContain("▶ Play Demo")
    expect(labels).toContain("Incoming AirDrop")

    const islandEntry = components.find(
      (entry) => entry.label === "AirDrop Dynamic Island"
    )
    expect(islandEntry?.actions).toEqual(
      expect.arrayContaining([
        "sendFile",
        "receiveIncoming",
        "acceptTransfer",
        "declineTransfer",
        "playDemo",
        "stopDemo",
      ])
    )
    expect(islandEntry?.items?.length).toBe(3)

    const chosenFile = islandEntry!.items![1].value
    const sendResult = await sharedAgent.act({
      steps: [
        {
          ref: "AirDrop Dynamic Island",
          action: "sendFile",
          args: [chosenFile],
        },
      ],
    })
    expect(sendResult.ok, sendResult.error?.message).toBe(true)
    expect(root.getAttribute("data-phase")).toBe("sending")

    const incomingResult = await sharedAgent.act({
      steps: [
        {
          ref: "AirDrop Dynamic Island",
          action: "receiveIncoming",
        },
      ],
    })
    expect(incomingResult.ok, incomingResult.error?.message).toBe(true)
    expect(root.getAttribute("data-phase")).toBe("incoming")

    const refusedAccept = await sharedAgent.act({
      steps: [{ ref: "Accept", action: "press" }],
    })
    expect(refusedAccept.ok).toBe(false)
    expect(refusedAccept.error?.message).toMatch(/said no|Needs a person/i)
    expect(root.getAttribute("data-phase")).toBe("incoming")

    approveConfirm = true
    const approvedAccept = await sharedAgent.act({
      steps: [{ ref: "Accept", action: "press" }],
    })
    expect(approvedAccept.ok, approvedAccept.error?.message).toBe(true)
    expect(root.getAttribute("data-phase")).toBe("receiving")

    const declineFlow = await sharedAgent.act({
      steps: [
        { ref: "AirDrop Dynamic Island", action: "receiveIncoming" },
        { ref: "AirDrop Dynamic Island", action: "declineTransfer" },
      ],
    })
    expect(declineFlow.ok, declineFlow.error?.message).toBe(true)
    expect(root.getAttribute("data-phase")).toBe("declined")

    const directAcceptFlow = await sharedAgent.act({
      steps: [
        { ref: "AirDrop Dynamic Island", action: "receiveIncoming" },
        { ref: "AirDrop Dynamic Island", action: "acceptTransfer" },
      ],
    })
    expect(directAcceptFlow.ok, directAcceptFlow.error?.message).toBe(true)
    expect(root.getAttribute("data-phase")).toBe("receiving")

    const playStop = await sharedAgent.act({
      steps: [
        { ref: "AirDrop Dynamic Island", action: "playDemo" },
        { ref: "AirDrop Dynamic Island", action: "stopDemo" },
      ],
    })
    expect(playStop.ok, playStop.error?.message).toBe(true)
    expect(root.getAttribute("data-phase")).toBe("idle")
  })

  test("renders standalone without external agent and supports click-to-beam on a file card", async () => {
    const user = userEvent.setup()
    const { container } = render(<Demo />)
    const root = container.querySelector('[data-slot="airdrop-island"]')!

    const figCard = container.querySelector(
      '[data-slot="airdrop-island-card"][data-file-id="design-tokens"]'
    )!
    await user.click(figCard)
    expect(root.getAttribute("data-phase")).toBe("sending")
  })
})
