# Guardian – Art Direction Spec (.NET / MonoGame port)

Status: **draft for Lead Developer review** (task D1). No final assets exist yet.
Inputs: `CLAUDE.md`, `docs/design-discovery.md`, `docs/build-plan.md`, and the original BMPs in the repo root (inspected: sizes, palettes and a contact sheet of every used sprite).

## 0. Decisions this spec builds on

| Decision | Value |
|---|---|
| Framework | MonoGame **DesktopGL** |
| Logical resolution | **790×570**, fixed. Scale the whole canvas to the window with letterboxing; never reflow. |
| Direction | Incremental modernization. Same game, same silhouettes, cleaner and lit. |
| Final assets | 32-bit **PNG with alpha**, made by cleaning up / upscaling the originals (no new art). |
| Stretch goal | "Classic 2001 sprites" toggle. We keep 1× BMP→PNG conversions of every original sprite. |

**Design principle:** a player who remembers the 2001 game should recognise every object at a glance. Modernization = transparency, smoother shading, light and motion. It is not new shapes.

**Sizing principle (important for the `EnemyType` table):** every object has a **logical size** in the 790×570 canvas. Logical sizes and gameplay hitboxes are **identical to the originals**, with no exceptions. Modern textures are authored at **2× the logical size** and drawn into a destination rectangle of the logical size, so the classic (1×) and modern (2×) texture sets are interchangeable with no gameplay or layout code changes. The data table references logical sizes only.

## 1. Palette and overall look

### 1.1 Mood
Deep-space, high-contrast, slightly neon. Dark navy field, silver-and-teal hardware (as in the original ship and cargo ship), hot orange/yellow explosions. Additive light (glow) is the main "modern" ingredient.

### 1.2 Palette
Derived from the 16 colors actually used by the originals (silver `#C0C0C0`, grey `#808080`, teal `#008080`, green `#008000`/`#00FF00`, red `#FF0000`, yellow `#FFFF00`, white), then smoothed into ramps for shading.

| Role | Hex | Used for |
|---|---|---|
| Space deep | `#05070F` | Background base (replaces pure black) |
| Space mid | `#0B1330` | Background gradient toward top / nebula |
| Nebula accent | `#1B2A5E` @ ≤25% alpha | Optional faint nebula layer |
| Hull light | `#E4E8EE` | Ship / alien / cargo highlights |
| Hull mid | `#C0C0C0` | Original silver (base tone) |
| Hull dark | `#6E7480` | Shaded hull, rock mid-tone |
| Teal accent | `#12A3A3` (base `#008080`) | Ship trim, cargo ship, UI accent / selection |
| Teal glow | `#4FE8E0` | Engine glow, UI highlights, shot core outer |
| Alien green | `#3CFF6E` (base `#00FF00`) | Alien dome lights, "good" HUD states |
| Rock light / mid / dark | `#B4B0A8` / `#7C7872` / `#3E3C3A` | Rock ramp (original is grey noise; we give it a lit side) |
| Comet core / tail | `#FFFFFF` / `#8FD8FF` | Comet head, ice-blue tail |
| Shot | core `#FFF4E0`, glow `#FF3B30` | Player shot (original is red/black) |
| Fire ramp | `#FFFFFF` → `#FFE45C` → `#FF9A1F` → `#FF3B1F` → `#7A1410` | Explosions |
| Warning | `#FF3B30` | Lives low, ship-hit flash, missed-rock pips |
| HUD text | `#E8F4FF` | Primary text |
| HUD dim | `#7F93B5` | Labels |
| HUD panel | `#060A1A` @ 70% alpha, 1 px `#12A3A3` @ 60% border | Panels |

### 1.3 Background (must-have)
Procedural **parallax starfield**, three layers scrolling downward (the direction enemies fall) so the ship feels like it is moving forward:

