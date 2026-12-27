# Plant illustrations

- `sprout.webp`, `sprout-thumb.webp`: a 3D sprout in a terracotta pot, supplied by the founder (Dec 2026) for use as
  the stand-in illustration for every plant. Cropped to the drawing and saved as WebP (900 px and 240 px tall).
  Per-plant illustrations will replace it; add them to `ART_BY_PLANT` in `src/lib/photos.ts`.

- `soil-bed*.webp`, `soil-front*.webp`: rendered by `scripts/build-soil.py` (procedural, no photos, no licences). Re-run it to change the soil.
- `../garden/grass-{back,mid,front}*.webp`: the Garden's lawn, rendered by `scripts/build-grass.py` (procedural, no photos, no licences). Three layers that tile sideways without a seam, a whole field from the screen's foot up. Re-run it to change the grass, and keep `GRASS` in `src/ui/GrassFooter.tsx` in step with its W and H.
- `../garden/gate*.webp`, `../garden/padlock*.webp`: the locked plant's wooden gate and brass padlock, rendered by `scripts/build-gate.py` (procedural, using the podium's timber; no photos, no licences). Keep `GATE` and `LOCK` in `src/ui/LockedStage.tsx` in step with its sizes.
- `../garden/banner-{camera,bubbles,podium}.webp`: the Garden banners' 3D clay illustrations, supplied by the founder (Dec 2026, from SVGs wrapping a PNG) and tuned by `scripts/build-banner-art.py`. Keep `BANNER_ART` in `src/lib/photos.ts` in step with its sizes.
- `radish*.webp`, `coriander*.webp`: 3D clay illustrations supplied by the founder (24 Dec 2026), cut by `scripts/build-plant-art.py` (900 px and 240 px tall, WebP quality 90).
- `*-locked.webp`: each illustration pre-blurred on a padded canvas for locked plants, by `scripts/build-locked-art.py`.
- `methi*.webp`, `moong*.webp`: 3D clay illustrations supplied by the founder (27 Dec 2026), cut by `scripts/build-plant-art.py --lossless` (900 px and 240 px tall, lossless WebP: every pixel kept). PNG art cannot become a true lossless SVG (an SVG would only wrap the same pixels, larger), so lossless WebP is the smallest exact copy.
