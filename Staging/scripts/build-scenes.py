#!/usr/bin/env python3
"""
Renders the small scenes behind Nel's fallback states: a terracotta pot of soil, a sprout (upright and
drooping, as separate layers so the app can sway it or let it perk up), a teak seed tray, a glass cloche (a
paused account: safe, just resting) and a soft cloud (offline). Same light and materials as the podium.

Procedural, no photos or licences.

    python3 scripts/build-scenes.py

Writes apps/mobile/assets/scenes/{pot,sprout,wilted,tray,cloche,cloud}{,@2x,@3x}.png and
apps/mobile/src/ui/sceneGeometry.ts. Every layer shares one canvas, so layers stack exactly.
"""
import importlib.util, json, os, re
import numpy as np
import cv2
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
MOBILE = os.path.join(HERE, '..', 'apps', 'mobile')
OUT = os.path.join(MOBILE, 'assets', 'scenes')
spec = importlib.util.spec_from_file_location('podium', os.path.join(HERE, 'build-podium.py'))
podium = importlib.util.module_from_spec(spec); spec.loader.exec_module(podium)  # wood(), smoothstep()
wood, smoothstep = podium.wood, podium.smoothstep

S = 3
W, H = 160, 140                       # dp canvas
LIGHT = np.array([-0.45, -0.75, 0.55]); LIGHT /= np.linalg.norm(LIGHT)
POT = {'cx': 80, 'top': 80, 'bottom': 128, 'rimH': 9, 'topW': 66, 'bottomW': 46}
BASE = (80, 81)                       # where the stem meets the soil (dp)
rng = np.random.default_rng(7)


def canvas():
    return np.zeros((H * S, W * S, 4), np.float32)


def over(dst, rgb, a):
    a = np.clip(a, 0, 1)[..., None]
    dst[..., :3] = dst[..., :3] * (1 - a) + rgb * a
    dst[..., 3:] = dst[..., 3:] * (1 - a) + a


def poly_mask(pts_dp, blur=0.6):
    big = 4
    img = Image.new('L', (W * S * big, H * S * big), 0)
    ImageDraw.Draw(img).polygon([(x * S * big, y * S * big) for x, y in pts_dp], fill=255)
    m = np.asarray(img.resize((W * S, H * S), Image.LANCZOS), np.float32) / 255
    return cv2.GaussianBlur(m, (0, 0), blur) if blur else m


def ellipse_mask(cx, cy, rx, ry):
    y, x = np.mgrid[0:H * S, 0:W * S].astype(np.float32) / S
    d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
    return smoothstep(1 + 2.0 / (rx * S), 1 - 2.0 / (rx * S), d)


def noise(cell, amp=1.0):
    return podium.smooth_noise(H * S, W * S, int(cell), rng) * amp


def soft_shadow(cx, cy, rx, ry, strength):
    m = ellipse_mask(cx, cy, rx, ry)
    return cv2.GaussianBlur(m, (0, 0), 4 * S) * strength


