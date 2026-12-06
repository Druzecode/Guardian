# Guardian – UI Spec (HUD and screens)

Visual target for the MonoGame port. Companion to `docs/art-direction.md` (palette, sprites, effects, playfield anchors). The mockups are rendered by `python tools/art/make_ui.py` from the real fonts and textures, so every number here is also in that script. Output and an index sheet are in `docs/art-preview/ui/` (`index.png` shows all of them).

Conventions: logical canvas **790×570**; all positions are **screen px, top-left origin**. Text anchors are given as left (L), centre (C) or right (R), vertically centred on the stated y unless noted. Sample names, scores and dates in the mockups are placeholders.

## 0. Shared definitions

| Token | Value |
|---|---|
| Text | `#E8F4FF` |
| Dim text / labels | `#7F93B5` |
| Teal (borders, selection) | `#12A3A3` |
| Teal glow (focus, bars) | `#4FE8E0` |
| Panel fill | `#060A1A` at 88% alpha (HUD bar 70%) |
| Panel border | 1 px `#12A3A3` at 60%, corner radius 6 |
| Warning | `#FF3B30` (title text on game over `#FF6B5E`) |
| Gold (scores, new high score) | `#FFE45C` |
| Success | `#3CFF6E` |
| Track (empty bar) | `#0E1730` |
| Fonts | **Orbitron** Bold for titles, menu items, buttons and banners (sizes 13/14/18/20/24/32/34/48/56); **Share Tech Mono** for everything else (12/13/14/18/20/22/24/44). Both are in `Content/Fonts/` |
| Menu-screen backdrop | the live starfield + a few drifting enemy sprites, dimmed with black at 59% alpha (150/255). Gameplay is frozen *behind* pause/game-over screens, dimmed 50% (pause) or 67% (game over) |

Common navigation (keyboard only): **Up/Down** moves the selection, **Enter** confirms, **Esc** goes back (or to the previous state). Selection is shown by a row highlight (fill teal at 25%, 1 px `#4FE8E0` border at 80%, radius 4) plus a 9×14 px teal-glow chevron 14 px inside the left edge. Wrap-around at both ends. Footer hints are Share Tech Mono 12, dim, centred at y = 548 (or inside the panel, as listed).

Common transitions: panels fade in over 150 ms while sliding up 12 px; fading out is 100 ms. No transition is longer than 250 ms. Selection change: highlight snaps (no animation) and the chevron does one 100 ms nudge of 3 px. With "Reduce effects" on, slides are replaced by plain fades.

## 1. In-game HUD (`01_hud_gameplay.png`, `02_hud_level_up.png`)

World y 0 = screen y 60 (see art-direction 2.3). The HUD occupies the top 60 px; the bar is 32 px.

| Element | Position | Font / size | Colour | Notes |
|---|---|---|---|---|
| Bar | (0,0)–(790,32) | – | panel 70%, bottom border 1 px teal 60% | Below it a gradient tail y 32→60, panel colour 70% → 0% |
| "PILOT" label | L x=16 | Mono 12 | dim | |
| Pilot name | L x = 16 + width("PILOT ") + 2 | Mono 14 | text | max 12 characters (modern choice) |
| "SCORE" label | L x=184 | Mono 12 | dim | |
| Score value | L, 4 px after the label | Mono 18 | text | 6 digits, zero padded. On gain: scale to 115% for 120 ms, tint teal glow |
| "LEVEL n" | group centred on x=395 | Mono 14 | text | text, 10 px gap, then the bar |
| Level progress bar | 90×6, y 13–19 | – | track `#0E1730`, 1 px teal 43% border, fill `#4FE8E0` | Fill = `(score % 500) / 500`, minimum 2 px. At level 12 the bar is full and the text reads "LEVEL 12 MAX" |
| Lives | right-aligned group ending x=702; icons 28×28 (`hud_ship_icon`) on a 32 px pitch, y=2 | – | – | Up to 6 icons (3 start + 3 extra lives possible). Lost life: icon flashes `#FF3B30` and fades over 300 ms. Extra life: icon pops in (scale 0 → 1.2 → 1, 200 ms) with a green flash |
| "ACC" label | R x = 774 − width(value) − 6 | Mono 12 | dim | |
| Accuracy value | R x=774 | Mono 14 | text | `round(100·hits/shots)%`, "--" before the first shot |
| Breach pips | 3 × 12×12, 8 px gap (x = 369, 389, 409), **y 506–518** | – | empty: fill `#082C2C` 47%, 1 px teal 55%; filled: `#FF3B30` with 1 px `#FF968C` border and a small red glow | Count of rocks missed since the last life lost (0–2; the third costs the life and resets). Newly filled pip pulses 150 ms |
| Floating score | at the enemy centre | Orbitron 14 | gold | Rises 24 px and fades over 600 ms |
| Level-up banner | centre (395, 120) | Orbitron 48 (letter-spacing 4) with teal glow | text; glow `#4FE8E0` | "LEVEL n". Scale 0.8→1.0 and fade in 200 ms, hold 900 ms, fade out 300 ms. Second line "+1 LIFE" at (395,166), Orbitron 18, `#3CFF6E`, only on every 4th level. Never pauses play |

