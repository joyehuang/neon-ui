"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { dialIsland } from "./dial-island"

export const {
  Root: DialIslandRoot,
  Island: DialIslandShell,
  Trigger: DialIslandTrigger,
  Panel: DialIslandPanel,
  Ruler: DialIslandRuler,
} = createParts(dialIsland, {
  root: "div",
  island: "div",
  trigger: "button",
  panel: "div",
  ruler: "div",
})
