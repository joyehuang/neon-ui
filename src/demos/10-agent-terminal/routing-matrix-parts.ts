"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { routingMatrix } from "./routing-matrix"

const {
  Root: RoutingMatrixRoot,
  Row: RoutingMatrixRow,
  Cell: RoutingMatrixCell,
} = createParts(routingMatrix, {
  root: "div",
  row: "div",
  cell: "div",
})

export { RoutingMatrixRoot, RoutingMatrixRow, RoutingMatrixCell }
