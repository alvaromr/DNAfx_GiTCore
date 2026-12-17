---
name: dnafx-git-core-presets
description: Use when creating, editing, or adapting guitar effect presets for the Harley Benton DNAfx GiT Core (HB80) pedalboard, or when the user asks about guitar tones, amp settings, or multi-effects configuration for specific bands or genres
---

# DNAfx GiT Core Preset Builder

## Overview

Create and manage guitar presets (.phb files) for the Harley Benton DNAfx GiT Core (model HB80, Mooer-based). The pedal has 55 amp models, 10 mics, 5 tube types, and 9 effect blocks.

**Full catalogue** (every model with the real gear it emulates, parameter ranges and help text): `CAT` in `src/js/catalog.js` and `HELP` in `src/js/help.js` of this repo. Sources: the official editor's `preset.json` and the Core manual. The tables below only list the key models; check the catalogue for anything else.

**Dashboard**: the repo's web editor for the pedal; how to start and use it is in the repo's `README.md`.

## When to Use

- User asks to create a preset for a band or genre
- User asks to modify an existing .phb preset file
- User wants to download/adapt presets from guitarpatches.com
- User describes a guitar tone they want to achieve
- Working directory contains .phb files

## Preset File Format

JSON file with extension `.phb`. Structure:

```json
{
  "effectModule": {
    "FX/COMP": { "TYPE": 0, "SWITCH": 1, "Data": { ... } },
    "DS/OD":   { "TYPE": 0, "SWITCH": 1, "Data": { ... } },
    "AMP":     { "TYPE": 0, "SWITCH": 1, "Data": { ... } },
    "CAB":     { "TYPE": 0, "SWITCH": 1, "Data": { ... } },
    "NS GATE": { "TYPE": 0, "SWITCH": 1, "Data": { ... } },
    "EQ":      { "TYPE": 0, "SWITCH": 0, "Data": { ... } },
    "MOD":     { "TYPE": 0, "SWITCH": 0, "Data": { ... } },
    "DELAY":   { "TYPE": 0, "SWITCH": 0, "Data": { ... } },
    "REVERB":  { "TYPE": 0, "SWITCH": 0, "Data": { ... } }
  },
  "Exp": {
    "VOL_MIN": 0, "FUN_SWITCH": 0, "VOL_MAX": 100,
    "PARA_CTRL": 1, "MODULE_CTRL": 0, "VOL_SWITCH": 0
  },
  "fileInfo": {
    "app": "HB80 Edit",
    "app_version": "V1.0.0",
    "device": "HB80",
    "preset_name": "Name Here",
    "schema": "HB80 Preset",
    "device_version": "V1.0.0"
  }
}
```

SWITCH: 1 = ON, 0 = OFF. TYPE = model index (0-based). The official editor writes `DS\/OD` and `FX\/COMP` with the slash escaped; in JSON that is the same key as `DS/OD`, but keep the escaped form to match the editor's files.

Values are stored unsigned (verified against a real device backup):
- EQ bands: 0–32, 16 = 0 dB.
- PITCH SHIFT: 0–240, 120 = 0. DETUNE: 0–400, 200 = 0.
- DELAY TIME, TIME A and TIME B in the .phb = ms − 40. The pedal itself stores plain ms; the official editor subtracts the 40.

## Naming Rules

- **preset_name**: ASCII only, no ñ or special chars (app rejects them). **Max 14 characters**: the pedal truncates the rest
- **filename**: No underscores (app rejects them). Use CamelCase or spaces: `PunkRhythm.phb` or `Hard Rock Gain.phb`

## Available Models (TYPE index)

### AMP (55 models, TYPE 0-54)
Key models for common genres:

| TYPE | Model | Real Amp | Best For |
|------|-------|----------|----------|
| 0 | 65 US DX | Fender Deluxe | Clean, ska, reggae |
| 1 | 65 US TW | Fender Twin | Clean base for punk/rock (add DS/OD pedal) |
| 6 | J800 | Marshall JCM800 | Hard rock, punk (amp distortion) |
| 7 | J900 | Marshall JCM900 | Hard rock |
| 16 | MARKIII DS | Mesa Mark III | Heavy rock, metal (factory preset EXP GAIN) |
| 25 | SLOW 100 CR | Soldano SLO-100 crunch | Crunch, grunge |
| 26 | SLOW 100 DS | Soldano SLO-100 lead | High gain |
| 33 | UK30 OD | Vox AC30 OD | British rock, chimey crunch |
| 52-54 | ACOUSTIC 1-3 | Acoustic sim | Acoustic sounds (limited nylon simulation) |

### DS/OD (20 models, TYPE 0-19)

| TYPE | Model | Real Pedal | Best For |
|------|-------|------------|----------|
| 0 | TUBE DR | Tube Driver | Street rock, grunge (raw, dirty) |
| 1 | 808 | Ibanez TS808 | Clean boost for metal/djent |
| 3 | FLEX BOOST | Clean boost | Clean with body |
| 5 | BLACK RAT | ProCo Rat | **Punk: tight, aggressive distortion** |
| 7 | MUFFY | Big Muff | Fuzz, heavy grunge |

