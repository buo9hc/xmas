#!/usr/bin/env python3
"""Print the beat times of a music file for config.js (music.waitingBeats).

The gift tag on the opening screen swings in time with these beats.

Example:
    python tools/detect_beats.py assets/audio/waiting.mp3

Requires librosa (pip install librosa).
"""
import sys

import librosa
import numpy as np


def main():
    if len(sys.argv) != 2:
        sys.exit("Usage: python tools/detect_beats.py <music file>")
    y, sr = librosa.load(sys.argv[1], sr=22050, mono=True)
    tempo, beats = librosa.beat.beat_track(y=y, sr=sr, units="time")
    tempo = float(np.atleast_1d(tempo)[0])
    print(f"// {len(beats)} beats, about {tempo:.0f} BPM")
    print("    waitingBeats: [")
    for i in range(0, len(beats), 10):
        print("        " + ", ".join(f"{b:.3f}" for b in beats[i:i + 10]) + ",")
    print("    ],")


if __name__ == "__main__":
    main()