| Layer | Stars | Size | Speed | Brightness |
|---|---|---|---|---|
| Far | ~120 | 1 px | 6 px/s | 35–50% |
| Mid | ~60 | 1–2 px | 16 px/s | 55–75% |
| Near | ~25 | 2 px, a few with a 4 px cross glint | 38 px/s | 85–100% |

- Stars are drawn in code from a 1×1 white pixel (and one 8×8 `star_glint` sprite); no full-screen texture needed. Slight random twinkle (±15% alpha, 1–3 s period).
- Vertical gradient `#0B1330` (top) → `#05070F` (bottom) behind the stars.
- Optional (nice-to-have): one low-alpha nebula texture `bg_nebula.png` (790×570, @2× authored = 1580×1140), scrolling at 3 px/s. Reuse of the unused `BITMAP1.BMP`/`BMP00006.BMP` is **not** planned. They are unused 16-color textures.
- **Contrast rule:** the backdrop stays dark and low-saturation behind gameplay sprites. Nothing in the backdrop may exceed the brightness of enemies, which would hurt readability.

### 1.4 Light
- **Additive glow (must-have):** `BlendState.Additive` for shot glow, engine glow, explosion flash and particles. Sprites are alpha-blended (`BlendState.AlphaBlend`, premultiplied).
- **Bloom (nice-to-have):** a single post-process (threshold → 2-pass Gaussian blur → add) over a render target, with a settings toggle. The game must look right with bloom **off**, since glow sprites carry the look. Bloom only adds polish. Implementation note for the Lead Dev: DesktopGL shaders need `mgfxc`, which currently builds on Windows only; this is fine for our Windows-first target but is a cross-platform caveat.
- **Optional CRT/scanline filter:** only as part of the classic mode, if at all. Not in scope now.

### 1.5 Typography
- Display/headings: a geometric sci-fi face. **Proposal: Orbitron** (SIL OFL). Body/numbers: **Share Tech Mono** (SIL OFL), so digits don't jitter as the score changes.
- Fonts are baked to MonoGame `SpriteFont` at 14/18/28/48 px.
- **Open item:** confirm the OFL licenses and bundle the license text in `Content/Fonts/`. Fallback if the user prefers no third-party fonts: a hand-built 8×8 bitmap font, which also suits the classic mode.

## 2. Sprite list: sizes and hitboxes

All sizes are in logical px (790×570 canvas). "Texture" is the modern PNG size (2×). "Classic" is the 1× BMP→PNG conversion. Anchor = top-left of the logical rectangle unless noted (same as the original `x1,y1`).

### 2.1 Table

| Sprite | Original source | Logical size | Modern texture | Classic texture | **Gameplay hitbox** | Notes |
|---|---|---|---|---|---|---|
| Ship | `bmp00001.bmp` (`IDB_SHIP`) | 75×75 | 150×150 | 75×75 | **74×75**, left-aligned (the original `Rock::HitShip` uses `x..x+74`) | Draw x = `cx/2 − 39 + move` as before |
| Small rock | `BMP00002.BMP` | 50×45 | 100×90 | 50×45 | **50×45** | Grey noise ellipse → lit ellipse (same silhouette) |
| Big rock | `BIG.BMP` | 95×45 | 190×90 | 95×45 | **95×45** | Elongated ellipse; splits on hit |
| Big-rock halves | reuse `BMP00002.BMP` | 50×45 | 100×90 | 50×45 | **50×45** | The original spawns halves as small rocks (`Rock.cpp:66`), so they are the **same sprite and size as the small rock**. See variant note below |
| Comet | `BMP00003.BMP` | 40×90 | 80×180 | 40×90 | **40×90** | White teardrop, bulb leading (down), tail up |
| Alien | `BMP00007.BMP` | 98×45 | 196×90 | 98×45 | **98×45** | Flying saucer, three green dome lights |
| Player shot | `BMP00005.BMP` (`IDB_SHOT2`, 8×30) | 8×30 | 16×60 | 8×30 | **8×30** | Glow is a **separate** additive sprite, so the hitbox stays 8×30 |
| Shot glow | new (generated) | 24×54 | 48×108 | – | none | Additive halo drawn under the shot, centred on it. Visual only |
| Cargo ship | `BMP00011.BMP` (`IDB_CARGO`) | 400×70 | 800×140 | 400×70 | **none** (never hit) | See 2.3 |
| Ship explosion | `id_shipe.bmp`, `bmp00012–14` | 75×75 ×4 frames | particles (below) | 75×75 ×4 | none | Classic = 4 original frames |
| Enemy explosion | `BMP00008–10` | 48×48 ×3 frames | particles (below) | 48×48 ×3 | none | Classic = 3 original frames |
| Ship icon (HUD lives) | derived from ship | 28×28 | 56×56 | – | none | |

