"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { presenceIsland } from "./presence-island"

export const {
  Root: PresenceIslandRoot,
  Capsule: PresenceIslandCapsule,
  Trigger: PresenceIslandTrigger,
  Panel: PresenceIslandPanel,
  Roster: PresenceIslandRoster,
  Member: PresenceIslandMember,
  Collapse: PresenceIslandCollapse,
} = createParts(presenceIsland, {
  root: "div",
  capsule: "div",
  trigger: "button",
  panel: "div",
  roster: "div",
  member: "button",
  collapse: "button",
})
