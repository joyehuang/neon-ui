import { useId } from "react"
import type { ExhibitAccent } from "./exhibits"

type ArtworkProps = {
  id: string
  accent: ExhibitAccent
}

export function ExhibitArtwork({ id, accent }: ArtworkProps) {
  const uid = useId().replace(/:/g, "")
  const paperGradId = `sg-paper-${id}-${uid}`
  const washGradId = `sg-wash-${id}-${uid}`

  return (
    <div className="sg-artwork" data-accent={accent} aria-hidden="true">
      <svg viewBox="0 0 240 124" className="sg-artwork-svg" focusable="false">
        <defs>
          <linearGradient id={paperGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#faf8f3" />
            <stop offset="100%" stopColor="#f1ede3" />
          </linearGradient>
          <radialGradient id={washGradId} cx="32%" cy="28%" r="74%">
            <stop offset="0%" stopColor="var(--sg-card-accent)" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#f5f3ec" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="240" height="124" fill={`url(#${paperGradId})`} />
        <rect width="240" height="124" fill={`url(#${washGradId})`} />

        {id === "chromolith" && (
          <g>
            <rect x="28" y="18" width="54" height="88" fill="#166534" />
            <rect x="94" y="34" width="38" height="72" fill="#111111" />
            <rect x="144" y="18" width="68" height="32" fill="#b45309" />
            <circle cx="178" cy="80" r="24" fill="#c84b31" />
            <line x1="16" y1="62" x2="224" y2="62" stroke="#111111" strokeWidth="1.2" />
            <circle cx="94" cy="62" r="4" fill="#faf8f3" stroke="#111111" strokeWidth="1.5" />
          </g>
        )}

        {id === "lumen-strata" && (
          <g>
            <circle cx="168" cy="40" r="24" fill="#b45309" />
            {[0, 1, 2, 3, 4, 5, 6].map((i) => {
              const y = 30 + i * 13
              return (
                <path
                  key={i}
                  d={`M 14 ${y} Q 68 ${y - 16 + i * 2} 122 ${y} T 226 ${y}`}
                  fill="none"
                  stroke={i === 2 ? "#c84b31" : "#111111"}
                  strokeWidth={i === 2 ? 2.4 : 1.15}
                  strokeOpacity={i === 2 ? 0.95 : 0.72}
                />
              )
            })}
          </g>
        )}

        {id === "torus-echo" && (
          <g fill="none">
            <rect x="22" y="16" width="196" height="92" stroke="#111111" strokeOpacity="0.16" strokeWidth="1" />
            {[16, 28, 40, 52, 64].map((r, i) => (
              <ellipse
                key={r}
                cx={112 + (i - 2) * 8}
                cy="62"
                rx={r * 1.25}
                ry={r * 0.68}
                stroke={i === 2 ? "#1d4ed8" : "#111111"}
                strokeWidth={i === 2 ? 2.6 : 1.2}
                strokeOpacity={i === 2 ? 1 : 0.75}
              />
            ))}
            <circle cx="112" cy="62" r="10" fill="#1d4ed8" />
            <line x1="112" y1="10" x2="112" y2="114" stroke="#111111" strokeOpacity="0.35" strokeDasharray="2 3" />
          </g>
        )}

        {id === "helios-meridian" && (
          <g>
            <path d="M 120 18 A 44 44 0 0 1 120 106 Z" fill="#c84b31" />
            <path d="M 120 18 A 44 44 0 0 0 76 62 L 120 62 Z" fill="#b45309" />
            <circle cx="120" cy="62" r="44" fill="none" stroke="#111111" strokeWidth="1.5" />
            <ellipse cx="120" cy="62" rx="76" ry="20" fill="none" stroke="#111111" strokeWidth="1.15" transform="rotate(-18 120 62)" />
            <line x1="24" y1="62" x2="216" y2="62" stroke="#111111" strokeWidth="1" />
            <circle cx="120" cy="62" r="5" fill="#111111" />
          </g>
        )}

        {id === "obsidian-loom" && (
          <g>
            {[28, 56, 84, 112, 140, 168, 196].map((x) => (
              <line key={x} x1={x} y1="12" x2={x} y2="112" stroke="#111111" strokeOpacity="0.18" strokeWidth="1" />
            ))}
            {[24, 48, 72, 96].map((y) => (
              <line key={y} x1="18" y1={y} x2="222" y2={y} stroke="#111111" strokeOpacity="0.18" strokeWidth="1" />
            ))}
            <polygon points="112,16 172,62 112,108 52,62" fill="#111111" />
            <polygon points="112,34 148,62 112,90 76,62" fill="#faf8f3" />
            <rect x="160" y="24" width="24" height="24" fill="#c84b31" />
          </g>
        )}

        {id === "iris-caustics" && (
          <g fill="none">
            <line x1="78" y1="12" x2="78" y2="112" stroke="#111111" strokeOpacity="0.2" strokeWidth="1" />
            <line x1="162" y1="12" x2="162" y2="112" stroke="#111111" strokeOpacity="0.2" strokeWidth="1" />
            <path d="M 16 98 C 62 14, 110 110, 162 24 C 186 10, 208 42, 226 88" stroke="#1d4ed8" strokeWidth="4.2" />
            <path d="M 16 74 C 72 28, 128 98, 182 28 C 202 18, 214 58, 226 68" stroke="#111111" strokeWidth="1.4" />
            <path d="M 24 108 C 90 48, 134 22, 216 98" stroke="#166534" strokeWidth="1.5" />
            <circle cx="78" cy="58" r="6" fill="#1d4ed8" />
            <circle cx="162" cy="24" r="5" fill="#111111" />
          </g>
        )}

        {id === "vesper-orbit" && (
          <g>
            <circle cx="120" cy="62" r="46" fill="none" stroke="#111111" strokeOpacity="0.32" strokeDasharray="3 3" />
            <circle cx="120" cy="62" r="28" fill="none" stroke="#111111" strokeWidth="1.4" />
            <line x1="42" y1="62" x2="198" y2="62" stroke="#111111" strokeOpacity="0.25" />
            <line x1="120" y1="10" x2="120" y2="114" stroke="#111111" strokeOpacity="0.25" />
            <circle cx="120" cy="62" r="11" fill="#b45309" />
            <circle cx="152" cy="36" r="7" fill="#111111" />
            <circle cx="78" cy="84" r="5.5" fill="#166534" />
          </g>
        )}

        {id === "aether-tessellation" && (
          <g>
            {[
              { pts: "48,32 78,16 108,32 108,64 78,80 48,64", fill: "#166534", opacity: 0.9 },
              { pts: "108,32 138,16 168,32 168,64 138,80 108,64", fill: "#faf8f3", opacity: 1 },
              { pts: "78,56 108,40 138,56 138,88 108,104 78,88", fill: "#c84b31", opacity: 0.94 },
              { pts: "138,56 168,40 198,56 198,88 168,104 138,88", fill: "#111111", opacity: 0.88 },
            ].map((tile) => (
              <polygon
                key={tile.pts}
                points={tile.pts}
                fill={tile.fill}
                fillOpacity={tile.opacity}
                stroke="#111111"
                strokeWidth="1.25"
              />
            ))}
          </g>
        )}
      </svg>
    </div>
  )
}