### 2.2 Size changes versus the originals (the list the Lead Dev asked for)

**There are no changes to any logical sprite size or hitbox.** For the `EnemyType` data table use exactly:

| EnemyType | Logical size (w×h) | Hitbox (w×h) | Original ID |
|---|---|---|---|
| SmallRock | 50×45 | 50×45 | width 50 |
| BigRock | 95×45 | 95×45 | width 95 |
| RockHalf | 50×45 | 50×45 | (small rock, spawned by split) |
| Comet | 40×90 | 40×90 | height 90 |
| Alien | 98×45 | 98×45 | width 98 |
| Player ship | 75×75 | 74×75 | – |
| Player shot | 8×30 | 8×30 | – |

Things that **do** differ, none of which touch the data table:
1. **Texture resolution** is 2×, but drawn into the logical rectangle.
2. **Alpha:** the original black background becomes transparent, so the visible silhouette (rather than the black rectangle) is the sprite's edge. Hitboxes still use the full logical rectangle, as in the original. Ellipse corners are therefore "hit" even though they are transparent, which is a deliberate preservation of original feel.
3. **Cargo ship visible area:** see 2.3.
4. **Explosion frames** are replaced by particle effects in modern mode (section 4).
5. **Shot glow and engine glow** are extra additive sprites that extend past the logical rectangle. They have no hitbox and don't affect the table.

**Optional deviation, off by default, Lead Dev / user to decide.** Rect hitboxes feel unfair at two spots: the narrow comet tail (top ~35 px of a 40×90 rect is mostly empty) and the ellipse corners. If playtesting says so, a tuned `HitInset` field per EnemyType (e.g. comet 32×70 aligned to the bulb) is a one-line data-table change. I recommend building the field (default `0,0,0,0`) and **not** using it until the game is playable.

**Halves variant.** The original gives both halves the identical small-rock sprite and a diagonal drift. For modern mode I'd like to give halves a visible "freshly cracked" look (a hot-orange rim fading over ~0.4 s, tint only, applied with `SpriteBatch` color), using the same texture and size. This is optional polish (nice-to-have), no separate asset.

### 2.3 Cargo ship and layout anchors
- The original blits only the **top 50 rows** of the 400×70 cargo image at `y = cyClient − 70` (`Guardian.cpp:235`), centred horizontally (`x = cx/2 − 200`). Art authored as 400×70, so the full image is drawn in the new version (`y = 570 − 70 = 500`). The extra 20 rows are the hull's lower edge, as authored.
- The art shows the cargo ship's bow/cockpit seen from behind (teal and silver wedge). Modern version: add window lights (amber), an additive teal engine/shield strip along the top edge, and slow pulse. Silhouette unchanged.
- Ship Y = `cyClient − 154`; shot spawn Y = `cyClient − 175`; missed-rock line = `cyClient − 30`; ship horizontal clamp is `SHIP_MOVE` from each edge. **Spec assumption:** `cyClient` = 570 in the new game.

