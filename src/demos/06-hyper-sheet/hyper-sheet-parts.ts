"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { hyperSheet } from "./hyper-sheet"

const {
  Root: HyperSheetRoot,
  HeaderRow: HyperSheetHeaderRow,
  CornerHeader: HyperSheetCornerHeader,
  ColHeader: HyperSheetColHeader,
  Row: HyperSheetRow,
  RowHeader: HyperSheetRowHeader,
  Cell: HyperSheetCell,
  Input: HyperSheetInput,
} = createParts(hyperSheet, {
  root: "div",
  "header-row": "div",
  "corner-header": "div",
  "col-header": "div",
  row: "div",
  "row-header": "div",
  cell: "div",
  input: "input",
})

export {
  HyperSheetRoot,
  HyperSheetHeaderRow,
  HyperSheetCornerHeader,
  HyperSheetColHeader,
  HyperSheetRow,
  HyperSheetRowHeader,
  HyperSheetCell,
  HyperSheetInput,
}
