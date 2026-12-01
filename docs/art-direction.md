# Guardian – Art Direction Spec (.NET / MonoGame port)

Status: **revision 2 (task D3)**, applying the Lead Developer's review `review-L2.md` section 1 against 506f26e. Assets from D2 exist (`dotnet/Guardian.Game/Content/`, built by `tools/art/`). Source citations below were re-checked against the C++ files.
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

**Sizing principle (important for the `EnemyType` table):** every object has a **logical size** in the 790×570 canvas. Logical sizes and gameplay hitboxes are **identical to what the original code actually draws and tests**, which is not always the bitmap size: the ship bitmap is 75×75 but is blitted 74×74 (`Player.cpp:60`), the shot bitmap is 8×30 but is blitted 8×29 (`Shot.cpp:48`), and split halves are drawn 45 tall but hit-tested 40 tall (`Rock.cpp:78`). Modern textures are authored at **2× the bitmap size** and drawn from a source rectangle of 2× the draw size into a destination rectangle of the logical (draw) size, so the classic (1×) and modern (2×) texture sets are interchangeable with no gameplay or layout code changes. The data table references logical sizes only. The textures themselves are unchanged from D2 (ship 150×150, shot 16×60); only the source rectangles are smaller.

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
| Ship | `bmp00001.bmp` (`IDB_SHIP`) | **74×74** (bitmap 75×75, drawn clipped) | 150×150 | 75×75 | **74×74**, left-aligned. X: `Rock::HitShip` uses `shipx..shipx+74` (`Rock.cpp:177`). Y: band `cy−154 < y < cy−80` = 74 tall (`Rocks.cpp:247`) | Draw x = `cx/2 − 39 + move` (`Player.cpp:34`), blit 74×74 from (0,0) (`Player.cpp:60`). Draw source rect (0,0,74·s,74·s) with s = 1 (classic) or 2 (modern); the dropped last column holds a few wing-tip pixels in the original too |
| Small rock | `BMP00002.BMP` | 50×45 | 100×90 | 50×45 | **50×45** | Grey noise ellipse → lit ellipse (same silhouette) |
| Big rock | `BIG.BMP` | 95×45 | 190×90 | 95×45 | **95×45** | Elongated ellipse; splits on hit |
| Big-rock halves | reuse `BMP00002.BMP` | 50×45 (draw) | 100×90 | 50×45 | **50×40** (`y2 = y1 + 40`) | Halves are constructed as small rocks, `Rock.cpp:63-81` (split logic `Rocks.cpp:171-209`), so they are the **same sprite as the small rock** and are drawn 50×45, but the hit test uses height 40, so the bottom 5 px are not hittable. See variant note below |
| Comet | `BMP00003.BMP` | 40×90 | 80×180 | 40×90 | **40×90** | White teardrop, bulb leading (down), tail up |
| Alien | `BMP00007.BMP` | 98×45 | 196×90 | 98×45 | **98×45** | Flying saucer, three green dome lights |
| Player shot | `BMP00005.BMP` (`IDB_SHOT2`, 8×30) | **8×29** (bitmap 8×30, drawn clipped, `Shot.cpp:48`) | 16×60 | 8×30 | **not a rectangle.** Only the shot's top y is tested, against `y1−20 ≤ y ≤ y2` of the rock (`Rock.cpp:159`), and its two x edges are tested one at a time against `x1 < x < x2` (`Rock.cpp:161`) | Draw source rect (0,0,8·s,29·s). Glow is a **separate** additive sprite with no hitbox. Hit-testing logic is specified by Developer #1's gameplay reference, not by the sprite size |
| Shot glow | new (generated) | 24×54 | 48×108 | – | none | Additive halo drawn under the shot, centred on it. Visual only |
| Cargo ship | `BMP00011.BMP` (`IDB_CARGO`) | **modern 790×70** at screen (0,500) (original: 400×70 at x=195, draws 400×50, `Guardian.cpp:235`) | **1580×140** | 400×70 | **none** (never hit) | Modern = full-width capital ship (2.5); classic keeps the original 400×70. Draw size and x depend on the sprite set |
| Ship explosion | `id_shipe.bmp`, `bmp00012–14` | 74×74 ×4 frames (original draws 74, `Player.cpp:137-146`; bitmaps are 75×75) | particles (below) | 75×75 ×4 | none | Classic = 4 original frames, source rect (0,0,74,74) |
| Enemy explosion | `BMP00008–10` | 48×48 ×3 frames | particles (below) | 48×48 ×3 | none | Classic = 3 original frames |
| Ship icon (HUD lives) | derived from ship | 28×28 | 56×56 | – | none | |

