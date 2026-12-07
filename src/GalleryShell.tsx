"use client"

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog"
import {
  createAgent,
  registerTools,
  type AgentAction,
} from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import {
  Toolbar,
  ToolbarLink,
  ToolbarSeparator,
} from "@ui-sdk/react/toolbar"
import {
  Component,
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ErrorInfo,
  type MouseEvent,
  type ReactNode,
} from "react"
import {
  AGENTIC_DEMOS,
  ARCHIVE_DEMOS,
  COLLECTION_LABELS,
  DEFAULT_DEMO_ID,
  getCollectionDemos,
  getGalleryDemo,
  ISLANDS_DEMOS,
  LAB_DEMOS,
  resolveDemoId,
  SYNTH_DECK_DEMO_ID,
  VIRAL_DEMOS,
  type GalleryAgent,
  type GalleryCollection,
} from "./gallery-registry"
import { SynthDeckApp } from "./SynthDeckApp"

const COLLECTION_ORDER: readonly GalleryCollection[] = [
  "viral",
  "agentic",
  "islands",
  "lab",
  "archive",
]

const COLLECTION_PILL_LABELS: Record<GalleryCollection, string> = {
  viral: "Viral Craft",
  agentic: "Agentic SDK",
  islands: "Dynamic Islands",
  lab: "Craft Lab",
  archive: "Archive",
}

type PendingApproval = {
  control: string
  action: string
  confirm: string
  resolve: (approved: boolean) => void
}

type ErrorBoundaryProps = {
  demoTitle: string
  onReturnHome: () => void
  children: ReactNode
}

type ErrorBoundaryState = {
  error: Error | null
}

class DemoErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {}

  render() {
    if (this.state.error) {
      return (
        <section
          className="gallery-error-card"
          role="alert"
          data-agent-hidden=""
        >
          <p className="gallery-error-eyebrow">STAGE RECOVERY</p>
          <h2 className="gallery-error-title">
            {this.props.demoTitle} encountered a runtime error
          </h2>
          <p className="gallery-error-message">{this.state.error.message}</p>
          <div className="gallery-error-actions">
            <Button onClick={() => this.setState({ error: null })}>
              Retry Specimen
            </Button>
            <Button
              data-variant="solid"
              onClick={() => {
                this.setState({ error: null })
                this.props.onReturnHome()
              }}
            >
              Return to V01 Card
            </Button>
          </div>
        </section>
      )
    }
    return this.props.children
  }
}

export type GalleryShellProps = {
  agent?: GalleryAgent
  initialDemoId?: string
}

