"use client"

import type { ShaderNodeKind } from "./graph"

type NodeScopeSvgProps = {
  kind: ShaderNodeKind
  intensity: number
  energized: boolean
}

function buildWavePath(cycles: number, amp: number, phaseOffset: number): string {
  const points: string[] = []
  const steps = 28
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = +(4 + t * 152).toFixed(1)
    const env = Math.sin(t * Math.PI)
    const y = +(13 + Math.sin(t * Math.PI * 2 * cycles + phaseOffset) * amp * env).toFixed(1)
    points.push(`${i === 0 ? "M" : "L"} ${x} ${y}`)
  }
  return points.join(" ")
}

function buildNoisePath(turbulence: number, shift: number): string {
  const points: string[] = []
  const steps = 28
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const x = +(4 + t * 152).toFixed(1)
    const warp =
      Math.sin(t * 14 + shift) * (4.5 * turbulence) +
      Math.cos(t * 23 - shift * 0.6) * (3.2 * turbulence)
    const y = +(13 + warp * Math.sin(t * Math.PI)).toFixed(1)
    points.push(`${i === 0 ? "M" : "L"} ${x} ${y}`)
  }
  return points.join(" ")
}

function buildQuantizedPath(norm: number): string {
  const levels = Math.max(4, Math.round(4 + (1 - norm) * 6))
  const cols = 16
  const pts: string[] = []
  let prevY = 13
  for (let i = 0; i <= cols; i++) {
    const t = i / cols
    const x = +(6 + t * 148).toFixed(1)
    const raw = Math.sin(t * Math.PI * 3.2) * Math.sin(t * Math.PI)
    const q = Math.round(raw * (levels * 0.5)) / (levels * 0.5)
    const y = +(13 - q * 9).toFixed(1)
    if (i === 0) {
      pts.push(`M ${x} ${y}`)
    } else {
      pts.push(`L ${x} ${prevY} L ${x} ${y}`)
    }
    prevY = y
  }
  return pts.join(" ")
}

function buildSpiralArmPath(armIndex: number, totalArms: number, norm: number): string {
  const pts: string[] = []
  const steps = 20
  const baseAngle = (armIndex / totalArms) * Math.PI * 2
  const twist = 1.6 + norm * 1.9
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const r = t * 14
    const a = baseAngle + t * twist
    const x = +(80 + Math.cos(a) * r * 2.2).toFixed(1)
    const y = +(13 + Math.sin(a) * r * 0.72).toFixed(1)
    pts.push(`${i === 0 ? "M" : "L"} ${x} ${y}`)
  }
  return pts.join(" ")
}

const SPARK_OFFSETS = [
  [-48, -6, 1.8],
  [-34, 5, 1.3],
  [-20, -4, 1.6],
  [-6, 6, 2.0],
  [8, -7, 1.7],
  [24, 4, 1.4],
  [38, -5, 1.9],
  [52, 5, 1.5],
] as const

