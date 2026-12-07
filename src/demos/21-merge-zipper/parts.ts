"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { mergeZipper } from "./merge-zipper"

const {
  Root: MergeZipper,
  Hunk: MergeZipperHunk,
  Track: MergeZipperTrack,
  Thumb: MergeZipperThumb,
  Zone: MergeZipperZone,
  OrderToggle: MergeZipperOrderToggle,
  OrderRow: MergeZipperOrderRow,
} = createParts(mergeZipper, {
  root: "div",
  hunk: "article",
  track: "div",
  thumb: "div",
  zone: "button",
  "order-toggle": "button",
  "order-row": "div",
})

export {
  MergeZipper,
  MergeZipperHunk,
  MergeZipperOrderRow,
  MergeZipperOrderToggle,
  MergeZipperThumb,
  MergeZipperTrack,
  MergeZipperZone,
}
