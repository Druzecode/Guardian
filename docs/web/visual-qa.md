# Web build: visual QA against the UI mockups

Read-only review. No code was changed.

**Reference:** `docs/art-preview/ui/` (the mockups rendered from `docs/ui-spec.md`).
**Web captures:** the senior's e2e screenshots in `C:\Users\drewb\AppData\Local\Temp\e2e\`, `p3d_http_*` (served over http) and `p3d_file_*` (opened from `file://`). The two runs look the same, so the tables cite the http captures.

**Method:** each mockup was compared with its capture by eye, then the playfield background was sampled with PIL (a 60×60 patch of empty field, median RGB). Captures are letterboxed (1256×708 for 790×570, scale 1.24), so coordinates were converted before comparing.

**Not flagged, as requested:** the touch buttons and the tractor beam (web additions).

**Sample data is not a difference:** names, scores, levels and accuracy in the mockups are placeholders. Lower-case pilot names in the captures come from the test typing (the game does not change case). Captures show whatever state the test reached.

## Results

| Screen | Matches? | Differences (layout, fonts, colours, missing elements, text) | Severity |
|---|---|---|---|
| 01 HUD gameplay | Mostly | Playfield background is flat `#05070F` (sampled RGB 5,7,15). The mockup is a navy gradient (sampled RGB 8,14,35 at the top, per ui-spec / art-direction 1.3). The HUD bar, level bar, lives, ACC, breach pips and the cargo ship match. | Medium |
| 02 HUD level-up | Yes | "LEVEL 4" with teal glow and green "+1 LIFE" are in the same places and colours. Score, level bar and lives match. | None |
| 03 Title menu | Mostly | Layout, menu rows, chevron, highlight, drifting decorations and footer match. The "GUARDIAN" logo has a much weaker teal glow than the mockup's bloom (ui-spec 2 asks for radius 12). Tagline reads "ORIGINAL 2001 // MODERNIZED 2026" (the code's text); the mockup has no year. The pilot name line is empty in the capture (no saved pilot in the test run). | Medium (glow); Low (tagline) |
| 04 Name entry | Yes | Panel, rule, field, typed text, "3 / 12" counter, the two hint lines and the field border match. The blinking cursor is not visible in this capture; the blink phase cannot be judged from stills, so it is not flagged. | None |
| 05 High scores | Yes | Panel, header row, rank 1 in gold, the fresh "NEW" row highlight, divider rules, thousands separators, "---" rows and footer match. | None |
| 06 Pause | Yes | Panel, "PAUSED", the highlighted RESUME row, QUIT TO MENU and the hint match. The background dims as in the mockup. | None |
| 07 Game over (new high score) | Mostly | Panel size and position, title colour, red rule, stats row, the three buttons (selected PLAY AGAIN) and the hint match. The "NEW HIGH SCORE! RANK n" banner is a square box; ui-spec 6 asks for a pill with radius 15. The final score has no gold glow on a new high score (ui-spec 6 asks for one). | Low |
| 08 About | Mostly | Panel, avatar and ring, name, URL, rules and fonts line match. The "GUARDIAN" logo has no teal glow. The URL has no focus ring, although ui-spec 7 asks for one (and for "ENTER OPEN REPO" in the hint) because Enter opens the repo in this build. The hint is mixed case and sits close to the bottom edge of the panel. The version reads "2.0.0" (live value; the mockup shows a placeholder, so this is not a difference). | Medium (focus ring, logo glow); Low (hint) |
| 09 How to play | Not captured | No web capture in the e2e folder, so the visual match is unverified. The mockup's text says "Level up every 500 points"; the code uses `PointsPerLevel = 250` (a deliberate change), so the mockup text is out of date, not the build. Still open at 2026-12-05: `tools/art/make_ui.py` (line 244) and `art-preview/ui/09_how_to_play.png` still say 500. | Low (mockup text); process gap (no capture) |

## Top issues

1. **Playfield gradient missing (Medium, both builds).** ui-spec 1.3 and art-direction 1.3 ask for a `#0B1330` → `#05070F` vertical gradient behind the stars. The web backdrop and the .NET `Backdrop.DrawStars` both fill flat `#05070F`. The mockups show the gradient, so the spec and the code disagree.
2. **Logo glow missing on title and About (Medium).** ui-spec 2 and 7 ask for teal bloom (radius 12) on "GUARDIAN". The web logo is nearly flat.
3. **No focus ring on the About URL (Medium).** Enter opens the repo, so ui-spec 7 requires a focus ring around the URL and "ENTER OPEN REPO" in the hint. Neither is present.
4. **Game over banner and score glow (Low).** The new-high-score banner is square where the spec has a radius-15 pill, and the score lacks the gold glow.
5. **Stale mockup text and no How-to-play capture (Low, process).** The How to Play mockup says "every 500 points", which contradicts the shipped 250. Regenerate the mockup (`tools/art/make_ui.py`) and add a How to Play capture to the QA set.

## Gaps

- No capture of How to Play, so its layout was not checked against the mockup.
- No reference mockup for the explosion or the floating score; the captures show "+15", which looks right.
- The blinking name-entry cursor and the pause and level-up timing (fades, banner hold) can't be judged from stills.
