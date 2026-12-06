"""Measure the scraped weather sounds and compare the five kinds of weather.

Usage:  python3 analyse_sound.py

For every clip in esc50_weather/ it measures loudness (dB), brightness (spectral centroid, Hz),
the share of energy in low (<250 Hz) / mid (250–2000 Hz) / high (>2000 Hz) bands, and how
"bursty" it is (how much the loudness jumps between 0.1 s frames — thunder is bursty, rain is steady).
Writes esc50_weather_features.csv (one row per clip) and prints the mean per weather.
"""
import csv
import glob
import os
import wave
from collections import defaultdict

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..', 'data', 'sound_data')
COLS = ['loudness_db', 'centroid_hz', 'low', 'mid', 'high', 'burstiness']


def read(path):
    with wave.open(path) as w:
        sr, n, ch, sw = w.getframerate(), w.getnframes(), w.getnchannels(), w.getsampwidth()
        x = np.frombuffer(w.readframes(n), dtype={1: np.int8, 2: np.int16, 4: np.int32}[sw]).astype(np.float32)
    x = x.reshape(-1, ch).mean(axis=1) / float(2 ** (8 * sw - 1))
    return x, sr


def features(x, sr):
    rms = np.sqrt(np.mean(x ** 2)) + 1e-9
    spec = np.abs(np.fft.rfft(x)) ** 2
    hz = np.fft.rfftfreq(len(x), 1 / sr)
    tot = spec.sum() + 1e-12
    frame = int(sr * 0.1)
    fr = [20 * np.log10(np.sqrt(np.mean(x[i:i + frame] ** 2)) + 1e-9) for i in range(0, len(x) - frame, frame)]
    return {'loudness_db': 20 * np.log10(rms), 'centroid_hz': float((hz * spec).sum() / tot),
            'low': float(spec[hz < 250].sum() / tot), 'mid': float(spec[(hz >= 250) & (hz < 2000)].sum() / tot),
            'high': float(spec[hz >= 2000].sum() / tot), 'burstiness': float(np.std(np.diff(fr))) if len(fr) > 2 else 0.0}


def main():
    rows = []
    for path in sorted(glob.glob(os.path.join(DATA, 'esc50_weather', '*', '*.wav'))):
        x, sr = read(path)
        rows.append({'file': os.path.relpath(path, DATA), 'weather': os.path.basename(os.path.dirname(path)), **features(x, sr)})
    if not rows:
        print('No clips yet — run scrape_esc50.py first.')
        return
    with open(os.path.join(DATA, 'esc50_weather_features.csv'), 'w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=['file', 'weather'] + COLS)
        w.writeheader()
        for r in rows:
            w.writerow({k: (round(v, 4) if isinstance(v, float) else v) for k, v in r.items()})
    by = defaultdict(list)
    for r in rows:
        by[r['weather']].append(r)
    print(f'{len(rows)} clips\n')
    print(f"{'weather':<14}{'n':>4}" + ''.join(f'{c:>13}' for c in COLS))
    for k, rs in sorted(by.items()):
        print(f'{k:<14}{len(rs):>4}' + ''.join(f'{np.mean([r[c] for r in rs]):>13.2f}' for c in COLS))


if __name__ == '__main__':
    main()
