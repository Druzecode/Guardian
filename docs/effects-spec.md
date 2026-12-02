# Guardian – Effects and Audio Spec (renderer contract)

The simulation (`Guardian.Core`, `GameEvents.cs` at 4eb5d48) emits events; it never calls the renderer. The renderer and audio layer react to each event using **`Guardian.Game/Content/Data/effects.json`**. This doc describes that file. Visual priorities and rationale are in `docs/art-direction.md` section 4; HUD element layouts are in `docs/ui-spec.md`.

Validate after any edit: `python tools/art/validate_effects.py` (checks every reference, that all events are present in both modes, and the particle budget).

## 1. Events (as they exist in `GameEvents.cs`)

`ShotFired`, `EnemyDestroyed`, `RockSplit`, `EnemyMissed`, `EnemyLeftField`, `ShipHit`, `ShipRespawned`, `LevelReached` (called `LevelUp` in the task brief), `ExtraLife`, `RockSpeedUp`, `GameOver`. The brief listed nine; `ShipRespawned` and `RockSpeedUp` exist in the code too. All eleven have an entry, with an empty response where nothing is shown, so the renderer can treat a missing entry as a bug.

Assumption to confirm with the Lead Developer: the doc comment on `EnemyDestroyed` says it is "not raised for the big rock's split … which is raised in addition". I read it as: a shot on a big rock raises **both** `EnemyDestroyed(BigRock)` and `RockSplit`. If only `RockSplit` is raised, move the big-rock explosion emitters into `RockSplit`.

## 2. File layout

```
schemaVersion      1
reduceEffects      { particleScale, shake, screenFlash }   applied when "Reduce effects" is on
emitters           { <id>: emitter }                        particle recipes (modern mode)
classicFrames      { <id>: { textures[], frameMs[], size[w,h], anchor } }   original explosion frames
sounds             { <id>: { file, kind, volume, ... } }
classicAudio       { singleVoice, volumeScale }
events             { <EventName>: { modern: response, classic: response } }
```

Flat on purpose: no inheritance, no expressions. Strings in `{Braces}` are filled from the event record's property of that name (`{Points}`, `{Penalty}`, `{NewLevel}`).

### 2.1 Emitter

| Field | Meaning |
|---|---|
| `texture` | name in `Textures/fx/` (a string, or a list: one is picked at random per particle) |
| `blend` | `additive` or `alpha` |
| `anchor` | `enemyCenter` (centre of the enemy's draw rectangle, from the event's X/Y + the `EnemyCatalog` size), `shipCenter`, `shotMuzzle` (top of the shot) |
| `count` | particles spawned at once (a burst; no continuous emitters in this file) |
| `lifetimeMs` | `[min,max]`, random per particle |
| `speed` | `[min,max]` px/s, logical (canvas) px |
| `angleDeg` | `[min,max]`, 0 = right, 90 = down (screen space) |
| `gravity` | px/s² added to vertical velocity (positive = down, negative = rises) |
| `scale` | `[start,end]` multiplier of the texture's **logical** size (texture px / 2), interpolated over the lifetime |
| `rotationDegPerSec` | `[min,max]`, random per particle |
| `alignToVelocity` | optional bool; rotate the sprite to its velocity (sparks) |
| `colorRamp` | ≥ 2 stops `#RRGGBBAA`, spread evenly over the lifetime, linear. Alpha is the fade. Renderer premultiplies |

World-to-screen: event coordinates are world coordinates; add `PlayfieldTopOffset` (60) when drawing (art-direction 2.3).

### 2.2 Event response (`modern` and `classic`)

| Field | Mode | Meaning |
|---|---|---|
| `emitters` | modern | emitter ids fired when the event arrives |
| `emittersByType` | modern | like `emitters`, picked by `EnemyType` (`SmallRock`, `BigRock`, `Comet`, `Alien`); big-rock halves are `SmallRock` |
| `perEnemy` | modern | `ShipHit` only: the sim clears all enemies without per-enemy events, so the renderer remembers the enemies it drew last frame and fires `emitters` at each, `staggerMs` apart, ordered by distance to the ship |
| `frames` | classic | id in `classicFrames`; played non-blocking at the anchor |
| `flash` | modern | `{target: ship / enemy / cargoRim, color, alpha, durationMs}`. A tint only multiplies, so draw the sprite again additively |
| `shake` | modern | `{amplitudePx, durationMs}`, linear decay; HUD does not shake |
| `shipEffect` | modern | `invulnerable_blink`: `{durationMs, hz, alpha:[lo,hi]}` |
| `sound` | both | `{id, volume?, pitchJitter?}`; id from `sounds` |
| `hud` | both | list of reactions (table below) |
| `music` | both | `stop` |

