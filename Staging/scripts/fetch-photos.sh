#!/usr/bin/env bash
# Downloads the sample photos listed in apps/mobile/assets/sample/SOURCES.md if they are missing.
# If a download fails, writes a plain green placeholder so the build never breaks.
set -uo pipefail
cd "$(dirname "$0")/../apps/mobile/assets/sample"
declare -A IDS=(
  [hero-field.jpg]=f8Yj2_dxZJk
  [micro-1.jpg]=TIsDJshgWl8
  [micro-2.jpg]=qir9xxEkphc
  [coriander.jpg]=hx_vvcIiRzw
  [herb.jpg]=N73L0EzbJ8Y
  [balcony-1.jpg]=snTGGW_y-4k
  [balcony-2.jpg]=KzHmqZgKXzI
)
for f in "${!IDS[@]}"; do
  if [ -s "$f" ]; then echo "have $f"; continue; fi
  url="https://unsplash.com/photos/${IDS[$f]}/download?force=true&w=1080"
  if curl -fsSL --max-time 60 -o "$f.tmp" "$url" && file "$f.tmp" | grep -qi 'jpeg\|image'; then
    if command -v convert >/dev/null; then convert "$f.tmp" -resize '1080x1080>' -quality 72 -strip "$f" && rm -f "$f.tmp"; else mv "$f.tmp" "$f"; fi
    echo "downloaded $f ($(du -k "$f" | cut -f1) KB)"
  else
    rm -f "$f.tmp"
    convert -size 1080x720 xc:'#C9EDD5' "$f" && echo "PLACEHOLDER $f (download failed)"
  fi
done
