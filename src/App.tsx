"use client"

import { Demo as WaveStudioStandalone } from "./demos/01-canvas-flow"
import { GalleryShell, type GalleryShellProps } from "./GalleryShell"

export type AppProps = GalleryShellProps

const isStandaloneWaveRoute = () => {
  if (typeof window === "undefined") return false
  if (window.location.pathname === "/wave" || window.location.pathname === "/wave/") {
    return true
  }
  return new URLSearchParams(window.location.search).get("standalone") === "wave"
}

export function App({ agent, initialDemoId }: AppProps = {}) {
  if (!initialDemoId && isStandaloneWaveRoute()) {
    return <WaveStudioStandalone agent={agent} standalone />
  }
  return <GalleryShell agent={agent} initialDemoId={initialDemoId} />
}
