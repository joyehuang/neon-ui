"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { timeScrubber } from "./time-scrubber"

const {
  Root: TimeScrubberRoot,
  Ruler: TimeScrubberRuler,
  Playhead: TimeScrubberPlayhead,
  Marker: TimeScrubberMarker,
} = createParts(timeScrubber, {
  root: "div",
  ruler: "div",
  playhead: "div",
  marker: "button",
})

export {
  TimeScrubberMarker,
  TimeScrubberPlayhead,
  TimeScrubberRoot,
  TimeScrubberRuler,
}
