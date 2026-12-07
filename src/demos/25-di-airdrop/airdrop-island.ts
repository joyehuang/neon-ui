import {
  announce,
  createChange,
  createController,
  createRovingFocus,
  definePrimitive,
  selects,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  AIRDROP_FILES,
  findAirDropFile,
  INCOMING_FILE,
  INCOMING_PEER,
  RING_CIRCUMFERENCE,
  type AirDropFile,
  type AirDropPhase,
  type DemoStage,
} from "./data"

export type AirDropChangeReason =
  | "imperative"
  | "card-drop"
  | "card-press"
  | "incoming-trigger"
  | "accept-press"
  | "decline-press"
  | "demo-step"
  | "demo-stop"
  | "transfer-complete"
  | "escape-key"
  | "collapse-press"

export type AirDropIslandController = {
  sendFile: (
    fileRef?: string,
    options?: { event?: Event; reason?: AirDropChangeReason }
  ) => boolean
  receiveIncoming: (
    senderOverride?: string,
    options?: { event?: Event; reason?: AirDropChangeReason; keepDemo?: boolean }
  ) => boolean
  acceptTransfer: (options?: {
    event?: Event
    reason?: AirDropChangeReason
    keepDemo?: boolean
    onVerified?: () => void
  }) => boolean
  declineTransfer: (options?: {
    event?: Event
    reason?: AirDropChangeReason
  }) => boolean
  playDemo: (options?: {
    event?: Event
    reason?: AirDropChangeReason
  }) => boolean
  stopDemo: (options?: {
    event?: Event
    reason?: AirDropChangeReason
  }) => boolean
  collapse: (options?: {
    event?: Event
    reason?: AirDropChangeReason
  }) => boolean
}

export function createAirDropIslandController() {
  return createController<AirDropIslandController>()
}

export type AirDropIslandOptions = {
  phase?: AirDropPhase
  defaultPhase?: AirDropPhase
  onPhaseChange?: (
    phase: AirDropPhase,
    details: ChangeDetails<AirDropChangeReason>
  ) => void
  files?: readonly AirDropFile[]
  transferDurationMs?: number
  disabled?: boolean
  controller?: ReturnType<typeof createAirDropIslandController>
}

export type AirDropIslandState = {
  phase: AirDropPhase
  progress: number
  activeFileId: string | null
  activeFileName: string | null
  activeFileSize: string | null
  activeFileExt: string | null
  activeFileChecksum: string | null
  senderName: string | null
  senderDevice: string | null
  direction: "outbound" | "inbound" | null
  draggingFileId: string | null
  dropHot: boolean
  demoRunning: boolean
  demoStage: DemoStage
  focusedCard: string | null
  completedIds: readonly string[]
  transferCount: number
  lastReceipt: string | null
  files: readonly AirDropFile[]
  disabled: boolean
}

type CardSlotProps = {
  value: string
}

const DRAG_THRESHOLD_PX = 4
const FALLBACK_STAGE_WIDTH = 960
const FALLBACK_STAGE_HEIGHT = 640
const DEFAULT_TRANSFER_MS = 1040
const PROGRESS_TICK_MS = 40
const DEMO_PING_MS = 850
const DEMO_INCOMING_MS = 1150
const DEMO_VERIFIED_MS = 1250
const DEMO_SETTLE_MS = 280
const MANUAL_VERIFIED_HOLD_MS = 3800
const DECLINED_HOLD_MS = 1150

function easeProgress(t: number): number {
  const clamped = Math.max(0, Math.min(1, t))
  return 1 - Math.pow(1 - clamped, 2.2)
}

