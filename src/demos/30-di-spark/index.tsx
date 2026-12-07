"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { useEffect, useId, useState } from "react"
import {
  buildMiniSparkline,
  buildSparklineGeometry,
  computeRegionSummaries,
  DEFAULT_SCRUB_INDEX,
  DEMO_STAGES,
  formatMetricValue,
  getCompactReadout,
  getMetricSpec,
  getMetricValue,
  getSampleLevel,
  getStatusLabel,
  getStatusTone,
  METRIC_SPECS,
  PLOT_HEIGHT,
  PLOT_WIDTH,
  SAMPLE_COUNT,
  samplePoint,
  SPIKE_PEAK_INDEX,
  type DemoStepId,
  type TelemetryMetric,
} from "./data"
import {
  SparkIslandOscilloscope,
  SparkIslandPill,
  SparkIslandRoot,
  SparkIslandShell,
} from "./parts"
import { createSparkIslandController } from "./spark-island"
import "./styles.css"

export const meta = {
  id: "30-di-spark",
  number: "I08",
  title: "Dynamic Island · Telemetry Spark",
  subtitle:
    "Live pulsing Vercel/Linear telemetry Dynamic Island showing a real-time p99 heartbeat sparkline in compact mode, expanding into a scrubbable 32-point latency oscilloscope with precision hairline crosshair and spike injection.",
  inspiredBy: "Vercel Observability · Linear · Dynamic Island",
  uiSdkBehaviors: [
    "definePrimitive (spark-island)",
    "SegmentedControl",
    "Button",
    "createAgent",
  ],
  agentHighlight:
    "In 1 agent.act() sequence, inject a 284ms spike, expand the oscilloscope, scrub directly onto peak sample #23, correlate Error Rate, and mitigate back to healthy p99 42ms.",
} as const

function ChevronDownIcon() {
  return (
    <svg
      className="sk-pill-chevron"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4.25 6.25 8 10l3.75-3.75" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4.2 4.2 11.8 11.8M11.8 4.2 4.2 11.8" />
    </svg>
  )
}

