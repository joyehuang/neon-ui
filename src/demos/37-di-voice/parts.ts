"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { voiceIsland } from "./voice-island"

export const {
  Root: VoiceIslandRoot,
  Island: VoiceIslandShell,
  Wave: VoiceIslandWave,
  Trigger: VoiceIslandTrigger,
  Presets: VoiceIslandPresets,
  Preset: VoiceIslandPreset,
  Transcript: VoiceIslandTranscript,
  Tokens: VoiceIslandTokens,
  Receipt: VoiceIslandReceipt,
} = createParts(voiceIsland, {
  root: "div",
  island: "div",
  wave: "div",
  trigger: "button",
  presets: "div",
  preset: "button",
  transcript: "div",
  tokens: "div",
  receipt: "div",
})
