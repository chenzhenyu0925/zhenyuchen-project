#!/usr/bin/env python3
"""包豪斯家具博物馆 · 本地服务器

运行：  python3 server.py          然后打开 http://localhost:8010
作用：  1) 提供网页文件（摄像头需要 localhost）
        2) 保存你摆放的位置  data/layout.json
        3) 保存你替换的 3D 模型  models/M001.glb …
        4) 保存天气老化（永久累积）  data/weathering.json
        5) 保存导出的 3D 文件  exports/*.glb / *.stl
只用 Python 标准库。
"""
import json
import os
import re
import shlex
import shutil
import socket
import subprocess
import sys
import threading
import base64
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

ROOT = os.path.dirname(os.path.abspath(__file__))
LAYOUT = os.path.join(ROOT, "data", "layout.json")
WEATHERING = os.path.join(ROOT, "data", "weathering.json")
SCANS = os.path.join(ROOT, "data", "scans.json")
STORES = {"/api/layout": LAYOUT, "/api/weathering": WEATHERING, "/api/scans": SCANS}
MODELS = os.path.join(ROOT, "models")
PORT = int(os.environ.get("PORT", sys.argv[1] if len(sys.argv) > 1 else 8010))
EXPORTS = os.path.join(ROOT, "exports")
# Blender MCP: the official blender-mcp server + the MCP Python SDK live in an isolated venv
# (by default the one already set up for Threshold Field Studio). Override with FM_MCP_VENV.
MCP_VENV = os.environ.get("FM_MCP_VENV", os.path.expanduser("~/ThresholdFieldStudio/.venv-mcp"))
MCP_HOST = os.environ.get("BLENDER_MCP_HOST", "127.0.0.1")
MCP_PORT = int(os.environ.get("BLENDER_MCP_PORT", "9876"))


def mcp_status():
    py = os.path.join(MCP_VENV, "bin", "python")
    cmd = shlex.split(os.environ.get("BLENDER_MCP_COMMAND", os.path.join(MCP_VENV, "bin", "blender-mcp")))
    installed = os.path.isfile(py) and bool(cmd) and shutil.which(cmd[0]) is not None
    try:
        with socket.create_connection((MCP_HOST, MCP_PORT), timeout=0.25):
            connected = True
    except OSError:
        connected = False
    return {"installed": installed, "connected": connected, "venv": MCP_VENV, "port": MCP_PORT}


def send_to_blender(spec):
    """Build the Blender script for this request and run it inside Blender through the MCP tool execute_blender_code."""
    st = mcp_status()
    if not st["installed"]:
        raise RuntimeError(f"blender-mcp is not installed in {MCP_VENV}")
    if not st["connected"]:
        raise RuntimeError("Blender is not listening — open Blender and start the MCP add-on (port %d)" % MCP_PORT)
    with open(os.path.join(ROOT, "blender", "mcp_scene.py"), encoding="utf-8") as f:
        code = "SPEC = " + repr(spec) + "\n" + f.read()
    env = os.environ.copy(); env.setdefault("BLENDER_MCP_HOST", MCP_HOST); env.setdefault("BLENDER_MCP_PORT", str(MCP_PORT))
    cmd = shlex.split(os.environ.get("BLENDER_MCP_COMMAND", os.path.join(MCP_VENV, "bin", "blender-mcp")))
    done = subprocess.run([os.path.join(MCP_VENV, "bin", "python"), os.path.join(ROOT, "mcp_bridge.py")],
                          input=json.dumps({"code": code, "command": cmd}), capture_output=True, text=True, timeout=180, env=env)
    if done.returncode != 0:
        raise RuntimeError((done.stderr or done.stdout or "MCP bridge failed").strip()[-900:])
    out = json.loads(done.stdout)
    if out.get("isError"):
        raise RuntimeError(" ".join(out.get("content", []))[-900:])
    return out


