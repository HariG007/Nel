#!/usr/bin/env bash
# Downloads the sample photos listed in apps/mobile/assets/sample/SOURCES.md if they are missing.
# Uses the public images.unsplash.com links (Unsplash License). If a download fails it writes a plain
# green placeholder image, so a photo can never break the build. Always exits 0.
set -u
cd "$(dirname "$0")/../apps/mobile/assets/sample" || exit 0
declare -A IDS=(
  [hero-field.jpg]=1788122290883-6587385ffb8c
  [micro-1.jpg]=1647613233044-bb52d86f778d
  [micro-2.jpg]=1621955143953-dbef7fb531ca
  [coriander.jpg]=1776089770931-e422e57f760c
  [herb.jpg]=1588879460618-9249e7d947d1
  [balcony-1.jpg]=1686466538761-2e6529312dba
  [balcony-2.jpg]=1665954551919-604ea46f2958
)
placeholder() {
  python3 - "$1" <<'PY'
import sys, zlib, struct
w, h = 64, 48
raw = b''.join(b'\x00' + bytes((201, 237, 213)) * w for _ in range(h))
def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')
open(sys.argv[1], 'wb').write(png)
PY
}
for f in "${!IDS[@]}"; do
  if [ -s "$f" ]; then echo "have $f"; continue; fi
  url="https://images.unsplash.com/photo-${IDS[$f]}?w=1080&q=70&fm=jpg&fit=max"
  if curl -fsSL --max-time 60 -o "$f" "$url" && [ "$(head -c 2 "$f" | od -An -tx1 | tr -d ' ')" = "ffd8" ]; then
    echo "downloaded $f ($(du -k "$f" | cut -f1) KB)"
  else
    rm -f "$f"
    placeholder "$f" && echo "PLACEHOLDER $f (download failed)"
  fi
done
exit 0