> **Open question for the Lead Dev:** in the original, `cyClient` was the *client area* of an 790×570 *outer* window minus the status bar, so the effective playfield was probably ~480 px tall (the ship sat at roughly y≈326, not 416). In the new fixed 790×570 canvas, the same formulas yield about 90 px more fall distance. Options: (a) keep the formulas with `cyClient = 570` and tune fall speeds, (b) use `cyClient ≈ 480` and give the HUD/cargo ship the rest of the canvas. I lean **(a)**: the HUD overlays the top 32 px (section 3), and the extra distance only lengthens reaction time slightly. Please confirm by measuring the original.

### 2.4 Explosion effects (what replaces the frames)

| Asset | Logical size | Texture | Use |
|---|---|---|---|
| `fx_spark` | 8×8 | 16×16 | Hot fast particles, additive, stretched along velocity |
| `fx_glow` | 64×64 | 128×128 | Soft radial gradient: flash, shot halo, engine glow, shockwave base |
| `fx_smoke` | 32×32 | 64×64 | Dark puff, alpha-blended, rock explosions only |
| `fx_debris_a/b/c` | 10×10 / 12×8 / 8×12 | 2× | Rock chunks, rotating, rock explosions |
| `fx_ring` | 64×64 | 128×128 | Thin shockwave ring, scales 0.2→1.6 over 0.3 s |
| `fx_flash` | 1×1 | 1×1 | White pixel for full-screen flash overlay |

Explosion footprint should roughly match the originals: enemy ≈ 48×48 and ship ≈ 75×75 core with particles spreading to ~1.5× that.

## 3. HUD and screens (replace the status bar, menus and dialogs)

Layout grid: 790×570, 16 px outer margin, 8 px base spacing unit. All HUD elements are drawn last, unscaled by game effects (the HUD does not shake).

### 3.1 In-game HUD
A single translucent **top bar**, 790×32, panel style from 1.2, with three zones. It overlays the playfield: enemies spawn below it, and the bar is semi-transparent.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ PILOT  DREW        SCORE 000450        LEVEL 2  ▕███░░░░░▏     ▲▲▲   ACC 72% │  y = 0..32
└──────────────────────────────────────────────────────────────────────────────┘
 x=16 (left)         x≈210               x≈395 (center)           x≈610 / 774 (right)
```

| Element | Position | Spec |
|---|---|---|
| Pilot name | left, x=16 | Label "PILOT" dim 12 px, name bright 14 px, truncated to ~12 chars |
| Score | x≈210 | "SCORE" dim label + 6-digit zero-padded value, 18 px mono. On score gain: value pops to 115% for 120 ms and tints teal |
| Level + progress | center | "LEVEL n" 14 px plus a 90×6 bar showing progress through the current 500-point step (`Score % 500 / 500`). At cap (level 12) shows "MAX" |
| Lives | x≈610, right-aligned group | One 28×28 ship icon per life (up to 7 shown, then "×n"). Lost life: icon flashes red and fades out over 300 ms. Extra life: icon pops in with a green flash |
| Accuracy | x=774, right-aligned | "ACC" + `hits/shots`% (shows "--" before the first shot). 14 px |

**Cargo-breach indicator** (the "3 missed rocks = a life" mechanic, not shown in the original status bar): three small 12×12 pips in a row, centred on the cargo ship's top edge at `y≈488`. Empty = dim teal outline, filled = `#FF3B30` with a small glow. They reset when a life is lost. Cheap and makes the rule legible.

**Floating score text:** +10/+15/+25/+30 in 14 px bold, rises 24 px over 0.6 s while fading, at the enemy's centre. A missed rock shows its penalty in red above the miss line (`cyClient − 30`). Nice-to-have, since the HUD already shows the score.

Minimum text size on screen: 12 px at 790×570 logical. Contrast: HUD text against panel ≥ 7:1.

### 3.2 Screens
All screens are full-canvas states, keyboard-only (Up/Down + Enter, Esc to go back). They share one frame: dimmed live starfield, centred panel, title in the display face, 8 px spacing, a footer line with key hints. Mouse support is optional.

