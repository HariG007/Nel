#!/usr/bin/env python3
"""
Renders the small scenes behind Nel's fallback states, in 3D: a terracotta pot (a true lathe profile with its
rolled rim, inner wall and soil), a mustard sprout (heart-shaped seed leaves, upright and drooping), a teak
seed tray, a glass cloche on a walnut plate (front and back halves, so the pot sits inside it), a small
cumulus cloud, and enamel status decals printed on the pot (error, offline, paused).

How: a small point-splat renderer with a z-buffer and deferred shading. Surfaces are sampled densely, projected
through one camera (looking down 20 degrees), lit by a key light from the upper left, a fill light, sky
ambient and Blinn specular; glass uses Schlick Fresnel and a soft studio environment. Rendered at 6x and
downsampled for anti-aliasing. Procedural textures, no photos or licences.

    python3 scripts/build-scenes.py

Writes apps/mobile/assets/scenes/*{,@2x,@3x}.png and apps/mobile/src/ui/sceneGeometry.ts.
"""
import importlib.util, json, math, os, re
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
MOBILE = os.path.join(HERE, '..', 'apps', 'mobile')
OUT = os.path.join(MOBILE, 'assets', 'scenes')
spec = importlib.util.spec_from_file_location('podium', os.path.join(HERE, 'build-podium.py'))
podium = importlib.util.module_from_spec(spec); spec.loader.exec_module(podium)
smoothstep = podium.smoothstep

BASE_W, BASE_H = 160, 140    # dp: the box a scene takes in a layout
PAD_X, PAD_B = 14, 10        # dp: room on the sides and below for soft shadows (they spill outside the box)
W, H = BASE_W + 2 * PAD_X, BASE_H + PAD_B   # dp canvas (every layer shares it)
SS = 6                       # render scale (px per dp): 2x the 3x output, for anti-aliasing
GROUND = 124                 # dp: screen y of the ground under the pot's centre
CX = BASE_W / 2 + PAD_X
PITCH = math.radians(20)
CA, SA = math.cos(PITCH), math.sin(PITCH)
VIEW = np.array([0.0, SA, CA])                       # towards the camera
KEY = np.array([-0.55, 0.75, 0.45]); KEY /= np.linalg.norm(KEY)
FILL = np.array([0.75, 0.25, 0.55]); FILL /= np.linalg.norm(FILL)
PLATE_LIFT = 4.0             # dp: the plate under the cloche lifts the pot this much
rng = np.random.default_rng(11)


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Frame:
    """Z-buffered G-buffer at SS px per dp."""
    def __init__(self):
        self.h, self.w = H * SS, W * SS
        self.depth = np.full((self.h, self.w), -np.inf, np.float32)
        self.nrm = np.zeros((self.h, self.w, 3), np.float32)
        self.alb = np.zeros((self.h, self.w, 3), np.float32)
        self.mat = np.zeros((self.h, self.w, 3), np.float32)      # spec, shininess, ao
        self.extra = np.zeros((self.h, self.w), np.float32)       # decal coverage

    def splat(self, P, N, A, M, lift=0.0, E=None):
        """P, N: (n,3) world points and normals; A: (n,3) albedo; M: (n,3) spec, shininess, ao."""
        x, y, z = P[:, 0], P[:, 1] + lift, P[:, 2]
        sx = (CX + x) * SS
        sy = (GROUND - (y * CA - z * SA)) * SS
        d = z * CA + y * SA
        ix, iy = np.round(sx).astype(np.int64), np.round(sy).astype(np.int64)
        ok = (ix >= 0) & (ix < self.w) & (iy >= 0) & (iy < self.h)
        E = np.zeros(len(P), np.float32) if E is None else E
        ix, iy, d, N, A, M, E = ix[ok], iy[ok], d[ok], N[ok], A[ok], M[ok], E[ok]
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
        self.alb.reshape(-1, 3)[key] = A[idx]
        self.mat.reshape(-1, 3)[key] = M[idx]
        self.extra.reshape(-1)[key] = E[idx]

    def coverage(self):
        m = np.isfinite(self.depth).astype(np.float32)
        return cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))

    def shade(self):
        n = norm(self.nrm)
        alb, spec, shin, ao = self.alb, self.mat[..., 0], self.mat[..., 1], self.mat[..., 2]
        kd = np.clip(n @ KEY, 0, 1)
        fd = np.clip(n @ FILL, 0, 1)
        sky = 0.5 + 0.5 * n[..., 1]                                  # hemispheric ambient
        light = 0.44 * sky + 0.86 * kd + 0.26 * fd
        hv = norm(KEY + VIEW)
        sp = np.clip(n @ hv, 0, 1) ** np.maximum(shin, 1) * spec
        rim = (1 - np.clip(n @ VIEW, 0, 1)) ** 3 * 0.08
        col = alb * (light * ao)[..., None] + (sp + rim)[..., None]
        # Fill tiny gaps between splats from their neighbours.
        cov = np.isfinite(self.depth)
        filled = cv2.dilate(col * cov[..., None], np.ones((3, 3), np.uint8))
        col = np.where(cov[..., None], col, filled)
        return np.clip(col, 0, 1), self.coverage()