# ---------- CLIP: multimodal semantic search over the collection ----------
# Two modalities per piece: the catalogue text, and an image of its 3D model (rendered in the browser and uploaded once).
# Uses the local CLIP ViT-B/32 checkpoint from the workshop (no internet needed). Override with FM_CLIP_DIR.
CLIP_DIR = os.environ.get("FM_CLIP_DIR", "/Users/cczyu/Desktop/workshop 2 folder/workshop2_data/checkpoints/clip-vit-base-patch32")
THUMBS = os.path.join(ROOT, "data", "thumbs")
CLIP_CACHE = os.path.join(ROOT, "data", "clip_index.json")
CLIP = {"phase": "loading", "error": None, "device": None}
CLIP_LOCK = threading.Lock()
CLIP_VEC = {"img": {}, "txt": {}, "txtsig": {}}
CAT_EN = {"椅": "chair", "桌": "table", "床": "bed", "柜架": "storage cabinet shelf", "门屏": "door screen partition", "灯": "lamp light", "其他": "object"}
ZH = {"椅子": "chair", "椅": "chair", "凳": "stool", "沙发": "sofa", "桌子": "table", "桌": "table", "书桌": "desk", "床": "bed", "柜": "cabinet", "架": "shelf",
      "灯": "lamp", "门": "door", "屏风": "screen", "钢管": "tubular steel", "钢": "steel", "金属": "metal", "木": "wood", "藤": "cane rattan", "皮": "leather",
      "布": "fabric", "玻璃": "glass", "红": "red", "黄": "yellow", "蓝": "blue", "黑": "black", "白": "white", "绿": "green", "曲木": "bentwood",
      "锈": "rusty", "苔藓": "moss", "霉": "mould", "弯": "curved", "直线": "straight lines", "几何": "geometric", "圆": "round", "低": "low", "高": "tall"}


def collection_items():
    with open(os.path.join(ROOT, "data", "collection.json"), encoding="utf-8") as f:
        return json.load(f)


def describe(it):
    return f"{it.get('name', '')}, a {CAT_EN.get(it.get('category'), 'piece of furniture')} by {it.get('designer', '')}, {it.get('year', '')}, made of {it.get('material_en', '')}. {it.get('highlight_en', '')}"


def _feat(out):
    return out.pooler_output if hasattr(out, "pooler_output") else out


def embed_texts(texts):
    torch, model, proc, dev = CLIP["torch"], CLIP["model"], CLIP["proc"], CLIP["device"]
    with CLIP_LOCK, torch.inference_mode():
        inp = proc(text=texts, return_tensors="pt", padding=True, truncation=True, max_length=77)
        f = _feat(model.get_text_features(**{k: v.to(dev) for k, v in inp.items()}))
        f = f / f.norm(dim=-1, keepdim=True)
    return f.cpu().tolist()


def embed_images(paths):
    from PIL import Image
    torch, model, proc, dev = CLIP["torch"], CLIP["model"], CLIP["proc"], CLIP["device"]
    pics = []
    for p in paths:
        im = Image.open(p).convert("RGBA"); bg = Image.new("RGBA", im.size, (236, 230, 220, 255)); bg.alpha_composite(im); pics.append(bg.convert("RGB"))
    with CLIP_LOCK, torch.inference_mode():
        inp = proc(images=pics, return_tensors="pt")
        f = _feat(model.get_image_features(**{k: v.to(dev) for k, v in inp.items()}))
        f = f / f.norm(dim=-1, keepdim=True)
    return f.cpu().tolist()


def clip_save():
    with open(CLIP_CACHE, "w", encoding="utf-8") as f:
        json.dump({"img": CLIP_VEC["img"], "txt": CLIP_VEC["txt"], "txtsig": CLIP_VEC["txtsig"]}, f)


def clip_boot():
    try:
        import torch
        from transformers import CLIPModel, CLIPProcessor
        if not os.path.isdir(CLIP_DIR):
            raise FileNotFoundError("CLIP checkpoint not found: " + CLIP_DIR)
        dev = "mps" if torch.backends.mps.is_available() else "cpu"
        CLIP.update(torch=torch, device=dev, model=CLIPModel.from_pretrained(CLIP_DIR, local_files_only=True).to(dev).eval(),
                    proc=CLIPProcessor.from_pretrained(CLIP_DIR, local_files_only=True))
        if os.path.isfile(CLIP_CACHE):
            with open(CLIP_CACHE, encoding="utf-8") as f:
                CLIP_VEC.update(json.load(f))
        items = collection_items(); todo = [it for it in items if CLIP_VEC["txtsig"].get(it["id"]) != describe(it)]
        for i in range(0, len(todo), 32):
            batch = todo[i:i + 32]
            for it, v in zip(batch, embed_texts([describe(it) for it in batch])):
                CLIP_VEC["txt"][it["id"]] = v; CLIP_VEC["txtsig"][it["id"]] = describe(it)
        os.makedirs(THUMBS, exist_ok=True)
        disk = [it["id"] for it in items if it["id"] not in CLIP_VEC["img"] and os.path.isfile(os.path.join(THUMBS, it["id"] + ".png"))]
        for i in range(0, len(disk), 16):
            ids = disk[i:i + 16]
            for pid, v in zip(ids, embed_images([os.path.join(THUMBS, p + ".png") for p in ids])):
                CLIP_VEC["img"][pid] = v
        clip_save(); CLIP["phase"] = "ready"
    except Exception as e:
        CLIP.update(phase="error", error=f"{type(e).__name__}: {e}")


