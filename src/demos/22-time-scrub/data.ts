export type CommitSource = "human" | "agent"

export type FrameKind = "normal" | "regression" | "patch" | "fork"

export type CheckoutCardState = {
  title: string
  planName: string
  priceLabel: string
  billingCycle: string
  density: "comfortable" | "broken-zero"
  themeTone: "paper" | "warm-sand" | "graphite"
  showValidationBadge: boolean
  validationStatus: "verified" | "error"
  validationLabel: string
  showExpressPay: boolean
  expressLabel: string
  showCouponRow: boolean
  couponCode: string
  discountLabel: string
  ctaLabel: string
  ctaAccent: "charcoal" | "orange" | "emerald"
  showSecuritySeal: boolean
  focusRingStyle: "standard" | "precision"
  regressionActive: boolean
}

export type TimelineFrame = {
  readonly id: string
  readonly indexNumber: number
  readonly timecode: string
  readonly source: CommitSource
  readonly author: string
  readonly commitLabel: string
  readonly summary: string
  readonly kind: FrameKind
  readonly patch: Partial<CheckoutCardState>
}

export type DiffLine = {
  readonly id: string
  readonly kind: "context" | "added" | "removed"
  readonly lineNumber: number | null
  readonly text: string
}

export type FrameDiff = {
  readonly lines: readonly DiffLine[]
  readonly addedCount: number
  readonly removedCount: number
}

export const BASE_CHECKOUT_STATE: CheckoutCardState = {
  title: "Checkout",
  planName: "OP-7 Tape License",
  priceLabel: "$149.00",
  billingCycle: "One-time license",
  density: "comfortable",
  themeTone: "paper",
  showValidationBadge: false,
  validationStatus: "verified",
  validationLabel: "Luhn & CVC verified",
  showExpressPay: false,
  expressLabel: "Express Pay · Touch ID",
  showCouponRow: false,
  couponCode: "",
  discountLabel: "",
  ctaLabel: "Pay $149.00",
  ctaAccent: "charcoal",
  showSecuritySeal: false,
  focusRingStyle: "standard",
  regressionActive: false,
}

