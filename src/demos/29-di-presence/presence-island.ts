import {
  announce,
  animateIn,
  createChange,
  createController,
  createRovingFocus,
  definePrimitive,
  dispatch,
  selects,
  sourceOf,
  type ChangeDetails,
} from "@ui-sdk/core"
import {
  ALL_MEMBER_IDS,
  HUDDLE_MEMBERS,
  findMember,
  type HuddlePhase,
  type MemberId,
  type MemberItem,
} from "./data"

export type PresenceChangeReason =
  | "imperative"
  | "trigger-press"
  | "collapse-press"
  | "escape-key"
  | "outside-press"
  | "member-press"
  | "speaker-change"
  | "mute-toggle"
  | "share-toggle"
  | "demo-start"
  | "demo-stop"
  | "demo-step"
  | "leave-huddle"
  | "rejoin-huddle"

export type PresenceIslandController = {
  setExpanded: (
    expanded: boolean,
    options?: { event?: Event; reason?: PresenceChangeReason }
  ) => boolean
  setOpen: (
    open: boolean,
    options?: { event?: Event; reason?: PresenceChangeReason }
  ) => boolean
  setSpeaker: (
    memberId: string | null,
    options?: { event?: Event; reason?: PresenceChangeReason }
  ) => boolean
  followMember: (
    memberId: string | null,
    options?: { event?: Event; reason?: PresenceChangeReason }
  ) => boolean
  toggleFollowMember: (
    memberId: string,
    options?: { event?: Event; reason?: PresenceChangeReason }
  ) => boolean
  toggleMute: (options?: {
    event?: Event
    reason?: PresenceChangeReason
  }) => boolean
  setMuted: (
    muted: boolean,
    options?: { event?: Event; reason?: PresenceChangeReason }
  ) => boolean
  toggleShare: (options?: {
    event?: Event
    reason?: PresenceChangeReason
  }) => boolean
  setSharing: (
    sharing: boolean,
    options?: { event?: Event; reason?: PresenceChangeReason }
  ) => boolean
  playDemo: (options?: {
    event?: Event
    reason?: PresenceChangeReason
  }) => boolean
  stopDemo: (options?: {
    event?: Event
    reason?: PresenceChangeReason
  }) => boolean
  leaveHuddle: (options?: {
    event?: Event
    reason?: PresenceChangeReason
  }) => boolean
  rejoinHuddle: (options?: {
    event?: Event
    reason?: PresenceChangeReason
  }) => boolean
}

export function createPresenceIslandController() {
  return createController<PresenceIslandController>()
}

export type PresenceIslandOptions = {
  expanded?: boolean
  defaultExpanded?: boolean
  onExpandedChange?: (
    expanded: boolean,
    details: ChangeDetails<PresenceChangeReason>
  ) => void
  phase?: HuddlePhase
  defaultPhase?: HuddlePhase
  onPhaseChange?: (
    phase: HuddlePhase,
    details: ChangeDetails<PresenceChangeReason>
  ) => void
  speakerId?: MemberId | null
  defaultSpeakerId?: MemberId | null
  onSpeakerIdChange?: (
    speakerId: MemberId | null,
    details: ChangeDetails<PresenceChangeReason>
  ) => void
  followingId?: MemberId | null
  defaultFollowingId?: MemberId | null
  onFollowingIdChange?: (
    followingId: MemberId | null,
    details: ChangeDetails<PresenceChangeReason>
  ) => void
  muted?: boolean
  defaultMuted?: boolean
  onMutedChange?: (
    muted: boolean,
    details: ChangeDetails<PresenceChangeReason>
  ) => void
  sharing?: boolean
  defaultSharing?: boolean
  onSharingChange?: (
    sharing: boolean,
    details: ChangeDetails<PresenceChangeReason>
  ) => void
  demoPlaying?: boolean
  defaultDemoPlaying?: boolean
  onDemoPlayingChange?: (
    demoPlaying: boolean,
    details: ChangeDetails<PresenceChangeReason>
  ) => void
  demoStep?: number
  joinedIds?: readonly MemberId[]
  members?: readonly MemberItem[]
  disabled?: boolean
  onPlayDemo?: (value: boolean, details: ChangeDetails<PresenceChangeReason>) => void
  onStopDemo?: (value: boolean, details: ChangeDetails<PresenceChangeReason>) => void
  controller?: ReturnType<typeof createPresenceIslandController>
}

