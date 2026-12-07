"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  createListboxController,
  Listbox,
  ListboxItem,
  ListboxItemIndicator,
} from "@ui-sdk/react/listbox"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { ariaKeyshortcuts } from "@ui-sdk/react/shortcuts"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  CHORD_SPECS,
  cloneInitialIssues,
  DEMO_DURATION_MS,
  DEMO_STEPS,
  formatPriorityLabel,
  formatSourceLabel,
  getIssuesForView,
  KEYCAP_SPECS,
  PREFIX_SPECS,
  VIEW_SPECS,
  type ActivityEntry,
  type ChordId,
  type CommandSource,
  type IssueItem,
  type IssuePriority,
  type IssueView,
  type KeyId,
} from "./data"
import "./styles.css"
import { useChordEngine, type ChordOutcome } from "./use-chord-engine"

export const meta: GalleryDemoMeta = {
  id: "56-agent-chord-hud",
  number: "A09",
  title: "Chord Studio · Mechanical Key HUD",
  subtitle:
    "Linear-grade issue triage driven by real multi-key keyboard chords, a sculpted warm-stone mechanical keycap deck, and live agent.act() command convergence.",
  inspiredBy: "Linear Shortcuts · Vim Chords · Braun Keycaps",
  uiSdkBehaviors: [
    "Shortcuts (chords)",
    "Listbox",
    "SegmentedControl",
    "Button",
    "createAgent",
  ],
  agentHighlight:
    "Keyboard chords, clickable sculpted keycaps, and agent.act() converge on the exact same named SegmentedControl, Listbox, and Button commands.",
}

