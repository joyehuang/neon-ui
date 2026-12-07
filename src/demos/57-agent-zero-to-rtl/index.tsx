"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import {
  Popover,
  PopoverArrow,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsTab,
  TabsTabIcon,
} from "@ui-sdk/react/tabs"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react"
import { flushSync } from "react-dom"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  BASELINE_STATE,
  CHAMBER_TABS,
  createIdleReport,
  DENSITY_SPECS,
  EXPOSURE_TICKS,
  getDensitySpec,
  getTabSpec,
  PARITY_AGENT_STEPS,
  PARITY_EXPECTED_STATE,
  PARITY_SCRIPT_FINGERPRINT,
  PARITY_SCRIPT_JSON,
  type ChamberDir,
  type ChamberTabId,
  type DensityId,
  type KeyPressTrace,
  type ParityRunReport,
} from "./data"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "57-agent-zero-to-rtl",
  number: "A10",
  title: "Mirror Chamber · Zero-Provider RTL",
  subtitle:
    "Zero-provider architectural RTL mirror chamber proving native keyboard reflection, logical popover alignment, and byte-identical agent.act() execution across dir=\"ltr\" and dir=\"rtl\".",
  inspiredBy: "Braun Symmetry · Rauno · ui-sdk Native RTL",
  uiSdkBehaviors: [
    "Zero-Provider RTL",
    "Tabs",
    "Slider",
    "SegmentedControl",
    "Popover",
    "Switch",
    "createAgent",
  ],
  agentHighlight:
    "The exact same 4-step agent.act() script executes and verifies identically in dir=\"ltr\" and dir=\"rtl\" with zero React Context DirectionProviders.",
}

function PlayIcon() {
  return (
    <svg
      className="mc-btn-icon"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M2.5 1.8v8.4L10 6 2.5 1.8Z" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg
      className="mc-btn-icon"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.2" />
    </svg>
  )
}

function FlowArrowIcon() {
  return (
    <svg
      className="mc-tab-arrow"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 7h9M8 3.5 11.5 7 8 10.5" />
    </svg>
  )
}

function InspectIcon() {
  return (
    <svg
      className="mc-btn-icon"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="2.5" width="10" height="9" rx="1.5" />
      <path d="M5.5 2.5v9" />
    </svg>
  )
}

