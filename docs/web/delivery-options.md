# Guardian web build: delivery options (research)

Scope: how a client-only (plain HTML5/JS) Guardian build could be opened and hosted. Research only; nothing was built, tested in a browser, or committed.

Size basis: `docs/web/asset-inventory.md` (full `Content/` = 2,997,509 bytes; classic-art subset = 2,682,662 bytes; music OGG = 2,477,574 bytes).

**Verification key:** *Searched* = checked against a search result (sources in section 7). *Unverified* = from general knowledge, not tested or checked against current docs.

## 1. Double-clicking `index.html` (`file://`)

| Area | What happens on `file://` | Verified? |
|---|---|---|
| ES modules (`<script type="module">`, `import`) | Chrome and Edge block module scripts from `file://` (origin `null`, CORS). Firefox and Safari generally also refuse them. The page loads with no script running. | Unverified (well-known behaviour) |
| `fetch()` / XHR of `Data/effects.json` | Chrome blocks `fetch` of local files (`file://` is not a fetchable scheme). Firefox also blocks it in most cases. Safari is inconsistent. Result: the effects JSON never loads. | Unverified |
| Audio via `fetch` + `decodeAudioData` (Web Audio) | Same `fetch` restriction: the `ArrayBuffer` never arrives, so no sound effects. | Unverified |
| Audio via `<audio>` / `new Audio(url)` | Local files usually play, including `.ogg`/`.mp3` in Chrome and Firefox. Safari format limits in section 1 of `asset-inventory.md` still apply. | Unverified |
| `@font-face` from `file://` | Chrome allows it for same-directory files in practice. Firefox's `security.fileuri.strict_origin_policy` only allows fonts from the same directory or subdirectories; fonts in a sibling folder fail. Safari: usually works. | Unverified |
| `localStorage` (high scores, settings) | Chrome: works on `file://` and all `file://` pages share one origin, so every local HTML page sees the same storage. Firefox: works; each file is its own origin by default (`privacy.file_unique_origin`). Safari: works, but storage may be reset or unreliable for local files. | Unverified |
| Canvas `getImageData` / tainted canvas | Images from `file://` taint the canvas in Chrome, so reading pixels fails. Not used by the core game, but relevant if the port reads PNG pixels. | Unverified |

**Workarounds (no server needed):**

| Problem | Workaround | Cost |
|---|---|---|
| ES modules | Bundle to one classic `<script>` (no `type="module"`), or plain `<script src="...">` in order. | Build step or hand-ordering of files. Low. |
| JSON via `fetch` | Ship `effects.json` as a JS file: `window.EFFECTS = {...};` loaded with `<script src="effects.js">`. Or inline the object directly. | 11 KB; no size overhead. Duplicates the JSON if both kept. |
| Audio via Web Audio | Embed each sound as a base64 data URI, `atob` to bytes, `decodeAudioData`. Or fall back to `<audio>` when `fetch` fails. | +33% per sound (table below). |
| Images | Base64 data URI in CSS or JS (`new Image().src = "data:image/png;base64,..."`). | +33% per image. |
| Fonts | Base64 `@font-face` with `src: url(data:font/ttf;base64,...)`. Avoids the Firefox folder restriction too. | +33% per font. |

### Base64 overhead (from the inventory totals)

Base64 turns every 3 bytes into 4 characters, so the encoded size is 4/3 of the raw size (about +33%).

| Set | Raw bytes | Base64 bytes (approx.) | Extra over raw |
|---|---|---|---|
| Music OGG only | 2,477,574 | 3,303,432 (3.15 MiB) | +825,858 |
| All SFX WAVs | 34,506 | 46,008 (45 KiB) | +11,502 |
| Classic textures | 16,634 | 22,179 (22 KiB) | +5,545 |
| TTF fonts (3) | 133,748 | 178,331 (174 KiB) | +44,583 |
| `effects.json` | 11,159 | 14,879 if base64'd; 11,159 as a JS object | 0 (use object form) |
| **Classic-art subset** | 2,682,662 | 3,576,883 (3.41 MiB) | +894,221 |
| **Full Content** | 2,997,509 | 3,996,679 (3.81 MiB) | +999,170 |

