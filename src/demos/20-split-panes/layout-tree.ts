export type TabId = "app" | "terminal" | "preview" | "trace"

export type DropZone = "left" | "right" | "top" | "bottom" | "center"

export type SplitDirection = "horizontal" | "vertical"

export type PresetId = "single" | "two-col" | "debug-3"

export type GroupNode = {
  readonly type: "group"
  readonly id: string
  readonly tabs: readonly TabId[]
  readonly activeTab: TabId
}

export type SplitNode = {
  readonly type: "split"
  readonly id: string
  readonly direction: SplitDirection
  readonly ratio: number
  readonly first: LayoutNode
  readonly second: LayoutNode
}

export type LayoutNode = GroupNode | SplitNode

export type TabSpec = {
  readonly id: TabId
  readonly title: string
  readonly path: string
  readonly glyph: string
  readonly kind: string
}

export const MIN_SPLIT_RATIO = 0.2
export const MAX_SPLIT_RATIO = 0.8
export const EDGE_HIT_THRESHOLD = 0.28

export const TABS: readonly TabSpec[] = [
  {
    id: "app",
    title: "App.tsx",
    path: "src/workbench/App.tsx",
    glyph: "TS",
    kind: "Editor",
  },
  {
    id: "preview",
    title: "Preview",
    path: "localhost:5173 · Live Stage",
    glyph: "◫",
    kind: "Canvas",
  },
  {
    id: "terminal",
    title: "Terminal",
    path: "zsh · ~/neon-ui",
    glyph: ">_",
    kind: "Shell",
  },
  {
    id: "trace",
    title: "Agent Trace",
    path: "@ui-sdk/agent · bridge",
    glyph: "◈",
    kind: "Trace",
  },
] as const

export const TAB_BY_ID: Record<TabId, TabSpec> = {
  app: TABS[0],
  preview: TABS[1],
  terminal: TABS[2],
  trace: TABS[3],
}

export const ALL_TAB_IDS: readonly TabId[] = ["app", "preview", "terminal", "trace"]

export const DROP_ZONE_LABELS: Record<DropZone, string> = {
  left: "SPLIT LEFT",
  right: "SPLIT RIGHT",
  top: "SPLIT TOP",
  bottom: "SPLIT BOTTOM",
  center: "DOCK IN GROUP",
}

export const PRESET_LABELS: Record<PresetId, string> = {
  single: "Single",
  "two-col": "2-Col Review",
  "debug-3": "Debug 3-Pane",
}

export function isTabId(value: unknown): value is TabId {
  return (
    value === "app" ||
    value === "terminal" ||
    value === "preview" ||
    value === "trace"
  )
}

export function isDropZone(value: unknown): value is DropZone {
  return (
    value === "left" ||
    value === "right" ||
    value === "top" ||
    value === "bottom" ||
    value === "center"
  )
}

export function isPresetId(value: unknown): value is PresetId {
  return value === "single" || value === "two-col" || value === "debug-3"
}

export function resolveTabId(input: string): TabId | null {
  const normalized = input.trim().toLowerCase()
  if (isTabId(normalized)) return normalized
  const match = TABS.find(
    (tab) =>
      tab.title.toLowerCase() === normalized ||
      tab.kind.toLowerCase() === normalized
  )
  return match ? match.id : null
}

export function clampRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return 0.5
  const clamped = Math.min(MAX_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, ratio))
  return Math.round(clamped * 1000) / 1000
}

