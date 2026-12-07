"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemIcon,
  CommandItemText,
  CommandList,
  CommandPage,
  CommandSeparator,
  CommandShortcut,
  CommandStatus,
  createCommandController,
} from "@ui-sdk/react/command"
import { useShortcut, useShortcutHint } from "@ui-sdk/react/shortcuts"
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  CLUSTER_REGIONS,
  computeFuzzyHighlight,
  computeItemScore,
  DANGER_ITEMS,
  formatReleaseVersion,
  getPerformanceOption,
  getRegionOption,
  INITIAL_STUDIO_STATE,
  nextTheme,
  PAGE_META,
  PERFORMANCE_MODES,
  ROOT_GROUPS,
  TEAM_OWNERS,
  THEME_LABELS,
  type CommandIconId,
  type CommandPageId,
  type StudioState,
} from "./data"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "42-viral-command-lens",
  number: "V05",
  title: "Command Lens · Multi-Page ⌘K",
  subtitle:
    "Raycast-grade obsidian ⌘K command lens with spring height morphing, multi-page drill-down breadcrumbs, live fuzzy character highlighting, and guarded production ops.",
  inspiredBy: "Raycast · Linear · Paco Coursey cmdk",
  uiSdkBehaviors: [
    "Command",
    "@ui-sdk/core/text-match",
    "Shortcuts",
    "data-agent-confirm",
    "createAgent",
  ],
  agentHighlight:
    "Executes deep multi-page region deploys through Command via a single agent.act() sequence while gating Flush Production Edge Cache behind data-agent-confirm.",
}

type KeystrokeEntry = {
  readonly id: number
  readonly label: string
}

type FlashTarget = "cluster" | "release" | "theme" | "cache" | "perf" | "owner" | null

type ExecutionReceipt = {
  readonly source: "ready" | "keyboard" | "mouse" | "agent" | "demo" | "blocked"
  readonly message: string
}

function CommandGlyph({ icon }: { icon: CommandIconId }) {
  switch (icon) {
    case "globe":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
          <path d="M2.2 8h11.6M8 2a9.5 9.5 0 0 1 0 12M8 2a9.5 9.5 0 0 0 0 12" />
        </svg>
      )
    case "user":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <circle cx="8" cy="5.2" r="2.6" />
          <path d="M3 13.5c.8-2.4 2.5-3.6 5-3.6s4.2 1.2 5 3.6" strokeLinecap="round" />
        </svg>
      )
    case "bolt":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
          <path d="M9.2 1.8 3.6 9h4.1l-.9 5.2L12.4 7H8.3l.9-5.2Z" />
        </svg>
      )
    case "shield-alert":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 1.8 13.2 4v3.8c0 3.1-2.1 5.3-5.2 6.4-3.1-1.1-5.2-3.3-5.2-6.4V4L8 1.8Z" />
          <path d="M8 5.6v3.1M8 10.9h.01" strokeLinecap="round" />
        </svg>
      )
    case "palette":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
          <circle cx="6.2" cy="6.4" r="0.8" fill="currentColor" />
          <circle cx="9.8" cy="6.4" r="0.8" fill="currentColor" />
          <circle cx="6.4" cy="9.8" r="0.8" fill="currentColor" />
        </svg>
      )
    case "flame":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true">
          <path d="M8.4 1.9c.2 2.2 3.4 3.5 3.4 6.8a3.8 3.8 0 0 1-7.6 0c0-1.9 1.1-3.3 2.1-4.3.1 1.1.7 1.7 1.2 1.8-.3-1.4.1-3.1.9-4.3Z" />
        </svg>
      )
    case "server":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <rect x="2.2" y="2.6" width="11.6" height="4.2" rx="1.2" />
          <rect x="2.2" y="9.2" width="11.6" height="4.2" rx="1.2" />
          <circle cx="4.8" cy="4.7" r="0.6" fill="currentColor" />
          <circle cx="4.8" cy="11.3" r="0.6" fill="currentColor" />
        </svg>
      )
    case "gauge":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
          <path d="M2.6 11.4a6 6 0 1 1 10.8 0" />
          <path d="M8 9.2 11.2 6" />
          <circle cx="8" cy="9.4" r="1" fill="currentColor" />
        </svg>
      )
    case "trash":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2.8 4.4h10.4M6.2 4.4V2.8h3.6v1.6M4.4 4.4l.6 8.8h6l.6-8.8" />
        </svg>
      )
    case "rotate":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3.2 7.8a4.8 4.8 0 1 1 1.3 3.4" />
          <path d="M2.4 4.8v3.2h3.2" />
        </svg>
      )
    case "back":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12.5 8H3.8M7.2 4.5 3.7 8l3.5 3.5" />
        </svg>
      )
    case "check-circle":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="8" cy="8" r="5.8" />
          <path d="M5.6 8.2 7.2 9.8 10.6 6.3" />
        </svg>
      )
  }
}

function SearchLensIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <circle cx="7.2" cy="7.2" r="4.6" />
      <path d="m10.7 10.7 3 3" />
    </svg>
  )
}

