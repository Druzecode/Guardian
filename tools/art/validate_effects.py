"""Validates Content/Data/effects.json (schema in docs/effects-spec.md).

Checks that every reference resolves (emitters, textures, sounds, classic frames),
that every simulation event has an entry for both modes, and the particle budget.
Run from the repo root:  python tools/art/validate_effects.py   (exit 1 on error)
"""
import json
import os
import sys

from common import CONTENT, FX_DIR, CLASSIC_DIR

# From Guardian.Core/Simulation/GameEvents.cs (commit 4eb5d48).
EVENTS = ["ShotFired", "EnemyDestroyed", "RockSplit", "EnemyMissed", "EnemyLeftField", "ShipHit",
          "ShipRespawned", "LevelReached", "ExtraLife", "RockSpeedUp", "GameOver"]
ENEMY_TYPES = ["SmallRock", "BigRock", "Comet", "Alien"]
EMITTER_KEYS = {"texture", "blend", "anchor", "count", "lifetimeMs", "speed", "angleDeg", "gravity", "scale",
                "rotationDegPerSec", "colorRamp", "alignToVelocity"}
ANCHORS = {"enemyCenter", "shipCenter", "shotMuzzle"}
MAX_LIVE_PARTICLES = 400          # art-direction.md section 4
ENEMIES_ON_SCREEN_FOR_WIPE = 12   # assumed worst case for the life-loss mass clear


def main():
    errs = []
    with open(os.path.join(CONTENT, "Data", "effects.json"), encoding="utf-8") as f:
        data = json.load(f)

    def tex_exists(name):
        return any(os.path.isfile(os.path.join(d, name + ".png")) for d in (FX_DIR, CLASSIC_DIR))

    for eid, e in data["emitters"].items():
        missing = EMITTER_KEYS - {"alignToVelocity"} - set(e)
        extra = set(e) - EMITTER_KEYS
        if missing or extra:
            errs.append(f"emitter {eid}: missing {sorted(missing)} extra {sorted(extra)}")
        for t in (e["texture"] if isinstance(e["texture"], list) else [e["texture"]]):
            if not tex_exists(t):
                errs.append(f"emitter {eid}: texture {t} not found")
        if e["blend"] not in ("additive", "alpha") or e["anchor"] not in ANCHORS:
            errs.append(f"emitter {eid}: bad blend/anchor")
        for k in ("lifetimeMs", "speed", "angleDeg", "scale", "rotationDegPerSec"):
            if len(e[k]) != 2:
                errs.append(f"emitter {eid}: {k} must be [min, max]")
        if len(e["colorRamp"]) < 2 or any(len(c) != 9 or c[0] != "#" for c in e["colorRamp"]):
            errs.append(f"emitter {eid}: colorRamp needs >= 2 '#RRGGBBAA' stops")

    for fid, fr in data["classicFrames"].items():
        for t in fr["textures"]:
            if not os.path.isfile(os.path.join(CLASSIC_DIR, t + ".png")):
                errs.append(f"classicFrames {fid}: {t} not found")
        if len(fr["frameMs"]) != len(fr["textures"]):
            errs.append(f"classicFrames {fid}: frameMs/textures length differ")

    for sid, s in data["sounds"].items():
        path = os.path.join(CONTENT, s["file"])
        # The game plays "<name>.ogg" when it exists and falls back to the listed file (AudioPlayer), so the music
        # may ship as OGG only.
        if not (os.path.isfile(path) or os.path.isfile(os.path.splitext(path)[0] + ".ogg")):
            errs.append(f"sound {sid}: {s['file']} (or its .ogg) not found")

    if sorted(data["events"]) != sorted(EVENTS):
        errs.append(f"events differ from GameEvents.cs: {sorted(set(data['events']) ^ set(EVENTS))}")

    def particles(ids):
        return sum(data["emitters"][i]["count"] for i in ids)

    worst = {}
    for ev, modes in data["events"].items():
        for mode in ("modern", "classic"):
            if mode not in modes:
                errs.append(f"{ev}: missing '{mode}'")
                continue
            m = modes[mode]
            refs = list(m.get("emitters", [])) + [i for v in m.get("emittersByType", {}).values() for i in v]
            refs += m.get("perEnemy", {}).get("emitters", [])
            for i in refs:
                if i not in data["emitters"]:
                    errs.append(f"{ev}/{mode}: unknown emitter {i}")
            if "sound" in m and m["sound"]["id"] not in data["sounds"]:
                errs.append(f"{ev}/{mode}: unknown sound {m['sound']['id']}")
            if "frames" in m and m["frames"] not in data["classicFrames"]:
                errs.append(f"{ev}/{mode}: unknown classic frames {m['frames']}")
            if set(m.get("emittersByType", {})) - set(ENEMY_TYPES):
                errs.append(f"{ev}/{mode}: unknown enemy type key")
        m = modes.get("modern", {})
        if not errs:
            n = particles(m.get("emitters", []))
            n += max([particles(v) for v in m.get("emittersByType", {}).values()] or [0])
            n += particles(m.get("perEnemy", {}).get("emitters", [])) * ENEMIES_ON_SCREEN_FOR_WIPE
            worst[ev] = n
    if worst and max(worst.values()) > MAX_LIVE_PARTICLES // 2:
        errs.append(f"one event spawns {max(worst.values())} particles (> {MAX_LIVE_PARTICLES // 2}; budget {MAX_LIVE_PARTICLES})")

    if errs:
        print("effects.json INVALID:\n  " + "\n  ".join(errs))
        sys.exit(1)
    print("effects.json OK; worst-case particles per event:", {k: v for k, v in worst.items() if v})


if __name__ == "__main__":
    main()
