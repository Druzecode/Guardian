# Guardian web version: implementation options (T3)

Inputs: `docs/web/feasibility.md` (T1), `docs/web/asset-inventory.md` (assets: 3.0 MB in total, 2.7 MB for the classic-art subset, of which the music OGG is ~2.4 MB) and `docs/web/delivery-options.md` (what `file://` and the static hosts allow). Constraint from the brief: client only, plain HTML5 + JS, no frameworks, no server code.

## The options

| | (A) Classic `<script>` tags, one global namespace | (B) ES modules, static host | (C) JSDoc/TS + one esbuild step | (D) C# Core on Blazor/.NET WASM | (E) Phaser / Kaplay |
|---|---|---|---|---|---|
| **Shape** | `const G = (globalThis.Guardian ??= {});` in every file; `index.html` lists the files in dependency order | `import`/`export` per file, `<script type="module">` | Source in TS (or JS with JSDoc types); esbuild bundles to one IIFE `game.js` in a static `dist/` folder | Reuse `Guardian.Core.dll` unchanged; JS draws the canvas through interop | An engine's scene, loader, input and audio; our sim inside it |
| **Pros** | No tooling at all. Works from `file://` and http. The same files load in Node (`require` runs them for their side effect on `globalThis`), so one test harness covers the browser and Node | Clean dependency graph, standard syntax, no ordering by hand | Static types catch the C#→JS mistakes (int division, nullability); IIFE output works on `file://`; minified output | Zero re-translation of the sim; the 175 C# tests stay the oracle | Scaling, loader, audio unlock and tweens come built in |
| **Cons** | Load order is manual (~15 files, manageable); one global namespace means name clashes are on us | **No `file://`**: Chrome blocks module scripts there (`delivery-options.md` §1). Node runs ESM, but the browser harness needs http too | Needs Node + npm (esbuild) for every build; one more moving part in CI; source maps for debugging | Breaks "no framework" (it ships the .NET runtime); download of several MB on top of 3 MB of assets; 1–3 s startup on mid-range devices (typical, not measured here); per-frame JS↔WASM interop for drawing; no `file://` (WASM needs http and `application/wasm`) | Breaks "no framework"; Phaser 3 is ~1 MB minified (Kaplay much smaller); we would still port the sim and fit it to the engine's loop; loaders use XHR, so `file://` is unreliable |
| **Effort** (whole game, see T1) | Baseline: ~2–3 weeks | Same as A | A + ~1 day setup | Sim free; render/UI/audio interop same as A + interop glue; risk is higher, not lower | Rendering/UI a bit less, integration and learning more; roughly the same |
| **`file://`** | **Yes** (images, `<audio>`, `localStorage`; Web Audio `fetch` falls back, see the spike) | No | Yes for the bundle; data must be emitted as JS | No | Partly / no |
| **Hosting** | Any static host (GitHub Pages, itch.io zip, Cloudflare Pages) | Any static host | Any static host (deploy `dist/`) | Static host; needs the right WASM MIME type and benefits from Brotli | Any static host |
| **Testability** | Good: `node tests/run.js` (no deps) plus a `tests/index.html` page, same files | Good in Node (ESM); the browser runner needs http | Best (types plus tests); tests need the build or `tsx` | Excellent for the sim (existing xUnit); UI only manually | Sim testable as in A; engine-bound code hard to unit-test |

## Notes per option

- **A vs B:** the code is identical except for the first and last lines of each file. A costs ordered `<script>` tags; B costs `file://`. Since double-click play is cheap to keep with A and `delivery-options.md` shows every target host is fine with either, A is the safer default. A move to B later is mechanical.
- **Types without a build:** A can still get most of C's benefit. Add `// @ts-check` with JSDoc types and run `tsc --noEmit` (optional, on the dev machine or in CI only). The shipped files stay untouched source, with no build step to play.
- **D** is attractive only if exact C# parity outweighs everything else. It fails the "no framework" constraint and the `file://` goal, and it would make the web build depend on the .NET toolchain. T1 shows the sim port is low-risk (four known number gotchas) and the C# tests can be mirrored in JS, so parity is achievable without it.
- **E** solves problems we don't have (physics, scene graphs, tilemaps). The ones it would solve for us (letterboxing, audio unlock, the asset loader) are each ~50 lines, and the spike already does them.

## Recommendation

**Option A: classic scripts with one `Guardian` global namespace, JSDoc + `// @ts-check`, no build step.** It meets the brief (plain JS, no framework, no server), plays from `file://` and from any static host, and lets one set of files run in both the browser and Node tests. Data that the browser would `fetch` (`effects.json`) is also emitted as a JS file (`effects.js`) by a tiny tool script, so `file://` keeps working. Audio uses Web Audio over http and falls back to `<audio>` elements on `file://` (proved in the spike, now `web/`). Music ships as OGG + MP3 (`asset-inventory.md` §6).

## Phased plan

| Phase | Scope | Done when | Rough effort |
|---|---|---|---|
| **P1 Core sim + tests** | Port `GameConfig`, `EnemyCatalog`, `OriginalCollision`, `PlayerProgress`, `GameSimulation`, events, high-score table (memory and localStorage backends) to `core/`. Port the 96 verbatim tests and the ~20 rewritten high-score tests into a no-dependency harness (`node tests/run.js` + `tests/index.html`) | All ported tests pass in Node and the browser; the `roundHalfEven` and int-division cases are covered | 4–5 days |
| **P2 Render + input + audio, playable** | Canvas/letterbox/DPR, fixed-step loop, input latch, classic sprite set, HUD minimum, Web Audio SFX + `<audio>` fallback, music OGG/MP3 with unlock on first input | A full game is playable from start to game over, from `file://` and http, in Chrome, Firefox and Safari | 3–4 days |
| **P3 Screens + effects** | Screen stack and all 9 screens per `ui-spec.md`, fonts, name entry, high scores, `effects.json` (as JS), particles with tint cache, shake, flashes, classic frames, modern sprite set, F2 toggle; port the ~55 effects tests | Feature parity with the .NET build (minus the `scores.xml` import) | 5–7 days |
| **P4 Polish, packaging, extras** | Visibility auto-pause, DPR cap, performance pass, WOFF2 fonts, a `publish` folder plus itch.io zip and a GitHub Pages workflow. Optional: touch controls, PWA (manifest + service worker, http only), the `scores.xml` file-picker import | Released build on a host; optional items each behind its own task | 3–5 days (+2–3 for the optional extras) |
