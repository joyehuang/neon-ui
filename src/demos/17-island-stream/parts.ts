"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { streamIsland } from "./stream-island"

export const {
  Root: StreamIslandRoot,
  Capsule: StreamIslandCapsule,
  List: StreamIslandToolList,
  Row: StreamIslandToolRow,
  Detail: StreamIslandToolDetail,
  Pause: StreamIslandPauseToggle,
  Approve: StreamIslandHoldApprove,
  Reject: StreamIslandReject,
  Composer: StreamIslandComposer,
} = createParts(streamIsland, {
  root: "div",
  capsule: "div",
  list: "div",
  row: "button",
  detail: "div",
  pause: "button",
  approve: "button",
  reject: "button",
  composer: "div",
})
