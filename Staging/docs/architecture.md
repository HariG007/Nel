# Nel architecture

How the app is put together, and the rules every part follows. PRD sections are in brackets.
Read this with `phase-plan.md` (what we build, in which order) and `decisions.md` (why).

## 1. The big picture [17.1]

```
Phone app (Expo, React Native)                         Later: Admin website (React + shadcn/ui)
  screens (app/)  ──>  features (src/features/*)  ──>  hooks (src/services)  ──>  NelService contract
                                │                                                     │
                     ui kit (src/ui) + tokens                       Phases 1-5: mock service (sample data)
                                                                    Phase 6:   Supabase (Mumbai) + R2 media
```

- **One contract.** Every screen gets data only through `NelService` (`packages/shared/src/services/types.ts`).
  Phases 1 to 5 run on the sample-data service; Phase 6 swaps in Supabase behind the same contract, so screens do not change.
- **One rule book.** Streaks, XP, slots, unlocks, cheers, predictions, age, OTP, pause and fertiliser rules live in
  `packages/shared/src/domain` as pure, tested functions on IST server time. The mock service and, later, the
  server functions both call them, so the phone and the server can never disagree.
- **One look.** Screens use only `src/ui` components and `@nel/shared` tokens. Brand: Magic Green `#2DBE6C`
  (always with black text), deep green `#147540` for green text, black, white, pale beige `#F1EFEA`.
  Plus Jakarta Sans, Noto Sans Tamil and Kannada, Material Symbols Rounded icons.

## 2. Folders

```
Staging/
  packages/shared/            pure TypeScript, no React
    src/domain/               rules: time, plants, progression, entitlement, streak, credits, limits, watch, onboarding
    src/services/             the NelService contract and the sample-data service
    src/theme/                tokens and contrast checks
    src/i18n/                 English, Tamil, Kannada
    tests/                    node:test, one file per rule area
  apps/mobile/
    app/                      routes only (Expo Router): thin, they compose features
      (tabs)/                 watch, garden, snap, play, profile
      onboarding/             S01 to S08 (Part 2 onward)
      plant/[id].tsx          plant hub (S21)
      grower/[id].tsx         grower profile (S13)
      post/[id].tsx           plant page (S14)
      camera.tsx              S30, S31
      grow-next.tsx           S20
      settings/ …             S50 to S53
    src/features/<area>/      screen sections, hooks and copy for one area
                              (onboarding, checkin, garden, watch, community, account, rewards, play)
    src/ui/                   the component kit (no data fetching, no navigation)
    src/services/             React Query hooks over the service, query keys, mutations
    src/state/                small Zustand stores (prefs, toasts, session)
    src/lib/                  i18n hook, haptics, photos, place labels, plant categories
    assets/                   fonts, icon fonts, sample photos
  docs/                       architecture, phase plan, decisions
reference/                    read-only MIT component sources (gluestack, RN Reusables, Untitled UI)
.claude/skills/               Expo, Callstack and shadcn skills
```

Rule of thumb: `app/` decides *where*, `src/features` decides *what*, `src/ui` decides *how it looks*,
`packages/shared` decides *what is allowed*.

## 3. Data flow

- **Reads:** `useQuery` hooks in `src/services` with keys like `['garden', scenario]`. Every screen shows
  loading, empty, error (with retry), offline and paused-account states from the same `States` components.
- **Writes:** mutation hooks that send an **idempotency key** (check-ins, cheers, votes, harvests, plant starts).
  A retried request returns the first answer and never double-counts [17.8].
- **Optimistic updates** only where undo is harmless (cheers, follows, poll vote); the server answer always wins.
- **Offline:** reads show the last data with the offline banner; check-ins queue on the phone and are accepted
  within 12 hours of capture [16.3]. Everything else waits for the network.
- **Time:** the server's IST day decides streaks and limits [5.2]. The phone shows time; it never decides it.

## 4. Navigation and flows [3]

- **First launch (F1):** Language → Sign in (OTP) → Age and consent → Area → What will you grow? (or Just watching)
  → Plant guide → Reminder time → First snap. Watchers skip planting and land on Watch with suggested growers.
- **Returning user [3.4]:** opens on the camera if a check-in is due, otherwise on Today's Sprouts / Home.
- **Tabs:** Watch, Garden, Snap (camera), Play, Profile. Deep pages (plant hub, grower, plant page, settings)
  open on a stack with a back button; the tab bar hides there.
- **Daily loop (F2):** reminder → camera with the ghost outline → result → streak and XP → cheers come in.
- **Harvest (F3):** harvest window → final snap → Harvest now → reel and stats → share → next plant.

## 5. Security and privacy, in the app [14, 15]

- Never show location finer than the city hub label and a distance band (same city, within 10 km, within 25 km).
  Exact location and pincodes never leave the phone except as the hub label [15.7].
- No phone numbers on screen after sign-in (masked on the OTP screen only).
- Consents are separate toggles, nothing pre-ticked, versioned and timestamped; camera is required only to grow [15.3].
- Tokens (Phase 6) live in the secure store, never in AsyncStorage. No secrets in the repo; EAS secrets only.
- Photos: tray-only crop by default, EXIF and GPS stripped on the server [14.7].
- Account deletion has a 7-day grace period; data export is available from Settings [15.4, 16.1].

## 6. Quality gates (every part)

- Shared rules: a test for every rule change (`npm test`), strict TypeScript (`npm run typecheck`).
- CI on every push: install, tests, typecheck, Android export, web export, Playwright smoke run across all
  screens and states, then publish to Expo branch `staging` and save screenshots to the `ci-status` branch.
- Done checklist per screen: see `phase-plan.md`.

## 7. Performance targets [17.11]

Cold start under 3 s on a mid-range phone, a check-in under 8 s, an app under about 50 MB, 60 fps scrolling.
Images stay small (photos are thumbnails in lists), animations run on the native thread, Lite mode turns
motion and photos off.
