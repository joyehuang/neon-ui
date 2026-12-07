"use client"

import { Button } from "@ui-sdk/react/button"
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from "@ui-sdk/react/slider"
import { Toggle, ToggleGroup, ToggleIcon } from "@ui-sdk/react/toggle"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react"
import type { GalleryAgent, GalleryDemoMeta } from "../../gallery-registry"
import {
  clamp,
  DEMO_DURATION_MS,
  easeInOutCubic,
  formatCommandStatus,
  getCommandSpec,
  getVariantMeta,
  getVariantsForModel,
  isCommandActiveOnArtboard,
  lerp,
  normalizeAngle,
  PIE_COMMANDS,
  PIE_SECTOR_GEOMETRY,
  PIE_VERNIER_TICKS,
  PIE_VIEWBOX_CENTER,
  PIE_VIEWBOX_SIZE,
  projectSculpture,
  SPECIMEN_MODELS,
  SPECIMEN_VARIANTS,
  type ArtboardState,
  type PieCommandId,
  type SpecimenModelId,
  type SpecimenVariantId,
} from "./data"
import {
  RadialPieCanvas,
  RadialPieMenu,
  RadialPieRoot,
  RadialPieTrigger,
  RadialPieWedge,
} from "./parts"
import {
  createRadialPieController,
  type RadialPieCommandEvent,
  type RadialPieReason,
} from "./radial-pie"
import { playDetentSound, setPieSoundEnabled } from "./sound"
import "./styles.css"

export const meta: GalleryDemoMeta = {
  id: "40-viral-radial-pie",
  number: "V03",
  title: "Radial Pie · 3D Flick Studio",
  subtitle:
    "Press-and-hold anywhere on a full-bleed Swiss drafting table to bloom a machined 8-wedge radial pie menu with live 3D previews, or orbit 9 iconic hardware models — Leica M6, Hasselblad 500C, Fuji X100VI, Keycult 65%, HHKB Pro, OP-1 Field, GameBoy DMG, Playdate, and Analogue Pocket.",
  inspiredBy: "Blender Pie Menus · Figma · Teenage Engineering",
  uiSdkBehaviors: [
    "definePrimitive",
    "bindDrag",
    "createRovingFocus",
    "createUndoStack",
    "ToggleGroup",
    "Slider",
  ],
  agentHighlight:
    "Every control — radial pie commands, 3D model switcher, direct toggles, and 360° turntable yaw slider — stays keyboard accessible and cleanly named.",
}

const TOP_RULER_TICKS = [
  0, 80, 160, 240, 320, 400, 480, 560, 640, 720, 800, 880,
] as const
const LEFT_RULER_TICKS = [0, 80, 160, 240, 320, 400, 480, 560] as const

type DemoCursorVisual = {
  readonly visible: boolean
  readonly pressed: boolean
  readonly badge: string
}

const IDLE_CURSOR: DemoCursorVisual = {
  visible: false,
  pressed: false,
  badge: "",
}

function PlayIcon() {
  return (
    <svg
      className="rp-btn-icon"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M2.5 1.8v8.4L10 6 2.5 1.8Z" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg
      className="rp-btn-icon"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.2" />
    </svg>
  )
}

function SpinIcon() {
  return (
    <svg
      className="rp-micro-icon"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M13 8a5 5 0 1 1-1.5-3.6" />
      <path d="M12.2 2.4v2.8H9.4" />
    </svg>
  )
}

function SoundIcon({ active }: { active: boolean }) {
  return (
    <svg
      className="rp-micro-icon"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.8 6.2H5.6L9.2 3.2V12.8L5.6 9.8H2.8V6.2Z" />
      {active ? (
        <>
          <path d="M11.6 5.6a3.4 3.4 0 0 1 0 4.8" />
          <path d="M13.5 3.8a5.9 5.9 0 0 1 0 8.4" />
        </>
      ) : (
        <path d="M11.5 6l3 4M14.5 6l-3 4" />
      )}
    </svg>
  )
}

function CrosshairIcon() {
  return (
    <svg
      className="rp-trigger-icon"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="4.5" />
      <path d="M8 1.5v2.2M8 12.3v2.2M1.5 8h2.2M12.3 8h2.2" />
    </svg>
  )
}

function UndoIcon() {
  return (
    <svg
      className="rp-micro-icon"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4.2 6.4h6a3.2 3.2 0 1 1 0 6.4H7.5" />
      <path d="M6.4 4.2 4.2 6.4l2.2 2.2" />
    </svg>
  )
}

function RedoIcon() {
  return (
    <svg
      className="rp-micro-icon"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M11.8 6.4h-6a3.2 3.2 0 1 0 0 6.4h2.7" />
      <path d="M9.6 4.2l2.2 2.2-2.2 2.2" />
    </svg>
  )
}

