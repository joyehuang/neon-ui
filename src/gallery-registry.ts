import type { createAgent } from "@ui-sdk/react/agent"
import type { ComponentType } from "react"
import {
  Demo as CanvasFlowDemo,
  meta as canvasFlowMeta,
} from "./demos/01-canvas-flow"
import {
  Demo as KineticTimelineDemo,
  meta as kineticTimelineMeta,
} from "./demos/02-kinetic-timeline"
import {
  Demo as OrbitalWheelDemo,
  meta as orbitalWheelMeta,
} from "./demos/03-orbital-wheel"
import {
  Demo as SpatialGalleryDemo,
  meta as spatialGalleryMeta,
} from "./demos/04-spatial-gallery"
import {
  Demo as LiquidKanbanDemo,
  meta as liquidKanbanMeta,
} from "./demos/05-liquid-kanban"
import {
  Demo as HyperSheetDemo,
  meta as hyperSheetMeta,
} from "./demos/06-hyper-sheet"
import {
  Demo as DockIslandDemo,
  meta as dockIslandMeta,
} from "./demos/07-dock-island"
import {
  Demo as CodeTraceDemo,
  meta as codeTraceMeta,
} from "./demos/08-code-trace"
import {
  Demo as BentoStudioDemo,
  meta as bentoStudioMeta,
} from "./demos/09-bento-studio"
import {
  Demo as AgentTerminalDemo,
  meta as agentTerminalMeta,
} from "./demos/10-agent-terminal"
import {
  Demo as PrSpineDemo,
  meta as prSpineMeta,
} from "./demos/11-pr-spine"
import {
  Demo as PrDeckDemo,
  meta as prDeckMeta,
} from "./demos/12-pr-deck"
import {
  Demo as PrDagDemo,
  meta as prDagMeta,
} from "./demos/13-pr-dag"
import {
  Demo as PrDockDemo,
  meta as prDockMeta,
} from "./demos/14-pr-dock"
import {
  Demo as IslandLiveDemo,
  meta as islandLiveMeta,
} from "./demos/15-island-live"
import {
  Demo as IslandNotchDemo,
  meta as islandNotchMeta,
} from "./demos/16-island-notch"
import {
  Demo as IslandStreamDemo,
  meta as islandStreamMeta,
} from "./demos/17-island-stream"
import {
  Demo as HunkBuilderDemo,
  meta as hunkBuilderMeta,
} from "./demos/18-hunk-builder"
import {
  Demo as ReviewDeckDemo,
  meta as reviewDeckMeta,
} from "./demos/19-review-deck"
import {
  Demo as SplitPanesDemo,
  meta as splitPanesMeta,
} from "./demos/20-split-panes"
import {
  Demo as MergeZipperDemo,
  meta as mergeZipperMeta,
} from "./demos/21-merge-zipper"
import {
  Demo as TimeScrubDemo,
  meta as timeScrubMeta,
} from "./demos/22-time-scrub"
import {
  Demo as DiGooeyDemo,
  meta as diGooeyMeta,
} from "./demos/23-di-gooey"
import {
  Demo as DiFaceIdDemo,
  meta as diFaceIdMeta,
} from "./demos/24-di-faceid"
import {
  Demo as DiAirDropDemo,
  meta as diAirDropMeta,
} from "./demos/25-di-airdrop"
import {
  Demo as DiVinylDemo,
  meta as diVinylMeta,
} from "./demos/26-di-vinyl"
import {
  Demo as DiFlipDemo,
  meta as diFlipMeta,
} from "./demos/27-di-flip"
import {
  Demo as DiTetherDemo,
  meta as diTetherMeta,
} from "./demos/28-di-tether"
import {
  Demo as DiPresenceDemo,
  meta as diPresenceMeta,
} from "./demos/29-di-presence"
import {
  Demo as DiSparkDemo,
  meta as diSparkMeta,
} from "./demos/30-di-spark"
import {
  Demo as DiTimerDemo,
  meta as diTimerMeta,
} from "./demos/31-di-timer"
import {
  Demo as DiDialDemo,
  meta as diDialMeta,
} from "./demos/32-di-dial"
import {
  Demo as DiSinkDemo,
  meta as diSinkMeta,
} from "./demos/33-di-sink"
import {
  Demo as DiStackDemo,
  meta as diStackMeta,
} from "./demos/34-di-stack"
import {
  Demo as DiOrbitDemo,
  meta as diOrbitMeta,
} from "./demos/35-di-orbit"
import {
  Demo as DiGitDemo,
  meta as diGitMeta,
} from "./demos/36-di-git"
import {
  Demo as DiVoiceDemo,
  meta as diVoiceMeta,
} from "./demos/37-di-voice"
import {
  Demo as ViralMetalCardDemo,
  meta as viralMetalCardMeta,
} from "./demos/38-viral-metal-card"
import {
  Demo as ViralCoverflowDemo,
  meta as viralCoverflowMeta,
} from "./demos/39-viral-coverflow"
import {
  Demo as ViralRadialPieDemo,
  meta as viralRadialPieMeta,
} from "./demos/40-viral-radial-pie"
import {
  Demo as ViralColorPrismDemo,
  meta as viralColorPrismMeta,
} from "./demos/41-viral-color-prism"
import {
  Demo as ViralCommandLensDemo,
  meta as viralCommandLensMeta,
} from "./demos/42-viral-command-lens"
import {
  Demo as ViralPromptComposerDemo,
  meta as viralPromptComposerMeta,
} from "./demos/43-viral-prompt-composer"
import {
  Demo as ViralOpticsCropDemo,
  meta as viralOpticsCropMeta,
} from "./demos/44-viral-optics-crop"
import {
  Demo as ViralSnapDrawerDemo,
  meta as viralSnapDrawerMeta,
} from "./demos/45-viral-snap-drawer"
import {
  Demo as ViralMagneticDockDemo,
  meta as viralMagneticDockMeta,
} from "./demos/46-viral-magnetic-dock"
import {
  Demo as ViralDrumWheelDemo,
  meta as viralDrumWheelMeta,
} from "./demos/47-viral-drum-wheel"
import {
  Demo as AgentSpeedRaceDemo,
  meta as agentSpeedRaceMeta,
} from "./demos/48-agent-speed-race"
import {
  Demo as AgentSurgicalUndoDemo,
  meta as agentSurgicalUndoMeta,
} from "./demos/49-agent-surgical-undo"
import {
  Demo as AgentXrayVaultDemo,
  meta as agentXrayVaultMeta,
} from "./demos/50-agent-xray-vault"
import {
  Demo as AgentFirewallDemo,
  meta as agentFirewallMeta,
} from "./demos/51-agent-firewall"
import {
  Demo as AgentLiveAuraDemo,
  meta as agentLiveAuraMeta,
} from "./demos/52-agent-live-aura"
import {
  Demo as AgentWebMcpStudioDemo,
  meta as agentWebMcpStudioMeta,
} from "./demos/53-agent-webmcp-studio"
import {
  Demo as AgentTreeRefactorDemo,
  meta as agentTreeRefactorMeta,
} from "./demos/54-agent-tree-refactor"
import {
  Demo as AgentGridMatrixDemo,
  meta as agentGridMatrixMeta,
} from "./demos/55-agent-grid-matrix"
import {
  Demo as AgentChordHudDemo,
  meta as agentChordHudMeta,
} from "./demos/56-agent-chord-hud"
import {
  Demo as AgentZeroToRtlDemo,
  meta as agentZeroToRtlMeta,
} from "./demos/57-agent-zero-to-rtl"
import { SynthDeckApp, synthDeckMeta } from "./SynthDeckApp"