function FuzzySubtitle({ text, query }: { text: string; query: string }) {
  const result = computeFuzzyHighlight(text, query)
  if (!result.matched) {
    return <span className="cl-item-sub">{text}</span>
  }
  return (
    <span className="cl-item-sub">
      {result.segments.map((segment, index) =>
        segment.match ? (
          <mark key={`${index}-${segment.text}`} className="cl-match-mark">
            {segment.text}
          </mark>
        ) : (
          <Fragment key={`${index}-${segment.text}`}>{segment.text}</Fragment>
        )
      )}
    </span>
  )
}

function MatchScoreChip({
  label,
  keywords,
  query,
}: {
  label: string
  keywords: readonly string[]
  query: string
}) {
  const score = computeItemScore(label, keywords, query)
  if (score <= 0) return null
  const pct = Math.min(100, Math.max(1, Math.round(score * 100)))
  return (
    <span className="cl-score-pill" aria-hidden="true">
      {pct}%
    </span>
  )
}

function formatKeyForTrail(event: KeyboardEvent<HTMLElement>): string | null {
  if (event.key === "Meta" || event.key === "Control" || event.key === "Shift" || event.key === "Alt") {
    return null
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    return "⌘K"
  }
  if (event.key === "ArrowDown") return "↓"
  if (event.key === "ArrowUp") return "↑"
  if (event.key === "Enter") return "↵"
  if (event.key === "Backspace") return "⌫"
  if (event.key === "Escape") return "Esc"
  if (event.key === "Tab") return "⇥"
  if (event.key.length === 1 && event.key.trim().length > 0) {
    return event.key
  }
  return null
}

function isCommandPageId(value: string | undefined): value is CommandPageId {
  return (
    value === "deploy" ||
    value === "owner" ||
    value === "performance" ||
    value === "danger"
  )
}