export function createPresetLayout(preset: PresetId): LayoutNode {
  if (preset === "single") {
    return {
      type: "group",
      id: "pane-main",
      tabs: ["app", "preview", "terminal", "trace"],
      activeTab: "app",
    }
  }
  if (preset === "debug-3") {
    return {
      type: "split",
      id: "split-main",
      direction: "horizontal",
      ratio: 0.54,
      first: {
        type: "group",
        id: "pane-code",
        tabs: ["app"],
        activeTab: "app",
      },
      second: {
        type: "split",
        id: "split-inspect",
        direction: "vertical",
        ratio: 0.58,
        first: {
          type: "group",
          id: "pane-preview",
          tabs: ["preview", "trace"],
          activeTab: "preview",
        },
        second: {
          type: "group",
          id: "pane-terminal",
          tabs: ["terminal"],
          activeTab: "terminal",
        },
      },
    }
  }
  return {
    type: "split",
    id: "split-root",
    direction: "horizontal",
    ratio: 0.56,
    first: {
      type: "group",
      id: "pane-editor",
      tabs: ["app", "trace"],
      activeTab: "app",
    },
    second: {
      type: "group",
      id: "pane-side",
      tabs: ["preview", "terminal"],
      activeTab: "preview",
    },
  }
}

export const INITIAL_LAYOUT: LayoutNode = createPresetLayout("two-col")

export function cloneLayout(node: LayoutNode): LayoutNode {
  if (node.type === "group") {
    return {
      type: "group",
      id: node.id,
      tabs: [...node.tabs],
      activeTab: node.activeTab,
    }
  }
  return {
    type: "split",
    id: node.id,
    direction: node.direction,
    ratio: clampRatio(node.ratio),
    first: cloneLayout(node.first),
    second: cloneLayout(node.second),
  }
}

export function isValidLayout(input: unknown): input is LayoutNode {
  if (!input || typeof input !== "object") return false
  const node = input as Partial<LayoutNode>
  if (node.type === "group") {
    return (
      typeof node.id === "string" &&
      Array.isArray(node.tabs) &&
      node.tabs.length > 0 &&
      node.tabs.every(isTabId) &&
      isTabId(node.activeTab) &&
      node.tabs.includes(node.activeTab)
    )
  }
  if (node.type === "split") {
    return (
      typeof node.id === "string" &&
      (node.direction === "horizontal" || node.direction === "vertical") &&
      typeof node.ratio === "number" &&
      Number.isFinite(node.ratio) &&
      isValidLayout(node.first) &&
      isValidLayout(node.second)
    )
  }
  return false
}

export function layoutsEqual(a: LayoutNode, b: LayoutNode): boolean {
  if (a === b) return true
  if (a.type !== b.type || a.id !== b.id) return false
  if (a.type === "group" && b.type === "group") {
    if (a.activeTab !== b.activeTab || a.tabs.length !== b.tabs.length) {
      return false
    }
    for (let i = 0; i < a.tabs.length; i += 1) {
      if (a.tabs[i] !== b.tabs[i]) return false
    }
    return true
  }
  if (a.type === "split" && b.type === "split") {
    return (
      a.direction === b.direction &&
      Math.abs(a.ratio - b.ratio) < 0.0005 &&
      layoutsEqual(a.first, b.first) &&
      layoutsEqual(a.second, b.second)
    )
  }
  return false
}

export function detectPreset(layout: LayoutNode): PresetId | "custom" {
  const presets: PresetId[] = ["single", "two-col", "debug-3"]
  for (const preset of presets) {
    if (layoutsEqual(layout, createPresetLayout(preset))) {
      return preset
    }
  }
  return "custom"
}

export function collectGroups(node: LayoutNode, out: GroupNode[] = []): GroupNode[] {
  if (node.type === "group") {
    out.push(node)
    return out
  }
  collectGroups(node.first, out)
  collectGroups(node.second, out)
  return out
}

export function collectSplits(node: LayoutNode, out: SplitNode[] = []): SplitNode[] {
  if (node.type === "group") return out
  out.push(node)
  collectSplits(node.first, out)
  collectSplits(node.second, out)
  return out
}

export function findGroup(node: LayoutNode, paneId: string): GroupNode | null {
  if (node.type === "group") {
    return node.id === paneId ? node : null
  }
  return findGroup(node.first, paneId) ?? findGroup(node.second, paneId)
}

