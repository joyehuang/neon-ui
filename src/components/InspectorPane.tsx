"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import type { AgentComponent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import {
  Waterfall,
  WaterfallAxis,
  WaterfallBar,
  WaterfallCell,
  WaterfallColumnHeader,
  WaterfallHeaderRow,
  WaterfallRow,
  WaterfallRowHeader,
  type WaterfallData,
} from "@ui-sdk/react/waterfall"
import { useMemo, useState } from "react"
import {
  CONFIRM_GATE_STEPS,
  CYBER_OVERDRIVE_STEPS,
  SECRET_INJECTION_STEPS,
  SYNTHWAVE_CHILL_STEPS,
  type DeckAgent,
} from "../lib/agent"
import type { PendingConfirm, TelemetryEvent } from "../types"

type InspectorPaneProps = {
  agent: DeckAgent
  snapshot: AgentComponent[]
  onRefreshSnapshot: () => void
  lastActOutput: unknown
  onRunSteps: (title: string, steps: typeof CYBER_OVERDRIVE_STEPS) => Promise<void>
  pendingConfirm: PendingConfirm | null
  telemetry: TelemetryEvent[]
  agentTempoGuard: boolean
  onAgentTempoGuardChange: (checked: boolean, details: ChangeDetails<string>) => void
}

const MILLISECONDS_FORMAT = {
  style: "unit",
  unit: "millisecond",
  unitDisplay: "narrow",
} as const

