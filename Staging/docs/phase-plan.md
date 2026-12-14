# Build plan

Order agreed with the founder: real sample data first (Phases 1 to 5), backend in Phase 6.
Each phase ends with a phone preview; we refine, then move on.

| Phase | Scope | PRD screens | Status |
|---|---|---|---|
| 0. Foundation | Tokens, fonts, 3 languages, core rules, sample-data service, component library and in-app gallery, navigation shell, shared states, tests | | **Part A done** (rules, tokens, i18n, catalogue, service: 44 tests). Part B (app shell, components, gallery, preview pipeline) built, first preview pending |
| 1. Onboarding | Language, sign-in, 18+ consent, area, plant pick with locks, guide with fertiliser, reminders, first-snap intro | S01 to S08 | Not started |
| 2. Camera and check-in | Live camera with ghost outline, result states, offline queue (needs a development build) | S30, S31, S55 | Not started |
| 3. My Garden | Garden, start a plant, plant hub with Feeding plan, Plant Doctor, harvest, crop failed, move, freezes and pause | S19 to S26 | Not started |
| 4. Watch | Today's Sprouts, following, nearby, discover, grower and plant pages, cheers, predictions, compare, reveal | S09 to S18 | Not started |
| 5. Community and account | Polls, share, profile, boards, credits, inbox, settings, privacy, help, legal, update, Sprout+, insights, partners | S34 to S57 | Not started |
| 6. Backend | Supabase (Mumbai): OTP, rules, functions, R2 media, notifications, scheduled jobs | | Not started |
| 7. Admin website | 19 modules incl. Cost monitor and Partners. React + Tailwind + shadcn/ui; at setup add the shadcn MCP (`npx shadcn@latest mcp init --client claude`) and use the shadcn skill | | Not started |
| 8. Hardening and release | Security pass, load test, Play closed test (12 testers, 14 days), copy Staging to Production | | Not started |

## Done checklist (every screen, every phase)

- [ ] Matches the PRD section and the wireframe screen; differences written in decisions.md
- [ ] States: default, loading, empty, error with retry, offline, permission denied (where relevant), account paused
- [ ] Long text, Large text, Tamil and Kannada without clipping
- [ ] Lite mode and reduce motion: no animation, same information
- [ ] PRD section 16 edge cases for this screen handled (listed in the phase notes)
- [ ] Location never shown finer than city and distance band
- [ ] Touch targets 44 dp or more, screen-reader labels on every control
- [ ] Rules covered by tests; `npm test` and `npm run typecheck` pass
- [ ] Previewed on a real Android phone
