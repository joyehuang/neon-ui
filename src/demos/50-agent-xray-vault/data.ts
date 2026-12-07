export type LayerDepth = 1 | 2 | 3 | 4

export type PenetrationTargetId =
  | "quantum-shield"
  | "entropy-bits"
  | "rotate-key"

export type LayerStatusKind =
  | "closed"
  | "scanning"
  | "revealed-agent"
  | "open-manual"

export type DemoBeatId =
  | "idle"
  | "seal-1"
  | "scan-1"
  | "strike-1"
  | "trace-1"
  | "seal-2"
  | "scan-2"
  | "strike-2"
  | "complete"

export type EnclaveKeyProfile = {
  readonly id: string
  readonly fingerprint: string
  readonly cipher: string
  readonly epoch: string
}

export const ENCLAVE_KEYS: readonly EnclaveKeyProfile[] = [
  {
    id: "k1",
    fingerprint: "ENC-9F4A-7C21",
    cipher: "ML-KEM-1024",
    epoch: "EP-041",
  },
  {
    id: "k2",
    fingerprint: "ENC-4B8E-1D90",
    cipher: "ML-KEM-1024",
    epoch: "EP-042",
  },
  {
    id: "k3",
    fingerprint: "ENC-7D2C-9A5E",
    cipher: "ML-KEM-1024",
    epoch: "EP-043",
  },
  {
    id: "k4",
    fingerprint: "ENC-2E6F-8B34",
    cipher: "ML-KEM-1024",
    epoch: "EP-044",
  },
  {
    id: "k5",
    fingerprint: "ENC-C1A9-4E07",
    cipher: "ML-KEM-1024",
    epoch: "EP-045",
  },
] as const

export type VaultLayerDescriptor = {
  readonly depth: LayerDepth
  readonly code: string
  readonly component: string
  readonly targetName: string
  readonly reveals: boolean
  readonly closedDetail: string
}

export const VAULT_LAYERS: readonly VaultLayerDescriptor[] = [
  {
    depth: 1,
    code: "L1",
    component: "Accordion",
    targetName: "Security Core",
    reveals: true,
    closedDetail: "Accordion panel unmounted",
  },
  {
    depth: 2,
    code: "L2",
    component: "Tabs",
    targetName: "Deep Vault",
    reveals: true,
    closedDetail: "Inactive tab (Overview active)",
  },
  {
    depth: 3,
    code: "L3",
    component: "Collapsible",
    targetName: "Hardware Enclave Controls",
    reveals: true,
    closedDetail: "Enclave disclosure sealed",
  },
  {
    depth: 4,
    code: "L4",
    component: "Innermost Target",
    targetName: "Quantum Shield · Entropy · Key",
    reveals: false,
    closedDetail: "3 controls buried off-page",
  },
] as const

export type ActStepPayload = {
  readonly ref: string
  readonly action: string
  readonly args?: readonly unknown[]
}

export const DEMO_BEAT_LABELS: Record<DemoBeatId, string> = {
  idle: "Ready · 0 manual clicks required",
  "seal-1": "01/06 · Collapsing all 4 vault layers…",
  "scan-1": "02/06 · X-Ray scanline sweeping sealed layers…",
  "strike-1": "03/06 · 1-call agent.act() piercing → Quantum Shield",
  "trace-1": "04/06 · 4-depth laser trace verified via reveals: true",
  "seal-2": "05/06 · Re-sealing all 4 layers for entropy strike…",
  "scan-2": "05/06 · X-Ray scanline locking → Entropy Bits",
  "strike-2": "06/06 · 1-call agent.act() piercing → Entropy Bits 256",
  complete: "Choreography complete · 2 deep penetrations verified",
}

export const PERIMETER_AUDIT_ROWS = [
  { label: "Hardware Root", value: "TPM 2.0 · Attested" },
  { label: "Seal Integrity", value: "SHA-384 Verified" },
  { label: "Bridge Discovery", value: "reveals: true (3 Ancestors)" },
] as const

export const OVERVIEW_TELEMETRY = [
  { label: "Enclave Bus", value: "PCIe-TEE · Isolated" },
  { label: "Cipher Policy", value: "ML-KEM-1024 + AES-256" },
  { label: "Hidden Path", value: "Accordion › Tabs › Collapsible" },
] as const

export const ENTROPY_TICKS = [64, 128, 256, 384, 512] as const

export const INNERMOST_TARGET_LABELS = [
  "Quantum Shield",
  "Entropy Bits",
  "Rotate Enclave Key",
] as const

export function buildPenetrationSteps(
  target: PenetrationTargetId,
  nextShieldValue: boolean
): readonly ActStepPayload[] {
  switch (target) {
    case "quantum-shield":
      return [
        {
          ref: "Hardware Enclave Controls",
          action: "setOpen",
          args: [true],
        },
        {
          ref: "Quantum Shield",
          action: "setChecked",
          args: [nextShieldValue],
        },
      ]
    case "entropy-bits":
      return [
        {
          ref: "Security Core",
          action: "open",
        },
        {
          ref: "Entropy Bits",
          action: "setValue",
          args: [256],
        },
      ]
    case "rotate-key":
      return [
        {
          ref: "Hardware Enclave Controls",
          action: "setOpen",
          args: [true],
        },
        {
          ref: "Rotate Enclave Key",
          action: "press",
        },
      ]
  }
}

export function formatActCallSnippet(steps: readonly ActStepPayload[]): string {
  const lines = steps.map((step) => {
    const parts = [
      `ref: ${JSON.stringify(step.ref)}`,
      `action: ${JSON.stringify(step.action)}`,
    ]
    if (step.args) {
      parts.push(`args: ${JSON.stringify(step.args)}`)
    }
    return `    { ${parts.join(", ")} }`
  })
  return `agent.act({\n  steps: [\n${lines.join(",\n")}\n  ]\n})`
}
