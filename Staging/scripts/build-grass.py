#!/usr/bin/env python3
"""
Renders the lawn at the bottom of the Garden page (GrassFooter) as three layers that sway separately in the wind:
back (short, dense, deeper green), middle, and front (taller, fewer, brightest).

Real lawn grass (founder, 24 Dec 2026): thin flat blades folded along a paler midrib, so one half catches the sun
from the upper left and the other sits in its own shade; each bends more towards its fine tip, most leaning with the
breeze. Every blade has its own green (some bluer, some yellower, a few dry and straw-coloured). The roots sink into
deep shade between the blades and the tips glow where the sun shines through them. The far layers are a little bluer
and paler, and the near layers lay a soft dark veil over the feet of the grass behind them, so the three read as depth.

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
SEGS, STRIPS = 28, 8   # along and across each blade

# Per layer: blade count, height and width ranges (dp), lean, colours (root, body, tip; sRGB) and overall light.
LAYERS = {
    # Each layer's blades root across a band (bottom offsets in dp): far grass roots higher up the field. Far layers
    # are a little bluer and paler (air between), the near ones warmer and brighter.
    'back': dict(n=1500, h=(20, 42), w=(1.8, 3.0), bend=0.55, hue=(92, 112), sat=(0.38, 0.55), val=(0.42, 0.62), light=0.86, seed=11, band=(58, 124), turf=114, shade=None),
    'mid': dict(n=820, h=(28, 58), w=(2.1, 3.4), bend=0.7, hue=(84, 108), sat=(0.45, 0.66), val=(0.50, 0.73), light=0.95, seed=23, band=(18, 84), shade=(0, 70)),
    'front': dict(n=520, h=(36, 76), w=(2.4, 3.9), bend=0.85, hue=(78, 104), sat=(0.50, 0.72), val=(0.55, 0.80), light=1.0, seed=37, band=(-6, 42), shade=(0, 34)),
}
LIGHT = np.array([-0.45, -0.55, 0.70])        # sun from the upper left, a little in front
LIGHT = LIGHT / np.linalg.norm(LIGHT)
DEEP = np.array([18, 44, 24], np.float32)    # the dark between the blades, near the ground
GLOW = np.array([214, 226, 120], np.float32) # sun shining through a thin tip
DRY = np.array([176, 160, 92], np.float32)   # a straw-coloured blade here and there


def hsv(h, s, v):
    """sRGB 0-255 from hue in degrees, saturation and value 0-1."""
    c = v * s; x = c * (1 - abs((h / 60) % 2 - 1)); m = v - c
    r, g, b = [(c, x, 0), (x, c, 0), (0, c, x), (0, x, c), (x, 0, c), (c, 0, x)][int(h // 60) % 6]
    return np.array([r + m, g + m, b + m], np.float32) * 255


def blade(img, rng, x0, h, w, spec, base):
    """
    One grass blade from (x0, base) upwards, into img (BGRA at SS): a thin flat ribbon folded along its midrib (one
    half catches the sun, the other is in its own shade), bending more towards its tip as it leans, narrowing to a
    fine point. Dark where it meets the ground, lit through near the tip.
    """
    # Most blades lean the way the breeze goes (to the right), some the other way; long ones bend more.
    lean = rng.normal(0.18, 0.32)
    bend = rng.normal(0.35, 0.45) * spec['bend'] * (h / spec['h'][1])
    colour = hsv(rng.uniform(*spec['hue']), rng.uniform(*spec['sat']), rng.uniform(*spec['val']))
    if rng.random() < 0.04:
        colour = colour * 0.4 + DRY * 0.6 * rng.uniform(0.75, 1.0)
    # Walk the blade's spine: its angle from upright grows along it (a bend under its own weight and the wind).
    pts, x, y = [], x0, base
    step = h / SEGS
    for i in range(SEGS + 1):
        t = i / SEGS
        half = w / 2 * (1 - t) ** 0.75 * (1 - 0.15 * (1 - t) ** 8)  # broadest just above the root, then a long fine point
        pts.append((x, y, max(half, 0.02)))
        ang = float(np.clip(lean + bend * t ** 1.6, -1.1, 1.1))   # never curls over into a flag
        x += np.sin(ang) * step
        y -= np.cos(ang) * step * (1 - 0.15 * t)                     # the tip droops a little
    for i in range(SEGS):
        (xa, ya, ha), (xb, yb, hb) = pts[i], pts[i + 1]
        t = (i + 0.5) / SEGS
        dx, dy = xb - xa, yb - ya
        n = np.hypot(dx, dy) or 1
        nx, ny = -dy / n, dx / n
        occl = 0.28 + 0.72 * min(1.0, (t / 0.42)) ** 1.3             # roots sit deep in each other's shade
        body = colour + (GLOW - colour) * 0.32 * max(0.0, t - 0.55) / 0.45 * spec['light']
        for k in range(STRIPS):
            u0 = -1 + 2 * k / STRIPS
            u1 = -1 + 2 * (k + 1) / STRIPS
            um = (u0 + u1) / 2
            side = 1 if um > 0 else -1
            # The fold: each half faces a little to its own side.
            N = np.array([nx * side * 0.5, ny * side * 0.5, 1.0]); N /= np.linalg.norm(N)
            diff = max(0.0, float(N @ LIGHT))
            c = body * (0.5 + 0.62 * diff) * spec['light']
            if abs(um) < 1 / STRIPS + 1e-6:
                c = c * 1.08                                            # the paler midrib
            if abs(um) > 1 - 2 / STRIPS:
                c = c * 0.9                                             # the edges turn away
            c = DEEP + (c - DEEP) * occl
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
        shade = (DEEP * (0.8 + 0.35 * np.clip((ys - top) / 70, 0, 1))[:, None])
        img[..., 0] = np.repeat(np.clip(shade[:, 2:3], 0, 255), W * SS, axis=1).astype(np.uint8)
        img[..., 1] = np.repeat(np.clip(shade[:, 1:2], 0, 255), W * SS, axis=1).astype(np.uint8)
        img[..., 2] = np.repeat(np.clip(shade[:, 0:1], 0, 255), W * SS, axis=1).astype(np.uint8)
        img[..., 3] = np.repeat((a * 255)[:, None], W * SS, axis=1).astype(np.uint8)
    if spec.get('shade'):
        # The near grass shades what is behind its roots: a soft dark veil from the ground up to its root band, so the
        # far layer's feet sink into shadow instead of standing on the page.
        lo, hi = spec['shade']
        ys = np.arange(H * SS) / SS
        a = np.clip(((ys - (H - hi)) / max(1, hi - lo)), 0, 1) ** 1.4 * 0.55
        img[..., 0] = int(DEEP[2]); img[..., 1] = int(DEEP[1]); img[..., 2] = int(DEEP[0])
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
