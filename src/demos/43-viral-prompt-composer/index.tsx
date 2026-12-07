"use client"

import { createAgent, type AgentComponent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Textarea } from "@ui-sdk/react/textarea"
import {
  createTokenInputController,
  TokenInput,
  TokenInputEditor,
  TokenInputToken,
  TokenInputTokenRemove,
  type Token,
  type TokenInputValue,
} from "@ui-sdk/react/token-input"
import {
  createTriggerMenuController,
  TriggerMenu,
  TriggerMenuContent,
  TriggerMenuEmpty,
  TriggerMenuInput,
  TriggerMenuItem,
  TriggerMenuItemIcon,
  TriggerMenuList,
  TriggerMenuStatus,
  type TriggerDefinition,
  type TriggerMenuDataItem,
} from "@ui-sdk/react/trigger-menu"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react"
import { flushSync } from "react-dom"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  ARTIFACT_ITEMS,
  COMMAND_ITEMS,
  compileDispatchAst,
  DEMO_BASELINE_TOKENS,
  extractTokens,
  formatClockStamp,
  INITIAL_CONTEXT_TOKENS,
  INITIAL_PROMPT_TEXT,
  PEOPLE_ITEMS,
  QUICK_TOKEN_PRESETS,
  tokenizeTrailingText,
  type DispatchRecord,
  type QuickTokenPreset,
} from "./data"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "43-viral-prompt-composer",
  number: "V06",
  title: "Trigger & Token Spatial Composer",
  subtitle:
    "Tactile Linear and Notion spatial composer uniting atomic TokenInput context chips with caret-anchored @mention, /slash, and #artifact TriggerMenu popups and live AST compilation.",
  inspiredBy: "Linear Composer · Notion Slash · Cursor",
  uiSdkBehaviors: ["TriggerMenu", "TokenInput", "Button", "Field", "createAgent"],
  agentHighlight:
    "1 agent.act() sequence injects structured TokenInput context chips, composes a /canary slash prompt, and dispatches the compiled AST card cleanly.",
} as const

type AgentRunSummary = {
  readonly ok: boolean
  readonly steps: number
  readonly elapsedMs: number
  readonly message: string
}

const PEOPLE_LOOKUP = new Map(PEOPLE_ITEMS.map((item) => [item.value, item]))
const COMMAND_LOOKUP = new Map(COMMAND_ITEMS.map((item) => [item.value, item]))
const ARTIFACT_LOOKUP = new Map(ARTIFACT_ITEMS.map((item) => [item.value, item]))

const COMPOSER_TRIGGERS: TriggerDefinition<string>[] = [
  {
    char: "@",
    boundary: "word",
    type: "mention",
    items: PEOPLE_ITEMS.map((person) => ({
      value: person.value,
      label: person.label,
      keywords: person.keywords,
    })),
    insert: (item) => `@${item.value} `,
  },
  {
    char: "/",
    boundary: "word",
    type: "command",
    items: COMMAND_ITEMS.map((cmd) => ({
      value: cmd.value,
      label: cmd.label,
      keywords: cmd.keywords,
    })),
    insert: (item) => `/${item.value} `,
  },
  {
    char: "#",
    boundary: "word",
    type: "ref",
    items: ARTIFACT_ITEMS.map((artifact) => ({
      value: artifact.value,
      label: artifact.label,
      keywords: artifact.keywords,
    })),
    insert: (item) => `#${item.value} `,
  },
]

function PlayGlyph() {
  return (
    <svg className="vpc-svg-icon" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
      <path d="M2.6 1.7v8.6L10.2 6 2.6 1.7Z" />
    </svg>
  )
}

function StopGlyph() {
  return (
    <svg className="vpc-svg-icon" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
      <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.2" />
    </svg>
  )
}

function CloseGlyph() {
  return (
    <svg
      className="vpc-svg-xs"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M3 3l6 6M9 3 3 9" />
    </svg>
  )
}

function SendGlyph() {
  return (
    <svg
      className="vpc-svg-icon"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 7h9M7.8 3.2 11.5 7l-3.7 3.8" />
    </svg>
  )
}

function CheckGlyph() {
  return (
    <svg
      className="vpc-svg-icon"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.8 7.3 5.6 10l5.6-6" />
    </svg>
  )
}

function SparkGlyph() {
  return (
    <svg
      className="vpc-svg-icon"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 1.8 8.3 5.7 12.2 7 8.3 8.3 7 12.2 5.7 8.3 1.8 7 5.7 5.7 7 1.8Z" />
    </svg>
  )
}

