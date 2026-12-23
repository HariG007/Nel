"""
The Garden banners' clay illustrations (founder, 24 Dec 2026): a camera (Daily snap), a speech bubble wearing a
straw hat (Ask a farmer) and a gold cup (Leaderboards), in the sprout illustration's soft 3D clay look.

Rendered by a small ray marcher in C (scripts/clay/clay.c): no photos, no models, no licences. Needs gcc and Pillow.
  python3 Staging/scripts/build-banner-art.py
Writes apps/mobile/assets/garden/banner-{camera,farmer,trophy}.webp, cropped to the drawing, 480 px tall.
"""
import os, subprocess, tempfile
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'apps', 'mobile', 'assets', 'garden')
SIZE = 1400        # the render; the drawing fills about half of it
TALL = 480         # 3x of the tallest box the banner gives it (156 pt)

def main():
    tmp = tempfile.mkdtemp()
    exe = os.path.join(tmp, 'clay')
    subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-o', exe, os.path.join(HERE, 'clay', 'clay.c'), '-lm'], check=True)
    for scene in ('camera', 'farmer', 'trophy'):
        raw = os.path.join(tmp, scene + '.rgba')
        subprocess.run([exe, scene, str(SIZE), raw], check=True)
        im = Image.frombytes('RGBA', (SIZE, SIZE), open(raw, 'rb').read())
        im = im.crop(im.getbbox())
        im = im.resize((round(im.width * TALL / im.height), TALL), Image.LANCZOS)
        path = os.path.join(OUT, f'banner-{scene}.webp')
        im.save(path, 'WEBP', quality=90, method=6)
        print(path, im.size, f'ratio {im.width / im.height:.4f}')

if __name__ == '__main__':
    main()
