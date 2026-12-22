# PRD 16 edge cases: where each one is handled

Part 33 sweep (22 Dec 2026). **App** = handled in the app and its rules today (sample data). **Part 33** = added
in this sweep. **Phase 6/7/8** = needs the real backend, the admin console or release work; the app side is ready
where noted. Rules live in `packages/shared` with tests; `tests/edgeCases.test.ts` covers the Part 33 additions.

## 16.1 Accounts and sign-in

| Case | Status | Where |
|---|---|---|
| OTP does not arrive: resend after 30 s, Google fallback, second SMS provider | App (resend, wrong, expired, locked); Phase 6 (Google sign-in, SMS failover) | `onboarding/otp.tsx`, `domain/onboarding.ts` |
| Recycled numbers: extra check after 90 days, notice to old device | Phase 6 | |
| Shared phones, dual SIM, number change | Phase 6 (change-number flow, device caps on rewards) | |
| Multiple accounts per person | Phase 6 (device-cluster limits) | |
| Under-18 with a false birth date | App (age gate, too-young page); Phase 7 (review and removal) | `onboarding/about.tsx` |
| Deletion mid-streak: confirm, 7-day grace, credits forfeited | App | `delete-account.tsx`, `DELETE_GRACE_DAYS` |
| New phone or reinstall: OTP restores the garden | Phase 6 | |

## 16.2 Location and privacy

| Case | Status | Where |
|---|---|---|
| GPS denied, approximate, indoor drift, airplane mode | App (pincode or city entry, browse-only path) | `onboarding/area.tsx` |
| Moving house, office, hostel, travel | App (Move my plant, twice per crop, 7 days apart; pause) | `move/[id].tsx`, `canMove` |
| VPN, mock location, emulator | Phase 6 (trust score, no automatic ban) | `trustScore` ready |
| Tall buildings and societies | App (only city and distance band shown; society boards opt-in) | `bandFor`, `boards.ts` |
| City boundary users | App (nearest hub label, changeable) | `place.ts` |
| A follower trying to find someone | App (no exact distance, block and report, private mode); Phase 6 (rate limits) | |
| Photos showing a nameplate or landmark | **Part 33**: a check line before sharing a card or sending a snap | `share.privacy`, `sn.privacy` |
| Requests from authorities | Phase 8 (process, logged) | |

## 16.3 Camera and capture

| Case | Status | Where |
|---|---|---|
| Low light, backlight, blur, no plant, many plants, odd angles | App (guidance and retake) | `capture.ts` |
| Camera permission denied or revoked | App (explanation, settings path, watching still works) | `PermissionState` |
| Camera busy, killed mid-capture, storage full, low battery | App (clear message, queued snap survives) | `cam.saveFailed`, queue |
| Clip fails, photo works | App (soft flag) | `CaptureMeta.clipOk` |
| Low-end phones | App (Lite mode) | |
| Offline queue grows or corrupts | App (cap with warning, private storage) | `QUEUE_CAP`, `QUEUE_WARN` |
| Slow 4G | App (data saver, wifi-only); Phase 6 (chunked uploads) | |
| Day 1 and 2 show nothing yet | App (relaxed detection) | `relaxedDetection` |
| Plants that are not green | App (colour profile per plant) | `colorProfile` |
| Glare, transparent containers | App (tips, soft flag) | |

## 16.4 Streak and time

| Case | Status | Where |
|---|---|---|
| Midnight edge | App (server session, grace minutes, IST day) | `SESSION_MINUTES`, `time.ts` |
| Offline at day end | App (counts if synced within 12 hours) | `OFFLINE_LIMIT_HOURS`, `acceptQueuedSnap` |
| Travelling abroad | App (IST label and local midnight on Garden; pause) | `garden.ist`, `deviceOnIst` |
| Several plants, one checked; 3 days unchecked; 72-hour warning | App | `NEEDS_HELP_DAYS`, `ARCHIVE_DAYS` |
| Freezes: one a day, no stacking; gifted Freeze refunded if not needed | App | `FREEZE_CAP`, `canGiftFreeze` |
| After harvest with no active plant: rest up to 3 days | **Part 33**: rule and Garden copy | `harvestRest`, `HARVEST_REST_DAYS` |
| Server outage | Phase 6 (queue; admin outage grace) | `protectedDays` in the streak engine |
| Double taps and retries | App (idempotency keys on every write) | |
| Back-dating | App (device clock ignored) | |

## 16.5 Plants and crops

