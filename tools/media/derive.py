"""ASSET-IMPORT-01/02: decode founder photographs and write runtime derivatives. Called by import-assets.mjs; needs Pillow
(`python -m pip install --user pillow`; NOT the tools/bg-removal venv).

  python derive.py probe <jobs.json> <out.json>   jobs: [{"src"}]                       -> [{"src","ok","format","width","height","alpha","error"}]
  python derive.py make  <jobs.json> <out.json>   jobs: [{"src","full","thumb","alpha"[,"full_edge","thumb_edge"]}] -> [{"src","written","sizes"}]

Originals are only read. Width/height are after EXIF orientation (what a viewer sees). Derivatives: WebP, quality 80, long edge at most
FULL / THUMB px (never upscaled), aspect ratio kept, the ICC profile carried over, alpha kept only when it is visually meaningful (at least
0.1 % of pixels below 250). An existing output is skipped: output names carry the original's revision, so they can never be stale.
"""
import json
import os
import sys

from PIL import Image, ImageOps

FULL, THUMB, QUALITY = 1600, 480, 80
Image.MAX_IMAGE_PIXELS = 80_000_000


def meaningful_alpha(img):
    if img.mode not in ("RGBA", "LA", "PA") and not (img.mode == "P" and "transparency" in img.info):
        return False
    alpha = img.convert("RGBA").getchannel("A")
    low = sum(alpha.histogram()[:250])
    return low >= 0.001 * img.width * img.height


def opened(src):
    img = Image.open(src)
    fmt = img.format
    img.load()
    return ImageOps.exif_transpose(img), fmt


def probe(job):
    try:
        img, fmt = opened(job["src"])
        return {"src": job["src"], "ok": True, "format": (fmt or "").lower(), "width": img.width, "height": img.height, "alpha": meaningful_alpha(img)}
    except Exception as e:  # unreadable or truncated: reported, never fatal
        return {"src": job["src"], "ok": False, "error": f"{type(e).__name__}: {e}"[:200]}


def sizes(targets):
    out = []
    for path, _ in targets:
        with Image.open(path) as im:
            out.append([im.width, im.height])
    return out


def make(job):
    written = []
    # PROTO-PRESENTATION-001: optional per-job long edges (the Creator importer uses 640/1280 and 240/480); the result also reports each output's size.
    targets = [(job["full"], job.get("full_edge", FULL)), (job["thumb"], job.get("thumb_edge", THUMB))]
    if all(os.path.exists(path) for path, _ in targets):
        return {"src": job["src"], "written": written, "sizes": sizes(targets)}
    img, _ = opened(job["src"])
    icc = img.info.get("icc_profile")
    img = img.convert("RGBA" if job["alpha"] else "RGB")
    for path, edge in targets:
        if os.path.exists(path):
            continue
        out = img.copy()
        if max(out.size) > edge:
            out.thumbnail((edge, edge), Image.LANCZOS)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = path + ".tmp"
        out.save(tmp, "WEBP", quality=QUALITY, method=4, **({"icc_profile": icc} if icc else {}))
        os.replace(tmp, path)
        written.append(path)
    return {"src": job["src"], "written": written, "sizes": sizes(targets)}


if __name__ == "__main__":
    mode, jobs_path, out_path = sys.argv[1:4]
    with open(jobs_path, encoding="utf-8") as f:
        jobs = json.load(f)
    run = probe if mode == "probe" else make
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump([run(j) for j in jobs], f)
