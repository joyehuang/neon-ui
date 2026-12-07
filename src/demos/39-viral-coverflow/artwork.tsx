import type { AlbumId, VinylAlbum } from "./data"

export function AlbumSleeveArt({
  album,
  className,
}: {
  readonly album: VinylAlbum
  readonly className?: string
}) {
  return (
    <svg
      viewBox="0 0 240 240"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <SleeveGeometry id={album.id} album={album} />
    </svg>
  )
}

function SleeveGeometry({
  id,
  album,
}: {
  readonly id: AlbumId
  readonly album: VinylAlbum
}) {
  switch (id) {
    case "takt-modul":
      return (
        <>
          <rect width="240" height="240" fill="#141416" />
          <g stroke="#2c2c2e" strokeWidth="1">
            <line x1="40" y1="0" x2="40" y2="240" />
            <line x1="80" y1="0" x2="80" y2="240" />
            <line x1="120" y1="0" x2="120" y2="240" />
            <line x1="160" y1="0" x2="160" y2="240" />
            <line x1="200" y1="0" x2="200" y2="240" />
            <line x1="0" y1="40" x2="240" y2="40" />
            <line x1="0" y1="120" x2="240" y2="120" />
            <line x1="0" y1="200" x2="240" y2="200" />
          </g>
          <circle cx="120" cy="120" r="82" fill="none" stroke="#f5f4f0" strokeWidth="2.5" />
          <circle cx="120" cy="120" r="56" fill="none" stroke="#71717a" strokeWidth="1.2" />
          <circle cx="120" cy="120" r="30" fill="#f5f4f0" />
          <polygon points="34,206 168,26 206,26 72,206" fill="#ff4d00" opacity="0.95" />
          <circle cx="120" cy="120" r="11" fill="#141416" />
          <rect x="18" y="18" width="22" height="5" fill="#f5f4f0" />
          <text
            x="18"
            y="224"
            fill="#f5f4f0"
            fontFamily="var(--ui-font-mono, monospace)"
            fontSize="9"
            letterSpacing="1.6"
          >
            {album.catalogCode} · 124 BPM
          </text>
          <text
            x="222"
            y="30"
            textAnchor="end"
            fill="#d4d4d8"
            fontFamily="var(--ui-font-mono, monospace)"
            fontSize="8.5"
            letterSpacing="1.2"
          >
            33⅓
          </text>
        </>
      )

    case "helvetia-phase":
      return (
        <>
          <rect width="240" height="240" fill="#ece9e0" />
          <g stroke="#cfc9bc" strokeWidth="1">
            <line x1="24" y1="48" x2="216" y2="48" />
            <line x1="24" y1="96" x2="216" y2="96" />
            <line x1="24" y1="144" x2="216" y2="144" />
            <line x1="24" y1="192" x2="216" y2="192" />
          </g>
          <path d="M 44 144 A 64 64 0 0 1 172 144 Z" fill="#111111" />
          <path d="M 68 144 A 64 64 0 0 0 196 144 Z" fill="#e03e1a" />
          <circle cx="120" cy="144" r="24" fill="#ece9e0" />
          <circle cx="120" cy="144" r="9" fill="#111111" />
          <rect x="24" y="20" width="54" height="6" fill="#111111" />
          <text
            x="24"
            y="222"
            fill="#111111"
            fontFamily="var(--ui-font-mono, monospace)"
            fontSize="9"
            fontWeight="600"
            letterSpacing="1.5"
          >
            {album.catalogCode} · BASLER
          </text>
          <text
            x="216"
            y="30"
            textAnchor="end"
            fill="#44403c"
            fontFamily="var(--ui-font-mono, monospace)"
            fontSize="8.5"
            letterSpacing="1.2"
          >
            GRID 78
          </text>
        </>
      )

    case "nullpunkt":
      return (
        <>
          <rect width="240" height="240" fill="#0d0d0f" />
          <circle cx="120" cy="120" r="92" fill="none" stroke="#27272a" strokeWidth="1" />
          <circle cx="120" cy="120" r="74" fill="none" stroke="#3f3f46" strokeWidth="1.2" />
          <circle cx="120" cy="120" r="56" fill="none" stroke="#71717a" strokeWidth="1.5" />
          <circle cx="120" cy="120" r="38" fill="none" stroke="#d4d4d8" strokeWidth="1.8" />
          <circle cx="120" cy="120" r="18" fill="none" stroke="#fafafa" strokeWidth="2.4" />
          <line x1="120" y1="16" x2="120" y2="224" stroke="#fafafa" strokeWidth="0.9" opacity="0.45" />
          <line x1="16" y1="120" x2="224" y2="120" stroke="#fafafa" strokeWidth="0.9" opacity="0.45" />
          <circle cx="120" cy="120" r="5" fill="#fafafa" />
          <rect x="115" y="24" width="10" height="3" fill="#fafafa" />
          <rect x="115" y="213" width="10" height="3" fill="#fafafa" />
          <rect x="24" y="115" width="3" height="10" fill="#fafafa" />
          <rect x="213" y="115" width="3" height="10" fill="#fafafa" />
          <text
            x="18"
            y="28"
            fill="#e4e4e7"
            fontFamily="var(--ui-font-mono, monospace)"
            fontSize="8.5"
            letterSpacing="1.5"
          >
            0.00 dB
          </text>
          <text
            x="222"
            y="224"
            textAnchor="end"
            fill="#a1a1aa"
            fontFamily="var(--ui-font-mono, monospace)"
            fontSize="8.5"
            letterSpacing="1.4"
          >
            {album.catalogCode}
          </text>
        </>
      )

    case "klangwerk-iv":
      return (
        <>
          <rect width="240" height="240" fill="#151311" />
          <path d="M 18 202 A 102 102 0 0 1 222 202" fill="none" stroke="#78350f" strokeWidth="14" />
          <path d="M 38 202 A 82 82 0 0 1 202 202" fill="none" stroke="#b45309" strokeWidth="14" />
          <path d="M 58 202 A 62 62 0 0 1 182 202" fill="none" stroke="#d97706" strokeWidth="14" />
          <path d="M 78 202 A 42 42 0 0 1 162 202" fill="none" stroke="#f59e0b" strokeWidth="14" />
          <path d="M 98 202 A 22 22 0 0 1 142 202 Z" fill="#f3d5a5" />
          <line x1="18" y1="202" x2="222" y2="202" stroke="#f3d5a5" strokeWidth="1.5" />
          <rect x="18" y="20" width="36" height="6" fill="#f59e0b" />
          <rect x="60" y="20" width="12" height="6" fill="#f3d5a5" />
          <text
            x="18"
            y="44"
            fill="#f3d5a5"
            fontFamily="var(--ui-font-mono, monospace)"
            fontSize="10"
            fontWeight="700"
            letterSpacing="1.8"
          >
            KLANGWERK IV
          </text>
          <text
            x="222"
            y="224"
            textAnchor="end"
            fill="#f59e0b"
            fontFamily="var(--ui-font-mono, monospace)"
            fontSize="8.5"
            letterSpacing="1.4"
          >
            {album.catalogCode} · 128 BPM
          </text>
        </>
      )

    case "sine-architecture":
      return (
        <>
          <rect width="240" height="240" fill="#101412" />
          <rect x="18" y="18" width="204" height="204" fill="none" stroke="#22352c" strokeWidth="1" />
          <path
            d="M 18 82 Q 69 24 120 82 T 222 82"
            fill="none"
            stroke="#10b981"
            strokeWidth="3"
          />
          <path
            d="M 18 106 Q 69 48 120 106 T 222 106"
            fill="none"
            stroke="#34d399"
            strokeWidth="2.4"
          />
          <path
            d="M 18 130 Q 69 72 120 130 T 222 130"
            fill="none"
            stroke="#f4f4f0"
            strokeWidth="2"
          />
          <path
            d="M 18 154 Q 69 96 120 154 T 222 154"
            fill="none"
            stroke="#34d399"
            strokeWidth="1.6"
            opacity="0.7"
          />
          <path
            d="M 18 178 Q 69 120 120 178 T 222 178"
            fill="none"
            stroke="#10b981"
            strokeWidth="1.2"
            opacity="0.45"
          />
          <circle cx="120" cy="130" r="6" fill="#f4f4f0" />
          <line x1="120" y1="18" x2="120" y2="222" stroke="#34d399" strokeWidth="0.8" strokeDasharray="3 4" />
          <text
            x="24"
            y="34"
            fill="#f4f4f0"
            fontFamily="var(--ui-font-mono, monospace)"
            fontSize="8.5"
            letterSpacing="1.6"
          >
            {album.catalogCode} · TOKYO
          </text>
          <text
            x="216"
            y="214"
            textAnchor="end"
            fill="#34d399"
            fontFamily="var(--ui-font-mono, monospace)"
            fontSize="8.5"
            letterSpacing="1.2"
          >
            112 BPM
          </text>
        </>
      )

    case "raster-study":
      return (
        <>
          <rect width="240" height="240" fill="#18181b" />
          <g fill="#52525b">
            {[0, 1, 2, 3, 4, 5].map((row) =>
              [0, 1, 2, 3, 4, 5].map((col) => {
                const cx = 42 + col * 31
                const cy = 42 + row * 31
                const radius = 3 + ((row + col) % 4) * 1.9
                const bright = (row + col) % 3 === 0
                return (
                  <circle
                    key={`${row}-${col}`}
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill={bright ? "#f5f4f0" : "#52525b"}
                  />
                )
              })
            )}
          </g>
          <rect
            x="66"
            y="66"
            width="108"
            height="108"
            fill="none"
            stroke="#fafafa"
            strokeWidth="2"
            transform="rotate(45 120 120)"
          />
          <text
            x="18"
            y="226"
            fill="#d4d4d8"
            fontFamily="var(--ui-font-mono, monospace)"
            fontSize="8.5"
            letterSpacing="1.5"
          >
            {album.catalogCode} · WIEN 09
          </text>
        </>
      )

    case "carbon-nocturne":
      return (
        <>
          <rect width="240" height="240" fill="#0c0c0e" />
          <polygon points="0,0 164,0 76,240 0,240" fill="#e11d48" />
          <g stroke="#fafafa" strokeWidth="1.2" opacity="0.28">
            <line x1="94" y1="240" x2="182" y2="0" />
            <line x1="112" y1="240" x2="200" y2="0" />
            <line x1="130" y1="240" x2="218" y2="0" />
            <line x1="148" y1="240" x2="236" y2="0" />
          </g>
          <circle cx="152" cy="126" r="44" fill="#0c0c0e" stroke="#fafafa" strokeWidth="2.4" />
          <circle cx="152" cy="126" r="14" fill="#e11d48" />
          <text
            x="18"
            y="30"
            fill="#0c0c0e"
            fontFamily="var(--ui-font-mono, monospace)"
            fontSize="9"
            fontWeight="700"
            letterSpacing="1.5"
          >
            NORD TAPE
          </text>
          <text
            x="222"
            y="224"
            textAnchor="end"
            fill="#fb7185"
            fontFamily="var(--ui-font-mono, monospace)"
            fontSize="8.5"
            letterSpacing="1.4"
          >
            {album.catalogCode} · 120 BPM
          </text>
        </>
      )
  }
}

