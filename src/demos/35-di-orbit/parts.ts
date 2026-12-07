"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { orbitIsland } from "./orbit-island"

export const {
  Root: OrbitRoot,
  Shell: OrbitShell,
  Pill: OrbitPill,
  Panel: OrbitPanel,
  Nodelist: OrbitNodeList,
  Node: OrbitNode,
} = createParts(orbitIsland, {
  root: "div",
  shell: "div",
  pill: "button",
  panel: "div",
  nodelist: "div",
  node: "button",
})