### 2.2 Size changes versus the originals (the list the Lead Dev asked for)

**There are no changes to any logical sprite size or hitbox versus what the original code draws and tests.** (Revision 2 corrects three places where rev 1 used the bitmap size instead: ship, shot and halves.) For the `EnemyType` data table and `GameConfig` use exactly:

| Object | Draw size (w×h) | Hit size (w×h) | Original ID / source |
|---|---|---|---|
| SmallRock | 50×45 | 50×45 | width 50 |
| BigRock | 95×45 | 95×45 | width 95 |
| Rock half (split product, not a separate enemy type) | 50×45 | **50×40** | `Rock.cpp:63-81`; give `EnemyDefinition` a hit-height (or hit-inset) field rather than a `RockHalf` enum value |
| Comet | 40×90 | 40×90 | height 90 |
| Alien | 98×45 | 98×45 | width 98 |
| Player ship | **74×74** | **74×74** | `Player.cpp:60`, `Rock.cpp:177`, `Rocks.cpp:247` |
| Player shot | **8×29** | n/a (top-y vs `y1−20..y2`, x edges tested separately) | `Shot.cpp:48`, `Rock.cpp:159-161` |

Things that **do** differ, none of which touch the data table:
1. **Texture resolution** is 2×, but drawn into the logical rectangle.
2. **Alpha:** the original black background becomes transparent, so the visible silhouette (rather than the black rectangle) is the sprite's edge. Rock, comet and alien hit tests use the full logical rectangle, as in the original. Ellipse corners are therefore "hit" even though they are transparent, which is a deliberate preservation of original feel.
3. **Cargo ship visible area:** see 2.3.
4. **Explosion frames** are replaced by particle effects in modern mode (section 4).
5. **Shot glow and engine glow** are extra additive sprites that extend past the logical rectangle. They have no hitbox and don't affect the table.

**Optional deviation, off by default, Lead Dev / user to decide.** Rect hitboxes feel unfair at two spots: the narrow comet tail (top ~35 px of a 40×90 rect is mostly empty) and the ellipse corners. If playtesting says so, a tuned `HitInset` field per EnemyType (e.g. comet 32×70 aligned to the bulb) is a one-line data-table change. I recommend building the field (default `0,0,0,0`) and **not** using it until the game is playable.

**Halves variant.** The original gives both halves the identical small-rock sprite and a diagonal drift (±20 px start offset). For modern mode I'd like to give halves a visible "freshly cracked" look (a hot-orange rim fading over ~0.4 s) using the same texture and size. A `SpriteBatch` colour tint can only *multiply*, so it cannot add a rim: this needs a second additive draw of the same sprite or a shader. Nice-to-have, lowest priority, no separate asset.

### 2.3 Cargo ship, playfield and layout anchors
- The original blits only the **top 50 rows** of the 400×70 cargo image at `y = cyClient − 70` (`Guardian.cpp:235`), centred horizontally (`x = cx/2 − 200`). The bottom 20 rows were most likely hidden under the status bar, which covered roughly `cy−22..cy`; that is an inference, not something the code states. The new version draws all 70 rows.
- The art shows the cargo ship's bow/cockpit seen from behind (teal and silver wedge). In the 400×70 image the hull's top edge is at row 24 at the centre and row 49 at the left/right edges; rows 0–23 are transparent. Modern version: add window lights (amber), an additive teal engine/shield strip along the top edge, and slow pulse (nice-to-have). Silhouette unchanged.

