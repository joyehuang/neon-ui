import type { ColorPickerSpace } from "@ui-sdk/react/color-picker"
import { interpolateOklchHex } from "./color-finish"
import {
  autoWireNewEffectNode,
  cloneGraph,
  WAVE_PATCH_PRESETS,
  type ShaderGraph,
} from "./graph"
import type { SfxKind } from "./sfx"

export const DEMO_REEL_DURATION_MS = 19200

export type DemoReelActions = {
  applyGraph: (graph: ShaderGraph) => void
  moveNode: (nodeId: string, x: number, y: number) => void
  setNodeParam: (nodeId: string, intensity: number) => void
  fitView: () => void
  setWaveColor: (hex: string) => void
  setColorSpace: (space: ColorPickerSpace) => void
  setPulseSpeed: (value: number) => void
  setAberration: (value: number) => void
  setCinemaMode: (open: boolean) => void
  setActivePresetId: (id: string | null) => void
  setCue: (cue: string | null) => void
  setProgress: (ratio: number) => void
  playSfx: (kind: SfxKind) => void
  onComplete: () => void
}

const easeOutCubic = (t: number) => {
  const u = Math.max(0, Math.min(1, t))
  return 1 - Math.pow(1 - u, 3)
}

const easeInOutCubic = (t: number) => {
  const u = Math.max(0, Math.min(1, t))
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2
}

const multiStopOklch = (stops: readonly string[], t: number) => {
  const u = Math.max(0, Math.min(1, t))
  const span = stops.length - 1
  if (span <= 0) return stops[0] ?? "#38bdf8"
  const scaled = u * span
  const idx = Math.min(span - 1, Math.floor(scaled))
  const localT = scaled - idx
  return interpolateOklchHex(stops[idx], stops[idx + 1], localT, false)
}

