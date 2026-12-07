import {
  announce,
  bindDrag,
  createChange,
  createController,
  definePrimitive,
  isRTL,
  sourceOf,
  type ChangeDetails,
  type ChangeSource,
  type ReasonVocabulary,
} from "@ui-sdk/core"
import {
  applyRubberBand,
  computeScaleBack,
  cycleDetent,
  DEMO_DURATION_MS,
  DETENT_ITEMS,
  DETENT_SPECS,
  detentHeightPct,
  nextDetent,
  projectSnapDetent,
  resolveDetent,
  sampleDemoReel,
  VIEWPORT_HEIGHT,
  type DemoCueId,
  type DemoPhaseId,
  type DetentId,
  type SheetTelemetry,
} from "./data"

export type SnapDrawerReason =
  | keyof ReasonVocabulary
  | "drag-snap"
  | "detent-key"
  | "handle-tap"
  | "backdrop-drop"
  | "detent-button"
  | "demo-sequence"
  | "demo-stop"

export type SnapDrawerController = {
  setDetent: (
    candidate: DetentId | string,
    options?: {
      event?: Event
      reason?: SnapDrawerReason
      velocityPx?: number
      keepDemo?: boolean
    }
  ) => boolean
  setOpen: (
    nextOpen: boolean,
    options?: { event?: Event; reason?: SnapDrawerReason }
  ) => boolean
  stepDetent: (
    delta: 1 | -1,
    options?: { event?: Event; reason?: SnapDrawerReason }
  ) => boolean
  playDemo: (options?: {
    event?: Event
    reason?: SnapDrawerReason
  }) => boolean
  stopDemo: (options?: {
    event?: Event
    reason?: SnapDrawerReason
  }) => boolean
}

export function createSnapDrawerController() {
  return createController<SnapDrawerController>()
}

type SnapDrawerOptions = {
  value?: DetentId
  defaultValue?: DetentId
  onValueChange?: (
    value: DetentId,
    details: ChangeDetails<SnapDrawerReason>
  ) => void
  demoPlaying?: boolean
  defaultDemoPlaying?: boolean
  onDemoPlayingChange?: (
    playing: boolean,
    details: ChangeDetails<SnapDrawerReason>
  ) => void
  onDemoCue?: (cue: DemoCueId) => void
  onTelemetryChange?: (
    telemetry: SheetTelemetry,
    details: { source: ChangeSource; reason: SnapDrawerReason }
  ) => void
  demoDurationMs?: number
  disabled?: boolean
  controller?: ReturnType<typeof createSnapDrawerController>
}

type SnapDrawerState = {
  value: DetentId
  open: boolean
  heightPct: number
  velocityPx: number
  bgScale: number
  bgRadiusPx: number
  overDragPct: number
  dragging: boolean
  overDragging: boolean
  demoPlaying: boolean
  demoPhase: DemoPhaseId
  demoDurationMs: number
  disabled: boolean
}

function writeVarsOnElement(el: HTMLElement | undefined, heightPct: number) {
  if (!el) return
  const geom = computeScaleBack(heightPct)
  el.style.setProperty("--sheet-progress", String(geom.progress))
  el.style.setProperty("--sheet-height", `${geom.sheetHeightPct}%`)
  el.style.setProperty("--bg-scale", String(geom.bgScale))
  el.style.setProperty("--bg-radius", `${geom.bgRadiusPx}px`)
  el.style.setProperty("--bg-shift-y", `${geom.bgShiftYPx}px`)
  el.style.setProperty("--bg-dim", String(geom.bgDim))
}

