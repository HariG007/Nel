#!/usr/bin/env python3
"""
Renders the lawn at the bottom of the Garden page (GrassFooter) as three layers that sway separately in the wind:
back (short, dense, deeper green), middle, and front (taller, fewer, brightest).

Clay style, to sit beside the app's 3D plant art: every blade is a soft, rounded ribbon shaded as a little cylinder
(light from the upper left and front), so it has a lit side, a shaded side and a broad satin shine down its length.
Colour runs from a deep, occluded green at the root through a saturated leaf green to a sunny yellow-green tip.
The far layers are deeper and darker, so the three read as depth without any cast shadow on the page.

Procedural (no photos, no licences). Drawn at 6x without antialiasing, then filtered down, so the strips that make
up a blade never show seams. The layers tile sideways without a seam. The lawn is a whole field: it runs from the
screen's foot (behind and under the floating tab bar) up to the tips, far rows rooted higher than near ones.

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
SS = 6                # internal scale (pixels per dp)
W, H = 440, 210       # dp; wide enough for large phones, anchored at the screen's bottom left
SEGS, STRIPS = 18, 12  # along and across each blade

# Per layer: blade count, height and width ranges (dp), lean, colours (root, body, tip; sRGB) and overall light.
LAYERS = {
    # Each layer's blades root across a band (bottom offsets in dp): far grass roots higher up the field.
    'back': dict(n=560, h=(22, 44), w=(3.0, 4.6), lean=0.2, root=(30, 84, 50), body=(72, 142, 82), tip=(156, 200, 116), light=0.96, seed=11, band=(60, 122), turf=96),
    'mid': dict(n=440, h=(30, 60), w=(3.4, 5.0), lean=0.26, root=(18, 80, 42), body=(50, 152, 70), tip=(146, 206, 92), light=0.92, seed=23, band=(20, 82)),
    'front': dict(n=300, h=(38, 78), w=(3.8, 5.6), lean=0.3, root=(20, 92, 46), body=(58, 168, 76), tip=(170, 222, 104), light=1.0, seed=37, band=(-4, 42)),
}
LIGHT = np.array([-0.5, -0.25, 0.83])
LIGHT = LIGHT / np.linalg.norm(LIGHT)
HALF = LIGHT + np.array([0.0, 0.0, 1.0])
HALF = HALF / np.linalg.norm(HALF)
SHINE = np.array([250, 255, 228], np.float32)


def colour_at(spec, t):
    root, body, tip = (np.array(spec[k], np.float32) for k in ('root', 'body', 'tip'))
    if t < 0.45:
        c = root + (body - root) * (t / 0.45) ** 0.8
    else:
        c = body + (tip - body) * ((t - 0.45) / 0.55) ** 1.2
    return c


def blade(img, rng, x0, h, w, spec, base):
    """One rounded, shaded blade from (x0, base) upwards, into img (BGRA at SS)."""
    lean = rng.normal(0, spec['lean'])
    sway = rng.uniform(-0.08, 0.08)
    # Each blade its own green: a touch warmer or cooler, a touch lighter or deeper.
    tint = np.array([rng.uniform(-14, 14), rng.uniform(-8, 8), rng.uniform(-10, 6)], np.float32) + rng.uniform(-8, 8)
    pts = []
    for i in range(SEGS + 1):
        t = i / SEGS
        x = x0 + lean * h * t ** 1.8 + sway * h * np.sin(t * np.pi)
        y = base - h * t
        # A ribbon that narrows to a soft, rounded point.
        half = w / 2 * (1 - t ** 2.2) ** 0.6
        pts.append((x, y, max(half, 0.06)))
    for i in range(SEGS):
        (xa, ya, ha), (xb, yb, hb) = pts[i], pts[i + 1]
        t = (i + 0.5) / SEGS
        dx, dy = xb - xa, yb - ya
        n = np.hypot(dx, dy) or 1
        nx, ny = -dy / n, dx / n            # the blade's screen normal (points to its right)
        base = np.clip(colour_at(spec, t) + tint, 0, 255)
        occl = 0.55 + 0.45 * min(1, t / 0.3)  # roots sit in each other's shade
        for k in range(STRIPS):
            u0 = -1 + 2 * k / STRIPS
            u1 = -1 + 2 * (k + 1) / STRIPS
            um = (u0 + u1) / 2
            # Cylinder normal across the blade, in screen space plus depth.
            cz = np.sqrt(max(0.0, 1 - um * um))
            N = np.array([nx * um, ny * um, cz])
            diff = max(0.0, float(N @ LIGHT))
            spec_k = max(0.0, float(N @ HALF)) ** 14 * (0.25 + 0.55 * t)   # satin shine, stronger up the blade
            c = base * (0.42 + 0.7 * diff) * occl * spec['light']
            c = c + (SHINE - c) * min(0.75, spec_k * 0.9)
            c = np.clip(c, 0, 255)
            quad = [
                (xa + nx * ha * u0, ya + ny * ha * u0),
                (xb + nx * hb * u0, yb + ny * hb * u0),
                (xb + nx * hb * u1, yb + ny * hb * u1),
                (xa + nx * ha * u1, ya + ny * ha * u1),
            ]
            p = np.round(np.array(quad) * SS).astype(np.int32)
            cv2.fillConvexPoly(img, p, (int(c[2]), int(c[1]), int(c[0]), 255), lineType=cv2.LINE_8)


def render(name, spec):
    rng = np.random.default_rng(spec['seed'])
    img = np.zeros((H * SS, W * SS, 4), np.uint8)
    blades = []
    for _ in range(spec['n']):
        x0 = rng.uniform(-4, W + 4)
        # Taller clumps here and there, so the edge is never a flat hedge.
        h = rng.uniform(*spec['h']) * (0.78 + 0.22 * (0.5 + 0.5 * np.sin(x0 / 29 + spec['seed'])))
        base = H - rng.uniform(*spec['band'])
        blades.append((base, h, x0, rng.uniform(*spec['w']), int(rng.integers(1 << 30))))
    blades.sort()   # far (higher) roots first, then short before tall, so nearer blades overlap them
    if spec.get('turf'):
        # The ground under the far grass: a deep green field from the screen's foot up to where the blades take over,
        # its top edge soft, so the page never shows between the roots.
        top = H - spec['turf']
        ys = np.arange(H * SS) / SS
        a = np.clip((ys - top) / 22, 0, 1)
        a = a * a * (3 - 2 * a)
        root = np.array(spec['root'], np.float32)
        shade = (root * (0.75 + 0.25 * np.clip((ys - top) / 60, 0, 1))[:, None])
        img[..., 0] = np.repeat(np.clip(shade[:, 2:3], 0, 255), W * SS, axis=1).astype(np.uint8)
        img[..., 1] = np.repeat(np.clip(shade[:, 1:2], 0, 255), W * SS, axis=1).astype(np.uint8)
        img[..., 2] = np.repeat(np.clip(shade[:, 0:1], 0, 255), W * SS, axis=1).astype(np.uint8)
        img[..., 3] = np.repeat((a * 255)[:, None], W * SS, axis=1).astype(np.uint8)
    for base, h, x0, w, own in blades:
        # The app repeats each layer across wide screens: a blade near one edge is drawn again, identically, past the
        # other, so the tiles meet without a seam.
        for dx in ((-W, 0, W) if x0 < 40 or x0 > W - 40 else (0,)):
            blade(img, np.random.default_rng(own), x0 + dx, h, w, spec, base)
    return img


def save(name, bgra):
    os.makedirs(OUT, exist_ok=True)
    # Premultiply before filtering down, so transparent pixels never bleed dark fringes into the edges.
    f = bgra.astype(np.float32)
    f[..., :3] *= f[..., 3:4] / 255
    for scale, suffix in ((3, '@3x'), (2, '@2x'), (1, '')):
        small = cv2.resize(f, (W * scale, H * scale), interpolation=cv2.INTER_AREA)
        al = small[..., 3:4]
        rgb = np.where(al > 0, small[..., :3] * 255 / np.maximum(al, 1e-4), 0)
        im = np.dstack([np.clip(rgb, 0, 255), al]).astype(np.uint8)
        rgba = cv2.cvtColor(im, cv2.COLOR_BGRA2RGBA)
        Image.fromarray(rgba, 'RGBA').save(os.path.join(OUT, f'grass-{name}{suffix}.webp'), 'WEBP', quality=82, method=6)


if __name__ == '__main__':
    for name, spec in LAYERS.items():
        save(name, render(name, spec))
    print('grass written to', os.path.abspath(OUT))
