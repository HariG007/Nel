# Water Ripple Button (reference only)

A web button drawn with WebGL: ripples from the press point, the label refracted under the surface, and a
"water balloon" body that squashes on press and wobbles back. MIT, as its header says. `SOURCE.txt` is the copy
we were given, unchanged.

Nel uses this code in two ways:

- Large main actions run the engine itself, unchanged except for marked "Nel:" lines, in
  `Staging/apps/mobile/src/ui/water/engine.ts`, hosted by an Expo DOM component (`water/WaterGL.tsx`: a webview on
  phones, plain DOM on web) and coloured through its `--ui-water-*` variables in Nel's palette.
- Every other primary button (and the fallback when the GL surface is not ready) uses a native rebuild in
  `src/ui/WaterButton.tsx`: the same squash, rebound, tilt and rings with React Native Animated, without the
  refraction shader.