function WedgeGlyph({ id }: { id: PieCommandId }) {
  switch (id) {
    case "rotate":
      return (
        <svg
          className="rp-wedge-icon"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.55"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12.6 8a4.6 4.6 0 1 1-1.3-3.2" />
          <path d="M11.6 2.6v2.7H8.9" />
        </svg>
      )
    case "extrude":
      return (
        <svg
          className="rp-wedge-icon"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M8 2.2 13.4 5 8 7.8 2.6 5 8 2.2Z" />
          <path d="M2.6 8.2 8 11l5.4-2.8" />
          <path d="M2.6 11.2 8 14l5.4-2.8" />
        </svg>
      )
    case "wireframe":
      return (
        <svg
          className="rp-wedge-icon"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M8 2 13.2 5v6L8 14l-5.2-3V5L8 2Z" />
          <path d="M8 2v12M2.8 5 13.2 11M13.2 5 2.8 11" opacity="0.72" />
        </svg>
      )
    case "accent":
      return (
        <svg
          className="rp-wedge-icon"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M8 2.2 13.6 8 8 13.8 2.4 8 8 2.2Z" />
          <path d="M8 2.2 13.6 8H8V2.2Z" fill="#ff4d00" stroke="#ff4d00" />
        </svg>
      )
    case "mirror":
      return (
        <svg
          className="rp-wedge-icon"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M8 2v12" strokeDasharray="2 2" />
          <path d="M6.2 4.2 2.4 8l3.8 3.8V4.2Z" />
          <path d="M9.8 4.2 13.6 8l-3.8 3.8V4.2Z" />
        </svg>
      )
    case "clone":
      return (
        <svg
          className="rp-wedge-icon"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="8" cy="8" r="2.2" />
          <circle cx="8" cy="8" r="5.6" strokeDasharray="2.2 2.4" />
          <circle cx="8" cy="2.4" r="1.2" fill="currentColor" />
          <circle cx="12.8" cy="10.8" r="1.2" fill="currentColor" />
          <circle cx="3.2" cy="10.8" r="1.2" fill="currentColor" />
        </svg>
      )
    case "grid":
      return (
        <svg
          className="rp-wedge-icon"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M2.5 5.5h11M2.5 10.5h11M5.5 2.5v11M10.5 2.5v11" />
        </svg>
      )
    case "reset":
      return (
        <svg
          className="rp-wedge-icon"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3.4 8a4.6 4.6 0 1 0 1.4-3.3" />
          <path d="M4.4 2.6v2.7h2.7" />
        </svg>
      )
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

type CameraRig = {
  readonly yawOffset: number
  readonly pitchOffset: number
  readonly zoom: number
}

const DEFAULT_RIG: CameraRig = {
  yawOffset: 0,
  pitchOffset: 0,
  zoom: 1,
}

type SculptureMotion = {
  readonly yaw: number
  readonly pitch: number
  readonly zoom: number
  readonly extrude: number
  readonly mirror: number
  readonly orbit: number
}

function SculptureStage({
  variant,
  artboard,
  cameraRig,
  autoSpin,
  previewCommand,
  orbitDragging,
  onOrbitPointerDown,
  onOrbitDoubleClick,
}: {
  variant: SpecimenVariantId
  artboard: ArtboardState
  cameraRig: CameraRig
  autoSpin: boolean
  previewCommand: PieCommandId | null
  orbitDragging: boolean
  onOrbitPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void
  onOrbitDoubleClick: () => void
}) {
  const specimen = getVariantMeta(variant)
  const targetYaw = artboard.rotationDeg + cameraRig.yawOffset
  const targetPitch = specimen.defaultPitch + cameraRig.pitchOffset

  const [motion, setMotion] = useState<SculptureMotion>(() => ({
    yaw: targetYaw,
    pitch: targetPitch,
    zoom: cameraRig.zoom,
    extrude: artboard.extruded ? 1 : 0,
    mirror: artboard.mirrorX ? -1 : 1,
    orbit: 0,
  }))

  const stateRef = useRef({
    yaw: targetYaw,
    velYaw: 0,
    pitch: targetPitch,
    velPitch: 0,
    zoom: cameraRig.zoom,
    extrude: artboard.extruded ? 1 : 0,
    velExt: 0,
    mirror: artboard.mirrorX ? -1 : 1,
    velMir: 0,
    orbit: 0,
    spinOffset: 0,
  })

  useEffect(() => {
    if (
      prefersReducedMotion() ||
      typeof requestAnimationFrame !== "function"
    ) {
      const s = stateRef.current
      s.yaw = targetYaw
      s.pitch = targetPitch
      s.zoom = cameraRig.zoom
      s.extrude = artboard.extruded ? 1 : 0
      s.mirror = artboard.mirrorX ? -1 : 1
      setMotion({
        yaw: targetYaw,
        pitch: targetPitch,
        zoom: cameraRig.zoom,
        extrude: s.extrude,
        mirror: s.mirror,
        orbit: s.orbit,
      })
      return
    }

    let rafId = 0
    let lastTime = performance.now()
    const targetExt = artboard.extruded ? 1 : 0
    const targetMir = artboard.mirrorX ? -1 : 1
    const hasOrbit = artboard.cloneOrbit > 0

    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTime) / 1000))
      lastTime = now
      const s = stateRef.current

      if (autoSpin && !orbitDragging) {
        s.spinOffset = (s.spinOffset + 22 * dt) % 360
      }

      const desiredYaw = targetYaw + s.spinOffset
      const dy = desiredYaw - s.yaw
      if (orbitDragging) {
        s.yaw += dy * Math.min(1, dt * 22)
        s.velYaw = 0
      } else {
        s.velYaw = (s.velYaw + dy * 230 * dt) * Math.exp(-14.2 * dt)
        s.yaw += s.velYaw * dt
      }

      const dp = targetPitch - s.pitch
      if (orbitDragging) {
        s.pitch += dp * Math.min(1, dt * 22)
        s.velPitch = 0
      } else {
        s.velPitch = (s.velPitch + dp * 210 * dt) * Math.exp(-14.5 * dt)
        s.pitch += s.velPitch * dt
      }

      const dz = cameraRig.zoom - s.zoom
      s.zoom += dz * Math.min(1, dt * 14)

      const de = targetExt - s.extrude
      s.velExt = (s.velExt + de * 250 * dt) * Math.exp(-13.5 * dt)
      s.extrude += s.velExt * dt

      const dm = targetMir - s.mirror
      s.velMir = (s.velMir + dm * 215 * dt) * Math.exp(-14 * dt)
      s.mirror += s.velMir * dt

      if (hasOrbit) {
        s.orbit = (s.orbit + 25 * dt) % 360
      }

      const yawDone = !orbitDragging && Math.abs(dy) < 0.08 && Math.abs(s.velYaw) < 0.25
      const pitchDone = !orbitDragging && Math.abs(dp) < 0.08 && Math.abs(s.velPitch) < 0.25
      const zoomDone = Math.abs(dz) < 0.003
      const extDone = Math.abs(de) < 0.003 && Math.abs(s.velExt) < 0.015
      const mirDone = Math.abs(dm) < 0.004 && Math.abs(s.velMir) < 0.02

      if (yawDone) {
        s.yaw = desiredYaw
        s.velYaw = 0
      }
      if (pitchDone) {
        s.pitch = targetPitch
        s.velPitch = 0
      }
      if (zoomDone) s.zoom = cameraRig.zoom
      if (extDone) {
        s.extrude = targetExt
        s.velExt = 0
      }
      if (mirDone) {
        s.mirror = targetMir
        s.velMir = 0
      }

      setMotion({
        yaw: s.yaw,
        pitch: s.pitch,
        zoom: s.zoom,
        extrude: s.extrude,
        mirror: s.mirror,
        orbit: s.orbit,
      })

      if (
        yawDone &&
        pitchDone &&
        zoomDone &&
        extDone &&
        mirDone &&
        !hasOrbit &&
        !autoSpin &&
        !orbitDragging
      ) {
        return
      }
      rafId = requestAnimationFrame(step)
    }

    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  }, [
    targetYaw,
    targetPitch,
    cameraRig.zoom,
    artboard.extruded,
    artboard.mirrorX,
    artboard.cloneOrbit,
    autoSpin,
    orbitDragging,
  ])

  const projected = useMemo(
    () =>
      projectSculpture(artboard, motion.yaw, motion.extrude, {
        model: specimen.category,
        variant,
        mirrorScale: motion.mirror,
        orbitPhaseDeg: motion.orbit,
        previewCommand,
        pitchDeg: motion.pitch,
        zoom: motion.zoom,
      }),
    [artboard, specimen.category, variant, motion, previewCommand]
  )

  const shadowLift = Math.max(0, Math.min(1, motion.extrude))
  const showOrbit = artboard.cloneOrbit > 0 || previewCommand === "clone"
  const showMirror = artboard.mirrorX || previewCommand === "mirror"
  const showSnap = artboard.gridSnap || previewCommand === "grid"

  const renderSatellite = (sat: (typeof projected.backSatellites)[number]) => (
    <g
      key={sat.key}
      className="rp-satellite"
      data-ghost={sat.ghost ? "" : undefined}
    >
      <line
        className="rp-orbit-tether"
        x1={sat.tetherX1}
        y1={sat.tetherY1}
        x2={sat.cx}
        y2={sat.cy}
      />
      {sat.faces.map((f) => (
        <polygon
          key={f.key}
          className="rp-sat-face"
          points={f.points}
          fill={f.fill}
        />
      ))}
      <circle className="rp-sat-core" cx={sat.cx} cy={sat.cy} r="2.2" />
    </g>
  )

  return (
    <div
      className="rp-orbit-stage"
      data-orbit-surface=""
      data-grabbing={orbitDragging ? "" : undefined}
      onPointerDown={onOrbitPointerDown}
      onDoubleClick={onOrbitDoubleClick}
    >
      <svg
        className="rp-sculpture-svg"
        viewBox="-260 -196 520 392"
        role="img"
        aria-label={`3D ${specimen.title} rotated ${normalizeAngle(targetYaw)} degrees, ${artboard.extruded ? "exploded view" : "assembled"}, ${artboard.wireframe ? "blueprint CAD" : "solid studio shaded"}${artboard.accentOrange ? ", International Orange edition" : ""}${artboard.mirrorX ? ", mirrored on X" : ""}${artboard.cloneOrbit > 0 ? `, ${artboard.cloneOrbit} orbital satellites` : ""}`}
      >
        <defs>
          <radialGradient id="rp-shadow-grad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(17, 17, 17, 0.22)" />
            <stop offset="65%" stopColor="rgba(17, 17, 17, 0.08)" />
            <stop offset="100%" stopColor="rgba(17, 17, 17, 0)" />
          </radialGradient>
          <radialGradient id="rp-blueprint-shadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(29, 78, 216, 0.16)" />
            <stop offset="100%" stopColor="rgba(29, 78, 216, 0)" />
          </radialGradient>
        </defs>

        <g className="rp-datum-layer" aria-hidden="true">
          <ellipse
            className="rp-ground-shadow"
            cx="0"
            cy={Math.round(76 + shadowLift * 36)}
            rx={Math.round(136 + shadowLift * 24)}
            ry={Math.round(36 + shadowLift * 10)}
            fill={
              artboard.wireframe
                ? "url(#rp-blueprint-shadow)"
                : "url(#rp-shadow-grad)"
            }
          />
          <circle className="rp-reticle-ring" cx="0" cy="0" r="182" />
          <circle className="rp-reticle-ring-inner" cx="0" cy="0" r="122" />

          {showSnap && (
            <g
              className="rp-snap-reticle"
              data-preview={
                previewCommand === "grid" && !artboard.gridSnap ? "" : undefined
              }
            >
              <rect x="-166" y="-134" width="332" height="268" rx="2" />
              <path d="M-178 0h356M0-148v296" />
            </g>
          )}

          {showMirror && (
            <g
              className="rp-mirror-axis"
              data-preview={
                previewCommand === "mirror" && !artboard.mirrorX
                  ? ""
                  : undefined
              }
            >
              <line x1="0" y1="-176" x2="0" y2="164" />
              <text x="8" y="-160" className="rp-axis-tag rp-axis-tag-orange">
                SYM · X FLIP
              </text>
            </g>
          )}

          {projected.previewArcPath && (
            <g className="rp-preview-arc">
              <path d={projected.previewArcPath} />
            </g>
          )}

          {projected.axes.map((axis) => (
            <g key={axis.id} className="rp-coord-axis" data-axis={axis.id}>
              <line x1="0" y1="0" x2={axis.x2} y2={axis.y2} />
              <text x={axis.lx} y={axis.ly} className="rp-axis-tag">
                {axis.label}
              </text>
            </g>
          ))}
        </g>

        {showOrbit && (
          <g
            className="rp-orbit-layer"
            data-ghost={artboard.cloneOrbit === 0 ? "" : undefined}
          >
            <path className="rp-orbit-track" d={projected.orbitRingPath} />
            {projected.backSatellites.map(renderSatellite)}
          </g>
        )}

        {projected.struts.length > 0 && (
          <g className="rp-strut-layer">
            {projected.struts.map((strut) => (
              <g key={strut.key} data-ghost={strut.ghost ? "" : undefined}>
                <line
                  className="rp-extrude-strut"
                  x1={strut.x1}
                  y1={strut.y1}
                  x2={strut.x2}
                  y2={strut.y2}
                />
                <circle
                  className="rp-strut-pin"
                  cx={strut.x1}
                  cy={strut.y1}
                  r="2.2"
                />
                <circle
                  className="rp-strut-pin"
                  cx={strut.x2}
                  cy={strut.y2}
                  r="2.2"
                />
              </g>
            ))}
          </g>
        )}

        {projected.layers.map((layer) => (
          <g
            key={layer.key}
            className="rp-faces-layer"
            data-wireframe={artboard.wireframe ? "" : undefined}
          >
            {layer.faces.map((face) => (
              <polygon
                key={face.key}
                className="rp-face"
                data-accent={face.accent ? "" : undefined}
                data-preview-glow={face.previewGlow ? "" : undefined}
                points={face.points}
                fill={face.fill}
                stroke={face.stroke}
                strokeWidth={face.strokeWidth}
                strokeLinejoin="round"
              />
            ))}
            {!artboard.wireframe &&
              (layer.details.polys.length > 0 ||
                layer.details.lines.length > 0 ||
                layer.details.circles.length > 0) && (
                <g className="rp-detail-layer" aria-hidden="true">
                  {layer.details.polys.map((dp) => (
                    <polygon
                      key={dp.key}
                      points={dp.points}
                      fill={dp.fill}
                      stroke={dp.stroke ?? "none"}
                      strokeWidth={dp.strokeWidth ?? 0}
                      strokeLinejoin="round"
                    />
                  ))}
                  {layer.details.lines.map((ln) => (
                    <line
                      key={ln.key}
                      x1={ln.x1}
                      y1={ln.y1}
                      x2={ln.x2}
                      y2={ln.y2}
                      stroke={ln.color}
                      strokeWidth={ln.width}
                      strokeLinecap="round"
                    />
                  ))}
                  {layer.details.circles.map((c) => (
                    <ellipse
                      key={c.key}
                      cx={c.cx}
                      cy={c.cy}
                      rx={c.rx}
                      ry={c.ry}
                      fill={c.fill}
                      stroke={c.stroke ?? "none"}
                      strokeWidth={c.stroke ? 0.8 : 0}
                    />
                  ))}
                </g>
              )}
          </g>
        ))}

        {artboard.wireframe && (
          <>
            <g className="rp-edges-layer" data-wireframe="">
              {projected.wireframeEdges.map((edge) => (
                <line
                  key={edge.key}
                  className="rp-edge"
                  data-hidden={edge.hidden ? "" : undefined}
                  data-accent={edge.accent ? "" : undefined}
                  x1={edge.x1}
                  y1={edge.y1}
                  x2={edge.x2}
                  y2={edge.y2}
                />
              ))}
            </g>
            <g className="rp-vertex-layer">
              {projected.vertices.map((v) => (
                <circle
                  key={v.key}
                  className="rp-vertex-dot"
                  cx={v.x}
                  cy={v.y}
                  r="2.1"
                />
              ))}
            </g>
          </>
        )}

        {showOrbit && projected.frontSatellites.length > 0 && (
          <g
            className="rp-orbit-layer rp-orbit-front"
            data-ghost={artboard.cloneOrbit === 0 ? "" : undefined}
          >
            {projected.frontSatellites.map(renderSatellite)}
          </g>
        )}

        {projected.elevationCallout && (
          <g className="rp-elevation-callout">
            <line
              x1={projected.elevationCallout.x}
              y1={projected.elevationCallout.yTop}
              x2={projected.elevationCallout.x}
              y2={projected.elevationCallout.yBottom}
            />
            <line
              x1={projected.elevationCallout.x - 5}
              y1={projected.elevationCallout.yTop}
              x2={projected.elevationCallout.x + 5}
              y2={projected.elevationCallout.yTop}
            />
            <line
              x1={projected.elevationCallout.x - 5}
              y1={projected.elevationCallout.yBottom}
              x2={projected.elevationCallout.x + 5}
              y2={projected.elevationCallout.yBottom}
            />
            <text
              x={projected.elevationCallout.x - 9}
              y={
                (projected.elevationCallout.yTop +
                  projected.elevationCallout.yBottom) /
                  2 +
                3
              }
              textAnchor="end"
              className="rp-callout-label"
            >
              {projected.elevationCallout.label}
            </text>
          </g>
        )}
      </svg>
    </div>
  )
}

