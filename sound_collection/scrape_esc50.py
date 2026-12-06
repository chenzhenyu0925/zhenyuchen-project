"""Scrape weather sounds recorded by other people from the ESC-50 dataset.

ESC-50 (Piczak, 2015) is a public set of 2,000 five-second clips from Freesound in 50 classes,
licensed CC BY-NC 3.0. This script keeps the five classes that are weather: rain, wind,
thunderstorm, water drops and sea waves — 40 clips each, 200 in all.

Usage:  python3 scrape_esc50.py

Output (in ../data/sound_data):
  esc50_weather/<class>/<file>.wav     the clips
  esc50_weather_meta.csv               the dataset's own metadata for those clips (fold, Freesound id, ...)
"""
import os
import urllib.request

BASE = 'https://raw.githubusercontent.com/karolpiczak/ESC-50/master/'
KEEP = ['rain', 'wind', 'thunderstorm', 'water_drops', 'sea_waves']
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'data', 'sound_data')


def get(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return r.read()


def main():
    meta = get(BASE + 'meta/esc50.csv').decode().strip().split('\n')
    head, rows = meta[0], [l for l in meta[1:] if l.split(',')[3] in KEEP]
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, 'esc50_weather_meta.csv'), 'w') as f:
        f.write(head + '\n' + '\n'.join(rows) + '\n')
    for i, line in enumerate(rows, 1):
        name, cat = line.split(',')[0], line.split(',')[3]
        folder = os.path.join(OUT, 'esc50_weather', cat)
        os.makedirs(folder, exist_ok=True)
        path = os.path.join(folder, name)
        if not os.path.exists(path):
            open(path, 'wb').write(get(BASE + 'audio/' + name))
        print(f'{i:>3}/{len(rows)}  {cat:<13}{name}')


if __name__ == '__main__':
    main()
