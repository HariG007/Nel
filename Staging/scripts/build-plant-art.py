#!/usr/bin/env python3
"""
Per-plant illustrations (founder-supplied PNGs, Dec 2026) -> the app's two cuts.

    python3 scripts/build-plant-art.py radish=/path/radish.png coriander=/path/coriander.png
    python3 scripts/build-plant-art.py --lossless methi=/path/methi.png moong=/path/moong.png

Each PNG is cropped to the drawing (alpha above 8, which drops faint stray pixels), its saucer's foot kept on the
bottom edge like the sprout's, and saved as WebP at 900 px tall (plant pages and stages) and 240 px tall (cards and
lists). Quality 90 with full-quality alpha: visually the same as lossless (about 36 dB on the opaque pixels) at a
quarter of the size, so the art shows at once without a decode stall. Prints each file's width / height for
ART_BY_PLANT in src/lib/photos.ts. --lossless (founder, 27 Dec 2026: methi, moong) keeps every pixel of the cut exactly
(lossless WebP, about 4x the bytes): still local, so it shows at once with no network.
"""
import os, sys
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'mobile', 'assets', 'plants')

LOSSLESS = '--lossless' in sys.argv
for arg in [a for a in sys.argv[1:] if a != '--lossless']:
    key, path = arg.split('=', 1)
    im = Image.open(path)
    im = im.convert('RGBA')
    a = np.array(im)[:, :, 3]
    ys, xs = np.where(a > 8)
    cut = im.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
    for name, h in ((key, 900), (f'{key}-thumb', 240)):
        r = cut.resize((round(cut.width * h / cut.height), h), Image.LANCZOS)
        p = os.path.join(OUT, f'{name}.webp')
        if LOSSLESS:
            r.save(p, 'WEBP', lossless=True, quality=100, method=6, exact=False)
        else:
            r.save(p, 'WEBP', quality=90, method=6, alpha_quality=100)
        print(f'{name}.webp {r.width}x{r.height} {os.path.getsize(p) // 1024} KB')
    print(f'{key}: ratio {cut.width}/{cut.height} = {cut.width / cut.height:.4f}')