def lathe(profile, hs, phis, inward=False):
    """Points and normals of a surface of revolution r(h). Returns P, N, phi, h."""
    hh, pp = np.meshgrid(hs, phis, indexing='ij')
    r = profile(hh)
    dr = np.gradient(r, hs, axis=0)
    P = np.stack([r * np.cos(pp), hh, r * np.sin(pp)], -1).reshape(-1, 3)
    N = np.stack([np.cos(pp), -dr, np.sin(pp)], -1).reshape(-1, 3)
    N = norm(N) * (-1 if inward else 1)
    return P, N, pp.reshape(-1), hh.reshape(-1)


def tex_sample(img, u, v):
    """Sample an (h, w, 3) texture at u, v in 0..1 (wrapping)."""
    h, w = img.shape[:2]
    return img[(np.mod(v, 1) * (h - 1)).astype(int), (np.mod(u, 1) * (w - 1)).astype(int)]


# ── Terracotta pot ────────────────────────────────────────────────────────────────────────────────────────
POT_H, RIM_H, RIM_R, BASE_R, BODY_R, WALL, SOIL_H = 50.0, 11.0, 34.5, 22.0, 31.0, 2.6, 44.5


def pot_profile(h):
    body = BASE_R + (BODY_R - BASE_R) * (np.clip(h, 0, None) / (POT_H - RIM_H)) ** 0.92
    # Step out to the rolled rim with a small fillet, and a slight outward flare up the rim.
    t = smoothstep(POT_H - RIM_H - 1.6, POT_H - RIM_H + 0.8, h)
    rim = RIM_R - 0.8 + 0.8 * np.clip((h - (POT_H - RIM_H)) / RIM_H, 0, 1)
    return body * (1 - t) + rim * t


def terracotta_tex():
    n = 1024
    base = np.array([0.86, 0.47, 0.29], np.float32)
    mott = podium.fbm(n, n, rng, 120, 4)
    fine = podium.smooth_noise(n, n, 3, rng)
    tex = base * (1 + 0.07 * mott + 0.035 * fine)[..., None]
    speck = (rng.random((n, n)) < 0.0035).astype(np.float32)
    speck = cv2.GaussianBlur(speck, (0, 0), 1.0) * 2.0
    grit = np.clip(cv2.GaussianBlur((rng.random((n, n)) < 0.002).astype(np.float32), (0, 0), 1.2) * 3, 0, 1)
    tex = tex * (1 - 0.12 * speck)[..., None] + np.array([0.95, 0.80, 0.62]) * (0.05 * grit)[..., None]
    return np.clip(tex, 0, 1)


def soil_tex():
    n = 1024
    base = np.array([0.30, 0.20, 0.13], np.float32)
    g = podium.smooth_noise(n, n, 2, rng) * 0.18 + podium.smooth_noise(n, n, 7, rng) * 0.10
    crumbs = (rng.random((n, n)) < 0.02).astype(np.float32)
    crumbs = cv2.dilate(crumbs, np.ones((3, 3), np.uint8)); crumbs = cv2.GaussianBlur(crumbs, (0, 0), 1.2)
    tex = base * (1 + g)[..., None] * (1 + 0.25 * crumbs)[..., None]
    perlite = (rng.random((n, n)) < 0.0012).astype(np.float32)
    perlite = cv2.GaussianBlur(cv2.dilate(perlite, np.ones((4, 4), np.uint8)), (0, 0), 1.0)
    tex = tex * (1 - perlite[..., None]) + np.array([0.86, 0.84, 0.78]) * perlite[..., None]
    return np.clip(tex, 0, 1), crumbs


DECAL_H, DECAL_R = 22.0, 10.8     # dp: decal centre height on the body, and its radius along the surface
T_CACHE = {}