function verifyChamberDom(
  chamberEl: HTMLElement | null,
  expectedDir: ChamberDir
): boolean {
  if (!chamberEl) return false
  if (chamberEl.getAttribute("dir") !== expectedDir) return false

  const selectedTab = chamberEl
    .querySelector('[role="tab"][aria-selected="true"]')
    ?.textContent?.trim()
  const sliderInput = chamberEl.querySelector<HTMLInputElement>(
    'input[type="range"]'
  )
  const checkedSegment = chamberEl
    .querySelector('[data-slot="segmented-control-item"][data-checked]')
    ?.textContent?.trim()
  const switchEl = chamberEl.querySelector('[role="switch"]')

  return (
    selectedTab === "Typography" &&
    Number(sliderInput?.value) === PARITY_EXPECTED_STATE.exposure &&
    checkedSegment === "Editorial" &&
    switchEl?.getAttribute("aria-checked") === "true"
  )
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [dir, setDir] = useState<ChamberDir>("ltr")
  const [tab, setTab] = useState<ChamberTabId>(BASELINE_STATE.tab)
  const [exposure, setExposure] = useState<number>(BASELINE_STATE.exposure)
  const [density, setDensity] = useState<DensityId>(BASELINE_STATE.density)
  const [autoMirror, setAutoMirror] = useState<boolean>(
    BASELINE_STATE.autoMirror
  )
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false)

  const [sweepMode, setSweepMode] = useState<"idle" | "to-rtl" | "to-ltr">(
    "idle"
  )
  const [playing, setPlaying] = useState<boolean>(false)
  const [verifying, setVerifying] = useState<boolean>(false)
  const [demoPhase, setDemoPhase] = useState<string>("Ready · 0 Providers")
  const [activeKeycap, setActiveKeycap] = useState<
    "ArrowLeft" | "ArrowRight" | null
  >(null)
  const [lastTrace, setLastTrace] = useState<KeyPressTrace | null>(null)
  const [ltrReport, setLtrReport] = useState<ParityRunReport>(() =>
    createIdleReport("ltr")
  )
  const [rtlReport, setRtlReport] = useState<ParityRunReport>(() =>
    createIdleReport("rtl")
  )

  const chamberRef = useRef<HTMLElement | null>(null)
  const timersRef = useRef<Set<number>>(new Set())
  const runTokenRef = useRef<number>(0)
  const mountedRef = useRef<boolean>(true)
  const dirRef = useRef<ChamberDir>(dir)
  const pendingKeyRef = useRef<{
    key: "ArrowLeft" | "ArrowRight"
    dir: ChamberDir
    control: string
  } | null>(null)

  dirRef.current = dir

  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent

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

  const waitMs = useCallback(
    (ms: number, token: number) =>
      new Promise<boolean>((resolve) => {
        scheduleTimeout(() => {
          resolve(mountedRef.current && runTokenRef.current === token)
        }, ms)
      }),
    [scheduleTimeout]
  )

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      runTokenRef.current += 1
      clearScheduledWork()
    }
  }, [clearScheduledWork])

  const triggerSweep = useCallback(
    (nextDir: ChamberDir) => {
      setSweepMode("idle")
      scheduleTimeout(() => {
        if (!mountedRef.current) return
        setSweepMode(nextDir === "rtl" ? "to-rtl" : "to-ltr")
      }, 16)
      scheduleTimeout(() => {
        if (!mountedRef.current) return
        setSweepMode("idle")
      }, 640)
    },
    [scheduleTimeout]
  )

  const applyDirection = useCallback(
    (nextDir: ChamberDir) => {
      if (nextDir === dirRef.current) return
      flushSync(() => {
        setDir(nextDir)
      })
      triggerSweep(nextDir)
    },
    [triggerSweep]
  )

  const resetControlsOnly = useCallback(() => {
    flushSync(() => {
      setTab(BASELINE_STATE.tab)
      setExposure(BASELINE_STATE.exposure)
      setDensity(BASELINE_STATE.density)
      setAutoMirror(BASELINE_STATE.autoMirror)
      setInspectorOpen(false)
    })
  }, [])

  const stopAllRuns = useCallback(() => {
    runTokenRef.current += 1
    clearScheduledWork()
    setPlaying(false)
    setVerifying(false)
    setSweepMode("idle")
  }, [clearScheduledWork])

  const handleResetLab = useCallback(() => {
    stopAllRuns()
    flushSync(() => {
      setDir("ltr")
      setTab(BASELINE_STATE.tab)
      setExposure(BASELINE_STATE.exposure)
      setDensity(BASELINE_STATE.density)
      setAutoMirror(BASELINE_STATE.autoMirror)
      setInspectorOpen(false)
      setLtrReport(createIdleReport("ltr"))
      setRtlReport(createIdleReport("rtl"))
      setLastTrace(null)
      setActiveKeycap(null)
      setDemoPhase("Ready · 0 Providers")
    })
  }, [stopAllRuns])

  const executeSingleAxisPass = useCallback(
    async (axis: ChamberDir, token: number): Promise<boolean> => {
      if (!activeAgent || !mountedRef.current || runTokenRef.current !== token) {
        return false
      }
      const setReport = axis === "ltr" ? setLtrReport : setRtlReport

      flushSync(() => {
        setReport({
          dir: axis,
          status: "running",
          elapsedMs: null,
          stepsCompleted: 0,
          totalSteps: PARITY_AGENT_STEPS.length,
          verifiedDom: false,
          summary: `Running 4 steps in <section dir="${axis}">…`,
          scriptFingerprint: PARITY_SCRIPT_FINGERPRINT,
        })
      })

      const startedAt = performance.now()
      const result = await activeAgent.act({
        steps: [...PARITY_AGENT_STEPS],
      })
      const elapsedMs = Math.max(1, Math.round(performance.now() - startedAt))

      if (!mountedRef.current || runTokenRef.current !== token) return false

      const domOk = verifyChamberDom(chamberRef.current, axis)
      const passed = result.ok && domOk

      flushSync(() => {
        setReport({
          dir: axis,
          status: passed ? "pass" : "fail",
          elapsedMs,
          stepsCompleted: result.steps.length,
          totalSteps: PARITY_AGENT_STEPS.length,
          verifiedDom: domOk,
          summary: passed
            ? `Typography · ${PARITY_EXPECTED_STATE.exposure}% · Editorial · ON`
            : result.error?.message ?? `DOM parity mismatch in ${axis.toUpperCase()}`,
          scriptFingerprint: PARITY_SCRIPT_FINGERPRINT,
        })
      })

      return passed
    },
    [activeAgent]
  )

  const handleVerifyParity = useCallback(async () => {
    stopAllRuns()
    const token = runTokenRef.current
    setVerifying(true)
    setDemoPhase('01 · Running agent.act() in dir="ltr"')
    setLtrReport(createIdleReport("ltr"))
    setRtlReport(createIdleReport("rtl"))

    flushSync(() => {
      setDir("ltr")
    })
    resetControlsOnly()

    const ltrOk = await executeSingleAxisPass("ltr", token)
    if (!ltrOk || !(await waitMs(180, token))) {
      if (mountedRef.current && runTokenRef.current === token) {
        setVerifying(false)
      }
      return
    }

    setDemoPhase('02 · Flipping <section dir="rtl"> · Resetting Baseline')
    applyDirection("rtl")
    resetControlsOnly()

    if (!(await waitMs(160, token))) return

    setDemoPhase('03 · Running Identical agent.act() in dir="rtl"')
    const rtlOk = await executeSingleAxisPass("rtl", token)
    if (!mountedRef.current || runTokenRef.current !== token) return

    setVerifying(false)
    setDemoPhase(
      ltrOk && rtlOk
        ? "Parity Verified · 0 Providers"
        : "Parity check reported a mismatch"
    )
  }, [
    applyDirection,
    executeSingleAxisPass,
    resetControlsOnly,
    stopAllRuns,
    waitMs,
  ])

  const handlePlayDemo = useCallback(async () => {
    if (playing) {
      stopAllRuns()
      setInspectorOpen(false)
      setDemoPhase("Stopped")
      return
    }

    stopAllRuns()
    const token = runTokenRef.current
    setPlaying(true)
    setLtrReport(createIdleReport("ltr"))
    setRtlReport(createIdleReport("rtl"))
    setDemoPhase('01 · Baseline in <section dir="ltr">')

    flushSync(() => {
      setDir("ltr")
    })
    resetControlsOnly()

    if (!(await waitMs(380, token))) return

    setDemoPhase("02 · agent.act() Pass in LTR")
    await executeSingleAxisPass("ltr", token)

    if (!(await waitMs(1450, token))) return

    setDemoPhase('03 · LTR Inspector · align="start" (Left Edge)')
    setInspectorOpen(true)

    if (!(await waitMs(1300, token))) return

    setInspectorOpen(false)
    setDemoPhase('04 · Optical Mirror Sweep → dir="rtl"')
    applyDirection("rtl")

    if (!(await waitMs(1100, token))) return

    setDemoPhase("05 · Reset Baseline Inside RTL")
    resetControlsOnly()

    if (!(await waitMs(800, token))) return

    setDemoPhase("06 · Identical agent.act() Pass in RTL")
    await executeSingleAxisPass("rtl", token)

    if (!(await waitMs(1350, token))) return

    setDemoPhase('07 · RTL Inspector · align="start" (Right Edge)')
    setInspectorOpen(true)

    if (!(await waitMs(1150, token))) return

    setInspectorOpen(false)
    setDemoPhase("08 · Parity Verified · 0 Providers")

    if (!(await waitMs(850, token))) return

    if (mountedRef.current && runTokenRef.current === token) {
      setPlaying(false)
    }
  }, [
    applyDirection,
    executeSingleAxisPass,
    playing,
    resetControlsOnly,
    stopAllRuns,
    waitMs,
  ])

  const handleChamberKeyDownCapture = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
      const key = event.key
      const currentDir = dirRef.current
      const target = event.target as HTMLElement | null
      let control = "Chamber"
      if (target?.closest('[data-slot="tabs"]')) control = "Tabs"
      else if (target?.closest('[data-slot="slider"]')) control = "Slider"
      else if (target?.closest('[data-slot="segmented-control"]'))
        control = "SegmentedControl"

      const isNext =
        (currentDir === "ltr" && key === "ArrowRight") ||
        (currentDir === "rtl" && key === "ArrowLeft")
      const semantic: "Next (+)" | "Prev (−)" = isNext ? "Next (+)" : "Prev (−)"

      pendingKeyRef.current = { key, dir: currentDir, control }
      setActiveKeycap(key)
      setLastTrace({
        key,
        dir: currentDir,
        control,
        semantic,
        detail: `${control} · ${key} → ${semantic}`,
      })

      scheduleTimeout(() => {
        if (mountedRef.current) {
          setActiveKeycap(null)
        }
      }, 420)
    },
    [scheduleTimeout]
  )

  const recordOutcome = useCallback((control: string, outcome: string) => {
    const pending = pendingKeyRef.current
    if (!pending || pending.control !== control) return
    pendingKeyRef.current = null
    const isNext =
      (pending.dir === "ltr" && pending.key === "ArrowRight") ||
      (pending.dir === "rtl" && pending.key === "ArrowLeft")
    setLastTrace({
      key: pending.key,
      dir: pending.dir,
      control,
      semantic: isNext ? "Next (+)" : "Prev (−)",
      detail: `${control} → ${outcome}`,
    })
  }, [])

  const tabSpec = useMemo(() => getTabSpec(tab), [tab])
  const densitySpec = useMemo(() => getDensitySpec(density), [density])
  const parityVerified =
    ltrReport.status === "pass" &&
    rtlReport.status === "pass" &&
    ltrReport.verifiedDom &&
    rtlReport.verifiedDom

  const arrowLeftRole = dir === "ltr" ? "Prev (−)" : "Next (+)"
  const arrowRightRole = dir === "ltr" ? "Next (+)" : "Prev (−)"
  const inspectorEdgeLabel =
    dir === "ltr" ? "Left Edge Anchored" : "Right Edge Anchored"

  return (
    <div className="demo-zero-to-rtl" data-dir={dir}>
      <div className="mc-shell">
        <header className="mc-mirror-bar">
          <div className="mc-bar-brand">
            <span className="mc-spec-code">A10</span>
            <h1 className="mc-bar-title">Mirror Chamber</h1>
            <span className="mc-attr-badge" data-dir={dir}>
              {`<section dir="${dir}">`}
            </span>
          </div>

          <Button
            className="mc-axis-btn"
            data-dir={dir}
            onClick={() => {
              stopAllRuns()
              applyDirection(dir === "ltr" ? "rtl" : "ltr")
            }}
          >
            <span className="mc-axis-label">Mirror Axis</span>
            <span className="mc-axis-track">
              <span
                className="mc-axis-side"
                data-active={dir === "ltr" ? "" : undefined}
              >
                LTR
              </span>
              <span className="mc-axis-arrows" aria-hidden="true">
                ⇄
              </span>
              <span
                className="mc-axis-side"
                data-active={dir === "rtl" ? "" : undefined}
              >
                RTL
              </span>
            </span>
            <span className="mc-axis-zero">ZERO PROVIDERS</span>
          </Button>

          <div className="mc-bar-actions">
            <span className="mc-phase-pill" data-active={playing || verifying ? "" : undefined}>
              {demoPhase}
            </span>
            <Button
              className="mc-play-btn"
              data-playing={playing ? "" : undefined}
              onClick={() => {
                void handlePlayDemo()
              }}
            >
              {playing ? <StopIcon /> : <PlayIcon />}
              {playing ? "Stop Demo" : "Play Demo"}
            </Button>
            <Button className="mc-reset-btn" onClick={handleResetLab}>
              Reset Lab
            </Button>
          </div>
        </header>

        <section
          ref={chamberRef}
          className="mc-chamber"
          aria-label="Zero-Provider RTL Mirror Chamber"
          dir={dir}
          data-dir={dir}
          data-sweep={sweepMode}
          onKeyDownCapture={handleChamberKeyDownCapture}
        >
          <div className="mc-sweep-beam" aria-hidden="true" />
          <div className="mc-axis-hairline" aria-hidden="true" />

          <div className="mc-chamber-head">
            <div className="mc-chamber-identity">
              <span className="mc-chamber-dot" aria-hidden="true" />
              <span className="mc-chamber-eyebrow" dir="ltr">
                NATIVE DOM MIRROR CHAMBER
              </span>
              <span className="mc-chamber-chip" dir="ltr">
                0 Context Providers
              </span>
            </div>
            <div className="mc-chamber-metrics">
              <span className="mc-metric-tag" dir="ltr">
                dir=&quot;{dir}&quot;
              </span>
              <span
                className="mc-metric-tag"
                dir="ltr"
                data-tone={dir === "rtl" ? "accent" : "neutral"}
              >
                {dir === "ltr" ? "Inline Start: Left" : "Inline Start: Right"}
              </span>
            </div>
          </div>

          <div className="mc-chamber-grid">
            <div className="mc-column">
              <div className="mc-module mc-module-tabs">
                <div className="mc-module-head">
                  <span className="mc-module-index">
                    <bdi dir="ltr">01</bdi>
                  </span>
                  <span className="mc-module-name">
                    <bdi dir="ltr">Tabs · Sliding Indicator</bdi>
                  </span>
                  <span className="mc-module-hint">
                    <bdi dir="ltr">
                      {dir === "ltr" ? "→ Next · ← Prev" : "← Next · → Prev"}
                    </bdi>
                  </span>
                </div>

                <Tabs
                  className="mc-tabs"
                  value={tab}
                  onValueChange={(next, details) => {
                    if (!next) return
                    const typed = next as ChamberTabId
                    if (details.source === "agent") {
                      flushSync(() => setTab(typed))
                    } else {
                      setTab(typed)
                    }
                    recordOutcome("Tabs", getTabSpec(typed).label)
                  }}
                >
                  <TabsList className="mc-tabs-list" aria-label="Chamber View">
                    {CHAMBER_TABS.map((item) => (
                      <TabsTab
                        key={item.value}
                        value={item.value}
                        className="mc-tabs-tab"
                      >
                        <TabsTabIcon mirror className="mc-tabs-icon">
                          <FlowArrowIcon />
                        </TabsTabIcon>
                        {item.label}
                      </TabsTab>
                    ))}
                    <TabsIndicator key={dir} className="mc-tabs-indicator" />
                  </TabsList>

                  {CHAMBER_TABS.map((item) => (
                    <TabsPanel
                      key={item.value}
                      value={item.value}
                      className="mc-tabs-panel"
                    >
                      <div className="mc-panel-headline-row">
                        <span className="mc-panel-headline">
                          {dir === "rtl" ? item.rtlHeadline : item.headline}
                        </span>
                        <span className="mc-panel-code" dir="ltr">
                          {item.code}
                        </span>
                      </div>
                      <p className="mc-panel-summary">
                        <bdi dir="ltr">{item.summary}</bdi>
                      </p>
                      <div className="mc-token-strip">
                        {item.tokens.map((token) => (
                          <div key={token.key} className="mc-token-cell">
                            <span className="mc-token-key">
                              <bdi dir="ltr">{token.key}</bdi>
                            </span>
                            <span className="mc-token-val">
                              <bdi dir="ltr">
                                {dir === "rtl" ? token.rtl : token.ltr}
                              </bdi>
                            </span>
                          </div>
                        ))}
                      </div>
                    </TabsPanel>
                  ))}
                </Tabs>
              </div>

              <div className="mc-module mc-module-slider">
                <div className="mc-module-head">
                  <span className="mc-module-index">
                    <bdi dir="ltr">02</bdi>
                  </span>
                  <span className="mc-module-name">
                    <bdi dir="ltr">Slider · Mirrored Track &amp; Step</bdi>
                  </span>
                  <span className="mc-module-hint">
                    <bdi dir="ltr">
                      {dir === "ltr" ? "→ +5 · ← −5" : "← +5 · → −5"}
                    </bdi>
                  </span>
                </div>

                <Field className="mc-slider-field">
                  <Slider
                    className="mc-slider"
                    value={exposure}
                    min={0}
                    max={100}
                    step={5}
                    onValueChange={(next, details) => {
                      if (typeof next !== "number") return
                      if (details.source === "agent") {
                        flushSync(() => setExposure(next))
                      } else {
                        setExposure(next)
                      }
                      recordOutcome("Slider", `${next}%`)
                    }}
                  >
                    <div className="mc-slider-row">
                      <FieldLabel className="mc-field-label">
                        <bdi dir="ltr">Spatial Exposure</bdi>
                      </FieldLabel>
                      <SliderValue className="mc-slider-value">
                        {(state) => <bdi dir="ltr">{`${state.text}%`}</bdi>}
                      </SliderValue>
                    </div>
                    <SliderControl className="mc-slider-control">
                      <SliderTrack className="mc-slider-track">
                        <SliderIndicator className="mc-slider-indicator" />
                        <SliderThumb className="mc-slider-thumb" />
                      </SliderTrack>
                    </SliderControl>
                  </Slider>
                </Field>

                <div className="mc-tick-ruler" aria-hidden="true">
                  {EXPOSURE_TICKS.map((tick) => (
                    <span
                      key={tick}
                      className="mc-tick"
                      dir="ltr"
                      data-active={exposure >= tick ? "" : undefined}
                    >
                      {tick}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mc-column">
              <div className="mc-module mc-module-segmented">
                <div className="mc-module-head">
                  <span className="mc-module-index">
                    <bdi dir="ltr">03</bdi>
                  </span>
                  <span className="mc-module-name">
                    <bdi dir="ltr">SegmentedControl · Sliding Pill</bdi>
                  </span>
                  <span className="mc-module-hint">
                    <bdi dir="ltr">{densitySpec.rhythm}</bdi>
                  </span>
                </div>

                <Field className="mc-seg-field">
                  <div className="mc-seg-head">
                    <FieldLabel className="mc-field-label">
                      <bdi dir="ltr">Layout Rhythm</bdi>
                    </FieldLabel>
                    <span className="mc-seg-meta" dir="ltr">
                      {densitySpec.columns} · {densitySpec.gutter}
                    </span>
                  </div>
                  <SegmentedControl
                    className="mc-seg-control"
                    value={density}
                    onValueChange={(next, details) => {
                      if (!next) return
                      const typed = next as DensityId
                      if (details.source === "agent") {
                        flushSync(() => setDensity(typed))
                      } else {
                        setDensity(typed)
                      }
                      recordOutcome(
                        "SegmentedControl",
                        getDensitySpec(typed).label
                      )
                    }}
                  >
                    <SegmentedControlIndicator
                      key={dir}
                      className="mc-seg-indicator"
                    />
                    {DENSITY_SPECS.map((item) => (
                      <SegmentedControlItem
                        key={item.value}
                        value={item.value}
                        className="mc-seg-item"
                      >
                        {item.label}
                      </SegmentedControlItem>
                    ))}
                  </SegmentedControl>
                </Field>

                <div
                  className="mc-rhythm-preview"
                  data-density={density}
                  aria-hidden="true"
                >
                  <div className="mc-rhythm-bar mc-rhythm-bar-lead">
                    <span dir="ltr">01</span>
                    <span dir="ltr">START</span>
                  </div>
                  <div className="mc-rhythm-bar">
                    <span dir="ltr">02</span>
                    <span dir="ltr">AXIS</span>
                  </div>
                  <div className="mc-rhythm-bar">
                    <span dir="ltr">03</span>
                    <span dir="ltr">END</span>
                  </div>
                </div>
              </div>

              <div className="mc-module mc-module-controls">
                <div className="mc-module-head">
                  <span className="mc-module-index">
                    <bdi dir="ltr">04</bdi>
                  </span>
                  <span className="mc-module-name">
                    <bdi dir="ltr">Switch + Popover · Logical Edge</bdi>
                  </span>
                  <span className="mc-module-hint">
                    <bdi dir="ltr">{inspectorEdgeLabel}</bdi>
                  </span>
                </div>

                <Field className="mc-switch-field">
                  <div className="mc-switch-copy">
                    <FieldLabel className="mc-field-label">
                      <bdi dir="ltr">Auto-Mirror Layout</bdi>
                    </FieldLabel>
                    <span className="mc-switch-sub">
                      <bdi dir="ltr">
                        {autoMirror
                          ? `Thumb locked inside ${dir.toUpperCase()} end rail`
                          : `Thumb parked at ${dir.toUpperCase()} start rail`}
                      </bdi>
                    </span>
                  </div>
                  <div className="mc-switch-end">
                    <span className="mc-switch-state" dir="ltr">
                      {autoMirror ? "ON" : "OFF"}
                    </span>
                    <Switch
                      className="mc-switch"
                      checked={autoMirror}
                      onCheckedChange={(next, details) => {
                        if (details.source === "agent") {
                          flushSync(() => setAutoMirror(next))
                        } else {
                          setAutoMirror(next)
                        }
                      }}
                    >
                      <SwitchThumb className="mc-switch-thumb" />
                    </Switch>
                  </div>
                </Field>

                <div className="mc-popover-row">
                  <div className="mc-popover-copy">
                    <span className="mc-popover-label">
                      <bdi dir="ltr">Popover align=&quot;start&quot;</bdi>
                    </span>
                    <span className="mc-popover-sub">
                      <bdi dir="ltr">
                        {dir === "ltr"
                          ? "Anchors to trigger left edge in LTR"
                          : "Flips automatically to trigger right edge in RTL"}
                      </bdi>
                    </span>
                  </div>

                  <Popover
                    open={inspectorOpen}
                    onOpenChange={(next) => setInspectorOpen(next)}
                  >
                    <PopoverTrigger className="mc-popover-trigger">
                      <InspectIcon />
                      Inspector
                    </PopoverTrigger>
                    <PopoverContent
                      className="mc-popover-content"
                      side="bottom"
                      align="start"
                      sideOffset={8}
                    >
                      <PopoverArrow className="mc-popover-arrow" />
                      <div className="mc-pop-head">
                        <PopoverTitle className="mc-pop-title">
                          Inspector
                        </PopoverTitle>
                        <span className="mc-pop-badge" dir="ltr">
                          dir=&quot;{dir}&quot;
                        </span>
                      </div>
                      <PopoverDescription className="mc-pop-desc">
                        <bdi dir="ltr">
                          side=&quot;bottom&quot; align=&quot;start&quot; →{" "}
                          {inspectorEdgeLabel} with 0 DirectionProviders.
                        </bdi>
                      </PopoverDescription>
                      <dl className="mc-pop-grid">
                        <div>
                          <dt>
                            <bdi dir="ltr">View</bdi>
                          </dt>
                          <dd>
                            <bdi dir="ltr">{tabSpec.label}</bdi>
                          </dd>
                        </div>
                        <div>
                          <dt>
                            <bdi dir="ltr">Exposure</bdi>
                          </dt>
                          <dd>
                            <bdi dir="ltr">{exposure}%</bdi>
                          </dd>
                        </div>
                        <div>
                          <dt>
                            <bdi dir="ltr">Rhythm</bdi>
                          </dt>
                          <dd>
                            <bdi dir="ltr">{densitySpec.label}</bdi>
                          </dd>
                        </div>
                        <div>
                          <dt>
                            <bdi dir="ltr">Auto-Mirror</bdi>
                          </dt>
                          <dd>
                            <bdi dir="ltr">{autoMirror ? "ON" : "OFF"}</bdi>
                          </dd>
                        </div>
                      </dl>
                      <div className="mc-pop-footer">
                        <PopoverClose className="mc-pop-close">
                          Close Inspector
                        </PopoverClose>
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          className="mc-proof-deck"
          aria-label="Live Agent and Keyboard Parity Proof Deck"
        >
          <div className="mc-key-panel">
            <div className="mc-deck-head">
              <div>
                <span className="mc-deck-eyebrow">KEYBOARD MIRROR TELEMETRY</span>
                <h2 className="mc-deck-title">Live Key-Direction Visualizer</h2>
              </div>
              <span className="mc-dir-pill" data-dir={dir}>
                ACTIVE: {dir.toUpperCase()}
              </span>
            </div>

            <div className="mc-keycap-stage">
              <div
                className="mc-keycap-card"
                data-role={arrowLeftRole === "Next (+)" ? "next" : "prev"}
                data-flash={activeKeycap === "ArrowLeft" ? "" : undefined}
              >
                <div className="mc-keycap-top">
                  <kbd className="mc-kbd">← ArrowLeft</kbd>
                  <span
                    className="mc-semantic-pill"
                    data-role={arrowLeftRole === "Next (+)" ? "next" : "prev"}
                  >
                    {arrowLeftRole}
                  </span>
                </div>
                <p className="mc-keycap-note">
                  {dir === "ltr"
                    ? "Retreats Tabs & Segmented, steps Slider −5"
                    : "Mirrored: Advances Tabs & Segmented, steps Slider +5"}
                </p>
              </div>

              <div
                className="mc-keycap-card"
                data-role={arrowRightRole === "Next (+)" ? "next" : "prev"}
                data-flash={activeKeycap === "ArrowRight" ? "" : undefined}
              >
                <div className="mc-keycap-top">
                  <kbd className="mc-kbd">ArrowRight →</kbd>
                  <span
                    className="mc-semantic-pill"
                    data-role={arrowRightRole === "Next (+)" ? "next" : "prev"}
                  >
                    {arrowRightRole}
                  </span>
                </div>
                <p className="mc-keycap-note">
                  {dir === "ltr"
                    ? "Advances Tabs & Segmented, steps Slider +5"
                    : "Mirrored: Retreats Tabs & Segmented, steps Slider −5"}
                </p>
              </div>
            </div>

            <div className="mc-trace-bar">
              <span className="mc-trace-label">LIVE TRACE</span>
              <span className="mc-trace-text">
                {lastTrace
                  ? `[${lastTrace.dir.toUpperCase()}] ${lastTrace.key} (${lastTrace.semantic}) · ${lastTrace.detail}`
                  : "Focus any control above and press ← or →"}
              </span>
            </div>
          </div>

          <div className="mc-agent-panel">
            <div className="mc-deck-head">
              <div>
                <span className="mc-deck-eyebrow">AGENT BRIDGE PARITY LAB</span>
                <h2 className="mc-deck-title">
                  Byte-Identical Script · Both Axes
                </h2>
              </div>
              <Button
                className="mc-verify-btn"
                data-verifying={verifying ? "" : undefined}
                onClick={() => {
                  void handleVerifyParity()
                }}
              >
                Verify Agent Parity (LTR + RTL)
              </Button>
            </div>

            <div className="mc-parity-body">
              <pre className="mc-script-box" aria-label="Canonical agent script">
                <code>{PARITY_SCRIPT_JSON}</code>
              </pre>

              <div className="mc-runs-stack">
                <div className="mc-run-card" data-status={ltrReport.status}>
                  <div className="mc-run-head">
                    <span className="mc-run-axis">LTR · dir=&quot;ltr&quot;</span>
                    <span className="mc-run-status" data-status={ltrReport.status}>
                      {ltrReport.status.toUpperCase()}
                    </span>
                  </div>
                  <p className="mc-run-summary">{ltrReport.summary}</p>
                  <div className="mc-run-meta">
                    <span>
                      {ltrReport.stepsCompleted}/{ltrReport.totalSteps} steps
                    </span>
                    <span>
                      {ltrReport.elapsedMs !== null
                        ? `${ltrReport.elapsedMs}ms`
                        : "—"}
                    </span>
                  </div>
                </div>

                <div className="mc-run-card" data-status={rtlReport.status}>
                  <div className="mc-run-head">
                    <span className="mc-run-axis">RTL · dir=&quot;rtl&quot;</span>
                    <span className="mc-run-status" data-status={rtlReport.status}>
                      {rtlReport.status.toUpperCase()}
                    </span>
                  </div>
                  <p className="mc-run-summary">{rtlReport.summary}</p>
                  <div className="mc-run-meta">
                    <span>
                      {rtlReport.stepsCompleted}/{rtlReport.totalSteps} steps
                    </span>
                    <span>
                      {rtlReport.elapsedMs !== null
                        ? `${rtlReport.elapsedMs}ms`
                        : "—"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div
              className="mc-parity-banner"
              data-verified={parityVerified ? "" : undefined}
              role="status"
              aria-live="polite"
            >
              <span className="mc-banner-dot" aria-hidden="true" />
              <span className="mc-banner-text">
                {parityVerified
                  ? "100% LTR + RTL PARITY VERIFIED · 0 PROVIDERS"
                  : `READY TO VERIFY · ${PARITY_SCRIPT_FINGERPRINT}`}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
