"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { prSpine } from "./pr-spine"

const {
  Root: PrSpine,
  List: PrSpineList,
  Card: PrSpineCard,
  Toggle: PrSpineToggle,
  SquashAction: PrSpineSquashAction,
  Diff: PrSpineDiff,
} = createParts(prSpine, {
  root: "div",
  list: "ol",
  card: "li",
  toggle: "button",
  squashAction: "button",
  diff: "div",
})

export {
  PrSpine,
  PrSpineCard,
  PrSpineDiff,
  PrSpineList,
  PrSpineSquashAction,
  PrSpineToggle,
}
