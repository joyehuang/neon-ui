import {
  announce,
  createChange,
  createController,
  definePrimitive,
  isRTL,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  clamp,
  DEFAULT_SCRUB_INDEX,
  formatMetricValue,
  getMetricValue,
  getSampleLevel,
  getSamples,
  resolveMetric,
  SAMPLE_COUNT,
  samplePoint,
  SPIKE_PEAK_INDEX,
  type AnomalyLevel,
  type DemoStepId,
  type TelemetryMetric,
  type TelemetrySample,
} from "./data"

export type SparkIslandReason =
  | "trigger-press"
  | "escape-key"
  | "metric-select"
  | "drag"
  | "hover"
  | "step-key"
  | "inject-spike"
  | "mitigate"
  | "demo-play"
  | "demo-step"
  | "demo-stop"
  | "imperative"

export type SparkIslandController = {
  setExpanded: (
    next: boolean,
    options?: { event?: Event; reason?: SparkIslandReason }
  ) => boolean
  toggleExpanded: (options?: {
    event?: Event
    reason?: SparkIslandReason
  }) => boolean
  setMetric: (
    metric: string,
    options?: { event?: Event; reason?: SparkIslandReason }
  ) => boolean
  scrubIndex: (
    index: number,
    options?: { event?: Event; reason?: SparkIslandReason }
  ) => boolean
  injectSpike: (options?: {
    event?: Event
    reason?: SparkIslandReason
  }) => boolean
  mitigate: (options?: {
    event?: Event
    reason?: SparkIslandReason
  }) => boolean
  playDemo: (options?: {
    event?: Event
    reason?: SparkIslandReason
  }) => boolean
  stopDemo: (options?: {
    event?: Event
    reason?: SparkIslandReason
  }) => boolean
}

export const createSparkIslandController = () =>
  createController<SparkIslandController>()

export type SparkIslandOptions = {
  expanded?: boolean
  defaultExpanded?: boolean
  onExpandedChange?: (
    expanded: boolean,
    details: ChangeDetails<SparkIslandReason>
  ) => void
  metric?: TelemetryMetric
  defaultMetric?: TelemetryMetric
  onMetricChange?: (
    metric: TelemetryMetric,
    details: ChangeDetails<SparkIslandReason>
  ) => void
  scrubIndex?: number
  defaultScrubIndex?: number
  onScrubIndexChange?: (
    index: number,
    details: ChangeDetails<SparkIslandReason>
  ) => void
  spiked?: boolean
  defaultSpiked?: boolean
  onSpikedChange?: (
    spiked: boolean,
    details: ChangeDetails<SparkIslandReason>
  ) => void
  demoPlaying?: boolean
  defaultDemoPlaying?: boolean
  onDemoPlayingChange?: (
    playing: boolean,
    details: ChangeDetails<SparkIslandReason>
  ) => void
  disabled?: boolean
  controller?: SparkIslandController
}

type SparkIslandState = {
  expanded: boolean
  metric: TelemetryMetric
  scrubIndex: number
  spiked: boolean
  demoPlaying: boolean
  demoStep: DemoStepId
  spikeFlash: boolean
  scrubbing: boolean
  hovering: boolean
  disabled: boolean
  lastNote: string
}

export type SparkIslandPublicState = {
  expanded: boolean
  metric: TelemetryMetric
  scrubIndex: number
  spiked: boolean
  demoPlaying: boolean
  demoStep: DemoStepId
  spikeFlash: boolean
  scrubbing: boolean
  hovering: boolean
  disabled: boolean
  samples: readonly TelemetrySample[]
  activeSample: TelemetrySample
  activeLevel: AnomalyLevel
  lastNote: string
}

const FALLBACK_PLOT_WIDTH = 440
const SPIKE_FLASH_MS = 1150

function formatSampleAnnouncement(
  sample: TelemetrySample,
  metric: TelemetryMetric
): string {
  const val = formatMetricValue(getMetricValue(sample, metric), metric)
  return `Sample ${sample.index + 1} of ${SAMPLE_COUNT}, ${sample.timestamp}, ${val}, ${sample.region}, HTTP ${sample.httpStatus}`
}