def pot_layer():
    img = canvas()
    P = POT
    y, x = np.mgrid[0:H * S, 0:W * S].astype(np.float32) / S
    # Floor shadow.
    sh = soft_shadow(P['cx'] + 3, P['bottom'] + 1, P['bottomW'] / 2 + 10, 5, 0.35)
    over(img, np.array([0.25, 0.18, 0.12]), sh)
    # Body: a tapered cylinder below the rim.
    bt = P['top'] + P['rimH']
    hw_top, hw_bot = P['topW'] / 2 - 4, P['bottomW'] / 2
    body = poly_mask([(P['cx'] - hw_top, bt), (P['cx'] + hw_top, bt), (P['cx'] + hw_bot, P['bottom'] - 2),
                      (P['cx'] + hw_bot - 2, P['bottom']), (P['cx'] - hw_bot + 2, P['bottom']), (P['cx'] - hw_bot, P['bottom'] - 2)])
    t = np.clip((y - bt) / (P['bottom'] - bt), 0, 1)
    hw = hw_top + (hw_bot - hw_top) * t
    u = np.clip((x - P['cx']) / hw, -1, 1)
    nz = np.sqrt(np.clip(1 - u * u, 0, 1))
    lam = np.clip(u * LIGHT[0] + nz * LIGHT[2] + 0.1, 0, 1)
    clay = np.array([0.80, 0.45, 0.29], np.float32)
    tex = 1 + noise(10, 0.04) + noise(3, 0.025)
    speck = (rng.random((H * S, W * S)) < 0.004).astype(np.float32)
    speck = cv2.GaussianBlur(speck, (0, 0), 0.8) * 1.5
    col = clay * (0.50 + 0.62 * lam)[..., None] * tex[..., None]
    col *= (1 - 0.10 * speck)[..., None]
    col *= (1 - 0.25 * smoothstep(0.75, 1.0, t))[..., None]            # darker toward the foot
    col *= (1 - 0.30 * np.exp(-(y - bt) / (2.5)))[..., None]            # shadow under the rim
    over(img, np.clip(col, 0, 1), body)
    # Rim: a wider band with a rounded top lip.
    rim = poly_mask([(P['cx'] - P['topW'] / 2, P['top']), (P['cx'] + P['topW'] / 2, P['top']),
                     (P['cx'] + P['topW'] / 2 - 1.5, bt), (P['cx'] - P['topW'] / 2 + 1.5, bt)])
    u2 = np.clip((x - P['cx']) / (P['topW'] / 2), -1, 1)
    lam2 = np.clip(u2 * LIGHT[0] + np.sqrt(np.clip(1 - u2 * u2, 0, 1)) * LIGHT[2] + 0.12, 0, 1)
    tr = np.clip((y - P['top']) / P['rimH'], 0, 1)
    lip = 1 + 0.22 * np.exp(-tr / 0.18) - 0.15 * tr
    col2 = clay * (0.55 + 0.55 * lam2)[..., None] * lip[..., None] * tex[..., None]
    over(img, np.clip(col2, 0, 1), rim)
    # Soil: an ellipse inside the rim, dark and grainy, shaded at the back.
    soil = ellipse_mask(P['cx'], P['top'] + 0.6, P['topW'] / 2 - 3.2, 5.0)
    grain = noise(1.2, 0.10) + noise(4, 0.06)
    sc = np.array([0.33, 0.22, 0.14], np.float32) * (1 + grain)[..., None]
    sc *= (0.75 + 0.35 * smoothstep(P['top'] - 4, P['top'] + 4, y))[..., None]
    over(img, np.clip(sc, 0, 1), soil)
    # A thin highlight on the front of the lip.
    edge = ellipse_mask(P['cx'], P['top'] + 0.6, P['topW'] / 2 - 1.2, 6.2) - ellipse_mask(P['cx'], P['top'] + 0.6, P['topW'] / 2 - 2.4, 5.4)
    edge *= smoothstep(P['top'], P['top'] + 4, y)
    over(img, np.array([0.97, 0.78, 0.62]), np.clip(edge, 0, 1) * 0.55)
    return img


def leaf_mask(base, angle_deg, length, width, curl=0.0):
    """A pointed oval leaf from `base`, pointing at `angle_deg` (0 = right, -90 = up)."""
    a = np.deg2rad(angle_deg)
    d = np.array([np.cos(a), np.sin(a)]); nrm = np.array([-d[1], d[0]])
    ts = np.linspace(0, 1, 60)
    side1, side2 = [], []
    for t in ts:
        w = width * np.sin(np.pi * t) ** 0.9 * (1 - 0.25 * t)
        c = np.array(base) + d * length * t + nrm * curl * np.sin(np.pi * t) * length * 0.15
        side1.append(tuple(c + nrm * w / 2)); side2.append(tuple(c - nrm * w / 2))
    return poly_mask(side1 + side2[::-1]), (np.array(base), d, nrm, length)


def shade_leaf(img, mask, geo, light_bias=0.0, tone=1.0):
    base, d, nrm, length = geo
    y, x = np.mgrid[0:H * S, 0:W * S].astype(np.float32) / S
    rel = np.stack([x - base[0], y - base[1]], -1)
    along = np.clip((rel @ d) / length, 0, 1)
    across = rel @ nrm
    young = np.array([0.52, 0.80, 0.36], np.float32); deep = np.array([0.20, 0.52, 0.22], np.float32)
    col = deep * (1 - along[..., None]) + young * along[..., None]
    # The leaf folds along its midrib: lit on one half, shaded on the other.
    half = np.tanh(across * 0.9)
    lam = 0.78 + 0.22 * (-half * np.sign(nrm[0] * LIGHT[0] + nrm[1] * LIGHT[1] + 1e-6)) + light_bias
    col = col * lam[..., None] * tone
    rib = np.exp(-(across / 0.45) ** 2) * (along > 0.05) * (along < 0.9) * 0.18
    col = col + rib[..., None] * np.array([0.9, 1.0, 0.8])
    gloss = np.exp(-((along - 0.45) / 0.18) ** 2 - ((across + 1.2) / 1.2) ** 2) * 0.18
    col = col + gloss[..., None]
    over(img, np.clip(col, 0, 1), mask)


