"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { kineticTimeline } from "./kinetic-timeline-primitive"

const {
  Root: KineticTimelineRoot,
  Ruler: KineticTimelineRuler,
  Playhead: KineticTimelinePlayhead,
  Tracks: KineticTimelineTracks,
  Track: KineticTimelineTrack,
  Clip: KineticTimelineClip,
  Handle: KineticTimelineHandle,
} = createParts(kineticTimeline, {
  root: "div",
  ruler: "div",
  playhead: "div",
  tracks: "div",
  track: "div",
  clip: "div",
  handle: "span",
})

export {
  KineticTimelineClip,
  KineticTimelineHandle,
  KineticTimelinePlayhead,
  KineticTimelineRoot,
  KineticTimelineRuler,
  KineticTimelineTrack,
  KineticTimelineTracks,
}