Notes:
- Inlining everything into one `index.html` produces a file of roughly **4.0 MB** (full) or **3.6 MB** (classic). Browsers handle that, but parsing a multi-megabyte single-line script or CSS string is slow on low-end devices. Not measured.
- A single HTML file can be sent as-is to itch.io, GitHub Pages or any static host. Those hosts do not need the base64 trick at all; it only matters for `file://`.
- Base64 blobs cannot be cached separately from the HTML, so any change re-downloads everything.

## 2. Static hosting

### 2a. Comparison

| | GitHub Pages | itch.io (HTML5 upload) | Netlify | Cloudflare Pages |
|---|---|---|---|---|
| Cost (free tier) | Free | Free; optional paid/donations with revenue share | Free "credit" plan (see notes) | Free |
| Upload method | Push to a repo, enable Pages (Settings > Pages) or run a Pages workflow | Upload a `.zip` in the game editor; set "This file will be played in the browser" | Drag and drop, CLI, or Git (drag and drop not verified on the free plan) | Git integration, Wrangler CLI, or direct upload (drag and drop) |
| Entry point | `index.html` at the site root (or `/docs` / workflow artifact) | `index.html` at the zip root | Publish directory with `index.html` | Build output dir with `index.html` |
| Size limits | Published site ≤ 1 GB (Searched); repo recommendation 1 GB | Community reports: zip ~500 MB, per file 200 MB, ~1,000 files (unverified; see note) | Not verified for this use | 25 MiB per file (Searched); 20,000 files on Free (Searched) |
| Bandwidth | Soft limit 100 GB/month (Searched) | Not specified in the sources checked | Free: 300 credits/month; bandwidth 20 credits/GB, so about 15 GB/month (Searched) | Not verified (believed unlimited on Free; unverified) |
| Build / deploy limits | Deploy timeout 10 min; soft limit of 10 builds/hour in some locales (Searched) | n/a (no build) | Build limits per plan (not checked) | 500 builds/month, 1 concurrent build, 20 min timeout (Searched) |
| HTTPS | Yes, custom domain optional | Yes (itch.io domain) | Yes | Yes |
| Privacy/visibility | Public repo needed on free accounts; private repos need a paid plan (unverified) | Public, or restricted to a secret link (unverified) | Public site | Public site |
| Works for this game? | Yes: ~3 MB, far below all limits | Yes if zip limits hold (single HTML ~4 MB is fine) | Likely yes; free bandwidth is tight (~15 GB/month) | Yes: every file is far below 25 MiB |

### 2b. Upload steps

**GitHub Pages (Searched limits):**
1. Create a repo and copy the web build (`index.html` and assets) into it, or into `docs/`.
2. Settings > Pages > Source: `GitHub Actions`. This repo deploys with `.github/workflows/pages.yml`. `Deploy from a branch` also works, but this repo does not use it.
3. Visit `https://<user>.github.io/<repo>/`. Relative paths only (no leading `/`).

