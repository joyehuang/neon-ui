"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { telemetryStream } from "./telemetry-stream"

const {
  Root: TelemetryStream,
  Spacer: TelemetryStreamSpacer,
  Row: TelemetryStreamRow,
} = createParts(telemetryStream, {
  root: "div",
  spacer: "div",
  row: "div",
})

export { TelemetryStream, TelemetryStreamRow, TelemetryStreamSpacer }
