"use client"

import { useLayoutEffect, useRef } from "react"
import {
  SPECIMEN_CARDS,
  type ControlLabel,
  type DesignTokens,
  type SpecimenCardSpec,
  type TokenAuthor,
} from "./data"

export type RewindBanner = {
  readonly kind: "rewind" | "agent" | "human" | "neutral"
  readonly message: string
}

type SpecimenCanvasProps = {
  readonly tokens: DesignTokens
  readonly authors: Record<ControlLabel, TokenAuthor>
  readonly banner: RewindBanner | null
  readonly pulsingRewind: boolean
}

function SpecimenArtwork({ id }: { readonly id: SpecimenCardSpec["id"] }) {
  if (id === "pavilion") {
    return (
      <svg
        className="su-card-svg"
        viewBox="0 0 180 96"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="14"
          y="14"
          width="152"
          height="68"
          rx="2"
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="1"
        />
        <line
          x1="14"
          y1="48"
          x2="166"
          y2="48"
          stroke="currentColor"
          strokeOpacity="0.16"
          strokeDasharray="3 3"
        />
        <line
          x1="64"
          y1="14"
          x2="64"
          y2="82"
          stroke="currentColor"
          strokeOpacity="0.16"
        />
        <line
          x1="116"
          y1="14"
          x2="116"
          y2="82"
          stroke="currentColor"
          strokeOpacity="0.16"
        />
        <rect
          x="28"
          y="26"
          width="76"
          height="16"
          className="su-svg-accent-fill"
        />
        <rect
          x="76"
          y="54"
          width="76"
          height="16"
          fill="currentColor"
          fillOpacity="0.82"
        />
        <circle cx="144" cy="34" r="7" className="su-svg-accent-stroke" strokeWidth="2" />
      </svg>
    )
  }

  if (id === "monolith") {
    return (
      <svg
        className="su-card-svg"
        viewBox="0 0 180 96"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="90"
          cy="48"
          r="34"
          stroke="currentColor"
          strokeOpacity="0.18"
          strokeWidth="1"
        />
        <circle
          cx="90"
          cy="48"
          r="24"
          stroke="currentColor"
          strokeOpacity="0.32"
          strokeWidth="1.2"
          strokeDasharray="2 3"
        />
        <circle
          cx="90"
          cy="48"
          r="14"
          className="su-svg-accent-stroke"
          strokeWidth="2"
        />
        <circle cx="90" cy="48" r="5" className="su-svg-accent-fill" />
        <line
          x1="24"
          y1="48"
          x2="48"
          y2="48"
          stroke="currentColor"
          strokeOpacity="0.35"
        />
        <line
          x1="132"
          y1="48"
          x2="156"
          y2="48"
          stroke="currentColor"
          strokeOpacity="0.35"
        />
        <rect
          x="24"
          y="22"
          width="16"
          height="4"
          fill="currentColor"
          fillOpacity="0.38"
        />
        <rect
          x="140"
          y="70"
          width="16"
          height="4"
          className="su-svg-accent-fill"
        />
      </svg>
    )
  }

  return (
    <svg
      className="su-card-svg"
      viewBox="0 0 180 96"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="22"
        y="16"
        width="56"
        height="64"
        fill="currentColor"
        fillOpacity="0.08"
        stroke="currentColor"
        strokeOpacity="0.24"
      />
      <rect
        x="86"
        y="16"
        width="72"
        height="34"
        className="su-svg-accent-fill"
      />
      <rect
        x="86"
        y="56"
        width="33"
        height="24"
        fill="currentColor"
        fillOpacity="0.82"
      />
      <rect
        x="125"
        y="56"
        width="33"
        height="24"
        stroke="currentColor"
        strokeOpacity="0.36"
      />
      <path
        d="M32 68 L68 28"
        className="su-svg-accent-stroke"
        strokeWidth="1.8"
      />
    </svg>
  )
}

export function SpecimenCanvas({
  tokens,
  authors,
  banner,
  pulsingRewind,
}: SpecimenCanvasProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null)

  useLayoutEffect(() => {
    const el = sheetRef.current
    if (!el) return
    el.style.setProperty("--su-headline-size", `${tokens.headlineScale}px`)
    el.style.setProperty("--su-card-radius", `${tokens.cornerRadius}px`)
  }, [tokens.headlineScale, tokens.cornerRadius])

  const theme = tokens.surfaceDark ? "obsidian" : "paper"

  return (
    <section
      className="su-canvas-tray"
      aria-label="Live design token specimen preview"
      data-agent-hidden=""
    >
      <div
        ref={sheetRef}
        className="su-specimen-sheet"
        data-theme={theme}
        data-accent={tokens.signalAccent}
        data-columns={tokens.gridColumns}
        data-scale={tokens.headlineScale}
        data-radius={tokens.cornerRadius}
        data-rewinding={pulsingRewind ? "true" : undefined}
      >
        <div className="su-specimen-topbar">
          <div className="su-specimen-folio">
            <span className="su-specimen-dot" aria-hidden="true" />
            <span>MONOGRAPH 049 · ZÜRICH</span>
          </div>

          <div className="su-token-readout" aria-label="Active design tokens">
            <span className="su-readout-chip" data-author={authors["Headline Scale"]}>
              {tokens.headlineScale}px
            </span>
            <span className="su-readout-chip" data-author={authors["Corner Radius"]}>
              R{tokens.cornerRadius}
            </span>
            <span className="su-readout-chip" data-author={authors["Grid Columns"]}>
              {tokens.gridColumns} COL
            </span>
            <span className="su-readout-chip" data-author={authors["Surface Theme"]}>
              {tokens.surfaceDark ? "OBSIDIAN" : "PAPER"}
            </span>
            <span className="su-readout-chip" data-author={authors["Signal Accent"]}>
              {tokens.signalAccent.toUpperCase()}
            </span>
          </div>
        </div>

        <header className="su-specimen-hero">
          <div className="su-specimen-hero-copy">
            <p className="su-specimen-kicker">
              EDITION IV · ARCHITECTURAL SYSTEM
            </p>
            <h2 className="su-specimen-headline">
              Form Follows Provenance
            </h2>
          </div>

          <div className="su-specimen-hero-aside">
            <span className="su-accent-swatch" aria-hidden="true" />
            <span className="su-specimen-meta-text">
              Live CSS tokens bound directly to{" "}
              <code className="su-inline-code">createHistory</code>
            </span>
          </div>
        </header>

        <div className="su-specimen-grid">
          {SPECIMEN_CARDS.map((card) => (
            <article key={card.id} className="su-specimen-card">
              <div className="su-card-visual">
                <SpecimenArtwork id={card.id} />
                <span className="su-card-plate">{card.plate}</span>
              </div>
              <div className="su-card-body">
                <div className="su-card-head">
                  <h3 className="su-card-title">{card.title}</h3>
                  <span className="su-card-metric">{card.metric}</span>
                </div>
                <p className="su-card-caption">{card.caption}</p>
                <div className="su-card-foot">
                  <span className="su-card-tag">{card.tag}</span>
                  <span className="su-card-corner-readout">
                    r={tokens.cornerRadius}px
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>

        {banner && (
          <div
            className="su-specimen-banner"
            data-kind={banner.kind}
            role="status"
            aria-live="polite"
          >
            <span className="su-banner-dot" aria-hidden="true" />
            <span>{banner.message}</span>
          </div>
        )}
      </div>
    </section>
  )
}
