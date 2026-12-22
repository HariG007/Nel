# Water Ripple Button (reference only)

A web button drawn with WebGL: ripples from the press point, the label refracted under the surface, and a
"water balloon" body that squashes on press and wobbles back. MIT, as its header says. `SOURCE.txt` is the copy
we were given, unchanged.

Nel does not use this file. React Native has no WebGL in a button, no CSS and no DOM, so Nel rebuilds the feel in
`Staging/apps/mobile/src/ui/WaterButton.tsx` with React Native Animated on the native thread and our own tokens:
the squash and rebound springs, the tilt toward the finger, the label that follows half a beat late, and the
rings that spread from the touch. The refraction shader is left out (it needs a GL surface per button).
