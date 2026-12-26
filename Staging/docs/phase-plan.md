# Build plan

Order agreed with the founder: real sample data first (Phases 1 to 5), backend in Phase 6.
Each phase ends with a phone preview; we refine, then move on.

| Phase | Scope | PRD screens | Status |
|---|---|---|---|
| 0. Foundation | Tokens, fonts, 3 languages, core rules, sample-data service, component library and in-app gallery, navigation shell, shared states, tests | | Done (Home, Watch and Grow next previews live; architecture in `architecture.md`) |
| 1. Onboarding | Language, sign-in, 18+ consent, area, plant pick with locks, guide with fertiliser, reminders, first-snap intro | S01 to S08 | Not started |
| 2. Camera and check-in | Live camera with ghost outline, result states, offline queue (needs a development build) | S30, S31, S55 | Not started |
| 3. My Garden | Garden, start a plant, plant hub with Feeding plan, Plant Doctor, harvest, crop failed, move, freezes and pause | S19 to S26 | Not started |
| 4. Watch | Today's Sprouts, following, nearby, discover, grower and plant pages, cheers, predictions, compare, reveal | S09 to S18 | Not started |
| 5. Community and account | Polls, share, profile, boards, credits, inbox, settings, privacy, help, legal, update, Sprout+, insights, partners | S34 to S57 | Not started |
| 6. Backend | Supabase (Mumbai): OTP, rules, functions, R2 media, notifications, scheduled jobs | | Not started |
| 7. Admin website | 19 modules incl. Cost monitor and Partners. React + Tailwind + shadcn/ui; at setup add the shadcn MCP (`npx shadcn@latest mcp init --client claude`) and use the shadcn skill | | Not started |
| 8. Hardening and release | Security pass, load test, Play closed test (12 testers, 14 days), copy Staging to Production | | Not started |

## Build parts (one "Continue" each)

Each part is small enough to finish, test and preview on the phone in one go. After every part: tests and
typecheck pass, the smoke run is green, the build is on Expo branch `staging`, and the part is ticked here.
MVP screens follow the wireframe (S-numbers); Phase 2 board items (memory tree, calendar, On this day, SOS,
rescue, quests, Learning Hub, Ask a farmer, recap, games, widget) come after the MVP.

| # | Part | PRD | Screens | Status |
|---|---|---|---|---|
| 1 | Architecture base: full service contract and sample data for every MVP area, onboarding rules, tests, architecture doc | 17 | | Done |
| 2 | Session and first-launch gate; Language and Sign in with OTP (resend, wrong code, expired, locked) | 3.1, 14.3, 16.1 | S01, S02 || Done |
| 3 | Age gate and consents (separate toggles, camera needed only to grow); nickname | 2.4, 15.3 | S03 || Done |
| 4 | Area: GPS or pincode, browse-only path, privacy note | 3.1, 13, 15.7, 16.2 | S04 || Done |
| 5 | What will you grow? 10 plants, pick 1 or 2, locked sheet, Just watching | 3.1, 4.1, 4.3 | S05 || Done |
| 6 | Plant guide: setup, water, light, watch-outs, fertiliser choice, What you need, Start today or Already growing | 3.2, 4.2, 4.4, 22.7 | S06 || Done |
| 7 | Reminder time, first-snap intro, watcher landing with suggested growers; returning-user routing | 3.3, 3.4, 9.1 | S07, S08 || Done |
| 8 | Camera: live preview, ghost outline, permission and low-light states, stage tap | 5.1, 13, 16.3 | S30 | Done |
| 9 | Check-in results (pass, soft pass, review, retake, queued) with streak, XP and milestones; offline queue | 5.1, 5.2, 5.3, 16.3, 16.4 | S31, S55 | Done |
| 10 | Garden home wired to live state (due, done, at risk, paused, ready to harvest) | 11, 5.2 | S19 | Done |
| 11 | Plant hub: day timeline, today's task, Feeding plan (mark as fed, switch) | 4.4, 11 | S21 | Done |
| 12 | Plant Doctor: symptom picker with fixes | 5.5, 16.5 | S22 | Done |
| 12a | Plant insights strip and sheets: market price with trend (Agmarknet), weather care (IMD), pests and problems (TNAU), home-made inputs, one sponsored fertiliser card | 4.5 | S21, S58 | Done |
| 13 | Harvest flow, How I used it, glow-up and share | 5.4, 7.10, 7.11 | S23, S40 | Done |
| 14 | Crop failed (kind, Brave Sower, 48-hour restart) and Move my plant (2 moves) | 5.5, 16.2 | S24, S25 | Done |
| 15 | Pause for travel and Streak Freezes | 2.4, 5.2 | S26 | Done |
| 16 | Grow next wired to slots, unlocks, credits and Sprout+ locked sheet | 4.3, 10.2, 22.8 | S20 | Done (also S56 plans with every subscription state) |
| 17 | Today's Sprouts player: 30-second auto-advance, pause, swipe, data-saver stills | 6.1 | S09 | Done |
| 18 | Feed extras: plant fact of the day, weather stakes, impact counter, cold start | 6.7, 6.9, 6.10 | S09 | Done |
| 19 | Grower profile: follow or request, intro story, Wall of cheers, report and block | 6.2, 6.3, 7.9, 16.6 | S13 | Done |
| 20 | Plant page: daily voice, day list, Grow this too | 6.6, 6.8 | S14 | Done |
| 21 | Cheers wired to the service; predictions sheet (3 a day) | 6.3, 7.1 | S15, S16 | Done |
| 22 | Day compare slider and Harvest reveal with prediction score | 6.5, 7.2 | S17, S18 | Done (reveal notification lands with the Inbox, Part 27) |
| 23 | Following with requests, Nearby bands, Discover by plant, stage and language | 6.1, 6.2 | S10 to S12 | Done |
| 24 | Profile: both streaks, level, badges, impact | 6.4, 10.1 | S46 | Done |
| 25 | Leaderboards: scopes, ties, Rising Stars, Hall of Fame, opt-out | 10.3 | S47 | Done |
| 26 | Credits wallet: ledger, spend, freeze gift rules | 10.2, 16.8 | S48 | Done |
| 27 | Inbox (digest items) and notification settings | 9 | S49 | Done |
| 27a | Grower chat: requests, 200-character messages, quick-question chips, struggle tags, attach today's snap, That helped, block and report, 30-day deletion | 7.13 | S59, S60 | |
| 28 | Settings, privacy modes, download data, delete account (7-day grace) | 15.4, 16.1 | S50, S51 | Done (delete account and log out came early with 28a) |
| 28a | Founder additions: feedback (suggest a feature, report a problem, offline outbox), log out, delete account, the rank reveal on Ranks | 28a | S46, S47 | Done; the admin inbox for feedback comes with Phase 7 |
| 29 | Help, legal, forced update and maintenance screens | 20.5, 21 | S52 to S54 | Done |
| 29a | Founder addition: send a snap to followers, received snaps, cheer back | 7.14 | S61, S62 | Done |
| 30 | Polls and Notify me | 7.6 | S34 | Done |
| 31 | Sprout+ plans (all subscription states) and My insights | 22.8 | S56, S57 | Done. Google Play Billing itself waits for the dev build (Expo Go cannot load it) |
| 32 | Play tab: water-splash mini game and Phase 2 teasers | 8 | S41, S42 | Done |
| 33 | PRD 16 edge-case sweep, accessibility, Tamil and Kannada review, performance pass | 16, 18 | all | Done (matrix in `edge-cases.md`; native-speaker review and device profiling still to do) |