HUD reaction ids (positions and styling are in `ui-spec.md`): `floating_score` (text, color, optional `anchor: missLine`), `score_pop`, `pip_fill` (`pulseMs`), `pips_reset` (`onlyIf: ByMisses`), `life_lost` (`flashMs`), `life_gain` (`popMs`, `flashColor`), `level_banner`, `level_banner_line2`, `level_bar_reset`, `screen_transition` (`to`, `delayMs`).

### 2.3 Sound

`kind`: `effect` (SoundEffect, in memory) or `music` (Song, streamed). `maxVoices`: concurrent instances; extra plays are dropped. `skipIfSameTick`: don't play if one of the listed events was raised in the same simulation update. `loop`, `duckOnPause` (volume multiplier while paused), `startOn`/`stopOn` (events or screens) apply to music.

## 3. Event table

| Event | Modern (visual / shake / flash) | Sound | HUD | Classic mode |
|---|---|---|---|---|
| `ShotFired` | `muzzle_flash` (80 ms) | `sfx_shot` | – | `sfx_shot` only |
| `EnemyDestroyed` | by type: rock `explosion_core/sparks/smoke` + `rock_debris`; comet `comet_core/sparks` + smoke; alien `alien_core/sparks` + smoke | `sfx_hit` (±10% pitch) | `floating_score` "+Points", `score_pop` | `explosion_enemy` frames (50/30/50 ms), `sfx_hit` |
| `RockSplit` | `split_burst` (8 sparks) + 60 ms additive flash on the rock | **none** (the destroy sound already played) | – | nothing extra |
| `EnemyMissed` | `miss_core` + `miss_sparks` at the miss line, 150 ms red rim flash on the cargo ship, shake 2 px / 120 ms | `sfx_hit` at 70% | `pip_fill`, red `floating_score` "-Penalty" | `explosion_enemy` frames, `sfx_hit` |
| `EnemyLeftField` | nothing (silent removal) | **none** | – | nothing |
| `ShipHit` | `ship_blast`, `ship_ring`, `ship_sparks`, `ship_smoke`, `wipe_ring` + per-enemy `wipe_sparks/smoke` chain; 60 ms white ship flash; shake 6 px / 250 ms | `sfx_hit` | `life_lost`, `pips_reset` when `ByMisses` | `explosion_ship` frames (50/50/50/80 ms), `sfx_hit`; the enemy wipe is instant and silent, as in the original; no shake, no flash |
| `ShipRespawned` | `invulnerable_blink` 1.5 s, 8 Hz, alpha 0.4–1.0 | **none** | – | no blink (the original had no invulnerability) |
| `LevelReached` | – | `sfx_level_up` (skipped if `ExtraLife` fires the same tick) | `level_banner`, `level_bar_reset` | silent; bar reset only, no banner |
| `ExtraLife` | – | `sfx_extra_life` | `life_gain`, "+1 LIFE" second banner line | silent (lives icon just updates) |
| `RockSpeedUp` | – | **none** | – | nothing |
| `GameOver` | – | `sfx_game_over`; music stops | `screen_transition` to the Game Over screen after 1000 ms (lets the ship explosion play) | silent; music stops; same transition |

Classic mode (the sprite toggle): original 3-frame enemy and 4-frame ship explosions drawn at the enemy/ship centre (the original offsets vary by enemy type and are not reproduced), no particles, no shake, no flash, no floating text or banners, single shared sound voice like the original `PlaySound` (a new sound cuts the previous one), volumes at 1.0. The HUD layout stays the new one. Frame times are the original `Sleep` values (`Rocks.cpp:220-223`, `Player.cpp:138-144`; last-frame hold approximated), but non-blocking.

