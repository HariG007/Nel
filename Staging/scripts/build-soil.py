#!/usr/bin/env python3
"""
Renders the soil bed the plant's pot stands in on the plant page (PlantStage): a low mound of moist potting soil,
lit from the top left like the plant illustrations.

Everything is procedural (no photos, no licences), drawn as a real height field seen from a little above:
- the mound: a dome with a flat top where the pot's saucer rests, shaded by its own normals (lit side, shadow
  side, a darker rim), its surface a mottled moist loam with fine texture;
- soft occlusion where the saucer stands and where the mound meets the ground, and a contact shadow on the page;
- thousands of grains on the surface (loam crumbs, sand, red laterite, a few pebbles and white perlite), each a
  small lit ellipsoid with its own highlight and its own little shadow, smaller towards the back;
- a few grains spilled onto the ground around the rim.

The grains in front of the saucer's foot also go to a second image drawn over the pot, so the pot sits in the soil.

    python3 scripts/build-soil.py

Writes apps/mobile/assets/plants/soil-bed{,@2x,@3x}.webp and soil-front{,@2x,@3x}.webp. Re-run after changing a
dimension below, and keep SOIL in apps/mobile/src/ui/PlantStage.tsx in step with BW, BH and SY.
"""
import os
import numpy as np
import cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'apps', 'mobile', 'assets', 'plants')
S = 3                       # render at 3x; 2x and 1x are scaled down

# ── Geometry (dp) ────────────────────────────────────────────────────────────────────────────────────────────
BW, BH = 330, 104           # the image
CX = BW / 2                 # the pot's centre line
SY = 66                     # the saucer's bottom (front) edge, where the pot's art ends
FOOT_RX, FOOT_RY = 52, 9    # the saucer's foot, as seen (an ellipse ending at SY)
K = 0.32                    # how much depth shows on screen (a view from a little above)
RX, RZ = 132, 44            # the mound's footprint (ground units)
HMAX, HPLAT = 30, 24        # dome height, and the flat top the saucer rests on
YGC = SY - FOOT_RY + HPLAT  # where the mound's footprint centre lies on screen (so the plateau meets the foot)
FOOT_CY = SY - FOOT_RY      # the foot ellipse's centre on screen

# Linear-ish colours, 0..1 (warm loam, sand, laterite, pebble, perlite).
# Coco-peat potting mix: warm, crumbly, a little red; sand and laterite grit; a few pebbles and perlite bits.
LOAM_DARK = np.array([0.26, 0.15, 0.08])
LOAM = np.array([0.40, 0.25, 0.14])
LOAM_LIGHT = np.array([0.55, 0.37, 0.22])
COIR = np.array([0.52, 0.30, 0.15])
SAND = np.array([0.72, 0.57, 0.40])
LATERITE = np.array([0.62, 0.31, 0.17])
PEBBLE = np.array([0.60, 0.56, 0.51])
PERLITE = np.array([0.94, 0.93, 0.89])

LIGHT_W = np.array([-0.55, 0.75, 0.5]); LIGHT_W /= np.linalg.norm(LIGHT_W)      # world: x right, y up, z to viewer
LIGHT_S = np.array([-0.5, -0.62, 0.6]); LIGHT_S /= np.linalg.norm(LIGHT_S)       # screen: x right, y down, z to viewer
HALF_S = LIGHT_S + np.array([0, 0, 1.0]); HALF_S /= np.linalg.norm(HALF_S)


