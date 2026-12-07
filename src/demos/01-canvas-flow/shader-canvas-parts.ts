"use client"

import { createParts } from "@ui-sdk/react/primitive"
import { createShaderCanvasController, shaderCanvas } from "./shader-canvas"

const {
  Root: ShaderCanvasRoot,
  Surface: ShaderCanvasSurface,
  World: ShaderCanvasWorld,
  Edges: ShaderCanvasEdges,
  Lasso: ShaderCanvasLasso,
  Node: ShaderCanvasNode,
  Port: ShaderCanvasPort,
  Handle: ShaderCanvasHandle,
} = createParts(shaderCanvas, {
  root: "div",
  surface: "div",
  world: "div",
  edges: "div",
  lasso: "div",
  node: "div",
  port: "button",
  handle: "button",
})

export {
  createShaderCanvasController,
  ShaderCanvasEdges,
  ShaderCanvasHandle,
  ShaderCanvasLasso,
  ShaderCanvasNode,
  ShaderCanvasPort,
  ShaderCanvasRoot,
  ShaderCanvasSurface,
  ShaderCanvasWorld,
}
