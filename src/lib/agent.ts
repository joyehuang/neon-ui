import {
  createAgent,
  registerTools,
  type AgentAction,
  type AgentStep,
} from "@ui-sdk/react/agent"

export type ConfirmHandler = (
  step: AgentAction,
  signal: AbortSignal
) => boolean | Promise<boolean>

export function createDeckAgent(onConfirm?: ConfirmHandler) {
  return createAgent({
    allow: (step, { signal }) => {
      if (!step.confirm) return true
      if (!onConfirm) return false
      return onConfirm(step, signal)
    },
  })
}

export type DeckAgent = ReturnType<typeof createDeckAgent>

export function registerDeckWebMCP(agent: DeckAgent): () => void {
  // Confirmation is already handled by createDeckAgent's allow callback.
  return registerTools(agent, { allow: () => true })
}

export const CYBER_OVERDRIVE_STEPS: AgentStep[] = [
  { ref: "Patch Name", action: "setValue", args: ["HYPERION OVERDRIVE"] },
  { ref: "Synth Voice", action: "setValue", args: ["Acid 303"] },
  { ref: "Visual Mode", action: "setValue", args: ["Cyber Grid"] },
  { ref: "Tempo BPM", action: "setValue", args: [148] },
  { ref: "Filter Cutoff", action: "setValue", args: [86] },
  { ref: "Glow Intensity", action: "setValue", args: [95] },
  { ref: "Neon Aura Color", action: "setValue", args: ["#f43f5e"] },
  { ref: "Overdrive Boost", action: "setChecked", args: [true] },
  { ref: "Patch Vibe Score", action: "setValue", args: [5] },
  {
    ref: "Neon Sequencer Grid",
    action: "setValue",
    args: [["lead:1", "lead:2", "lead:4", "arp:1", "arp:3", "chord:2", "bass:1", "bass:2", "bass:4"]],
  },
]

export const SYNTHWAVE_CHILL_STEPS: AgentStep[] = [
  { ref: "Patch Name", action: "setValue", args: ["MIDNIGHT PALMS"] },
  { ref: "Synth Voice", action: "setValue", args: ["Dream Pad"] },
  { ref: "Visual Mode", action: "setValue", args: ["Orbital"] },
  { ref: "Tempo BPM", action: "setValue", args: [94] },
  { ref: "Filter Cutoff", action: "setValue", args: [42] },
  { ref: "Glow Intensity", action: "setValue", args: [72] },
  { ref: "Neon Aura Color", action: "setValue", args: ["#a855f7"] },
  { ref: "Overdrive Boost", action: "setChecked", args: [false] },
  { ref: "Patch Vibe Score", action: "setValue", args: [4] },
  {
    ref: "Neon Sequencer Grid",
    action: "setValue",
    args: [["lead:2", "arp:1", "arp:3", "chord:1", "chord:3", "bass:1"]],
  },
]

export const SECRET_INJECTION_STEPS: AgentStep[] = [
  { ref: "Vault Access Key", action: "setValue", args: ["sk-neon-ultra-9921"] },
]

export const CONFIRM_GATE_STEPS: AgentStep[] = [
  { ref: "Core Purge", action: "press", args: ["Wipe All Pads"] },
]