**Playfield decision (resolves rev-1 open question 1).** The Lead Developer measured the original: `cyClient` is the whole client rect (`Guardian.cpp:199-201`, `:416-419`; the status bar is a child window overlaying its bottom and does not reduce it), which is **774×511** on Windows 11 at 96 DPI. So the ship top was at 511−154 = 357, not ~326, and my "≈480 / option (a)" numbers were wrong. Adopted instead:
- Keep the **790×570** canvas. The game world is **790 wide × 510 tall** (`PlayfieldHeight = 510`, the original's 511 rounded), and **world y is drawn at screen y = world y + 60** (`PlayfieldTopOffset = 60`). Fall distance therefore matches the original and no speed retuning is needed.
- The top 60 screen px hold the HUD bar (32 px) plus space for the level banner and breathing room. Rocks spawn at world y 0 = screen y 60, just under the bar.
- The starfield covers the whole 790×570 canvas. The HUD bar panel has a soft gradient tail from y=32 to y=60 (70% → 0% alpha), so spawning enemies do not visibly "pop" at the world edge.

Anchors (the formulas are the original's, `cy` = 510 in world space; the ship x formula is `cx/2 − 39 + move`, `Player.cpp:34`; shot x offset −6; shot-hit window 20 px above the rock top; ship clamp `SHIP_MOVE` 15 each side; spawn margin 20 px; half drift ±20 px):

| Anchor | Formula | World y | Screen y |
|---|---|---|---|
| Ship top | `cy−154` | 356 | 416 |
| Ship band (74 tall) | `cy−154 … cy−80` | 356–430 | 416–490 |
| Shot spawn | `cy−175` | 335 | 395 |
| Rocks shootable only while `y2 <` | `cy−155` | 355 | 415 |
| Cargo top, full 70 rows | `cy−70` | 440 | 500 |
| Miss line (rock `y2 ≥`) | `cy−30` | 480 | 540 |

These are in the Lead Developer's `GameConfig` as world-y constants; this table is for the art/HUD side. The ship, shots and cargo ship in the contact sheet scene use the screen-y column.

### 2.3a Rendering notes (from the Lead Developer's review)
- **Draw 2× textures straight to the backbuffer** with a scale matrix (canvas → window, letterboxed) and `SamplerState.LinearClamp`. Drawing 2× textures into a 790×570 render target with `PointClamp` throws the extra detail away and then blurs it again on the upscale. Use a render target only for post-processing (bloom) and for **classic mode**, where nearest-neighbour (`PointClamp`) is what we want.
- **HUD text is drawn at window resolution**, not into the logical canvas: lay out in logical coordinates, multiply by the window scale, and draw with no canvas scale matrix. Bake each `SpriteFont` size at 1× and 2× (14/28, 18/36, 28/56, 48/96) and pick the nearest at or above the needed pixel size, so text stays sharp. "Unscaled by game effects" in section 3 still means the HUD does not shake.
- **Content pipeline** (MGCB, `MonoGame.Content.Builder.Task`, `mgfxc` Windows-only; net10.0 untested by the Lead Developer) is owned by the Lead Developer. `tools/art/` produces only the PNGs.

### 2.4 Explosion effects (what replaces the frames)

| Asset | Logical size | Texture | Use |
|---|---|---|---|
| `fx_spark` | 8×8 | 16×16 | Hot fast particles, additive, stretched along velocity |
| `fx_glow` | 64×64 | 128×128 | Soft radial gradient: flash, shot halo, engine glow, shockwave base |
| `fx_smoke` | 32×32 | 64×64 | Dark puff, alpha-blended, rock explosions only |
| `fx_debris_a/b/c` | 10×10 / 12×8 / 8×12 | 2× | Rock chunks, rotating, rock explosions |
| `fx_ring` | 64×64 | 128×128 | Thin shockwave ring, scales 0.2→1.6 over 0.3 s |
| `star_glint` | 8×8 | 16×16 | Cross glint for a few near-layer stars |
| `shot_glow` | 24×54 | 48×108 | Additive halo behind each shot (beams at texture x 16–19 and 28–31) |
| `hud_ship_icon` (in `modern/`) | 28×28 | 56×56 | Lives icon in the HUD, derived from the modern ship |
| full-screen flash | 1×1 | – | **Not a file**: create a 1×1 white `Texture2D` at runtime |

These sizes (and every sprite size above) are enforced by `tools/art/check_sizes.py`, which compares the generated PNGs and `common.SPRITES` against literals taken from the original source, independent of the scripts' own tables.

Explosion footprint should roughly match the originals: enemy ≈ 48×48 and ship ≈ 74×74 core with particles spreading to ~1.5× that.

### 2.5 Redesigned player ship and cargo ship (D14/D15, **approved by the user and now the official modern textures**)

Mockup (kept as a record of the review): `docs/art-preview/d14_ships.png` (before above, after below, with the 500 / 540 guide lines and the breach pips) and `d14_ship_detail.png` (both ships at 2×). The textures are `Content/Textures/modern/ship.png`, `cargo_ship.png` and `hud_ship_icon.png`, generated by `python tools/art/make_ships.py` (part of `build_all.py`; `make_modern.py` no longer makes them). Classic mode keeps the original sprites unchanged. The tables below said "Today / Proposed" during the review: "Today" is the classic/original size.

**Player ship (revision 2, closer to the original).** The original's silhouette and layout are kept exactly (traced from the 1× bitmap): round head with two antennae, a central body with shoulders and a teal spine, the wide straight wings with a sloping leading edge and a teal trailing band, wingtip pods with green caps, and the twin engines with flames underneath. What changed is the finish: smooth lit gradients with outlines and bevels, panel seams, a deep-teal **glass cockpit** with specular streaks and a bright frame, glowing green pod caps and wing strips, antenna tip lights, and engine housings with a hot cyan lip and white-to-blue flames. (Revision 1 was a swept-wing redesign; the user asked for the original shape instead.) Same sizes as today, so the data table and hitbox are untouched: texture 150×150 (the game keeps cropping the source rectangle (0,0,148,148)), draw size and hitbox **74×74**, anchor unchanged. The baked flames reach image row 73, like the original; the engine glow stays a runtime additive draw.

**Cargo ship (revision 2: one large capital ship).** "A large space ship that's being defended": one big hull seen from behind and above, with no separate blocks (the cargo containers and pylons of revision 1 are gone). It has rows of plating with seams and greebles, two long rows of lit rectangular windows plus a row of portholes along the whole hull, eight glowing **engine nozzles** on the stern face, small point-defence turrets and antenna masts with nav lights on the hull edge, port red / starboard green end lights, and a stepped **bridge tower** with a lit window band. The tower carries a recessed dark panel (logical 363,5 – 427,19 in the image) so the breach pips, drawn at the same place as today, read as lights built into the bridge. It spans the full canvas:

| | Today | Proposed |
|---|---|---|
| Logical size | 400×70 | **790×70** |
| Texture | 800×140 | **1580×140** |
| Draw position (screen) | x=195, y=500 | **x=0, y=500** (world y 440, `CargoTopY` unchanged; x = 0 instead of `PlayfieldWidth/2 − 200`) |
| Height / top edge | 70, top at 500 | 70, top at 500: **no change, so no y change** |

Why not taller: the screen ends at y=570, so 70 px is all that is available below y=500, and the ship band ends at 490. To "cover more of the lower screen" the design gains width and structure instead: the hull's top edge is an arc (image y 24 at the centre falling to y 38 at the sides, i.e. screen 524 → 538), so every missed rock (miss line = world 480 = screen 540) visibly meets the hull across the whole width, where today rocks outside x 195–595 vanish over empty space. The bridge tower rises to image y 3 (screen 503) in the middle; masts and turrets stay at image y ≥ 6 (screen ≥ 506).

What the dev must know:
- **Miss line, shootable limit, ship band and the sim are unchanged.** Only the draw rectangle changes: `Sprite("cargo_ship", 0, CargoTopY, 790, 70)` with a 1580×140 texture (source rect (0,0,1580,140)).
- **Breach pips stay at screen y 506–518, x 369–421.** They sit on the bridge tower's recessed dark panel (screen x 363–427, y 505–519), which is part of the texture, so the pips need no extra backing. Draw the pips after the cargo ship.
- Objects in the way: nothing in the gameplay overlaps y ≥ 500 except missed rocks, which are removed at 540, and the cargo-rim flash (150 ms red strip along the top edge in the effects spec): draw it along the arc or keep it as a flat 12 px strip (it is cosmetic).
- Classic mode keeps the 400×70 original at x=195; the two sets differ in logical size and position for this sprite only, so the draw call must take the size and x from the set.

## 3. HUD and screens (replace the status bar, menus and dialogs)

Layout grid: 790×570, 16 px outer margin, 8 px base spacing unit. All HUD elements are drawn last, unscaled by game effects (the HUD does not shake).

### 3.1 In-game HUD
A single translucent **top bar**, 790×32, panel style from 1.2, with three zones. It sits in the 60 px strip above the world (section 2.3: world y 0 = screen y 60), so enemies spawn below it and never underneath it. All y values in this section are **screen** y.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ PILOT  ACE         SCORE 000450        LEVEL 2  ▕███░░░░░▏     ▲▲▲   ACC 72% │  y = 0..32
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

**Cargo-breach indicator** (the "3 missed rocks = a life" mechanic, not shown in the original status bar): three small 12×12 pips (8 px gap, 52 px wide in total, centred on x=395) at **screen y 506–518**. That is inside the cargo image's transparent top band (image top = screen y 500; the hull's crest is at image row 24, screen y 524, at the centre), so the pips sit just above the hull and below the ship band (ends at 490). Empty = dim teal outline, filled = `#FF3B30` with a small glow. They reset when a life is lost. Cheap and makes the rule legible.

**Floating score text:** +10/+15/+25/+30 in 14 px bold, rises 24 px over 0.6 s while fading, at the enemy's centre. A missed rock shows its penalty in red at the miss line (world y 480, screen y 540). Nice-to-have, since the HUD already shows the score.

Minimum text size on screen: 12 px at 790×570 logical. Contrast: HUD text against panel ≥ 7:1.

### 3.2 Screens
All screens are full-canvas states, keyboard-only (Up/Down + Enter, Esc to go back). They share one frame: dimmed live starfield, centred panel, title in the display face, 8 px spacing, a footer line with key hints. Mouse support is optional.

| Screen | Replaces | Content |
|---|---|---|
| **Title / main menu** | `File` menu | Logo "GUARDIAN" (display face, 48 px, teal glow), slow-moving ship + a couple of drifting rocks as backdrop. Items: New Game · High Scores · How to Play · About · Quit. Footer shows the last pilot name |
| **Name entry** | Name dialog | Panel ~420×200: "ENTER PILOT NAME", text field with blinking cursor (max 12 chars: **our modern choice**; the original dialog accepted up to 50 characters, `Guardian.cpp:490`, with no limit on the edit control, `Script1.rc:105`), Enter to confirm, Esc to go back. Pre-filled with the last name. Appears before a new game, as in the original |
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
| 4 | Ship-hit sequence (replaces the 4-frame ship explosion + `Sleep`) | **Must** | White flash on the ship (60 ms), ~60 particles + `fx_ring`, ship hidden, 1.2 s respawn with ~1.5 s invulnerability blink (alpha 40/100%, 8 Hz). Non-blocking: **accepted by the team manager** (the original froze ~230 ms). Because a life loss also clears every rock (`Guardian.cpp:599`), the invulnerability time is a tuning value and may be shortened |
| 4a | Life-loss mass clear (the wipe in `Guardian.cpp:599`) | **Must** | Visual for the rock wipe, which rev 1 lacked: a `fx_ring` shockwave expanding from the ship to beyond the screen edges over 0.5 s (scale ≈ 0.2 → 14), and each on-screen rock exploding as the ring reaches it (chain, nearest first, ≤ 40 ms apart), using a reduced burst (6 sparks, 2 smoke, no debris) to stay in the particle budget. Visual only: no points |
| 5 | Shot glow + muzzle flash | **Must** | `fx_glow` under each shot; 80 ms muzzle flash at the ship nose |
| 6 | Engine glow | Should | Two additive teal flickers under the ship; length follows movement |
| 7 | Hit flash on rocks | Should | 60 ms flash when a big rock is hit and splits, with a small spark burst. Implement as a second additive draw of the same sprite (a tint can only multiply, so it cannot go white) |
| 8 | Level-up banner | **Should** (cheap) | "LEVEL n" in 48 px display face, centred at y≈120. Scales 0.8→1.0 and fades in over 200 ms, holds 900 ms, fades out 300 ms. Plays alongside the existing level logic. Extra-life levels add "+1 LIFE" in green below. Does not pause play |
| 9 | Floating score text | Nice | Section 3.1 |
| 10 | Cargo-ship damage flash | Should | When a rock is missed: pip fills, 150 ms red rim glow on the cargo ship's top edge, small camera nudge |
| 11 | Screen shake | Nice | Only on ship hit (6 px, 250 ms, decaying) and a smaller 2 px, 120 ms on cargo breach. **Must be disable-able** (settings flag). HUD is exempt |
| 12 | Bloom post-process | Nice | Section 1.4. Toggle in settings |
| 13 | Nebula layer | Nice | Section 1.3 |
| 14 | Alien pulse lights | Nice | Dome lights cycle brightness at 2 Hz |
| 15 | Cracked rim on rock halves | Nice (lowest) | Section 2.2. Needs a second additive draw or a shader |
| 16 | Classic-mode toggle | Stretch | Swaps texture set to `classic/`, disables 2–14 and plays the original 3/4-frame explosions (frame time ≈ 80–150 ms per frame, as in the original, but non-blocking), no glow, black background. Needs a `TextureSet` abstraction in the content loader |

**Accessibility / comfort rules (apply to all):** no flash faster than 3 per second; a single "Reduce effects" setting turns off shake, full-screen flash and bloom, and shortens particle counts to 50%; never convey state by color alone (lives are icons, breach pips are fill-state, not just color).

**Performance budget:** ≤ 400 live particles, 1 `SpriteBatch` pass per blend mode (alpha → additive → HUD), no per-frame allocation (pool particles).

## 5. Asset production plan

### 5.1 Tooling
- **Python 3 + Pillow** scripts under `tools/art/` (outside the content folder, so the content folder contains only deliverables). Python and Pillow are already available in the dev environment. No new runtime dependency for the game.
- Scripts are deterministic and committed. Re-running regenerates every PNG from the original BMPs plus a small committed parameter file. Nothing is hand-edited in a binary editor, so every asset is reproducible and reviewable in diffs.
- `tools/art/make_classic.py`: BMP → PNG at 1× (exact pixels). Background removal: flood fill from the image edges over `(0,0,0)` pixels to alpha = 0 (not a global color key, so black inside the sprite, such as the ship's cockpit, stays opaque). The shot `BMP00005` (two red 2 px beams with a black gap) and the 3 enemy explosion frames use a plain black colour key instead (every black pixel transparent).
- `tools/art/make_modern.py`: classic → 2× (as built in D2):
  1. Palette remap of the 16 original colours to the ramps in 1.2 (e.g. `#C0C0C0` → hull mid, `#008080` → teal), then edge-aware upscale (EPX twice = 4×) and a Lanczos reduction to 2× in premultiplied alpha, which gives anti-aliased edges.
  2. Light pass: top-left key light, a luminance bevel across colour boundaries, highlight on top edges and shade on bottom edges. This keeps silhouette and layout of the original.
  3. Rocks (speckled noise in the originals): regenerate shading procedurally inside the original ellipse mask (lit-sphere shading + low-frequency noise + a few craters), keeping the mask exactly. Comet: procedural gradient teardrop inside the original mask. These two are the only places where pixels are re-synthesized rather than upscaled, because dither noise does not upscale well.
  4. Ship/alien/cargo: upscaled + colour remap. Glow overlays (engine glow, alien dome lights, cargo windows) are runtime additive draws or later nice-to-have work, not baked in.
  5. PNGs are saved with straight alpha; MGCB's Texture processor does the premultiplication (Lead Developer's pipeline setting).
  6. Reproducibility: `tools/art/requirements.txt` pins Pillow; output is deterministic (fixed seed) and verified identical across runs.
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

### 5.6 Resolution of the pipeline peer review (E3, against 2fe1733)
1. **Ship 74×74.** Draw and hit size are 74×74. The textures stay at the full bitmap (75×75 classic, 150×150 modern) and the game crops the source rectangle (0,0,74·s,74·s). The same applies to the 4 ship-explosion frames (drawn 74, `Player.cpp:137-146`).
2. **Shot 8×29.** Draw size is 8×29 (`Shot.cpp:48`); textures stay 8×30 / 16×60 and the game crops the source rectangle (0,0,8·s,29·s).
3. **Cargo ship: all 70 rows on purpose.** The original draws only 400×50 (`Guardian.cpp:235`), probably because the status bar hid the rest. We draw all 70 rows; since D16 the modern cargo is the 790×70 capital ship (1580×140 texture), and classic draws its full 400×70 image. `check_sizes.py` records this as the one deliberate deviation.
4. **Size check is no longer circular.** `check_sizes.py` holds independent literals (with source citations) and fails the build on any mismatch; `test_check_sizes.py` proves it catches a drifted ship, shot, cargo and comet size.
5. **Bytecode.** `__pycache__/` and `*.pyc` are git-ignored and the committed `.pyc` files were removed.
6. **Halves.** They reuse `enemy_rock_small` (no extra texture), are drawn 50×45 and hit-tested at height **40** (`Rock.cpp:63-81`). The 40 is gameplay logic, not art (section 2.1).
7. **Ship explosion frames** are 75×75 bitmaps drawn at 74×74 (item 1); enemy explosion frames are 48×48 in both.
8. **Missing font** now stops the preview/UI scripts with an error instead of silently falling back.
9. **Reproducibility.** Pillow is pinned in `tools/art/requirements.txt` (`Pillow==13.0.0`). Output is byte-identical only for the same Pillow and zlib versions; with other versions it is visually, not byte, identical.
10. Preview comments and import order fixed.
11. **HUD icon and FX sizes** are listed in 2.4 and checked by `check_sizes.py`.
12. **Run scripts as files** (`python tools/art/build_all.py`), not as modules: stated in the README.

## 6. Open questions / needs a decision

| # | Question | Who | My default |
|---|---|---|---|
| # | Question | Status |
|---|---|---|
| 1 | Original playfield height | **Resolved.** Measured 774×511; world 790×510 drawn at screen y + 60 (section 2.3) |
| 2 | Hitbox insets (comet tail, ellipse corners) | **Accepted.** Build `HitInset` / hit-height field, keep at 0 except halves (hit height 40, which is original behaviour) |
| 3 | Non-blocking ship-hit sequence | **Accepted** by the team manager. Invulnerability length is tunable because the life loss also clears all rocks |
| 4 | Fonts | **Accepted.** Orbitron + Share Tech Mono (OFL), licenses bundled in `Content/Fonts/` |
| 5 | Name length | **Accepted:** 12 chars as a modern choice. The original allowed up to 50 (`Guardian.cpp:490`); Developer #1's gameplay reference may revisit |
| 6 | Mouse support in menus | **Accepted:** keyboard only |