export type GalleryAgent = ReturnType<typeof createAgent>

export type GallerySurface = "light" | "dark"

export type GalleryCollection =
  | "viral"
  | "agentic"
  | "islands"
  | "lab"
  | "archive"

export const COLLECTION_LABELS: Record<GalleryCollection, string> = {
  viral: "Viral",
  agentic: "Agentic",
  islands: "Islands",
  lab: "Lab",
  archive: "Archive",
}

export type GalleryDemoMeta = {
  readonly id: string
  readonly number: string
  readonly title: string
  readonly subtitle: string
  readonly inspiredBy: string
  readonly uiSdkBehaviors: readonly string[]
  readonly agentHighlight: string
}

export type GalleryDemoComponent = ComponentType<{
  agent?: GalleryAgent
}>

export type GalleryDemoEntry = {
  readonly meta: GalleryDemoMeta
  readonly Demo: GalleryDemoComponent
  readonly shortTitle: string
  readonly category: string
  readonly surface: GallerySurface
  readonly collection: GalleryCollection
  readonly groupBreak?: boolean
  readonly isBonus?: boolean
}

export const SYNTH_DECK_DEMO_ID = synthDeckMeta.id
export const DEFAULT_DEMO_ID = viralMetalCardMeta.id

export const VIRAL_DEMOS: readonly GalleryDemoEntry[] = [
  {
    meta: viralMetalCardMeta,
    Demo: ViralMetalCardDemo,
    shortTitle: "Card",
    category: "3D Vault",
    surface: "dark",
    collection: "viral",
  },
  {
    meta: viralCoverflowMeta,
    Demo: ViralCoverflowDemo,
    shortTitle: "Flow",
    category: "3D Carousel",
    surface: "dark",
    collection: "viral",
  },
  {
    meta: viralRadialPieMeta,
    Demo: ViralRadialPieDemo,
    shortTitle: "Pie",
    category: "Radial Flick",
    surface: "light",
    collection: "viral",
  },
  {
    meta: viralColorPrismMeta,
    Demo: ViralColorPrismDemo,
    shortTitle: "Prism",
    category: "Color Science",
    surface: "light",
    collection: "viral",
  },
  {
    meta: viralCommandLensMeta,
    Demo: ViralCommandLensDemo,
    shortTitle: "⌘K",
    category: "Command Lens",
    surface: "dark",
    collection: "viral",
  },
  {
    meta: viralPromptComposerMeta,
    Demo: ViralPromptComposerDemo,
    shortTitle: "Slash",
    category: "Spatial Composer",
    surface: "light",
    collection: "viral",
    groupBreak: true,
  },
  {
    meta: viralOpticsCropMeta,
    Demo: ViralOpticsCropDemo,
    shortTitle: "Crop",
    category: "Optics Studio",
    surface: "dark",
    collection: "viral",
  },
  {
    meta: viralSnapDrawerMeta,
    Demo: ViralSnapDrawerDemo,
    shortTitle: "Sheet",
    category: "Physics Drawer",
    surface: "light",
    collection: "viral",
  },
  {
    meta: viralMagneticDockMeta,
    Demo: ViralMagneticDockDemo,
    shortTitle: "Dock",
    category: "Gaussian Dock",
    surface: "dark",
    collection: "viral",
  },
  {
    meta: viralDrumWheelMeta,
    Demo: ViralDrumWheelDemo,
    shortTitle: "Wheel",
    category: "3D Scroll Wheel",
    surface: "light",
    collection: "viral",
  },
] as const

