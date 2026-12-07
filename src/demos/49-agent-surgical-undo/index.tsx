"use client"

import {
  createUndoStack,
  matchesShortcut,
  sourceOf,
  type ChangeSource,
} from "@ui-sdk/core"
import {
  createHistory,
  describeEntry,
  type HistoryEntry,
} from "@ui-sdk/core/history"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { withSource } from "@ui-sdk/react/observe"
import {
  createSegmentedControlController,
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import {
  createSliderController,
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider"
import {
  createSwitchController,
  Switch,
  SwitchThumb,
} from "@ui-sdk/react/switch"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  computeAiRedesignSteps,
  CONTROL_LABELS,
  countActiveBySource,
  deriveControlAuthors,
  formatSourceTag,
  formatTokenValue,
  GRID_COLUMN_OPTIONS,
  INITIAL_TOKENS,
  isAgentSource,
  isControlLabel,
  PLAY_DEMO_STAGES,
  SIGNAL_ACCENT_OPTIONS,
  type ControlLabel,
  type DesignTokens,
  type GridColumns,
  type SignalAccent,
  type TokenAuthor,
} from "./data"
import { SpecimenCanvas, type RewindBanner } from "./SpecimenCanvas"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "49-agent-surgical-undo",
  number: "A02",
  title: "Surgical Undo · Rollback ONLY AI",
  subtitle:
    "Swiss design-token studio where every human and agent edit is stamped via details.source and recorded on a live mutation tape, letting you rewind only the AI while every human edit survives untouched.",
  inspiredBy: "Figma History · Linear · ui-sdk History",
  uiSdkBehaviors: [
    "createUndoStack",
    "details.source",
    "Slider",
    "SegmentedControl",
    "Switch",
    "createAgent",
  ],
  agentHighlight:
    "One agent.act() mutates 4 design tokens simultaneously as source=\"agent\", and history.undoSource(\"agent\") surgically rewinds only those AI edits while preserving human edits intact.",
}

type FeedbackKind = "rewound" | "preserved" | "agent" | "human"

type LastSignal = {
  readonly tone: "idle" | "human" | "agent" | "rewind"
  readonly label: string
}

