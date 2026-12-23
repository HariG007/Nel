# Plant illustrations

- `sprout.webp`, `sprout-thumb.webp`: a 3D sprout in a terracotta pot, supplied by the founder (Dec 2026) for use as
  the stand-in illustration for every plant. Cropped to the drawing and saved as WebP (900 px and 240 px tall).
  Per-plant illustrations will replace it; add them to `ART_BY_PLANT` in `src/lib/photos.ts`.

- `soil-bed*.webp`, `soil-front*.webp`: rendered by `scripts/build-soil.py` (procedural, no photos, no licences). Re-run it to change the soil.
- `../garden/grass-{back,mid,front}*.webp`: the Garden's lawn, rendered by `scripts/build-grass.py` (procedural, no photos, no licences). Three layers that tile sideways without a seam, a whole field from the screen's foot up. Re-run it to change the grass, and keep `GRASS` in `src/ui/GrassFooter.tsx` in step with its W and H.
- `../garden/gate*.webp`, `../garden/padlock*.webp`: the locked plant's wooden gate and brass padlock, rendered by `scripts/build-gate.py` (procedural, using the podium's timber; no photos, no licences). Keep `GATE` and `LOCK` in `src/ui/LockedStage.tsx` in step with its sizes.
- `../garden/banner-{camera,farmer,trophy}.webp`: the Garden banners' clay illustrations (a camera, a speech bubble wearing a straw hat, a gold cup), rendered by `scripts/build-banner-art.py` with the small ray marcher in `scripts/clay/clay.c` (procedural, no photos, no models, no licences). Keep the ratios in `BANNER_ART` in `src/lib/photos.ts` in step with its output.