def pot_layer(decal=None):
    """The pot. With `decal` (top colour, bottom colour, icon) it returns only the enamel decal printed on the
    pot's front (shaded on the pot's own curved surface), for the app to lay over the plain pot."""
    f = Frame()
    T = T_CACHE.setdefault('t', terracotta_tex())
    phis = np.linspace(0, 2 * np.pi, 3200, endpoint=False)
    # Outer wall.
    P, N, ph, hh = lathe(pot_profile, np.linspace(0, POT_H - 1.2, 760), phis)
    A = tex_sample(T, ph / (2 * np.pi) * 3, hh / POT_H)
    under_rim = 1 - 0.38 * np.exp(-np.clip(POT_H - RIM_H - hh, 0, None) / 2.4) * (hh < POT_H - RIM_H + 0.5)
    foot = 1 - 0.18 * np.exp(-hh / 3.0)
    M = np.stack([np.full_like(hh, 0.05), np.full_like(hh, 9.0), under_rim * foot], -1)
    E = None
    if decal:
        top, bottom, icon = decal
        r = pot_profile(hh)
        s_arc = (ph - np.pi / 2) * r                      # along the surface from the front centre
        dh = hh - DECAL_H
        dist = np.hypot(s_arc, dh)
        E = smoothstep(DECAL_R + 0.35, DECAL_R - 0.35, dist).astype(np.float32)
        t = np.clip((DECAL_H + DECAL_R - hh) / (2 * DECAL_R), 0, 1)[:, None]
        enamel = np.array(top) * (1 - t) + np.array(bottom) * t
        ring = smoothstep(DECAL_R - 1.6, DECAL_R - 1.1, dist) * smoothstep(DECAL_R + 0.1, DECAL_R - 0.4, dist)
        g = GLYPHS.setdefault(icon, glyph(icon, 15 * 20, 24 * 20))
        gi = np.clip(((-dh) / 24 + 0.5) * (g.shape[0] - 1), 0, g.shape[0] - 1).astype(int)
        gj = np.clip((s_arc / 24 + 0.5) * (g.shape[1] - 1), 0, g.shape[1] - 1).astype(int)
        ic = g[gi, gj] * (dist < DECAL_R - 1.8)
        white = np.array([0.99, 0.97, 0.94])
        dec = enamel * (1 - ic[:, None]) + white * ic[:, None]
        dec = dec * (1 - ring[:, None]) + np.array([0.98, 0.93, 0.84]) * ring[:, None]
        A = A * (1 - E[:, None]) + np.clip(dec * 1.18, 0, 1) * E[:, None]
        # A domed enamel: the normal leans outward near the edge, and it is glossy.
        lean = smoothstep(DECAL_R - 3.5, DECAL_R, dist) * E * 0.9
        ux = np.where(dist > 1e-6, s_arc / np.maximum(dist, 1e-6), 0)
        uy = np.where(dist > 1e-6, dh / np.maximum(dist, 1e-6), 0)
        tang = np.stack([-np.sin(ph), np.zeros_like(ph), np.cos(ph)], -1)
        N = norm(N + lean[:, None] * (ux[:, None] * tang + uy[:, None] * np.array([0, 1.0, 0])))
        M = M * (1 - E[:, None]) + np.stack([np.full_like(hh, 0.75), np.full_like(hh, 70.0), np.ones_like(hh)], -1) * E[:, None]
    f.splat(P, N, A, M, E=E)
    # Rolled lip: a half-round from the outer rim over to the inner wall.
    lip_r = WALL / 2
    lip_c = RIM_R - lip_r
    s = np.linspace(0, np.pi, 160)
    ss, pp = np.meshgrid(s, phis, indexing='ij')
    rr = lip_c + lip_r * np.cos(ss)
    yy = POT_H - 1.2 + 1.2 * np.sin(ss)
    P = np.stack([rr * np.cos(pp), yy, rr * np.sin(pp)], -1).reshape(-1, 3)
    N = norm(np.stack([np.cos(ss) * np.cos(pp), np.sin(ss) * 1.6, np.cos(ss) * np.sin(pp)], -1).reshape(-1, 3))
    A = tex_sample(T, pp.reshape(-1) / (2 * np.pi) * 3, np.full(P.shape[0], 0.98)) * 1.06
    M = np.stack([np.full(len(P), 0.07), np.full(len(P), 10.0), np.ones(len(P))], -1)
    f.splat(P, N, A, M)
    # Inner wall above the soil (seen at the back), darker as it goes down.
    P, N, ph, hh = lathe(lambda h: np.full_like(h, RIM_R - WALL), np.linspace(SOIL_H - 0.5, POT_H - 1.1, 120), phis, inward=True)
    A = tex_sample(T, ph / (2 * np.pi) * 3, hh / POT_H) * 0.92
    M = np.stack([np.full_like(hh, 0.02), np.full_like(hh, 6.0), 0.45 + 0.45 * smoothstep(SOIL_H, POT_H - 1, hh)], -1)
    f.splat(P, N, A, M)
    # Soil: a disc with crumbs and a little mound, darker at the edge under the rim.
    S_, crumbs = soil_tex()
    rad = np.sqrt(np.linspace(0, 1, 300)) * (RIM_R - WALL)
    rr, pp = np.meshgrid(rad, np.linspace(0, 2 * np.pi, 2600, endpoint=False), indexing='ij')
    x, z = rr * np.cos(pp), rr * np.sin(pp)
    u, v = (x / (2 * RIM_R) + 0.5), (z / (2 * RIM_R) + 0.5)
    bump = tex_sample(crumbs[..., None].repeat(3, -1), u.reshape(-1) * 2, v.reshape(-1) * 2)[:, 0]
    mound = 0.9 * (1 - (rr / (RIM_R - WALL)) ** 2)
    y = SOIL_H + mound.reshape(-1) + 0.35 * bump
    P = np.stack([x.reshape(-1), y, z.reshape(-1)], -1)
    gx = np.gradient(bump.reshape(rr.shape), axis=1).reshape(-1)
    N = norm(np.stack([0.15 * gx + x.reshape(-1) * 0.02, np.ones_like(y), 0.15 * gx + z.reshape(-1) * 0.02], -1))
    A = tex_sample(S_, u.reshape(-1) * 2, v.reshape(-1) * 2)
    edge = 1 - 0.45 * smoothstep(0.75, 1.0, (rr / (RIM_R - WALL)).reshape(-1))
    M = np.stack([np.full_like(y, 0.03), np.full_like(y, 6.0), edge], -1)
    f.splat(P, N, A, M)
    col, cov = f.shade()
    if decal:
        # Only the decal, with a soft gloss window across the enamel.
        y, x = np.mgrid[0:H * SS, 0:W * SS].astype(np.float32) / SS
        cyd = GROUND - DECAL_H * CA
        gloss = np.exp(-(((x - CX + 2.5) / 6.5) ** 2 + ((y - cyd + 4.2) / 2.6) ** 2) ** 1.4) * 0.35
        out = np.zeros((H * SS, W * SS, 4), np.float32)
        a = cv2.GaussianBlur(f.extra, (0, 0), 0.6) * cov
        out[..., :3] = np.clip(col + gloss[..., None] * a[..., None], 0, 1)
        out[..., 3] = a
        return out
    return finish(col, cov, shadow=ground_shadow(BASE_R + 6, 7.0, 0.42))


