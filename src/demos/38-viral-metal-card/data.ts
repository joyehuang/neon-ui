export type CardFace = "front" | "back"

export type DemoPhaseId =
  | "idle"
  | "tilt"
  | "otp"
  | "unlock"
  | "flip-back"
  | "intl"
  | "redaction"
  | "flip-front"

export type ChoreographyStep = {
  readonly id: Exclude<DemoPhaseId, "idle">
  readonly label: string
  readonly caption: string
}

export const CARD_FACES: readonly { readonly value: CardFace; readonly label: string }[] = [
  { value: "front", label: "Front Face" },
  { value: "back", label: "Back Security Controls" },
]

export const CARD_SPEC = {
  issuer: "AETHER",
  tier: "TITANIUM · FOUNDERS",
  holder: "ELENA VANCE",
  expiry: "09/29",
  lastFour: "4829",
  panGroups: [
    { id: "pan-1", masked: "••••", revealed: "4532" },
    { id: "pan-2", masked: "••••", revealed: "8910" },
    { id: "pan-3", masked: "••••", revealed: "7341" },
    { id: "pan-4", masked: "4829", revealed: "4829" },
  ] as readonly {
    readonly id: string
    readonly masked: string
    readonly revealed: string
  }[],
  cvvValue: "742",
  cvvMasked: "•••",
  demoPasskey: "482916",
  freezeConfirm:
    "Freezes Titanium Card •••• 4829 immediately and blocks all pending charges.",
} as const

export const CHOREOGRAPHY_STEPS: readonly ChoreographyStep[] = [
  {
    id: "tilt",
    label: "3D Tilt",
    caption: "Sweeping specular sheen & holographic micro-diffraction foil",
  },
  {
    id: "otp",
    label: "Vault PIN",
    caption: "Entering 6-digit passkey into secret ui-sdk OTPInput",
  },
  {
    id: "unlock",
    label: "Unlock",
    caption: "Emerald vault-open ring illuminates & reveals titanium PAN digits",
  },
  {
    id: "flip-back",
    label: "180° Flip",
    caption: "Rotating 3D titanium chassis to Back Security Controls",
  },
  {
    id: "intl",
    label: "Intl Switch",
    caption: "Enabling International Spend switch & checking virtual CVV",
  },
  {
    id: "redaction",
    label: "Redacted",
    caption: 'Proving agent.snapshot() reads OTP Vault as "[redacted]"',
  },
  {
    id: "flip-front",
    label: "Settle",
    caption: "Flipping smoothly back to Front Face with active badges",
  },
]

export type TiltMetrics = {
  readonly tiltX: number
  readonly tiltY: number
  readonly glareX: number
  readonly glareY: number
  readonly holoAngle: number
  readonly foilShiftX: number
  readonly foilShiftY: number
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function computeTiltMetrics(nx: number, ny: number): TiltMetrics {
  const cx = clamp(nx, -1, 1)
  const cy = clamp(ny, -1, 1)
  return {
    tiltX: Number((-cy * 14).toFixed(2)),
    tiltY: Number((cx * 16).toFixed(2)),
    glareX: Number((50 + cx * 42).toFixed(1)),
    glareY: Number((50 + cy * 42).toFixed(1)),
    holoAngle: Number((118 + cx * 52 - cy * 28).toFixed(1)),
    foilShiftX: Number((cx * 30).toFixed(1)),
    foilShiftY: Number((cy * 24).toFixed(1)),
  }
}

export const REST_TILT_METRICS: TiltMetrics = computeTiltMetrics(0, 0)
