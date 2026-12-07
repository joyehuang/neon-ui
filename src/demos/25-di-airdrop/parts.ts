"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { airdropIsland } from "./airdrop-island"

export const {
  Root: AirDropIslandRoot,
  Stage: AirDropIslandStage,
  Dropzone: AirDropIslandDropzone,
  Island: AirDropIslandShell,
  Ghost: AirDropIslandGhost,
  Tray: AirDropIslandTray,
  Card: AirDropIslandCard,
} = createParts(airdropIsland, {
  root: "div",
  stage: "div",
  dropzone: "div",
  island: "div",
  ghost: "div",
  tray: "div",
  card: "button",
})
