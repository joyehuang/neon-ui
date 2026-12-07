"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { flipIsland } from "./flip-island"

export const {
  Root: FlipIslandRoot,
  Pill: FlipIslandPill,
  Panel: FlipIslandPanel,
  Card: FlipIslandCard,
  Front: FlipIslandFront,
  Back: FlipIslandBack,
} = createParts(flipIsland, {
  root: "div",
  pill: "button",
  panel: "div",
  card: "div",
  front: "div",
  back: "div",
})
