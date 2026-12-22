# Reference component libraries (read-only)

Source copies of open-source UI libraries, kept so we can lift good patterns into Nel's own components.
Nothing here is built, bundled or imported by the app (this folder sits outside `Staging/`, so Metro and
TypeScript never see it).

| Folder | Library | Platform | Styling | License | Upstream commit |
|---|---|---|---|---|---|
| `gluestack-ui/` | gluestack-ui v3 components | React Native + web | NativeWind (Tailwind) | MIT, GeekyAnts | gluestack/gluestack-ui@aac957f |
| `react-native-reusables/` | React Native Reusables (shadcn/ui for RN) | React Native + web | NativeWind | MIT, Founded Labs | founded-labs/react-native-reusables@7df9e76 |
| `untitled-ui-react/` | Untitled UI React, open-source part | Web only (React DOM) | Tailwind + React Aria | MIT, Untitled UI | untitleduico/react@bff7606 |
| `water-ripple-button/` | Water Ripple Button (shared by the founder, 22 Dec 2026) | Web only (WebGL) | Plain CSS | MIT (stated in its header) | not published; `SOURCE.txt` is the copy we were given |

## How to use them

1. Find the component in one of these folders (for example `gluestack-ui/components/select/index.tsx`).
2. Rebuild it inside `Staging/apps/mobile/src/ui/` with React Native `StyleSheet`, `@nel/shared` tokens
   and our `Txt` and `Icon`. Keep its behaviour, states and accessibility; drop the Tailwind class names.
3. Add it to the Component gallery and cover loading, error, Large text, Lite mode, Tamil and Kannada.
4. Note the source in a comment: `// Pattern from gluestack-ui (MIT)`.

Why not install them directly: they need NativeWind (a second styling system) and would bring their own
colours, radii and type. Nel keeps one design system so every screen stays consistent.

Untitled UI React is for the web: use it as a visual and behavioural reference only.
Its PRO components, Figma files and icons are under a separate commercial licence and are not copied here.

Appetite UI (Figma kit and Appetite UI Code) is a paid product and is not included.

## Icons

Nel's icons are Google's Material Symbols Rounded (Apache 2.0), built into two small fonts by
`Staging/scripts/build-icons.py` from `Staging/apps/mobile/assets/icons/icon-map.json`.
To add an icon: add a line to the map, run the script, and use the new name with `<Icon name=... />`.
