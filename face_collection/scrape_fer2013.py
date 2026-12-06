"""Scrape a balanced sample of other people's facial expressions from FER-2013.

FER-2013 is a public research dataset of 28,709 labelled 48x48 grayscale faces
(angry, disgusted, fearful, happy, neutral, sad, surprised), served here through the
Hugging Face dataset viewer API (dataset: SmolVEncoder/fer2013).

Usage:  python3 scrape_fer2013.py            -> 100 faces per emotion
        python3 scrape_fer2013.py 200        -> 200 per emotion (max 100 per request, it pages)

Output (in ../data/face_data):
  fer2013_sample/<emotion>/<emotion>_<row>.png   the images
  fer2013_sample.csv                              one row per image: file, emotion, the site's mood, brightness
  fer2013_counts.csv                              how many images each emotion has in the full dataset
"""
import csv
import io
import json
import os
import sys
import urllib.parse
import urllib.request

from PIL import Image

API = 'https://datasets-server.huggingface.co'
DATASET = 'SmolVEncoder/fer2013'
EMOTIONS = ['angry', 'disgusted', 'fearful', 'happy', 'neutral', 'sad', 'surprised']
# how each emotion reads in the site (js/mood.js has three moods plus calm)
SITE_MOOD = {'happy': 'smile', 'angry': 'frown', 'sad': 'frown', 'disgusted': 'frown',
             'surprised': 'surprise', 'fearful': 'surprise', 'neutral': 'calm'}
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'data', 'face_data')


def get(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return r.read()


def api(path, **q):
    return json.loads(get(f'{API}/{path}?' + urllib.parse.urlencode({'dataset': DATASET, 'config': 'default', 'split': 'train', **q})))


def main(per_emotion=100):
    stats = api('statistics')
    counts = next(s for s in stats['statistics'] if s['column_name'] == 'label')['column_statistics']['frequencies']
    rows = []
    for emo in EMOTIONS:
        folder = os.path.join(OUT, 'fer2013_sample', emo)
        os.makedirs(folder, exist_ok=True)
        got, offset = 0, 0
        while got < per_emotion:
            page = api('filter', where=f'"label"=\'{emo}\'', offset=offset, length=min(100, per_emotion - got))
            if not page['rows']:
                break
            for r in page['rows']:
                raw = get(r['row']['image']['src'])
                im = Image.open(io.BytesIO(raw))
                name = f"{emo}_{r['row_idx']:05d}.png"
                im.save(os.path.join(folder, name))
                px = list(im.convert('L').getdata())
                rows.append([f'fer2013_sample/{emo}/{name}', emo, SITE_MOOD[emo], r['row_idx'], im.width, im.height, round(sum(px) / len(px), 1)])
                got += 1
            offset += len(page['rows'])
        print(f'{emo:<10}{got:>5} images')
    with open(os.path.join(OUT, 'fer2013_sample.csv'), 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['file', 'emotion', 'site_mood', 'source_row', 'width', 'height', 'mean_brightness'])
        w.writerows(rows)
    with open(os.path.join(OUT, 'fer2013_counts.csv'), 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['emotion', 'site_mood', 'images_in_full_dataset', 'images_scraped'])
        for emo in EMOTIONS:
            w.writerow([emo, SITE_MOOD[emo], counts.get(emo, 0), sum(1 for r in rows if r[1] == emo)])


if __name__ == '__main__':
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 100)
