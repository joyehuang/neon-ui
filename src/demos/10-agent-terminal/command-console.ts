import {
  createChange,
  createInputHistory,
  createStickToBottom,
  definePrimitive,
  isComposing,
  type ChangeDetails,
  type StickToBottomState,
} from "@ui-sdk/core"

export type CommandConsoleChangeReason =
  | "input-change"
  | "history-key"
  | "clear"
  | "imperative"

export type CommandConsoleOptions = {
  value?: string
  defaultValue?: string
  onValueChange?: (
    value: string,
    details: ChangeDetails<CommandConsoleChangeReason>
  ) => void
  history?: readonly string[]
  menuOpen?: boolean
  threshold?: number
  onSubmit?: (value: string) => void
}

type CommandConsoleState = {
  value: string
  history: readonly string[]
  menuOpen: boolean
  following: boolean
  atBottom: boolean
  unseen: boolean
}

function isEditableAtEdge(
  target: EventTarget | null,
  direction: "up" | "down"
): boolean {
  if (!(target instanceof HTMLElement)) return true

  if (target instanceof HTMLInputElement) {
    return true
  }

  if (target instanceof HTMLTextAreaElement) {
    if (target.selectionStart !== target.selectionEnd) return false
    const pos = target.selectionStart ?? 0
    return direction === "up"
      ? !target.value.slice(0, pos).includes("\n")
      : !target.value.slice(pos).includes("\n")
  }

  if (
    target.isContentEditable ||
    target.getAttribute("contenteditable") === "true" ||
    target.getAttribute("role") === "textbox"
  ) {
    const text = target.textContent ?? ""
    if (!text.includes("\n")) return true
    const sel = target.ownerDocument.getSelection()
    if (!sel || !sel.isCollapsed || sel.rangeCount === 0) return false
    const range = sel.getRangeAt(0)
    const before = target.ownerDocument.createRange()
    before.selectNodeContents(target)
    before.setEnd(range.startContainer, range.startOffset)
    const textBefore = before.toString()
    return direction === "up"
      ? !textBefore.includes("\n")
      : !text.slice(textBefore.length).includes("\n")
  }

  return true
}

export const commandConsole = definePrimitive({
  name: "command-console",
  options: {
    value: "string",
    defaultValue: "string",
    onValueChange: "callback",
    history: "list",
    menuOpen: "boolean",
    threshold: "number",
    onSubmit: "callback",
  },
  controlled: ["value"],
  state: (options: CommandConsoleOptions): CommandConsoleState => ({
    value: options.value ?? options.defaultValue ?? "",
    history: options.history ?? [],
    menuOpen: options.menuOpen ?? false,
    following: true,
    atBottom: true,
    unseen: false,
  }),
  sync: (options) => ({
    ...(options.value !== undefined ? { value: options.value } : {}),
    ...(options.history !== undefined ? { history: options.history } : {}),
    ...(options.menuOpen !== undefined ? { menuOpen: options.menuOpen } : {}),
  }),
  api: (context) => {
    const change = createChange(context)
    const { store, options } = context

    const syncStick = (next: StickToBottomState) => {
      const current = store.get()
      if (
        current.following === next.following &&
        current.atBottom === next.atBottom &&
        current.unseen === next.unseen
      ) {
        return
      }
      store.set({
        following: next.following,
        atBottom: next.atBottom,
        unseen: next.unseen,
      })
    }

    const stick = createStickToBottom({
      initial: true,
      threshold: options().threshold ?? 24,
      onChange: syncStick,
    })

    const inputHistory = createInputHistory<string>({
      entries: () => store.get().history,
      read: () => store.get().value,
      write: (nextValue, event) =>
        change("value", nextValue, { reason: "history-key", event }),
      atEdge: (direction, event) => {
        if (store.get().menuOpen) return false
        return isEditableAtEdge(event.target, direction)
      },
    })

    const setValue = (
      nextValue: string,
      opts?: { event?: Event; reason?: CommandConsoleChangeReason }
    ) => {
      if (typeof nextValue !== "string") {
        throw new Error("Command prompt must be text.")
      }
      return change("value", nextValue, {
        reason: opts?.reason ?? "imperative",
        event: opts?.event,
      })
    }

    const clear = (opts?: { event?: Event }) => {
      inputHistory.reset()
      return change("value", "", {
        reason: "clear",
        event: opts?.event,
      })
    }

    const submit = () => {
      const current = store.get().value.trim()
      if (!current) return false
      inputHistory.reset()
      options().onSubmit?.(current)
      return true
    }

    const scrollToBottom = () => {
      stick.scrollToBottom({ behavior: "auto" })
      syncStick(stick.get())
      return true
    }

    const releaseFollow = () => {
      stick.release()
      syncStick(stick.get())
      return true
    }

    return {
      stick,
      inputHistory,
      setValue,
      clear,
      submit,
      scrollToBottom,
      releaseFollow,
      handleComposerKeydown(event: KeyboardEvent) {
        if (store.get().menuOpen || isComposing(event)) return
        if (inputHistory.keydown(event)) return
        if (
          event.key === "Enter" &&
          !event.shiftKey &&
          (event.target instanceof HTMLInputElement ||
            event.target instanceof HTMLTextAreaElement)
        ) {
          event.preventDefault()
          submit()
        }
      },
      handleComposerInput(event: Event) {
        const target = event.target
        if (
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement
        ) {
          change("value", target.value, { reason: "input-change", event })
        }
      },
    }
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: (state) => ({
        "data-following": state.following ? "" : undefined,
        "data-unseen": state.unseen ? "" : undefined,
        "data-menu-open": state.menuOpen ? "" : undefined,
      }),
    }),
    composer: slot({
      role: "group",
      attrs: (state) => ({
        "data-has-value": state.value.trim().length > 0 ? "" : undefined,
        "data-menu-open": state.menuOpen ? "" : undefined,
      }),
      on: {
        keydown: (event, { api }) => {
          api.handleComposerKeydown(event)
        },
        input: (event, { api }) => {
          api.handleComposerInput(event)
        },
      },
    }),
    stream: slot({
      role: "log",
      attrs: (state) => ({
        "aria-live": "polite",
        "aria-relevant": "additions text",
        "data-following": state.following ? "" : undefined,
        "data-at-bottom": state.atBottom ? "" : undefined,
        "data-unseen": state.unseen ? "" : undefined,
      }),
      bind: (el, part) => part.api.stick.connect(el),
    }),
    jump: slot({
      role: "button",
      focus: "native",
      attrs: (state) => ({
        type: "button",
        "data-visible": !state.following || state.unseen ? "" : undefined,
        "data-unseen": state.unseen ? "" : undefined,
        "data-following": state.following ? "" : undefined,
      }),
      press: ({ api }) => {
        api.scrollToBottom()
      },
    }),
  }),
  agent: {
    actions: ["setValue", "submit", "scrollToBottom", "releaseFollow", "clear"],
  },
})