GLYPHS = {}


def ground_shadow(rx, ry, strength, cx=0.0):
    """A soft contact shadow on the ground plane (dp radii), as an alpha map at SS."""
    y, x = np.mgrid[0:H * SS, 0:W * SS].astype(np.float32) / SS
    d = ((x - CX - cx) / rx) ** 2 + ((y - GROUND) / ry) ** 2
    core = np.exp(-d * 2.2) * strength
    wide = np.exp(-d * 0.6) * strength * 0.35
    # Always fade out well inside the canvas, so no shadow ever ends in a straight cut.
    edge = (1 - smoothstep(W / 2 - 16, W / 2 - 2, np.abs(x - CX))) * (1 - smoothstep(H - 9, H - 1, y))
    return np.clip(core + wide, 0, 1) * edge


def finish(col, cov, shadow=None, tint=(0.22, 0.15, 0.10)):
    rgba = np.zeros((H * SS, W * SS, 4), np.float32)
    rgba[..., :3] = col
    rgba[..., 3] = cov
    if shadow is not None:
        a = shadow * (1 - cov)
        total = np.maximum(cov + a, 1e-6)
        rgba[..., :3] = (col * cov[..., None] + np.array(tint, np.float32) * a[..., None]) / total[..., None]
        rgba[..., 3] = np.clip(cov + a, 0, 1)
    return rgba


# ── Sprout (2D, painted to match the light) ───────────────────────────────────────────────────────────────
def supersample_poly(pts):
    big = 2
    img = Image.new('L', (W * SS * big, H * SS * big), 0)
    ImageDraw.Draw(img).polygon([(x * SS * big, y * SS * big) for x, y in pts], fill=255)
    return np.asarray(img.resize((W * SS, H * SS), Image.LANCZOS), np.float32) / 255


def cotyledon(base, angle, length, width, droop=0.0):
    """A mustard seed leaf: heart-shaped with a notch at its tip."""
    a = math.radians(angle)
    d = np.array([math.cos(a), math.sin(a)]); nrm = np.array([-d[1], d[0]])
    pts = []
    for t in np.linspace(0, 2 * np.pi, 240):
        hx = 16 * math.sin(t) ** 3
        hy = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        along = (17 - hy) / 29.5                      # 0 at the point (the base), 1 at the notch
        across = hx / 32
        p = np.array(base) + d * along * length + nrm * across * width
        p = p + np.array([0, droop * along ** 2 * length * 0.45])
        pts.append(tuple(p))
    return pts, d, nrm


def over(dst, rgb, a):
    a = np.clip(a, 0, 1)[..., None]
    dst[..., :3] = dst[..., :3] * (1 - a) + rgb * a
    dst[..., 3:] = dst[..., 3:] * (1 - a) + a


def paint_leaf(img, base, angle, length, width, droop=0.0, tone=1.0):
    pts, d, nrm = cotyledon(base, angle, length, width, droop)
    m = supersample_poly(pts)
    y, x = np.mgrid[0:H * SS, 0:W * SS].astype(np.float32) / SS
    rel = np.stack([x - base[0], y - base[1]], -1)
    along = np.clip((rel @ d) / length, 0, 1)
    across = rel @ nrm
    sdf_in = cv2.distanceTransform((m > 0.5).astype(np.uint8), cv2.DIST_L2, 5) / SS
    deep = np.array([0.17, 0.44, 0.16]); mid = np.array([0.32, 0.64, 0.23]); light = np.array([0.64, 0.85, 0.40])
    t = np.clip(along * 0.9 + 0.1, 0, 1)[..., None]
    col = deep * (1 - t) + mid * t
    # Thin tissue glows a little at the edge; the blade is cupped, lit on one half.
    edge = np.exp(-sdf_in / 1.3)[..., None]
    col = col * (1 - 0.35 * edge) + light * 0.35 * edge
    cup = np.tanh(across * 0.7)
    side = np.sign(nrm[0] * KEY[0] - nrm[1] * KEY[1] + 1e-6)
    col = col * (0.88 + 0.16 * (-cup * side))[..., None] * tone
    vein = np.exp(-(across / 0.35) ** 2) * (along > 0.08) * (along < 0.85) * 0.12
    col = col + vein[..., None] * np.array([0.8, 0.95, 0.7])
    sheen = np.exp(-((along - 0.45) / 0.2) ** 2 - ((across + width * 0.14 * side) / (width * 0.16)) ** 2) * 0.15
    col = col + sheen[..., None]
    over(img, np.clip(col, 0, 1), m)