The HUD is drawn at window resolution (not into the 2× render path), never shakes, and uses an opaque 12 px minimum text size.

## 2. Title / main menu (`03_title_menu.png`)

| Element | Position | Font / size | Colour |
|---|---|---|---|
| Logo "GUARDIAN" | C (395,120), letter-spacing 8 | Orbitron 56 | text + teal-glow bloom (radius 12) |
| Rule | x 225–565, y=168 | – | `#4FE8E0` 78% |
| Tagline "ORIGINAL 2001 // MODERNIZED" | C (395,190) | Mono 14 | dim |
| Menu rows | C x=395, y = 262, 306, 350, 394, 438 (44 px pitch); highlight 320×34 | Orbitron 18 | selected text, others dim |
| Items, in order | NEW GAME, HIGH SCORES, HOW TO PLAY, ABOUT, QUIT | | |
| Ship decoration | 74×74 at (358, 458), engine glows | – | – |
| Last pilot | L (16, 548) "PILOT " dim + name text | Mono 12 | |
| Hint | C (395, 548) "UP / DOWN  SELECT      ENTER  CONFIRM" | Mono 12 | dim |

Keys: Up/Down, Enter. **Esc** on the title moves the selection to QUIT (a second Esc or Enter on QUIT exits; no confirmation dialog). Selecting NEW GAME goes to name entry. Animation: the logo glow breathes (±15% over 3 s), the ship drifts ±6 px horizontally over 6 s, the backdrop starfield and rocks keep moving.

## 3. Name entry (`04_name_entry.png`)

Panel (185,185)–(605,385), 420×200.

| Element | Position | Font / size | Colour |
|---|---|---|---|
| Title "ENTER PILOT NAME" | C (395,217) | Orbitron 20 | text |
| Rule | x 215–575, y=238 | – | teal 35% |
| Text field | (215,252)–(575,296), radius 4 | – | fill `#0A1228`, 1 px `#4FE8E0` 86% |
| Typed name | L (229, 274) | Mono 24 | text |
| Cursor | 2 px × 26 px after the text | – | `#4FE8E0`, blinks 530 ms on / 530 ms off |
| Counter "n / 12" | R (575, 310) | Mono 12 | dim |
| Rule hint "LETTERS, DIGITS, SPACE" | L (215, 310) | Mono 12 | dim |
| Hint "ENTER  START        ESC  BACK" | C (395,350) | Mono 12 | dim |

Keys: printable characters (letters, digits, space) append (max **12**, our modern choice; the original allowed ~50); **Backspace** deletes; **Enter** starts the game (ignored with a 150 ms red flash of the field border if the name is empty or only spaces); **Esc** returns to the title. The field is pre-filled with the last name and fully selected, so typing replaces it.

## 4. High scores (`05_high_scores.png`)

The layout is a function of `N` (entries to show, **5 now**): panel height = `140 + 40·N`, vertically centred. Changing N changes nothing else.

Panel x 145–645 (500 wide).

| Element | Position (y0 = panel top) | Font / size | Colour |
|---|---|---|---|
| Title "HIGH SCORES" | C (395, y0+34) | Orbitron 24 | text |
| Rule | x 175–615, y0+58 | – | teal 35% |
| Header RANK / PILOT / SCORE | L x=185 / L x=265 / R x=605, y0+76 | Mono 12 | dim |
| Row i (0-based) | centre y = y0 + 112 + 40·i | Mono 22 | text; rank 1 number in gold |
| Columns | rank L x=185, name L x=265, score R x=605 (thousands separators) | | |
| Row divider | x 175–615, 20 px under the row centre | – | teal 14% |
| Fresh entry | highlight (169, cy−18)–(621, cy+18), fill teal 28%, 1 px `#4FE8E0` 80%; "NEW" tag 14 px after the name | Mono 12 | `#4FE8E0` |
| Hint "ANY KEY  BACK" | C (395, y0+ph−20) | Mono 12 | dim |