export const AGENTIC_DEMOS: readonly GalleryDemoEntry[] = [
  {
    meta: agentSpeedRaceMeta,
    Demo: AgentSpeedRaceDemo,
    shortTitle: "Race",
    category: "Speed Showdown",
    surface: "dark",
    collection: "agentic",
  },
  {
    meta: agentSurgicalUndoMeta,
    Demo: AgentSurgicalUndoDemo,
    shortTitle: "Undo",
    category: "Source Undo",
    surface: "light",
    collection: "agentic",
  },
  {
    meta: agentXrayVaultMeta,
    Demo: AgentXrayVaultDemo,
    shortTitle: "X-Ray",
    category: "Deep Penetration",
    surface: "dark",
    collection: "agentic",
  },
  {
    meta: agentFirewallMeta,
    Demo: AgentFirewallDemo,
    shortTitle: "Guard",
    category: "Safety Firewall",
    surface: "dark",
    collection: "agentic",
  },
  {
    meta: agentLiveAuraMeta,
    Demo: AgentLiveAuraDemo,
    shortTitle: "Aura",
    category: "Live Co-Op",
    surface: "light",
    collection: "agentic",
  },
  {
    meta: agentWebMcpStudioMeta,
    Demo: AgentWebMcpStudioDemo,
    shortTitle: "MCP",
    category: "WebMCP Wiretap",
    surface: "dark",
    collection: "agentic",
    groupBreak: true,
  },
  {
    meta: agentTreeRefactorMeta,
    Demo: AgentTreeRefactorDemo,
    shortTitle: "Tree",
    category: "AST Focus Tree",
    surface: "light",
    collection: "agentic",
  },
  {
    meta: agentGridMatrixMeta,
    Demo: AgentGridMatrixDemo,
    shortTitle: "Matrix",
    category: "2D Grid Matrix",
    surface: "dark",
    collection: "agentic",
  },
  {
    meta: agentChordHudMeta,
    Demo: AgentChordHudDemo,
    shortTitle: "Chords",
    category: "Mechanical Chords",
    surface: "light",
    collection: "agentic",
  },
  {
    meta: agentZeroToRtlMeta,
    Demo: AgentZeroToRtlDemo,
    shortTitle: "Morph",
    category: "Zero-Provider RTL",
    surface: "light",
    collection: "agentic",
  },
] as const

