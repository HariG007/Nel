#!/usr/bin/env python3
"""
Renders Nel's badge stickers (S46): die-cut vinyl stickers with a white cut edge, a printed face, a glossy
laminate and a soft shadow, plus an "empty slot" for each (the sticker's shape pressed into the page, for a
badge not earned yet). Rare badges carry a faint holographic print.

Procedural, no photos or licences: shapes from polar curves and polygons, icons from Nel's own icon font
(Material Symbols, Apache 2.0), lighting and laminate computed here.

    python3 scripts/build-stickers.py

Writes apps/mobile/assets/stickers/{id}{,@2x,@3x}.png and {id}-slot{,@2x,@3x}.png, and
apps/mobile/src/ui/stickerArt.ts (the require map the app uses). Re-run after changing a sticker below.
"""
import math, os, re
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
MOBILE = os.path.join(HERE, '..', 'apps', 'mobile')
OUT = os.path.join(MOBILE, 'assets', 'stickers')
S = 3
SIZE = 120            # dp: the canvas; the sticker sits inside with room for its shadow and tilt
BODY = 44             # dp: body radius (before the white cut edge)
EDGE = 5              # dp: white die-cut edge
LIGHT = np.array([-0.45, -0.75, 0.55]); LIGHT /= np.linalg.norm(LIGHT)
# How much to embolden each icon's print (dp); detailed glyphs keep their inner shapes.
THICKEN = {'snow': 0.5, 'medkit': 0.2, 'flame': 0.25, 'eye': 0.0, 'flower': 0.35, 'leaf': 0.5, 'trophy': 0.6, 'sunny': 0.7, 'content-cut': 0.7}

# id: shape, base colour (top), base colour (bottom), icon name, rare (holographic)
STICKERS = {
    'first_sprout':    ('circle',   (0.30, 0.80, 0.47), (0.10, 0.52, 0.29), 'seedling', False),
    'week_warrior':    ('shield',   (0.98, 0.58, 0.30), (0.80, 0.30, 0.16), 'flame', False),
    'first_harvest':   ('scallop',  (0.98, 0.80, 0.33), (0.84, 0.57, 0.10), 'content-cut', False),
    'brave_sower':     ('squircle', (0.93, 0.48, 0.52), (0.70, 0.24, 0.33), 'heart', False),
    'sprout_scout':    ('circle',   (0.45, 0.72, 0.95), (0.20, 0.45, 0.78), 'eye', False),
    'garden_guardian': ('shield',   (0.20, 0.55, 0.38), (0.06, 0.30, 0.19), 'flower', True),
    'green_30':        ('burst',    (0.55, 0.86, 0.36), (0.16, 0.56, 0.22), 'leaf', True),
    'mist_captain':    ('hexagon',  (0.35, 0.80, 0.82), (0.10, 0.50, 0.58), 'water', False),
    'sunrise_cheerer': ('rays',     (1.00, 0.76, 0.36), (0.93, 0.46, 0.20), 'sunny', False),
    'harvest_witness': ('scallop',  (0.72, 0.56, 0.86), (0.42, 0.28, 0.62), 'trophy', False),
    'rescue_hero':     ('shield',   (0.55, 0.78, 0.98), (0.22, 0.44, 0.80), 'snow', False),
    'plant_medic':     ('squircle', (0.40, 0.84, 0.70), (0.10, 0.55, 0.45), 'medkit', False),
}


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def glyphs():
    ts = open(os.path.join(MOBILE, 'src', 'ui', 'iconGlyphs.ts')).read()
    out = {}
    for name, cp, fill in re.findall(r"'([\w-]+)': \{ cp: 0x([0-9a-f]+), fill: (true|false) \}", ts):
        out[name] = (int(cp, 16), fill == 'true')
    return out