Keys: any key (or Esc) returns to where you came from (title or game over). When shown after a new high score the fresh row pulses (highlight alpha 28% ↔ 45%, 1 s period, 3 times). If the file has fewer than N entries, empty rows show "---" and "0" in dim.

## 5. Pause (`06_pause.png`)

Gameplay and HUD stay visible, frozen, with a 50% black overlay (the starfield keeps drifting at 10% speed). Music is ducked, not stopped.

| Element | Position | Font / size | Colour |
|---|---|---|---|
| Panel | (235,190)–(555,380), 320×190 | | panel |
| "PAUSED" | C (395,232) | Orbitron 32 | text |
| RESUME row | C (395,292), highlight 240×34 | Orbitron 18 | selected |
| QUIT TO MENU row | C (395,332), highlight 240×34 | Orbitron 18 | dim until selected |
| Hint "P / ESC  RESUME" | C (395,362) | Mono 12 | dim |

Keys: **P** or **Esc** resumes at any time, Up/Down + Enter selects. QUIT TO MENU ends the game without recording a score. Resume has a 3-2-1 style grace of 500 ms: shots and enemies stay frozen until the "PAUSED" panel has faded out (100 ms), then run.

## 6. Game over / new high score (`07_game_over.png`, `07_game_over_new_high_score.png`)

Gameplay is frozen and dimmed 67%. Panel x 165–625 (460 wide), height **340** (or **380** with the banner), vertically centred; `y0` = panel top.

| Element | Position | Font / size | Colour |
|---|---|---|---|
| "GAME OVER" | C (395, y0+38) | Orbitron 32 | `#FF6B5E` |
| Rule | x 195–595, y0+66 | – | `#FF3B30` 43% |
| Banner (new high score only) | pill (245, y0+80)–(545, y0+110), radius 15, fill gold 14%, 1 px gold 78%; text C (395, y0+95) "NEW HIGH SCORE!   RANK n" | Mono 14 | gold |
| Row offset `b` | 40 if banner else 0 | | |
| "FINAL SCORE" | C (395, y0+88+b) | Mono 12 | dim |
| Score value | C (395, y0+124+b) | Mono 44 | text (with gold glow if new high score) |
| Stats LEVEL / ACCURACY / HITS / SHOTS | three columns centred x = 242, 395, 548; labels y0+168+b (Mono 12 dim), values y0+190+b (Mono 20) | | text |
| Buttons PLAY AGAIN / HIGH SCORES / MENU | each 130×36 at x = 188, 332, 476; y = y0+230+b; Orbitron 13 | | selected: fill teal 25% + `#4FE8E0` border; others `#0A1228` fill, teal 35% border |
| Hint "LEFT / RIGHT  SELECT      ENTER  CONFIRM" | C (395, y0+288+b) | Mono 12 | dim |

Keys: Left/Right (or Up/Down) change the button, Enter confirms, Esc = MENU. Default selection is PLAY AGAIN. If the score qualified, the high-score table is shown first (screen 4) after a key press, with the fresh row highlighted; then game over's buttons. Animation: "GAME OVER" fades in over 300 ms, the score counts up from 0 over 700 ms (skippable with any key).

## 7. About (`08_about.png`)

Panel (165,125)–(625,455), 460×330.

| Element | Position | Font / size | Colour |
|---|---|---|---|
| Logo "GUARDIAN" | C (395,165), letter-spacing 6 | Orbitron 34 | text + teal glow |
| Rule | x 195–595, y=197 | – | teal 35% |
| Avatar | 96×96 at (195,217), circular (`Textures/ui/avatar_192_round.png`, 192 px texture = 2× logical) | – | – |
| Avatar ring | 102×102 at (192,214), draw the whole texture `Textures/ui/avatar_ring.png` (204 px, circular 2 px ring, `#4FE8E0` at 86% baked in) | – | – |
| "CREDITS" label | L (315,233) | Mono 12 | dim |
| Name "Druzecode" | L (315,259) | Orbitron 20 | text |
| Repo URL `https://github.com/Druzecode/Guardian` | L (315,289), **plain text** | Mono 12 | `#4FE8E0` |
| Rule | x 195–595, y=331 | – | teal 20% |
| "ORIGINAL 2001 - CST 238 FINAL PROJECT" | C (395,353) | Mono 14 | text |
| "MODERNIZED IN .NET / MONOGAME" | C (395,377) | Mono 14 | text |
| Version line | C (395,401) | Mono 14 | dim. Text is filled from the assembly version |
| Fonts line | C (395,423) | Mono 12 | dim: "ORBITRON + SHARE TECH MONO (SIL OFL 1.1)" |
| Hint | C (395,441) | Mono 12 | dim |

