#!/usr/bin/env python3
"""
Renders the climb screen's brick staircase (founder's picks, 1 Jan 2027: the podium's steps in red brick, a vine, a
pin): six brick steps rising left to right, the plinth they stand on and three medallions (green for a level reached,
gold for yours, silver for the ones ahead). The app lays them out from the geometry written next to them.

Everything is procedural (no photos, no licences), with the podium's lighting and medallions (scripts/build-podium.py):
bricks laid in stretcher bond whose courses line up across the steps; each brick has its own fired tone, grain and
a softly rounded edge lit from the top left, sunk a little into lighter mortar; a faint glaze sheen; a rounded block
edge; a coping of bricks on edge across each step's top, in perspective toward the middle; contact and floor shadows.
Level numbers are drawn by the app on top of the medallions.

    python3 scripts/build-climb.py

Writes apps/mobile/assets/climb/{step-0..5,plinth,medal-done,medal-now,medal-ahead}{,@2x,@3x}.webp and
apps/mobile/src/ui/climbGeometry.ts. Re-run after changing a dimension below.
"""
import importlib.util
import json
import os
import re
import numpy as np
import cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('podium', os.path.join(HERE, 'build-podium.py'))
pod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pod)
OUT = os.path.join(HERE, '..', 'apps', 'mobile', 'assets', 'climb')
S = pod.S
ss = pod.smoothstep

# ── Geometry (dp) ────────────────────────────────────────────────────────────────────────────────────────────
N = 6                                   # steps drawn at once
OV = 8                                  # plinth overhang each side
BW = 57                                 # one step's width
W = N * BW + 2 * OV                     # 358
FRONT = [80 + i * 72 for i in range(N)] # front heights, lowest to tallest
TOP = 14                                # visible depth of each step's top
MEDAL_R = 12
MEDAL_Y = 20                            # medallion centre below the front's top edge
PL_TOP, PL_FRONT, PL_SHADOW = 4, 14, 12 # the plinth's visible front strip of its top, its front, its floor shadow
VP_Y = -300                             # vanishing point above the tallest step's top (perspective of the tops)
BRICK_H, BRICK_W, MORTAR = 9, 24, 1.3   # a course, a brick, the joint
STAND = TOP + FRONT[-1]                 # where the steps meet the plinth, from the image top

METAL = {'done': (0.18, 0.74, 0.42), 'now': (0.93, 0.72, 0.27), 'ahead': (0.84, 0.85, 0.86)}
LIGHT = pod.LIGHT


def n01(x):
    return (x - x.min()) / (x.max() - x.min() + 1e-6)


