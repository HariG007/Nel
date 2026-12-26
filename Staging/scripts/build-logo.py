#!/usr/bin/env python3
"""
Nel's logo (brand, Dec 2026): a pale pill, "ne" in heavy black, and an "l" that is a green bar with a leaf cut from
its right edge. The source is design/brand/nel-logo-reference.jpg (1024 x 1024, the pill at 128,307 and 768 x 410).

This script redraws it as vectors and writes every file that uses it:
  - "n" and "e": traced from the reference at 8x, then fitted with smooth cubic curves (Schneider's method), corners
    kept sharp, near-straight curves written as lines. Overlap with the reference: about 99.5%.
  - "l": built from geometry measured on the reference: the bar, the leaf (a lens of two circular arcs) and the cut
    around it (two arcs), written as exact SVG arcs.
Outputs: apps/mobile/assets/brand/*.svg, the app icon, adaptive icon, splash and favicon PNGs (rsvg-convert), and
apps/mobile/src/ui/logoGeometry.ts for the in-app <Logo>. Run: python3 Staging/scripts/build-logo.py
"""
import json, math, subprocess, sys
from pathlib import Path
import cv2, numpy as np

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / 'design/brand/nel-logo-reference.jpg'
OUT = ROOT / 'apps/mobile/assets/brand'
TS = ROOT / 'apps/mobile/src/ui/logoGeometry.ts'
import cv2, numpy as np, json
S = 8
OX, OY = 128, 307
im = cv2.imread(str(REF)).astype(np.float32)
gray = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
# 0 on the pill, 1 on ink
a = np.clip((236.0 - gray) / (236.0 - 19.0), 0, 1)
a[:, 690:] = 0  # the green l is built from geometry
a = cv2.GaussianBlur(a, (0, 0), 0.8)  # JPEG noise off the edges
up = cv2.resize(a, None, fx=S, fy=S, interpolation=cv2.INTER_CUBIC)
up = cv2.GaussianBlur(up, (0, 0), S*0.6)
m = (up > 0.5).astype(np.uint8)
cnts, hier = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)

def bez(p0, p1, p2, p3, t):
    t = t[:, None]
    return (1-t)**3*p0 + 3*(1-t)**2*t*p1 + 3*(1-t)*t**2*p2 + t**3*p3

def chord_params(P):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    return d / d[-1] if d[-1] > 0 else d

def fit_cubic(P, t1, t2, err):
    """Least-squares cubic through P with end tangents t1 (out of start) and t2 (into end)."""
    u = chord_params(P)
    for _ in range(6):
        p0, p3 = P[0], P[-1]
        A1 = 3*(1-u)**2*u; A2 = 3*(1-u)*u**2
        a1 = A1[:, None]*t1; a2 = A2[:, None]*t2
        C = np.array([[np.sum(a1*a1), np.sum(a1*a2)], [np.sum(a1*a2), np.sum(a2*a2)]])
        base = bez(p0, p0, p3, p3, u)
        X = np.array([np.sum(a1*(P-base)), np.sum(a2*(P-base))])
        try:
            al, be = np.linalg.solve(C, X)
        except np.linalg.LinAlgError:
            al = be = -1
        seg = np.hypot(*(p3-p0))
        if al < 1e-3*seg or be < 1e-3*seg:
            al = be = seg/3
        c1, c2 = p0 + al*t1, p3 + be*t2
        Q = bez(p0, c1, c2, p3, u)
        e = np.hypot(*(Q-P).T)
        if e.max() < err:
            return (p0, c1, c2, p3), e.max(), None
        # Newton reparameterisation
        d1 = 3*((1-u)[:, None]**2*(c1-p0) + 2*((1-u)*u)[:, None]*(c2-c1) + (u**2)[:, None]*(p3-c2))
        d2 = 6*((1-u)[:, None]*(c2-2*c1+p0) + u[:, None]*(p3-2*c2+c1))
        num = np.sum((Q-P)*d1, 1); den = np.sum(d1*d1, 1) + np.sum((Q-P)*d2, 1)
        with np.errstate(divide="ignore", invalid="ignore"):
            u = np.clip(u - np.where(np.abs(den) > 1e-9, num/den, 0), 0, 1)
        u[0], u[-1] = 0, 1
    return (p0, c1, c2, p3), e.max(), int(np.argmax(e))

