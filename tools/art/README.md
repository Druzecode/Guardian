# tools/art - Guardian asset pipeline

Regenerates every PNG under `dotnet/Guardian.Game/Content/Textures/` from the original BMPs in the repo root. Output is deterministic (fixed seed), so re-running produces identical files.

```
pip install -r tools/art/requirements.txt   # Pillow only (no numpy)
python tools/art/build_all.py   # run from the repo root
```

| Script | Output | What it does |
|---|---|---|
| `make_classic.py` | `Textures/classic/` | Exact 1x BMP -> PNG. Edge-connected black becomes transparent (black *inside* a sprite is kept); the shot and the enemy explosions use a plain black colour key. |
| `make_modern.py` | `Textures/modern/` | 2x textures (drawn at the original logical size). Ship, alien, cargo: palette remap + EPX upscale + light pass. Rocks, comet, shot: re-synthesised inside the original silhouette. |
| `make_fx.py` | `Textures/fx/` | Glow, ring, spark, smoke, debris, star glint, shot glow (white/neutral, tinted in game). |
| `preview.py` | `docs/art-preview/contact_sheet.png` | Classic vs modern comparison and fx sheet. |

Logical sizes live in `common.py` (`SPRITES`) and must match the game's `EnemyType` data table (see `docs/art-direction.md`); `make_modern.py` asserts texture = 2 x logical.

Fonts (`Content/Fonts/`) are downloaded, not generated: Orbitron and Share Tech Mono from github.com/google/fonts (`ofl/orbitron`, `ofl/sharetechmono`), each with its `OFL.txt`. `Orbitron-Variable.ttf` is the upstream `Orbitron[wght].ttf` renamed only to avoid brackets in the filename.
