"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { radialPie } from "./radial-pie"

const {
  Root: RadialPieRoot,
  Canvas: RadialPieCanvas,
  Trigger: RadialPieTrigger,
  Menu: RadialPieMenu,
  Wedge: RadialPieWedge,
} = createParts(radialPie, {
  root: "div",
  canvas: "div",
  trigger: "button",
  menu: "div",
  wedge: "button",
})

export {
  RadialPieCanvas,
  RadialPieMenu,
  RadialPieRoot,
  RadialPieTrigger,
  RadialPieWedge,
}
