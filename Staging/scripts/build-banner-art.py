#!/usr/bin/env python3
"""
The Garden banners' illustrations (founder, 24 Dec 2026): 3D clay renders the founder supplied (a camera, two speech
bubbles, a 1-2-3 podium), as SVGs that wrap a PNG. This pulls the picture out, crops it to the drawing and tunes it to
its banner, then writes a small WebP, 480 px tall (3x of the tallest box a banner gives it):

- camera (Daily snap, on the ink banner): its deepest blacks lifted a little, so the body reads as charcoal on black;
- bubbles (Ask a farmer, on the clay banner): whites and greys warmed to cream, to sit with the brown;
- podium (Leaderboards, on the green banner): colour calmed by 12%, so it does not shout over the words.

    python3 scripts/build-banner-art.py camera.svg bubbles.svg podium.svg

Writes apps/mobile/assets/garden/banner-{camera,bubbles,podium}.webp. Keep BANNER_ART in src/lib/photos.ts in step
with the sizes it prints.
"""
import base64, io, os, re, sys
import numpy as np
from PIL import Image, ImageEnhance

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'mobile', 'assets', 'garden')
TALL = 480


def picture(path):
    s = open(path, encoding='utf-8').read()
    m = re.search(r'href="data:image/(?:png|jpeg|webp);base64,([^"]+)"', s)
    if not m:
        sys.exit(f'{path}: no embedded picture')
    im = Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert('RGBA')
    box = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    return im.crop(box)


def lift_blacks(im):
    a = np.asarray(im).astype(np.float32) / 255
    rgb = a[..., :3]
    rgb = np.clip(rgb + 0.16 * (1 - rgb.mean(-1, keepdims=True)) ** 3, 0, 1)
    return Image.fromarray((np.dstack([rgb, a[..., 3:]]) * 255).astype(np.uint8), 'RGBA')


def warm(im):
    a = np.asarray(im).astype(np.float32) / 255
    rgb = a[..., :3]
    lum = rgb.mean(-1, keepdims=True)
    rgb = np.clip(rgb * (np.array([1.0, 0.965, 0.90]) * lum + (1 - lum)), 0, 1)
    return Image.fromarray((np.dstack([rgb, a[..., 3:]]) * 255).astype(np.uint8), 'RGBA')


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    tune = {'camera': lift_blacks, 'bubbles': warm, 'podium': lambda im: ImageEnhance.Color(im).enhance(0.88)}
    for name, path in zip(('camera', 'bubbles', 'podium'), sys.argv[1:]):
        im = tune[name](picture(path))
        im = im.resize((round(im.width * TALL / im.height), TALL), Image.LANCZOS)
        out = os.path.join(OUT, f'banner-{name}.webp')
        im.save(out, 'WEBP', quality=86, method=6)
        print(out, im.size, os.path.getsize(out), 'bytes')


if __name__ == '__main__':
    main()
