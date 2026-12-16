#!/usr/bin/env python3
"""
Renders the leaderboard's wooden podium (S47) as images: three framed teak blocks with brass, silver and bronze
medallions, the walnut plinth they stand on, and the soft sun rays behind them.

Everything is procedural (no photos, no licences): wood grain from warped growth rings, fibres and pores; a
rounded frame moulding lit from the top left; a recessed panel; metal medallions with a raised rim; varnish
sheen; contact and floor shadows. Rank numbers are drawn by the app on top of the medallions, so ties show
correctly.

    python3 scripts/build-podium.py

Writes apps/mobile/assets/podium/{block-1,block-2,block-3,plinth,rays}{,@2x,@3x}.png and
apps/mobile/src/ui/podiumGeometry.ts (the geometry the app uses to place avatars and numbers). Re-run after changing a dimension below.
"""
import json, os, re
import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'apps', 'mobile', 'assets', 'podium')
S = 3  # render at 3x; 2x and 1x are scaled down

# ── Geometry (dp) ────────────────────────────────────────────────────────────────────────────────────────────
BW = 120                 # one block's width
FRONT = {1: 120, 2: 94, 3: 74}   # front-face heights
TOP = 16                 # visible depth of each block's top face
FRAME = 8                # frame moulding width
MEDAL_R = 19             # medallion radius
MEDAL_Y = 32             # medallion centre below the front's top edge
VP_Y = -320              # vanishing point height above the tallest block's front top (perspective)
OV = 10                  # plinth overhang each side
PL_TOP, PL_FRONT, PL_SHADOW = 12, 16, 14   # plinth top depth, front height, floor shadow below
SINK = 6                 # blocks stand this far back on the plinth's top face

METAL = {1: (0.93, 0.72, 0.27), 2: (0.80, 0.82, 0.85), 3: (0.80, 0.50, 0.30)}
# Teak for the panels and tops, walnut for the frames and plinth (linear-ish sRGB, 0..1).
TEAK = ((0.86, 0.64, 0.42), (0.60, 0.37, 0.19))
TEAK_TOP = ((0.91, 0.72, 0.51), (0.68, 0.45, 0.25))
WALNUT = ((0.62, 0.40, 0.24), (0.33, 0.19, 0.10))
LIGHT = np.array([-0.45, -0.75, 0.55]); LIGHT = LIGHT / np.linalg.norm(LIGHT)


def aniso_noise(h, w, cy, cx, rng):
    """Smooth noise with its own cell size across (cy) and along (cx) the grain."""
    cy, cx = max(1, int(cy)), max(1, int(cx))
    gh, gw = h // cy + 3, w // cx + 3
    g = rng.standard_normal((gh, gw)).astype(np.float32)
    big = cv2.resize(g, (gw * cx, gh * cy), interpolation=cv2.INTER_CUBIC)
    return big[:h, :w]


def smooth_noise(h, w, cell, rng):
    return aniso_noise(h, w, cell, cell, rng)


