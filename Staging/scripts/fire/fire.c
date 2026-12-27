/*
 * Nel's campfire flame, rendered offline as a seamless loop (founder, 27 Dec 2026: a real flame, not shapes stretched
 * up and down, with sparks and glowing embers). Build and run through scripts/build-fire.py.
 *
 *   fire <mode lit|low> <frame px width> <frames> <seed>   -> raw RGBA8 frames (straight alpha) on stdout
 *
 * The art lives in the 64 x 64 box of StreakIcon. A frame covers x 8..56 and y -12..64 of it (room for sparks above
 * the flame); the flame stands on the logs at y = 54.5.
 *
 * The flame is a field, not a shape: a teardrop envelope warped and eaten away by fractal gradient noise that rises
 * with the hot gas (buoyancy) and evolves as it goes. The noise is periodic in its rise and in its evolution, so frame
 * N joins frame 0 with no seam. Temperature maps through the fire's own colours (deep red, rim, outer, mid, inner,
 * core, white-hot). Sparks are particles on the same clock: born in the flame, rising and drifting on the draught,
 * cooling from white-yellow to red as they go, twinkling, drawn with a short motion streak. Every pixel is 4 x 4
 * supersampled, so edges are smooth at any size.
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
#define BASE_Y 54.5f
#define CX 32.0f

static inline float fr(float x) { return x - floorf(x); }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float smooth(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline float fade(float t) { return t * t * t * (t * (t * 6 - 15) + 10); }
static inline int imod(int a, int m) { int r = a % m; return r < 0 ? r + m : r; }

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
/* Gradient noise, periodic with period py in y and pz in z (lattice cells). About -1..1. */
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
/*
 * Rising, evolving fractal noise at box point (x, y), loop time t in [0, 1). Every octave rises `rise` loops' worth
 * of its own period, so all rise at one speed (rise * 8 / freq box units a loop), and finer octaves evolve faster.
 */
static float fbm(float x, float y, float t, float freq, int oct, int rise, uint32_t s) {
  float sum = 0, amp = 0.5f, norm = 0;
  for (int o = 0; o < oct; o++) {
    float f = freq * (float)(1 << o);
    int py = 8 << o, pz = 2 + o;
    sum += amp * perlin(x * f, y * f + t * (float)(rise * py), t * (float)pz, py, pz, s + 101u * o);
    norm += amp; amp *= 0.5f;
  }
  return sum / norm;
}

typedef struct { float r, g, b; } RGB;
static RGB hex(uint32_t h) { RGB c = {((h >> 16) & 255) / 255.f, ((h >> 8) & 255) / 255.f, (h & 255) / 255.f}; return c; }
/* The fire's colours by temperature (tokens: fireRim, fireOuter, fireMid, fireInner, fireCore, fireHot). */
static const float RAMP_T[] = {0.0f, 0.12f, 0.26f, 0.42f, 0.58f, 0.74f, 0.9f, 1.0f};
static uint32_t RAMP_C[] = {0xD23A16, 0xE8431C, 0xFF5E1A, 0xFF7A1C, 0xFF9A1F, 0xFFC93C, 0xFFE9A0, 0xFFF8E0};
static RGB ramp(float T) {
  T = clampf(T, 0, 1);
  int i = 1; while (i < 7 && T > RAMP_T[i]) i++;
  float k = (T - RAMP_T[i - 1]) / (RAMP_T[i] - RAMP_T[i - 1]);
  RGB a = hex(RAMP_C[i - 1]), b = hex(RAMP_C[i]);
  RGB c = {a.r + (b.r - a.r) * k, a.g + (b.g - a.g) * k, a.b + (b.b - a.b) * k};
  return c;
}

typedef struct {
  float height, width, warp, erode, sway, core, freq; int rise; int sparks; float spark_r; float bright;
} Cfg;

