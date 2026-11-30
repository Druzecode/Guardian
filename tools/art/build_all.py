"""Regenerate every texture and the contact sheet from the original BMPs.

Run from the repo root:  python tools/art/build_all.py
"""
import make_classic
import make_fx
import make_modern
import preview

if __name__ == "__main__":
    make_classic.main()
    make_modern.main()
    make_fx.main()
    preview.main()
