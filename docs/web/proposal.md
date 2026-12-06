# Guardian for the web: proposal

**Verdict: feasible, low risk.** A client-only HTML5 + plain-JavaScript Guardian needs no framework and no server, and can reach parity with the .NET build.

## Status

Commit ids are from `git log --oneline` on `web-port`. That branch is merged into `main` (merge `b410c39`). Touch support (#22, `03d44b4`) is live on GitHub Pages.

| Phase | Status | Commits |
|---|---|---|
| P1: core port, storage, input, assets | Done | `1cbd139` |
| P2: playable modern-look game, effects core, Pages deploy | Done | `55630e0` |
| P3: effects director, menu screens, screen transitions, screen stack wired into the game | Done: the reduce-effects setting is in the Settings and pause screens. Still to check: whether `web/assets` is re-synced for the alien art and beam texture (`node tools/web/sync_assets.js`). About avatar textures are not in the loader | `01899eb`, `04e1100` |
| Alien art: .NET content and the tractor beam | Done in .NET. The web copy waits for `tools/web/sync_assets.js` | `5232746` (art), `60a4c3f` (beam in .NET) |
| P4: delivery and polish | Mostly done. Done: GitHub Pages workflow (live), web README, touch support (touch controls, rotate prompt, device-keyboard name entry; see `docs/web/touch-design.md`). Not started: itch.io upload, WOFF2 fonts, Safari MP3 (ffmpeg is not installed; decision pending), PWA (a later issue) | `55630e0`, `04e1100`, `03d44b4` |

The `web-spike/` paths in the sections below predate the rename to `web/` (P1). The spike's sprites are no longer in `web/assets`.

Supporting docs: [feasibility.md](feasibility.md), [options.md](options.md), [asset-inventory.md](asset-inventory.md), [delivery-options.md](delivery-options.md). The proof of concept is in `web-spike/`.

## What was proven

- **Core ports almost 1:1.** `GameConfig`, `EnemyCatalog`, `OriginalCollision` and `PlayerProgress` were translated, along with their 37 C# test methods (97 cases), plus 4 math-helper tests. All 101 pass under `node web-spike/tests/run.js` and in headless Edge from `file://` (`web-spike/tests/index.html`). No test expectations changed. The only C#→JS pitfalls are banker's rounding, integer division, `Clamp` and the PRNG, and each is a small helper.
- **Playable spike (`web-spike/index.html`, 324 lines).** It has:
  - a 790×570 canvas with DPR scaling and letterboxing;
  - a fixed 15.625 ms tick driven by `requestAnimationFrame`, using the original px-per-tick;
  - the classic ship, shots, a falling rock and AABB hits;
  - Web Audio SFX unlocked on the first input, with an `<audio>` fallback;
  - the best score in `localStorage`, with an in-memory fallback.

  It runs both over http and by double-clicking.

## Options (details in options.md)

| Option | Pros | Cons |
|---|---|---|
| **A. Classic `<script>` files, one `Guardian` namespace, no build** *(recommended)* | Works from `file://` and any static host. Zero tooling. The same files run in Node tests. JSDoc + `@ts-check` give optional type checking | Load order is managed by hand in `index.html`. No `import` syntax |
| B. ES modules on a static host | Modern module syntax | Breaks on `file://`, so it needs a server even locally |
| C. TypeScript/JS + esbuild build step | Real types and bundling | Adds Node/npm tooling and a build step |
| D. Reuse the C# Core via Blazor/.NET WASM | No re-port of the logic | Several MB of download, 1–3 s startup, no `file://`; arguably a framework |
| E. Small engine (Phaser, Kaplay) | Batteries included | A dependency that solves problems this game doesn't have |

## Recommended plan (Option A)

| Phase | Scope | Effort |
|---|---|---|
| P1 | Port the rest of Core (`GameSimulation`, events, high scores) and ~115 more tests | 4–5 days |
| P2 | Render, input, audio, music (OGG + MP3 for Safari): playable start to game over | 3–4 days |
| P3 | All screens, fonts, effects/particles/shake, modern sprite set | 5–7 days |
| P4 | Polish, WOFF2 fonts, itch.io zip + GitHub Pages workflow | 3–5 days |
| Optional | Touch controls, PWA/offline, `scores.xml` import via file picker | 2–3 days |

Download size: about 2.9 MB, of which 83% is the music. Without music, the classic art set is about 200 KB.

## Decisions (user, 2026-12-03)

1. **Option A** (classic scripts, no build). B or C remain possible later.
2. **Hosting:** GitHub Pages first. AWS Amplify is a possible later migration, so keep the output a plain static folder.
3. **Code lives in `web/`** in this repo (the spike was promoted there), on branch `web-port`, since merged into `main`.
4. **Touch/mobile:** built and live. Touch controls, the rotate prompt and device-keyboard name entry (a real `<input>`) are in `web/src/touch.js`, `layout.js` and `nameInput.js`. See `docs/web/touch-design.md`.
6. **Look matches the updated .NET port, not the 2001 original.** That means the modern sprite set (`Textures/modern`, `fx`, `ui`), the Orbitron and Share Tech Mono fonts, the effects and the screens per `docs/ui-spec.md` and `docs/art-direction.md`. Classic art is at most an optional toggle.
5. **`scores.xml` import is dropped.** High scores and settings are kept per browser in `localStorage`, not cookies: cookies are sent with every request and capped at about 4 KB, and nothing here needs a server. There is an in-memory fallback if storage is blocked.

## Known issue found along the way

`Guardian.Game/Content/Data/effects.json` references `music_guardian.wav` as the music path, but only the `.ogg` exists. Still true at 2026-12-05. The same entry is in `web/assets/data/effects.json`.
