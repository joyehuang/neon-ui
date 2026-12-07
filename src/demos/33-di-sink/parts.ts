"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { sinkIsland } from "./sink-island"

export const {
  Root: SinkIslandRoot,
  Stage: SinkIslandStage,
  Island: SinkIslandShell,
  Pill: SinkIslandPill,
  Tray: SinkIslandTray,
  Eject: SinkIslandEject,
  Desk: SinkIslandDesk,
  Asset: SinkIslandAsset,
  Ghost: SinkIslandGhost,
} = createParts(sinkIsland, {
  root: "div",
  stage: "div",
  island: "div",
  pill: "button",
  tray: "div",
  eject: "button",
  desk: "div",
  asset: "button",
  ghost: "div",
})