export const ISLANDS_DEMOS: readonly GalleryDemoEntry[] = [
  {
    meta: diGooeyMeta,
    Demo: DiGooeyDemo,
    shortTitle: "Goo",
    category: "Liquid Physics",
    surface: "light",
    collection: "islands",
  },
  {
    meta: diFaceIdMeta,
    Demo: DiFaceIdDemo,
    shortTitle: "Face",
    category: "Biometric Auth",
    surface: "light",
    collection: "islands",
  },
  {
    meta: diAirDropMeta,
    Demo: DiAirDropDemo,
    shortTitle: "Drop",
    category: "Proximity Beam",
    surface: "dark",
    collection: "islands",
  },
  {
    meta: diVinylMeta,
    Demo: DiVinylDemo,
    shortTitle: "Wave",
    category: "Acoustic Deck",
    surface: "light",
    collection: "islands",
  },
  {
    meta: diFlipMeta,
    Demo: DiFlipDemo,
    shortTitle: "Flip",
    category: "3D Origami",
    surface: "dark",
    collection: "islands",
  },
  {
    meta: diTetherMeta,
    Demo: DiTetherDemo,
    shortTitle: "Pull",
    category: "Elastic Tether",
    surface: "light",
    collection: "islands",
    groupBreak: true,
  },
  {
    meta: diPresenceMeta,
    Demo: DiPresenceDemo,
    shortTitle: "Cast",
    category: "Live Huddle",
    surface: "light",
    collection: "islands",
  },
  {
    meta: diSparkMeta,
    Demo: DiSparkDemo,
    shortTitle: "Ping",
    category: "Telemetry Scope",
    surface: "dark",
    collection: "islands",
  },
  {
    meta: diTimerMeta,
    Demo: DiTimerDemo,
    shortTitle: "Flux",
    category: "Perimeter Timer",
    surface: "light",
    collection: "islands",
  },
  {
    meta: diDialMeta,
    Demo: DiDialDemo,
    shortTitle: "Dial",
    category: "Optics Jog-Wheel",
    surface: "light",
    collection: "islands",
  },
  {
    meta: diSinkMeta,
    Demo: DiSinkDemo,
    shortTitle: "Sink",
    category: "Magnetic Shelf",
    surface: "light",
    collection: "islands",
    groupBreak: true,
  },
  {
    meta: diStackMeta,
    Demo: DiStackDemo,
    shortTitle: "Deck",
    category: "Alert Cascade",
    surface: "dark",
    collection: "islands",
  },
  {
    meta: diOrbitMeta,
    Demo: DiOrbitDemo,
    shortTitle: "Orbit",
    category: "Orbital Rollout",
    surface: "dark",
    collection: "islands",
  },
  {
    meta: diGitMeta,
    Demo: DiGitDemo,
    shortTitle: "Git",
    category: "Squash Morph",
    surface: "light",
    collection: "islands",
  },
  {
    meta: diVoiceMeta,
    Demo: DiVoiceDemo,
    shortTitle: "Vox",
    category: "Voice Ribbon",
    surface: "dark",
    collection: "islands",
  },
] as const

export const LAB_DEMOS: readonly GalleryDemoEntry[] = [
  {
    meta: prSpineMeta,
    Demo: PrSpineDemo,
    shortTitle: "Spine",
    category: "Stacked PRs",
    surface: "light",
    collection: "lab",
  },
  {
    meta: prDeckMeta,
    Demo: PrDeckDemo,
    shortTitle: "Deck",
    category: "Stacked PRs",
    surface: "dark",
    collection: "lab",
  },
  {
    meta: prDagMeta,
    Demo: PrDagDemo,
    shortTitle: "DAG",
    category: "Stacked PRs",
    surface: "light",
    collection: "lab",
  },
  {
    meta: prDockMeta,
    Demo: PrDockDemo,
    shortTitle: "Bar",
    category: "Stacked PRs",
    surface: "dark",
    collection: "lab",
  },
  {
    meta: islandLiveMeta,
    Demo: IslandLiveDemo,
    shortTitle: "Live",
    category: "Dynamic Islands",
    surface: "light",
    collection: "lab",
    groupBreak: true,
  },
  {
    meta: islandNotchMeta,
    Demo: IslandNotchDemo,
    shortTitle: "Edge",
    category: "Dynamic Islands",
    surface: "dark",
    collection: "lab",
  },
  {
    meta: islandStreamMeta,
    Demo: IslandStreamDemo,
    shortTitle: "Stream",
    category: "Dynamic Islands",
    surface: "dark",
    collection: "lab",
  },
  {
    meta: hunkBuilderMeta,
    Demo: HunkBuilderDemo,
    shortTitle: "Hunks",
    category: "Tactile Dev Toys",
    surface: "light",
    collection: "lab",
    groupBreak: true,
  },
  {
    meta: reviewDeckMeta,
    Demo: ReviewDeckDemo,
    shortTitle: "Swipe",
    category: "Tactile Dev Toys",
    surface: "light",
    collection: "lab",
  },
  {
    meta: splitPanesMeta,
    Demo: SplitPanesDemo,
    shortTitle: "Split",
    category: "Tactile Dev Toys",
    surface: "dark",
    collection: "lab",
  },
  {
    meta: mergeZipperMeta,
    Demo: MergeZipperDemo,
    shortTitle: "Zip",
    category: "Tactile Dev Toys",
    surface: "dark",
    collection: "lab",
  },
  {
    meta: timeScrubMeta,
    Demo: TimeScrubDemo,
    shortTitle: "Scrub",
    category: "Tactile Dev Toys",
    surface: "light",
    collection: "lab",
  },
] as const

