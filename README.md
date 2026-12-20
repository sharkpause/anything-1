# CHIMEWORKS

A zero-dependency acoustic marble & physics sequencer built with **Canvas 2D**, **ES Modules**, and the **Web Audio API**.

Draw angled resonator bars, drop rhythmic marble emitters, curve trajectories with gravity wells and repulsors, and weave looping melodies through paired portals — every bar's length automatically quantizes to the active musical scale.

## Features

- **5 Synthesized Acoustic Instruments** (pure Web Audio, zero audio files):
  - **Marimba** — warm sine fundamental, decaying 4th harmonic overtone, soft mallet click
  - **Brass Bell** — shimmering inharmonic additive partials
  - **Glass Chime** — delicate high-register partials with subtle vibrato
  - **Sub Pluck** — low-pass filtered bass triangle with pitch-drop transient
  - **Woodblock (Perc)** — crisp rimshot/woodblock pulse
- **Soundstage FX** — stereo panning from hit position, synthesized warm hall convolution reverb, BPM-synced dotted-eighth ping-pong delay, and master dynamics compressor.
- **Physics Playground** — sub-stepped capsule collisions (no tunneling), physical bar bending vibration on impact, attractor/repulsor gravity wells, paired portals, and Zero-G orbit mode.
- **6 Musical Scales** — Major Pentatonic, Minor Pentatonic, Hirajoshi, Lydian, Dorian, and Whole Tone with root note and octave shift.
- **4 Built-in Sculptures**:
  - *Kyoto Rain* — Hirajoshi marimba & glass chime cascade with portal loop
  - *Clockwork Fugue* — symmetric opposing emitters with brass bells & sub bass
  - *Orbital Chimes* — Zero-G central attractor ring
  - *Ricochet Studio* — up-tempo pinball groove with woodblocks & repulsor bumper
- **Share & Save** — copy URL-hash share links (`#patch=...`), export/import `.chimeworks.json` patches, and full undo/redo history.
- **Warm Atelier & Warm Studio Themes** — tactile light parchment and dark matte slate palettes.

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / Pause simulation |
| `1` – `6` | Switch tool (Bar, Emitter, Well, Portal, Select, Erase) |
| `Shift` + Drag | Snap bar angle to 15° increments (or place repulsor well) |
| `D` | Drop marble burst from emitters |
| `M` | Clear active marbles |
| `Ctrl/Cmd + Z` | Undo (`+ Shift` or `Ctrl+Y` to Redo) |
| `Delete` / `Backspace` | Delete selected element |
| Double-click (Select tool) | Drop a test marble at cursor |

## Local Development

Requires Node.js 20+ (no `npm install` dependencies needed).

```bash
npm run dev
```

Then open `http://127.0.0.1:4173`.

## Testing

```bash
npm test
```

Runs unit and headless physics simulation tests via Node's built-in `node:test` runner, verifying scale quantization, bounce reflection, cooldowns, portal teleportation, serialization round-trips, and sustained musical activity across all 4 presets.

## Deploying to GitHub Pages

This repo includes [`.github/workflows/pages.yml`](.github/workflows/pages.yml). To enable hosting, go to **Settings → Pages** in GitHub and set **Source** to **GitHub Actions**.
