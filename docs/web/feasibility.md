# Guardian web version: feasibility and architecture (T1)

Goal: a client-only browser version (HTML5 + plain JavaScript, no frameworks, no server code) that matches the .NET port. Sources read: `GameSimulation`, `GameConfig`, `HighScores`, `Effects/*`, `GuardianGame`, `Screens/*`, `EffectsDirector`, `AudioPlayer`, `Ui`, `UiFonts`, `KeyInput`, `PilotSettings`, and the test project.

**Verdict: feasible, low technical risk.** `Guardian.Core` (about 1,550 C# lines) has no engine dependency and uses only `+ - * /`, `Math.Ceiling`/`Max`/`Clamp`, lists and records. It translates to JS almost line for line. The main work is redrawing the MonoGame UI with Canvas 2D. The real risks are in the browser platform (audio unlock, Safari codecs, `file://`), not in the game logic.

## Subsystems

Effort: S < 1 day, M 1–3 days, L > 3 days. JS line counts are estimates.

| Subsystem | C# today | Browser equivalent | JS lines / effort | Fidelity |
|---|---|---|---|---|
| Simulation + timing (`GameSimulation`, `GameConfig`, `PlayerProgress`, `EnemyCatalog`) | ~1,000 lines, per-timer ms accumulators | Same classes as ES classes; `IRandomSource` becomes an object with `next(min,max)` | ~800 / M | **Exact**, if the number gotchas below are handled |
| Entities, events, collision (`Entities`, `GameEvents`, `OriginalCollision`) | records, `GameEvent` subclasses | Plain objects with a `type` string (`{type:'EnemyDestroyed', id, x, y, points}`), which replaces `GetType().Name` | ~150 / S | Exact |
| Effects config, particles, shake (`EffectsConfig`, `ColorRamp`, `ParticleSystem`, `ScreenShake`, `EffectText`) | System.Text.Json + pooled structs | `JSON.parse` plus a defaults-merge function; the particle pool is an array of objects; `EffectText.Fill` becomes `e[name]` | ~300 / S–M | Same behaviour; random sequences differ (see tests) |
| `EffectsDirector` (events → particles, flashes, frames, HUD reactions, sound) | 432 lines | Same logic. Additive blend is `globalCompositeOperation='lighter'`. **Tinting** (particle colour ramps, the white ship/rock flash) has no Canvas 2D equivalent, so draw into an offscreen canvas with a `source-atop` fill and cache it per (texture, quantised colour) | ~450 / M | Visually very close |
| Rendering + `Ui` helpers, `Backdrop`, `Hud`, `CargoLayout` | SpriteBatch, matrices | Canvas 2D with `setTransform`; `imageSmoothingEnabled` false for the classic set (PointClamp) and true for modern | ~500 / M | Close (text glow uses `shadowBlur` or a double draw) |
| Screen stack (title, gameplay, pause, game over, high scores, name entry, about, how to play) | `ScreenManager` + 9 screens, ~830 lines | Same pattern: an array of screens, draw from the lowest non-overlay screen up | ~700 / M | Exact (layout follows `ui-spec.md`) |
| Input (`KeyInput`) | `KeyboardState` polling + `TextInput` | `keydown`/`keyup` fill a held set (by `e.code`); a "pressed since last step" latch so a press and release inside one frame is not lost; `e.key` for name entry; `preventDefault` for Space and arrows; clear all keys on `blur` | ~80 / S | Exact |
| Audio + music (`AudioPlayer`) | MonoGame `SoundEffect` + `MediaPlayer` | Web Audio: WAVs decoded into `AudioBuffer`s; each play gets its own BufferSource → Gain; pitch jitter is `playbackRate = 1 ± j`; `maxVoices` tracked with `onended`. Music: `<audio loop>` routed through `createMediaElementSource` → Gain, for the pause duck | ~200 / M | Close; latency depends on the browser |
| Fonts (`UiFonts`, FontStashSharp) | TTF rasterised at window scale | `@font-face` with the shipped TTFs (OFL, redistributable). Wait on `document.fonts.load()` before the first draw. Canvas text is vector, so the per-scale font cache goes away | ~40 / S | Exact; letter-spacing is done by hand per glyph (as `Ui.Spaced` already does) |
| High scores + settings | JSON files in `%AppData%\Guardian` | `localStorage` keys `guardian.scores.v1` and `guardian.settings.v1`, with the same normalise/pad-to-5 and tie rules. Every access goes in try/catch, falling back to memory | ~120 / S | Exact logic |
| `scores.xml` import | One-time read next to the exe | No exe folder on the web. Either drop it, or add an optional "Import scores.xml" button (`<input type=file>` + `FileReader`). The regex ports as-is (`/<info>\s*<name>(.*?)<\/name>…/gs`) | ~40 / S (optional) | Exact if kept |

Totals: about 3,000–3,500 JS lines, roughly 2–3 weeks for one developer, including tests. Assets: ~3 MB (2.5 MB of it is the OGG); `effects.json` is already strict JSON, so `JSON.parse` reads it as-is.

### Number gotchas when translating Core (the only places 1:1 is not literal)
- **Integer division.** `cx / 2`, `score / PointsPerLevel`, `level / 3` in `SpeedUps`, and `hits * 100 / shots` need `Math.trunc` (or `| 0`).
- **`Math.Round` is banker's rounding** (half to even); JS `Math.round` rounds half up. This affects `Ship.Move = Math.Round(_shipX)` whenever the sub-pixel position lands on .5, which acceleration can produce. Add a `roundHalfEven` helper.
- **`Math.Clamp`** needs a helper. `float` (single) in particles and shake becomes a JS double; the difference is invisible.
- **`System.Random`** can't be reproduced. Use a small seeded PRNG (e.g. mulberry32) behind `IRandomSource` and for the effects RNG.
- `Update(dt)` keeps its "dt ≤ 0 returns at once" rule. Pass dt in **ms or seconds consistently** (the C# mixes `TimeSpan` with seconds).

## Timing and the canvas

The simulation is already independent of frame rate: each original timer has its own accumulator that fires every `EffectiveTimerMs(requested)`, so the effective period is the requested period rounded up to 15.625 ms. Results depend only on total elapsed time. The web loop copies `GuardianGame`'s fixed 60 Hz step:

```js
const STEP = 1000 / 60; let acc = 0, last;
function frame(now) {
  acc += Math.min(now - (last ?? now), 250);   // clamp: a background tab or debugger pause must not cause a catch-up burst
  last = now;
  while (acc >= STEP) { input.beginStep(); screens.update(STEP / 1000); acc -= STEP; }
  render(); requestAnimationFrame(frame);
}
```

The px-per-tick rules (shot 20 px per 15.625 ms, rock 1–5 px per tick, ship 15 px per 46.875 ms) come from the simulation's own accumulators, not from the frame rate, so they hold at 60, 120 or 144 Hz displays. A fixed step also means `dt` is never 0, so key presses are never dropped. Positions are integers and are drawn without interpolation, like the .NET port. Also listen for `visibilitychange`: push the pause screen when the tab is hidden, because browsers throttle rAF there.

**Canvas 790×570 (logical), scaled and letterboxed.** The `<canvas>` fills the window with CSS. Its backing store is `cssW·devicePixelRatio × cssH·devicePixelRatio`. Each frame starts with `ctx.setTransform(s, 0, 0, s, ox, oy)`, where `s = min(W/790, H/570)` in device pixels and `(ox, oy)` centres the field, then fills the bars black. This is the same as `LogicalToWindow()`, and text and modern sprites stay sharp on HiDPI. Recompute on `resize` and on DPR change (`matchMedia('(resolution: …)')`). Mouse/touch coordinates map back through the inverse transform. Optional: cap the backing store (e.g. at 2× logical size) on 4K screens to limit fill rate.

## Risks

| Risk | Impact | Mitigation |
|---|---|---|
| **Audio autoplay.** The `AudioContext` starts suspended and `<audio>.play()` is rejected until a user gesture | Title music can't start on load | On the first `keydown`/`pointerdown`, call `ctx.resume()` and `EnsureMusic()`. The title shows "press any key". Ignore the rejected promise (that is the current "silent on failure" behaviour) |
| **OGG Vorbis on Safari/iOS.** Support came late and varies by version, especially on iOS | No music on some Apple devices | Also ship an `.m4a` (AAC) or `.mp3` copy of the music, chosen with `canPlayType`; `tools/audio` can produce it. SFX are WAV (PCM), which works everywhere. On iOS `HTMLMediaElement.volume` is read-only, so the pause duck must use a Gain node |
| **`file://`** (double-clicking `index.html`) | Chrome blocks ES modules and `fetch()` there (origin `null`), so `effects.json` and Web Audio decoding (which needs the bytes) both fail. `<img>` and `<audio src>` still work | **Decision needed.** (a) Recommended: always serve over http(s) (GitHub Pages fits the existing release workflow; locally `python -m http.server`). (b) If `file://` must work: classic `<script>` tags with one global namespace and no modules, `effects.json` emitted as `effects.js` by a build-free tool script, music through `<audio>`, SFX base64-embedded or played through `<audio>` pools (higher latency) |
| **localStorage** | ~5 MB per origin (we need < 1 KB). Safari private mode and blocked storage can throw. On `file://` the origin is shared or undefined, depending on the browser. Safari may clear script-written storage after 7 days without a visit | try/catch with an in-memory fallback, matching the .NET "ignore read/write failures". Versioned keys. Mention in About that scores are per browser |
| **Mobile/touch** | Not in scope today: the game is keyboard-only and name entry needs a keyboard | **Optional extra (M):** on-screen ◀ ▶ FIRE buttons via pointer events feeding `InputState`, tap-to-select menus, a hidden `<input>` for name entry (brings up the soft keyboard), a landscape-orientation hint. The letterbox scaling already fits phones |
| **Performance** | Low: ~30 sprites, ≤ 400 particles, a 790×570 canvas | Pre-tint caches instead of per-frame compositing; cache the glowing banner text in an offscreen canvas (`shadowBlur` is expensive); cap the DPR on 4K screens. WebGL is a fallback only if profiling shows a need |
| **Browser keys** | Space and arrows scroll the page; Esc also exits fullscreen; F2 is free in most browsers | `preventDefault` on game keys; P stays as an alternative pause key |

## Tests: porting to a no-dependency JS harness

`Guardian.Core.Tests` has **175 test methods** (162 `[Fact]` + 13 `[Theory]` with 79 `InlineData` rows, so **~241 cases**) in 14 files. Proposed harness: a ~60-line `tests/harness.js` (`test`, `eq`, `near`, `throws`) that runs both under `node tests/run.js` (Node is on the dev machine; no npm packages) and in `tests/index.html` for a browser check.

| Group | Methods | Portability |
|---|---|---|
| `GameConfigTests`, `EnemyCatalogTests`, `OriginalCollisionTests`, `PlayerProgressTests` | 15 + 6 + 7 + 9 = **37** | 1:1 (pure functions, table-driven) |
| Simulation behaviour: `ShipMovement`, `ShotAndCollision`, `SpawnAndMovement`, `EventsAndInvulnerability`, `GameFlow` | 17 + 16 + 11 + 9 + 6 = **59** | 1:1. `SimulationKit` uses a scripted `IRandomSource`, which ports directly. The `internal` test hooks become ordinary methods |
| Effects: `EffectsLoaderTests`, `EffectsTests`, `ParticleSystemTests` | 30 + 8 + 22 = **60** | Mostly 1:1. Seeded `new Random(1)` → seeded PRNG; any assertion on exact random values needs a new baseline. `Parse_AcceptsCommentsAndTrailingCommas` needs a tiny comment-stripper or is dropped. "Real file" tests read `effects.json` through `fs` (Node) or `fetch` (browser) |
| High scores: `HighScoreTableTests`, `SimulationSmokeTests` | 15 + 4 = **19** | Ranking, padding and XML-import logic ports as is (~10). The file-based `Load`/`Save` tests (~9) are rewritten against a fake `localStorage` |

So roughly **96 port verbatim, ~55 with small changes, ~20 rewritten, 1–2 dropped**. Writing the simulation tests first (TDD against the C# suite as the oracle) is the best way to prove the JS port matches.

## Open questions (answered)

Answered: 1, hosting is GitHub Pages and the game also works from `file://`. 2, touch shipped. 3, the `scores.xml` import was dropped (`proposal.md` decision 5).
1. Must the game work from `file://` (double-click), or is hosting (GitHub Pages) acceptable? This choice drives the module and loading architecture.
2. Is touch support wanted in v1, or kept as an optional extra?
3. Keep the `scores.xml` import (as a file-picker) or drop it for web?
