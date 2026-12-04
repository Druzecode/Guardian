# Guardian Game: content asset inventory (web port research)

Source: `Guardian.Game/Content/`. Sizes are on-disk bytes (KB = 1024 bytes). Research only; nothing was converted or changed.

## 1. Audio (`Audio/`)

| File | Format | Size (KB) | Duration / spec | Native browser support |
|---|---|---|---|---|
| `music_guardian.ogg` | Ogg Vorbis, stereo, 44.1 kHz, ~160 kbps | 2,419.5 | Looping music | Chrome, Firefox, Edge: yes. Safari: see section 6 |
| `sfx_shot.wav` | WAV PCM, 8-bit, mono, 11,025 Hz | 3.8 | SFX | Yes (all) |
| `sfx_hit.wav` | WAV PCM, 8-bit, mono, 11,025 Hz | 6.6 | SFX | Yes (all) |
| `sfx_level_up.wav` | WAV PCM, 8-bit, mono, 11,025 Hz | 6.0 | SFX | Yes (all) |
| `sfx_extra_life.wav` | WAV PCM, 8-bit, mono, 11,025 Hz | 6.1 | SFX | Yes (all) |
| `sfx_game_over.wav` | WAV PCM, 8-bit, mono, 11,025 Hz | 11.1 | SFX | Yes (all) |
| **Audio total** | | **2,453.2** (music 2,419.5 + SFX 33.7) | | |

## 2. Data (`Data/`)

| File | Format | Size (KB) | Browser support |
|---|---|---|---|
| `effects.json` | JSON (UTF-8), valid (checked with `node JSON.parse`) | 10.9 | `fetch(...).then(r => r.json())`, no conversion |

## 3. Fonts (`Fonts/`)

| File | Format | Size (KB) | Family / weight | Native support |
|---|---|---|---|---|
| `orbitron/Orbitron-Bold.ttf` | TrueType (static Bold) | 50.7 | Orbitron Bold (display) | Yes via `@font-face` |
| `orbitron/Orbitron-Variable.ttf` | TrueType (variable, wght axis) | 37.7 | Orbitron variable (fallback only in `UiFonts.cs`) | Yes via `@font-face` |
| `share-tech-mono/ShareTechMono-Regular.ttf` | TrueType | 42.3 | Share Tech Mono (body) | Yes via `@font-face` |
| `orbitron/OFL.txt` | Licence text | 4.4 | | n/a |
| `share-tech-mono/OFL.txt` | Licence text | 4.4 | | n/a |

No WOFF/WOFF2 exists yet. Converted sizes are not measured here; expect roughly 30-50% smaller for WOFF2 (typical, not verified on these files).

**Licences:**
- Orbitron: SIL Open Font License 1.1, Copyright 2018 The Orbitron Project Authors. Reserved Font Name "Orbitron", so a modified build may not reuse that name. Subsetting or converting to WOFF2 counts as a modification; keep the name in the licence and the file metadata, or rename.
- Share Tech Mono: SIL OFL 1.1, Copyright 2012 Carrois Type Design (Ralph du Carrois). Reserved Font Name "Share".
- Both OFL files must ship with any web build that includes the fonts.

## 4. Textures (`Textures/`)

Sizes in KB. Pixel dimensions are width x height. All PNG, 8-bit RGBA, non-interlaced (except `ui/avatar_source.png`, which is RGB).

### 4a. `classic/` (original 1x sprites, 14 files, 16.2 KB total)

| File | Pixels | KB |
|---|---|---|
| `cargo_ship.png` | 400 x 70 | 0.9 |
| `enemy_alien.png` | 98 x 45 | 0.5 |
| `enemy_comet.png` | 40 x 90 | 0.7 |
| `enemy_rock_big.png` | 95 x 45 | 2.0 |
| `enemy_rock_small.png` | 50 x 45 | 1.1 |
| `explosion_enemy_00.png` | 48 x 48 | 1.1 |
| `explosion_enemy_01.png` | 48 x 48 | 0.9 |
| `explosion_enemy_02.png` | 48 x 48 | 0.6 |
| `explosion_ship_00.png` | 75 x 75 | 1.5 |
| `explosion_ship_01.png` | 75 x 75 | 2.2 |
| `explosion_ship_02.png` | 75 x 75 | 2.7 |
| `explosion_ship_03.png` | 75 x 75 | 1.2 |
| `ship.png` | 75 x 75 | 0.7 |
| `shot.png` | 8 x 30 | 0.1 |

### 4b. `modern/` (2x sprites, 8 files, 211.4 KB total)

