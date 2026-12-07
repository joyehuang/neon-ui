"use client"

import type { ChangeDetails } from "@ui-sdk/core"
import { Button } from "@ui-sdk/react/button"
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from "@ui-sdk/react/color-picker"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@ui-sdk/react/meter"
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "@ui-sdk/react/password-input"
import { Rating, RatingItem } from "@ui-sdk/react/rating"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select"
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import {
  MATRIX_COLS,
  MATRIX_ROWS,
  type SynthVoice,
  type VisualMode,
} from "../types"
import type { NeonMatrixChangeReason } from "../primitives/neon-matrix"
import { NeonCanvas } from "./NeonCanvas"
import { NeonMatrix, NeonMatrixCell, NeonMatrixRow } from "./NeonMatrix"

const SYNTH_VOICES = [
  { value: "cyber-saw", label: "Cyber Saw" },
  { value: "dream-pad", label: "Dream Pad" },
  { value: "acid-303", label: "Acid 303" },
  { value: "sub-pulse", label: "Sub Pulse" },
]

const COLOR_PRESETS = [
  "#22d3ee",
  "#f43f5e",
  "#a855f7",
  "#10b981",
  "#f59e0b",
  "#38bdf8",
]

type SynthDeckProps = {
  patchName: string
  onPatchNameChange: (value: string, details: ChangeDetails<string>) => void
  voice: SynthVoice
  onVoiceChange: (value: string | null, details: ChangeDetails<string>) => void
  visualMode: VisualMode
  onVisualModeChange: (value: string | null, details: ChangeDetails<string>) => void
  bpm: number
  onBpmChange: (value: number, details: ChangeDetails<string>) => void
  cutoff: number
  onCutoffChange: (value: number, details: ChangeDetails<string>) => void
  glowIntensity: number
  onGlowChange: (value: number, details: ChangeDetails<string>) => void
  accentColor: string
  onAccentColorChange: (value: string, details: ChangeDetails<string>) => void
  overdrive: boolean
  onOverdriveChange: (checked: boolean, details: ChangeDetails<string>) => void
  vibeScore: number | null
  onVibeScoreChange: (value: number | null, details: ChangeDetails<string>) => void
  vaultKey: string
  onVaultKeyChange: (value: string, details: ChangeDetails<string>) => void
  pads: string[]
  onPadsChange: (
    value: string[],
    details: ChangeDetails<NeonMatrixChangeReason>
  ) => void
  activeStep: number
  isPlaying: boolean
  onTogglePlay: (source: string) => void
  onRandomizeGroove: (source: string) => void
  lastSource: string
}