def shape_mask(kind, n, r):
    """Anti-aliased mask (0..1) of a shape of radius r (px) centred on an n x n canvas."""
    y, x = np.mgrid[0:n, 0:n].astype(np.float32) + 0.5
    cx = cy = n / 2
    dx, dy = x - cx, y - cy
    ang = np.arctan2(dy, dx); rad = np.hypot(dx, dy)
    if kind in ('circle', 'scallop', 'burst', 'rays'):
        if kind == 'circle':
            rr = np.full_like(rad, r)
        elif kind == 'scallop':
            rr = r * (1 + 0.045 * np.cos(14 * ang)) * 0.98
        elif kind == 'burst':
            rr = r * (1 + 0.075 * np.cos(12 * ang)) * 0.97
        else:  # rays: a sun seal with soft points
            rr = r * (1 + 0.06 * np.sign(np.cos(10 * ang)) * np.abs(np.cos(10 * ang)) ** 0.6) * 0.96
        return smoothstep(0.75, -0.75, rad - rr)
    big = 4
    img = Image.new('L', (n * big, n * big), 0)
    d = ImageDraw.Draw(img)
    c = n * big / 2; R = r * big
    if kind == 'shield':
        pts = [(c - R * 0.86, c - R * 0.92), (c + R * 0.86, c - R * 0.92), (c + R * 0.86, c - R * 0.05),
               (c + R * 0.55, c + R * 0.62), (c, c + R * 1.02), (c - R * 0.55, c + R * 0.62), (c - R * 0.86, c - R * 0.05)]
        d.polygon(pts, fill=255)
    elif kind == 'hexagon':
        d.polygon([(c + R * math.cos(math.pi / 6 + k * math.pi / 3), c + R * math.sin(math.pi / 6 + k * math.pi / 3)) for k in range(6)], fill=255)
    elif kind == 'squircle':
        t = np.linspace(0, 2 * np.pi, 400)
        e = 4.0
        xs = np.sign(np.cos(t)) * np.abs(np.cos(t)) ** (2 / e) * R * 0.9
        ys = np.sign(np.sin(t)) * np.abs(np.sin(t)) ** (2 / e) * R * 0.9
        d.polygon(list(zip(c + xs, c + ys)), fill=255)
    m = np.asarray(img, np.float32) / 255
    # Round the corners: blur, then re-threshold softly.
    m = cv2.GaussianBlur(m, (0, 0), 7 * big / 4 * S / 3 * 3)
    m = smoothstep(0.42, 0.58, m)
    return cv2.resize(m, (n, n), interpolation=cv2.INTER_AREA)


def sdf_from_mask(m):
    """Signed distance (px): negative inside the shape, positive outside."""
    inside = (m > 0.5).astype(np.uint8)
    d_out = cv2.distanceTransform(1 - inside, cv2.DIST_L2, 5)
    d_in = cv2.distanceTransform(inside, cv2.DIST_L2, 5)
    return d_out - d_in


def icon_mask(name, n, size_px, table, thicken=1.6):
    cp, fill = table[name]
    font = os.path.join(MOBILE, 'assets', 'icons', 'NelSymbolsFill.ttf' if fill else 'NelSymbols.ttf')
    f = ImageFont.truetype(font, int(size_px))
    img = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(img)
    ch = chr(cp)
    l, t, r, b = d.textbbox((0, 0), ch, font=f)
    d.text(((n - (r - l)) / 2 - l, (n - (b - t)) / 2 - t), ch, font=f, fill=255)
    m = np.asarray(img, np.float32) / 255
    if thicken > 0:  # the icon font is light (weight 300); stickers want a bolder print
        k = max(1, int(round(thicken * S)))
        m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k * 2 + 1, k * 2 + 1)))
        m = cv2.GaussianBlur(m, (0, 0), 0.6)
    return np.clip(m, 0, 1)