function stageOrder(step: DemoStepId): number {
  const idx = DEMO_STAGES.findIndex((item) => item.id === step)
  return idx
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [controller] = useState(() => createSparkIslandController())
  const [phaseShift, setPhaseShift] = useState(0)
  const [agentBusy, setAgentBusy] = useState(false)
  const gradientId = useId()

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPhaseShift((prev) => (prev + 1) % SAMPLE_COUNT)
    }, 650)
    return () => window.clearInterval(timer)
  }, [])

  const handleAgentInspect = async () => {
    if (agentBusy) return
    setAgentBusy(true)
    try {
      await agent.act({
        steps: [
          { ref: "Telemetry Spark Island", action: "injectSpike", args: [] },
          { ref: "Telemetry Spark Island", action: "setExpanded", args: [true] },
          {
            ref: "Telemetry Spark Island",
            action: "scrubIndex",
            args: [SPIKE_PEAK_INDEX],
          },
        ],
      })
    } finally {
      setAgentBusy(false)
    }
  }

  return (
    <div className="demo-di-spark">
      <SparkIslandRoot
        aria-label="Telemetry Spark Island"
        className="sk-stage"
        controller={controller}
        defaultExpanded={false}
        defaultMetric="latency"
        defaultScrubIndex={DEFAULT_SCRUB_INDEX}
        defaultSpiked={false}
        defaultDemoPlaying={false}
      >
        {(island) => {
          const compact = getCompactReadout(
            island.samples,
            island.metric,
            island.spiked
          )
          const metricSpec = getMetricSpec(island.metric)
          const geometry = buildSparklineGeometry(island.samples, island.metric)
          const mini = buildMiniSparkline(
            island.samples,
            island.metric,
            phaseShift
          )
          const activeSample = island.activeSample
          const activeMetricValue = formatMetricValue(
            getMetricValue(activeSample, island.metric),
            island.metric
          )
          const activeLevel = island.activeLevel
          const headerLevel = island.expanded ? activeLevel : compact.level
          const statusTone = getStatusTone(activeSample.httpStatus)
          const regions = computeRegionSummaries(island.samples)
          const currentStageIdx = stageOrder(island.demoStep)
          const areaFillId = `${gradientId}-${island.spiked ? "spike" : "nominal"}`

          return (
            <>
              <header className="sk-topbar">
                <div className="sk-heading-block">
                  <p className="sk-eyebrow">I08 · Edge Telemetry Oscilloscope</p>
                  <p className="sk-subcopy">
                    Hover or drag across the 32-sample sparkline to lock the
                    crosshair onto millisecond traces.
                  </p>
                </div>

                <div className="sk-status-strip">
                  <span
                    className="sk-env-chip"
                    data-level={island.spiked ? "critical" : "nominal"}
                  >
                    <span
                      className="sk-live-dot"
                      data-level={island.spiked ? "critical" : "nominal"}
                      aria-hidden="true"
                    />
                    {island.spiked
                      ? "INCIDENT · fra1 284ms"
                      : "NOMINAL · iad1 / fra1"}
                  </span>
                  <span className="sk-env-chip">
                    {SAMPLE_COUNT} samples · 1s window
                  </span>
                </div>
              </header>

              <section
                className="sk-hero-bay"
                aria-label="Dynamic Island Telemetry Stage"
              >
                <div className="sk-island-anchor">
                  <SparkIslandShell className="sk-island">
                    {!island.expanded ? (
                      <SparkIslandPill
                        className="sk-pill"
                        aria-label="Expand Telemetry Oscilloscope"
                      >
                        <span className="sk-pill-left">
                          <span
                            className="sk-live-dot"
                            data-level={compact.level}
                            aria-hidden="true"
                          />
                          <span className="sk-pill-readout">
                            <span className="sk-pill-prefix">
                              {compact.prefix}
                            </span>
                            <span
                              className="sk-pill-value"
                              data-level={compact.level}
                            >
                              {compact.value}
                            </span>
                          </span>
                        </span>

                        <span className="sk-pill-right">
                          <svg
                            className="sk-mini-svg"
                            viewBox="0 0 82 22"
                            aria-hidden="true"
                          >
                            <path
                              className="sk-mini-path"
                              data-level={compact.level}
                              d={mini.linePath}
                            />
                            <circle
                              className="sk-mini-tip"
                              data-level={compact.level}
                              cx={mini.tipX}
                              cy={mini.tipY}
                              r="2.2"
                            />
                          </svg>
                          <ChevronDownIcon />
                        </span>
                      </SparkIslandPill>
                    ) : (
                      <div className="sk-expanded-body">
                        <div className="sk-exp-head">
                          <div className="sk-exp-title-group">
                            <span
                              className="sk-live-dot"
                              data-level={headerLevel}
                              aria-hidden="true"
                            />
                            <span className="sk-exp-metric-readout">
                              <span className="sk-exp-prefix">
                                {metricSpec.shortLabel}
                              </span>
                              <span
                                className="sk-exp-value"
                                data-level={activeLevel}
                              >
                                {activeMetricValue}
                              </span>
                            </span>
                            <span
                              className="sk-exp-badge"
                              data-level={activeLevel}
                            >
                              {activeLevel === "critical"
                                ? "SPIKE"
                                : activeLevel === "elevated"
                                  ? "ELEVATED"
                                  : "NOMINAL"}
                            </span>
                          </div>

                          <div className="sk-exp-head-right">
                            <SegmentedControl
                              className="sk-metric-switcher"
                              aria-label="Telemetry Metric"
                              value={island.metric}
                              onValueChange={(next) => {
                                if (next) {
                                  controller.setMetric(
                                    next as TelemetryMetric,
                                    { reason: "metric-select" }
                                  )
                                }
                              }}
                            >
                              <SegmentedControlIndicator className="sk-metric-indicator" />
                              {METRIC_SPECS.map((spec) => (
                                <SegmentedControlItem
                                  key={spec.value}
                                  value={spec.value}
                                  className="sk-metric-item"
                                >
                                  {spec.label}
                                </SegmentedControlItem>
                              ))}
                            </SegmentedControl>

                            <Button
                              className="sk-collapse-btn"
                              aria-label="Collapse Oscilloscope"
                              onClick={() =>
                                controller.setExpanded(false, {
                                  reason: "trigger-press",
                                })
                              }
                            >
                              <CloseIcon />
                            </Button>
                          </div>
                        </div>

                        <SparkIslandOscilloscope
                          className="sk-oscilloscope"
                          aria-label="Latency Oscilloscope Scrubber"
                        >
                          <span className="sk-threshold-tag">
                            {metricSpec.thresholdLabel}
                          </span>

                          <svg
                            className="sk-scope-svg"
                            viewBox={`0 0 ${PLOT_WIDTH} ${PLOT_HEIGHT}`}
                            preserveAspectRatio="none"
                            aria-hidden="true"
                          >
                            <defs>
                              <linearGradient
                                id={areaFillId}
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                              >
                                <stop
                                  offset="0%"
                                  stopColor={
                                    island.spiked ? "#f59e0b" : "#10b981"
                                  }
                                  stopOpacity={island.spiked ? "0.24" : "0.18"}
                                />
                                <stop
                                  offset="100%"
                                  stopColor="#000000"
                                  stopOpacity="0"
                                />
                              </linearGradient>
                            </defs>

                            <line
                              className="sk-grid-line"
                              x1="0"
                              y1="25"
                              x2={PLOT_WIDTH}
                              y2="25"
                              vectorEffect="non-scaling-stroke"
                            />
                            <line
                              className="sk-grid-line"
                              x1="0"
                              y1="50"
                              x2={PLOT_WIDTH}
                              y2="50"
                              vectorEffect="non-scaling-stroke"
                            />
                            <line
                              className="sk-grid-line"
                              x1="0"
                              y1="75"
                              x2={PLOT_WIDTH}
                              y2="75"
                              vectorEffect="non-scaling-stroke"
                            />
                            <line
                              className="sk-threshold-line"
                              x1="0"
                              y1={geometry.thresholdY}
                              x2={PLOT_WIDTH}
                              y2={geometry.thresholdY}
                              vectorEffect="non-scaling-stroke"
                            />

                            <path
                              className="sk-area-fill"
                              d={geometry.areaPath}
                              fill={`url(#${areaFillId})`}
                            />
                            <path
                              className="sk-curve-emerald"
                              d={geometry.linePath}
                              vectorEffect="non-scaling-stroke"
                            />
                            <path
                              className="sk-curve-base"
                              d={geometry.linePath}
                              vectorEffect="non-scaling-stroke"
                            />

                            {geometry.warningPaths.map((seg) => (
                              <path
                                key={`warn-${seg}`}
                                className="sk-curve-warning"
                                d={seg}
                                vectorEffect="non-scaling-stroke"
                              />
                            ))}
                            {geometry.criticalPaths.map((seg) => (
                              <path
                                key={`crit-${seg}`}
                                className="sk-curve-critical"
                                d={seg}
                                vectorEffect="non-scaling-stroke"
                              />
                            ))}

                            {geometry.anomalyIndices.map((sampleIdx) => {
                              const pt = samplePoint(
                                island.samples,
                                sampleIdx,
                                island.metric
                              )
                              const lvl = getSampleLevel(
                                island.samples[sampleIdx],
                                island.metric
                              )
                              return (
                                <circle
                                  key={`anom-${island.samples[sampleIdx].id}`}
                                  cx={pt.x}
                                  cy={pt.y}
                                  r={lvl === "critical" ? "3" : "2.2"}
                                  fill={
                                    lvl === "critical" ? "#ef4444" : "#f59e0b"
                                  }
                                />
                              )
                            })}
                          </svg>

                          <div
                            className="sk-crosshair-layer"
                            aria-hidden="true"
                          >
                            <div className="sk-crosshair-line" />
                            <div className="sk-crosshair-dot" />
                            <span className="sk-crosshair-tag">
                              #{String(activeSample.index + 1).padStart(2, "0")}{" "}
                              · {activeMetricValue}
                            </span>
                          </div>
                        </SparkIslandOscilloscope>

                        <div
                          className="sk-inspector-bar"
                          role="status"
                          aria-label="Scrubbed Sample Telemetry"
                        >
                          <div className="sk-insp-cell">
                            <span className="sk-insp-key">TIMESTAMP</span>
                            <span className="sk-insp-val">
                              {activeSample.timestamp}
                            </span>
                          </div>
                          <div className="sk-insp-cell">
                            <span className="sk-insp-key">p50 / p99</span>
                            <span
                              className="sk-insp-val"
                              data-level={getSampleLevel(
                                activeSample,
                                "latency"
                              )}
                            >
                              {activeSample.p50Ms}ms / {activeSample.p99Ms}ms
                            </span>
                          </div>
                          <div className="sk-insp-cell">
                            <span className="sk-insp-key">REGION</span>
                            <span className="sk-insp-val">
                              {activeSample.region}
                            </span>
                          </div>
                          <div className="sk-insp-cell">
                            <span className="sk-insp-key">HTTP</span>
                            <span
                              className="sk-insp-val"
                              data-status-tone={statusTone}
                            >
                              {getStatusLabel(activeSample.httpStatus)}
                            </span>
                          </div>
                        </div>

                        <div className="sk-exp-foot">
                          <div className="sk-exp-actions">
                            <Button
                              className="sk-island-btn"
                              data-tone="amber"
                              onClick={() =>
                                controller.injectSpike({
                                  reason: "inject-spike",
                                })
                              }
                            >
                              Inject Spike
                            </Button>
                            <Button
                              className="sk-island-btn"
                              data-tone="emerald"
                              disabled={!island.spiked}
                              focusableWhenDisabled
                              onClick={() =>
                                controller.mitigate({ reason: "mitigate" })
                              }
                            >
                              Mitigate
                            </Button>
                          </div>

                          <span className="sk-exp-hint">
                            {activeSample.route} · ←/→ scrub
                          </span>
                        </div>
                      </div>
                    )}
                  </SparkIslandShell>
                </div>

                <div className="sk-dock-row">
                  <Button
                    className="sk-demo-btn"
                    data-playing={island.demoPlaying ? "" : undefined}
                    onClick={() => {
                      if (island.demoPlaying) {
                        controller.stopDemo({ reason: "demo-stop" })
                      } else {
                        controller.playDemo({ reason: "demo-play" })
                      }
                    }}
                  >
                    <span aria-hidden="true">
                      {island.demoPlaying ? "■" : "▶"}
                    </span>
                    {island.demoPlaying ? "Stop" : "Play Demo"}
                  </Button>

                  <Button
                    className="sk-dock-btn"
                    onClick={() =>
                      controller.toggleExpanded({ reason: "trigger-press" })
                    }
                  >
                    {island.expanded ? "Compact Mode" : "Open Oscilloscope"}
                  </Button>

                  {!island.expanded ? (
                    <>
                      <Button
                        className="sk-dock-btn"
                        data-tone="amber"
                        onClick={() =>
                          controller.injectSpike({ reason: "inject-spike" })
                        }
                      >
                        Inject Spike
                      </Button>
                      <Button
                        className="sk-dock-btn"
                        data-tone="emerald"
                        disabled={!island.spiked}
                        focusableWhenDisabled
                        onClick={() =>
                          controller.mitigate({ reason: "mitigate" })
                        }
                      >
                        Mitigate
                      </Button>
                    </>
                  ) : null}

                  <Button
                    className="sk-dock-btn"
                    data-agent-hidden=""
                    disabled={agentBusy}
                    focusableWhenDisabled
                    onClick={() => void handleAgentInspect()}
                  >
                    Agent: Lock Peak
                  </Button>
                </div>
              </section>

              <section
                className="sk-lower-deck"
                aria-label="Observability Telemetry Deck"
              >
                <div className="sk-choreo-rail">
                  {DEMO_STAGES.map((stage, idx) => {
                    const isActive =
                      island.demoPlaying && island.demoStep === stage.id
                    const isPassed =
                      island.demoPlaying &&
                      currentStageIdx >= 0 &&
                      idx < currentStageIdx
                    return (
                      <div
                        key={stage.id}
                        className="sk-choreo-step"
                        data-active={isActive ? "" : undefined}
                        data-passed={isPassed ? "" : undefined}
                      >
                        <div className="sk-choreo-top">
                          <span className="sk-choreo-num">{stage.step}</span>
                          <span className="sk-choreo-label">{stage.label}</span>
                        </div>
                        <span className="sk-choreo-detail">{stage.detail}</span>
                      </div>
                    )
                  })}
                </div>

                <div className="sk-telemetry-grid">
                  <article className="sk-card">
                    <div className="sk-card-head">
                      <span>Edge Regions</span>
                      <span>Peak p99</span>
                    </div>
                    <div className="sk-region-list">
                      <div
                        className="sk-region-row"
                        data-selected={
                          activeSample.region === "iad1" ? "" : undefined
                        }
                        data-level={regions.iad1.level}
                      >
                        <span className="sk-region-name">
                          <span
                            className="sk-live-dot"
                            data-level={regions.iad1.level}
                            aria-hidden="true"
                          />
                          iad1 <span className="sk-region-city">US East</span>
                        </span>
                        <span className="sk-region-stat">
                          p99 {regions.iad1.p99Ms}ms ·{" "}
                          {regions.iad1.errorRate.toFixed(2)}%
                        </span>
                      </div>
                      <div
                        className="sk-region-row"
                        data-selected={
                          activeSample.region === "fra1" ? "" : undefined
                        }
                        data-level={regions.fra1.level}
                      >
                        <span className="sk-region-name">
                          <span
                            className="sk-live-dot"
                            data-level={regions.fra1.level}
                            aria-hidden="true"
                          />
                          fra1{" "}
                          <span className="sk-region-city">EU Central</span>
                        </span>
                        <span className="sk-region-stat">
                          p99 {regions.fra1.p99Ms}ms ·{" "}
                          {regions.fra1.errorRate.toFixed(2)}%
                        </span>
                      </div>
                    </div>
                  </article>

                  <article className="sk-card">
                    <div className="sk-card-head">
                      <span>Sample Trace</span>
                      <span>
                        #{String(activeSample.index + 1).padStart(2, "0")} /{" "}
                        {SAMPLE_COUNT}
                      </span>
                    </div>
                    <div className="sk-trace-rows">
                      <div className="sk-trace-kv">
                        <span className="sk-trace-k">Trace ID</span>
                        <span className="sk-trace-v">
                          {activeSample.traceId}
                        </span>
                      </div>
                      <div className="sk-trace-kv">
                        <span className="sk-trace-k">Error Rate</span>
                        <span
                          className="sk-trace-v"
                          data-level={getSampleLevel(
                            activeSample,
                            "error-rate"
                          )}
                        >
                          {activeSample.errorRate.toFixed(2)}%
                        </span>
                      </div>
                      <div className="sk-trace-kv">
                        <span className="sk-trace-k">Throughput</span>
                        <span
                          className="sk-trace-v"
                          data-level={getSampleLevel(
                            activeSample,
                            "throughput"
                          )}
                        >
                          {formatMetricValue(
                            activeSample.throughputRps,
                            "throughput"
                          )}
                        </span>
                      </div>
                      <div className="sk-trace-kv">
                        <span className="sk-trace-k">Offset</span>
                        <span className="sk-trace-v">
                          {activeSample.offsetLabel} · {activeSample.region}
                        </span>
                      </div>
                    </div>
                  </article>

                  <article className="sk-card">
                    <div className="sk-card-head">
                      <span>Oscilloscope Bus</span>
                      <span>{island.demoPlaying ? "AUTO" : "LIVE"}</span>
                    </div>
                    <p className="sk-note-line">{island.lastNote}</p>
                    <div className="sk-kbd-strip">
                      <span>
                        <kbd className="sk-kbd">←</kbd>{" "}
                        <kbd className="sk-kbd">→</kbd> Step
                      </span>
                      <span>
                        <kbd className="sk-kbd">Home</kbd> /{" "}
                        <kbd className="sk-kbd">End</kbd>
                      </span>
                      <span>
                        <kbd className="sk-kbd">Esc</kbd> Collapse
                      </span>
                    </div>
                  </article>
                </div>
              </section>
            </>
          )
        }}
      </SparkIslandRoot>
    </div>
  )
}
