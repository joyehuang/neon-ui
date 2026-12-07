"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { coverflow } from "./coverflow"

export const {
  Root: CoverflowRoot,
  Stage: CoverflowStage,
  Track: CoverflowTrack,
  Sleeve: CoverflowSleeve,
  Tray: CoverflowTray,
} = createParts(coverflow, {
  root: "div",
  stage: "div",
  track: "div",
  sleeve: "div",
  tray: "section",
})