export function Demo({ agent: externalAgent }: { agent?: GalleryAgent }) {
  const [agent] = useState<GalleryAgent>(() => externalAgent ?? createAgent())
  const [controller] = useState(() => createCommandController())

  const [studio, setStudio] = useState<StudioState>(INITIAL_STUDIO_STATE)
  const [pages, setPages] = useState<string[]>([])
  const [query, setQuery] = useState("")
  const [navDir, setNavDir] = useState<"forward" | "back">("forward")
  const [demoPlaying, setDemoPlaying] = useState(false)
  const [agentBusy, setAgentBusy] = useState(false)
  const [flashTarget, setFlashTarget] = useState<FlashTarget>(null)
  const [keyTrail, setKeyTrail] = useState<readonly KeystrokeEntry[]>([])
  const [receipt, setReceipt] = useState<ExecutionReceipt>({
    source: "ready",
    message: "Press ⌘K to focus, type to fuzzy filter, or press Play Demo",
  })

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const measureRef = useRef<HTMLDivElement | null>(null)
  const keyIdRef = useRef(0)
  const timeoutsRef = useRef<number[]>([])
  const flashTimerRef = useRef<number | null>(null)
  const demoPlayingRef = useRef(false)
  const demoSteppingRef = useRef(false)
  const pagesLengthRef = useRef(0)
  const lastSourceRef = useRef<ExecutionReceipt["source"]>("keyboard")

  const focusHint = useShortcutHint("mod+k")
  const currentPageRaw = pages.length > 0 ? pages[pages.length - 1] : undefined
  const currentPage: CommandPageId | null = isCommandPageId(currentPageRaw)
    ? currentPageRaw
    : null

  const pushKeyTrail = useCallback((label: string) => {
    keyIdRef.current += 1
    const entry: KeystrokeEntry = { id: keyIdRef.current, label }
    setKeyTrail((prev) => [...prev.slice(-4), entry])
  }, [])

  const triggerFlash = useCallback((target: FlashTarget) => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current)
    }
    setFlashTarget(null)
    flashTimerRef.current = window.setTimeout(() => {
      setFlashTarget(target)
      flashTimerRef.current = window.setTimeout(() => {
        setFlashTarget(null)
        flashTimerRef.current = null
      }, 760)
    }, 16)
  }, [])

  const clearDemoTimers = useCallback(() => {
    for (const id of timeoutsRef.current) {
      window.clearTimeout(id)
    }
    timeoutsRef.current = []
  }, [])

  const stopDemo = useCallback(
    (announce = false) => {
      clearDemoTimers()
      demoSteppingRef.current = false
      if (demoPlayingRef.current) {
        demoPlayingRef.current = false
        setDemoPlaying(false)
        if (announce) {
          setReceipt({
            source: "ready",
            message: "Demo paused — Command Lens is ready for live input",
          })
        }
      }
    },
    [clearDemoTimers]
  )

  useEffect(() => {
    return () => {
      clearDemoTimers()
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current)
      }
    }
  }, [clearDemoTimers])

  useLayoutEffect(() => {
    const syncHeight = () => {
      const viewport = viewportRef.current
      const measure = measureRef.current
      if (!viewport || !measure) return
      const nextHeight = measure.getBoundingClientRect().height
      if (nextHeight > 0) {
        viewport.style.setProperty("--cl-list-h", `${Math.ceil(nextHeight)}px`)
      }
    }

    syncHeight()
    const measure = measureRef.current
    if (!measure || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(syncHeight)
    observer.observe(measure)
    return () => observer.disconnect()
  }, [pages, query])

  useShortcut(
    "mod+k",
    () => {
      stopDemo()
      controller.focus()
      pushKeyTrail("⌘K")
      setReceipt({
        source: "keyboard",
        message: "Focused Command Lens via ⌘K shortcut",
      })
    },
    { description: "Focus Command Lens" }
  )

  const resolveExecutionSource = (
    fallback: ExecutionReceipt["source"]
  ): ExecutionReceipt["source"] => {
    if (demoSteppingRef.current) return "demo"
    if (lastSourceRef.current === "agent") return "agent"
    return fallback
  }

  const executeFlushEdgeCache = useCallback(
    (source: ExecutionReceipt["source"]) => {
      setStudio((prev) => ({ ...prev, cache: "Cold (Flushed)" }))
      setNavDir("back")
      controller.setPages([])
      controller.setQuery("")
      triggerFlash("cache")
      setReceipt({
        source,
        message:
          "Flushed global edge cache across 38 POPs · Edge Cache now Cold",
      })
    },
    [controller, triggerFlash]
  )

  const handleCommandAction = useCallback(
    (value: string, details?: { event?: Event }) => {
      const eventSource: ExecutionReceipt["source"] = details?.event
        ? details.event.type.startsWith("key")
          ? "keyboard"
          : "mouse"
        : lastSourceRef.current
      const source = resolveExecutionSource(eventSource)

      if (value === "go-back") {
        setNavDir("back")
        controller.pop()
        pushKeyTrail("⌫")
        return
      }

      if (value === "cycle-theme") {
        setStudio((prev) => {
          const updated = nextTheme(prev.theme)
          setReceipt({
            source,
            message: `Switched studio surface theme to ${THEME_LABELS[updated]}`,
          })
          return { ...prev, theme: updated }
        })
        triggerFlash("theme")
        return
      }

      if (value === "warm-cache") {
        setStudio((prev) => ({ ...prev, cache: "Warm" }))
        triggerFlash("cache")
        setReceipt({
          source,
          message: "Edge cache pre-warmed across 38 global POPs",
        })
        return
      }

      const region = CLUSTER_REGIONS.find((item) => item.commandValue === value)
      if (region) {
        setStudio((prev) => {
          const nextCount = prev.deployCount + 1
          const nextRelease = formatReleaseVersion(nextCount)
          setReceipt({
            source,
            message: `Deployed ${nextRelease} to ${region.id} (${region.city} · ${region.rtt})`,
          })
          return {
            ...prev,
            cluster: region.id,
            deployCount: nextCount,
            release: nextRelease,
          }
        })
        setNavDir("back")
        controller.setPages([])
        controller.setQuery("")
        triggerFlash("cluster")
        return
      }

      const owner = TEAM_OWNERS.find((item) => item.commandValue === value)
      if (owner) {
        setStudio((prev) => ({ ...prev, owner: owner.handle }))
        setNavDir("back")
        controller.setPages([])
        controller.setQuery("")
        triggerFlash("owner")
        setReceipt({
          source,
          message: `Assigned release stewardship to ${owner.handle} (${owner.role})`,
        })
        return
      }

      const perf = PERFORMANCE_MODES.find((item) => item.commandValue === value)
      if (perf) {
        setStudio((prev) => ({ ...prev, performance: perf.id }))
        setNavDir("back")
        controller.setPages([])
        controller.setQuery("")
        triggerFlash("perf")
        setReceipt({
          source,
          message: `Activated ${perf.label} profile (${perf.budget})`,
        })
        return
      }

      if (value === "flush-edge-cache") {
        executeFlushEdgeCache(source)
        return
      }

      if (value === "rollback-release") {
        setStudio(INITIAL_STUDIO_STATE)
        setNavDir("back")
        controller.setPages([])
        controller.setQuery("")
        triggerFlash("release")
        setReceipt({
          source,
          message: "Rolled back studio cluster to baseline iad1 · v4.18.2",
        })
      }
    },
    [controller, executeFlushEdgeCache, pushKeyTrail, triggerFlash]
  )

  const handleResetStudio = () => {
    stopDemo()
    setStudio(INITIAL_STUDIO_STATE)
    setNavDir("back")
    controller.setPages([])
    controller.setQuery("")
    setKeyTrail([])
    setReceipt({
      source: "ready",
      message: "Reset studio to iad1 · v4.18.2 · Obsidian · Warm cache",
    })
  }

  const startDemo = () => {
    clearDemoTimers()
    demoPlayingRef.current = true
    setDemoPlaying(true)
    setStudio(INITIAL_STUDIO_STATE)
    setNavDir("back")
    setKeyTrail([])

    const schedule = (delayMs: number, fn: () => void) => {
      const id = window.setTimeout(() => {
        if (!demoPlayingRef.current) return
        demoSteppingRef.current = true
        try {
          fn()
        } finally {
          demoSteppingRef.current = false
        }
      }, delayMs)
      timeoutsRef.current.push(id)
    }

    schedule(0, () => {
      controller.setPages([])
      controller.setQuery("")
      controller.focus()
      pushKeyTrail("⌘K")
      setReceipt({
        source: "demo",
        message: "Demo · Focusing ⌘K Command Lens",
      })
    })

    schedule(550, () => {
      controller.setQuery("d")
      pushKeyTrail("d")
    })
    schedule(820, () => {
      controller.setQuery("de")
      pushKeyTrail("e")
    })
    schedule(1100, () => {
      controller.setQuery("dep")
      pushKeyTrail("p")
      setReceipt({
        source: "demo",
        message: 'Demo · Fuzzy matching "dep" via @ui-sdk/core/text-match',
      })
    })

    schedule(1950, () => {
      setNavDir("forward")
      controller.push("deploy")
      pushKeyTrail("↵")
      setReceipt({
        source: "demo",
        message: "Demo · Drilled into ⌘K › Deploy Region (height morphed)",
      })
    })

    schedule(2800, () => {
      controller.setValue("deploy-fra1")
      pushKeyTrail("↓")
    })

    schedule(3700, () => {
      pushKeyTrail("↵")
      controller.run("deploy-fra1")
    })

    schedule(4850, () => {
      controller.setQuery("p")
      pushKeyTrail("p")
    })
    schedule(5080, () => {
      controller.setQuery("pe")
      pushKeyTrail("e")
    })
    schedule(5310, () => {
      controller.setQuery("per")
      pushKeyTrail("r")
    })
    schedule(5540, () => {
      controller.setQuery("perf")
      pushKeyTrail("f")
      setReceipt({
        source: "demo",
        message: 'Demo · Fuzzy filtering "perf" → Performance Mode',
      })
    })

    schedule(6450, () => {
      setNavDir("forward")
      controller.push("performance")
      pushKeyTrail("↵")
    })

    schedule(7200, () => {
      controller.setValue("perf-turbo-edge")
      pushKeyTrail("↓")
    })

    schedule(8100, () => {
      pushKeyTrail("↵")
      controller.run("perf-turbo-edge")
    })

    schedule(9000, () => {
      demoPlayingRef.current = false
      setDemoPlaying(false)
      setReceipt({
        source: "demo",
        message:
          "Demo complete · fra1 · v4.18.3 · Turbo Edge live — take over anytime",
      })
    })
  }

  const handleAgentDeepDeploy = async () => {
    stopDemo()
    setAgentBusy(true)
    lastSourceRef.current = "agent"
    try {
      const result = await agent.act({
        steps: [
          { ref: "Command Lens", action: "setPages", args: [["deploy"]] },
          { ref: "Command Lens", action: "run", args: ["deploy-fra1"] },
        ],
      })
      if (result.ok) {
        pushKeyTrail("⚡")
        setReceipt({
          source: "agent",
          message:
            "agent.act() deployed fra1 · Frankfurt in 1 call (setPages deploy → run deploy-fra1)",
        })
      } else {
        setReceipt({
          source: "blocked",
          message: result.error?.message ?? "Agent deploy failed",
        })
      }
    } finally {
      setAgentBusy(false)
    }
  }

  const handleTestConfirmGate = async () => {
    stopDemo()
    setAgentBusy(true)
    lastSourceRef.current = "agent"
    try {
      const result = await agent.act({
        steps: [
          { ref: "Command Lens", action: "setPages", args: [["danger"]] },
          { ref: "Command Lens", action: "run", args: ["flush-edge-cache"] },
        ],
      })
      if (result.ok) {
        pushKeyTrail("✓")
        setReceipt({
          source: "agent",
          message:
            "Confirm gate approved · Flush Production Edge Cache executed by agent.act()",
        })
      } else {
        setNavDir("back")
        controller.setPages([])
        controller.setQuery("")
        pushKeyTrail("✕")
        setReceipt({
          source: "blocked",
          message: `data-agent-confirm gate blocked flush: ${result.error?.message ?? "Needs human approval"}`,
        })
      }
    } finally {
      setAgentBusy(false)
    }
  }

  const activeRegion = getRegionOption(studio.cluster)
  const activePerf = getPerformanceOption(studio.performance)
  const currentPageMeta = currentPage ? PAGE_META[currentPage] : null

  return (
    <div className="demo-viral-command-lens">
      <section
        className="cl-stage"
        data-theme={studio.theme}
        aria-label="Command Lens Studio"
      >
        <header className="cl-topbar">
          <div className="cl-title-group">
            <p className="cl-eyebrow">V05 · ⌘K Command Lens</p>
            <p className="cl-subtitle">
              Multi-page height-morphing palette · Fuzzy highlight ·{" "}
              <kbd>{focusHint.text}</kbd> to focus
            </p>
          </div>

          <div className="cl-transport">
            <Button
              className="cl-btn cl-btn-play"
              data-playing={demoPlaying ? "" : undefined}
              onClick={() => {
                if (demoPlaying) {
                  stopDemo(true)
                } else {
                  startDemo()
                }
              }}
            >
              <span className="cl-play-glyph" aria-hidden="true">
                {demoPlaying ? "■" : "▶"}
              </span>
              {demoPlaying ? "Stop Demo" : "Play Demo"}
            </Button>

            <Button className="cl-btn" onClick={handleResetStudio}>
              Reset Studio
            </Button>
          </div>
        </header>

        <div className="cl-workspace-center">
          <div
            className="cl-status-strip"
            role="region"
            aria-label="Live Studio Telemetry"
          >
            <span
              className="cl-status-badge"
              data-tone="emerald"
              data-flash={flashTarget === "cluster" ? "emerald" : undefined}
            >
              <span className="cl-status-dot" aria-hidden="true" />
              Cluster: <strong>{studio.cluster}</strong>
            </span>

            <span
              className="cl-status-badge"
              data-flash={
                flashTarget === "release" || flashTarget === "cluster"
                  ? "emerald"
                  : undefined
              }
            >
              Release: <strong>{studio.release}</strong>
            </span>

            <span
              className="cl-status-badge"
              data-flash={flashTarget === "theme" ? "emerald" : undefined}
            >
              Theme: <strong>{THEME_LABELS[studio.theme]}</strong>
            </span>

            <span
              className="cl-status-badge"
              data-tone={studio.cache === "Warm" ? "emerald" : "crimson"}
              data-flash={
                flashTarget === "cache"
                  ? studio.cache === "Warm"
                    ? "emerald"
                    : "crimson"
                  : undefined
              }
            >
              <span
                className="cl-status-dot"
                data-tone={studio.cache === "Warm" ? undefined : "crimson"}
                aria-hidden="true"
              />
              Edge Cache: <strong>{studio.cache}</strong>
            </span>

            <span
              className="cl-status-badge"
              data-tone={
                studio.performance === "turbo-edge" ? "amber" : undefined
              }
              data-flash={flashTarget === "perf" ? "emerald" : undefined}
            >
              <span
                className="cl-status-dot"
                data-tone={
                  studio.performance === "turbo-edge" ? "amber" : "neutral"
                }
                aria-hidden="true"
              />
              Mode: <strong>{activePerf.shortLabel}</strong>
            </span>

            <span
              className="cl-status-badge"
              data-flash={flashTarget === "owner" ? "emerald" : undefined}
            >
              Owner: <strong>{studio.owner}</strong>
            </span>
          </div>

          <div
            className="cl-lens-frame"
            data-demo-playing={demoPlaying ? "" : undefined}
            data-page={currentPage ?? "root"}
            onPointerDown={() => {
              if (demoPlayingRef.current && !demoSteppingRef.current) {
                stopDemo(true)
              }
            }}
          >
            <Command
              className="cl-command"
              controller={controller}
              defaultPages={[]}
              defaultQuery=""
              onPagesChange={(nextPages, details) => {
                setNavDir(
                  nextPages.length >= pagesLengthRef.current
                    ? "forward"
                    : "back"
                )
                pagesLengthRef.current = nextPages.length
                setPages(nextPages)
                if (details.source === "agent") {
                  lastSourceRef.current = "agent"
                } else if (details.source === "keyboard") {
                  lastSourceRef.current = "keyboard"
                } else if (details.source === "mouse") {
                  lastSourceRef.current = "mouse"
                }
              }}
              onQueryChange={(nextQuery, details) => {
                if (
                  demoPlayingRef.current &&
                  !demoSteppingRef.current &&
                  details.reason === "input-change"
                ) {
                  stopDemo(true)
                }
                setQuery(nextQuery)
                if (details.source === "agent") {
                  lastSourceRef.current = "agent"
                } else if (details.source === "keyboard") {
                  lastSourceRef.current = "keyboard"
                } else if (details.source === "mouse") {
                  lastSourceRef.current = "mouse"
                }
              }}
              onValueChange={(_nextVal, details) => {
                if (details.source === "agent") {
                  lastSourceRef.current = "agent"
                } else if (details.source === "keyboard") {
                  lastSourceRef.current = "keyboard"
                } else if (details.source === "mouse") {
                  lastSourceRef.current = "mouse"
                }
              }}
              onAction={handleCommandAction}
              onKeyDown={(event) => {
                if (demoPlayingRef.current && !demoSteppingRef.current) {
                  stopDemo(true)
                }
                lastSourceRef.current = "keyboard"
                const symbol = formatKeyForTrail(event)
                if (symbol) {
                  pushKeyTrail(symbol)
                }
              }}
            >
              <div className="cl-input-bar">
                <span
                  className="cl-lens-icon"
                  data-tone={currentPageMeta?.tone}
                  aria-hidden="true"
                >
                  {currentPage === "deploy" ? (
                    <CommandGlyph icon="globe" />
                  ) : currentPage === "owner" ? (
                    <CommandGlyph icon="user" />
                  ) : currentPage === "performance" ? (
                    <CommandGlyph icon="bolt" />
                  ) : currentPage === "danger" ? (
                    <CommandGlyph icon="shield-alert" />
                  ) : (
                    <SearchLensIcon />
                  )}
                </span>

                <nav className="cl-breadcrumbs" aria-label="Command Path">
                  <Button
                    className="cl-crumb-root"
                    aria-label="Root Breadcrumb"
                    onClick={() => {
                      stopDemo()
                      if (pages.length > 0) {
                        setNavDir("back")
                        controller.setPages([])
                        controller.setQuery("")
                        pushKeyTrail("⌫")
                      } else {
                        pushKeyTrail("⌘K")
                      }
                      controller.focus()
                    }}
                  >
                    ⌘K
                  </Button>

                  {currentPageMeta ? (
                    <>
                      <span className="cl-crumb-sep" aria-hidden="true">
                        ›
                      </span>
                      <span
                        className="cl-crumb-page"
                        data-tone={currentPageMeta.tone}
                      >
                        {currentPageMeta.title}
                      </span>
                    </>
                  ) : null}
                </nav>

                <CommandInput
                  className="cl-input"
                  aria-label="Command Lens"
                  placeholder={
                    currentPageMeta
                      ? currentPageMeta.placeholder
                      : "Type a command, region, or mode…"
                  }
                />

                <div className="cl-input-meta">
                  <CommandStatus
                    className="cl-match-status"
                    data-active={query.trim().length > 0 ? "" : undefined}
                  >
                    {(state) =>
                      query.trim().length > 0
                        ? `${state.count} ${state.count === 1 ? "match" : "matches"}`
                        : `${state.count} cmds`
                    }
                  </CommandStatus>
                </div>
              </div>

              <div ref={viewportRef} className="cl-list-viewport">
                <div ref={measureRef} className="cl-list-measure">
                  <CommandEmpty className="cl-empty">
                    {(state) =>
                      state.empty
                        ? `No commands match “${state.query}” on ${currentPageMeta?.title ?? "Root"}.`
                        : null
                    }
                  </CommandEmpty>

                  <CommandList className="cl-list">
                    <CommandPage>
                      <div
                        className="cl-page-slide"
                        data-dir={navDir}
                        role="presentation"
                      >
                        {ROOT_GROUPS.map((group, groupIndex) => (
                          <Fragment key={group.id}>
                            {groupIndex > 0 ? (
                              <CommandSeparator className="cl-separator" />
                            ) : null}
                            <CommandGroup className="cl-group">
                              <CommandGroupLabel className="cl-group-label">
                                {group.label}
                              </CommandGroupLabel>
                              {group.items.map((item) => {
                                const liveMeta =
                                  item.value === "nav-deploy"
                                    ? studio.cluster
                                    : item.value === "nav-owner"
                                      ? studio.owner
                                      : item.value === "nav-performance"
                                        ? activePerf.shortLabel
                                        : item.value === "cycle-theme"
                                          ? THEME_LABELS[studio.theme]
                                          : item.value === "warm-cache"
                                            ? studio.cache
                                            : item.value === "nav-danger"
                                              ? "38 POPs"
                                              : undefined

                                return (
                                  <CommandItem
                                    key={item.value}
                                    value={item.value}
                                    label={item.label}
                                    keywords={[...item.keywords]}
                                    page={item.page}
                                    shortcut={item.shortcut}
                                    className="cl-item"
                                    data-tone={item.tone}
                                  >
                                    <CommandItemIcon className="cl-item-icon">
                                      <CommandGlyph icon={item.icon} />
                                    </CommandItemIcon>
                                    <div className="cl-item-copy">
                                      <div className="cl-item-title-row">
                                        <CommandItemText className="cl-item-text">
                                          {item.label}
                                        </CommandItemText>
                                      </div>
                                      <FuzzySubtitle
                                        text={item.subtitle}
                                        query={query}
                                      />
                                    </div>
                                    <div className="cl-item-right">
                                      <MatchScoreChip
                                        label={item.label}
                                        keywords={item.keywords}
                                        query={query}
                                      />
                                      {liveMeta ? (
                                        <span
                                          className="cl-meta-tag"
                                          data-tone={
                                            item.tone === "crimson"
                                              ? "crimson"
                                              : undefined
                                          }
                                        >
                                          {liveMeta}
                                        </span>
                                      ) : null}
                                      {item.shortcut ? (
                                        <CommandShortcut className="cl-shortcut" />
                                      ) : null}
                                      {item.page ? (
                                        <span
                                          className="cl-chevron"
                                          aria-hidden="true"
                                        >
                                          ›
                                        </span>
                                      ) : null}
                                    </div>
                                  </CommandItem>
                                )
                              })}
                            </CommandGroup>
                          </Fragment>
                        ))}
                      </div>
                    </CommandPage>

                    <CommandPage value="deploy">
                      <div
                        className="cl-page-slide"
                        data-dir={navDir}
                        role="presentation"
                      >
                        <CommandGroup className="cl-group">
                          <CommandGroupLabel className="cl-group-label">
                            Edge Regions · Active: {activeRegion.id}
                          </CommandGroupLabel>
                          {CLUSTER_REGIONS.map((region) => {
                            const isCurrent = studio.cluster === region.id
                            return (
                              <CommandItem
                                key={region.commandValue}
                                value={region.commandValue}
                                label={region.label}
                                keywords={[...region.keywords]}
                                className="cl-item"
                                data-tone="emerald"
                              >
                                <CommandItemIcon className="cl-item-icon">
                                  <CommandGlyph
                                    icon={isCurrent ? "check-circle" : "server"}
                                  />
                                </CommandItemIcon>
                                <div className="cl-item-copy">
                                  <CommandItemText className="cl-item-text">
                                    {region.label}
                                  </CommandItemText>
                                  <FuzzySubtitle
                                    text={region.subtitle}
                                    query={query}
                                  />
                                </div>
                                <div className="cl-item-right">
                                  <MatchScoreChip
                                    label={region.label}
                                    keywords={region.keywords}
                                    query={query}
                                  />
                                  <span
                                    className="cl-meta-tag"
                                    data-active={isCurrent ? "" : undefined}
                                  >
                                    {isCurrent ? "LIVE" : region.rtt}
                                  </span>
                                </div>
                              </CommandItem>
                            )
                          })}
                        </CommandGroup>
                        <CommandSeparator className="cl-separator" />
                        <CommandItem
                          value="go-back"
                          label="Back to Root Commands"
                          keywords={["back", "return", "root"]}
                          className="cl-item"
                        >
                          <CommandItemIcon mirror className="cl-item-icon">
                            <CommandGlyph icon="back" />
                          </CommandItemIcon>
                          <div className="cl-item-copy">
                            <CommandItemText className="cl-item-text">
                              Back to Root Commands
                            </CommandItemText>
                          </div>
                          <div className="cl-item-right">
                            <kbd>⌫</kbd>
                          </div>
                        </CommandItem>
                      </div>
                    </CommandPage>

                    <CommandPage value="owner">
                      <div
                        className="cl-page-slide"
                        data-dir={navDir}
                        role="presentation"
                      >
                        <CommandGroup className="cl-group">
                          <CommandGroupLabel className="cl-group-label">
                            Release On-Call Roster
                          </CommandGroupLabel>
                          {TEAM_OWNERS.map((owner) => {
                            const isCurrent = studio.owner === owner.handle
                            return (
                              <CommandItem
                                key={owner.commandValue}
                                value={owner.commandValue}
                                label={owner.label}
                                keywords={[...owner.keywords]}
                                className="cl-item"
                              >
                                <CommandItemIcon className="cl-item-icon">
                                  <CommandGlyph
                                    icon={isCurrent ? "check-circle" : "user"}
                                  />
                                </CommandItemIcon>
                                <div className="cl-item-copy">
                                  <CommandItemText className="cl-item-text">
                                    {owner.label}
                                  </CommandItemText>
                                  <FuzzySubtitle
                                    text={owner.role}
                                    query={query}
                                  />
                                </div>
                                <div className="cl-item-right">
                                  <MatchScoreChip
                                    label={owner.label}
                                    keywords={owner.keywords}
                                    query={query}
                                  />
                                  <span
                                    className="cl-meta-tag"
                                    data-active={isCurrent ? "" : undefined}
                                  >
                                    {isCurrent ? "ON-CALL" : owner.handle}
                                  </span>
                                </div>
                              </CommandItem>
                            )
                          })}
                        </CommandGroup>
                        <CommandSeparator className="cl-separator" />
                        <CommandItem
                          value="go-back"
                          label="Back to Root Commands"
                          keywords={["back", "return", "root"]}
                          className="cl-item"
                        >
                          <CommandItemIcon mirror className="cl-item-icon">
                            <CommandGlyph icon="back" />
                          </CommandItemIcon>
                          <div className="cl-item-copy">
                            <CommandItemText className="cl-item-text">
                              Back to Root Commands
                            </CommandItemText>
                          </div>
                          <div className="cl-item-right">
                            <kbd>⌫</kbd>
                          </div>
                        </CommandItem>
                      </div>
                    </CommandPage>

                    <CommandPage value="performance">
                      <div
                        className="cl-page-slide"
                        data-dir={navDir}
                        role="presentation"
                      >
                        <CommandGroup className="cl-group">
                          <CommandGroupLabel className="cl-group-label">
                            Edge Compute Profiles
                          </CommandGroupLabel>
                          {PERFORMANCE_MODES.map((mode) => {
                            const isCurrent = studio.performance === mode.id
                            return (
                              <CommandItem
                                key={mode.commandValue}
                                value={mode.commandValue}
                                label={mode.label}
                                keywords={[...mode.keywords]}
                                className="cl-item"
                                data-tone="amber"
                              >
                                <CommandItemIcon className="cl-item-icon">
                                  <CommandGlyph
                                    icon={isCurrent ? "check-circle" : "gauge"}
                                  />
                                </CommandItemIcon>
                                <div className="cl-item-copy">
                                  <CommandItemText className="cl-item-text">
                                    {mode.label}
                                  </CommandItemText>
                                  <FuzzySubtitle
                                    text={mode.subtitle}
                                    query={query}
                                  />
                                </div>
                                <div className="cl-item-right">
                                  <MatchScoreChip
                                    label={mode.label}
                                    keywords={mode.keywords}
                                    query={query}
                                  />
                                  <span
                                    className="cl-meta-tag"
                                    data-active={isCurrent ? "" : undefined}
                                  >
                                    {isCurrent ? "ACTIVE" : mode.budget}
                                  </span>
                                </div>
                              </CommandItem>
                            )
                          })}
                        </CommandGroup>
                        <CommandSeparator className="cl-separator" />
                        <CommandItem
                          value="go-back"
                          label="Back to Root Commands"
                          keywords={["back", "return", "root"]}
                          className="cl-item"
                        >
                          <CommandItemIcon mirror className="cl-item-icon">
                            <CommandGlyph icon="back" />
                          </CommandItemIcon>
                          <div className="cl-item-copy">
                            <CommandItemText className="cl-item-text">
                              Back to Root Commands
                            </CommandItemText>
                          </div>
                          <div className="cl-item-right">
                            <kbd>⌫</kbd>
                          </div>
                        </CommandItem>
                      </div>
                    </CommandPage>

                    <CommandPage value="danger">
                      <div
                        className="cl-page-slide"
                        data-dir={navDir}
                        role="presentation"
                      >
                        <CommandGroup className="cl-group">
                          <CommandGroupLabel className="cl-group-label">
                            Guarded Production Operations
                          </CommandGroupLabel>
                          {DANGER_ITEMS.map((item) => (
                            <CommandItem
                              key={item.value}
                              value={item.value}
                              label={item.label}
                              keywords={[...item.keywords]}
                              className="cl-item"
                              data-tone={item.tone}
                              data-agent-confirm={item.confirmMessage}
                            >
                              <CommandItemIcon className="cl-item-icon">
                                <CommandGlyph icon={item.icon} />
                              </CommandItemIcon>
                              <div className="cl-item-copy">
                                <CommandItemText className="cl-item-text">
                                  {item.label}
                                </CommandItemText>
                                <FuzzySubtitle
                                  text={item.subtitle}
                                  query={query}
                                />
                              </div>
                              <div className="cl-item-right">
                                <MatchScoreChip
                                  label={item.label}
                                  keywords={item.keywords}
                                  query={query}
                                />
                                {item.badge ? (
                                  <span
                                    className="cl-meta-tag"
                                    data-tone={
                                      item.tone === "crimson"
                                        ? "crimson"
                                        : undefined
                                    }
                                  >
                                    {item.badge}
                                  </span>
                                ) : null}
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                        <CommandSeparator className="cl-separator" />
                        <CommandItem
                          value="go-back"
                          label="Back to Root Commands"
                          keywords={["back", "return", "root"]}
                          className="cl-item"
                        >
                          <CommandItemIcon mirror className="cl-item-icon">
                            <CommandGlyph icon="back" />
                          </CommandItemIcon>
                          <div className="cl-item-copy">
                            <CommandItemText className="cl-item-text">
                              Back to Root Commands
                            </CommandItemText>
                          </div>
                          <div className="cl-item-right">
                            <kbd>⌫</kbd>
                          </div>
                        </CommandItem>
                      </div>
                    </CommandPage>
                  </CommandList>
                </div>
              </div>

              <footer className="cl-footer">
                <div className="cl-keycap-hints" aria-hidden="true">
                  <span className="cl-hint-pair">
                    <kbd>↑↓</kbd> Navigate
                  </span>
                  <span className="cl-hint-pair">
                    <kbd>↵</kbd> Open / Run
                  </span>
                  <span className="cl-hint-pair">
                    <kbd>⌫</kbd> Back
                  </span>
                  <span className="cl-hint-pair">
                    <kbd>{focusHint.text}</kbd> Focus
                  </span>
                </div>

                <div
                  className="cl-trail"
                  aria-label="Keystroke Trail"
                  role="status"
                >
                  <span className="cl-trail-label">Keys</span>
                  {keyTrail.length > 0 ? (
                    <span className="cl-trail-keys">
                      {keyTrail.map((entry) => (
                        <kbd key={entry.id} className="cl-trail-key">
                          {entry.label}
                        </kbd>
                      ))}
                    </span>
                  ) : (
                    <span className="cl-trail-idle">idle</span>
                  )}
                </div>
              </footer>
            </Command>
          </div>
        </div>

        <footer className="cl-bottombar">
          <div className="cl-receipt-cluster">
            <span className="cl-source-pill" data-source={receipt.source}>
              <span className="cl-source-dot" aria-hidden="true" />
              {receipt.source}
            </span>
            <p className="cl-receipt-text" role="status">
              {receipt.message}
            </p>
          </div>

          <div className="cl-agent-dock" data-agent-hidden="">
            <Button
              className="cl-btn cl-btn-agent"
              disabled={agentBusy}
              focusableWhenDisabled
              onClick={() => void handleAgentDeepDeploy()}
            >
              Agent: 1-Call Deep Deploy (fra1)
            </Button>

            <Button
              className="cl-btn cl-btn-danger"
              disabled={agentBusy}
              focusableWhenDisabled
              onClick={() => void handleTestConfirmGate()}
            >
              Test Confirm Gate
            </Button>
          </div>
        </footer>
      </section>
    </div>
  )
}
