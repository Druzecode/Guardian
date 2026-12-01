"""Regenerate every texture and the contact sheet from the original BMPs.

Run from the repo root as a file (not as a module):
    python tools/art/build_all.py
"""
import check_sizes
import make_avatar
import make_classic
import make_fx
import make_modern
import make_ships_v2
import make_ui
import preview

if __name__ == "__main__":
    make_classic.main()
    make_modern.main()
    make_fx.main()
    make_avatar.main()
    make_ships_v2.main()    # proposed ship/cargo redesign (not wired into the game), plus d14 preview images
    check_sizes.main()      # exits non-zero if any size disagrees with the gameplay reference
    preview.main()
    make_ui.main()
