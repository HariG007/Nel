#!/usr/bin/env python3
"""
Renders the art for the rank reveal on the Ranks tab (PRD 28a): a round stepped pedestal in five finishes (gold
for 1st, silver for 2nd, bronze for 3rd, jade enamel for the top 10, teak for everyone else), the spotlight cone
that falls on it, and a soft pool of light in each finish's colour.

The pedestal uses the same camera as the fallback scenes (looking down 20 degrees), so the potted sprout from
scripts/build-scenes.py stands on its top at the same scale. Metals use a studio environment (two softboxes
and the overhead spot) for their reflections; jade has a clear coat; teak reuses the podium's wood.

    python3 scripts/build-reveal.py

Writes apps/mobile/assets/reveal/*{,@2x,@3x}.png and apps/mobile/src/ui/revealGeometry.ts.
"""
import importlib.util, json, math, os, re
import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
MOBILE = os.path.join(HERE, '..', 'apps', 'mobile')
OUT = os.path.join(MOBILE, 'assets', 'reveal')
spec = importlib.util.spec_from_file_location('podium', os.path.join(HERE, 'build-podium.py'))
podium = importlib.util.module_from_spec(spec); spec.loader.exec_module(podium)
smoothstep = podium.smoothstep

W, H = 160, 118               # dp canvas of the pedestal
SS = 6
CX = 80
GROUND = 94                  # dp: screen y of the floor under the pedestal's centre
PITCH = math.radians(20)
CA, SA = math.cos(PITCH), math.sin(PITCH)
VIEW = np.array([0.0, SA, CA])
KEY = np.array([-0.55, 0.75, 0.45]); KEY /= np.linalg.norm(KEY)   # same key as the scenes
SPOT = np.array([0.0, 1.0, 0.12]); SPOT /= np.linalg.norm(SPOT)   # the overhead spot
FILL = np.array([0.75, 0.25, 0.55]); FILL /= np.linalg.norm(FILL)

# Profile, bottom to top (dp): plinth, step, column, cap.
TOP_H = 54.0
R_BASE, R_STEP, R_COL, R_CAP = 60.0, 54.0, 45.0, 49.0


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def profile(h):
    r = np.full_like(h, R_BASE)
    r = np.where(h > 5.0, R_STEP, r)
    r = np.where(h > 10.0, R_COL, r)
    r = np.where(h > TOP_H - 6.0, R_CAP, r)
    return r


def smooth_profile(hs):
    """The profile sampled densely and smoothed so the edges catch light like real turned metal."""
    r = profile(hs)
    k = max(3, int(round(1.1 / (hs[1] - hs[0]))) | 1)
    r = cv2.GaussianBlur(r.astype(np.float32).reshape(-1, 1), (1, k * 2 + 1), 0).reshape(-1)
    # Slight taper on the column and two thin grooves near its ends.
    col = (hs > 10.5) & (hs < TOP_H - 6.5)
    r = r - col * 0.6 * ((hs - 10.5) / (TOP_H - 17))
    for g in (13.0, TOP_H - 9.0):
        r = r - 0.55 * np.exp(-((hs - g) / 0.45) ** 2)
    # The base sits on the floor with a tiny chamfer.
    r = r - 1.0 * (1 - smoothstep(0.0, 1.2, hs))
    return r


class Frame:
    def __init__(self):
        self.h, self.w = H * SS, W * SS
        self.depth = np.full((self.h, self.w), -np.inf, np.float32)
        self.nrm = np.zeros((self.h, self.w, 3), np.float32)
        self.pos = np.zeros((self.h, self.w, 3), np.float32)

    def splat(self, P, N):
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        sx = (CX + x) * SS
        sy = (GROUND - (y * CA - z * SA)) * SS
        d = z * CA + y * SA
        ix, iy = np.round(sx).astype(np.int64), np.round(sy).astype(np.int64)
        ok = (ix >= 0) & (ix < self.w) & (iy >= 0) & (iy < self.h)
        ix, iy, d, N, P = ix[ok], iy[ok], d[ok], N[ok], P[ok]
        key = iy * self.w + ix
        order = np.lexsort((-d, key))
        key, d = key[order], d[order]
        first = np.ones_like(key, bool); first[1:] = key[1:] != key[:-1]
        idx = order[first]; key = key[first]; d = d[first]
        flat = self.depth.reshape(-1)
        win = d > flat[key]
        key, idx, d = key[win], idx[win], d[win]
        flat[key] = d
        self.nrm.reshape(-1, 3)[key] = N[idx]
        self.pos.reshape(-1, 3)[key] = P[idx]

    def coverage(self):
        m = np.isfinite(self.depth).astype(np.float32)
        return cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))


