#!/usr/bin/env python3
"""Pick the best Google Maps photos for a demo site, without spending model tokens.

Usage: python3 pick_photos.py <out_dir> <photo_id> [<photo_id> ...]
  photo_id = "gps-cs-s/ANWiy..." or "p/AF1Qip..." (as printed by maps_photos.py)

Downloads each photo, scores it with cheap image statistics and writes:
  <out_dir>/cand_NN.jpg   top candidates (max 1600px, JPEG)
  <out_dir>/sheet.jpg     one small numbered contact sheet of the candidates
  stdout: JSON list of candidates, best first, with score and flags

Scoring (higher = better):
  - resolution (short side), sharpness (edge energy), colourfulness, mid exposure
  - penalties: tiny images, near-duplicates (dHash), flat graphics/posters/logos
    (few distinct colours or large flat areas), extreme aspect ratios
Logo-like images are kept aside with flag "logo" so the site can use one as logo.
"""
import io, json, os, sys, urllib.request
from PIL import Image, ImageFilter, ImageStat, ImageDraw

def fetch(pid):
    url = f"https://lh3.googleusercontent.com/{pid}=w1600"
    with urllib.request.urlopen(url, timeout=30) as r:
        return Image.open(io.BytesIO(r.read())).convert("RGB")

def dhash(im, n=8):
    g = im.convert("L").resize((n + 1, n))
    px = list(g.getdata())
    return sum(1 << i for i in range(n * n) if px[(i // n) * (n + 1) + i % n] > px[(i // n) * (n + 1) + i % n + 1])

def stats(im):
    s = im.copy(); s.thumbnail((320, 320))
    g = s.convert("L")
    sharp = ImageStat.Stat(g.filter(ImageFilter.FIND_EDGES)).stddev[0]
    r, gg, b = [list(c.getdata()) for c in s.split()]
    rg = [abs(x - y) for x, y in zip(r, gg)]
    yb = [abs((x + y) / 2 - z) for x, y, z in zip(r, gg, b)]
    mean = lambda a: sum(a) / len(a)
    colorful = mean(rg) + mean(yb)
    bright = ImageStat.Stat(g).mean[0]
    q = s.quantize(32)
    hist = sorted(q.histogram(), reverse=True)
    flat = sum(hist[:3]) / sum(hist)          # share of the 3 dominant colours
    ncol = len([h for h in hist if h > 0])
    return sharp, colorful, bright, flat, ncol

def main():
    out, ids = sys.argv[1], sys.argv[2:]
    os.makedirs(out, exist_ok=True)
    rows, seen = [], []
    for pid in ids:
        try:
            im = fetch(pid)
        except Exception:
            continue
        w, h = im.size
        sharp, col, bri, flat, ncol = stats(im)
        hsh = dhash(im)
        dup = any(bin(hsh ^ o).count("1") <= 6 for o in seen)
        seen.append(hsh)
        logo = flat > 0.62 or ncol < 14
        ar = max(w, h) / min(w, h)
        score = (min(min(w, h), 1200) / 1200) * 30 + min(sharp, 60) / 60 * 30 + min(col, 80) / 80 * 20 \
            + (20 - abs(bri - 125) / 125 * 20)
        if min(w, h) < 500: score -= 25
        if ar > 2.2: score -= 15
        if dup: score -= 40
        if logo: score -= 30
        rows.append({"id": pid, "w": w, "h": h, "score": round(score, 1), "dup": dup, "logo": logo, "im": im})
    rows.sort(key=lambda r: r["score"], reverse=True)
    best = [r for r in rows if not r["dup"]][:12]
    W, H = 300, 225
    sheet = Image.new("RGB", (W * 4, H * ((len(best) + 3) // 4)), "white")
    d = ImageDraw.Draw(sheet)
    for i, r in enumerate(best):
        im = r.pop("im"); im.thumbnail((1600, 1600))
        im.save(f"{out}/cand_{i:02d}.jpg", quality=85)
        t = im.copy(); t.thumbnail((W, H - 4))
        x, y = (i % 4) * W, (i // 4) * H
        sheet.paste(t, (x, y)); d.rectangle([x, y, x + 34, y + 18], fill="black")
        d.text((x + 4, y + 3), f"{i}{'L' if r['logo'] else ''}", fill="white")
        r["file"] = f"cand_{i:02d}.jpg"
    sheet.save(f"{out}/sheet.jpg", quality=70)
    for r in rows: r.pop("im", None)
    print(json.dumps(best, ensure_ascii=False))

if __name__ == "__main__":
    main()