def unit(v):
    n = np.hypot(*v); return v/n if n > 1e-9 else v

def fit(P, err, depth=0):
    if len(P) < 4:
        p0, p3 = P[0], P[-1]
        return [(p0, p0+(p3-p0)/3, p0+2*(p3-p0)/3, p3)]
    k = min(6, len(P)//3)
    t1 = unit(P[k]-P[0]); t2 = unit(P[-1-k]-P[-1])
    c, e, split = fit_cubic(P, t1, t2, err)
    if split is None or depth > 14:
        return [c]
    split = max(3, min(len(P)-4, split))
    return fit(P[:split+1], err, depth+1) + fit(P[split:], err, depth+1)

def corners(P, ang=38, w=10):
    """Indices where the outline turns sharply (stroke ends and joins)."""
    n = len(P); out = []
    for i in range(n):
        a = P[(i-w) % n]; b = P[i]; c = P[(i+w) % n]
        v1 = unit(b-a); v2 = unit(c-b)
        if np.degrees(np.arccos(np.clip(np.dot(v1, v2), -1, 1))) > ang:
            out.append(i)
    # keep the sharpest of each run
    keep = []
    for i in out:
        if keep and (i - keep[-1]) <= w:
            continue
        keep.append(i)
    return keep

paths = []
for i, c in enumerate(cnts):
    P = c[:, 0, :].astype(float) / S
    if cv2.contourArea(c) / S / S < 50:
        continue
    # corners from a simplified polygon: stroke ends, joins and the e's cut
    poly = cv2.approxPolyDP(c, S*0.6, True)[:, 0, :].astype(float) / S
    corner_pts = []
    for j in range(len(poly)):
        a0, b0, c0 = poly[j-1], poly[j], poly[(j+1) % len(poly)]
        v1, v2 = unit(b0-a0), unit(c0-b0)
        turn = np.degrees(np.arccos(np.clip(np.dot(v1, v2), -1, 1)))
        if turn > 50 and min(np.hypot(*(b0-a0)), np.hypot(*(c0-b0))) > 4:
            corner_pts.append(b0)
    idxs = sorted({int(np.argmin(np.hypot(*(P-q).T))) for q in corner_pts})
    if not idxs:
        idxs = [0]
    segs = []
    for j in range(len(idxs)):
        a_, b_ = idxs[j], idxs[(j+1) % len(idxs)]
        seg = P[a_:b_+1] if b_ > a_ else np.vstack([P[a_:], P[:b_+1]])
        if len(seg) < 2:
            continue
        segs += fit(seg, 0.3)
    d = f"M{segs[0][0][0]-OX:.2f} {segs[0][0][1]-OY:.2f}"
    for p0, c1, c2, p3 in segs:
        # a near-straight cubic becomes a line
        L = np.hypot(*(p3-p0))
        cr = lambda u, v: u[0]*v[1]-u[1]*v[0]
        dev = max(abs(cr(unit(p3-p0), c1-p0)), abs(cr(unit(p3-p0), c2-p0))) if L > 1e-6 else 0
        if dev < 0.15:
            d += f"L{p3[0]-OX:.2f} {p3[1]-OY:.2f}"
        else:
            d += f"C{c1[0]-OX:.2f} {c1[1]-OY:.2f} {c2[0]-OX:.2f} {c2[1]-OY:.2f} {p3[0]-OX:.2f} {p3[1]-OY:.2f}"
    d += "Z"
    paths.append({'d': d, 'hole': bool(hier[0][i][3] >= 0), 'segs': len(segs)})

W, H = 768.0, 410.0
PILL, INK, GREEN = '#F1EEE4', '#121212', '#1CA144'
ne = paths

def circ_inter(c1, r1, c2, r2):
    c1, c2 = np.array(c1), np.array(c2); d = np.hypot(*(c2-c1))
    a = (r1*r1 - r2*r2 + d*d)/(2*d); h = math.sqrt(max(r1*r1 - a*a, 0))
    m = c1 + a*(c2-c1)/d; perp = np.array([-(c2-c1)[1], (c2-c1)[0]])/d
    return m + h*perp, m - h*perp

def line_x(c, r, x, pick):
    dy = math.sqrt(r*r - (x-c[0])**2); ys = (c[1]-dy, c[1]+dy)
    return np.array([x, ys[0] if pick == 'top' else ys[1]])

def arc(c, r, A, B, via):
    """SVG arc from A to B on circle (c, r) passing through the angle of `via`."""
    ang = lambda P: math.atan2(P[1]-c[1], P[0]-c[0])
    a, b, v = ang(A), ang(B), ang(via)
    def ccw_span(s, e): return (e - s) % (2*math.pi)  # increasing angle (clockwise on screen)
    sweep = 1 if ccw_span(a, v) < ccw_span(a, b) else 0
    span = ccw_span(a, b) if sweep else ccw_span(b, a)
    large = 1 if span > math.pi else 0
    return f"A{r:.2f} {r:.2f} 0 {large} {sweep} {B[0]:.2f} {B[1]:.2f}"

# The l: a bar with the leaf's cut-out on its right edge, and the leaf (PRD brand, measured from the reference)
x0, x1, y0, y1 = 576.0, 640.6, 66.5, 338.6
C_ul, r_ul = (673.66, 198.33), 59.65   # leaf, upper-left edge
C_lr, r_lr = (621.14, 146.13), 57.37   # leaf, lower-right edge
C_cu, r_cu = (676.31, 200.85), 76.20   # cut, upper-left edge
C_cl, r_cl = (611.24, 83.56), 133.71   # cut, lower edge
t_a, t_b = circ_inter(C_ul, r_ul, C_lr, r_lr)
tip_lo, tip_hi = (t_a, t_b) if t_a[0] < t_b[0] else (t_b, t_a)
c_a, c_b = circ_inter(C_cu, r_cu, C_cl, r_cl)
cut_tip = c_a if c_a[0] < c_b[0] else c_b
top = line_x(C_cu, r_cu, x1, 'top'); bot = line_x(C_cl, r_cl, x1, 'bottom')
via_left = (C_cu[0]-r_cu, C_cu[1]); via_low = (C_cl[0], C_cl[1]+r_cl)
bar = (f"M{x0:.2f} {y0:.2f}H{x1:.2f}V{top[1]:.2f}" + arc(C_cu, r_cu, top, cut_tip, via_left)
       + arc(C_cl, r_cl, cut_tip, bot, via_low) + f"V{y1:.2f}H{x0:.2f}Z")
u = lambda v: np.array(v)/np.hypot(*v)
via_lr = np.array(C_lr) + r_lr*u(np.array(C_ul)-np.array(C_lr))
via_ul = np.array(C_ul) + r_ul*u(np.array(C_lr)-np.array(C_ul))
# A lens: two minor arcs. From the lower tip round the lower-right edge (clockwise on screen), back round the upper-left.
leaf = (f"M{tip_lo[0]:.2f} {tip_lo[1]:.2f}A{r_lr:.2f} {r_lr:.2f} 0 0 0 {tip_hi[0]:.2f} {tip_hi[1]:.2f}"
        f"A{r_ul:.2f} {r_ul:.2f} 0 0 0 {tip_lo[0]:.2f} {tip_lo[1]:.2f}Z")

INK_D = ' '.join(p['d'] for p in ne)
# The wordmark's own box (no pill), with the same breathing room on every side.
WX0, WX1 = 123.0, 682.0
WY0, WY1 = 62.5, 346.5

def svg(pill: bool, w=None, h=None, pad=0.0, bg=None):
    vb = f"0 0 {W:g} {H:g}" if pill else f"{WX0-pad:g} {WY0-pad:g} {WX1-WX0+2*pad:g} {WY1-WY0+2*pad:g}"
    size = f' width="{w:g}" height="{h:g}"' if w else ''
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"{size}>']
    if bg:
        parts.append(f'<rect x="{WX0-pad:g}" y="{WY0-pad:g}" width="{WX1-WX0+2*pad:g}" height="{WY1-WY0+2*pad:g}" fill="{bg}"/>')
    if pill:
        parts.append(f'<rect width="{W:g}" height="{H:g}" rx="{H/2:g}" fill="{PILL}"/>')
    parts += [f'<path fill="{INK}" fill-rule="evenodd" d="{INK_D}"/>', f'<path fill="{GREEN}" d="{bar}"/>', f'<path fill="{GREEN}" d="{leaf}"/>', '</svg>']
    return '\n'.join(parts) + '\n'

def png(svg_text, path, w, h):
    tmp = OUT / '.tmp.svg'
    tmp.write_text(svg_text)
    subprocess.run(['rsvg-convert', '-w', str(w), '-h', str(h), str(tmp), '-o', str(path)], check=True)
    tmp.unlink()

OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'nel-logo.svg').write_text(svg(True, W, H))
(OUT / 'nel-wordmark.svg').write_text(svg(False))