def build():
    f = Frame()
    phis = np.linspace(0, 2 * np.pi, 4200, endpoint=False)
    hs = np.linspace(0, TOP_H, 1400)
    rs = smooth_profile(hs)
    dr = np.gradient(rs, hs)
    hh, pp = np.meshgrid(hs, phis, indexing='ij')
    rr = np.broadcast_to(rs[:, None], hh.shape)
    dd = np.broadcast_to(dr[:, None], hh.shape)
    P = np.stack([rr * np.cos(pp), hh, rr * np.sin(pp)], -1).reshape(-1, 3)
    N = norm(np.stack([np.cos(pp), -dd, np.sin(pp)], -1).reshape(-1, 3))
    f.splat(P, N)
    # Top disc, on a regular grid (a polar grid crowds its centre).
    top_r = rs[-1]
    g = np.linspace(-top_r, top_r, 1300)
    gx, gz = np.meshgrid(g, g)
    keep = gx ** 2 + gz ** 2 <= (top_r - 0.2) ** 2
    P = np.stack([gx[keep], np.full(int(keep.sum()), TOP_H), gz[keep]], -1)
    N = np.tile(np.array([0, 1, 0], np.float32), (len(P), 1))
    f.splat(P, N)
    cov = f.coverage()
    n = norm(f.nrm)
    cov_b = np.isfinite(f.depth)
    n = np.where(cov_b[..., None], n, 0)
    n = cv2.dilate(n, np.ones((3, 3), np.uint8)) * (1 - cov_b[..., None]) + n * cov_b[..., None]
    return n.astype(np.float32), f.pos, cov


def studio(n):
    """Reflection environment: a dark stage, the overhead spot, two softboxes and a warm floor bounce."""
    Rv = norm(2 * (n @ VIEW)[..., None] * n - VIEW)

    def box(dirv, width):
        dv = np.array(dirv, np.float32); dv /= np.linalg.norm(dv)
        return np.clip(Rv @ dv, 0, 1) ** width

    env = 0.10 + 0.22 * smoothstep(-0.1, 0.9, Rv[..., 1])
    env = env + 2.0 * box(SPOT, 30)
    env = env + 0.9 * box((-0.62, 0.15, 0.78), 14) + 1.7 * box((-0.62, 0.15, 0.78), 180)
    env = env + 0.5 * box((0.70, 0.12, 0.70), 30) + 1.2 * box((0.70, 0.12, 0.70), 260)
    env = env + 0.40 * smoothstep(0.1, -0.6, Rv[..., 1])           # the lit floor below
    # Horizontal studio strips read as "turned metal".
    env = env + 0.18 * np.clip(np.sin(Rv[..., 1] * 26) * 0.5 + 0.5, 0, 1) ** 6 * smoothstep(-0.3, 0.4, Rv[..., 1])
    return env, Rv


