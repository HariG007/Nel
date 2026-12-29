#!/usr/bin/env python3
"""
The streak campfire's flame as sprite sheets (founder, 27 Dec 2026: the clay three-flame shape, alive like real fire,
with sparks; not shapes stretched up and down). Renders scripts/fire/clay.c (a seamless loop) and packs the frames.

    python3 scripts/build-fire.py

Writes apps/mobile/assets/fire/:
  lit-s.webp, lit-l.webp   the burning fire: 48 frames, 8 x 6 grid, a 2 s loop at 24 fps
  low-s.webp, low-l.webp   the low flame of a streak waiting for today: 24 frames, 6 x 4 grid, a 1 s loop
  lit-still.webp, low-still.webp   one frame each, for Lite mode, Reduce Motion and calendar cells
  ember.webp   one glowing ember (a hot core in an orange halo) for the few that float free on their own clocks
`-s` frames are 84 px wide (a 36 pt pill at 3x, anything at 2x), `-l` frames 132 px (the 56 pt hero at 3x). A frame
covers x 8..56 and y -12..64 of StreakIcon's 64 box. Keep FIRE in src/ui/StreakIcon.tsx in step with these numbers.
No photos, no licences: everything is computed.
"""
import os, subprocess, sys
import numpy as np
import cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'apps', 'mobile', 'assets', 'fire')
BIN = '/tmp/nel-fire-clay'
SEED = {'lit': 7, 'low': 11}
SHEETS = [  # name, mode, frame width, frames, columns
    ('lit-s', 'lit', 84, 48, 8), ('lit-l', 'lit', 132, 48, 8),
    ('low-s', 'low', 84, 24, 6), ('low-l', 'low', 132, 24, 6),
]
STILL = {'lit': 0, 'low': 0}  # the frame used when nothing moves


def build():
    subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-o', BIN, os.path.join(HERE, 'fire', 'clay.c'), '-lm'], check=True)


def render(mode, w, n, sparks=True):
    h = round(76 * w / 48)
    env = dict(os.environ)
    if not sparks:
        env['FIRE_NO_SPARKS'] = '1'
    raw = subprocess.run([BIN, mode, str(w), str(n), str(SEED[mode])], check=True, capture_output=True, env=env).stdout
    return np.frombuffer(raw, np.uint8).reshape(n, h, w, 4)


def bloom(f, w):
    """A soft glow of the flame's own light around it (premultiplied, so the clear edges never darken)."""
    a = f[..., 3:4].astype(np.float32) / 255
    pre = f[..., :3].astype(np.float32) / 255 * a
    sigma = 2.2 * w / 48
    pb = cv2.GaussianBlur(pre, (0, 0), sigma)
    ab = cv2.GaussianBlur(a[..., 0], (0, 0), sigma)[..., None]
    pre2 = pre + pb * 0.32 * (1 - a)
    a2 = np.clip(a + ab * 0.22 * (1 - a), 0, 1)
    rgb = np.where(a2 > 1e-4, pre2 / np.maximum(a2, 1e-4), 0)
    return np.concatenate([np.clip(rgb, 0, 1) * 255, a2 * 255], -1).round().astype(np.uint8)


def save(img, path, q=88):
    Image.fromarray(img, 'RGBA').save(path, 'WEBP', quality=q, alpha_quality=92, method=6)
    return os.path.getsize(path) // 1024


def main():
    os.makedirs(OUT, exist_ok=True)
    build()
    for name, mode, w, n, cols in SHEETS:
        fr = render(mode, w, n)
        h = fr.shape[1]
        rows = (n + cols - 1) // cols
        sheet = np.zeros((rows * h, cols * w, 4), np.uint8)
        for i in range(n):
            r, c = divmod(i, cols)
            sheet[r * h:(r + 1) * h, c * w:(c + 1) * w] = bloom(fr[i], w)
        kb = save(sheet, os.path.join(OUT, f'{name}.webp'))
        print(f'{name}.webp {sheet.shape[1]}x{sheet.shape[0]} ({w}x{h} x {n}) {kb} KB')
        if name.endswith('-l'):
            # The still frame: the same flame, without sparks (render a frame's worth up to STILL and keep that one).
            calm = render(mode, w, n, sparks=False)
            kb = save(bloom(calm[STILL[mode]], w), os.path.join(OUT, f'{mode}-still.webp'), 90)
            print(f'{mode}-still.webp {w}x{h} {kb} KB')
    ember()


def ember():
    n = 48
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    d2 = ((x - n / 2 + 0.5) ** 2 + (y - n / 2 + 0.5) ** 2) / (n / 2) ** 2
    core = np.exp(-d2 / 0.03)
    halo = np.exp(-d2 / 0.22) * 0.5
    a = np.clip(core + halo, 0, 1)
    hot, warm = np.array([255, 248, 224], np.float32), np.array([255, 122, 28], np.float32)
    k = np.clip(core / np.maximum(a, 1e-4), 0, 1)[..., None]
    rgb = warm * (1 - k) + hot * k
    img = np.concatenate([rgb, a[..., None] * 255], -1).round().astype(np.uint8)
    kb = save(img, os.path.join(OUT, 'ember.webp'), 92)
    print(f'ember.webp {n}x{n} {kb} KB')


if __name__ == '__main__':
    sys.exit(main())
