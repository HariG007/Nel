#!/usr/bin/env python3
"""
Builds the three Plant Doctor feedback emoji from Google's Noto Emoji (github.com/googlefonts/noto-emoji,
SIL Open Font License 1.1; copy in apps/mobile/assets/emoji/LICENSE-noto-emoji.txt). Free for any use, no fee.

    python3 scripts/build-emoji.py

Downloads the 512 px PNGs, trims nothing (Noto's art is centred with even padding) and writes 1x/2x/3x WebP at
56/112/168 px, the size the sheet draws them (56 dp). About 30 KB for all nine files.
"""
import io, os, urllib.request
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'apps', 'mobile', 'assets', 'emoji')
SRC = 'https://raw.githubusercontent.com/googlefonts/noto-emoji/main/2D/png/512/emoji_u{}.png'
# The three answers to "Did it solve the problem?": slightly smiling, smiling eyes, star-struck.
EMOJI = {'little': '1f642', 'somewhat': '1f60a', 'fully': '1f929'}
DP = 56

def main():
    os.makedirs(OUT, exist_ok=True)
    for name, cp in EMOJI.items():
        with urllib.request.urlopen(SRC.format(cp), timeout=30) as r:
            art = Image.open(io.BytesIO(r.read())).convert('RGBA')
        for k, suffix in ((1, ''), (2, '@2x'), (3, '@3x')):
            px = DP * k
            art.resize((px, px), Image.LANCZOS).save(os.path.join(OUT, f'{name}{suffix}.webp'), 'WEBP', quality=92, method=6)
    print('wrote', len(EMOJI) * 3, 'files to', OUT)

if __name__ == '__main__':
    main()
