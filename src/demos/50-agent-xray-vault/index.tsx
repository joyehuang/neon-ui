"use client"

import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@ui-sdk/react/accordion"
import { createAgent, type AgentComponent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible"
import { Field, FieldLabel } from "@ui-sdk/react/field"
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
} from "@ui-sdk/react/tabs"
import { useCallback, useEffect, useRef, useState } from "react"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  buildPenetrationSteps,
  DEMO_BEAT_LABELS,
  ENCLAVE_KEYS,
  ENTROPY_TICKS,
  formatActCallSnippet,
  INNERMOST_TARGET_LABELS,
  OVERVIEW_TELEMETRY,
  PERIMETER_AUDIT_ROWS,
  VAULT_LAYERS,
  type ActStepPayload,
  type DemoBeatId,
  type LayerStatusKind,
  type PenetrationTargetId,
} from "./data"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "50-agent-xray-vault",
  number: "A03",
  title: "X-Ray Vault · 4-Layer Penetration",
  subtitle:
    "Obsidian 4-layer nested vault where one agent.act() call auto-discovers and penetrates closed Accordion, Tabs, and Collapsible ancestors via reveals: true.",
  inspiredBy: "Apple X-Ray Blueprint · ui-sdk reveals",
  uiSdkBehaviors: [
    "Accordion (reveals)",
    "Tabs (reveals)",
    "Collapsible (reveals)",
    "Switch",
    "Slider",
    "createAgent",
  ],
  agentHighlight:
    "Penetrates closed Accordion, inactive Tabs, and sealed Collapsible layers in a single agent.act() call with zero manual clicks while live-tracing reveals: true hops and snapshot counts.",
}

type LayerOrigin = "agent" | "manual" | null

type LastActSummary = {
  readonly ok: boolean
  readonly elapsedMs: number
  readonly targetLabel: string
  readonly changesCount: number
  readonly appearedCount: number
  readonly errorMessage?: string
}

function ChevronIcon() {
  return (
    <svg
      className="xv-chevron"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4.25 6.25 8 10l3.75-3.75" />
    </svg>
  )
}

function ShieldIcon() {
  return (
    <svg
      className="xv-icon"
      width="15"
      height="15"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 1.75 13 3.75v4.1c0 3.05-2.05 5.4-5 6.4-2.95-1-5-3.35-5-6.4v-4.1L8 1.75Z" />
      <path d="m6 8.1 1.4 1.4L10.3 6.6" />
    </svg>
  )
}

function KeyIcon() {
  return (
    <svg
      className="xv-icon"
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="5.5" cy="8.5" r="2.75" />
      <path d="M8.1 7.2 13.75 2.5M11.6 4.3l1.65 1.65M9.9 5.75l1.35 1.35" />
    </svg>
  )
}

function CrosshairIcon() {
  return (
    <svg
      className="xv-icon"
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="4.5" />
      <path d="M8 1.5v2.2M8 12.3v2.2M1.5 8h2.2M12.3 8h2.2" />
    </svg>
  )
}

function formatSnapshotState(entry: AgentComponent): string {
  const record = entry as Record<string, unknown>
  if (typeof record.checked === "boolean") {
    return record.checked ? "checked: true" : "checked: false"
  }
  if (typeof record.open === "boolean") {
    return record.open ? "open: true" : "open: false"
  }
  if (Array.isArray(record.value)) {
    return record.value.length > 0
      ? `[${record.value.join(", ")}]`
      : "value: []"
  }
  if (record.value !== undefined && record.value !== null) {
    return `value: ${String(record.value)}`
  }
  return entry.actions.length > 0 ? entry.actions.join(", ") : "ready"
}

function statusLabelForLayer(
  depth: 1 | 2 | 3 | 4,
  status: LayerStatusKind
): string {
  switch (status) {
    case "revealed-agent":
      return depth === 4 ? "MUTATED BY AGENT" : "REVEALED BY AGENT"
    case "open-manual":
      return depth === 4 ? "EXPOSED · MANUAL" : "OPEN · MANUAL"
    case "scanning":
      return "X-RAY SCANNING"
    case "closed":
      return depth === 2 ? "INACTIVE · CLOSED" : "CLOSED"
  }
}