| File | Pixels | KB |
|---|---|---|
| `cargo_ship.png` | 1580 x 140 | 137.9 |
| `enemy_alien.png` | 196 x 90 | 12.4 |
| `enemy_comet.png` | 80 x 180 | 6.6 |
| `enemy_rock_big.png` | 190 x 90 | 20.0 |
| `enemy_rock_small.png` | 100 x 90 | 11.9 |
| `hud_ship_icon.png` | 56 x 56 | 5.2 |
| `ship.png` | 150 x 150 | 17.1 |
| `shot.png` | 16 x 60 | 0.2 |

### 4c. `fx/` (particle textures, 9 files, 15.9 KB total)

| File | Pixels | KB |
|---|---|---|
| `fx_debris_a.png` | 20 x 20 | 1.0 |
| `fx_debris_b.png` | 24 x 16 | 1.0 |
| `fx_debris_c.png` | 16 x 24 | 1.0 |
| `fx_glow.png` | 128 x 128 | 3.4 |
| `fx_ring.png` | 128 x 128 | 6.0 |
| `fx_smoke.png` | 64 x 64 | 1.5 |
| `fx_spark.png` | 16 x 16 | 0.2 |
| `shot_glow.png` | 48 x 108 | 1.5 |
| `star_glint.png` | 16 x 16 | 0.3 |

### 4d. `ui/` (about-screen avatar and ring, 4 files, 80.2 KB total)

| File | Pixels | KB | Used by code |
|---|---|---|---|
| `avatar_192.png` | 192 x 192 | 26.8 | No (`AboutScreen` uses `avatar_192_round`) |
| `avatar_192_round.png` | 192 x 192 | 30.2 | Yes (`AboutScreen.cs:55`) |
| `avatar_ring.png` | 204 x 204 | 6.6 | Yes (`AboutScreen.cs:65`) |
| `avatar_source.png` | 258 x 258 (RGB) | 16.6 | No (source image for the others) |

## 5. Download size and subsets

Exact on-disk totals (bytes):

| Subset | Contents | Bytes | KiB | MB (approx) |
|---|---|---|---|---|
| **Full Content** | everything | 2,997,509 | 2,927.3 | 3.0 |
| **Classic art only** | Audio (all) + Data + Fonts (incl. OFL) + Textures/classic | 2,682,662 | 2,620.7 | 2.7 |
| Classic art, no music | same, minus `music_guardian.ogg` | 205,088 | 200.3 | 0.2 |
| Modern + fx only (extra for modern mode) | Textures/modern + Textures/fx | 232,751 | 227.3 | 0.2 |
| UI textures | Textures/ui | 82,096 | 80.2 | 0.1 |

Notes:
- The music OGG is about 81% of the full download (2,477,574 of 2,997,509 bytes, about 83%). Any web build that wants a small first load should stream or lazy-load it.
- "Classic art only" drops `Textures/modern`, `Textures/fx` and `Textures/ui`. Those are the pieces the classic mode does not draw. `fx` is only used by the modern particle path (see `effects.json`).
- Dropping `ui/avatar_192.png` and `ui/avatar_source.png` (not referenced at runtime) saves 43.4 KB.

## 6. Conversions needed for web

| Asset | Problem | Suggested conversion |
|---|---|---|
| `music_guardian.ogg` | Safari/iOS Ogg Vorbis support is uncertain (see below). Only `.ogg` exists. | Add an MP3 (widest support) as a second `<source>`. Use `ffmpeg -i music_guardian.ogg -codec:a libmp3lame -q:a 4 music_guardian.mp3` (about 160-190 kbps, roughly 2.3-2.5 MB; measure). Optional AAC: `ffmpeg -i music_guardian.ogg -c:a aac -b:a 128k music_guardian.m4a`. |
| `effects.json` `sounds.music_guardian.file` | Declares `Audio/music_guardian.wav`, but no WAV exists (the .NET loader prefers the OGG). A web port must point at the real file. | Update the path to the chosen format (or keep the `.ogg` name and add the MP3 `<source>`). |
| `sfx_*.wav` (5 files, 33 KB) | None. 8-bit PCM WAV plays everywhere. | Optional: convert to OGG+MP3 pairs to match the music, but the saving is about 20 KB. Not worth it. |
| TTF fonts (3 files, 130.6 KB) | Works, but TTF is not compressed. | Convert to WOFF2 with fontTools: `pyftsubset` for a subset, or `python -m fontTools.ttLib --flavor woff2 -o X.woff2 X.ttf`. Keep the OFL text with the font. Skip `Orbitron-Variable.ttf` if the web port only uses the Bold face (it is a fallback only in `UiFonts.cs`). |
| PNG textures | Supported everywhere. The `modern/cargo_ship.png` at 1580x140 (137.9 KB) is the largest single image. | Optional: WebP or pngquant to cut size. Not required for support. |
| `avatar_source.png` | Source file, not needed at runtime. | Leave out of the web build. |

