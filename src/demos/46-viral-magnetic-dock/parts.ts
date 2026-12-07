"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { magneticDock } from "./magnetic-dock"

const {
  Root: MagneticDockRoot,
  Item: MagneticDockItem,
  Tooltip: MagneticDockTooltip,
  Indicator: MagneticDockIndicator,
  Separator: MagneticDockSeparator,
} = createParts(magneticDock, {
  root: "div",
  item: "button",
  tooltip: "span",
  indicator: "span",
  separator: "div",
})

export {
  MagneticDockIndicator,
  MagneticDockItem,
  MagneticDockRoot,
  MagneticDockSeparator,
  MagneticDockTooltip,
}
