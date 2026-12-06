# The 301st Piece — The Bauhaus Garden

An interactive web archive by **Chen Zhenyu** (MA Design for Performance and Interaction, UCL, 2026).

300 pieces of design (1800–1970, 144 designers, 19 countries) leave the museum for a garden rebuilt after Carlo Scarpa's Brion cemetery. A piece is not only looked at: your **hands** give it weather, your **face** gives it form. In front of Brion's two circles, a 36-second ritual of 12 beats takes a fragment from twelve old pieces and grows a 301st.

## Run it

```bash
python3 server.py        # or double-click start.command
# then open http://localhost:8010
```

The first run needs internet (three.js and MediaPipe load from a CDN). A webcam is optional: every gesture and expression also has a button / key.

## What is here

| Path | What it does |
|---|---|
| `server.py` | Local server: serves the site, stores layout / weathering / scans, caches photos, CLIP image search, talks to Blender |
| `mcp_bridge.py`, `blender/` | Small MCP bridge and Blender scripts (point-cloud import, scene) |
| `index.html`, `css/style.css` | Page and styles |
| `js/main.js` | Entry point — wires every module together |
| `js/brion.js`, `brion_detail.js`, `flora.js`, `stage.js`, `glasshouse.js` | The site: Scarpa's Brion, planting, plinths |
| `js/museum.js`, `furniture3d.js` | The 300 pieces: procedural 3D models and display |
| `js/archive.js`, `photos.js`, `thumbs.js`, `plaques.js`, `sources.js` | Archive search, photographs, labels, sources |
| `js/weather.js`, `aging.js`, `handweather.js`, `particles.js`, `replay.js`, `trace.js`, `diary.js`, `changes.js` | London weather, material ageing, hand-made weather and its record |
| `js/vision.js`, `mood.js` | Webcam: MediaPipe hand gestures and face expressions |
| `js/npcs.js`, `quest.js` | People in the garden and their dialogue (nod to talk, shake to leave) |
| `js/pavilion.js` | Act III: the ritual, the 301st piece, certificate, drawings, shape sliders |
| `js/mainline.js`, `toolbar.js`, `english.js` | Three-chapter bar, toolbar, English interface |
| `face_collection/` | `scrape_fer2013.py` scrapes 200 of other people's facial expressions (PNG, 50 per site mood) from the public FER-2013 dataset; `analyse_face.py` maps the 7 emotions onto the site's smile / frown / surprise and draws a contact sheet |
| `sound_collection/` | `scrape_esc50.py` scrapes weather sounds (rain, wind, thunderstorm, water drops, sea waves) from the public ESC-50 dataset; `analyse_sound.py` measures loudness, brightness, frequency bands and burstiness per weather |

The collection scripts write into `data/face_data/` and `data/sound_data/` (not included in this repository).

## Data (not in this repository)

- **Furniture archive** — 300 records (name, designer, year, origin, category, material, note). Photographs: 139 from Wikimedia Commons under open licences; 161 web photographs used for study only, credited by source.
- **Faces** — FER-2013 (28,709 labelled 48×48 faces; research use).
- **Sounds** — ESC-50 (Piczak, 2015; Freesound clips, CC BY-NC 3.0).
- **Weather** — Open-Meteo, London.

`server.py` looks for a local CLIP checkpoint (set `FM_CLIP_DIR`); without it, search falls back to keywords.