def stem(img, pts, width):
    y, x = np.mgrid[0:H * S, 0:W * S].astype(np.float32) / S
    m = np.zeros((H * S, W * S), np.float32)
    big = Image.new('L', (W * S * 4, H * S * 4), 0)
    dr = ImageDraw.Draw(big)
    dr.line([(px * S * 4, py * S * 4) for px, py in pts], fill=255, width=int(width * S * 4), joint='curve')
    m = np.asarray(big.resize((W * S, H * S), Image.LANCZOS), np.float32) / 255
    col = np.array([0.45, 0.70, 0.32], np.float32) * (0.85 + 0.2 * smoothstep(0, W, x) * 0)[..., None]
    over(img, np.clip(col, 0, 1), m)


def bezier(p0, p1, p2, n=30):
    t = np.linspace(0, 1, n)[:, None]
    return [tuple(v) for v in ((1 - t) ** 2 * np.array(p0) + 2 * (1 - t) * t * np.array(p1) + t ** 2 * np.array(p2))]


def sprout_layer(wilted=False):
    img = canvas()
    bx, by = BASE
    if not wilted:
        tip = (bx + 1, by - 30)
        stem(img, bezier((bx, by + 1), (bx - 3, by - 16), tip), 2.6)
        lm, g = leaf_mask(tip, -150, 23, 12, curl=-0.4); shade_leaf(img, lm, g, 0.05)
        rm, g2 = leaf_mask(tip, -30, 25, 12.5, curl=0.4); shade_leaf(img, rm, g2, -0.02)
    else:
        # The stem rises, then arches over; both leaves hang from the tip, limp and a shade paler.
        tip = (bx + 14, by - 21)
        stem(img, bezier((bx, by + 1), (bx + 2, by - 31), tip), 2.4)
        lm, g = leaf_mask(tip, 150, 21, 10.5, curl=0.6); shade_leaf(img, lm, g, -0.04, tone=0.84)
        rm, g2 = leaf_mask(tip, 35, 22, 10.5, curl=-0.6); shade_leaf(img, rm, g2, -0.08, tone=0.80)
    return img


def tray_layer():
    img = canvas()
    y, x = np.mgrid[0:H * S, 0:W * S].astype(np.float32) / S
    x0, x1, front, back, depth = 22, 138, 118, 84, 14
    sh = cv2.GaussianBlur(poly_mask([(x0 - 2, front + depth - 4), (x1 + 6, front + depth - 4), (x1 + 2, front + depth + 6), (x0 + 2, front + depth + 6)], 0), (0, 0), 4 * S) * 0.35
    over(img, np.array([0.25, 0.18, 0.12]), sh)
    inset = 7
    # Soil seen from a little above, inside the walls.
    soil = poly_mask([(x0 + inset, back + 3), (x1 - inset, back + 3), (x1 - 3, front), (x0 + 3, front)])
    grain = noise(1.2, 0.10) + noise(5, 0.06)
    rows = 0.06 * np.cos((x - x0) / (x1 - x0) * np.pi * 10)
    sc = np.array([0.34, 0.23, 0.15], np.float32) * (1 + grain + rows)[..., None]
    sc *= (0.70 + 0.35 * smoothstep(back, front, y))[..., None]
    over(img, np.clip(sc, 0, 1), soil)
    # Back and side rims (thin), then the front wall in teak.
    rim_back = poly_mask([(x0 + 4, back), (x1 - 4, back), (x1 - inset, back + 3.5), (x0 + inset, back + 3.5)])
    wood_tex = wood(H * S, W * S, 501, podium.TEAK, ring=8)
    over(img, wood_tex * 0.78, rim_back)
    for side in (0, 1):
        pts = [(x0 + 4, back), (x0 + inset, back + 3.5), (x0 + 3, front), (x0, front)] if side == 0 else \
              [(x1 - 4, back), (x1 - inset, back + 3.5), (x1 - 3, front), (x1, front)]
        over(img, wood_tex * (0.95 if side == 0 else 0.72), poly_mask(pts))
    fw = poly_mask([(x0, front), (x1, front), (x1, front + depth), (x0, front + depth)])
    t = np.clip((y - front) / depth, 0, 1)
    lip = 1.12 - 0.35 * t + 0.25 * np.exp(-t / 0.08)
    over(img, np.clip(wood_tex * lip[..., None], 0, 1), fw)
    return img


