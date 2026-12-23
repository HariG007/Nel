#!/usr/bin/env python3
"""
Renders the wooden garden gate that stands in front of a locked plant (LockedStage), and the brass padlock that
hangs on it, as images.

Everything is procedural (no photos, no licences), with the podium's timber (scripts/build-podium.py): two walnut
posts with capped tops, two rails and a diagonal brace behind seven teak pickets with rounded tops that rise towards the middle, an iron
hasp with a ring across the centre pickets. Each board is shaded from its own rounded bevel, lit from the top left,
with a satin varnish sheen, crisp dark joins, and the soft shadow the pickets and posts cast on the rails behind.
The padlock is its own image (so the app can give it a little shake): a polished brass body with a keyhole and a
steel shackle, with its own soft shadow. All shadows end inside the images.

    python3 scripts/build-gate.py

Writes apps/mobile/assets/garden/gate{,@2x,@3x}.webp and padlock{,@2x,@3x}.webp. Keep GATE in
apps/mobile/src/ui/LockedStage.tsx in step with the sizes below.
"""
import importlib.util
import os
import numpy as np
import cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('podium', os.path.join(HERE, 'build-podium.py'))
pod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pod)
S = pod.S
OUT = os.path.join(HERE, '..', 'apps', 'mobile', 'assets', 'garden')

GW, GH = 280, 150            # the gate image (dp)
POSTS = ((6, 30), (250, 274))
RAILS = ((44, 57), (106, 119))
PICKETS, PICKET_W = 7, 24
HASP_Y = 78                  # the hasp plate's top
RING = (140, 95)             # where the padlock hangs (the ring's lowest point), dp
LW, LH = 44, 58              # the padlock image (dp)
LIGHT = np.array([-0.45, -0.7, 0.56]); LIGHT /= np.linalg.norm(LIGHT)
HALF = LIGHT + np.array([0, 0, 1.0]); HALF /= np.linalg.norm(HALF)


def grid(w, h):
    y, x = np.mgrid[0:h * S, 0:w * S].astype(np.float32)
    return x / S, y / S   # in dp


def sd_round_rect(x, y, x0, y0, x1, y1, r):
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    bx, by = (x1 - x0) / 2 - r, (y1 - y0) / 2 - r
    qx, qy = np.abs(x - cx) - bx, np.abs(y - cy) - by
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r


def shade(sd, bevel, albedo, sheen=0.16, gloss=30, edge=0.9):
    """Colour and alpha of a raised shape from its signed distance (dp, negative inside)."""
    inside = np.clip(-sd, 0, None)
    t = np.clip(inside / bevel, 0, 1)
    hgt = np.sqrt(1 - (1 - t) ** 2) * bevel              # a rounded bevel
    gy, gx = np.gradient(hgt * S)
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    diff = np.clip(n @ LIGHT, 0, 1)
    spec_ = np.clip(n @ HALF, 0, 1) ** gloss
    col = albedo * (0.42 + 0.72 * diff[..., None]) + sheen * spec_[..., None]
    col *= (1 - 0.3 * (1 - pod.smoothstep(0, edge, inside)))[..., None]   # crisp dark joins at every edge
    alpha = np.clip(0.5 - sd * S, 0, 1)                   # one-pixel antialiased edge
    return np.clip(col, 0, 1), alpha


def over(dst, src_col, src_a):
    """src over dst (dst: h×w×4, straight alpha)."""
    a = src_a[..., None]
    da = dst[..., 3:4]
    out_a = a + da * (1 - a)
    dst[..., :3] = (src_col * a + dst[..., :3] * da * (1 - a)) / np.maximum(out_a, 1e-6)
    dst[..., 3:4] = out_a


def cast(alpha, dx, dy, blur, strength):
    """A soft shadow of a layer, moved down and right."""
    m = cv2.GaussianBlur(alpha, (0, 0), blur * S)
    m = np.roll(m, (int(dy * S), int(dx * S)), axis=(0, 1))
    m[: int(dy * S), :] = 0
    m[:, : int(dx * S)] = 0
    return np.clip(m * strength, 0, 1)