export const sparkIsland = definePrimitive({
  name: "spark-island",
  options: {
    expanded: "boolean",
    defaultExpanded: "boolean",
    onExpandedChange: "callback",
    metric: "string",
    defaultMetric: "string",
    onMetricChange: "callback",
    scrubIndex: "number",
    defaultScrubIndex: "number",
    onScrubIndexChange: "callback",
    spiked: "boolean",
    defaultSpiked: "boolean",
    onSpikedChange: "callback",
    demoPlaying: "boolean",
    defaultDemoPlaying: "boolean",
    onDemoPlayingChange: "callback",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["expanded", "metric", "scrubIndex", "spiked", "demoPlaying"],
  state: (options: SparkIslandOptions): SparkIslandState => ({
    expanded: options.expanded ?? options.defaultExpanded ?? false,
    metric: options.metric ?? options.defaultMetric ?? "latency",
    scrubIndex: clamp(
      Math.round(
        options.scrubIndex ?? options.defaultScrubIndex ?? DEFAULT_SCRUB_INDEX
      ),
      0,
      SAMPLE_COUNT - 1
    ),
    spiked: options.spiked ?? options.defaultSpiked ?? false,
    demoPlaying: options.demoPlaying ?? options.defaultDemoPlaying ?? false,
    demoStep: "idle",
    spikeFlash: false,
    scrubbing: false,
    hovering: false,
    disabled: options.disabled ?? false,
    lastNote: "Nominal edge heartbeat · p99 42ms",
  }),
  sync: (options) => {
    const next: Partial<SparkIslandState> = {}
    if (options.expanded !== undefined) next.expanded = options.expanded
    if (options.metric !== undefined) next.metric = options.metric
    if (options.scrubIndex !== undefined) {
      next.scrubIndex = clamp(
        Math.round(options.scrubIndex),
        0,
        SAMPLE_COUNT - 1
      )
    }
    if (options.spiked !== undefined) next.spiked = options.spiked
    if (options.demoPlaying !== undefined) {
      next.demoPlaying = options.demoPlaying
    }
    if (options.disabled !== undefined) next.disabled = options.disabled
    return next
  },
  api: (context) => {
    const store = context.store
    const change = createChange(context)

    let flashTimer: ReturnType<typeof setTimeout> | null = null
    let demoTimers: Array<ReturnType<typeof setTimeout>> = []
    let pendingPillFocus = false

    const clearFlashTimer = () => {
      if (flashTimer !== null) {
        clearTimeout(flashTimer)
        flashTimer = null
      }
    }

    const clearDemoTimers = () => {
      for (const timer of demoTimers) {
        clearTimeout(timer)
      }
      demoTimers = []
    }

    context.onDestroy(() => {
      clearFlashTimer()
      clearDemoTimers()
    })

    const syncPlotVars = (stateOverride?: SparkIslandState) => {
      const plotEl = context.element("oscilloscope")
      if (!plotEl) return
      const s = stateOverride ?? store.get()
      const samples = getSamples(s.spiked)
      const pt = samplePoint(samples, s.scrubIndex, s.metric)
      plotEl.style.setProperty("--crosshair-x", `${pt.xPct.toFixed(3)}%`)
      plotEl.style.setProperty("--dot-y", `${pt.yPct.toFixed(3)}%`)
    }

    const setExpanded = (
      next: boolean,
      options?: { event?: Event; reason?: SparkIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (typeof next !== "boolean") {
        throw new Error("setExpanded expects a boolean.")
      }
      if (state.expanded === next) return true
      const accepted = change("expanded", next, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        store.set({
          lastNote: next
            ? "Oscilloscope expanded · scrub waveform or press Arrow keys"
            : "Collapsed to compact telemetry pill",
        })
        if (!next && options?.reason === "escape-key") {
          const pillEl = context.element("pill")
          if (pillEl) {
            pillEl.focus()
          } else {
            pendingPillFocus = true
          }
        }
      }
      return accepted
    }

    const toggleExpanded = (options?: {
      event?: Event
      reason?: SparkIslandReason
    }): boolean => setExpanded(!store.get().expanded, options)

    const setMetric = (
      candidate: string,
      options?: { event?: Event; reason?: SparkIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (typeof candidate !== "string") {
        throw new Error(
          'setMetric expects "latency", "error-rate", or "throughput".'
        )
      }
      const resolved = resolveMetric(candidate)
      if (!resolved) {
        throw new Error(
          `Unknown metric "${candidate}". Use "latency", "error-rate", or "throughput".`
        )
      }
      if (state.metric === resolved) {
        syncPlotVars()
        return true
      }
      const accepted = change("metric", resolved, {
        reason: options?.reason ?? "metric-select",
        event: options?.event,
      })
      if (accepted) {
        store.set({
          lastNote:
            resolved === "error-rate"
              ? "Switched oscilloscope to Error Rate (%)"
              : resolved === "throughput"
                ? "Switched oscilloscope to Edge Throughput (req/s)"
                : "Switched oscilloscope to Latency (p99 ms)",
        })
        syncPlotVars()
      }
      return accepted
    }

    const scrubIndex = (
      index: number,
      options?: { event?: Event; reason?: SparkIslandReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (typeof index !== "number" || !Number.isFinite(index)) {
        throw new Error("scrubIndex expects a finite number between 0 and 31.")
      }
      const clamped = clamp(Math.round(index), 0, SAMPLE_COUNT - 1)
      if (state.scrubIndex === clamped) {
        syncPlotVars()
        return true
      }
      const accepted = change("scrubIndex", clamped, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
      if (accepted) {
        const nextState = store.get()
        const sample = getSamples(nextState.spiked)[clamped]
        if (sample) {
          store.set({
            lastNote: `Locked #${String(clamped + 1).padStart(2, "0")} · ${sample.timestamp} · p99 ${sample.p99Ms}ms · ${sample.region}`,
          })
          if (options?.reason === "step-key") {
            announce(formatSampleAnnouncement(sample, nextState.metric))
          }
        }
        syncPlotVars()
      }
      return accepted
    }

    const stepScrub = (delta: number, event?: Event): boolean =>
      scrubIndex(store.get().scrubIndex + delta, { event, reason: "step-key" })

    const triggerSpikeFlash = () => {
      clearFlashTimer()
      store.set({ spikeFlash: true })
      flashTimer = setTimeout(() => {
        flashTimer = null
        store.set({ spikeFlash: false })
      }, SPIKE_FLASH_MS)
    }

    const injectSpike = (options?: {
      event?: Event
      reason?: SparkIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (state.spiked) {
        triggerSpikeFlash()
        store.set({
          lastNote: "284ms anomaly peak active on fra1 · HTTP 502",
        })
        syncPlotVars()
        return true
      }
      const accepted = change("spiked", true, {
        reason: options?.reason ?? "inject-spike",
        event: options?.event,
      })
      if (accepted) {
        triggerSpikeFlash()
        store.set({
          lastNote: "Injected 284ms latency spike on fra1 · HTTP 502",
        })
        announce("Latency spike injected: p99 284 milliseconds in fra1")
        syncPlotVars()
      }
      return accepted
    }

    const mitigate = (options?: {
      event?: Event
      reason?: SparkIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      clearFlashTimer()
      if (!state.spiked) {
        store.set({
          spikeFlash: false,
          lastNote: "Edge telemetry nominal · p99 42ms",
        })
        syncPlotVars()
        return true
      }
      const accepted = change("spiked", false, {
        reason: options?.reason ?? "mitigate",
        event: options?.event,
      })
      if (accepted) {
        store.set({
          spikeFlash: false,
          lastNote: "Mitigated fra1 anomaly · restored p99 42ms nominal",
        })
        announce("Incident mitigated: latency restored to 42 milliseconds")
        syncPlotVars()
      }
      return accepted
    }

    const stopDemo = (options?: {
      event?: Event
      reason?: SparkIslandReason
    }): boolean => {
      clearDemoTimers()
      const state = store.get()
      if (!state.demoPlaying && state.demoStep === "idle") return true
      const accepted = change("demoPlaying", false, {
        reason: options?.reason ?? "demo-stop",
        event: options?.event,
      })
      if (accepted) {
        store.set({
          demoStep: "idle",
          lastNote: "Choreographed demo stopped",
        })
      }
      return accepted
    }

    const playDemo = (options?: {
      event?: Event
      reason?: SparkIslandReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      clearDemoTimers()
      const accepted = change("demoPlaying", true, {
        reason: options?.reason ?? "demo-play",
        event: options?.event,
      })
      if (!accepted) return false

      const schedule = (delayMs: number, fn: () => void) => {
        const timer = setTimeout(() => {
          if (!store.get().demoPlaying) return
          fn()
        }, delayMs)
        demoTimers.push(timer)
      }

      store.set({
        demoStep: "compact-pulse",
        lastNote: "Demo 01/06 · Healthy compact p99 42ms pulse",
      })
      mitigate({ reason: "demo-step" })
      setMetric("latency", { reason: "demo-step" })
      scrubIndex(DEFAULT_SCRUB_INDEX, { reason: "demo-step" })
      setExpanded(false, { reason: "demo-step" })

      schedule(1000, () => {
        store.set({
          demoStep: "spike-flash",
          lastNote: "Demo 02/06 · 284ms spike hits fra1 (island flashes amber)",
        })
        injectSpike({ reason: "demo-step" })
      })

      schedule(2100, () => {
        store.set({
          demoStep: "expand-scope",
          lastNote: "Demo 03/06 · Expanding 484×252 oscilloscope",
        })
        setExpanded(true, { reason: "demo-step" })
      })

      const sweepFrames = [14, 17, 19, 21, SPIKE_PEAK_INDEX]
      sweepFrames.forEach((targetIdx, stepOffset) => {
        schedule(2800 + stepOffset * 180, () => {
          store.set({
            demoStep: "scrub-peak",
            lastNote:
              targetIdx === SPIKE_PEAK_INDEX
                ? "Demo 04/06 · Crosshair locked on 284ms peak (fra1 · HTTP 502)"
                : `Demo 04/06 · Scrubbing oscilloscope sample #${targetIdx + 1}`,
          })
          scrubIndex(targetIdx, { reason: "demo-step" })
        })
      })

      schedule(4700, () => {
        store.set({
          demoStep: "switch-error",
          lastNote: "Demo 05/06 · Correlated 4.82% Error Rate on fra1",
        })
        setMetric("error-rate", { reason: "demo-step" })
      })

      schedule(6100, () => {
        store.set({
          demoStep: "mitigate",
          lastNote: "Demo 06/06 · Mitigated fra1 · nominal p99 42ms restored",
        })
        mitigate({ reason: "demo-step" })
        setMetric("latency", { reason: "demo-step" })
        scrubIndex(DEFAULT_SCRUB_INDEX, { reason: "demo-step" })
      })

      schedule(7500, () => {
        clearDemoTimers()
        change("demoPlaying", false, { reason: "demo-stop" })
        store.set({
          demoStep: "idle",
          lastNote: "Demo complete · interactive oscilloscope ready",
        })
      })

      return true
    }

    const indexFromClientX = (clientX: number, el: HTMLElement): number => {
      const rect = el.getBoundingClientRect()
      const width = rect.width > 0 ? rect.width : FALLBACK_PLOT_WIDTH
      const left = rect.width > 0 ? rect.left : 0
      const rawRatio = clamp((clientX - left) / width, 0, 1)
      const ratio = isRTL(el) ? 1 - rawRatio : rawRatio
      return clamp(Math.round(ratio * (SAMPLE_COUNT - 1)), 0, SAMPLE_COUNT - 1)
    }

    const handleOscilloscopeKeydown = (
      event: KeyboardEvent,
      el: HTMLElement
    ) => {
      const state = store.get()
      if (state.disabled) return
      const rtl = isRTL(el)
      let target: number | undefined

      if (event.key === "ArrowRight") {
        target = state.scrubIndex + (rtl ? -1 : 1)
      } else if (event.key === "ArrowLeft") {
        target = state.scrubIndex + (rtl ? 1 : -1)
      } else if (event.key === "PageUp") {
        target = state.scrubIndex + 4
      } else if (event.key === "PageDown") {
        target = state.scrubIndex - 4
      } else if (event.key === "Home") {
        target = 0
      } else if (event.key === "End") {
        target = SAMPLE_COUNT - 1
      }

      if (target !== undefined) {
        event.preventDefault()
        scrubIndex(target, { event, reason: "step-key" })
      }
    }

    const handleRootKeydown = (event: KeyboardEvent) => {
      const state = store.get()
      if (state.disabled) return
      if (event.key === "Escape" && state.expanded) {
        event.preventDefault()
        setExpanded(false, { event, reason: "escape-key" })
      }
    }

    const setScrubFlags = (partial: {
      scrubbing?: boolean
      hovering?: boolean
    }) => {
      store.set(partial)
    }

    const consumePendingPillFocus = (): boolean => {
      if (!pendingPillFocus) return false
      pendingPillFocus = false
      return true
    }

    return {
      setExpanded,
      toggleExpanded,
      setMetric,
      scrubIndex,
      stepScrub,
      injectSpike,
      mitigate,
      playDemo,
      stopDemo,
      syncPlotVars,
      indexFromClientX,
      handleOscilloscopeKeydown,
      handleRootKeydown,
      setScrubFlags,
      consumePendingPillFocus,
    }
  },
  slots: (slot) => ({
    root: slot<{}, SparkIslandPublicState>({
      role: "region",
      state: (state) => {
        const samples = getSamples(state.spiked)
        const activeSample = samples[state.scrubIndex] ?? samples[0]
        return {
          expanded: state.expanded,
          metric: state.metric,
          scrubIndex: state.scrubIndex,
          spiked: state.spiked,
          demoPlaying: state.demoPlaying,
          demoStep: state.demoStep,
          spikeFlash: state.spikeFlash,
          scrubbing: state.scrubbing,
          hovering: state.hovering,
          disabled: state.disabled,
          samples,
          activeSample,
          activeLevel: getSampleLevel(activeSample, state.metric),
          lastNote: state.lastNote,
        }
      },
      attrs: (state) => {
        const samples = getSamples(state.spiked)
        const activeSample = samples[state.scrubIndex] ?? samples[0]
        const level = state.spiked
          ? state.expanded
            ? getSampleLevel(activeSample, state.metric)
            : "critical"
          : "nominal"
        return {
          "data-expanded": state.expanded ? "" : undefined,
          "data-metric": state.metric,
          "data-spiked": state.spiked ? "" : undefined,
          "data-spike-flash": state.spikeFlash ? "" : undefined,
          "data-demo-playing": state.demoPlaying ? "" : undefined,
          "data-demo-step": state.demoStep,
          "data-scrubbing": state.scrubbing ? "" : undefined,
          "data-anomaly-level": level,
          "data-disabled": state.disabled ? "" : undefined,
        }
      },
      on: {
        keydown: (event, { api }) => {
          api.handleRootKeydown(event)
        },
      },
    }),
    island: slot({
      attrs: (state) => {
        const samples = getSamples(state.spiked)
        const activeSample = samples[state.scrubIndex] ?? samples[0]
        const level = state.spiked
          ? state.expanded
            ? getSampleLevel(activeSample, state.metric)
            : "critical"
          : "nominal"
        return {
          "data-expanded": state.expanded ? "" : undefined,
          "data-metric": state.metric,
          "data-spiked": state.spiked ? "" : undefined,
          "data-spike-flash": state.spikeFlash ? "" : undefined,
          "data-anomaly-level": level,
          "data-scrubbing": state.scrubbing ? "" : undefined,
        }
      },
    }),
    pill: slot({
      role: "button",
      focus: "native",
      attrs: (state, part) => ({
        type: "button",
        "aria-expanded": String(state.expanded),
        "aria-controls": `${part.id}-oscilloscope`,
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-spiked": state.spiked ? "" : undefined,
        "data-spike-flash": state.spikeFlash ? "" : undefined,
      }),
      press: ({ api }, event) => {
        api.toggleExpanded({ event, reason: "trigger-press" })
      },
      bind: (el, { api }) => {
        if (api.consumePendingPillFocus()) {
          el.focus()
        }
      },
    }),
    oscilloscope: slot({
      role: "slider",
      focus: "tab-stop",
      keys: [
        "ArrowLeft",
        "ArrowRight",
        "Home",
        "End",
        "PageUp",
        "PageDown",
      ],
      attrs: (state, part) => {
        const samples = getSamples(state.spiked)
        const activeSample = samples[state.scrubIndex] ?? samples[0]
        const level = getSampleLevel(activeSample, state.metric)
        return {
          id: `${part.id}-oscilloscope`,
          tabindex: state.disabled ? "-1" : "0",
          "aria-orientation": "horizontal",
          "aria-valuemin": "0",
          "aria-valuemax": String(SAMPLE_COUNT - 1),
          "aria-valuenow": String(state.scrubIndex),
          "aria-valuetext": formatSampleAnnouncement(
            activeSample,
            state.metric
          ),
          "aria-disabled": state.disabled ? "true" : undefined,
          "data-metric": state.metric,
          "data-spiked": state.spiked ? "" : undefined,
          "data-scrubbing": state.scrubbing ? "" : undefined,
          "data-hovering": state.hovering ? "" : undefined,
          "data-anomaly-level": level,
        }
      },
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.handleOscilloscopeKeydown(event, el)
        },
      },
      bind: (el, part) => {
        let activePointerId: number | null = null

        const writeCrosshair = () => {
          const s = part.store.get()
          const samples = getSamples(s.spiked)
          const pt = samplePoint(samples, s.scrubIndex, s.metric)
          el.style.setProperty("--crosshair-x", `${pt.xPct.toFixed(3)}%`)
          el.style.setProperty("--dot-y", `${pt.yPct.toFixed(3)}%`)
        }

        const releaseCapture = (pointerId: number) => {
          try {
            if (
              typeof el.hasPointerCapture === "function" &&
              el.hasPointerCapture(pointerId)
            ) {
              el.releasePointerCapture(pointerId)
            }
          } catch {
            // Pointer capture may already be released or unsupported in jsdom.
          }
        }

        const scrubAtPointer = (
          event: PointerEvent,
          reason: "drag" | "hover"
        ) => {
          const idx = part.api.indexFromClientX(event.clientX, el)
          const s = part.store.get()
          const samples = getSamples(s.spiked)
          const pt = samplePoint(samples, idx, s.metric)
          el.style.setProperty("--crosshair-x", `${pt.xPct.toFixed(3)}%`)
          el.style.setProperty("--dot-y", `${pt.yPct.toFixed(3)}%`)
          part.api.scrubIndex(idx, { event, reason })
        }

        const endDrag = () => {
          if (activePointerId !== null) {
            releaseCapture(activePointerId)
            activePointerId = null
          }
          if (part.store.get().scrubbing) {
            part.api.setScrubFlags({ scrubbing: false })
          }
        }

        const onPointerDown = (event: PointerEvent) => {
          if (part.store.get().disabled) return
          if (event.button !== 0) return
          activePointerId = event.pointerId
          try {
            if (typeof el.setPointerCapture === "function") {
              el.setPointerCapture(event.pointerId)
            }
          } catch {
            // Pointer capture is best-effort for environments without active pointers.
          }
          part.api.setScrubFlags({ scrubbing: true, hovering: true })
          el.focus({ preventScroll: true })
          scrubAtPointer(event, "drag")
        }

        const onPointerMove = (event: PointerEvent) => {
          if (part.store.get().disabled) return
          if (activePointerId !== null) {
            if (event.pointerId !== activePointerId) return
            scrubAtPointer(event, "drag")
            return
          }
          if (event.pointerType === "touch") return
          if (!part.store.get().hovering) {
            part.api.setScrubFlags({ hovering: true })
          }
          scrubAtPointer(event, "hover")
        }

        const onPointerUp = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          scrubAtPointer(event, "drag")
          endDrag()
        }

        const onPointerCancel = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          endDrag()
        }

        const onPointerLeave = () => {
          if (activePointerId === null && part.store.get().hovering) {
            part.api.setScrubFlags({ hovering: false })
          }
        }

        const onLostCapture = () => {
          endDrag()
        }

        writeCrosshair()
        const unsubscribe = part.store.subscribe(writeCrosshair)

        el.addEventListener("pointerdown", onPointerDown)
        el.addEventListener("pointermove", onPointerMove)
        el.addEventListener("pointerup", onPointerUp)
        el.addEventListener("pointercancel", onPointerCancel)
        el.addEventListener("pointerleave", onPointerLeave)
        el.addEventListener("lostpointercapture", onLostCapture)

        return () => {
          unsubscribe()
          endDrag()
          el.removeEventListener("pointerdown", onPointerDown)
          el.removeEventListener("pointermove", onPointerMove)
          el.removeEventListener("pointerup", onPointerUp)
          el.removeEventListener("pointercancel", onPointerCancel)
          el.removeEventListener("pointerleave", onPointerLeave)
          el.removeEventListener("lostpointercapture", onLostCapture)
        }
      },
    }),
  }),
  agent: {
    actions: [
      "setExpanded",
      "setMetric",
      "scrubIndex",
      "injectSpike",
      "mitigate",
      "playDemo",
      "stopDemo",
    ],
  },
})
