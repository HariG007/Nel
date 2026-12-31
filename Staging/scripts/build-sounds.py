#!/usr/bin/env python3
"""
Synthesises Nel's short sound cues (no samples, no licences): numpy oscillators, envelopes and a small synthetic
room reverb, encoded to AAC with ffmpeg.

reveal.m4a (4 s), for the rank reveal: the light switching on as a soft airy swell, a warm low pad, a gentle
rising tone while the sprout grows, three soft bell notes as its leaves open (G5, C6, E6), and a faint shimmer as
the rank settles. Quiet and round: no hard attacks, peaks at -6 dBFS, played at low volume by the app.

    python3 scripts/build-sounds.py

refresh.m4a (0.35 s), after a pull to refresh: one soft water drop.

climb.m4a (1.7 s), as Your climb opens: a soft felt-mallet note as each of the six steps bounces in, rising
through a pentatonic scale (you hear the climb), then the pin landing: a low soft thump and two plucked tine notes.

Writes apps/mobile/assets/sounds/*.m4a.
"""
import os, subprocess, tempfile
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'apps', 'mobile', 'assets', 'sounds')
SR = 44100
rng = np.random.default_rng(7)


def env(t, a, d, start=0.0, curve=2.0):
    """Attack-then-exponential-decay envelope starting at `start` (seconds)."""
    x = t - start
    up = np.clip(x / a, 0, 1) ** curve
    down = np.exp(-np.clip(x - a, 0, None) / d)
    return np.where(x < 0, 0.0, up * down)


def lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x); acc = 0.0
    for i, v in enumerate(x):
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def band(x, lo, hi):
    h = lowpass(lowpass(x, hi), hi)
    return h - lowpass(lowpass(h, lo), lo)


def bell(t, f, start, level, decay=1.3):
    """A soft FM bell (celesta-like): ratio 3.5 modulator that fades faster than the tone."""
    x = np.clip(t - start, 0, None)
    on = (t >= start).astype(float)
    mod = 1.6 * np.exp(-x / 0.25) * np.sin(2 * np.pi * f * 3.5 * x)
    tone = np.sin(2 * np.pi * f * x + mod) + 0.25 * np.sin(2 * np.pi * f * 2 * x) * np.exp(-x / 0.4)
    return tone * env(t, 0.006, decay, start, curve=1.0) * on * level


def room(x, seconds=1.8, wet=0.32):
    n = int(SR * seconds)
    ir = rng.standard_normal(n) * np.exp(-np.linspace(0, 6.5, n))
    ir = lowpass(ir, 5200)
    ir[: int(0.012 * SR)] = 0                                 # a little pre-delay
    ir /= np.sqrt(np.sum(ir ** 2))
    tail = np.convolve(x, ir)[: len(x)]
    return x * (1 - wet) + tail * wet * 2.2


def reveal():
    dur = 4.0
    t = np.arange(int(SR * dur)) / SR
    out = np.zeros_like(t)
    # 1. The light switching on: airy noise, band-limited, swelling in and away.
    air = band(rng.standard_normal(len(t)), 1800, 7000)
    out += air * env(t, 0.55, 0.6, 0.05) * 0.16
    # 2. A warm pad under it all (C3, G3, E4, D5 lightly), slightly detuned pairs for width.
    pad = np.zeros_like(t)
    for f, lv in ((130.81, 0.30), (196.0, 0.24), (329.63, 0.16), (587.33, 0.06)):
        for det in (-0.35, 0.35):
            ph = 2 * np.pi * (f + det) * t
            pad += (np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.06 * np.sin(3 * ph)) * lv
    pad *= np.clip(t / 0.7, 0, 1) ** 2 * np.exp(-np.clip(t - 1.6, 0, None) / 1.1)
    out += lowpass(pad, 2400) * 0.22
    # 3. The sprout growing: a soft tone rising a fifth, with a little vibrato.
    g0, g1 = 0.65, 1.55
    k = np.clip((t - g0) / (g1 - g0), 0, 1)
    f = 523.25 * (1.5 ** (k * k * (3 - 2 * k)))
    ph = 2 * np.pi * np.cumsum(f * (1 + 0.004 * np.sin(2 * np.pi * 5.5 * t))) / SR
    out += np.sin(ph) * np.sin(np.pi * k) ** 1.5 * 0.07
    # 4. The leaves open: three soft bell notes.
    out += bell(t, 783.99, 1.45, 0.20)
    out += bell(t, 1046.50, 1.60, 0.17)
    out += bell(t, 1318.51, 1.77, 0.15, decay=1.6)
    # 5. The rank settles: a faint shimmer of tiny high pings.
    for i in range(9):
        s = 2.35 + i * 0.045 + rng.uniform(0, 0.02)
        out += bell(t, rng.choice([2093.0, 2349.3, 2637.0, 3136.0]), s, 0.025 * (1 - i / 12), decay=0.5)
    out = room(out)
    out *= np.clip((dur - t) / 0.6, 0, 1) ** 2                 # a clean, slow end
    out *= np.clip(t / 0.02, 0, 1)
    out = out / np.max(np.abs(out)) * 10 ** (-6 / 20)
    return out


