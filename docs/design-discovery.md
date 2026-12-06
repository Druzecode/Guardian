# Guardian – Design Discovery

> **Status (2026-12-05): finished, kept as history.** The port is done. For the current state, read `CLAUDE.md` and `docs/port-design.md`. The sections on the original game describe the Win32 code as it was. Decisions are under "Decisions made" and "Open decisions".

Review of the existing game ahead of the graphics and gameplay upgrade. This is a read-through of the code, resource script and bitmap headers. Nothing has been built or run.

## What the game is

You steer a ship along the bottom of the window with the left and right arrow keys and fire with Space. Rocks, comets and aliens fall toward a cargo ship, and you shoot them first. The window is a fixed 790×570 and the background is plain black.

## Gameplay as it stands

### Enemies

Chosen by a `randnum` roll in the `Rock` constructor (`Rock.cpp`).

| Enemy | Unlocks at | Points | Size | Behavior |
|---|---|---|---|---|
| Small rock | level 1 | 10 | 50×45 | Falls straight down |
| Big rock | level 1 | 15 | 95×45 | Splits into two small rocks that drift diagonally |
| Comet | level 2 | 30 | 40×90 | Falls straight down |
| Alien | level 4 | 25 | 98×45 | Moves horizontally at y=10 and never descends |

### Scoring, levels and lives

- The level rises every 500 points in the original, and every 250 in the port (`GameConfig.PointsPerLevel`). Both are capped at 12.
- Higher levels spawn enemies faster (3000 ms down to about 500 ms) and, every third level, move rocks faster.
- Every fourth level gives an extra life.
- You start with 3 lives. You lose one when a rock hits the ship or after 3 rocks get past you.
- Each missed rock also costs double its point value.

### Firing

One shot at a time, auto-repeating about every 400 ms while Space is held. Shots are 8×30 and move 20 px every 10 ms.

### Extras

- Name prompt at startup
- Top-5 high score file (`scores.xml`)
- Pause with P
- Status bar showing score, level, lives, name and accuracy
- CHM help file
- Looping music

## Graphics as it stands

- **Assets:** 17 BMPs compiled into the exe, all 16-color (4 bpp):
  - ship (75×75)
  - 4 ship-explosion frames
  - 3 enemy-explosion frames (48×48)
  - 4 enemy sprites
  - 2 shot sprites
  - a 400×70 cargo ship
- **Unused assets:** `BITMAP1.BMP` (512×384, `IDB_BACK`), `BMP00006.BMP` (64×64, `IDB_BACK2`) and `BMP00004.BMP` (`IDB_SHOT`) are in the resource script but never loaded.
- **No transparency:** everything is drawn with `SRCCOPY`, so sprites only look right on the black background. A starfield or any scrolling background would show boxes around them.
- **Drawing:** objects `BitBlt` straight to the window DC, and each one invalidates a thin strip behind itself to erase its trail. There is no double buffering, so flicker is likely. `WM_PAINT` redraws only the cargo ship, player ship and status bar, so a window resize or a menu or dialog overlay can leave the field blank until things move again.
- **Frozen frames:** explosions use `Sleep` (80 to 150 ms) on the UI thread, and a ship hit adds another `Sleep(80)`.
- **Layout:** the code assumes the fixed 790×570 window, with the ship at `cyClient-154` and the cargo ship at `cyClient-70`.
- **Timing:** `MOVE_ROCK` and `MOVE_SHOTS` are separate Win32 timers, and Windows only fires them about every 15 ms at best. Speed is tied to timer frequency, not frame time, so it varies by machine.

## Findings that affect the upgrade

1. **Enemy identifiers (CLAUDE.md corrected).** Width 98 is the **alien** and height 90 is the **comet**. CLAUDE.md had them swapped and has been fixed. The magic numbers in `Rock.cpp` and `Rocks.cpp` also don't all agree with each other: `Rocks::MoveRocks` and `Rocks::HitShip` don't explode aliens at all, and `Rock::DrawRock` reads `width != 98` as "not horizontal". Any new sprite sizes will break this logic unless it's replaced with an enemy-type enum first.
2. **Level calculation bug in `Player::AddScore` (fixed).** The thresholds used strict `>` and `<`, so a score of exactly 500, 1000 and so on left `level2` uninitialized. It is now `Score / 500 + 1`, capped at 12, so exact multiples count as the higher level. The port uses 250-point steps (`GameConfig.PointsPerLevel`).
3. *(Developer agent: items 3–6 are cleanup for the modern-toolset work.)* **Shot hit-testing is coarse.** It uses a single x range and a y window of about 20 px, and only one shot can score per timer tick.
4. **Rock list fragility.** Removing a rock mid-iteration relies on `RemoveRock` and `SetCurrent`, and `MoveRocks` and `HitRocks` share the `index` member, so nested use is unsafe.
5. **Small memory and handle leaks.** `ShipHit` reloads 4 bitmaps on every hit and never frees them. `nBuffer` is leaked. `GetDC` is called on every timer tick, including in `TimerProc` where the result is mostly unused.
6. **It won't build on a modern toolchain.** The `<fstream.h>`, `DLGPROC`, `DWORD` casts and include-guard issues are listed in CLAUDE.md. Release also lacks the link libraries.