function AuthorPill({
  author,
  feedback,
}: {
  readonly author: TokenAuthor
  readonly feedback?: FeedbackKind
}) {
  const pillText =
    feedback === "preserved"
      ? "HUMAN · INTACT"
      : feedback === "rewound"
        ? "REWOUND"
        : author === "agent"
          ? "AGENT"
          : author === "human"
            ? "HUMAN"
            : "BASE"

  return (
    <span
      className="su-author-pill"
      data-author={author}
      data-feedback={feedback}
    >
      {pillText}
    </span>
  )
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent!

  const [scaleController] = useState(() => createSliderController<number>())
  const [radiusController] = useState(() => createSliderController<number>())
  const [columnsController] = useState(() =>
    createSegmentedControlController<GridColumns>()
  )
  const [surfaceController] = useState(() => createSwitchController())
  const [accentController] = useState(() =>
    createSegmentedControlController<SignalAccent>()
  )
  const [tokenStack] = useState(() =>
    createUndoStack<DesignTokens>(INITIAL_TOKENS, { limit: 60 })
  )

  const [tokens, setTokens] = useState<DesignTokens>(INITIAL_TOKENS)
  const [entries, setEntries] = useState<readonly HistoryEntry[]>([])
  const [position, setPosition] = useState<number>(0)
  const [busy, setBusy] = useState<boolean>(false)
  const [playing, setPlaying] = useState<boolean>(false)
  const [demoStageIndex, setDemoStageIndex] = useState<number>(-1)
  const [lastSignal, setLastSignal] = useState<LastSignal>({
    tone: "idle",
    label: "READY · WATCHING SOURCE",
  })
  const [banner, setBanner] = useState<RewindBanner | null>(null)
  const [feedbackMap, setFeedbackMap] = useState<
    Partial<Record<ControlLabel, FeedbackKind>>
  >({})
  const [pulsingRewind, setPulsingRewind] = useState<boolean>(false)

  const controlsRef = useRef<HTMLDivElement | null>(null)
  const tapeTrackRef = useRef<HTMLDivElement | null>(null)
  const historyRef = useRef<ReturnType<typeof createHistory> | null>(null)
  const tokensRef = useRef<DesignTokens>(tokens)
  const playingRef = useRef<boolean>(playing)
  const demoActingRef = useRef<boolean>(false)
  const restoringRef = useRef<boolean>(false)
  const busyRef = useRef<boolean>(false)
  const runTokenRef = useRef<number>(0)
  const mountedRef = useRef<boolean>(true)
  const timersRef = useRef<Set<number>>(new Set())
  const feedbackTimerRef = useRef<number | null>(null)

  tokensRef.current = tokens
  playingRef.current = playing

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      for (const id of timersRef.current) {
        window.clearTimeout(id)
      }
      timersRef.current.clear()
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current)
        feedbackTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const history = createHistory(activeAgent, {
      within: () => controlsRef.current,
      keys: ["value", "checked"],
    })
    historyRef.current = history
    const sync = () => {
      if (!mountedRef.current) return
      setEntries([...history.entries()])
      setPosition(history.position())
    }
    sync()
    const unsubscribe = history.subscribe(sync)
    return () => {
      unsubscribe()
      history.destroy()
      if (historyRef.current === history) {
        historyRef.current = null
      }
    }
  }, [activeAgent])

  const clearScheduledWork = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id)
    }
    timersRef.current.clear()
  }, [])

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id)
      fn()
    }, ms)
    timersRef.current.add(id)
    return id
  }, [])

  const flashFeedback = useCallback(
    (next: Partial<Record<ControlLabel, FeedbackKind>>, ms = 1500) => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current)
      }
      setFeedbackMap(next)
      feedbackTimerRef.current = window.setTimeout(() => {
        feedbackTimerRef.current = null
        if (!mountedRef.current) return
        setFeedbackMap({})
        setPulsingRewind(false)
      }, ms)
    },
    []
  )

  const stopDemo = useCallback(() => {
    runTokenRef.current += 1
    clearScheduledWork()
    demoActingRef.current = false
    setPlaying(false)
    setDemoStageIndex(-1)
  }, [clearScheduledWork])

  const recordControlChange = useCallback(
    (
      label: ControlLabel,
      updater: (prev: DesignTokens) => DesignTokens,
      source: ChangeSource,
      event?: Event
    ) => {
      if (playingRef.current && !demoActingRef.current && !restoringRef.current) {
        stopDemo()
      }

      const nextTokens = updater(tokensRef.current)
      tokensRef.current = nextTokens
      if (
        source === "agent" ||
        demoActingRef.current ||
        restoringRef.current
      ) {
        try {
          flushSync(() => setTokens(nextTokens))
        } catch {
          setTokens(nextTokens)
        }
      } else {
        setTokens(nextTokens)
      }

      if (restoringRef.current) return

      tokenStack.record(nextTokens, { group: `${source}:${label}` })
      const resolvedSource =
        source === "agent"
          ? "agent"
          : source === "programmatic"
            ? sourceOf(event)
            : source
      const isAgent = isAgentSource(resolvedSource)
      setLastSignal({
        tone: isAgent ? "agent" : "human",
        label: isAgent
          ? `AGENT · ${label.toUpperCase()}`
          : `HUMAN · ${formatSourceTag(resolvedSource)}`,
      })
      if (!isAgent) {
        setBanner({
          kind: "human",
          message: `Human edited ${label} (${formatSourceTag(resolvedSource)}) — protected from AI rollback.`,
        })
      }
    },
    [stopDemo, tokenStack]
  )

  useEffect(() => {
    const el = tapeTrackRef.current
    if (!el) return
    el.scrollLeft = el.scrollWidth
  }, [entries.length])

  const authors = useMemo(
    () => deriveControlAuthors(entries, position),
    [entries, position]
  )
  const counts = useMemo(
    () => countActiveBySource(entries, position),
    [entries, position]
  )

  const prevUndoTarget = useMemo(() => {
    for (let i = position - 1; i >= 0; i -= 1) {
      if (!entries[i]?.reverted) return i
    }
    return null
  }, [entries, position])

  const nextRedoTarget = useMemo(() => {
    for (let i = position; i < entries.length; i += 1) {
      if (!entries[i]?.reverted) return i + 1
    }
    return null
  }, [entries, position])

  const canUndo = prevUndoTarget !== null
  const canRedo = nextRedoTarget !== null

  const runAiRedesign = useCallback(async () => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      const steps = computeAiRedesignSteps(tokensRef.current)
      const result = await activeAgent.act({ steps })
      if (!mountedRef.current) return
      if (result.ok) {
        flashFeedback(
          {
            "Headline Scale": "agent",
            "Grid Columns": "agent",
            "Surface Theme": "agent",
            "Signal Accent": "agent",
          },
          1300
        )
        setLastSignal({
          tone: "agent",
          label: "AGENT · 4 EDITS APPLIED",
        })
        setBanner({
          kind: "agent",
          message:
            "AI Agent mutated 4 design tokens via agent.act() — stamped AGENT in orange.",
        })
      }
    } finally {
      busyRef.current = false
      if (mountedRef.current) setBusy(false)
    }
  }, [activeAgent, flashFeedback])

  const runUndoOnlyAgent = useCallback(async () => {
    const history = historyRef.current
    if (!history || busyRef.current) return
    const activeEntries = history.entries().slice(0, history.position())
    const agentCountBefore = activeEntries.filter(
      (entry) => !entry.reverted && isAgentSource(entry.source)
    ).length
    if (agentCountBefore === 0) return

    const beforeTokens = { ...tokensRef.current }
    const humanTouchedBefore = new Set<ControlLabel>()
    for (const entry of activeEntries) {
      if (!entry.reverted && !isAgentSource(entry.source) && isControlLabel(entry.label)) {
        humanTouchedBefore.add(entry.label)
      }
    }

    busyRef.current = true
    setBusy(true)
    restoringRef.current = true
    try {
      await history.undoSource("agent")
      if (!mountedRef.current) return

      const afterTokens = tokensRef.current
      const feedback: Partial<Record<ControlLabel, FeedbackKind>> = {}
      if (beforeTokens.headlineScale !== afterTokens.headlineScale) {
        feedback["Headline Scale"] = "rewound"
      }
      if (beforeTokens.cornerRadius !== afterTokens.cornerRadius) {
        feedback["Corner Radius"] = "rewound"
      }
      if (beforeTokens.gridColumns !== afterTokens.gridColumns) {
        feedback["Grid Columns"] = "rewound"
      }
      if (beforeTokens.surfaceDark !== afterTokens.surfaceDark) {
        feedback["Surface Theme"] = "rewound"
      }
      if (beforeTokens.signalAccent !== afterTokens.signalAccent) {
        feedback["Signal Accent"] = "rewound"
      }
      for (const label of humanTouchedBefore) {
        feedback[label] = "preserved"
      }

      const afterCounts = countActiveBySource(
        history.entries(),
        history.position()
      )
      setPulsingRewind(true)
      flashFeedback(feedback, 1700)
      setLastSignal({
        tone: "rewind",
        label: `REWOUND ${agentCountBefore} AI · ${afterCounts.human} HUMAN INTACT`,
      })
      setBanner({
        kind: "rewind",
        message:
          afterCounts.human > 0
            ? `Rewound ${agentCountBefore} AI ${agentCountBefore === 1 ? "edit" : "edits"} — ${afterCounts.human} human ${afterCounts.human === 1 ? "edit" : "edits"} preserved intact.`
            : `Rewound ${agentCountBefore} AI ${agentCountBefore === 1 ? "edit" : "edits"} back to studio baseline.`,
      })
    } finally {
      restoringRef.current = false
      busyRef.current = false
      if (mountedRef.current) setBusy(false)
    }
  }, [flashFeedback])

  const runSeek = useCallback(async (target: number) => {
    const history = historyRef.current
    if (!history || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    restoringRef.current = true
    try {
      await history.seek(target)
      if (!mountedRef.current) return
      setLastSignal({
        tone: "idle",
        label: `TIMELINE SEEK · POS ${history.position()}/${history.entries().length}`,
      })
      setBanner({
        kind: "neutral",
        message: `Timeline restored to position ${history.position()} of ${history.entries().length}.`,
      })
    } finally {
      restoringRef.current = false
      busyRef.current = false
      if (mountedRef.current) setBusy(false)
    }
  }, [])

  const runUndoStep = useCallback(async () => {
    if (prevUndoTarget === null) return
    await runSeek(prevUndoTarget)
  }, [prevUndoTarget, runSeek])

  const runRedoStep = useCallback(async () => {
    if (nextRedoTarget === null) return
    await runSeek(nextRedoTarget)
  }, [nextRedoTarget, runSeek])

  const runReset = useCallback(() => {
    stopDemo()
    restoringRef.current = true
    tokensRef.current = INITIAL_TOKENS
    setTokens(INITIAL_TOKENS)
    tokenStack.reset(INITIAL_TOKENS)
    historyRef.current?.clear()
    setEntries([])
    setPosition(0)
    setFeedbackMap({})
    setPulsingRewind(false)
    setLastSignal({ tone: "idle", label: "READY · BASELINE RESET" })
    setBanner({
      kind: "neutral",
      message: "Tokens and mutation tape reset to Swiss baseline.",
    })
    restoringRef.current = false
  }, [stopDemo, tokenStack])

  const startDemo = useCallback(() => {
    if (playingRef.current) {
      stopDemo()
      return
    }
    const token = runTokenRef.current + 1
    runTokenRef.current = token
    clearScheduledWork()

    restoringRef.current = true
    tokensRef.current = INITIAL_TOKENS
    setTokens(INITIAL_TOKENS)
    tokenStack.reset(INITIAL_TOKENS)
    historyRef.current?.clear()
    setEntries([])
    setPosition(0)
    setFeedbackMap({})
    setPulsingRewind(false)
    restoringRef.current = false

    setPlaying(true)
    setDemoStageIndex(0)
    setLastSignal({ tone: "human", label: "DEMO 1/4 · HUMAN EDIT" })
    setBanner({
      kind: "human",
      message: PLAY_DEMO_STAGES[0].caption,
    })

    scheduleTimeout(() => {
      if (!mountedRef.current || runTokenRef.current !== token) return
      demoActingRef.current = true
      try {
        withSource("mouse", () => {
          radiusController.setValue(22)
        })
      } finally {
        demoActingRef.current = false
      }
      flashFeedback({ "Corner Radius": "human" }, 1200)
    }, 650)

    scheduleTimeout(() => {
      if (!mountedRef.current || runTokenRef.current !== token) return
      setDemoStageIndex(1)
      setBanner({
        kind: "human",
        message: PLAY_DEMO_STAGES[1].caption,
      })
      demoActingRef.current = true
      try {
        withSource("mouse", () => {
          accentController.setValue("emerald")
        })
      } finally {
        demoActingRef.current = false
      }
      flashFeedback({ "Signal Accent": "human" }, 1200)
    }, 2200)

    scheduleTimeout(() => {
      if (!mountedRef.current || runTokenRef.current !== token) return
      setDemoStageIndex(2)
      demoActingRef.current = true
      void runAiRedesign().finally(() => {
        demoActingRef.current = false
      })
    }, 3900)

    scheduleTimeout(() => {
      if (!mountedRef.current || runTokenRef.current !== token) return
      setDemoStageIndex(3)
      demoActingRef.current = true
      void runUndoOnlyAgent().finally(() => {
        demoActingRef.current = false
      })
    }, 6500)

    scheduleTimeout(() => {
      if (!mountedRef.current || runTokenRef.current !== token) return
      setPlaying(false)
      setDemoStageIndex(-1)
    }, 9000)
  }, [
    accentController,
    clearScheduledWork,
    flashFeedback,
    radiusController,
    runAiRedesign,
    runUndoOnlyAgent,
    scheduleTimeout,
    stopDemo,
    tokenStack,
  ])

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (matchesShortcut(event.nativeEvent, "mod+shift+z")) {
        event.preventDefault()
        if (canRedo && !busyRef.current) void runRedoStep()
      } else if (matchesShortcut(event.nativeEvent, "mod+z")) {
        event.preventDefault()
        if (canUndo && !busyRef.current) void runUndoStep()
      }
    },
    [canRedo, canUndo, runRedoStep, runUndoStep]
  )

  const activeStage =
    demoStageIndex >= 0 ? PLAY_DEMO_STAGES[demoStageIndex] : null

  return (
    <div
      className="demo-surgical-undo"
      onKeyDown={handleKeyDown}
      data-playing={playing ? "true" : undefined}
    >
      <div className="su-chassis">
        <header className="su-fascia">
          <div className="su-fascia-brand">
            <span className="su-badge">A02</span>
            <div className="su-brand-copy">
              <h2 className="su-title">SURGICAL UNDO STUDIO</h2>
              <span className="su-signal-pill" data-tone={lastSignal.tone}>
                <span className="su-signal-led" aria-hidden="true" />
                {lastSignal.label}
              </span>
            </div>
          </div>

          <div className="su-fascia-actions">
            <Button
              className="su-btn su-btn-play"
              data-playing={playing ? "true" : undefined}
              onClick={startDemo}
            >
              <span className="su-play-glyph" aria-hidden="true">
                {playing ? "■" : "▶"}
              </span>
              {playing ? "Stop" : "Play Demo"}
            </Button>

            <Button
              className="su-btn su-btn-ai"
              disabled={busy}
              onClick={() => {
                if (playingRef.current) stopDemo()
                void runAiRedesign()
              }}
            >
              Let AI Redesign (4 edits)
            </Button>

            <Button
              className="su-btn su-btn-surgical"
              disabled={busy || counts.agent === 0}
              data-armed={counts.agent > 0 ? "true" : undefined}
              onClick={() => {
                if (playingRef.current) stopDemo()
                void runUndoOnlyAgent()
              }}
            >
              Undo ONLY Agent ({counts.agent})
            </Button>

            <span className="su-action-sep" aria-hidden="true" />

            <div className="su-history-btns">
              <Button
                className="su-btn su-btn-util"
                disabled={busy || !canUndo}
                onClick={() => {
                  if (playingRef.current) stopDemo()
                  void runUndoStep()
                }}
              >
                Undo
              </Button>
              <Button
                className="su-btn su-btn-util"
                disabled={busy || !canRedo}
                onClick={() => {
                  if (playingRef.current) stopDemo()
                  void runRedoStep()
                }}
              >
                Redo
              </Button>
              <Button
                className="su-btn su-btn-util"
                disabled={busy}
                onClick={runReset}
              >
                Reset
              </Button>
            </div>
          </div>
        </header>

        <div className="su-workspace">
          <section
            ref={controlsRef}
            className="su-controls-panel"
            aria-label="Design token controls"
          >
            <div className="su-panel-head">
              <span className="su-panel-eyebrow">DESIGN TOKENS</span>
              <div className="su-tally-group" aria-label="Edit source counts">
                <span className="su-tally-chip" data-source="human">
                  HUMAN {counts.human}
                </span>
                <span className="su-tally-chip" data-source="agent">
                  AGENT {counts.agent}
                </span>
              </div>
            </div>

            <div className="su-controls-stack">
              <div
                className="su-control-card"
                data-author={authors["Headline Scale"]}
                data-feedback={feedbackMap["Headline Scale"]}
              >
                <Field className="su-slider-field">
                  <Slider
                    className="su-slider"
                    value={tokens.headlineScale}
                    min={24}
                    max={56}
                    step={2}
                    controller={scaleController}
                    format={(value) => `${value}px`}
                    onValueChange={(next, details) => {
                      recordControlChange(
                        "Headline Scale",
                        (prev) => ({ ...prev, headlineScale: next }),
                        details.source,
                        details.event
                      )
                    }}
                  >
                    <div className="su-control-head">
                      <FieldLabel className="su-field-label">
                        Headline Scale
                      </FieldLabel>
                      <div className="su-control-meta">
                        <AuthorPill
                          author={authors["Headline Scale"]}
                          feedback={feedbackMap["Headline Scale"]}
                        />
                        <SliderValue className="su-slider-value" />
                      </div>
                    </div>
                    <SliderControl className="su-slider-control">
                      <SliderTrack className="su-slider-track">
                        <SliderIndicator className="su-slider-indicator" />
                        <SliderThumb className="su-slider-thumb" />
                      </SliderTrack>
                    </SliderControl>
                  </Slider>
                </Field>
              </div>

              <div
                className="su-control-card"
                data-author={authors["Corner Radius"]}
                data-feedback={feedbackMap["Corner Radius"]}
              >
                <Field className="su-slider-field">
                  <Slider
                    className="su-slider"
                    value={tokens.cornerRadius}
                    min={0}
                    max={28}
                    step={2}
                    controller={radiusController}
                    format={(value) => `${value}px`}
                    onValueChange={(next, details) => {
                      recordControlChange(
                        "Corner Radius",
                        (prev) => ({ ...prev, cornerRadius: next }),
                        details.source,
                        details.event
                      )
                    }}
                  >
                    <div className="su-control-head">
                      <FieldLabel className="su-field-label">
                        Corner Radius
                      </FieldLabel>
                      <div className="su-control-meta">
                        <AuthorPill
                          author={authors["Corner Radius"]}
                          feedback={feedbackMap["Corner Radius"]}
                        />
                        <SliderValue className="su-slider-value" />
                      </div>
                    </div>
                    <SliderControl className="su-slider-control">
                      <SliderTrack className="su-slider-track">
                        <SliderIndicator className="su-slider-indicator" />
                        <SliderThumb className="su-slider-thumb" />
                      </SliderTrack>
                    </SliderControl>
                  </Slider>
                </Field>
              </div>

              <div
                className="su-control-card"
                data-author={authors["Grid Columns"]}
                data-feedback={feedbackMap["Grid Columns"]}
              >
                <Field className="su-seg-field">
                  <div className="su-control-head">
                    <FieldLabel className="su-field-label">
                      Grid Columns
                    </FieldLabel>
                    <AuthorPill
                      author={authors["Grid Columns"]}
                      feedback={feedbackMap["Grid Columns"]}
                    />
                  </div>
                  <SegmentedControl
                    className="su-segmented"
                    value={tokens.gridColumns}
                    controller={columnsController}
                    onValueChange={(next, details) => {
                      if (!next) return
                      recordControlChange(
                        "Grid Columns",
                        (prev) => ({ ...prev, gridColumns: next }),
                        details.source,
                        details.event
                      )
                    }}
                  >
                    <SegmentedControlIndicator className="su-segmented-indicator" />
                    {GRID_COLUMN_OPTIONS.map((option) => (
                      <SegmentedControlItem
                        key={option.value}
                        className="su-segmented-item"
                        value={option.value}
                      >
                        {option.label}
                      </SegmentedControlItem>
                    ))}
                  </SegmentedControl>
                </Field>
              </div>

              <div
                className="su-control-card"
                data-author={authors["Surface Theme"]}
                data-feedback={feedbackMap["Surface Theme"]}
              >
                <Field className="su-switch-field">
                  <div className="su-switch-copy">
                    <FieldLabel className="su-field-label">
                      Surface Theme
                    </FieldLabel>
                    <span className="su-switch-mode">
                      {tokens.surfaceDark ? "Obsidian" : "Paper"}
                    </span>
                  </div>
                  <div className="su-switch-right">
                    <AuthorPill
                      author={authors["Surface Theme"]}
                      feedback={feedbackMap["Surface Theme"]}
                    />
                    <Switch
                      className="su-switch"
                      checked={tokens.surfaceDark}
                      controller={surfaceController}
                      onCheckedChange={(next, details) => {
                        recordControlChange(
                          "Surface Theme",
                          (prev) => ({ ...prev, surfaceDark: next }),
                          details.source,
                          details.event
                        )
                      }}
                    >
                      <SwitchThumb className="su-switch-thumb" />
                    </Switch>
                  </div>
                </Field>
              </div>

              <div
                className="su-control-card"
                data-author={authors["Signal Accent"]}
                data-feedback={feedbackMap["Signal Accent"]}
              >
                <Field className="su-seg-field">
                  <div className="su-control-head">
                    <FieldLabel className="su-field-label">
                      Signal Accent
                    </FieldLabel>
                    <AuthorPill
                      author={authors["Signal Accent"]}
                      feedback={feedbackMap["Signal Accent"]}
                    />
                  </div>
                  <SegmentedControl
                    className="su-segmented"
                    value={tokens.signalAccent}
                    controller={accentController}
                    onValueChange={(next, details) => {
                      if (!next) return
                      recordControlChange(
                        "Signal Accent",
                        (prev) => ({ ...prev, signalAccent: next }),
                        details.source,
                        details.event
                      )
                    }}
                  >
                    <SegmentedControlIndicator className="su-segmented-indicator" />
                    {SIGNAL_ACCENT_OPTIONS.map((option) => (
                      <SegmentedControlItem
                        key={option.value}
                        className="su-segmented-item"
                        value={option.value}
                      >
                        <span
                          className="su-accent-dot"
                          data-swatch={option.value}
                          aria-hidden="true"
                        />
                        {option.label}
                      </SegmentedControlItem>
                    ))}
                  </SegmentedControl>
                </Field>
              </div>
            </div>
          </section>

          <SpecimenCanvas
            tokens={tokens}
            authors={authors}
            banner={banner}
            pulsingRewind={pulsingRewind}
          />
        </div>

        <section
          className="su-tape-dock"
          aria-label="Chronological mutation tape"
          data-agent-hidden=""
        >
          <div className="su-tape-header">
            <div className="su-tape-title-row">
              <span className="su-panel-eyebrow">
                CHRONOLOGICAL MUTATION TAPE
              </span>
              <span className="su-tape-api-chip">@ui-sdk/core/history</span>
              <span className="su-tape-pos">
                POS {position}/{entries.length}
              </span>
              {activeStage && (
                <span className="su-demo-stage-pill">
                  {activeStage.badge}
                </span>
              )}
            </div>

            <div className="su-tape-legend" aria-hidden="true">
              <span className="su-legend-item">
                <span className="su-legend-swatch" data-kind="human" />
                HUMAN · preserved
              </span>
              <span className="su-legend-item">
                <span className="su-legend-swatch" data-kind="agent" />
                AGENT · surgical target
              </span>
              <span className="su-legend-item">
                <span className="su-legend-swatch" data-kind="reverted" />
                REVERTED
              </span>
            </div>
          </div>

          <div ref={tapeTrackRef} className="su-tape-track">
            <button
              type="button"
              className="su-tape-node su-tape-origin"
              data-state={position === 0 ? "current" : "applied"}
              onClick={() => {
                if (playingRef.current) stopDemo()
                void runSeek(0)
              }}
            >
              <span className="su-tape-seq">00</span>
              <span className="su-tape-origin-label">BASE</span>
              <span className="su-tape-delta">
                {CONTROL_LABELS.length} tokens
              </span>
            </button>

            {entries.length === 0 ? (
              <div className="su-tape-empty">
                Edit any control on the left or press{" "}
                <strong>Let AI Redesign (4 edits)</strong> — every mutation is
                auto-stamped <strong>HUMAN</strong> vs <strong>AGENT</strong>{" "}
                for surgical rollback.
              </div>
            ) : (
              entries.map((entry, index) => {
                const agentEdit = isAgentSource(entry.source)
                const isApplied = index < position && !entry.reverted
                const isCurrent = index === position - 1 && !entry.reverted
                const state = entry.reverted
                  ? "reverted"
                  : isCurrent
                    ? "current"
                    : isApplied
                      ? "applied"
                      : "undone"
                const seq = String(index + 1).padStart(2, "0")
                const summary = describeEntry(entry)

                return (
                  <button
                    key={entry.id}
                    type="button"
                    className="su-tape-node"
                    data-actor={agentEdit ? "agent" : "human"}
                    data-state={state}
                    title={summary}
                    aria-label={summary}
                    onClick={() => {
                      if (playingRef.current) stopDemo()
                      void runSeek(index + 1)
                    }}
                  >
                    <div className="su-tape-node-top">
                      <span className="su-tape-seq">#{seq}</span>
                      <span
                        className="su-tape-source-pill"
                        data-actor={agentEdit ? "agent" : "human"}
                      >
                        {agentEdit
                          ? "AGENT"
                          : `HUMAN · ${formatSourceTag(entry.source)}`}
                      </span>
                    </div>

                    <div className="su-tape-control-name">{entry.label}</div>

                    <div className="su-tape-delta">
                      <span className="su-tape-prev">
                        {formatTokenValue(entry.label, entry.previous)}
                      </span>
                      <span className="su-tape-arrow" aria-hidden="true">
                        →
                      </span>
                      <span className="su-tape-next">
                        {formatTokenValue(entry.label, entry.value)}
                      </span>
                    </div>

                    {entry.reverted && (
                      <span className="su-tape-status-stamp">REVERTED</span>
                    )}
                    {!entry.reverted && !agentEdit && entries.some((item) => item.reverted) && (
                      <span className="su-tape-status-stamp" data-intact="true">
                        INTACT
                      </span>
                    )}
                  </button>
                )
              })
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