def clip_status():
    ids = [it["id"] for it in collection_items()]
    return {"phase": CLIP["phase"], "error": CLIP["error"], "device": CLIP["device"], "total": len(ids),
            "text": sum(1 for i in ids if i in CLIP_VEC["txt"]), "img": sum(1 for i in ids if i in CLIP_VEC["img"]),
            "missing_img": [i for i in ids if i not in CLIP_VEC["img"]] if CLIP["phase"] == "ready" else []}


def clip_search(q, k=24):
    import numpy as np
    t = q
    for zh, en in sorted(ZH.items(), key=lambda kv: -len(kv[0])):
        t = t.replace(zh, " " + en + " ")
    qv = np.array(embed_texts([t.strip() or q])[0], dtype="float32")
    ids = list(CLIP_VEC["txt"].keys())
    tx = np.array([CLIP_VEC["txt"][i] for i in ids], dtype="float32") @ qv
    im = np.array([CLIP_VEC["img"][i] if i in CLIP_VEC["img"] else [0.0] * len(qv) for i in ids], dtype="float32") @ qv
    has = np.array([i in CLIP_VEC["img"] for i in ids])
    z = lambda a, m: (a - a[m].mean()) / (a[m].std() + 1e-6) if m.any() else a * 0
    zt, zi = z(tx, np.ones(len(ids), bool)), z(im, has)
    score = np.where(has, 0.55 * zi + 0.45 * zt, zt)
    order = np.argsort(-score)[:k]
    return {"query": t.strip(), "results": [{"id": ids[j], "score": float(score[j]), "img": float(im[j]) if has[j] else None, "txt": float(tx[j])} for j in order]}


# ---------- photos of the real pieces: downloaded once, kept in data/photo_cache, served locally ----------
PHOTO_CACHE = os.path.join(ROOT, "data", "photo_cache")
IMG_EXT = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif", "image/avif": ".avif"}


