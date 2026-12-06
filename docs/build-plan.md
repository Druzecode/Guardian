# Guardian – Build, Tag and .NET Port Plan

> **Status (2026-12-05): finished, kept as history.** The C++ original builds and runs (2026-11-30). The .NET port is done: MonoGame DesktopGL on .NET 10, a 790×570 canvas, and saves in AppData. The client-only web port (`web/`, `docs/web/`) and its touch support are live on GitHub Pages. For the current state, read `CLAUDE.md`, `docs/port-design.md` and `docs/web/proposal.md`.

Written at the end of a session so work can resume cold. Companion doc: `design-discovery.md` (Designer agent's review of gameplay and graphics).

## Status (as of 2026-11-27)

| Step | State |
|---|---|
| CLAUDE.md created | Done, pushed |
| Compile-compat fixes to the C++ source | Done, pushed in `23411a5` on `master`. **Never compiled.** |
| Confirm the C++ build and run | **Done 2026-11-30.** Built x86 with `cl`/`rc` (VS 18 Community, MSVC 14.52). The user ran it and it looked good. Command is in CLAUDE.md. |
| Tag the original version | Not re-checked in the 2026-12-05 refresh. Check `git tag` before assuming it exists. |
| .NET port | **Done.** Decisions are under "Decided" below. |

### Uncommitted changes in the working tree (not mine, from the Designer agent)
- `Player.cpp`: `Player::AddScore` level calculation rewritten to `Score / 500 + 1` (capped at 12). This fixes an uninitialized `level2` at exact multiples of 500, but it **changes original behavior**.
- `CLAUDE.md`: alien/comet identifiers corrected. Width 98 is the alien and height 90 is the comet.
- `docs/` is untracked.

Decide whether the `AddScore` fix belongs in the "original" tag. My recommendation is to include it, since the original is undefined behavior at those scores, and to mention it in the tag message. Commit it separately from the build fixes.

## Phase 1 – Get the C++ original building and running

1. Find the toolchain: `vswhere` (at `%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe`) or a "Developer PowerShell". The install needs the "Desktop development with C++" workload and a Windows SDK.
2. Build. `Guardian.dsp` is a VC6 project; modern MSBuild can't open it directly. Options, in order of preference:
   - Open `Guardian.dsw` in Visual Studio and let it upgrade to a `.vcxproj`. This may need the older upgrade path.
   - Or generate a `.vcxproj` or CMake file by hand: sources are the root `*.cpp` plus `Script1.rc`. Link `htmlhelp.lib comctl32.lib winmm.lib` and the standard Win32 libs. Use the MBCS or Unicode setting that matches `wsprintf` and `TCHAR` use. The original was MBCS (`_MBCS`).
3. Fix compile errors. The source is untested on a modern compiler. Likely trouble spots:
   - `wsprintf` with `%hs`
   - `for`-loop variable scope
   - Implicit conversions and `const char*` strings
   - `HighScores` leaks (`token`)
   - `htmlhelp.lib`: it comes from the Windows SDK or HTML Help Workshop and isn't in the repo.
4. Run. Every runtime file is opened by a relative path from the working directory: `Guardian Music.wav`, `Shot.wav`, `Hit.WAV`, `scores.xml`, `GuardianHelp.chm`. `Original/` has copies of all of them. `Original/Game/` lacks `Guardian Music.wav`. Run from `Original/`, or copy the music file into `Original/Game/`.
5. Smoke test: name prompt, move with the arrow keys, fire with Space, pause with P, rocks fall and split, a high score is saved to `scores.xml`, music loops, and the help file opens. Note that `SaveScore` silently does nothing if `scores.xml` is missing.

## Phase 2 – Tag the original

- Tag the commit where Phase 1 succeeds. Do not tag until the build is confirmed.
- Suggested name: `v1.0-original`, annotated, message: "Original 2001 CST 238 Guardian, with minimal fixes to build on modern MSVC".
- Push the tag explicitly (`git push origin v1.0-original`). Confirm with the user before pushing.
- Do .NET work on a branch, for example `dotnet-port`, so `master` keeps the original.

## Phase 3 – .NET port

### Decided (the original open questions are answered)
- **Rendering:** MonoGame DesktopGL on net10.0. It runs on Windows, macOS and Linux (`.github/workflows/release.yml`).
- **Repo layout:** the .NET port is at the repo root, and the C++ original is in `Original/`.
- **Fidelity:** the modern look is the default. The classic sprite set toggles with F2. Faithful collision is `CollisionMode.Original`.
- **Saves:** `scores.json` and `settings.json` in `%AppData%\Guardian` (or `~/.config/Guardian`). A one-time import reads `scores.xml`.

Superseded (the questions as first written):
1. **Rendering technology** [MonoGame; WinForms/WPF canvas if staying close to the original]. The Designer's doc also lists Direct2D and SDL2 for a C++ upgrade, so confirm that the user wants the .NET path rather than modernizing in C++.
2. **Repo layout** [same repo, .NET port at the root, the original moved to `Original/`].
3. **Fidelity** [ask: an exact copy of the original feel, or room to redesign?]. The Designer's open question is whether the 2001 look should remain an option.

### Recommended approach
- Target .NET 10 (`net10.0`), C#. Decided: .NET 10.
- Fixed-timestep game loop with delta time. This replaces the Win32 timers, whose speed varies by machine.
- Replace the magic-number enemy identification with an `EnemyType` enum and a data table (size, points, speed, behavior). Do this before changing any sprites.
- Replace the singly linked lists with `List<T>` or similar. Removal during iteration is fragile in the original.
- Replace the `strtok` XML parser with `System.Text.Json`, plus a one-time import of `scores.xml`. The original format is one tag per line, tab-indented, exactly 5 `<info>` entries.
- Single back buffer, no `Sleep` freezes. Run explosions as animations.
- Move the BMPs out of `Script1.rc` into a content folder, with transparency (PNG).
- Unit tests for the scoring, level, difficulty, split and collision logic once they're separated from rendering.

### Gameplay rules to preserve (full detail in `design-discovery.md`)
- **Enemies:**
  - Small rock: 10 points.
  - Big rock: 15 points, splits into two small rocks that drift diagonally.
  - Comet: 30 points, unlocks at level 2.
  - Alien: 25 points, unlocks at level 4, moves horizontally at y=10 and never descends.
- **Levels:** the level rises every 250 points in the port (`GameConfig.PointsPerLevel`), up to a cap of 12. The original used 500 (`Player.cpp:73`). The change is deliberate. Spawn interval goes from 3000 ms down to about 500 ms. Every third level, rocks move faster. Every fourth level gives an extra life.
- **Lives:** start with 3. A rock hitting the ship costs a life. Three missed rocks cost a life. A missed rock also costs double its point value.
- **Firing:** one shot at a time, repeating about every 400 ms while Space is held. Shots are 8×30 and move 20 px every 10 ms.
- **Controls:** left and right arrows to move, Space to fire, P to pause.
- **Extras:** name prompt, top-5 high scores, status bar (score, level, lives, name, accuracy), looping music, help file.

### Designer agent
- A Designer agent works in this repo, and its output is in `docs/design-discovery.md`.
- It handles visuals: sprites with transparency, a starfield, particle explosions and a HUD.
- Agree on sprite sizes and the enemy data table before it produces new assets. The original code identifies enemy types by bitmap dimensions.

## Known quirks in the original (preserve or consciously change)
- `LockList`/`UnLockList` are no-ops, and the code is single-threaded.
- `GameRocks.~Rocks()` is called explicitly to clear the list.
- `WM_KEYUP` and `WM_COMMAND` in `WndProc` fall through.
- `ID_FILE_EXIT` sends `WM_DESTROY` directly.
- Shot hit-testing is coarse (one x range, a y window of about 20 px, one scoring shot per tick).
- Memory and handle leaks: `ShipHit` reloads 4 bitmaps per hit and never frees them, and `nBuffer` is leaked.
- `ios::nocreate` was replaced in `HighScores::SaveScore` by an existence check, which preserves the old no-create behavior.

## Resume checklist (obsolete: the port is done)
1. Check whether a compiler is available now (`vswhere`). If not, ask the user about the install.
2. Look at `git status`. Confirm what the Designer has changed since this was written.
3. Run Phase 1 and report build and run results honestly. Don't claim success without running the game.
4. With the user's OK, tag (Phase 2).
5. Get answers to the Phase 3 open decisions before writing .NET code.