/* One sample of the flame: premultiplied colour and alpha. */
static void flame(const Cfg *c, float x, float y, float t, uint32_t seed, float *pr, float *pg, float *pb, float *pa) {
  *pr = *pg = *pb = *pa = 0;
  float h = (BASE_Y - y) / c->height;               /* 0 at the logs, 1 at the tip */
  if (h < -0.06f || h > 1.35f) return;
  float hc = clampf(h, 0, 1.2f);
  /* The draught: a slow lean that comes and goes, stronger higher up. */
  float sway = c->sway * hc * hc * (sinf(6.2831853f * t) * 0.7f + sinf(6.2831853f * 2 * t + 1.3f) * 0.3f);
  /* Warp: big rising eddies push the gas sideways, little at the base, a lot at the top. */
  float n1 = fbm(x, y, t, c->freq, 4, c->rise, seed);
  float n1b = fbm(x + 17.3f, y, t, c->freq * 1.7f, 3, c->rise, seed + 7);
  float wx = (n1 * 0.75f + n1b * 0.35f) * c->warp * powf(hc, 1.1f) * c->height * 0.22f;
  float u = (x - CX - sway - wx);
  /* Envelope: round at the base, widest low, a long taper to the tip. */
  /* Envelope: spread along the coals, then a long taper to the tip (a campfire, not a candle). */
  float hb = 0.1f, w;
  if (h < hb) { float k = clampf(h / hb, 0, 1); w = c->width * (0.8f + 0.2f * sqrtf(1 - (1 - k) * (1 - k))); }
  else { float k = (h - hb) / (1 - hb); w = c->width * powf(clampf(1 - k, 0, 1), 0.8f); }
  float base = smooth(-0.05f, 0.07f, h);              /* emerges from between the logs */
  float d = fabsf(u) / fmaxf(w, 0.35f);
  float I = (1 - d * d) * base;
  /* Erosion: finer rising noise eats the flame from its edges and its top, so tongues split and blobs break away. */
  /* Stretched upright: gas licks upward in streaks, so the bites are tall, not round. */
  float n2 = fbm(x * 1.7f, y * 0.62f, t, c->freq * 2.0f, 4, c->rise, seed + 31) * 0.5f + 0.5f;
  /* Tongues: slow upright streaks of gas side by side split the top into two or three licks that trade places. */
  float tg = fbm(x * 2.4f, y * 0.3f, t, c->freq * 1.3f, 2, c->rise, seed + 53);
  I += tg * 0.42f * smooth(0.25f, 0.7f, hc) * c->erode;
  I -= n2 * c->erode * (0.3f + 1.15f * powf(hc, 1.4f));
  I += 0.12f * (1 - hc);
  /* Nothing thinner than a hair survives: no wire-thin tips. */
  I *= smooth(0.9f, 2.6f, w);
  I -= 0.1f * smooth(0.55f, 1.0f, hc);
  /* Tip: the field thins out above the tip (lets detached wisps live a little, then go). */
  I *= 1 - smooth(0.85f, 1.3f, h);
  if (I <= 0) return;
  /* Temperature: hottest low in the middle (the core), cooling to the edges and up the flame. */
  float core = expf(-(u * u) / (w * w * 0.16f + 0.01f) - ((h - 0.2f) * (h - 0.2f)) / 0.03f) * c->core;
  float T = clampf(0.08f + I * 0.92f * (1 - 0.45f * hc) + core, 0, 1) * c->bright;
  RGB col = ramp(T);
  /* A soft edge: the outer gas fades out instead of ending in a line. */
  float a = smooth(0.0f, 0.28f, I);
  *pr = col.r * a; *pg = col.g * a; *pb = col.b * a; *pa = a;
}

typedef struct { float x0, y0, rise, drift, flutter, ph, life, r, tw, fl; } Spark;
static float rnd(uint32_t *s) { *s ^= *s << 13; *s ^= *s >> 17; *s ^= *s << 5; return (*s & 0xFFFFFF) / 16777216.0f; }

/* Where a spark is at life s (0..1), in box units. */
static void spark_at(const Spark *p, float s, float *x, float *y) {
  *y = p->y0 - p->rise * (s * 0.75f + 0.25f * s * s) ;
  *x = p->x0 + p->drift * s + p->flutter * sinf(6.2831853f * (s * 1.6f + p->fl)) * s;
}

