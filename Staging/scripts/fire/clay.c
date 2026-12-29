/*
 * Nel's campfire flame: the clay three-flame shape (founder, 27 Dec 2026: "the three flame and its clay effect is
 * looking pleasant"), brought to life like real fire. Rendered offline as a seamless loop; build and run through
 * scripts/build-fire.py.
 *
 *   clay <mode lit|low> <frame px width> <frames> <seed>   -> raw RGBA8 frames (straight alpha) on stdout
 *   FIRE_NO_SPARKS=1 leaves the sparks out (the still frame).
 *
 * The art lives in the 64 x 64 box of StreakIcon. A frame covers x 8..56 and y -12..64 of it; the flame stands on the
 * logs at y = 54.5.
 *
 * Shape: a round body and three tongues (a tall one in the middle, one on each shoulder), each a teardrop that tapers
 * to a curved tip, melted into one another (smooth union), with an inner flame of two tongues and a glowing core.
 * Motion: nothing is stretched as a whole. The base stays planted; each tip sways, leans and reaches on its own clock;
 * ripples climb the edges with the rising gas (noise that moves up, so the edges lick); a droplet breaks off a tip now
 * and then and rises as it shrinks; the inner flame follows a beat behind; the core flickers. Every clock is a whole
 * number of cycles per loop, so the last frame meets the first with no seam.
 * Look: clay. Each layer has a soft rounded bevel lit from the top left (a sheen on the upper left rims, a gentle shade
 * low on the right), on the fire's own colours. Sparks are particles on the same clock: born at the tips, rising on
 * the draught, twinkling, cooling from white-yellow to red, with a short motion streak. 3 x 3 supersampled.
 */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define X0 8.0f
#define X1 56.0f
#define Y0 (-12.0f)
#define Y1 64.0f
#define TAU 6.2831853f