Between Parts 21 and 22: the app shell (round top bar, collapsing large titles, grouped lists, side drawer) for
every tab, pushed page and sheet. Done; see decisions.md.

### Phase 2 features and the admin website, before the backend (founder, 23 Dec 2026)

The backend comes last. Until then, every remaining app feature and the admin website are built on sample data
with their rules in `packages/shared`, the same way as Parts 1 to 33.

| # | Part | PRD | Screens | Status |
|---|---|---|---|---|
| 34 | Search: plants, growers and guides from the Garden and Watch search | 6.2, 4 | S10 | Done |
| 35 | Plant SOS and the Plant Medic board; finish save-the-streak rescue (opt-in, Rescue Hero) | 7.3, 7.4 | | Done |
| 36 | Grower chat: Messages in Inbox, chat requests, quick questions, struggle tags, masking, limits | 7.13 | S49, S60 | Built |
| 37 | Learning Hub and Ask a farmer: categories, videos (links in Lite), saved, questions and upvotes | 7.8 | | Built |
| 37a | Plant page redesign: illustration hero on a podium, four numbers, snap thumbnails, today's card (week, care, snap or send, who got today's snap), aligned insights, new day by day; same hero on someone's plant page; illustration on garden cards and plant rows | 4.4, 11, 7.14 | S21, S14 | Built |
| 38 | Festival quests: quest card, steps, seasonal unlock, badge and quest board | 7.7 | | |
| 39 | Weekly recap, Sprout Cinema, On this day, shareable watcher cards | 7.5, 7.10, 7.12 | | |
| 40 | Memory tree, calendar and list view of every crop | 11 | | |
| 41 | Spot the Difference | 8.1 | | |
| 42 | Virtual Garden | 8.2 | | |
| 43 | Seed Merge | 8.3 | | |
| 44 | Home-screen widget data and settings (the widget itself needs a development build) | 6.11 | | |
| 45 | Admin website on sample data: shell, sign-in, dashboard | 12 | | |
| 46 | Admin: users, moderation queue, reports and takedowns | 12.2 | | |
| 47 | Admin: content (plants, guides, polls, quests, Learning Hub, games) | 12.2 | | |
| 48 | Admin: rewards, credits, leaderboards, partners, Sprout+, cost monitor, settings and kill switches | 12.2 | | |

**Backlog (founder's list, later):**

- Revamp the whole onboarding as a to-do list (bucket list) experience.
- Per-plant illustrations to replace the stand-in sprout (add each to `ART_BY_PLANT`).

After part 48: Phase 6 backend (Supabase, R2, OTP, push), then Phase 8 hardening and release, each broken into
parts the same way.

## Done checklist (every screen, every phase)

- [ ] Matches the PRD section and the wireframe screen; differences written in decisions.md
- [ ] States: default, loading, empty, error with retry, offline, permission denied (where relevant), account paused
- [ ] Long text, Large text, Tamil and Kannada without clipping
- [ ] Lite mode and reduce motion: no animation, same information
- [ ] PRD section 16 edge cases for this screen handled (listed in the phase notes)
- [ ] Location never shown finer than city and distance band
- [ ] Touch targets 44 dp or more, screen-reader labels on every control
- [ ] Rules covered by tests; `npm test` and `npm run typecheck` pass
- [ ] Meets the security, scale and reliability bar (`docs/security-scale.md`, PRD 14.9): server decides, validate twice, idempotent writes, nothing hangs, no secrets
- [ ] Previewed on a real Android phone
