# Nel (Staging)

Hobby-first farming streaks with a watcher community. This folder is **Staging**: all work happens here.
`../Production` stays empty until you approve go-live; then Staging is copied there (see docs/phase-plan.md, Phase 8).

Product source of truth: the PRD ("Project Nel PRD v3.0") and the wireframe prototype. Re-read both before each phase.

## Layout

```
apps/mobile/        Expo app (Expo Router)
apps/admin/         Admin website (Phase 7)
packages/shared/    Design tokens, translations, plant catalogue, core rules, sample-data service (done, tested)
supabase/           Database, rules and server functions (Phase 6)
docs/               phase-plan.md (phases and the done-checklist), decisions.md (design and tech decisions)
```

## Commands

```
npm test            run all rule tests (packages/shared)
npm run typecheck   strict TypeScript check
```

## Preview on your phone (no computer needed)

Every push to `main` runs GitHub Actions (`.github/workflows/staging-preview.yml`): rule tests, type-check,
Android bundle, then an EAS Update on the `staging` branch of the Expo project `nelorg/nel`.
Open it in **Expo Go** (signed in as a member of nelorg): Projects, then nel, then the staging branch.
The live camera (Phase 2) will need a development build, also built in the cloud.