static inline float fr(float x) { return x - floorf(x); }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float smooth(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float mixf(float a, float b, float k) { return a + (b - a) * k; }
static inline float fade(float t) { return t * t * t * (t * (t * 6 - 15) + 10); }
static inline int imod(int a, int m) { int r = a % m; return r < 0 ? r + m : r; }

/* ---- Noise: gradient noise periodic in y and z, so it can rise and evolve in a loop. ---- */
static inline uint32_t hash3(int x, int y, int z, uint32_t seed) {
  uint32_t h = seed * 0x9E3779B9u;
  h ^= (uint32_t)x * 0x85EBCA6Bu; h = (h << 13) | (h >> 19);
  h ^= (uint32_t)y * 0xC2B2AE35u; h = (h << 17) | (h >> 15);
  h ^= (uint32_t)z * 0x27D4EB2Fu;
  h ^= h >> 16; h *= 0x7FEB352Du; h ^= h >> 15; h *= 0x846CA68Bu; h ^= h >> 16;
  return h;
}
static const float G[12][3] = {{1,1,0},{-1,1,0},{1,-1,0},{-1,-1,0},{1,0,1},{-1,0,1},{1,0,-1},{-1,0,-1},{0,1,1},{0,-1,1},{0,1,-1},{0,-1,-1}};
static inline float grad(int x, int y, int z, uint32_t s, float dx, float dy, float dz) {
  const float *g = G[hash3(x, y, z, s) % 12];
  return g[0] * dx + g[1] * dy + g[2] * dz;
}
static float perlin(float x, float y, float z, int py, int pz, uint32_t s) {
  int ix = (int)floorf(x), iy = (int)floorf(y), iz = (int)floorf(z);
  float fx = x - ix, fy = y - iy, fz = z - iz;
  int y0 = imod(iy, py), y1 = imod(iy + 1, py), z0 = imod(iz, pz), z1 = imod(iz + 1, pz);
  float u = fade(fx), v = fade(fy), w = fade(fz);
  float a = grad(ix, y0, z0, s, fx, fy, fz), b = grad(ix + 1, y0, z0, s, fx - 1, fy, fz);
  float c = grad(ix, y1, z0, s, fx, fy - 1, fz), d = grad(ix + 1, y1, z0, s, fx - 1, fy - 1, fz);
  float e = grad(ix, y0, z1, s, fx, fy, fz - 1), f = grad(ix + 1, y0, z1, s, fx - 1, fy, fz - 1);
  float g = grad(ix, y1, z1, s, fx, fy - 1, fz - 1), h = grad(ix + 1, y1, z1, s, fx - 1, fy - 1, fz - 1);
  float x00 = a + u * (b - a), x10 = c + u * (d - c), x01 = e + u * (f - e), x11 = g + u * (h - g);
  float y0v = x00 + v * (x10 - x00), y1v = x01 + v * (x11 - x01);
  return (y0v + w * (y1v - y0v)) * 1.4f;
}
/* Two octaves that rise `rise` of their periods a loop: smooth enough for clay, alive enough for fire. */
static float ripple(float x, float y, float t, float freq, int rise, uint32_t s) {
  float a = perlin(x * freq, y * freq + t * (float)(rise * 8), t * 2, 8, 2, s);
  float b = perlin(x * freq * 2, y * freq * 2 + t * (float)(rise * 16), t * 3, 16, 3, s + 17);
  return a * 0.7f + b * 0.3f;
}

/* ---- Shapes (signed distance, negative inside), in box units. ---- */
/* A teardrop: a round base of radius r1 at (bx, by), tapering to a tip of radius r2 at height h above it. */
static float uneven_capsule(float px, float py, float r1, float r2, float h) {
  px = fabsf(px);
  float b = (r1 - r2) / h, a = sqrtf(1 - b * b);
  float k = -b * px + a * py;  /* py measured upward */
  if (k < 0) return sqrtf(px * px + py * py) - r1;
  if (k > a * h) return sqrtf(px * px + (py - h) * (py - h)) - r2;
  return a * px + b * py - r1;
}
/*
 * A tongue: base (bx, by) radius r1, tip at (tx, ty) radius r2, curving: the upper part bends by `bend` box units
 * (a flame tip curls). Evaluated in a frame along the base-to-tip line.
 */
typedef struct { float bx, by, r1, tx, ty, r2, bend; } Tongue;
static float tongue(const Tongue *g, float x, float y) {
  float dx = g->tx - g->bx, dy = g->by - g->ty;             /* up is +dy */
  float h = sqrtf(dx * dx + dy * dy), ca = dy / h, sa = dx / h;
  float qx = x - g->bx, qy = g->by - y;                     /* to base, y up */
  float ux = qx * ca - qy * sa, uy = qx * sa + qy * ca;     /* rotate so the tongue stands straight */
  float k = clampf(uy / h, 0, 1);
  ux -= g->bend * k * k;                                    /* curl towards the tip */
  return uneven_capsule(ux, uy, g->r1, g->r2, h) * 0.92f;
}
static float circle(float x, float y, float cx, float cy, float r) { return sqrtf((x - cx) * (x - cx) + (y - cy) * (y - cy)) - r; }
static float smin(float a, float b, float k) { float h = clampf(0.5f + 0.5f * (b - a) / k, 0, 1); return mixf(b, a, h) - k * h * (1 - h); }

typedef struct { float rgb[3]; } RGB;
static RGB hex(uint32_t h) { RGB c = {{((h >> 16) & 255) / 255.f, ((h >> 8) & 255) / 255.f, (h & 255) / 255.f}}; return c; }
static RGB mixc(RGB a, RGB b, float k) { RGB c; for (int i = 0; i < 3; i++) c.rgb[i] = mixf(a.rgb[i], b.rgb[i], clampf(k, 0, 1)); return c; }

/* Tokens: fireRim, fireOuter, fireMid, fireInner, fireCore, fireHot. */
#define C_RIM 0xE8431C
#define C_OUTER 0xFF6A1A
#define C_MID 0xFF9A1F
#define C_INNER 0xFFC93C
#define C_CORE 0xFFF1B8
#define C_HOT 0xFFFBEA

typedef struct {
  float scale_y, scale_x;    /* the low flame is the same fire, smaller */
  float sway, reach, lick;   /* tip sway, tip reach (height), edge ripple, in box units */
  int rise;                  /* edge ripples climb this many noise periods a loop */
  float bright;
  int sparks; float spark_r;
} Cfg;

/* Map the flame's design coordinates through its scale about the base (32, 54.5). */
static inline void to_design(const Cfg *c, float x, float y, float *dx, float *dy) {
  *dx = 32 + (x - 32) / c->scale_x;
  *dy = 54.5f - (54.5f - y) / c->scale_y;
}

typedef struct { Tongue outer[3], inner[2]; float drop_x, drop_y, drop_r, drop2_x, drop2_y, drop2_r; float core; } Pose;

/* The fire's pose at loop time t: where each tip is, the droplets breaking off, the core's brightness. */
static void pose_at(const Cfg *c, float t, Pose *p) {
  float s = c->sway, r = c->reach;
  #define W(k, ph) sinf(TAU * ((k) * t + (ph)))
  /* Middle tongue: tall, swaying slowly, reaching and settling. */
  p->outer[0] = (Tongue){32.5f, 35, 9.6f, 33 + s * (0.8f * W(1, 0.1f) + 0.35f * W(3, 0.4f)), 5 - r * (0.6f * W(2, 0.3f) + 0.4f * W(5, 0.7f)), 0.55f, 1.6f + 1.2f * W(1, 0.6f)};
  /* Left shoulder: leans out, its own beat. */
  p->outer[1] = (Tongue){24.5f, 36, 6.8f, 21.5f + s * (0.7f * W(2, 0.55f) + 0.3f * W(3, 0.2f)), 16.5f - r * (0.55f * W(3, 0.15f) + 0.35f * W(4, 0.8f)), 0.5f, -1.8f + 0.9f * W(2, 0.9f)};
  /* Right shoulder. */
  p->outer[2] = (Tongue){40, 35, 6.4f, 44 + s * (0.7f * W(2, 0.05f) + 0.3f * W(5, 0.5f)), 18 - r * (0.55f * W(3, 0.6f) + 0.35f * W(4, 0.25f)), 0.5f, 1.9f + 0.9f * W(1, 0.35f)};
  /* Inner flame: two tongues following a beat behind the outer ones. */
  p->inner[0] = (Tongue){34, 41, 6.2f, 36 + s * 0.6f * W(1, 0.02f), 22 - r * 0.5f * (W(2, 0.18f) + 0.5f * W(5, 0.55f)), 0.45f, 1.0f + 0.8f * W(1, 0.5f)};
  p->inner[1] = (Tongue){28.5f, 43, 4.6f, 27 + s * 0.5f * W(2, 0.45f), 29 - r * 0.45f * (W(3, 0.05f) + 0.5f * W(4, 0.7f)), 0.4f, -0.9f + 0.6f * W(2, 0.85f)};
  /* Droplets: one off the middle tip each half loop, one off a shoulder; rising and shrinking as they go. */
  float a = fr(t * 2), b = fr(t + 0.62f);
  /* It pinches off just above the tip (a quick bridge while it is close), then rises free, shrinking. */
  p->drop_x = p->outer[0].tx + 1.2f * a; p->drop_y = p->outer[0].ty - 1.5f - 12 * a; p->drop_r = 1.35f * (1 - a) * smooth(0, 0.18f, a);
  int left = fr(t + 0.62f) < 0.5f;
  const Tongue *sh = left ? &p->outer[1] : &p->outer[2];
  float bb = fr(b * 2);
  p->drop2_x = sh->tx + (left ? -1.0f : 1.0f) * 1.5f * bb; p->drop2_y = sh->ty - 1.2f - 8 * bb; p->drop2_r = 1.05f * (1 - bb) * smooth(0, 0.2f, bb);
  p->core = 0.88f + 0.08f * W(3, 0.2f) + 0.04f * W(7, 0.6f);
  #undef W
}

/* The outer body, the inner flame and the core at a design point; with the edge ripples. */
static float field_outer(const Cfg *c, const Pose *p, float x, float y, float t, uint32_t seed) {
  float d = circle(x, y, 32, 38.5f, 16.2f);
  for (int i = 0; i < 3; i++) d = smin(d, tongue(&p->outer[i], x, y), 3.6f);
  /* The bridge to the tip melts away within the first part of a droplet's rise. */
  if (p->drop_r > 0.05f) d = smin(d, circle(x, y, p->drop_x, p->drop_y, p->drop_r), 1.6f * smooth(0.7f, 1.3f, p->drop_r));
  if (p->drop2_r > 0.05f) d = smin(d, circle(x, y, p->drop2_x, p->drop2_y, p->drop2_r), 1.2f * smooth(0.6f, 1.0f, p->drop2_r));
  /* Ripples climb the edges: none at the base, most at the tips. */
  float up = smooth(50, 10, y);
  d += c->lick * up * ripple(x, y, t, 0.13f, c->rise, seed);
  return d;
}
static float field_inner(const Cfg *c, const Pose *p, float x, float y, float t, uint32_t seed) {
  float d = circle(x, y, 32, 45, 9.6f);
  d = smin(d, tongue(&p->inner[0], x, y), 3.0f);
  d = smin(d, tongue(&p->inner[1], x, y), 3.0f);
  d += c->lick * 0.6f * smooth(52, 20, y) * ripple(x + 9, y, t, 0.17f, c->rise, seed + 5);
  return d;
}

/* Clay: a rounded bevel lit from the top left. d is the layer's distance, (gx, gy) its outward gradient. */
static float clay_light(float d, float gx, float gy, float bevel, float *spec) {
  float s = clampf(-d / bevel, 0, 1);                       /* 0 at the rim, 1 on the plateau */
  float slope = 1 - s;
  float gl = sqrtf(gx * gx + gy * gy) + 1e-6f;
  float nx = gx / gl * slope, ny = gy / gl * slope, nz = sqrtf(fmaxf(0, 1 - slope * slope));
  float lx = -0.45f, ly = -0.62f, lz = 0.64f;              /* light from the top left, in front */
  float lambert = nx * lx + ny * ly + nz * lz;
  /* A soft sheen where the rim turns towards the light. */
  float hx = lx, hy = ly, hz = lz + 1; float hl = sqrtf(hx * hx + hy * hy + hz * hz);
  float nh = clampf((nx * hx + ny * hy + nz * hz) / hl, 0, 1);
  *spec = powf(nh, 18) * 0.55f;
  return lambert;
}

typedef struct { float x0, y0, rise, drift, flutter, ph, life, r, tw, fl; } Spark;
static float rnd(uint32_t *s) { *s ^= *s << 13; *s ^= *s >> 17; *s ^= *s << 5; return (*s & 0xFFFFFF) / 16777216.0f; }
static void spark_at(const Spark *p, float s, float *x, float *y) {
  *y = p->y0 - p->rise * (s * 0.75f + 0.25f * s * s);
  *x = p->x0 + p->drift * s + p->flutter * sinf(TAU * (s * 1.6f + p->fl)) * s;
}
static RGB spark_col(float T) {
  /* hot to cool: white-yellow, yellow, orange, red */
  if (T > 0.66f) return mixc(hex(C_INNER), hex(C_HOT), (T - 0.66f) / 0.34f);
  if (T > 0.33f) return mixc(hex(C_OUTER), hex(C_INNER), (T - 0.33f) / 0.33f);
  return mixc(hex(C_RIM), hex(C_OUTER), T / 0.33f);
}
static void sparks(const Spark *sp, int n, float x, float y, float t, float *pr, float *pg, float *pb, float *pa) {
  for (int i = 0; i < n; i++) {
    const Spark *p = &sp[i];
    float s = fr(t - p->ph) / p->life;
    if (s >= 1) continue;
    float xa, ya, xb, yb;
    spark_at(p, s, &xa, &ya);
    spark_at(p, fmaxf(0, s - 0.018f / p->life), &xb, &yb);
    float vx = xa - xb, vy = ya - yb, L2 = vx * vx + vy * vy;
    float k = L2 > 1e-6f ? clampf(((x - xb) * vx + (y - yb) * vy) / L2, 0, 1) : 1;
    float dx = x - (xb + vx * k), dy = y - (yb + vy * k), d2 = dx * dx + dy * dy;
    float r = p->r * (1 - 0.45f * s);
    if (d2 > r * r * 16) continue;
    float life = smooth(0.02f, 0.12f, s) * (1 - smooth(0.6f, 1, s));
    float twinkle = 0.62f + 0.38f * sinf(TAU * (p->tw * t + p->fl));
    float coreI = expf(-d2 / (r * r)) * (0.55f + 0.45f * k);
    float halo = expf(-d2 / (r * r * 6.0f)) * 0.38f;
    float e = (coreI + halo) * life * twinkle;
    if (e <= 0.002f) continue;
    RGB col = spark_col(1 - 0.75f * s - 0.2f * (1 - coreI));
    float a = clampf(e, 0, 1);
    *pr = col.rgb[0] * a + *pr * (1 - a); *pg = col.rgb[1] * a + *pg * (1 - a); *pb = col.rgb[2] * a + *pb * (1 - a); *pa = a + *pa * (1 - a);
  }
}

/* One sample: the clay flame (body, inner, core), premultiplied. */
static void flame(const Cfg *c, const Pose *p, float X, float Y, float t, uint32_t seed, float eps, float *pr, float *pg, float *pb, float *pa) {
  float x, y; to_design(c, X, Y, &x, &y);
  *pr = *pg = *pb = *pa = 0;
  if (y > 57 || y < -8 || x < 6 || x > 58) return;
  float d = field_outer(c, p, x, y, t, seed);
  if (d > 0.6f) return;
  /* Body: the outer flame, deep at its foot and lighter up the tongues (the old gradient: rim, outer, mid). */
  float gx = field_outer(c, p, x + eps, y, t, seed) - field_outer(c, p, x - eps, y, t, seed);
  float gy = field_outer(c, p, x, y + eps, t, seed) - field_outer(c, p, x, y - eps, t, seed);
  float spec;
  float lam = clay_light(d, gx, gy, 3.2f, &spec);
  float vy = clampf((54.5f - y) / 48, 0, 1);
  RGB col = vy < 0.5f ? mixc(hex(C_RIM), hex(C_OUTER), vy / 0.5f) : mixc(hex(C_OUTER), hex(C_MID), (vy - 0.5f) / 0.5f);
  float shade = 0.82f + 0.3f * lam;
  float a = d < 0 ? 1 : 0;
  float r = col.rgb[0] * shade + spec, g = col.rgb[1] * shade + spec * 0.92f, b = col.rgb[2] * shade + spec * 0.75f;
  /* Inner flame. */
  float di = field_inner(c, p, x, y, t, seed);
  if (di < 0.5f && a > 0) {
    float igx = field_inner(c, p, x + eps, y, t, seed) - field_inner(c, p, x - eps, y, t, seed);
    float igy = field_inner(c, p, x, y + eps, t, seed) - field_inner(c, p, x, y - eps, t, seed);
    float ispec, ilam = clay_light(di, igx, igy, 2.6f, &ispec);
    float iv = clampf((54.5f - y) / 34, 0, 1);
    RGB icol = mixc(hex(C_MID), hex(C_INNER), smooth(0.05f, 0.75f, iv));
    float ish = 0.86f + 0.24f * ilam;
    float ia = di < 0 ? 1 : 0;
    r = mixf(r, icol.rgb[0] * ish + ispec, ia); g = mixf(g, icol.rgb[1] * ish + ispec * 0.95f, ia); b = mixf(b, icol.rgb[2] * ish + ispec * 0.8f, ia);
    /* Core: the white-hot heart, flickering. */
    float cd = sqrtf((x - 32) * (x - 32) / 49 + (y - 45.5f) * (y - 45.5f) / 42.25f);
    float ck = (1 - smooth(0.2f, 1.0f, cd)) * p->core * ia;
    RGB ccol = mixc(hex(C_CORE), hex(C_HOT), 1 - smooth(0, 0.6f, cd));
    r = mixf(r, ccol.rgb[0], ck); g = mixf(g, ccol.rgb[1], ck); b = mixf(b, ccol.rgb[2], ck);
  }
  r = clampf(r * c->bright, 0, 1); g = clampf(g * c->bright, 0, 1); b = clampf(b * c->bright, 0, 1);
  /* The foot melts into the coals between the logs. */
  a *= 1 - smooth(53.2f, 56.5f, y);
  *pr = r * a; *pg = g * a; *pb = b * a; *pa = a;
}

int main(int argc, char **argv) {
  if (argc < 5) { fprintf(stderr, "clay <lit|low> <frame px width> <frames> <seed>\n"); return 2; }
  int low = strcmp(argv[1], "low") == 0;
  int W = atoi(argv[2]), N = atoi(argv[3]); uint32_t seed = (uint32_t)atoi(argv[4]);
  float k = W / (X1 - X0); int H = (int)lroundf((Y1 - Y0) * k);
  Cfg lit = {1.0f, 1.0f, 2.1f, 2.4f, 1.25f, 1, 1.0f, 14, 0.8f};
  Cfg lo = {0.6f, 0.62f, 1.4f, 1.7f, 1.0f, 2, 0.94f, 3, 0.7f};
  Cfg c = low ? lo : lit;
  if (W < 100) c.spark_r *= 1.45f;
  int ns = W < 100 ? (low ? 2 : 11) : c.sparks;
  if (getenv("FIRE_NO_SPARKS")) ns = 0;
  /* Sparks leave from the tips (in design units, then through the scale). */
  Spark sp[32]; uint32_t rs = seed * 2654435761u + 12345u;
  const float tipx[3] = {33, 21.5f, 44}, tipy[3] = {9, 19, 21};
  for (int i = 0; i < ns; i++) {
    Spark *p = &sp[i];
    int tip = i % 3;
    p->ph = (i + rnd(&rs) * 0.8f) / ns;
    p->life = low ? 0.55f + 0.3f * rnd(&rs) : 0.32f + 0.3f * rnd(&rs);
    float dx = tipx[tip] + (rnd(&rs) - 0.5f) * 5, dy = tipy[tip] + rnd(&rs) * 8;
    p->x0 = 32 + (dx - 32) * c.scale_x; p->y0 = 54.5f - (54.5f - dy) * c.scale_y;
    p->rise = low ? 12 + rnd(&rs) * 8 : 22 + rnd(&rs) * 18;
    p->drift = (rnd(&rs) - 0.5f) * (low ? 8 : 16) + (tip == 1 ? -4 : tip == 2 ? 4 : 0);
    p->flutter = 1.5f + rnd(&rs) * 3.0f;
    p->r = c.spark_r * (0.65f + 0.6f * rnd(&rs));
    p->tw = (float)(3 + (int)(rnd(&rs) * 5));
    p->fl = rnd(&rs);
  }
  const int SS = 3;
  float eps = 0.35f;
  uint8_t *out = malloc((size_t)W * H * 4);
  for (int f = 0; f < N; f++) {
    float t = (float)f / N;
    Pose p; pose_at(&c, t, &p);
    for (int j = 0; j < H; j++) {
      for (int i = 0; i < W; i++) {
        float R = 0, Gc = 0, B = 0, A = 0;
        for (int sy = 0; sy < SS; sy++) for (int sx = 0; sx < SS; sx++) {
          float x = X0 + (i + (sx + 0.5f) / SS) / k, y = Y0 + (j + (sy + 0.5f) / SS) / k;
          float r, g, b, a;
          flame(&c, &p, x, y, t, seed, eps, &r, &g, &b, &a);
          sparks(sp, ns, x, y, t, &r, &g, &b, &a);
          R += r; Gc += g; B += b; A += a;
        }
        float n = (float)(SS * SS); R /= n; Gc /= n; B /= n; A /= n;
        float edge = smooth(0, 2.0f, (float)i) * smooth(0, 2.0f, (float)(W - 1 - i)) * smooth(0, 2.0f, (float)j) * smooth(0, 2.0f, (float)(H - 1 - j));
        R *= edge; Gc *= edge; B *= edge; A *= edge;
        uint8_t *o = out + ((size_t)j * W + i) * 4;
        if (A > 1e-5f) { o[0] = (uint8_t)lroundf(clampf(R / A, 0, 1) * 255); o[1] = (uint8_t)lroundf(clampf(Gc / A, 0, 1) * 255); o[2] = (uint8_t)lroundf(clampf(B / A, 0, 1) * 255); }
        else { o[0] = o[1] = o[2] = 0; }
        o[3] = (uint8_t)lroundf(clampf(A, 0, 1) * 255);
      }
    }
    fwrite(out, 1, (size_t)W * H * 4, stdout);
  }
  fprintf(stderr, "frame %dx%d, %d frames\n", W, H, N);
  free(out);
  return 0;
}
