import { checkDirection, checkServer, mount, settle } from "@ui-sdk/core/testing"
import { createAgent } from "@ui-sdk/react/agent"
import { stageChanges } from "@ui-sdk/react/history"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, test } from "vitest"
import { Demo, meta } from "./index"
import { kineticTimeline } from "./kinetic-timeline-primitive"
import { DEFAULT_TRACKS, DIRECTOR_STAGED_CLIPS, type TimelineClip } from "./types"

const agent = createAgent()

const FIXTURE_CLIPS: TimelineClip[] = [
  {
    id: "c-typo-1",
    track: "typography",
    start: 10,
    end: 30,
    title: "Intro Title",
    effect: "kinetic-reveal",
    intensity: 0.9,
    headline: "INTRO",
  },
  {
    id: "c-typo-2",
    track: "typography",
    start: 40,
    end: 65,
    title: "Finale Title",
    effect: "strobe-manifesto",
    intensity: 1,
    headline: "FINALE",
  },
  {
    id: "c-shader-1",
    track: "shader",
    start: 15,
    end: 45,
    title: "Plasma Wave",
    effect: "plasma-pulse",
    intensity: 0.8,
  },
]

const TIMELINE_MARKUP = `
  <root aria-label="Kinetic Motion Timeline">
    <ruler>
      <playhead aria-label="Timeline Playhead"></playhead>
    </ruler>
    <tracks>
      <track value="typography">
        <clip value="c-typo-1">
          <handle clip="c-typo-1" edge="start"></handle>
          Intro Title
          <handle clip="c-typo-1" edge="end"></handle>
        </clip>
        <clip value="c-typo-2">
          <handle clip="c-typo-2" edge="start"></handle>
          Finale Title
          <handle clip="c-typo-2" edge="end"></handle>
        </clip>
      </track>
      <track value="shader">
        <clip value="c-shader-1">
          <handle clip="c-shader-1" edge="start"></handle>
          Plasma Wave
          <handle clip="c-shader-1" edge="end"></handle>
        </clip>
      </track>
    </tracks>
  </root>
`

