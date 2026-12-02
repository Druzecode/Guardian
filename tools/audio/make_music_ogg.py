"""Converts the music WAV to Ogg Vorbis (about quality 5, stereo, 44.1 kHz) to shrink the download.

Needs the `soundfile` package (libsndfile, which includes Vorbis): see tools/audio/requirements.txt. Install it in a
virtual environment, not system-wide:
    python -m venv .venv-audio
    .venv-audio\\Scripts\\pip install -r tools/audio/requirements.txt      (Windows)
    .venv-audio\\Scripts\\python tools/audio/make_music_ogg.py
Run from the repo root. Reads Guardian.Game/Content/Audio/music_guardian.wav (kept only until the OGG exists; the
original music file also lives in Original/Guardian Music.wav) and writes music_guardian.ogg next to it.
"""
import os
import sys

import soundfile as sf

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
AUDIO = os.path.join(ROOT, "Guardian.Game", "Content", "Audio")
QUALITY = 0.5            # Vorbis quality 5 (libsndfile "compression level" 0.5)


def main():
    src = os.path.join(AUDIO, "music_guardian.wav")
    if not os.path.isfile(src):
        src = os.path.join(ROOT, "Original", "Guardian Music.wav")
    dst = os.path.join(AUDIO, "music_guardian.ogg")
    meta = sf.info(src)
    assert meta.samplerate == 44100 and meta.channels == 2, (meta.samplerate, meta.channels)
    # Stream in blocks: encoding the whole 25 MB in one write overflowed the native stack on Windows.
    with sf.SoundFile(dst, "w", samplerate=meta.samplerate, channels=2, format="OGG", subtype="VORBIS",
                      compression_level=QUALITY) as out:
        for block in sf.blocks(src, blocksize=16384, always_2d=True):
            out.write(block)
    info = sf.info(dst)
    print(f"{os.path.basename(src)}: {os.path.getsize(src):,} bytes -> {os.path.basename(dst)}: "
          f"{os.path.getsize(dst):,} bytes; {info.samplerate} Hz, {info.channels} ch, {info.duration:.1f} s, {info.subtype}")
    if abs(info.duration - meta.duration) > 0.1:
        sys.exit("duration mismatch")


if __name__ == "__main__":
    main()