export function Demo(_props: { agent?: GalleryAgent }) {
  const [controller] = useState(() => createRadialPieController())

  const artboardShellRef = useRef<HTMLDivElement | null>(null)
  const canvasOverlayRef = useRef<HTMLDivElement | null>(null)
  const demoRunIdRef = useRef<number>(0)

  const [model, setModel] = useState<SpecimenModelId>("camera")
  const [variantByCategory, setVariantByCategory] = useState<
    Record<SpecimenModelId, SpecimenVariantId>
  >({
    camera: "leica-m6",
    keyboard: "keycult-65",
    handheld: "gameboy-dmg",
  })
  const activeVariant = variantByCategory[model]
  const [cameraRig, setCameraRig] = useState<CameraRig>(DEFAULT_RIG)
  const [orbitDragging, setOrbitDragging] = useState<boolean>(false)
  const [autoSpin, setAutoSpin] = useState<boolean>(false)
  const [soundOn, setSoundOn] = useState<boolean>(true)
  const [playing, setPlaying] = useState<boolean>(false)
  const [demoCursor, setDemoCursor] = useState<DemoCursorVisual>(IDLE_CURSOR)
  const [statusMessage, setStatusMessage] = useState<string>(
    "Drag model to orbit 360° · Hold canvas to flick Radial Pie · Switch iconic hardware editions."
  )

  useEffect(() => {
    setPieSoundEnabled(soundOn)
  }, [soundOn])

  const writeRulerHairlines = useCallback(
    (xPct: number, yPct: number, active: boolean) => {
      const shell = artboardShellRef.current
      if (!shell) return
      shell.style.setProperty("--ruler-x", `${(xPct * 100).toFixed(2)}%`)
      shell.style.setProperty("--ruler-y", `${(yPct * 100).toFixed(2)}%`)
      shell.style.setProperty("--ruler-active", active ? "1" : "0")
    },
    []
  )

  const writeCursorPosition = useCallback(
    (xPct: number, yPct: number) => {
      const el = canvasOverlayRef.current
      if (el) {
        el.style.setProperty("--cursor-x", `${(xPct * 100).toFixed(2)}%`)
        el.style.setProperty("--cursor-y", `${(yPct * 100).toFixed(2)}%`)
      }
      writeRulerHairlines(xPct, yPct, true)
    },
    [writeRulerHairlines]
  )

  const handleCanvasPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const rect = event.currentTarget.getBoundingClientRect()
      if (rect.width <= 10 || rect.height <= 10) return
      const xPct = clamp((event.clientX - rect.left) / rect.width, 0, 1)
      const yPct = clamp((event.clientY - rect.top) / rect.height, 0, 1)
      writeRulerHairlines(xPct, yPct, true)
    },
    [writeRulerHairlines]
  )

  const handleCanvasPointerLeave = useCallback(() => {
    if (!playing) {
      writeRulerHairlines(0.5, 0.5, false)
    }
  }, [playing, writeRulerHairlines])

  const handleOrbitPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return
      event.stopPropagation()
      if (playing) {
        controller.stopDemo({ reason: "demo-stop" })
        setPlaying(false)
      }
      setOrbitDragging(true)
      const startX = event.clientX
      const startY = event.clientY
      const baseYaw = cameraRig.yawOffset
      const basePitch = cameraRig.pitchOffset

      const onMove = (e: PointerEvent) => {
        const dx = e.clientX - startX
        const dy = e.clientY - startY
        setCameraRig((prev) => ({
          ...prev,
          yawOffset: baseYaw + dx * 0.62,
          pitchOffset: clamp(basePitch + dy * 0.35, -36, 40),
        }))
      }
      const onUp = () => {
        setOrbitDragging(false)
        window.removeEventListener("pointermove", onMove)
        window.removeEventListener("pointerup", onUp)
        window.removeEventListener("pointercancel", onUp)
      }
      window.addEventListener("pointermove", onMove)
      window.addEventListener("pointerup", onUp)
      window.addEventListener("pointercancel", onUp)
    },
    [cameraRig.pitchOffset, cameraRig.yawOffset, controller, playing]
  )

  const handleOrbitDoubleClick = useCallback(() => {
    setCameraRig(DEFAULT_RIG)
    setStatusMessage("Camera angle and zoom reset to hero framing.")
  }, [])

  const handleCanvasWheel = useCallback((event: ReactWheelEvent<HTMLDivElement>) => {
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      setCameraRig((prev) => ({
        ...prev,
        yawOffset: prev.yawOffset - event.deltaX * 0.3,
      }))
    } else {
      setCameraRig((prev) => ({
        ...prev,
        zoom: clamp(prev.zoom - event.deltaY * 0.0012, 0.74, 1.44),
      }))
    }
  }, [])

  useEffect(() => {
    if (!playing) {
      demoRunIdRef.current += 1
      setDemoCursor(IDLE_CURSOR)
      writeRulerHairlines(0.5, 0.5, false)
      return
    }

    const runId = demoRunIdRef.current + 1
    demoRunIdRef.current = runId
    let rafId = 0
    const fired = new Set<string>()
    const startedAt = performance.now()

    controller.resetArtboard({ clearHistory: true })
    setModel("camera")
    setVariantByCategory({
      camera: "leica-m6",
      keyboard: "keycult-65",
      handheld: "gameboy-dmg",
    })
    setCameraRig(DEFAULT_RIG)
    setAutoSpin(false)
    setStatusMessage("Playing 9.6s 3D showcase choreography...")
    writeCursorPosition(0.16, 0.72)
    setDemoCursor({
      visible: true,
      pressed: false,
      badge: "HOLD CANVAS",
    })

    const runOnce = (key: string, fn: () => void) => {
      if (fired.has(key)) return
      fired.add(key)
      fn()
    }

    const tick = (now: number) => {
      if (demoRunIdRef.current !== runId) return
      const elapsed = now - startedAt

      if (elapsed >= 700) {
        runOnce("bloom-1", () => {
          if (elapsed < 1750) {
            controller.openDemoAt(0.27, 0.5)
            setDemoCursor({
              visible: true,
              pressed: true,
              badge: "FLICK → EXPLODE",
            })
          }
        })
      }

      if (elapsed >= 1750) {
        runOnce("commit-1", () => {
          controller.commitDemoCommand("extrude")
          setDemoCursor({
            visible: true,
            pressed: false,
            badge: "LEICA M6 · EXPLODED",
          })
        })
      }

      if (elapsed >= 2350) {
        runOnce("bloom-2", () => {
          if (elapsed < 3300) {
            controller.openDemoAt(0.73, 0.48)
            setDemoCursor({
              visible: true,
              pressed: true,
              badge: "FLICK → ORANGE",
            })
          }
        })
      }

      if (elapsed >= 3300) {
        runOnce("commit-2", () => {
          controller.commitDemoCommand("accent")
          setDemoCursor({
            visible: true,
            pressed: false,
            badge: "ORANGE EDITION",
          })
        })
      }

      if (elapsed >= 4050) {
        runOnce("switch-hasselblad", () => {
          setVariantByCategory((prev) => ({
            ...prev,
            camera: "hasselblad-500c",
          }))
          playDetentSound(1)
          setDemoCursor({
            visible: true,
            pressed: false,
            badge: "HASSELBLAD 500C",
          })
        })
      }

      if (elapsed >= 5150) {
        runOnce("switch-op1", () => {
          setModel("keyboard")
          setVariantByCategory((prev) => ({
            ...prev,
            keyboard: "op1-field",
          }))
          playDetentSound(3)
          setDemoCursor({
            visible: true,
            pressed: false,
            badge: "OP-1 FIELD SYNTH",
          })
        })
      }

      if (elapsed >= 5900) {
        runOnce("bloom-3", () => {
          if (elapsed < 6800) {
            controller.openDemoAt(0.28, 0.52)
            setDemoCursor({
              visible: true,
              pressed: true,
              badge: "FLICK → BLUEPRINT",
            })
          }
        })
      }

      if (elapsed >= 6800) {
        runOnce("commit-3", () => {
          controller.commitDemoCommand("wireframe")
          setDemoCursor({
            visible: true,
            pressed: false,
            badge: "SWISS CAD",
          })
        })
      }

      if (elapsed >= 7600) {
        runOnce("switch-playdate", () => {
          controller.applyCommand("wireframe", { reason: "pie-flick" })
          setModel("handheld")
          setVariantByCategory((prev) => ({
            ...prev,
            handheld: "playdate",
          }))
          playDetentSound(5)
          setDemoCursor({
            visible: true,
            pressed: false,
            badge: "PLAYDATE · CRANK",
          })
        })
      }

      if (elapsed >= 8500) {
        runOnce("orbit-on", () => {
          controller.applyCommand("rotate", { reason: "pie-flick" })
          setDemoCursor({
            visible: true,
            pressed: false,
            badge: "360° READY",
          })
        })
      }

      if (elapsed < 700) {
        const p = easeInOutCubic(elapsed / 700)
        writeCursorPosition(lerp(0.16, 0.27, p), lerp(0.72, 0.5, p))
      } else if (elapsed < 1750) {
        const p = easeInOutCubic((elapsed - 750) / 940)
        const dx = lerp(0, 74, p)
        const dy = lerp(0, -74, p)
        controller.aimDemoPolar(dx, dy)
        writeCursorPosition(0.27 + dx / 980, 0.5 + dy / 560)
      } else if (elapsed < 2350) {
        const p = easeInOutCubic((elapsed - 1820) / 500)
        writeCursorPosition(lerp(0.35, 0.73, p), lerp(0.37, 0.48, p))
      } else if (elapsed < 3300) {
        const p = easeInOutCubic((elapsed - 2400) / 840)
        const dx = lerp(0, 74, p)
        const dy = lerp(0, 74, p)
        controller.aimDemoPolar(dx, dy)
        writeCursorPosition(0.73 + dx / 980, 0.48 + dy / 560)
      } else if (elapsed < 5900) {
        const p = easeInOutCubic((elapsed - 3400) / 2350)
        writeCursorPosition(lerp(0.81, 0.28, p), lerp(0.61, 0.52, p))
        setCameraRig((prev) => ({
          ...prev,
          yawOffset: lerp(0, 30, p),
        }))
      } else if (elapsed < 6800) {
        const p = easeInOutCubic((elapsed - 5950) / 790)
        const dx = lerp(0, 88, p)
        controller.aimDemoPolar(dx, 0)
        writeCursorPosition(0.28 + dx / 980, 0.52)
      } else if (elapsed < 8500) {
        const p = easeInOutCubic((elapsed - 6900) / 1500)
        writeCursorPosition(lerp(0.37, 0.72, p), lerp(0.52, 0.34, p))
        setCameraRig((prev) => ({
          ...prev,
          yawOffset: lerp(30, -16, p),
        }))
      } else if (elapsed >= DEMO_DURATION_MS) {
        controller.stopDemo({ reason: "demo-stop" })
        setPlaying(false)
        setDemoCursor(IDLE_CURSOR)
        setCameraRig(DEFAULT_RIG)
        return
      }

      rafId = requestAnimationFrame(tick)
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      demoRunIdRef.current += 1
      cancelAnimationFrame(rafId)
    }
  }, [controller, playing, writeCursorPosition, writeRulerHairlines])

  const handlePlayingChange = useCallback((nextPlaying: boolean) => {
    setPlaying(nextPlaying)
    if (!nextPlaying) {
      setDemoCursor(IDLE_CURSOR)
    }
  }, [])

  const handleCommandApplied = useCallback(
    (
      payload: RadialPieCommandEvent,
      details: { reason: RadialPieReason; source: string }
    ) => {
      if (payload.command === "reset") {
        setCameraRig(DEFAULT_RIG)
      }
      setStatusMessage(
        `${payload.operation.label} (${details.reason}) · Yaw ${normalizeAngle(payload.artboard.rotationDeg)}°`
      )
    },
    []
  )

  const handleTogglePlay = useCallback(() => {
    if (playing) {
      controller.stopDemo({ reason: "demo-stop" })
      setPlaying(false)
      setStatusMessage("Showcase stopped.")
    } else {
      controller.playDemo({ reason: "demo-start" })
      setPlaying(true)
    }
  }, [controller, playing])

  const handleDirectCommand = useCallback(
    (cmd: PieCommandId) => {
      if (playing) {
        controller.stopDemo({ reason: "demo-stop" })
        setPlaying(false)
      }
      if (cmd === "reset") {
        setCameraRig(DEFAULT_RIG)
        controller.resetArtboard({ clearHistory: false })
        return
      }
      controller.applyCommand(cmd, { reason: "item-press" })
    },
    [controller, playing]
  )

  const handleModelChange = useCallback(
    (values: string[]) => {
      const next = values[0]
      if (next === "camera" || next === "keyboard" || next === "handheld") {
        setModel(next)
        setCameraRig(DEFAULT_RIG)
        const nextVariant = variantByCategory[next]
        playDetentSound(SPECIMEN_MODELS.findIndex((m) => m.id === next))
        setStatusMessage(
          `Switched 3D specimen to ${getVariantMeta(nextVariant).title}.`
        )
      }
    },
    [variantByCategory]
  )

  const handleVariantChange = useCallback((values: string[]) => {
    const next = values[0] as SpecimenVariantId | undefined
    if (!next) return
    const spec = SPECIMEN_VARIANTS.find((v) => v.id === next)
    if (!spec) return
    setVariantByCategory((prev) => ({ ...prev, [spec.category]: spec.id }))
    setCameraRig(DEFAULT_RIG)
    playDetentSound(SPECIMEN_VARIANTS.findIndex((v) => v.id === spec.id) % 8)
    setStatusMessage(`Loaded ${spec.title}.`)
  }, [])

  const handleResetAll = useCallback(() => {
    if (playing) {
      controller.stopDemo({ reason: "demo-stop" })
      setPlaying(false)
    }
    setCameraRig(DEFAULT_RIG)
    setAutoSpin(false)
    controller.resetArtboard({ clearHistory: true })
    setStatusMessage("Canvas and camera angle reset to baseline.")
  }, [controller, playing])

  return (
    <section
      className="demo-radial-pie"
      data-surface="light"
      aria-label="V03 Radial Pie Studio"
    >
      <RadialPieRoot
        controller={controller}
        aria-label="Radial Pie Artboard"
        className="rp-studio-frame"
        onPlayingChange={handlePlayingChange}
        onCommandApplied={handleCommandApplied}
      >
        {(rootState) => {
          const artboard = rootState.artboard
          const specimen = getVariantMeta(activeVariant)
          const categoryVariants = getVariantsForModel(model)
          const activeCmdSpec = rootState.activeCommand
            ? getCommandSpec(rootState.activeCommand)
            : null
          const commitSpec = rootState.lastCommitCommand
            ? getCommandSpec(rootState.lastCommitCommand)
            : null
          const livePreviewCommand = rootState.open
            ? rootState.activeCommand
            : null
          const effectiveYaw = normalizeAngle(
            artboard.rotationDeg + cameraRig.yawOffset
          )

          return (
            <>
              <header className="rp-studio-bar">
                <div className="rp-studio-brand">
                  <span className="rp-studio-code">{meta.number}</span>
                  <h1 className="rp-studio-title">{meta.title}</h1>

                  <ToggleGroup
                    className="rp-model-switcher"
                    aria-label="3D Specimen Model"
                    value={[model]}
                    deselectable={false}
                    onValueChange={handleModelChange}
                  >
                    {SPECIMEN_MODELS.map((item) => (
                      <Toggle
                        key={item.id}
                        value={item.id}
                        className="rp-model-btn"
                      >
                        {item.label}
                      </Toggle>
                    ))}
                  </ToggleGroup>
                </div>

                <div className="rp-studio-actions">
                  <Toggle
                    aria-label="Auto Spin"
                    className="rp-toolbar-toggle"
                    pressed={autoSpin}
                    onPressedChange={setAutoSpin}
                  >
                    <ToggleIcon>
                      <SpinIcon />
                    </ToggleIcon>
                    <span>Spin</span>
                  </Toggle>

                  <Toggle
                    aria-label="Tactile Sound"
                    className="rp-toolbar-icon-toggle"
                    pressed={soundOn}
                    onPressedChange={setSoundOn}
                  >
                    <ToggleIcon>
                      <SoundIcon active={soundOn} />
                    </ToggleIcon>
                  </Toggle>

                  <Button
                    className="rp-play-btn"
                    data-playing={playing ? "" : undefined}
                    onClick={handleTogglePlay}
                  >
                    {playing ? <StopIcon /> : <PlayIcon />}
                    <span>{playing ? "Stop" : "Play Demo"}</span>
                  </Button>
                </div>
              </header>

              <div ref={artboardShellRef} className="rp-artboard-shell">
                <div className="rp-ruler-top" aria-hidden="true">
                  <span className="rp-ruler-corner">MM</span>
                  <div className="rp-ruler-track-x">
                    {TOP_RULER_TICKS.map((tick) => (
                      <span key={tick} className="rp-ruler-tick-x">
                        {tick}
                      </span>
                    ))}
                    <span className="rp-ruler-needle-x" />
                  </div>
                </div>

                <div className="rp-artboard-body">
                  <div className="rp-ruler-left" aria-hidden="true">
                    {LEFT_RULER_TICKS.map((tick) => (
                      <span key={tick} className="rp-ruler-tick-y">
                        {tick}
                      </span>
                    ))}
                    <span className="rp-ruler-needle-y" />
                  </div>

                  <RadialPieCanvas
                    className="rp-canvas"
                    aria-label="Vector Drafting Canvas"
                    onPointerMove={handleCanvasPointerMove}
                    onPointerLeave={handleCanvasPointerLeave}
                    onWheel={handleCanvasWheel}
                  >
                    <div className="rp-crop-marks" aria-hidden="true">
                      <span className="rp-crop rp-crop-tl" />
                      <span className="rp-crop rp-crop-tr" />
                      <span className="rp-crop rp-crop-bl" />
                      <span className="rp-crop rp-crop-br" />
                    </div>

                    <div className="rp-canvas-hud-top">
                      <div className="rp-specimen-meta">
                        <span className="rp-specimen-id">{specimen.code}</span>
                        <span className="rp-specimen-mode">
                          {livePreviewCommand
                            ? `PREVIEW · ${getCommandSpec(livePreviewCommand).label.toUpperCase()}`
                            : artboard.wireframe
                              ? "SWISS CAD BLUEPRINT · DRAG MODEL TO ORBIT"
                              : "DRAG MODEL 360° · HOLD CANVAS FOR RADIAL PIE"}
                        </span>

                        <ToggleGroup
                          className="rp-variant-switcher"
                          aria-label="Hardware Edition"
                          value={[activeVariant]}
                          deselectable={false}
                          onValueChange={handleVariantChange}
                          data-no-pie=""
                        >
                          {categoryVariants.map((item) => (
                            <Toggle
                              key={item.id}
                              value={item.id}
                              className="rp-variant-btn"
                            >
                              {item.label}
                            </Toggle>
                          ))}
                        </ToggleGroup>
                      </div>

                      <div className="rp-top-right-hud" data-no-pie="">
                        <span
                          className="rp-angle-readout"
                          data-accent={artboard.accentOrange ? "" : undefined}
                        >
                          <span className="rp-live-dot" aria-hidden="true" />
                          <span>
                            {effectiveYaw}° ·{" "}
                            {artboard.wireframe ? "CAD" : "SOLID"}
                            {artboard.extruded ? " · EXPLODED" : ""}
                          </span>
                        </span>

                        <RadialPieTrigger
                          className="rp-crosshair-trigger"
                          aria-label="Open Radial Pie Menu"
                        >
                          <CrosshairIcon />
                          <span>Pie Menu</span>
                          <kbd className="rp-kbd">Space</kbd>
                        </RadialPieTrigger>
                      </div>
                    </div>

                    <div className="rp-sculpture-wrap">
                      <SculptureStage
                        variant={activeVariant}
                        artboard={artboard}
                        cameraRig={cameraRig}
                        autoSpin={autoSpin}
                        previewCommand={livePreviewCommand}
                        orbitDragging={orbitDragging}
                        onOrbitPointerDown={handleOrbitPointerDown}
                        onOrbitDoubleClick={handleOrbitDoubleClick}
                      />
                    </div>

                    {rootState.commitPulse > 0 && (
                      <div
                        className="rp-commit-burst"
                        key={rootState.commitPulse}
                        aria-hidden="true"
                      >
                        <span className="rp-commit-ripple" />
                        <span className="rp-commit-ray" />
                        {commitSpec && (
                          <span className="rp-commit-echo">
                            {commitSpec.shortLabel}
                          </span>
                        )}
                      </div>
                    )}

                    <div
                      ref={canvasOverlayRef}
                      className="rp-demo-cursor-layer"
                      data-visible={demoCursor.visible ? "" : undefined}
                      data-pressed={demoCursor.pressed ? "" : undefined}
                      aria-hidden="true"
                    >
                      <div className="rp-demo-cursor">
                        <span className="rp-cursor-halo" />
                        <span className="rp-cursor-ring" />
                        <span className="rp-cursor-core" />
                        {demoCursor.badge && (
                          <span className="rp-cursor-tag">
                            {demoCursor.badge}
                          </span>
                        )}
                      </div>
                    </div>

                    <RadialPieMenu className="rp-pie-menu">
                      {(menuState) => (
                        <div className="rp-pie-dial">
                          <div
                            className="rp-pie-radar-glow"
                            data-armed={menuState.armed ? "" : undefined}
                            aria-hidden="true"
                          />

                          <svg
                            className="rp-pie-svg"
                            viewBox={`0 0 ${PIE_VIEWBOX_SIZE} ${PIE_VIEWBOX_SIZE}`}
                            aria-hidden="true"
                          >
                            <defs>
                              <radialGradient
                                id="rp-sector-obsidian"
                                cx="35%"
                                cy="30%"
                                r="75%"
                              >
                                <stop offset="0%" stopColor="#1d1d22" />
                                <stop offset="56%" stopColor="#0d0d10" />
                                <stop offset="100%" stopColor="#060608" />
                              </radialGradient>
                              <radialGradient
                                id="rp-sector-armed"
                                cx="50%"
                                cy="36%"
                                r="70%"
                              >
                                <stop offset="0%" stopColor="#31241f" />
                                <stop offset="58%" stopColor="#18171c" />
                                <stop offset="100%" stopColor="#0d0d10" />
                              </radialGradient>
                            </defs>

                            <circle
                              className="rp-pie-outer-halo"
                              cx={PIE_VIEWBOX_CENTER}
                              cy={PIE_VIEWBOX_CENTER}
                              r="141"
                            />

                            <g className="rp-vernier-ring">
                              {PIE_VERNIER_TICKS.map((tick) => (
                                <line
                                  key={tick.key}
                                  className="rp-vernier-tick"
                                  data-major={tick.major ? "" : undefined}
                                  data-cardinal={
                                    tick.cardinal ? "" : undefined
                                  }
                                  x1={tick.x1}
                                  y1={tick.y1}
                                  x2={tick.x2}
                                  y2={tick.y2}
                                />
                              ))}
                            </g>

                            {PIE_SECTOR_GEOMETRY.map((sector) => {
                              const isActive =
                                menuState.activeCommand === sector.id
                              const isToggled = isCommandActiveOnArtboard(
                                menuState.artboard,
                                sector.id
                              )
                              return (
                                <g
                                  key={sector.id}
                                  className="rp-sector"
                                  data-index={sector.index}
                                  data-active={isActive ? "" : undefined}
                                  data-toggled={isToggled ? "" : undefined}
                                >
                                  <path
                                    className="rp-sector-fill"
                                    d={sector.sectorPath}
                                  />
                                  <path
                                    className="rp-sector-rim"
                                    d={sector.rimPath}
                                  />
                                  {isToggled && (
                                    <circle
                                      className="rp-sector-pip"
                                      cx={sector.pip.x}
                                      cy={sector.pip.y}
                                      r="2.6"
                                    />
                                  )}
                                </g>
                              )
                            })}
                          </svg>

                          <div
                            className="rp-needle-pivot"
                            data-armed={menuState.armed ? "" : undefined}
                            data-dragging={
                              menuState.dragging ? "" : undefined
                            }
                            aria-hidden="true"
                          >
                            <span className="rp-needle-tether" />
                            <span className="rp-needle-shaft" />
                            <span className="rp-needle-tip" />
                          </div>

                          <div className="rp-pie-wedges">
                            {PIE_COMMANDS.map((cmd) => (
                              <RadialPieWedge
                                key={cmd.id}
                                value={cmd.id}
                                index={cmd.index}
                                aria-label={cmd.label}
                                className="rp-wedge-btn"
                              >
                                <WedgeGlyph id={cmd.id} />
                                <span className="rp-wedge-text">
                                  {cmd.shortLabel}
                                </span>
                              </RadialPieWedge>
                            ))}
                          </div>

                          <div
                            className="rp-pie-hub"
                            data-armed={menuState.armed ? "" : undefined}
                            data-canceling={
                              menuState.canceling ? "" : undefined
                            }
                            aria-hidden="true"
                          >
                            {activeCmdSpec ? (
                              <>
                                <span className="rp-hub-code">
                                  {activeCmdSpec.code} ·{" "}
                                  {activeCmdSpec.shortcut}
                                </span>
                                <span className="rp-hub-title">
                                  {activeCmdSpec.shortLabel}
                                </span>
                                <span className="rp-hub-delta">
                                  {formatCommandStatus(
                                    artboard,
                                    activeCmdSpec.id
                                  )}
                                </span>
                              </>
                            ) : menuState.canceling ? (
                              <>
                                <span className="rp-hub-cross">×</span>
                                <span className="rp-hub-idle">CANCEL</span>
                              </>
                            ) : (
                              <>
                                <span className="rp-hub-cross">+</span>
                                <span className="rp-hub-idle">FLICK</span>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </RadialPieMenu>

                    <div className="rp-floating-dock" data-no-pie="">
                      <div className="rp-dock-actions">
                        <Button
                          className="rp-dock-btn"
                          aria-label="Quick Rotate +45°"
                          data-on={
                            normalizeAngle(artboard.rotationDeg) !== 0
                              ? ""
                              : undefined
                          }
                          onClick={() => handleDirectCommand("rotate")}
                        >
                          +45°
                        </Button>
                        <Button
                          className="rp-dock-btn"
                          aria-label="Quick Explode View"
                          data-on={artboard.extruded ? "" : undefined}
                          onClick={() => handleDirectCommand("extrude")}
                        >
                          {artboard.extruded ? "Exploded" : "Explode"}
                        </Button>
                        <Button
                          className="rp-dock-btn"
                          aria-label="Quick Blueprint CAD"
                          data-on={artboard.wireframe ? "" : undefined}
                          data-tone={artboard.wireframe ? "blueprint" : undefined}
                          onClick={() => handleDirectCommand("wireframe")}
                        >
                          Blueprint
                        </Button>
                        <Button
                          className="rp-dock-btn"
                          aria-label="Quick Accent Orange"
                          data-on={artboard.accentOrange ? "" : undefined}
                          data-tone={artboard.accentOrange ? "orange" : undefined}
                          onClick={() => handleDirectCommand("accent")}
                        >
                          Orange
                        </Button>
                        <Button
                          className="rp-dock-btn"
                          aria-label="Quick Mirror X"
                          data-on={artboard.mirrorX ? "" : undefined}
                          onClick={() => handleDirectCommand("mirror")}
                        >
                          Mirror
                        </Button>
                        <Button
                          className="rp-dock-btn"
                          aria-label="Quick Orbit Satellites"
                          data-on={artboard.cloneOrbit > 0 ? "" : undefined}
                          onClick={() => handleDirectCommand("clone")}
                        >
                          Orbit {artboard.cloneOrbit}×
                        </Button>
                        <Button
                          className="rp-dock-btn"
                          aria-label="Quick Grid Snap"
                          data-on={artboard.gridSnap ? "" : undefined}
                          onClick={() => handleDirectCommand("grid")}
                        >
                          Grid {artboard.gridSnap ? "40px" : "20px"}
                        </Button>
                      </div>

                      <div className="rp-dock-divider" aria-hidden="true" />

                      <div className="rp-yaw-scrubber">
                        <span className="rp-yaw-label" aria-hidden="true">
                          YAW
                        </span>
                        <Slider
                          className="rp-yaw-slider"
                          min={0}
                          max={360}
                          step={1}
                          value={effectiveYaw}
                          onValueChange={(next) => {
                            const target = Array.isArray(next) ? next[0] : next
                            setCameraRig((prev) => ({
                              ...prev,
                              yawOffset: target - artboard.rotationDeg,
                            }))
                          }}
                        >
                          <SliderControl className="rp-yaw-control">
                            <SliderTrack className="rp-yaw-track">
                              <SliderIndicator className="rp-yaw-indicator" />
                              <SliderThumb
                                className="rp-yaw-thumb"
                                aria-label="Turntable Yaw"
                              />
                            </SliderTrack>
                          </SliderControl>
                        </Slider>
                      </div>

                      <div className="rp-dock-divider" aria-hidden="true" />

                      <div className="rp-dock-history">
                        <Button
                          className="rp-dock-icon-btn"
                          aria-label="Undo Edit"
                          disabled={!rootState.canUndo}
                          onClick={() => controller.undo()}
                        >
                          <UndoIcon />
                        </Button>
                        <Button
                          className="rp-dock-icon-btn"
                          aria-label="Redo Edit"
                          disabled={!rootState.canRedo}
                          onClick={() => controller.redo()}
                        >
                          <RedoIcon />
                        </Button>
                        <Button
                          className="rp-dock-btn rp-dock-reset"
                          aria-label="Reset View"
                          onClick={handleResetAll}
                        >
                          Reset
                        </Button>
                      </div>
                    </div>
                  </RadialPieCanvas>
                </div>
              </div>

              <p className="rp-sr-status" role="status" aria-live="polite">
                {statusMessage}
              </p>
            </>
          )
        }}
      </RadialPieRoot>
    </section>
  )
}
