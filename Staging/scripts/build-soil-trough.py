#!/usr/bin/env python3
"""
The Level sheet's soil trough (founder's pick, 24 Dec 2026): a clear glass jar on its side, resting on two teak
cradles, that holds soil up to your XP, with microgreen sprouts coming up along it.

Everything is procedural (no photos, no licences):
- Soil: a height field of crumbs at three sizes, lit from the top left with shade in the crevices, a mix of dark
  humus and reddish coco peat, coco fibres, perlite specks, darker and moister towards the bottom, a crumbly top.
- Sprouts: four microgreens, each a tapered stem (pale pink at the foot, pale green at the top, lit from the
  left) with two cotyledon leaves (a lighter midrib, a darker rim and a soft sheen).
- Glass: the jar's back (a faint cool tint, darker at the bottom) and its front (a long bright shine along the top,
  a soft caustic along the bottom, the rim with a bright line inside and a faint refraction band), each cut into a
  left end, a middle that stretches and a right end, so the jar fits any width.
- Cradles: teak saddles with grain, and the soft shadow under the jar.

    python3 scripts/build-soil-trough.py

Writes apps/mobile/assets/level/*.webp (1x, @2x, @3x) and apps/mobile/src/ui/soilGeometry.ts (sizes in dp).
"""
import json, math, os
import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'apps', 'mobile', 'assets', 'level')
GEO = os.path.join(HERE, '..', 'apps', 'mobile', 'src', 'ui', 'soilGeometry.ts')
os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT):
    os.remove(os.path.join(OUT, f))
S = 3                         # px per dp in the 3x output
H = 92                        # the jar's height (dp)
SOIL_H, STRIP_W, END_W, END_BLEND = 50, 440, 34, 8
CAP, MID = 46, 8              # glass slices: end width, stretchable middle width
SPROUT_W, SPROUT_H, FOOT = 44, 64, (22, 61)
CRADLE_W, CRADLE_H, CRADLE_LIP = 46, 14, 5   # the lip: how far the cradle rises over the jar's bottom
LIGHT = np.array([-0.5, -0.65, 0.58]); LIGHT /= np.linalg.norm(LIGHT)
rng = np.random.default_rng(11)

