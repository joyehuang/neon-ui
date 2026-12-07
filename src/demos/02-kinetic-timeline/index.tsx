"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Button } from "@ui-sdk/react/button"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { useEffect, useId, useState, type JSX } from "react"
import { AgentArenaStrip } from "./AgentArenaStrip"
import { KineticStage } from "./KineticStage"
import {
  KineticTimelineClip,
  KineticTimelineHandle,
  KineticTimelinePlayhead,
  KineticTimelineRoot,
  KineticTimelineRuler,
  KineticTimelineTrack,
  KineticTimelineTracks,
} from "./kinetic-timeline-parts"
import { createKineticTimelineController } from "./kinetic-timeline-primitive"
import "./styles.css"
import {
  DEFAULT_TRACKS,
  formatSecondsShort,
  INITIAL_CLIPS,
  TIMELINE_DURATION,
  type TimelineClip,
} from "./types"

export const meta = {
  id: "02-kinetic-timeline",
  number: "02",
  title: "Kinetic Motion Timeline Studio",
  subtitle:
    "Swiss editorial cinema motion rig with precision multi-track NLE scrubbing, bi-directional clip handles, and deterministic agent cuts",
  inspiredBy: "Swiss Editorial Cinema + Apple Motion / DaVinci Resolve",
  uiSdkBehaviors: [
    "createSpans",
    "stackSpans",
    "isSpanFree",
    "createUndoStack",
  ],
  agentHighlight:
    "Deterministic moveClip, resizeClip, setClips & stageChanges() AI cuts with zero sub-pixel handle misses",
}

const RULER_MARKS = [0, 20, 40, 60, 80, 100, 120]

