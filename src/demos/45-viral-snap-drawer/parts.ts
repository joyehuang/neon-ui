"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { snapDrawer } from "./snap-drawer"

export const {
  Root: SnapDrawerRoot,
  Viewport: SnapDrawerViewport,
  Backdrop: SnapDrawerBackdrop,
  Sheet: SnapDrawerSheet,
  Handle: SnapDrawerHandle,
  Content: SnapDrawerContent,
} = createParts(snapDrawer, {
  root: "div",
  viewport: "div",
  backdrop: "div",
  sheet: "div",
  handle: "div",
  content: "div",
})
