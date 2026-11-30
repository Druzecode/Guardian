"""Synthesises the three new Guardian sound effects (stdlib only, deterministic).

Same format family as the originals Shot.wav / Hit.WAV: PCM, 8-bit unsigned,
mono, 11025 Hz, peak close to full scale (originals peak at +/-126, RMS 33-50).
Output: dotnet/Guardian.Game/Content/Audio/<name>.wav

Run from the repo root:  python tools/audio/make_sounds.py
"""
import math
import os
import random
import wave

RATE = 11025
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "dotnet", "Guardian.Game", "Content", "Audio")

# note name -> Hz (equal temperament, A4 = 440)
NOTES = {n: 440.0 * 2 ** ((i - 9) / 12) for n, i in (
    ("C4", 0), ("E4", 4), ("G4", 7), ("C5", 12), ("D5", 14), ("E5", 16), ("G5", 19), ("C6", 24), ("D6", 26),
    ("E6", 28), ("G6", 31), ("G3", -5), ("C3", -12), ("A4", 9), ("F4", 5), ("D4", 2))}


def square(phase, duty=0.5):
    return 1.0 if (phase % 1.0) < duty else -1.0


def tone(freq, ms, duty=0.5, decay=3.0, vibrato=0.0, slide=0.0):
    """One retro note: pulse wave with an exponential decay envelope.
    slide: total pitch change as a ratio over the note (0.5 = +50%)."""
    n = int(RATE * ms / 1000)
    out, phase = [], 0.0
    for i in range(n):
        t = i / n
        f = freq * (1 + slide * t) * (1 + vibrato * math.sin(2 * math.pi * 7 * i / RATE))
        phase += f / RATE
        attack = min(1.0, i / (RATE * 0.003))          # 3 ms ramp avoids clicks
        out.append(square(phase, duty) * math.exp(-decay * t) * attack)
    return out


def noise(ms, decay=4.0, seed=1):
    r = random.Random(seed)
    n = int(RATE * ms / 1000)
    return [(r.random() * 2 - 1) * math.exp(-decay * i / n) for i in range(n)]


def mix(a, b, gain_b=1.0):
    n = max(len(a), len(b))
    return [(a[i] if i < len(a) else 0.0) + gain_b * (b[i] if i < len(b) else 0.0) for i in range(n)]


def write(name, samples, peak=0.97):
    m = max(abs(s) for s in samples) or 1.0
    data = bytes(max(0, min(255, int(round(128 + 127 * peak * s / m)))) for s in samples)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + ".wav")
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(1)
        w.setframerate(RATE)
        w.writeframes(data)
    print(f"{name}.wav  {len(samples) / RATE:.2f} s  {os.path.getsize(path)} bytes")


def level_up():
    """Rising C major arpeggio, held on the top note."""
    s = []
    for note, ms, decay in (("C5", 85, 1.2), ("E5", 85, 1.2), ("G5", 85, 1.2), ("C6", 300, 2.8)):
        s += tone(NOTES[note], ms, duty=0.5, decay=decay)
    # octave shimmer under the last note
    top = tone(NOTES["C5"], 300, duty=0.25, decay=2.8)
    return mix(s, [0.0] * (len(s) - len(top)) + top, 0.35)


def extra_life():
    """Fast bright 'one-up' run on a narrow pulse."""
    s = []
    for note in ("E5", "G5", "E6", "C6", "D6", "G6"):
        s += tone(NOTES[note], 60, duty=0.25, decay=1.0)
    s += tone(NOTES["G6"], 200, duty=0.25, decay=3.5, vibrato=0.012)
    return s


def game_over():
    """Slow descending phrase ending in a low drone with a noise rumble."""
    s = []
    for note, ms in (("G4", 170), ("E4", 170), ("C4", 170)):
        s += tone(NOTES[note], ms, duty=0.5, decay=1.6)
    low = tone(NOTES["C3"], 520, duty=0.5, decay=2.2, vibrato=0.02, slide=-0.18)
    rumble = noise(520, decay=3.5, seed=2001)
    tail = mix(low, rumble, 0.25)
    return s + tail


def main():
    write("sfx_level_up", level_up())
    write("sfx_extra_life", extra_life())
    write("sfx_game_over", game_over())


if __name__ == "__main__":
    main()