# App icon (square, full bleed) and the Android adaptive icon (foreground inside the 66% safe circle).
WW, WH = WX1 - WX0, WY1 - WY0
def square(width_frac, bg):
    pad_x = WW * (1/width_frac - 1) / 2
    side = WW + 2*pad_x
    pad_y = (side - WH) / 2
    vb = f"{WX0-pad_x:g} {WY0-pad_y:g} {side:g} {side:g}"
    body = svg(False).split('\n', 1)[1]
    rect = f'<rect x="{WX0-pad_x:g}" y="{WY0-pad_y:g}" width="{side:g}" height="{side:g}" fill="{bg}"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{rect}\n' + body
png(square(0.62, PILL), OUT / 'icon.png', 1024, 1024)
png(square(0.54, None), OUT / 'adaptive-icon.png', 1024, 1024)
png(square(0.62, PILL), OUT / 'favicon.png', 196, 196)
# Splash: the empty pill, centred by Expo on the splash colour. It is the first frame of the in-app launch moment
# ("Rise", founder, 26 Dec 2026: n, e and the l rise into it), so the hand-off from the system splash is invisible.
png(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:g} {H:g}"><rect width="{W:g}" height="{H:g}" rx="{H/2:g}" fill="{PILL}"/></svg>\n',
    OUT / 'splash-logo.png', 1152, round(1152 * H / W))

TS.write_text(f"""/**
 * Generated by Staging/scripts/build-logo.py from design/brand/nel-logo-reference.jpg. Do not edit by hand.
 * Coordinates are in the pill's box ({W:g} x {H:g}); the wordmark alone sits in WORDMARK_BOX.
 */
export const LOGO_BOX = {{ width: {W:g}, height: {H:g} }} as const;
export const WORDMARK_BOX = {{ x: {WX0:g}, y: {WY0:g}, width: {WW:g}, height: {WH:g} }} as const;
/** "n" and "e" (even-odd: the e's counter is a hole). */
export const INK_PATH = '{INK_D}';
/** The "l": a bar with the leaf's cut-out on its right edge. */
export const BAR_PATH = '{bar}';
/** The leaf: two circular arcs. */
export const LEAF_PATH = '{leaf}';
""")
print('logo written:', ', '.join(sorted(p.name for p in OUT.iterdir())), '+', TS.name)
