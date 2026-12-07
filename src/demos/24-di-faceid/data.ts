export type FaceIdState =
  | "idle"
  | "scanning"
  | "verified"
  | "failed"
  | "approved-sheet"

export type DemoStepId =
  | "idle"
  | "scan"
  | "fail"
  | "retry"
  | "verified"
  | "return"

export type FaceIdStateMeta = {
  readonly value: FaceIdState
  readonly label: string
  readonly shortLabel: string
  readonly dimensions: string
  readonly hint: string
}

export type DemoChoreographyStep = {
  readonly id: DemoStepId
  readonly stepNumber: number
  readonly label: string
  readonly shortLabel: string
  readonly state: FaceIdState
  readonly offsetMs: number
}

export type ConsoleKeyAction = "scan" | "fail" | "reset" | "agent-sign"

export type ConsoleKeySpec = {
  readonly code: string
  readonly label: string
  readonly sublabel: string
  readonly action: ConsoleKeyAction
  readonly tone: "neutral" | "crimson" | "orange"
}

export const FACEID_STATES: readonly FaceIdStateMeta[] = [
  {
    value: "idle",
    label: "Idle Pill",
    shortLabel: "IDLE",
    dimensions: "126 × 36",
    hint: "Hardware standby · Tap notch or press 01 to begin FaceID scan",
  },
  {
    value: "scanning",
    label: "FaceID Scan",
    shortLabel: "SCANNING",
    dimensions: "156 × 156",
    hint: "Move pointer across bezel to tilt 3D FaceID vector · Sweeping laser",
  },
  {
    value: "verified",
    label: "Passkey Verified",
    shortLabel: "VERIFIED",
    dimensions: "156 × 156",
    hint: "Biometric identity confirmed · Sign with Passkey or press Esc to reset",
  },
  {
    value: "failed",
    label: "Biometric Mismatch",
    shortLabel: "MISMATCH",
    dimensions: "156 × 156",
    hint: "Head-shake rejection · Press Retry inside squircle or Esc to reset",
  },
  {
    value: "approved-sheet",
    label: "Signed Receipt",
    shortLabel: "SIGNED",
    dimensions: "360 × 132",
    hint: "Hardware passkey signature recorded · Dismiss Receipt or press Esc",
  },
] as const

export const DEMO_CHOREOGRAPHY: readonly DemoChoreographyStep[] = [
  {
    id: "idle",
    stepNumber: 1,
    label: "Idle Pill",
    shortLabel: "Idle",
    state: "idle",
    offsetMs: 0,
  },
  {
    id: "scan",
    stepNumber: 2,
    label: "FaceID Scan",
    shortLabel: "FaceID Scan",
    state: "scanning",
    offsetMs: 650,
  },
  {
    id: "fail",
    stepNumber: 3,
    label: "Simulate Fail (Head Shake!)",
    shortLabel: "Head Shake",
    state: "failed",
    offsetMs: 2000,
  },
  {
    id: "retry",
    stepNumber: 4,
    label: "Retry Scan",
    shortLabel: "Retry Scan",
    state: "scanning",
    offsetMs: 3450,
  },
  {
    id: "verified",
    stepNumber: 5,
    label: "Verified ✓ Morph",
    shortLabel: "Verified ✓",
    state: "verified",
    offsetMs: 4700,
  },
  {
    id: "return",
    stepNumber: 6,
    label: "Return to Pill",
    shortLabel: "Return Pill",
    state: "idle",
    offsetMs: 6250,
  },
] as const

export const DEMO_FINISH_MS = 6950
export const DEFAULT_SCAN_DURATION_MS = 1350

export const PASSKEY_PAYLOAD = {
  id: "tx-8841",
  title: "Treasury Vault #8841",
  amount: "2.40 ETH",
  vault: "vault-prod-eu1",
  keyId: "passkey-se-09a4",
  origin: "vault.acme.security",
  signatureHash: "0x9f4c…e21b",
  enclave: "Secure Enclave · ES256",
  confirmPrompt:
    "Authorize hardware passkey signature for Treasury Vault #8841 (2.40 ETH)?",
} as const

export const CONSOLE_KEYS: readonly ConsoleKeySpec[] = [
  {
    code: "01",
    label: "Authenticate Passkey",
    sublabel: "126×36 → 156×156 Scan",
    action: "scan",
    tone: "neutral",
  },
  {
    code: "02",
    label: "Simulate Mismatch",
    sublabel: "Crimson Shake + Retry",
    action: "fail",
    tone: "crimson",
  },
  {
    code: "03",
    label: "Reset Notch",
    sublabel: "Return to Idle Pill",
    action: "reset",
    tone: "neutral",
  },
  {
    code: "04",
    label: "Agent: Request Protected Sign",
    sublabel: "act() · data-agent-confirm",
    action: "agent-sign",
    tone: "orange",
  },
] as const

export function getFaceIdStateMeta(state: FaceIdState): FaceIdStateMeta {
  return (
    FACEID_STATES.find((item) => item.value === state) ?? FACEID_STATES[0]
  )
}
