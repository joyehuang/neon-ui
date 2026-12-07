"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { timerIsland } from "./timer-island"

export const {
  Root: TimerIslandRoot,
  Pill: TimerIslandPill,
  Compact: TimerIslandCompact,
  CompactTrigger: TimerIslandCompactTrigger,
  Expanded: TimerIslandExpanded,
  Scrub: TimerIslandScrub,
} = createParts(timerIsland, {
  root: "div",
  pill: "div",
  compact: "div",
  compactTrigger: "button",
  expanded: "div",
  scrub: "div",
})
