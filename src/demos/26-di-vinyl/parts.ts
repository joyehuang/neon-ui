"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { repeatStepButton, vinylIsland } from "./vinyl-island"

export const {
  Root: VinylIslandRoot,
  Chassis: VinylIslandChassis,
  Idle: VinylIdlePanel,
  Compact: VinylCompactPanel,
  Trigger: VinylPillTrigger,
  Expanded: VinylExpandedPanel,
  Scrubber: VinylScrubber,
} = createParts(vinylIsland, {
  root: "div",
  chassis: "div",
  idle: "div",
  compact: "div",
  trigger: "button",
  expanded: "div",
  scrubber: "div",
})

export const { Root: RepeatStepButton } = createParts(repeatStepButton, {
  root: "button",
})
