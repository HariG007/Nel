#!/usr/bin/env python3
"""
Renders the breeze over the empty-state sprout (PRD 28a follow-up): white air lines that sweep in from the
left, one of them curling into a spiral just past the plant, drawn on as they travel and fading from the tail,
with a faint shadow under each line so they read on beige. One pass of the breeze is a sprite sheet of frames
in the scenes' canvas (scripts/build-scenes.py), cropped to the band the air travels through.

    python3 scripts/build-wind.py

Writes apps/mobile/assets/scenes/wind{,@2x}.png and apps/mobile/src/ui/windGeometry.ts.
"""
import json, math, os, re
import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
MOBILE = os.path.join(HERE, '..', 'apps', 'mobile')
OUT = os.path.join(MOBILE, 'assets', 'scenes')

W = 188                     # dp, the scenes' canvas width
CX = 94
TOP, BAND = 2, 94          # dp: the band of the canvas the air travels through (y from TOP to TOP + BAND)
COLS, ROWS = 6, 6
FRAMES = COLS * ROWS
SS = 2                      # output px per dp (the @2x sheet); drawn at 4x that and reduced
HI = SS * 4


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def path_a(u):
    """The main gust: over the leaves, curling into one loop past the plant, out to the upper right."""
    x = -12 + 214 * u
    y = 37 - 4 * u + 2.2 * np.sin(u * 7.0)
    th = 2 * np.pi * smoothstep(0.54, 0.80, u)
    R = 12.5
    x = x + R * np.sin(th)
    y = y - R * (1 - np.cos(th))
    return x, y


def path_b(u):
    """A low, short line that slips in at pot height and fades before the stem."""
    x = -12 + 96 * u
    y = 72 - 5 * u + 1.6 * np.sin(u * 5.5 + 0.6)
    return x, y


def path_c(u):
    """The air that went round the plant, leaving on the right."""
    x = 112 + 92 * u
    y = 64 - 8 * u - 3.0 * np.sin(u * 3.2)
    return x, y


# Each line: path, timing within the pass (head start, head end), tail length (dp), width (dp), strength.
LINES = [
    (path_a, 0.00, 0.86, 90, 2.6, 1.0),
    (path_b, 0.06, 0.52, 46, 1.7, 0.9),
    (path_c, 0.38, 0.96, 42, 1.6, 0.85),
]


def resample(fn, n=3000):
    u = np.linspace(0, 1, n)
    x, y = fn(u)
    s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])
    return x, y, s


def ease(t):
    # The air speeds up as it arrives and eases as it leaves.
    return t * t * (3 - 2 * t) * 0.7 + t * 0.3


def frame(t):
    h, w = BAND * HI, W * HI
    white = np.zeros((h, w), np.uint8)
    shade = np.zeros((h, w), np.uint8)
    for fn, t0, t1, tail, width, strength in LINES:
        if t < t0 or t > t1 + 0.12:
            continue
        x, y, s = resample(fn)
        total = s[-1]
        p = ease(np.clip((t - t0) / (t1 - t0), 0, 1))
        head = p * (total + tail * 0.2)                         # the head runs off the end, then the tail follows
        fade_out = 1 - smoothstep(t1 - 0.04, t1 + 0.12, t)
        fade_in = smoothstep(t0, t0 + 0.08, t)
        sel = (s <= head) & (s >= head - tail)
        if sel.sum() < 2:
            continue
        idx = np.nonzero(sel)[0][::3]
        for a, b in zip(idx[:-1], idx[1:]):
            q = (s[b] - (head - tail)) / tail                   # 0 at the tail, 1 at the head
            tip = smoothstep(0.0, 4.0, head - s[b])             # a rounded, slightly thinner head
            wd = width * (0.25 + 0.75 * q) * (0.75 + 0.25 * tip)
            al = strength * q ** 1.4 * fade_in * fade_out
            p1 = (int(x[a] * HI), int((y[a] - TOP) * HI)); p2 = (int(x[b] * HI), int((y[b] - TOP) * HI))
            cv2.line(white, p1, p2, int(255 * al), max(1, int(round(wd * HI))), cv2.LINE_AA)
            o = int(0.5 * HI)
            cv2.line(shade, (p1[0], p1[1] + o), (p2[0], p2[1] + o), int(255 * al), max(1, int(round((wd + 1.4) * HI))), cv2.LINE_AA)
    wa = white.astype(np.float32) / 255
    # A thin, soft edge a little darker than the page, so white air reads on beige.
    sa = cv2.GaussianBlur(shade.astype(np.float32) / 255, (0, 0), 0.6 * HI) * 0.30
    wa = cv2.GaussianBlur(wa, (0, 0), 0.25 * HI)
    a = wa + sa * (1 - wa)
    rgb = np.zeros((h, w, 3), np.float32)
    shadow_col = np.array([0.55, 0.52, 0.48], np.float32)
    rgb[:] = shadow_col
    rgb = rgb * (1 - wa[..., None]) + np.array([1.0, 1.0, 1.0], np.float32) * wa[..., None]
    rgba = np.concatenate([rgb, a[..., None]], -1)
    return cv2.resize(rgba, (W * SS, BAND * SS), interpolation=cv2.INTER_AREA)


def push_at():
    """When, in the pass, the main line's head reaches the stem: the plant starts to bend then."""
    fn, t0, t1, tail, *_ = LINES[0]
    x, y, s = resample(fn)
    s_stem = s[np.argmin(np.abs(x - (CX - 6)))]
    for t in np.linspace(t0, t1, 400):
        p = ease(np.clip((t - t0) / (t1 - t0), 0, 1))
        if p * (s[-1] + tail * 0.2) >= s_stem:
            return float(t)
    return 0.4


if __name__ == '__main__':
    fw, fh = W * SS, BAND * SS
    sheet = np.zeros((fh * ROWS, fw * COLS, 4), np.float32)
    for i in range(FRAMES):
        f = frame(i / (FRAMES - 1))
        r, c = divmod(i, COLS)
        sheet[r * fh:(r + 1) * fh, c * fw:(c + 1) * fw] = f
    u8 = (np.clip(sheet, 0, 1) * 255 + 0.5).astype(np.uint8)
    bgra = cv2.cvtColor(u8, cv2.COLOR_RGBA2BGRA)
    os.makedirs(OUT, exist_ok=True)
    cv2.imwrite(os.path.join(OUT, 'wind@2x.png'), bgra)
    cv2.imwrite(os.path.join(OUT, 'wind.png'), cv2.resize(bgra, (bgra.shape[1] // 2, bgra.shape[0] // 2), interpolation=cv2.INTER_AREA))
    geo = {'top': TOP, 'band': BAND, 'width': W, 'cols': COLS, 'rows': ROWS, 'frames': FRAMES, 'pushAt': round(push_at(), 3)}
    body = json.dumps(geo, indent=2).replace('"', "'")
    with open(os.path.join(MOBILE, 'src', 'ui', 'windGeometry.ts'), 'w') as f:
        f.write('// Written by scripts/build-wind.py. Do not edit by hand.\n')
        f.write('export const WIND = ' + re.sub(r"'(\w+)':", r'\1:', body) + ' as const;\n')
    print('wind written; push at', geo['pushAt'])