| Screen | Replaces | Content |
|---|---|---|
| **Title / main menu** | `File` menu | Logo "GUARDIAN" (display face, 48 px, teal glow), slow-moving ship + a couple of drifting rocks as backdrop. Items: New Game · High Scores · How to Play · About · Quit. Footer shows the last pilot name |
| **Name entry** | Name dialog | Panel ~420×200: "ENTER PILOT NAME", text field with blinking cursor (max 12 chars, same limit as the original; Lead Dev to confirm), Enter to confirm, Esc to go back. Pre-filled with the last name. Appears before a new game, as in the original |
| **High scores** | High-scores dialog | Panel ~500×360, top-5 table: rank, name, score (right-aligned, mono). The player's fresh entry is highlighted in teal with a short pulse. "Press any key" footer. Also reachable from the menu and game over |
| **About** | About dialog | Panel ~460×300: logo, "Original 2001 – CST 238 final project", "Modernized in .NET / MonoGame", version, key credits. Lead Dev supplies the text. No legal copy invented by me |
| **Pause** | `P` pause | Dim overlay 50% black over the frozen field (stars keep drifting very slowly; everything else frozen). Centre: "PAUSED", items Resume (P / Esc) · Quit to menu. Music ducked, not stopped |
| **Game over** | End-of-game flow | Panel ~460×320: "GAME OVER", final score, level reached, accuracy, hits/shots. If a high score: "NEW HIGH SCORE!" banner with rank, then the table. Buttons: Play Again · High Scores · Menu |
| **How to Play** (stretch) | `GuardianHelp.chm` | One screen: controls (←/→ move, Space fire, P pause), the four enemies with sprite, points and level unlock, the three rules (lives, missed rocks, level-up). Replaces the CHM with no external help viewer |

Transitions: 150 ms fade/slide (panel moves 12 px and fades). No transition longer than 250 ms.

### 3.3 Level-up banner
Covered in section 4: a centred banner below the HUD (y≈120).

## 4. Effects list and priority

| # | Effect | Priority | Spec |
|---|---|---|---|
| 1 | Parallax starfield | **Must** | Section 1.3 |
| 2 | Transparent sprites (alpha) | **Must** | Section 2 |
| 3 | Enemy explosion particles (replaces `Sleep` frames) | **Must** | ~20 sparks + 6 smoke puffs (rocks: + 4 debris; comet: more sparks, blue-white; alien: green-tinted core). 0.5 s total. Non-blocking: the game keeps running |
| 4 | Ship-hit sequence (replaces the 4-frame ship explosion + `Sleep`) | **Must** | White flash on the ship (60 ms), ~60 particles + `fx_ring`, ship hidden, 1.2 s respawn with ~1.5 s invulnerability blink (alpha 40/100%, 8 Hz). Needs a Lead Dev decision on whether play continues during the 1.2 s |
| 5 | Shot glow + muzzle flash | **Must** | `fx_glow` under each shot; 80 ms muzzle flash at the ship nose |
| 6 | Engine glow | Should | Two additive teal flickers under the ship; length follows movement |
| 7 | Hit flash on rocks | Should | 60 ms white tint when a big rock is hit and splits, with a small spark burst |
| 8 | Level-up banner | **Should** (cheap) | "LEVEL n" in 48 px display face, centred at y≈120. Scales 0.8→1.0 and fades in over 200 ms, holds 900 ms, fades out 300 ms. Plays alongside the existing level logic. Extra-life levels add "+1 LIFE" in green below. Does not pause play |
| 9 | Floating score text | Nice | Section 3.1 |
| 10 | Cargo-ship damage flash | Should | When a rock is missed: pip fills, 150 ms red rim glow on the cargo ship's top edge, small camera nudge |
| 11 | Screen shake | Nice | Only on ship hit (6 px, 250 ms, decaying) and a smaller 2 px, 120 ms on cargo breach. **Must be disable-able** (settings flag). HUD is exempt |
| 12 | Bloom post-process | Nice | Section 1.4. Toggle in settings |
| 13 | Nebula layer | Nice | Section 1.3 |
| 14 | Alien pulse lights | Nice | Dome lights cycle brightness at 2 Hz |
| 15 | Cracked rim on rock halves | Nice | Section 2.2 |
| 16 | Classic-mode toggle | Stretch | Swaps texture set to `classic/`, disables 2–14 and plays the original 3/4-frame explosions (frame time ≈ 80–150 ms per frame, as in the original, but non-blocking), no glow, black background. Needs a `TextureSet` abstraction in the content loader |