function TokenTypeGlyph({ type }: { type: string }) {
  if (type === "mention") {
    return (
      <span className="vpc-chip-sigil" aria-hidden="true">
        @
      </span>
    )
  }
  if (type === "ref") {
    return (
      <span className="vpc-chip-sigil" aria-hidden="true">
        #
      </span>
    )
  }
  if (type === "command") {
    return (
      <span className="vpc-chip-sigil" aria-hidden="true">
        /
      </span>
    )
  }
  if (type === "guard") {
    return (
      <svg
        className="vpc-chip-svg"
        viewBox="0 0 12 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M6 1.5 9.8 3v2.7c0 2.3-1.5 4.1-3.8 4.9-2.3-.8-3.8-2.6-3.8-4.9V3L6 1.5Z" />
      </svg>
    )
  }
  return (
    <svg
      className="vpc-chip-svg"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="6" cy="6" r="3.6" />
      <circle cx="6" cy="6" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  )
}

function setTextareaAndEmitInput(el: HTMLTextAreaElement, nextValue: string) {
  const descriptor = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value"
  )
  descriptor?.set?.call(el, nextValue)
  el.selectionStart = nextValue.length
  el.selectionEnd = nextValue.length
  el.dispatchEvent(new Event("input", { bubbles: true }))
}