def gate():
    x, y = grid(GW, GH)
    h, w = x.shape
    img = np.zeros((h, w, 4), np.float32)
    teak = pod.wood(h, w, 71, pod.TEAK, ring=12, vertical=True)
    walnut_v = pod.wood(h, w, 72, pod.WALNUT, ring=9, vertical=True)
    walnut_h = pod.wood(h, w, 73, pod.WALNUT, ring=9)

    # Rails, behind everything.
    rails_a = np.zeros((h, w), np.float32)
    rails_c = np.zeros((h, w, 3), np.float32)
    for (y0, y1) in RAILS:
        c, a = shade(sd_round_rect(x, y, POSTS[0][1] - 4, y0, POSTS[1][0] + 4, y1, 3), 2.6, walnut_h, sheen=0.1)
        rails_c = np.where(a[..., None] > rails_a[..., None], c, rails_c)
        rails_a = np.maximum(rails_a, a)

    # The diagonal brace a real gate has, from the low rail at the hinge side up to the high rail: behind the
    # pickets, so it shows only through the gaps.
    ax, ay = POSTS[0][1] + 2, (RAILS[1][0] + RAILS[1][1]) / 2
    bx, by = POSTS[1][0] - 2, (RAILS[0][0] + RAILS[0][1]) / 2
    vx, vy = bx - ax, by - ay
    tt = np.clip(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy), 0, 1)
    brace_sd = np.hypot(x - (ax + tt * vx), y - (ay + tt * vy)) - 5.5
    c, a = shade(brace_sd, 2.4, walnut_h * 0.95, sheen=0.1)
    rails_c = np.where(a[..., None] > rails_a[..., None], c, rails_c)
    rails_a = np.maximum(rails_a, a)

    # Pickets: rounded tops on a gentle arch, tallest in the middle.
    span0, span1 = POSTS[0][1] + 4, POSTS[1][0] - 4
    gap = (span1 - span0 - PICKETS * PICKET_W) / (PICKETS - 1)
    pick_a = np.zeros((h, w), np.float32)
    pick_c = np.zeros((h, w, 3), np.float32)
    for i in range(PICKETS):
        x0 = span0 + i * (PICKET_W + gap)
        off = (i - (PICKETS - 1) / 2) / ((PICKETS - 1) / 2)
        top = 14 + 12 * off * off
        sd = sd_round_rect(x, y, x0, top, x0 + PICKET_W, GH - 3, PICKET_W / 2 - 0.5)
        # Each picket its own board: a slightly different tone.
        tint = 1 + 0.06 * np.sin(i * 2.3)
        c, a = shade(sd, 3.2, teak * tint, sheen=0.18)
        pick_c = np.where(a[..., None] > 0.5, c, pick_c)
        pick_a = np.maximum(pick_a, a)

    # Posts, in front, with a cap.
    post_a = np.zeros((h, w), np.float32)
    post_c = np.zeros((h, w, 3), np.float32)
    for (x0, x1) in POSTS:
        c, a = shade(sd_round_rect(x, y, x0, 10, x1, GH - 1, 3.5), 3.4, walnut_v, sheen=0.14)
        post_c = np.where(a[..., None] > 0.5, c, post_c); post_a = np.maximum(post_a, a)
        cap_c, cap_a = shade(sd_round_rect(x, y, x0 - 3, 2, x1 + 3, 12, 3.5), 2.6, walnut_h * 0.92, sheen=0.2)
        post_c = np.where(cap_a[..., None] > 0.5, cap_c, post_c); post_a = np.maximum(post_a, cap_a)

    # The pickets and posts shade the rails behind them; the posts shade the pickets' outer edges a little.
    rail_sh = np.maximum(cast(pick_a, 2.2, 2.6, 1.6, 0.55), cast(post_a, 2.6, 2.6, 2.0, 0.5))
    rails_c *= (1 - rail_sh)[..., None]
    pick_c *= (1 - cast(post_a, 2.0, 1.5, 2.0, 0.35))[..., None]
    over(img, rails_c, rails_a)
    over(img, pick_c, pick_a)
    over(img, post_c, post_a)

    # The iron hasp across the middle pickets, with two rivets and the ring the padlock hangs from.
    iron = np.array([0.25, 0.25, 0.27], np.float32)
    hx0, hx1 = RING[0] - 26, RING[0] + 26
    plate_sd = sd_round_rect(x, y, hx0, HASP_Y, hx1, HASP_Y + 11, 2.5)
    plate_sh = cast(np.clip(0.5 - plate_sd * S, 0, 1), 1.2, 1.8, 1.2, 0.45)
    img[..., :3] *= (1 - plate_sh)[..., None]
    c, a = shade(plate_sd, 1.4, np.broadcast_to(iron, (h, w, 3)), sheen=0.35, gloss=24)
    over(img, c, a)
    for rx in (hx0 + 6, hx1 - 6):
        c, a = shade(np.hypot(x - rx, y - (HASP_Y + 5.5)) - 2.1, 1.6, np.broadcast_to(iron * 1.25, (h, w, 3)), sheen=0.6, gloss=40)
        over(img, c, a)
    ring_sd = np.abs(np.hypot(x - RING[0], y - (RING[1] - 5)) - 4.2) - 1.3
    ring_sd = np.where(y < HASP_Y + 6, 9, ring_sd)
    c, a = shade(ring_sd, 1.2, np.broadcast_to(iron * 1.2, (h, w, 3)), sheen=0.55, gloss=40, edge=0.4)
    over(img, c, a)
    return img