function PriorityGlyph({ priority }: { priority: IssuePriority }) {
  if (priority === "urgent") {
    return (
      <svg
        className="ch-prio-icon"
        viewBox="0 0 14 14"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="1.25"
          y="1.25"
          width="11.5"
          height="11.5"
          rx="2.5"
          fill="currentColor"
        />
        <path
          d="M7 3.7v4.1M7 10.1v.3"
          stroke="#ffffff"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  const bars = priority === "high" ? 3 : priority === "medium" ? 2 : 1
  return (
    <svg
      className="ch-prio-icon"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="1.5"
        y="8.5"
        width="2.4"
        height="4"
        rx="0.7"
        fill="currentColor"
      />
      <rect
        x="5.8"
        y="5.5"
        width="2.4"
        height="7"
        rx="0.7"
        fill="currentColor"
        opacity={bars >= 2 ? 1 : 0.24}
      />
      <rect
        x="10.1"
        y="2.5"
        width="2.4"
        height="10"
        rx="0.7"
        fill="currentColor"
        opacity={bars >= 3 ? 1 : 0.24}
      />
    </svg>
  )
}

function CheckGlyph() {
  return (
    <svg
      className="ch-check-icon"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.8 7.3 5.7 10.2 11.4 3.8" />
    </svg>
  )
}

function commitWithSync<T>(
  sync: boolean,
  setter: (next: T | ((prev: T) => T)) => void,
  next: T | ((prev: T) => T)
) {
  if (sync) {
    try {
      flushSync(() => setter(next))
      return
    } catch {
      // Fallback when already inside a React commit.
    }
  }
  setter(next)
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const effectiveAgent = externalAgent ?? localAgent

  const [listboxController] = useState(() =>
    createListboxController<string, false>()
  )

  const [issues, setIssues] = useState<IssueItem[]>(() => cloneInitialIssues())
  const [view, setView] = useState<IssueView>("inbox")
  const [selectedId, setSelectedId] = useState<string | null>("ENG-412")
  const [recentIssueId, setRecentIssueId] = useState<string | null>(null)
  const [agentBusy, setAgentBusy] = useState(false)
  const [playingDemo, setPlayingDemo] = useState(false)
  const [demoCaption, setDemoCaption] = useState<string | null>(null)
  const [activity, setActivity] = useState<ActivityEntry[]>([
    {
      id: 1,
      chord: "READY",
      summary: "6 issues loaded across Inbox, Priority, and Done",
      source: "keyboard",
    },
  ])

  const issuesRef = useRef<IssueItem[]>(issues)
  issuesRef.current = issues
  const viewRef = useRef<IssueView>(view)
  viewRef.current = view
  const selectedIdRef = useRef<string | null>(selectedId)
  selectedIdRef.current = selectedId
  const activityIdRef = useRef(2)
  const agentRunIdRef = useRef(0)
  const agentTriageRunningRef = useRef(false)
  const demoRunIdRef = useRef(0)
  const demoTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set())
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dispatchKeyRef = useRef<(key: KeyId, source: CommandSource) => void>(
    () => {}
  )
  const recordExternalRef = useRef<
    (
      chord: ChordId,
      keys: readonly KeyId[],
      outcome: ChordOutcome,
      source: CommandSource
    ) => void
  >(() => {})

  const visibleIssues = useMemo(
    () => getIssuesForView(issues, view),
    [issues, view]
  )

  const counts = useMemo(
    () => ({
      inbox: issues.filter((item) => item.view === "inbox").length,
      priority: issues.filter((item) => item.view === "priority").length,
      done: issues.filter((item) => item.view === "done").length,
    }),
    [issues]
  )

  const activeIssue = useMemo(
    () =>
      visibleIssues.find((item) => item.id === selectedId) ??
      visibleIssues[0] ??
      null,
    [selectedId, visibleIssues]
  )

  const pushActivity = useCallback(
    (chord: string, summary: string, source: CommandSource) => {
      const id = activityIdRef.current++
      setActivity((prev) => [{ id, chord, summary, source }, ...prev].slice(0, 4))
    },
    []
  )

  const flashIssue = useCallback((issueId: string) => {
    if (flashTimerRef.current !== null) {
      clearTimeout(flashTimerRef.current)
    }
    setRecentIssueId(issueId)
    flashTimerRef.current = setTimeout(() => {
      flashTimerRef.current = null
      setRecentIssueId(null)
    }, 650)
  }, [])

  const clearDemoTimers = useCallback(() => {
    demoRunIdRef.current += 1
    for (const timer of demoTimersRef.current) {
      clearTimeout(timer)
    }
    demoTimersRef.current.clear()
  }, [])

  const stopDemo = useCallback(() => {
    clearDemoTimers()
    if (flashTimerRef.current !== null) {
      clearTimeout(flashTimerRef.current)
      flashTimerRef.current = null
    }
    agentRunIdRef.current += 1
    agentTriageRunningRef.current = false
    setAgentBusy(false)
    setPlayingDemo(false)
    setDemoCaption(null)
  }, [clearDemoTimers])

  const switchView = useCallback(
    (nextView: IssueView, source: CommandSource, sync = false): ChordOutcome => {
      const nextVisible = getIssuesForView(issuesRef.current, nextView)
      const nextFirstId = nextVisible[0]?.id ?? null
      viewRef.current = nextView
      selectedIdRef.current = nextFirstId
      commitWithSync(sync, setView, nextView)
      commitWithSync(sync, setSelectedId, nextFirstId)
      const viewLabel =
        VIEW_SPECS.find((entry) => entry.value === nextView)?.label ?? nextView
      const chord: ChordId =
        nextView === "inbox" ? "g i" : nextView === "priority" ? "g p" : "g d"
      const detail = `${viewLabel} (${nextVisible.length} ${nextVisible.length === 1 ? "issue" : "issues"})`
      pushActivity(chord.toUpperCase(), `Switched to ${detail}`, source)
      return { label: `Go to ${viewLabel}`, detail }
    },
    [pushActivity]
  )

  const stepSelection = useCallback(
    (delta: 1 | -1, source: CommandSource): ChordOutcome => {
      const list = getIssuesForView(issuesRef.current, viewRef.current)
      if (list.length === 0) {
        return {
          label: delta > 0 ? "Focus Next" : "Focus Prev",
          detail: "No issues in current view",
        }
      }
      const currentIdx = list.findIndex(
        (item) => item.id === selectedIdRef.current
      )
      const nextIdx =
        currentIdx === -1
          ? 0
          : (currentIdx + delta + list.length) % list.length
      const target = list[nextIdx]
      selectedIdRef.current = target.id
      setSelectedId(target.id)
      listboxController.highlight(target.id)
      const chord = delta > 0 ? "J" : "K"
      pushActivity(chord, `Focused ${target.id} · ${target.title}`, source)
      return {
        label: delta > 0 ? "Move Focus Down" : "Move Focus Up",
        detail: `${target.id} · ${target.title}`,
      }
    },
    [listboxController, pushActivity]
  )

  const escalateActiveIssue = useCallback(
    (source: CommandSource, sync = false): ChordOutcome => {
      const currentList = getIssuesForView(issuesRef.current, viewRef.current)
      const target =
        currentList.find((item) => item.id === selectedIdRef.current) ??
        currentList[0]
      if (!target) {
        return {
          label: "Escalate Urgent",
          detail: "No active issue to escalate",
        }
      }
      const nextIssues = issuesRef.current.map((item) =>
        item.id === target.id
          ? { ...item, priority: "urgent" as const, view: "priority" as const }
          : item
      )
      issuesRef.current = nextIssues
      const nextVisible = getIssuesForView(nextIssues, viewRef.current)
      const nextSelected =
        nextVisible.find((item) => item.id === target.id)?.id ??
        nextVisible[0]?.id ??
        null
      selectedIdRef.current = nextSelected
      commitWithSync(sync, setIssues, nextIssues)
      commitWithSync(sync, setSelectedId, nextSelected)
      flashIssue(target.id)
      const detail = `${target.id} escalated to Urgent`
      pushActivity("S P", detail, source)
      return { label: "Escalate Urgent", detail }
    },
    [flashIssue, pushActivity]
  )

  const markActiveIssueDone = useCallback(
    (source: CommandSource, sync = false): ChordOutcome => {
      const currentList = getIssuesForView(issuesRef.current, viewRef.current)
      const target =
        currentList.find((item) => item.id === selectedIdRef.current) ??
        currentList[0]
      if (!target) {
        return {
          label: "Mark Done",
          detail: "No active issue to complete",
        }
      }
      const nextIssues = issuesRef.current.map((item) =>
        item.id === target.id ? { ...item, view: "done" as const } : item
      )
      issuesRef.current = nextIssues
      const nextVisible = getIssuesForView(nextIssues, viewRef.current)
      const nextSelected =
        nextVisible.find((item) => item.id === target.id)?.id ??
        nextVisible[0]?.id ??
        null
      selectedIdRef.current = nextSelected
      commitWithSync(sync, setIssues, nextIssues)
      commitWithSync(sync, setSelectedId, nextSelected)
      flashIssue(target.id)
      const detail = `${target.id} moved to Done`
      pushActivity("S D", detail, source)
      return { label: "Mark Done", detail }
    },
    [flashIssue, pushActivity]
  )

  const applyDirectTriage = useCallback(
    (source: CommandSource, sync = false): ChordOutcome => {
      const inboxItems = getIssuesForView(issuesRef.current, "inbox")
      if (inboxItems.length === 0) {
        const outcome = switchView("priority", source, sync)
        return {
          label: "Agent Auto-Triage",
          detail: `Inbox clear — showing ${outcome.detail}`,
        }
      }
      let escalated = 0
      let completed = 0
      const nextIssues = issuesRef.current.map((item) => {
        if (item.view !== "inbox") return item
        if (item.triageTarget === "priority") {
          escalated += 1
          return {
            ...item,
            view: "priority" as const,
            priority: "urgent" as const,
          }
        }
        completed += 1
        return { ...item, view: "done" as const }
      })
      issuesRef.current = nextIssues
      const nextVisible = getIssuesForView(nextIssues, viewRef.current)
      const nextSelected = nextVisible[0]?.id ?? null
      selectedIdRef.current = nextSelected
      commitWithSync(sync, setIssues, nextIssues)
      commitWithSync(sync, setSelectedId, nextSelected)
      const detail = `Triaged ${inboxItems.length} Inbox issues (${escalated} Urgent, ${completed} Done)`
      pushActivity("A", detail, source)
      return { label: "Agent Auto-Triage", detail }
    },
    [pushActivity, switchView]
  )

  const runAgentAutoTriage = useCallback(
    (source: CommandSource): ChordOutcome => {
      const inboxItems = getIssuesForView(issuesRef.current, "inbox")
      if (inboxItems.length === 0) {
        if (source === "agent") {
          return applyDirectTriage("agent", true)
        }
        const switched = switchView("priority", "agent")
        return {
          label: "Agent Auto-Triage",
          detail: `Inbox already clear · ${switched.detail}`,
        }
      }

      // Avoid nested agent.act() re-entrancy when triggered by an external agent press.
      if (source === "agent" || !effectiveAgent) {
        return applyDirectTriage("agent", source === "agent")
      }

      if (agentTriageRunningRef.current) {
        return {
          label: "Agent Auto-Triage",
          detail: "Agent triage already in progress",
        }
      }

      const runId = ++agentRunIdRef.current
      agentTriageRunningRef.current = true
      setAgentBusy(true)

      const steps: { ref: string; action: string; args?: unknown[] }[] = [
        { ref: "Issue View", action: "setValue", args: ["Inbox"] },
      ]
      for (const issue of inboxItems) {
        steps.push({ ref: "Issue Queue", action: "setValue", args: [issue.id] })
        steps.push({
          ref:
            issue.triageTarget === "priority"
              ? "Escalate to Urgent"
              : "Mark Issue Done",
          action: "press",
        })
      }

      void effectiveAgent
        .act({ steps })
        .then((result) => {
          if (agentRunIdRef.current !== runId) return
          if (!result.ok) {
            applyDirectTriage("agent", false)
            return
          }
          const escalatedCount = inboxItems.filter(
            (item) => item.triageTarget === "priority"
          ).length
          const doneCount = inboxItems.length - escalatedCount
          const summary = `agent.act() triaged ${inboxItems.length} Inbox issues (${escalatedCount} Urgent, ${doneCount} Done)`
          recordExternalRef.current(
            "a",
            ["a"],
            { label: "Agent Auto-Triage", detail: summary },
            "agent"
          )
          pushActivity("AGENT", summary, "agent")
        })
        .catch(() => {
          if (agentRunIdRef.current !== runId) return
          applyDirectTriage("agent", false)
        })
        .finally(() => {
          if (agentRunIdRef.current === runId) {
            agentTriageRunningRef.current = false
            setAgentBusy(false)
          }
        })

      return {
        label: "Agent Auto-Triage",
        detail: `Dispatching agent.act() across ${inboxItems.length} Inbox issues`,
      }
    },
    [applyDirectTriage, effectiveAgent, pushActivity, switchView]
  )

  const handleChordExecute = useCallback(
    (chord: ChordId, source: CommandSource): ChordOutcome | null => {
      switch (chord) {
        case "g i":
          return switchView("inbox", source)
        case "g p":
          return switchView("priority", source)
        case "g d":
          return switchView("done", source)
        case "s p":
          return escalateActiveIssue(source)
        case "s d":
          return markActiveIssueDone(source)
        case "j":
          return stepSelection(1, source)
        case "k":
          return stepSelection(-1, source)
        case "a":
          return runAgentAutoTriage(source)
      }
    },
    [
      escalateActiveIssue,
      markActiveIssueDone,
      runAgentAutoTriage,
      stepSelection,
      switchView,
    ]
  )

  const chordEngine = useChordEngine({
    onExecute: handleChordExecute,
    onUserInput: () => {
      if (playingDemo) {
        stopDemo()
      }
    },
  })
  dispatchKeyRef.current = chordEngine.dispatchKey
  recordExternalRef.current = chordEngine.recordExternalExecution

  const handleReset = useCallback(
    (rawSource: string = "pointer") => {
      stopDemo()
      chordEngine.clearAllTimers()
      chordEngine.resetHud()
      const fresh = cloneInitialIssues()
      issuesRef.current = fresh
      viewRef.current = "inbox"
      selectedIdRef.current = fresh[0]?.id ?? null
      const sync = rawSource === "agent"
      commitWithSync(sync, setIssues, fresh)
      commitWithSync(sync, setView, "inbox")
      commitWithSync(sync, setSelectedId, fresh[0]?.id ?? null)
      setActivity([
        {
          id: activityIdRef.current++,
          chord: "RESET",
          summary: "Board restored to 6 initial engineering issues",
          source: sync ? "agent" : "pointer",
        },
      ])
    },
    [chordEngine, stopDemo]
  )

  const startDemo = useCallback(() => {
    clearDemoTimers()
    chordEngine.clearAllTimers()
    chordEngine.resetHud()
    agentRunIdRef.current += 1
    agentTriageRunningRef.current = false
    setAgentBusy(false)

    const fresh = cloneInitialIssues()
    issuesRef.current = fresh
    viewRef.current = "inbox"
    selectedIdRef.current = fresh[0]?.id ?? null
    setIssues(fresh)
    setView("inbox")
    setSelectedId(fresh[0]?.id ?? null)

    const runId = demoRunIdRef.current
    setPlayingDemo(true)
    setDemoCaption("Starting 8.5s mechanical chord sequence…")
    setActivity([
      {
        id: activityIdRef.current++,
        chord: "DEMO",
        summary: "Running [G]→[P] · [J] · [S]→[D] · [G]→[I] · [A]",
        source: "demo",
      },
    ])

    for (const step of DEMO_STEPS) {
      const timer = setTimeout(() => {
        demoTimersRef.current.delete(timer)
        if (demoRunIdRef.current !== runId) return
        setDemoCaption(step.caption)
        dispatchKeyRef.current(step.key, "demo")
      }, step.atMs)
      demoTimersRef.current.add(timer)
    }

    const endTimer = setTimeout(() => {
      demoTimersRef.current.delete(endTimer)
      if (demoRunIdRef.current !== runId) return
      setPlayingDemo(false)
      setDemoCaption(null)
    }, DEMO_DURATION_MS)
    demoTimersRef.current.add(endTimer)
  }, [chordEngine, clearDemoTimers])

  const handleToggleDemo = useCallback(() => {
    if (playingDemo) {
      stopDemo()
      chordEngine.clearAllTimers()
    } else {
      startDemo()
    }
  }, [chordEngine, playingDemo, startDemo, stopDemo])

  useEffect(() => {
    return () => {
      clearDemoTimers()
      if (flashTimerRef.current !== null) {
        clearTimeout(flashTimerRef.current)
      }
    }
  }, [clearDemoTimers])

  const handleViewControlChange = useCallback(
    (
      next: IssueView | null,
      details: { source: string; reason: string }
    ) => {
      if (!next) return
      if (playingDemo && details.source !== "programmatic") {
        stopDemo()
      }
      const isAgent = details.source === "agent"
      const source: CommandSource = isAgent
        ? "agent"
        : details.source === "keyboard"
          ? "keyboard"
          : "pointer"
      const nextVisible = getIssuesForView(issuesRef.current, next)
      const nextFirstId = nextVisible[0]?.id ?? null
      viewRef.current = next
      selectedIdRef.current = nextFirstId
      commitWithSync(isAgent, setView, next)
      commitWithSync(isAgent, setSelectedId, nextFirstId)
      const chord: ChordId =
        next === "inbox" ? "g i" : next === "priority" ? "g p" : "g d"
      const viewLabel =
        VIEW_SPECS.find((entry) => entry.value === next)?.label ?? next
      const detail = `${viewLabel} (${nextVisible.length} ${nextVisible.length === 1 ? "issue" : "issues"})`
      chordEngine.recordExternalExecution(
        chord,
        chord.split(" ") as KeyId[],
        { label: `Go to ${viewLabel}`, detail },
        source
      )
      pushActivity(chord.toUpperCase(), `Switched to ${detail}`, source)
    },
    [chordEngine, playingDemo, pushActivity, stopDemo]
  )

  const handleListboxChange = useCallback(
    (next: string | null, details: { source: string }) => {
      const isAgent = details.source === "agent"
      if (playingDemo && !isAgent && details.source !== "programmatic") {
        stopDemo()
      }
      selectedIdRef.current = next
      commitWithSync(isAgent, setSelectedId, next)
      if (next && isAgent) {
        const matched = issuesRef.current.find((item) => item.id === next)
        pushActivity(
          "FOCUS",
          `Selected ${next}${matched ? ` · ${matched.title}` : ""}`,
          "agent"
        )
      }
    },
    [playingDemo, pushActivity, stopDemo]
  )

  const handleActionButton = useCallback(
    (action: "escalate" | "done" | "triage", rawSource: string) => {
      const isAgent = rawSource === "agent"
      if (playingDemo && !isAgent) {
        stopDemo()
      }
      const source: CommandSource = isAgent
        ? "agent"
        : rawSource === "keyboard"
          ? "keyboard"
          : "pointer"
      if (action === "escalate") {
        const outcome = escalateActiveIssue(source, isAgent)
        chordEngine.recordExternalExecution("s p", ["s", "p"], outcome, source)
        return
      }
      if (action === "done") {
        const outcome = markActiveIssueDone(source, isAgent)
        chordEngine.recordExternalExecution("s d", ["s", "d"], outcome, source)
        return
      }
      const outcome = runAgentAutoTriage(source)
      chordEngine.recordExternalExecution("a", ["a"], outcome, source)
    },
    [
      chordEngine,
      escalateActiveIssue,
      markActiveIssueDone,
      playingDemo,
      runAgentAutoTriage,
      stopDemo,
    ]
  )

  const prefixBank = useMemo(
    () => KEYCAP_SPECS.filter((cap) => cap.bank === "prefix"),
    []
  )
  const targetBank = useMemo(
    () => KEYCAP_SPECS.filter((cap) => cap.bank === "target"),
    []
  )
  const navBank = useMemo(
    () => KEYCAP_SPECS.filter((cap) => cap.bank === "nav"),
    []
  )
  const agentBank = useMemo(
    () => KEYCAP_SPECS.filter((cap) => cap.bank === "agent"),
    []
  )

  const activePrefixSpec = chordEngine.armedPrefix
    ? PREFIX_SPECS[chordEngine.armedPrefix]
    : null

  const lastChordId =
    chordEngine.hudState.status === "executed"
      ? chordEngine.hudState.chord
      : null

  return (
    <div
      className="demo-agent-chord-hud"
      data-view={view}
      data-armed={chordEngine.armedPrefix ?? undefined}
      data-playing-demo={playingDemo ? "" : undefined}
      data-agent-busy={agentBusy ? "" : undefined}
    >
      <div className="ch-frame">
        <header className="ch-topbar">
          <div className="ch-brand">
            <span className="ch-badge">{meta.number}</span>
            <h2 className="ch-title">{meta.title}</h2>
            <span className="ch-spec-tag">LINEAR · VIM · TE DECK</span>
          </div>

          <div className="ch-top-actions">
            <span className="ch-status-pill" aria-live="polite">
              <span className="ch-status-dot" aria-hidden="true" />
              {demoCaption
                ? demoCaption
                : chordEngine.armedPrefix
                  ? `[${chordEngine.armedPrefix.toUpperCase()}] Armed`
                  : `${counts.inbox} Inbox · ${counts.priority} Priority · ${counts.done} Done`}
            </span>

            <Button
              className="ch-top-btn ch-play-btn"
              data-playing={playingDemo ? "" : undefined}
              onClick={handleToggleDemo}
            >
              {playingDemo ? "■ Stop Demo" : "▶ Play Demo"}
            </Button>

            <Button
              className="ch-top-btn"
              onClick={(_event, { source }) => handleReset(source)}
            >
              Reset Board
            </Button>
          </div>
        </header>

        <section
          className="ch-board-card"
          aria-label="Issue Triage Workspace"
        >
          <div className="ch-board-toolbar">
            <div className="ch-board-views">
              <SegmentedControl
                aria-label="Issue View"
                className="ch-view-seg"
                value={view}
                onValueChange={handleViewControlChange}
              >
                <SegmentedControlIndicator className="ch-view-indicator" />
                {VIEW_SPECS.map((entry) => (
                  <SegmentedControlItem
                    key={entry.value}
                    value={entry.value}
                    className="ch-view-item"
                  >
                    <span>{entry.label}</span>
                    <span className="ch-view-count" aria-hidden="true">
                      {counts[entry.value]}
                    </span>
                  </SegmentedControlItem>
                ))}
              </SegmentedControl>
            </div>

            <div className="ch-command-bar" role="group" aria-label="Issue Commands">
              <Button
                className="ch-cmd-btn"
                disabled={!activeIssue}
                aria-keyshortcuts="S P"
                onClick={(_event, { source }) =>
                  handleActionButton("escalate", source)
                }
              >
                <span>Escalate to Urgent</span>
                <kbd className="ch-mini-kbd" aria-hidden="true">
                  S P
                </kbd>
              </Button>

              <Button
                className="ch-cmd-btn"
                disabled={!activeIssue || view === "done"}
                aria-keyshortcuts="S D"
                onClick={(_event, { source }) =>
                  handleActionButton("done", source)
                }
              >
                <span>Mark Issue Done</span>
                <kbd className="ch-mini-kbd" aria-hidden="true">
                  S D
                </kbd>
              </Button>

              <Button
                className="ch-cmd-btn ch-cmd-agent"
                aria-keyshortcuts={ariaKeyshortcuts("a")}
                onClick={(_event, { source }) =>
                  handleActionButton("triage", source)
                }
              >
                <span>Auto-Triage Inbox</span>
                <kbd className="ch-mini-kbd ch-mini-kbd-dark" aria-hidden="true">
                  A
                </kbd>
              </Button>
            </div>
          </div>

          <div className="ch-board-list-wrap">
            {visibleIssues.length > 0 ? (
              <Listbox
                aria-label="Issue Queue"
                className="ch-issue-listbox"
                value={activeIssue?.id ?? null}
                controller={listboxController}
                onValueChange={handleListboxChange}
                keepInView={false}
              >
                {visibleIssues.map((issue) => (
                  <ListboxItem
                    key={issue.id}
                    value={issue.id}
                    label={`${issue.id} ${issue.title}`}
                    className="ch-issue-row"
                    data-priority={issue.priority}
                    data-flash={recentIssueId === issue.id ? "" : undefined}
                  >
                    <span
                      className="ch-issue-prio-cell"
                      data-priority={issue.priority}
                    >
                      <PriorityGlyph priority={issue.priority} />
                      <span className="ch-sr-only">
                        {formatPriorityLabel(issue.priority)}
                      </span>
                    </span>
                    <span className="ch-issue-id">{issue.id}</span>
                    <span className="ch-issue-title">{issue.title}</span>
                    <span className="ch-issue-meta" aria-hidden="true">
                      <span className="ch-issue-area">{issue.area}</span>
                      <span
                        className="ch-issue-prio-tag"
                        data-priority={issue.priority}
                      >
                        {formatPriorityLabel(issue.priority)}
                      </span>
                      <span className="ch-issue-assignee">{issue.assignee}</span>
                      <span className="ch-issue-age">{issue.age}</span>
                    </span>
                    <ListboxItemIndicator className="ch-issue-indicator">
                      <CheckGlyph />
                    </ListboxItemIndicator>
                  </ListboxItem>
                ))}
              </Listbox>
            ) : (
              <div className="ch-empty-queue" role="status">
                <span className="ch-empty-badge">ZERO QUEUE</span>
                <p className="ch-empty-text">
                  {view === "inbox"
                    ? "Inbox Zero — every issue has been triaged to Priority or Done."
                    : `No issues currently in ${VIEW_SPECS.find((entry) => entry.value === view)?.label ?? view}.`}
                </p>
              </div>
            )}
          </div>
        </section>

        <section
          className="ch-hardware-deck"
          aria-label="Mechanical Chord Keycap Deck"
        >
          <div
            className="ch-oled-hud"
            data-status={chordEngine.hudState.status}
            role="status"
            aria-live="polite"
            aria-label="Armed Chord Buffer HUD"
          >
            <div className="ch-oled-main">
              <div className="ch-oled-left">
                {chordEngine.hudState.status === "armed" ? (
                  <>
                    <span className="ch-oled-key ch-oled-key-armed">
                      {chordEngine.hudState.prefix.toUpperCase()}
                    </span>
                    <span className="ch-oled-arrow" aria-hidden="true">
                      →
                    </span>
                    <span className="ch-oled-prompt">
                      {chordEngine.hudState.prompt}
                    </span>
                  </>
                ) : chordEngine.hudState.status === "executed" ? (
                  <>
                    <span className="ch-oled-seq">
                      {chordEngine.hudState.keys.map((key, idx) => (
                        <span key={`${key}-${idx}`} className="ch-oled-seq-pair">
                          {idx > 0 ? (
                            <span className="ch-oled-plus" aria-hidden="true">
                              +
                            </span>
                          ) : null}
                          <span className="ch-oled-key">
                            {key === "escape" ? "ESC" : key.toUpperCase()}
                          </span>
                        </span>
                      ))}
                    </span>
                    <span className="ch-oled-exec-label">
                      {chordEngine.hudState.label}
                    </span>
                    <span className="ch-oled-exec-detail">
                      {chordEngine.hudState.detail}
                    </span>
                  </>
                ) : chordEngine.hudState.status === "cancelled" ? (
                  <>
                    <span className="ch-oled-key ch-oled-key-muted">
                      {chordEngine.hudState.prefix.toUpperCase()}
                    </span>
                    <span className="ch-oled-prompt">
                      {chordEngine.hudState.message}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="ch-oled-ready-dot" aria-hidden="true" />
                    <span className="ch-oled-prompt">
                      {chordEngine.hudState.message}
                    </span>
                  </>
                )}
              </div>

              <div className="ch-oled-right">
                {activePrefixSpec ? (
                  <span className="ch-oled-scope-tag">
                    SCOPE: CHORD-{chordEngine.armedPrefix?.toUpperCase()}
                  </span>
                ) : null}
                <span className="ch-oled-meta-chip">
                  {chordEngine.hudState.status === "executed"
                    ? `SRC: ${formatSourceLabel(chordEngine.hudState.source)}`
                    : `SHORTCUTS: ${chordEngine.registryCount} LIVE`}
                </span>
              </div>
            </div>

            <div className="ch-oled-timer-track" aria-hidden="true">
              {chordEngine.hudState.status === "armed" ? (
                <span
                  key={chordEngine.hudState.nonce}
                  className="ch-oled-timer-fill"
                />
              ) : null}
            </div>
          </div>

          <div className="ch-deck-grid">
            <div className="ch-keybed-bay">
              <div className="ch-bank-group">
                <span className="ch-bank-label">01 · CHORD PREFIXES</span>
                <div className="ch-key-well ch-key-well-2">
                  {prefixBank.map((cap) => {
                    const isArmed = chordEngine.armedPrefix === cap.id
                    const isPressed = chordEngine.pressedKeys.has(cap.id)
                    return (
                      <Button
                        key={cap.id}
                        className="ch-keycap"
                        aria-label={cap.ariaLabel}
                        data-variant={cap.variant}
                        data-armed={isArmed ? "" : undefined}
                        data-pressed={isPressed ? "" : undefined}
                        onClick={() =>
                          chordEngine.dispatchKey(cap.id, "keycap")
                        }
                      >
                        <span className="ch-keycap-top">
                          <span className="ch-keycap-legend">{cap.legend}</span>
                          <span
                            className="ch-keycap-led"
                            data-lit={isArmed || isPressed ? "" : undefined}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="ch-keycap-sub" aria-hidden="true">
                          {isArmed ? "ARMED" : cap.subLabel}
                        </span>
                      </Button>
                    )
                  })}
                </div>
              </div>

              <div className="ch-bank-group">
                <span className="ch-bank-label">02 · CHORD TARGETS</span>
                <div className="ch-key-well ch-key-well-3">
                  {targetBank.map((cap) => {
                    const isPressed = chordEngine.pressedKeys.has(cap.id)
                    const isValidNext =
                      chordEngine.armedPrefix !== null &&
                      Boolean(
                        cap.validForPrefix?.includes(chordEngine.armedPrefix)
                      )
                    const dynamicSub =
                      (chordEngine.armedPrefix &&
                        cap.armedHints?.[chordEngine.armedPrefix]) ||
                      cap.subLabel
                    return (
                      <Button
                        key={cap.id}
                        className="ch-keycap"
                        aria-label={cap.ariaLabel}
                        data-variant={cap.variant}
                        data-valid-next={isValidNext ? "" : undefined}
                        data-pressed={isPressed ? "" : undefined}
                        onClick={() =>
                          chordEngine.dispatchKey(cap.id, "keycap")
                        }
                      >
                        <span className="ch-keycap-top">
                          <span className="ch-keycap-legend">{cap.legend}</span>
                          <span
                            className="ch-keycap-led"
                            data-lit={isValidNext || isPressed ? "" : undefined}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="ch-keycap-sub" aria-hidden="true">
                          {dynamicSub}
                        </span>
                      </Button>
                    )
                  })}
                </div>
              </div>

              <div className="ch-bank-group">
                <span className="ch-bank-label">03 · FOCUS MOTION</span>
                <div className="ch-key-well ch-key-well-2">
                  {navBank.map((cap) => {
                    const isPressed = chordEngine.pressedKeys.has(cap.id)
                    return (
                      <Button
                        key={cap.id}
                        className="ch-keycap"
                        aria-label={cap.ariaLabel}
                        data-variant={cap.variant}
                        data-homing={cap.homing ? "" : undefined}
                        data-pressed={isPressed ? "" : undefined}
                        onClick={() =>
                          chordEngine.dispatchKey(cap.id, "keycap")
                        }
                      >
                        <span className="ch-keycap-top">
                          <span className="ch-keycap-legend">{cap.legend}</span>
                          <span
                            className="ch-keycap-led"
                            data-lit={isPressed ? "" : undefined}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="ch-keycap-sub" aria-hidden="true">
                          {cap.subLabel}
                        </span>
                        {cap.homing ? (
                          <span className="ch-homing-bar" aria-hidden="true" />
                        ) : null}
                      </Button>
                    )
                  })}
                </div>
              </div>

              <div className="ch-bank-group">
                <span className="ch-bank-label">04 · AGENT BRIDGE &amp; CANCEL</span>
                <div className="ch-key-well ch-key-well-3">
                  {agentBank.map((cap) => {
                    const isPressed = chordEngine.pressedKeys.has(cap.id)
                    const isAgentLit =
                      cap.id === "a" && (agentBusy || isPressed)
                    const isEscLit =
                      cap.id === "escape" && chordEngine.armedPrefix !== null
                    return (
                      <Button
                        key={cap.id}
                        className={
                          cap.spanTwo
                            ? "ch-keycap ch-keycap-span2"
                            : "ch-keycap"
                        }
                        aria-label={cap.ariaLabel}
                        data-variant={cap.variant}
                        data-valid-next={isEscLit ? "" : undefined}
                        data-pressed={isPressed ? "" : undefined}
                        onClick={() =>
                          chordEngine.dispatchKey(cap.id, "keycap")
                        }
                      >
                        <span className="ch-keycap-top">
                          <span className="ch-keycap-legend">{cap.legend}</span>
                          <span
                            className="ch-keycap-led"
                            data-lit={
                              isPressed || isAgentLit || isEscLit
                                ? ""
                                : undefined
                            }
                            aria-hidden="true"
                          />
                        </span>
                        <span className="ch-keycap-sub" aria-hidden="true">
                          {cap.id === "a" && agentBusy
                            ? "ACTING…"
                            : cap.subLabel}
                        </span>
                      </Button>
                    )
                  })}
                </div>
              </div>
            </div>

            <aside
              className="ch-side-bay"
              aria-label="Chord Map and Command Feed"
            >
              <div className="ch-matrix-card">
                <div className="ch-side-head">
                  <span className="ch-bank-label">CHORD MATRIX</span>
                  <span className="ch-side-pill">
                    {activePrefixSpec
                      ? `${activePrefixSpec.label.toUpperCase()} CHORDS`
                      : "8 BINDINGS"}
                  </span>
                </div>
                <ul className="ch-chord-list">
                  {CHORD_SPECS.map((spec) => {
                    const isMatchingPrefix =
                      chordEngine.armedPrefix !== null &&
                      spec.keys.length > 1 &&
                      spec.keys[0] === chordEngine.armedPrefix
                    const isLast = lastChordId === spec.id
                    return (
                      <li
                        key={spec.id}
                        className="ch-chord-row"
                        data-highlight={isMatchingPrefix ? "" : undefined}
                        data-last={isLast ? "" : undefined}
                      >
                        <span className="ch-chord-keys">
                          {spec.keys.map((key, idx) => (
                            <kbd key={`${spec.id}-${key}-${idx}`}>
                              {key.toUpperCase()}
                            </kbd>
                          ))}
                        </span>
                        <span className="ch-chord-name">{spec.label}</span>
                      </li>
                    )
                  })}
                </ul>
              </div>

              <div className="ch-feed-card">
                <div className="ch-side-head">
                  <span className="ch-bank-label">CONVERGENCE LOG</span>
                  <span className="ch-side-pill">KEYS ≡ AGENT</span>
                </div>
                <ol className="ch-feed-list">
                  {activity.map((entry) => (
                    <li
                      key={entry.id}
                      className="ch-feed-row"
                      data-source={entry.source}
                    >
                      <span className="ch-feed-src">
                        {formatSourceLabel(entry.source)}
                      </span>
                      <span className="ch-feed-text">{entry.summary}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </aside>
          </div>
        </section>
      </div>
    </div>
  )
}