export const snapDrawer = definePrimitive({
  name: "snap-drawer",
  options: {
    value: "value",
    defaultValue: "value",
    onValueChange: "callback",
    demoPlaying: "boolean",
    defaultDemoPlaying: "boolean",
    onDemoPlayingChange: "callback",
    onDemoCue: "callback",
    onTelemetryChange: "callback",
    demoDurationMs: "number",
    disabled: "boolean",
    controller: "value",
  } as const,
  controlled: ["value", "demoPlaying"],
  state: (options: SnapDrawerOptions): SnapDrawerState => {
    const initial = options.value ?? options.defaultValue ?? "peek"
    const geom = computeScaleBack(detentHeightPct(initial))
    return {
      value: initial,
      // open tracks full tier visibility so reveals: true expands via setOpen(true) from Closed, Peek, or Half.
      open: initial === "full",
      heightPct: geom.sheetHeightPct,
      velocityPx: 0,
      bgScale: geom.bgScale,
      bgRadiusPx: geom.bgRadiusPx,
      overDragPct: 0,
      dragging: false,
      overDragging: false,
      demoPlaying: options.demoPlaying ?? options.defaultDemoPlaying ?? false,
      demoPhase: "idle",
      demoDurationMs: options.demoDurationMs ?? DEMO_DURATION_MS,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options: SnapDrawerOptions): Partial<SnapDrawerState> => {
    const patch: Partial<SnapDrawerState> = {}
    if (options.value !== undefined) {
      patch.value = options.value
      patch.open = options.value === "full"
    }
    if (options.demoPlaying !== undefined) {
      patch.demoPlaying = options.demoPlaying
    }
    if (options.demoDurationMs !== undefined) {
      patch.demoDurationMs = options.demoDurationMs
    }
    if (options.disabled !== undefined) {
      patch.disabled = options.disabled
    }
    return patch
  },
  api: (context) => {
    const change = createChange(context)
    const store = context.store

    let demoRafId: number | null = null
    let demoStartMs = 0
    let demoQuietFired = false
    let demoActive = false
    let demoRunId = 0
    let settleTimerId: number | null = null

    const getWindow = () =>
      context.element("root")?.ownerDocument.defaultView ?? window

    const cancelDemoRaf = () => {
      if (demoRafId !== null) {
        getWindow().cancelAnimationFrame(demoRafId)
        demoRafId = null
      }
    }

    const cancelSettleTimer = () => {
      if (settleTimerId !== null) {
        getWindow().clearTimeout(settleTimerId)
        settleTimerId = null
      }
    }

    const emitTelemetry = (reason: SnapDrawerReason) => {
      const s = store.get()
      context.options().onTelemetryChange?.(
        {
          detent: s.value,
          heightPct: s.heightPct,
          velocityPx: s.velocityPx,
          bgScale: s.bgScale,
          bgRadiusPx: s.bgRadiusPx,
          overDragPct: s.overDragPct,
          dragging: s.dragging,
          demoPhase: s.demoPhase,
        },
        {
          source: sourceOf(),
          reason,
        }
      )
    }

    const syncVisualVars = () => {
      writeVarsOnElement(context.element("root"), store.get().heightPct)
    }

    const applyVisualHeight = (
      heightPct: number,
      velocityPx: number,
      dragging: boolean,
      overDragging: boolean,
      demoPhase: DemoPhaseId,
      reason: SnapDrawerReason
    ) => {
      const geom = computeScaleBack(heightPct)
      store.set({
        heightPct: geom.sheetHeightPct,
        velocityPx: Math.round(velocityPx),
        bgScale: geom.bgScale,
        bgRadiusPx: geom.bgRadiusPx,
        overDragPct: geom.overDragPct,
        dragging,
        overDragging,
        demoPhase,
      })
      writeVarsOnElement(context.element("root"), geom.sheetHeightPct)
      emitTelemetry(reason)
    }

    const stopDemo = (options?: {
      event?: Event
      reason?: SnapDrawerReason
    }): boolean => {
      const wasActive = demoActive
      demoActive = false
      demoRunId += 1
      cancelDemoRaf()
      const state = store.get()
      const reason = options?.reason ?? "demo-stop"
      if (state.demoPhase !== "idle" || state.overDragging) {
        const restHeight = detentHeightPct(state.value)
        applyVisualHeight(restHeight, 0, false, false, "idle", reason)
      }
      if (!state.demoPlaying && !wasActive) return true
      const accepted = change("demoPlaying", false, {
        reason,
        event: options?.event,
      })
      if (accepted) {
        store.set({ demoPlaying: false })
        announce("Physics snap sheet demo stopped")
      }
      return accepted
    }

    const setValue = (
      candidate: string,
      options?: {
        event?: Event
        reason?: SnapDrawerReason
        velocityPx?: number
        keepDemo?: boolean
      }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false

      const target = resolveDetent(candidate)
      if (!target) {
        throw new Error(
          `No detent "${candidate}". Detents: Closed, Peek, Half, Full.`
        )
      }

      const reason = options?.reason ?? "imperative"
      if ((state.demoPlaying || demoActive) && !options?.keepDemo) {
        stopDemo({ event: options?.event, reason: "demo-stop" })
      }

      const prevHeight = store.get().heightPct
      const targetHeight = detentHeightPct(target)
      const isAgent = (sourceOf(options?.event) as string) === "agent"

      if (store.get().value === target) {
        if (Math.abs(prevHeight - targetHeight) > 0.1 || store.get().dragging) {
          applyVisualHeight(
            targetHeight,
            options?.velocityPx ?? 0,
            false,
            false,
            store.get().demoPhase,
            reason
          )
        }
        return true
      }

      const accepted = change("value", target, {
        reason,
        event: options?.event,
        ...(options?.keepDemo ? { source: "programmatic" as const } : {}),
      })
      if (!accepted) return false

      const syntheticVelocity =
        options?.velocityPx ??
        (isAgent ? 0 : Math.round((targetHeight - prevHeight) * 7.5))

      store.set({ open: target === "full" })
      if (!options?.keepDemo) {
        applyVisualHeight(
          targetHeight,
          syntheticVelocity,
          false,
          false,
          "idle",
          reason
        )
        cancelSettleTimer()
        if (syntheticVelocity !== 0) {
          settleTimerId = getWindow().setTimeout(() => {
            settleTimerId = null
            if (!store.get().dragging && !store.get().demoPlaying) {
              store.set({ velocityPx: 0 })
              emitTelemetry("imperative")
            }
          }, 320)
        }
      }

      if (!options?.keepDemo) {
        announce(
          `Flight sheet snapped to ${DETENT_SPECS[target].label} (${targetHeight}%)`
        )
      }
      return true
    }

    const setDetent = (
      candidate: string,
      options?: {
        event?: Event
        reason?: SnapDrawerReason
        velocityPx?: number
        keepDemo?: boolean
      }
    ): boolean => setValue(candidate, options)

    const setOpen = (
      nextOpen: boolean,
      options?: { event?: Event; reason?: SnapDrawerReason }
    ): boolean => {
      return setValue(nextOpen ? "full" : "closed", options)
    }

    const stepDetent = (
      delta: 1 | -1,
      options?: { event?: Event; reason?: SnapDrawerReason }
    ): boolean => {
      const target = nextDetent(store.get().value, delta)
      return setValue(target, options)
    }

    const updateDrag = (
      rawHeightPct: number,
      velocityPx: number,
      reason: SnapDrawerReason = "drag"
    ) => {
      const { heightPct, overDragPct } = applyRubberBand(rawHeightPct)
      applyVisualHeight(
        heightPct,
        velocityPx,
        true,
        overDragPct > 0.25,
        "idle",
        reason
      )
    }

    const commitDrag = (
      rawHeightPct: number,
      velocityPx: number,
      viewportHeight: number,
      event?: Event
    ): boolean => {
      const { heightPct } = applyRubberBand(rawHeightPct)
      const target = projectSnapDetent(heightPct, velocityPx, viewportHeight)
      return setValue(target, {
        event,
        reason: "drag-snap",
        velocityPx,
      })
    }

    const cancelDrag = (restoreDetent: DetentId) => {
      const restHeight = detentHeightPct(restoreDetent)
      applyVisualHeight(restHeight, 0, false, false, "idle", "imperative")
    }

    const playDemo = (options?: {
      event?: Event
      reason?: SnapDrawerReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      cancelDemoRaf()
      cancelSettleTimer()

      const reason = options?.reason ?? "demo-sequence"
      const accepted = state.demoPlaying
        ? true
        : change("demoPlaying", true, {
            reason,
            event: options?.event,
          })
      if (!accepted) return false

      demoActive = true
      const runId = ++demoRunId
      store.set({ demoPlaying: true })

      const win = getWindow()
      const durationMs = Math.max(600, store.get().demoDurationMs)
      demoStartMs = win.performance.now()
      demoQuietFired = false
      let lastDemoDetent: DetentId = "closed"

      context.options().onDemoCue?.("reset-demo")
      setValue("closed", { reason: "demo-sequence", keepDemo: true })
      applyVisualHeight(0, 0, false, false, "closed", "demo-sequence")

      const tick = (now: number) => {
        if (!demoActive || runId !== demoRunId) {
          demoRafId = null
          return
        }
        const elapsed = Math.max(0, now - demoStartMs)
        const u = Math.min(1, elapsed / durationMs)
        const frame = sampleDemoReel(u)

        if (u >= 0.67 && !demoQuietFired) {
          demoQuietFired = true
          context.options().onDemoCue?.("toggle-quiet-on")
        }

        if (frame.detent !== lastDemoDetent) {
          lastDemoDetent = frame.detent
          setValue(frame.detent, {
            reason: "demo-sequence",
            keepDemo: true,
          })
        }

        applyVisualHeight(
          frame.heightPct,
          frame.velocityPx,
          false,
          frame.overDragging,
          frame.phase,
          "demo-sequence"
        )

        if (u >= 1) {
          demoActive = false
          demoRafId = null
          if (lastDemoDetent !== "peek") {
            lastDemoDetent = "peek"
            setValue("peek", { reason: "demo-sequence", keepDemo: true })
          }
          applyVisualHeight(22, 0, false, false, "idle", "demo-sequence")
          change("demoPlaying", false, {
            reason: "demo-sequence",
            source: "programmatic",
          })
          announce("Physics snap sheet demo complete at Peek")
          return
        }

        demoRafId = win.requestAnimationFrame(tick)
      }

      demoRafId = win.requestAnimationFrame(tick)
      announce("Playing 8.5 second physics snap sheet demo")
      return true
    }

    const allDetents = () => DETENT_ITEMS

    const teardownAsync = () => {
      demoActive = false
      demoRunId += 1
      cancelDemoRaf()
      cancelSettleTimer()
    }

    context.onDestroy(teardownAsync)

    return {
      setDetent,
      setOpen,
      stepDetent,
      updateDrag,
      commitDrag,
      cancelDrag,
      syncVisualVars,
      teardownAsync,
      playDemo,
      stopDemo,
      allDetents,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "data-detent": state.value,
        "data-open": state.value !== "closed" ? "" : undefined,
        "data-closed": state.value === "closed" ? "" : undefined,
        "data-dragging": state.dragging ? "" : undefined,
        "data-over-dragging": state.overDragging ? "" : undefined,
        "data-demo-playing": state.demoPlaying ? "" : undefined,
        "data-demo-phase": state.demoPhase,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      bind: (el, { api, store }) => {
        let lastValue = store.get().value
        const write = () => {
          const s = store.get()
          if (s.value !== lastValue && !s.dragging && !s.demoPlaying) {
            lastValue = s.value
            const targetHeight = detentHeightPct(s.value)
            if (Math.abs(s.heightPct - targetHeight) > 0.1) {
              const geom = computeScaleBack(targetHeight)
              store.set({
                heightPct: geom.sheetHeightPct,
                bgScale: geom.bgScale,
                bgRadiusPx: geom.bgRadiusPx,
                overDragPct: 0,
                overDragging: false,
              })
              writeVarsOnElement(el, geom.sheetHeightPct)
              return
            }
          }
          lastValue = s.value
          writeVarsOnElement(el, s.heightPct)
        }
        write()
        const unsubscribe = store.subscribe(write)
        return () => {
          unsubscribe()
          api.teardownAsync()
        }
      },
    }),

    viewport: slot({
      attrs: (state) => ({
        "data-detent": state.value,
        "data-dragging": state.dragging ? "" : undefined,
        "data-scaled": state.heightPct > 1 ? "" : undefined,
      }),
    }),

    backdrop: slot({
      attrs: (state) => ({
        "data-active":
          state.value === "half" || state.value === "full" ? "" : undefined,
        "data-dragging": state.dragging ? "" : undefined,
        "aria-hidden": "true",
      }),
      on: {
        click: (event, { api, store }) => {
          const s = store.get()
          if (s.disabled) return
          if (s.value === "half" || s.value === "full") {
            api.setDetent("peek", { event, reason: "backdrop-drop" })
          }
        },
      },
    }),

    sheet: slot({
      attrs: (state) => ({
        "data-detent": state.value,
        "data-open": state.value !== "closed" ? "" : undefined,
        "data-closed": state.value === "closed" ? "" : undefined,
        "data-dragging": state.dragging ? "" : undefined,
        "data-over-dragging": state.overDragging ? "" : undefined,
      }),
      on: {
        keydown: (event, { api, store }) => {
          if (event.key !== "Escape") return
          const s = store.get()
          if (s.disabled || s.dragging) return
          if (s.value === "full" || s.value === "half") {
            event.preventDefault()
            api.setDetent("peek", { event, reason: "escape-key" })
          } else if (s.value === "peek") {
            event.preventDefault()
            api.setDetent("closed", { event, reason: "escape-key" })
          }
        },
      },
    }),

    handle: slot({
      role: "slider",
      focus: "tab-stop",
      keys: [
        "ArrowUp",
        "ArrowDown",
        "ArrowRight",
        "ArrowLeft",
        "Home",
        "End",
        "Enter",
        "Space",
        "Escape",
      ],
      attrs: (state) => {
        const pct = Math.round(state.heightPct)
        const spec = DETENT_SPECS[state.value]
        return {
          tabIndex: state.disabled ? "-1" : "0",
          "aria-orientation": "vertical",
          "aria-valuemin": "0",
          "aria-valuemax": "88",
          "aria-valuenow": String(Math.min(88, pct)),
          "aria-valuetext": `${spec.label} (${pct}%)`,
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-detent": state.value,
          "data-dragging": state.dragging ? "" : undefined,
          "data-over-dragging": state.overDragging ? "" : undefined,
        }
      },
      on: {
        keydown: (event, { api, el, store }) => {
          const state = store.get()
          if (state.disabled) return
          if (event.altKey || event.ctrlKey || event.metaKey) return

          const rtl = el ? isRTL(el) : false
          const upHoriz = rtl ? "ArrowLeft" : "ArrowRight"
          const downHoriz = rtl ? "ArrowRight" : "ArrowLeft"

          if (event.key === "ArrowUp" || event.key === upHoriz) {
            event.preventDefault()
            api.stepDetent(1, { event, reason: "detent-key" })
          } else if (event.key === "ArrowDown" || event.key === downHoriz) {
            event.preventDefault()
            api.stepDetent(-1, { event, reason: "detent-key" })
          } else if (event.key === "Home") {
            event.preventDefault()
            api.setDetent("closed", { event, reason: "detent-key" })
          } else if (event.key === "End") {
            event.preventDefault()
            api.setDetent("full", { event, reason: "detent-key" })
          } else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            api.setDetent(cycleDetent(state.value), {
              event,
              reason: "detent-key",
            })
          } else if (event.key === "Escape") {
            if (state.value === "full" || state.value === "half") {
              event.preventDefault()
              api.setDetent("peek", { event, reason: "escape-key" })
            } else if (state.value === "peek") {
              event.preventDefault()
              api.setDetent("closed", { event, reason: "escape-key" })
            }
          }
        },
      },
      bind: (el, { api, store }) => {
        let stopDrag: (() => void) | null = null

        const onPointerDown = (down: PointerEvent) => {
          if (down.pointerType === "mouse" && down.button !== 0) return
          const state = store.get()
          if (state.disabled) return
          if (state.demoPlaying) {
            api.stopDemo({ event: down, reason: "demo-stop" })
          }

          const rootEl = el.closest<HTMLElement>('[data-slot="snap-drawer"]')
          const rect = rootEl?.getBoundingClientRect()
          const viewportHeight =
            rect && rect.height > 120 ? rect.height : VIEWPORT_HEIGHT

          const startY = down.clientY
          const startDetent = store.get().value
          const startHeightPct = store.get().heightPct

          let prevY = startY
          let prevTime = down.timeStamp || performance.now()
          let velocityPx = 0
          let latestRawPct = startHeightPct
          let moved = false

          stopDrag?.()
          stopDrag = bindDrag(el, down, {
            threshold: 0,
            cancelOnEscape: true,
            onMove: ({ y, event }) => {
              const dy = startY - y
              if (Math.abs(dy) >= 4) {
                moved = true
              }
              const now = event.timeStamp || performance.now()
              const dtSec = Math.max(0.008, (now - prevTime) / 1000)
              const instantVelocity = (prevY - y) / dtSec
              velocityPx = velocityPx * 0.45 + instantVelocity * 0.55
              prevY = y
              prevTime = now

              latestRawPct = startHeightPct + (dy / viewportHeight) * 100
              api.updateDrag(latestRawPct, velocityPx, "drag")
            },
            onEnd: (upEvent, canceled) => {
              stopDrag = null
              if (canceled) {
                api.cancelDrag(startDetent)
                return
              }
              const upDy = startY - upEvent.clientY
              const hasUpCoord = upEvent.clientY !== 0 || startY === 0
              const effectiveRawPct =
                moved || Math.abs(upDy) >= 4
                  ? hasUpCoord
                    ? startHeightPct + (upDy / viewportHeight) * 100
                    : latestRawPct
                  : startHeightPct

              if (!moved && Math.abs(upDy) < 4) {
                api.setDetent(cycleDetent(startDetent), {
                  event: upEvent,
                  reason: "handle-tap",
                })
                return
              }

              api.commitDrag(
                effectiveRawPct,
                velocityPx,
                viewportHeight,
                upEvent
              )
            },
          })
        }

        el.addEventListener("pointerdown", onPointerDown)
        return () => {
          stopDrag?.()
          stopDrag = null
          el.removeEventListener("pointerdown", onPointerDown)
        }
      },
    }),

    content: slot({
      attrs: (state) => ({
        "data-detent": state.value,
        "data-open": state.value !== "closed" ? "" : undefined,
      }),
    }),
  }),
  agent: {
    actions: ["setDetent", "setOpen", "playDemo", "stopDemo"],
    items: (api) => api.allDetents(),
    reveals: true,
  },
})