export function Demo({
  agent: externalAgent,
}: {
  agent?: ReturnType<typeof createAgent>
}): JSX.Element {
  const [agent] = useState(() => externalAgent ?? createAgent())
  const [controller] = useState(() => createKineticTimelineController())
  const collisionLabelId = useId()

  const [clips, setClips] = useState<TimelineClip[]>(() =>
    INITIAL_CLIPS.map((clip) => ({ ...clip }))
  )
  const [playhead, setPlayhead] = useState(25)
  const [playing, setPlaying] = useState(false)
  const [collisionGuard, setCollisionGuard] = useState(true)
  const [lastSource, setLastSource] = useState("human")
  const [stagedActive, setStagedActive] = useState(false)
  const [canUndo, setCanUndo] = useState(false)

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      setPlayhead((prev) => (prev >= TIMELINE_DURATION ? 0 : prev + 1))
    }, 100)
    return () => window.clearInterval(timer)
  }, [playing])

  return (
    <div className="demo-kinetic-timeline">
      <div className="kt-rig-monolith" data-staged={stagedActive ? "" : undefined}>
        <KineticStage
          clips={clips}
          playhead={playhead}
          playing={playing}
          lastSource={lastSource}
          stagedActive={stagedActive}
        />

        <KineticTimelineRoot
          aria-label="Kinetic Motion Timeline"
          controller={controller}
          clips={clips}
          onClipsChange={(nextClips, details) => {
            setClips(nextClips)
            setLastSource(details.source)
            queueMicrotask(() => setCanUndo(Boolean(controller.canUndo())))
          }}
          playhead={playhead}
          onPlayheadChange={(nextPlayhead, details) => {
            setPlayhead(nextPlayhead)
            setLastSource(details.source)
          }}
          playing={playing}
          onPlayingChange={(nextPlaying, details) => {
            setPlaying(nextPlaying)
            setLastSource(details.source)
          }}
          tracks={DEFAULT_TRACKS}
          duration={TIMELINE_DURATION}
          overlap={!collisionGuard}
        >
          {(timelineState) => (
            <>
              <div className="kt-transport">
                <div className="kt-transport-group">
                  <Button
                    className="kt-btn"
                    data-primary=""
                    data-active={timelineState.playing ? "" : undefined}
                    aria-label="Playback Transport"
                    onClick={(_event, details) => {
                      controller.togglePlay()
                      setLastSource(details.source)
                    }}
                  >
                    {timelineState.playing ? "Pause" : "Play"}
                  </Button>

                  <Button
                    className="kt-btn"
                    onClick={(_event, details) => {
                      controller.setPlayhead(0)
                      setLastSource(details.source)
                    }}
                  >
                    Jump Start
                  </Button>

                  <span className="kt-transport-sep" aria-hidden="true" />

                  <Button
                    className="kt-btn"
                    disabled={!timelineState.canUndo}
                    focusableWhenDisabled
                    onClick={(_event, details) => {
                      controller.undo()
                      setLastSource(details.source)
                    }}
                  >
                    Undo Cut
                  </Button>

                  <Button
                    className="kt-btn"
                    disabled={!timelineState.canRedo}
                    focusableWhenDisabled
                    onClick={(_event, details) => {
                      controller.redo()
                      setLastSource(details.source)
                    }}
                  >
                    Redo Cut
                  </Button>

                  <Button
                    className="kt-btn"
                    onClick={(_event, details) => {
                      setStagedActive(false)
                      controller.setClips(
                        INITIAL_CLIPS.map((clip) => ({ ...clip }))
                      )
                      controller.setPlayhead(25)
                      setLastSource(details.source)
                    }}
                  >
                    Reset Studio
                  </Button>
                </div>

                <div className="kt-transport-group">
                  <div className="kt-switch-wrap">
                    <span className="kt-switch-label" id={collisionLabelId}>
                      Collision Guard
                    </span>
                    <Switch
                      aria-labelledby={collisionLabelId}
                      checked={collisionGuard}
                      onCheckedChange={(checked, details) => {
                        setCollisionGuard(checked)
                        setLastSource(details.source)
                      }}
                    >
                      <SwitchThumb />
                    </Switch>
                  </div>
                </div>
              </div>

              {timelineState.collisionMessage && (
                <div
                  className="kt-collision-alert"
                  role="status"
                  aria-label="Timeline Collision Alert"
                >
                  <span>{timelineState.collisionMessage}</span>
                  <Button
                    className="kt-btn"
                    onClick={() => controller.clearCollision()}
                  >
                    Dismiss Alert
                  </Button>
                </div>
              )}

              <div className="kt-ruler-row">
                <div className="kt-ruler-corner">
                  <span>TRACKS</span>
                  <span>{timelineState.clips.length} CLIPS</span>
                </div>

                <KineticTimelineRuler>
                  <div className="kt-ruler-ticks" aria-hidden="true">
                    {RULER_MARKS.map((mark) => (
                      <span key={mark} className="kt-ruler-tick">
                        {formatSecondsShort(mark)}
                      </span>
                    ))}
                  </div>

                  <KineticTimelinePlayhead aria-label="Timeline Playhead" />
                </KineticTimelineRuler>
              </div>

              <div className="kt-tracks-shell">
                <div className="kt-playhead-overlay" aria-hidden="true">
                  <div className="kt-playhead-beam" />
                </div>

                <KineticTimelineTracks>
                  {DEFAULT_TRACKS.map((track) => (
                    <div key={track.id} className="kt-track-row">
                      <div className="kt-track-header" data-tone={track.tone}>
                        <div className="kt-track-header-top">
                          <span className="kt-track-led" aria-hidden="true" />
                          <span className="kt-track-name">{track.label}</span>
                        </div>
                        <span className="kt-track-role">{track.roleLabel}</span>
                      </div>

                      <KineticTimelineTrack value={track.id}>
                        {(trackState) =>
                          trackState.clips.map((clip) => (
                            <KineticTimelineClip key={clip.id} value={clip.id}>
                              <KineticTimelineHandle
                                clip={clip.id}
                                edge="start"
                              />
                              <span className="kt-clip-title">
                                {clip.title}
                              </span>
                              <span className="kt-clip-range">
                                {formatSecondsShort(clip.start)}–
                                {formatSecondsShort(clip.end)}
                              </span>
                              <KineticTimelineHandle
                                clip={clip.id}
                                edge="end"
                              />
                            </KineticTimelineClip>
                          ))
                        }
                      </KineticTimelineTrack>
                    </div>
                  ))}
                </KineticTimelineTracks>
              </div>

              <div className="kt-shortcuts-footer">
                <span>
                  Arrows: Move · Shift+←/→: Resize End · Alt+Shift+←/→: Resize
                  Start · [/]: Switch · Space: Play · ⌘Z: Undo
                </span>
                <span>Drag empty lane to draw clip</span>
              </div>
            </>
          )}
        </KineticTimelineRoot>
      </div>

      <AgentArenaStrip
        agent={agent}
        lastSource={lastSource}
        canUndo={canUndo}
        onUndo={() => controller.undo()}
        onStagedChange={setStagedActive}
        onMacroComplete={() => setLastSource("agent")}
      />
    </div>
  )
}