export function VinylDiscSvg({
  album,
  className,
}: {
  readonly album: VinylAlbum
  readonly className?: string
}) {
  return (
    <svg
      viewBox="0 0 220 220"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`cf-disc-sheen-${album.id}`} cx="36%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.2" />
          <stop offset="35%" stopColor={album.vinylGrooveTint} stopOpacity="0.16" />
          <stop offset="72%" stopColor="#09090b" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.18" />
        </radialGradient>
      </defs>
      <circle cx="110" cy="110" r="106" fill={album.vinylColor} stroke="#2e2e30" strokeWidth="2" />
      <circle cx="110" cy="110" r="103" fill={`url(#cf-disc-sheen-${album.id})`} />
      <g fill="none" stroke={album.vinylGrooveTint} strokeOpacity="0.28" strokeWidth="0.9">
        <circle cx="110" cy="110" r="97" />
        <circle cx="110" cy="110" r="91" />
        <circle cx="110" cy="110" r="85" />
        <circle cx="110" cy="110" r="79" />
        <circle cx="110" cy="110" r="73" />
        <circle cx="110" cy="110" r="67" />
        <circle cx="110" cy="110" r="61" />
        <circle cx="110" cy="110" r="55" />
        <circle cx="110" cy="110" r="49" />
      </g>
      <path
        d="M 110 10 A 100 100 0 0 1 196 60 L 146 89 A 42 42 0 0 0 110 68 Z"
        fill="#ffffff"
        opacity="0.09"
      />
      <path
        d="M 110 210 A 100 100 0 0 1 24 160 L 74 131 A 42 42 0 0 0 110 152 Z"
        fill="#ffffff"
        opacity="0.07"
      />
      <circle cx="110" cy="110" r="37" fill={album.labelColor} stroke="#09090b" strokeWidth="1.5" />
      <circle cx="110" cy="110" r="32" fill="none" stroke={album.labelInk} strokeOpacity="0.35" strokeWidth="0.8" />
      <text
        x="110"
        y="94"
        textAnchor="middle"
        fill={album.labelInk}
        fontFamily="var(--ui-font-mono, monospace)"
        fontSize="7.5"
        fontWeight="700"
        letterSpacing="1.2"
      >
        {album.catalogCode}
      </text>
      <text
        x="110"
        y="131"
        textAnchor="middle"
        fill={album.labelInk}
        fontFamily="var(--ui-font-mono, monospace)"
        fontSize="6.8"
        fontWeight="600"
        letterSpacing="0.9"
      >
        33⅓ · {album.bpm} BPM
      </text>
      <circle cx="110" cy="110" r="6.5" fill="#09090b" stroke="#52525b" strokeWidth="1.2" />
    </svg>
  )
}
