"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { pipelineTree } from "./pipeline-tree"

const {
  Root: PipelineTree,
  Row: PipelineTreeRow,
  Toggle: PipelineTreeToggle,
} = createParts(pipelineTree, {
  root: "div",
  row: "div",
  toggle: "span",
})

export { PipelineTree, PipelineTreeRow, PipelineTreeToggle }