def lit(sdf, width):
    """Lambert light on a rounded edge: the normal leans outward within `width` px of the edge."""
    gy, gx = np.gradient(sdf)
    t = np.clip(-sdf / width, 0, 1)                         # 0 at the edge, 1 inside
    lean = (1 - t) ** 1.5
    nx, ny = gx * lean, gy * lean
    nz = np.ones_like(sdf)
    nrm = np.sqrt(nx * nx + ny * ny + nz * nz)
    return np.clip((nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / nrm, 0, 1)


def sticker(id_, table):
    kind, top, bottom, icon, rare = STICKERS[id_]
    n = SIZE * S
    body = shape_mask(kind, n, BODY * S)
    sdf = sdf_from_mask(body)
    cut = smoothstep(0.8, -0.8, sdf - EDGE * S)               # body plus the white die-cut edge
    cut_sdf = sdf - EDGE * S
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    v = (y - (n / 2 - BODY * S)) / (2 * BODY * S)            # 0 top .. 1 bottom of the body

    # Printed face: a vertical gradient, a soft radial lift and a thin inner ring.
    a, b = np.array(top, np.float32), np.array(bottom, np.float32)
    face = a * (1 - v[..., None]) + b * v[..., None]
    r = np.hypot(x - n / 2, y - n / 2) / (BODY * S)
    face *= (1.08 - 0.16 * np.clip(r, 0, 1) ** 2)[..., None]
    ring = np.exp(-((sdf + 5.5 * S) / (0.7 * S)) ** 2) * 0.55
    face = face * (1 - ring[..., None] * 0.0) + ring[..., None] * (1 - face) * 0.55
    if kind == 'rays':
        ang = np.arctan2(y - n / 2, x - n / 2)
        face *= (1 + 0.05 * np.cos(ang * 20))[..., None]
    # Icon: white print with a soft shadow, as if slightly raised.
    ic = icon_mask(icon, n, BODY * S * 1.08, table, thicken=THICKEN.get(icon, 0.9))
    sh = cv2.GaussianBlur(np.roll(ic, int(1.6 * S), axis=0), (0, 0), 2.2 * S) * 0.35
    face *= (1 - sh)[..., None]
    face = face * (1 - ic[..., None]) + np.array([1.0, 0.99, 0.97], np.float32) * ic[..., None]
    if rare:
        # Holographic print: faint rainbow bands along a diagonal, strongest on the face, not the icon.
        hue = ((x + y * 0.6) / (n * 0.45)) % 1.0
        rainbow = np.stack([0.5 + 0.5 * np.cos(2 * np.pi * (hue + k / 3)) for k in range(3)], -1)
        lum = face.mean(-1, keepdims=True)
        mix = 0.10 * np.clip(0.4 + lum, 0, 1) * (1 - ic[..., None] * 0.7)
        face = face * (1 - mix) + rainbow * mix

    # White die-cut edge, slightly warm, with the thickness of vinyl at its rim.
    white = np.array([0.985, 0.978, 0.962], np.float32)
    in_body = smoothstep(0.7, -0.7, sdf)[..., None]
    col = face * in_body + white * (1 - in_body)
    # Laminate: light on the rounded rim, a broad gloss and a crisp streak across the upper left.
    shade = 0.80 + 0.26 * lit(cut_sdf, 3.0 * S)
    col *= shade[..., None]
    gloss = np.exp(-(((x - n * 0.30) * 0.75 + (y - n * 0.28)) / (n * 0.20)) ** 2) * 0.16
    streak = np.exp(-(((x - n * 0.22) + (y - n * 0.62) * 0.55) / (n * 0.035)) ** 2) * 0.06 * smoothstep(n * 0.55, n * 0.2, y)
    col = col + (gloss + streak)[..., None]
    # The very rim: a hairline where light catches the cut.
    rim = np.exp(-((cut_sdf + 0.8 * S) / (0.6 * S)) ** 2) * 0.10
    col = col * (1 - rim[..., None])
    grain = cv2.GaussianBlur(np.random.default_rng(len(id_)).standard_normal((n, n)).astype(np.float32), (0, 0), 0.7) * 0.012
    col = np.clip(col + grain[..., None], 0, 1)

    # Shadow: a soft drop and a tight contact shadow, under the whole sticker.
    drop = cv2.GaussianBlur(np.roll(cut, int(3.5 * S), axis=0), (0, 0), 4.5 * S) * 0.26
    contact = cv2.GaussianBlur(np.roll(cut, int(1.0 * S), axis=0), (0, 0), 1.2 * S) * 0.22
    shadow_a = np.clip(drop + contact, 0, 1) * (1 - cut)
    rgba = np.zeros((n, n, 4), np.float32)
    rgba[..., :3] = col * cut[..., None] + np.array([0.20, 0.16, 0.10], np.float32) * (1 - cut[..., None])
    rgba[..., 3] = np.clip(cut + shadow_a, 0, 1)
    return rgba


def slot(id_, table):
    """The empty slot: the sticker's outline pressed into the page, its icon faintly debossed."""
    kind, *_rest = STICKERS[id_]
    icon = STICKERS[id_][3]
    n = SIZE * S
    body = shape_mask(kind, n, BODY * S)
    sdf = sdf_from_mask(body) - EDGE * S
    cut = smoothstep(0.8, -0.8, sdf)
    gy, gx = np.gradient(sdf)
    wall = np.exp(-np.clip(-sdf, 0, None) / (2.2 * S))         # the pressed-in wall, inside the edge
    facing = -(gx * LIGHT[0] + gy * LIGHT[1])                 # walls facing away from the light are darker
    base = np.array([0.955, 0.945, 0.925], np.float32)
    col = np.ones((n, n, 3), np.float32) * base
    col *= (1 - wall * (0.10 + 0.10 * np.clip(-facing, 0, 1)))[..., None]
    col += (wall * np.clip(facing, 0, 1) * 0.05)[..., None]
    ic = icon_mask(icon, n, BODY * S * 1.08, table, thicken=THICKEN.get(icon, 0.9) * 0.6)
    ish = np.roll(ic, -int(0.8 * S), axis=0) - ic                # deboss: a dark lip above, light below
    col -= (np.clip(ic, 0, 1) * 0.035)[..., None]
    col -= (np.clip(-ish, 0, 1) * 0.05)[..., None]
    col += (np.clip(ish, 0, 1) * 0.03)[..., None]
    # Fine dashed cut line, like a sticker book's printed outline.
    ang = np.arctan2(*np.mgrid[0:n, 0:n].astype(np.float32)[::-1] - n / 2)
    dash = (np.sin(ang * 64) > -0.1).astype(np.float32)
    line = np.exp(-((sdf + 0.6 * S) / (0.45 * S)) ** 2) * dash * 0.22
    col *= (1 - line[..., None])
    rgba = np.zeros((n, n, 4), np.float32)
    rgba[..., :3] = np.clip(col, 0, 1)
    rgba[..., 3] = cut
    return rgba


def shine(id_, side):
    """A gloss band masked to the sticker, for the tilt in the badge sheet: 'a' upper left, 'b' lower right.
    Rare stickers get a faint rainbow in the band (holographic)."""
    kind, *_r = STICKERS[id_]
    rare = STICKERS[id_][4]
    n = SIZE * S
    body = shape_mask(kind, n, BODY * S)
    cut = smoothstep(0.8, -0.8, sdf_from_mask(body) - EDGE * S)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    c = 0.32 if side == 'a' else 0.68
    d = ((x - n * c) * 0.8 + (y - n * c)) / (n * 0.16)
    band = np.exp(-d ** 2) * (0.30 if side == 'a' else 0.22)
    rgba = np.zeros((n, n, 4), np.float32)
    if rare:
        hue = ((x - y) / (n * 0.5)) % 1.0
        rgba[..., :3] = np.stack([0.75 + 0.25 * np.cos(2 * np.pi * (hue + k / 3)) for k in range(3)], -1)
        band = band * 1.2
    else:
        rgba[..., :3] = 1.0
    rgba[..., 3] = np.clip(band * cut, 0, 1)
    return rgba


def save(name, img, top=True):
    """1x, 2x and 3x; soft layers (top=False) skip 3x, where the 2x copy looks the same."""
    os.makedirs(OUT, exist_ok=True)
    u8 = (np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)
    bgra = cv2.cvtColor(u8, cv2.COLOR_RGBA2BGRA)
    h, w = bgra.shape[:2]
    if top:
        cv2.imwrite(os.path.join(OUT, f'{name}@3x.png'), bgra)
    for s, suffix in ((2, '@2x'), (1, '')):
        cv2.imwrite(os.path.join(OUT, f'{name}{suffix}.png'), cv2.resize(bgra, (round(w * s / 3), round(h * s / 3)), interpolation=cv2.INTER_AREA))


if __name__ == '__main__':
    table = glyphs()
    for id_ in STICKERS:
        save(id_, sticker(id_, table))
        save(f'{id_}-slot', slot(id_, table))
        save(f'{id_}-shine-a', shine(id_, 'a'), top=False)
        save(f'{id_}-shine-b', shine(id_, 'b'), top=False)
    lines = ['// Written by scripts/build-stickers.py. Do not edit by hand.',
             '/* eslint-disable @typescript-eslint/no-require-imports */',
             f'/** Canvas size of every sticker image (dp); the sticker body sits inside with room for its shadow. */',
             f'export const STICKER_CANVAS = {SIZE};',
             f'export const STICKER_BODY = {BODY + EDGE};',
             'export const RARE_STICKERS: readonly string[] = [' + ', '.join(f"'{k}'" for k, v in STICKERS.items() if v[4]) + '];',
             'export const STICKER_ART: Record<string, { on: number; slot: number; shineA: number; shineB: number }> = {']
    for id_ in STICKERS:
        a = f"require('../../assets/stickers/{id_}"
        lines.append(f"  {id_}: {{ on: {a}.png'), slot: {a}-slot.png'), shineA: {a}-shine-a.png'), shineB: {a}-shine-b.png') }},")
    lines.append('};')
    with open(os.path.join(MOBILE, 'src', 'ui', 'stickerArt.ts'), 'w') as f:
        f.write('\n'.join(lines) + '\n')
    print('stickers written to', os.path.normpath(OUT))