### FX/COMP (8 models, TYPE 0-7)

| TYPE | Model | Best For |
|------|-------|----------|
| 6 | YELLOW COMP | General compression |
| 7 | BLUE COMP | Ska/reggae (high ratio for even strumming) |

### CAB Parameters

| Param | Values |
|-------|--------|
| TUBE | 0:OFF, 1:EL34, 2:EL84, 3:6L6, 4:6V6 |
| MIC | 0:SM57, 1:U47, 2:U87, 3:NT1, 4:MD421, 5:MD441, 6:MXL2001, 7:MXL2003, 8:C3000, 9:C4000B |
| CENTER | 0-100 |
| DISTANCE | 0-100 |

**WARNING:** CAB TYPE 0–25 are the built-in cabinets. 26–35 are 10 user IR slots, empty unless an IR .wav has been loaded with the official editor, and anything higher does not exist. AMP works the same way: 0–54 built in, 55–64 empty user slots. If an adapted preset points at an empty slot, you get no sound: set a built-in TYPE.

### NS GATE (3 models)
0: NOISE KILLER (only THRES), 1: INTEL REDUCER (only SENS), 2: NOISE GATE (ATTACK, RELEASE, THRES)

### REVERB (7 models)
0:ROOM, 1:HALL, 2:CHURCH, 3:PLATE, 4:SPRING, 5:MOD, 6:CAVE
Params: P.DELAY (0-500), LEVEL (0-100), DECAY (0-100), TONE (0-100)

### DELAY (9 models)
0:DIGITAL, 1:ANALOG, 2:REAL, 3:TAPE, 4:MOD, 5:REVERSE, 6:PINGPONG, 7:DYNAMIC, 8:DUAL DELAY
Params: TIME (40-2500ms), LEVEL (0-100), F.BACK (0-100), SUB-D (0-9 subdivisions)

### MOD (19 models)
0:PHASER, 1:STEP PHASER, 2:FAT PHASER, 3:FLANGER, 4:JET-FLANGER, 5:TREMOLO, 6:STUTTER, 7:VIBRATO, 8:PITCH SHIFT, 9:DETUNE, 10:ROTARY, 11:ANA-CHORUS, 12:TRI-CHORUS, 13:RING MOD, 14:Q-FILTER, 15:HIGH PASS, 16:LOW PASS, 17:SLOW GEAR, 18:LOFI

## Proven Preset Recipes

### Punk Rock

**Architecture: Clean amp + distortion pedal** (NOT amp distortion)

```
AMP: TYPE 1 (Fender Twin), GAIN: 5, MST: 90, BASS: 48-55, MID: 52-55, TREBLE: 52-58, PRES: 46-55
DS/OD: TYPE 5 (BLACK RAT) for aggressive punk, TYPE 0 (TUBE DR) for dirty street rock,
       TYPE 10 (OBSESSIVE DIST, OCD) for a more open punk-rock crunch (OCD VOLUME 55, TONE 50, GAIN 55;
       AMP 65 US TW GAIN 20, BASS 52, MID 58, TREBLE 50, PRES 42, MST 85;
       CAB US TWN 212, EL34, U87, DISTANCE 60, CENTER 25). PLX100 + 808 came out muffled for this style.
  - Punk: GAIN: 80-90, VOLUME: 80-85, TONE: 45-55
  - Street rock: GAIN: 70-80, VOLUME: 85, TONE: 42-48
CAB: TUBE: 1 (EL34), MIC: 0 (SM57) or 2 (U87), DISTANCE: 55-60, CENTER: 25-30
NS GATE: TYPE 2, SWITCH: 1, THRES: 28-32
REVERB: OFF (punk is dry)
DELAY: OFF
EQ: OFF
MOD: OFF
COMP: OFF
```

### Hard Rock / Heavy — Amp Distortion Style

**Architecture: High-gain amp cranked** (based on EXP GAIN factory preset)

```
AMP: TYPE 16 (Mesa Mark III DS), GAIN: 70-75, MST: 100, BASS: 35-55, MID: 60, TREBLE: 50, PRES: 65
DS/OD: OFF
CAB: TYPE 5, TUBE: 3 (6L6), MIC: 0 (SM57), DISTANCE: 100, CENTER: 0
FX/COMP: TYPE 6 (YELLOW COMP), SWITCH: 1
NS GATE: TYPE 0 (NOISE KILLER), THRES: 28-30
REVERB: ROOM, LEVEL: 18-40 (more for an open, epic sound; less for a tight, dry one)
```

### Ska / Reggae

**Architecture: Clean amp + light crunch + compressor**