def shade(n, pos, finish):
    ndl = np.clip(n @ KEY, 0, 1)
    spot = np.clip(n @ SPOT, 0, 1)
    fill = np.clip(n @ FILL, 0, 1)
    # The spot is brightest at the top centre and falls off down the column.
    fall = 0.35 + 0.65 * smoothstep(-4, TOP_H, pos[..., 1])
    ao = 0.72 + 0.28 * smoothstep(0, 8, pos[..., 1]) - 0.18 * np.exp(-((pos[..., 1] - 10.4) / 0.9) ** 2) - 0.14 * np.exp(-((pos[..., 1] - (TOP_H - 6.2)) / 0.8) ** 2)
    env, Rv = studio(n)
    if finish in ('gold', 'silver', 'bronze'):
        base = {'gold': (1.00, 0.76, 0.34), 'silver': (0.90, 0.92, 0.95), 'bronze': (0.86, 0.52, 0.30)}[finish]
        base = np.array(base, np.float32)
        diff = (0.06 + 0.14 * ndl + 0.22 * spot * fall + 0.04 * fill) * ao
        # Turned rings on the top face catch the spot a little.
        rad = np.sqrt(pos[..., 0] ** 2 + pos[..., 2] ** 2)
        top = (pos[..., 1] > TOP_H - 0.05).astype(np.float32)
        rings = top * (0.10 * np.sin(rad * 5.3) ** 2 + 0.25 * smoothstep(R_CAP, 6, rad) * smoothstep(-R_CAP, R_CAP * 0.4, -pos[..., 2]))
        col = base * diff[..., None] + base * ((env + rings) * ao)[..., None] * 1.0
        # Edge highlights of the spot.
        hv = norm(SPOT + VIEW)
        col = col + (np.clip(n @ hv, 0, 1) ** 80 * 0.6 * fall)[..., None] * (0.6 * base + 0.4)
        return np.clip(col, 0, 1)
    if finish == 'jade':
        base = np.array((0.10, 0.52, 0.30), np.float32)
        diff = (0.20 + 0.50 * ndl + 0.62 * spot * fall + 0.12 * fill) * ao
        rad = np.sqrt(pos[..., 0] ** 2 + pos[..., 2] ** 2)
        top = (pos[..., 1] > TOP_H - 0.05).astype(np.float32)
        col = base * (diff * (1 - top * 0.25 * smoothstep(10, R_CAP, rad)))[..., None]
        ndv = np.clip(n @ VIEW, 0, 1)
        fres = 0.04 + 0.96 * (1 - ndv) ** 5
        coat = (env * 0.55 + 0.4) * fres + np.clip(env - 0.9, 0, 2) * 0.35
        return np.clip(col + coat[..., None] * 0.9, 0, 1)
    # Teak: the podium's wood, turned (grain runs around the column), with a satin finish.
    wood = TEAK_TEX
    ang = np.arctan2(pos[..., 2], pos[..., 0])
    u = (ang / (2 * np.pi)) % 1.0
    v = 0.15 + pos[..., 1] / 110.0
    top = pos[..., 1] > TOP_H - 0.05
    ut = (pos[..., 0] / 140 + 0.5); vt = (pos[..., 2] / 140 + 0.5)
    hgt, wid = wood.shape[:2]
    a1 = wood[(np.clip(v, 0, 0.999) * (hgt - 1)).astype(int), (u * (wid - 1)).astype(int)]
    a2 = wood[(np.clip(vt, 0, 0.999) * (hgt - 1)).astype(int), (np.clip(ut, 0, 0.999) * (wid - 1)).astype(int)]
    alb = np.where(top[..., None], a2, a1)
    diff = (0.30 + 0.62 * ndl + 0.55 * spot * fall + 0.16 * fill) * ao
    hv = norm(SPOT + VIEW)
    sp = np.clip(n @ hv, 0, 1) ** 26 * 0.22 * fall + np.clip(env - 1.0, 0, 2) * 0.08
    return np.clip(alb * diff[..., None] + sp[..., None], 0, 1)


def contact(cov):
    """A soft shadow and a pool of light on the floor around the base (alpha over transparent)."""
    y, x = np.mgrid[0:H * SS, 0:W * SS].astype(np.float32) / SS
    d = ((x - CX) / (R_BASE + 3)) ** 2 + ((y - GROUND) / ((R_BASE + 3) * SA)) ** 2
    shadow = np.exp(-d * 3.0) * 0.55
    return shadow * (1 - cov)


def save(name, rgba, scales=(3, 2, 1), dp=None):
    os.makedirs(OUT, exist_ok=True)
    u8 = (np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8)
    bgra = cv2.cvtColor(u8, cv2.COLOR_RGBA2BGRA)
    h, w = bgra.shape[:2]
    dw, dh = dp if dp else (w / SS, h / SS)
    for s in scales:
        suffix = '' if s == 1 else f'@{s}x'
        cv2.imwrite(os.path.join(OUT, f'{name}{suffix}.png'), cv2.resize(bgra, (round(dw * s), round(dh * s)), interpolation=cv2.INTER_AREA))