def cached_image(url):
    import hashlib
    h = hashlib.sha1(url.encode("utf-8")).hexdigest()[:24]
    os.makedirs(PHOTO_CACHE, exist_ok=True)
    for ext, ct in ((".jpg", "image/jpeg"), (".png", "image/png"), (".webp", "image/webp"), (".gif", "image/gif"), (".avif", "image/avif")):
        path = os.path.join(PHOTO_CACHE, h + ext)
        if os.path.isfile(path):
            return path, ct
    tmp = os.path.join(PHOTO_CACHE, h + ".part")
    # curl uses the system certificates on macOS, which python.org builds of Python often lack
    out = subprocess.run(["curl", "-sL", "--max-time", "25", "-A", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
                          "-H", "Accept: image/avif,image/webp,image/*,*/*;q=0.8", "-o", tmp, "-w", "%{content_type}", url], capture_output=True, text=True, timeout=40)
    ct = (out.stdout or "").split(";")[0].strip().lower()
    if out.returncode != 0 or ct not in IMG_EXT or not os.path.isfile(tmp) or os.path.getsize(tmp) < 500:
        if os.path.isfile(tmp):
            os.remove(tmp)
        raise ValueError("could not download an image (%s)" % (ct or out.returncode))
    path = os.path.join(PHOTO_CACHE, h + IMG_EXT[ct])
    os.replace(tmp, path)
    return path, ct


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript",
                      ".glb": "model/gltf-binary", ".json": "application/json"}

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, fmt, *args):
        if "/api/" in str(args[0] if args else ""):
            return
        super().log_message(fmt, *args)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        if u.path in STORES:
            path = STORES[u.path]
            if not os.path.isfile(path):
                return self._json(200, {})
            with open(path, encoding="utf-8") as f:
                return self._json(200, json.load(f))
        if u.path == "/api/clip/status":
            return self._json(200, clip_status())
        if u.path == "/api/clip/search":
            q = parse_qs(u.query).get("q", [""])[0].strip()[:200]
            if CLIP["phase"] != "ready" or not q:
                return self._json(200, {"results": [], "phase": CLIP["phase"]})
            try:
                return self._json(200, clip_search(q))
            except Exception as e:
                return self._json(500, {"results": [], "error": str(e)})
        if u.path == "/api/img":
            url = parse_qs(u.query).get("u", [""])[0]
            if not re.match(r"https?://", url):
                return self._json(400, {"error": "bad url"})
            try:
                path, ct = cached_image(url)
            except Exception as e:
                return self._json(502, {"error": str(e)})
            with open(path, "rb") as f:
                body = f.read()
            self.send_response(200)
            self.send_header("Content-Type", ct)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(body)
            return
        if u.path == "/api/blender/status":
            return self._json(200, mcp_status())
        if u.path == "/api/models":
            os.makedirs(MODELS, exist_ok=True)
            ids = sorted(f[:-4] for f in os.listdir(MODELS) if re.fullmatch(r"M\d{3}\.glb", f))
            return self._json(200, ids)
        return super().do_GET()

    def do_POST(self):
        u = urlparse(self.path)
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length)
        if u.path in STORES:
            try:
                obj = json.loads(raw.decode("utf-8"))
            except Exception as e:
                return self._json(400, {"error": str(e)})
            path = STORES[u.path]
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                json.dump(obj, f, ensure_ascii=False, indent=1)
            return self._json(200, {"ok": True})
        if u.path == "/api/export":
            name = parse_qs(u.query).get("name", [""])[0]
            if not re.fullmatch(r"[\w\-. ]{1,120}\.(glb|stl|ply)", name):
                return self._json(400, {"error": "bad name"})
            folder = os.path.join(ROOT, "exports")
            os.makedirs(folder, exist_ok=True)
            with open(os.path.join(folder, name), "wb") as f:
                f.write(raw)
            return self._json(200, {"ok": True, "path": os.path.join(folder, name)})
        if u.path == "/api/clip/thumbs":
            try:
                req = json.loads(raw.decode("utf-8")); os.makedirs(THUMBS, exist_ok=True); saved = []
                for it in (req.get("items") or [])[:40]:
                    pid, url = str(it.get("id", "")), str(it.get("png", ""))
                    if not re.fullmatch(r"M\d{3}", pid) or not url.startswith("data:image/png;base64,"):
                        continue
                    path = os.path.join(THUMBS, pid + ".png")
                    with open(path, "wb") as f:
                        f.write(base64.b64decode(url.split(",", 1)[1]))
                    saved.append(pid)
                if saved and CLIP["phase"] == "ready":
                    for pid, v in zip(saved, embed_images([os.path.join(THUMBS, p + ".png") for p in saved])):
                        CLIP_VEC["img"][pid] = v
                    clip_save()
                return self._json(200, {"ok": True, "saved": len(saved)})
            except Exception as e:
                return self._json(500, {"ok": False, "error": str(e)})
        if u.path == "/api/blender":
            try:
                req = json.loads(raw.decode("utf-8"))
                kind = "scene" if req.get("kind") == "scene" else "piece"
                def exp(name):
                    if not name: return None
                    if not re.fullmatch(r"[\w\-. ]{1,120}\.(glb|ply)", name): raise ValueError("bad file name")
                    p = os.path.join(EXPORTS, name)
                    if not os.path.isfile(p): raise ValueError("file not found: " + name)
                    return p
                spec = {"kind": kind, "ply": exp(req.get("ply")), "glb": exp(req.get("glb"))}
                if kind == "piece":
                    pid = str(req.get("id", ""))
                    if not re.fullmatch(r"M\d{3}", pid): raise ValueError("bad id")
                    meta = req.get("meta") or {}
                    spec["id"] = pid
                    spec["meta"] = {k: meta.get(k) for k in ("name", "designer", "year", "hall", "days", "rain")}
                    spec["meta"]["aging"] = {k: int(v) for k, v in (meta.get("aging") or {}).items() if isinstance(v, (int, float))}
                out = send_to_blender(spec)
                return self._json(200, {"ok": True, "result": out.get("content")})
            except Exception as e:
                return self._json(502, {"ok": False, "error": str(e)})
        if u.path == "/api/model":
            mid = parse_qs(u.query).get("id", [""])[0]
            if not re.fullmatch(r"M\d{3}", mid) or raw[:4] != b"glTF":
                return self._json(400, {"error": "need ?id=M001 and a binary .glb"})
            os.makedirs(MODELS, exist_ok=True)
            with open(os.path.join(MODELS, mid + ".glb"), "wb") as f:
                f.write(raw)
            return self._json(200, {"ok": True})
        return self._json(404, {"error": "unknown"})

    def do_DELETE(self):
        u = urlparse(self.path)
        mid = parse_qs(u.query).get("id", [""])[0]
        if u.path == "/api/model" and re.fullmatch(r"M\d{3}", mid):
            p = os.path.join(MODELS, mid + ".glb")
            if os.path.isfile(p):
                os.remove(p)
            return self._json(200, {"ok": True})
        return self._json(404, {"error": "unknown"})


if __name__ == "__main__":
    os.makedirs(MODELS, exist_ok=True)
    url = f"http://localhost:{PORT}"
    print(f"\n  Bauhaus Furniture Museum →  {url}\n  Press Ctrl+C to stop.\n")
    try:
        webbrowser.open(url)
    except Exception:
        pass
    threading.Thread(target=clip_boot, daemon=True).start()  # loads CLIP in the background; the site works meanwhile
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
