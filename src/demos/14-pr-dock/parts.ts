"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { prDock } from "./pr-dock"

export const { Root: PrDockRoot, Item: PrDockItem } = createParts(prDock, {
  root: "div",
  item: "div",
})