export const airdropIsland = definePrimitive({
  name: "airdrop-island",
  options: {
    phase: "string",
    defaultPhase: "string",
    onPhaseChange: "callback",
    files: "list",
    transferDurationMs: "number",
    disabled: "boolean",
    controller: "value",
  },
  controlled: ["phase"],
  state: (options: AirDropIslandOptions): AirDropIslandState => ({
    phase: options.phase ?? options.defaultPhase ?? "idle",
    progress: 0,
    activeFileId: null,
    activeFileName: null,
    activeFileSize: null,
    activeFileExt: null,
    activeFileChecksum: null,
    senderName: null,
    senderDevice: null,
    direction: null,
    draggingFileId: null,
    dropHot: false,
    demoRunning: false,
    demoStage: null,
    focusedCard: null,
    completedIds: [],
    transferCount: 0,
    lastReceipt: null,
    files: options.files ?? AIRDROP_FILES,
    disabled: options.disabled ?? false,
  }),
  sync: (options) => ({
    ...(options.phase !== undefined ? { phase: options.phase } : {}),
    ...(options.files !== undefined ? { files: options.files } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const store = context.store
    const timers = new Set<ReturnType<typeof setTimeout>>()
    let progressTimer: ReturnType<typeof setInterval> | null = null

    const clearProgressTimer = () => {
      if (progressTimer !== null) {
        clearInterval(progressTimer)
        progressTimer = null
      }
    }

    const clearAllTimers = () => {
      clearProgressTimer()
      for (const timer of timers) {
        clearTimeout(timer)
      }
      timers.clear()
    }

    const schedule = (fn: () => void, ms: number) => {
      const id = setTimeout(() => {
        timers.delete(id)
        fn()
      }, ms)
      timers.add(id)
      return id
    }

    context.onDestroy(clearAllTimers)

    const roving = createRovingFocus<AirDropIslandState, CardSlotProps>(
      context,
      {
        slot: "card",
        key: "focusedCard",
        orientation: () => "horizontal",
        loop: () => true,
        disabled: () => store.get().disabled,
        preferred: (item) => item.key === store.get().files[0]?.id,
      }
    )

    const fileItems = (): { value: string; label: string }[] =>
      store.get().files.map((file) => ({
        value: file.id,
        label: `${file.name} (${file.size})`,
      }))

    const setPhase = (
      next: AirDropPhase,
      options?: { event?: Event; reason?: AirDropChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.phase === next) return true
      return change("phase", next, {
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const runBeamTransfer = (params: {
      file: AirDropFile
      direction: "outbound" | "inbound"
      senderName: string
      senderDevice: string
      reason: AirDropChangeReason
      event?: Event
      keepDemo?: boolean
      onVerified?: () => void
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false

      if (!params.keepDemo) {
        clearAllTimers()
      } else {
        clearProgressTimer()
      }

      const nextPhase: AirDropPhase =
        params.direction === "outbound" ? "sending" : "receiving"

      store.set({
        progress: 0,
        activeFileId: params.file.id,
        activeFileName: params.file.name,
        activeFileSize: params.file.size,
        activeFileExt: params.file.ext,
        activeFileChecksum: params.file.checksum,
        senderName: params.senderName,
        senderDevice: params.senderDevice,
        direction: params.direction,
        draggingFileId: null,
        dropHot: false,
        ...(params.keepDemo ? {} : { demoRunning: false, demoStage: null }),
      })

      const accepted = setPhase(nextPhase, {
        reason: params.reason,
        event: params.event,
      })
      if (!accepted) return false

      announce(
        params.direction === "outbound"
          ? `Beaming ${params.file.name} to ${params.senderName}`
          : `Receiving ${params.file.name} from ${params.senderName}`
      )

      const duration = Math.max(
        160,
        context.options().transferDurationMs ?? DEFAULT_TRANSFER_MS
      )
      const totalSteps = Math.max(4, Math.round(duration / PROGRESS_TICK_MS))
      let step = 0

      progressTimer = setInterval(() => {
        step += 1
        const pct = Math.min(100, Math.round(easeProgress(step / totalSteps) * 100))
        store.set({ progress: pct })

        if (step >= totalSteps || pct >= 100) {
          clearProgressTimer()
          const current = store.get()
          const alreadyCompleted = current.completedIds.includes(params.file.id)
          store.set({
            progress: 100,
            completedIds: alreadyCompleted
              ? current.completedIds
              : [...current.completedIds, params.file.id],
            transferCount: current.transferCount + 1,
            lastReceipt: `${params.file.name} · ${params.file.size}`,
            ...(params.keepDemo ? { demoStage: "verified" } : {}),
          })
          setPhase("verified", { reason: "transfer-complete" })
          announce(`Transfer verified: ${params.file.name} received`)

          if (params.onVerified) {
            params.onVerified()
          } else {
            schedule(() => {
              if (store.get().phase === "verified" && !store.get().demoRunning) {
                setPhase("idle", { reason: "collapse-press" })
              }
            }, MANUAL_VERIFIED_HOLD_MS)
          }
        }
      }, PROGRESS_TICK_MS)

      return true
    }

    const sendFile = (
      fileRef?: string,
      options?: { event?: Event; reason?: AirDropChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const resolved = findAirDropFile(fileRef, state.files)
      if (!resolved) {
        const names = state.files.map((f) => f.name).join(", ")
        throw new Error(`Unknown file "${fileRef}". Available files: ${names}.`)
      }
      return runBeamTransfer({
        file: resolved,
        direction: "outbound",
        senderName: INCOMING_PEER.name,
        senderDevice: `${INCOMING_PEER.distance} · ${INCOMING_PEER.radio}`,
        reason: options?.reason ?? "imperative",
        event: options?.event,
      })
    }

    const receiveIncoming = (
      senderOverride?: string,
      options?: { event?: Event; reason?: AirDropChangeReason; keepDemo?: boolean }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      if (!options?.keepDemo) {
        clearAllTimers()
      }
      const sender =
        typeof senderOverride === "string" && senderOverride.trim()
          ? senderOverride.trim()
          : INCOMING_PEER.name

      store.set({
        progress: 0,
        activeFileId: INCOMING_FILE.id,
        activeFileName: INCOMING_FILE.name,
        activeFileSize: INCOMING_FILE.size,
        activeFileExt: INCOMING_FILE.ext,
        activeFileChecksum: INCOMING_FILE.checksum,
        senderName: sender,
        senderDevice: `${INCOMING_PEER.distance} · ${INCOMING_PEER.radio}`,
        direction: "inbound",
        draggingFileId: null,
        dropHot: false,
        ...(options?.keepDemo
          ? { demoStage: "incoming-request" }
          : { demoRunning: false, demoStage: null }),
      })

      const accepted = setPhase("incoming", {
        reason: options?.reason ?? "incoming-trigger",
        event: options?.event,
      })
      if (accepted) {
        announce(`Incoming AirDrop from ${sender}: ${INCOMING_FILE.name}`)
      }
      return accepted
    }

    const acceptTransfer = (options?: {
      event?: Event
      reason?: AirDropChangeReason
      keepDemo?: boolean
      onVerified?: () => void
    }): boolean => {
      const state = store.get()
      if (state.disabled || state.phase !== "incoming") return false
      const file: AirDropFile = {
        id: state.activeFileId ?? INCOMING_FILE.id,
        name: state.activeFileName ?? INCOMING_FILE.name,
        size: state.activeFileSize ?? INCOMING_FILE.size,
        ext: state.activeFileExt ?? INCOMING_FILE.ext,
        kind: INCOMING_FILE.kind,
        detail: INCOMING_FILE.detail,
        checksum: state.activeFileChecksum ?? INCOMING_FILE.checksum,
      }
      return runBeamTransfer({
        file,
        direction: "inbound",
        senderName: state.senderName ?? INCOMING_PEER.name,
        senderDevice:
          state.senderDevice ?? `${INCOMING_PEER.distance} · ${INCOMING_PEER.radio}`,
        reason: options?.reason ?? "accept-press",
        event: options?.event,
        keepDemo: options?.keepDemo,
        onVerified: options?.onVerified,
      })
    }

    const declineTransfer = (options?: {
      event?: Event
      reason?: AirDropChangeReason
    }): boolean => {
      const state = store.get()
      if (state.disabled || state.phase !== "incoming") return false
      clearAllTimers()
      store.set({
        progress: 0,
        demoRunning: false,
        demoStage: null,
      })
      const accepted = setPhase("declined", {
        reason: options?.reason ?? "decline-press",
        event: options?.event,
      })
      if (accepted) {
        announce("Incoming AirDrop declined")
        schedule(() => {
          if (store.get().phase === "declined") {
            setPhase("idle", { reason: "collapse-press" })
          }
        }, DECLINED_HOLD_MS)
      }
      return accepted
    }

    const stopDemo = (options?: {
      event?: Event
      reason?: AirDropChangeReason
    }): boolean => {
      clearAllTimers()
      store.set({
        progress: 0,
        demoRunning: false,
        demoStage: null,
        draggingFileId: null,
        dropHot: false,
      })
      const accepted = setPhase("idle", {
        reason: options?.reason ?? "demo-stop",
        event: options?.event,
      })
      announce("AirDrop demo stopped")
      return accepted
    }

    const playDemo = (options?: {
      event?: Event
      reason?: AirDropChangeReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      clearAllTimers()

      store.set({
        progress: 0,
        activeFileId: null,
        activeFileName: null,
        activeFileSize: null,
        activeFileExt: null,
        activeFileChecksum: null,
        senderName: INCOMING_PEER.name,
        senderDevice: `${INCOMING_PEER.distance} · ${INCOMING_PEER.radio}`,
        direction: null,
        draggingFileId: null,
        dropHot: false,
        demoRunning: true,
        demoStage: "radar-ping",
      })

      const accepted = setPhase("pinging", {
        reason: options?.reason ?? "demo-step",
        event: options?.event,
      })
      if (!accepted) {
        store.set({ demoRunning: false, demoStage: null })
        return false
      }

      announce("AirDrop demo: Radar Ping")

      schedule(() => {
        if (!store.get().demoRunning) return
        receiveIncoming(INCOMING_PEER.name, {
          reason: "demo-step",
          keepDemo: true,
        })

        schedule(() => {
          if (!store.get().demoRunning || store.get().phase !== "incoming") return
          store.set({ demoStage: "beaming" })
          acceptTransfer({
            reason: "demo-step",
            keepDemo: true,
            onVerified: () => {
              schedule(() => {
                if (!store.get().demoRunning) return
                store.set({ demoStage: "collapse" })
                setPhase("idle", { reason: "demo-step" })
                schedule(() => {
                  if (store.get().demoStage === "collapse") {
                    store.set({ demoRunning: false, demoStage: null })
                    announce("AirDrop demo complete")
                  }
                }, DEMO_SETTLE_MS)
              }, DEMO_VERIFIED_MS)
            },
          })
        }, DEMO_INCOMING_MS)
      }, DEMO_PING_MS)

      return true
    }

    const collapse = (options?: {
      event?: Event
      reason?: AirDropChangeReason
    }): boolean => {
      const state = store.get()
      if (state.demoRunning) {
        return stopDemo(options)
      }
      clearAllTimers()
      store.set({
        progress: 0,
        draggingFileId: null,
        dropHot: false,
      })
      return setPhase("idle", {
        reason: options?.reason ?? "collapse-press",
        event: options?.event,
      })
    }

    const startCardDrag = (fileId: string, dropHot: boolean) => {
      const state = store.get()
      if (state.disabled) return
      if (state.demoRunning) {
        clearAllTimers()
      }
      store.set({
        draggingFileId: fileId,
        dropHot,
        demoRunning: false,
        demoStage: null,
      })
    }

    const updateCardDrag = (dropHot: boolean) => {
      if (store.get().dropHot !== dropHot) {
        store.set({ dropHot })
      }
    }

    const commitCardDrag = (fileId: string, event?: Event): boolean => {
      store.set({ draggingFileId: null, dropHot: false })
      return sendFile(fileId, { event, reason: "card-drop" })
    }

    const cancelCardDrag = () => {
      if (store.get().draggingFileId !== null || store.get().dropHot) {
        store.set({ draggingFileId: null, dropHot: false })
      }
    }

    const keydownCard = (
      event: KeyboardEvent,
      el: HTMLElement,
      fileId: string
    ) => {
      if (roving.keydown(event, el)) return
      if (event.key === "ArrowUp") {
        event.preventDefault()
        sendFile(fileId, { event, reason: "card-press" })
      }
    }

    const keydownRoot = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      const state = store.get()
      if (state.draggingFileId !== null) {
        event.preventDefault()
        cancelCardDrag()
        return
      }
      if (state.demoRunning) {
        event.preventDefault()
        stopDemo({ event, reason: "escape-key" })
        return
      }
      if (state.phase === "incoming") {
        event.preventDefault()
        declineTransfer({ event, reason: "escape-key" })
        return
      }
      if (state.phase !== "idle") {
        event.preventDefault()
        collapse({ event, reason: "escape-key" })
      }
    }

    return {
      sendFile,
      receiveIncoming,
      acceptTransfer,
      declineTransfer,
      playDemo,
      stopDemo,
      collapse,
      startCardDrag,
      updateCardDrag,
      commitCardDrag,
      cancelCardDrag,
      keydownCard,
      keydownRoot,
      roving,
      fileItems,
    }
  },
  slots: (slot) => ({
    root: slot<
      {},
      {
        phase: AirDropPhase
        demoRunning: boolean
        demoStage: DemoStage
        transferCount: number
        lastReceipt: string | null
        draggingFileId: string | null
        dropHot: boolean
      }
    >({
      role: "region",
      state: (state) => ({
        phase: state.phase,
        demoRunning: state.demoRunning,
        demoStage: state.demoStage,
        transferCount: state.transferCount,
        lastReceipt: state.lastReceipt,
        draggingFileId: state.draggingFileId,
        dropHot: state.dropHot,
      }),
      attrs: (state) => ({
        "data-phase": state.phase,
        "data-demo-running": state.demoRunning ? "" : undefined,
        "data-demo-stage": state.demoStage ?? undefined,
        "data-dragging": state.draggingFileId ? "" : undefined,
        "data-drop-hot": state.dropHot ? "" : undefined,
        "data-direction": state.direction ?? undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { api }) => {
          api.keydownRoot(event)
        },
      },
    }),
    stage: slot({
      attrs: (state) => ({
        "data-phase": state.phase,
        "data-dragging": state.draggingFileId ? "" : undefined,
        "data-drop-hot": state.dropHot ? "" : undefined,
        "data-demo-running": state.demoRunning ? "" : undefined,
      }),
    }),
    dropzone: slot({
      attrs: (state) => ({
        "data-phase": state.phase,
        "data-dragging": state.draggingFileId ? "" : undefined,
        "data-drop-hot": state.dropHot ? "" : undefined,
        "data-radar-active":
          state.phase !== "idle" || state.draggingFileId !== null
            ? ""
            : undefined,
      }),
    }),
    island: slot<
      {},
      {
        phase: AirDropPhase
        progress: number
        activeFileId: string | null
        activeFileName: string | null
        activeFileSize: string | null
        activeFileExt: string | null
        activeFileChecksum: string | null
        senderName: string | null
        senderDevice: string | null
        direction: "outbound" | "inbound" | null
        draggingFileId: string | null
        dropHot: boolean
        demoRunning: boolean
        demoStage: DemoStage
      }
    >({
      state: (state) => ({
        phase: state.phase,
        progress: state.progress,
        activeFileId: state.activeFileId,
        activeFileName: state.activeFileName,
        activeFileSize: state.activeFileSize,
        activeFileExt: state.activeFileExt,
        activeFileChecksum: state.activeFileChecksum,
        senderName: state.senderName,
        senderDevice: state.senderDevice,
        direction: state.direction,
        draggingFileId: state.draggingFileId,
        dropHot: state.dropHot,
        demoRunning: state.demoRunning,
        demoStage: state.demoStage,
      }),
      attrs: (state) => ({
        "data-phase": state.phase,
        "data-expanded":
          state.phase !== "idle" || state.dropHot ? "" : undefined,
        "data-dragging": state.draggingFileId ? "" : undefined,
        "data-drop-hot": state.dropHot ? "" : undefined,
        "data-direction": state.direction ?? undefined,
        "data-demo-running": state.demoRunning ? "" : undefined,
      }),
      bind: (el, part) => {
        const writeRingVars = () => {
          const pct = Math.max(0, Math.min(100, part.store.get().progress))
          const offset = RING_CIRCUMFERENCE * (1 - pct / 100)
          el.style.setProperty("--beam-progress", String(pct))
          el.style.setProperty("--ring-offset", offset.toFixed(2))
        }
        writeRingVars()
        const unsubscribe = part.store.subscribe(writeRingVars)
        return () => {
          unsubscribe()
          el.style.removeProperty("--beam-progress")
          el.style.removeProperty("--ring-offset")
        }
      },
    }),
    ghost: slot<
      {},
      {
        draggingFile: AirDropFile | null
        dropHot: boolean
      }
    >({
      state: (state) => ({
        draggingFile: state.draggingFileId
          ? (state.files.find((f) => f.id === state.draggingFileId) ?? null)
          : null,
        dropHot: state.dropHot,
      }),
      attrs: (state) => ({
        "aria-hidden": "true",
        "data-active": state.draggingFileId ? "" : undefined,
        "data-drop-hot": state.dropHot ? "" : undefined,
      }),
    }),
    tray: slot({
      role: "toolbar",
      keys: {
        none: "File cards handle horizontal roving focus with arrows, Home, and End.",
      },
      attrs: (state) => ({
        "aria-orientation": "horizontal",
        "data-dragging": state.draggingFileId ? "" : undefined,
      }),
    }),
    card: slot<
      CardSlotProps,
      {
        dragging: boolean
        sent: boolean
        active: boolean
        disabled: boolean
      }
    >({
      role: "button",
      focus: "roving",
      props: {
        value: "string",
      },
      selects: selects({
        draggingFileId: ({ key }) => [key],
        focusedCard: ({ key }) => [key, null],
        completedIds: ({ key }) => [key],
        activeFileId: ({ key }) => [key],
        progress: [],
        dropHot: [],
        demoRunning: [],
        demoStage: [],
        transferCount: [],
        lastReceipt: [],
      }),
      state: (state, part) => ({
        dragging: state.draggingFileId === part.key,
        sent: state.completedIds.includes(part.key),
        active:
          state.activeFileId === part.key &&
          (state.phase === "sending" || state.phase === "verified"),
        disabled: state.disabled,
      }),
      attrs: (state, part) => ({
        type: "button",
        tabindex: part.api.roving.tabIndex(state, part),
        "aria-disabled": state.disabled ? "true" : undefined,
        "data-file-id": part.key,
        "data-dragging": state.draggingFileId === part.key ? "" : undefined,
        "data-sent": state.completedIds.includes(part.key) ? "" : undefined,
        "data-active":
          state.activeFileId === part.key &&
          (state.phase === "sending" || state.phase === "verified")
            ? ""
            : undefined,
      }),
      press: ({ key, el, api }, event) => {
        if (el?.dataset.suppressClick === "1") {
          delete el.dataset.suppressClick
          return
        }
        api.roving.focus(key)
        api.sendFile(key, { event, reason: "card-press" })
      },
      on: {
        keydown: (event, { el, key, api }) => {
          if (el) api.keydownCard(event, el, key)
        },
      },
      bind: (el, part) => {
        const stopRoving = part.api.roving.bind(el, part)
        const doc = el.ownerDocument
        let activePointerId: number | null = null
        let startX = 0
        let startY = 0
        let dragStarted = false
        let clearSuppressTimer: ReturnType<typeof setTimeout> | null = null

        const findStageEl = () =>
          el.closest<HTMLElement>('[data-slot="airdrop-island-stage"]')

        const findGhostEl = () =>
          findStageEl()?.querySelector<HTMLElement>(
            '[data-slot="airdrop-island-ghost"]'
          ) ?? null

        const findDropTargetEl = () => {
          const stage = findStageEl()
          return (
            stage?.querySelector<HTMLElement>(
              '[data-slot="airdrop-island-dropzone"]'
            ) ??
            stage?.querySelector<HTMLElement>(
              '[data-slot="airdrop-island-island"]'
            ) ??
            null
          )
        }

        const writeGhostPos = (clientX: number, clientY: number) => {
          const ghostEl = findGhostEl()
          if (!ghostEl) return
          const stageEl = findStageEl()
          const rect = stageEl?.getBoundingClientRect()
          if (rect && rect.width > 0 && rect.height > 0) {
            const relX = Math.max(24, Math.min(rect.width - 24, clientX - rect.left))
            const relY = Math.max(24, Math.min(rect.height - 24, clientY - rect.top))
            ghostEl.style.setProperty("--ghost-x", `${relX.toFixed(1)}px`)
            ghostEl.style.setProperty("--ghost-y", `${relY.toFixed(1)}px`)
            return
          }
          const relX = Math.max(24, Math.min(FALLBACK_STAGE_WIDTH - 24, clientX))
          const relY = Math.max(24, Math.min(FALLBACK_STAGE_HEIGHT - 24, clientY))
          ghostEl.style.setProperty("--ghost-x", `${relX.toFixed(1)}px`)
          ghostEl.style.setProperty("--ghost-y", `${relY.toFixed(1)}px`)
        }

        const clearGhostPos = () => {
          const ghostEl = findGhostEl()
          if (!ghostEl) return
          ghostEl.style.removeProperty("--ghost-x")
          ghostEl.style.removeProperty("--ghost-y")
        }

        const isPointInDropHalo = (clientX: number, clientY: number): boolean => {
          const targetEl = findDropTargetEl()
          const rect = targetEl?.getBoundingClientRect()
          if (rect && rect.width > 0 && rect.height > 0) {
            const padX = 28
            const padY = 24
            return (
              clientX >= rect.left - padX &&
              clientX <= rect.right + padX &&
              clientY >= rect.top - padY &&
              clientY <= rect.bottom + padY
            )
          }
          return startY - clientY >= 96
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
            // Pointer capture can throw if already released or unsupported in jsdom.
          }
        }

        const detachListeners = () => {
          doc.removeEventListener("pointermove", onPointerMove, true)
          doc.removeEventListener("pointerup", onPointerUp, true)
          doc.removeEventListener("pointercancel", onPointerCancel, true)
          doc.removeEventListener("keydown", onEscapeKey, true)
          el.removeEventListener("lostpointercapture", onLostCapture)
        }

        const suppressNextClick = () => {
          el.dataset.suppressClick = "1"
          if (clearSuppressTimer !== null) clearTimeout(clearSuppressTimer)
          clearSuppressTimer = setTimeout(() => {
            delete el.dataset.suppressClick
            clearSuppressTimer = null
          }, 0)
        }

        const resetSession = (pointerId: number | null) => {
          detachListeners()
          if (pointerId !== null) releaseCapture(pointerId)
          activePointerId = null
          dragStarted = false
          clearGhostPos()
        }

        const abortDrag = () => {
          const wasDragging = dragStarted
          const pid = activePointerId
          resetSession(pid)
          if (wasDragging) {
            suppressNextClick()
            part.api.cancelCardDrag()
          }
        }

        const onPointerMove = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const dx = event.clientX - startX
          const dy = event.clientY - startY

          if (!dragStarted) {
            if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
            dragStarted = true
            try {
              el.setPointerCapture(event.pointerId)
            } catch {
              // Capture is best-effort; document listeners track pointer movement.
            }
            writeGhostPos(event.clientX, event.clientY)
            part.api.startCardDrag(
              part.key,
              isPointInDropHalo(event.clientX, event.clientY)
            )
            return
          }

          writeGhostPos(event.clientX, event.clientY)
          part.api.updateCardDrag(
            isPointInDropHalo(event.clientX, event.clientY)
          )
        }

        const onPointerUp = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          const wasDragging = dragStarted
          const droppedHot =
            wasDragging && isPointInDropHalo(event.clientX, event.clientY)
          const pid = activePointerId
          resetSession(pid)
          if (wasDragging) {
            suppressNextClick()
            if (droppedHot) {
              part.api.commitCardDrag(part.key, event)
            } else {
              part.api.cancelCardDrag()
            }
          }
        }

        const onPointerCancel = (event: PointerEvent) => {
          if (activePointerId === null || event.pointerId !== activePointerId) {
            return
          }
          abortDrag()
        }

        const onLostCapture = () => {
          if (activePointerId !== null && dragStarted) {
            abortDrag()
          }
        }

        const onEscapeKey = (event: KeyboardEvent) => {
          if (event.key !== "Escape" || !dragStarted) return
          event.preventDefault()
          event.stopPropagation()
          abortDrag()
          el.focus()
        }

        const onPointerDown = (event: PointerEvent) => {
          if (part.store.get().disabled) return
          if (event.button !== 0) return
          if (activePointerId !== null) abortDrag()
          delete el.dataset.suppressClick
          activePointerId = event.pointerId
          startX = event.clientX
          startY = event.clientY
          dragStarted = false
          doc.addEventListener("pointermove", onPointerMove, true)
          doc.addEventListener("pointerup", onPointerUp, true)
          doc.addEventListener("pointercancel", onPointerCancel, true)
          doc.addEventListener("keydown", onEscapeKey, true)
          el.addEventListener("lostpointercapture", onLostCapture)
        }

        el.addEventListener("pointerdown", onPointerDown)
        return () => {
          stopRoving?.()
          el.removeEventListener("pointerdown", onPointerDown)
          if (clearSuppressTimer !== null) clearTimeout(clearSuppressTimer)
          resetSession(activePointerId)
        }
      },
    }),
  }),
  agent: {
    actions: [
      "sendFile",
      "receiveIncoming",
      "acceptTransfer",
      "declineTransfer",
      "playDemo",
      "stopDemo",
    ],
    items: (api) => api.fileItems(),
  },
})
