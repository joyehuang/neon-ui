"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { spatialGallery } from "./spatial-gallery"

const {
  Root: SpatialGalleryRoot,
  Pane: SpatialGalleryPane,
  World: SpatialGalleryWorld,
  Exhibit: SpatialGalleryExhibit,
} = createParts(spatialGallery, {
  root: "div",
  pane: "div",
  world: "div",
  exhibit: "div",
})

export {
  SpatialGalleryExhibit,
  SpatialGalleryPane,
  SpatialGalleryRoot,
  SpatialGalleryWorld,
}
