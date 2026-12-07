export const ARTWORK_WIDTH = 1500
export const ARTWORK_HEIGHT = 1000
export const ARTWORK_ALT =
  "Swiss Bauhaus concrete pavilion cut by a golden-hour orange diagonal light beam"

const BAUHAUS_PAVILION_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1500" height="1000" viewBox="0 0 1500 1000" fill="none">
  <defs>
    <linearGradient id="bg-concrete" x1="0" y1="0" x2="1500" y2="1000" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#171615"/>
      <stop offset="48%" stop-color="#22201e"/>
      <stop offset="100%" stop-color="#111010"/>
    </linearGradient>
    <linearGradient id="wall-plane" x1="180" y1="80" x2="1320" y2="880" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#33302d"/>
      <stop offset="55%" stop-color="#252320"/>
      <stop offset="100%" stop-color="#181615"/>
    </linearGradient>
    <linearGradient id="lintel-face" x1="0" y1="0" x2="960" y2="210" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#4d4843"/>
      <stop offset="65%" stop-color="#35312e"/>
      <stop offset="100%" stop-color="#24211f"/>
    </linearGradient>
    <linearGradient id="pillar-lit" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#2a2724"/>
      <stop offset="72%" stop-color="#3c3833"/>
      <stop offset="100%" stop-color="#6b645c"/>
    </linearGradient>
    <linearGradient id="oculus-ring" x1="700" y1="160" x2="1220" y2="680" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#dcd5cb"/>
      <stop offset="38%" stop-color="#8b8379"/>
      <stop offset="74%" stop-color="#3f3a35"/>
      <stop offset="100%" stop-color="#1f1d1b"/>
    </linearGradient>
    <linearGradient id="oculus-core" x1="810" y1="240" x2="1120" y2="610" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#151413"/>
      <stop offset="55%" stop-color="#24211e"/>
      <stop offset="100%" stop-color="#3a291f"/>
    </linearGradient>
    <linearGradient id="orange-beam-core" x1="250" y1="0" x2="1280" y2="980" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#ff8a3d" stop-opacity="0.92"/>
      <stop offset="32%" stop-color="#ff4d00" stop-opacity="0.82"/>
      <stop offset="74%" stop-color="#ff4d00" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="#cc3800" stop-opacity="0.06"/>
    </linearGradient>
    <linearGradient id="orange-beam-halo" x1="160" y1="0" x2="1420" y2="1000" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#ff6b24" stop-opacity="0.28"/>
      <stop offset="52%" stop-color="#ff4d00" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#ff4d00" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="floor-plane" x1="0" y1="730" x2="1500" y2="1000" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#242220"/>
      <stop offset="45%" stop-color="#1a1817"/>
      <stop offset="100%" stop-color="#0f0e0e"/>
    </linearGradient>
    <linearGradient id="floor-bounce" x1="650" y1="740" x2="1320" y2="960" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#ff7a29" stop-opacity="0.72"/>
      <stop offset="55%" stop-color="#ff4d00" stop-opacity="0.44"/>
      <stop offset="100%" stop-color="#ff4d00" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="monolith" x1="1080" y1="530" x2="1310" y2="870" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#59534c"/>
      <stop offset="36%" stop-color="#35312d"/>
      <stop offset="100%" stop-color="#191716"/>
    </linearGradient>
    <radialGradient id="sun-flare" cx="0.26" cy="0.06" r="0.58">
      <stop offset="0%" stop-color="#ff9f59" stop-opacity="0.48"/>
      <stop offset="40%" stop-color="#ff4d00" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#ff4d00" stop-opacity="0"/>
    </radialGradient>
    <pattern id="formwork" width="150" height="125" patternUnits="userSpaceOnUse">
      <path d="M150 0H0V125" stroke="#ffffff" stroke-opacity="0.045" stroke-width="1"/>
      <circle cx="30" cy="30" r="2.2" fill="#09090b" fill-opacity="0.45"/>
      <circle cx="120" cy="30" r="2.2" fill="#09090b" fill-opacity="0.45"/>
      <circle cx="30" cy="95" r="2.2" fill="#09090b" fill-opacity="0.45"/>
      <circle cx="120" cy="95" r="2.2" fill="#09090b" fill-opacity="0.45"/>
    </pattern>
  </defs>

  <rect width="1500" height="1000" fill="url(#bg-concrete)"/>
  <rect x="110" y="70" width="1280" height="680" fill="url(#wall-plane)"/>
  <rect x="110" y="70" width="1280" height="680" fill="url(#formwork)"/>

  <rect width="1500" height="1000" fill="url(#sun-flare)"/>

  <polygon points="0,750 1500,750 1500,1000 0,1000" fill="url(#floor-plane)"/>
  <line x1="0" y1="750" x2="1500" y2="750" stroke="#ffffff" stroke-opacity="0.14" stroke-width="1.5"/>

  <g opacity="0.22" stroke="#d6cfc5" stroke-width="1">
    <line x1="110" y1="750" x2="0" y2="910"/>
    <line x1="360" y1="750" x2="210" y2="1000"/>
    <line x1="630" y1="750" x2="540" y2="1000"/>
    <line x1="910" y1="750" x2="960" y2="1000"/>
    <line x1="1180" y1="750" x2="1360" y2="1000"/>
    <line x1="0" y1="825" x2="1500" y2="825"/>
    <line x1="0" y1="915" x2="1500" y2="915"/>
  </g>

  <polygon points="110,70 590,70 590,750 110,750" fill="#171615" fill-opacity="0.46"/>
  <rect x="172" y="196" width="84" height="554" fill="url(#pillar-lit)"/>
  <rect x="256" y="196" width="18" height="554" fill="#131211"/>
  <rect x="336" y="196" width="76" height="554" fill="url(#pillar-lit)"/>
  <rect x="412" y="196" width="16" height="554" fill="#131211"/>
  <rect x="488" y="196" width="66" height="554" fill="url(#pillar-lit)"/>
  <rect x="554" y="196" width="14" height="554" fill="#131211"/>

  <rect x="253" y="196" width="3" height="554" fill="#ff7433" fill-opacity="0.58"/>
  <rect x="409" y="196" width="3" height="554" fill="#ff8447" fill-opacity="0.72"/>
  <rect x="551" y="196" width="3" height="554" fill="#ff9e66" fill-opacity="0.88"/>

  <polygon points="0,70 940,70 890,196 0,196" fill="url(#lintel-face)"/>
  <polygon points="0,196 890,196 870,226 0,226" fill="#121110"/>
  <line x1="0" y1="196" x2="890" y2="196" stroke="#ede8df" stroke-opacity="0.32" stroke-width="2"/>

  <g>
    <circle cx="965" cy="430" r="248" fill="#100f0f" fill-opacity="0.58"/>
    <circle cx="950" cy="415" r="242" fill="url(#oculus-ring)"/>
    <circle cx="950" cy="415" r="196" fill="url(#oculus-core)"/>
    <path d="M 792 276 A 212 212 0 0 1 1126 534" stroke="#ff7c38" stroke-width="5" stroke-opacity="0.78"/>
    <circle cx="950" cy="415" r="142" stroke="#d6cfc5" stroke-opacity="0.22" stroke-width="1.5" stroke-dasharray="8 8"/>
    <circle cx="950" cy="415" r="68" fill="#181615" stroke="#ff5c14" stroke-opacity="0.65" stroke-width="2"/>
    <circle cx="950" cy="415" r="10" fill="#ff4d00"/>
    <line x1="950" y1="218" x2="950" y2="612" stroke="#ede8df" stroke-opacity="0.16" stroke-width="1"/>
    <line x1="752" y1="415" x2="1148" y2="415" stroke="#ede8df" stroke-opacity="0.16" stroke-width="1"/>
  </g>

  <g>
    <polygon points="1080,552 1286,552 1286,812 1080,812" fill="url(#monolith)"/>
    <polygon points="1286,552 1336,580 1336,840 1286,812" fill="#141312"/>
    <polygon points="1080,552 1286,552 1336,580 1130,580" fill="#706860" fill-opacity="0.55"/>
    <line x1="1080" y1="552" x2="1286" y2="552" stroke="#f5efe7" stroke-opacity="0.45" stroke-width="2"/>
    <line x1="1080" y1="552" x2="1080" y2="812" stroke="#ff8240" stroke-opacity="0.72" stroke-width="3"/>
  </g>

  <g>
    <polygon points="590,750 660,750 660,715 730,715 730,680 800,680 800,645 870,645 870,750" fill="#2d2a27"/>
    <polygon points="660,715 730,715 730,722 660,722" fill="#ff732e" fill-opacity="0.68"/>
    <polygon points="730,680 800,680 800,687 730,687" fill="#ff8442" fill-opacity="0.78"/>
    <polygon points="800,645 870,645 870,652 800,652" fill="#ffa16b" fill-opacity="0.88"/>
  </g>

  <polygon points="175,0 595,0 1500,825 1500,1000 1070,1000 175,180" fill="url(#orange-beam-halo)"/>
  <polygon points="295,0 505,0 1345,750 1110,750" fill="url(#orange-beam-core)"/>
  <polygon points="348,0 412,0 1235,750 1188,750" fill="#ffc294" fill-opacity="0.34"/>
  <polygon points="665,750 1345,750 1445,930 855,930" fill="url(#floor-bounce)"/>

  <line x1="295" y1="0" x2="1110" y2="750" stroke="#ff9d5c" stroke-opacity="0.65" stroke-width="1.5"/>
  <line x1="505" y1="0" x2="1345" y2="750" stroke="#ff4d00" stroke-opacity="0.75" stroke-width="2"/>

  <g stroke="#f4f4f5" stroke-opacity="0.38" stroke-width="1.5">
    <path d="M58 84V58H84"/>
    <path d="M1442 84V58H1416"/>
    <path d="M58 916V942H84"/>
    <path d="M1442 916V942H1416"/>
    <line x1="750" y1="42" x2="750" y2="66"/>
    <line x1="750" y1="934" x2="750" y2="958"/>
    <line x1="42" y1="500" x2="66" y2="500"/>
    <line x1="1434" y1="500" x2="1458" y2="500"/>
  </g>

  <g fill="#e4e4e7" fill-opacity="0.58" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" letter-spacing="2.2">
    <text x="96" y="945">SUMMILUX-M 28mm f/1.4 ASPH · BAUHAUS PAVILION 07</text>
    <text x="1225" y="945">1500 × 1000 · 35MM</text>
  </g>

  <g transform="translate(1152 82)" opacity="0.72">
    <rect x="0" y="0" width="22" height="10" fill="#18181b"/>
    <rect x="26" y="0" width="22" height="10" fill="#3f3f46"/>
    <rect x="52" y="0" width="22" height="10" fill="#71717a"/>
    <rect x="78" y="0" width="22" height="10" fill="#a1a1aa"/>
    <rect x="104" y="0" width="22" height="10" fill="#e4e4e7"/>
    <rect x="130" y="0" width="22" height="10" fill="#ff4d00"/>
  </g>
</svg>`

export const ARTWORK_DATA_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  BAUHAUS_PAVILION_SVG
)}`
