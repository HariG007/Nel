#!/usr/bin/env python3
"""
Renders the lawn at the bottom of the Garden page (GrassFooter) as three layers that sway separately in the wind:
back (short, dense, darker and a little hazy, far away), middle, and front (taller, fewer, brighter).

Procedural (no photos, no licences). Each blade is a tapered, curved strip drawn in short segments: darker at the
root, lighter to the tip, lit from the left (its left half brighter than its right) with a fine midrib highlight.
Blades lean and bend a little at random, some fold over near the tip, and their bases run below the image so the
lawn has no bottom edge.

    python3 scripts/build-grass.py

Writes apps/mobile/assets/garden/grass-{back,mid,front}{,@2x,@3x}.webp. Keep GRASS in
apps/mobile/src/ui/GrassFooter.tsx in step with W and H.
"""
import os
import numpy as np
import cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'apps', 'mobile', 'assets', 'garden')
S = 3
W, H = 440, 96    # dp; wide enough for large phones, anchored at the bottom left

# Root, middle and tip colours per layer (sRGB 0..255): far grass is darker and hazier, near grass brighter.
LAYERS = {
    'back': dict(n=520, h=(22, 44), w=(1.8, 2.8), lean=0.16, root=(38, 92, 52), mid=(70, 132, 74), tip=(140, 182, 116), haze=0.1),
    'mid': dict(n=340, h=(30, 60), w=(2.1, 3.2), lean=0.2, root=(30, 98, 48), mid=(62, 146, 66), tip=(160, 206, 110), haze=0.08),
    'front': dict(n=150, h=(38, 76), w=(2.4, 3.8), lean=0.24, root=(26, 104, 46), mid=(66, 160, 66), tip=(178, 220, 116), haze=0.0),
}
HAZE = np.array([225, 230, 215], np.float32)   # the page's soft light, mixed into far blades


def lerp(a, b, t):
    return a + (b - a) * t


def blade(img, rng, x0, base_y, h, w, lean, cols, haze):
    root, mid, tip = (np.array(c, np.float32) for c in cols)
    lean_dir = rng.normal(0, lean)
    fold = False
    segs = 9
    pts = []
    for i in range(segs + 1):
        t = i / segs
        # Bend: grows with height; a folding blade curls over near its tip.
        bend = lean_dir * h * t ** 1.7
        if fold and t > 0.65:
            bend += np.sign(lean_dir or 1) * h * 0.35 * (t - 0.65) ** 1.5
        x = x0 + bend
        y = base_y - h * t * (1 - (0.18 * (t - 0.65) if fold and t > 0.65 else 0))
        half = w * (1 - t) ** 0.85 * (1 + 0.15 * np.sin(t * 3)) / 2
        pts.append((x, y, max(half, 0.05)))
    for i in range(segs):
        (xa, ya, ha), (xb, yb, hb) = pts[i], pts[i + 1]
        t = (i + 0.5) / segs
        col = lerp(root, mid, min(1, t * 2)) if t < 0.5 else lerp(mid, tip, (t - 0.5) * 2)
        col = lerp(col, HAZE, haze)
        # Direction along the blade, and its normal, for the two halves.
        dx, dy = xb - xa, yb - ya
        n = np.hypot(dx, dy) or 1
        nx, ny = -dy / n, dx / n
        left = [(xa - nx * ha, ya - ny * ha), (xb - nx * hb, yb - ny * hb), (xb, yb), (xa, ya)]
        right = [(xa, ya), (xb, yb), (xb + nx * hb, yb + ny * hb), (xa + nx * ha, ya + ny * ha)]
        lit = np.clip(col * 1.12 + 6, 0, 255)
        shade = col * 0.82
        for poly, c in ((left, lit), (right, shade)):
            p = (np.array(poly) * S * 16).astype(np.int32)
            cv2.fillConvexPoly(img, p, (int(c[2]), int(c[1]), int(c[0]), 255), lineType=cv2.LINE_AA, shift=4)


def render(name, spec, seed):
    rng = np.random.default_rng(seed)
    img = np.zeros((H * S, W * S, 4), np.uint8)
    blades = []
    for _ in range(spec['n']):
        x0 = rng.uniform(-6, W + 6)
        h = rng.uniform(*spec['h']) * (0.75 + 0.25 * (0.5 + 0.5 * np.sin(x0 / 37 + seed)))   # clumps of taller grass
        w = rng.uniform(*spec['w'])
        blades.append((h, x0, w, int(rng.integers(1 << 30))))
    if name == 'back':
        # A dense band of short blades at the roots, so the lawn never shows the page through at its foot.
        for _ in range(700):
            blades.append((rng.uniform(6, 16), rng.uniform(-4, W + 4), rng.uniform(1.8, 2.8), int(rng.integers(1 << 30))))
    blades.sort()   # short ones first, so taller blades overlap them
    for h, x0, w, own in blades:
        # The app repeats each layer across wide screens: a blade near one edge is drawn again, identically, past the
        # other, so the tiles meet without a seam.
        for dx in ((-W, 0, W) if x0 < 40 or x0 > W - 40 else (0,)):
            blade(img, np.random.default_rng(own), x0 + dx, H + 4, h, w, spec['lean'], (spec['root'], spec['mid'], spec['tip']), spec['haze'])
    # The roots fade out over the lowest fifth, so the lawn rises softly from behind the floating tab bar.
    ramp = np.clip((H * S - np.arange(H * S)) / (H * S * 0.2), 0, 1)
    ramp = (ramp * ramp * (3 - 2 * ramp))[:, None]
    img[..., 3] = (img[..., 3] * ramp).astype(np.uint8)
    return img


def save(name, bgra):
    os.makedirs(OUT, exist_ok=True)
    rgba = cv2.cvtColor(bgra, cv2.COLOR_BGRA2RGBA)
    for scale, suffix in ((3, '@3x'), (2, '@2x'), (1, '')):
        im = rgba if scale == S else cv2.resize(rgba, (W * scale, H * scale), interpolation=cv2.INTER_AREA)
        Image.fromarray(im, 'RGBA').save(os.path.join(OUT, f'grass-{name}{suffix}.webp'), 'WEBP', quality=80, method=6)


if __name__ == '__main__':
    for i, (name, spec) in enumerate(LAYERS.items()):
        save(name, render(name, spec, 7 + i * 13))
    print('grass written to', os.path.normpath(OUT))