| Case | Status | Where |
|---|---|---|
| Root hairs versus mold | App (Plant Doctor asks, never auto-fails) | `doctor.ts` |
| Seeds that never sprout | App (no-penalty restart within 48 h); Phase 7 (batch note) | `failure.ts` |
| Harvest early or late | App (from the earliest harvest day) | `harvestGate` |
| Wrong plant or stage | **Part 33**: swap the plant once within 48 hours (streak and XP stay); stage tap already editable | `canChangePlant`, `SwapPlantSheet` |
| Out-of-season planting | **Part 33**: a calm note in the guide, never a block (draft data for expert review) | `seasonNote` |
| Heat waves, cyclones, floods | **Part 33**: regional weather pause in app status, Garden banner, streak protected | `activeWeatherPause`; Phase 7 console switch |
| Food safety | App (wash, never eat mouldy, no claims) | `lg.safety`, guides |
| Pets and children | App (feeding safety notes) | `hub.feed.safety.*` |

## 16.6 Watchers and social

| Case | Status | Where |
|---|---|---|
| Cheer spam, brigading | App (daily caps); Phase 6 (throttling, auto-hide) | `checkCheer` |
| Fake accounts cheering each other | Phase 6 (collusion detection) | |
| Followers-only growers and SOS | App | |
| Blocked users | App (hidden both ways) | |
| Prediction disputes | App (vitality decides; void keeps participation) | `resolvePrediction`, `guess.void` |
| Plant deleted before a reveal | App (neutral message) | `hub.gone` |
| Dormant growers | Phase 6 (digest builder skips them) | `planDigest` |
| Cold start | App (3-cheer target scales to posts available) | `watcherProgress` |
| Several watchers gift a Freeze | App (first applies, rest refunded) | |
| Language mismatch | App (templates translated; user text as written) | |

## 16.7 Notifications

| Case | Status | Where |
|---|---|---|
| DND, revoked permission, expired tokens | App (inbox fallback, permission banner); Phase 6 (token refresh) | |
| Changed time, empty digest | **Part 33**: a new time starts tomorrow; empty digests send nothing | `nextDigest(…, changedOn)`, `planDigest` |
| Battery managers | App (how-to guide, local care reminder) | `nt.late` |
| Tapped while logged out | **Part 33**: the link waits; setup runs, then the link opens | `SignInGate`, `finishOnboarding` |

## 16.8 Rewards, credits and leaderboards

| Case | Status | Where |
|---|---|---|
| Double grants | App (idempotent keys); Phase 6 (nightly reconciliation) | |
| Fraud after credits were spent | App (negative balance blocks spending) | `canSpend` |
| Month boundary | **Part 33**: last month settles 6 hours, shown on Ranks | `boardSettling` |
| Ties | App (harvests, streak, earlier check-in) | `progression.ts` |
| Winner ineligible, unresponsive, undeliverable | Phase 7 | `rewardEligible` |
| Suspicious score spikes | Phase 6 (auto-hold) | |
| Tiny groups | **Part 33**: society and college boards open at 5 people | `BOARD_MIN_PEOPLE` |
| Account deleted while a winner | Phase 7 | |

## 16.9 to 16.12

| Case | Status | Where |
|---|---|---|
| Offensive photos, takedowns, backlog, false reports | App (live capture only, report flows); Phase 7 (auto-hide, takedown) | |
| Broken embedded videos, live Q&A | Phase 2 (Learning Hub) | |
| Low-end Android | App (Lite mode: no heavy animation or games) | |
| Accessibility | App (labels, font scaling, contrast, reduce motion; Part 33 audit) | `tests/a11y.test.ts`, smoke sweep |
| App update required | App (force and soft update) | `updateGate` |
| Offline scope | App (offline banners, queue); Phase 6 (cached guides, read-only feed) | |
| Deep links before install | Phase 8 (install referrer) | |
| Outages, quotas, maintenance | App (maintenance state, queue keeps snaps); Phase 6 (status, alerts) | `AppGate` |
| Weather API failure | App (stale data hidden, stakes skipped) | `feedExtras.ts` |
| Self-harm reports | App (helpline note on report) | `report.help*` |

## 16.13 Fertiliser and subscription

All handled in the app (Parts 6, 11, 12a and 31): why none is needed, switch mid-cycle, Doctor links, expert-only
feeding, hidden partner products, pending and declined payments, restore, refund, subscription ending mid-plant,
billing unavailable. Price-change notices are Phase 8 (Google Play).