The only personal details shown are the GitHub avatar, the username "Druzecode" and the repo URL, as the project owner decided. The URL is text only; whether Enter opens it in the default browser is the developer's decision (if it does, show a focus ring around the URL and add "ENTER  OPEN REPO" to the hint). If the avatar file is missing, draw a teal circle with the letter "D" instead.

Avatar source: the public image at `https://github.com/Druzecode.png` (258×258), kept unmodified as `Textures/ui/avatar_source.png`; `python tools/art/make_avatar.py` makes `avatar_192.png` (square) and `avatar_192_round.png` (anti-aliased circular alpha).

Keys: any key or Esc returns to the title.

## 8. How to play (`09_how_to_play.png`)

Replaces `GuardianHelp.chm`. Panel (75,40)–(715,540), 640×500. Static, no animation beyond the common fade.

| Element | Position | Font / size | Colour |
|---|---|---|---|
| Title | C (395,72) | Orbitron 24 | text |
| Rule | x 105–685, y=96 | – | teal 35% |
| "CONTROLS" label | L (107,118) | Mono 12 | dim |
| Key caps + labels | y 132–158, caps 26 tall, 10 px side padding, 6 px gap; label 14 px after the last cap | Mono 13 caps / Mono 14 label | caps fill `#142040`, border `#12A3A3`. LEFT RIGHT = MOVE, SPACE = FIRE, P = PAUSE, ESC = MENU |
| "ENEMIES" / "POINTS" / "FROM LEVEL" headers | L x=107 / 405 / 495, y=188 | Mono 12 | dim |
| Enemy rows | pitch 52, first row top y=202; sprite fits a 96×50 box at x=107 (scale ≤ 1, centred); name L x=217 at row+17 (Orbitron 14); note L x=217 at row+38 (Mono 12 dim); points L x=405 centred vertically (Mono 20 gold); level L x=495 (Mono 20 text) | | |
| Rows | SMALL ROCK 10 / L1 "falls straight down"; BIG ROCK 15 / L1 "splits into two small rocks"; COMET 30 / L2 "falls straight down"; ALIEN 25 / L4 "flies sideways, never descends" | | |
| Rule | x 105–685, y≈416 | – | teal 24% |
| Rules block | keyword L x=107 (Mono 13 `#4FE8E0`), text L x=185 (Mono 13 text), line pitch 24, first line y≈438 | | LIVES: start with 3; a rock hitting your ship costs a life. BREACH: 3 rocks past you also cost a life and each costs double its points. LEVELS: every 250 points, max 12; every 4th level gives a life |
| Hint | C (395,524) | Mono 12 | dim |

Keys: any key or Esc returns to the title (or to pause, if opened from there in a later version).

## 9. Screen flow

```
Title ──NEW GAME──> Name entry ──Enter──> Gameplay ──P/Esc──> Pause ──Resume──> Gameplay
  │ ^                     │ Esc                │                  └─Quit──> Title
  │ └─ any key/Esc ───────┴──> Title           └─ no lives ──> [High scores if qualified] ──> Game over ──> Play again (Gameplay) / High scores / Title
  ├─HIGH SCORES / HOW TO PLAY / ABOUT ──> (any key) ──> Title
  └─QUIT ──> exit
```

## 10. Notes for the implementer

- Everything above is keyboard only. Mouse input is out of scope.
- High-score count `N` and the name length (12) are constants; both must be easy to change.
- Sample data (names, scores) in the mockups is placeholder; the About credits text and version are intentionally placeholders.
- If a glyph is missing in Share Tech Mono (arrows, chevrons), draw the shape instead of using text. The mockups draw the chevron as a polygon and spell out "UP / DOWN" and "LEFT / RIGHT".
