#!/usr/bin/env python3
"""
Renders the Sprout Credits card for the wallet (S48): a bank-card face in Magic Green (a lit diagonal gradient,
a fine guilloche rosette like the security print on a real card, a faint embossed leaf, a touch of grain), the
same face muted for a paused balance, a gold "seed chip" (contacts and a leaf vein), and the soft band of light
that slides across the card as it tilts.

    python3 scripts/build-wallet.py

Writes apps/mobile/assets/wallet/*{,@2x,@3x}.png and apps/mobile/src/ui/walletGeometry.ts.
"""
import json, math, os, re
import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
MOBILE = os.path.join(HERE, '..', 'apps', 'mobile')
OUT = os.path.join(MOBILE, 'assets', 'wallet')

CW, CH = 360, 227            # dp, ISO card ratio (85.6 x 54)
CHIP_W, CHIP_H = 44, 34
SS = 3                       # the @3x output; drawn at 2x that and reduced


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def hexrgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def save_jpg(name, rgba, w, h):
    """The card faces are opaque (the app rounds the corners), so JPEG keeps them small."""
    os.makedirs(OUT, exist_ok=True)
    u8 = (np.clip(rgba[..., :3], 0, 1) * 255 + 0.5).astype(np.uint8)
    bgr = cv2.cvtColor(u8, cv2.COLOR_RGB2BGR)
    for s, suffix in ((3, '@3x'), (2, '@2x'), (1, '')):
        cv2.imwrite(os.path.join(OUT, f'{name}{suffix}.jpg'), cv2.resize(bgr, (w * s, h * s), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 90])


def save(name, rgba, w, h):
    os.makedirs(OUT, exist_ok=True)
    u8 = (np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8)
    bgra = cv2.cvtColor(u8, cv2.COLOR_RGBA2BGRA)
    for s, suffix in ((3, '@3x'), (2, '@2x'), (1, '')):
        cv2.imwrite(os.path.join(OUT, f'{name}{suffix}.png'), cv2.resize(bgra, (w * s, h * s), interpolation=cv2.INTER_AREA))


def card_face(muted=False):
    k = SS * 2
    h, w = CH * k, CW * k
    y, x = np.mgrid[0:h, 0:w].astype(np.float32) / k
    u, v = x / CW, y / CH
    # Diagonal light: bright upper left, deep lower right, with a soft glow where the light lands.
    t = np.clip(0.62 * u + 0.38 * v, 0, 1)
    light, mid, deep = hexrgb('#8BE8AE'), hexrgb('#2DBE6C'), hexrgb('#13914C')
    col = np.where((t < 0.45)[..., None], light + (mid - light) * (t / 0.45)[..., None], mid + (deep - mid) * ((t - 0.45) / 0.55)[..., None])
    glow = np.exp(-(((u - 0.18) / 0.34) ** 2 + ((v - 0.12) / 0.5) ** 2))
    col = col + (np.array([0.75, 1.0, 0.82]) - col) * (glow * 0.35)[..., None]
    # Two broad, soft bands of reflected light across the face (like the lamination on a real card).
    for c0, wd, a in ((0.58, 0.10, 0.10), (0.74, 0.05, 0.06)):
        d = (u * 0.8 + v * 0.6) - c0 * 1.4
        col = col + (np.exp(-(d / wd) ** 2) * a)[..., None]
    # Guilloche rosette, centred off the right edge, in thin light lines.
    cx, cy = CW * 0.86, CH * 0.92
    dx, dy = x - cx, y - cy
    r = np.sqrt(dx * dx + dy * dy)
    th = np.arctan2(dy, dx)
    lines = np.zeros_like(r)
    for j in range(26):
        base = 34 + j * 6.2
        rr = base + 3.2 * np.sin(th * 18 + j * 0.45) + 1.6 * np.sin(th * 7 - j * 0.3)
        lines = np.maximum(lines, np.exp(-((r - rr) / 0.32) ** 2))
    fade = smoothstep(26, 60, r) * (1 - smoothstep(150, 210, r))
    col = col + (lines * fade * 0.10)[..., None]
    # A faint embossed leaf, lower left of the rosette.
    lx, ly, ang = CW * 0.62, CH * 0.80, math.radians(-40)
    px = (x - lx) * math.cos(ang) + (y - ly) * math.sin(ang)
    py = -(x - lx) * math.sin(ang) + (y - ly) * math.cos(ang)
    L, Wd = 92.0, 40.0
    along = px / L
    half = Wd * 0.5 * np.clip(np.sin(np.pi * np.clip(along, 0, 1)), 0, 1) ** 1.25 * (1 - 0.25 * np.clip(along, 0, 1))
    leaf = smoothstep(0.6, -0.6, np.abs(py) - half) * (along > 0) * (along < 1)
    leaf_b = cv2.GaussianBlur(leaf.astype(np.float32), (0, 0), 1.2 * k)
    gy, gx = np.gradient(leaf_b)
    emb = (-gx * 0.6 - gy * 0.8) * k * 1.2                 # light from the upper left
    vein = np.exp(-(py / 0.5) ** 2) * (along > 0.05) * (along < 0.92) * 0.06
    col = col + (np.clip(emb, -0.09, 0.09) + leaf * 0.035 + vein)[..., None]
    # Grain.
    rng = np.random.default_rng(3)
    col = col + (rng.standard_normal((h, w)).astype(np.float32) * 0.006)[..., None]
    if muted:
        g = col @ np.array([0.30, 0.59, 0.11], np.float32)
        col = col * 0.25 + g[..., None] * 0.75
        col = col * np.array([0.92, 0.97, 0.95]) * 0.92
    rgba = np.concatenate([np.clip(col, 0, 1), np.ones((h, w, 1), np.float32)], -1)
    return cv2.resize(rgba, (CW * SS, CH * SS), interpolation=cv2.INTER_AREA)


