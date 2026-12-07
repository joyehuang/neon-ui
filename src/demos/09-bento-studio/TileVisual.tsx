import type { AuraTelemetry, BentoTileId } from "./bento-data"

type TileVisualProps = {
  id: BentoTileId
  aura: AuraTelemetry
  efficiency: number
  selectedCount: number
  coord: string
}

const MATRIX_DOTS = Array.from({ length: 12 }, (_, idx) => idx)
const WAVE_BARS = [30, 58, 86, 48, 96, 72, 42, 88, 60, 94, 68, 38, 76, 50]

export function TileVisual({
  id,
  aura,
  efficiency,
  selectedCount,
  coord,
}: TileVisualProps) {
  if (id === "aurora") {
    return (
      <div className="bento-viz bento-viz-aurora" aria-hidden="true">
        <div className="bento-slab-field">
          <span className="bento-slab-wash bento-slab-a" />
          <span className="bento-slab-wash bento-slab-b" />
        </div>
        <div className="bento-aurora-top">
          <span className="bento-specimen-stamp">
            {aura.inSrgb ? "sRGB" : aura.inP3 ? "DISPLAY-P3" : "EXTENDED"}
          </span>
          <span className="bento-specimen-stamp">
            L {aura.lightness.toFixed(2)} · C {aura.chroma.toFixed(3)}
          </span>
        </div>
        <div className="bento-aurora-hero">
          <span className="bento-serif-figure">{aura.hue}°</span>
          <span className="bento-slab-hex">{aura.srgbHex}</span>
        </div>
      </div>
    )
  }

  if (id === "spotlight") {
    return (
      <div className="bento-viz bento-viz-spotlight" aria-hidden="true">
        <span className="bento-beam-sweep" />
        <span className="bento-beam-axis" />
        <div className="bento-beam-inner">
          <div className="bento-beam-copy">
            <span className="bento-beam-kicker">ATOMIC STAGE</span>
            <span className="bento-beam-numeral">{aura.srgbHex}</span>
          </div>
          <span className="bento-beam-swatch" />
        </div>
      </div>
    )
  }

  if (id === "kinetic-ring") {
    const radius = 34
    const circumference = 2 * Math.PI * radius
    const dashOffset = circumference * (1 - efficiency / 100)
    return (
      <div className="bento-viz bento-viz-ring" aria-hidden="true">
        <svg className="bento-ring-svg" viewBox="0 0 92 92">
          <circle className="bento-ring-dial" cx="46" cy="46" r="42" />
          <circle className="bento-ring-track" cx="46" cy="46" r={radius} />
          <circle
            className="bento-ring-progress"
            cx="46"
            cy="46"
            r={radius}
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="bento-ring-readout">
          <span className="bento-ring-value">{efficiency}%</span>
          <span className="bento-ring-label">PACK</span>
        </div>
      </div>
    )
  }

  if (id === "pulse-wave") {
    return (
      <div className="bento-viz bento-viz-wave" aria-hidden="true">
        <div className="bento-wave-bars">
          {WAVE_BARS.map((height, idx) => (
            <span
              key={idx}
              className="bento-wave-bar"
              data-peak={height >= 85 ? "" : undefined}
              data-level={height > 80 ? "high" : height > 55 ? "mid" : "low"}
              data-delay={String(idx % 6)}
            />
          ))}
        </div>
        <span className="bento-wave-caption">
          {selectedCount > 0 ? `${selectedCount} LOCKED` : "HARMONIC"}
        </span>
      </div>
    )
  }

  if (id === "tilt-badge") {
    return (
      <div className="bento-viz bento-viz-tilt" aria-hidden="true">
        <div className="bento-plaque">
          <div className="bento-plaque-left">
            <span className="bento-plaque-serif">P3</span>
            <span className="bento-plaque-dot" />
          </div>
          <div className="bento-plaque-right">
            <span className="bento-plaque-kicker">PERCEPTUAL</span>
            <span className="bento-plaque-meta">OKLCH · {coord}</span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="bento-viz bento-viz-matrix" aria-hidden="true">
      <div className="bento-dot-lattice">
        {MATRIX_DOTS.map((dot) => (
          <span
            key={dot}
            className="bento-dot-node"
            data-active={dot % 3 === 0 || dot === 5 ? "" : undefined}
            data-pulse={String(dot % 4)}
          />
        ))}
      </div>
      <span className="bento-matrix-coord">GRID {coord}</span>
    </div>
  )
}
