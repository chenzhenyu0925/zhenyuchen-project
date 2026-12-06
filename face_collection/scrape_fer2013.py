"""Scrape 200 of other people's facial expressions from FER-2013, as PNG.

FER-2013 is a public research dataset of 28,709 labelled 48x48 grayscale faces
(angry, disgusted, fearful, happy, neutral, sad, surprised), served here through the
Hugging Face dataset viewer API (dataset: SmolVEncoder/fer2013).

The 200 faces are balanced over the four moods the site reads (js/mood.js) — 50 each:
  smile    = 50 happy
  calm     = 50 neutral
  surprise = 25 surprised + 25 fearful
  frown    = 17 angry + 17 sad + 16 disgusted

Usage:  python3 scrape_fer2013.py

Output (in ../data/face_data):
  fer2013_png_200/<mood>/<mood>_<emotion>_<row>.png   the 200 images
  fer2013_sample.csv                                   one row per image: file, emotion, site mood, brightness
  fer2013_counts.csv                                   images per emotion in the full dataset and in the sample
"""
import csv
import io
import json
import os
import urllib.parse
import urllib.request

from PIL import Image

API = 'https://datasets-server.huggingface.co'
DATASET = 'SmolVEncoder/fer2013'
PLAN = {'smile': [('happy', 50)], 'calm': [('neutral', 50)],
        'surprise': [('surprised', 25), ('fearful', 25)],
        'frown': [('angry', 17), ('sad', 17), ('disgusted', 16)]}
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'data', 'face_data')


def get(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return r.read()


def api(path, **q):
    return json.loads(get(f'{API}/{path}?' + urllib.parse.urlencode({'dataset': DATASET, 'config': 'default', 'split': 'train', **q})))


def main():
    stats = api('statistics')
    counts = next(s for s in stats['statistics'] if s['column_name'] == 'label')['column_statistics']['frequencies']
    rows = []
    for mood, parts in PLAN.items():
        folder = os.path.join(OUT, 'fer2013_png_200', mood)
        os.makedirs(folder, exist_ok=True)
        for emo, n in parts:
            page = api('filter', where=f'"label"=\'{emo}\'', offset=0, length=n)
            for r in page['rows']:
                im = Image.open(io.BytesIO(get(r['row']['image']['src']))).convert('L')
                name = f"{mood}_{emo}_{r['row_idx']:05d}.png"
                im.save(os.path.join(folder, name))
                px = list(im.getdata())
                rows.append([f'fer2013_png_200/{mood}/{name}', emo, mood, r['row_idx'], im.width, im.height, round(sum(px) / len(px), 1)])
            print(f'{mood:<9}{emo:<10}{len(page["rows"]):>4}')
    with open(os.path.join(OUT, 'fer2013_sample.csv'), 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['file', 'emotion', 'site_mood', 'source_row', 'width', 'height', 'mean_brightness'])
        w.writerows(rows)
    with open(os.path.join(OUT, 'fer2013_counts.csv'), 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['emotion', 'site_mood', 'images_in_full_dataset', 'images_scraped'])
        for mood, parts in PLAN.items():
            for emo, _ in parts:
                w.writerow([emo, mood, counts.get(emo, 0), sum(1 for r in rows if r[1] == emo)])
    print(len(rows), 'PNG faces')


if __name__ == '__main__':
    main()
