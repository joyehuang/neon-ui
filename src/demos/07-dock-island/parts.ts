"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { dynamicIsland } from "./dynamic-island"
import { magneticDock } from "./magnetic-dock"

export const {
  Root: MagneticDockRoot,
  Item: MagneticDockItem,
  Indicator: MagneticDockIndicator,
  Separator: MagneticDockSeparator,
} = createParts(magneticDock, {
  root: "div",
  item: "button",
  indicator: "span",
  separator: "div",
})

export const {
  Root: DynamicIslandRoot,
  Tablist: DynamicIslandTablist,
  Mode: DynamicIslandMode,
  Panel: DynamicIslandPanel,
  Step: DynamicIslandStep,
} = createParts(dynamicIsland, {
  root: "div",
  tablist: "div",
  mode: "button",
  panel: "div",
  step: "button",
})