export function GalleryShell({
  agent: externalAgent,
  initialDemoId,
}: GalleryShellProps = {}) {
  const [pendingApproval, setPendingApproval] =
    useState<PendingApproval | null>(null)
  const pendingApprovalRef = useRef<PendingApproval | null>(null)
  const navRef = useRef<HTMLElement | null>(null)

  const [agent] = useState<GalleryAgent>(() => {
    if (externalAgent) return externalAgent
    return createAgent({
      allow: (step: AgentAction, { signal }) => {
        if (!step.confirm) return true
        return new Promise<boolean>((resolve) => {
          pendingApprovalRef.current?.resolve(false)
          let settled = false
          const finish = (approved: boolean) => {
            if (settled) return
            settled = true
            signal.removeEventListener("abort", onAbort)
            pendingApprovalRef.current = null
            setPendingApproval(null)
            resolve(approved)
          }
          const onAbort = () => finish(false)
          signal.addEventListener("abort", onAbort, { once: true })
          const next: PendingApproval = {
            control: step.label ?? step.ref,
            action: step.action,
            confirm: step.confirm ?? "Approve this agent action?",
            resolve: finish,
          }
          pendingApprovalRef.current = next
          setPendingApproval(next)
        })
      },
    })
  })

  const [activeDemoId, setActiveDemoId] = useState<string>(() => {
    if (initialDemoId) return resolveDemoId(initialDemoId)
    if (typeof window !== "undefined" && window.location.hash) {
      return resolveDemoId(window.location.hash)
    }
    return DEFAULT_DEMO_ID
  })
  const [rtl, setRtl] = useState(false)
  const [xray, setXray] = useState(false)

  const activeEntry = getGalleryDemo(activeDemoId)
  const activeCollection: GalleryCollection = activeEntry.collection
  const visibleDemos = getCollectionDemos(activeCollection)
  const activeCollectionIndex = visibleDemos.findIndex(
    (entry) => entry.meta.id === activeEntry.meta.id
  )

  const lastVisitedByCollectionRef = useRef<Record<GalleryCollection, string>>({
    viral:
      activeEntry.collection === "viral"
        ? activeEntry.meta.id
        : VIRAL_DEMOS[0].meta.id,
    agentic:
      activeEntry.collection === "agentic"
        ? activeEntry.meta.id
        : AGENTIC_DEMOS[0].meta.id,
    islands:
      activeEntry.collection === "islands"
        ? activeEntry.meta.id
        : ISLANDS_DEMOS[0].meta.id,
    lab:
      activeEntry.collection === "lab"
        ? activeEntry.meta.id
        : LAB_DEMOS[0].meta.id,
    archive:
      activeEntry.collection === "archive"
        ? activeEntry.meta.id
        : ARCHIVE_DEMOS[0].meta.id,
  })

  useEffect(() => {
    lastVisitedByCollectionRef.current[activeEntry.collection] =
      activeEntry.meta.id
  }, [activeEntry.collection, activeEntry.meta.id])

  const selectDemo = useCallback((nextId: string) => {
    const resolved = resolveDemoId(nextId)
    const entry = getGalleryDemo(resolved)
    lastVisitedByCollectionRef.current[entry.collection] = entry.meta.id
    setActiveDemoId(resolved)
    if (typeof window !== "undefined") {
      const nextHash = `#${resolved}`
      if (window.location.hash !== nextHash) {
        window.history.pushState(null, "", nextHash)
      }
    }
  }, [])

  const selectCollection = useCallback(
    (collection: GalleryCollection) => {
      if (collection === activeCollection) return
      const fallback = getCollectionDemos(collection)[0].meta.id
      const targetId = lastVisitedByCollectionRef.current[collection] ?? fallback
      selectDemo(targetId)
    },
    [activeCollection, selectDemo]
  )

  const stepDemo = useCallback(
    (delta: number) => {
      const baseIndex = activeCollectionIndex >= 0 ? activeCollectionIndex : 0
      const nextIndex =
        (baseIndex + delta + visibleDemos.length) % visibleDemos.length
      selectDemo(visibleDemos[nextIndex].meta.id)
    },
    [activeCollectionIndex, selectDemo, visibleDemos]
  )

  useEffect(() => {
    const syncFromHash = () => {
      if (!window.location.hash) return
      setActiveDemoId(resolveDemoId(window.location.hash))
    }
    window.addEventListener("hashchange", syncFromHash)
    window.addEventListener("popstate", syncFromHash)
    return () => {
      window.removeEventListener("hashchange", syncFromHash)
      window.removeEventListener("popstate", syncFromHash)
    }
  }, [])

  useEffect(() => {
    document.title = `${activeEntry.meta.number} · ${activeEntry.meta.title} — ui-sdk · craft`
    navRef.current
      ?.querySelector<HTMLElement>("[data-active]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [activeEntry.meta.id, activeEntry.meta.number, activeEntry.meta.title])

  useEffect(() => {
    // Sync surface on html so portaled popovers, dialogs, and selects inherit matching tokens.
    document.documentElement.dataset.surface = activeEntry.surface
    return () => {
      delete document.documentElement.dataset.surface
    }
  }, [activeEntry.surface])

  useEffect(() => {
    document.documentElement.dir = rtl ? "rtl" : "ltr"
    return () => {
      document.documentElement.dir = "ltr"
    }
  }, [rtl])

  useEffect(() => {
    // Confirmation is already handled by the shared bridge's allow callback.
    return registerTools(agent, { allow: () => true })
  }, [agent])

  useEffect(() => {
    return () => {
      pendingApprovalRef.current?.resolve(false)
    }
  }, [])

  const webMcpSupported =
    typeof document !== "undefined" &&
    typeof (document as Document & { modelContext?: { registerTool?: unknown } })
      .modelContext?.registerTool === "function"

  const handleLinkClick = (
    event: MouseEvent<HTMLAnchorElement>,
    demoId: string
  ) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }
    event.preventDefault()
    selectDemo(demoId)
  }

  const ActiveDemo = activeEntry.Demo

  return (
    <div
      className="gallery-shell"
      data-demo={activeEntry.meta.id}
      data-collection={activeCollection}
      data-surface={activeEntry.surface}
      data-xray={xray ? "on" : undefined}
    >
      <header
        className="gallery-bar"
        aria-label="Gallery navigation"
        data-agent-hidden=""
      >
        <div className="gallery-bar-inner">
          <div className="gallery-left">
            <h1 className="gallery-wordmark">
              <span className="gallery-wordmark-mono">ui-sdk</span>
              <span className="gallery-wordmark-sep" aria-hidden="true">
                ·
              </span>
              <span className="gallery-wordmark-serif">craft</span>
            </h1>

            <span className="gallery-divider" aria-hidden="true" />

            <div
              className="gallery-collection gallery-collection-switch"
              role="group"
              aria-label="Gallery collection"
            >
              {COLLECTION_ORDER.map((collection) => (
                <Button
                  key={collection}
                  className="gallery-collection-btn"
                  aria-pressed={activeCollection === collection}
                  data-active={activeCollection === collection ? "" : undefined}
                  onClick={() => selectCollection(collection)}
                >
                  {COLLECTION_LABELS[collection]}
                </Button>
              ))}
            </div>

            <span className="gallery-divider" aria-hidden="true" />

            <nav ref={navRef} className="gallery-nav" aria-label="Demo switcher">
              <Toolbar
                key={activeCollection}
                aria-label="Showcase demos"
                className="gallery-switcher"
                data-collection={activeCollection}
              >
                {visibleDemos.map((entry) => {
                  const isActive = entry.meta.id === activeEntry.meta.id
                  return (
                    <Fragment key={entry.meta.id}>
                      {(entry.groupBreak || entry.isBonus) && (
                        <ToolbarSeparator className="gallery-switcher-sep" />
                      )}
                      <ToolbarLink
                        href={`#${entry.meta.id}`}
                        className="gallery-tab"
                        data-active={isActive ? "" : undefined}
                        data-bonus={entry.isBonus ? "" : undefined}
                        aria-current={isActive ? "page" : undefined}
                        onClick={(event) => handleLinkClick(event, entry.meta.id)}
                      >
                        <span className="gallery-tab-num">
                          {entry.meta.number}
                        </span>
                        <span className="gallery-tab-label">
                          {entry.shortTitle}
                        </span>
                      </ToolbarLink>
                    </Fragment>
                  )
                })}
              </Toolbar>
            </nav>
          </div>

          <div className="gallery-right">
            <div className="gallery-stepper">
              <Button
                className="gallery-step-btn"
                aria-label="Previous demo"
                onClick={() => stepDemo(-1)}
              >
                <span aria-hidden="true">←</span>
              </Button>
              <Button
                className="gallery-step-btn"
                aria-label="Next demo"
                onClick={() => stepDemo(1)}
              >
                <span aria-hidden="true">→</span>
              </Button>
            </div>

            <span className="gallery-divider" aria-hidden="true" />

            <Popover>
              <PopoverTrigger className="gallery-info-btn">Info</PopoverTrigger>
              <PopoverContent
                className="gallery-info-popover"
                side="bottom"
                align="end"
                sideOffset={10}
                data-agent-hidden=""
              >
                <div className="gallery-info-head">
                  <span className="gallery-info-eyebrow">
                    Specimen {activeEntry.meta.number}
                  </span>
                  <span
                    className="gallery-info-collection"
                    data-collection={activeEntry.collection}
                  >
                    {COLLECTION_PILL_LABELS[activeEntry.collection]}
                  </span>
                  <span
                    className="gallery-info-status"
                    data-active={webMcpSupported ? "" : undefined}
                  >
                    <span className="gallery-info-dot" aria-hidden="true" />
                    {webMcpSupported ? "WebMCP" : "Bridge Live"}
                  </span>
                  <PopoverClose
                    className="gallery-info-close"
                    aria-label="Close info"
                  >
                    <svg
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="square"
                    >
                      <path d="M4 4l8 8M12 4l-8 8" />
                    </svg>
                  </PopoverClose>
                </div>

                <PopoverTitle className="gallery-info-title">
                  {activeEntry.meta.title}
                </PopoverTitle>
                <PopoverDescription className="gallery-info-desc">
                  {activeEntry.meta.subtitle}
                </PopoverDescription>

                <dl className="gallery-info-meta">
                  <div className="gallery-info-row">
                    <dt>Inspired by</dt>
                    <dd>{activeEntry.meta.inspiredBy}</dd>
                  </div>
                  <div className="gallery-info-row">
                    <dt>ui-sdk behaviors</dt>
                    <dd className="gallery-info-chips">
                      {activeEntry.meta.uiSdkBehaviors.map((behavior) => (
                        <code key={behavior} className="gallery-info-chip">
                          {behavior}
                        </code>
                      ))}
                    </dd>
                  </div>
                  <div className="gallery-info-row">
                    <dt>Agent highlight</dt>
                    <dd>{activeEntry.meta.agentHighlight}</dd>
                  </div>
                </dl>
              </PopoverContent>
            </Popover>

            <span className="gallery-divider" aria-hidden="true" />

            <div className="gallery-toggles">
              <Field className="gallery-micro-field">
                <Switch
                  className="gallery-micro-switch"
                  checked={rtl}
                  onCheckedChange={(checked) => setRtl(checked)}
                >
                  <SwitchThumb />
                </Switch>
                <FieldLabel className="gallery-micro-label">RTL</FieldLabel>
              </Field>

              <Field className="gallery-micro-field">
                <Switch
                  className="gallery-micro-switch"
                  checked={xray}
                  onCheckedChange={(checked) => setXray(checked)}
                >
                  <SwitchThumb />
                </Switch>
                <FieldLabel className="gallery-micro-label">X-Ray</FieldLabel>
              </Field>
            </div>
          </div>
        </div>
      </header>

      <main className="gallery-stage">
        <DemoErrorBoundary
          key={activeEntry.meta.id}
          demoTitle={`${activeEntry.meta.number} · ${activeEntry.meta.title}`}
          onReturnHome={() => selectDemo(DEFAULT_DEMO_ID)}
        >
          {activeEntry.meta.id === SYNTH_DECK_DEMO_ID ? (
            <SynthDeckApp
              key={activeEntry.meta.id}
              agent={agent}
              embedded
              rtl={rtl}
              onRtlChange={setRtl}
              xray={xray}
              onXrayChange={setXray}
            />
          ) : (
            <ActiveDemo key={activeEntry.meta.id} agent={agent} />
          )}
        </DemoErrorBoundary>
      </main>

      <div data-agent-hidden="">
        <AlertDialog
          open={pendingApproval !== null}
          onOpenChange={(open, details) => {
            if (!open && pendingApproval) {
              pendingApproval.resolve(details.returnValue === "confirm")
            }
          }}
        >
          <AlertDialogBackdrop />
          <AlertDialogContent
            className="gallery-confirm-dialog"
            data-agent-hidden=""
          >
            <p className="gallery-confirm-eyebrow">
              HUMAN APPROVAL GATE · data-agent-confirm
            </p>
            <AlertDialogTitle>Approve Agent Action?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingApproval ? (
                <>
                  <strong>{pendingApproval.control}</strong> (
                  <code>{pendingApproval.action}</code>):{" "}
                  {pendingApproval.confirm}
                </>
              ) : (
                "Review this agent action before continuing."
              )}
            </AlertDialogDescription>
            <div className="dialog-actions">
              <AlertDialogClose>Deny</AlertDialogClose>
              <AlertDialogClose value="confirm" data-variant="destructive">
                Approve Action
              </AlertDialogClose>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  )
}
