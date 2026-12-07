import {
  animateIn,
  animateOut,
  announce,
  createChange,
  createController,
  definePrimitive,
  isRTL,
  selects,
  sourceOf,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  clamp,
  computeTetherGeometry,
  DEMO_DURATION_MS,
  DETACH_THRESHOLD,
  DETENT_ORDER,
  DRAG_DEADZONE,
  REDOCK_PULL_THRESHOLD,
  REST_PULL_Y,
  rubberBand,
  sampleDemoChoreography,
  TAP_TOLERANCE,
  TETHER_DETENTS,
  zoneForPullY,
  type TensionBand,
  type TetherDetent,
  type TetherZoneKey,
} from "./data"

export type TetherChangeReason =
  | "imperative"
  | "pull-detent"
  | "pull-detach"
  | "pull-redock"
  | "snap-back"
  | "keyboard-step"
  | "escape-key"
  | "handle-press"
  | "redock-action"
  | "demo"

export type TetherIslandController = {
  setDetent: (
    next: string,
    options?: { event?: Event; reason?: TetherChangeReason }
  ) => boolean
  reDock: (options?: { event?: Event; reason?: TetherChangeReason }) => boolean
  playDemo: (options?: {
    event?: Event
    reason?: TetherChangeReason
  }) => boolean
  stopDemo: (options?: {
    event?: Event
    reason?: TetherChangeReason
  }) => boolean
  stepDetent: (
    direction: 1 | -1,
    options?: { event?: Event; reason?: TetherChangeReason }
  ) => boolean
}

export function createTetherIslandController() {
  return createController<TetherIslandController>()
}

export type TetherIslandOptions = {
  detent?: TetherDetent
  defaultDetent?: TetherDetent
  onDetentChange?: (
    detent: TetherDetent,
    details: ChangeDetails<TetherChangeReason>
  ) => void
  demoPlaying?: boolean
  defaultDemoPlaying?: boolean
  onDemoPlayingChange?: (
    playing: boolean,
    details: ChangeDetails<TetherChangeReason>
  ) => void
  onTick?: (zone: TetherDetent, count: number) => void
  disabled?: boolean
  controller?: ReturnType<typeof createTetherIslandController>
}

type TetherIslandState = {
  detent: TetherDetent
  exiting: TetherDetent | null
  instantPanel: boolean
  demoPlaying: boolean
  dragging: boolean
  pullZone: TetherDetent
  snapped: boolean
  tensionBand: TensionBand
  redockReady: boolean
  tickCount: number
  lastTickZone: TetherDetent | null
  disabled: boolean
}

type GuideProps = {
  value: TetherZoneKey
}

type PanelProps = {
  value: TetherDetent
}

const INTERACTIVE_SELECTOR =
  'button, a, input, select, textarea, [role="button"], [role="switch"], [role="tab"], [data-no-drag]'

const DETENT_INDEX: Record<TetherDetent, number> = {
  docked: 0,
  peek: 1,
  sheet: 2,
  detached: 3,
}

