"""Regression test for the size check: drifting a draw size must be caught.

Run from the repo root:  python tools/art/test_check_sizes.py
"""
import check_sizes
import common


def run():
    assert check_sizes.check() == [], "baseline must be clean (run build_all.py first)"
    for name, wrong in (("ship", (75, 75)), ("shot", (8, 30)), ("cargo_ship", (400, 50)), ("enemy_comet", (40, 91))):
        saved = common.SPRITES[name]
        common.SPRITES[name] = (saved[0], saved[1], wrong)
        try:
            errs = check_sizes.check()
            assert any(name in e for e in errs), f"{name} drift to {wrong} was not caught"
        finally:
            common.SPRITES[name] = saved
    print("test_check_sizes OK")


if __name__ == "__main__":
    run()