def fbm(h, w, rng, cell, octaves=4):
    out = np.zeros((h, w), np.float32); amp, tot = 1.0, 0.0
    for i in range(octaves):
        c = max(2, int(cell / 2 ** i))
        g = rng.standard_normal((h // c + 3, w // c + 3)).astype(np.float32)
        out += amp * cv2.resize(g, ((w // c + 3) * c, (h // c + 3) * c), interpolation=cv2.INTER_CUBIC)[:h, :w]
        tot += amp; amp *= 0.5
    return out / tot


def height(X, Z):
    """Mound height at ground point (X, Z) in dp, and its gradient."""
    u = (X - CX) / RX
    v = Z / RZ
    r2 = u * u + v * v
    inside = r2 < 1
    base = np.where(inside, 1 - r2, 0.0)
    # A soft cushion (rounded shoulders), not a cone: height grows fast from the rim, then levels off.
    P = 0.82
    h = HMAX * base ** P
    dh_dr2 = np.where(inside, -HMAX * P * np.maximum(base, 1e-3) ** (P - 1), 0.0)
    flat = h > HPLAT
    # A soft cap: the plateau the saucer rests on, eased into the slope.
    cap = HPLAT + (h - HPLAT) * 0.12
    hx = dh_dr2 * 2 * u / RX
    hz = dh_dr2 * 2 * v / RZ
    h = np.where(flat, cap, h)
    hx = np.where(flat, hx * 0.12, hx)
    hz = np.where(flat, hz * 0.12, hz)
    return h, hx, hz, inside


def to_screen(X, Z, h):
    return X, YGC + Z * K - h


def foot_occlusion(x, y):
    """Darkening of the soil near the saucer's foot (the pot sits there): 1 far away, lower close in."""
    d = np.sqrt(((x - CX) / (FOOT_RX + 2)) ** 2 + ((y - FOOT_CY) / (FOOT_RY + 2)) ** 2)
    return 1 - 0.5 * np.exp(-np.maximum(d - 1, 0) ** 2 / 0.06) * (d > 0.6)


def render(seed=11):
    rng = np.random.default_rng(seed)
    W, H = BW * S, BH * S
    rgb = np.zeros((H, W, 3), np.float32)
    alpha = np.zeros((H, W), np.float32)

    # Contact shadow on the page.
    sh = np.zeros((H, W), np.float32)
    cv2.ellipse(sh, (int(CX * S), int((YGC + 3) * S)), (int(RX * 1.04 * S), int(RZ * K * 1.7 * S)), 0, 0, 360, 1.0, -1)
    sh = cv2.GaussianBlur(sh, (0, 0), 7 * S)
    shadow_a = 0.34 * sh / max(sh.max(), 1e-6)

    # ── The mound's surface ──────────────────────────────────────────────────────────────────────────────
    xs = np.arange(CX - RX, CX + RX, 1 / S, dtype=np.float32)
    zs = np.arange(-RZ, RZ, 0.1 / S / K, dtype=np.float32)  # fine in depth: the steep front edge leaves no gaps
    X, Z = np.meshgrid(xs, zs)
    h, hx, hz, inside = height(X, Z)
    X, Z, h, hx, hz = X[inside], Z[inside], h[inside], hx[inside], hz[inside]
    order = np.argsort(Z, kind='stable')   # back to front: nearer samples overwrite farther ones
    X, Z, h, hx, hz = X[order], Z[order], h[order], hx[order], hz[order]
    sx, sy = to_screen(X, Z, h)
    n = np.stack([-hx, np.ones_like(hx), -hz], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    lam = np.clip(n @ LIGHT_W, 0, 1)
    r = np.sqrt(((X - CX) / RX) ** 2 + (Z / RZ) ** 2)
    rim = 1 - 0.35 * np.clip((r - 0.7) / 0.3, 0, 1) ** 1.5
    shade = (0.3 + 1.0 * lam) * rim * foot_occlusion(sx, sy)

    mottle = fbm(H, W, rng, 34 * S)
    fine = fbm(H, W, rng, 3 * S, octaves=2)
    px = np.clip((sx * S).astype(int), 0, W - 1)
    py = np.clip((sy * S).astype(int), 0, H - 1)
    m = mottle[py, px]
    f = fine[py, px]
    t = np.clip(0.5 + 0.55 * m, 0, 1)[:, None]
    albedo = LOAM_DARK * (1 - t) + LOAM * t
    albedo = albedo * (1 + 0.22 * f[:, None])
    col = albedo * shade[:, None]
    rgb[py, px] = col
    alpha[py, px] = 1.0
    # Close pinholes the projection may leave.
    # Close any pinholes inside the mound (never past its outline).
    solid = cv2.morphologyEx(alpha, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    blur = cv2.blur(rgb * alpha[..., None], (5, 5)) / np.maximum(cv2.blur(alpha, (5, 5))[..., None], 1e-6)
    hole = (solid > 0) & (alpha == 0)
    rgb[hole] = blur[hole]
    alpha[hole] = 1.0

    front = np.zeros((H, W, 4), np.float32)

    def foot_edge_y(x):
        dx = np.clip((x - CX) / FOOT_RX, -1, 1)
        return FOOT_CY + FOOT_RY * np.sqrt(1 - dx * dx)

    # ── Grains ───────────────────────────────────────────────────────────────────────────────────────────
    def put(canvas_rgb, canvas_a, cx, cy, rx, ry, ang, base, gloss, mound_shade, extra_front, rough_amt=1.0):
        """A lit ellipsoid grain with its own small shadow, composited onto the canvas (and the front layer)."""
        R = max(rx, ry) * 1.6 + 3
        x0, x1 = int(max(0, cx - R)), int(min(W, cx + R + 1))
        y0, y1 = int(max(0, cy - R)), int(min(H, cy + R + 1))
        if x1 <= x0 or y1 <= y0:
            return
        yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
        ca, sa = np.cos(ang), np.sin(ang)

        ph1, ph2 = rng.uniform(0, 2 * np.pi, 2)
        rough = rough_amt

        def local(ox, oy):
            dx, dy = xx + 0.5 - (cx + ox), yy + 0.5 - (cy + oy)
            u = (dx * ca + dy * sa) / rx
            v = (-dx * sa + dy * ca) / ry
            th = np.arctan2(v, u)
            # A crumb, not a bead: the outline wanders with the angle.
            k = 1 + rough * (0.22 * np.sin(3 * th + ph1) + 0.12 * np.sin(5 * th + ph2))
            return u, v, (u * u + v * v) * k * k

        targets = [(canvas_rgb, canvas_a)] + ([(front[..., :3], front[..., 3])] if extra_front else [])
        # Shadow: down and to the right, soft.
        su, sv, sd = local(rx * 0.35, ry * 0.55)
        sa_ = np.clip(1.15 - sd, 0, 1) * 0.55
        for crgb, cal in targets:
            reg = crgb[y0:y1, x0:x1]
            reg *= (1 - sa_[..., None])
            cal[y0:y1, x0:x1] = np.maximum(cal[y0:y1, x0:x1], sa_ * (cal is not canvas_a))
        u, v, d = local(0, 0)
        cov = np.clip((1 - d) * max(rx, ry) * 1.2, 0, 1)   # anti-aliased edge
        if not cov.any():
            return
        nz = np.sqrt(np.clip(1 - d, 0, 1))
        # Normal back in screen space.
        nxs = (u * ca - v * sa)
        nys = (u * sa + v * ca)
        nn = np.stack([nxs, nys, nz], -1)
        nn /= np.maximum(np.linalg.norm(nn, axis=-1, keepdims=True), 1e-6)
        lam = np.clip(nn @ LIGHT_S, 0, 1)
        spec = np.clip(nn @ HALF_S, 0, 1) ** 18 * gloss
        ao = 0.62 + 0.38 * nz
        c = base[None, None, :] * ((0.34 + 0.9 * lam) * ao * mound_shade)[..., None] + spec[..., None]
        for crgb, cal in targets:
            reg = crgb[y0:y1, x0:x1]
            reg[:] = reg * (1 - cov[..., None]) + c * cov[..., None]
            cal[y0:y1, x0:x1] = np.maximum(cal[y0:y1, x0:x1], cov)

    def material(u):
        if u < 0.30: return LOAM_DARK * rng.uniform(0.9, 1.25), 0.1, 1.0
        if u < 0.60: return LOAM * rng.uniform(0.85, 1.2), 0.08, 1.0
        if u < 0.76: return LOAM_LIGHT * rng.uniform(0.85, 1.15), 0.05, 1.0
        if u < 0.87: return SAND * rng.uniform(0.85, 1.1), 0.06, 0.8
        if u < 0.985: return LATERITE * rng.uniform(0.8, 1.15), 0.08, 0.95
        if u < 0.993: return PERLITE * rng.uniform(0.9, 1.0), 0.03, 0.7
        return PEBBLE * rng.uniform(0.85, 1.1), 0.18, 1.3

    grains = []
    N = 9000
    u_ = rng.uniform(-1, 1, N * 2); v_ = rng.uniform(-1, 1, N * 2)
    keep = u_ ** 2 + v_ ** 2 < 0.97
    gx, gz = (CX + u_[keep] * RX)[:N], (v_[keep] * RZ)[:N]
    # The front slope shows more on screen than its share of the ground: give it more grains so it stays crumbly.
    M = 3200
    fa = rng.uniform(0.04 * np.pi, 0.96 * np.pi, M)
    fr = np.sqrt(rng.uniform(0.6 ** 2, 0.985 ** 2, M))
    gx = np.concatenate([gx, CX + np.cos(fa) * fr * RX])
    gz = np.concatenate([gz, np.sin(fa) * fr * RZ])
    # The rim all round: a dense crumbly edge, grains sitting right on the outline, so it never reads as a cut.
    E = 3400
    ea = rng.uniform(0, 2 * np.pi, E)
    er = rng.uniform(0.9, 1.0, E)
    gx = np.concatenate([gx, CX + np.cos(ea) * er * RX])
    gz = np.concatenate([gz, np.sin(ea) * er * RZ])
    gh, ghx, ghz, _ = height(gx, gz)
    for i in range(len(gx)):
        X_, Z_ = gx[i], gz[i]
        depth = (Z_ + RZ) / (2 * RZ)                 # 0 back, 1 front
        base, gloss, size = material(rng.uniform())
        rdp = (0.42 + 0.55 * depth) * rng.uniform(0.6, 1.35) * size
        if i % 331 == 7:                             # a few stones
            base, gloss, rdp = (PEBBLE if rng.uniform() < 0.5 else LATERITE) * rng.uniform(0.85, 1.1), 0.2, rng.uniform(1.5, 2.3)
        nrm = np.array([-ghx[i], 1, -ghz[i]]); nrm /= np.linalg.norm(nrm)
        r = np.sqrt(((X_ - CX) / RX) ** 2 + (Z_ / RZ) ** 2)
        sx_, sy_ = to_screen(X_, Z_, gh[i])
        ms = (0.4 + 0.85 * max(0.0, float(nrm @ LIGHT_W))) * (1 - 0.3 * max(0.0, (r - 0.75) / 0.25)) * float(foot_occlusion(sx_, sy_))
        sy_ -= rdp * 0.45                            # grains sit on the surface, not in it
        flat = rng.uniform(0.62, 0.92)
        in_front = abs(sx_ - CX) < FOOT_RX + 3 and sy_ + rdp * 0.3 > float(foot_edge_y(sx_)) - 1.2 and Z_ > 0
        grains.append((Z_, sx_, sy_, rdp, flat, rng.uniform(0, np.pi), base, gloss, ms, in_front, 1.0))

    def surface_point(X_, Z_):
        hh, hx_, hz_, _i = height(np.array([X_]), np.array([Z_]))
        nrm = np.array([-hx_[0], 1, -hz_[0]]); nrm /= np.linalg.norm(nrm)
        r = np.sqrt(((X_ - CX) / RX) ** 2 + (Z_ / RZ) ** 2)
        sx_, sy_ = to_screen(X_, Z_, hh[0])
        ms = (0.4 + 0.85 * max(0.0, float(nrm @ LIGHT_W))) * (1 - 0.3 * max(0.0, (r - 0.75) / 0.25)) * float(foot_occlusion(sx_, sy_))
        return sx_, sy_, ms

    def front_of_foot(sx_, sy_, Z_, rdp):
        return abs(sx_ - CX) < FOOT_RX + 3 and sy_ + rdp * 0.3 > float(foot_edge_y(sx_)) - 1.2 and Z_ > 0

    # Crumbly clumps: a few crumbs of one material packed together, standing a little proud of the surface.
    for c in range(300):
        while True:
            u0, v0 = rng.uniform(-1, 1, 2)
            if u0 * u0 + v0 * v0 < 0.85: break
        X0, Z0 = CX + u0 * RX, v0 * RZ
        depth = (Z0 + RZ) / (2 * RZ)
        base, gloss, _s = material(rng.uniform(0, 0.76))
        for k in range(int(rng.integers(5, 10))):
            X_, Z_ = X0 + rng.normal(0, 1.1), Z0 + rng.normal(0, 1.1 / K * 0.35)
            sx_, sy_, ms = surface_point(X_, Z_)
            rdp = (0.5 + 0.5 * depth) * rng.uniform(0.6, 1.1)
            sy_ -= rdp * 0.7
            grains.append((Z_ + 0.01, sx_, sy_, rdp, rng.uniform(0.65, 0.9), rng.uniform(0, np.pi), base * rng.uniform(0.92, 1.08), gloss, ms, front_of_foot(sx_, sy_, Z_, rdp), 1.0))
    # Coir fibres: thin strands lying on the surface.
    for c in range(90):
        while True:
            u0, v0 = rng.uniform(-1, 1, 2)
            if u0 * u0 + v0 * v0 < 0.8: break
        X_, Z_ = CX + u0 * RX, v0 * RZ
        sx_, sy_, ms = surface_point(X_, Z_)
        rdp = rng.uniform(1.8, 3.6) * (0.6 + 0.4 * (Z_ + RZ) / (2 * RZ))
        grains.append((Z_, sx_, sy_ - 0.3, rdp, rng.uniform(0.08, 0.13), rng.uniform(-0.5, 0.5) + (0 if rng.uniform() < 0.6 else np.pi / 2.6), COIR * rng.uniform(0.85, 1.15), 0.12, ms, front_of_foot(sx_, sy_, Z_, 0.5), 0.15))
    # Spilled onto the ground around the rim.
    for i in range(220):
        a = rng.uniform(0, 2 * np.pi)
        t = 1.0 + rng.exponential(0.035)          # thinning out away from the rim
        if t > 1.16: continue
        X_, Z_ = CX + np.cos(a) * RX * t, np.sin(a) * RZ * t
        base, gloss, _s = material(rng.uniform(0, 0.93))
        rdp = rng.uniform(0.35, 0.8)
        grains.append((Z_, X_, YGC + Z_ * K - rdp * 0.4, rdp, rng.uniform(0.6, 0.9), rng.uniform(0, np.pi), base, gloss, 0.95, False, 1.0))
    grains.sort(key=lambda g: (g[0], g[2]))
    for (_z, sx_, sy_, rdp, flat, ang, base, gloss, ms, in_front, rough) in grains:
        put(rgb, alpha, sx_ * S, sy_ * S, rdp * S, rdp * S * flat, ang, np.asarray(base), gloss, ms, in_front, rough)

    # Compose: the shadow under everything, then the soil.
    out = np.zeros((H, W, 4), np.float32)
    out[..., :3] = rgb
    a = np.clip(alpha, 0, 1)
    out[..., 3] = a + shadow_a * (1 - a)
    # Where only the shadow shows, its colour is black.
    out[..., :3] = rgb * (a / np.maximum(out[..., 3], 1e-6))[..., None]
    return out, front


def to_srgb8(img):
    rgb = np.clip(img[..., :3], 0, 1) ** (1 / 1.15)   # a touch of lift, the art's look
    a = np.clip(img[..., 3], 0, 1)
    return np.dstack([rgb, a[..., None]]).__mul__(255).round().astype(np.uint8)


def save(name, img):
    os.makedirs(OUT, exist_ok=True)
    full = to_srgb8(img)
    for scale, suffix in ((3, '@3x'), (2, '@2x'), (1, '')):
        w, h = BW * scale, BH * scale
        im = full if scale == S else cv2.resize(full, (w, h), interpolation=cv2.INTER_AREA)
        Image.fromarray(im, 'RGBA').save(os.path.join(OUT, f'{name}{suffix}.webp'), 'WEBP', quality=88, method=6)


if __name__ == '__main__':
    bed, front = render()
    save('soil-bed', bed)
    save('soil-front', front)
    print('soil written to', os.path.normpath(OUT))