export const INITIAL_FRAMES: readonly TimelineFrame[] = [
  {
    id: "f-01",
    indexNumber: 1,
    timecode: "00:00:04",
    source: "human",
    author: "Maya · Design",
    commitLabel: "init: base checkout card",
    summary: "Scaffolded archival CheckoutCard shell with default pricing and charcoal CTA.",
    kind: "normal",
    patch: {
      planName: "OP-7 Tape License",
      priceLabel: "$149.00",
      billingCycle: "One-time license",
      density: "comfortable",
      themeTone: "paper",
      ctaLabel: "Pay $149.00",
      ctaAccent: "charcoal",
    },
  },
  {
    id: "f-02",
    indexNumber: 2,
    timecode: "00:00:18",
    source: "human",
    author: "Maya · Design",
    commitLabel: "copy: studio seat tier",
    summary: "Updated tier copy to TP-7 Field Suite with annual 2-seat licensing.",
    kind: "normal",
    patch: {
      planName: "TP-7 Field Suite",
      priceLabel: "$189.00",
      billingCycle: "Annual · 2 seats",
      ctaLabel: "Pay $189.00",
    },
  },
  {
    id: "f-03",
    indexNumber: 3,
    timecode: "00:00:34",
    source: "agent",
    author: "UI-Agent · v2",
    commitLabel: "feat: card validation pill",
    summary: "Added live Luhn checksum and CVC verification indicator above payment inputs.",
    kind: "normal",
    patch: {
      showValidationBadge: true,
      validationStatus: "verified",
      validationLabel: "Luhn & CVC verified",
    },
  },
  {
    id: "f-04",
    indexNumber: 4,
    timecode: "00:00:51",
    source: "human",
    author: "Maya · Design",
    commitLabel: "style: warm archival tone",
    summary: "Tuned card surface to warm-sand stock and promoted CTA to International Orange.",
    kind: "normal",
    patch: {
      themeTone: "warm-sand",
      ctaAccent: "orange",
    },
  },
  {
    id: "f-05",
    indexNumber: 5,
    timecode: "00:01:07",
    source: "agent",
    author: "UI-Agent · v2",
    commitLabel: "feat: express pay rail",
    summary: "Inserted one-tap Express Pay biometric rail above the manual card form.",
    kind: "normal",
    patch: {
      showExpressPay: true,
      expressLabel: "Express Pay · Touch ID",
    },
  },
  {
    id: "f-06",
    indexNumber: 6,
    timecode: "00:01:22",
    source: "agent",
    author: "UI-Agent · v2",
    commitLabel: "feat: promo discount row",
    summary: "Wired FIELD20 promo token (-$37.80) and recalculated checkout total.",
    kind: "normal",
    patch: {
      showCouponRow: true,
      couponCode: "FIELD20",
      discountLabel: "-$37.80",
      ctaLabel: "Pay $151.20",
    },
  },
  {
    id: "f-07",
    indexNumber: 7,
    timecode: "00:01:39",
    source: "human",
    author: "Maya · Design",
    commitLabel: "a11y: tls seal & focus ring",
    summary: "Added PCI-DSS security seal and upgraded keyboard focus outline to precision ring.",
    kind: "normal",
    patch: {
      showSecuritySeal: true,
      focusRingStyle: "precision",
    },
  },
  {
    id: "f-08",
    indexNumber: 8,
    timecode: "00:01:56",
    source: "agent",
    author: "UI-Agent · v2",
    commitLabel: "refactor: flatten layout (regression)",
    summary: "Agent stripped card padding to 0px and broke live card validation guard.",
    kind: "regression",
    patch: {
      density: "broken-zero",
      showValidationBadge: true,
      validationStatus: "error",
      validationLabel: "VALIDATION BROKEN · 0px padding",
      regressionActive: true,
    },
  },
  {
    id: "f-09",
    indexNumber: 9,
    timecode: "00:02:14",
    source: "agent",
    author: "UI-Agent · v2",
    commitLabel: "style: graphite dark preview",
    summary: "Tested inverted graphite surface while padding regression remained unresolved.",
    kind: "normal",
    patch: {
      themeTone: "graphite",
    },
  },
  {
    id: "f-10",
    indexNumber: 10,
    timecode: "00:02:29",
    source: "human",
    author: "Maya · Design",
    commitLabel: "copy: explicit order cta",
    summary: "Clarified submit button label to Complete Order for stronger checkout intent.",
    kind: "normal",
    patch: {
      ctaLabel: "Complete Order · $151.20",
    },
  },
  {
    id: "f-11",
    indexNumber: 11,
    timecode: "00:02:47",
    source: "agent",
    author: "UI-Agent · v2",
    commitLabel: "style: restore paper card",
    summary: "Reverted graphite experiment back to archival paper without fixing Frame 08.",
    kind: "normal",
    patch: {
      themeTone: "paper",
    },
  },
  {
    id: "f-12",
    indexNumber: 12,
    timecode: "00:03:04",
    source: "human",
    author: "Maya · Design",
    commitLabel: "chore: tag team pro rc-1",
    summary: "Stamped billing copy for Team Pro RC-1 release review.",
    kind: "normal",
    patch: {
      billingCycle: "Annual · Team Pro",
    },
  },
]

export const REGRESSION_FRAME_ID = "f-08"

export const PATCH_FRAME: TimelineFrame = {
  id: "f-13",
  indexNumber: 13,
  timecode: "00:03:19",
  source: "agent",
  author: "UI-Agent · Patch",
  commitLabel: "fix: restore validation",
  summary: "Restored 20px comfortable card padding, reinstated Luhn/CVC guard, and verified green state.",
  kind: "patch",
  patch: {
    density: "comfortable",
    themeTone: "paper",
    showValidationBadge: true,
    validationStatus: "verified",
    validationLabel: "Luhn & CVC verified · Patched",
    ctaAccent: "emerald",
    regressionActive: false,
  },
}

export const DEFAULT_FRAME_INDEX = 5

const FORK_TWEAKS: readonly {
  commitLabel: string
  summary: string
  patch: Partial<CheckoutCardState>
}[] = [
  {
    commitLabel: "fork: human polish & safe guard",
    summary: "Forked branch restores comfortable padding, precision focus ring, and crisp studio copy.",
    patch: {
      density: "comfortable",
      themeTone: "warm-sand",
      showValidationBadge: true,
      validationStatus: "verified",
      validationLabel: "Human verified · Safe fork",
      focusRingStyle: "precision",
      showSecuritySeal: true,
      ctaLabel: "Confirm Studio License",
      ctaAccent: "charcoal",
      regressionActive: false,
    },
  },
  {
    commitLabel: "fork: add priority express badge",
    summary: "Added human-curated Express Pay option on the forked branch.",
    patch: {
      showExpressPay: true,
      expressLabel: "Express Pay · Hardware Key",
      ctaAccent: "orange",
    },
  },
  {
    commitLabel: "fork: lock archival paper theme",
    summary: "Locked clean archival paper tone and final studio pricing.",
    patch: {
      themeTone: "paper",
      planName: "TP-7 Archival Edition",
      priceLabel: "$199.00",
    },
  },
]

