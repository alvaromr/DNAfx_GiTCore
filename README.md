# DNAfx GiT Core Dashboard

A browser editor for the **Harley Benton DNAfx GiT Core** multi-effects pedal (HB80). Over USB it reads the pedal's
200 presets, edits them while you hear each change, compares them, reorders them and writes them back. It also drives
the pedal's drum machine and its global settings, and brings in your `.phb` presets from the `data/presets/` folder
([Your data](#your-data)).

The page itself is in Spanish: the tab and button names below are quoted as it shows them.

## What you need

- The pedal connected to the computer through its **USB-B** port, the control one.
- **Chrome, Brave or Edge**: they talk to the pedal over WebHID, which Safari and Firefox lack.
- **Node 26 and pnpm**, for the local server that serves the page.
- The **official editor** (on a Mac, `/Applications/DNAfx GiT Core.app`, V1.0.0, which needs no driver) **closed**:
  both cannot use the pedal at the same time.

It is tested on macOS only. Windows and Linux are untested: the page uses nothing specific to a Mac, but the steps
below that name one (the official editor's path, [USB audio](#usb-audio)) are described as they work there.

## Starting it

1. The first time, in the repo's folder: `pnpm install`.
2. `pnpm serve`.
3. Open `http://localhost:8765/dashboard/` in the browser.
4. Press **Conectar** and choose the pedal. The 200 presets are read on their own.

Without the pedal, the page shows your last reading (the one this browser saved) or the factory presets, to look at
only.

## The tabs

- **Mandos**: the list of presets on the pedal and in the repo, and the desk with the 9 blocks and the expression
  pedal of the preset you edit. With «En vivo», every change sounds on the pedal at once. Undo and redo (Cmd+Z and
  Cmd+Shift+Z, or Ctrl), «Restaurar» what is saved in the slot, import a `.phb` or a backup, and export the preset
  as `.phb`.
- **Presets**: the 200 in a grid, coloured by gain, by origin (factory or yours), by a block's model, by likeness or by
  favourites, with filters. With the pedal connected they are reordered by dragging or with Alt+arrows, and `.phb`
  files are brought in from the repo; the changes stay pending until you press «Aplicar».
- **Comparar**: two presets side by side, block by block, with their differences counted.
- **Ritmos**: at the top, a drum box where you make your pattern by filling in cells. It plays on the computer, with
  no need for the pedal, and is saved in the browser. It has verse and chorus, two ready-made styles each of punk,
  rock and ska and, on the right, the order in which «Encadenar» plays the parts. Its sounds are recordings of the
  «Pearl Master Studio» kit by enoe (CC BY 3.0, [details](src/drums/LICENSE.md)). Below, the pedal's own drums and
  metronome (its RHYTHM button).
- **Sistema de la pedalera**: the pedal's global settings, those of its SYSTEM menu, with a drawing of its panel.
- **Mesa**: how to record with a Behringer Xenyx 802S mixer while hearing yourself in the headphones without the
  track getting into the take. Two drawings that change together, one of the cables and one of what happens inside
  the mixer: press its knobs to see what is heard and what is recorded. It needs no pedal and changes nothing on the
  mixer.
- **Tráfico USB**: the messages between the page and the pedal, to diagnose problems.

Right click (or the Menu key) on a preset opens more actions. Hovering over a control, or reaching it with the
keyboard, shows its help.

## Before writing to the pedal

- Connecting, reading and editing with «En vivo» do not change the pedal's memory. If you change preset without
  saving, the changes are lost.
- Only four buttons write to the memory: «Guardar en slot», «Aplicar» (reorder), a preset's bin (it leaves the slot
  empty) and «Restaurar backup…». Each shows what it is going to change and asks for a second click within 15 s; then
  it waits for the pedal's confirmation of each preset and warns if it does not arrive.
- The settings of **Ritmos** and **Sistema de la pedalera** apply at once: they are not stored in the presets.
- If a preset that was read cannot be written back byte for byte, the page disables writing and says so.
- Download a backup («Descargar backup») before reorganising the pedal; the dashboard does not require it. How to
  restore it and how to go back to factory: [Backups](#backups).

## Backups

«Descargar backup» downloads a full copy of the pedal's 200 presets to your downloads folder: keep it in
`data/backups/`. Each preset is copied byte for byte, so it can be restored.

- **Restore a backup:** «Restaurar backup…». It writes only the presets that differ and does not read the 200 again
  when it ends; to check by hand, «Releer presets».
- **Back to factory:** on the pedal itself, SYSTEM → RESET (manual, section 6.8). After the reset, unplug and plug the
  USB back in. Without the reset: restore `src/factory/dnafx-backup-de-fabrica.json`, the 200 factory presets
  (P012 = «Clean Pass»).

Tested on 2026-09-30: a factory reset and a full restore of a backup.

## USB audio

The **OTG (USB-C)** port shows up on a Mac as a sound card called «DNAfx GiT Core» (2 inputs and 2 outputs,
44.1 kHz, no driver). The USB-B port is for control only. Tested on 2026-09-30:

- What the Mac sends over USB **does not go through the effects** and does not come back over USB.
- What comes in through **AUX IN** does not go through the effects either, but it does come back over USB.
- What comes in through **INPUT** (guitar or reamping) comes back over USB **with effects**. Measured: a punk preset
  with distortion, 17 dB louder than P002 US Clean and brighter.

To hear the presets without playing the guitar you need reamping: a cable from the Mac's headphone output (3.5 mm) to
**INPUT** (6.35 mm, the guitar input), with a female mini-jack to male jack adapter. AUX IN does not work.

The «▶ Riff de prueba» button loops `data/riff.wav`, your own guitar take without effects ([Your data](#your-data)).
If it is not there, the button lets you choose an audio file from your computer and loops it the same way. Record
the take over USB with the 9 blocks switched off live, and raise its level until, with the **Mac's volume at 100 %**,
INPUT gets the same as with the guitar. If you swap the cable for headphones, lower the volume first.

## Your data

Your presets, backups and notes go in the repo's `data/` folder. Git ignores it: the repo keeps only the app.

- `data/presets/`: the `.phb` files the page lists as «Repo (.phb)», and `CATALOGO.md`, what each one is.
- `data/backups/`: the backups you download («Descargar backup»).
- `data/research_notes/` and `data/reports/`: your research on sound.
- `data/riff.wav`: the test riff ([USB audio](#usb-audio)).

After writing a `.phb` or saving a backup, `pnpm check:data` checks that the pedal and the official editor accept
them.

`data/` is a git repository of its own, local and with no remote: to take a preset back to an earlier version, use
git inside `data/`. A fresh clone has no `data/`: the page works the same, the repo list says there are no presets
and the test riff asks you for an audio file. To start your `data/`, `mkdir -p data/presets` and then
`git -C data init`.

**Warning:** `git clean -X` in the repo deletes what git ignores, and that includes `data/`. Do not use it here.

To change the code: [`AGENTS.md`](AGENTS.md).

## Licence

The project's own work is under the MIT licence ([`LICENSE`](LICENSE)). The files listed in
[`NOTICE.md`](NOTICE.md) are not covered by it: the drum recordings, the drawings of the mixer's and the pedal's
panels and the factory presets belong to their owners, under the terms `NOTICE.md` gives for each.

This project is not affiliated with, endorsed by or sponsored by Harley Benton, Mooer or Behringer.