def paint_stem(img, pts, width):
    big = 2
    canvas = Image.new('L', (W * SS * big, H * SS * big), 0)
    ImageDraw.Draw(canvas).line([(x * SS * big, y * SS * big) for x, y in pts], fill=255, width=int(width * SS * big), joint='curve')
    m = np.asarray(canvas.resize((W * SS, H * SS), Image.LANCZOS), np.float32) / 255
    y, x = np.mgrid[0:H * SS, 0:W * SS].astype(np.float32) / SS
    # Pale hypocotyl, faintly pink at the soil like mustard and radish.
    up = smoothstep(pts[0][1], pts[0][1] - 14, y)
    col = np.array([0.82, 0.62, 0.58]) * (1 - up)[..., None] + np.array([0.60, 0.80, 0.46]) * up[..., None]
    dist = cv2.distanceTransform((m > 0.5).astype(np.uint8), cv2.DIST_L2, 5) / SS
    col = col * (0.80 + 0.26 * np.clip(dist / (width * 0.5), 0, 1))[..., None]
    over(img, np.clip(col, 0, 1), m)


def bezier(p0, p1, p2, n=40):
    t = np.linspace(0, 1, n)[:, None]
    return [tuple(v) for v in ((1 - t) ** 2 * np.array(p0) + 2 * (1 - t) * t * np.array(p1) + t ** 2 * np.array(p2))]


SOIL_SCREEN_Y = GROUND - (SOIL_H + 0.9) * CA        # where the stem meets the soil, on screen (dp)
STEM = (CX, SOIL_SCREEN_Y)


def sprout_layer(wilted=False):
    img = np.zeros((H * SS, W * SS, 4), np.float32)
    bx, by = STEM
    # Contact shadow of the stem on the soil, first, so the stem sits on it.
    y, x = np.mgrid[0:H * SS, 0:W * SS].astype(np.float32) / SS
    over(img, np.array([0.12, 0.08, 0.05]), np.exp(-(((x - bx - 2.0) / 3.2) ** 2 + ((y - by - 0.6) / 1.1) ** 2)) * 0.5)
    if not wilted:
        tip = (bx + 1.0, by - 31)
        paint_stem(img, bezier((bx, by + 1.0), (bx - 3.5, by - 15), tip), 2.2)
        paint_leaf(img, tip, -160, 20, 17, tone=0.97)
        paint_leaf(img, tip, -22, 21, 17.5, tone=1.02)
    else:
        tip = (bx + 13.5, by - 21)
        paint_stem(img, bezier((bx, by + 1.0), (bx + 3, by - 33), tip), 2.1)
        paint_leaf(img, tip, 160, 17, 14.5, droop=0.9, tone=0.80)
        paint_leaf(img, tip, 32, 18, 14.5, droop=0.9, tone=0.76)
    return img


SPROUT_TIP = (STEM[0] + 1.0, STEM[1] - 31)


def sprout_parts():
    """The upright sprout as three layers for the grow animation: the stem (with its contact shadow) and each
    seed leaf on its own, so the stem can rise from the soil and the leaves unfold at its tip."""
    bx, by = STEM
    tip = SPROUT_TIP
    stem = np.zeros((H * SS, W * SS, 4), np.float32)
    y, x = np.mgrid[0:H * SS, 0:W * SS].astype(np.float32) / SS
    over(stem, np.array([0.12, 0.08, 0.05]), np.exp(-(((x - bx - 2.0) / 3.2) ** 2 + ((y - by - 0.6) / 1.1) ** 2)) * 0.5)
    paint_stem(stem, bezier((bx, by + 1.0), (bx - 3.5, by - 15), tip), 2.2)
    left = np.zeros((H * SS, W * SS, 4), np.float32)
    paint_leaf(left, tip, -160, 20, 17, tone=0.97)
    right = np.zeros((H * SS, W * SS, 4), np.float32)
    paint_leaf(right, tip, -22, 21, 17.5, tone=1.02)
    return stem, left, right


