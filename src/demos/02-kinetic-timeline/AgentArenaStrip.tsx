"use client"

import type { AgentComponent, createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { stageChanges } from "@ui-sdk/react/history"
import { useState } from "react"
import { DIRECTOR_STAGED_CLIPS } from "./types"

type StagedHandle = Awaited<ReturnType<typeof stageChanges>>

type AgentRunReport = {
  macro: string
  ok: boolean
  stepCount: number
  latencyMs: number
  source: string
  summary: string
}

type AgentArenaStripProps = {
  agent: ReturnType<typeof createAgent>
  lastSource: string
  canUndo: boolean
  onUndo: () => void
  onStagedChange: (active: boolean) => void
  onMacroComplete: () => void
}

export function AgentArenaStrip({
  agent,
  lastSource,
  canUndo,
  onUndo,
  onStagedChange,
  onMacroComplete,
}: AgentArenaStripProps) {
  const [report, setReport] = useState<AgentRunReport | null>(null)
  const [staged, setStaged] = useState<StagedHandle | null>(null)
  const [showSnapshot, setShowSnapshot] = useState(false)
  const [snapshotData, setSnapshotData] = useState<AgentComponent[]>([])

  const refreshSnapshot = () => {
    setSnapshotData(
      agent
        .snapshot()
        .filter((entry) => !entry.offPage && entry.component !== "more")
    )
  }

  const activeTimelineRef = () =>
    agent
      .snapshot()
      .find(
        (entry) =>
          !entry.offPage &&
          entry.component === "kinetic-timeline" &&
          entry.label === "Kinetic Motion Timeline"
      )?.ref ?? "Kinetic Motion Timeline"

  const runRecutDrop = async () => {
    if (staged) {
      setStaged(null)
      onStagedChange(false)
    }
    const start = performance.now()
    const result = await agent.act({
      steps: [
        {
          ref: "Kinetic Motion Timeline",
          action: "resizeClip",
          args: ["clip-typo-reveal", 0, 40],
        },
        {
          ref: "Kinetic Motion Timeline",
          action: "resizeClip",
          args: ["clip-shader-prism", 60, 110],
        },
        {
          ref: "Kinetic Motion Timeline",
          action: "moveClip",
          args: ["clip-shader-pulse", 20],
        },
        {
          ref: "Kinetic Motion Timeline",
          action: "resizeClip",
          args: ["clip-camera-zoom", 25, 60],
        },
        {
          ref: "Kinetic Motion Timeline",
          action: "resizeClip",
          args: ["clip-bass-drop", 25, 65],
        },
        {
          ref: "Kinetic Motion Timeline",
          action: "setPlayhead",
          args: [35],
        },
      ],
    })
    const latencyMs = Math.max(0.1, performance.now() - start)
    const allApplied =
      result.ok && result.steps.every((step) => step.result !== false)
    setReport({
      macro: "Re-cut Drop Sequence",
      ok: allApplied,
      stepCount: result.steps.length,
      latencyMs,
      source: "agent",
      summary: allApplied
        ? "Resized Typography, Camera & Sub-Bass and re-timed Plasma onto 3.5s drop with zero collisions."
        : (result.error?.message ??
          "One or more timeline steps collided with an existing clip."),
    })
    onMacroComplete()
    refreshSnapshot()
  }

  const runClimaxAlignment = async () => {
    if (staged) {
      setStaged(null)
      onStagedChange(false)
    }
    const start = performance.now()
    const result = await agent.act({
      steps: [
        {
          ref: "Kinetic Motion Timeline",
          action: "resizeClip",
          args: ["clip-typo-manifesto", 55, 105],
        },
        {
          ref: "Kinetic Motion Timeline",
          action: "resizeClip",
          args: ["clip-shader-prism", 60, 110],
        },
        {
          ref: "Kinetic Motion Timeline",
          action: "resizeClip",
          args: ["clip-camera-zoom", 20, 60],
        },
        {
          ref: "Kinetic Motion Timeline",
          action: "resizeClip",
          args: ["clip-camera-tilt", 65, 110],
        },
        {
          ref: "Kinetic Motion Timeline",
          action: "resizeClip",
          args: ["clip-bass-drop", 30, 70],
        },
        {
          ref: "Kinetic Motion Timeline",
          action: "moveClip",
          args: ["clip-bass-roll", 75],
        },
        {
          ref: "Kinetic Motion Timeline",
          action: "setPlayhead",
          args: [75],
        },
      ],
    })
    const latencyMs = Math.max(0.1, performance.now() - start)
    const allApplied =
      result.ok && result.steps.every((step) => step.result !== false)
    setReport({
      macro: "Sync Climax Alignment",
      ok: allApplied,
      stepCount: result.steps.length,
      latencyMs,
      source: "agent",
      summary: allApplied
        ? "Locked Manifesto, Prism Burst, Dutch Tilt & Velocity Roll onto 7.5s climax with zero collisions."
        : (result.error?.message ??
          "One or more timeline steps collided with an existing clip."),
    })
    onMacroComplete()
    refreshSnapshot()
  }

  const runStageDirectorCut = async () => {
    if (staged) return
    const start = performance.now()
    const targetRef = activeTimelineRef()
    const handle = await stageChanges(agent, [
      {
        ref: targetRef,
        key: "clips",
        value: DIRECTOR_STAGED_CLIPS,
      },
      {
        ref: targetRef,
        key: "playhead",
        value: 50,
      },
    ])
    const latencyMs = Math.max(0.1, performance.now() - start)
    setStaged(handle)
    onStagedChange(handle.applied.length > 0)
    setReport({
      macro: "Stage AI Director Cut",
      ok: handle.applied.length > 0,
      stepCount: handle.applied.length,
      latencyMs,
      source: "agent",
      summary:
        handle.applied.length > 0
          ? `Staged ${handle.applied.length} timeline overrides via stageChanges(). Preview live, then Accept or Revert.`
          : "No changes staged.",
    })
    onMacroComplete()
    refreshSnapshot()
  }

  const acceptStagedCut = () => {
    setStaged(null)
    onStagedChange(false)
    setReport((prev) =>
      prev
        ? {
            ...prev,
            summary: "Accepted AI Director Cut onto the live timeline.",
          }
        : prev
    )
    refreshSnapshot()
  }

  const revertStagedCut = async () => {
    if (!staged) return
    const start = performance.now()
    const failed = await staged.revert()
    const latencyMs = Math.max(0.1, performance.now() - start)
    setStaged(null)
    onStagedChange(false)
    setReport({
      macro: "Revert Staged AI Cut",
      ok: failed.length === 0,
      stepCount: 1,
      latencyMs,
      source: "agent",
      summary:
        failed.length === 0
          ? "stageChanges().revert() restored previous clips and playhead cleanly."
          : `Could not revert ${failed.length} change(s).`,
    })
    onMacroComplete()
    refreshSnapshot()
  }

  return (
    <section
      className="kt-director-bar"
      data-agent-hidden=""
      aria-label="Agent Director Bar"
    >
      <div className="kt-director-row">
        <div className="kt-director-group">
          <span className="kt-director-eyebrow">DIRECTOR</span>
          <Button
            className="kt-arena-btn"
            data-primary=""
            onClick={runRecutDrop}
          >
            Agent: Re-cut Drop Sequence
          </Button>
          <Button className="kt-arena-btn" onClick={runClimaxAlignment}>
            Agent: Sync Climax Alignment
          </Button>
          <Button
            className="kt-arena-btn"
            data-accent="staged"
            disabled={staged !== null}
            focusableWhenDisabled
            onClick={runStageDirectorCut}
          >
            Agent: Preview Director Cut (stageChanges)
          </Button>
          {staged ? (
            <div className="kt-staged-pill">
              <Button
                className="kt-arena-btn"
                data-accent="accept"
                onClick={acceptStagedCut}
              >
                Accept AI Cut
              </Button>
              <Button
                className="kt-arena-btn"
                data-accent="revert"
                onClick={revertStagedCut}
              >
                Revert Staged Cut
              </Button>
            </div>
          ) : (
            <Button
              className="kt-arena-btn"
              data-subtle=""
              disabled={!canUndo}
              onClick={onUndo}
            >
              Undo Last Cut
            </Button>
          )}
        </div>

        <div className="kt-director-meta">
          <span className="kt-metric-pill" data-source={lastSource}>
            details.source: {lastSource}
          </span>
          <span className="kt-metric-pill">
            {report
              ? `${report.stepCount} steps · ${report.latencyMs.toFixed(1)} ms`
              : "1 call · < 2 ms"}
          </span>
          <Button
            className="kt-arena-btn"
            data-subtle=""
            onClick={() => {
              const next = !showSnapshot
              setShowSnapshot(next)
              if (next) refreshSnapshot()
            }}
          >
            {showSnapshot ? "Hide Snapshot" : "Inspect agent.snapshot()"}
          </Button>
        </div>
      </div>

      {report && (
        <div className="kt-arena-status" data-ok={report.ok ? "true" : "false"}>
          <strong>{report.macro}</strong>
          <span>{report.summary}</span>
        </div>
      )}

      {showSnapshot && (
        <div className="kt-snapshot-drawer">
          <div className="kt-snapshot-bar">
            <span>
              Live agent.snapshot() ({snapshotData.length} controls) · ui-sdk{" "}
              &lt; 2 ms vs Vision ~41,000 ms
            </span>
            <Button className="kt-arena-mini-btn" onClick={refreshSnapshot}>
              Refresh
            </Button>
          </div>
          <pre className="kt-snapshot-pre">
            {JSON.stringify(snapshotData, null, 2)}
          </pre>
        </div>
      )}
    </section>
  )
}
