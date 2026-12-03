# tools/art - Guardian asset pipeline

Regenerates every PNG under `Guardian.Game/Content/Textures/` from the original BMPs in `Original/`. Output is deterministic (fixed seed), so re-running produces identical files.

```
pip install -r tools/art/requirements.txt   # Pillow only (no numpy)
python tools/art/build_all.py   # run from the repo root
```

| Script | Output | What it does |
|---|---|---|
| `make_classic.py` | `Textures/classic/` | Exact 1x BMP -> PNG. Edge-connected black becomes transparent (black *inside* a sprite is kept); the shot and the enemy explosions use a plain black colour key. |
| `make_modern.py` | `Textures/modern/` | 2x textures (drawn at the original logical size). Alien: procedural anti-aliased saucer (vector shapes at 8x, Lanczos down). Rocks, comet, shot: re-synthesised inside the original silhouette. |
| `make_ships.py` | `Textures/modern/` | The redesigned player ship (74x74 logical, original layout), the full-width capital-ship cargo (790x70 logical) and the HUD life icon, drawn with `shipart.py` (supersampled vector-style painter). About 30 s. |
| `make_fx.py` | `Textures/fx/` | Glow, ring, spark, smoke, debris, star glint, shot glow (white/neutral, tinted in game); `fx_alien_beam` (pre-coloured green tractor beam drawn under the alien, visual only). |
| `make_ui.py` | `docs/art-preview/ui/` | UI mockups for `docs/ui-spec.md` (needs the fonts in `Content/Fonts/`; fails loudly if missing). |
| `preview.py` | `docs/art-preview/contact_sheet.png` | Classic vs modern comparison and fx sheet. |

Run the scripts **as files** from the repo root (`python tools/art/build_all.py`); `python -m tools.art.build_all` does not work because the scripts import each other by bare name.

Draw sizes live in `common.py` (`SPRITES`). `check_sizes.py` (run by `build_all.py`) compares them and every generated PNG against independent values from the original source (ship 74x74, shot 8x29, ...) and exits non-zero on any mismatch; `test_check_sizes.py` shows it catches drift. Output is byte-identical only with the pinned Pillow version.

Fonts (`Content/Fonts/`) are downloaded, not generated: Orbitron and Share Tech Mono from github.com/google/fonts (`ofl/orbitron`, `ofl/sharetechmono`), each with its `OFL.txt`. `Orbitron-Variable.ttf` is the upstream `Orbitron[wght].ttf` renamed only to avoid brackets in the filename. `Orbitron-Bold.ttf` is the static Bold from the upstream project (github.com/theleagueof/orbitron, `Orbitron Bold.ttf`, SIL OFL 1.1, same `OFL.txt`); use it for headings, because FontStashSharp loads only the default (Regular) instance of the variable font.