# ── Seed tray (teak box with soil, in the same camera) ───────────────────────────────────────────────────
def tray_layer():
    f = Frame()
    teak = podium.wood(1024, 1024, 77, podium.TEAK, ring=9)
    TW, TD, TH, T = 120.0, 64.0, 15.0, 3.0
    SOIL = 10.5
    hx, hz = TW / 2, TD / 2

    def plane(u0, u1, v0, v1, nu, nv, fn, normal, tex_uv, albedo, spec=0.1, shin=18, ao=None):
        us, vs = np.meshgrid(np.linspace(u0, u1, nu), np.linspace(v0, v1, nv), indexing='ij')
        u, v = us.reshape(-1), vs.reshape(-1)
        P = fn(u, v)
        N = np.tile(np.array(normal, np.float32), (len(P), 1))
        uu, vv = tex_uv(u, v)
        A = tex_sample(albedo, uu, vv)
        a = ao(u, v) if ao else np.ones(len(P))
        M = np.stack([np.full(len(P), spec), np.full(len(P), shin), a], -1)
        f.splat(P, N, A, M)

    # Soil with furrows.
    S_, _crumbs = soil_tex()
    us, vs = np.meshgrid(np.linspace(-hx + T, hx - T, 1400), np.linspace(-hz + T, hz - T, 800), indexing='ij')
    ph = (us + hx) / (TW - 2 * T) * np.pi * 10
    y = SOIL + 0.55 * np.cos(ph)
    P = np.stack([us.reshape(-1), y.reshape(-1), vs.reshape(-1)], -1)
    slope = (-0.55 * np.sin(ph) * np.pi * 10 / (TW - 2 * T)).reshape(-1)
    N = norm(np.stack([-slope, np.ones(us.size), np.zeros(us.size)], -1))
    A = tex_sample(S_, (us.reshape(-1) + hx) / TW * 2, (vs.reshape(-1) + hz) / TD)
    edge = np.minimum(np.minimum(us + hx - T, hx - T - us), np.minimum(vs + hz - T, hz - T - vs)).reshape(-1)
    M = np.stack([np.full(len(P), 0.03), np.full(len(P), 6.0), 0.55 + 0.45 * smoothstep(0, 6, edge)], -1)
    f.splat(P, N, A, M)
    # Inner back wall and inner side walls (above the soil).
    plane(-hx + T, hx - T, SOIL, TH, 900, 80, lambda u, v: np.stack([u, v, np.full_like(u, -hz + T)], -1), (0, 0, 1),
          lambda u, v: ((u + hx) / TW, (v / TH) * 0.15 + 0.3), teak * 0.92, ao=lambda u, v: 0.55 + 0.45 * smoothstep(SOIL, TH, v))
    for side in (-1, 1):
        plane(-hz + T, hz - T, SOIL, TH, 500, 80, lambda u, v, s=side: np.stack([np.full_like(u, s * (hx - T)), v, u], -1), (-side, 0, 0),
              lambda u, v: ((u + hz) / TD, (v / TH) * 0.15 + 0.5), teak * 0.88, ao=lambda u, v: 0.5 + 0.5 * smoothstep(SOIL, TH, v))
    # Top edges of the four walls.
    for (x0, x1, z0, z1) in ((-hx, hx, -hz, -hz + T), (-hx, hx, hz - T, hz), (-hx, -hx + T, -hz, hz), (hx - T, hx, -hz, hz)):
        plane(x0, x1, z0, z1, max(40, int((x1 - x0) * 12)), max(40, int((z1 - z0) * 12)),
              lambda u, v: np.stack([u, np.full_like(u, TH), v], -1), (0, 1, 0), lambda u, v: ((u + hx) / TW, (v + hz) / TD * 0.2), teak * 1.08, spec=0.14, shin=24)
    # Outer front wall.
    plane(-hx, hx, 0, TH, 1500, 220, lambda u, v: np.stack([u, v, np.full_like(u, hz)], -1), (0, 0, 1),
          lambda u, v: ((u + hx) / TW, v / TH * 0.25), teak, spec=0.12, shin=20, ao=lambda u, v: 0.78 + 0.22 * smoothstep(0, 4, v))
    col, cov = f.shade()
    return finish(col, cov, shadow=ground_shadow(hx + 6, 9, 0.35))


# ── Walnut plate and glass cloche ────────────────────────────────────────────────────────────────────────
DOME_R, DOME_H, PLATE_R = 49.0, 98.0, 57.0


def plate_layer():
    f = Frame()
    walnut = podium.wood(1024, 1024, 91, podium.WALNUT, ring=8)
    phis = np.linspace(0, 2 * np.pi, 3600, endpoint=False)
    def prof(h):
        k = np.clip((h - (PLATE_LIFT - 1.4)) / 1.4, 0, 1)
        return PLATE_R - 1.2 * (1 - np.cos(k * np.pi / 2))
    P, N, ph, hh = lathe(prof, np.linspace(0, PLATE_LIFT, 120), phis)
    A = tex_sample(walnut, ph / (2 * np.pi) * 2, 0.3 + hh / 40)
    M = np.stack([np.full_like(hh, 0.15), np.full_like(hh, 22.0), 0.8 + 0.2 * smoothstep(0, PLATE_LIFT, hh)], -1)
    f.splat(P, N, A, M)
    rr, pp = np.meshgrid(np.sqrt(np.linspace(0, 1, 420)) * (PLATE_R - 1.1), phis, indexing='ij')
    x, z = rr * np.cos(pp), rr * np.sin(pp)
    P = np.stack([x.reshape(-1), np.full(x.size, PLATE_LIFT), z.reshape(-1)], -1)
    N = np.tile(np.array([0, 1, 0], np.float32), (len(P), 1))
    A = tex_sample(walnut, (x.reshape(-1) / (2 * PLATE_R) + 0.5), (z.reshape(-1) / (2 * PLATE_R) + 0.5))
    M = np.stack([np.full(len(P), 0.18), np.full(len(P), 28.0), np.ones(len(P))], -1)
    f.splat(P, N, A, M)
    col, cov = f.shade()
    return finish(col, cov, shadow=ground_shadow(PLATE_R + 2, 8, 0.38))


def dome_profile(h):
    t = np.clip(h / DOME_H, 0, 1)
    return DOME_R * np.sqrt(np.clip(1 - t ** 2.2, 0, 1))


