"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { igniteTrigger } from "./primitives/ignite-trigger"
import { orbitalWheel } from "./primitives/orbital-wheel"
import { plasmaPad } from "./primitives/plasma-pad"

export const OrbitalWheel = createParts(orbitalWheel, {
  root: "div",
  item: "div",
})

export const PlasmaPad = createParts(plasmaPad, {
  root: "div",
  surface: "div",
  thumb: "div",
})

export const IgniteTrigger = createParts(igniteTrigger, {
  root: "button",
  ring: "span",
})
