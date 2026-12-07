"use client"

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemText,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@ui-sdk/react/command"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog"
import { useShortcut } from "@ui-sdk/react/shortcuts"

type CommandPaletteProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAction: (commandId: string) => void
}

export function CommandPalette({
  open,
  onOpenChange,
  onAction,
}: CommandPaletteProps) {
  useShortcut("mod+k", () => onOpenChange(!open), {
    description: "Toggle Cyber Command Palette",
  })

  const run = (value: string) => {
    onAction(value)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop />
      <DialogContent className="palette-dialog">
        <div className="palette-header">
          <div>
            <DialogTitle>Cyber Command Palette</DialogTitle>
            <DialogDescription>
              Fuzzy-search synth patches, layout modes, and Agent macros.
            </DialogDescription>
          </div>
          <DialogClose>Close</DialogClose>
        </div>

        <Command onAction={run}>
          <CommandInput
            aria-label="Search deck commands"
            placeholder="Type a command, preset, or mode…"
          />
          <CommandEmpty>No matching deck commands.</CommandEmpty>
          <CommandList>
            <CommandGroup>
              <CommandGroupLabel>Agent Macros</CommandGroupLabel>
              <CommandItem value="macro-cyber" keywords={["overdrive", "acid"]}>
                <CommandItemText>Run Cyber Overdrive Macro</CommandItemText>
              </CommandItem>
              <CommandItem value="macro-chill" keywords={["synthwave", "dream"]}>
                <CommandItemText>Run Synthwave Chill Macro</CommandItemText>
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup>
              <CommandGroupLabel>Deck Controls</CommandGroupLabel>
              <CommandItem value="toggle-play" shortcut="mod+p" keywords={["sequencer", "music"]}>
                <CommandItemText>Toggle Sequencer Playback</CommandItemText>
                <CommandShortcut />
              </CommandItem>
              <CommandItem value="randomize" keywords={["pattern", "groove"]}>
                <CommandItemText>Randomize Sequencer Groove</CommandItemText>
              </CommandItem>
              <CommandItem value="toggle-rtl" keywords={["direction", "arabic", "mirror"]}>
                <CommandItemText>Toggle RTL Layout</CommandItemText>
              </CommandItem>
              <CommandItem value="toggle-xray" keywords={["slots", "aria", "debug"]}>
                <CommandItemText>Toggle DOM X-Ray</CommandItemText>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
