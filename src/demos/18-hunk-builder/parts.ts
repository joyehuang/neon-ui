"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { hunkBuilder } from "./hunk-builder"

const {
  Root: HunkBuilder,
  Tray: HunkBuilderTray,
  Bucket: HunkBuilderBucket,
  Hunk: HunkBuilderCard,
  Ghost: HunkBuilderGhost,
} = createParts(hunkBuilder, {
  root: "div",
  tray: "section",
  bucket: "ul",
  hunk: "li",
  ghost: "div",
})

export {
  HunkBuilder,
  HunkBuilderBucket,
  HunkBuilderCard,
  HunkBuilderGhost,
  HunkBuilderTray,
}