export function Demo({
  agent: externalAgent,
}: {
  agent?: GalleryAgent
}) {
  const [agent] = useState<GalleryAgent>(() => externalAgent ?? createAgent())

  const [accordionValue, setAccordionValue] = useState<string[]>([])
  const [activeTab, setActiveTab] = useState<string | null>("overview")
  const [enclaveOpen, setEnclaveOpen] = useState(false)

  const [quantumShield, setQuantumShield] = useState(false)
  const [entropyBits, setEntropyBits] = useState(128)
  const [keyIndex, setKeyIndex] = useState(0)
  const [rotationCount, setRotationCount] = useState(0)

  const [layer1Origin, setLayer1Origin] = useState<LayerOrigin>(null)
  const [layer2Origin, setLayer2Origin] = useState<LayerOrigin>(null)
  const [layer3Origin, setLayer3Origin] = useState<LayerOrigin>(null)
  const [layer4Origin, setLayer4Origin] = useState<LayerOrigin>(null)

  const [scanning, setScanning] = useState(false)
  const [laserActive, setLaserActive] = useState(false)
  const [traceHighlight, setTraceHighlight] = useState(false)
  const [demoPlaying, setDemoPlaying] = useState(false)
  const [demoBeat, setDemoBeat] = useState<DemoBeatId>("idle")

  const [activeTarget, setActiveTarget] =
    useState<PenetrationTargetId>("quantum-shield")
  const [payloadSteps, setPayloadSteps] = useState<readonly ActStepPayload[]>(
    () => buildPenetrationSteps("quantum-shield", true)
  )
  const [lastMutation, setLastMutation] = useState<string>(
    "Awaiting deep penetration"
  )
  const [lastActSummary, setLastActSummary] = useState<LastActSummary | null>(
    null
  )
  const [snapshotEntries, setSnapshotEntries] = useState<AgentComponent[]>([])

  const timersRef = useRef<number[]>([])
  const sequenceIdRef = useRef(0)
  const quantumShieldRef = useRef(quantumShield)
  const entropyBitsRef = useRef(entropyBits)
  const keyIndexRef = useRef(keyIndex)

  quantumShieldRef.current = quantumShield
  entropyBitsRef.current = entropyBits
  keyIndexRef.current = keyIndex

  const clearScheduledWork = useCallback(() => {
    sequenceIdRef.current += 1
    for (const id of timersRef.current) {
      window.clearTimeout(id)
    }
    timersRef.current = []
  }, [])

  const scheduleStep = useCallback(
    (delayMs: number, runId: number, fn: () => void) => {
      const id = window.setTimeout(() => {
        if (sequenceIdRef.current !== runId) return
        fn()
      }, delayMs)
      timersRef.current.push(id)
    },
    []
  )

  const refreshSnapshot = useCallback(() => {
    setSnapshotEntries(agent.snapshot())
  }, [agent])

  useEffect(() => {
    refreshSnapshot()
    const unsubscribe = agent.subscribe(() => {
      refreshSnapshot()
    })
    return () => {
      unsubscribe()
    }
  }, [agent, refreshSnapshot])

  useEffect(() => {
    refreshSnapshot()
  }, [
    accordionValue,
    activeTab,
    enclaveOpen,
    quantumShield,
    entropyBits,
    keyIndex,
    refreshSnapshot,
  ])

  useEffect(() => {
    return () => {
      clearScheduledWork()
    }
  }, [clearScheduledWork])

  const sealAllLayers = useCallback(() => {
    setAccordionValue([])
    setActiveTab("overview")
    setEnclaveOpen(false)
    setLayer1Origin(null)
    setLayer2Origin(null)
    setLayer3Origin(null)
    setLayer4Origin(null)
    setLaserActive(false)
    setTraceHighlight(false)
  }, [])

  const executeAgentPenetration = useCallback(
    async (
      target: PenetrationTargetId,
      runId: number,
      explicitShieldNext?: boolean
    ): Promise<boolean> => {
      const nextShield = explicitShieldNext ?? !quantumShieldRef.current
      const steps = buildPenetrationSteps(target, nextShield)
      setActiveTarget(target)
      setPayloadSteps(steps)

      const start = performance.now()
      try {
        const result = await agent.act({
          steps: steps.map((step) =>
            step.args
              ? { ref: step.ref, action: step.action, args: [...step.args] }
              : { ref: step.ref, action: step.action }
          ),
        })
        if (sequenceIdRef.current !== runId) {
          return false
        }
        const elapsedMs = Math.max(0.1, performance.now() - start)
        const changesCount = result.steps.reduce(
          (sum, item) => sum + (item.changes?.length ?? 0),
          0
        )
        const targetLabel =
          target === "quantum-shield"
            ? "Quantum Shield"
            : target === "entropy-bits"
              ? "Entropy Bits"
              : "Rotate Enclave Key"

        setLastActSummary({
          ok: result.ok,
          elapsedMs,
          targetLabel,
          changesCount,
          appearedCount: result.appeared?.length ?? 0,
          errorMessage: result.error?.message,
        })

        if (result.ok) {
          setLaserActive(true)
          setLayer1Origin("agent")
          setLayer2Origin("agent")
          setLayer3Origin("agent")
          setLayer4Origin("agent")
        }
        refreshSnapshot()
        return result.ok
      } finally {
        if (sequenceIdRef.current === runId) {
          setScanning(false)
        }
      }
    },
    [agent, refreshSnapshot]
  )

  const handleCollapseAll = useCallback(() => {
    clearScheduledWork()
    setDemoPlaying(false)
    setScanning(false)
    setDemoBeat("idle")
    sealAllLayers()
    setLastMutation("All 4 layers sealed · innermost controls off-page")
  }, [clearScheduledWork, sealAllLayers])

  const handleManualOneCallPenetrate = useCallback(
    (target: PenetrationTargetId) => {
      clearScheduledWork()
      const runId = sequenceIdRef.current
      setDemoPlaying(false)
      setDemoBeat("idle")

      const nextShield = !quantumShieldRef.current
      if (target === "entropy-bits" && entropyBitsRef.current === 256) {
        setEntropyBits(128)
      }
      sealAllLayers()
      setActiveTarget(target)
      setPayloadSteps(buildPenetrationSteps(target, nextShield))
      setScanning(true)

      // Allow React to unmount the collapsed layers before firing real agent.act().
      scheduleStep(160, runId, () => {
        void executeAgentPenetration(target, runId, nextShield)
      })
    },
    [clearScheduledWork, executeAgentPenetration, scheduleStep, sealAllLayers]
  )

  const stopDemo = useCallback(() => {
    clearScheduledWork()
    setDemoPlaying(false)
    setScanning(false)
    setTraceHighlight(false)
    setDemoBeat("idle")
  }, [clearScheduledWork])

  const startDemo = useCallback(() => {
    clearScheduledWork()
    const runId = sequenceIdRef.current
    setDemoPlaying(true)
    setDemoBeat("seal-1")
    setQuantumShield(false)
    setEntropyBits(128)
    sealAllLayers()
    setActiveTarget("quantum-shield")
    setPayloadSteps(buildPenetrationSteps("quantum-shield", true))
    setLastActSummary(null)
    setLastMutation("Sealing 4 layers for X-Ray run…")

    scheduleStep(700, runId, () => {
      setDemoBeat("scan-1")
      setScanning(true)
    })

    scheduleStep(1850, runId, () => {
      setDemoBeat("strike-1")
      void executeAgentPenetration("quantum-shield", runId, true)
    })

    scheduleStep(2700, runId, () => {
      setDemoBeat("trace-1")
      setTraceHighlight(true)
    })

    scheduleStep(4700, runId, () => {
      setDemoBeat("seal-2")
      sealAllLayers()
      setActiveTarget("entropy-bits")
      setPayloadSteps(buildPenetrationSteps("entropy-bits", true))
    })

    scheduleStep(5400, runId, () => {
      setDemoBeat("scan-2")
      setScanning(true)
    })

    scheduleStep(6400, runId, () => {
      setDemoBeat("strike-2")
      void executeAgentPenetration("entropy-bits", runId, true)
    })

    scheduleStep(7200, runId, () => {
      setTraceHighlight(true)
    })

    scheduleStep(8500, runId, () => {
      setDemoPlaying(false)
      setScanning(false)
      setTraceHighlight(false)
      setDemoBeat("complete")
    })
  }, [
    clearScheduledWork,
    executeAgentPenetration,
    scheduleStep,
    sealAllLayers,
  ])

  const layer1Open = accordionValue.includes("security-core")
  const layer2Open = layer1Open && activeTab === "deep-vault"
  const layer3Open = layer2Open && enclaveOpen
  const openDepthCount =
    (layer1Open ? 1 : 0) +
    (layer2Open ? 1 : 0) +
    (layer3Open ? 2 : 0)

  const resolveLayerStatus = (
    depth: 1 | 2 | 3 | 4,
    isOpen: boolean,
    origin: LayerOrigin
  ): LayerStatusKind => {
    if (isOpen) {
      return origin === "agent" ? "revealed-agent" : "open-manual"
    }
    if (scanning) return "scanning"
    return depth === 4 && layer3Open
      ? origin === "agent"
        ? "revealed-agent"
        : "open-manual"
      : "closed"
  }

  const layerStatuses: Record<1 | 2 | 3 | 4, LayerStatusKind> = {
    1: resolveLayerStatus(1, layer1Open, layer1Origin),
    2: resolveLayerStatus(2, layer2Open, layer2Origin),
    3: resolveLayerStatus(3, layer3Open, layer3Origin),
    4: resolveLayerStatus(4, layer3Open, layer4Origin),
  }

  const allPenetratedByAgent =
    layer3Open &&
    layer1Origin === "agent" &&
    layer2Origin === "agent" &&
    layer3Origin === "agent"

  const activeEntries = snapshotEntries.filter(
    (entry) => !entry.offPage && entry.component !== "more"
  )
  const visibleInnermostCount = INNERMOST_TARGET_LABELS.filter((label) =>
    activeEntries.some((entry) => entry.label === label)
  ).length
  const buriedInnermostCount =
    INNERMOST_TARGET_LABELS.length - visibleInnermostCount

  const activeKey = ENCLAVE_KEYS[keyIndex]
  const laserLit = layer3Open && (allPenetratedByAgent || laserActive)
  const overallMode = scanning
    ? "scanning"
    : laserLit
      ? "penetrated"
      : openDepthCount > 0
        ? "manual"
        : "sealed"

  const overallBadgeText =
    overallMode === "scanning"
      ? "X-RAY SCANNING"
      : overallMode === "penetrated"
        ? "PENETRATED · AGENT"
        : overallMode === "manual"
          ? `INSPECTING · DEPTH ${openDepthCount}/4`
          : "SEALED · 4 LAYERS"

  return (
    <section
      className="demo-xray-vault"
      aria-label="X-Ray Vault 4-Layer Penetration"
      data-mode={overallMode}
      data-scanning={scanning ? "true" : "false"}
      data-laser={laserLit ? "active" : "idle"}
      data-trace-highlight={traceHighlight ? "true" : "false"}
    >
      <div className="xv-shell">
        <header className="xv-topbar">
          <div className="xv-title-group">
            <div className="xv-eyebrow-row">
              <span className="xv-specimen-tag">A03 · X-RAY VAULT</span>
              <span className="xv-spec-pill">reveals: true</span>
            </div>
            <h2 className="xv-heading">4-Layer Nested UI Penetration</h2>
            <p className="xv-subtitle">
              Real closed Accordion › Tabs › Collapsible layers pierced by one{" "}
              <code>agent.act()</code> call without manual clicks.
            </p>
          </div>

          <div className="xv-topbar-actions" data-agent-hidden="">
            <span className="xv-status-pill" data-mode={overallMode}>
              <span className="xv-status-dot" aria-hidden="true" />
              {overallBadgeText}
            </span>

            <Button
              className="xv-play-btn"
              data-playing={demoPlaying ? "true" : "false"}
              onClick={() => {
                if (demoPlaying) {
                  stopDemo()
                } else {
                  startDemo()
                }
              }}
            >
              <span aria-hidden="true">{demoPlaying ? "■" : "▶"}</span>
              {demoPlaying ? "Stop" : "Play Demo"}
            </Button>
          </div>
        </header>

        <div
          className="xv-command-rail"
          role="group"
          aria-label="X-Ray Penetration Triggers"
          data-agent-hidden=""
        >
          <div className="xv-command-buttons">
            <Button
              className="xv-strike-btn xv-strike-primary"
              onClick={() => handleManualOneCallPenetrate("quantum-shield")}
            >
              <CrosshairIcon />
              1-Call Deep Penetrate: Flip Quantum Shield
            </Button>

            <Button
              className="xv-strike-btn"
              onClick={() => handleManualOneCallPenetrate("entropy-bits")}
            >
              <CrosshairIcon />
              1-Call Deep Penetrate: Set Entropy 256
            </Button>

            <Button
              className="xv-collapse-btn"
              onClick={handleCollapseAll}
            >
              Collapse All 4 Layers
            </Button>
          </div>

          <p className="xv-beat-readout" aria-live="polite">
            {DEMO_BEAT_LABELS[demoBeat]}
          </p>
        </div>

        <div className="xv-grid">
          <div
            className="xv-chamber"
            data-scanning={scanning ? "true" : "false"}
            data-depth={String(openDepthCount)}
          >
            <div className="xv-scanline" aria-hidden="true" />

            <div className="xv-chamber-head">
              <div className="xv-chamber-meta">
                <span className="xv-panel-kicker">
                  OBSIDIAN ARCHITECTURAL VAULT
                </span>
                <span className="xv-chamber-coords">
                  DEPTH {openDepthCount}/4 ·{" "}
                  {layer3Open ? "CORE UNSEALED" : "ANCESTORS SEALED"}
                </span>
              </div>

              <div className="xv-depth-pips" aria-hidden="true">
                {VAULT_LAYERS.map((layer) => (
                  <span
                    key={layer.code}
                    className="xv-depth-pip"
                    data-status={layerStatuses[layer.depth]}
                  >
                    {layer.code}
                  </span>
                ))}
              </div>
            </div>

            <div className="xv-schematic-strip" aria-hidden="true">
              {VAULT_LAYERS.map((layer) => (
                <div
                  key={layer.code}
                  className="xv-schematic-node"
                  data-status={layerStatuses[layer.depth]}
                >
                  <span className="xv-schematic-code">{layer.code}</span>
                  <span className="xv-schematic-name">{layer.component}</span>
                </div>
              ))}
            </div>

            <div className="xv-vault-stack">
              <Accordion
                aria-label="Vault Perimeter"
                className="xv-accordion"
                value={accordionValue}
                onValueChange={(next, details) => {
                  setAccordionValue(next)
                  const isCoreOpen = next.includes("security-core")
                  if (isCoreOpen) {
                    const origin =
                      details.source === "agent" ? "agent" : "manual"
                    setLayer1Origin(origin)
                    if (origin === "manual") setLaserActive(false)
                  } else {
                    setLayer1Origin(null)
                    setLaserActive(false)
                  }
                }}
              >
                <AccordionItem
                  value="security-core"
                  className="xv-layer-frame xv-layer-1"
                  data-status={layerStatuses[1]}
                >
                  <AccordionHeader className="xv-accordion-header">
                    <AccordionTrigger className="xv-accordion-trigger">
                      <span className="xv-trigger-lead">
                        <span
                          className="xv-depth-badge"
                          aria-hidden="true"
                          data-agent-hidden=""
                        >
                          L1
                        </span>
                        <span className="xv-trigger-title">Security Core</span>
                      </span>
                      <span
                        className="xv-trigger-meta"
                        aria-hidden="true"
                        data-agent-hidden=""
                      >
                        <span
                          className="xv-layer-chip"
                          data-status={layerStatuses[1]}
                        >
                          {layer1Open
                            ? layer1Origin === "agent"
                              ? "AGENT"
                              : "OPEN"
                            : "CLOSED"}
                        </span>
                        <span className="xv-reveals-micro">reveals</span>
                      </span>
                      <ChevronIcon />
                    </AccordionTrigger>
                  </AccordionHeader>

                  <AccordionPanel className="xv-accordion-panel">
                    <div
                      className="xv-layer-conduit"
                      data-status={layerStatuses[2]}
                    >
                      <div className="xv-layer-frame xv-layer-2" data-status={layerStatuses[2]}>
                        <div className="xv-sublayer-head" aria-hidden="true">
                          <span className="xv-depth-badge">L2</span>
                          <span className="xv-sublayer-title">
                            Tabs · Security Core Sectors
                          </span>
                          <span className="xv-reveals-micro">reveals</span>
                        </div>

                        <Tabs
                          className="xv-tabs"
                          value={activeTab}
                          onValueChange={(next, details) => {
                            setActiveTab(next)
                            if (next === "deep-vault") {
                              const origin =
                                details.source === "agent" ? "agent" : "manual"
                              setLayer2Origin(origin)
                              if (origin === "manual") setLaserActive(false)
                            } else {
                              setLayer2Origin(null)
                              setLaserActive(false)
                            }
                          }}
                        >
                          <TabsList
                            aria-label="Security Core Sectors"
                            className="xv-tabs-list"
                          >
                            <TabsTab value="overview" className="xv-tab">
                              Overview
                            </TabsTab>
                            <TabsTab value="deep-vault" className="xv-tab">
                              Deep Vault
                            </TabsTab>
                            <TabsIndicator className="xv-tabs-indicator" />
                          </TabsList>

                          <TabsPanel
                            value="overview"
                            className="xv-tabs-panel xv-overview-panel"
                          >
                            <dl className="xv-telemetry-list">
                              {OVERVIEW_TELEMETRY.map((item) => (
                                <div key={item.label} className="xv-telemetry-row">
                                  <dt>{item.label}</dt>
                                  <dd>{item.value}</dd>
                                </div>
                              ))}
                            </dl>
                            <p className="xv-overview-note">
                              Hardware Enclave Controls stay unmounted behind the
                              inactive <code>Deep Vault</code> tab until revealed.
                            </p>
                          </TabsPanel>

                          <TabsPanel value="deep-vault" className="xv-tabs-panel">
                            <div
                              className="xv-layer-conduit"
                              data-status={layerStatuses[3]}
                            >
                              <Collapsible
                                className="xv-layer-frame xv-layer-3"
                                data-status={layerStatuses[3]}
                                open={enclaveOpen}
                                onOpenChange={(next, details) => {
                                  setEnclaveOpen(next)
                                  if (next) {
                                    const origin =
                                      details.source === "agent"
                                        ? "agent"
                                        : "manual"
                                    setLayer3Origin(origin)
                                    if (origin === "manual") {
                                      setLaserActive(false)
                                    }
                                  } else {
                                    setLayer3Origin(null)
                                    setLaserActive(false)
                                  }
                                }}
                              >
                                <CollapsibleTrigger className="xv-collapsible-trigger">
                                  <span className="xv-trigger-lead">
                                    <span
                                      className="xv-depth-badge"
                                      aria-hidden="true"
                                      data-agent-hidden=""
                                    >
                                      L3
                                    </span>
                                    <span className="xv-trigger-title">
                                      Hardware Enclave Controls
                                    </span>
                                  </span>
                                  <span
                                    className="xv-trigger-meta"
                                    aria-hidden="true"
                                    data-agent-hidden=""
                                  >
                                    <span
                                      className="xv-layer-chip"
                                      data-status={layerStatuses[3]}
                                    >
                                      {enclaveOpen
                                        ? layer3Origin === "agent"
                                          ? "AGENT"
                                          : "OPEN"
                                        : "CLOSED"}
                                    </span>
                                    <span className="xv-reveals-micro">
                                      reveals
                                    </span>
                                  </span>
                                  <ChevronIcon />
                                </CollapsibleTrigger>

                                <CollapsiblePanel className="xv-collapsible-panel">
                                  <div
                                    className="xv-layer-frame xv-layer-4"
                                    data-status={layerStatuses[4]}
                                  >
                                    <div
                                      className="xv-sublayer-head"
                                      aria-hidden="true"
                                    >
                                      <span className="xv-depth-badge xv-depth-core">
                                        L4
                                      </span>
                                      <span className="xv-sublayer-title">
                                        Innermost Enclave Target Controls
                                      </span>
                                      <span className="xv-core-tag">TARGET</span>
                                    </div>

                                    <div className="xv-core-controls">
                                      <div
                                        className="xv-target-card"
                                        data-hit={
                                          laserActive &&
                                          activeTarget === "quantum-shield"
                                            ? "true"
                                            : "false"
                                        }
                                      >
                                        <Field className="xv-switch-field">
                                          <div className="xv-control-copy">
                                            <div className="xv-control-heading">
                                              <ShieldIcon />
                                              <FieldLabel className="xv-field-label">
                                                Quantum Shield
                                              </FieldLabel>
                                            </div>
                                            <span className="xv-control-sub">
                                              Post-quantum lattice isolation ·{" "}
                                              <strong>
                                                {quantumShield
                                                  ? "ARMED"
                                                  : "STANDBY"}
                                              </strong>
                                            </span>
                                          </div>
                                          <Switch
                                            className="xv-switch"
                                            checked={quantumShield}
                                            onCheckedChange={(next, details) => {
                                              const prev =
                                                quantumShieldRef.current
                                              setQuantumShield(next)
                                              const isAgent =
                                                details.source === "agent"
                                              setLayer4Origin(
                                                isAgent ? "agent" : "manual"
                                              )
                                              if (isAgent) {
                                                setActiveTarget("quantum-shield")
                                                setLaserActive(true)
                                              }
                                              setLastMutation(
                                                `Quantum Shield: ${String(prev)} → ${String(next)}`
                                              )
                                            }}
                                          >
                                            <SwitchThumb className="xv-switch-thumb" />
                                          </Switch>
                                        </Field>
                                      </div>

                                      <div
                                        className="xv-target-card"
                                        data-hit={
                                          laserActive &&
                                          activeTarget === "entropy-bits"
                                            ? "true"
                                            : "false"
                                        }
                                      >
                                        <Field className="xv-slider-field">
                                          <Slider
                                            className="xv-slider"
                                            min={64}
                                            max={512}
                                            step={32}
                                            value={entropyBits}
                                            onValueChange={(next, details) => {
                                              const prev =
                                                entropyBitsRef.current
                                              setEntropyBits(next)
                                              const isAgent =
                                                details.source === "agent"
                                              setLayer4Origin(
                                                isAgent ? "agent" : "manual"
                                              )
                                              if (isAgent) {
                                                setActiveTarget("entropy-bits")
                                                setLaserActive(true)
                                              }
                                              setLastMutation(
                                                `Entropy Bits: ${prev} → ${next} bits`
                                              )
                                            }}
                                          >
                                            <div className="xv-slider-head">
                                              <FieldLabel className="xv-field-label">
                                                Entropy Bits
                                              </FieldLabel>
                                              <span className="xv-slider-readout">
                                                <SliderValue className="xv-slider-value" />
                                                <span className="xv-unit">
                                                  bits
                                                </span>
                                              </span>
                                            </div>
                                            <SliderControl className="xv-slider-control">
                                              <SliderTrack className="xv-slider-track">
                                                <SliderIndicator className="xv-slider-indicator" />
                                                <SliderThumb className="xv-slider-thumb" />
                                              </SliderTrack>
                                            </SliderControl>
                                            <div
                                              className="xv-slider-ticks"
                                              aria-hidden="true"
                                            >
                                              {ENTROPY_TICKS.map((tick) => (
                                                <span
                                                  key={tick}
                                                  data-active={
                                                    entropyBits === tick
                                                      ? "true"
                                                      : "false"
                                                  }
                                                >
                                                  {tick}
                                                </span>
                                              ))}
                                            </div>
                                          </Slider>
                                        </Field>
                                      </div>

                                      <div
                                        className="xv-target-card xv-key-card"
                                        data-hit={
                                          laserActive &&
                                          activeTarget === "rotate-key"
                                            ? "true"
                                            : "false"
                                        }
                                      >
                                        <div className="xv-key-meta">
                                          <span className="xv-key-kicker">
                                            <KeyIcon />
                                            ACTIVE ENCLAVE KEY · #{rotationCount + 1}
                                          </span>
                                          <code className="xv-key-fingerprint">
                                            {activeKey.fingerprint}
                                          </code>
                                          <span className="xv-control-sub">
                                            {activeKey.cipher} · {activeKey.epoch}
                                          </span>
                                        </div>

                                        <Button
                                          className="xv-rotate-btn"
                                          onClick={(_event, { source }) => {
                                            const prevKey =
                                              ENCLAVE_KEYS[keyIndexRef.current]
                                            const nextIdx =
                                              (keyIndexRef.current + 1) %
                                              ENCLAVE_KEYS.length
                                            const nextKey =
                                              ENCLAVE_KEYS[nextIdx]
                                            setKeyIndex(nextIdx)
                                            setRotationCount((n) => n + 1)
                                            const isAgent = source === "agent"
                                            setLayer4Origin(
                                              isAgent ? "agent" : "manual"
                                            )
                                            if (isAgent) {
                                              setActiveTarget("rotate-key")
                                              setLaserActive(true)
                                            }
                                            setLastMutation(
                                              `Key Rotated: ${prevKey.fingerprint} → ${nextKey.fingerprint}`
                                            )
                                          }}
                                        >
                                          Rotate Enclave Key
                                        </Button>
                                      </div>
                                    </div>
                                  </div>
                                </CollapsiblePanel>
                              </Collapsible>
                            </div>
                          </TabsPanel>
                        </Tabs>
                      </div>
                    </div>
                  </AccordionPanel>
                </AccordionItem>

                <AccordionItem
                  value="perimeter-audit"
                  className="xv-layer-frame xv-audit-item"
                  data-status={
                    accordionValue.includes("perimeter-audit")
                      ? "open-manual"
                      : "closed"
                  }
                >
                  <AccordionHeader className="xv-accordion-header">
                    <AccordionTrigger className="xv-accordion-trigger">
                      <span className="xv-trigger-lead">
                        <span
                          className="xv-depth-badge xv-depth-muted"
                          aria-hidden="true"
                          data-agent-hidden=""
                        >
                          B2
                        </span>
                        <span className="xv-trigger-title">Perimeter Audit</span>
                      </span>
                      <span
                        className="xv-trigger-meta"
                        aria-hidden="true"
                        data-agent-hidden=""
                      >
                        <span className="xv-layer-chip" data-status="closed">
                          READ-ONLY
                        </span>
                      </span>
                      <ChevronIcon />
                    </AccordionTrigger>
                  </AccordionHeader>
                  <AccordionPanel className="xv-accordion-panel">
                    <dl className="xv-telemetry-list xv-audit-list">
                      {PERIMETER_AUDIT_ROWS.map((row) => (
                        <div key={row.label} className="xv-telemetry-row">
                          <dt>{row.label}</dt>
                          <dd>{row.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </AccordionPanel>
                </AccordionItem>
              </Accordion>
            </div>
          </div>

          <aside
            className="xv-blueprint-panel"
            aria-label="4-Depth Penetration Trace"
          >
            <div className="xv-bp-section">
              <div className="xv-bp-head">
                <span className="xv-panel-kicker">
                  4-DEPTH PENETRATION TRACE
                </span>
                <span className="xv-zero-clicks-pill">
                  1 call · zero manual clicks!
                </span>
              </div>

              <ol className="xv-trace-ladder">
                {VAULT_LAYERS.map((layer) => {
                  const status = layerStatuses[layer.depth]
                  const detail =
                    layer.depth === 4
                      ? layer3Open
                        ? lastMutation
                        : layer.closedDetail
                      : status === "revealed-agent"
                        ? `Auto-opened via reveals: true`
                        : status === "open-manual"
                          ? "Opened manually by operator"
                          : status === "scanning"
                            ? "Probing closed ancestor…"
                            : layer.closedDetail

                  return (
                    <li
                      key={layer.code}
                      className="xv-trace-step"
                      data-status={status}
                    >
                      <span className="xv-trace-node" aria-hidden="true">
                        {layer.code}
                      </span>
                      <div className="xv-trace-body">
                        <div className="xv-trace-top">
                          <span className="xv-trace-name">
                            {layer.component} ·{" "}
                            <strong>{layer.targetName}</strong>
                          </span>
                          <span className="xv-trace-status" data-status={status}>
                            {statusLabelForLayer(layer.depth, status)}
                          </span>
                        </div>
                        <div className="xv-trace-sub">
                          <span>{detail}</span>
                          {layer.reveals && (
                            <code className="xv-reveals-chip">
                              reveals: true
                            </code>
                          )}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </div>

            <div className="xv-bp-section xv-payload-section">
              <div className="xv-bp-head">
                <span className="xv-panel-kicker">EXACT AGENT.ACT() CALL</span>
                {lastActSummary ? (
                  <span
                    className="xv-latency-pill"
                    data-ok={lastActSummary.ok ? "true" : "false"}
                  >
                    {lastActSummary.ok
                      ? `ok: true · ${lastActSummary.elapsedMs.toFixed(1)}ms`
                      : "ok: false"}
                  </span>
                ) : (
                  <span className="xv-latency-pill">1 step · 0 clicks</span>
                )}
              </div>
              <pre className="xv-code-block">
                <code>{formatActCallSnippet(payloadSteps)}</code>
              </pre>
            </div>

            <div className="xv-bp-section xv-snapshot-section">
              <div className="xv-bp-head">
                <span className="xv-panel-kicker">
                  LIVE AGENT.SNAPSHOT() COUNTER
                </span>
                <span className="xv-snapshot-count-pill">
                  {activeEntries.length} mounted · {buriedInnermostCount}/3
                  buried
                </span>
              </div>

              <div className="xv-metrics-row">
                <div className="xv-metric-box">
                  <span className="xv-metric-num">{activeEntries.length}</span>
                  <span className="xv-metric-label">Visible in Snapshot</span>
                </div>
                <div className="xv-metric-box">
                  <span
                    className="xv-metric-num"
                    data-accent={visibleInnermostCount === 3 ? "true" : "false"}
                  >
                    {visibleInnermostCount}/3
                  </span>
                  <span className="xv-metric-label">Innermost Targets</span>
                </div>
                <div className="xv-metric-box">
                  <span className="xv-metric-num">
                    {lastActSummary ? lastActSummary.appearedCount : 0}
                  </span>
                  <span className="xv-metric-label">Revealed by Act</span>
                </div>
              </div>

              <ul
                className="xv-snapshot-list"
                aria-label="Live snapshot controls"
              >
                {activeEntries.map((entry) => (
                  <li
                    key={entry.ref}
                    className="xv-snapshot-row"
                    data-innermost={
                      INNERMOST_TARGET_LABELS.includes(
                        entry.label as (typeof INNERMOST_TARGET_LABELS)[number]
                      )
                        ? "true"
                        : "false"
                    }
                  >
                    <code className="xv-snap-ref">{entry.ref}</code>
                    <span className="xv-snap-kind">{entry.component}</span>
                    <span className="xv-snap-label">
                      {entry.label ?? "Unnamed"}
                    </span>
                    <code className="xv-snap-state">
                      {formatSnapshotState(entry)}
                    </code>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
