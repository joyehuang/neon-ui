"use client"

import type { ChangeDetails, ChangeSource } from "@ui-sdk/core"
import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { useState } from "react"
import {
  CORE_ASSET_IDS,
  DESK_ASSETS,
  formatTotalKb,
  formatTotalTokens,
  getAssetById,
  type AssetId,
  type BundleManifest,
} from "./data"
import {
  SinkIslandAsset,
  SinkIslandDesk,
  SinkIslandEject,
  SinkIslandGhost,
  SinkIslandPill,
  SinkIslandRoot,
  SinkIslandShell,
  SinkIslandStage,
  SinkIslandTray,
} from "./parts"
import {
  createSinkIslandController,
  type SinkIslandReason,
} from "./sink-island"
import "./styles.css"

export type GalleryAgent = ReturnType<typeof createAgent>

export const meta = {
  id: "33-di-sink",
  number: "I11",
  title: "Dynamic Island · Asset Drop Sink",
  subtitle:
    "NotchNook-inspired magnetic obsidian shelf on a Swiss studio desk: drag developer assets upward to swell the drop mouth, stack staged files in the pill, eject items back, or bundle a context manifest.",
  inspiredBy: "NotchNook · Alcove · macOS Dynamic Shelf",
  uiSdkBehaviors: [
    "definePrimitive",
    "createRovingFocus",
    "createFocusRecovery",
    "animateIn",
    "Button",
    "createAgent",
  ],
  agentHighlight:
    "Stages all core developer assets into the obsidian Dynamic Island, opens the staged file tray, and copies a structured context manifest in one agent.act() call.",
} as const

function ChevronDownIcon() {
  return (
    <svg
      className="sink-chevron"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m4.25 6.25 3.75 3.75 3.75-3.75" />
    </svg>
  )
}

function UpArrowIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 13V3.5M4.25 7.25 8 3.5l3.75 3.75" />
    </svg>
  )
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [controller] = useState(() => createSinkIslandController())
  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent

  const [lastSource, setLastSource] = useState<string>("ready")
  const [agentStatus, setAgentStatus] = useState<string>("")
  const [runningAgent, setRunningAgent] = useState(false)

  const handleStagedIdsChange = (
    _nextIds: AssetId[],
    details: ChangeDetails<SinkIslandReason>
  ) => {
    setLastSource(details.source)
  }

  const handleExpandedChange = (
    _nextExpanded: boolean,
    details: ChangeDetails<SinkIslandReason>
  ) => {
    setLastSource(details.source)
  }

  const handleBundle = (
    _manifest: BundleManifest,
    details: { source: ChangeSource; reason: SinkIslandReason }
  ) => {
    setLastSource(details.source)
  }

  const handleStageCoreAgent = async () => {
    if (!activeAgent || runningAgent) return
    setRunningAgent(true)
    setAgentStatus("Agent staging core assets...")
    try {
      const result = await activeAgent.act({
        steps: [
          ...CORE_ASSET_IDS.map((assetId) => ({
            ref: "Asset Drop Sink",
            action: "stageAsset",
            args: [assetId],
          })),
          { ref: "Asset Drop Sink", action: "setExpanded", args: [true] },
          { ref: "Asset Drop Sink", action: "bundleTray", args: [] },
        ],
      })
      if (result.ok) {
        setAgentStatus(
          `Agent staged ${CORE_ASSET_IDS.length} core assets & bundled context`
        )
      } else {
        setAgentStatus(result.error?.message ?? "Agent action did not complete")
      }
    } finally {
      setRunningAgent(false)
    }
  }

  return (
    <div className="demo-di-sink" data-surface="light">
      <SinkIslandRoot
        className="sink-frame"
        aria-label="Asset Drop Sink"
        defaultStagedIds={[]}
        onStagedIdsChange={handleStagedIdsChange}
        defaultExpanded={false}
        onExpandedChange={handleExpandedChange}
        onBundle={handleBundle}
        controller={controller}
      >
        {(rootState) => {
          const stagedIds = rootState.stagedIds
          const lastManifest = rootState.lastManifest
          const isDemoRunning = rootState.demoRunning
          const isDropHot = rootState.dropHot
          const isBundled = rootState.bundled
          const stagedAssets = stagedIds
            .map((id) => getAssetById(id))
            .filter((item): item is NonNullable<typeof item> => Boolean(item))
          const totalKb = formatTotalKb(stagedIds)
          const totalTokens = formatTotalTokens(stagedIds)

          return (
            <>
              <header className="sink-header">
                <div className="sink-brand">
                  <span className="sink-code">{meta.number}</span>
                  <h2 className="sink-title">{meta.title}</h2>
                  <span className="sink-inspired">{meta.inspiredBy}</span>
                </div>

                <div className="sink-toolbar">
                  <div
                    className="sink-status-pill"
                    role="status"
                    aria-label="Shelf status"
                    data-hot={isDropHot ? "" : undefined}
                    data-staged={stagedIds.length > 0 ? "" : undefined}
                    data-bundled={isBundled ? "" : undefined}
                  >
                    <span className="sink-status-dot" aria-hidden="true" />
                    <span>
                      {isDropHot
                        ? "Magnetic Catch Ready"
                        : isBundled
                          ? `Copied ✓ · ${stagedIds.length} staged`
                          : `${stagedIds.length} / ${DESK_ASSETS.length} staged`}
                    </span>
                  </div>

                  {isDemoRunning ? (
                    <Button
                      className="sink-btn"
                      data-tone="stop"
                      onClick={() => controller.stopDemo()}
                    >
                      <span aria-hidden="true">■</span> Stop
                    </Button>
                  ) : (
                    <Button
                      className="sink-btn"
                      data-tone="primary"
                      onClick={() => controller.playDemo()}
                    >
                      <span aria-hidden="true">▶</span> Play Demo
                    </Button>
                  )}

                  <Button
                    className="sink-btn"
                    disabled={runningAgent || isDemoRunning}
                    onClick={handleStageCoreAgent}
                  >
                    Stage All Core Assets
                  </Button>
                </div>
              </header>

              <SinkIslandStage>
                <div className="sink-bezel">
                  <div className="sink-bezel-label">
                    <span className="sink-bezel-pulse" aria-hidden="true" />
                    <span>Magnetic Notch Shelf</span>
                  </div>
                  <div className="sink-bezel-label">
                    <span>
                      {stagedIds.length > 0
                        ? `${totalKb} · ~${totalTokens} tok`
                        : "Drag up to stage"}
                    </span>
                  </div>
                </div>

                <SinkIslandShell>
                  {(islandState) => {
                    const activeDragAsset = islandState.draggingId
                      ? getAssetById(islandState.draggingId)
                      : undefined

                    return (
                      <>
                        {islandState.dropHot ? (
                          <div
                            className="sink-drop-mouth"
                            role="status"
                            aria-label="Magnetic drop mouth"
                          >
                            <div className="sink-catch-frame">
                              <div className="sink-catch-copy">
                                <span className="sink-catch-title">
                                  Drop to Stage
                                </span>
                                <span className="sink-catch-sub">
                                  {activeDragAsset
                                    ? `Release to catch ${activeDragAsset.filename} · ${activeDragAsset.sizeLabel}`
                                    : "Release to catch asset in shelf"}
                                </span>
                              </div>
                              <span className="sink-catch-chip">
                                + Catch ({stagedIds.length + 1})
                              </span>
                            </div>
                          </div>
                        ) : (
                          <SinkIslandPill
                            aria-label={
                              stagedIds.length > 0
                                ? `Toggle staged shelf (${stagedIds.length} staged)`
                                : "Toggle staged shelf (empty)"
                            }
                          >
                            <span className="sink-pill-left">
                              {stagedAssets.length > 0 ? (
                                <span
                                  className="sink-pill-stack"
                                  aria-hidden="true"
                                >
                                  {stagedAssets.map((item) => (
                                    <span
                                      key={item.id}
                                      className="sink-micro-badge"
                                      data-tone={item.tone}
                                    >
                                      {item.ext.slice(0, 2)}
                                    </span>
                                  ))}
                                </span>
                              ) : (
                                <span
                                  className="sink-lens"
                                  aria-hidden="true"
                                />
                              )}

                              <span className="sink-pill-label">
                                {islandState.dragging
                                  ? "Drag up to stage"
                                  : stagedIds.length > 0
                                    ? `${stagedIds.length} staged`
                                    : "Asset Shelf"}
                              </span>

                              {stagedIds.length > 0 && !islandState.dragging ? (
                                <span className="sink-pill-meta">
                                  {totalKb}
                                </span>
                              ) : null}
                            </span>

                            <span className="sink-pill-right">
                              {islandState.bundled ? (
                                <span className="sink-pill-copied">
                                  Copied ✓
                                </span>
                              ) : null}
                              <ChevronDownIcon />
                            </span>
                          </SinkIslandPill>
                        )}

                        <SinkIslandTray aria-label="Staged assets tray">
                          <div className="sink-tray-head">
                            <span className="sink-tray-heading">
                              Staged Context Shelf · {stagedIds.length} /{" "}
                              {DESK_ASSETS.length}
                            </span>
                            <Button
                              className="sink-tray-collapse"
                              onClick={() => controller.setExpanded(false)}
                            >
                              Collapse Tray
                            </Button>
                          </div>

                          {stagedAssets.length > 0 ? (
                            <ul className="sink-tray-list">
                              {stagedAssets.map((item) => (
                                <li key={item.id} className="sink-tray-row">
                                  <div className="sink-tray-file">
                                    <span
                                      className="sink-tray-ext"
                                      data-tone={item.tone}
                                    >
                                      {item.ext}
                                    </span>
                                    <div className="sink-tray-info">
                                      <span className="sink-tray-name">
                                        {item.filename}
                                      </span>
                                      <span className="sink-tray-desc">
                                        {item.summary}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="sink-tray-row-end">
                                    <span className="sink-tray-size">
                                      {item.sizeLabel}
                                    </span>
                                    <SinkIslandEject
                                      value={item.id}
                                      aria-label={`Eject ${item.filename}`}
                                    >
                                      <span aria-hidden="true">×</span> Eject
                                    </SinkIslandEject>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <div className="sink-tray-empty">
                              Shelf is empty — drag any asset upward into the
                              notch to stage it.
                            </div>
                          )}

                          <div className="sink-tray-footer">
                            <div className="sink-tray-actions">
                              <Button
                                className="sink-tray-btn"
                                disabled={stagedIds.length === 0}
                                onClick={() => controller.clearTray()}
                              >
                                Clear All
                              </Button>
                              <Button
                                className="sink-tray-btn"
                                data-tone="bundle"
                                disabled={stagedIds.length === 0}
                                onClick={(event) =>
                                  controller.bundleTray({
                                    event: event.nativeEvent,
                                    reason: "bundle-tray",
                                    copy: true,
                                  })
                                }
                              >
                                Bundle Context
                              </Button>
                            </div>
                            {islandState.bundled ? (
                              <span
                                className="sink-tray-receipt"
                                role="status"
                                aria-label="Bundle confirmation"
                              >
                                Copied ✓
                              </span>
                            ) : null}
                          </div>
                        </SinkIslandTray>
                      </>
                    )
                  }}
                </SinkIslandShell>

                <div className="sink-runway">
                  <div className="sink-runway-arrow">
                    <UpArrowIcon />
                    <span>
                      {isDropHot
                        ? "Drop Mouth Open — Release Now"
                        : "Drag Any File Upward Into The Dynamic Island"}
                    </span>
                    <UpArrowIcon />
                  </div>
                  <p className="sink-runway-hint">
                    Approach within 95px of the top notch to swell the catch
                    frame, or use Arrow keys + Enter.
                  </p>
                </div>

                <SinkIslandDesk aria-label="Studio desk assets">
                  {DESK_ASSETS.map((asset) => {
                    const isStaged = stagedIds.includes(asset.id)
                    return (
                      <div key={asset.id} className="sink-bay">
                        {isStaged ? (
                          <div
                            className="sink-empty-bay"
                            data-empty-bay={asset.id}
                          >
                            <span className="sink-empty-bay-tag">
                              In Shelf
                            </span>
                            <span className="sink-empty-bay-name">
                              {asset.filename}
                            </span>
                          </div>
                        ) : (
                          <SinkIslandAsset
                            value={asset.id}
                            aria-label={`Drag or stage ${asset.filename} (${asset.kind}, ${asset.sizeLabel})`}
                          >
                            <div className="sink-card-top">
                              <span
                                className="sink-ext-tag"
                                data-tone={asset.tone}
                              >
                                {asset.ext}
                              </span>
                              <span className="sink-card-size">
                                {asset.sizeLabel}
                              </span>
                            </div>

                            <div
                              className="sink-card-preview"
                              aria-hidden="true"
                            >
                              {asset.previewLines.map((line) => (
                                <span key={line} className="sink-preview-line">
                                  {line}
                                </span>
                              ))}
                            </div>

                            <div className="sink-card-body">
                              <span className="sink-card-name">
                                {asset.filename}
                              </span>
                              <span className="sink-card-summary">
                                {asset.summary}
                              </span>
                            </div>

                            <div className="sink-card-foot">
                              <span className="sink-card-drag-cue">
                                Drag ↑
                              </span>
                              <span>~{asset.tokens} tok</span>
                            </div>
                          </SinkIslandAsset>
                        )}
                      </div>
                    )
                  })}
                </SinkIslandDesk>

                <SinkIslandGhost>
                  {(ghostState) => {
                    const activeAsset = ghostState.draggingId
                      ? getAssetById(ghostState.draggingId)
                      : undefined
                    return activeAsset ? (
                      <div className="sink-ghost-card">
                        <span
                          className="sink-ext-tag"
                          data-tone={activeAsset.tone}
                        >
                          {activeAsset.ext}
                        </span>
                        <div className="sink-ghost-meta">
                          <span className="sink-ghost-name">
                            {activeAsset.filename}
                          </span>
                          <span className="sink-ghost-sub">
                            {ghostState.dropHot
                              ? "Release to stage"
                              : activeAsset.sizeLabel}
                          </span>
                        </div>
                      </div>
                    ) : null
                  }}
                </SinkIslandGhost>

                <footer className="sink-desk-footer">
                  <div className="sink-metrics">
                    <span>
                      Desk:{" "}
                      <strong className="sink-metric-strong">
                        {DESK_ASSETS.length - stagedIds.length}/
                        {DESK_ASSETS.length}
                      </strong>
                    </span>
                    <span>
                      Shelf:{" "}
                      <strong className="sink-metric-strong">
                        {stagedIds.length}
                      </strong>
                    </span>
                    <span>
                      Tokens:{" "}
                      <strong className="sink-metric-strong">
                        {totalTokens}
                      </strong>
                    </span>
                    <span>
                      Source:{" "}
                      <strong className="sink-metric-strong">
                        {lastSource}
                      </strong>
                    </span>
                  </div>

                  <div className="sink-manifest-strip">
                    {lastManifest ? (
                      <>
                        <span className="sink-manifest-copied">Copied ✓</span>
                        <span>
                          {lastManifest.files.join(", ")} (
                          {lastManifest.totalKb} · ~{lastManifest.totalTokens}{" "}
                          tok)
                        </span>
                      </>
                    ) : agentStatus ? (
                      <span>{agentStatus}</span>
                    ) : (
                      <span>
                        Tip: Drag multiple assets up, then click the pill to
                        bundle context.
                      </span>
                    )}
                  </div>
                </footer>
              </SinkIslandStage>
            </>
          )
        }}
      </SinkIslandRoot>
    </div>
  )
}