def padlock():
    x, y = grid(LW, LH)
    h, w = x.shape
    img = np.zeros((h, w, 4), np.float32)
    cx = LW / 2
    # Steel shackle: a thick U whose legs go into the body.
    r_out, thick = 11.5, 4.4
    rc = r_out - thick / 2
    top_c = 4 + r_out
    arc = np.abs(np.hypot(x - cx, y - top_c) - rc) - thick / 2
    legs = np.minimum(np.abs(x - (cx - rc)), np.abs(x - (cx + rc))) - thick / 2
    shackle_sd = np.where(y < top_c, arc, np.maximum(legs, y - 30))
    steel = np.array([0.72, 0.74, 0.77], np.float32)
    rng = np.random.default_rng(5)
    brushed = 1 + 0.03 * pod.aniso_noise(h, w, 1, 12 * S, rng)[..., None]
    sh_c, sh_a = shade(shackle_sd, thick / 2, steel * brushed, sheen=0.8, gloss=50, edge=0.6)
    # Brass body.
    body_sd = sd_round_rect(x, y, 3, 24, LW - 3, LH - 4, 8)
    brass = np.array([0.86, 0.64, 0.26], np.float32)
    # A soft studio reflection: lighter across the top of the body, deeper towards its foot.
    env = (1.15 - 0.4 * pod.smoothstep(24, LH - 4, y))[..., None]
    bo_c, bo_a = shade(body_sd, 5.0, brass * env * brushed, sheen=0.85, gloss=36, edge=0.8)
    # The keyhole.
    key = np.minimum(np.hypot(x - cx, y - 37) - 3.1, sd_round_rect(x, y, cx - 1.3, 37, cx + 1.3, 46, 1.2))
    key_a = np.clip(0.5 - key * S, 0, 1)
    bo_c = bo_c * (1 - 0.82 * key_a[..., None])
    # Shadow first (inside the image), then the shackle, then the body over the shackle's legs.
    all_a = np.maximum(sh_a, bo_a)
    sh = cast(all_a, 1.4, 2.4, 1.8, 0.38)
    shadow = np.zeros((h, w, 4), np.float32)
    shadow[..., 3] = sh * (1 - all_a)
    img = shadow
    over(img, sh_c, sh_a)
    over(img, bo_c, bo_a)
    return img


def save(name, rgba, w, h):
    os.makedirs(OUT, exist_ok=True)
    f = np.clip(rgba, 0, 1).astype(np.float32)
    f[..., :3] *= f[..., 3:4]                 # premultiply: no dark fringes when scaled down
    for scale, suffix in ((3, '@3x'), (2, '@2x'), (1, '')):
        small = f if scale == S else cv2.resize(f, (w * scale, h * scale), interpolation=cv2.INTER_AREA)
        a = small[..., 3:4]
        rgb = np.where(a > 0, small[..., :3] / np.maximum(a, 1e-6), 0)
        u8 = (np.dstack([rgb, a]) * 255 + 0.5).clip(0, 255).astype(np.uint8)
        Image.fromarray(u8, 'RGBA').save(os.path.join(OUT, f'{name}{suffix}.webp'), 'WEBP', quality=88, method=6)


if __name__ == '__main__':
    save('gate', gate(), GW, GH)
    save('padlock', padlock(), LW, LH)
    print('gate written to', os.path.abspath(OUT))
