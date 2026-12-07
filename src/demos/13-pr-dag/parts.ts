"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { prDag } from "./pr-dag"

const {
  Root: PrDag,
  Card: PrDagCard,
  Files: PrDagFileList,
  File: PrDagFilePill,
  Split: PrDagSplitZone,
} = createParts(prDag, {
  root: "div",
  card: "article",
  files: "ul",
  file: "li",
  split: "div",
})

export { PrDag, PrDagCard, PrDagFileList, PrDagFilePill, PrDagSplitZone }