export const ARCHIVE_DEMOS: readonly GalleryDemoEntry[] = [
  {
    meta: canvasFlowMeta,
    Demo: CanvasFlowDemo,
    shortTitle: "Shader",
    category: "Spatial Canvas",
    surface: "dark",
    collection: "archive",
  },
  {
    meta: kineticTimelineMeta,
    Demo: KineticTimelineDemo,
    shortTitle: "Motion",
    category: "Motion Sequencer",
    surface: "dark",
    collection: "archive",
  },
  {
    meta: orbitalWheelMeta,
    Demo: OrbitalWheelDemo,
    shortTitle: "Orbital",
    category: "3D Tactile Deck",
    surface: "light",
    collection: "archive",
  },
  {
    meta: spatialGalleryMeta,
    Demo: SpatialGalleryDemo,
    shortTitle: "Floor",
    category: "2D Art Floor",
    surface: "light",
    collection: "archive",
  },
  {
    meta: liquidKanbanMeta,
    Demo: LiquidKanbanDemo,
    shortTitle: "Kanban",
    category: "Fluid Transfer",
    surface: "light",
    collection: "archive",
  },
  {
    meta: hyperSheetMeta,
    Demo: HyperSheetDemo,
    shortTitle: "Sheet",
    category: "Formula Matrix",
    surface: "dark",
    collection: "archive",
  },
  {
    meta: dockIslandMeta,
    Demo: DockIslandDemo,
    shortTitle: "Dock",
    category: "OS Surfaces",
    surface: "dark",
    collection: "archive",
  },
  {
    meta: codeTraceMeta,
    Demo: CodeTraceDemo,
    shortTitle: "Trace",
    category: "Trace Waterfall",
    surface: "dark",
    collection: "archive",
  },
  {
    meta: bentoStudioMeta,
    Demo: BentoStudioDemo,
    shortTitle: "Bento",
    category: "3D Bento Studio",
    surface: "light",
    collection: "archive",
  },
  {
    meta: agentTerminalMeta,
    Demo: AgentTerminalDemo,
    shortTitle: "Arena",
    category: "Live Bridge Race",
    surface: "dark",
    collection: "archive",
  },
  {
    meta: synthDeckMeta,
    Demo: SynthDeckApp,
    shortTitle: "Synth",
    category: "Hardware Lab",
    surface: "light",
    collection: "archive",
    isBonus: true,
  },
] as const

export const GALLERY_DEMOS: readonly GalleryDemoEntry[] = [
  ...VIRAL_DEMOS,
  ...AGENTIC_DEMOS,
  ...ISLANDS_DEMOS,
  ...LAB_DEMOS,
  ...ARCHIVE_DEMOS,
] as const

export function getCollectionDemos(
  collection: GalleryCollection
): readonly GalleryDemoEntry[] {
  if (collection === "viral") return VIRAL_DEMOS
  if (collection === "agentic") return AGENTIC_DEMOS
  if (collection === "islands") return ISLANDS_DEMOS
  if (collection === "lab") return LAB_DEMOS
  return ARCHIVE_DEMOS
}

export function resolveDemoId(raw?: string | null): string {
  if (!raw) return DEFAULT_DEMO_ID
  const normalized = raw.replace(/^#/, "").trim().toLowerCase()
  if (!normalized) return DEFAULT_DEMO_ID
  const match = GALLERY_DEMOS.find(
    (entry) =>
      entry.meta.id.toLowerCase() === normalized ||
      entry.meta.number.toLowerCase() === normalized
  )
  return match ? match.meta.id : DEFAULT_DEMO_ID
}

export function getGalleryDemo(id: string): GalleryDemoEntry {
  return (
    GALLERY_DEMOS.find((entry) => entry.meta.id === id) ?? GALLERY_DEMOS[0]
  )
}
