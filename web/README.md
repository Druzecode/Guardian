# Guardian (web)

A client-only browser build of Guardian: plain HTML5 and JavaScript, no framework, no server, no build step.
The files are classic `<script>` tags, so it also runs by double-clicking `index.html`.

## Play locally

- **Easiest:** double-click `index.html`.
- **Over http** (closer to the hosted site): from this `web/` folder run `python -m http.server 8000`, then open <http://localhost:8000>.

## Tests

- **Node:** from the repo root, `node web/tests/run.js`. It exits non-zero on any failure.
- **Browser:** open `tests/index.html` (double-click works). The summary line shows the pass and fail counts.

The test files are plain scripts. Each one is loaded by `run.js` and by `tests/index.html`, in the same order. When you add a test file, add it to both.

## Assets

`assets/` is generated from the .NET project's art and audio, in `Guardian.Game/Content`. Re-sync after changing that content:

```
node tools/web/sync_assets.js
```

It is idempotent and copies only changed files. It also regenerates `assets/data/effects.js` from `effects.json`. `assets/spike/` holds the first spike's sprites and is not managed by the script.

## Deployment (GitHub Pages)

`.github/workflows/pages.yml` deploys this folder. It runs when a push to `main` touches `web/**`, and it can be run by hand from the Actions tab (Pages, Run workflow).

Each run does three things:

1. Runs the node tests. A failure stops the deploy.
2. Copies `web/` to a staging folder, without `tests/`.
3. Publishes that folder with the official Pages actions.

**One-time repo setting:** Settings > Pages > Build and deployment > Source: **GitHub Actions**. Without it, the deploy job fails.

The site is served from a sub-path (`https://<user>.github.io/<repo>/`), so keep asset paths relative (`assets/...`, not `/assets/...`).
