# Features

One folder per product area: screen sections, hooks and copy that belong to that area only.
Routes in `app/` stay thin and compose these. Shared visuals go in `src/ui`; rules go in `@nel/shared`.

- `onboarding/`  S01 to S08: language, sign in, consent, area, plant pick, guide, reminders, first snap
- `checkin/`     S30, S31, S55: camera, results, offline queue
- `garden/`      S19 to S26: garden, plant hub, Plant Doctor, harvest, crop failed, move, pause and freezes
- `watch/`       S09 to S18: feed, Today's Sprouts, grower and plant pages, cheers, predictions, compare, reveal
- `community/`   S34, S40: polls, sharing
- `account/`     S46, S49 to S54: profile, inbox, settings, privacy, help, legal, update
- `rewards/`     S47, S48, S56, S57: boards, credits, Sprout+, insights
- `play/`        S41: Play tab
