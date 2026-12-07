"use client"

import { shortcuts, useShortcut } from "@ui-sdk/react/shortcuts"
import { useCallback, useEffect, useRef, useState } from "react"
import {
  CHORD_TIMEOUT_MS,
  KEY_PULSE_MS,
  PREFIX_SPECS,
  type ChordHudState,
  type ChordId,
  type ChordPrefix,
  type CommandSource,
  type KeyId,
} from "./data"

export type ChordOutcome = {
  readonly label: string
  readonly detail: string
}

export type ChordEngineOptions = {
  readonly onExecute: (
    chord: ChordId,
    source: CommandSource
  ) => ChordOutcome | null
  readonly onUserInput?: () => void
}

const CHORD_G_SCOPE = "a09-chord-g"
const CHORD_S_SCOPE = "a09-chord-s"
const CHORD_ARMED_SCOPE = "a09-chord-armed"

export function useChordEngine({
  onExecute,
  onUserInput,
}: ChordEngineOptions) {
  const [armedPrefix, setArmedPrefix] = useState<ChordPrefix | null>(null)
  const [hudState, setHudState] = useState<ChordHudState>({
    status: "ready",
    message: "Press G (Go), S (Set), J/K (Nav), or A (Agent)",
  })
  const [pressedKeys, setPressedKeys] = useState<ReadonlySet<KeyId>>(
    () => new Set()
  )
  const [registryCount, setRegistryCount] = useState<number>(0)

  const armedPrefixRef = useRef<ChordPrefix | null>(null)
  const nonceRef = useRef(0)
  const chordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const keyTimersRef = useRef<Map<KeyId, ReturnType<typeof setTimeout>>>(
    new Map()
  )
  const onExecuteRef = useRef(onExecute)
  onExecuteRef.current = onExecute
  const onUserInputRef = useRef(onUserInput)
  onUserInputRef.current = onUserInput

  const syncShortcutScopes = useCallback((next: ChordPrefix | null) => {
    armedPrefixRef.current = next
    setArmedPrefix(next)
    shortcuts.setScope(CHORD_G_SCOPE, next === "g")
    shortcuts.setScope(CHORD_S_SCOPE, next === "s")
    shortcuts.setScope(CHORD_ARMED_SCOPE, next !== null)
    setRegistryCount(shortcuts.list().length)
  }, [])

  const clearChordTimer = useCallback(() => {
    if (chordTimerRef.current !== null) {
      clearTimeout(chordTimerRef.current)
      chordTimerRef.current = null
    }
  }, [])

  const pulseKey = useCallback((key: KeyId, durationMs = KEY_PULSE_MS) => {
    const existing = keyTimersRef.current.get(key)
    if (existing !== undefined) {
      clearTimeout(existing)
    }
    setPressedKeys((prev) => {
      if (prev.has(key)) return prev
      const next = new Set(prev)
      next.add(key)
      return next
    })
    const timer = setTimeout(() => {
      keyTimersRef.current.delete(key)
      setPressedKeys((prev) => {
        if (!prev.has(key)) return prev
        const next = new Set(prev)
        next.delete(key)
        return next
      })
    }, durationMs)
    keyTimersRef.current.set(key, timer)
  }, [])

  const clearAllTimers = useCallback(() => {
    clearChordTimer()
    for (const timer of keyTimersRef.current.values()) {
      clearTimeout(timer)
    }
    keyTimersRef.current.clear()
  }, [clearChordTimer])

  const resetHud = useCallback(() => {
    clearChordTimer()
    syncShortcutScopes(null)
    setHudState({
      status: "ready",
      message: "Press G (Go), S (Set), J/K (Nav), or A (Agent)",
    })
  }, [clearChordTimer, syncShortcutScopes])

  const cancelArmed = useCallback(
    (reason: "escape" | "timeout" | "mismatch", message?: string) => {
      const prefix = armedPrefixRef.current
      clearChordTimer()
      syncShortcutScopes(null)
      if (!prefix) return
      nonceRef.current += 1
      setHudState({
        status: "cancelled",
        prefix,
        reason,
        message:
          message ??
          (reason === "timeout"
            ? `[${prefix.toUpperCase()}] timed out — chord buffer cleared`
            : `[${prefix.toUpperCase()}] cancelled — ready`),
        nonce: nonceRef.current,
      })
    },
    [clearChordTimer, syncShortcutScopes]
  )

  const armPrefix = useCallback(
    (prefix: ChordPrefix, source: CommandSource) => {
      if (source === "keyboard" || source === "keycap") {
        onUserInputRef.current?.()
      }
      pulseKey(prefix)
      clearChordTimer()
      syncShortcutScopes(prefix)
      nonceRef.current += 1
      const spec = PREFIX_SPECS[prefix]
      setHudState({
        status: "armed",
        prefix,
        nonce: nonceRef.current,
        validNext: spec.validNext,
        prompt: spec.prompt,
      })
      chordTimerRef.current = setTimeout(() => {
        chordTimerRef.current = null
        cancelArmed("timeout")
      }, CHORD_TIMEOUT_MS)
    },
    [cancelArmed, clearChordTimer, pulseKey, syncShortcutScopes]
  )

  const completeChord = useCallback(
    (chord: ChordId, keys: readonly KeyId[], source: CommandSource) => {
      if (source === "keyboard" || source === "keycap") {
        onUserInputRef.current?.()
      }
      clearChordTimer()
      syncShortcutScopes(null)
      const lastKey = keys[keys.length - 1]
      if (lastKey) {
        pulseKey(lastKey)
      }
      const outcome = onExecuteRef.current(chord, source)
      if (!outcome) return
      nonceRef.current += 1
      setHudState({
        status: "executed",
        chord,
        keys,
        label: outcome.label,
        detail: outcome.detail,
        source,
        nonce: nonceRef.current,
      })
    },
    [clearChordTimer, pulseKey, syncShortcutScopes]
  )

  const recordExternalExecution = useCallback(
    (
      chord: ChordId,
      keys: readonly KeyId[],
      outcome: ChordOutcome,
      source: CommandSource
    ) => {
      clearChordTimer()
      syncShortcutScopes(null)
      for (const key of keys) {
        pulseKey(key)
      }
      nonceRef.current += 1
      setHudState({
        status: "executed",
        chord,
        keys,
        label: outcome.label,
        detail: outcome.detail,
        source,
        nonce: nonceRef.current,
      })
    },
    [clearChordTimer, pulseKey, syncShortcutScopes]
  )

  const handleKeyToken = useCallback(
    (key: KeyId, source: CommandSource) => {
      const active = armedPrefixRef.current

      if (key === "escape") {
        pulseKey("escape")
        if (active) {
          cancelArmed("escape")
        } else {
          resetHud()
        }
        return
      }

      if (active === "g") {
        if (key === "i") {
          completeChord("g i", ["g", "i"], source)
          return
        }
        if (key === "p") {
          completeChord("g p", ["g", "p"], source)
          return
        }
        if (key === "d") {
          completeChord("g d", ["g", "d"], source)
          return
        }
        if (key === "g" || key === "s") {
          armPrefix(key, source)
          return
        }
        pulseKey(key)
        cancelArmed(
          "mismatch",
          `[G] + [${key.toUpperCase()}] unbound — expected I · P · D`
        )
        return
      }

      if (active === "s") {
        if (key === "p") {
          completeChord("s p", ["s", "p"], source)
          return
        }
        if (key === "d") {
          completeChord("s d", ["s", "d"], source)
          return
        }
        if (key === "g" || key === "s") {
          armPrefix(key, source)
          return
        }
        pulseKey(key)
        cancelArmed(
          "mismatch",
          `[S] + [${key.toUpperCase()}] unbound — expected P · D`
        )
        return
      }

      if (key === "g" || key === "s") {
        armPrefix(key, source)
        return
      }

      if (key === "j" || key === "k" || key === "a") {
        completeChord(key, [key], source)
        return
      }

      // Clicking a 2nd-stroke cap directly while idle runs its primary chord cleanly.
      if (source === "keycap") {
        if (key === "i") {
          pulseKey("g", 130)
          completeChord("g i", ["g", "i"], "keycap")
          return
        }
        if (key === "p") {
          pulseKey("g", 130)
          completeChord("g p", ["g", "p"], "keycap")
          return
        }
        if (key === "d") {
          pulseKey("s", 130)
          completeChord("s d", ["s", "d"], "keycap")
        }
      }
    },
    [armPrefix, cancelArmed, completeChord, pulseKey, resetHud]
  )

  useShortcut("g", () => handleKeyToken("g", "keyboard"), {
    description: "Arm Go chord prefix (g i, g p, g d)",
  })
  useShortcut("s", () => handleKeyToken("s", "keyboard"), {
    description: "Arm Status chord prefix (s p, s d)",
  })
  useShortcut("i", () => handleKeyToken("i", "keyboard"), {
    scope: CHORD_G_SCOPE,
    when: () => armedPrefixRef.current === "g",
    description: "Go to Inbox (g i)",
  })
  useShortcut("p", () => handleKeyToken("p", "keyboard"), {
    scope: CHORD_ARMED_SCOPE,
    when: () =>
      armedPrefixRef.current === "g" || armedPrefixRef.current === "s",
    description: "Go to Priority (g p) or Escalate Urgent (s p)",
  })
  useShortcut("d", () => handleKeyToken("d", "keyboard"), {
    scope: CHORD_ARMED_SCOPE,
    when: () =>
      armedPrefixRef.current === "g" || armedPrefixRef.current === "s",
    description: "Go to Done (g d) or Mark Done (s d)",
  })
  useShortcut("j", () => handleKeyToken("j", "keyboard"), {
    repeat: true,
    when: () => armedPrefixRef.current === null,
    description: "Move issue focus down (j)",
  })
  useShortcut("k", () => handleKeyToken("k", "keyboard"), {
    repeat: true,
    when: () => armedPrefixRef.current === null,
    description: "Move issue focus up (k)",
  })
  useShortcut("a", () => handleKeyToken("a", "keyboard"), {
    when: () => armedPrefixRef.current === null,
    description: "Trigger Agent Auto-Triage (a)",
  })
  useShortcut("escape", () => handleKeyToken("escape", "keyboard"), {
    scope: CHORD_ARMED_SCOPE,
    when: () => armedPrefixRef.current !== null,
    description: "Cancel armed chord",
  })

  useEffect(() => {
    setRegistryCount(shortcuts.list().length)
    return () => {
      clearAllTimers()
      shortcuts.setScope(CHORD_G_SCOPE, false)
      shortcuts.setScope(CHORD_S_SCOPE, false)
      shortcuts.setScope(CHORD_ARMED_SCOPE, false)
    }
  }, [clearAllTimers])

  return {
    armedPrefix,
    hudState,
    pressedKeys,
    registryCount,
    dispatchKey: handleKeyToken,
    recordExternalExecution,
    resetHud,
    clearAllTimers,
  }
}
