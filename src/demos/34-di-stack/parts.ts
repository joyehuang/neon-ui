"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { stackIsland } from "./stack-island"

export const {
  Root: StackIslandRoot,
  Shell: StackIslandShell,
  Trigger: StackIslandTrigger,
  Cascade: StackIslandCascade,
  List: StackIslandList,
  Row: StackIslandRow,
  Dismiss: StackIslandDismiss,
} = createParts(stackIsland, {
  root: "div",
  shell: "div",
  trigger: "button",
  cascade: "div",
  list: "div",
  row: "div",
  dismiss: "button",
})
