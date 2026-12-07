"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { drumWheel } from "./drum-wheel"

export const {
  Root: DrumWheelRoot,
  Label: DrumWheelLabel,
  Listbox: DrumWheelListbox,
  Option: DrumWheelOption,
  Decrement: DrumWheelDecrement,
  Increment: DrumWheelIncrement,
} = createParts(drumWheel, {
  root: "div",
  label: "span",
  listbox: "div",
  option: "div",
  decrement: "button",
  increment: "button",
})