def spot_cone():
    """The light falling from above: a soft cone with faint dust, 300 x 460 dp, white (tinted in the app)."""
    w, h = 300, 460
    k = 2
    y, x = np.mgrid[0:h * k, 0:w * k].astype(np.float32) / k
    top_half, bottom_half = 20.0, 128.0
    t = y / h
    half = top_half + (bottom_half - top_half) * t
    edge = 1 - smoothstep(0.55, 1.0, np.abs(x - w / 2) / half)
    body = edge * (0.30 + 0.70 * (1 - t) ** 0.8) * smoothstep(0.0, 0.10, t) * (1 - smoothstep(0.78, 1.0, t))
    # The bright source at the top and a few slow streaks.
    src = np.exp(-(((x - w / 2) / 26) ** 2 + ((y - 4) / 18) ** 2)) * 0.9
    streak = 0.85 + 0.15 * np.sin((x - w / 2) / half * 9.0 + 1.3) * np.sin((x - w / 2) / half * 3.7)
    rng = np.random.default_rng(5)
    dust = np.zeros_like(x)
    for _ in range(70):
        px, py = rng.uniform(-1, 1), rng.uniform(0.12, 0.95)
        cx = w / 2 + px * (top_half + (bottom_half - top_half) * py) * 0.8
        cy = py * h
        r = rng.uniform(0.6, 1.4)
        dust += np.exp(-(((x - cx) ** 2 + (y - cy) ** 2) / (2 * r * r))) * rng.uniform(0.2, 0.6)
    # Dust is not baked in: the app floats its own motes through the beam.
    a = np.clip(body * streak * 0.34 + src, 0, 1)
    a = cv2.GaussianBlur(a, (0, 0), 1.2)
    rgba = np.zeros((h * k, w * k, 4), np.float32)
    rgba[..., :3] = np.array((1.0, 0.98, 0.93), np.float32)
    rgba[..., 3] = a
    u8 = (np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8)
    bgra = cv2.cvtColor(u8, cv2.COLOR_RGBA2BGRA)
    os.makedirs(OUT, exist_ok=True)
    cv2.imwrite(os.path.join(OUT, 'spot@2x.png'), bgra)
    cv2.imwrite(os.path.join(OUT, 'spot.png'), cv2.resize(bgra, (w, h), interpolation=cv2.INTER_AREA))
    return w, h


def fbm(h, w, seed, octaves=5, base=6):
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32); amp = 1.0; total = 0.0
    for o in range(octaves):
        gh, gw = base * 2 ** o, max(2, int(base * 2 ** o * w / h))
        g = rng.random((gh + 1, gw + 1)).astype(np.float32)
        out += cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC) * amp
        total += amp; amp *= 0.55
    out /= total
    return (out - out.min()) / (out.max() - out.min() + 1e-6)


