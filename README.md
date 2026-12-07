# neon-ui

Interactive interface specimens built with `@ui-sdk/core`, `@ui-sdk/react`, React 19, TypeScript, and Vite.

Includes **57 interactive demos** in [`src/demos/`](src/demos), a standalone Wave Studio entry point ([`wave.html`](wave.html)), and showcase promo videos in [`promo-videos/`](promo-videos).

## Getting Started

```bash
pnpm install
pnpm dev
```

Open the gallery at `http://localhost:5173`, or visit `/wave.html` (or `/?standalone=wave`) for the standalone Wave Studio view.

## Scripts

- `pnpm dev` — Start the Vite development server
- `pnpm build` — Type-check with `tsc -b` and build for production
- `pnpm preview` — Preview the production build locally
- `pnpm typecheck` — Run TypeScript type-checking
- `pnpm test` — Run the Vitest test suite

## Project Structure

- [`src/App.tsx`](src/App.tsx) & [`src/GalleryShell.tsx`](src/GalleryShell.tsx) — Gallery shell and routing
- [`src/gallery-registry.ts`](src/gallery-registry.ts) — Registry of all 57 interface demos
- [`src/demos/`](src/demos) — Individual interactive interface specimens (`01-canvas-flow` through `57-agent-zero-to-rtl`)
- [`src/components/`](src/components) & [`src/primitives/`](src/primitives) — Shared UI components and primitives
- [`promo-videos/`](promo-videos) — Showcase videos, capture scripts, and demo footage
