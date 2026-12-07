"use client"

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Toolbar, ToolbarSeparator } from "@ui-sdk/react/toolbar"
import type { ChangeDetails } from "@ui-sdk/core"

type DeckToolbarProps = {
  audioEnabled: boolean
  onAudioChange: (checked: boolean, details: ChangeDetails<string>) => void
  rtl: boolean
  onRtlChange: (checked: boolean, details: ChangeDetails<string>) => void
  xray: boolean
  onXrayChange: (checked: boolean, details: ChangeDetails<string>) => void
  onOpenPalette: () => void
  onPurgeConfirmed: (source: string) => void
  webMcpSupported: boolean
}

export function DeckToolbar({
  audioEnabled,
  onAudioChange,
  rtl,
  onRtlChange,
  xray,
  onXrayChange,
  onOpenPalette,
  onPurgeConfirmed,
  webMcpSupported,
}: DeckToolbarProps) {
  return (
    <header className="deck-header">
      <div className="brand-block">
        <div className="brand-badge" aria-hidden="true">
          ND
        </div>
        <div>
          <h1 className="brand-title">NEON // DECK</h1>
          <p className="brand-subtitle">
            Cyber Synth &amp; Agentic UI Lab · <code>@ui-sdk/react</code>
          </p>
        </div>
        <span className="status-pill" data-active={webMcpSupported ? "" : undefined}>
          {webMcpSupported ? "WebMCP Active" : "Bridge Ready"}
        </span>
      </div>

      <Toolbar aria-label="Deck Toolbar" className="deck-toolbar">
        <Field className="toolbar-switch-field">
          <Switch checked={audioEnabled} onCheckedChange={onAudioChange}>
            <SwitchThumb />
          </Switch>
          <FieldLabel>Audio Engine</FieldLabel>
        </Field>

        <Field className="toolbar-switch-field">
          <Switch checked={rtl} onCheckedChange={onRtlChange}>
            <SwitchThumb />
          </Switch>
          <FieldLabel>RTL Layout</FieldLabel>
        </Field>

        <Field className="toolbar-switch-field">
          <Switch checked={xray} onCheckedChange={onXrayChange}>
            <SwitchThumb />
          </Switch>
          <FieldLabel>DOM X-Ray</FieldLabel>
        </Field>

        <ToolbarSeparator />

        <Button onClick={onOpenPalette}>Command Palette</Button>

        <AlertDialog
          onOpenChange={(open, details) => {
            if (!open && details.returnValue === "confirm") {
              onPurgeConfirmed(details.source)
            }
          }}
        >
          <AlertDialogTrigger data-variant="destructive">
            Core Purge
          </AlertDialogTrigger>
          <AlertDialogBackdrop />
          <AlertDialogContent>
            <AlertDialogTitle>Confirm Core Purge</AlertDialogTitle>
            <AlertDialogDescription>
              This resets the synth patch, restores default modulation, and clears all 16 sequencer pads.
            </AlertDialogDescription>
            <div className="dialog-actions">
              <AlertDialogClose>Keep Current Patch</AlertDialogClose>
              <AlertDialogClose
                value="confirm"
                data-variant="destructive"
                data-agent-confirm="Resets the Neon Deck patch, sliders, and clears all 16 sequencer pads"
              >
                Wipe All Pads
              </AlertDialogClose>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </Toolbar>
    </header>
  )
}
