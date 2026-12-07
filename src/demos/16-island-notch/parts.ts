"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { edgeIsland } from "./edge-island"

export const {
  Root: EdgeIslandRoot,
  Stage: EdgeIslandStage,
  Zone: EdgeIslandZone,
  Island: EdgeIslandShell,
  Grip: EdgeIslandGrip,
  Panel: EdgeIslandPanel,
  Dockbar: EdgeIslandDockbar,
  Anchor: EdgeIslandAnchor,
} = createParts(edgeIsland, {
  root: "div",
  stage: "div",
  zone: "div",
  island: "div",
  grip: "button",
  panel: "div",
  dockbar: "div",
  anchor: "button",
})