def fbm(h, w, rng, base, octaves=4):
    out = np.zeros((h, w), np.float32); amp = 1.0; tot = 0.0
    for i in range(octaves):
        out += amp * smooth_noise(h, w, max(2, int(base / 2 ** i)), rng); tot += amp; amp *= 0.5
    return out / tot


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def wood(h, w, seed, palette, ring=15, vertical=False):
    """Flat-sawn timber, grain running along x (or y when vertical): long growth rings with gentle cathedral
    arches, uneven ring widths, fine growth lines, fibres and small elongated pores."""
    if vertical:
        return np.ascontiguousarray(np.transpose(wood(w, h, seed, palette, ring), (1, 0, 2)))
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    # Rings bend slowly along the board and only a little across it.
    bend = aniso_noise(h, w, 60 * S, 140 * S, rng) * 9 * S + aniso_noise(h, w, 20 * S, 45 * S, rng) * 2.2 * S
    cx = rng.uniform(0.15, 0.85) * w
    arch = -np.abs((x - cx) / w) ** 1.6 * rng.uniform(10, 22) * S * rng.choice([-1, 1])
    yy = y + bend + arch
    # Uneven ring widths: a slow random stretch across the board.
    spacing = 1 + 0.45 * aniso_noise(h, w, 40 * S, 400 * S, rng)
    r = yy / (ring * S * np.clip(spacing, 0.55, 1.6))
    t = r - np.floor(r)
    late = smoothstep(0.55, 0.88, t) * (1 - smoothstep(0.9, 1.0, t))
    fine = 0.5 + 0.5 * np.cos(r * 2 * np.pi * 5)                              # faint growth lines inside rings
    tone = aniso_noise(h, w, 50 * S, 220 * S, rng)                           # mineral streaks along the board
    fib = aniso_noise(h, w, max(1, S // 2), 30 * S, rng)                       # fibres: hair-thin, long
    fib2 = aniso_noise(h, w, 2 * S, 90 * S, rng)
    pores = (rng.random((h, w)) < 0.006 * (0.4 + late)).astype(np.float32)
    pores = cv2.dilate(pores, np.ones((1, 4 * S), np.uint8)); pores = cv2.GaussianBlur(pores, (0, 0), sigmaX=1.2, sigmaY=0.5)
    k = np.clip(0.22 + 0.55 * late + 0.06 * fine + 0.09 * tone + 0.04 * fib2, 0, 1)[..., None]
    light, dark = np.array(palette[0], np.float32), np.array(palette[1], np.float32)
    col = light * (1 - k) + dark * k
    col *= (1 + 0.035 * fib)[..., None]
    col *= (1 - 0.16 * np.clip(pores, 0, 1))[..., None]
    return np.clip(col, 0, 1)


def lambert(nx, ny, nz):
    n = np.stack([nx, ny, nz], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    d = np.clip(n @ LIGHT, 0, 1)
    half = LIGHT + np.array([0, 0, 1.0]); half /= np.linalg.norm(half)
    spec = np.clip(n @ half, 0, 1) ** 40
    return d, spec


def front_face(rank, w, h, seed):
    fb = FRAME * S
    panel = wood(h, w, seed, TEAK, ring=13)
    rails = wood(h, w, seed + 1, WALNUT, ring=10)
    stiles = wood(h, w, seed + 2, WALNUT, ring=10, vertical=True)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.stack([y, h - 1 - y, x, w - 1 - x])                               # top, bottom, left, right
    side = np.argmin(d, 0); dm = np.min(d, 0)
    in_frame = dm < fb
    col = np.where(((side <= 1) & in_frame)[..., None], rails, np.where(in_frame[..., None], stiles, panel))
    # Frame moulding: a rounded profile across its width, lit from the top left.
    t = np.clip(dm / fb, 0, 1)
    slope = np.cos(np.pi * t) * 2.2                                          # dh/dt of a half-round
    ix = np.select([side == 2, side == 3], [1.0, -1.0], 0.0)                 # inward direction per side
    iy = np.select([side == 0, side == 1], [1.0, -1.0], 0.0)
    diff, spec = lambert(-slope * ix, -slope * iy, np.ones_like(t))
    frame_shade = 0.55 + 0.62 * diff
    shade = np.where(in_frame, frame_shade, 1.0)
    # The panel sits recessed: the frame casts a soft shadow on its top and left inner edges.
    px, py = x - fb, y - fb
    inner = (~in_frame)
    sh = np.exp(-np.clip(py, 0, None) / (5 * S)) * 0.30 + np.exp(-np.clip(px, 0, None) / (5 * S)) * 0.16
    shade = np.where(inner, shade * (1 - sh), shade)
    # Panel light: a touch brighter near the top, deeper at the bottom (ambient occlusion near the floor).
    shade *= np.where(inner, 1.04 - 0.16 * (y / h), 1.0)
    shade *= 1 - 0.35 * np.exp(-(h - 1 - y) / (5 * S))
    out = col * shade[..., None] + (spec * 0.22 * in_frame)[..., None]
    # Varnish: a wide, faint diagonal sheen.
    sheen = np.exp(-(((x - 0.25 * w) - 0.55 * (y - 0.1 * h)) / (0.22 * w)) ** 2) * 0.06
    out = out + sheen[..., None]
    # Fine dark line where blocks meet.
    edge = np.exp(-np.minimum(x, w - 1 - x) / (0.8 * S)) * 0.35
    out *= (1 - edge)[..., None]
    medallion(out, rank, w / 2, MEDAL_Y * S)
    return np.clip(out, 0, 1)


def medallion(img, rank, cx, cy):
    h, w, _ = img.shape
    R = MEDAL_R * S
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    dx, dy = x - cx, y - cy
    r = np.sqrt(dx * dx + dy * dy)
    # Carved socket in the wood: a dark ring and an inner shadow from the top left.
    # Carved socket: a narrow wall around the medal, dark where it faces away from the light, lit opposite.
    wall = smoothstep(R - 0.5, R + 0.8, r) * smoothstep(R + 3.0 * S, R + 2.2 * S, r)
    ux0, uy0 = dx / (r + 1e-6), dy / (r + 1e-6)
    lit = np.clip(-(ux0 * LIGHT[0] + uy0 * LIGHT[1]) / np.hypot(LIGHT[0], LIGHT[1]), -1, 1)
    img *= (1 - wall * (0.42 - 0.30 * lit))[..., None]
    img += (wall * np.clip(lit, 0, 1) * 0.10)[..., None]
    rng = np.random.default_rng(rank * 7)
    base = np.array(METAL[rank], np.float32)
    # Dome normal with a raised rim: field slightly concave, rim convex.
    rn = np.clip(r / R, 0, 1)
    rim = smoothstep(0.80, 0.86, rn) * (1 - smoothstep(0.97, 1.0, rn))
    slope = np.where(rn > 0.83, np.sin((rn - 0.83) / 0.17 * np.pi) * 1.6, -0.25 * rn)
    ux, uy = np.where(r > 0, dx / (r + 1e-6), 0), np.where(r > 0, dy / (r + 1e-6), 0)
    diff, spec = lambert(slope * ux, slope * uy, np.ones_like(r))
    brushed = cv2.GaussianBlur(rng.standard_normal((h, w)).astype(np.float32), (0, 0), 0.6)
    ang = np.arctan2(dy, dx)
    # Circular brushing: noise smeared around the centre (sampled in polar space, mapped back).
    pol = cv2.GaussianBlur(rng.standard_normal((720, 2 * R)).astype(np.float32), (0, 0), sigmaX=0.6, sigmaY=14)
    ai = ((ang + np.pi) / (2 * np.pi) * 719).astype(np.int32).clip(0, 719)
    ri = np.clip(r, 0, 2 * R - 1).astype(np.int32)
    brush = pol[ai, ri] * 0.05
    # Anisotropic sheen of brushed metal: bright where the brushing runs across the light.
    aniso = np.abs(np.sin(ang - np.arctan2(LIGHT[1], LIGHT[0]))) ** 6 * 0.10 * (rn < 0.8)
    metal = base * (0.60 + 0.55 * diff)[..., None] + (spec * 0.8)[..., None] + (brush + aniso + 0.01 * brushed)[..., None]
    metal += (rim * 0.08)[..., None]
    # Engraved line just inside the rim.
    groove = np.exp(-((rn - 0.79) / 0.02) ** 2) * 0.35
    metal *= (1 - groove)[..., None]
    a = smoothstep(R + 0.8, R - 0.8, r)[..., None]
    img[:] = img * (1 - a) + np.clip(metal, 0, 1.2) * a
    # Soft drop shadow below the medal, inside the socket.
    return img


def top_face(w, h_px, seed, x0g, ytop_g, palette=TEAK_TOP, depth=TOP):
    """Top face as a trapezoid toward the vanishing point. Returns rgb, alpha (h_px tall, w wide)."""
    d = depth * S
    tex = wood(h_px, w, seed, palette, ring=11)
    vpx, vpy = 1.5 * BW * S, VP_Y * S
    k = d / (ytop_g - vpy)
    y, x = np.mgrid[0:h_px, 0:w].astype(np.float32)
    f = (h_px - 1 - y) / max(1, d)                                           # 0 at front edge, 1 at back
    gx = x + x0g
    left = x0g + (vpx - x0g) * k * f
    right = x0g + w + (vpx - (x0g + w)) * k * f
    a = smoothstep(left - 0.7, left + 0.7, gx) * smoothstep(right + 0.7, right - 0.7, gx) * (f <= 1.0)
    shade = 1.10 - 0.22 * f                                                  # lit from above, darker at the back
    edge = np.exp(-(h_px - 1 - y) / (1.2 * S)) * 0.28                        # bright rounded front edge
    rgb = tex * shade[..., None] + edge[..., None]
    back = np.exp(-(1 - np.clip(f, 0, 1)) * d / (1.2 * S)) * 0.25            # darker back edge
    rgb *= (1 - back)[..., None]
    return np.clip(rgb, 0, 1), a


def block(rank):
    w = BW * S
    fh = FRONT[rank] * S
    th = TOP * S
    x0g = {2: 0, 1: BW, 3: 2 * BW}[rank] * S
    ytop_g = (FRONT[1] - FRONT[rank]) * S                                     # front top edge, from the tallest
    img = np.zeros((th + fh, w, 4), np.float32)
    rgb, a = top_face(w, th, 100 + rank, x0g, ytop_g)
    img[:th, :, :3] = rgb; img[:th, :, 3] = a
    img[th:, :, :3] = front_face(rank, w, fh, 10 + rank)
    img[th:, :, 3] = 1
    return img


def plinth():
    w = (3 * BW + 2 * OV) * S
    th, fh, shh = PL_TOP * S, PL_FRONT * S, PL_SHADOW * S
    img = np.zeros((th + fh + shh, w, 4), np.float32)
    rgb, a = top_face(w, th, 300, -OV * S, FRONT[1] * S, palette=((0.70, 0.47, 0.29), (0.40, 0.24, 0.13)), depth=PL_TOP)
    # Contact shadow where the blocks stand (a band across the top face, behind its front edge).
    y = np.arange(th, dtype=np.float32)[:, None]
    stand = th - SINK * S
    contact = np.exp(-np.abs(y - stand) / (2.2 * S)) * 0.55 * (y <= stand + 2 * S)
    contact = contact * np.ones((1, w), np.float32)
    xs = np.arange(w, dtype=np.float32)[None, :]
    inside = smoothstep(OV * S - 6, OV * S + 6, xs) * smoothstep(w - OV * S + 6, w - OV * S - 6, xs)
    rgb *= (1 - contact * inside)[..., None]
    img[:th, :, :3] = rgb; img[:th, :, 3] = a
    front = wood(fh, w, 301, WALNUT, ring=9)
    yy = np.arange(fh, dtype=np.float32)[:, None]
    prof = 1.12 - 0.42 * (yy / fh) - 0.25 * np.exp(-(fh - 1 - yy) / (2 * S))  # bullnose top edge, dark foot
    hi = np.exp(-yy / (1.5 * S)) * 0.22
    img[th:th + fh, :, :3] = np.clip(front * prof[..., None] + hi[..., None], 0, 1)
    img[th:th + fh, :, 3] = 1
    # Floor shadow: soft, wider than the plinth, fading down.
    sh = np.zeros((shh + 2 * fh, w), np.float32)
    cv2.rectangle(sh, (int(3 * S), 0), (int(w - 3 * S), int(fh * 0.6)), 1.0, -1)
    sh = cv2.GaussianBlur(sh, (0, 0), 5 * S)[:shh]
    img[th + fh:, :, :3] = 0.18
    img[th + fh:, :, 3] = sh * 0.55
    return img


def rays():
    n = 360 * S
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    c = n / 2
    ang = np.arctan2(y - c, x - c)
    r = np.hypot(x - c, y - c) / c
    beams = 0.5 + 0.5 * np.cos(ang * 16)
    beams = smoothstep(0.55, 0.95, beams)
    fade = np.clip(1 - r, 0, 1) ** 1.6
    glow = np.exp(-(r / 0.42) ** 2)
    a = np.clip(beams * fade * 0.45 + glow * 0.55, 0, 1)
    img = np.zeros((n, n, 4), np.float32)
    img[..., :3] = 1.0
    img[..., 3] = a
    return img


def save(name, img):
    os.makedirs(OUT, exist_ok=True)
    rgba = np.clip(img, 0, 1)
    u8 = (rgba * 255 + 0.5).astype(np.uint8)
    bgra = cv2.cvtColor(u8, cv2.COLOR_RGBA2BGRA)
    h, w = bgra.shape[:2]
    cv2.imwrite(os.path.join(OUT, f'{name}@3x.png'), bgra)
    for s, suffix in ((2, '@2x'), (1, '')):
        sm = cv2.resize(bgra, (round(w * s / 3), round(h * s / 3)), interpolation=cv2.INTER_AREA)
        cv2.imwrite(os.path.join(OUT, f'{name}{suffix}.png'), sm)


if __name__ == '__main__':
    for rank in (1, 2, 3):
        save(f'block-{rank}', block(rank))
    save('plinth', plinth())
    save('rays', rays())
    geo = os.path.join(HERE, '..', 'apps', 'mobile', 'src', 'ui', 'podiumGeometry.ts')
    with open(geo, 'w') as f:
        f.write('// Written by scripts/build-podium.py: the geometry of the podium images, in dp. Do not edit by hand.\n')
        body = json.dumps({
            'blockWidth': BW, 'top': TOP, 'front': {str(k): v for k, v in FRONT.items()}, 'medalRadius': MEDAL_R, 'medalY': MEDAL_Y,
            'overhang': OV, 'plinthTop': PL_TOP, 'plinthFront': PL_FRONT, 'plinthShadow': PL_SHADOW, 'sink': SINK, 'rays': 360,
        }, indent=2).replace('"', "'")
        f.write('export const PODIUM = ' + re.sub(r"'(\w+)':", r'\1:', body) + ' as const;\n')
    print('podium written to', os.path.normpath(OUT))