describe("kineticTimeline primitive", () => {
  test("checkServer and checkDirection pass cleanly", async () => {
    const html = checkServer(
      kineticTimeline,
      {
        defaultClips: FIXTURE_CLIPS,
        defaultPlayhead: 30,
        tracks: DEFAULT_TRACKS.slice(0, 2),
      },
      TIMELINE_MARKUP
    )
    expect(html).toContain('role="region"')
    expect(html).toContain('role="slider"')
    expect(html).toContain('role="gridcell"')
    expect(html).toContain("--clip-start")
    expect(html).toContain("--clip-width")

    await checkDirection(
      kineticTimeline,
      {
        defaultClips: FIXTURE_CLIPS,
        defaultPlayhead: 30,
        tracks: DEFAULT_TRACKS.slice(0, 2),
      },
      TIMELINE_MARKUP
    )
  })

  test("keyboard arrow move, bi-directional shift resize, collision avoidance, and undo/redo", async () => {
    const view = mount(
      kineticTimeline,
      {
        defaultClips: FIXTURE_CLIPS,
        defaultPlayhead: 20,
        tracks: DEFAULT_TRACKS.slice(0, 2),
        overlap: false,
      },
      TIMELINE_MARKUP
    )

    try {
      const firstClip = view.part("clip", "c-typo-1")!
      const secondClip = view.part("clip", "c-typo-2")!
      expect(firstClip.getAttribute("tabindex")).toBe("0")
      expect(secondClip.getAttribute("tabindex")).toBe("-1")

      firstClip.focus()

      await view.keys("ArrowRight")
      expect(view.state.clips.find((c) => c.id === "c-typo-1")).toMatchObject({
        start: 15,
        end: 35,
      })
      expect(view.state.canUndo).toBe(true)

      await view.keys("Shift+ArrowRight")
      expect(view.state.clips.find((c) => c.id === "c-typo-1")).toMatchObject({
        start: 15,
        end: 40,
      })

      await view.keys("Shift+ArrowRight")
      expect(view.state.clips.find((c) => c.id === "c-typo-1")).toMatchObject({
        start: 15,
        end: 40,
      })
      expect(view.state.collisionMessage).toBeTruthy()

      await view.keys("Alt+Shift+ArrowLeft")
      expect(view.state.clips.find((c) => c.id === "c-typo-1")).toMatchObject({
        start: 10,
        end: 40,
      })

      await view.keys("]")
      expect(document.activeElement).toBe(secondClip)
      expect(secondClip.getAttribute("tabindex")).toBe("0")
      expect(firstClip.getAttribute("tabindex")).toBe("-1")

      await view.keys("Enter")
      expect(view.state.playhead).toBe(40)

      await view.keys(" ")
      expect(view.state.playing).toBe(true)
      await view.keys(" ")
      expect(view.state.playing).toBe(false)

      expect(view.api.undo()).toBe(true)
      expect(view.state.clips.find((c) => c.id === "c-typo-1")).toMatchObject({
        start: 15,
        end: 40,
      })
      expect(view.state.canRedo).toBe(true)

      expect(view.api.redo()).toBe(true)
      expect(view.state.clips.find((c) => c.id === "c-typo-1")).toMatchObject({
        start: 10,
        end: 40,
      })

      secondClip.focus()
      await view.keys("Delete")
      expect(view.state.clips.find((c) => c.id === "c-typo-2")).toBeUndefined()
      expect(view.state.selectedClip).toBeTruthy()
      await view.settle()
      const survivor = view.part("clip", view.state.selectedClip!)!
      expect(survivor.getAttribute("tabindex")).toBe("0")
      expect(document.activeElement).toBe(survivor)
      await view.keys("Control+z")
      expect(view.state.clips.find((c) => c.id === "c-typo-2")).toBeDefined()
    } finally {
      view.unmount()
    }
  })

  test("moveClip and resizeClip reject overlaps when collision avoidance is active and stackSpans lanes when overlap is allowed", () => {
    const guarded = mount(
      kineticTimeline,
      {
        defaultClips: FIXTURE_CLIPS,
        tracks: DEFAULT_TRACKS.slice(0, 2),
        overlap: false,
      },
      TIMELINE_MARKUP
    )
    try {
      expect(guarded.api.moveClip("c-typo-1", 45)).toBe(false)
      expect(guarded.state.collisionMessage).toMatch(/collision/i)
      expect(guarded.state.clips.find((c) => c.id === "c-typo-1")?.start).toBe(
        10
      )

      expect(guarded.api.resizeClip("c-typo-1", 10, 50)).toBe(false)
      expect(guarded.state.clips.find((c) => c.id === "c-typo-1")?.end).toBe(30)

      expect(guarded.api.moveClip("c-typo-1", 70)).toBe(true)
      expect(guarded.state.clips.find((c) => c.id === "c-typo-1")).toMatchObject(
        { start: 70, end: 90 }
      )
    } finally {
      guarded.unmount()
    }

    const overlappingClips: TimelineClip[] = [
      { ...FIXTURE_CLIPS[0]!, start: 10, end: 50 },
      { ...FIXTURE_CLIPS[1]!, start: 25, end: 65 },
    ]
    const stacked = mount(
      kineticTimeline,
      {
        defaultClips: overlappingClips,
        tracks: DEFAULT_TRACKS.slice(0, 2),
        overlap: true,
      },
      TIMELINE_MARKUP
    )
    try {
      const styleA = stacked.part("clip", "c-typo-1")!.getAttribute("style")
      const styleB = stacked.part("clip", "c-typo-2")!.getAttribute("style")
      expect(styleA).toContain("--clip-lanes: 2")
      expect(styleB).toContain("--clip-lanes: 2")
      expect(styleA).toContain("--clip-lane: 0")
      expect(styleB).toContain("--clip-lane: 1")
    } finally {
      stacked.unmount()
    }
  })

  test("playhead slider responds to keyboard stepping and bounds", async () => {
    const view = mount(
      kineticTimeline,
      {
        defaultClips: FIXTURE_CLIPS,
        defaultPlayhead: 20,
        tracks: DEFAULT_TRACKS.slice(0, 2),
      },
      TIMELINE_MARKUP
    )
    try {
      const playhead = view.part("playhead")!
      playhead.focus()
      await view.keys("ArrowRight", "PageUp")
      expect(view.state.playhead).toBe(40)
      await view.keys("Home")
      expect(view.state.playhead).toBe(0)
      await view.keys("End")
      expect(view.state.playhead).toBe(120)
    } finally {
      view.unmount()
    }
  })
})

