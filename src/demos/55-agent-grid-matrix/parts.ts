"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { gridMatrix } from "./grid-matrix"

const {
  Root: GridMatrixRoot,
  HeaderRow: GridMatrixHeaderRow,
  CornerHeader: GridMatrixCornerHeader,
  ColHeader: GridMatrixColHeader,
  Row: GridMatrixRow,
  RowHeader: GridMatrixRowHeader,
  Cell: GridMatrixCell,
} = createParts(gridMatrix, {
  root: "div",
  "header-row": "div",
  "corner-header": "div",
  "col-header": "div",
  row: "div",
  "row-header": "div",
  cell: "div",
})

export {
  GridMatrixRoot,
  GridMatrixHeaderRow,
  GridMatrixCornerHeader,
  GridMatrixColHeader,
  GridMatrixRow,
  GridMatrixRowHeader,
  GridMatrixCell,
}
