"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { reviewDeck } from "./review-deck"

const {
  Root: ReviewDeck,
  Deck: ReviewDeckStack,
  Card: ReviewDeckCard,
  Drawer: ReviewDeckDrawer,
  Empty: ReviewDeckEmpty,
} = createParts(reviewDeck, {
  root: "section",
  deck: "div",
  card: "article",
  drawer: "div",
  empty: "div",
})

export {
  ReviewDeck,
  ReviewDeckCard,
  ReviewDeckDrawer,
  ReviewDeckEmpty,
  ReviewDeckStack,
}