def glass(front):
    """Front or back half of the cloche: Fresnel-weighted reflections of a soft studio, plus the thick foot
    ring and the knob (front only)."""
    f = Frame()
    phis = np.linspace(0, 2 * np.pi, 3600, endpoint=False)
    P, N, ph, hh = lathe(dome_profile, np.linspace(0, DOME_H - 0.3, 1100), phis)
    keep = (np.sin(ph) >= -0.02) if front else (np.sin(ph) <= 0.02)
    if not front:
        N = -N  # the inside of the back half faces us
    M = np.stack([np.zeros_like(hh), np.zeros_like(hh), np.ones_like(hh)], -1)
    f.splat(P[keep], N[keep], np.zeros((int(keep.sum()), 3)), M[keep], lift=PLATE_LIFT)
    if front:
        s = np.linspace(0, 2 * np.pi, 120)
        ss, pp = np.meshgrid(s, phis, indexing='ij')
        rr = DOME_R + 1.6 * np.cos(ss); yy = 1.6 + 1.6 * np.sin(ss)
        Pr = np.stack([rr * np.cos(pp), yy, rr * np.sin(pp)], -1).reshape(-1, 3)
        Nr = norm(np.stack([np.cos(ss) * np.cos(pp), np.sin(ss), np.cos(ss) * np.sin(pp)], -1).reshape(-1, 3))
        k = np.sin(pp.reshape(-1)) >= -0.05
        nk = int(k.sum())
        f.splat(Pr[k], Nr[k], np.ones((nk, 3)), np.stack([np.ones(nk), np.zeros(nk), np.ones(nk)], -1), lift=PLATE_LIFT)
        u, v = np.meshgrid(np.linspace(0, np.pi, 260), phis[::3], indexing='ij')
        R = 5.0
        c = np.array([0, DOME_H + 3.6, 0])
        Pk = np.stack([R * np.sin(u) * np.cos(v), c[1] + R * np.cos(u), R * np.sin(u) * np.sin(v)], -1).reshape(-1, 3)
        Nk = norm(Pk - c)
        f.splat(Pk, Nk, np.ones((len(Pk), 3)), np.stack([np.full(len(Pk), 2.0), np.zeros(len(Pk)), np.ones(len(Pk))], -1), lift=PLATE_LIFT)
    cov = f.coverage()
    n = norm(f.nrm)
    ndv = np.clip(np.abs(n @ VIEW), 0, 1)
    fres = 0.04 + 0.96 * (1 - ndv) ** 5
    thick = f.mat[..., 0]                                   # 1 foot ring, 2 knob, 0 thin dome
    Rv = norm(2 * (n @ VIEW)[..., None] * n - VIEW)

    def softbox(dirv, width):
        dv = np.array(dirv, np.float32); dv /= np.linalg.norm(dv)
        return np.clip(Rv @ dv, 0, 1) ** width

    env = 0.35 * smoothstep(-0.2, 0.9, Rv[..., 1]) + 1.4 * softbox((-0.75, 0.45, 0.45), 60) + 0.7 * softbox((0.8, 0.3, 0.5), 90)
    env = np.clip(env, 0, 1.6)
    a = np.clip(0.025 + fres * 0.9 + (thick > 0.5) * 0.28 + (thick > 1.5) * 0.15, 0, 0.92) * (1.0 if front else 0.55)
    col = np.clip(np.array([0.94, 0.97, 0.98]) * (0.55 + 0.45 * env[..., None]), 0, 1)
    glint = np.clip(env - 0.6, 0, 1)
    a = np.clip(a + glint * 0.55, 0, 1)
    rgba = np.zeros((H * SS, W * SS, 4), np.float32)
    rgba[..., :3] = np.clip(col + glint[..., None] * 0.3, 0, 1)
    rgba[..., 3] = a * cov
    return rgba


# ── Cumulus cloud ────────────────────────────────────────────────────────────────────────────────────────
def cloud_layer(scale=1.0, dx=0.0, dy=0.0, ground=True):
    y, x = np.mgrid[0:H * SS, 0:W * SS].astype(np.float32) / SS
    base = [(56, 84, 19), (76, 70, 24), (99, 74, 20), (117, 86, 14), (42, 92, 12), (68, 90, 20), (92, 90, 19), (84, 58, 15)]
    puffs = [(CX + (cx - 80) * scale + dx, 101 + (cy - 101) * scale + dy, r * scale) for cx, cy, r in base]
    k = 5.0
    hgt = np.full(x.shape, -60.0, np.float32)
    for cx, cy, r in puffs:
        d2 = (x - cx) ** 2 + (y - cy) ** 2
        h = np.where(d2 <= r * r, np.sqrt(np.clip(r * r - d2, 0, None)), -(np.sqrt(d2) - r) * 3)
        e = np.clip(0.5 + 0.5 * (h - hgt) / k, 0, 1)
        hgt = h * e + hgt * (1 - e) + k * e * (1 - e)
    base_y = 101 + dy
    flat = smoothstep(base_y - 7 * scale, base_y, y)
    hgt = hgt * (1 - flat * 0.6)
    mask = smoothstep(-0.5, 0.5, hgt) * smoothstep(base_y + 1.0, base_y - 0.8, y)
    gy, gx = np.gradient(cv2.GaussianBlur(hgt, (0, 0), 0.8 * SS), 1.0 / SS)
    n = norm(np.stack([-gx, gy, np.ones_like(gx) * 1.4], -1))
    L = np.array([-0.55, 0.70, 0.45]); L /= np.linalg.norm(L)
    lam = np.clip(n @ L * 0.6 + 0.4, 0, 1)                   # wrapped light: soft, scattering
    shadow = np.array([0.70, 0.76, 0.86]); lit = np.array([1.0, 1.0, 0.99])
    col = shadow * (1 - lam[..., None]) + lit * lam[..., None]
    occl = 1 - 0.22 * smoothstep(12 * scale, 0, hgt) * (y > base_y - 23 * scale)
    col = col * occl[..., None]
    silver = (1 - np.clip(n[..., 2], 0, 1)) ** 2 * 0.18 * smoothstep(base_y - 11 * scale, base_y - 41 * scale, y)
    col = np.clip(col + silver[..., None], 0, 1)
    rgba = np.zeros((H * SS, W * SS, 4), np.float32)
    rgba[..., :3] = col; rgba[..., 3] = mask * 0.98
    sh = np.exp(-(((x - CX - 2) / 34) ** 2 + ((y - 120) / 4) ** 2)) * 0.16 * ground
    a = sh * (1 - rgba[..., 3])
    total = np.maximum(rgba[..., 3] + a, 1e-6)
    rgba[..., :3] = (rgba[..., :3] * rgba[..., 3:] + np.array([0.3, 0.32, 0.36]) * a[..., None]) / total[..., None]
    rgba[..., 3] = np.clip(rgba[..., 3] + a, 0, 1)
    return rgba