/* Add the sparks to one sample: hot cores with a halo, each with a short streak along its path. */
static void sparks(const Cfg *c, const Spark *sp, int n, float x, float y, float t, float *pr, float *pg, float *pb, float *pa) {
  for (int i = 0; i < n; i++) {
    const Spark *p = &sp[i];
    float s = fr(t - p->ph) / p->life;
    if (s >= 1) continue;
    float xa, ya, xb, yb;
    spark_at(p, s, &xa, &ya);
    spark_at(p, fmaxf(0, s - 0.018f / p->life), &xb, &yb);     /* where it was a moment ago */
    float vx = xa - xb, vy = ya - yb, L2 = vx * vx + vy * vy;
    float k = L2 > 1e-6f ? clampf(((x - xb) * vx + (y - yb) * vy) / L2, 0, 1) : 1;
    float dx = x - (xb + vx * k), dy = y - (yb + vy * k), d2 = dx * dx + dy * dy;
    float r = p->r * (1 - 0.45f * s);
    if (d2 > r * r * 16) continue;
    float life = smooth(0.04f, 0.16f, s) * (1 - smooth(0.6f, 1, s));
    float twinkle = 0.62f + 0.38f * sinf(6.2831853f * (p->tw * t + p->fl));
    float head = 0.55f + 0.45f * k;                             /* brighter at the head of the streak */
    float coreI = expf(-d2 / (r * r)) * head;
    float halo = expf(-d2 / (r * r * 6.0f)) * 0.38f;
    float e = (coreI + halo) * life * twinkle;
    if (e <= 0.002f) continue;
    RGB col = ramp(0.98f - 0.55f * s - 0.25f * (1 - coreI));
    float a = clampf(e, 0, 1);
    /* "Over" in premultiplied terms. */
    *pr = col.r * a + *pr * (1 - a); *pg = col.g * a + *pg * (1 - a); *pb = col.b * a + *pb * (1 - a); *pa = a + *pa * (1 - a);
  }
}

int main(int argc, char **argv) {
  if (argc < 5) { fprintf(stderr, "fire <lit|low> <frame px width> <frames> <seed>\n"); return 2; }
  int low = strcmp(argv[1], "low") == 0;
  int W = atoi(argv[2]), N = atoi(argv[3]); uint32_t seed = (uint32_t)atoi(argv[4]);
  float k = W / (X1 - X0); int H = (int)lroundf((Y1 - Y0) * k);
  Cfg lit = {48.0f, 14.5f, 1.1f, 0.85f, 2.2f, 0.22f, 0.075f, 1, 14, 0.8f, 1.0f};
  Cfg lo = {23.0f, 10.0f, 1.35f, 0.95f, 1.3f, 0.1f, 0.1f, 2, 3, 0.7f, 0.84f};
  Cfg c = low ? lo : lit;
  /* Sparks: fewer and bigger when the frames are small, so they still read in a 36 pt pill. */
  if (W < 100) c.spark_r *= 1.45f;
  int ns = W < 100 ? (low ? 2 : 11) : c.sparks;
  /* A still frame (Lite mode, calendar cells) has no sparks: frozen in the air they would read as specks. */
  if (getenv("FIRE_NO_SPARKS")) ns = 0;
  Spark sp[32]; uint32_t rs = seed * 2654435761u + 12345u;
  for (int i = 0; i < ns; i++) {
    Spark *p = &sp[i];
    p->ph = (i + rnd(&rs) * 0.8f) / ns;                         /* spread round the loop */
    p->life = low ? 0.55f + 0.3f * rnd(&rs) : 0.32f + 0.3f * rnd(&rs);
    p->x0 = CX + (rnd(&rs) - 0.5f) * (low ? 6 : 11);
    p->y0 = low ? BASE_Y - 12 - rnd(&rs) * 5 : BASE_Y - 28 - rnd(&rs) * 12;
    p->rise = low ? 12 + rnd(&rs) * 8 : 24 + rnd(&rs) * 18;
    p->drift = (rnd(&rs) - 0.5f) * (low ? 8 : 18);
    p->flutter = 1.5f + rnd(&rs) * 3.0f;
    p->r = c.spark_r * (0.65f + 0.6f * rnd(&rs));
    p->tw = (float)(3 + (int)(rnd(&rs) * 5));                    /* whole twinkles a loop: seamless */
    p->fl = rnd(&rs);
  }
  const int SS = 4;
  float *row = malloc(sizeof(float) * W * 4);
  uint8_t *out = malloc((size_t)W * H * 4);
  for (int f = 0; f < N; f++) {
    float t = (float)f / N;
    for (int j = 0; j < H; j++) {
      for (int i = 0; i < W; i++) {
        float R = 0, Gc = 0, B = 0, A = 0;
        for (int sy = 0; sy < SS; sy++) for (int sx = 0; sx < SS; sx++) {
          float x = X0 + (i + (sx + 0.5f) / SS) / k, y = Y0 + (j + (sy + 0.5f) / SS) / k;
          float r, g, b, a;
          flame(&c, x, y, t, seed, &r, &g, &b, &a);
          sparks(&c, sp, ns, x, y, t, &r, &g, &b, &a);
          R += r; Gc += g; B += b; A += a;
        }
        float n = (float)(SS * SS); R /= n; Gc /= n; B /= n; A /= n;
        /* Edges of the frame stay clear, so neighbouring frames never bleed in. */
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
  free(row); free(out);
  return 0;
}