def chip():
    k = SS * 4
    h, w = CHIP_H * k, CHIP_W * k
    y, x = np.mgrid[0:h, 0:w].astype(np.float32) / k
    R = 6.0
    qx = np.abs(x - CHIP_W / 2) - (CHIP_W / 2 - R)
    qy = np.abs(y - CHIP_H / 2) - (CHIP_H / 2 - R)
    sd = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2) + np.minimum(np.maximum(qx, qy), 0) - R
    mask = smoothstep(0.4, -0.4, sd)
    # Brushed gold with a diagonal sheen and a bevel at the edge.
    t = np.clip((x / CHIP_W) * 0.7 + (y / CHIP_H) * 0.3, 0, 1)
    a, b, c = hexrgb('#F6DE8D'), hexrgb('#D4A93E'), hexrgb('#A97B1F')
    col = np.where((t < 0.5)[..., None], a + (b - a) * (t / 0.5)[..., None], b + (c - b) * ((t - 0.5) / 0.5)[..., None])
    brush = np.sin(y * 9.0 + np.sin(x * 0.7) * 0.6) * 0.025
    col = col + brush[..., None]
    bevel = smoothstep(-2.2, -0.2, sd)
    col = col * (1 - 0.22 * bevel)[..., None] + np.array([1.0, 0.95, 0.75]) * (0.18 * np.exp(-((sd + 1.4) / 0.5) ** 2) * (y < CHIP_H / 2))[..., None]
    # Contacts: a frame of grooves and a centre pad cut by a curved leaf vein.
    groove = np.zeros_like(x)
    def line(d, width=0.45):
        return np.exp(-(d / width) ** 2)
    cxm, cym = CHIP_W / 2, CHIP_H / 2
    inner = (np.abs(x - cxm) < 9.5) & (np.abs(y - cym) < 7.5)
    groove = np.maximum(groove, line(np.abs(x - cxm) - 9.5) * (np.abs(y - cym) < 7.5))
    groove = np.maximum(groove, line(np.abs(y - cym) - 7.5) * (np.abs(x - cxm) < 9.5))
    for yy in (CHIP_H * 0.30, CHIP_H * 0.70):
        groove = np.maximum(groove, line(y - yy) * (np.abs(x - cxm) > 9.5))
    vein_y = cym + 2.4 * np.sin((x - cxm) / 9.5 * math.pi / 2)
    groove = np.maximum(groove, line(y - vein_y, 0.5) * inner)
    for xx in (-4.5, 0.0, 4.5):
        groove = np.maximum(groove, line(x - cxm - xx, 0.35) * inner * (np.abs(y - vein_y) > 0.8) * 0.8)
    col = col * (1 - 0.45 * groove)[..., None] + np.array([1, 0.93, 0.7]) * (0.10 * np.roll(groove, -int(0.5 * k), axis=0))[..., None]
    rgba = np.concatenate([np.clip(col, 0, 1), mask[..., None]], -1)
    return cv2.resize(rgba, (CHIP_W * SS, CHIP_H * SS), interpolation=cv2.INTER_AREA)


def sheen():
    """A soft diagonal band of light, twice the card wide, to slide across it."""
    w, h = CW * 2, CH
    k = 2
    y, x = np.mgrid[0:h * k, 0:w * k].astype(np.float32) / k
    d = (x - w / 2) * 0.86 + (y - h / 2) * 0.5
    a = np.exp(-(d / 30) ** 2) * 0.34 + np.exp(-((d - 52) / 9) ** 2) * 0.16
    rgba = np.zeros((h * k, w * k, 4), np.float32)
    rgba[..., :3] = 1.0
    rgba[..., 3] = a
    u8 = (np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8)
    bgra = cv2.cvtColor(u8, cv2.COLOR_RGBA2BGRA)
    os.makedirs(OUT, exist_ok=True)
    cv2.imwrite(os.path.join(OUT, 'sheen@2x.png'), bgra)
    cv2.imwrite(os.path.join(OUT, 'sheen.png'), cv2.resize(bgra, (w, h), interpolation=cv2.INTER_AREA))


if __name__ == '__main__':
    if os.path.isdir(OUT):
        for old in os.listdir(OUT):
            os.remove(os.path.join(OUT, old))
    save_jpg('card', card_face(), CW, CH)
    save_jpg('card-muted', card_face(muted=True), CW, CH)
    save('chip', chip(), CHIP_W, CHIP_H)
    sheen()
    geo = {'width': CW, 'height': CH, 'chipWidth': CHIP_W, 'chipHeight': CHIP_H}
    body = json.dumps(geo, indent=2).replace('"', "'")
    with open(os.path.join(MOBILE, 'src', 'ui', 'walletGeometry.ts'), 'w') as f:
        f.write('// Written by scripts/build-wallet.py. Do not edit by hand.\n')
        f.write('export const CARD = ' + re.sub(r"'(\w+)':", r'\1:', body) + ' as const;\n')
    print('wallet art written to', os.path.normpath(OUT))