export function startDemoReel(actions: DemoReelActions): () => void {
  let cancelled = false
  const timers = new Set<number>()
  const rafs = new Set<number>()

  const scheduleAt = (ms: number, fn: () => void) => {
    const id = window.setTimeout(() => {
      timers.delete(id)
      if (cancelled) return
      fn()
    }, ms)
    timers.add(id)
  }

  const animateSegment = (
    durationMs: number,
    onTick: (t: number) => void,
    minIntervalMs = 40
  ) => {
    const start = performance.now()
    let lastEmit = -Infinity

    const step = (now: number) => {
      if (cancelled) return
      const elapsed = Math.max(0, now - start)
      const progress = Math.min(1, elapsed / durationMs)
      if (now - lastEmit >= minIntervalMs || progress >= 1) {
        lastEmit = now
        onTick(progress)
      }
      if (progress < 1 && !cancelled) {
        const nextId = window.requestAnimationFrame(step)
        rafs.add(nextId)
      }
    }

    const firstId = window.requestAnimationFrame(step)
    rafs.add(firstId)
  }

  // Smooth global hairline progress tracker
  animateSegment(
    DEMO_REEL_DURATION_MS,
    (t) => actions.setProgress(t),
    40
  )

  // ACT 1 (0ms – 3000ms): Magnetic Cable Splice
  actions.setCue("01/06 · Magnetic Cable Splice")
  actions.setCinemaMode(false)
  actions.setColorSpace("hsv")
  actions.setActivePresetId("pure-silk")
  actions.setWaveColor("#38bdf8")
  actions.setPulseSpeed(48)
  actions.setAberration(16)
  actions.applyGraph({
    nodes: [
      {
        id: "osc-1",
        kind: "oscillator",
        label: "Wave Oscillator",
        x: 32,
        y: 136,
        width: 214,
        height: 146,
        intensity: 72,
      },
      {
        id: "prism-1",
        kind: "prism",
        label: "Chromatic Prism",
        x: 288,
        y: 312,
        width: 218,
        height: 146,
        intensity: 34,
      },
      {
        id: "bloom-1",
        kind: "bloom",
        label: "Bloom Output",
        x: 544,
        y: 136,
        width: 216,
        height: 148,
        intensity: 88,
      },
    ],
    edges: [
      { id: "osc-1:out->bloom-1:in", from: "osc-1:out", to: "bloom-1:in" },
    ],
  })
  scheduleAt(45, () => actions.fitView())
  actions.playSfx("stage")

  scheduleAt(650, () => {
    animateSegment(860, (t) => {
      const eased = easeInOutCubic(t)
      actions.moveNode("prism-1", 288, Math.round(312 - eased * 176))
    })
  })

    scheduleAt(1620, () => {
    actions.setActivePresetId(null)
    actions.applyGraph({
      nodes: [
        {
          id: "osc-1",
          kind: "oscillator",
          label: "Wave Oscillator",
          x: 32,
          y: 136,
          width: 214,
          height: 146,
          intensity: 72,
        },
        {
          id: "prism-1",
          kind: "prism",
          label: "Chromatic Prism",
          x: 288,
          y: 136,
          width: 218,
          height: 146,
          intensity: 44,
        },
        {
          id: "bloom-1",
          kind: "bloom",
          label: "Bloom Output",
          x: 544,
          y: 136,
          width: 216,
          height: 148,
          intensity: 90,
        },
      ],
      edges: [
        { id: "osc-1:out->prism-1:in", from: "osc-1:out", to: "prism-1:in" },
        { id: "prism-1:out->bloom-1:in", from: "prism-1:out", to: "bloom-1:in" },
      ],
    })
    actions.playSfx("wire")
  })

  scheduleAt(1680, () => {
    animateSegment(1060, (t) => {
      const eased = easeOutCubic(t)
      actions.setNodeParam("prism-1", Math.round(44 + eased * 48))
      actions.setAberration(Math.round(16 + eased * 58))
    })
  })

  // ACT 2 (3000ms – 6400ms): Vortex Auto-Splice & Spectrum Sweep
  scheduleAt(3000, () => {
    actions.setCue("02/06 · Vortex Auto-Splice & Spectrum Sweep")
    actions.setActivePresetId(null)
    const act1Stage: ShaderGraph = {
      nodes: [
        {
          id: "osc-1",
          kind: "oscillator",
          label: "Wave Oscillator",
          x: 32,
          y: 136,
          width: 214,
          height: 146,
          intensity: 72,
        },
        {
          id: "prism-1",
          kind: "prism",
          label: "Chromatic Prism",
          x: 288,
          y: 136,
          width: 218,
          height: 146,
          intensity: 92,
        },
        {
          id: "bloom-1",
          kind: "bloom",
          label: "Bloom Output",
          x: 544,
          y: 136,
          width: 216,
          height: 148,
          intensity: 90,
        },
      ],
      edges: [
        { id: "osc-1:out->prism-1:in", from: "osc-1:out", to: "prism-1:in" },
        { id: "prism-1:out->bloom-1:in", from: "prism-1:out", to: "bloom-1:in" },
      ],
    }
    const withVortex = autoWireNewEffectNode(act1Stage, {
      id: "vortex-2",
      kind: "vortex",
      label: "Gravity Vortex",
      x: 288,
      y: 316,
      width: 218,
      height: 146,
      intensity: 18,
    })
    actions.applyGraph(withVortex)
    actions.playSfx("wire")
  })

  scheduleAt(3045, () => {
    actions.fitView()
    animateSegment(2440, (t) => {
      const eased = easeInOutCubic(t)
      actions.setNodeParam("vortex-2", Math.round(18 + eased * 76))
      actions.setWaveColor(
        multiStopOklch(["#38bdf8", "#6366f1", "#a78bfa", "#f472b6"], eased)
      )
      actions.setPulseSpeed(Math.round(48 + eased * 18))
    })
  })

  // ACT 3 (6400ms – 9600ms): Digital Step + CRT Glitch
  scheduleAt(6400, () => {
    const preset = WAVE_PATCH_PRESETS[2]
    actions.setCue("03/06 · Digital Step + CRT Glitch")
    actions.setActivePresetId(preset.id)
    const graph = cloneGraph(preset.graph)
    graph.nodes = graph.nodes.map((node) => {
      if (node.id === "quantize-1") return { ...node, intensity: 28 }
      if (node.id === "feedback-1") return { ...node, intensity: 24 }
      return node
    })
    actions.applyGraph(graph)
    actions.setWaveColor(preset.waveColor)
    actions.setPulseSpeed(56)
    actions.setAberration(44)
    actions.playSfx("stage")
  })

  scheduleAt(6445, () => {
    actions.fitView()
    animateSegment(2240, (t) => {
      const eased = easeOutCubic(t)
      actions.setNodeParam("quantize-1", Math.round(28 + eased * 66))
      actions.setNodeParam("feedback-1", Math.round(24 + eased * 64))
      actions.setPulseSpeed(Math.round(56 + eased * 26))
      actions.setAberration(Math.round(44 + eased * 36))
    })
  })

  // ACT 4 (9600ms – 12800ms): Infinity Tunnel + Spatial Orbit
  scheduleAt(9600, () => {
    const preset = WAVE_PATCH_PRESETS[3]
    actions.setCue("04/06 · Infinity Tunnel + Spatial Orbit")
    actions.setActivePresetId(preset.id)
    actions.applyGraph(cloneGraph(preset.graph))
    actions.setWaveColor(preset.waveColor)
    actions.setPulseSpeed(70)
    actions.setAberration(54)
    actions.playSfx("stage")
  })

  scheduleAt(9645, () => {
    actions.fitView()
    animateSegment(2540, (t) => {
      const eased = easeInOutCubic(t)
      const angle = eased * Math.PI * 2
      actions.moveNode(
        "echo-1",
        Math.round(288 + Math.sin(angle) * 34),
        Math.round(44 + Math.cos(angle) * 20)
      )
      actions.setWaveColor(
        multiStopOklch(["#f59e0b", "#22c55e", "#22d3ee"], eased)
      )
      actions.setPulseSpeed(Math.round(70 + eased * 22))
    })
  })

  // ACT 5 (12800ms – 15800ms): Kaleido Mandala · OKLCH Gamut
  scheduleAt(12800, () => {
    const preset = WAVE_PATCH_PRESETS[4]
    actions.setCue("05/06 · Kaleido Mandala · OKLCH Gamut")
    actions.setActivePresetId(preset.id)
    actions.setColorSpace("oklch")
    const graph = cloneGraph(preset.graph)
    graph.nodes = graph.nodes.map((node) =>
      node.id === "kaleido-1" ? { ...node, intensity: 46 } : node
    )
    actions.applyGraph(graph)
    actions.setWaveColor("#f472b6")
    actions.setPulseSpeed(76)
    actions.setAberration(60)
    actions.playSfx("stage")
  })

  scheduleAt(12845, () => {
    actions.fitView()
    animateSegment(2340, (t) => {
      const eased = easeInOutCubic(t)
      actions.setNodeParam("kaleido-1", Math.round(46 + eased * 52))
      actions.setAberration(Math.round(60 + eased * 34))
      actions.setWaveColor(
        multiStopOklch(["#f472b6", "#38bdf8", "#ff4d00"], eased)
      )
    })
  })

  // ACT 6 (15800ms – 19200ms): Full-Bleed Optical Finale
  scheduleAt(15800, () => {
    actions.setCue("06/06 · Full-Bleed Optical Finale")
    actions.setCinemaMode(true)
    actions.setPulseSpeed(88)
    actions.setAberration(94)
    actions.playSfx("finale")

    animateSegment(2800, (t) => {
      actions.setWaveColor(
        interpolateOklchHex("#ff4d00", "#ff4d00", easeInOutCubic(t), true)
      )
    })
  })

  // Cleanly return to balanced hero workspace on completion
  scheduleAt(DEMO_REEL_DURATION_MS - 60, () => {
    const finaleHero = WAVE_PATCH_PRESETS[4]
    actions.setCinemaMode(false)
    actions.setColorSpace("hsv")
    actions.setActivePresetId(finaleHero.id)
    actions.applyGraph(cloneGraph(finaleHero.graph))
    actions.setWaveColor("#38bdf8")
    actions.setPulseSpeed(72)
    actions.setAberration(76)
    actions.setProgress(0)
  })

  scheduleAt(DEMO_REEL_DURATION_MS, () => {
    actions.fitView()
    actions.onComplete()
  })

  return () => {
    cancelled = true
    for (const id of timers) window.clearTimeout(id)
    timers.clear()
    for (const id of rafs) window.cancelAnimationFrame(id)
    rafs.clear()
  }
}