export function NodeScopeSvg({ kind, intensity, energized }: NodeScopeSvgProps) {
  const norm = Math.max(0.18, Math.min(1, intensity / 100))

  return (
    <svg
      className="cf-node-scope"
      data-kind={kind}
      data-energized={energized ? "" : undefined}
      viewBox="0 0 160 26"
      aria-hidden="true"
    >
      <line className="cf-scope-axis" x1="4" y1="13" x2="156" y2="13" />

      {kind === "oscillator" && (
        <>
          <path
            className="cf-scope-secondary"
            d={buildWavePath(1.5 + norm * 1.4, 7.5 * norm, 1.4)}
          />
          <path
            className="cf-scope-primary"
            d={buildWavePath(2 + norm * 2.2, 9.5 * norm, 0)}
          />
        </>
      )}

      {kind === "noise" && (
        <>
          <path
            className="cf-scope-secondary"
            d={buildNoisePath(norm * 0.78, 2.2)}
          />
          <path className="cf-scope-primary" d={buildNoisePath(norm, 0.4)} />
        </>
      )}

      {kind === "prism" && (
        <>
          <line className="cf-scope-secondary" x1="6" y1="13" x2="54" y2="13" />
          <polygon className="cf-scope-prism-tri" points="54,20 74,4 86,20" />
          <line
            className="cf-scope-dispersion-a"
            x1="80"
            y1="11"
            x2="156"
            y2={+(11 - 7.5 * norm).toFixed(1)}
          />
          <line className="cf-scope-primary" x1="82" y1="13" x2="156" y2="13" />
          <line
            className="cf-scope-dispersion-b"
            x1="80"
            y1="15"
            x2="156"
            y2={+(15 + 7.5 * norm).toFixed(1)}
          />
        </>
      )}

      {kind === "vortex" && (
        <g>
          {[0, 1, 2, 3].map((arm) => (
            <path
              key={arm}
              className={arm % 2 === 0 ? "cf-scope-vortex" : "cf-scope-secondary"}
              d={buildSpiralArmPath(arm, 4, norm)}
            />
          ))}
          <circle className="cf-scope-core" cx="80" cy="13" r="2.2" />
        </g>
      )}

      {kind === "quantize" && (
        <>
          <path className="cf-scope-step" d={buildQuantizedPath(norm)} />
        </>
      )}

      {kind === "echo" && (
        <g>
          {[0.25, 0.45, 0.68, 0.92, 1.15].map((scale, idx) => (
            <ellipse
              key={idx}
              className={idx === 2 ? "cf-scope-dispersion-a" : "cf-scope-secondary"}
              cx="80"
              cy="13"
              rx={+(12 + scale * 32 * norm).toFixed(1)}
              ry={+(2.5 + scale * 7.2 * norm).toFixed(1)}
            />
          ))}
        </g>
      )}

      {kind === "particles" && (
        <g>
          {SPARK_OFFSETS.map(([dx, dy, r], idx) => (
            <g key={idx}>
              <line
                className="cf-scope-secondary"
                x1={+(80 + dx - 7 * norm).toFixed(1)}
                y1={+(13 + dy).toFixed(1)}
                x2={+(80 + dx).toFixed(1)}
                y2={+(13 + dy).toFixed(1)}
              />
              <circle
                className={idx % 2 === 0 ? "cf-scope-core" : "cf-scope-dispersion-a"}
                cx={+(80 + dx).toFixed(1)}
                cy={+(13 + dy * norm).toFixed(1)}
                r={r}
              />
            </g>
          ))}
        </g>
      )}

      {kind === "kaleidoscope" && (
        <g>
          {[0, 30, 60, 90, 120, 150].map((deg) => (
            <ellipse
              key={deg}
              className={deg % 60 === 0 ? "cf-scope-primary" : "cf-scope-secondary"}
              cx="80"
              cy="13"
              rx={+(5 + norm * 6.5).toFixed(1)}
              ry={+(2.2 + norm * 2.4).toFixed(1)}
              transform={`rotate(${deg} 80 13)`}
            />
          ))}
          <circle className="cf-scope-core" cx="80" cy="13" r="2" />
        </g>
      )}

      {kind === "feedback" && (
        <g>
          {[0, 1, 2, 3, 4].map((row) => {
            const y = 3 + row * 5
            const shear = ((row % 3) - 1) * (10 * norm)
            const width = Math.round(42 + ((row * 19 + intensity) % 68) * norm)
            const x = Math.round(52 + shear)
            return (
              <rect
                key={row}
                className={row === 2 ? "cf-scope-glitch-hot" : "cf-scope-glitch-bar"}
                x={x}
                y={y}
                width={width}
                height="2.2"
                rx="1"
              />
            )
          })}
        </g>
      )}

      {kind === "bloom" && (
        <g>
          <circle
            className="cf-scope-secondary"
            cx="80"
            cy="13"
            r={+(7.5 + norm * 3.8).toFixed(1)}
          />
          <circle
            className="cf-scope-primary"
            cx="80"
            cy="13"
            r={+(4.2 + norm * 2.2).toFixed(1)}
          />
          <circle className="cf-scope-core" cx="80" cy="13" r="2.2" />
          <line
            className="cf-scope-secondary"
            x1={+(80 - 24 * norm).toFixed(1)}
            y1="13"
            x2={+(80 + 24 * norm).toFixed(1)}
            y2="13"
          />
        </g>
      )}
    </svg>
  )
}
