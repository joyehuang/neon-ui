"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { neonMatrix } from "../primitives/neon-matrix"

const {
  Root: NeonMatrix,
  Row: NeonMatrixRow,
  Cell: NeonMatrixCell,
} = createParts(neonMatrix, {
  root: "div",
  row: "div",
  cell: "div",
})

export { NeonMatrix, NeonMatrixCell, NeonMatrixRow }