def cloche_layer():
    img = canvas()
    y, x = np.mgrid[0:H * S, 0:W * S].astype(np.float32) / S
    cx, top, base_y, rx = 80, 18, 132, 52
    # Wooden plate under the dome.
    plate = ellipse_mask(cx, base_y, rx + 6, 5) + poly_mask([(cx - rx - 6, base_y), (cx + rx + 6, base_y), (cx + rx + 6, base_y + 4), (cx - rx - 6, base_y + 4)], 0)
    plate = np.clip(plate, 0, 1) * (y > base_y - 5)
    over(img, wood(H * S, W * S, 601, podium.WALNUT, ring=9) * (1 + 0.15 * np.exp(-(y - base_y + 5) / 2))[..., None], plate)
    # Dome: a tall half-ellipse; glass is mostly clear, its edges and highlights carry it.
    ry = base_y - top
    d = ((x - cx) / rx) ** 2 + ((y - base_y) / ry) ** 2
    dome = smoothstep(1.006, 0.994, d) * (y <= base_y)
    edge = np.exp(-((1 - np.sqrt(np.clip(d, 0, 4))) / 0.05) ** 2) * dome
    fill = 0.06 + 0.24 * edge
    glass = np.ones((H * S, W * S, 3), np.float32) * np.array([0.93, 0.97, 0.98])
    over(img, glass, fill * dome)
    streak = np.exp(-(((x - (cx - rx * 0.55)) * 1.0 + (y - (top + ry * 0.45)) * 0.18) / 3.2) ** 2) * dome * smoothstep(base_y - 10, top + 20, y)
    over(img, np.ones(3), streak * 0.55)
    streak2 = np.exp(-(((x - (cx + rx * 0.62)) * 1.0 - (y - (top + ry * 0.55)) * 0.10) / 1.6) ** 2) * dome * smoothstep(base_y - 8, top + 30, y)
    over(img, np.ones(3), streak2 * 0.35)
    # Knob on top.
    knob = ellipse_mask(cx, top - 3, 5, 4)
    kc = np.ones((H * S, W * S, 3), np.float32) * 0.92
    over(img, kc, knob * 0.75)
    over(img, np.ones(3), ellipse_mask(cx - 1.5, top - 4.5, 1.6, 1.2) * 0.9)
    return img


def cloud_layer():
    img = canvas()
    y, x = np.mgrid[0:H * S, 0:W * S].astype(np.float32) / S
    blobs = [(58, 76, 22), (82, 66, 27), (106, 78, 20), (80, 86, 26), (46, 88, 15), (118, 90, 14)]
    sdf = np.full((H * S, W * S), 1e3, np.float32)
    k = 5.0                                            # smooth union: puffs melt into each other, no seams
    for cx, cy, r in blobs:
        d = np.hypot(x - cx, y - cy) - r
        h = np.clip(0.5 + 0.5 * (d - sdf) / k, 0, 1)
        sdf = d * (1 - h) + sdf * h - k * h * (1 - h)
    sdf = np.maximum(sdf, y - 100)                     # a flat underside
    sdf = cv2.GaussianBlur(sdf, (0, 0), 0.7 * S)
    m = smoothstep(0.4, -0.4, sdf)
    gy, gx = np.gradient(sdf)
    lean = np.exp(np.clip(sdf, -30, 0) / 6)
    n = np.stack([gx * lean, gy * lean, np.ones_like(sdf)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    lam = np.clip(n @ LIGHT, 0, 1)
    col = np.array([0.86, 0.89, 0.92], np.float32) * (0.80 + 0.28 * lam)[..., None]
    col *= (1 - 0.12 * smoothstep(80, 100, y))[..., None]
    sh = soft_shadow(80, 118, 40, 4, 0.18)
    over(img, np.array([0.25, 0.22, 0.2]), sh)
    over(img, np.clip(col, 0, 1), m)
    return img


def save(name, img):
    os.makedirs(OUT, exist_ok=True)
    u8 = (np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)
    bgra = cv2.cvtColor(u8, cv2.COLOR_RGBA2BGRA)
    h, w = bgra.shape[:2]
    cv2.imwrite(os.path.join(OUT, f'{name}@3x.png'), bgra)
    for s, suffix in ((2, '@2x'), (1, '')):
        cv2.imwrite(os.path.join(OUT, f'{name}{suffix}.png'), cv2.resize(bgra, (round(w * s / 3), round(h * s / 3)), interpolation=cv2.INTER_AREA))


if __name__ == '__main__':
    save('pot', pot_layer())
    save('sprout', sprout_layer())
    save('wilted', sprout_layer(wilted=True))
    save('tray', tray_layer())
    save('cloche', cloche_layer())
    save('cloud', cloud_layer())
    geo = {'width': W, 'height': H, 'stemX': BASE[0], 'stemY': BASE[1]}
    body = json.dumps(geo, indent=2).replace('"', "'")
    with open(os.path.join(MOBILE, 'src', 'ui', 'sceneGeometry.ts'), 'w') as f:
        f.write('// Written by scripts/build-scenes.py. Do not edit by hand.\n')
        f.write('export const SCENE = ' + re.sub(r"'(\w+)':", r'\1:', body) + ' as const;\n')
    print('scenes written to', os.path.normpath(OUT))