def noise(h, w, cell):
    cell = max(1, int(cell))
    g = rng.standard_normal((h // cell + 3, w // cell + 3)).astype(np.float32)
    return cv2.resize(g, ((w // cell + 3) * cell, (h // cell + 3) * cell), interpolation=cv2.INTER_CUBIC)[:h, :w]

def fbm(h, w, base, octaves=4):
    out = np.zeros((h, w), np.float32); a = 1.0; tot = 0.0
    for i in range(octaves):
        out += a * noise(h, w, max(2, base / 2 ** i)); tot += a; a *= .5
    return out / tot

def shade(hf, k=1.0):
    gy, gx = np.gradient(hf)
    n = np.dstack([-gx * k, -gy * k, np.ones_like(hf)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    d = np.clip(n @ LIGHT, 0, 1)
    half = LIGHT + np.array([0, 0, 1.0]); half /= np.linalg.norm(half)
    return d, np.clip(n @ half, 0, 1)

def save(name, rgb01, alpha):
    """rgb in 0..1 (RGB), alpha 0..1, at 3x: writes 1x, 2x and 3x WebP."""
    bgr = (np.clip(rgb01, 0, 1)[..., ::-1] * 255)
    im = np.dstack([bgr, np.clip(alpha, 0, 1)[..., None] * 255]).astype(np.uint8)
    h, w = im.shape[:2]
    for scale, suffix in ((3, '@3x'), (2, '@2x'), (1, '')):
        out = im if scale == 3 else cv2.resize(im, (max(1, round(w * scale / 3)), max(1, round(h * scale / 3))), interpolation=cv2.INTER_AREA)
        cv2.imwrite(os.path.join(OUT, f'{name}{suffix}.webp'), out, [cv2.IMWRITE_WEBP_QUALITY, 90])

# ── Soil ──────────────────────────────────────────────────────────────────────────────────────────────────
def soil(w, h):
    """Soil texture w x h px (3x) and its height field."""
    hf = np.zeros((h, w), np.float32)
    for size, density, amp in ((4.0, .010, 1.0), (2.0, .035, .6), (0.9, .12, .35)):   # crumbs: big, medium, fine
        imp = (rng.random((h, w)) < density / (size * S) ** 2 * 6).astype(np.float32) * rng.uniform(.5, 1.5, (h, w)).astype(np.float32)
        hf += cv2.GaussianBlur(imp, (0, 0), size * S * .55) * amp * (size * S) ** 2 * .9
    hf = hf / (hf.max() + 1e-6) + fbm(h, w, 6 * S) * .08
    d, half = shade(cv2.GaussianBlur(hf, (0, 0), .6 * S), k=5.0 * S)
    ao = np.clip((cv2.GaussianBlur(hf, (0, 0), 2.5 * S) - hf) * 3.0, 0, 1)
    mix = np.clip(fbm(h, w, 5 * S) * .9 + .5, 0, 1)[..., None]   # humus and peat mixed finely, so every piece matches
    humus, peat = np.array([.17, .11, .07]), np.array([.40, .24, .13])
    alb = humus * (1 - mix) + peat * mix
    depth = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]
    alb = alb * (1 - .32 * depth)                                    # moister and darker towards the bottom
    col = alb * (.42 + .78 * d[..., None]) * (1 - .55 * ao[..., None])
    col += .05 * (half ** 30)[..., None] * (1 - depth)               # a faint damp sheen on the crumbs near the top
    # Coco fibres: short, curved, a little lighter and redder.
    fib = np.zeros((h, w), np.float32)
    for _ in range(int(w * h / (S * S * 70))):
        x, y = rng.uniform(0, w), rng.uniform(0, h); a = rng.uniform(0, math.pi); L = rng.uniform(2.5, 7) * S
        bend = rng.uniform(-.5, .5); pts = []
        for t in np.linspace(0, 1, 6):
            aa = a + bend * t
            pts.append((x + math.cos(aa) * L * t, y + math.sin(aa) * L * t))
        cv2.polylines(fib, [np.round(np.array(pts) * 16).astype(np.int32)], False, float(rng.uniform(.5, 1)), max(1, int(.45 * S)), cv2.LINE_AA, 4)
    fibc = np.array([.62, .40, .23])
    col = col * (1 - fib[..., None] * .55) + fibc * (.55 + .5 * d[..., None]) * fib[..., None] * .55
    # Perlite: small white stones, lit as little domes.
    for _ in range(int(w * h / (S * S * 260))):
        x, y = int(rng.uniform(0, w)), int(rng.uniform(0, h)); r = rng.uniform(.6, 1.5) * S
        yy, xx = np.mgrid[-int(r) - 1:int(r) + 2, -int(r) - 1:int(r) + 2]
        dd = (xx ** 2 + yy ** 2) / r ** 2
        m = np.clip(1 - dd, 0, 1) ** .5
        lit = np.clip(.75 - (xx - yy) / (2.2 * r), .35, 1.05)
        y0, y1, x0, x1 = y - int(r) - 1, y + int(r) + 2, x - int(r) - 1, x + int(r) + 2
        if y0 < 0 or x0 < 0 or y1 > h or x1 > w: continue
        patch = col[y0:y1, x0:x1]
        col[y0:y1, x0:x1] = patch * (1 - m[..., None]) + (np.array([.90, .89, .86]) * lit[..., None]) * m[..., None]
    return np.clip(col, 0, 1), hf

def crumbly_top(w, hf):
    """The soil's top surface, crumbly: px from the top, per column."""
    base = 2.6 * S + noise(1, w, 18 * S)[0] * 1.0 * S + noise(1, w, 5 * S)[0] * .6 * S
    return base - (hf[int(3 * S)] - .3) * 1.4 * S

w, h = STRIP_W * S, SOIL_H * S
col, hf = soil(w, h)
yy = np.mgrid[0:h, 0:w][0].astype(np.float32)
top = crumbly_top(w, hf)
alpha = np.clip(yy - top[None, :] + .7, 0, 1)
rim = np.exp(-np.clip(yy - top[None, :], 0, None) / (1.1 * S))[..., None]
col = col + (np.array([.55, .40, .28]) - col) * rim * .35            # the top catches the light
save('soil', col, alpha)

# The end overlaps the strip by END_BLEND and fades in over it, so the two never show a seam.
w = (END_W + END_BLEND) * S
col, hf = soil(w, h)
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
u = np.clip((xx - END_BLEND * S) / (END_W * S), 0, 1)
top = crumbly_top(w, hf)
curve = np.maximum(top[None, :], 2.6 * S + (h - 2.6 * S) * (u ** 2.1))
alpha = np.clip(yy - curve + .7, 0, 1) * np.clip(xx / (END_BLEND * S), 0, 1)
rim = np.exp(-np.clip(yy - curve, 0, None) / (1.1 * S))[..., None]
col = col + (np.array([.55, .40, .28]) - col) * rim * .35
col = col * (1 - u[..., None] * .28)                                 # the slope turns away from the light
save('soil-end', col, alpha)

# ── Glass ─────────────────────────────────────────────────────────────────────────────────────────────────
W0 = 400
w, h = W0 * S, H * S
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
r = h / 2
cx = np.clip(xx, r, w - r); dist = np.hypot(xx - cx, yy - r)          # distance from the capsule's spine
inside = np.clip((r - dist) / 1.0, 0, 1)
edge = (r - dist) / S                                                # dp from the glass edge
v = yy / h
# Back: a faint cool tint, a little darker and greener at the bottom where the glass is seen through.
back_rgb = np.dstack([np.full_like(v, .93), np.full_like(v, .96), np.full_like(v, .95)]) * (1 - .05 * v[..., None])
back_a = inside * (.55 + .2 * v)
save('glass-back-l', back_rgb[:, :CAP * S], back_a[:, :CAP * S])
save('glass-back-m', back_rgb[:, (W0 // 2 - MID // 2) * S:(W0 // 2 + MID // 2) * S], back_a[:, (W0 // 2 - MID // 2) * S:(W0 // 2 + MID // 2) * S])
save('glass-back-r', back_rgb[:, (W0 - CAP) * S:], back_a[:, (W0 - CAP) * S:])
# Front: shine, caustic, rim and refraction.
white = np.ones((h, w, 3), np.float32)
a = np.zeros((h, w), np.float32)
band = np.clip(1 - np.abs((yy - 11 * S) / (4.2 * S)), 0, 1) ** 1.3                          # the long shine
ends = np.clip((np.minimum(xx, w - xx) - r * .7) / (r * .6), 0, 1)
a = np.maximum(a, band * ends * .85)
fine = np.exp(-((yy - 18.5 * S) / (.7 * S)) ** 2) * ends * .35                                 # a thin second line
a = np.maximum(a, fine)
caus = np.exp(-((yy - (H - 5) * S) / (1.2 * S)) ** 2) * np.clip((np.minimum(xx, w - xx) - r) / r, 0, 1) * .14
a = np.maximum(a, caus)
endglow = np.exp(-((xx - 15 * S) / (2.4 * S)) ** 2) * np.clip(1 - np.abs(yy - h * .45) / (h * .28), 0, 1) * .55   # the left end's shine
a = np.maximum(a, endglow)
inner = np.exp(-((edge - 2.2) / .55) ** 2) * .55                                              # a bright line inside the rim
a = np.maximum(a, inner * inside)
rgb = white.copy()
refr = np.exp(-((edge - 5.5) / 2.0) ** 2) * .10 * inside                                       # a faint darker band
rimline = np.clip(1 - np.abs(edge - .5) / .75, 0, 1) * .55
dark = np.maximum(refr, rimline)
grey = np.array([.52, .60, .58])
k = dark / np.maximum(dark + a, 1e-4)
rgb = rgb * (1 - k[..., None]) + grey * k[..., None]
alpha = np.clip(a + dark, 0, 1) * np.clip((r + 1.2 * S - dist) / (1.0 * S), 0, 1)
save('glass-front-l', rgb[:, :CAP * S], alpha[:, :CAP * S])
save('glass-front-m', rgb[:, (W0 // 2 - MID // 2) * S:(W0 // 2 + MID // 2) * S], alpha[:, (W0 // 2 - MID // 2) * S:(W0 // 2 + MID // 2) * S])
save('glass-front-r', rgb[:, (W0 - CAP) * S:], alpha[:, (W0 - CAP) * S:])

# ── Sprouts ───────────────────────────────────────────────────────────────────────────────────────────────
def bez(p0, p1, p2, t):
    return (1 - t) ** 2 * np.array(p0) + 2 * (1 - t) * t * np.array(p1) + t ** 2 * np.array(p2)

def sprout(seed, lean, height, spread, leaf_len):
    q = 2 * S                                              # supersample on top of 3x
    w, h = SPROUT_W * q, SPROUT_H * q
    col = np.zeros((h, w, 3), np.float32); alpha = np.zeros((h, w), np.float32)
    fx, fy = FOOT[0] * q, FOOT[1] * q
    tip = (fx + lean * q, fy - height * q)
    ctrl = (fx - lean * .4 * q, fy - height * .55 * q)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # Stem: a tapered tube, pale pink at the foot to pale green at the top, lit from the left.
    for t in np.linspace(0, 1, 90):
        p = bez((fx, fy), ctrl, tip, t)
        wd = (1.35 - .45 * t) * q
        c = np.array([.93, .84, .80]) * (1 - t) + np.array([.66, .82, .45]) * t
        d = np.hypot(xx - p[0], yy - p[1])
        m = np.clip(wd - d, 0, 1)
        lit = np.clip(.78 + (p[0] - xx) / (wd * 2.2), .5, 1.15)
        newc = c * lit[..., None]
        col = col * (1 - m[..., None]) + newc * m[..., None]; alpha = np.maximum(alpha, m)
    # Two cotyledons from the top, a V opening upward.
    for side in (-1, 1):
        ang = math.radians(-90 + side * spread)
        L, Wd = leaf_len * q, leaf_len * .68 * q
        cxl, cyl = tip[0] + math.cos(ang) * L * .5, tip[1] + math.sin(ang) * L * .5
        ca, sa = math.cos(ang), math.sin(ang)
        u = (xx - tip[0]) * ca + (yy - tip[1]) * sa          # along the leaf
        vv = -(xx - tip[0]) * sa + (yy - tip[1]) * ca        # across it
        uu = u / L
        half = Wd / 2 * np.clip(np.sin(np.clip(uu, 0, 1) * math.pi), 0, 1) ** .75 * np.clip(1 * 1, 0, 1) * (1 - .18 * np.clip(uu - .85, 0, 1) * 6)
        notch = np.clip(1 - np.abs(vv) / (Wd * .12), 0, 1) * np.clip((uu - .9) * 10, 0, 1)   # a small notch at the tip
        m = np.clip((half - np.abs(vv)) / (.6 * q), 0, 1) * (uu >= 0) * (1 - notch)
        across = np.clip(np.abs(vv) / np.maximum(half, 1e-3), 0, 1)
        base = np.array([.30, .56, .17]) * (1 - np.clip(uu, 0, 1)[..., None]) + np.array([.48, .72, .26]) * np.clip(uu, 0, 1)[..., None]
        lit = .82 + .32 * np.clip(-(vv * side) / Wd + .2, -.5, .6)[..., None] - .12 * across[..., None]
        c = base * lit
        rib = np.exp(-(vv / (.35 * q)) ** 2) * np.clip(uu, 0, .85)
        c = c + (np.array([.70, .86, .52]) - c) * rib[..., None] * .55
        rimd = np.clip((across - .82) / .18, 0, 1)
        c = c * (1 - .28 * rimd[..., None])
        sheen = np.exp(-(((uu - .38) / .22) ** 2 + ((vv * side + Wd * .12) / (Wd * .22)) ** 2)) * .22
        c = c + (1 - c) * sheen[..., None]
        col = col * (1 - m[..., None]) + c * m[..., None]; alpha = np.maximum(alpha, m)
    # A soft shadow where the stem meets the soil.
    sh = np.exp(-(((xx - fx) / (3.5 * q)) ** 2 + ((yy - fy) / (.9 * q)) ** 2)) * .35
    col = col * (1 - (sh * (1 - alpha))[..., None]); alpha = np.maximum(alpha, sh)
    col = cv2.resize(col, (SPROUT_W * S, SPROUT_H * S), interpolation=cv2.INTER_AREA)
    alpha = cv2.resize(alpha, (SPROUT_W * S, SPROUT_H * S), interpolation=cv2.INTER_AREA)
    return col, alpha

for i, (lean, height, spread, leaf) in enumerate(((2.0, 30, 58, 12), (-2.5, 26, 64, 11), (3.5, 34, 54, 13), (-1.0, 22, 68, 10))):
    c, al = sprout(i, lean, height, spread, leaf)
    save(f'sprout-{i + 1}', c, al)

# ── Cradles and shadow ────────────────────────────────────────────────────────────────────────────────────
w, h = CRADLE_W * S, CRADLE_H * S
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
jr = H / 2 * S
cyj = -(jr - CRADLE_LIP * S)                                      # the jar's centre, above the cradle
saddle = cyj + np.sqrt(np.clip(jr ** 2 - (xx - w / 2) ** 2, 0, None))   # the jar's bottom curve
m = np.clip(yy - saddle + .7, 0, 1) * np.clip((h - 3 * S) - yy + .7, 0, 1) * np.clip(np.minimum(xx, w - xx) - 1.5 * S + .7, 0, 1)
grain = fbm(h, w, 10 * S) * .5 + noise(h, w * 1, 2 * S) * .15
ring = .5 + .5 * np.sin((yy + grain * 6 * S) / (1.6 * S) + noise(h, w, 30 * S) * 3)
teak = np.array([.74, .52, .32]) * (1 - .3 * ring[..., None]) + np.array([.48, .29, .15]) * .3 * ring[..., None]

lit = np.clip(1.05 - (yy - saddle) / (h * 1.4) - np.abs(xx - w / 2) / (w * 1.6), .55, 1.1)
c = teak * lit[..., None]
lip = np.exp(-((yy - saddle - .8 * S) / (.8 * S)) ** 2) * m
c = c + (1 - c) * lip[..., None] * .35                               # light along the saddle's edge
foot = np.exp(-((yy - (h - 3 * S)) / (1.2 * S)) ** 2)
c = c * (1 - .25 * foot[..., None])
shadow = np.exp(-(((xx - w / 2) / (w * .46)) ** 2 + ((yy - (h - 1.6 * S)) / (1.4 * S)) ** 2)) * .35
rgb = c * m[..., None]
alpha = np.maximum(m, shadow * (1 - m))
rgb = rgb + np.zeros_like(rgb) * 0
save('cradle', np.where(m[..., None] > 0, c, 0.12), alpha)
w, h = 200 * S, 12 * S
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
sh = np.exp(-(((xx - w / 2) / (w * .45)) ** 2 + ((yy - h / 2) / (h * .32)) ** 2)) * .22
save('shadow', np.full((h, w, 3), .12, np.float32), sh)

with open(GEO, 'w') as fh:
    fh.write("// Written by scripts/build-soil-trough.py: the Level sheet's jar, in dp. Do not edit by hand.\n")
    fh.write('export const SOIL = ' + json.dumps({
        'jar': H, 'soilHeight': SOIL_H, 'stripWidth': STRIP_W, 'endWidth': END_W, 'endBlend': END_BLEND, 'glassEnd': CAP, 'glassMid': MID,
        'sprout': {'w': SPROUT_W, 'h': SPROUT_H, 'footX': FOOT[0], 'footY': FOOT[1]},
        'cradle': {'w': CRADLE_W, 'h': CRADLE_H, 'lip': CRADLE_LIP},
    }, indent=2) + ' as const;\n')
print('wrote the jar, soil, sprouts and cradles')
