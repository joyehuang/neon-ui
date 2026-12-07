import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { Demo } from "./demos/01-canvas-flow"
import "./index.css"

document.documentElement.dataset.surface = "dark"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Demo standalone />
  </StrictMode>
)
