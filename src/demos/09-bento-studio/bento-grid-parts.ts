"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { bentoGrid } from "./bento-grid"

const { Root: BentoGridRoot, Tile: BentoGridTile } = createParts(bentoGrid, {
  root: "div",
  tile: "div",
})

export { BentoGridRoot, BentoGridTile }
