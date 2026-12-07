"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { sparkIsland } from "./spark-island"

const {
  Root: SparkIslandRoot,
  Island: SparkIslandShell,
  Pill: SparkIslandPill,
  Oscilloscope: SparkIslandOscilloscope,
} = createParts(sparkIsland, {
  root: "div",
  island: "div",
  pill: "button",
  oscilloscope: "div",
})

export {
  SparkIslandOscilloscope,
  SparkIslandPill,
  SparkIslandRoot,
  SparkIslandShell,
}
