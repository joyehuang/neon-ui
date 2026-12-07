"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { gitIsland } from "./git-island"

export const {
  Root: GitIslandRoot,
  Shell: GitIslandShell,
  Pill: GitIslandPill,
  Workbench: GitIslandWorkbench,
  Branch: GitIslandBranch,
  Compressor: GitIslandCompressor,
} = createParts(gitIsland, {
  root: "div",
  shell: "div",
  pill: "button",
  workbench: "div",
  branch: "button",
  compressor: "div",
})
