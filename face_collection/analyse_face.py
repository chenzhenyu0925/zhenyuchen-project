"""Summarise the scraped FER-2013 faces and draw a contact sheet.

Usage:  python3 analyse_face.py

Prints how many faces each emotion has (in the full dataset and in the sample), how they fold into
the site's three moods (smile / frown / surprise, plus calm), the mean brightness per emotion,
and saves fer2013_contact_sheet.png — 10 faces per emotion, one row each.
"""
import csv
import os
from collections import defaultdict

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..', 'data', 'face_data')


def main():
    with open(os.path.join(DATA, 'fer2013_counts.csv'), newline='') as f:
        counts = list(csv.DictReader(f))
    with open(os.path.join(DATA, 'fer2013_sample.csv'), newline='') as f:
        rows = list(csv.DictReader(f))

    total = sum(int(c['images_in_full_dataset']) for c in counts)
    print(f'FER-2013: {total:,} faces in the full set, {len(rows)} scraped\n')
    print(f"{'emotion':<11}{'site mood':<11}{'full set':>9}{'share':>8}{'scraped':>9}{'brightness':>12}")
    by = defaultdict(list)
    for r in rows:
        by[r['emotion']].append(float(r['mean_brightness']))
    for c in counts:
        n = int(c['images_in_full_dataset'])
        b = by[c['emotion']]
        print(f"{c['emotion']:<11}{c['site_mood']:<11}{n:>9,}{n / total:>8.1%}{c['images_scraped']:>9}{(sum(b) / len(b) if b else 0):>12.1f}")

    moods = defaultdict(int)
    for c in counts:
        moods[c['site_mood']] += int(c['images_in_full_dataset'])
    print('\nfolded into the site\'s moods:')
    for m, n in sorted(moods.items(), key=lambda x: -x[1]):
        print(f'  {m:<9}{n:>7,}  {n / total:.0%}')

    # contact sheet: 10 faces per emotion
    emos = [c['emotion'] for c in counts]
    cell, pad, left = 64, 4, 110
    sheet = Image.new('RGB', (left + 10 * (cell + pad), len(emos) * (cell + pad) + pad), (18, 17, 16))
    d = ImageDraw.Draw(sheet)
    for i, emo in enumerate(emos):
        y = pad + i * (cell + pad)
        d.text((8, y + cell // 2 - 6), emo, fill=(236, 232, 225))
        for j, r in enumerate([r for r in rows if r['emotion'] == emo][:10]):
            im = Image.open(os.path.join(DATA, r['file'])).convert('RGB').resize((cell, cell))
            sheet.paste(im, (left + j * (cell + pad), y))
    out = os.path.join(DATA, 'fer2013_contact_sheet.png')
    sheet.save(out)
    print('\ncontact sheet →', os.path.relpath(out, HERE))


if __name__ == '__main__':
    main()