export function SynthDeck({
  patchName,
  onPatchNameChange,
  voice,
  onVoiceChange,
  visualMode,
  onVisualModeChange,
  bpm,
  onBpmChange,
  cutoff,
  onCutoffChange,
  glowIntensity,
  onGlowChange,
  accentColor,
  onAccentColorChange,
  overdrive,
  onOverdriveChange,
  vibeScore,
  onVibeScoreChange,
  vaultKey,
  onVaultKeyChange,
  pads,
  onPadsChange,
  activeStep,
  isPlaying,
  onTogglePlay,
  onRandomizeGroove,
  lastSource,
}: SynthDeckProps) {
  const reactorLoad = Math.min(
    100,
    Math.round(
      (pads.length / 16) * 45 +
        (cutoff / 100) * 25 +
        (overdrive ? 22 : 0) +
        ((bpm - 60) / 120) * 18
    )
  )

  return (
    <div className="synth-deck">
      <section className="stage-card">
        <div className="stage-hud">
          <div className="stage-meta">
            <span className="hud-chip">{patchName || "UNTITLED PATCH"}</span>
            <span className="hud-chip">{bpm} BPM</span>
            <span
              className="source-pill"
              data-source={lastSource === "agent" ? "agent" : "human"}
            >
              {lastSource === "agent" ? "AGENT API" : "HUMAN INPUT"}
            </span>
          </div>

          <Meter value={reactorLoad} className="reactor-meter">
            <div className="meter-row">
              <MeterLabel>Reactor Output Load</MeterLabel>
              <MeterValue />
            </div>
            <MeterTrack>
              <MeterIndicator />
            </MeterTrack>
          </Meter>
        </div>

        <NeonCanvas
          accentColor={accentColor}
          bpm={bpm}
          cutoff={cutoff}
          glowIntensity={glowIntensity}
          overdrive={overdrive}
          visualMode={visualMode}
          activePadCount={pads.length}
          activeStep={activeStep}
          isPlaying={isPlaying}
        />
      </section>

      <section className="matrix-card">
        <div className="section-head">
          <div>
            <h2 className="section-title">Neon Sequencer Grid</h2>
            <p className="section-hint">
              Custom <code>definePrimitive</code> 4×4 grid · Arrow keys + Space/Enter + RTL aware
            </p>
          </div>
          <div className="transport-actions">
            <Button
              data-variant={isPlaying ? "solid" : undefined}
              onClick={(_event, { source }) => onTogglePlay(source)}
            >
              {isPlaying ? "Pause Playback" : "Toggle Playback"}
            </Button>
            <Button onClick={(_event, { source }) => onRandomizeGroove(source)}>
              Randomize Groove
            </Button>
          </div>
        </div>

        <div className="matrix-shell">
          <div className="matrix-labels" aria-hidden="true">
            {MATRIX_ROWS.map((row) => (
              <span key={row.id} className="matrix-row-label">
                {row.label}
              </span>
            ))}
          </div>

          <NeonMatrix
            aria-label="Neon Sequencer Grid"
            value={pads}
            onValueChange={onPadsChange}
            rows={MATRIX_ROWS}
            columns={MATRIX_COLS}
            activeStep={activeStep}
            className="neon-matrix"
          >
            {MATRIX_ROWS.map((row) => (
              <NeonMatrixRow key={row.id} id={row.id} className="neon-matrix-row">
                {MATRIX_COLS.map((col) => {
                  const key = `${row.id}:${col.id}`
                  return (
                    <NeonMatrixCell
                      key={key}
                      value={key}
                      row={row.id}
                      column={col.id}
                      aria-label={`${row.label} Step ${col.label}`}
                      className="neon-matrix-cell"
                    >
                      {({ active, playing }) => (
                        <span className="pad-inner">
                          <span className="pad-step">S{col.label}</span>
                          <span className="pad-led" data-active={active ? "" : undefined} data-playing={playing ? "" : undefined} />
                        </span>
                      )}
                    </NeonMatrixCell>
                  )
                })}
              </NeonMatrixRow>
            ))}
          </NeonMatrix>
        </div>
      </section>

      <section className="rack-grid">
        <div className="rack-card">
          <h2 className="section-title">Oscillator &amp; Patch</h2>

          <Field name="patchName">
            <FieldLabel>Patch Name</FieldLabel>
            <Input value={patchName} onValueChange={onPatchNameChange} />
          </Field>

          <Field>
            <FieldLabel>Synth Voice</FieldLabel>
            <Select
              items={SYNTH_VOICES}
              value={voice}
              onValueChange={onVoiceChange}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SYNTH_VOICES.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                    <SelectItemIndicator />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel>Visual Mode</FieldLabel>
            <SegmentedControl
              value={visualMode}
              onValueChange={onVisualModeChange}
            >
              <SegmentedControlIndicator />
              <SegmentedControlItem value="waveform">Waveform</SegmentedControlItem>
              <SegmentedControlItem value="orbital">Orbital</SegmentedControlItem>
              <SegmentedControlItem value="grid">Cyber Grid</SegmentedControlItem>
            </SegmentedControl>
          </Field>

          <Field>
            <FieldLabel>Patch Vibe Score</FieldLabel>
            <Rating
              value={vibeScore}
              onValueChange={onVibeScoreChange}
            >
              <RatingItem />
            </Rating>
          </Field>
        </div>

        <div className="rack-card">
          <h2 className="section-title">Modulation &amp; Aura</h2>

          <Field>
            <Slider
              value={bpm}
              onValueChange={onBpmChange}
              min={60}
              max={180}
              step={1}
            >
              <div className="slider-head">
                <FieldLabel>Tempo BPM</FieldLabel>
                <SliderValue />
              </div>
              <SliderControl>
                <SliderTrack>
                  <SliderIndicator />
                  <SliderThumb />
                </SliderTrack>
              </SliderControl>
            </Slider>
          </Field>

          <Field>
            <Slider
              value={cutoff}
              onValueChange={onCutoffChange}
              min={0}
              max={100}
              step={1}
            >
              <div className="slider-head">
                <FieldLabel>Filter Cutoff</FieldLabel>
                <SliderValue />
              </div>
              <SliderControl>
                <SliderTrack>
                  <SliderIndicator />
                  <SliderThumb />
                </SliderTrack>
              </SliderControl>
            </Slider>
          </Field>

          <Field>
            <Slider
              value={glowIntensity}
              onValueChange={onGlowChange}
              min={10}
              max={100}
              step={1}
            >
              <div className="slider-head">
                <FieldLabel>Glow Intensity</FieldLabel>
                <SliderValue />
              </div>
              <SliderControl>
                <SliderTrack>
                  <SliderIndicator />
                  <SliderThumb />
                </SliderTrack>
              </SliderControl>
            </Slider>
          </Field>

          <Field className="inline-switch-field">
            <Switch checked={overdrive} onCheckedChange={onOverdriveChange}>
              <SwitchThumb />
            </Switch>
            <FieldLabel>Overdrive Boost</FieldLabel>
          </Field>
        </div>

        <div className="rack-card rack-card-wide">
          <div className="rack-split">
            <div className="color-block">
              <h2 className="section-title">Neon Aura Color</h2>
              <ColorPicker
                aria-label="Neon Aura Color"
                space="hsv"
                format="hex"
                value={accentColor}
                onValueChange={onAccentColorChange}
              >
                <ColorPickerArea>
                  <ColorPickerAreaThumb />
                </ColorPickerArea>
                <ColorPickerSlider channel="hue">
                  <ColorPickerSliderThumb />
                </ColorPickerSlider>
                <div className="color-input-row">
                  <ColorPickerSwatch />
                  <ColorPickerInput aria-label="Hex Color" />
                </div>
                <ColorPickerSwatches aria-label="Neon Presets">
                  {COLOR_PRESETS.map((preset) => (
                    <ColorPickerSwatchItem key={preset} value={preset} />
                  ))}
                </ColorPickerSwatches>
              </ColorPicker>
            </div>

            <div className="vault-block">
              <h2 className="section-title">Agent Security Demo</h2>
              <Field data-agent-secret="">
                <FieldLabel>Vault Access Key</FieldLabel>
                <PasswordInput
                  value={vaultKey}
                  onValueChange={onVaultKeyChange}
                  autoComplete="new-password"
                >
                  <PasswordInputControl placeholder="Agent can write, never read" />
                  <PasswordInputToggle aria-label="Show vault key" />
                </PasswordInput>
                <FieldDescription>
                  Marked with <code>data-agent-secret</code>: an agent can inject a key via <code>act()</code>, while <code>snapshot()</code> always reads <code>"[redacted]"</code>.
                </FieldDescription>
              </Field>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
