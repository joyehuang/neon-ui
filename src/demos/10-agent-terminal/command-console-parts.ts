"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { commandConsole } from "./command-console"

const {
  Root: CommandConsoleRoot,
  Composer: CommandConsoleComposer,
  Stream: CommandConsoleStream,
  Jump: CommandConsoleJump,
} = createParts(commandConsole, {
  root: "section",
  composer: "div",
  stream: "div",
  jump: "button",
})

export {
  CommandConsoleRoot,
  CommandConsoleComposer,
  CommandConsoleStream,
  CommandConsoleJump,
}
