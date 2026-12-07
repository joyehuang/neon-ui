"use client"

import type { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { useState } from "react"
import {
  DEMO_TIMELINE_STEPS,
  getSeverityLabel,
  INITIAL_ALERTS,
  type AlertItem,
} from "./data"
import {
  StackIslandCascade,
  StackIslandDismiss,
  StackIslandList,
  StackIslandRoot,
  StackIslandRow,
  StackIslandShell,
  StackIslandTrigger,
} from "./parts"
import {
  createStackIslandController,
  type StackIslandPublicState,
} from "./stack-island"
import "./styles.css"

export const meta = {
  id: "34-di-stack",
  number: "I12",
  title: "Dynamic Island · Alert Cascade",
  subtitle:
    "Kinetic obsidian notification-stack Dynamic Island that absorbs rapid developer event bursts, auto-promotes critical 502 alerts to slot #1 with a crimson pulse, cascades open like a spring accordion, and dismisses individual rows via horizontal pointer swipe.",
  inspiredBy: "Sonner · Apple Notification Stack · Linear Inbox",
  uiSdkBehaviors: [
    "definePrimitive",
    "createRovingFocus",
    "createUndoStack",
    "createFocusRecovery",
    "createController",
    "animateIn",
    "Button",
    "createAgent",
  ],
  agentHighlight:
    "Exposes pushAlert, dismissAlert, clearNonCritical, undoDismiss, setExpanded, playDemo, and stopDemo directly on the stack-island primitive so an agent can inject incidents, triage alerts, undo dismissals, or drive the full choreography in one agent.act() call.",
} as const

function ChevronIcon() {
  return (
    <svg
      className="di-stack-chevron"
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

function DismissIcon() {
  return (
    <svg
      className="di-stack-close-svg"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M3.5 3.5 10.5 10.5M10.5 3.5 3.5 10.5" />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg
      className="di-stack-btn-icon"
      viewBox="0 0 14 14"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M3.5 2.4 11.4 7 3.5 11.6V2.4Z" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg
      className="di-stack-btn-icon"
      viewBox="0 0 14 14"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
    </svg>
  )
}

function renderCompactPips(alerts: readonly AlertItem[]) {
  const pips = alerts.slice(0, 4)
  if (pips.length === 0) {
    return (
      <span className="di-pill-pips" aria-hidden="true">
        <span className="di-pip di-pip-quiet" />
      </span>
    )
  }
  return (
    <span className="di-pill-pips" aria-hidden="true">
      {pips.map((alert) => (
        <span
          key={alert.id}
          className="di-pip"
          data-severity={alert.severity}
        />
      ))}
    </span>
  )
}

function toDomEvent(event: unknown): Event | undefined {
  if (!event || typeof event !== "object") return undefined
  if ("nativeEvent" in event) {
    const native = (event as { nativeEvent?: unknown }).nativeEvent
    return native instanceof Event ? native : undefined
  }
  return event instanceof Event ? event : undefined
}

function renderStageContent(
  state: StackIslandPublicState,
  controller: ReturnType<typeof createStackIslandController>,
  lastSource: string
) {
  const topAlert = state.alerts[0] ?? null
  const hasNonCritical = state.warningCount + state.successCount > 0

  return (
    <div className="di-stack-stage">
      <header className="di-stack-topbar">
        <div className="di-stack-title-group">
          <span className="di-stack-code">I12</span>
          <div className="di-stack-heading-copy">
            <p className="di-stack-eyebrow">Dynamic Island · Alert Cascade</p>
            <p className="di-stack-subcopy">
              Spring notification stack · Critical auto-promotion · Swipe &gt;70px
            </p>
          </div>
        </div>

        <div className="di-stack-telemetry">
          <span
            className="di-metric-chip"
            data-tone={state.criticalCount > 0 ? "critical" : "muted"}
          >
            <span className="di-metric-dot" data-severity="critical" />
            {state.criticalCount} P0
          </span>
          <span
            className="di-metric-chip"
            data-tone={state.warningCount > 0 ? "warning" : "muted"}
          >
            <span className="di-metric-dot" data-severity="warning" />
            {state.warningCount} Warn
          </span>
          <span
            className="di-metric-chip"
            data-tone={state.successCount > 0 ? "success" : "muted"}
          >
            <span className="di-metric-dot" data-severity="success" />
            {state.successCount} OK
          </span>
          <span className="di-source-chip" data-source={lastSource}>
            {lastSource}
          </span>
        </div>
      </header>

      <div className="di-stack-viewport">
        <div className="di-device-status" aria-hidden="true">
          <span className="di-device-clock">09:41</span>
          <span className="di-device-cluster">
            {state.hasCritical ? "fra1 · incident active" : "iad1 · nominal"}
          </span>
        </div>

        <div className="di-island-anchor">
          <StackIslandShell className="di-island-shell">
            <StackIslandTrigger
              className="di-island-trigger"
              aria-label="Toggle Alert Cascade"
            >
              <span className="di-trigger-left">
                {renderCompactPips(state.alerts)}
                <span className="di-trigger-title">
                  {state.expanded
                    ? state.hasCritical
                      ? "Critical Incident Queue"
                      : "Alert Cascade"
                    : topAlert
                      ? topAlert.title
                      : "All Quiet"}
                </span>
              </span>

              <span className="di-trigger-right">
                {state.expanded && state.hasCritical && (
                  <span className="di-critical-pill">P0 TOP</span>
                )}
                <span
                  className="di-count-badge"
                  data-critical={state.hasCritical ? "" : undefined}
                  data-empty={state.alerts.length === 0 ? "" : undefined}
                >
                  {state.alerts.length}
                </span>
                <ChevronIcon />
              </span>
            </StackIslandTrigger>

            <StackIslandCascade
              className="di-island-cascade"
              aria-label="Alert Stack"
            >
              <StackIslandList className="di-alert-list" aria-label="Active Alerts">
                {state.visibleAlerts.length === 0 ? (
                  <div className="di-empty-card" role="status">
                    <span className="di-empty-dot" aria-hidden="true" />
                    <div className="di-empty-copy">
                      <span className="di-empty-title">All Clear</span>
                      <span className="di-empty-sub">
                        {state.canUndo
                          ? "Stack cleared · Undo Dismiss restores previous alerts"
                          : "No pending production events"}
                      </span>
                    </div>
                  </div>
                ) : (
                  state.visibleAlerts.map((alert, index) => (
                    <StackIslandRow
                      key={alert.id}
                      value={alert.id}
                      index={index}
                      size={state.visibleAlerts.length}
                      severity={alert.severity}
                      className="di-alert-row"
                      aria-label={`${getSeverityLabel(alert.severity)} alert: ${alert.title}`}
                    >
                      {(rowState) => (
                        <>
                          <div className="di-row-backdrop" aria-hidden="true">
                            <span className="di-row-backdrop-label">
                              {rowState.swipeReady
                                ? "Release to dismiss"
                                : "Swipe right to dismiss →"}
                            </span>
                          </div>
                          <div className="di-row-card">
                            <span
                              className="di-row-led"
                              data-severity={alert.severity}
                              aria-hidden="true"
                            />
                            <div className="di-row-body">
                              <div className="di-row-head">
                                <span className="di-row-title">{alert.title}</span>
                                <span
                                  className="di-row-tag"
                                  data-severity={alert.severity}
                                >
                                  {alert.tag}
                                </span>
                                <span className="di-row-time">{alert.time}</span>
                              </div>
                              <p className="di-row-summary">
                                <span className="di-row-service">
                                  {alert.service}
                                </span>
                                <span className="di-row-sep" aria-hidden="true">
                                  ·
                                </span>
                                <span>{alert.summary}</span>
                              </p>
                            </div>
                            <StackIslandDismiss
                              value={alert.id}
                              className="di-row-dismiss"
                              aria-label={`Dismiss ${alert.title}`}
                            >
                              <DismissIcon />
                            </StackIslandDismiss>
                          </div>
                        </>
                      )}
                    </StackIslandRow>
                  ))
                )}
              </StackIslandList>

              <div className="di-cascade-footer">
                <span className="di-footer-hint">
                  {state.overflowCount > 0
                    ? `+${state.overflowCount} more queued`
                    : state.lastDismissedTitle
                      ? `Dismissed: ${state.lastDismissedTitle}`
                      : "Drag row right >70px or press Del"}
                </span>

                <div className="di-footer-actions">
                  <Button
                    className="di-footer-btn"
                    disabled={!state.canUndo}
                    focusableWhenDisabled
                    onClick={(event) =>
                      controller.undoDismiss({ event: toDomEvent(event) })
                    }
                  >
                    Undo Dismiss
                  </Button>
                  <Button
                    className="di-footer-btn"
                    disabled={!hasNonCritical}
                    focusableWhenDisabled
                    onClick={(event) =>
                      controller.clearNonCritical({ event: toDomEvent(event) })
                    }
                  >
                    Clear Non-Critical
                  </Button>
                  <Button
                    className="di-footer-btn di-footer-btn-strong"
                    disabled={state.alerts.length === 0}
                    focusableWhenDisabled
                    onClick={(event) =>
                      controller.clearAll({ event: toDomEvent(event) })
                    }
                  >
                    Clear All
                  </Button>
                </div>
              </div>
            </StackIslandCascade>
          </StackIslandShell>
        </div>

        <div className="di-stage-context">
          <div className="di-choreo-track" aria-label="Demo Choreography Steps">
            {DEMO_TIMELINE_STEPS.map((step, idx) => {
              const activeIndex = DEMO_TIMELINE_STEPS.findIndex(
                (entry) => entry.phase === state.demoPhase
              )
              const isActive = state.demoPhase === step.phase
              const isPassed =
                state.demoPhase === "complete" ||
                (activeIndex >= 0 && idx < activeIndex)
              return (
                <span
                  key={step.phase}
                  className="di-choreo-step"
                  data-active={isActive ? "" : undefined}
                  data-passed={isPassed ? "" : undefined}
                >
                  <span className="di-choreo-dot" aria-hidden="true" />
                  <span>{step.label}</span>
                </span>
              )
            })}
          </div>
          <p className="di-choreo-caption" role="status">
            {state.demoCaption}
          </p>
        </div>
      </div>

      <footer className="di-stack-dock">
        <div className="di-dock-primary">
          {state.playing ? (
            <Button
              className="di-dock-btn di-dock-btn-stop"
              onClick={(event) =>
                controller.stopDemo({ event: toDomEvent(event) })
              }
            >
              <StopIcon />
              <span>Stop</span>
            </Button>
          ) : (
            <Button
              className="di-dock-btn di-dock-btn-play"
              onClick={(event) =>
                controller.playDemo({ event: toDomEvent(event) })
              }
            >
              <PlayIcon />
              <span>Play Demo</span>
            </Button>
          )}
        </div>

        <span className="di-dock-divider" aria-hidden="true" />

        <div className="di-dock-bursts">
          <Button
            className="di-dock-btn"
            onClick={(event) =>
              controller.fireBurst({ event: toDomEvent(event) })
            }
          >
            Fire 3-Alert Burst
          </Button>
          <Button
            className="di-dock-btn di-dock-btn-critical"
            onClick={(event) =>
              controller.injectCritical({ event: toDomEvent(event) })
            }
          >
            <span className="di-btn-dot-critical" aria-hidden="true" />
            <span>Inject Critical 502</span>
          </Button>
          <Button
            className="di-dock-btn"
            onClick={(event) =>
              controller.resetStack({ event: toDomEvent(event) })
            }
          >
            Reset Stack
          </Button>
        </div>

        <span className="di-dock-keys" aria-hidden="true">
          ↑↓ · Del · ⌘Z · Esc
        </span>
      </footer>
    </div>
  )
}

export function Demo({
  agent: _externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}) {
  const [controller] = useState(() => createStackIslandController())
  const [lastSource, setLastSource] = useState("ready")

  return (
    <div className="demo-di-stack">
      <StackIslandRoot
        aria-label="Alert Cascade Island"
        className="di-stack-root"
        controller={controller}
        defaultAlerts={INITIAL_ALERTS}
        onAlertsChange={(_alerts, details) => setLastSource(details.source)}
        onExpandedChange={(_expanded, details) => setLastSource(details.source)}
        onPlayingChange={(_playing, details) => setLastSource(details.source)}
      >
        {(state) => renderStageContent(state, controller, lastSource)}
      </StackIslandRoot>
    </div>
  )
}