export function findGroupByTab(node: LayoutNode, tabId: TabId): GroupNode | null {
  if (node.type === "group") {
    return node.tabs.includes(tabId) ? node : null
  }
  return findGroupByTab(node.first, tabId) ?? findGroupByTab(node.second, tabId)
}

export function findSplit(node: LayoutNode, splitId: string): SplitNode | null {
  if (node.type === "group") return null
  if (node.id === splitId) return node
  return findSplit(node.first, splitId) ?? findSplit(node.second, splitId)
}

export function countPanes(node: LayoutNode): number {
  if (node.type === "group") return 1
  return countPanes(node.first) + countPanes(node.second)
}

export function maxSplitDepth(node: LayoutNode): number {
  if (node.type === "group") return 0
  return 1 + Math.max(maxSplitDepth(node.first), maxSplitDepth(node.second))
}

function collectIds(node: LayoutNode, ids: Set<string>): void {
  ids.add(node.id)
  if (node.type === "split") {
    collectIds(node.first, ids)
    collectIds(node.second, ids)
  }
}

export function nextUniqueId(tree: LayoutNode, prefix: "pane" | "split"): string {
  const existing = new Set<string>()
  collectIds(tree, existing)
  let n = 1
  while (existing.has(`${prefix}-${n}`)) {
    n += 1
  }
  return `${prefix}-${n}`
}

export function pruneEmptyGroups(node: LayoutNode): LayoutNode | null {
  if (node.type === "group") {
    if (node.tabs.length === 0) return null
    const activeTab = node.tabs.includes(node.activeTab)
      ? node.activeTab
      : node.tabs[0]
    if (activeTab === node.activeTab) return node
    return { ...node, activeTab }
  }
  const first = pruneEmptyGroups(node.first)
  const second = pruneEmptyGroups(node.second)
  if (!first && !second) return null
  if (!first) return second
  if (!second) return first
  if (first === node.first && second === node.second) return node
  return { ...node, first, second }
}

export function focusTabInTree(tree: LayoutNode, tabId: TabId): LayoutNode {
  if (tree.type === "group") {
    if (!tree.tabs.includes(tabId) || tree.activeTab === tabId) return tree
    return { ...tree, activeTab: tabId }
  }
  const first = focusTabInTree(tree.first, tabId)
  const second = focusTabInTree(tree.second, tabId)
  if (first === tree.first && second === tree.second) return tree
  return { ...tree, first, second }
}

export function setSplitRatioInTree(
  tree: LayoutNode,
  splitId: string,
  ratio: number
): LayoutNode {
  const clamped = clampRatio(ratio)
  if (tree.type === "group") return tree
  if (tree.id === splitId) {
    if (Math.abs(tree.ratio - clamped) < 0.0005) return tree
    return { ...tree, ratio: clamped }
  }
  const first = setSplitRatioInTree(tree.first, splitId, clamped)
  const second = setSplitRatioInTree(tree.second, splitId, clamped)
  if (first === tree.first && second === tree.second) return tree
  return { ...tree, first, second }
}

export function canDockTab(
  tree: LayoutNode,
  tabId: TabId,
  targetPaneId: string,
  zone: DropZone
): boolean {
  const sourceGroup = findGroupByTab(tree, tabId)
  const targetGroup = findGroup(tree, targetPaneId)
  if (!sourceGroup || !targetGroup) return false
  if (sourceGroup.id === targetGroup.id) {
    if (zone === "center") return false
    if (sourceGroup.tabs.length <= 1) return false
  }
  return true
}

function removeTabFromGroup(node: LayoutNode, tabId: TabId): LayoutNode {
  if (node.type === "group") {
    if (!node.tabs.includes(tabId)) return node
    const idx = node.tabs.indexOf(tabId)
    const remaining = node.tabs.filter((t) => t !== tabId)
    const nextActive =
      remaining.length === 0
        ? node.activeTab
        : node.activeTab === tabId
          ? (remaining[Math.min(idx, remaining.length - 1)] ?? remaining[0])
          : node.activeTab
    return { ...node, tabs: remaining, activeTab: nextActive }
  }
  const first = removeTabFromGroup(node.first, tabId)
  const second = removeTabFromGroup(node.second, tabId)
  if (first === node.first && second === node.second) return node
  return { ...node, first, second }
}