### Safari and Ogg Vorbis (checked)

- Caniuse lists iOS Safari as unsupported through 17.3, partial in 17.4-18.3, and supported from 18.4 onward. Source: <https://caniuse.com/ogg-vorbis> and <https://caniuse.com/vorbis>.
- WebKit bug tracker comments (search snippets only, not read in full) suggest an OGG file played in `<audio>` on iOS 26. Related bugs: <https://bugs.webkit.org/show_bug.cgi?id=258081> and <https://bugs.webkit.org/show_bug.cgi?id=183852>. Treat as unconfirmed.
- Conclusion: treat Ogg Vorbis as unreliable on Safari and iOS below 18.4. Always provide MP3 as a fallback. The source list is still worth keeping, since it lets browsers that prefer OGG use it.
- Web Audio `decodeAudioData` on Safari follows the same codec support, so the same MP3 fallback applies there.
- Not verified on a real device. Test on iOS 17 and iOS 18.4+ before relying on the MP3-only fallback.

## 7. Browser support summary

| Format | Chrome / Edge / Firefox | Safari (macOS) | iOS Safari | Verdict |
|---|---|---|---|---|
| Ogg Vorbis (`.ogg`) | Yes | Unreliable / verify | Unreliable below 18.4 | Keep, but add MP3 |
| MP3 (`.mp3`) | Yes | Yes | Yes | Use as fallback (recommended) |
| AAC in M4A (`.m4a`) | Yes | Yes | Yes | Optional alternative |
| WAV PCM (`.wav`) | Yes | Yes | Yes | Supported. Keep for SFX. |
| PNG | Yes | Yes | Yes | Supported |
| TTF / OTF | Yes | Yes | Yes | Supported (larger than WOFF2) |
| WOFF2 | Yes (all current) | Yes | Yes | Preferred for web |
| JSON | Yes (native `fetch`) | Yes | Yes | Loads as-is |

## 8. `Data/effects.json` structure

Valid JSON. Top-level keys (7), all plain values, no comments or trailing commas:

| Key | Type | Contents |
|---|---|---|
| `schemaVersion` | number | `1` |
| `reduceEffects` | object | `particleScale`, `shake`, `screenFlash` (reduced-motion settings) |
| `emitters` | object of 19 emitters | Particle definitions: `texture` (name or array), `blend` (`additive`/`alpha`), `anchor`, `count`, `lifetimeMs` [min,max], `speed`, `angleDeg`, `gravity`, `scale`, `rotationDegPerSec`, `colorRamp` (`#RRGGBBAA` strings), optional `alignToVelocity` |
| `classicFrames` | object of 2 | Sprite-sheet animations: `explosion_enemy`, `explosion_ship`. Each has `textures`, `frameMs`, `size`, `anchor` |
| `sounds` | object of 6 | `file` (`Audio/...`), `kind` (`effect`/`music`), `volume`, `maxVoices`, and for music `loop`, `duckOnPause`, `startOn`, `stopOn` |
| `classicAudio` | object | `singleVoice`, `volumeScale` |
| `events` | object of 11 | Game events (`ShotFired`, `EnemyDestroyed`, `RockSplit`, `EnemyMissed`, `EnemyLeftField`, `ShipHit`, `ShipRespawned`, `LevelReached`, `ExtraLife`, `RockSpeedUp`, `GameOver`). Each has a `modern` and a `classic` block with `emitters` / `emittersByType` / `frames` / `sound` / `flash` / `shake` / `hud` / `music` / `shipEffect` |

Browser loading: plain JSON, load with `fetch` and no conversion. The colour strings are `#RRGGBBAA` (not CSS-ready in all cases; an 8-digit hex is supported in modern browsers, but parse them explicitly if you need numbers). The `sounds.music_guardian.file` value is a `.wav` path that does not exist; see section 6.

## 9. Open questions

- Is the Safari Ogg Vorbis status (iOS 18.4+ supported, earlier not) confirmed on a real device? Not tested here.
- Does the web port need the `Orbitron-Variable.ttf` at all, or is the static Bold enough?
- Should `classic` be the default web art set, given it is 16 KB against 216 KB for modern?
