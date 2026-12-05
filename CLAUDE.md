# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**Layout:** the original C++ game lives in `Original/`; the .NET port is at the repo root (`Guardian.sln`, `Guardian.Core/`, `Guardian.Core.Tests/`, `Guardian.Game/`). C++ `file:line` citations in code and docs refer to `Original/`.

## What this is

Guardian is a 2001 student project (CST 238 final project): a Win32 game where the player moves a ship along the bottom of the screen and shoots falling rocks, comets and aliens before they reach a cargo ship. It is written in pre-standard C++ against the raw Win32 API (GDI, no MFC) and was built with **Visual C++ 6.0** (`Guardian.dsw` / `Guardian.dsp`). It has no tests, no linter, no build scripts and no README.

## Building and running

- The only checked-in build definition is the VC6 project, `Guardian.dsp` (open `Guardian.dsw` in VC6, or let a modern Visual Studio upgrade it). Modern MSBuild can't open it directly, and no `.vcxproj` exists yet.
- **Quick build:** run `build.bat [x86|x64]` (default x64) from `Original/`. It finds Visual Studio via `vswhere` (or set `VCVARSALL`), writes `bin\<arch>\Guardian.exe` plus the runtime files, and puts objects in `obj\<arch>\`. Both dirs are git-ignored. Run the exe from inside its `bin\<arch>` folder. An existing `bin\<arch>\scores.xml` is kept across rebuilds. The manual commands it wraps are below.
- **Verified build (2026-11-30, VS 18 Community, MSVC 14.52, Windows SDK 10.0.26100):** compiles, links and runs as a 32-bit exe with the command below. It needs the "Desktop development with C++" workload and a Windows SDK (which supplies `htmlhelp.lib`). Run from a `vcvars32.bat` environment, in `Original/`:
  ```
  mkdir out
  rc /nologo /d _MBCS /fo out\Script1.res Script1.rc
  cl /nologo /W3 /EHsc /Od /Zi /D WIN32 /D _WINDOWS /D _MBCS /Fo"out\\" /Fd"out\\" /Fe"out\Guardian.exe" Guardian.cpp HighScores.cpp Player.cpp RANDOM.CPP Rock.cpp Rocks.cpp Shot.cpp Shots.cpp out\Script1.res /link /subsystem:windows /machine:X86 htmlhelp.lib comctl32.lib winmm.lib user32.lib gdi32.lib kernel32.lib comdlg32.lib advapi32.lib shell32.lib
  ```
  For a **64-bit** build, use a `vcvars64.bat` environment and `/machine:X64` instead (verified 2026-11-30; it needed only a `(int)` cast on `WinMain`'s return, since the earlier `DWORD_PTR`/`UINT_PTR`/`INT_PTR` changes already covered the pointer-size issues). Add `/D_CRT_SECURE_NO_WARNINGS` to silence the `strcpy`/`strtok` warnings.
  Build output into a scratch folder (`out\` here), not the repo. It only produces `strcpy`/`strtok` (C4996) and one `time_t` (C4244) warning. The user launched it and it looked right; gameplay, music and help were not otherwise tested.
- Source changes made for modern MSVC: `HighScores.cpp` uses `<fstream>` / `using namespace std`; the dialog procs are `INT_PTR CALLBACK (HWND, UINT, WPARAM, LPARAM)`; `TimerProc` takes `UINT_PTR`; MCI calls cast to `DWORD_PTR`; the `Globals.h` include guard is fixed; `Script1.rc` includes `winres.h` instead of the MFC-only `afxres.h`; the Release config in `Guardian.dsp` links `htmlhelp.lib comctl32.lib winmm.lib`.
- `ios::nocreate` has no standard equivalent, so `HighScores::SaveScore` first probes for `scores.xml` and returns without writing if it is missing, preserving the old behavior.
- Link dependencies are `htmlhelp.lib comctl32.lib winmm.lib`, plus the usual Win32 libs. `htmlhelp.h` is vendored in the repo, but `htmlhelp.lib` is not (it ships with the HTML Help Workshop / Windows SDK).
- `Original/Game/` holds a prebuilt `Guardian.exe` with `Shot.wav`, `Hit.WAV`, `scores.xml` and `GuardianHelp.chm`. Every runtime file is opened by relative path from the **current working directory**: `Guardian Music.wav` (MCI looped music), `Shot.wav`, `Hit.WAV`, `scores.xml` and `GuardianHelp.chm`. `Original/Game/` does **not** contain `Guardian Music.wav`; it exists only in `Original/`, so copy it into `Game/` for music to play (or run from `Original/`, which has copies of all of them). Bitmaps are compiled into the exe through `Script1.rc`. `build.bat` writes `Original/bin/<arch>/` and `Original/obj/<arch>/` (both git-ignored).
- `Guardian.ncb`, `Guardian.opt`, `Guardian.plg` and `Script1.aps` are VC6 IDE artifacts, not source.

## Architecture

All gameplay is driven by **Win32 timers on the UI thread**; there is no game loop. Constants for the timer IDs (`NEW_ROCK`, `MOVE_ROCK`, `MOVE_LEFT`/`MOVE_RIGHT`, `SHOOT`, `WAIT_FIRE`, `MOVE_SHOTS`) are in `Globals.h`. All timers route to one `TimerProc` in `Guardian.cpp`:
- `NEW_ROCK` spawns an enemy. `MOVE_ROCK` advances rocks and checks for ship collisions and missed rocks; three misses, or a hit, costs a life. `MOVE_SHOTS` advances shots and runs the hit test. Key down and key up start and stop the movement and fire timers; the `wait`/`waitl`/`waitr` flags suppress key auto-repeat.
- Difficulty: `Player::AddScore` raises the level every 500 points and then `SendMessage`s `TIMER_UPDATE`. That is a custom message ID (3000), not `WM_USER`-based. `WndProc` handles it by shortening the spawn interval and, every third level, re-arming `MOVE_ROCK`. Every fourth level grants an extra life.

Key structure:
- **`Guardian.cpp`** holds `WinMain`, `WndProc`, the dialog procs, `TimerProc`, `NewGame`/`EndGame` and MCI music. Game state lives in **file-scope globals**: `GameRocks`, `PlayerShots`, `player`, `move` (the ship's x offset from screen center), the hit/shot/lost counters, and the bitmap handles.
- **`Rocks` / `Shots`** are hand-rolled singly linked lists (`first`/`current`/`index`) of `Rock` / `Shot` nodes. The list classes own drawing, movement, collision and removal. When a big rock is hit, `Rocks::SplitRock` replaces it with two small rock halves.
- **Enemy type is identified by bitmap dimensions**, not by an enum. In `Rock.cpp`, width 95 is a big rock (it splits), width 98 is an alien (it moves horizontally and never descends), height 90 is a comet (40x90) and width 50 is a small rock. `Rocks.cpp` branches on these magic numbers to place explosions, and not consistently (e.g. `MoveRocks` and `HitShip` never explode aliens). Keep them in sync if you change sprites.
- **Rendering is immediate-mode GDI.** Objects `BitBlt` directly to a `GetDC` DC as they move, and `InvalidateRect` erases the previous position through the background brush. `WM_PAINT` redraws only the cargo ship, the player ship and the status bar; the `DrawRocks` call there is commented out. Explosion animations block the UI thread with `Sleep`.
- **`HighScores`** (owned by `Player`) reads and writes `scores.xml` with a line-by-line `strtok` parser. It is not a real XML parser, so the file must keep the exact one-tag-per-line, tab-indented layout, with exactly 5 `<info>` entries.

## Known quirks (don't "fix" accidentally, but be aware)

- `LockList`/`UnLockList` are effectively no-ops. `Shots.cpp` calls `CreateSemaphore` without storing the handle, and `RockSema` is never created. Everything runs on one thread anyway.
- The rock list is cleared by explicitly calling the destructor, `GameRocks.~Rocks()`, on the global.
- `WM_KEYUP` and `WM_COMMAND` in `WndProc` fall through into the next `case`, because `return 0` / `break` are missing or misplaced.
- `ID_FILE_EXIT` sends `WM_DESTROY` directly instead of calling `DestroyWindow`.

## .NET port (repo root)

A C# / MonoGame DesktopGL (net10.0) port of the game. The C++ original (now in `Original/`, sections above) is untouched.

**Layout** (`Guardian.sln` at the repo root):
- `Guardian.Core`: no MonoGame reference. `GameConfig` (original constants with `file:line` citations), `EnemyCatalog`, `OriginalCollision`, `PlayerProgress`, `Simulation/` (`GameSimulation`, entities, `GameEvent` records, `IHighScoreTable`/JSON scores + `scores.xml` import), `Effects/` (effects.json models, particles, shake).
- `Guardian.Game`: the MonoGame app. `Screens/` is a screen stack (title, gameplay, pause and game-over overlays, high scores, name entry, about, how to play). `Effects/` has `EffectsDirector` (events -> particles, shake, HUD reactions) and `AudioPlayer`. `Content/` holds textures, fonts, audio and `Data/effects.json`, loaded at runtime (no MGCB).
- `Guardian.Core.Tests`: xUnit, including the behaviour suite for the simulation.

**Build, test, run.** `dotnet` is not on PATH on the dev machine; use `"C:\Program Files\dotnet\dotnet.exe"`:
```
dotnet build Guardian.sln
dotnet test  Guardian.sln
dotnet run --project Guardian.Game
.\publish.ps1 -Runtime win-x64   # self-contained folder -> bin\publish\win-x64\ (-Runtime linux-x64 | osx-x64 | osx-arm64)
```
Release: pushing a `v*` tag runs `.github/workflows/release.yml` (tests, four runtimes, zip for Windows and tar.gz for the rest, GitHub Release with `docs/release-notes.md` as the body if it exists).
Saves: `scores.json` and `settings.json` live in `Environment.GetFolderPath(SpecialFolder.ApplicationData)/Guardian/` (`%AppData%\Guardian` on Windows, `~/.config/Guardian` on Linux and macOS; .NET resolves ApplicationData to `~/.config` on macOS too). If that folder is empty, the exe folder is used. `UserData.MigrateFromExeFolder` copies an older file from next to the exe once. The one-time `scores.xml` import still reads next to the exe.
Music: `Audio/music_guardian.ogg` plays through `MediaPlayer` (looping `Song`). If the OGG is missing or unreadable, the game runs with no music; it does not crash. (The WAV was removed, so there is no WAV fallback.)

**Asset pipelines** (Python 3 + Pillow, run from the repo root): `python tools/art/build_all.py` regenerates `Guardian.Game/Content/Textures/{classic,modern,fx}` from the original BMPs in `Original/` and checks sizes (see `tools/art/README.md`). `tools/audio/make_sounds.py` generates the extra sound effects in `Guardian.Game/Content/Audio/`.

**Key docs** (`docs/`): `port-design.md` (timing, per-tick order, preserved vs changed behaviour), `gameplay-reference.md` (what the original code does, with `file:line`), `art-direction.md`, `ui-spec.md`, `effects-spec.md` (the effects.json contract).

**Things to know:** all timers use the original px-per-tick with periods rounded up to 15.625 ms (`GameConfig.TimerTickMs`); the world is 790x510 drawn 60 px down in a 790x570 canvas; hit-testing is precise AABB by default, `CollisionMode.Original` for the faithful version; enemies are identified by `EnemyType`, not bitmap size.

## Web port (web/)

A client-only browser port (branch `web-port`). Plain HTML5 and JavaScript, no framework, no build step. See `docs/web/proposal.md` (decisions, status).

**Layout** (`web/`): `core/` (ported `Guardian.Core`: GameConfig, EnemyCatalog, OriginalCollision, PlayerProgress, GameSimulation, GameEvents, Entities, HighScores, Storage, EffectsConfig, ParticleSystem, ScreenShake, mathutil); `platform/` (`Input.js`, `Audio.js`); `src/` (`main.js` entry, `render.js`, `effects.js`, `gameplay.js`, `ui.js`, `layout.js` (touch layouts, `docs/web/touch-design.md`), `touch.js`, `nameInput.js`); `src/screens/` (ScreenStack and the menu screens); `assets/` (synced copy, see below); `tests/` (node and browser test runner); `index.html` is the game page.

**Conventions (Option A):** classic `<script>` tags only (no modules, no bundler), so `file://` works. Every file is an IIFE with `const G = (globalThis.Guardian ??= {});` and attaches to `G`. Load order is harness, core, platform, src, tests. `web/index.html` and `web/tests/index.html` set it, and `web/tests/run.js` mirrors it, so add new files to both.

**Run and test:** double-click `web/index.html`, or `python -m http.server` in `web/`. Tests: `node web/tests/run.js` (exit code 1 on failure), or open `web/tests/index.html`. Deploy: `.github/workflows/pages.yml` runs the node tests and publishes `web/` (without `tests/`) to GitHub Pages. Repo setting: Settings > Pages > Source: GitHub Actions.

**C#→JS gotchas** (use the helpers, do not inline the JS operator): `G.roundHalfEven` for `Math.Round` (banker's), `G.idiv` for integer division, `G.clamp` for `Math.Clamp`. `G.SeededRandom` (mulberry32) replaces `System.Random`, so seeded sequences do not match .NET. Events are frozen objects with `kind` (the C# record name), not `type`. `GameSimulation.update(dtMs)` and the screen stack take milliseconds, quantised to 100 ns ticks like `TimeSpan`.

**Assets:** `web/assets/` is a copy of `Guardian.Game/Content` (textures, fonts, audio, `data/effects.json` plus the generated `data/effects.js`). Re-run `node tools/web/sync_assets.js` after any art or audio change. Saves are in `localStorage` under `guardian.v1.scores` and `guardian.v1.settings` (`KEYS` in `core/Storage.js`), with an in-memory fallback when storage is blocked.
