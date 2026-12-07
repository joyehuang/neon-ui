"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { liquidKanban } from "./liquid-kanban"

const {
  Root: LiquidKanban,
  Lane: LiquidKanbanLane,
  Card: LiquidKanbanCard,
  Handle: LiquidKanbanHandle,
  Content: LiquidKanbanContent,
  Actions: LiquidKanbanActions,
  Action: LiquidKanbanAction,
} = createParts(liquidKanban, {
  root: "div",
  lane: "ul",
  card: "li",
  handle: "div",
  content: "div",
  actions: "div",
  action: "button",
})

export {
  LiquidKanban,
  LiquidKanbanAction,
  LiquidKanbanActions,
  LiquidKanbanCard,
  LiquidKanbanContent,
  LiquidKanbanHandle,
  LiquidKanbanLane,
}