export function createForkFrame(
  forkCount: number,
  afterIndexNumber: number,
  customLabel?: string
): TimelineFrame {
  const template = FORK_TWEAKS[(forkCount - 1) % FORK_TWEAKS.length]
  const nextNumber = afterIndexNumber + 1
  const seconds = 18 + nextNumber * 15
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return {
    id: `f-fork-${forkCount}`,
    indexNumber: nextNumber,
    timecode: `00:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`,
    source: "human",
    author: "You · Fork",
    commitLabel: customLabel?.trim() || template.commitLabel,
    summary: template.summary,
    kind: "fork",
    patch: { ...template.patch },
  }
}

export function formatFrameNumber(indexNumber: number): string {
  return String(indexNumber).padStart(2, "0")
}

export function computeCheckoutState(
  frames: readonly TimelineFrame[],
  upToIndex: number
): CheckoutCardState {
  if (frames.length === 0 || upToIndex < 0) {
    return { ...BASE_CHECKOUT_STATE }
  }
  const clamped = Math.min(upToIndex, frames.length - 1)
  let state: CheckoutCardState = { ...BASE_CHECKOUT_STATE }
  for (let i = 0; i <= clamped; i += 1) {
    state = { ...state, ...frames[i].patch }
  }
  return state
}

export function renderCheckoutCode(state: CheckoutCardState): string[] {
  const paddingClass =
    state.density === "broken-zero" ? "p-0 gap-0 /* REGRESSION */" : "p-5 gap-3.5"
  const lines: string[] = [
    `<CheckoutCard tone="${state.themeTone}" layout="${paddingClass}">`,
    `  <Header plan="${state.planName}" price="${state.priceLabel}" />`,
    `  <BillingMeta cycle="${state.billingCycle}" />`,
  ]
  if (state.showValidationBadge) {
    lines.push(
      `  <ValidationBadge status="${state.validationStatus}" text="${state.validationLabel}" />`
    )
  }
  if (state.showExpressPay) {
    lines.push(`  <ExpressPayRail label="${state.expressLabel}" />`)
  }
  lines.push(`  <CardFields masked="•••• 4242" focusRing="${state.focusRingStyle}" />`)
  if (state.showCouponRow) {
    lines.push(
      `  <PromoRow code="${state.couponCode}" savings="${state.discountLabel}" />`
    )
  }
  lines.push(
    `  <SubmitButton accent="${state.ctaAccent}">${state.ctaLabel}</SubmitButton>`
  )
  if (state.showSecuritySeal) {
    lines.push(`  <SecuritySeal protocol="256-bit TLS · PCI-DSS L1" />`)
  }
  lines.push(`</CheckoutCard>`)
  return lines
}

export function computeCodeDiff(
  prevLines: readonly string[],
  nextLines: readonly string[]
): FrameDiff {
  const m = prevLines.length
  const n = nextLines.length
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array<number>(n + 1).fill(0)
  )

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (prevLines[i] === nextLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1])
      }
    }
  }

  const lines: DiffLine[] = []
  let i = 0
  let j = 0
  let nextLineNo = 1
  let addedCount = 0
  let removedCount = 0
  let seq = 0

  while (i < m && j < n) {
    if (prevLines[i] === nextLines[j]) {
      lines.push({
        id: `d-${seq++}`,
        kind: "context",
        lineNumber: nextLineNo++,
        text: nextLines[j],
      })
      i += 1
      j += 1
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({
        id: `d-${seq++}`,
        kind: "removed",
        lineNumber: null,
        text: prevLines[i],
      })
      removedCount += 1
      i += 1
    } else {
      lines.push({
        id: `d-${seq++}`,
        kind: "added",
        lineNumber: nextLineNo++,
        text: nextLines[j],
      })
      addedCount += 1
      j += 1
    }
  }

  while (i < m) {
    lines.push({
      id: `d-${seq++}`,
      kind: "removed",
      lineNumber: null,
      text: prevLines[i],
    })
    removedCount += 1
    i += 1
  }

  while (j < n) {
    lines.push({
      id: `d-${seq++}`,
      kind: "added",
      lineNumber: nextLineNo++,
      text: nextLines[j],
    })
    addedCount += 1
    j += 1
  }

  return { lines, addedCount, removedCount }
}

export function computeFrameDiff(
  frames: readonly TimelineFrame[],
  currentIndex: number
): FrameDiff {
  const prevState =
    currentIndex <= 0
      ? null
      : computeCheckoutState(frames, currentIndex - 1)
  const currState = computeCheckoutState(frames, currentIndex)
  const prevLines = prevState ? renderCheckoutCode(prevState) : []
  const nextLines = renderCheckoutCode(currState)
  return computeCodeDiff(prevLines, nextLines)
}
