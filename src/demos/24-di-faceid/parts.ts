"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { faceidIsland } from "./faceid-island"

export const {
  Root: FaceIdRoot,
  Housing: FaceIdHousing,
  Trigger: FaceIdTrigger,
  Panel: FaceIdPanel,
} = createParts(faceidIsland, {
  root: "div",
  housing: "div",
  trigger: "button",
  panel: "div",
})