def refresh():
    """refresh.m4a (0.35 s), after a pull to refresh: one soft water drop. A short sine whose pitch rises fast as the
    bubble closes (the "plip" of a drop on water), a faint second ring a little higher, a quick decay and almost no
    room. No noise, no chime. Very quiet: peaks at -16 dBFS, then played at the app's low cue volume."""
    dur = 0.35
    t = np.arange(int(SR * dur)) / SR
    # Pitch glides up from 520 Hz to about 1500 Hz in the first 45 ms, then holds: a bubble resonance.
    f = 520 + 980 * (1 - np.exp(-t / 0.016))
    ph = 2 * np.pi * np.cumsum(f) / SR
    drop = np.sin(ph) * np.exp(-t / 0.055) * np.clip(t / 0.002, 0, 1)
    # A softer, shorter second ring a fifth up, 18 ms later.
    t2 = np.clip(t - 0.018, 0, None)
    f2 = 780 + 1500 * (1 - np.exp(-t2 / 0.014))
    ring = np.sin(2 * np.pi * np.cumsum(f2) / SR) * np.exp(-t2 / 0.04) * (t >= 0.018) * 0.28
    out = lowpass(drop + ring, 5000)
    out = room(out, seconds=0.25, wet=0.12)
    out *= np.clip((dur - t) / 0.08, 0, 1)
    out = out / np.max(np.abs(out)) * 10 ** (-16 / 20)
    return out



def mallet(t, f, start, level, decay=0.16):
    """A felt mallet on a wooden bar: the bar's own uneven overtones (1, 3.9, 9.2: a marimba's, not a synth's), a
    short woody knock of filtered noise at the strike, quick decay. Soft attack, so it never clicks."""
    x = np.clip(t - start, 0, None)
    on = (t >= start).astype(float)
    tone = (np.sin(2 * np.pi * f * x) * np.exp(-x / decay)
            + 0.22 * np.sin(2 * np.pi * f * 3.9 * x) * np.exp(-x / (decay * 0.28))
            + 0.06 * np.sin(2 * np.pi * f * 9.2 * x) * np.exp(-x / (decay * 0.12)))
    att = np.clip(x / 0.004, 0, 1)
    knock = band(rng.standard_normal(len(t)), 300, 1800) * np.exp(-x / 0.008) * 0.35
    return (tone * att + knock) * on * level


def tine(t, f, start, level, decay=0.55):
    """A plucked metal tine (a small thumb piano): fundamental, a bright partial at 5.9x that fades fast, and a soft
    pluck at the start."""
    x = np.clip(t - start, 0, None)
    on = (t >= start).astype(float)
    tone = (np.sin(2 * np.pi * f * x) * np.exp(-x / decay)
            + 0.18 * np.sin(2 * np.pi * f * 5.9 * x) * np.exp(-x / 0.05)
            + 0.08 * np.sin(2 * np.pi * f * 2.0 * x) * np.exp(-x / (decay * 0.5)))
    return tone * np.clip(x / 0.003, 0, 1) * on * level


def climb():
    """climb.m4a (1.7 s), timed to Your climb's entrance (src/features/climb/ClimbScene.tsx): the steps bounce in
    85 ms apart and each lands about 90 ms after it starts, so each gets a quiet felt-mallet note there, rising through
    G major pentatonic (G4 A4 B4 D5 E5 G5) and a touch softer at the top; the pin lands about 1.07 s in: a low, soft
    thump (it settles) and two plucked tine notes a sixth apart (B5 then G6, 60 ms later). A small room, no pads, no
    sweeps. Peaks at -9 dBFS, then played at the app's low cue volume."""
    dur = 1.7
    t = np.arange(int(SR * dur)) / SR
    out = np.zeros_like(t)
    for i, f in enumerate((392.0, 440.0, 493.88, 587.33, 659.25, 783.99)):
        out += mallet(t, f, 0.09 + i * 0.085, 0.30 - i * 0.02)
    land = 1.07
    x = np.clip(t - land, 0, None)
    thump = np.sin(2 * np.pi * (96 + 40 * np.exp(-x / 0.03)) * x) * np.exp(-x / 0.07) * (t >= land) * np.clip(x / 0.006, 0, 1)
    out += lowpass(thump, 900) * 0.30
    out += tine(t, 987.77, land + 0.01, 0.27)
    out += tine(t, 1567.98, land + 0.07, 0.18, decay=0.45)
    out = room(out, seconds=0.9, wet=0.18)
    out *= np.clip((dur - t) / 0.25, 0, 1) ** 2
    out = out / np.max(np.abs(out)) * 10 ** (-9 / 20)
    return out

def write(name, x):
    os.makedirs(OUT, exist_ok=True)
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with tempfile.TemporaryDirectory() as d:
        wav = os.path.join(d, 'a.wav')
        import wave
        with wave.open(wav, 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
        dst = os.path.join(OUT, f'{name}.m4a')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'aac', '-b:a', '96k', dst], check=True)
        print(name, os.path.getsize(dst), 'bytes')


if __name__ == '__main__':
    write('reveal', reveal())
    write('refresh', refresh())
    write('climb', climb())