Particle budget (checked by the validator): worst single event is `ShipHit` with 169 particles assuming 12 enemies on screen; the global live limit is 400. With "Reduce effects", multiply counts by `particleScale` (0.5), skip shake and screen flashes.

## 4. Audio files

The three originals were copied byte-for-byte from `Original/` into `Guardian.Game/Content/Audio/` with clean names. The three `new` sounds are synthesised by `python tools/audio/make_sounds.py` (stdlib only, deterministic: square/pulse waves with decay envelopes, plus noise for the game-over rumble) in the same format family as the originals. Nothing was downloaded. **I could not listen to them**: the format, length and determinism are verified, but the project owner should audition them and tell me what to change (pitch, tempo and volume are all constants in the script and `volume` in `effects.json`).

| New file | Original | Format | Length | Size | Used for |
|---|---|---|---|---|---|
| `sfx_shot.wav` | `Shot.wav` | PCM 8-bit, mono, 11025 Hz | 0.35 s | 3.9 KB | `ShotFired` |
| `sfx_hit.wav` | `Hit.WAV` | PCM 8-bit, mono, 11025 Hz | 0.61 s | 6.8 KB | `EnemyDestroyed`, `EnemyMissed`, `ShipHit` (as in the original: `Rocks.cpp:213`, `Player.cpp:123`) |
| `sfx_level_up.wav` | **new** (synthesised) | PCM 8-bit, mono, 11025 Hz | 0.55 s | 6.2 KB | `LevelReached` (modern mode): rising C-E-G-C arpeggio, pulse wave |
| `sfx_extra_life.wav` | **new** | PCM 8-bit, mono, 11025 Hz | 0.56 s | 6.2 KB | `ExtraLife`: fast bright six-note run on a narrow pulse |
| `sfx_game_over.wav` | **new** | PCM 8-bit, mono, 11025 Hz | 1.03 s | 11.4 KB | `GameOver`: slow descending G-E-C then a low drone with noise rumble |
| `music_guardian.ogg` | `Guardian Music.wav` (converted) | Ogg Vorbis (quality 5), stereo, 44100 Hz | 143.6 s | **2.5 MB** (the 25.3 MB WAV was removed from the shipped content) | looping background music, starts on new game, stops on `GameOver`, ducked to 30% while paused |

Notes for the implementer:
- The two effects are low-fidelity 8-bit/11 kHz by design (2001). Don't resample or filter them; MGCB's SoundEffect importer keeps the rate. The shot (0.35 s) is longer than the fire repeat, so overlaps happen: `maxVoices` 3 for the shot, 4 for the hit.
- The music ships as OGG to keep the download small (25.3 MB → 2.5 MB). `effects.json` still lists `Audio/music_guardian.wav`; `AudioPlayer` swaps the extension to `.ogg` and falls back to the WAV if the OGG is missing. The original uncompressed track is still in `Original/Guardian Music.wav`. Regenerate the OGG with `tools/audio/make_music_ogg.py` (needs `soundfile`, installed in a throwaway venv, see the script header; it streams in blocks because encoding the whole file in one write crashes libsndfile on Windows). The decoded OGG matches the WAV's length and level (RMS 0.098 vs 0.099).
- The original played all effects through one `PlaySound(..., SND_ASYNC)` channel, so a new sound cut the previous one. Modern mode allows overlap; classic mode sets `singleVoice`.

### Events with no sound (flagged)

`RockSplit` (covered by the destroy sound), `EnemyLeftField`, `ShipRespawned` and `RockSpeedUp` have no sound. `LevelReached`, `ExtraLife` and `GameOver` now use the new sounds in **modern mode only**: classic mode stays silent for them, as the original was. If `LevelReached` and `ExtraLife` arrive in the same tick (level 4, 8, 12), only `sfx_extra_life` plays (`skipIfSameTick`).

## 5. Open points

1. `EnemyDestroyed` / `RockSplit` double raise (section 1): confirm.
2. Menu music: none (the original had no menu); music is gameplay-only.
3. Mass clear needs the renderer to remember last frame's enemies (`perEnemy`); alternatively the sim could add a list to `ShipHit`.
4. Ship-hit sound: the single original `Hit.WAV` is reused; a lower pitch for the ship would be a data-only change (`pitch`), not currently set.
