"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { splitWorkbench } from "./split-workbench"

const {
  Root: SplitWorkbench,
  Split: SplitWorkbenchSplit,
  Pane: SplitWorkbenchPane,
  Tablist: SplitWorkbenchTablist,
  Tab: SplitWorkbenchTab,
  Panel: SplitWorkbenchPanel,
  Gutter: SplitWorkbenchGutter,
  Dropzone: SplitWorkbenchDropzone,
  Ghost: SplitWorkbenchGhost,
} = createParts(splitWorkbench, {
  root: "div",
  split: "div",
  pane: "section",
  tablist: "div",
  tab: "button",
  panel: "div",
  gutter: "div",
  dropzone: "div",
  ghost: "div",
})

export {
  SplitWorkbench,
  SplitWorkbenchDropzone,
  SplitWorkbenchGhost,
  SplitWorkbenchGutter,
  SplitWorkbenchPane,
  SplitWorkbenchPanel,
  SplitWorkbenchSplit,
  SplitWorkbenchTab,
  SplitWorkbenchTablist,
}
