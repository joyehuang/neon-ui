"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { metalCard } from "./metal-card"

export const {
  Root: MetalCardRoot,
  Viewport: MetalCardViewport,
  Tilt: MetalCardTilt,
  Card: MetalCardBody,
  Front: MetalCardFront,
  Back: MetalCardBack,
} = createParts(metalCard, {
  root: "div",
  viewport: "div",
  tilt: "div",
  card: "div",
  front: "div",
  back: "div",
})