function preventFocusLoss(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault()
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [tokenController] = useState(createTokenInputController)
  const [triggerController] = useState(createTriggerMenuController)
  const [localAgent] = useState<GalleryAgent | null>(() =>
    externalAgent ? null : createAgent()
  )
  const activeAgent = externalAgent ?? localAgent

  const [contextValue, setContextValue] = useState<TokenInputValue>(
    INITIAL_CONTEXT_TOKENS
  )
  const [promptText, setPromptText] = useState<string>(INITIAL_PROMPT_TEXT)
  const [activeTrigger, setActiveTrigger] = useState<string | null>(null)
  const [menuQuery, setMenuQuery] = useState<string>("")
  const [playing, setPlaying] = useState<boolean>(false)
  const [demoPhase, setDemoPhase] = useState<string | null>(null)
  const [dispatchCount, setDispatchCount] = useState<number>(0)
  const [dispatchPulse, setDispatchPulse] = useState<boolean>(false)
  const [lastDispatch, setLastDispatch] = useState<DispatchRecord | null>(null)
  const [statusMessage, setStatusMessage] = useState<string>(
    "Type @, / or # inline — or press Enter in the token rail to mint chips"
  )
  const [agentRun, setAgentRun] = useState<AgentRunSummary | null>(null)
  const [snapshotCount, setSnapshotCount] = useState<number>(0)

  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const timersRef = useRef<Set<number>>(new Set())
  const runIdRef = useRef<number>(0)
  const playingRef = useRef<boolean>(false)
  const demoWritingRef = useRef<boolean>(false)
  const promptRef = useRef<string>(promptText)
  const contextRef = useRef<TokenInputValue>(contextValue)
  const dispatchCountRef = useRef<number>(dispatchCount)

  playingRef.current = playing
  promptRef.current = promptText
  contextRef.current = contextValue
  dispatchCountRef.current = dispatchCount

  const ast = useMemo(
    () => compileDispatchAst(promptText, contextValue),
    [promptText, contextValue]
  )

  const activeTokenKeys = useMemo(() => {
    const keys = new Set<string>()
    for (const tok of extractTokens(contextValue)) {
      keys.add(`${tok.type}:${tok.value}`)
    }
    return keys
  }, [contextValue])

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id)
    }
    timersRef.current.clear()
  }, [])

  const schedule = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id)
      fn()
    }, delayMs)
    timersRef.current.add(id)
    return id
  }, [])

  const runDemoWrite = useCallback((fn: () => void) => {
    demoWritingRef.current = true
    try {
      fn()
    } finally {
      demoWritingRef.current = false
    }
  }, [])

  const stopDemo = useCallback(
    (reason?: string) => {
      runIdRef.current += 1
      playingRef.current = false
      demoWritingRef.current = false
      clearTimers()
      if (triggerController.isOpen()) {
        triggerController.close({ reason: "imperative" })
      }
      setPlaying(false)
      setDemoPhase(null)
      if (reason) {
        setStatusMessage(reason)
      }
    },
    [clearTimers, triggerController]
  )

  useEffect(() => {
    return () => {
      runIdRef.current += 1
      clearTimers()
    }
  }, [clearTimers])

  useEffect(() => {
    if (!activeAgent) return
    const refresh = () => {
      const live: AgentComponent[] = activeAgent
        .snapshot()
        .filter((entry) => !entry.offPage && entry.component !== "more")
      setSnapshotCount(live.length)
    }
    const id = window.setTimeout(refresh, 0)
    return () => window.clearTimeout(id)
  }, [activeAgent, contextValue, promptText, dispatchCount])

  const dispatchCurrent = useCallback(
    (source: "human" | "demo" | "agent") => {
      const currentAst = compileDispatchAst(promptRef.current, contextRef.current)
      if (!currentAst.ready) {
        setStatusMessage("Add a command, mention, or token before dispatching")
        return null
      }
      const nextIndex = dispatchCountRef.current + 1
      const id = `DSP-${String(nextIndex).padStart(2, "0")}`
      const record: DispatchRecord = {
        id,
        timestamp: formatClockStamp(),
        source,
        ast: currentAst,
        rawPrompt: promptRef.current.trim(),
      }
      setDispatchCount(nextIndex)
      setLastDispatch(record)
      setDispatchPulse(true)
      setStatusMessage(
        `Dispatched ${id} · ${currentAst.command?.name ?? "custom"} (${currentAst.nodeCount} AST nodes)`
      )
      schedule(() => {
        setDispatchPulse(false)
      }, 1800)
      return record
    },
    [schedule]
  )

  const handleContextValueChange = useCallback(
    (
      next: TokenInputValue,
      details: { reason: string; removed: Token[]; source: string }
    ) => {
      if (
        playingRef.current &&
        !demoWritingRef.current &&
        details.source !== "agent"
      ) {
        stopDemo("Stopped demo on manual token edit")
      }
      contextRef.current = next
      try {
        flushSync(() => {
          setContextValue(next)
        })
      } catch {
        setContextValue(next)
      }
      if (details.removed.length > 0) {
        const names = details.removed.map((token) => token.label).join(", ")
        setStatusMessage(`Removed chip ${names}`)
      } else if (details.source === "agent") {
        setStatusMessage("Agent updated structured context token rail")
      }
    },
    [stopDemo]
  )

  const handleTokenRailSubmit = useCallback(
    (value: TokenInputValue) => {
      const { next, created } = tokenizeTrailingText(value)
      if (created.length > 0) {
        tokenController.setValue(next, { reason: "imperative" })
        tokenController.focus({ at: "end" })
        setStatusMessage(
          `Minted chip ${created.map((token) => token.label).join(", ")}`
        )
      }
    },
    [tokenController]
  )

  const attachPresetChip = useCallback(
    (preset: QuickTokenPreset) => {
      if (playingRef.current) {
        stopDemo("Stopped demo on manual chip insert")
      }
      const current = tokenController.getValue()
      const exists = extractTokens(current).some(
        (token) => token.type === preset.type && token.value === preset.value
      )
      if (exists) {
        setStatusMessage(`${preset.label} is already attached in the context rail`)
        return
      }
      tokenController.insert(
        { type: preset.type, value: preset.value, label: preset.label },
        { at: "end", reason: "item-press" }
      )
      setStatusMessage(`Attached ${preset.label} chip to context rail`)
    },
    [stopDemo, tokenController]
  )

  const handlePromptValueChange = useCallback(
    (next: string, details: { source: string }) => {
      if (
        playingRef.current &&
        !demoWritingRef.current &&
        details.source !== "agent"
      ) {
        stopDemo("Stopped demo on manual typing")
      }
      promptRef.current = next
      setPromptText(next)
      if (details.source === "agent") {
        setStatusMessage("Agent composed inline slash command")
      }
    },
    [stopDemo]
  )

  const handleTriggerButtonClick = useCallback(
    (triggerChar: "@" | "/" | "#") => {
      if (playingRef.current) {
        stopDemo()
      }
      const el = textareaRef.current
      if (el) {
        el.focus()
        const needsSpace =
          el.value.length > 0 &&
          !/\s$/.test(el.value.slice(0, el.selectionStart))
        if (needsSpace) {
          const before = el.value.slice(0, el.selectionStart)
          const after = el.value.slice(el.selectionEnd)
          const next = `${before} ${after}`
          setTextareaAndEmitInput(el, next)
          const caret = before.length + 1
          el.selectionStart = caret
          el.selectionEnd = caret
          setPromptText(next)
        }
      }
      void triggerController.open({ trigger: triggerChar })
      setStatusMessage(`Opened ${triggerChar} suggestion menu at caret`)
    },
    [stopDemo, triggerController]
  )

  const handleReset = useCallback(() => {
    stopDemo()
    tokenController.setValue(INITIAL_CONTEXT_TOKENS, { reason: "reset" })
    setContextValue(INITIAL_CONTEXT_TOKENS)
    setPromptText(INITIAL_PROMPT_TEXT)
    if (textareaRef.current) {
      setTextareaAndEmitInput(textareaRef.current, INITIAL_PROMPT_TEXT)
    }
    setDispatchPulse(false)
    setLastDispatch(null)
    setAgentRun(null)
    setStatusMessage("Reset composer workspace to default release tokens")
  }, [stopDemo, tokenController])

  const startPlayDemo = useCallback(() => {
    if (playingRef.current) {
      stopDemo("Choreography stopped")
      return
    }
    runIdRef.current += 1
    const runId = runIdRef.current
    clearTimers()
    playingRef.current = true
    setPlaying(true)
    setDispatchPulse(false)
    setDemoPhase("1/6 · TYPING")
    setStatusMessage("Play Demo: composing release instruction with live triggers")

    const guard = (fn: () => void) => {
      if (runIdRef.current !== runId) return
      fn()
    }

    runDemoWrite(() => {
      tokenController.setValue(DEMO_BASELINE_TOKENS, { reason: "imperative" })
      contextRef.current = DEMO_BASELINE_TOKENS
      setContextValue(DEMO_BASELINE_TOKENS)
      promptRef.current = ""
      setPromptText("")
      if (textareaRef.current) {
        textareaRef.current.focus()
        setTextareaAndEmitInput(textareaRef.current, "")
      }
    })

    const typeSequence = (prefix: string, chars: string, startMs: number, stepMs: number) => {
      let acc = prefix
      for (let i = 0; i < chars.length; i += 1) {
        acc += chars[i]
        const snapshot = acc
        schedule(
          () =>
            guard(() => {
              runDemoWrite(() => {
                const el = textareaRef.current
                if (el) {
                  setTextareaAndEmitInput(el, snapshot)
                }
                promptRef.current = snapshot
                setPromptText(snapshot)
              })
            }),
          startMs + i * stepMs
        )
      }
    }

    typeSequence("", "Ship ", 260, 125)

    schedule(
      () =>
        guard(() => {
          setDemoPhase("2/6 · @MENTION")
          setStatusMessage("Play Demo: triggering @ people menu at caret")
          runDemoWrite(() => {
            const el = textareaRef.current
            if (el) {
              el.focus()
              el.selectionStart = el.value.length
              el.selectionEnd = el.value.length
            }
            void triggerController.open({ trigger: "@" })
          })
        }),
      1150
    )

    typeSequence("Ship @", "ma", 1750, 210)

    schedule(
      () =>
        guard(() => {
          runDemoWrite(() => {
            const el = textareaRef.current
            if (el && triggerController.isOpen()) {
              triggerController.insert("@maya ")
              triggerController.close({ reason: "item-press" })
              promptRef.current = el.value
              setPromptText(el.value)
            } else {
              const next = "Ship @maya "
              if (el) setTextareaAndEmitInput(el, next)
              promptRef.current = next
              setPromptText(next)
            }
          })
          setStatusMessage("Play Demo: selected @maya from TriggerMenu")
        }),
      2500
    )

    typeSequence("Ship @maya ", "with ", 2920, 130)

    schedule(
      () =>
        guard(() => {
          setDemoPhase("3/6 · /SLASH")
          setStatusMessage("Play Demo: triggering / slash command palette")
          runDemoWrite(() => {
            const el = textareaRef.current
            if (el) {
              el.focus()
              el.selectionStart = el.value.length
              el.selectionEnd = el.value.length
            }
            void triggerController.open({ trigger: "/" })
          })
        }),
      3950
    )

    typeSequence("Ship @maya with /", "can", 4550, 190)

    schedule(
      () =>
        guard(() => {
          runDemoWrite(() => {
            const el = textareaRef.current
            if (el && triggerController.isOpen()) {
              triggerController.insert("/canary ")
              triggerController.close({ reason: "item-press" })
              promptRef.current = el.value
              setPromptText(el.value)
            } else {
              const next = "Ship @maya with /canary "
              if (el) setTextareaAndEmitInput(el, next)
              promptRef.current = next
              setPromptText(next)
            }
          })
          setStatusMessage("Play Demo: selected /canary executable command")
        }),
      5350
    )

    schedule(
      () =>
        guard(() => {
          setDemoPhase("4/6 · #PR CHIP")
          runDemoWrite(() => {
            tokenController.insert(
              { type: "ref", value: "pr-412", label: "#pr-412" },
              { at: "end", reason: "item-press" }
            )
          })
          setStatusMessage("Play Demo: attached #pr-412 chip into TokenInput rail")
        }),
      6050
    )

    schedule(
      () =>
        guard(() => {
          setDemoPhase("5/6 · COMPILED")
          setStatusMessage("Play Demo: AST compiled — dispatching release command")
        }),
      6800
    )

    schedule(
      () =>
        guard(() => {
          setDemoPhase("6/6 · DISPATCHED")
          dispatchCurrent("demo")
        }),
      7300
    )

    schedule(
      () =>
        guard(() => {
          playingRef.current = false
          setPlaying(false)
          setDemoPhase(null)
        }),
      8500
    )
  }, [
    clearTimers,
    dispatchCurrent,
    runDemoWrite,
    schedule,
    stopDemo,
    tokenController,
    triggerController,
  ])

  const runAgentMission = useCallback(async () => {
    if (!activeAgent) return
    if (playingRef.current) {
      stopDemo()
    }
    const startMs = performance.now()
    const targetTokens: TokenInputValue = [
      { id: "agent-maya", type: "mention", value: "maya", label: "@maya" },
      { id: "agent-pr", type: "ref", value: "pr-412", label: "#pr-412" },
      { id: "agent-env", type: "env", value: "prod", label: "env:prod" },
      {
        id: "agent-guard",
        type: "guard",
        value: "p99<120ms",
        label: "guard:p99<120ms",
      },
      { id: "agent-wave", type: "env", value: "wave:10pct", label: "env:wave:10pct" },
    ]
    const targetPrompt = "Ship @maya with /canary #pr-412 — verify p99 budget"

    const result = await activeAgent.act({
      steps: [
        { ref: "Context tokens", action: "setValue", args: [targetTokens] },
        { ref: "Command prompt", action: "setValue", args: [targetPrompt] },
        { ref: "Dispatch Command", action: "press" },
      ],
    })

    const elapsedMs = Math.max(1, Math.round(performance.now() - startMs))
    setAgentRun({
      ok: result.ok,
      steps: result.steps.length,
      elapsedMs,
      message: result.ok
        ? "Injected context chips, composed /canary #pr-412, and dispatched AST"
        : result.error?.message ?? "Agent step failed",
    })
  }, [activeAgent, stopDemo])

  const triggerMeta =
    activeTrigger === "@"
      ? { title: "People & Agents", hint: "MENTION" }
      : activeTrigger === "/"
        ? { title: "Slash Commands", hint: "EXECUTE" }
        : activeTrigger === "#"
          ? { title: "PRs & Artifacts", hint: "LINK REF" }
          : { title: "Suggestions", hint: "INLINE" }

  const tokenCount = ast.tokens.length
  const statusTone = dispatchPulse
    ? "emerald"
    : playing
      ? "orange"
      : activeTrigger
        ? "violet"
        : "neutral"

  const statusPillLabel = dispatchPulse && lastDispatch
    ? `SENT · ${lastDispatch.id}`
    : demoPhase
      ? `DEMO ${demoPhase}`
      : activeTrigger
        ? `MENU · ${activeTrigger}`
        : `READY · ${ast.nodeCount} AST`

  return (
    <section
      className="demo-viral-prompt-composer"
      aria-label="V06 Trigger and Token Spatial Composer"
      data-dispatched={dispatchPulse ? "pulse" : undefined}
      data-playing={playing ? "" : undefined}
    >
      <div className="vpc-stage">
        <header className="vpc-studio-bar">
          <div className="vpc-studio-brand">
            <span className="vpc-studio-code">{meta.number}</span>
            <h1 className="vpc-studio-title">{meta.title}</h1>
            <span className="vpc-status-pill" data-tone={statusTone}>
              <span className="vpc-status-dot" aria-hidden="true" />
              {statusPillLabel}
            </span>
          </div>

          <div className="vpc-studio-actions">
            <Button
              className="vpc-play-btn"
              data-playing={playing ? "" : undefined}
              onClick={startPlayDemo}
            >
              {playing ? <StopGlyph /> : <PlayGlyph />}
              <span>{playing ? "Stop" : "Play Demo"}</span>
            </Button>

            <Button
              className="vpc-agent-btn"
              onClick={() => void runAgentMission()}
            >
              <SparkGlyph />
              <span>Agent Run</span>
            </Button>

            <Button className="vpc-reset-btn" onClick={handleReset}>
              Reset
            </Button>
          </div>
        </header>

        <div className="vpc-composer-card" data-menu-open={activeTrigger ? "" : undefined}>
          <div className="vpc-card-chrome">
            <div className="vpc-chrome-left">
              <span className="vpc-chrome-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="vpc-chrome-path">REL-412 / SPATIAL COMPOSER</span>
            </div>
            <div className="vpc-chrome-keys" aria-hidden="true">
              <kbd>@</kbd>
              <span>Mention</span>
              <kbd>/</kbd>
              <span>Slash</span>
              <kbd>#</kbd>
              <span>Artifact</span>
              <kbd>⌫</kbd>
              <span>Pop Chip</span>
            </div>
          </div>

          <div className="vpc-rail-section">
            <div className="vpc-rail-top">
              <span className="vpc-section-tag">
                01 · CONTEXT TOKEN RAIL
                <span className="vpc-chip-count">{tokenCount} chips</span>
              </span>
              <div className="vpc-quick-presets" role="group" aria-label="Quick context chips">
                {QUICK_TOKEN_PRESETS.map((preset) => {
                  const attached = activeTokenKeys.has(
                    `${preset.type}:${preset.value}`
                  )
                  return (
                    <Button
                      key={preset.id}
                      className="vpc-preset-pill"
                      data-token-type={preset.type}
                      data-attached={attached ? "" : undefined}
                      aria-label={preset.buttonLabel}
                      onMouseDown={preventFocusLoss}
                      onClick={() => attachPresetChip(preset)}
                    >
                      <span aria-hidden="true">+</span>
                      {preset.label}
                    </Button>
                  )
                })}
              </div>
            </div>

            <Field className="vpc-field vpc-rail-field">
              <FieldLabel className="vpc-sr-only">Context tokens</FieldLabel>
              <TokenInput
                controller={tokenController}
                value={contextValue}
                onValueChange={handleContextValueChange}
                onSubmit={handleTokenRailSubmit}
                tokenDeletion="whole"
                submitShortcut="enter"
                getTokenDescription={(token) => `${token.type} context chip`}
                renderToken={(token) => (
                  <TokenInputToken className="vpc-chip">
                    <TokenTypeGlyph type={token.type} />
                    <span className="vpc-chip-text">{token.label}</span>
                    <TokenInputTokenRemove className="vpc-chip-remove">
                      <CloseGlyph />
                    </TokenInputTokenRemove>
                  </TokenInputToken>
                )}
              >
                <TokenInputEditor
                  className="vpc-token-editor"
                  placeholder="Type env:prod, guard:p99<120ms, @maya, or #pr-412 and press Enter…"
                />
              </TokenInput>
            </Field>
          </div>

          <div className="vpc-divider" role="separator" />

          <div className="vpc-editor-section">
            <div className="vpc-editor-top">
              <span className="vpc-section-tag">
                02 · INLINE TRIGGER COMPOSER
              </span>
              <span className="vpc-editor-hint">
                {activeTrigger
                  ? `Filtering ${activeTrigger}${menuQuery || "…"} · ↑↓ navigate · ↵ insert · Esc close`
                  : "Type @, /, or # anywhere · ⌘↵ dispatches"}
              </span>
            </div>

            <TriggerMenu
              controller={triggerController}
              triggers={COMPOSER_TRIGGERS}
              onOpenChange={(open, details) => {
                setActiveTrigger(open ? details.trigger : null)
                if (!open) {
                  setMenuQuery("")
                }
              }}
              onQueryChange={(query) => {
                setMenuQuery(query)
              }}
              onSelect={(value, details) => {
                setStatusMessage(
                  `Inserted ${details.trigger}${value} into command prompt`
                )
              }}
            >
              <Field className="vpc-field vpc-prompt-field">
                <FieldLabel className="vpc-sr-only">Command prompt</FieldLabel>
                <Textarea
                  ref={textareaRef}
                  className="vpc-prompt-textarea"
                  rows={3}
                  value={promptText}
                  onValueChange={handlePromptValueChange}
                  submitShortcut="mod+enter"
                  onSubmit={() => {
                    if (!triggerController.isOpen()) {
                      dispatchCurrent("human")
                    }
                  }}
                  placeholder="Ship @maya with /canary for #pr-412…"
                  render={<TriggerMenuInput />}
                />
              </Field>

              <div className="vpc-sr-only">
                <TriggerMenuStatus />
              </div>

              <TriggerMenuContent
                className="vpc-trigger-popup"
                side="bottom"
                align="start"
                sideOffset={6}
                collisionPadding={12}
              >
                <div className="vpc-popup-header" data-trigger={activeTrigger ?? ""}>
                  <span className="vpc-popup-title">{triggerMeta.title}</span>
                  <span className="vpc-popup-badge">{triggerMeta.hint}</span>
                </div>
                <TriggerMenuEmpty className="vpc-popup-empty">
                  {(state) =>
                    state.empty ? `No matches for "${state.query}"` : null
                  }
                </TriggerMenuEmpty>
                <TriggerMenuList className="vpc-popup-list">
                  {(state) =>
                    (state.items as TriggerMenuDataItem<string>[]).map((item) => {
                      if (state.trigger === "@") {
                        const person = PEOPLE_LOOKUP.get(item.value)
                        return (
                          <TriggerMenuItem
                            key={`mention-${item.value}`}
                            value={item.value}
                            label={item.label}
                            className="vpc-popup-item"
                            data-kind="mention"
                          >
                            <TriggerMenuItemIcon className="vpc-item-avatar">
                              {person?.initials ?? "@"}
                            </TriggerMenuItemIcon>
                            <span className="vpc-item-main">
                              <span className="vpc-item-handle">
                                @{item.value}
                              </span>
                              <span className="vpc-item-sub">
                                {person?.role ?? "Collaborator"}
                              </span>
                            </span>
                            <span className="vpc-item-tag">ASSIGN</span>
                          </TriggerMenuItem>
                        )
                      }

                      if (state.trigger === "/") {
                        const cmd = COMMAND_LOOKUP.get(item.value)
                        return (
                          <TriggerMenuItem
                            key={`cmd-${item.value}`}
                            value={item.value}
                            label={item.label}
                            className="vpc-popup-item"
                            data-kind="command"
                          >
                            <TriggerMenuItemIcon className="vpc-item-cmd-icon">
                              /
                            </TriggerMenuItemIcon>
                            <span className="vpc-item-main">
                              <span className="vpc-item-handle">
                                /{item.value}
                              </span>
                              <span className="vpc-item-sub">
                                {cmd?.description ?? "Execute command"}
                              </span>
                            </span>
                            <span className="vpc-item-tag">
                              {cmd?.stage ?? "CMD"}
                            </span>
                          </TriggerMenuItem>
                        )
                      }

                      const artifact = ARTIFACT_LOOKUP.get(item.value)
                      return (
                        <TriggerMenuItem
                          key={`ref-${item.value}`}
                          value={item.value}
                          label={item.label}
                          className="vpc-popup-item"
                          data-kind="ref"
                        >
                          <TriggerMenuItemIcon className="vpc-item-ref-icon">
                            #
                          </TriggerMenuItemIcon>
                          <span className="vpc-item-main">
                            <span className="vpc-item-handle">
                              #{item.value}
                            </span>
                            <span className="vpc-item-sub">
                              {artifact?.title ?? "Artifact reference"}
                            </span>
                          </span>
                          <span className="vpc-item-tag">
                            {artifact?.badge ?? "REF"}
                          </span>
                        </TriggerMenuItem>
                      )
                    })
                  }
                </TriggerMenuList>
              </TriggerMenuContent>
            </TriggerMenu>
          </div>

          <div className="vpc-composer-footer">
            <div className="vpc-trigger-helpers" role="group" aria-label="Insert inline trigger">
              <Button
                className="vpc-helper-pill"
                data-kind="mention"
                onMouseDown={preventFocusLoss}
                onClick={() => handleTriggerButtonClick("@")}
              >
                Insert @
              </Button>
              <Button
                className="vpc-helper-pill"
                data-kind="command"
                onMouseDown={preventFocusLoss}
                onClick={() => handleTriggerButtonClick("/")}
              >
                Insert /
              </Button>
              <Button
                className="vpc-helper-pill"
                data-kind="ref"
                onMouseDown={preventFocusLoss}
                onClick={() => handleTriggerButtonClick("#")}
              >
                Insert #
              </Button>
            </div>

            <div className="vpc-footer-right">
              <span className="vpc-live-status-text" role="status" aria-live="polite">
                {statusMessage}
              </span>
              <Button
                className="vpc-dispatch-btn"
                data-dispatched={dispatchPulse ? "pulse" : undefined}
                disabled={!ast.ready}
                onClick={(_event, details) => {
                  dispatchCurrent(details.source === "agent" ? "agent" : "human")
                }}
              >
                {dispatchPulse ? <CheckGlyph /> : <SendGlyph />}
                <span>Dispatch Command</span>
              </Button>
            </div>
          </div>
        </div>

        <section
          className="vpc-ast-card"
          aria-label="Compiled Structured Dispatch Card"
          data-dispatched={dispatchPulse ? "pulse" : undefined}
        >
          <div className="vpc-ast-header">
            <div className="vpc-ast-header-left">
              <span className="vpc-ast-eyebrow">COMPILED STRUCTURED DISPATCH AST</span>
              <span className="vpc-ast-badge" data-state={dispatchPulse ? "dispatched" : ast.ready ? "live" : "empty"}>
                {dispatchPulse && lastDispatch
                  ? `CONFIRMED · ${lastDispatch.id}`
                  : ast.ready
                    ? "LIVE PARSE"
                    : "IDLE"}
              </span>
            </div>
            <div className="vpc-ast-metrics">
              <span>{ast.nodeCount} AST nodes</span>
              <span aria-hidden="true">·</span>
              <span>
                {lastDispatch
                  ? `Last ${lastDispatch.id} at ${lastDispatch.timestamp}`
                  : "0 dispatches"}
              </span>
            </div>
          </div>

          <div className="vpc-ast-grid">
            <div className="vpc-ast-cell" data-cell="assignee">
              <span className="vpc-ast-cell-label">Assignee</span>
              {ast.assignees.length > 0 ? (
                <div className="vpc-ast-pill-list">
                  {ast.assignees.map((assignee) => (
                    <div key={assignee.handle} className="vpc-ast-entry">
                      <span className="vpc-ast-chip" data-kind="mention">
                        {assignee.handle}
                      </span>
                      <span className="vpc-ast-sub">{assignee.role}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <span className="vpc-ast-empty">Unassigned</span>
              )}
            </div>

            <div className="vpc-ast-cell" data-cell="command">
              <span className="vpc-ast-cell-label">Command</span>
              {ast.command ? (
                <div className="vpc-ast-entry">
                  <span className="vpc-ast-chip" data-kind="command">
                    {ast.command.name}
                  </span>
                  <span className="vpc-ast-sub">{ast.command.description}</span>
                </div>
              ) : (
                <span className="vpc-ast-empty">No slash command</span>
              )}
            </div>

            <div className="vpc-ast-cell" data-cell="refs">
              <span className="vpc-ast-cell-label">Refs</span>
              {ast.refs.length > 0 ? (
                <div className="vpc-ast-pill-list">
                  {ast.refs.map((refItem) => (
                    <div key={refItem.tag} className="vpc-ast-entry">
                      <span className="vpc-ast-chip" data-kind="ref">
                        {refItem.tag}
                      </span>
                      <span className="vpc-ast-sub">{refItem.badge}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <span className="vpc-ast-empty">No artifacts linked</span>
              )}
            </div>

            <div className="vpc-ast-cell" data-cell="tokens">
              <span className="vpc-ast-cell-label">
                Tokens ({ast.tokens.length})
              </span>
              {ast.tokens.length > 0 ? (
                <div className="vpc-ast-token-wrap">
                  {ast.tokens.map((token) => (
                    <span
                      key={token.id ?? `${token.type}-${token.value}`}
                      className="vpc-ast-chip"
                      data-kind={token.type}
                    >
                      {token.label}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="vpc-ast-empty">0 context chips</span>
              )}
            </div>
          </div>

          <div className="vpc-wire-bar" data-dispatched={dispatchPulse ? "pulse" : undefined}>
            <span className="vpc-wire-prompt" aria-hidden="true">
              $
            </span>
            <code className="vpc-wire-code">{ast.cliPreview}</code>
            {lastDispatch ? (
              <span className="vpc-wire-receipt" data-source={lastDispatch.source}>
                <CheckGlyph />
                {lastDispatch.id}
              </span>
            ) : null}
          </div>
        </section>

        <footer className="vpc-agent-strip" aria-label="Agent Bridge Telemetry">
          <div className="vpc-agent-strip-left">
            <span className="vpc-agent-tag">UI-SDK AGENT BRIDGE</span>
            <span className="vpc-agent-stat">
              {snapshotCount} controls indexed · TokenInput + TriggerMenu + Textarea + Button
            </span>
          </div>
          <div className="vpc-agent-strip-right">
            {agentRun ? (
              <span className="vpc-agent-receipt" data-ok={agentRun.ok ? "" : undefined}>
                {agentRun.ok ? "✓" : "×"} {agentRun.steps} steps ({agentRun.elapsedMs}ms) ·{" "}
                {agentRun.message}
              </span>
            ) : (
              <span className="vpc-agent-hint">
                Click Agent Run to execute multi-step agent.act() live
              </span>
            )}
          </div>
        </footer>
      </div>
    </section>
  )
}
