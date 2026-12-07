"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { tetherIsland } from "./tether-island"

export const {
  Root: TetherRoot,
  Stage: TetherStage,
  Tether: TetherNeck,
  Guide: TetherGuide,
  Island: TetherIsland,
  Handle: TetherHandle,
  Panel: TetherPanel,
} = createParts(tetherIsland, {
  root: "div",
  stage: "div",
  tether: "div",
  guide: "div",
  island: "div",
  handle: "button",
  panel: "div",
})
