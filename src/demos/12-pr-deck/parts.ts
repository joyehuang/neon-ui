"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { prDeck } from "./pr-deck"

const {
  Root: PrDeck,
  Stage: PrDeckStage,
  Card: PrDeckCard,
} = createParts(prDeck, {
  root: "div",
  stage: "div",
  card: "article",
})

export { PrDeck, PrDeckCard, PrDeckStage }
