"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { holdConfirm, islandLive } from "./island-live"

export const {
  Root: IslandRoot,
  Primary: IslandPrimary,
  Secondary: IslandSecondary,
  Panel: IslandPanel,
} = createParts(islandLive, {
  root: "div",
  primary: "div",
  secondary: "button",
  panel: "div",
})

export const { Root: HoldConfirmButton } = createParts(holdConfirm, {
  root: "button",
})