def mist(name, seed):
    """Slow haze inside the beam: soft noise, stretched along the light, held inside the cone (white, low alpha)."""
    w, h = 300, 460
    k = 2
    y, x = np.mgrid[0:h * k, 0:w * k].astype(np.float32) / k
    t = y / h
    half = 20.0 + 108.0 * t
    inside = (1 - smoothstep(0.35, 0.95, np.abs(x - w / 2) / half)) * smoothstep(0.04, 0.22, t) * (1 - smoothstep(0.72, 1.0, t))
    n = fbm(h * k // 14, w * k // 4, seed, octaves=4, base=3)   # stretched along the light: soft streaks
    n = cv2.resize(n, (w * k, h * k), interpolation=cv2.INTER_CUBIC)
    n = cv2.GaussianBlur(n, (0, 0), 4 * k)
    wisps = smoothstep(0.40, 0.90, n)
    a = np.clip(wisps * inside * 0.17, 0, 1)
    rgba = np.zeros((h * k, w * k, 4), np.float32)
    rgba[..., :3] = np.array((1.0, 0.98, 0.94), np.float32)
    rgba[..., 3] = a
    u8 = (np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8)
    bgra = cv2.cvtColor(u8, cv2.COLOR_RGBA2BGRA)
    cv2.imwrite(os.path.join(OUT, f'{name}@2x.png'), bgra)
    cv2.imwrite(os.path.join(OUT, f'{name}.png'), cv2.resize(bgra, (w, h), interpolation=cv2.INTER_AREA))


GLOW = {
    'gold': (1.00, 0.78, 0.30), 'silver': (0.82, 0.88, 0.96), 'bronze': (0.96, 0.60, 0.34),
    'jade': (0.30, 0.86, 0.50), 'teak': (1.00, 0.86, 0.62),
}


def glow(name, rgb):
    """A halo behind the pedestal and a pool on the floor, 320 x 240 dp, in the finish's colour."""
    w, h = 320, 240
    k = 2
    y, x = np.mgrid[0:h * k, 0:w * k].astype(np.float32) / k
    halo = np.exp(-(((x - w / 2) / 92) ** 2 + ((y - 104) / 88) ** 2) * 1.6)
    pool = np.exp(-(((x - w / 2) / 120) ** 2 + ((y - 186) / 26) ** 2) * 1.4)
    # Fade to nothing well inside the edges, so the image never shows a box.
    win = (1 - smoothstep(0.62, 0.98, np.abs(x - w / 2) / (w / 2))) * (1 - smoothstep(0.70, 0.98, np.abs(y - h / 2) / (h / 2)))
    a = np.clip(halo * 0.55 + pool * 0.75, 0, 1) * win
    rgba = np.zeros((h * k, w * k, 4), np.float32)
    rgba[..., :3] = np.array(rgb, np.float32)
    rgba[..., 3] = a
    u8 = (np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8)
    bgra = cv2.cvtColor(u8, cv2.COLOR_RGBA2BGRA)
    cv2.imwrite(os.path.join(OUT, f'glow-{name}@2x.png'), bgra)
    cv2.imwrite(os.path.join(OUT, f'glow-{name}.png'), cv2.resize(bgra, (w, h), interpolation=cv2.INTER_AREA))
    return w, h


TEAK_TEX = None

if __name__ == '__main__':
    if os.path.isdir(OUT):
        for old in os.listdir(OUT):
            os.remove(os.path.join(OUT, old))
    TEAK_TEX = podium.wood(1024, 1024, 37, podium.TEAK, ring=10)
    n, pos, cov = build()
    sh = contact(cov)
    for fin in ('gold', 'silver', 'bronze', 'jade', 'teak'):
        col = shade(n, pos, fin)
        rgba = np.zeros((H * SS, W * SS, 4), np.float32)
        total = np.maximum(cov + sh, 1e-6)
        rgba[..., :3] = (col * cov[..., None] + np.array((0.02, 0.02, 0.02)) * sh[..., None]) / total[..., None]
        rgba[..., 3] = np.clip(cov + sh, 0, 1)
        save(f'pedestal-{fin}', rgba)
    sw, sh_ = spot_cone()
    mist('mist-a', 21)
    mist('mist-b', 58)
    gw, gh = 0, 0
    for name, rgb in GLOW.items():
        gw, gh = glow(name, rgb)
    geo = {
        'width': W, 'height': H,
        # Where the top of the pedestal is, at its centre (the pot's ground goes here).
        'topX': CX, 'topY': round(GROUND - TOP_H * CA, 2),
        'groundY': GROUND,
        'spotWidth': sw, 'spotHeight': sh_,
        'glowWidth': gw, 'glowHeight': gh,
    }
    body = json.dumps(geo, indent=2).replace('"', "'")
    with open(os.path.join(MOBILE, 'src', 'ui', 'revealGeometry.ts'), 'w') as f:
        f.write('// Written by scripts/build-reveal.py. Do not edit by hand.\n')
        f.write('export const REVEAL = ' + re.sub(r"'(\w+)':", r'\1:', body) + ' as const;\n')
    print('reveal art written to', os.path.normpath(OUT))