# ── Icon glyphs for the decals ───────────────────────────────────────────────────────────────────────────
def glyph(name, size_px, n):
    ts = open(os.path.join(MOBILE, 'src', 'ui', 'iconGlyphs.ts')).read()
    cp, fill = re.search(r"'" + re.escape(name) + r"': \{ cp: 0x([0-9a-f]+), fill: (true|false) \}", ts).groups()
    font = os.path.join(MOBILE, 'assets', 'icons', 'NelSymbolsFill.ttf' if fill == 'true' else 'NelSymbols.ttf')
    f = ImageFont.truetype(font, int(size_px))
    img = Image.new('L', (n, n), 0); d = ImageDraw.Draw(img)
    ch = chr(int(cp, 16)); l, t, r, b = d.textbbox((0, 0), ch, font=f)
    d.text(((n - (r - l)) / 2 - l, (n - (b - t)) / 2 - t), ch, font=f, fill=255)
    m = np.asarray(img, np.float32) / 255
    m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    return cv2.GaussianBlur(m, (0, 0), 0.8)


def save(name, rgba):
    os.makedirs(OUT, exist_ok=True)
    u8 = (np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8)
    bgra = cv2.cvtColor(u8, cv2.COLOR_RGBA2BGRA)
    h, w = bgra.shape[:2]
    for s, suffix in ((3, '@3x'), (2, '@2x'), (1, '')):
        cv2.imwrite(os.path.join(OUT, f'{name}{suffix}.png'), cv2.resize(bgra, (round(w * s / SS), round(h * s / SS)), interpolation=cv2.INTER_AREA))


if __name__ == '__main__':
    if os.path.isdir(OUT):
        for old in os.listdir(OUT):
            if not old.startswith('wind'):          # the breeze comes from scripts/build-wind.py
                os.remove(os.path.join(OUT, old))
    save('pot', pot_layer())
    save('sprout', sprout_layer())
    save('wilted', sprout_layer(wilted=True))
    st, lf, rt = sprout_parts()
    save('sprout-stem', st)
    save('sprout-leaf-l', lf)
    save('sprout-leaf-r', rt)
    save('tray', tray_layer())
    save('plate', plate_layer())
    save('cloche-back', glass(front=False))
    save('cloche', glass(front=True))
    save('cloud', cloud_layer(0.46, -26, -62, ground=False))
    save('decal-error', pot_layer(((0.95, 0.38, 0.34), (0.74, 0.14, 0.14), 'exclaim')))
    save('decal-offline', pot_layer(((0.52, 0.64, 0.80), (0.25, 0.35, 0.53), 'wifi-off')))
    save('decal-paused', pot_layer(((1.00, 0.76, 0.30), (0.88, 0.50, 0.10), 'pause')))
    geo = {'width': W, 'height': H, 'baseWidth': BASE_W, 'baseHeight': BASE_H, 'padX': PAD_X, 'padBottom': PAD_B, 'tipX': round(SPROUT_TIP[0], 2), 'tipY': round(SPROUT_TIP[1], 2), 'stemX': round(STEM[0], 2), 'stemY': round(STEM[1], 2), 'plateLift': round(PLATE_LIFT * CA, 2),
           'decalX': CX, 'decalY': round(GROUND - DECAL_H * CA, 2)}
    body = json.dumps(geo, indent=2).replace('"', "'")
    with open(os.path.join(MOBILE, 'src', 'ui', 'sceneGeometry.ts'), 'w') as f:
        f.write('// Written by scripts/build-scenes.py. Do not edit by hand.\n')
        f.write('export const SCENE = ' + re.sub(r"'(\w+)':", r'\1:', body) + ' as const;\n')
    print('scenes written to', os.path.normpath(OUT))