**Accessibility / comfort rules (apply to all):** no flash faster than 3 per second; a single "Reduce effects" setting turns off shake, full-screen flash and bloom, and shortens particle counts to 50%; never convey state by color alone (lives are icons, breach pips are fill-state, not just color).

**Performance budget:** ≤ 400 live particles, 1 `SpriteBatch` pass per blend mode (alpha → additive → HUD), no per-frame allocation (pool particles).

## 5. Asset production plan

### 5.1 Tooling
- **Python 3 + Pillow** scripts under `tools/art/` (outside the content folder, so the content folder contains only deliverables). Python and Pillow are already available in the dev environment. No new runtime dependency for the game.
- Scripts are deterministic and committed. Re-running regenerates every PNG from the original BMPs plus a small committed parameter file. Nothing is hand-edited in a binary editor, so every asset is reproducible and reviewable in diffs.
- `tools/art/make_classic.py`: BMP → PNG at 1× (exact pixels). Background removal: flood fill from the image edges over `(0,0,0)` pixels to alpha = 0 (not a global color key, so black inside the sprite, such as the ship's cockpit, stays opaque). The shot `BMP00005` has a red/black stripe pattern. Check by eye whether black is transparent there. Explosion frames: black → alpha derived from luminance (so the fire edges soften instead of leaving a black halo).
- `tools/art/make_modern.py`: classic → 2×:
  1. Edge-aware upscale (Scale2x/EPX, then a light 3×3 median to kill dither noise) on the alpha-cleaned 1× sprite.
  2. Quantize regions to the palette ramps in 1.2 (e.g. `#C0C0C0` → hull ramp, `#008080` → teal ramp), then add light: top-left key light highlight, bottom-right shade, 1 px darker rim for contrast. This keeps silhouette and layout of the original.
  3. Rocks (speckled noise in the originals): regenerate shading procedurally inside the original ellipse mask (lit-sphere shading + low-frequency noise + a few craters), keeping the mask exactly. Comet: procedural gradient teardrop inside the original mask. These two are the only places where pixels are re-synthesized rather than upscaled, because dither noise does not upscale well.
  4. Ship/alien/cargo: upscaled + hand-tuned color remap + glow overlays (ship engines, alien dome lights, cargo windows).
  5. Alpha is **premultiplied** at the end (MonoGame default pipeline setting), with a 1 px transparent border to prevent bleeding when scaled.
- `tools/art/make_fx.py`: procedural `fx_*` sprites (radial gradients, ring, sparks, debris, smoke).
- `tools/art/preview.py`: builds contact sheets (classic vs modern, on dark and on starfield backgrounds) so Lead Dev / user can review the whole set at a glance without running the game. Output goes to `docs/art-preview/`.
- Content pipeline: MonoGame **MGCB** (`Content.mgcb`) imports PNGs (Texture processor, premultiplied alpha on, no mipmaps), fonts as `SpriteFont`, and the optional bloom `.fx`.

### 5.2 Folder structure

```
dotnet/Guardian.Game/Content/
  Content.mgcb
  Textures/
    modern/          # 2x textures, drawn at logical size
      ship.png                enemy_rock_small.png   enemy_rock_big.png
      enemy_comet.png         enemy_alien.png        shot.png
      cargo_ship.png          hud_ship_icon.png
    classic/         # 1x BMP->PNG conversions (stretch-goal toggle)
      ship.png  enemy_rock_small.png ... (same names)
      explosion_ship_00..03.png   explosion_enemy_00..02.png
    fx/
      fx_glow.png  fx_spark.png  fx_smoke.png  fx_ring.png
      fx_debris_a.png fx_debris_b.png fx_debris_c.png
      shot_glow.png  star_glint.png  bg_nebula.png (optional)
  Fonts/             # .spritefont + licensed TTFs
  Shaders/           # bloom.fx (optional)
tools/art/           # scripts, parameter file, README (not part of Content)
docs/art-preview/    # generated contact sheets
```

### 5.3 Naming convention
- Lowercase `snake_case`, no spaces. Pattern: `<category>_<name>[_<variant>][_<frame NN>].png`.
- Categories: `enemy_`, `explosion_`, `fx_`, `hud_`, `bg_`; the player ship, shot and cargo ship go without a prefix (`ship`, `shot`, `cargo_ship`).
- The **same filename** exists in `modern/` and `classic/`, so the toggle only changes the folder prefix. The `EnemyType` table maps enum → texture name (e.g. `Comet` → `enemy_comet`) and never a path.
- Logical size is **not** encoded in the filename. It lives in the data table (the single source of truth). A debug assertion in the loader checks `texture.Width == logical.Width * scale` for each set so a mis-sized asset fails loudly.

### 5.4 Original → new filename map

| Original | New name |
|---|---|
| `bmp00001.bmp` | `ship` |
| `BMP00002.BMP` | `enemy_rock_small` |
| `BIG.BMP` | `enemy_rock_big` |
| `BMP00003.BMP` | `enemy_comet` |
| `BMP00007.BMP` | `enemy_alien` |
| `BMP00005.BMP` | `shot` |
| `BMP00011.BMP` | `cargo_ship` |
| `id_shipe.bmp`, `bmp00012–14.bmp` | `explosion_ship_00…03` (classic only) |
| `BMP00008–10.BMP` | `explosion_enemy_00…02` (classic only) |
| `BMP00004.BMP` (12×30 rocket, unused), `BITMAP1.BMP`, `BMP00006.BMP` | not converted (unused by the original game; the rocket may be a future power-up) |

### 5.5 Delivery sequence (after Lead Dev review of this spec)
1. Content folder skeleton + `make_classic.py` (fast; unblocks the Lead Dev's placeholder rendering and the classic toggle).
2. `make_fx.py` and the starfield (no art dependency).
3. `make_modern.py` for ship, enemies, shot, cargo ship; contact-sheet review.
4. HUD/screens: I supply layout numbers (this doc) and the fonts; the Lead Dev builds them in MonoGame. I can provide a layout-reference PNG mockup if useful.
5. Optional: bloom shader and nebula.

## 6. Open questions / needs a decision

| # | Question | Who | My default |
|---|---|---|---|
| 1 | Effective original playfield height (570 vs ~480)? Section 2.3 | Lead Dev (measure) | `cyClient = 570`, retune speeds |
| 2 | Hitbox insets (comet tail, ellipse corners)? Section 2.2 | Lead Dev / user after playtest | Original rectangles; build the `HitInset` field, keep it at zero |
| 3 | Do the ship-hit sequence and invulnerability change gameplay (the original froze the game)? | Lead Dev / user | Non-blocking 1.2 s respawn + 1.5 s invulnerability |
| 4 | Font choice and OFL licensing (Orbitron + Share Tech Mono) | User | Proceed with OFL fonts, bundle licenses |
| 5 | Name length limit in the original name dialog | Lead Dev | 12 chars |
| 6 | Mouse support in the menus | User | Keyboard only |