export function InspectorPane({
  agent,
  snapshot,
  onRefreshSnapshot,
  lastActOutput,
  onRunSteps,
  pendingConfirm,
  telemetry,
  agentTempoGuard,
  onAgentTempoGuardChange,
}: InspectorPaneProps) {
  const [queryText, setQueryText] = useState("")
  const [queryOutput, setQueryOutput] = useState<unknown>(null)

  const handleQuery = async (textOverride?: string) => {
    const q = (textOverride ?? queryText).trim()
    const res = q ? await agent.query({ text: q }) : await agent.query({ closed: true })
    setQueryOutput(res)
  }

  const waterfallItems = useMemo<WaterfallData>(() => {
    if (telemetry.length === 0) {
      return [
        {
          value: "boot",
          label: "Deck Initialized",
          start: 0,
          duration: 18,
        },
      ]
    }
    const recent = telemetry.slice(0, 10).reverse()
    const base = recent[0].startMs
    return recent.map((item) => ({
      value: item.id,
      label: `${item.control} (${item.source})`,
      start: Math.max(0, Math.round(item.startMs - base)),
      duration: Math.max(8, Math.round(item.durationMs)),
    }))
  }, [telemetry])

  const telemetryMap = useMemo(
    () => new Map(telemetry.map((entry) => [entry.id, entry])),
    [telemetry]
  )

  return (
    // Keep inspector controls hidden from the agent bridge so macros target the synth deck cleanly.
    <aside data-agent-hidden="" className="inspector-pane">
      <Tabs defaultValue="bridge" className="inspector-tabs">
        <TabsList aria-label="Inspector Tabs">
          <TabsTab value="bridge">Agent Bridge</TabsTab>
          <TabsTab value="telemetry">Change Telemetry</TabsTab>
          <TabsTab value="why">Why ui-sdk</TabsTab>
        </TabsList>

        <TabsPanel value="bridge" className="inspector-panel">
          <div className="panel-section">
            <h2 className="panel-heading">Live Agent Macros (agent.act)</h2>
            <p className="panel-copy">
              One <code>agent.act()</code> call orchestrates multiple controls across the deck in a single round-trip.
            </p>

            <div className="macro-grid">
              <Button
                data-variant="solid"
                onClick={() => onRunSteps("Cyber Overdrive", CYBER_OVERDRIVE_STEPS)}
              >
                Run Cyber Overdrive Macro
              </Button>
              <Button
                onClick={() => onRunSteps("Synthwave Chill", SYNTHWAVE_CHILL_STEPS)}
              >
                Run Synthwave Chill Macro
              </Button>
              <Button
                onClick={() => onRunSteps("Secret Injection", SECRET_INJECTION_STEPS)}
              >
                Test Secret Injection
              </Button>
              <Button
                data-variant="destructive"
                onClick={() => onRunSteps("Confirm Gate", CONFIRM_GATE_STEPS)}
              >
                Test Confirm Gate
              </Button>
            </div>
          </div>

          <Dialog
            open={Boolean(pendingConfirm)}
            onOpenChange={(open) => {
              if (!open && pendingConfirm) {
                pendingConfirm.resolve(false)
              }
            }}
          >
            <DialogBackdrop />
            <DialogContent data-agent-hidden="" className="confirm-dialog">
              <p className="confirm-eyebrow">Human-in-the-Loop Gate (data-agent-confirm)</p>
              <DialogTitle>Approve Agent Action?</DialogTitle>
              <DialogDescription>
                Agent requested <strong>{pendingConfirm?.control}</strong>: “{pendingConfirm?.confirm}”
              </DialogDescription>
              <div className="confirm-actions">
                <Button
                  data-variant="solid"
                  onClick={() => pendingConfirm?.resolve(true)}
                >
                  Approve Agent Action
                </Button>
                <Button onClick={() => pendingConfirm?.resolve(false)}>
                  Deny Agent Action
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          <div className="panel-section">
            <div className="panel-head-row">
              <h2 className="panel-heading">Query &amp; Snapshot ({snapshot.length})</h2>
              <Button onClick={onRefreshSnapshot}>Refresh Snapshot</Button>
            </div>

            <div className="query-bar">
              <Field>
                <FieldLabel>Filter Components</FieldLabel>
                <Input
                  value={queryText}
                  onValueChange={(next) => setQueryText(next)}
                  placeholder="Try: Tempo, Voice, Grid, NEON-9942-X…"
                />
              </Field>
              <Button onClick={() => void handleQuery()}>Run query()</Button>
            </div>

            {queryOutput !== null && (
              <div className="code-box">
                <div className="code-title">agent.query() result</div>
                <pre>{JSON.stringify(queryOutput, null, 2)}</pre>
              </div>
            )}

            {lastActOutput !== null && (
              <div className="code-box">
                <div className="code-title">Last agent.act() result</div>
                <pre>{JSON.stringify(lastActOutput, null, 2)}</pre>
              </div>
            )}

            <div className="code-box code-box-tall">
              <div className="code-title">Live agent.snapshot()</div>
              <pre>{JSON.stringify(snapshot, null, 2)}</pre>
            </div>
          </div>
        </TabsPanel>

        <TabsPanel value="telemetry" className="inspector-panel">
          <div className="panel-section">
            <h2 className="panel-heading">Change Provenance &amp; Cancellation</h2>
            <Field className="guard-field">
              <Switch
                checked={agentTempoGuard}
                onCheckedChange={onAgentTempoGuardChange}
              >
                <SwitchThumb />
              </Switch>
              <div>
                <FieldLabel>Block Agent Tempo Changes</FieldLabel>
                <FieldDescription>
                  Calls <code>details.cancel()</code> inside Tempo BPM’s <code>onValueChange</code> whenever <code>details.source === "agent"</code>.
                </FieldDescription>
              </div>
            </Field>
          </div>

          <div className="panel-section">
            <h2 className="panel-heading">Interaction Waterfall</h2>
            <Waterfall
              aria-label="Change Telemetry Timeline"
              items={waterfallItems}
              format={MILLISECONDS_FORMAT}
              className="telemetry-waterfall"
            >
              <WaterfallHeaderRow>
                <WaterfallColumnHeader>Control</WaterfallColumnHeader>
                <WaterfallColumnHeader>Status</WaterfallColumnHeader>
                <WaterfallColumnHeader aria-label="Timeline">
                  <WaterfallAxis maxTicks={3} />
                </WaterfallColumnHeader>
              </WaterfallHeaderRow>
              {waterfallItems.map((item) => {
                const ev = telemetryMap.get(item.value)
                return (
                  <WaterfallRow key={item.value} value={item.value}>
                    <WaterfallRowHeader>{item.label}</WaterfallRowHeader>
                    <WaterfallCell>
                      {ev ? (
                        <span className="status-tag" data-status={ev.status}>
                          {ev.status}
                        </span>
                      ) : (
                        <span className="status-tag" data-status="applied">
                          ready
                        </span>
                      )}
                    </WaterfallCell>
                    <WaterfallBar />
                  </WaterfallRow>
                )
              })}
            </Waterfall>
          </div>

          <div className="panel-section">
            <h2 className="panel-heading">Recent Change Events</h2>
            <ul className="telemetry-list">
              {telemetry.length === 0 ? (
                <li className="telemetry-empty">
                  Tweak a slider, click a pad, or run an Agent Macro to inspect <code>ChangeDetails</code>.
                </li>
              ) : (
                telemetry.map((ev) => (
                  <li key={ev.id} className="telemetry-row" data-status={ev.status}>
                    <div className="telemetry-main">
                      <strong>{ev.control}</strong>
                      <span className="telemetry-val">{ev.value}</span>
                    </div>
                    <div className="telemetry-meta">
                      <span className="meta-pill" data-source={ev.source === "agent" ? "agent" : "human"}>
                        source: {ev.source}
                      </span>
                      <span className="meta-pill">reason: {ev.reason}</span>
                      <span className="status-tag" data-status={ev.status}>
                        {ev.status}
                      </span>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </div>
        </TabsPanel>

        <TabsPanel value="why" className="inspector-panel">
          <div className="pillar-list">
            <article className="pillar-card">
              <h3>1. Agent-Native 语义桥接 (createAgent + WebMCP)</h3>
              <p>
                其他 Headless UI 库只能让 Agent 靠截图或 ARIA Tree 盲点；<code>ui-sdk</code> 直接把页面组件映射为结构化 <code>snapshot()</code> 与批处理 <code>act()</code>，官方 Benchmark 显示工具调用减少 <strong>88%</strong>、Token 消耗减少 <strong>92%</strong>。
              </p>
            </article>

            <article className="pillar-card">
              <h3>2. 三大原生安全属性 (Confirm / Secret / Hidden)</h3>
              <p>
                <code>data-agent-confirm</code> 强制高危操作（如 Core Purge）挂起等待人类确认；<code>data-agent-secret</code> 允许写入但永远向 Agent 脱敏为 <code>"[redacted]"</code>；<code>data-agent-hidden</code> 让区域彻底隐身。
              </p>
            </article>

            <article className="pillar-card">
              <h3>3. 行为原语引擎 (definePrimitive + @ui-sdk/core)</h3>
              <p>
                左侧 4×4 音序器网格并非官方预设组件，而是用 <code>definePrimitive</code> + <code>createRovingFocus</code> + <code>createChange</code> 编写的跨框架行为原语，天然自带键盘导航、RTL 镜像与 Agent Action。
              </p>
            </article>

            <article className="pillar-card">
              <h3>4. 来源感知与可取消变更 (ChangeDetails)</h3>
              <p>
                每个回调都携带 <code>details.source</code>（区分 <code>mouse</code> / <code>keyboard</code> / <code>agent</code>）和 <code>details.reason</code>，并可用 <code>details.cancel()</code> 拦截受保护参数（如开启 Tempo 锁定）。
              </p>
            </article>

            <article className="pillar-card">
              <h3>5. 零样式级联层与无 Provider RTL</h3>
              <p>
                组件不耦合样式，仅暴露语义化 <code>data-slot</code> 和状态属性，配合 <code>@layer ui-sdk</code> 轻松定制赛博霓虹视觉；开启顶部 <strong>DOM X-Ray</strong> 和 <strong>RTL Layout</strong> 即可实时观察所有插槽与方向自动翻转。
              </p>
            </article>

            <div data-agent-hidden="" className="vault-recovery-card">
              <div className="vault-title">Hidden Recovery Token (data-agent-hidden)</div>
              <code className="vault-code">NEON-9942-X</code>
              <p>
                在 <strong>Agent Bridge</strong> 标签页里搜索 <code>NEON-9942-X</code> 或查看 <code>snapshot()</code>，Agent 完全无法读取此区域。
              </p>
            </div>
          </div>
        </TabsPanel>
      </Tabs>
    </aside>
  )
}
