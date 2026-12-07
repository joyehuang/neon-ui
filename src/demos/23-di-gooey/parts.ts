"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { gooeyIsland } from "./gooey-island"

export const {
  Root: GooeyRoot,
  Primary: GooeyPrimary,
  Trigger: GooeyTrigger,
  Satellite: GooeySatellite,
  Panel: GooeyPanel,
} = createParts(gooeyIsland, {
  root: "div",
  primary: "div",
  trigger: "button",
  satellite: "button",
  panel: "div",
})