```
AMP: TYPE 0 (Fender Deluxe), GAIN: 20-25, MST: 75, BASS: 28-30, MID: 50-52, TREBLE: 62-65, PRES: 55-58
DS/OD: TYPE 0 (TUBE DR), GAIN: 15-20, TONE: 55-60 (light crunch only)
FX/COMP: TYPE 7 (BLUE COMP), RATIO: 70-72 (high compression essential for ska staccato)
REVERB: TYPE 4 (SPRING), LEVEL: 18-22
CAB: TUBE: 0 (OFF) or 2 (EL84), MIC: 0 (SM57)
```

### Acoustic Simulation

**Limited by hardware — electric strings will always sound somewhat metallic.**

```
AMP: TYPE 52-54 (ACOUSTIC 1/2/3), GAIN: 10, MST: 80-85, BASS: 35-42, TREBLE: 55-65, PRES: 50-58
DS/OD: OFF
FX/COMP: TYPE 6 (YELLOW COMP), SWITCH: 1 (adds body/sustain)
REVERB: TYPE 0 (ROOM), LEVEL: 15-18, DECAY: 22-30
MOD: OFF (chorus makes it worse in practice)
CAB: TUBE: 0 (OFF), MIC: 2 (U87)
```

Tip: Tell user to use neck pickup and play with fingers for best acoustic simulation.

## Adapting Presets from guitarpatches.com

Presets from guitarpatches.com are HB100 format. To adapt:

1. Download: `curl -sL "https://guitarpatches.com/download.php?unit=DNAfxGIT&mode=download&ID={id}" -o <scratchpad>/patch.phb`. Some uploads are IR `.wav` files rather than presets; check the first bytes before treating one as JSON.
2. Change fileInfo: `"app": "HB80 Edit"`, `"device": "HB80"`, `"schema": "HB80 Preset"`, and a `preset_name` of 14 characters or fewer.
3. **Check CAB and AMP TYPE** against the catalogue (see the warning above).
4. Check DELAY format: HB100 DUAL DELAY uses "TIME A"/"TIME B"/"SUB A"/"SUB B", keep as-is.
5. Check the DELAY "FEEDBACK" key: HB100 may use "FEEDBACK" instead of "F.BACK", rename if needed.
6. If the user has no expression pedal, set `Exp.FUN_SWITCH` and `Exp.VOL_SWITCH` to 0. Uploads that differ only in what the expression pedal does may be the same file.
7. Record the source ID in the preset catalogue, `data/presets/CATALOGO.md`.

List what is available (IDs are in each card's `onclick`, `patches.php?mode=show&unit=DNAfxGIT&ID=…`): `curl -s "https://guitarpatches.com/patches.php?unit=DNAfxGIT&page=N"` for pages 1–3, newest first. The GE150 unit uses the same Mooer engine: `unit=GE150`. `data/presets/CATALOGO.md` lists the ones already adapted.

## Common Tone Problems and Fixes

| Problem | Likely Cause | Fix |
|---------|-------------|-----|
| "Suena a lata" (tinny) | AMP TREBLE/PRES too high, BASS too low | Lower TREBLE/PRES by 5-10, raise BASS by 5-10 |
| "Suena lejos" (distant) | CAB DISTANCE too high, CENTER too low, too much reverb | DISTANCE: 55-60, CENTER: 25-30, reduce REVERB LEVEL |
| "Suena sordo" (muffled) | TREBLE/PRES too low, DS/OD TONE too low | Raise TREBLE/PRES by 5-8, raise TONE |
| "Estridente" (harsh) | TREBLE/PRES too high, CAB too close/centered | Lower TREBLE/PRES, increase DISTANCE slightly |
| "Nasal" (nasal) | MID too high | Lower MID (e.g. 80→60) |
| "Mucho ruido" (noisy) | High gain without noise gate | Enable NS GATE, THRES: 30-40 |
| "No suena" (no sound) | Invalid CAB TYPE from HB100 preset | Set CAB TYPE to 0 |
| "Mucho eco" | DELAY/REVERB too high | Reduce LEVEL or turn OFF |
| "Suena a nada" (thin clean) | Drive pedal with GAIN at 0 | Don't turn TUBE DR down to 0: switch to FLEX BOOST (TYPE 3) with low gain + compressor |

## Preset Sources

- **guitarpatches.com**, unit `DNAfxGIT`: the only free source (HB100 format, adapt as above). The `GE150` unit uses the same Mooer engine.
- **fremenpresets.com**: paid (≈9 €/pack, 7 packs for the Core), generic by style, not by band.
- **choptones.com/collections/dnafx-git**: paid, with custom IRs.
- For a band no site covers, build the preset from scratch with the recipes above.

## Quick Workflow

1. **Research** the band's sound: search web for gear, influences, genre
2. **Pick architecture**: clean amp + pedal (punk/rock) OR high-gain amp (metal/heavy)
3. **Start from proven recipe** above, adjust to genre
4. **Always specify ALL values** — never say "medium" or "to taste"
5. **Write .phb file** in `data/presets/` with correct HB80 fileInfo, then run `pnpm check:data`: it fails on anything the pedal or the official editor would reject
6. **User tests**: with the dashboard in «En vivo», loading the .phb from the repo list is enough, with no need to save. Iterate on feedback using the tone problems table
