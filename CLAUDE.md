# Nel: working rules for Claude

- Product source of truth: the PRD ("Project Nel PRD v3.0", https://claude.ai/artifact/Wta7ghZ2scSJtLErevh2af),
  the wireframe prototype (https://claude.ai/artifact/CbZ1N9XB5HjwztgZvHXig8) and the tech stack doc
  (https://claude.ai/artifact/148Pb2tTrC57N3rNUkmtCG). Re-read the relevant sections before each phase.
- All work happens in `Staging/`. `Production/` stays empty until the founder approves go-live.
- Phase order and the done-checklist: `Staging/docs/phase-plan.md`. Decisions: `Staging/docs/decisions.md`.
- Rules live in `Staging/packages/shared` as pure, tested functions on server time (IST). Add a test for every rule change.
- Screens use only `src/ui` components and `@nel/shared` tokens: no raw colours, no new one-off components.
- Every screen covers loading, empty, error, offline, paused account, Large text, Lite mode, Tamil and Kannada.
- Never show location finer than city and distance band.
- Every change meets the security, scale and reliability bar in `Staging/docs/security-scale.md` (PRD 14.9).
- Push to `main` runs `.github/workflows/staging-preview.yml`, which publishes to Expo (branch `staging`)
  and writes the log to the `ci-status` branch.
- Skills for this repo live in `.claude/skills` (Expo, Callstack and shadcn, MIT; see THIRD_PARTY.md). Use expo-design-system,
  expo-animation, expo-native-ui and react-native-best-practices for app UI work; eas-app-stores, expo-upgrade and
  eas-observe for releases, SDK upgrades and crash monitoring; the shadcn skill only for the admin website.
- Before building a new component, check `reference/` (gluestack-ui, React Native Reusables, Untitled UI React; MIT)
  and rebuild the pattern in `src/ui` on our tokens. Never import from `reference/`.
- Icons: only `<Icon>` with names from `assets/icons/icon-map.json` (Material Symbols Rounded). New icon: edit the map,
  run `python3 Staging/scripts/build-icons.py`, commit the fonts and `iconGlyphs.ts`.