export const tetherIsland = definePrimitive({
  name: "tether-island",
  options: {
    detent: "string",
    defaultDetent: "string",
    onDetentChange: "callback",
    demoPlaying: "boolean",
    defaultDemoPlaying: "boolean",
    onDemoPlayingChange: "callback",
    onTick: "callback",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["detent", "demoPlaying"],
  state: (options: TetherIslandOptions): TetherIslandState => {
    const initial = options.detent ?? options.defaultDetent ?? "docked"
    return {
      detent: initial,
      exiting: null,
      instantPanel: false,
      demoPlaying: options.demoPlaying ?? options.defaultDemoPlaying ?? false,
      dragging: false,
      pullZone: initial,
      snapped: initial === "detached",
      tensionBand:
        initial === "detached"
          ? "snap"
          : initial === "sheet"
            ? "mid"
            : initial === "peek"
              ? "low"
              : "idle",
      redockReady: false,
      tickCount: 0,
      lastTickZone: null,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => ({
    ...(options.detent !== undefined
      ? {
          detent: options.detent,
          snapped: options.detent === "detached",
        }
      : {}),
    ...(options.demoPlaying !== undefined
      ? { demoPlaying: options.demoPlaying }
      : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store
    let demoRafId: number | null = null
    let suppressNextHandlePress = false

    const cancelDemoRaf = () => {
      if (demoRafId !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(demoRafId)
      }
      demoRafId = null
    }

    const markHandleDragCommitted = () => {
      suppressNextHandlePress = true
      queueMicrotask(() => {
        suppressNextHandlePress = false
      })
    }

    const consumeHandlePressSuppression = (): boolean => {
      if (!suppressNextHandlePress) return false
      suppressNextHandlePress = false
      return true
    }

    const applyVisualTransform = (
      pullX: number,
      pullY: number,
      options: {
        active: boolean
        snapped: boolean
        redockPullProgress?: number
      }
    ) => {
      const islandEl = context.element("island")
      const tetherEl = context.element("tether")
      const rootEl = context.element("root")

      const geom = computeTetherGeometry(pullX, pullY, {
        snapped: options.snapped,
        redockPullProgress: options.redockPullProgress,
      })

      if (islandEl) {
        if (options.active) {
          const squeeze = geom.snapped ? 0 : geom.tension * 0.045
          islandEl.style.setProperty("--pull-x", `${pullX.toFixed(1)}px`)
          islandEl.style.setProperty("--pull-y", `${pullY.toFixed(1)}px`)
          islandEl.style.setProperty(
            "--pull-scale-x",
            (1 - squeeze).toFixed(4)
          )
          islandEl.style.setProperty(
            "--pull-scale-y",
            (1 + squeeze * 0.85).toFixed(4)
          )
          islandEl.style.setProperty("--tension", geom.tension.toFixed(3))
        } else {
          islandEl.style.removeProperty("--pull-x")
          islandEl.style.removeProperty("--pull-y")
          islandEl.style.removeProperty("--pull-scale-x")
          islandEl.style.removeProperty("--pull-scale-y")
          islandEl.style.removeProperty("--tension")
        }
      }

      if (rootEl) {
        if (options.active) {
          rootEl.style.setProperty("--pull-y-live", `${Math.max(0, pullY).toFixed(1)}px`)
          rootEl.style.setProperty("--tension-pct", `${Math.round(geom.tension * 100)}%`)
        } else {
          const restY = REST_PULL_Y[store.get().detent]
          const restGeom = computeTetherGeometry(0, restY, {
            snapped: store.get().detent === "detached",
          })
          rootEl.style.setProperty("--pull-y-live", `${restY.toFixed(1)}px`)
          rootEl.style.setProperty(
            "--tension-pct",
            `${Math.round(restGeom.tension * 100)}%`
          )
        }
      }

      if (tetherEl) {
        const neck = tetherEl.querySelector<SVGPathElement>("[data-tether-neck]")
        const filament = tetherEl.querySelector<SVGPathElement>(
          "[data-tether-filament]"
        )
        const magnet = tetherEl.querySelector<SVGPathElement>(
          "[data-tether-magnet]"
        )
        const readout = context
          .element("root")
          ?.querySelector<HTMLElement>("[data-live-pull-readout]")
        if (neck) {
          neck.setAttribute("d", geom.neckPath)
        }
        if (filament) {
          filament.setAttribute("d", geom.filamentPath)
        }
        if (magnet) {
          magnet.setAttribute("d", geom.magnetPath)
        }
        if (readout) {
          const px = Math.round(Math.max(0, pullY))
          const pct = Math.round(geom.tension * 100)
          readout.textContent = geom.snapped
            ? "SNAPPED · FREE"
            : `${px}px · ${pct}%`
        }
      }

      return geom
    }

    const syncRestingVisuals = () => {
      const { detent } = store.get()
      const restY = REST_PULL_Y[detent]
      const snapped = detent === "detached"
      const geom = applyVisualTransform(0, restY, {
        active: false,
        snapped,
      })
      const current = store.get()
      if (
        current.dragging ||
        current.pullZone !== detent ||
        current.snapped !== snapped ||
        current.tensionBand !== geom.tensionBand ||
        current.redockReady
      ) {
        store.set({
          dragging: false,
          pullZone: detent,
          snapped,
          tensionBand: geom.tensionBand,
          redockReady: false,
        })
      }
    }

    const allDetents = (): { value: string; label: string }[] =>
      TETHER_DETENTS.map((item) => ({
        value: item.value,
        label: item.label,
      }))

    const resolveDetent = (candidate: string): TetherDetent => {
      const exact = TETHER_DETENTS.find((item) => item.value === candidate)
      if (exact) return exact.value
      const lower = candidate.trim().toLowerCase()
      const byLabel = TETHER_DETENTS.find(
        (item) =>
          item.label.trim().toLowerCase() === lower ||
          item.shortLabel.trim().toLowerCase() === lower ||
          item.zoneCode.trim().toLowerCase() === lower
      )
      if (byLabel) return byLabel.value
      throw new Error(
        `Unknown tether detent "${candidate}". Detents: ${TETHER_DETENTS.map((i) => i.value).join(", ")}.`
      )
    }

    const recordZoneTick = (zone: TetherDetent) => {
      const nextCount = store.get().tickCount + 1
      store.set({ tickCount: nextCount, lastTickZone: zone })
      context.options().onTick?.(zone, nextCount)
    }

    const stopDemo = (options?: {
      event?: Event
      reason?: TetherChangeReason
    }): boolean => {
      cancelDemoRaf()
      const state = store.get()
      let accepted = true
      if (state.demoPlaying) {
        accepted = change("demoPlaying", false, {
          reason: options?.reason ?? "imperative",
          event: options?.event,
        })
      }
      syncRestingVisuals()
      return accepted
    }

    const setDetent = (
      next: string,
      options?: { event?: Event; reason?: TetherChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const resolved = resolveDetent(next)
      const reason = options?.reason ?? "imperative"

      if (reason !== "demo" && state.demoPlaying) {
        cancelDemoRaf()
        change("demoPlaying", false, { reason, event: options?.event })
      }

      const prev = store.get().detent
      if (prev === resolved) {
        syncRestingVisuals()
        return true
      }

      const accepted = change("detent", resolved, {
        reason,
        event: options?.event,
      })

      if (accepted) {
        const isAgentSource = (sourceOf() as string) === "agent"
        const nextExiting = isAgentSource
          ? null
          : state.exiting === resolved
            ? null
            : context.element("panel", prev)
              ? prev
              : state.exiting

        const snapped = resolved === "detached"
        const restY = REST_PULL_Y[resolved]
        const geom = applyVisualTransform(0, restY, {
          active: false,
          snapped,
        })
        store.set({
          exiting: nextExiting,
          instantPanel: isAgentSource,
          dragging: false,
          pullZone: resolved,
          snapped,
          tensionBand: geom.tensionBand,
          redockReady: false,
        })

        const item = TETHER_DETENTS.find((d) => d.value === resolved)
        if (item) {
          announce(`Dynamic Island ${item.label}`, {
            doc: context.element("root")?.ownerDocument,
          })
        }
      }
      return accepted
    }

    const reDock = (options?: {
      event?: Event
      reason?: TetherChangeReason
    }): boolean => {
      return setDetent("docked", {
        event: options?.event,
        reason: options?.reason ?? "redock-action",
      })
    }

    const stepDetent = (
      direction: 1 | -1,
      options?: { event?: Event; reason?: TetherChangeReason }
    ): boolean => {
      const current = store.get().detent
      const idx = DETENT_INDEX[current]
      const nextIdx = clamp(idx + direction, 0, DETENT_ORDER.length - 1)
      const next = DETENT_ORDER[nextIdx]
      if (next === current) return false
      recordZoneTick(next)
      return setDetent(next, {
        event: options?.event,
        reason: options?.reason ?? "keyboard-step",
      })
    }

    const playDemo = (options?: {
      event?: Event
      reason?: TetherChangeReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false

      cancelDemoRaf()

      if (state.detent !== "docked") {
        setDetent("docked", { event: options?.event, reason: "demo" })
      }

      const accepted = state.demoPlaying
        ? true
        : change("demoPlaying", true, {
            reason: options?.reason ?? "demo",
            event: options?.event,
          })

      if (!accepted) return false

      let startTime: number | null = null
      let lastDemoZone: TetherDetent = "docked"
      let committedPhase = ""

      const tick = (now: number) => {
        if (!store.get().demoPlaying) {
          cancelDemoRaf()
          return
        }
        if (startTime === null) {
          startTime = now
        }
        const elapsed = Math.max(0, now - startTime)
        const sample = sampleDemoChoreography(elapsed)

        if (sample.phase === "complete") {
          cancelDemoRaf()
          setDetent("docked", { reason: "demo" })
          change("demoPlaying", false, { reason: "demo" })
          syncRestingVisuals()
          return
        }

        if (sample.commitDetent && committedPhase !== sample.phase) {
          committedPhase = sample.phase
          setDetent(sample.commitDetent, { reason: "demo" })
        }

        const geom = applyVisualTransform(sample.pullX, sample.pullY, {
          active: sample.dragging,
          snapped: sample.snapped,
          redockPullProgress: sample.redockPullProgress,
        })

        const liveZone: TetherDetent =
          sample.phase === "redock"
            ? sample.redockPullProgress >= 0.6
              ? "docked"
              : "detached"
            : sample.commitDetent ?? zoneForPullY(sample.pullY)

        if (liveZone !== lastDemoZone) {
          lastDemoZone = liveZone
          recordZoneTick(liveZone)
        }

        const current = store.get()
        const nextRedockReady =
          sample.phase === "redock" && sample.redockPullProgress >= 0.6

        if (
          current.dragging !== sample.dragging ||
          current.pullZone !== liveZone ||
          current.snapped !== sample.snapped ||
          current.tensionBand !== geom.tensionBand ||
          current.redockReady !== nextRedockReady
        ) {
          store.set({
            dragging: sample.dragging,
            pullZone: liveZone,
            snapped: sample.snapped,
            tensionBand: geom.tensionBand,
            redockReady: nextRedockReady,
          })
        }

        if (elapsed >= DEMO_DURATION_MS) {
          cancelDemoRaf()
          setDetent("docked", { reason: "demo" })
          change("demoPlaying", false, { reason: "demo" })
          syncRestingVisuals()
          return
        }

        demoRafId = requestAnimationFrame(tick)
      }

      if (typeof requestAnimationFrame === "function") {
        demoRafId = requestAnimationFrame(tick)
      }

      return true
    }

    const updateDragFrame = (
      pullX: number,
      pullY: number,
      options: {
        zone: TetherDetent
        snapped: boolean
        redockReady: boolean
        redockPullProgress: number
      }
    ) => {
      const geom = applyVisualTransform(pullX, pullY, {
        active: true,
        snapped: options.snapped,
        redockPullProgress: options.redockPullProgress,
      })

      const current = store.get()
      if (current.pullZone !== options.zone) {
        recordZoneTick(options.zone)
      }

      if (
        !current.dragging ||
        current.pullZone !== options.zone ||
        current.snapped !== options.snapped ||
        current.tensionBand !== geom.tensionBand ||
        current.redockReady !== options.redockReady
      ) {
        store.set({
          dragging: true,
          pullZone: options.zone,
          snapped: options.snapped,
          tensionBand: geom.tensionBand,
          redockReady: options.redockReady,
        })
      }
    }

    const finishExit = (key: TetherDetent) => {
      if (store.get().exiting === key) {
        store.set({ exiting: null })
      }
    }

    const handleKeydown = (event: KeyboardEvent, el?: HTMLElement) => {
      if (event.defaultPrevented || store.get().disabled) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return
      }

      const rtl = Boolean((el ?? context.element("root")) && isRTL(el ?? context.element("root")!))
      const forwardKey = rtl ? "ArrowLeft" : "ArrowRight"
      const backwardKey = rtl ? "ArrowRight" : "ArrowLeft"

      if (event.key === "ArrowDown" || event.key === forwardKey) {
        event.preventDefault()
        stepDetent(1, { event, reason: "keyboard-step" })
      } else if (event.key === "ArrowUp" || event.key === backwardKey) {
        event.preventDefault()
        stepDetent(-1, { event, reason: "keyboard-step" })
      } else if (event.key === "Home") {
        event.preventDefault()
        reDock({ event, reason: "keyboard-step" })
      } else if (event.key === "End") {
        event.preventDefault()
        setDetent("detached", { event, reason: "keyboard-step" })
      } else if (event.key === "Escape") {
        const current = store.get()
        if (current.demoPlaying) {
          event.preventDefault()
          stopDemo({ event, reason: "escape-key" })
        } else if (current.detent !== "docked") {
          event.preventDefault()
          reDock({ event, reason: "escape-key" })
        }
      }
    }

    context.onDestroy(() => {
      cancelDemoRaf()
    })

    return {
      allDetents,
      setDetent,
      reDock,
      playDemo,
      stopDemo,
      stepDetent,
      updateDragFrame,
      syncRestingVisuals,
      finishExit,
      handleKeydown,
      cancelDemoRaf,
      markHandleDragCommitted,
      consumeHandlePressSuppression,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "data-detent": state.detent,
        "data-pull-zone": state.pullZone,
        "data-dragging": state.dragging ? "" : undefined,
        "data-snapped": state.snapped ? "" : undefined,
        "data-demo-playing": state.demoPlaying ? "" : undefined,
        "data-tension-band": state.tensionBand,
        "data-redock-ready": state.redockReady ? "" : undefined,
        "data-tick": String(state.tickCount),
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { api, el }) => {
          api.handleKeydown(event, el)
        },
      },
      bind: (el, { api, store }) => {
        api.syncRestingVisuals()
        const doc = el.ownerDocument
        const onDocKeyDown = (event: KeyboardEvent) => {
          if (event.key !== "Escape" || event.defaultPrevented) return
          const state = store.get()
          if (state.disabled || state.dragging) return
          if (state.demoPlaying) {
            event.preventDefault()
            api.stopDemo({ event, reason: "escape-key" })
          } else if (state.detent !== "docked") {
            event.preventDefault()
            api.reDock({ event, reason: "escape-key" })
          }
        }
        doc.addEventListener("keydown", onDocKeyDown)
        return () => {
          api.cancelDemoRaf()
          doc.removeEventListener("keydown", onDocKeyDown)
        }
      },
    }),

    stage: slot({
      attrs: (state) => ({
        "data-detent": state.detent,
        "data-pull-zone": state.pullZone,
        "data-dragging": state.dragging ? "" : undefined,
        "data-snapped": state.snapped ? "" : undefined,
        "data-redock-ready": state.redockReady ? "" : undefined,
      }),
    }),

    tether: slot({
      attrs: (state) => ({
        "aria-hidden": "true",
        "data-snapped": state.snapped ? "" : undefined,
        "data-dragging": state.dragging ? "" : undefined,
        "data-tension-band": state.tensionBand,
        "data-redock-ready": state.redockReady ? "" : undefined,
      }),
      bind: (_el, { api, store }) => {
        api.syncRestingVisuals()
        let prevDetent = store.get().detent
        const unsub = store.subscribe(() => {
          const state = store.get()
          if (
            state.detent !== prevDetent &&
            !state.dragging &&
            !state.demoPlaying
          ) {
            prevDetent = state.detent
            api.syncRestingVisuals()
          } else {
            prevDetent = state.detent
          }
        })
        return () => {
          unsub()
        }
      },
    }),

    guide: slot<GuideProps>({
      props: {
        value: "string",
      },
      attrs: (state, { props }) => {
        const activeZone = state.dragging ? state.pullZone : state.detent
        const activeIdx = DETENT_INDEX[activeZone]
        const zoneIdx = DETENT_INDEX[props.value]
        const isActive = activeZone === props.value
        const isPassed = activeIdx >= zoneIdx && activeIdx > 0
        const pulsed =
          state.lastTickZone === props.value && state.tickCount > 0
            ? state.tickCount % 2 === 0
              ? "a"
              : "b"
            : undefined
        return {
          "data-zone": props.value,
          "data-active": isActive ? "" : undefined,
          "data-passed": isPassed ? "" : undefined,
          "data-tick-pulse": pulsed,
        }
      },
    }),

    island: slot({
      attrs: (state) => ({
        "data-detent": state.detent,
        "data-pull-zone": state.pullZone,
        "data-dragging": state.dragging ? "" : undefined,
        "data-snapped": state.snapped ? "" : undefined,
        "data-tension-band": state.tensionBand,
        "data-redock-ready": state.redockReady ? "" : undefined,
      }),
      bind: (el, { api, store }) => {
        const win = el.ownerDocument.defaultView ?? window
        let activePointerId: number | null = null
        let startX = 0
        let startY = 0
        let baseY = 0
        let startDetent: TetherDetent = "docked"
        let lastDx = 0
        let lastDy = 0
        let lastPullY = 0
        let engaged = false
        let startedOnHandle = false

        const clearDrag = () => {
          if (activePointerId !== null) {
            const pid = activePointerId
            activePointerId = null
            try {
              if (el.hasPointerCapture?.(pid)) {
                el.releasePointerCapture(pid)
              }
            } catch {
              // Synthetic test pointers may not hold native browser capture.
            }
          }
          engaged = false
          startedOnHandle = false
          lastDx = 0
          lastDy = 0
          lastPullY = 0
          win.removeEventListener("pointermove", onPointerMove)
          win.removeEventListener("pointerup", onPointerUp)
          win.removeEventListener("pointercancel", onPointerCancel)
          win.removeEventListener("keydown", onKeyDown)
          api.syncRestingVisuals()
        }

        const onPointerMove = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const dx = event.clientX - startX
          const dy = event.clientY - startY
          lastDx = dx
          lastDy = dy

          if (!engaged && Math.hypot(dx, dy) < DRAG_DEADZONE) {
            return
          }
          engaged = true

          if (startDetent === "detached") {
            const pullX = rubberBand(clamp(dx, -170, 170), 92)
            const pullY = clamp(baseY + dy, 28, 268)
            lastPullY = pullY
            const redockProgress = clamp(-dy / Math.abs(REDOCK_PULL_THRESHOLD), 0, 1)
            const redockReady = dy <= REDOCK_PULL_THRESHOLD
            api.updateDragFrame(pullX, pullY, {
              zone: redockReady ? "docked" : "detached",
              snapped: true,
              redockReady,
              redockPullProgress: redockProgress,
            })
            return
          }

          const pullX = rubberBand(clamp(dx, -180, 180), 84)
          const rawY = baseY + dy
          const pullY =
            rawY < 0
              ? rubberBand(rawY, 6)
              : rawY > 215
                ? 215 + (rawY - 215) * 0.25
                : rawY
          lastPullY = pullY
          const zone = zoneForPullY(rawY)
          const snapped = rawY > DETACH_THRESHOLD
          api.updateDragFrame(pullX, pullY, {
            zone,
            snapped,
            redockReady: false,
            redockPullProgress: 0,
          })
        }

        const onPointerUp = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const dx = lastDx
          const dy = lastDy
          const finalPullY = lastPullY
          const wasEngaged = engaged
          const wasHandle = startedOnHandle
          const originDetent = startDetent

          clearDrag()

          if (wasEngaged && wasHandle) {
            api.markHandleDragCommitted()
          }

          if (!wasEngaged) {
            if (
              !wasHandle &&
              Math.abs(dx) < TAP_TOLERANCE &&
              Math.abs(dy) < TAP_TOLERANCE
            ) {
              if (originDetent === "docked") {
                api.setDetent("peek", { event, reason: "handle-press" })
              }
            }
            return
          }

          if (originDetent === "detached") {
            if (dy <= REDOCK_PULL_THRESHOLD) {
              api.reDock({ event, reason: "pull-redock" })
            }
            return
          }

          const targetZone = zoneForPullY(
            finalPullY > 215 ? finalPullY : baseY + dy
          )
          if (targetZone === originDetent) {
            api.syncRestingVisuals()
            return
          }

          const reason: TetherChangeReason =
            targetZone === "detached"
              ? "pull-detach"
              : targetZone === "docked"
                ? "snap-back"
                : "pull-detent"

          api.setDetent(targetZone, { event, reason })
        }

        const onPointerCancel = (event: PointerEvent) => {
          if (activePointerId !== null && event.pointerId === activePointerId) {
            clearDrag()
          }
        }

        const onLostCapture = () => {
          if (activePointerId !== null) {
            clearDrag()
          }
        }

        const onKeyDown = (event: KeyboardEvent) => {
          if (event.key === "Escape" && activePointerId !== null) {
            event.preventDefault()
            clearDrag()
          }
        }

        const onPointerDown = (event: PointerEvent) => {
          if (event.pointerType === "mouse" && event.button !== 0) return
          const state = store.get()
          if (state.disabled) return

          const target = event.target as HTMLElement | null
          const isHandle = Boolean(target?.closest("[data-drag-handle]"))
          if (!isHandle && target?.closest(INTERACTIVE_SELECTOR)) {
            return
          }

          if (state.demoPlaying) {
            api.stopDemo({ event, reason: "pull-detent" })
          }

          startDetent = store.get().detent
          baseY = REST_PULL_Y[startDetent]
          activePointerId = event.pointerId
          startX = event.clientX
          startY = event.clientY
          lastDx = 0
          lastDy = 0
          lastPullY = baseY
          engaged = false
          startedOnHandle = isHandle

          try {
            el.setPointerCapture(event.pointerId)
          } catch {
            // Synthetic test events may lack a registered browser pointer id.
          }

          win.addEventListener("pointermove", onPointerMove)
          win.addEventListener("pointerup", onPointerUp)
          win.addEventListener("pointercancel", onPointerCancel)
          win.addEventListener("keydown", onKeyDown)
        }

        el.addEventListener("pointerdown", onPointerDown)
        el.addEventListener("lostpointercapture", onLostCapture)

        return () => {
          clearDrag()
          el.removeEventListener("pointerdown", onPointerDown)
          el.removeEventListener("lostpointercapture", onLostCapture)
        }
      },
    }),

    handle: slot({
      role: "button",
      focus: "native",
      press: ({ api, store }, event) => {
        if (api.consumeHandlePressSuppression()) return
        const state = store.get()
        if (state.disabled) return
        if (state.detent === "detached") {
          api.reDock({ event, reason: "handle-press" })
        } else {
          api.stepDetent(1, { event, reason: "handle-press" })
        }
      },
      attrs: (state) => ({
        type: "button",
        "data-drag-handle": "",
        "data-detent": state.detent,
        "aria-expanded": state.detent !== "docked" ? "true" : "false",
      }),
      on: {
        keydown: (event, { api, el }) => {
          api.handleKeydown(event, el)
        },
      },
    }),

    panel: slot<PanelProps, { open: boolean; exiting: boolean }>({
      props: {
        value: "string",
      },
      present: (state, { key }) =>
        state.detent === key || state.exiting === key,
      selects: selects({
        detent: ({ key }) => [key as TetherDetent],
        exiting: ({ key }) => [key as TetherDetent, null],
      }),
      state: (state, { key }) => ({
        open: state.detent === key,
        exiting: state.detent !== key && state.exiting === key,
      }),
      attrs: (state, part) => {
        const open = state.detent === part.key
        return {
          "data-detent": part.key,
          "data-open": open ? "" : undefined,
          "data-closed": open ? undefined : "",
          "data-agent-hidden": open ? undefined : "",
        }
      },
      bind: (el, { api, key, store }) => {
        let stopAnim = store.get().instantPanel
          ? () => {}
          : animateIn(el)
        let exitingNow = false
        const unsub = store.subscribe(() => {
          const { detent, exiting, instantPanel } = store.get()
          if (detent !== key && exiting === key && !exitingNow) {
            exitingNow = true
            stopAnim()
            stopAnim = animateOut(el, () =>
              api.finishExit(key as TetherDetent)
            )
          } else if (detent === key) {
            el.inert = false
            el.removeAttribute("data-ending-style")
            if (exitingNow) {
              exitingNow = false
              stopAnim()
              stopAnim = instantPanel ? () => {} : animateIn(el)
            }
          }
        })
        return () => {
          unsub()
          stopAnim()
          el.inert = false
          el.removeAttribute("data-ending-style")
        }
      },
    }),
  }),
  agent: {
    actions: ["setDetent", "reDock", "playDemo", "stopDemo"],
    closed: true,
    reveals: true,
    items: (api) => api.allDetents(),
  },
})