**itch.io (community-reported limits; itch docs link: <https://itch.io/docs/creators/html5>):**
1. Zip the build so `index.html` sits at the zip root (not in a subfolder).
2. Dashboard > New project > Kind of project: HTML. Upload the zip, tick "This file will be played in the browser".
3. Set viewport size (e.g. 790x570, the canvas size from `port-design.md`), enable fullscreen, and publish (free/“no payments” is fine).

**Netlify (Searched pricing):**
1. Create a site, then either drag the build folder onto the deploy area (drag and drop on the free plan not verified) or connect the Git repo with publish directory set to the build folder.
2. No build command needed for a static folder.

**Cloudflare Pages (Searched limits):**
1. Dashboard > Workers & Pages > Create > Pages > Upload assets (direct upload), or connect Git with build command empty and output dir set to the build folder.
2. Upload the folder; Pages serves `index.html` at the project URL.

### 2c. Netlify and Cloudflare notes

- Netlify's free plan is now credit-based (300 credits/month, bandwidth 20 credits/GB, no overage: sites pause until reset or upgrade) (Searched). Legacy accounts created before 4 Sep 2025 keep 100 GB/month. Sources for the credit model are secondary; check the live pricing page.
- Cloudflare Pages Free: 20,000 files, 25 MiB per file, 500 builds/month (Searched). Drag-and-drop uploads are limited to 1,000 files, 25 MiB each (Searched). The game is far under these.

## 3. Local development (zero-install servers)

Needed because `file://` breaks modules and `fetch` (section 1). Serve the folder over `http://localhost`.

| Option | Command (run in the build folder) | Notes | Verified? |
|---|---|---|---|
| Python | `python -m http.server 8000` | Needs Python 3 (already used for the art/audio tools). Open `http://localhost:8000`. Serves MIME types for `.wasm`/`.json` correctly. | Unverified |
| Node (npx) | `npx serve .` or `npx http-server -p 8000` | Needs Node. Downloads the package on first run. | Unverified |
| .NET | `dotnet tool` / `dotnet-serve` | Heavier; not recommended for this case. | Unverified |
| VS Code Live Server | Extension | Needs VS Code; adds reload on save. | Unverified |

Notes:
- `python -m http.server` gives `localhost` without HTTPS, which is enough for a service worker (section 4) because `localhost` is a secure context.
- Caching: the Python server sends no cache headers, so a hard refresh is sometimes needed after changes. Fine for a dev loop.

## 4. Optional PWA / offline

| Item | What it adds | Cost (estimate) |
|---|---|---|
| Web app manifest (`manifest.webmanifest`) | Install prompt, name/icon, standalone window. Icons can reuse `Textures/ui/avatar_192.png` or a new 192/512 icon. | ~1 KB file plus icons; ~1 hour. |
| Service worker | Caches `index.html` and all assets so the game runs offline after the first visit. Precache list of ~3 MB content (about 3 MB of browser storage per install). | ~50–150 lines of JS; a day including testing and cache-busting (version string per release). |
| Offline play | Works after first load; updates need a version bump in the cache name. | Ongoing: every asset change needs a cache version bump. |

Requirements and caveats:
- **Requires a secure context:** `https://` or `http://localhost`. It does **not** work from `file://` (service workers are not registered there). Once hosted on GitHub Pages, itch.io or Netlify/Cloudflare it is HTTPS by default.
- Storage quota: browsers cap per-origin storage. ~3 MB is well within typical quotas (unverified for iOS).
- iOS/Safari: installable "Add to Home Screen" support is limited compared with Chrome/Android; service-worker caches can be evicted under storage pressure. Unverified.
- No runtime cost: static hosts do not charge for service workers.

## 5. Recommendation

1. **Dev:** `python -m http.server` in the build folder.
2. **Share a playable link quickly:** itch.io HTML5 upload (zip with `index.html` at the root).
3. **Own domain / open source:** GitHub Pages (free, 1 GB limit is far away; watch the 100 GB/month soft bandwidth).
4. **Avoid:** `file://` double-click distribution, unless the single-file base64 build is produced (about 4 MB, slower to parse, no caching). Keep it as a fallback only.
5. **PWA:** optional; add after the first hosted build works. Requires HTTPS or localhost.

## 6. Open items (not verified)

- Actual file:// behaviour in Chrome, Firefox and Safari: needs a browser test with the real build.
- itch.io zip limits (community-reported; docs page not fetched in full).
- Netlify drag-and-drop availability on the free plan, and Cloudflare bandwidth on Free.
- GitHub Pages private-repo rules on free accounts.
- Base64 single-file parse time on low-end devices.

## 7. Sources

- itch.io HTML5 docs: <https://itch.io/docs/creators/html5>
- GitHub Pages limits: <https://docs.github.com/pages/getting-started-with-github-pages/github-pages-limits>
- Cloudflare Pages limits: <https://developers.cloudflare.com/pages/platform/limits>
- Cloudflare Pages 25 MiB clarification: <https://www.answeroverflow.com/m/1370845719241560135>
- Netlify pricing: <https://netlify.com/pricing.md>
- Netlify credit docs: <https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/>
- Netlify billing FAQ: <https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/billing-faq-for-credit-based-plans.md>