## Decisions made

- **Decided: port to C#.** Done (see `docs/port-design.md`).
- **Decided: platform.** The plan started Windows-only. The DesktopGL build now runs on Windows, macOS and Linux.
- **Decided: MonoGame** (DesktopGL, see below). The project is set up and the port is finished.
- **Findings 1 and 2 are done:** `CLAUDE.md` enemy identifiers corrected, and `Player::AddScore` now uses `Score / 500 + 1` capped at 12 (uncompiled and uncommitted at time of writing).

## Renderer recommendation: MonoGame

- **Fit:** built for 2D sprite games. `SpriteBatch` replaces the hand-rolled GDI `BitBlt` code. It also provides the game loop with delta time, input, and `SoundEffect`/`Song` audio, which replaces the Win32 timers, MCI and `PlaySound`.
- **Modern look:** alpha-blended PNG sprites, additive blending for glows, particle effects, a parallax starfield, and optional HLSL shaders (bloom, CRT).
- **Windows now, cross-platform later:** the DesktopGL backend runs on Windows, Linux and macOS. DirectX is available for Windows-only builds. Switching is mostly a project setting.
- **Mature:** large community and plenty of 2D material.

### Alternatives considered
- **Direct2D (via Vortice.Windows):** Windows-only and low-level. We would build the game loop, input, audio, asset loading and text ourselves.
- **SDL2/SDL3 (SDL2-CS or Silk.NET):** solid and cross-platform, but thinner. More work than MonoGame for the same result.
- **Raylib-cs:** good second choice if we want something lighter. Less structure for assets and effects.
- **WPF/WinUI:** retained-mode UI, awkward for many moving sprites, and Windows-only.
- **Godot (C#):** a full engine that would replace the architecture instead of porting it.

### Things to plan for
- **Dialogs:** the name entry, high scores and about screens are Win32 dialogs. They become in-game screens.
- **Assets:** the 16-color BMPs get redrawn or upscaled as PNGs with alpha. This is the biggest piece of art work.
- **High scores:** `scores.xml` becomes JSON. The fixed 5-entry layout and `strtok` parser go away.
- **Port structure:** port the logic first (enemy-type enum, data table, delta-time update loop), then swap in the rendering.

## Suggested direction

1. Get the original compiling and running on a modern toolchain, or port the logic straight to C# (developer agent's call).
2. Replace the magic-number enemy identification with an enemy-type enum and a data table (size, points, speed, behavior).
3. Move to a single game loop with delta-time updates and one back buffer.
4. Do the graphics upgrade on that foundation: transparent PNG sprites, scrolling starfield, particle explosions and a proper HUD in place of the status bar.

## Next steps (resume here) — obsolete

1. **Confirm the renderer.** MonoGame is the recommendation. Raylib-cs is the alternative.
2. **Art direction** (designer): palette, sprite sizes, HUD layout, effects list. This gives the developer agent a visual target for the port.
3. **Optional prototype:** a minimal MonoGame project with one sprite, a starfield and a bloom pass, to check the look before committing.
4. **Developer agent:** the C# port and the cleanup of findings 3–6.

## Open decisions — all resolved

- **Renderer: decided, MonoGame DesktopGL.**
- **Compatibility: decided, the modern look is the default. The classic sprite set toggles with F2.**
- **Asset approach: decided, PNGs generated from the original BMPs by `tools/art/`, plus new modern art (`art-direction.md`).**

## Working notes for the next session

- Project instructions are in `CLAUDE.md` at the repo root. It describes the architecture, the build problems and the known quirks.
- Key source files: `Guardian.cpp` (WinMain, WndProc, TimerProc, NewGame/EndGame, MCI music), `Rock.cpp`/`Rocks.cpp` (enemies and list), `Shot.cpp`/`Shots.cpp`, `Player.cpp`, `HighScores.cpp`, `Script1.rc` (bitmap and dialog resources) and `Globals.h` (timer IDs).
- The prebuilt `Original/Game/Guardian.exe` can be run from inside `Original/Game/` to see the original look and feel. It needs its runtime files in the working directory.
- Original sprite sizes, which any redraw has to account for: ship 75×75, ship explosion 4 frames (75×75), enemy explosion 3 frames (48×48), big rock 95×45, small rock 50×45, comet 40×90, alien 98×45, shots 8×30 (used) and 12×30 (unused), cargo ship 400×70, unused backgrounds 512×384 and 64×64.
- Original window is 790×570, black background. All gameplay constants (spawn interval 3000 ms down to about 500 ms, shot speed 20 px per 10 ms, ship step 15 px every 35 ms) are in `Guardian.cpp` and `Shot.cpp`.