function replaceGroup(
  node: LayoutNode,
  targetPaneId: string,
  build: (group: GroupNode) => LayoutNode
): LayoutNode {
  if (node.type === "group") {
    return node.id === targetPaneId ? build(node) : node
  }
  const first = replaceGroup(node.first, targetPaneId, build)
  const second = replaceGroup(node.second, targetPaneId, build)
  if (first === node.first && second === node.second) return node
  return { ...node, first, second }
}

export function dockTab(
  tree: LayoutNode,
  tabId: TabId,
  targetPaneId: string,
  zone: DropZone
): LayoutNode {
  if (!canDockTab(tree, tabId, targetPaneId, zone)) return tree

  const withoutTab = removeTabFromGroup(tree, tabId)

  let mutated: LayoutNode
  if (zone === "center") {
    mutated = replaceGroup(withoutTab, targetPaneId, (target) => ({
      ...target,
      tabs: target.tabs.includes(tabId) ? target.tabs : [...target.tabs, tabId],
      activeTab: tabId,
    }))
  } else {
    const direction: SplitDirection =
      zone === "left" || zone === "right" ? "horizontal" : "vertical"
    const newGroup: GroupNode = {
      type: "group",
      id: nextUniqueId(tree, "pane"),
      tabs: [tabId],
      activeTab: tabId,
    }
    const splitId = nextUniqueId(tree, "split")
    const placeFirst = zone === "left" || zone === "top"

    mutated = replaceGroup(withoutTab, targetPaneId, (target) => ({
      type: "split",
      id: splitId,
      direction,
      ratio: 0.5,
      first: placeFirst ? newGroup : target,
      second: placeFirst ? target : newGroup,
    }))
  }

  return pruneEmptyGroups(mutated) ?? tree
}

export function hitTestDropZone(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRectReadOnly, "left" | "top" | "width" | "height">
): DropZone | null {
  if (rect.width <= 0 || rect.height <= 0) return null
  const nx = (clientX - rect.left) / rect.width
  const ny = (clientY - rect.top) / rect.height
  if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null

  const dLeft = nx
  const dRight = 1 - nx
  const dTop = ny
  const dBottom = 1 - ny
  const minEdge = Math.min(dLeft, dRight, dTop, dBottom)

  if (minEdge <= EDGE_HIT_THRESHOLD) {
    if (minEdge === dLeft) return "left"
    if (minEdge === dRight) return "right"
    if (minEdge === dTop) return "top"
    return "bottom"
  }
  return "center"
}

export type BlueprintRect = {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly activeTab: TabId
  readonly tabCount: number
}

export function computeBlueprintRects(
  node: LayoutNode,
  x = 4,
  y = 4,
  width = 232,
  height = 124,
  gap = 4,
  out: BlueprintRect[] = []
): BlueprintRect[] {
  if (node.type === "group") {
    out.push({
      id: node.id,
      x,
      y,
      width: Math.max(8, width),
      height: Math.max(8, height),
      activeTab: node.activeTab,
      tabCount: node.tabs.length,
    })
    return out
  }
  if (node.direction === "horizontal") {
    const usable = Math.max(16, width - gap)
    const firstW = usable * node.ratio
    const secondW = usable - firstW
    computeBlueprintRects(node.first, x, y, firstW, height, gap, out)
    computeBlueprintRects(
      node.second,
      x + firstW + gap,
      y,
      secondW,
      height,
      gap,
      out
    )
    return out
  }
  const usable = Math.max(16, height - gap)
  const firstH = usable * node.ratio
  const secondH = usable - firstH
  computeBlueprintRects(node.first, x, y, width, firstH, gap, out)
  computeBlueprintRects(
    node.second,
    x,
    y + firstH + gap,
    width,
    secondH,
    gap,
    out
  )
  return out
}
