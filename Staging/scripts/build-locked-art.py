#!/usr/bin/env python3
"""
The locked look of each plant illustration (founder, 24 Dec 2026): the art softly blurred, on a canvas padded by
PAD of its height on every side so the blur fades out instead of stopping at a hard edge. Pre-rendered once, so a
locked plant costs one small image and no blur on the phone.

    python3 scripts/build-locked-art.py

Reads apps/mobile/assets/plants/{sprout,radish,coriander,methi,moong}.webp, writes *-locked.webp (360 px of art height). Keep
LOCKED_PAD in src/lib/photos.ts in step with PAD.
"""
import os
import numpy as np
from PIL import Image, ImageFilter

PAD = 0.12
H = 360
BLUR = 7
DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'apps', 'mobile', 'assets', 'plants')

for key in ('sprout', 'radish', 'coriander', 'methi', 'moong'):
    im = Image.open(os.path.join(DIR, f'{key}.webp')).convert('RGBA')
    im = im.resize((round(im.width * H / im.height), H), Image.LANCZOS)
    p = round(H * PAD)
    canvas = Image.new('RGBA', (im.width + 2 * p, H + 2 * p), (0, 0, 0, 0))
    canvas.alpha_composite(im, (p, p))
    # Blur premultiplied, so the clear canvas never darkens the edges.
    arr = np.asarray(canvas).astype(np.float32) / 255.0
    rgb, al = arr[..., :3] * arr[..., 3:4], arr[..., 3:4]
    def blur(x):
        img = Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8).squeeze())
        return np.asarray(img.filter(ImageFilter.GaussianBlur(BLUR))).astype(np.float32) / 255.0
    rgb_b = np.stack([blur(rgb[..., i]) for i in range(3)], -1)
    al_b = blur(al[..., 0])[..., None]
    out = np.where(al_b > 1e-4, rgb_b / np.maximum(al_b, 1e-4), 0)
    res = np.concatenate([np.clip(out, 0, 1), al_b], -1)
    img = Image.fromarray((res * 255 + 0.5).astype(np.uint8), 'RGBA')
    path = os.path.join(DIR, f'{key}-locked.webp')
    img.save(path, 'WEBP', quality=82, method=6, alpha_quality=90)
    print(f'{key}-locked.webp {img.width}x{img.height} {os.path.getsize(path) // 1024} KB')
