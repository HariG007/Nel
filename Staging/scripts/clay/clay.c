/*
 * Clay illustrations for the Garden banners (founder, 24 Dec 2026): a small signed-distance ray marcher that
 * renders soft, matte 3D "clay" objects in the style of the sprout illustration. No photos, no models, no licences.
 *
 *   gcc -O3 -march=native -ffast-math -o clay clay.c -lm && ./clay camera 720 out.rgba
 *
 * Writes raw RGBA (straight alpha, sRGB) at size x size; scripts/build-banner-art.py turns it into WebP.
 * Scenes: camera (Daily snap), farmer (Ask a farmer: a speech bubble wearing a straw hat), trophy (Leaderboards).
 */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct { float x, y, z; } v3;
static inline v3 V(float x, float y, float z) { v3 r = {x, y, z}; return r; }
static inline v3 add(v3 a, v3 b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline v3 sub(v3 a, v3 b) { return V(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline v3 mul(v3 a, float s) { return V(a.x * s, a.y * s, a.z * s); }
static inline v3 hadd(v3 a, v3 b) { return V(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline float dot(v3 a, v3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len(v3 a) { return sqrtf(dot(a, a)); }
static inline v3 norm(v3 a) { return mul(a, 1.0f / len(a)); }
static inline v3 cross(v3 a, v3 b) { return V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline v3 mixv(v3 a, v3 b, float t) { return add(mul(a, 1 - t), mul(b, t)); }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float mixf(float a, float b, float t) { return a + (b - a) * t; }
static inline float smin(float a, float b, float k) { float h = clampf(0.5f + 0.5f * (b - a) / k, 0, 1); return mixf(b, a, h) - k * h * (1 - h); }
static inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }
static inline v3 rx(v3 p, float a) { float c = cosf(a), s = sinf(a); return V(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
static inline v3 ry(v3 p, float a) { float c = cosf(a), s = sinf(a); return V(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
static inline v3 rz(v3 p, float a) { float c = cosf(a), s = sinf(a); return V(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }
static inline v3 hex(unsigned h) { /* sRGB hex to linear */
  float r = ((h >> 16) & 255) / 255.f, g = ((h >> 8) & 255) / 255.f, b = (h & 255) / 255.f;
  return V(powf(r, 2.2f), powf(g, 2.2f), powf(b, 2.2f));
}

/* primitives */
static float sdRoundBox(v3 p, v3 b, float r) {
  v3 q = V(fabsf(p.x) - b.x + r, fabsf(p.y) - b.y + r, fabsf(p.z) - b.z + r);
  v3 m = V(fmaxf(q.x, 0), fmaxf(q.y, 0), fmaxf(q.z, 0));
  return len(m) + fminf(fmaxf(q.x, fmaxf(q.y, q.z)), 0) - r;
}
static float sdSphere(v3 p, float r) { return len(p) - r; }
/* rounded cylinder along y: radius ra, half height h, edge rounding rb */
static float sdRCyl(v3 p, float ra, float h, float rb) {
  float dx = sqrtf(p.x * p.x + p.z * p.z) - ra + rb, dy = fabsf(p.y) - h + rb;
  return fminf(fmaxf(dx, dy), 0) + sqrtf(fmaxf(dx, 0) * fmaxf(dx, 0) + fmaxf(dy, 0) * fmaxf(dy, 0)) - rb;
}
static float sdTorus(v3 p, float R, float r) { float q = sqrtf(p.x * p.x + p.z * p.z) - R; return sqrtf(q * q + p.y * p.y) - r; }
static float sdCapsule(v3 p, v3 a, v3 b, float r) {
  v3 pa = sub(p, a), ba = sub(b, a); float h = clampf(dot(pa, ba) / dot(ba, ba), 0, 1);
  return len(sub(pa, mul(ba, h))) - r;
}
static float sdEllipsoid(v3 p, v3 r) {
  float k0 = len(V(p.x / r.x, p.y / r.y, p.z / r.z)), k1 = len(V(p.x / (r.x * r.x), p.y / (r.y * r.y), p.z / (r.z * r.z)));
  return k0 * (k0 - 1) / k1;
}
/* a round-bottomed solid of revolution between y0 and y1 whose radius goes from r0 to r1 (a cup) */
static float sdCone(v3 p, float y0, float y1, float r0, float r1) {
  float q = sqrtf(p.x * p.x + p.z * p.z), t = clampf((p.y - y0) / (y1 - y0), 0, 1);
  float rr = mixf(r0, r1, t);
  float dx = q - rr, dy = fmaxf(y0 - p.y, p.y - y1);
  float slope = (r1 - r0) / (y1 - y0); dx /= sqrtf(1 + slope * slope);
  return fminf(fmaxf(dx, dy), 0) + sqrtf(fmaxf(dx, 0) * fmaxf(dx, 0) + fmaxf(dy, 0) * fmaxf(dy, 0));
}

/* materials */
enum { M_NONE, M_CREAM, M_LEATHER, M_BARREL, M_GLASS, M_RING, M_ORANGE, M_FLASH, M_BUBBLE, M_DOT, M_STRAW, M_BAND,
       M_GOLD, M_BASE, M_LEAF, M_PLATE };
typedef struct { v3 albedo; float rough; float spec; float sss; int metal; v3 emit; } Mat;

static int scene;
static __thread v3 hp_local; /* hit point in the object's frame, for patterns (one per thread) */

/* ---- scene 0: camera ---- */
static float camera(v3 p, int *m) {
  p = ry(p, 0.42f); p = rx(p, -0.06f);
  float body = sdRoundBox(p, V(1.02f, 0.62f, 0.40f), 0.2f);
  float hump = sdRoundBox(sub(p, V(-0.36f, 0.62f, 0)), V(0.34f, 0.17f, 0.30f), 0.12f);
  float shell = smin(body, hump, 0.06f);
  float btn = sdRCyl(sub(p, V(0.58f, 0.66f, 0.02f)), 0.14f, 0.07f, 0.05f);
  float btnCap = sdRCyl(sub(p, V(0.58f, 0.70f, 0.02f)), 0.11f, 0.05f, 0.045f);
  /* lens along z */
  v3 lp = sub(p, V(0.06f, -0.04f, 0.40f)); v3 lz = V(lp.x, lp.z, lp.y);
  float barrel = sdRCyl(sub(lz, V(0, 0.12f, 0)), 0.43f, 0.14f, 0.07f);
  float ring = sdTorus(sub(lz, V(0, 0.26f, 0)), 0.36f, 0.045f);
  /* the lens's front element: a shallow cap of a big sphere (exact distances, so the glass stays clean) */
  float glass = fmaxf(sdSphere(sub(lz, V(0, 0.32f - 0.70f, 0)), 0.70f), 0.20f - lz.y);
  float flash = sdRoundBox(sub(p, V(0.64f, 0.34f, 0.38f)), V(0.17f, 0.085f, 0.05f), 0.05f);
  float d = shell; int mm = M_CREAM;
  if (barrel < d) { d = smin(d, barrel, 0.03f); mm = M_BARREL; }
  if (ring < d) { d = ring; mm = M_RING; }
  if (glass < d) { d = glass; mm = M_GLASS; }
  if (btn < d) { d = btn; mm = M_RING; }
  if (btnCap < d) { d = btnCap; mm = M_ORANGE; }
  if (flash < d) { d = flash; mm = M_FLASH; }
  if (m) {
    *m = mm; hp_local = p;
    if (mm == M_CREAM && fabsf(p.y + 0.02f) < 0.30f && p.y < 0.45f) *m = M_LEATHER;
  }
  return d;
}

/* ---- scene 1: a speech bubble wearing a straw hat ---- */
static float farmer(v3 p, int *m) {
  p = ry(p, 0.30f);
  v3 bp = sub(p, V(-0.08f, -0.18f, 0));
  float bubble = sdRoundBox(bp, V(1.0f, 0.66f, 0.30f), 0.30f);
  /* tail at the lower left */
  float tail = sdCapsule(bp, V(-0.55f, -0.45f, 0), V(-0.86f, -0.92f, 0), 0.12f);
  bubble = smin(bubble, tail, 0.22f);
  /* puff the front face a little */
  bubble -= 0.04f * clampf(1.0f - (bp.x * bp.x / 1.1f + bp.y * bp.y / 0.5f), 0, 1);
  float dots = 1e9f;
  for (int i = -1; i <= 1; i++) dots = fminf(dots, sdSphere(sub(bp, V(i * 0.36f, -0.02f, 0.33f)), 0.1f));
  /* the hat, tipped on the top right corner */
  v3 hp = sub(p, V(0.50f, 0.55f, -0.04f)); hp = rz(hp, 0.28f); hp = rx(hp, 0.22f);
  float rr = sqrtf(hp.x * hp.x + hp.z * hp.z);
  v3 bpos = V(hp.x, hp.y + 0.09f * (rr * rr) - 0.02f, hp.z); /* the brim droops at the edge */
  float brim = sdRCyl(bpos, 0.70f, 0.04f, 0.035f);
  float crown = sdRCyl(sub(hp, V(0, 0.27f, 0)), 0.37f - 0.07f * clampf(hp.y * 1.8f, 0, 1), 0.27f, 0.14f);
  crown = smax(crown, -sdEllipsoid(sub(hp, V(0, 0.60f, 0)), V(0.15f, 0.08f, 0.30f)), 0.06f); /* the pinch on top */
  float hat = smin(brim, crown, 0.07f);
  float band = sdRCyl(sub(hp, V(0, 0.11f, 0)), 0.362f, 0.06f, 0.025f);
  float d = bubble; int mm = M_BUBBLE;
  if (dots < d) { d = dots; mm = M_DOT; }
  if (hat < d) { d = hat; mm = M_STRAW; }
  if (band < d) { d = band; mm = M_BAND; }
  if (m) { *m = mm; hp_local = hp; }
  return d;
}

/* ---- scene 2: a gold cup with a leaf, on a green block ---- */
static float trophy(v3 p, int *m) {
  p = ry(p, 0.25f);
  float cup = sdCone(sub(p, V(0, 0, 0)), 0.30f, 1.06f, 0.30f, 0.60f) - 0.04f;
  float bowl = sdSphere(sub(p, V(0, 0.52f, 0)), 0.36f);
  cup = smin(cup, bowl, 0.18f);
  float inner = sdCone(sub(p, V(0, 0, 0)), 0.62f, 1.3f, 0.30f, 0.62f);
  cup = smax(cup, -inner, 0.03f);
  float lip = sdTorus(sub(p, V(0, 1.06f, 0)), 0.585f, 0.05f);
  cup = smin(cup, lip, 0.03f);
  /* handles: half tori either side */
  float hd = 1e9f;
  for (int s = -1; s <= 1; s += 2) {
    v3 q = sub(p, V(s * 0.47f, 0.72f, 0)); v3 qq = V(q.x, q.z, q.y);
    float t = sdTorus(V(qq.x, qq.y, qq.z * 1.05f), 0.24f, 0.068f);
    t = fmaxf(t, -(s * q.x)); hd = fminf(hd, t);
  }
  cup = smin(cup, hd, 0.04f);
  float stem = sdRCyl(sub(p, V(0, 0.18f, 0)), 0.09f, 0.16f, 0.04f);
  float knob = sdEllipsoid(sub(p, V(0, 0.20f, 0)), V(0.16f, 0.07f, 0.16f));
  float foot = sdRCyl(sub(p, V(0, -0.01f, 0)), 0.36f, 0.06f, 0.04f);
  float gold = smin(smin(cup, smin(stem, knob, 0.06f), 0.07f), foot, 0.06f);
  float base = sdRoundBox(sub(p, V(0, -0.30f, 0)), V(0.56f, 0.24f, 0.46f), 0.10f);
  float plate = sdRoundBox(sub(p, V(0, -0.30f, 0.46f)), V(0.30f, 0.09f, 0.02f), 0.02f);
  /* a leaf on the front of the cup */
  v3 lp = sub(p, V(0.0f, 0.68f, 0.50f)); lp = rx(lp, -0.35f); lp = rz(lp, 0.5f);
  /* a leaf: two arcs meeting in a point at each end, thin and softly rounded, a little cupped */
  v3 lq = V(lp.x, lp.y, lp.z + 0.25f * lp.x * lp.x);
  float vesica = fmaxf(len(V(lq.x - 0.16f, lq.y, 0)) - 0.27f, len(V(lq.x + 0.16f, lq.y, 0)) - 0.27f);
  float ez = fabsf(lq.z) - 0.012f;
  float leaf = sqrtf(fmaxf(vesica, 0) * fmaxf(vesica, 0) + fmaxf(ez, 0) * fmaxf(ez, 0)) + fminf(fmaxf(vesica, ez), 0) - 0.02f;
  leaf = fminf(leaf, sdCapsule(lp, V(0, -0.22f, 0.0f), V(0.02f, -0.30f, 0.0f), 0.018f)); /* its stalk */
  float d = gold; int mm = M_GOLD;
  if (base < d) { d = base; mm = M_BASE; }
  if (plate < d) { d = plate; mm = M_PLATE; }
  if (leaf < d) { d = smin(d, leaf, 0.01f); mm = M_LEAF; }
  if (m) { *m = mm; hp_local = p; }
  return d;
}

static float map(v3 p, int *m) {
  switch (scene) { case 0: return camera(p, m); case 1: return farmer(p, m); default: return trophy(p, m); }
}

static v3 normal(v3 p) {
  const float e = 0.0008f;
  v3 a = V(1, -1, -1), b = V(-1, -1, 1), c = V(-1, 1, -1), d = V(1, 1, 1);
  v3 n = add(add(mul(a, map(add(p, mul(a, e)), 0)), mul(b, map(add(p, mul(b, e)), 0))),
             add(mul(c, map(add(p, mul(c, e)), 0)), mul(d, map(add(p, mul(d, e)), 0))));
  return norm(n);
}
static float ao(v3 p, v3 n) {
  float occ = 0, sca = 1;
  for (int i = 1; i <= 6; i++) { float h = 0.02f + 0.07f * i; float d = map(add(p, mul(n, h)), 0); occ += (h - d) * sca; sca *= 0.78f; }
  return clampf(1 - 1.6f * occ, 0, 1);
}
static float softshadow(v3 ro, v3 rd) {
  float res = 1, t = 0.02f;
  for (int i = 0; i < 64 && t < 6; i++) { float h = map(add(ro, mul(rd, t)), 0); res = fminf(res, 9 * h / t); if (res < 0.002f) return 0; t += clampf(h, 0.01f, 0.25f); }
  return clampf(res, 0, 1);
}

static Mat material(int id, v3 p, v3 n) {
  Mat m = {hex(0xffffff), 0.5f, 0.2f, 0.3f, 0, {0, 0, 0}};
  switch (id) {
    case M_CREAM: m.albedo = hex(0xEFE3CC); m.spec = 0.22f; m.rough = 0.45f; break;
    case M_LEATHER: { /* fine pebble grain */
      float g = sinf(p.x * 150) * sinf(p.y * 150 + 1.3f) * sinf(p.z * 150 + 2.1f);
      m.albedo = mixv(hex(0x2DB367), hex(0x2AAA62), 0.5f + 0.5f * g); m.spec = 0.10f; m.rough = 0.8f; break; }
    case M_BARREL: m.albedo = hex(0x34343A); m.spec = 0.35f; m.rough = 0.35f; m.sss = 0.05f; break;
    case M_RING: m.albedo = hex(0xC9C6BE); m.spec = 0.7f; m.rough = 0.25f; m.metal = 1; break;
    case M_GLASS: { /* coated glass: a deep centre, a teal ring of the inner element, two window glints */
      float lx = p.x - 0.06f, ly = p.y + 0.04f, r = sqrtf(lx * lx + ly * ly);
      m.albedo = mixv(hex(0x0B1424), hex(0x1F4A63), clampf(1 - fabsf(r - 0.2f) * 18, 0, 1) * 0.9f);
      float g1 = expf(-((lx + 0.11f) * (lx + 0.11f) + (ly - 0.11f) * (ly - 0.11f)) * 420);
      float g2 = expf(-((lx - 0.09f) * (lx - 0.09f) + (ly + 0.10f) * (ly + 0.10f)) * 1500);
      m.emit = mul(V(1, 1, 1), 0.9f * g1 + 0.4f * g2);
      m.spec = 1.0f; m.rough = 0.08f; m.sss = 0; break; }
    case M_ORANGE: m.albedo = hex(0xE8743B); m.spec = 0.25f; m.rough = 0.4f; break;
    case M_FLASH: m.albedo = hex(0xFFFDF6); m.spec = 0.6f; m.rough = 0.15f; break;
    case M_BUBBLE: m.albedo = hex(0xF4ECDD); m.spec = 0.20f; m.rough = 0.45f; m.sss = 0.45f; break;
    case M_DOT: m.albedo = hex(0x2DBE6C); m.spec = 0.25f; m.rough = 0.35f; break;
    case M_STRAW: { /* a woven straw pattern in the hat's own frame */
      float a = atan2f(p.z, p.x), r = sqrtf(p.x * p.x + p.z * p.z);
      float rings = sinf(r * 70 + p.y * 40), weave = sinf(a * 46 + (sinf(r * 35) > 0 ? 1.57f : 0));
      float w = 0.5f + 0.25f * rings + 0.25f * weave * rings;
      m.albedo = mixv(hex(0xD9A24E), hex(0xF1CD82), w); m.spec = 0.12f; m.rough = 0.7f; m.sss = 0.35f; break; }
    case M_BAND: m.albedo = hex(0x2DBE6C); m.spec = 0.2f; m.rough = 0.5f; break;
    case M_GOLD: m.albedo = hex(0xF2B84B); m.spec = 0.9f; m.rough = 0.28f; m.metal = 1; m.sss = 0.1f; break;
    case M_BASE: m.albedo = hex(0x2A9F5C); m.spec = 0.2f; m.rough = 0.5f; break;
    case M_PLATE: m.albedo = hex(0xF4D27C); m.spec = 0.8f; m.rough = 0.3f; m.metal = 1; break;
    case M_LEAF: m.albedo = hex(0x5FD38A); m.spec = 0.35f; m.rough = 0.35f; m.sss = 0.5f; break;
  }
  (void)n; return m;
}

/* the soft studio around the object, for reflections: warm white above, a darker floor */
static v3 env(v3 d) {
  float t = 0.5f + 0.5f * d.y;
  v3 c = mixv(hex(0x6B5A48), hex(0xFFF8EC), powf(t, 0.8f));
  /* a big soft window up and to the left */
  float w = dot(d, norm(V(-0.6f, 0.7f, 0.4f)));
  c = add(c, mul(hex(0xFFFFFF), 2.2f * powf(clampf(w, 0, 1), 24)));
  return c;
}

static v3 shade(v3 p, v3 rd, int id) {
  v3 n = normal(p); Mat m = material(id, hp_local, n);
  v3 L = norm(V(-0.55f, 0.85f, 0.65f)), F = norm(V(0.9f, 0.2f, 0.5f)), Vv = mul(rd, -1);
  float occ = id == M_GLASS ? 0.85f : ao(p, n);
  float sh = id == M_GLASS ? 1.0f : softshadow(add(p, mul(n, 0.012f)), L);
  float ndl = dot(n, L), wrap = m.sss;
  float diff = clampf((ndl + wrap) / (1 + wrap), 0, 1); diff *= diff * (3 - 2 * diff) * 0.35f + 0.65f * diff; diff *= mixf(0.3f, 1.0f, sh);
  float fill = clampf((dot(n, F) + 0.4f) / 1.4f, 0, 1);
  v3 hemi = mixv(hex(0xA8927A), hex(0xE4ECFA), 0.5f + 0.5f * n.y);
  v3 key = mul(hex(0xFFF1DE), 2.3f), fillc = mul(hex(0xDDE6FF), 0.28f);
  v3 base = m.metal ? mul(m.albedo, 0.55f) : m.albedo;
  v3 col = add(m.emit, V(0, 0, 0)); col = add(col, hadd(base, add(add(mul(key, diff), mul(fillc, fill)), mul(hemi, 0.36f * occ))));
  /* subsurface warmth where light grazes */
  col = add(col, mul(hadd(m.albedo, hex(0xFFB89A)), m.sss * 0.18f * clampf(1 - fabsf(ndl), 0, 1) * occ));
  v3 H = norm(add(L, Vv));
  float shin = 2.0f / (m.rough * m.rough + 1e-3f);
  float fres = 0.04f + 0.96f * powf(1 - clampf(dot(n, Vv), 0, 1), 5);
  float sp = powf(clampf(dot(n, H), 0, 1), shin) * (shin + 8) / 25.0f * m.spec * sh;
  v3 spc = m.metal ? m.albedo : V(1, 1, 1);
  col = add(col, mul(hadd(spc, key), sp * 0.35f));
  /* reflection of the studio: strong for metal and glass, a soft sheen for clay */
  v3 r = sub(rd, mul(n, 2 * dot(rd, n)));
  float refl = m.metal ? 0.55f : (id == M_GLASS ? 0.9f : 0.08f * m.spec);
  v3 e = env(r); if (m.metal) e = hadd(e, m.albedo);
  col = add(col, mul(e, refl * (m.metal ? 1 : fres) * mixf(0.4f, 1, occ)));
  /* a gentle rim from the sky */
  col = add(col, mul(hex(0xFFFFFF), 0.10f * powf(1 - clampf(dot(n, Vv), 0, 1), 3) * occ));
  return col;
}

static float tonemap(float x) { /* soft shoulder so highlights stay creamy */
  x = x / (1 + 0.18f * x); return powf(clampf(x, 0, 1), 1 / 2.2f);
}

int main(int argc, char **argv) {
  if (argc < 4) { fprintf(stderr, "usage: clay camera|farmer|trophy size out.rgba\n"); return 1; }
  scene = !strcmp(argv[1], "camera") ? 0 : !strcmp(argv[1], "farmer") ? 1 : 2;
  int S = atoi(argv[2]);
  v3 target = scene == 2 ? V(0, 0.36f, 0) : V(0, 0.08f, 0);
  v3 eye = add(target, mul(norm(V(0.0f, 0.42f, 1.0f)), 9.0f));
  v3 fw = norm(sub(target, eye)), rt = norm(cross(fw, V(0, 1, 0))), up = cross(rt, fw);
  float fov = scene == 2 ? 0.30f : 0.26f;
  unsigned char *out = malloc((size_t)S * S * 4);
  const int SS = 4;
  #pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < S; y++) {
    for (int x = 0; x < S; x++) {
      v3 acc = V(0, 0, 0); float cov = 0;
      for (int sy = 0; sy < SS; sy++) for (int sx = 0; sx < SS; sx++) {
        float u = ((x + (sx + 0.5f) / SS) / S * 2 - 1) * fov, v = -((y + (sy + 0.5f) / SS) / S * 2 - 1) * fov;
        v3 rd = norm(add(fw, add(mul(rt, u), mul(up, v))));
        float t = 6.0f; int hit = 0;
        for (int i = 0; i < 160 && t < 13; i++) { float d = map(add(eye, mul(rd, t)), 0); if (d < 0.0004f) { hit = 1; break; } t += d; }
        if (hit) {
          int id; v3 p = add(eye, mul(rd, t)); map(p, &id);
          v3 c = shade(p, rd, id);
          acc = add(acc, V(tonemap(c.x), tonemap(c.y), tonemap(c.z))); cov += 1;
        }
      }
      unsigned char *o = out + ((size_t)y * S + x) * 4;
      if (cov > 0) { o[0] = (unsigned char)(255 * acc.x / cov + 0.5f); o[1] = (unsigned char)(255 * acc.y / cov + 0.5f); o[2] = (unsigned char)(255 * acc.z / cov + 0.5f); }
      else o[0] = o[1] = o[2] = 0;
      o[3] = (unsigned char)(255 * cov / (SS * SS) + 0.5f);
    }
  }
  FILE *f = fopen(argv[3], "wb"); fwrite(out, 1, (size_t)S * S * 4, f); fclose(f); free(out);
  return 0;
}
