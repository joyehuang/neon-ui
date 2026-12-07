export type BranchId = "feat/island-kit" | "fix/drag-capture" | "main"

export type GitCommit = {
  readonly id: string
  readonly sha: string
  readonly message: string
  readonly author: string
  readonly timeAgo: string
  readonly additions: number
  readonly deletions: number
  readonly files: number
}

export type BranchSpec = {
  readonly id: BranchId
  readonly label: string
  readonly shortLabel: string
  readonly baseSha: string
  readonly protected?: boolean
  readonly commits: readonly GitCommit[]
  readonly squashedCommit: GitCommit | null
}

export type BranchGitState = {
  readonly squashed: boolean
  readonly pushed: boolean
  readonly pushedAt: string | null
}

export type GitRepoSnapshot = Record<BranchId, BranchGitState>

export const BRANCH_LIST: readonly BranchSpec[] = [
  {
    id: "feat/island-kit",
    label: "feat/island-kit",
    shortLabel: "island-kit",
    baseSha: "7c0b55",
    commits: [
      {
        id: "c1",
        sha: "a4f9c1",
        message: "wip: morph curve",
        author: "joye",
        timeAgo: "14m",
        additions: 64,
        deletions: 12,
        files: 2,
      },
      {
        id: "c2",
        sha: "b2e08d",
        message: "fix: thumb inset",
        author: "joye",
        timeAgo: "7m",
        additions: 41,
        deletions: 19,
        files: 1,
      },
      {
        id: "c3",
        sha: "c91f44",
        message: "polish: tests",
        author: "joye",
        timeAgo: "2m",
        additions: 37,
        deletions: 7,
        files: 2,
      },
    ],
    squashedCommit: {
      id: "sq-island-kit",
      sha: "e8c401",
      message: "feat: dynamic island kit",
      author: "joye",
      timeAgo: "just now",
      additions: 142,
      deletions: 38,
      files: 4,
    },
  },
  {
    id: "fix/drag-capture",
    label: "fix/drag-capture",
    shortLabel: "drag-capture",
    baseSha: "7c0b55",
    commits: [
      {
        id: "d1",
        sha: "d72a10",
        message: "wip: pointer lock",
        author: "joye",
        timeAgo: "32m",
        additions: 53,
        deletions: 9,
        files: 1,
      },
      {
        id: "d2",
        sha: "e14b9f",
        message: "fix: lost capture",
        author: "joye",
        timeAgo: "18m",
        additions: 28,
        deletions: 11,
        files: 2,
      },
      {
        id: "d3",
        sha: "f39c02",
        message: "test: rapid fling",
        author: "joye",
        timeAgo: "6m",
        additions: 49,
        deletions: 4,
        files: 1,
      },
    ],
    squashedCommit: {
      id: "sq-drag-capture",
      sha: "9a4e72",
      message: "fix: resilient drag capture",
      author: "joye",
      timeAgo: "just now",
      additions: 130,
      deletions: 24,
      files: 3,
    },
  },
  {
    id: "main",
    label: "main",
    shortLabel: "main",
    baseSha: "7c0b55",
    protected: true,
    commits: [
      {
        id: "m1",
        sha: "7c0b55",
        message: "chore: release v2.4.0",
        author: "release-bot",
        timeAgo: "2h",
        additions: 12,
        deletions: 4,
        files: 2,
      },
    ],
    squashedCommit: null,
  },
] as const

export const DEFAULT_BRANCH: BranchId = "feat/island-kit"

export function createInitialRepo(): GitRepoSnapshot {
  return {
    "feat/island-kit": { squashed: false, pushed: false, pushedAt: null },
    "fix/drag-capture": { squashed: false, pushed: false, pushedAt: null },
    main: { squashed: false, pushed: false, pushedAt: null },
  }
}

export function cloneRepo(repo: GitRepoSnapshot): GitRepoSnapshot {
  return {
    "feat/island-kit": { ...repo["feat/island-kit"] },
    "fix/drag-capture": { ...repo["fix/drag-capture"] },
    main: { ...repo.main },
  }
}

export function getBranchSpec(id: BranchId): BranchSpec {
  return BRANCH_LIST.find((item) => item.id === id) ?? BRANCH_LIST[0]
}

export const PLAY_DEMO_STEPS = [
  "1/5 · Compact Branch Pill",
  "2/5 · Expand Commits",
  "3/5 · Compressing 3 → 1 SHA",
  "4/5 · Switch to main",
  "5/5 · Switch Back & Collapse",
] as const

export type ConsoleKeySpec = {
  readonly code: string
  readonly label: string
  readonly sublabel: string
  readonly ariaLabel: string
  readonly action: "toggle-expand" | "squash" | "undo" | "cycle-branch" | "agent-mission"
  readonly tone: "neutral" | "orange" | "emerald"
}

export const CONSOLE_KEYS: readonly ConsoleKeySpec[] = [
  {
    code: "01",
    label: "Morph Island",
    sublabel: "268×44 ↔ 476×264",
    ariaLabel: "Morph Dynamic Island",
    action: "toggle-expand",
    tone: "neutral",
  },
  {
    code: "02",
    label: "Squash 3→1",
    sublabel: "magnetic fuse",
    ariaLabel: "Trigger Animated Commit Squash",
    action: "squash",
    tone: "orange",
  },
  {
    code: "03",
    label: "Undo Squash",
    sublabel: "createUndoStack",
    ariaLabel: "Undo Last Commit Squash",
    action: "undo",
    tone: "neutral",
  },
  {
    code: "04",
    label: "Cycle Branch",
    sublabel: "island → drag → main",
    ariaLabel: "Cycle Active Git Branch",
    action: "cycle-branch",
    tone: "neutral",
  },
  {
    code: "05",
    label: "Agent: Squash & Push",
    sublabel: "act() + confirm gate",
    ariaLabel: "Run Agent Squash and Push Mission",
    action: "agent-mission",
    tone: "emerald",
  },
] as const