def bricks(h, w, gx0, gy0, seed, coping=False):
    """Fired red brick in stretcher bond, in global coordinates (gx0, gy0 in px) so courses line up across steps.
    coping: bricks on edge seen from above (joints across the step only)."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    gx, gy = x + gx0, y + gy0
    bh, bw, m = BRICK_H * S, BRICK_W * S, MORTAR * S
    if coping:
        bw2 = 8 * S
        col_i = np.floor(gx / bw2).astype(np.int64)
        u = gx - col_i * bw2
        dist = np.minimum(u, bw2 - u)                        # distance to the nearest joint (across only)
        cell = col_i
        du, dv = (u - bw2 / 2) / (bw2 / 2), np.zeros_like(u)
    else:
        row = np.floor(gy / bh).astype(np.int64)
        off = (row % 2) * (bw / 2)
        col_i = np.floor((gx + off) / bw).astype(np.int64)
        u = gx + off - col_i * bw
        v = gy - row * bh
        dist = np.minimum(np.minimum(u, bw - u), np.minimum(v, bh - v))
        cell = row * 997 + col_i
        du, dv = (u - bw / 2) / (bw / 2), (v - bh / 2) / (bh / 2)
    # Each brick its own fired tone: red to brown-red, a few darker "clinkers".
    key = (cell * 2654435761) % 1000003
    tone = ((key % 1000) / 1000.0).astype(np.float32)
    dark = ((key // 1000) % 9 == 0).astype(np.float32)
    base = np.stack([0.70 - 0.10 * tone - 0.14 * dark, 0.34 - 0.05 * tone - 0.08 * dark, 0.24 - 0.03 * tone - 0.05 * dark], -1)
    grain = n01(pod.fbm(h, w, rng, 6 * S, 4))[..., None]
    speck = (rng.random((h, w)) < 0.004).astype(np.float32)
    speck = cv2.GaussianBlur(speck, (0, 0), 0.7)[..., None]
    col = base * (0.90 + 0.18 * grain) * (1 - 0.35 * speck)
    # A softly rounded brick edge, lit from the top left; the joint sits back in the shade.
    e = 1.6 * S
    t = np.clip((dist - m / 2) / e, 0, 1)
    slope = (1 - t) ** 1.6 * 1.4
    nx = -np.sign(du) * slope * (np.abs(du) >= np.abs(dv))
    ny = -np.sign(dv) * slope * (np.abs(dv) > np.abs(du))
    diff, spec_ = pod.lambert(-nx, -ny, np.ones_like(t))
    lit = 0.78 + 0.34 * diff
    glaze = spec_ * 0.16 + np.exp(-((t - 0.25) / 0.25) ** 2) * 0.02  # a faint fired glaze on the rounded edge
    joint = dist < m / 2
    mortar = np.array([0.84, 0.80, 0.74], np.float32) * (0.92 + 0.10 * grain)
    ao = 1 - 0.30 * np.exp(-np.clip(dist, 0, None) / (0.9 * S))   # mortar darkens where it meets the brick
    out = np.where(joint[..., None], mortar * ao[..., None], col * lit[..., None] + glaze[..., None])
    return np.clip(out, 0, 1)


def block_front(w, h, gx0, gy0, seed):
    tex = bricks(h, w, gx0, gy0, seed)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    b = 2.6 * S
    d = np.stack([y, h - 1 - y, x, w - 1 - x]); side = np.argmin(d, 0); dm = np.min(d, 0)
    t = np.clip(dm / b, 0, 1); slope = (1 - t) ** 1.5 * 2.0
    ix = np.select([side == 2, side == 3], [1.0, -1.0], 0.0); iy = np.select([side == 0, side == 1], [1.0, -1.0], 0.0)
    diff, spec_ = pod.lambert(-slope * ix, -slope * iy, np.ones_like(t))
    shade = np.where(dm < b, 0.72 + 0.42 * diff, 1.0) * (1.03 - 0.10 * (y / h)) * (1 - 0.32 * np.exp(-(h - 1 - y) / (6 * S)))
    out = tex * shade[..., None] + (spec_ * 0.12 * (dm < b))[..., None]
    sheen = np.exp(-(((x - 0.3 * w) - 0.35 * (y - 0.08 * h)) / (0.22 * w)) ** 2) * 0.045   # a soft glaze sheen
    out += sheen[..., None]
    out *= (1 - np.exp(-np.minimum(x, w - 1 - x) / (0.8 * S)) * 0.30)[..., None]          # a fine line where steps meet
    pod.METAL = {0: METAL['ahead']}; pod.MEDAL_R = MEDAL_R
    pod.medallion(out, 0, w / 2, MEDAL_Y * S)                                              # the socket (the app lays the medal on it)
    return np.clip(out, 0, 1)


def top_face(w, hpx, x0g, ytop_g, seed, depth=TOP):
    d = depth * S
    tex = bricks(hpx, w, x0g, 0, seed, coping=True)
    vpx, vpy = W * S / 2, VP_Y * S
    k = d / (ytop_g - vpy)
    y, x = np.mgrid[0:hpx, 0:w].astype(np.float32)
    f = (hpx - 1 - y) / max(1, d)
    gx = x + x0g
    left = x0g + (vpx - x0g) * k * f
    right = x0g + w + (vpx - (x0g + w)) * k * f
    a = ss(left - 0.7, left + 0.7, gx) * ss(right + 0.7, right - 0.7, gx) * (f <= 1.0)
    rgb = tex * (1.14 - 0.22 * f)[..., None] + (np.exp(-(hpx - 1 - y) / (1.2 * S)) * 0.22)[..., None]
    rgb *= (1 - np.exp(-(1 - np.clip(f, 0, 1)) * d / (1.2 * S)) * 0.25)[..., None]
    return np.clip(rgb, 0, 1), a


def step(i):
    w, fh, th = BW * S, FRONT[i] * S, TOP * S
    x0g = (OV + i * BW) * S
    ytop_g = (STAND - FRONT[i]) * S
    img = np.zeros((th + fh, w, 4), np.float32)
    rgb, a = top_face(w, th, x0g, ytop_g, 200 + i)
    img[:th, :, :3] = rgb; img[:th, :, 3] = a
    img[th:, :, :3] = block_front(w, fh, x0g, ytop_g, 20 + i)
    img[th:, :, 3] = 1
    return img


def plinth():
    w = W * S
    th, fh, shh = PL_TOP * S, PL_FRONT * S, PL_SHADOW * S
    img = np.zeros((th + fh + shh, w, 4), np.float32)
    top = bricks(th, w, 0, 0, 300, coping=True) * 1.04
    yy = np.arange(th, dtype=np.float32)[:, None]
    img[:th, :, :3] = np.clip(top * (1.02 - 0.12 * (1 - yy / th))[..., None], 0, 1); img[:th, :, 3] = 1
    front = bricks(fh, w, 0, STAND * S, 301) * 0.92
    yy = np.arange(fh, dtype=np.float32)[:, None]
    prof = 1.10 - 0.38 * (yy / fh) - 0.25 * np.exp(-(fh - 1 - yy) / (2 * S))
    hi = np.exp(-yy / (1.5 * S)) * 0.20
    img[th:th + fh, :, :3] = np.clip(front * prof[..., None] + hi[..., None], 0, 1); img[th:th + fh, :, 3] = 1
    # Contact shade where the steps stand on it.
    img[:th, :, :3] *= (1 - 0.35 * np.exp(-np.arange(th, dtype=np.float32) / (1.5 * S)))[:, None, None]
    sh = np.zeros((shh + 2 * fh, w), np.float32)
    cv2.rectangle(sh, (3 * S, 0), (w - 3 * S, int(fh * 0.6)), 1.0, -1)
    sh = cv2.GaussianBlur(sh, (0, 0), 5 * S)[:shh]
    img[th + fh:, :, :3] = 0.16; img[th + fh:, :, 3] = sh * 0.5
    return img


def medal(state):
    size = (MEDAL_R + 1) * 2 * S
    img = np.zeros((size, size, 3), np.float32)
    pod.METAL = {0: METAL[state]}; pod.MEDAL_R = MEDAL_R
    pod.medallion(img, 0, size / 2, size / 2)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    r = np.hypot(x - size / 2, y - size / 2)
    a = ss(MEDAL_R * S + 0.8, MEDAL_R * S - 0.8, r)
    return np.dstack([img, a])


def save(name, rgba):
    os.makedirs(OUT, exist_ok=True)
    f = np.clip(rgba, 0, 1).astype(np.float32)
    h3, w3 = f.shape[:2]
    f[..., :3] *= f[..., 3:4]                  # premultiply: no dark fringes when scaled down
    for scale, suffix in ((3, '@3x'), (2, '@2x'), (1, '')):
        small = f if scale == S else cv2.resize(f, (round(w3 * scale / S), round(h3 * scale / S)), interpolation=cv2.INTER_AREA)
        a = small[..., 3:4]
        rgb = np.where(a > 0, small[..., :3] / np.maximum(a, 1e-6), 0)
        u8 = (np.dstack([rgb, a]) * 255 + 0.5).clip(0, 255).astype(np.uint8)
        Image.fromarray(u8, 'RGBA').save(os.path.join(OUT, f'{name}{suffix}.webp'), 'WEBP', quality=86, method=6)


if __name__ == '__main__':
    for i in range(N):
        save(f'step-{i}', step(i))
    save('plinth', plinth())
    for st in ('done', 'now', 'ahead'):
        save(f'medal-{st}', medal(st))
    geo = os.path.join(HERE, '..', 'apps', 'mobile', 'src', 'ui', 'climbGeometry.ts')
    with open(geo, 'w') as f:
        f.write('// Written by scripts/build-climb.py: the geometry of the climb art, in dp. Do not edit by hand.\n')
        body = json.dumps({
            'width': W, 'overhang': OV, 'stepWidth': BW, 'top': TOP, 'fronts': FRONT, 'medalRadius': MEDAL_R,
            'medalY': MEDAL_Y, 'plinthTop': PL_TOP, 'plinthFront': PL_FRONT, 'plinthShadow': PL_SHADOW,
        }, indent=2).replace('"', "'")
        f.write('export const CLIMB = ' + re.sub(r"'(\w+)':", r'\1:', body) + ' as const;\n')
    print('climb art written to', os.path.normpath(OUT))