describe("Demo 02 Kinetic Motion Timeline Studio", () => {
  test("exports required metadata and passes agent.snapshot(), agent.act(), and stageChanges()", async () => {
    expect(meta.id).toBe("02-kinetic-timeline")
    expect(meta.number).toBe("02")
    expect(meta.uiSdkBehaviors).toEqual(
      expect.arrayContaining([
        "createSpans",
        "stackSpans",
        "isSpanFree",
        "createUndoStack",
      ])
    )

    render(<Demo agent={agent} />)
    await act(settle)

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
      "Kinetic Motion Timeline",
      "Playback Transport",
      "Jump Start",
      "Undo Cut",
      "Redo Cut",
      "Reset Studio",
      "Collision Guard",
    ]) {
      expect(labels, `${expectedLabel} is missing from snapshot`).toContain(
        expectedLabel
      )
    }

    expect(labels).not.toContain("Agent: Re-cut Drop Sequence")

    const timelineEntry = components.find(
      (entry) => entry.label === "Kinetic Motion Timeline"
    )
    expect(timelineEntry?.actions).toEqual(
      expect.arrayContaining([
        "moveClip",
        "resizeClip",
        "setClips",
        "setPlayhead",
        "togglePlay",
        "undo",
      ])
    )

    const queryResult = await agent.query({ within: "Kinetic Motion Timeline" })
    expect("error" in queryResult).toBe(false)
    if (!("error" in queryResult)) {
      expect(queryResult[0]?.items?.map((item) => item.value)).toContain(
        "clip-typo-reveal"
      )
    }

    const actResult = await agent.act({
      steps: [
        {
          ref: "Kinetic Motion Timeline",
          action: "resizeClip",
          args: ["clip-typo-reveal", 0, 35],
        },
        {
          ref: "Kinetic Motion Timeline",
          action: "moveClip",
          args: ["clip-shader-pulse", 20],
        },
        {
          ref: "Kinetic Motion Timeline",
          action: "setPlayhead",
          args: [70],
        },
      ],
    })
    expect(actResult.ok, actResult.error?.message).toBe(true)
    await act(settle)

    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "ZERO LATENCY CUT"
    )
    expect(screen.getByText("source: agent")).toBeTruthy()

    const undoResult = await agent.act({
      steps: [{ ref: "Kinetic Motion Timeline", action: "undo" }],
    })
    expect(undoResult.ok, undoResult.error?.message).toBe(true)

    const staged = await stageChanges(agent, [
      {
        ref: "Kinetic Motion Timeline",
        key: "clips",
        value: DIRECTOR_STAGED_CLIPS,
      },
      {
        ref: "Kinetic Motion Timeline",
        key: "playhead",
        value: 50,
      },
    ])
    expect(staged.applied.length).toBe(2)
    await act(settle)
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "HYPERDROP SYNC"
    )

    const unrevertable = await staged.revert()
    expect(unrevertable).toEqual([])
    await act(settle)
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "ZERO LATENCY CUT"
    )
  })

  test("Agent Arena Strip macros, stageChanges revert, sequential Recut->Climax, Collision Guard toggle, and clip deletion recovery work end to end", async () => {
    const user = userEvent.setup()
    render(<Demo agent={agent} />)
    await act(settle)

    await user.click(
      screen.getByRole("button", { name: "Agent: Re-cut Drop Sequence" })
    )
    await waitFor(() => {
      expect(screen.getByText("Re-cut Drop Sequence")).toBeTruthy()
      expect(screen.getByText(/3\.5s drop with zero collisions/i)).toBeTruthy()
      expect(screen.getByText("details.source: agent")).toBeTruthy()
    })
    expect(
      screen.queryByRole("status", { name: "Timeline Collision Alert" })
    ).toBeNull()

    await user.click(
      screen.getByRole("button", { name: "Agent: Sync Climax Alignment" })
    )
    await waitFor(() => {
      expect(screen.getByText("Sync Climax Alignment")).toBeTruthy()
      expect(screen.getByText(/7\.5s climax with zero collisions/i)).toBeTruthy()
    })
    expect(
      screen.queryByRole("status", { name: "Timeline Collision Alert" })
    ).toBeNull()

    const previewBtn = screen.getByRole("button", {
      name: "Agent: Preview Director Cut (stageChanges)",
    })
    await user.click(previewBtn)
    await waitFor(() => {
      expect(screen.getByText(/Stage AI Director Cut/)).toBeTruthy()
      expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
        "HYPERDROP SYNC"
      )
      expect(previewBtn.getAttribute("aria-disabled")).toBe("true")
    })

    await user.click(previewBtn)
    await act(settle)

    await user.click(
      screen.getByRole("button", { name: "Revert Staged Cut" })
    )
    await waitFor(() => {
      expect(screen.getByText(/Revert Staged AI Cut/)).toBeTruthy()
      expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
        "ZERO LATENCY CUT"
      )
      expect(previewBtn.getAttribute("aria-disabled")).toBeNull()
    })

    await user.click(screen.getByRole("button", { name: "Jump Start" }))
    await act(settle)
    expect(
      screen.getByRole("slider", { name: "Timeline Playhead" }).getAttribute(
        "aria-valuenow"
      )
    ).toBe("0")

    const guardSwitch = screen.getByRole("switch", { name: "Collision Guard" })
    expect(guardSwitch.getAttribute("aria-checked")).toBe("true")
    guardSwitch.focus()
    await user.keyboard(" ")
    await act(settle)
    expect(guardSwitch.getAttribute("aria-checked")).toBe("false")

    const revealClip = screen.getByRole("gridcell", {
      name: /Typography Kinetic Reveal/,
    })
    revealClip.focus()
    await user.keyboard("{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}")
    await act(settle)
    expect(
      screen.queryByRole("status", { name: "Timeline Collision Alert" })
    ).toBeNull()
    expect(revealClip.getAttribute("style")).toContain("--clip-lanes: 2")

    await user.keyboard("{Delete}")
    await act(settle)
    expect(
      screen.queryByRole("gridcell", { name: /Typography Kinetic Reveal/ })
    ).toBeNull()
    const remainingCells = screen.getAllByRole("gridcell")
    const tabbableCells = remainingCells.filter(
      (cell) => cell.getAttribute("tabindex") === "0"
    )
    expect(tabbableCells).toHaveLength(1)
    expect(document.activeElement).toBe(tabbableCells[0])
  })
})
