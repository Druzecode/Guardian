# Guardian (web)

A client-only browser build of Guardian: plain HTML5 and JavaScript, no framework, no server, no build step.
The files are classic `<script>` tags, so it also runs by double-clicking `index.html`.

## Play locally

- **Easiest:** double-click `index.html`.
- **Over http** (closer to the hosted site): from this `web/` folder run `python -m http.server 8000`, then open <http://localhost:8000>.

Controls: arrows (or A and D) move, Space fires, P or Esc pauses. Menus use the arrows, Enter and Esc. Name entry takes letters, digits and spaces (12 characters). The on-screen touch buttons (left, right, fire, pause) are built (`src/touch.js`) and are being wired into the game; they show on touch-first devices.

Screens: title (new game, high scores, how to play, about, quit), name entry, pause, game over (with the high-score table when the score qualifies) and the high-score, how-to-play and about screens. Screens fade in over 150 ms and fade out over 100 ms. A "reduce effects" setting (stored with the other settings) replaces the slides with plain fades. Until it is chosen, it follows the system's reduced-motion preference.

## Tests

- **Node:** from the repo root, `node web/tests/run.js`. It exits non-zero on any failure.
- **Browser:** open `tests/index.html` (double-click works). The summary line shows the pass and fail counts.

The test files are plain scripts. Each one is loaded by `run.js` and by `tests/index.html`, in the same order. When you add a test file, add it to both.

## Layout

- `core/`: the ported game logic (simulation, rules, high scores, storage, effects models).
- `platform/`: keyboard and pointer input, and audio.
- `src/`: `main.js` (the entry point), `render.js` (the drawing), `effects.js`, `gameplay.js`, `ui.js` (menu drawing helpers), `touch.js` (on-screen buttons).
- `src/screens/`: the screen stack and the menu screens.
- `assets/`: textures, fonts, audio and `data/effects.js`, copied from the .NET project.
- `tests/`: the node runner, the browser page and the test files.

## Assets

`assets/` is generated from the .NET project's art and audio, in `Guardian.Game/Content`. Re-sync after changing that content:

```
node tools/web/sync_assets.js
```

It is idempotent and copies only changed files. It also regenerates `assets/data/effects.js` from `effects.json`.

## Saves

Scores and the last pilot name are stored in the browser's `localStorage`, under the keys `guardian.v1.scores` and `guardian.v1.settings`. If storage is blocked (for example in some private modes), the game keeps them in memory for the session.

## Not built yet

- The landscape hint on phones held in portrait.
- A hidden text field for name entry on touch devices (the soft keyboard).
- MP3 copies of the music for Safari (the OGG is the only music file for now).

## Deployment (GitHub Pages)

`.github/workflows/pages.yml` deploys this folder. It runs when a push to `main` touches `web/**`, and it can be run by hand from the Actions tab (Pages, Run workflow).

Each run does three things:

1. Runs the node tests. A failure stops the deploy.
2. Copies `web/` to a staging folder, without `tests/`.
3. Publishes that folder with the official Pages actions.

**One-time repo setting:** Settings > Pages > Build and deployment > Source: **GitHub Actions**. Without it, the deploy job fails.

The site is served from a sub-path (`https://<user>.github.io/<repo>/`), so keep asset paths relative (`assets/...`, not `/assets/...`).