type PresenceIslandState = {
  expanded: boolean
  open: boolean
  phase: HuddlePhase
  speakerId: MemberId | null
  followingId: MemberId | null
  muted: boolean
  sharing: boolean
  demoPlaying: boolean
  demoStep: number
  joinedIds: readonly MemberId[]
  focusedMember: string | null
  members: readonly MemberItem[]
  disabled: boolean
}

type MemberSlotProps = {
  value: string
}

export const presenceIsland = definePrimitive({
  name: "presence-island",
  options: {
    expanded: "boolean",
    defaultExpanded: "boolean",
    onExpandedChange: "callback",
    phase: "string",
    defaultPhase: "string",
    onPhaseChange: "callback",
    speakerId: "value",
    defaultSpeakerId: "value",
    onSpeakerIdChange: "callback",
    followingId: "value",
    defaultFollowingId: "value",
    onFollowingIdChange: "callback",
    muted: "boolean",
    defaultMuted: "boolean",
    onMutedChange: "callback",
    sharing: "boolean",
    defaultSharing: "boolean",
    onSharingChange: "callback",
    demoPlaying: "boolean",
    defaultDemoPlaying: "boolean",
    onDemoPlayingChange: "callback",
    demoStep: "number",
    joinedIds: "list",
    members: "list",
    disabled: "boolean",
    onPlayDemo: "callback",
    onStopDemo: "callback",
    controller: "value",
  },
  controlled: [
    "expanded",
    "phase",
    "speakerId",
    "followingId",
    "muted",
    "sharing",
    "demoPlaying",
  ],
  state: (options: PresenceIslandOptions): PresenceIslandState => {
    const initialExpanded = options.expanded ?? options.defaultExpanded ?? false
    const initialPhase = options.phase ?? options.defaultPhase ?? "huddle"
    return {
      expanded: initialExpanded,
      open: initialExpanded,
      phase: initialPhase,
      speakerId:
        options.speakerId !== undefined
          ? options.speakerId
          : options.defaultSpeakerId !== undefined
            ? options.defaultSpeakerId
            : initialPhase === "huddle"
              ? "maya"
              : null,
      followingId:
        options.followingId !== undefined
          ? options.followingId
          : (options.defaultFollowingId ?? null),
      muted: options.muted ?? options.defaultMuted ?? false,
      sharing: options.sharing ?? options.defaultSharing ?? false,
      demoPlaying: options.demoPlaying ?? options.defaultDemoPlaying ?? false,
      demoStep: options.demoStep ?? 0,
      joinedIds:
        options.joinedIds ??
        (initialPhase === "huddle" ? ALL_MEMBER_IDS : []),
      focusedMember: null,
      members: options.members ?? HUDDLE_MEMBERS,
      disabled: options.disabled ?? false,
    }
  },
  sync: (options) => ({
    ...(options.expanded !== undefined
      ? { expanded: options.expanded, open: options.expanded }
      : {}),
    ...(options.phase !== undefined ? { phase: options.phase } : {}),
    ...(options.speakerId !== undefined ? { speakerId: options.speakerId } : {}),
    ...(options.followingId !== undefined
      ? { followingId: options.followingId }
      : {}),
    ...(options.muted !== undefined ? { muted: options.muted } : {}),
    ...(options.sharing !== undefined ? { sharing: options.sharing } : {}),
    ...(options.demoPlaying !== undefined
      ? { demoPlaying: options.demoPlaying }
      : {}),
    ...(options.demoStep !== undefined ? { demoStep: options.demoStep } : {}),
    ...(options.joinedIds !== undefined ? { joinedIds: options.joinedIds } : {}),
    ...(options.members !== undefined ? { members: options.members } : {}),
    ...(options.disabled !== undefined ? { disabled: options.disabled } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const { store } = context

    const roving = createRovingFocus<PresenceIslandState, MemberSlotProps>(
      context,
      {
        slot: "member",
        key: "focusedMember",
        orientation: () => "horizontal",
        loop: () => true,
        preferred: (item) => {
          const state = store.get()
          if (state.followingId) return item.key === state.followingId
          if (state.speakerId) return item.key === state.speakerId
          return false
        },
        claims: (state, item) => {
          if (state.followingId !== null) return item.key === state.followingId
          if (state.speakerId !== null) return item.key === state.speakerId
          return true
        },
      }
    )

    const resolveMemberId = (candidate: string | null): MemberId | null => {
      if (candidate === null || candidate === "" || candidate === "none") {
        return null
      }
      const list = store.get().members
      const match = findMember(candidate, list)
      if (!match) {
        throw new Error(
          `Unknown huddle teammate "${candidate}". Teammates: ${list.map((m) => m.name).join(", ")}.`
        )
      }
      return match.id
    }

    const focusAfterTransition = (
      target: "member" | "trigger",
      reason: PresenceChangeReason
    ) => {
      if (reason === "demo-step" || reason === "outside-press") return
      if ((sourceOf() as string) === "agent") return
      queueMicrotask(() => {
        if (target === "trigger") {
          context.element("trigger")?.focus()
          return
        }
        const state = store.get()
        const preferredId = state.followingId ?? state.speakerId ?? state.joinedIds[0]
        const memberEl = preferredId
          ? context.element("member", preferredId)
          : null
        if (memberEl) {
          roving.focus(preferredId!)
          memberEl.focus()
        } else {
          context.element("collapse")?.focus()
        }
      })
    }

    const setExpanded = (
      expanded: boolean,
      options?: { event?: Event; reason?: PresenceChangeReason }
    ): boolean => {
      if (typeof expanded !== "boolean") {
        throw new Error("expanded must be a boolean.")
      }
      const state = store.get()
      if (state.disabled) return false
      if (state.expanded === expanded) {
        if (state.open !== expanded) store.set({ open: expanded })
        return true
      }

      const reason = options?.reason ?? "imperative"
      const accepted = change("expanded", expanded, {
        reason,
        event: options?.event,
      })

      if (accepted) {
        if (store.get().expanded === expanded) {
          store.set({ open: expanded })
        }
        announce(expanded ? "Live huddle expanded" : "Live huddle collapsed")
        if (
          expanded &&
          (reason === "trigger-press" || reason === "imperative")
        ) {
          focusAfterTransition("member", reason)
        } else if (
          !expanded &&
          (reason === "collapse-press" || reason === "escape-key")
        ) {
          focusAfterTransition("trigger", reason)
        }
      }
      return accepted
    }

    const setOpen = (
      open: boolean,
      options?: { event?: Event; reason?: PresenceChangeReason }
    ): boolean => setExpanded(open, options)

    const setSpeaker = (
      memberId: string | null,
      options?: { event?: Event; reason?: PresenceChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const resolved = resolveMemberId(memberId)
      if (state.speakerId === resolved) return true
      const accepted = change("speakerId", resolved, {
        reason: options?.reason ?? "speaker-change",
        event: options?.event,
      })
      if (accepted) {
        const speaker = resolved ? findMember(resolved, state.members) : null
        announce(
          speaker ? `${speaker.name} is now speaking` : "No active speaker"
        )
      }
      return accepted
    }

    const followMember = (
      memberId: string | null,
      options?: { event?: Event; reason?: PresenceChangeReason }
    ): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const resolved = resolveMemberId(memberId)
      if (state.followingId === resolved) return true
      const accepted = change("followingId", resolved, {
        reason: options?.reason ?? "member-press",
        event: options?.event,
      })
      if (accepted) {
        const member = resolved ? findMember(resolved, state.members) : null
        announce(
          member
            ? `Following ${member.name}'s cursor`
            : "Stopped following cursor"
        )
      }
      return accepted
    }

    const toggleFollowMember = (
      memberId: string,
      options?: { event?: Event; reason?: PresenceChangeReason }
    ): boolean => {
      const resolved = resolveMemberId(memberId)
      if (!resolved) return false
      const current = store.get().followingId
      return followMember(current === resolved ? null : resolved, options)
    }

    const setMuted = (
      muted: boolean,
      options?: { event?: Event; reason?: PresenceChangeReason }
    ): boolean => {
      if (typeof muted !== "boolean") {
        throw new Error("muted must be a boolean.")
      }
      const state = store.get()
      if (state.disabled) return false
      if (state.muted === muted) return true
      const accepted = change("muted", muted, {
        reason: options?.reason ?? "mute-toggle",
        event: options?.event,
      })
      if (accepted) {
        announce(muted ? "Microphone muted" : "Microphone live")
      }
      return accepted
    }

    const toggleMute = (options?: {
      event?: Event
      reason?: PresenceChangeReason
    }): boolean => setMuted(!store.get().muted, options)

    const setSharing = (
      sharing: boolean,
      options?: { event?: Event; reason?: PresenceChangeReason }
    ): boolean => {
      if (typeof sharing !== "boolean") {
        throw new Error("sharing must be a boolean.")
      }
      const state = store.get()
      if (state.disabled) return false
      if (state.sharing === sharing) return true
      const accepted = change("sharing", sharing, {
        reason: options?.reason ?? "share-toggle",
        event: options?.event,
      })
      if (accepted) {
        announce(sharing ? "Screen sharing started" : "Screen sharing stopped")
      }
      return accepted
    }

    const toggleShare = (options?: {
      event?: Event
      reason?: PresenceChangeReason
    }): boolean => setSharing(!store.get().sharing, options)

    const playDemo = (options?: {
      event?: Event
      reason?: PresenceChangeReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "demo-start"
      const accepted =
        state.demoPlaying ||
        change("demoPlaying", true, { reason, event: options?.event })
      if (!accepted) return false
      dispatch(context, "onPlayDemo", true, { reason, event: options?.event })
      announce("Live huddle demo started")
      return true
    }

    const stopDemo = (options?: {
      event?: Event
      reason?: PresenceChangeReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "demo-stop"
      const accepted =
        !state.demoPlaying ||
        change("demoPlaying", false, { reason, event: options?.event })
      if (!accepted) return false
      dispatch(context, "onStopDemo", false, { reason, event: options?.event })
      announce("Live huddle demo stopped")
      return true
    }

    const leaveHuddle = (options?: {
      event?: Event
      reason?: PresenceChangeReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "leave-huddle"
      if (state.sharing) {
        change("sharing", false, { reason, event: options?.event })
      }
      if (state.followingId !== null) {
        change("followingId", null, { reason, event: options?.event })
      }
      if (state.speakerId !== null) {
        change("speakerId", null, { reason, event: options?.event })
      }
      if (state.expanded) {
        setExpanded(false, { reason, event: options?.event })
      }
      const accepted =
        state.phase === "solo" ||
        change("phase", "solo", { reason, event: options?.event })
      if (accepted && context.options().joinedIds === undefined) {
        store.set({ joinedIds: [] })
      }
      if (accepted) announce("Left the live huddle")
      return accepted
    }

    const rejoinHuddle = (options?: {
      event?: Event
      reason?: PresenceChangeReason
    }): boolean => {
      const state = store.get()
      if (state.disabled) return false
      const reason = options?.reason ?? "rejoin-huddle"
      const accepted =
        state.phase === "huddle" ||
        change("phase", "huddle", { reason, event: options?.event })
      if (!accepted) return false
      if (context.options().joinedIds === undefined) {
        store.set({ joinedIds: ALL_MEMBER_IDS })
      }
      if (store.get().speakerId === null) {
        change("speakerId", "maya", { reason, event: options?.event })
      }
      announce("Joined the live huddle with 3 teammates")
      return true
    }

    const handleMemberKeydown = (
      event: KeyboardEvent,
      el: HTMLElement,
      memberId: string
    ) => {
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault()
        roving.focus(memberId)
        toggleFollowMember(memberId, { event, reason: "member-press" })
        return
      }
      roving.keydown(event, el)
    }

    const handleRootKeydown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      if (store.get().expanded) {
        event.preventDefault()
        setExpanded(false, { event, reason: "escape-key" })
      }
    }

    return {
      roving,
      setExpanded,
      setOpen,
      setSpeaker,
      followMember,
      toggleFollowMember,
      toggleMute,
      setMuted,
      toggleShare,
      setSharing,
      playDemo,
      stopDemo,
      leaveHuddle,
      rejoinHuddle,
      handleMemberKeydown,
      handleRootKeydown,
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "data-expanded": state.expanded ? "" : undefined,
        "data-phase": state.phase,
        "data-speaker": state.speakerId ?? undefined,
        "data-following": state.followingId ?? undefined,
        "data-muted": state.muted ? "" : undefined,
        "data-sharing": state.sharing ? "" : undefined,
        "data-demo-playing": state.demoPlaying ? "" : undefined,
        "data-demo-step": state.demoStep > 0 ? String(state.demoStep) : undefined,
        "data-disabled": state.disabled ? "" : undefined,
      }),
      on: {
        keydown: (event, { api }) => {
          api.handleRootKeydown(event)
        },
      },
      bind: (el, { api, store }) => {
        const doc = el.ownerDocument
        const onDocPointerDown = (event: PointerEvent) => {
          const state = store.get()
          if (state.disabled || !state.expanded) return
          const target = event.target as HTMLElement | null
          if (!target) return
          if (el.contains(target)) return
          if (target.closest("[data-island-keep-open]")) return
          api.setExpanded(false, { event, reason: "outside-press" })
        }
        const onDocKeyDown = (event: KeyboardEvent) => {
          if (event.key !== "Escape" || event.defaultPrevented) return
          const state = store.get()
          if (state.disabled || !state.expanded) return
          event.preventDefault()
          api.setExpanded(false, { event, reason: "escape-key" })
        }
        doc.addEventListener("pointerdown", onDocPointerDown)
        doc.addEventListener("keydown", onDocKeyDown)
        return () => {
          doc.removeEventListener("pointerdown", onDocPointerDown)
          doc.removeEventListener("keydown", onDocKeyDown)
        }
      },
    }),

    capsule: slot({
      role: "group",
      attrs: (state) => ({
        "data-expanded": state.expanded ? "" : undefined,
        "data-phase": state.phase,
        "data-speaker": state.speakerId ?? undefined,
        "data-following": state.followingId ?? undefined,
        "data-muted": state.muted ? "" : undefined,
        "data-sharing": state.sharing ? "" : undefined,
      }),
    }),

    trigger: slot<{}, { expanded: boolean; phase: HuddlePhase }>({
      role: "button",
      focus: "native",
      present: (state) => !state.expanded,
      state: (state) => ({
        expanded: state.expanded,
        phase: state.phase,
      }),
      attrs: (state, part) => ({
        type: "button",
        "aria-expanded": String(state.expanded),
        "aria-controls": `${part.id}-panel`,
        "data-phase": state.phase,
        "data-muted": state.muted ? "" : undefined,
        "data-sharing": state.sharing ? "" : undefined,
      }),
      press: ({ api, store }, event) => {
        const state = store.get()
        if (state.phase === "solo") {
          api.rejoinHuddle({ event, reason: "rejoin-huddle" })
        }
        api.setExpanded(true, { event, reason: "trigger-press" })
      },
    }),

    panel: slot<{}, { open: boolean }>({
      role: "group",
      present: (state) => state.expanded,
      state: (state) => ({
        open: state.expanded,
      }),
      attrs: (state, part) => ({
        id: `${part.id}-panel`,
        "data-open": state.expanded ? "" : undefined,
        "data-sharing": state.sharing ? "" : undefined,
        "data-muted": state.muted ? "" : undefined,
      }),
      bind: (el) => animateIn(el),
    }),

    roster: slot({
      role: "group",
      attrs: (state) => ({
        "data-following": state.followingId ?? undefined,
        "data-speaker": state.speakerId ?? undefined,
      }),
    }),

    member: slot<
      MemberSlotProps,
      { speaking: boolean; following: boolean; muted: boolean }
    >({
      role: "button",
      focus: "roving",
      props: {
        value: "string",
      },
      selects: selects({
        speakerId: ({ key }) => [key as MemberId, null],
        followingId: ({ key }) => [key as MemberId, null],
        focusedMember: ({ key }) => [key, null],
        muted: () => [true, false],
      }),
      state: (state, part) => ({
        speaking: state.speakerId === part.key,
        following: state.followingId === part.key,
        muted: state.muted,
      }),
      attrs: (state, part) => {
        const speaking = state.speakerId === part.key
        const following = state.followingId === part.key
        return {
          type: "button",
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-pressed": String(following),
          "data-member": part.key,
          "data-speaking": speaking ? "" : undefined,
          "data-following": following ? "" : undefined,
          "data-muted": state.muted ? "" : undefined,
        }
      },
      press: ({ api, key }, event) => {
        api.roving.focus(key)
        api.toggleFollowMember(key, { event, reason: "member-press" })
      },
      on: {
        keydown: (event, { el, key, api }) => {
          if (el) api.handleMemberKeydown(event, el, key)
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),

    collapse: slot({
      role: "button",
      focus: "native",
      attrs: () => ({
        type: "button",
      }),
      press: ({ api }, event) => {
        api.setExpanded(false, { event, reason: "collapse-press" })
      },
    }),
  }),
  agent: {
    actions: [
      "setExpanded",
      "setOpen",
      "setSpeaker",
      "followMember",
      "toggleMute",
      "toggleShare",
      "playDemo",
      "stopDemo",
    ],
    reveals: true,
  },
})
