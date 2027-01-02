# Decisions

## Design direction: "a calm field journal" (agreed 13 Dec 2026)

Inspired by the founder's three references (photo-led field app, AquaCrop, monochrome field dashboard), extended for Nel.

- Colours (packages/shared/src/theme/tokens.ts, contrast-tested):
  pale beige page `#F4EFE6`, white cards, black `#111111` for main buttons and text,
  Magic Green `#2DBE6C` for streaks, success and the active state (always with black text),
  deep green `#147540` for green text (changed from `#17814A`, which failed AA on beige at 4.29:1),
  lime `#D6F36B` only for "today".
- Type: Fraunces (serif) for plant names and big numbers in English; Inter for text;
  Noto Sans Tamil and Noto Sans Kannada for those languages, with 25 percent taller lines.
- Shape: 24 px cards, pill buttons, soft low shadows, 8 px grid, 44 dp touch targets.
- Signature components: floating pill tab bar with a raised green Snap button, stat tile
  (big serif number, small unit, change chip), day scrubber, waveform bar chart, frosted card
  over a plant photo, black full-width main button, status pills.
- Motion: gentle springs; Lite mode and reduce motion switch every animation off.

## Product rules decided

- Leaderboard plant-type bonus counts only the 10 launch plants (paid unlocks add no points).
- No interruptive ads; labelled, dismissible partner suggestions only, after retention is proven.
- Sprout+ confirmed in principle; ₹49 a month or ₹399 a year and a 7-day trial are placeholders.
- Fertiliser: none for microgreens and sprouts; natural or artificial for Coriander, Palak, Keerai, Pudina;
  spring onion only after potting; locked plants set by the expert. All text is draft until expert sign-off.
- Streak bonus XP amounts on Days 5, 7 and 10 are DRAFT (PRD names the days, not the amounts).

## Tech

- Stack per the tech-stack doc: React Native + Expo + TypeScript, Supabase Free (Mumbai), Cloudflare, R2.
- Rules live in packages/shared as pure functions on server time (IST), tested with Node's test runner.
- UI kit: Phase 0 components are built on React Native StyleSheet driven by the shared tokens (src/ui),
  because nothing can be installed or run in the cloud workspace and every extra build plugin is a risk to the
  first green build. NativeWind with React Native Reusables (confirmed stack) can be layered on later without
  changing screens, since screens only use src/ui components. Decide once the preview pipeline is stable.
- Preview without a computer: GitHub Actions publishes an EAS Update (branch `staging`, project `nelorg/nel`)
  that opens in Expo Go. Expo SDK version = latest at build time, aligned with `expo install --fix`.
- Android package id `com.nelorg.nel` is a placeholder until the final name and domain are decided.

## Changes after the first phone review (14 Dec 2026)

- Tab bar: minimal white floating pill with icon over label for all five tabs (Watch, Garden, Snap, Play, Profile).
  A soft green highlight glides to the selected tab with a gentle spring; Lite mode moves it instantly.
  Snap is a normal item with a green camera icon (no raised button). Replaces the dark pill.
- Sample profile name is Suresh.
- Tab navigation uses expo-router's `router`, not the navigator's `navigation` prop (undefined in SDK 58; it crashed every tab tap).
- Home follows the founder's monochrome dashboard reference: search pill and avatar, a summary card with one
  big number and a metrics row, a "Today" list card with photo rows and one black main button, and a
  two-column grid of plant photo tiles. Photos are the only strong colour; green marks only selection and success.
- Type: Plus Jakarta Sans (geometric sans) replaces Fraunces and Inter for Latin text, with tighter tracking on
  headings and numbers. Page background lightened to #F1EFEA.

## Home as an explore pager (14 Dec 2026, from the founder's screen recording)

- Home now follows the founder's screen recording: a fixed header (search pill, three category tabs with
  icon over label, a "New" badge and a 2 px black underline) over pages that swipe sideways.
  Pages: My garden (growing now, streak nudge, growers nearby), Grow next (plants to start, plants that unlock),
  Care (feeding, freezes, pause, privacy, Sprout+), each ending in a "coming soon" card where it fits.
- Only the layout and motion come from the recording. Icons, colours, words and photos are Nel's own;
  no third-party brand assets.
- The underline is driven by the pager's scroll position on the native thread, so it follows the finger.
  Labels switch bold only when the page changes. Lite mode jumps between pages without animation.
- Cards in this pattern use 16 px corners with continuous curves. Shadows are now CSS box-shadow tokens.
- The previous summary card and photo-tile grid stay in `src/ui/Dashboard.tsx` for the Profile and plant hub screens.
- Skills from Expo and Callstack (MIT) are copied into `.claude/skills` and guide UI, animation and performance work.

## Icons and reference libraries (14 Dec 2026)

- Icons switch from Ionicons to Google's Material Symbols Rounded (Apache 2.0) at a light weight (300),
  outline for inactive and filled for active. Only the icons in `assets/icons/icon-map.json` ship, as two
  small fonts (about 16 KB each) built by `scripts/build-icons.py`. Icon names in code stay the same.
- gluestack-ui, React Native Reusables and Untitled UI React (all MIT) are copied into `reference/` as
  read-only source. We rebuild their patterns in `src/ui` on Nel tokens instead of installing them, because
  they need NativeWind and their own theme. Appetite UI is paid and Untitled UI PRO is commercial: not used.

## Watch revamp: flat and minimal (14 Dec 2026)

- Watch follows PRD 6.1 to 6.4 in a flat style: no cards and no shadows anywhere on the screen. Posts sit on the
  page, separated by hairlines; photos carry the colour.
- Header: title, a find-growers button, and today's watcher-streak progress (cheer 3 different growers, PRD 6.4).
- Text tabs (Today, Following, Nearby, Discover) with the same sliding underline and swipe pager as Home.
- Today starts with round "Today's Sprouts" bubbles (green ring = not watched yet). Discover has plant-type chips.
- Each post: grower, city and distance band, Live badge with IST server time, photo with Day N, the four preset
  sticker cheers (Mist it, Crisp, Sunshine, Sprout power), Guess harvest, the plant's daily voice, a thin harvest
  progress line and Grow this too.
- Cheer rules reuse `checkCheer` (one per grower per day, 30 a day) and new tested helpers in `domain/watch.ts`
  (watcher progress, own-post check, IST clock). Cheers are kept on the screen until the cheer API exists.

## Home simplified (14 Dec 2026)

- The three home category tabs are gone. Home is one scrolling page: search, then a My garden / Care toggle
  (a white bubble that glides between the two) above the content.
- Grow next is now a deep-dive page (`app/grow-next.tsx`) opened from the "Growing now" section header, the
  Start a plant card and the empty-garden button. It has a normal back button.
- The category pager stays in `src/ui/Explore.tsx` and is still used by Watch.

## Part 2: first launch, language and sign-in (14 Dec 2026)

- First launch is gated: the app opens on Choose your language until onboarding is finished, and the tab routes
  redirect there too, so a deep link or a reopened app never skips it. Progress resumes where it was left.
- Language, Large text and Lite mode are saved on the phone (AsyncStorage). The phone number and code request are
  kept in memory only, never saved. Tokens will go to the secure store in Phase 6.
- The progress bar always shows all 7 steps of flow F1; steps not built yet are skipped for now (Parts 3 to 7).
- Sign-in: +91 numbers only; the code screen shows a masked number, autofills from SMS, submits itself, counts
  wrong tries down from 5, locks after 5, and unlocks Resend after 30 seconds. Sample codes: 123456 signs in,
  000000 is expired. Google sign-in with a pilot invite code is shown but opens with the pilot (Phase 6).
- New flat flow layout (`FlowScreen`): back button, step bar, big title, main action pinned above the keyboard.
- Preview controls has Restart first launch.

## Part 3: about you and permissions (14 Dec 2026)

- Step 3 is two short screens instead of one long one: About you (date of birth, nickname, Terms) and
  What may Nel use? (four separate switches plus photo sharing). Nothing is pre-ticked (PRD 15.3).
- Date of birth is typed as DD / MM / YYYY, checked against IST today, and kept in memory only. Under 18 goes to a
  kind stop screen with "I typed the wrong date"; no account is created.
- Camera is tagged "Needed to grow". With it off the person becomes a watcher and lands on Watch; turning it on
  later starts growing. The phone's own permission prompts appear when a feature first needs them, not here.
- "Let watchers see my plant photos" off means a private garden; on means public. Changeable later.
- A plain-words summary of the Terms and Privacy Policy opens in a sheet; the full documents go on the website
  before launch (Part 29).
- First launch now ends on a Finish step that sends all answers in one call and retries on failure.

## Part 4: area (14 Dec 2026)

- Three ways to set an area, all ending in a city label only: approximate location, a pincode, or a quick pick of
  a pilot city (Bengaluru, Chennai, Coimbatore, Mysuru, Madurai). Skipping asks once, then makes a browse-only
  account (no Nearby, no local boards), changeable later in Settings.
- Location is turned into a hub on the phone (`areaForCoords`: nearest of 10 pilot hubs within 60 km, else the
  state, else "outside the pilot"). The coordinate is dropped right there; in Phases 1 to 5 it is never stored
  or sent. Phase 6 adds the 200 m anchor cell for check-in matching, on the server, never shown.
- Pincodes are mapped the same way and not saved after first launch; only the city label is kept.
- Tapping "Use my approximate location" counts as turning Location on, even if it was off in step 3.
- Places outside Karnataka and Tamil Nadu can still join; a note explains local boards open later.
- expo-location is added (included in Expo Go), with a plain-language Android and iOS permission text.

## Part 5: what will you grow? (14 Dec 2026)

- The 10 launch plants in a two-column grid with photo, name in the chosen language, catchy line (translated
  drafts) and days to harvest. Pick 1 or 2 (the starting slots); a third pick is refused with a kind toast.
- The 8 locked plants are shown dimmed below with how they unlock (XP or harvests), the early-unlock credit
  price and that Sprout+ members can grow them now. No prices for Sprout+ yet.
- With the camera off, tiles are disabled and a card offers "Turn on camera"; "I only want to watch for now"
  always works and lands on Watch.
- A new account now starts with an empty garden; the picked plants start on Day 1 when first launch finishes.
  Preview controls > Reset sample data still brings back the richer sample garden for previews.
- Garden nudge says "Take your first snap today to start your streak" when the streak is 0.
- React, React Native and AsyncStorage are pinned to the SDK 58 versions so CI stops re-resolving them.

## Part 6: plant guide (14 Dec 2026)

- One guide per picked plant ("Plant 1 of 2"): photo, days to harvest, setup, water, light, watch-outs and
  harvest from the PRD catalogue, marked as a draft for the farming expert. In Tamil and Kannada the care steps
  stay in English with a note, because agronomy instructions should be translated after the expert review,
  not before.
- Feeding (PRD 4.4): microgreens and sprouts show "No fertiliser needed" with the reason; spring onion explains
  the choice comes after moving to soil; coriander, palak, keerai and pudina offer Natural, Artificial or Decide
  later (Decide later is preselected, never forced). The choice never affects streak, XP or rank.
- What you need: a per-plant checklist that can be shared (system share sheet, WhatsApp included).
- Partner suggestions are not shown: they stay behind a feature flag until after the pilot (PRD 22.7).
- When did you start: Starting today, or Already growing with a days-ago stepper or a "how it looks" stage pick;
  the screen shows the resulting Day N and that the streak still starts at Day 1 with today's snap.
- New shared helpers `whatYouNeed` and `feedingNote`, with tests; new UI pieces DetailRows, FlowSection, Stepper.

## Part 7: reminders, first snap, watcher landing, returning users (14 Dec 2026)

- Reminders (S07): one daily time from simple chips (7 to 10 am marked Double XP for growers), quiet hours
  (10 pm to 6 am by default, or 9 pm to 7 am, or 11 pm to 6 am). Times inside quiet hours are struck through
  and cannot be picked; changing quiet hours moves the reminder out of them. Care reminders and the daily
  digest default on, the evening misting reminder defaults off (PRD 9.1). Watchers only set their digest.
  With notifications off, a note says reminders wait in the inbox. The phone's notification prompt is asked
  after the first successful snap, not here (PRD 9.3).
- First snap (S08): shown once to growers after first launch, with the plant's Day N, the four rules (live
  camera only, same spot with the ghost outline, area checked privately, snap before 11:59 pm), Open camera or
  "I will do it later today".
- New accounts follow nobody. Until they follow someone, Today on Watch shows "Growers to follow", sorted by
  language and then city, each with a Follow button (followers-only growers get a request). Watchers also see
  "Want your own? Grow this too", which opens Grow next.
- Returning users (PRD 3.4): the app opens on the camera when a snap is due (Garden underneath), otherwise on
  Today's Sprouts in Watch. If the garden cannot load, it opens on Garden, which shows its own state.
- `inQuietHours`, `checkReminderTime(time, quiet)`, `inMorningWindow` and `formatClock` are shared and tested;
  the service rejects reminder times inside the person's quiet hours.

## Part 8: camera, quick checks and the stage tap (14 Dec 2026)

- S30 uses `expo-camera` (included in Expo Go, so it runs on the phone preview today). Live camera only: there
  is no gallery or file picker anywhere in the app. No shutter sound, no EXIF, so no GPS rides along in a photo.
- Hold to capture (PRD 5.1): holding the shutter 3 seconds takes three frames, at 0 s, 1.5 s and 3 s; the last is
  the full photo. Expo Go cannot record a clip and take a still at the same time reliably, so in Staging the three
  frames stand in for the 3-second clip and carry the motion check. A development build can switch to a real
  clip inside `features/checkin/capture.ts` without touching the screen. Letting go early cancels with "Hold the
  button for the full 3 seconds". Screen readers cannot hold, so their activate action runs the full 3 seconds.
- Quick checks on the phone (`@nel/shared` capture.ts, tested): frames are shrunk to 48 px (32 px in Lite mode)
  and checked for light, backlight, focus, plant colour (per plant: moong is pale, radish and keerai are red),
  glare, motion between frames and the match with yesterday's snap. Too dark, too blurry or no plant visible
  open a retake sheet with one plain fix and "Send anyway"; everything else is advice and never blocks
  (PRD 13.1: kind to honest users). Days 1 and 2 never ask for a plant to be visible (seeds not up yet).
  The server re-checks everything and decides; the phone only guides. The focus check at 48 px only catches
  strong blur; thresholds are starting values for the pilot.
- The first snap of a plant is the Day-1 anchor: a dashed frame and "step back so the whole tray fits".
  From the next day, yesterday's snap shows faintly over the live picture (Outline toggle).
- Each camera opening gets a capture session from the server (10 minutes). An expired or unknown session is
  refused ("Take the snap again"). Every new capture has its own idempotency key, so a network retry never
  counts twice and a retake is never answered with the old result.
- Location at check-in: only checked if location was allowed earlier; the camera never asks. The fix is dropped
  on the phone. With the real service it goes over TLS to be compared with the plant's coarse anchor cell
  (PRD 13.2). Location turned off still counts as a pass, with fewer perks (changed in Part 9).
- Offline (preview scenario): the camera opens with the same day's last session and the snap is accepted as
  queued for 12 hours. The real queue screen and syncing come in Part 9.
- States: loading, nothing to snap (start a plant), all snapped today, camera permission (ask, or denied with
  Settings on the phone and browser instructions on web), camera failed to start (try again), offline,
  paused account (from the service), several plants due (plant switcher, at-risk plants first).
- S31 base: pass, soft pass, review, retake and queued all have a screen, with Retake, "Snap <plant> next" and
  Done. The optional Stage tap (Sprouted, First leaves, Ready) shows after a counted snap, can be changed the
  same day, and suggests the usual stage for that day without preselecting it. Part 9 adds milestones,
  sharing and the offline queue.
- The camera is the one dark surface in the app. New tokens: cameraBg, onCamera, onCameraMuted, cameraControl,
  cameraScrim. New UI pieces: CameraButton, CameraPill, CameraNote, GhostLayer, GuideFrame, ShutterButton,
  CameraBusy (all in the component gallery). Empty and error state actions are now centred.
- The hold fill uses React Native's Animated on the native driver (transform only, linear 3 s), not Reanimated:
  it is timer-driven, not finger-driven, so it stays off the JS thread without a new dependency. With Reduce
  Motion on, only the countdown text changes.
- The web smoke test feeds Chrome a looping clip of real microgreens (scripts/fixtures/tray.mjpeg, from the
  Unsplash sample photo) as its camera, then snaps two plants end to end.

## Part 9: results, milestones, offline queue, notification ask (14 Dec 2026)

- Pass, soft pass and review come from a layered trust score in `@nel/shared` (PRD 13.3, tested): 70+ pass,
  40 to 69 soft pass, under 40 review. Weak layers cost points: weak outline match, no clip, a still clip, glare,
  weak location, checks skipped, sent from the queue. One weak layer still counts; several together go to
  review ("your streak is on hold, not lost"). Location turned off is fewer perks, not a flag, so people who
  keep location off are not told "soft pass" every day. Users never see the number.
- Result screen (S31): the plant's daily voice (a small rule-based caption library in three languages; Part 20
  grows it to 8 variants a stage), the streak and a plain list of what the XP was for (snap, Morning Window
  double, streak bonus, milestone XP, credits). Review, queued and retake each have their own badge and actions.
- Milestones (PRD 5.3): First sprout (once per plant, +25 XP and a badge), Day 5 streak, Week Warrior (badge and
  10 credits), First true leaves (from the stage tap, the first time), Harvest window. Each shows a badge, a
  tip and "your watchers get a nudge to cheer". The badge settles in once with a spring; Lite mode and Reduce
  Motion skip it. Only one milestone per snap, the biggest.
- Notification ask (PRD 9.3): after the first counted snap, never at install and never for a snap sent late
  from the queue; only if notifications were allowed in the consent step. "Turn on reminders" asks the phone
  and schedules the one daily reminder on the phone (works offline), converted from IST to the phone's time
  zone. "Not now" asks again on a later day. Denied: reminders wait in the inbox, with a note on how to turn
  them on. Uses expo-notifications (local notifications and permissions work in Expo Go; push arrives with
  the real service). The web preview uses the browser prompt and cannot schedule.
- Offline queue (S55): a snap taken offline is kept on the phone and never sent while offline. The camera opens
  offline with the same IST day's last session (kept on the phone). Each queued snap records how long after
  that session it was taken, on the monotonic clock; the server dates it as session time plus that, never by
  the device clock (PRD 13.2), counts it for that day if it arrives within 12 hours, and refuses times in the
  future. Snaps send by themselves when the app is online again or comes to the front, oldest first, one at a
  time, each with its own idempotency key; "Send now" tries straight away. Late snaps are marked too late (the
  plant still grows) and can be removed. Cap of 10 with a warning from 8. Plants already queued are not offered
  again by the camera. Garden shows "N snaps waiting to send".
- Storage: the queue lives in the app's private storage (sandboxed per app; Android encrypts app storage at rest
  on current phones). The PRD's "encrypted queue" with our own key needs expo-secure-store and a development
  build; noted for Phase 8 hardening. On web only the queue's text is saved, not the photo.
- The preview's Offline scenario stands in for the network; NetInfo replaces it with the real service.

## PRD addition: plant insights and grower chat (14 Dec 2026)

- PRD 4.5 (new): each plant hub gets four insight cards (market price, weather care, pests and problems,
  feeding) that open bottom sheets. Chosen over accordions: the hub stays short, today's task stays in view, one
  topic at a time, and it holds up at Large text. Sources: Agmarknet mandi prices via data.gov.in (city level,
  nightly job), IMD city forecast (Open-Meteo paid plan as fallback; its free API is non-commercial), TNAU and
  university extension pest guides, TNAU and Vikaspedia recipes (Panchagavya, neem kernel extract). Chemical
  doses are never shown for home-grown greens. Sponsored brand fertilisers: one labelled card, only matching the
  expert-approved product type, partners checked against the Fertiliser (Control) Order 1985.
- PRD 7.13 (new): private chat between growers of the same plant (mutual follow, or same city plus an accepted
  request). 200-character messages, quick-question chips, struggle tags, "attach today's snap" reuses the
  stored check-in photo (no new media), contact details masked, 30-day deletion. About 90 MB a month at
  10,000 active growers.
- Build parts added: 12a (plant insights) and 27a (grower chat).

## Part 10: garden live states (14 Dec 2026)

- Each plant's state is derived on the server from IST server time by `growState` in `@nel/shared` (tested):
  Day N from the start day; done today; paused (with the last paused day); at risk; or due.
- At risk = from 9 pm IST (3 hours before midnight, the same moment the rescue uses, PRD 7.3), the grower has a
  streak to lose and no counted snap on any plant today. A snap on another plant keeps the streak, so the
  others go back to "Snap today". The garden shows one amber banner with the time left; tapping it opens the
  camera on that plant.
- Slow crops (over 21 days, PRD 5.2): snapped yesterday means today is optional ("Optional today"), never at
  risk, and not counted as due.
- Unchecked plants (PRD 16.4): missed days skip paused days and start from the day the plant joined Nel, so a
  mid-cycle join is never "behind". From 3 days unchecked the card says "Needs help" and that it moves to
  history after 7 days (ARCHIVE_DAYS, a draft). Archiving itself comes with the plant hub and history parts.
- Harvest window: "Harvest window is open" from the plant's earliest harvest day (PRD 16.5); the harvest flow
  is Part 13.
- Order on the garden: at risk, needs help, due, harvest-ready, done, paused. The camera offers plants in the
  same order. "ready_to_harvest" is no longer a snap state; it is the harvestReady flag.
- Under the cards: "Plant slots: 2 of 2 used. Slot 3 opens at 1,000 XP or your first harvest." (PRD 2.4).
  Watchers with no plants get "You are watching only" with Start a plant.
- Growers outside India see "Your day ends at midnight IST (6:30 pm here)" (PRD 16.4).
- The garden refreshes every 5 minutes so 9 pm and midnight changes show without a pull.
- Sample data: the sample garden is re-anchored to today when the service starts (both plants last snapped
  yesterday), so it never drifts with the calendar.
- Preview controls has a Preview time (Now, 7:30 am, 9:30 pm IST) to see the Morning Window and at-risk states.

## Part 11: plant hub (14 Dec 2026)

- S21 opens from any plant card in Garden (the camera corner still snaps straight away). It shows the latest
  snap with Day N and stage, a status pill (snap today, done, at risk, optional, paused, harvested), "Harvest
  window is open" when it applies, and how many people watch it. A due plant has a Snap now button.
- Today's care comes from the PRD 4.1 guide text per plant and day (`careToday` in `@nel/shared`, tested): mist
  twice, keep covered then uncover (sunflower, radish), light from Day 3, rinse three times (moong), change the
  water (spring onion), water evenly (coriander, palak), pinch tips from Day 21 (pudina), and a harvest check from
  the earliest harvest day. Ticks are saved for the day and never touch the streak. Draft until expert review.
- Day by day: one dot per day from Day 1 to the expected last day (`timeline`, tested): counted, counted with a
  tip, being checked, missed, freeze, paused, today, coming up, and "before you added it" for a mid-cycle join.
  Tapping a day shows its snap, the plant's voice that day and the stage. Every dot says its state in words to
  screen readers.
- Feeding (PRD 4.4), five states (`feedingCard`, tested): not needed (microgreens, sprouts, with the reason);
  regrow in water ("I moved it to soil" opens the choice); set by the expert (unreleased plants); choose
  (Natural, Artificial, Decide later); and the plan. No feeding plan is signed off yet, so the plan never
  invents amounts or dates: it names product types, says "follow the product label; timing after expert
  review", shows too-little and too-much signs, safety notes and the last-fed date, with a Draft tag. Mark as
  fed and Switch option work; switching has no penalty. The service no longer makes up a "next feed" date.
- More for this plant: Plant Doctor, Harvest (disabled until the harvest window, saying which day it opens),
  Move my plant (moves left), Pause and freezes, and My crop failed. These open in Parts 12 to 15.
- The sample service now keeps a real snap history per plant, so the timeline and the hub match what was
  snapped; sample plants have their earlier days filled with the daily voice.
- New UI pieces: DayStrip, NavRows.

## Part 12: Plant Doctor (14 Dec 2026)

- S22 is a three-step decision tree (`doctor.ts` in `@nel/shared`, tested): what do you see, then one or two
  yes/no questions, then the likely cause and what to do. It opens from the plant hub (and from the "Needs
  help" banner there after 3 unchecked days).
- Symptoms depend on the plant and its day: the PRD's five areas (yellowing, stretching, fuzz, pests, wilting)
  plus not sprouting (only in the first days), sour sprouts (moong), slimy roots (spring onion), seed hulls
  (sunflower), leaf miner lines (palak), stem weevil (keerai), burnt tips (fed plants) and early flowering
  (coriander, palak). Short microgreen trays do not offer insect pests.
- 22 results, each with a level (nothing wrong, keep an eye, act now, throw it away), what it likely is, steps,
  "throw it away if" where food safety applies, next-time prevention and its source (TNAU or university
  extension pages where they exist; otherwise the PRD 4.1 guide text, marked draft). The root-hair check never
  fails a crop (PRD 16.5). Sour or slimy sprouts are always thrown away. No chemical sprays anywhere (tested).
- Advice text is English and draft until the agri expert signs it off, like the plant guides; the screen is
  translated and says so in Tamil and Kannada.
- "This helped" or "Still a problem": still a problem offers Ask a grower (Part 27a) and, where the result
  allows it, My crop failed with a no-penalty restart (Part 14).
- Each result is reported once per plant, day and answer (`reportProblem`, idempotent), with whether it helped.
  These reports feed "Struggles near you" (city level only) and the bad-seed-batch note for the admin.

## Glass bars: solid at the top, glass once content scrolls under them

- Every bar uses one piece (`src/ui/GlassChrome.tsx`): the floating tab bar, the stack header on every pushed
  screen (`GlassHeader`, headerTransparent so content scrolls under it), the Watch header (now floating over its
  pages) and the strip behind the status bar on screens without a header (Garden, Play, Profile).
- At the top of a page each bar is its solid self (the white pill, the page colour, the beige header band, or
  clear for the status strip). Once that page scrolls more than 4 px, the solid layer fades out (200 ms, ease-out,
  native driver) over the glass. Each screen keeps its own state (`state/chrome.ts`, keyed by path; Watch per page).
- Glass: Liquid Glass (expo-glass-effect) on iOS 26, the thin system material on older iOS, a CSS backdrop blur
  with a saturation lift on the web, and on Android 12+ a GPU blur of the screen's `GlassTarget` (Android blurs a
  named view). Android's intensity is divided by 4, so it runs at 100; the blur clips its own corners.
- The veil over the blur is 60% white, the thinnest that keeps black text AA over a black photo; grey text and
  icons inside a glass bar turn black (`textOnGlass`, via `OnGlassProvider`, read by Txt and Icon). The selected
  tab keeps its opaque green tint. Without a real blur (Android 11 and older, or before the target registers)
  the veil is 92%. Tested in foundation.test.ts.
- Reduce Transparency and Lite mode keep every bar solid; Reduce Motion swaps without the fade. The glass view is
  never faded itself (Liquid Glass stops rendering below opacity 1); the solid layer above it is.
- `useSystemFlag` never throws where a setting does not exist (the web has no Reduce Transparency).

## Part 12a: Plant insights (S58)

- Four cards under today's care on the plant page, in a 2 by 2 grid so all four lines are visible without a sideways
  scroll (the PRD's "row of four" read as one block). Each shows one line to act on today; a topic without data has no
  card. A tap opens a native form sheet at half height that drags to full (`app/insight/[id].tsx`), and the same
  sheets open from Plant Doctor ("Pests and problems for this plant") and the Feeding plan ("Home-made inputs").
- Rules are pure and tested in `domain/insights.ts`: Agmarknet commodity per plant (sunflower and moong hidden,
  microgreens labelled as the mature leaf or root); ₹/kg = modal per quintal / 100; this week's average against last
  week's, ±5% reads steady; no city report for 7 days falls back to the state average, then hides. Weather by plant
  group from the 4.5.3 table: above 35°C, humidity above 80% or a rain chance of 60% or more, and a night low below
  18°C (the PRD says "below 18°C"; the low is what slows sprouting, draft for the expert). Spring onion uses the
  leafy-pot row until the expert writes its own.
- Pests per plant from the 4.5.4 table, with sources; pudina waits for the expert, so its card is hidden. No chemical
  doses anywhere (a test fails on insecticide names); the sheet says to ask the KVK. "Struggles near you" counts Plant
  Doctor reports this week in the city, only with at least 5 growers of that plant there.
- Recipes only for plants that take feeding: Panchagavya at one tenth of TNAU's 10-litre batch, sprayed at 3%
  (Vikaspedia), and NSKE 5% at 50 g per litre (Vikaspedia's 5 kg per 100 litres), sprayed fresh after 3:30 pm. The
  home-scale numbers are ours and say so.
- The sponsored card (4.5.6, 22.7) sits in the Feeding sheet under the chosen option, only when the remote flag (a
  dev-panel switch in the preview) and the grower's "Show partner suggestions" are on, the product type matches the
  choice (organic for natural, NPK for artificial), FCO paperwork is on file, the partner is not hidden and the plant
  not marked "Not interested", at most one card a session and three days a week. Partners are sample ones, labelled.
- The preview serves sample data (`services/mock/insights.ts`): December-like wholesale ranges and city weather
  normals for the five pilot cities, with the gaps a real feed has. Every sheet says "Sample data for the preview".
  The live server fills the same shapes from Agmarknet nightly, the IMD city forecast every 3 hours and the admin's
  monthly TNAU notes; the phone never calls those sources.
- Offline, the last insights that loaded (kept per plant in private storage, 20 plants at most) stand in, with the
  date they were saved. Lite mode drops the 4-week line and keeps the numbers.
- New icon `storefront-outline` for Market price. `build-icons.py` now escapes the brackets in the font's name, which
  sparse checkout read as a pattern.

## Plant page: Feeding plan moves into the Feeding sheet; rare actions behind ⋯

- The Feeding plan (choose natural, artificial or later; the plan; Mark as fed; Switch; moved to soil) lives in the
  Feeding sheet (`features/feeding/FeedingPlan.tsx`), above the one sponsored card and the recipes. One place for
  feeding, and the partner slot sits next to the plan where intent is highest (PRD 4.5.6), instead of a ⋯ menu where
  it would rarely be seen.
- The Feeding card on the plant page is the nudge: a short line ("Natural · not fed yet", "Pick a plan") and a quiet
  green dot when there is something to do; Pests gets the dot when there is a monthly note or struggles nearby.
  Screen readers hear the full line and "Needs a look".
- Insight cards are lighter: title in small semibold, one short line in small muted text (the full line stays for
  screen readers and in the sheet).
- Rare actions (Move my plant, Pause, My crop failed) sit in the header's ⋯ menu (a bottom sheet). Plant Doctor and
  Harvest stay on the page; when the plant is ready, a Harvest banner shows near the top.
- Insight sheets keep the title and close button fixed; a hairline appears once content scrolls under them.
- Spacing: `DetailRows bare` for rows inside a card (no double panel and padding); cards inside sheets use 16 px
  padding like notes; the partner card's secondary actions are flush text actions, not indented ghost buttons.

## Bottom sheets: the scrim fades in place, only the panel slides

- `Sheet` no longer uses the Modal's own slide (which moved the dark scrim up with the panel and felt like
  dragging). The Modal opens without animation; the scrim fades to one fixed intensity (`overlay`, 40%) in 200 ms with
  a strong ease-out, and the panel rises in 300 ms on the iOS sheet curve; closing reverses both in 220 ms and can
  be interrupted. Native driver only. Reduce Motion fades the panel instead of sliding it; Lite mode is instant.
- The plant insight sheets are native form sheets: the system dims behind them the same way.

## Watch: the watcher-streak nudge is one quiet line that tucks away on scroll

- The nudge under the Watch title is one line: a small flame, "Cheer 3 growers today" (or "Watcher streak kept for
  today") in small muted text, and three slim progress dots, aligned to the title's gutter. Screen readers get the
  full sentence with the count.
- `CategoryPager` takes it as `sub`: shown at the top of a page (within 8 px); hidden after 12 px of scrolling down;
  back after 12 px of scrolling up, for 2 seconds after the last upward scroll, then hidden again unless the page is
  at the top. Each category page keeps its own position, so switching categories shows the right state. State only
  changes when the line should flip, never per frame.
- The line collapses with a 200 ms ease-out on its own height and opacity inside the floating header, so the feed
  never moves: pages are padded by the header measured with the line open. Lite mode and Reduce Motion flip it at
  once. When hidden it is out of the accessibility tree and takes no touches.
- Fix: on the phone the header's first measure arrived while the line's start-up animation was running and was
  ignored, so the pages stayed hidden (blank Watch). The first measure now always counts, a measure taken while
  the line opens is applied once it settles (never one taken while it closes), and the pages un-hide after 0.4 s
  whatever happens.

## Part 13: Harvest, How I used it, glow-up and share (S23, S40)

- Rules in `domain/harvest.ts` (tested): harvest opens on the plant's earliest harvest day with no penalty, never while
  paused, and needs today's counted snap, which is the final photo (PRD 5.4). Cut lines come from the plant guide,
  store and eat lines by plant group (draft for the expert). Amount: A little, A good bowl, Lots.
- `harvest(growId, { amount }, key)` is idempotent per plant (one key, and a harvested plant returns its saved result,
  so a double tap or another device never grants twice). Rewards: +500 XP, 50 credits on the first harvest (20 after),
  the First Harvest badge, a certificate card, and slot progress (the first harvest opens slot 3). The result is saved
  (`getHarvest`) so the reveal and share card survive a restart; past crops show under My Garden (`getPastCrops`).
- The glow-up plays the counted days (at most 12, evenly spaced, always Day 1 and the harvest day) at 0.9 s a day with
  story bars; tap to pause. A day without its own photo (the preview's sample history) shows the plant's picture with
  that day's line, labelled Day N. Lite mode and Reduce Motion show Day 1 beside the last day instead of playing.
- How I used it (PRD 7.11): optional, one photo (camera or gallery, expo-image-picker) and one line of at most 80
  characters with no phone numbers, links or handles, since watchers see it. It shows on the reveal and as a strip on
  the plant page. The admin switch is `dishOpen`. Monthly voting arrives with the watcher parts.
- Share (S40, 7.10): a card with the harvest-day photo, a Day 1 inset, days and streak, and "Grow yours on Nel". The
  nickname is off by default; never a location, distance or phone number (the test checks the city is absent). It goes
  out as text with an invite link (`/grow-next?plant=…&ref=harvest`) through WhatsApp or the system share sheet. The 9:16
  video reel and Instagram Stories need native video and image export, so they wait for the app build.
- The check-in result offers Harvest now when the counted snap lands on a harvest day; the plant page's banner and
  Harvest row open the flow; a harvested plant shows "See your harvest".
- Preview controls: "Plant to harvest day" moves your mustard (or your first plant) to its earliest harvest day,
  keeping today's snap.
- The followers' Harvest reveal (7.2) and the prediction score arrive with Part 22.
- Preview service fix: each call keeps the scenario and preview clock it started with. Before, a call waiting out its
  simulated latency could be computed with a clock another call had just switched (Reset then 9:30 pm), leaving an
  evening "at risk" garden cached for the daytime view. Tested in service.test.ts.

## Part 14: Crop failed (S24) and Move my plant (S25)

- Rules in `domain/failure.ts` (tested). Reasons: mold, did not sprout, pests, too much water, forgot to water, too
  hot, something else. The learning log reuses Plant Doctor's draft advice for the matching problem ("what probably
  happened" and "next time"), so the two never disagree; pests map per plant (keerai caterpillar, palak leaf miner).
- Ending a crop cannot be undone, so S24 asks first and points back to Plant Doctor and Plant SOS (7.4, a later part).
  `failGrow` is idempotent per plant; the first log stands. Rewards: +10 credits for honest logging, the Brave Sower
  badge once. The crop moves to Past crops as a learning log and frees its slot.
- Restart: one tap, the same plant or an easier one (quick and forgiving, draft table). The 48-hour window runs from
  the moment of logging (`restartBy`); a restart inside it is recorded (`restartOf`) so the server's streak engine
  treats the two days as protected (`failureGraceDays`). The log shows the deadline, or that the window has passed.
- Move my plant: twice per crop, 7 days apart (PRD 13), same area or a new area. The next snap is a fresh anchor:
  no ghost outline to match, and its area check carries no penalty, then becomes the new reference. Only pass or
  fail is ever kept. Both live in the plant page's ⋯ menu; Plant Doctor's "My crop failed" opens S24 too.

## Part 15: Pause for travel and Streak Freezes (S26)

- One screen, "Streak and freezes" (`app/streak.tsx`), opened from the Care tab (Pause for travel, Streak Freezes), the
  plant page's ⋯ menu, a paused plant's banner and a paused plant's harvest screen.
- Freezes (PRD 5.2, 16.4): used on their own on a missed day (the server's streak engine, `evaluate` in streak.ts),
  one per day. Held at most 2, one earned for every 7 streak days, and one can be bought for 30 Sprout Credits
  (PRD 10.2). The cap and the earn rule are drafts from the wireframe. Gifts (7.3) arrive with the rescue part.
- Pause (PRD 2.4, 5.2): 1 to 3 days from today or tomorrow, set before travel, for the whole garden: those days
  neither count nor break the streak, and the plants show as paused. It is allowed while no growing crop has used its
  pause, then every growing crop is marked as paused once. "End pause early" gives back today and the days after; the
  pause stays used for those crops, and a new crop can pause again.
- The water-sitter (5.2) is not built yet; it needs a second account flow.

## Part 16: Grow next, plant slots, unlocks, credits and Sprout+ (S20, S56)

- The server decides what can start: `getCatalog` returns every plant as open, growing or locked, why it is open
  (launch, earned, Sprout+), the free-path progress for Tier 1 to 4 (`tierProgress`), the credit price, plant slots
  (`plantSlots`, `nextSlot`), credits and the Sprout+ state. The app never works entitlement out on its own.
- Locked plant sheet (PRD 4.3, 22.8.2): the free path and the grower's progress first; then "Unlock for N credits"
  (PRD 10.2), which opens the whole tier for good after a confirm step that shows the balance before and after;
  then a secondary "Unlock with Sprout+". Idempotent (one key per sheet opening), one ledger entry, and a tier
  already open is refused (`already_open`), so credits are never spent twice.
- Start a plant (`/start/[plant]`): the onboarding guide, now one shared component (`PlantGuideBody`), one plant at
  a time, then Start. Reminders are not asked again (the current time is shown). Full slots: a banner and a
  disabled Start. A Sprout+ plant says it keeps growing to harvest if Sprout+ ends (PRD 4.3); a lapse closes
  Sprout+ plants only for new starts.
- `/grow-next?plant=` opens that plant (its guide, or its locked sheet) once, then drops the param. The next-plant
  row after a harvest and the share invite use it.
- Sprout+ plans (S56, PRD 22.8): price in rupees, period, trial, renewal date and how to cancel come before any button;
  "Maybe later" is the same size as Subscribe; Restore purchases is always there. Every state (trial, active, grace,
  hold, expired, refunded, pending, billing unavailable) has one message and one next step. The free trial is for a
  first subscription only. ₹49 a month, ₹399 a year and 7 days free are drafts (`PLUS_PLANS`, `PLUS_DRAFT`).
  The preview starts the trial without Google Play; the dev build hands the purchase to Google Play Billing and the
  server sets the entitlement from Play's notifications. Preview controls can set any state.
- Onboarding's locked tiles now say the free path in the app language (`unlockPath`).

## Part 17: Today's Sprouts player (S09)

- Order and timing are shared rules (`domain/sprouts.ts`, tested): 3-second loops, at most 10 sprouts (30 s), one
  per grower, never your own; followed growers first, then your city (nearest band first), then plants like yours,
  then the rest. The Watch strip uses the same order, so a tap opens the player at that sprout.
- `/sprouts?start=` is a full-screen dark player, like the camera: the loop fills the screen, white text on soft
  fades (new `cameraScrimStrong`/`cameraScrimClear` tokens, expo-linear-gradient), translucent round controls.
  New `src/ui/Sprouts.tsx`: StoryBars, SproutLoop, CameraFade, VitalityChip, CameraAction, CameraReactions,
  PlayerBadge, PlayerPage.
- Horizontal paging list, so swipes use the platform's own scrolling. Tap anywhere to pause; a Pause/Play button
  too. The clock resumes where it paused, holds while a finger is on the pager, another screen is on top, or the app
  is in the background. Ends on "You are all caught up" with Watch again and the watcher streak.
- Each sprout: grower nickname, why it is shown (You follow, In your city, Like your plants, New to you), Live with
  the server time, plant, Day N of M, city and band only, the vitality score with a word (feedback, not a rank,
  `vitalityWord`), the plant's voice, the four cheers, Guess harvest, and Grow this too (opens that plant in Grow
  next). Feed items now carry `loop` (newest days) and `vitality` from the server.
- Playback (`sproutPlayback`): data saver shows stills and autoplays only on wifi (unknown counts as not wifi, via
  expo-network); Lite mode and Reduce Motion show stills and keep the timed advance; a screen reader never
  auto-advances and gets Previous and Next buttons. Data saver is a saved preference; the switch goes into Settings
  in Part 28 and is in Preview controls now, with "On mobile data".
- Cheers live in one store shared by the feed and the player, so the sticker and the watcher streak agree (Part 21
  moves them onto the cheer service). Watched sprouts dim in the strip until the IST day changes.
- Sample feed: nine growers (one long name) so the sequence runs about 30 seconds.

## Part 18: Feed extras (S09)

- Rules in `domain/feedExtras.ts`, tested: `factOfDay`, `weatherExtreme`, `stakeEligible`, `canPickStake`,
  `resolveStake`, `stakePoints`, `cheersHelped`.
- Plant fact of the day (PRD 6.7): a draft library of 10 facts in English, Tamil and Kannada with plant tags, an
  optional scheduled day and an expert-reviewed flag. A scheduled fact wins its day; otherwise facts take turns,
  and on alternate days one about a plant you grow comes first. Only reviewed facts reach growers; the preview shows
  drafts with a Draft tag. Shown under the Watch feed and at the end of My garden, with Share. The digest gets it
  in Part 27.
- Weather stakes (PRD 6.9): city weather only. Opens on heat above 38 °C, heavy rain from 64.5 mm a day (IMD's
  "heavy"), or 2 humid days at 85% or more; growers can opt out (on by default); never on harvest day. One pick per
  watcher, never on your own plant, until the resolve window opens 24 hours later; it resolves from the next
  check-ins by 48 hours (a pass with vitality held is Survive; a miss, a failed crop or a drop of 15 is Struggle).
  2 points for taking part, 12 when right, as predictions (PRD 7.1). Shares show only after you pick so the crowd
  does not decide for you. One stake after every third post.
- Impact counter (PRD 6.10): distinct plants you cheered this IST month that reached Day 7 or harvest within the
  month, beside two community counters (sample numbers in the preview). Cheers from the feed and the player are
  now also sent to the cheer service so they count; Part 21 makes the service the only source.
- Cold start (PRD 6.1): Welcome Crew growers are tagged in the suggestions; an invite row (you earn the friend's
  Day-3 credits) sits under them and under an empty feed. The Welcome Crew cheering new growers is server work.
- The weather source for stakes must allow commercial use (PRD 19); the stakes job is server work, like insights.

## Part 19: Grower profile (S13)

- Rules in `domain/profile.ts`, tested: `profileAccess` (full, locked for followers-only until approved, blocked
  both ways), `followAction` (Follow, Request to follow, Requested, Following), `checkIntro` (3 cards up to 140
  characters, no phone numbers, links, @handles or e-mail; a video 30 to 60 seconds), `wallSummary`,
  `shownCheerers` (only when the grower opted in), `FOLLOW_REQUESTS_PER_DAY` 20, `AUTO_HIDE_REPORTS` 3.
- `/grower/[id]`: nickname, "{city} area · {band}" (never finer; "Area hidden" when the grower hides it), bio,
  one follow button, streak, best streak, followers and cheers received, the 3-card intro story (Featured this
  week when the admin features it), plants growing now (pictures off when the grower keeps photos private),
  harvests, badges and the Wall of cheers with opted-in top cheerers. New `src/ui/Profile.tsx`: ProfileHeader,
  IntroCards, CheerWall, ProfileGate; Part 24 reuses them for your own profile.
- Unfollow and cancelling a request ask first. The header menu has Mute (hidden from feeds, stakes and sprouts,
  still followed, they are not told), Block (confirm; ends the follow both ways, hides everything both ways,
  counted cheers stay) and Report (6 reasons, optional "also block"; "Someone may be at risk" shows 112 and Tele
  MANAS 14416). One report per reporter and target; the server hides a profile for review after 3 reporters.
- Every grower name in Watch (suggestions, posts) and in the Sprouts player opens the profile. Plant rows open
  the plant page in Part 20. Video intros need a player in the app build; the preview has card stories.

## Part 20: Plant page, the plant's daily voice, Grow this too (S14)

- The plant's voice (PRD 6.8, `domain/voice.ts`, tested): 8 lines a stage in English, Tamil and Kannada, plus
  Day 1, a whole week of check-ins (7, 14, 21…), weather on alternate days (hot, humid, cold) and a quiet day when
  vitality is under 50 (asks for light, never claims illness). Same plant and day, same line; 8 days never
  repeat. A test keeps health and medical words out. Template lines show in the viewer's language.
- Growers own it: ⋯ → Plant's voice turns it off (every line disappears for watchers) or writes today's line
  (80 characters, no phone numbers, links or handles); "Use the automatic line" goes back. Check-ins use it too.
- `/grow/[id]` (someone's plant): today's picture with Day N of M (data saver loads it on tap; private photos
  show a leaf and a note), vitality with its word, the grower's stage tap, "Grown by …" (city and band) to the
  profile, the voice today, the four cheers, Guess harvest and Compare days (Parts 21 and 22), Grow this too, how
  many started it after seeing it, and the day-by-day strip. Followers-only plants show the gate; blocked growers'
  plants are gone. Opens from a post's photo, a plant on a grower's profile, and the plant name in the player.
- The day strip and day card are one shared piece now (`features/days/DayTimeline.tsx`) used by your plant hub
  and the plant page.
- Grow this too (PRD 6.6): every Grow this too (posts, player, plant page) carries the grower to Start a plant,
  which says "Inspired by …" and sends `inspiredBy`. `inspirationEarned`: Inspiration XP (50, draft) at Day 3, only
  for distinct accounts and devices, once per plant; paid by the server.

## Part 21: Cheers on the service, guesses (S15, S16)

- Cheers: the service is the only source now (`getCheerState`, `cheer`); the app's own cheer list is gone. One
  counted cheer per plant per day (PRD 6.3; it was per grower), 30 a day, never your own; the first 3 distinct
  growers make the watcher-streak day, earned once, with the weekly 10 credits every 7 days. On a quiet day the
  target scales down to the growers who posted (PRD 16.6). Every cheer also grows the grower's Wall of cheers.
- The sticker shows at once (optimistic) and goes back if the service says no. Feed, player and plant page all
  read the same state, so a cheer anywhere shows everywhere. The streak day gets its own toast.
- Cheers stay one tap on the four stickers rather than a separate cheer sheet (S15): same rules, one tap fewer.
- Mist It splashes (PRD 6.3, 8.4): a few drops burst out once, half a second, native-driven; nothing in Lite mode
  or with Reduce Motion. New `src/ui/Splash.tsx`.
- Guesses (PRD 7.1, `domain/predictions.ts`, tested): the question follows the stage: "Will it sprout by Day N?",
  "Will it show first leaves by Day N?", then "Which day will it be ready?" (up to 5 days). Followed plants only
  (the sheet offers Follow otherwise), never your own, one per plant, 3 a day. Ground truth is the grower's stage
  tap, then green coverage when there is none (PRD 16.6); a removed plant is void and keeps the 2 points. +2 for
  taking part, +10 more when right; points only. Shares show after you pick. Accuracy is counted for the watcher
  profile (Part 24).
- `GuessSheet` opens from Guess on posts, in the player (which holds while it is open) and on the plant page.
  `ChoicePills` is now shared by weather stakes and guesses. "Guess harvest" became "Guess".

## App shell (between Parts 21 and 22): round top bar, collapsing titles, grouped lists, side drawer

- One top bar for every screen (`src/ui/Shell.tsx`): 48 px round buttons on a 64 px bar (menu on the tab
  screens, back on pushed pages, ⋯ and other actions on the right).
- The shell and the page panel (Claude chat style): the status area and top bar sit on the shell colour
  (`color.shell`, #E7E3DA, one subtle step darker than the page); under the bar the page sits on a full-width
  panel in the page colour with round top corners and a white hairline along its curved edge, and scrolls
  inside it, so nothing slides under the bar (no text showing through behind the small title). Tested: text on
  the shell meets AA and the shell stays a subtle step (1.05 to 1.25 contrast) from the page. Watch puts its title
  line and tabs on the panel's rounded top, so the feed continues the same panel; its header no longer turns to
  glass. The bottom tab bar keeps its glass.
- Titles: every page's title sits in the top bar from the start (what was the "scrolled" state is now the only
  state); there is no large title that collapses. Pages keep their own content headings (a harvest, a choice to
  confirm) under the bar; Sprout+ dropped its heading, which only repeated the bar. Watch is the one exception: it
  keeps its large "Watch" title with the streak line, which tuck away on scroll while the bar's small title
  appears.
- The page panel's top corners are 36 px (`radius.panel`), on every screen and on Watch's tabs.
- Grouped lists (`ListGroup`, `GroupRow`): rows 3 px apart (`space.hair`), outer corners `radius.group` (24),
  inner corners `radius.xs` (6). `NavRows`, `DetailRows` and switch lists use them; inside a white sheet the rows
  sit on the page colour so the group still reads. Flat rows inside a card stay flat (`bare`).
- Side drawer (menu button, tab screens only; the five tabs stay): who you are (nickname, city, level; never
  finer than the city), then Inbox, Sprout Credits, Leaderboards; Sprout+ and Streak and freezes; Settings and
  Help; and in staging Preview controls and the component gallery. Places not built yet are listed, disabled,
  with "Soon". It closes on the scrim, the close button, Android Back, or any navigation. Slides 280 ms on the
  native driver; fades with Reduce Motion; instant in Lite mode. Width is at most 340 px or 86% of the screen.
- Screens keep the path they opened at for their scroll, glass and title state (usePathname follows the whole
  app, so a tab kept mounted under a pushed page used to report for that page).
- Onboarding and the camera keep their full-screen look; onboarding's back button is now the same round button.

## Icon fonts are versioned

- Expo Go keeps loaded fonts by family name across updates, so a phone that had the older NelSymbols drew the
  new icons (menu, inbox, leaderboard) from it, where those code points show as stray characters. The icon
  font families now carry a key of the glyph set (`NelSymbols_<key>`, `NelSymbolsFill_<key>`, written to
  `ICON_FONT` in iconGlyphs.ts by build-icons.py), so any change to the set loads as a new font.
- `<Icon>` draws nothing (keeps its space) until its font has loaded, so a code point never shows in a system
  font. CI runs `build-icons.py --check` (every icon present in both fonts under those names), and the smoke test
  checks that every icon is drawn from the current icon font and that the menu button shows the menu icon.

## Watch tabs on glass; the app zooms out behind the drawer

- Watch: the panel's rounded top holding the title line and the tabs is the page colour at the top and turns to
  glass once posts scroll under it (it stays put, sticky); its corners are drawn in the shell colour
  (`PanelCorners`) so the curve holds over the glass. The line under the tabs is now `borderStrong` at 0.75 dp,
  so it reads on the page colour and on glass.
- Side drawer: while it opens, the whole app scene (page, bars, tab bar) zooms to 92% and slides right by 8% of
  the screen width with 36 px round corners over a deeper beige backdrop (`color.backdrop`), following the panel
  on the native driver; closing plays it back. Reduce Motion and Lite mode keep the scene still.
- Watch impact card: icon and number share one line (number at h3), labels cut to one or two words ("you
  helped", "growing now", "harvested"); screen readers still hear the full sentence with "this month". Kept as a
  card rather than chips: three chips do not fit one row in Tamil, Kannada or Large text, the columns do.

## Part 22: Day compare (S17) and Harvest reveal (S18)

- Compare (PRD 6.5, `domain/compare.ts`, tested): only days with a counted snap can be picked; Day 1 against the
  latest snap by default; the earlier day always stays before the later one (picking past it moves the other
  side). Drag or tap anywhere on the photo; the divider moves on transforms only (no re-render per frame), and
  screen readers step it 10% at a time (adjustable role). A Timelapse tab plays the snaps between the two days
  (at most 12, ends kept) with the glow-up player. Share sends the pair as text with a link (an image card needs
  a native capture module: dev build). Opens from any grower's plant page and from your own plant hub. Photos
  kept private: no pictures here either; data saver off wifi and Lite mode load photos on a tap. No gesture
  library: the core responder system is enough for one horizontal drag inside a vertical page.
- Reveal (PRD 7.2, `domain/reveal.ts`, tested): reaches followers and anyone who guessed, never the grower or
  someone blocked, for 7 days after the plant ends. The page has the glow-up, days, check-ins, streak and amount,
  your guesses with their result and the total, the Wall of cheers, Grow this too and Share. A failed crop becomes
  the Learning reveal (what probably happened, what to try, from the same draft advice as Plant Doctor); guesses
  still open are void and keep their 2 points. Deleted, blocked or no longer shared: one neutral message.
- Until the Inbox (Part 27) carries the "Harvest reveal" notification, Watch Today lists the week's reveals at the
  top, one row each.

## Part 23: Following, Nearby and Discover (S10 to S12)

- Distance bands now match the PRD (6.1, 15.7): under 1 km, 1 to 5 km, over 5 km (`domain/area.ts`, tested),
  and only for growers in your own city. Elsewhere the city label stands alone. The server bands coarse area
  cells; the app never sees a distance. `placeLabel` is the one way the app writes a place.
- Following (S10): newest check-in first. Follow requests to a followers-only account sit on top with Approve
  and Decline; declining is silent. A public account has none to show. Nobody followed yet: an empty state that
  opens Discover. Preview controls switch the sample account between Public and Followers-only.
- Nearby (S11): your city only, nearest band first, then newest; band chips with counts narrow it. The lead says
  in words that only a city and a band are ever shown. Browse-only accounts (no location) get a plain empty state
  that points to Discover.
- Discover (S12): plant, stage and language rows. Each row offers only choices that still lead to posts under the
  other two, stages in growth order, languages by their own names; a count and Clear filters. A choice that runs
  out of posts after a refresh falls back to All.
- "Find growers" (top right of Watch) opens Discover instead of a placeholder.
- Discover filters (revised): one row. Quick chips scroll sideways (any stage or language that is on, as a
  removable chip; All; the three plants with the most posts, plus the picked one); a Filters button stays fixed
  at the right edge with a count of filters on, and opens every filter (plant, stage, language) in a bottom sheet.
  The sheet works on a draft: "Show N plants" applies it and says the count first, Clear all resets the draft,
  closing keeps what was there. Chips that scroll under the fixed button fade into a small frosted patch
  (`FilterBar`, local glass: a real blur on Android 12+, iOS and the web; the page colour in Lite mode or with
  Reduce Transparency). `color.pageVeil` and `color.pageClear` are the page colour with less opacity (tested).

## Watch, tidied (after Part 23)

- Watch has three tabs that do not swipe (Today, Nearby, Discover): pages change only from the tabs, so sideways
  rows inside a page (band chips, filter chips, sprouts) get every horizontal drag.
- Following moved to its own page behind the people button (top right of Watch): follow requests first, then the
  growers you follow, newest check-in first, with Following to unfollow. The button shows a count badge while
  requests wait. An empty Following opens Discover on Watch.
- The impact card moved from Today to Profile ("Your impact"): on Today it competed with the feed.
- Nearby: the heading and its line became a one-time banner (icon, text, close), flat on the page; closing it is
  remembered on the phone (`usePrefs().tips`). Preview controls can show one-time tips again.
- More room after the reveal rows on Today.
- Snap in the tab bar carries a quiet green dot while any plant still needs today's snap (an optional snap for a
  slow crop does not count); screen readers hear "plants are waiting for today's snap".
- Discover: with filters on, the Filters button becomes a split button: the main half opens the sheet, the
  narrow close half clears every filter. No separate Clear filters row.

## Part 24: your profile (S46)

- Order: who you are (nickname, city only, role, privacy, follower counts), Streaks, Level, Your impact, Badges.
  Settings, credits and boards come with their own parts (25, 26, 28), so the profile has no dead links.
- Both streaks side by side (they stack with Large text). Each shows the count, then "Your best yet" when the
  current streak equals the best, or "Best: N days". The grower card shows Freezes ready and opens Streak and
  freezes; the watcher card shows today's cheers toward 3 and opens Watch, Today.
- Level and XP are one card (level name, XP, bar, XP to the next level by name) instead of two tiles and a bar.
- Your impact is about you: plants grown, harvests, plants your cheers helped. The community numbers (growing
  now, harvests this month) are one quiet line under it.
- Badges: the six watcher badges from PRD 6.4 (Sprout Scout, Garden Guardian, Green 30, Mist Captain, Sunrise
  Cheerer, Harvest Witness) and four grower milestones (First Sprout, Week Warrior, First Harvest, Brave Sower).
  Rules in `@nel/shared` `badges.ts`: goals, the shelf order (earned newest first, then closest, then not
  started), Mist Captain over the 7 IST days ending today, Sunrise before 10 am IST. A badge once earned stays
  earned. Each opens a sheet with how to earn it and what is left. Rescue Hero and Plant Medic arrive with
  Plant SOS (Phase 2).
- Harvest Witness counts harvest reveals of plants you followed; the server will count the reveal events
  themselves (the sample only sees the last week).
- Side drawer: 88% of the screen width on every phone (was 86% capped at 340 px, about 75% on wide phones).

## Part 25: leaderboards (S47)

- Look, from the founder's references: a podium (second, first, third) with the top three standing on it,
  then ranked rows with movement pills, and your place pinned at the bottom. The podium is real rendered art:
  framed teak blocks with a walnut moulding, brass, silver and bronze medallions in carved sockets, a walnut
  plinth and soft sun rays, all procedural (`scripts/build-podium.py`, no photos or licences) at 1x, 2x and 3x.
  Rank numbers are drawn by the app on the medallions, so tied ranks show correctly.
- Motion: blocks rise from behind the plinth (bronze, silver, gold), growers pop in, the crown drops and
  floats, points count up, a shine crosses the gold medal a few times, and once per app session leaves burst.
  Rows ease in one after another. Lite mode and Reduce Motion show the final state with no motion. A light
  haptic tick when you switch boards (none for motion you did not cause).
- Layout: Growers or Watchers; chips for City, State, Friends, Rising Stars, Per plant (with a plant row,
  your plants first), Society and College. The Hall of Fame is the trophy button in the header. The list shows
  the top 20; further down, a break and the rows around you (one above, you, one below).
- Watcher score (DRAFT weights, the PRD names only the parts): 3 a watcher streak day (max 31), 1 a distinct
  grower cheered (max 60), 0 to 10 for prediction accuracy once 10 predictions are made, 10 a rescue, 5 a tip
  marked Helped. Ties: more streak days, then more growers cheered, then the earlier last cheer.
- Privacy: nicknames and city only. Private mode or the Public boards switch takes you off every public board
  (the rest close up) and the pinned bar says only you see your score; Friends still shows you. Blocked
  growers are left out both ways. A browse-only account sees Friends and College only. Society and college are
  opt-in: you pick one in a sheet, only you see which, and you can change or leave it.
- Sprout+ adds rank history, top percent and points to pass the next one for your own place; the free card
  invites to Sprout+. The board and points are the same for everyone.
- Rewards: the pinned bar says when rewards open for an account under 14 days old.
- Festival boards wait for festival quests; monthly prizes are a later phase (PRD 10.4).

## Ranks tab, Profile in the drawer, sharing your rank (after Part 25)

- The tab bar is Watch, Garden, Snap, Play, Ranks. "Ranks" (Tamil தரவரிசை, Kannada ಶ್ರೇಣಿ) is the short
  label for Leaderboards, whose page title stays "Leaderboards"; Hall of Fame is the trophy in its top bar.
- Profile opens from the card at the top of the side drawer (your avatar, name, city, level, "View profile");
  it is a pushed page with a back button. The card shows even before your details load, so Profile is always
  reachable. Leaderboards left the drawer (it is a tab now).
- Sharing your rank is free for everyone: it is how friends find Nel, and Sprout+ never changes the board.
  It sits as a quiet round share button at the end of the pinned "Your place" bar, the one place your rank is
  always in view; it hides when you are off public boards. With Sprout+ the message adds how far you climbed
  ("Up from #23 three weeks ago"). Society and college names are never put in a shared message.
- Pages with a pinned footer and a tab bar keep the footer just above the floating tab bar.

## Badge stickers (Profile, S46)

- Badges are die-cut vinyl stickers rendered by `scripts/build-stickers.py` (procedural: shapes from curves,
  icons from Nel's icon font, laminate, edge light and shadow computed): white cut edge, printed face with an
  inner ring, glossy laminate, soft and contact shadow. Each has its own shape and colour; Garden Guardian and
  Green 30 carry a faint holographic print. Not yet earned: the sticker's empty slot, its shape pressed into
  the page with a dashed cut line and the icon faintly debossed, plus the thin progress bar.
- Earned stickers sit at their own slight angle (the same every time). Pressing lifts and straightens one.
- A badge earned since you last looked lands once: drops in large and tilted, squashes onto the page, settles;
  one light tap for the first. Remembered on the phone (`seenBadges`); "Show one-time tips again" in Preview
  controls resets it.
- In the badge sheet the big sticker tilts toward your finger and the laminate catches the light (two shine
  layers cross-fade); rare stickers shimmer. Lite mode and Reduce Motion: no landing, no tilt.

## Fallback states

- Rendered scenes (`scripts/build-scenes.py`, procedural, same light as the podium): a sprout in a terracotta
  pot for every empty state (an empty teak seed tray for an empty garden), a drooping sprout for an error, a
  sprout under a glass cloche on a walnut plate for a paused account, a cloud for offline. Words carry the
  meaning; the scene carries the mood, so the old icon circles are gone (the camera permission keeps its icon).
- Motion, quiet: scenes rise in once; the sprout sways a little; the cloud drifts. On an error, tapping Try
  again makes the sprout perk up (springs upright); if the error is still there a moment later it droops again.
- Loading: the skeleton blocks have a soft light sweeping across them; after 3 seconds a small swaying sprout
  and "Taking a little longer than usual…" appear. Lite mode and Reduce Motion: everything still.
- The paused and offline messages are now translated (they were English only).

- Scenes rebuilt in 3D (`scripts/build-scenes.py`, a small point-splat renderer with a z-buffer and deferred
  shading): a true terracotta pot (lathe profile, rolled lip, inner wall, crumbly soil with perlite), mustard
  seed leaves (heart-shaped with the tip notch, translucent edges, pale pink stem base), a teak seed tray in the
  same camera, a walnut plate and a glass cloche (Schlick Fresnel, two studio softboxes, thick foot ring and
  knob; back and front halves so the pot sits inside), and a cumulus cloud (smooth-union puffs, wrapped light,
  silver lining).
- Status, printed on the pot: an enamel decal rendered on the pot's own curved, lit surface (glossy, with a
  cream rim), red with an exclamation for errors, slate blue with wifi-off for offline, amber with pause for a
  paused account. It presses onto the pot on a spring; on Try again it pulses once while the sprout
  straightens. Offline is the pot with a small cloud drifting over it. Empty states have no decal.

## Onboarding motion

- Progress: finished steps solid, this step's segment fills green as the screen opens, and a small leaf pops in
  at the end (a seedling on the last step).
- Language: the mark is the 3D sprout in its pot; a greeting in the chosen language (Hello, வணக்கம், ನಮಸ್ಕಾರ)
  fades in when you pick one. Choice checks pop in.
- Phone code: each digit pops into its box; a wrong code shakes the row gently with one firm tap; the right
  code turns the boxes green in a left-to-right wave before the next screen (about half a second).
- Plant pick: tiles press in a little; the check pops. Finish: the sprout scene instead of a skeleton.
- First snap: the three rules appear one after another, leaves burst once over the picture, and the camera
  button pulses twice to point at the next step.

## Feedback, log out and delete account (PRD 28a)

- Profile has "Help us grow Nel" (Suggest a feature, Report a problem) and "Account" (Log out, Delete account).
  Both groups show even offline or while the account is paused.
- Feedback: one page with Suggest / Report. A topic is the only required thing; problems may say where; the
  comment is optional (1,000 characters, counter from 800). The page says what goes with the message: nickname,
  city, app version, phone and language, never a finer location. Five a day per person (server rule). Offline,
  the message waits on the phone (at most 10) and sends itself when the app is back online, with one toast.
  A paused account can still send feedback, log out and delete itself (the service lets these three through).
- Log out: a sheet; "Stay" is the main button. It warns when snaps are still waiting on this phone. Works
  offline (the server call is best effort, capped at 1.5 s); the phone forgets cached data, waiting snaps and
  notes, and keeps language and display settings.
- Delete account: four steps (what leaves in your own numbers; why, optional, with one gentler alternative:
  pause for travel, fewer reminders, private mode, or stay as a watcher; type DELETE; the last word with the
  erase date). "Keep my garden" is always the main button. The account pauses at once and is erased after 7
  days; signing in before then restores it. Needs the network; Android Back walks back through the steps.
- Copy is warm and plain, never guilt or countdowns.

## Rank reveal on the Ranks tab (PRD 28a)

- The first visit to Ranks in an app session opens on a dark stage for a moment: a spotlight switches on with a
  soft flicker and breathes, your sprout rises on a round pedestal and the number rolls down to your place.
  The pedestal's finish follows the rank: gold for 1st, silver 2nd, bronze 3rd, jade enamel for 4th to 10th,
  teak for everyone else; the glow and the number take the same colour. Under the number: where and which
  month, then "On the podium in …", "Top n% of growers" (when it is 50% or better) or your points.
- No rank yet: "Your first rank is waiting" with what to do today. Off public boards with points: "Your place is
  just for you" with your points.
- Never a hang: it waits for your rank at most 1.2 s (REVEAL_WAIT_MS); slow network, an error, offline or a
  board that does not apply just fade the stage away and show the board as usual. A tap skips it at any moment;
  it opens the board by itself after about 3 s. The board stays unmounted under the stage and its podium rises
  as the stage lifts. Lite mode, Reduce Motion and screen readers skip it. Preview controls can play it again.
- Art: scripts/build-reveal.py renders the pedestal (same camera as the fallback scenes, so the potted sprout
  stands on it at the same scale; metals reflect a studio with the overhead spot), the light cone and the
  coloured glows.

## Empty-state breeze and scene edges

- Empty states (the sprout in its pot) have a breeze now and then: white air lines sweep in from the left, the
  top one curling into a spiral just past the plant, drawn on as they travel and fading from the tail (a sprite
  sheet from scripts/build-wind.py, 36 frames per 1.5 s pass, stepped on the native driver). When the air
  reaches the stem the sprout bends away on a soft spring (the stem shears from its base so the top travels
  furthest, the leaves tremble while it pushes); when the air has gone an underdamped spring swings it back past
  upright and it settles. Gust strength and the quiet between passes (1.7 to 3.4 s) vary. Lite mode and Reduce
  Motion: still.
- Scene art now has room around it (14 dp each side, 10 dp below) and every soft shadow fades out before the
  canvas edge, so nothing ends in a straight cut (the paused plate's shadow used to). A scene still takes its
  160 x 140 box in layouts; the extra art spills outside it.

## Rank reveal, second pass: living light, a growing sprout, a quiet sound

- Light: the beam hangs from the lamp and sways a hair (±2.4°, a 10 s cycle) with its pool on the floor following;
  soft haze (two cone-shaped mist layers) drifts up through it and breathes; 26 dust motes float up and twinkle
  on their own clocks; a faint flare turns slowly at the lamp. All native-driver loops.
- Sprout: grows instead of appearing. The stem pushes up out of the soil (fast, then slowing), six soil crumbs hop
  away under gravity, the closed seed leaves ride up on its tip and unfold on a soft spring near the top, and the
  stem straightens from a slight lean into its usual sway. The words and the number come in once the leaves are
  open. (scripts/build-scenes.py now also writes the stem and each leaf as their own layers.)
- Sound: one 4 s cue, synthesised (scripts/build-sounds.py): an airy swell as the light comes on, a warm pad, a
  soft rising tone while the sprout grows, three soft bell notes as the leaves open, a faint shimmer as the rank
  settles. Plays at 42% volume, mixes with the person's music (never pauses or ducks it), stays silent on iOS
  silent mode, never plays in Lite mode, and fades out if the reveal is skipped. A "Sounds" preference (on by
  default; in Preview controls for now, in Settings with Part 28). Uses expo-audio (in Expo Go).

## Part 26: Sprout Credits wallet (S48)

- Opened from the drawer (Sprout Credits) and Profile. The balance is a bank-card face in Magic Green
  (scripts/build-wallet.py: a lit gradient, a guilloche rosette, an embossed leaf, a gold seed chip); black ink,
  as everywhere on green. The holder is the nickname; "member since" is the month they joined. The card lifts in
  on a spring, the balance counts up, a band of light sweeps it once, and it tilts toward your finger. A balance
  below zero shows a muted face with "Spending paused".
- Under it: Ways to earn (amounts from PRD 10.2) and Use credits (Streak Freeze with a confirm sheet showing
  the balance after; unlock plants early goes to the catalog; reel templates, garden items and game energy are
  marked Soon). This month in and out, and the last 8 IST weeks as bars above (in) and below (out) a line.
- Gifting a Freeze lives here: followed growers who asked (streak of 5+ days, no Freeze, not gifted in the last
  30 days) with a Gift button; a confirm sheet explains it comes back if they snap in time. Rules are pure and
  tested (canGiftFreeze, settleGift); the history shows "Gift returned" refunds.
- History: All, Earned (grants and refunds) and Spent (spends and corrections), grouped by IST day, 20 at a time
  with Show more; the cursor is the last entry shown, so new entries never shift a page. Every row says why
  (with who, for tips, friends and gifts) and when.
- Balance equals the ledger sum (tested on the sample and after every spend); spends are idempotent by key; a
  negative balance blocks every spend with its own message. Preview controls can apply and clear a correction.
- Card faces ship as JPEG (opaque; the app rounds the corners): about 65 KB at 3x instead of 1 MB.
- Revision (founder review): how credits work moved to an info button in the header (four short lines, no
  cash value among them); one black button on the page (Use credits), gift buttons are outlined; in and out
  this month sit in a pocket under the card, two even halves; the 8-week chart is tappable (the chosen week
  stays strong, its in and out read above the bars); the Activity title and its All / Earned / Spent switch
  stick under the header while the history scrolls (Screen `sticky` and `after`); each day is one quiet card
  with hairlines between rows, and rows no longer repeat a time.
- Second review: the pocket says "Earned this month" and "Spent this month" (in and out were unclear). Each
  day of Activity is one card with the day printed small inside its top; days sit 8 dp apart.

## Onboarding motion, remaining highlights

- Area: when a city is chosen (GPS, pincode or a city chip) the pin drops into the card, squashes as it lands,
  sends one ring out, and a small lock pops on it: only the city is kept.
- Plant guide: the key tips (setup, water, light, watch out, harvest) glow once with a soft green ring, then rest.
- Reminders: a sun arc above the times, from 6 am on the left to 7 pm on the right; the sun springs along it to
  the time picked, and after dark it sinks below the horizon as a pale moon. Growers only.
- Consent switches: a small leaf unfurls on the switch's thumb when it turns on and folds away when it turns off.
- All still in Lite mode and with Reduce Motion.

## Opening moment (splash)

- Once per cold start, over the app (which is already mounted underneath): on the beige page the pot settles, a
  seed falls into the soil (gravity: slow, then fast), the sprout pushes up with crumbs hopping away and opens
  its leaves, and "Nel" with the tagline fades in. About 2.1 s, then it lifts away; a tap skips it. Lite mode and
  Reduce Motion skip it. It reuses the fallback-state scene, so the opening and the empty states are the same
  plant.

## Sprout+ plans, restructured (S56)

- A calm premium hero first: deep green (white ink, never on Magic Green), a soft gold glow, one sweep of light,
  "Grow more with Sprout+", the lead line and a "7 days free" badge on a first visit. Then four benefits as short
  lines with icons and the fairness line (points, XP and rank are never sold).
- Plans are two cards to choose between (Monthly, Yearly with "about ₹33 a month" and "Save 32%"), not a
  switch. Under them, one small paragraph with the price, the trial, the renewal date and how to cancel, all
  before any button (PRD 22.8). Then Start free trial, Maybe later (same size), Restore purchases. The fine print
  (free stays complete, billing through Google Play, draft prices, preview build) sits small at the bottom.

## Part 27: Inbox and notification settings (PRD 9, S49)

- The rules live in `domain/notify.ts`, on IST and tested: which switch governs each kind of message, the digest
  plan (today's unread items in PRD 9.2 order, without switched-off categories, without the care line once the grower
  has checked in, and nothing at all when nothing matters), digest times outside quiet hours, the next digest, at most
  2 instant alerts a week, the unread count and the inbox order.
- Changing quiet hours never leaves a setting the server would refuse: a reminder or digest time the new hours
  swallow moves to the next offered time outside them, in the same save (`timesForQuiet`).
- Inbox: the next digest on top (when, how many things wait, what it would lead with; it opens the settings), then a
  quiet card per day like the wallet's activity. Unread rows carry a green dot, a tinted icon and a bold title;
  opening one marks it read on screen straight away and goes where it points. Only in-app links open
  (`safeInboxLink`). All / Unread is sticky; Mark all read and the settings gear sit in the header. When phone
  notifications are off, a banner says everything still arrives here.
- Settings save on tap (optimistic) and put the old value back with a reason when refused. Watchers see no care
  reminder or care category. Instant alerts depend on Requests for help and turn off with it. A battery guide sheet
  covers Xiaomi, Oppo and Vivo autostart (PRD 9.3).
- No motion on the inbox: it is opened many times a day, so rows only highlight on press.
- The drawer's Inbox row opens it and shows "3 new". New icons: done_all, bedtime, battery_alert,
  notifications_off.

## Part 28: Settings, Privacy and data (PRD 15.3, 15.4, 16.1; S50, S51)

- Rules in `domain/privacy.ts`, tested: what each mode means (public: everyone, no approval; followers only: approved
  followers, not discoverable; private: only you, off Nearby, Discover and public boards), `onPublicBoards` (never while
  private), and the data export's life: preparing up to 3 days, a download link for 7, one at a time, and an expired
  link can be asked for again.
- Settings (S50) is a short list: Notifications, Privacy and data and Language open their own page or sheet; then
  Display and data (Large text, Lite mode, Data saver, Sounds: phone-only, so they always work), In your feed
  (Weather Stakes for growers, Partner suggestions), Permissions, Account, About. If the account cannot be read
  (offline, paused) a banner says so and the phone-only parts still work.
- Permissions are withdrawn as easily as granted (PRD 15.3): one switch each, logged with its version and date.
  Turning the camera off asks first, since check-ins need it.
- Privacy and data (S51): three mode cards with one plain line each, the "never shown" promise (exact place,
  distance, phone number, device), switches for public boards (off and locked while private), hiding the city and
  pausing location use, Blocked and Muted lists with Unblock and Unmute (a blocked person is listed once, as blocked),
  Download my data, Clear watch history (asks first; follows, cheers and the garden stay) and Delete account.
- The download sheet lists what the file holds. In this preview no file is made; the live app downloads a .zip.
- The drawer's Settings row now opens Settings. Help stays "Soon" until Part 29. New icons: translate, volume_up,
  volume_off, partly_cloudy_day, description, mail, visibility_off, block, download, history, location_off,
  hourglass_empty.

## Part 29: Help, Legal, update and maintenance (PRD 20.5, 21.2, 16.11; S52 to S54)

- Rules, tested: `compareVersions` and `updateGate` (below the minimum: required; behind the latest: a nudge;
  no answer from the console, as offline: never block), `showUpdateNudge` (closed per version, back for a newer one),
  `searchFaq` (every word must match, question matches first, works in Tamil and Kannada), `keepScreenshot`
  (only with a problem report, only a real picture).
- The console's answer (`getAppStatus`) is served even while paused and during maintenance. The AppGate at the root
  shares it with every screen. A required update covers the app with one calm page: the sprout, why, the snaps still
  waiting on the phone, and Update on Google Play (Play app first, then the web page). Back cannot get round it.
  Staging has a "clear the required update" button so the preview is never locked.
- A newer, optional version shows one quiet banner on the tab pages with a close button; nothing on other pages.
- Maintenance is its own state: a line at the top of every screen with when it ends, a calm "A quick tune-up" page
  where something cannot load, and snaps taken against today's kept context and queued, as when offline.
- Help (S52): a search box, then questions by topic as open-and-close rows (only the chevron turns; the answer
  appears in place). Below: Report a problem (now with an optional screenshot), Suggest a feature, Email us, Legal.
  Nothing on Help needs the server.
- Legal (S53): six short dated draft summaries (Privacy, Terms, Community Guidelines, Credits and contests, Safety and
  age, Third-party notices with licences), the Grievance Officer with the IT Rules 2021 timelines (acknowledged in 24
  hours, resolved in 15 days; Settings now says the same) and the account-deletion web page. Full texts after legal
  review. The officer's name, the addresses and the web page are placeholders for the founder to fill.
- Drawer: Help now opens Help. Settings: Terms and privacy policy opens Legal; Help is listed under About.

## Part 29a: Send a snap to people (PRD 7.14; S61, S62)

- Added to the PRD as 7.14, with S61 and S62 in the screen list. Recipients are only people who follow you; anyone
  else is reached with Share outside Nel (the phone's share sheet, a link to the plant page, no place in it).
  Blocked people never appear; a follower who muted you still gets it, silently.
- What travels: a pointer to the counted check-in photo (no copy), the plant, Day N and an optional note of up to 80
  characters with phone numbers, links, emails and UPI IDs masked. Snaps can be sent for 7 days and stay 30.
- Rules in `domain/snapShare.ts`, tested: `checkSnapSend` (followers only, duplicates collapse, blocked, self and
  repeats skipped, 10 per send and 30 a day hold the whole send), `maskNote`, `snapSendable`, `orderTargets`
  (recent first, up to 6, then A to Z; search by nickname and city), `sentSummary`.
- S61 is one quiet page: the snap thumbnail with "plant · Day N" and one privacy line, a search box, Recent as
  avatar circles, followers as rows with a check circle. Note chips and the note field appear only once someone is
  picked; the footer shows the picked avatars and Send to N. Share outside Nel is the header button.
- After sending, a toast names who got it, and the glass pill on the result photo says "Sent to N". One key per
  visit makes a retry safe. Offline keeps the picks and says to send when back online.
- S62: one large photo with "plant · Day N", who sent it and until when it stays, their note, a cheer back that
  counts as a cheer, and their garden. Gone, expired or blocked: one neutral line. Received snaps are Highlights in
  the digest (no push of their own) and show in the inbox with a send icon.

## Brand: the new Nel logo (Dec 2026)

- The founder's logo (design/brand/nel-logo-reference.jpg) is redrawn as vectors by `scripts/build-logo.py`:
  "n" and "e" traced at 8x and fitted with smooth curves (about 99.5% overlap with the reference), and the "l"
  built from measured geometry: the bar, the leaf as two circular arcs, and the cut around the leaf as two arcs.
  Colours from the reference: pill #F1EEE4, ink #121212, green #1CA144 (tokens logoPill, logoInk, logoGreen).
- One source, every use: `assets/brand/nel-logo.svg` (pill) and `nel-wordmark.svg`, the app icon, the Android
  adaptive icon (wordmark inside the 66% safe circle on the pill colour), the native splash, the web favicon, and
  `src/ui/logoGeometry.ts` for the in-app `<Logo>` (react-native-svg, sharp at any size).
- In the app: the launch moment (since 26 Dec 2026 "Rise", below; before that the logo faded in under a growing sprout), the
  first onboarding screen, and the credits card (the wordmark in one colour, the card's ink, since the card itself is
  green; muted with the card when the balance is negative).
- On the beige page the pill takes `logoPillOnPage`, one step darker than the page, so the pill reads the way the
  brand pill reads on its light ground; elsewhere it is the exact brand colour.
- The icon and native splash appear from the next app build; Expo Go keeps its own icon.

## Sign-in is quiet; pull to refresh is leaves (Dec 2026)

- The first screens of sign-in and onboarding show only the logo and the tagline: no plant scene and no "Hello".
  The plant stays where something is loading (the launch moment, setting up your garden).
- Pull to refresh (`LeafRefresh`, every page with onRefresh) replaces the system spinner. Pulling at the top lowers
  the page on a rubber band and the logo's leaf comes in, turning upright as you pull; at the refresh point it
  settles with one light tick. Let go there and the page rests 64 px down while three leaves drift and sway behind
  it (at least 0.9 s, at most 10 s, until the page's data is back). Then the page springs back and "Refreshed"
  shows for about a second in a small see-through note, with one soft water-drop sound (refresh.m4a, 0.35 s,
  -16 dBFS: a quick rising "plip", no noise or chime). Offline it says so and
  stays silent. A short pull springs back without refreshing; a sideways swipe or a scroll up is never a pull.
- The pull is a react-native-gesture-handler Pan (manual activation: only a downward drag at the very top) that runs
  simultaneously with the scroll view's own native gesture, and every end, cancel or take-over finalises it (refresh
  or spring back). Raw touch events were not enough: Android's scroller claimed the drag halfway and the page stuck.
  The page moves by a transform on the native driver. Lite mode and Reduce Motion: a still leaf, no falling, no sound.
- The leaves are small (8 to 12 px falling, 14 px on the pull): a curved leaf with a light-to-deep green gradient, a
  pale midrib and a stem, and a white glint that flashes as the leaf turns to the light. Five fall at once, each on
  its own lane and pace, swinging like a pendulum, tilting into each swing, falling faster at the bottom of a swing
  and lifting a little at its ends, easing in from rest.

## Part 30: Polls, Notify me and the ideas board (PRD 7.6, S34)

- Rules in `domain/polls.ts`, tested: `canVote` (once per account, while open, grower questions for growers only),
  `resultsVisible` (after you vote or once closed, so counts never steer a vote), `percents` (whole numbers that add
  up to 100), `marketPromptDue` (after Day 5 or a first harvest, at most every 2 weeks, never after voting),
  `thresholdProgress` (the city's share wanting it and Notify-me taps, both needed), `sortIdeas` and `canUpvote`.
- The service hides counts until you vote (null, not zero) and returns the city's distance from the threshold.
- Play is now "your say first": open polls, closed polls with results, the ideas board (building, planned,
  considering by votes, shipped last; one upvote per idea), and a small note that games come after launch.
- A poll is one quiet card: when it closes, the question, answers as soft rows. A tap votes; the results then fill in
  behind each answer, your pick marked, with the total. Build polls (marketplace, selling) add Notify me, the line
  "Voting does not promise a launch" and the threshold in plain words with where the city is now.
- The marketplace poll also comes to My Garden as the same card when due, with Not now (back in 2 weeks).
- "Buy from neighbours · Soon" on a harvest reveal counts interest once per harvest.
- Pull to refresh: the "Refreshed" note is smaller and see-through, and the sound is one soft water drop.

## Part 31: My insights and the weekly Sprout+ card (PRD 22.8.2, 22.8.3; S57)

- Rules in `domain/myInsights.ts`, tested: the streak calendar (`calendarWeeks`, Monday-first weeks as columns,
  today on the right; `longestRun`, where a freeze or pause keeps a run and a miss ends it), rhythm (`weekdayCounts`,
  `bestHour` only after 7 check-ins), harvest pace against the plant's guide window (`harvestPace`), harvest size
  (`yieldTrend`), the feeding comparison (`compareFeeding`: two ways of feeding with 2 finished grows each, or it says
  how many more), hot-weather pattern (`hotWeatherDelta`: 2 hot and 2 mild harvests), and `plusCardDue`.
- One card per question, each led by one number: Streak (calendar and key), Rhythm (usual hour, weekday bars,
  passed-first-try trend), Harvests (days against the guide band), Feeding ("a pattern from your grows, not proof"),
  Weather in the city, City rank, XP and credits, Watchers (cheers per check-in, followers). Sections with too little
  data say what will fill them instead of drawing an empty chart. Charts are plain SVG lines and views (`ui/Charts.tsx`),
  no axes or gridlines, each with a spoken description.
- Without Sprout+ (free, expired, refunded) the page is a clearly marked sample, never the grower's own numbers, with
  one button to Sprout+; after a lapse it says nothing was deleted. With Sprout+ it is the grower's own record, with
  Export my data. Only their own data; the city is the finest place shown.
- The calendar is always 12 weeks, cells spread edge to edge; a new grower sees faint blank days before their first plant.
- The weekly Sprout+ card on My Garden: a single quiet row (the row opens the plans, a cross puts it away). At most
  once a week, not in the first week after joining, never with Sprout+, a pending purchase, account hold or billing
  unavailable, never when a streak is at risk, and never on a day the poll card is showing or was put away.
- My insights lives in the drawer next to Sprout+ (marked "Sample" for free growers).
- Google Play Billing: the purchase already goes through one service call with an idempotency key; the dev build swaps
  the preview's instant trial for Play Billing and the server sets the entitlement from Play's notifications. Expo Go
  cannot load the billing module, so this waits for the first dev build.

## Water press for primary buttons (22 Dec 2026)

- Reference: a web "water ripple button" the founder shared (MIT; WebGL and CSS). Kept read-only in
  `reference/water-ripple-button/`; rebuilt natively in `src/ui/WaterButton.tsx` with React Native Animated on the
  native thread, react-native-svg and expo-linear-gradient. No new dependency, nothing that needs a licence.
- What it does: on press the body sinks to 97% and squashes (area kept), tilting up to 5° toward the finger; a soft
  light blooms at the touch and three rings spread and fade (the trailing ring has a touch of Magic Green on the
  black button). On release it springs past rest and wobbles like a small water balloon, settling in about a second;
  the label follows half a beat late and drifts 2 px toward the finger. A soft oval of light at the top-left slides against the tilt. The web preview leaves the 3D tilt out (browsers stop
  clipping rounded corners under a 3D transform); phones get the full tilt.
  The WebGL refraction of the label is left out (it would need a GL surface per button).
- Physics live in `@nel/shared` (`theme/water.ts`), tested: a firm press with little bounce, a soft release
  (damping ratio about 0.24) that settles under 1.4 s, the label slower than the body.
- Colours: black buttons keep black, lit a step lighter (#242422) at the top-left; green buttons keep Magic Green,
  lit with a lighter green. Rings are white; nothing outside the brand palette.
- Applies to every primary and accent `Button` across the app; secondary, ghost and danger keep the plain press.
- Fallback, always: the plain button (same size, colour and label, 0.98 press) is used in Lite mode, with Reduce
  Motion, while disabled or loading, and whenever the water cannot run. The water layer sits in an error boundary
  that swaps in the plain button and turns the water off for the session; a watchdog turns it off if ring
  animations come back over 0.6 s late twice in a row or over 2 s once (a struggling phone). The hit area never
  moves. Preview controls have a "Water buttons" switch to compare.

## My insights v2: Nel's analytics home (22 Dec 2026)

- All analytics live on My insights, and all of it is Sprout+ (free and lapsed growers see the same page as a
  clearly marked sample). Benchmarked on the founder's references: a tick-mark score gauge, KPI cards with change
  chips, workload-style bars, a dot plot with a threshold, a radar against a target, dual lines, mirrored bars, a
  segmented bar and dotted progress rows.
- A range switch (7, 30, 90 days) drives the garden score, the four headline numbers (each against the period
  before), rhythm, snap health and weather. The calendar (12 weeks), plants, rank (monthly) and credits (8 weeks)
  keep their own spans.
- Garden score (tested, `gardenScore`): half consistency (days snapped of days due; pauses excluded), three tenths
  snap health (the average quality of check-in photos), one fifth the share of snaps in the Morning Window.
- Needs attention: at most three, most urgent first (`sortAttention`): streak at risk, ready to harvest, poor recent
  snaps, needs help, missed days. Each opens where to act (the camera or the plant).
- Cards: Garden score · Needs attention · Check-ins, Snap health, Cheers received, Credits earned · Streak calendar ·
  Check-ins by day (tap a bar) and by hour (dot matrix, usual hour highlighted) · Snap health per snap with the
  60 line (tap a dot) · Garden balance radar (consistency, snap health, morning, harvest pace, watchers, variety vs
  a target of 70) · My plants (dotted progress, open the plant) · Harvest pace · Feeding · Weather in the city
  (high and humidity, tap a day; hot-weeks pattern) · City rank by month · Credits earned and spent by week, XP ·
  Watchers (cheers per check-in, followers, how they cheer).
- Charts: `src/ui/Viz.tsx`, react-native-svg on our tokens (new: chartFill, chartGrid, chartHatch, chartEmpty,
  chartDeep). Bars grow in once; the gauge fills tick by tick; all still in Lite mode and with Reduce Motion. Each
  chart has a spoken summary; tapping reads one value in a dark tip.
- Long ranges are shortened for small charts (`bucket` averages, `bucketSum` totals, 14 points at most).
- Snap health per check-in: the preview derives it from the outcome; the server keeps the capture's quality score.

## The reference water engine on main actions (22 Dec 2026)

- The founder asked for the reference water button's own code, so the press is exact. Large primary and accent
  buttons (`size="lg"`: the main action of a screen) now draw the reference engine itself: its WebGL shader,
  spring physics, light, refraction of the label and its CSS, copied unchanged into `src/ui/water/engine.ts`
  (MIT). Nel's only edits are marked "Nel:": exports, an input API, and `!` guards for strict TypeScript.
- It runs as an Expo DOM component (`src/ui/water/WaterGL.tsx`, `'use dom'`): a small transparent webview on
  phones, plain DOM on web. New dependency: react-native-webview (MIT, in Expo Go).
- Colours: the engine's `--ui-water-*` variables in Nel's palette (`WATER_GL_THEME`): black buttons are deep ink,
  lit at the top-left, with a Magic Green glow; green buttons are Magic Green with a lime glow.
- The native button stays the real button: hit area, tap, haptic and accessibility. The webview takes no touches;
  the finger is sent to it (down, move about 30 times a second, up), so the pull, stretch, wake and snap-back work.
- Safe by default: the native water draws until the surface reports it is drawing; the label stays native until
  the surface has the app's own fonts (Jakarta, Noto Tamil, Noto Kannada, the icon font) and the label fits on one
  line. Not ready in 2.5 s, no WebGL, or an error: the native water stays, and two such failures turn the engine
  off for the session. At most 3 surfaces live at once. Lite mode, Reduce Motion, disabled and loading keep the
  plain button. Medium buttons keep the native water. Preview controls: "Water GL (reference engine)".

## Splash and the games on the way (22 Dec 2026, Part 32)

- Splash (PRD 8.4): drops fall from a cloud for 30 seconds; slide the pot under them. A drop is 1 point, a golden
  drop 3; the seedling in the pot grows with the points (5 stages). About 42 drops a round, never two at once.
- The server picks the round (a seed); the phone builds the same drops from it (`splashSchedule`, a fixed PRNG)
  and sends back only which drops it caught. The server scores them and checks the timing (at least 28.5 s of
  play, at most 10 minutes), so a score cannot be typed in.
- The daily bonus (IST day): up to 25 XP and 5 credits on the first round with points (30+ = 5, 15+ = 3, 5+ = 1
  credit). A round of 0 leaves the bonus open. More rounds are for fun and keep the best score.
- Offline: a round still plays on a local seed, for fun; it is not counted and the bonus waits. Leaving the app,
  Android's back or Pause stops the clock and every drop; ending a round does not count it. Lite mode turns games
  off. Reduce Motion keeps the drops but drops the pot's bob. Sound is the water-drop cue, off with the sound setting.
- Phase 2 teasers (PRD 8.5): Spot the Difference, Virtual Garden and Seed Merge, one line each, with Notify me
  (counted once a person, like the poll's). Splash leads the Play tab; the teasers follow the ideas board.
- The ledger shows the bonus as "Splash daily bonus" (`game_bonus`).

## Part 33: edge cases, accessibility, Tamil and Kannada, performance (22 Dec 2026)

- Every PRD 16 case is mapped in `docs/edge-cases.md`: handled in the app, added now, or waiting on the backend
  (Phase 6), the console (Phase 7) or release work (Phase 8).
- Added in the app, as tested rules in `packages/shared`:
  - Society and college boards open at 5 people; the picker shows how many have joined.
  - Last month's boards settle 6 hours after the IST month end, and Ranks says so.
  - After a harvest with nothing growing, the streak rests 3 days, and the Garden says until when.
  - A wrong plant can be swapped once within 48 hours (plant menu). Day 1 restarts; the streak, XP and snaps
    stay.
  - Out-of-season starts get a calm note in the guide, never a block. The months are a draft for the expert.
  - The console can declare a regional weather pause (heat, rain, cyclone, flood) for named cities. The Garden
    shows it and streaks are protected. Preview controls switch it on and off.
  - A digest or reminder time changed today starts tomorrow.
  - A link opened while signed out waits for setup, then opens. Only the link the app was opened with is kept.
  - Before sharing a card or sending a snap: check the photo shows no door number or name board.
- Language: the service answers in the app language, as the real server will from Accept-Language. Errors,
  poll questions and options, the ideas board, inbox lines and plant tasks are translated
  (`src/i18n/server.ts`). A test fails if the service gains a message with no Tamil or Kannada version.
- Also translated now: city names (Bengaluru shows as பெங்களூரு and ಬೆಂಗಳೂರು; English stays the key), the
  locked plants' lines, and the crash page. The Tamil Play tab is ஆட்டம், so it fits.
- Long words: card titles and lines, attention rows, stat labels and poll captions wrap to two lines, never
  cut. Following is a tick; its words stay in the screen-reader label, so they never crowd the name.
- Contrast (WCAG AA, tested):
  - Faint text is #66645E, 4.6:1 on the shell. The old grey stays only for hairlines and disabled icons.
  - Green text is #13713D. Danger is #B3362F.
  - The faint and muted greys are now close. Size carries the hierarchy.
- Audits run with the tests:
  - No raw colours in screens.
  - Every Pressable has a role and a label.
  - No English copy typed into screens, toasts or labels.
- Performance: the Watch feed paints its first 4 posts at once and mounts the rest just after the tab
  settles. The Splash HUD redraws once a second. The Android bundle is 5.2 MB; assets are 9 MB.
- Stubs that said "arrives in a later phase" in English:
  - Feeding opens the first plant's page.
  - Privacy opens Privacy.
  - The nearby cards lose their dead heart button.
  - Search, Ask a grower and Plant SOS say "This arrives in a later update" in the app language.

## Search (23 Dec 2026, Part 34)

- One Search for plants, problems and growers. Open it from the Garden search bar or the Watch search button.
- Plants:
  - Match in all three languages at once.
  - Also match the kitchen names people type in English letters (kothamalli, vendhayam, bhindi; draft list
    for the expert).
  - Locked plants show and open their unlock sheet. A plant you grow opens its page; an open plant opens its
    start.
  - Searched on the phone, so plants work offline.
- Problems: the Plant Doctor's symptoms, in the app language. Shown only with a plant growing. A tap opens the
  Doctor for that plant at the first question.
- Growers:
  - By nickname only: 2 letters or more, at most 10, never private or blocked.
  - Shown as city and distance band, plus what they grow now.
  - The server allows 30 searches a minute (PRD 16.2: nobody combs the list). Results stay for a minute, so
    retyping costs nothing.
  - Following from a result updates in place.
- Recent searches stay on the phone: 6 at most, cleared with one tap. Typing waits a quarter second before it
  searches.

## Plant SOS, Plant Medic and save-the-streak rescue (23 Dec 2026, Part 35)

- Asking for help (PRD 7.4):
  - From a plant's page, the Plant Doctor ("Ask growers for tips") or Crop failed ("Ask growers for help first").
  - The grower picks what they see, or Not sure.
  - Followers and public growers in the same city see the plant, its day and the city, never finer.
  - One SOS per plant, open 3 days, then a quiet day before the next.
- The app suggests asking when it sees mold signs, a vitality drop of 20 or more, or two missed days. It never
  posts for the grower.
- Tips:
  - Helpers pick one tip each from a reviewed list of 11: no free text at launch, so no medicines or chemicals.
  - Expert tips carry a badge.
  - The grower taps "It helped"; the helper earns 5 XP and 5 credits once.
  - 3 tips marked Helped make a Plant Medic.
- The Plant Medic board lists plants that need a tip, unanswered first. Open it from Watch (one quiet row, only
  when some plant needs a tip) and the menu.
- Rescue (PRD 7.3):
  - The grower opts in on Streak ("Let followers save my streak"); it is off until chosen.
  - From 9 pm IST, with a streak of 5 or more, no Freeze and no snap today, followers see the ask.
  - A gift earns the giver 50 XP and the Rescue Hero badge.
- New badges: Rescue Hero and Plant Medic, as stickers in the same style.
- More of what the service says is now translated: snap hints, task lines and every message table. The language
  test now scans all of them.

## Part 36: Grower chat (PRD 7.13)

- Who can chat: two growers of the same plant (growing now, or harvested in the last 30 days) who follow each other,
  or who are in the same city. Watchers use Plant SOS instead. Followers-only and private growers take requests only
  from people they follow back.
- Every chat starts as a request. The other grower sees the plant, both Day N counters and the first message, and
  accepts or declines. A declined grower is not told why.
- Where to ask:
  - "Ask a grower" on the plant hub: up to 5 growers, nearest your day first, with nickname, Day N, city and band.
  - Message on a grower's profile, when you grow a plant they grow now.
  - "Ask someone growing this" in Plant Doctor, with the struggle tag filled in from the symptom.
- Messages are 200 characters. Quick questions are chips in the reader's language; a tap in the chat sends one.
  A struggle tag can go on the first message. Today's snap can be attached only if today's check-in exists; it
  points to the stored photo, so chat adds no new media.
- Phone numbers, links, UPI IDs and emails are masked before saving; the bubble says "Contact hidden".
- Limits: 5 new chats a day, 20 messages per chat a day, closed after 7 quiet days, deleted 30 days after the last
  message. The composer shows the reason instead of the field when a limit applies.
- "That helped" on a reply gives the helper 5 XP once.
- Messages is the Inbox's third tab. Requests come first, then chats by the newest line. The drawer's count adds
  chats waiting on me (an unread reply or a request).
- The chat is a full screen with the plant pinned at the top. While it is open it refreshes every 15 seconds
  (Supabase Realtime later). Mute, block and report are in its header menu; Report is the same sheet as on profiles.
- Sample data: Priya has sent a request about mustard; Farhan (coriander, Bengaluru, public) is someone to ask.

## Part 37: Learning Hub and Ask a farmer (PRD 7.8)

- The Learning Hub opens from the menu and from "Learn about this plant" on a plant page (then it starts filtered to
  that plant).
- Items are videos, field tips, interviews, myth-or-fact and seasonal advice, from verified experts (a tick by the
  name). Titles and text show in the app language. A video is spoken in one language and lists its subtitles; the
  row says "In Kannada, with subtitles" only when that differs from the app language.
- Quick filters, not a filter sheet: My plants, this season (summer March to May, monsoon June to September, the cool
  season October to February, on IST), my region (Bengaluru or Tamil Nadu, only when the city is in one), and my
  language. An item with no crop, season or region tag applies to all.
- Order: pinned first, then my plants, this season, my language, newest.
- Videos open on YouTube; no player is embedded, so no WebView and no extra package. Only https youtube.com and
  youtu.be links are accepted (tested). Lite mode shows no photo and says the video opens only when tapped; offline
  keeps the text readable. Sample items have no video link and say so on the photo.
- Saved is the second tab (200 at most). Save shows at once and rolls back if it fails.
- Ask a farmer: one session a month with a farmer or horticulture student. People ask (10 to 140 characters, 3 a month,
  contacts masked) and upvote (10 a day, never their own, taking a vote back is free). Questions and votes close two
  days before the session at IST midnight. A near-copy of an open question (most words the same) is refused with a
  pointer, and that question is highlighted for an upvote.
- Board order: answered, then picked for the session, then by votes, then oldest. An answered question opens its
  Learning Hub item; the item shows the question it answers.
- A live session links to YouTube Live (chat off, reactions only).
- Report sits at the end of every item (no block switch for content).
- The words "learn." were taken by the failure lessons, so the Hub's translations use "lh.".

## Plant page redesign (Part 37a, founder's references, 23 Dec 2026)

- The plant page (S21) and someone's plant page (S14) open with a hero, not a photo:
  - The name in large type, the stage and the start date, and the status pill under it. The bar keeps only Back
    and the menu.
  - Four numbers in one row under the plant and its snaps (the founder's call, 23 Dec): Day N of M, days in a row (this plant's counted snaps; today never breaks the run
    while it is open), Harvest (in N days, Ready, Done) and Watching. Someone's plant shows cheers and "grew it
    too" instead of the harvest and watchers.
  - The plant's illustration stands on a soft podium (a ring, its shadow and a Day N tag). It sways slowly and
    wiggles on a tap. It stops when the page is covered, in Lite mode and with Reduce Motion.
  - The latest six counted snaps sit under it as thumbnails. A tap shows that snap in the plant's place; the first
    thumbnail brings the illustration back. Lite mode and hidden photos show no thumbnails. Data saver loads a snap
    only when its thumbnail is tapped.
- The illustration is the plant's picture on garden cards, past crops and profile plant lists too. The garden card
  keeps the latest snap as a small round inset, so the grower's own picture still shows. It is a local WebP (110 KB),
  so it costs no data and shows in Lite mode. One sprout stands in for every plant until per-plant art arrives.
- Order on the page follows what needs the grower first: hero, then anything urgent (needs help, paused, harvest
  ready, SOS), then today's card, Ask a grower, insights, day by day, and More for this plant (unchanged).
- Today's card (after the founder's "watering schedule" reference):
  - The week around today, one column per day: date, weekday and how it went. Today is dark.
  - Today's care steps as round checks; ticking never touches the streak.
  - One action at the bottom: Snap Day N (a quieter "Snap today (optional)" on a slow crop's off day). Once today's
    snap counted, it says who got it ("Sent to Karthik and Meena", Send more). If nobody has it yet, "Send today's
    snap" opens the send screen.
- Insights: rows of two that share the taller card's height. Each card has the icon in a soft circle on top, then
  the title and its line, so every card lines up.
- Day by day: a rail of every day (Day N, date, how it went), the picked day dark, then that day large (the snap
  4:3, how it went, the stage and the plant's line).

## The moment after a snap, and refresh on the plant page (founder, 23 Dec 2026)

- The day's first counted snap opens the streak splash before the result (and before sending):
  - The deep brand green, soft light rays turning slowly, and a gold glow that breathes.
  - A plump gold star springs in, and the streak's number inside it counts up by one with a pop and a success tap.
  - "N day streak!" sits under the star, with the last seven days as gold coins (today's coin pops in), one line,
    and a white "Let's go!" button. Android Back closes it too.
  - It shows once a day (the date is kept on the phone). Later plants that day get a smaller confetti burst over the
    result instead. Late snaps from the offline queue get neither.
- Confetti flies like paper: a seeded burst (the same snap draws the same burst), launched mostly upwards, slowed by
  air drag, falling slowly, fluttering sideways, spinning and flipping. It uses golds, leaf greens, a warm peach and
  white.
- One Animated clock drives every piece through sampled positions on the native thread, so no JavaScript runs per
  frame. Lite mode and Reduce Motion show the final state with no confetti and nothing looping.
- The plant page refreshes on pull: everything on it is fetched again (keyed by the grow or its plant), and the leaf
  stays until the answers are in.

## Day by day as a calendar (founder's reference, 23 Dec 2026)

- Day by day is now one light card: weekday letters (Monday first), one row per calendar week of the crop and one
  circle per day. Days outside the crop stay empty.
- A snapped day has a leaf in a green ring, and days in a row sit on a soft green band. Today is a black ring
  (green when snapped). Missed, frozen, paused and waiting-for-review days keep a quiet icon, and days to come are
  faint rings.
- No photos here: the snaps sit under the plant at the top of the page.
- A tap on a day says, under the grid, how it went, the stage and the plant's line.
- The footer gives this plant's days in a row and Day N of M.
- The same card is on someone's plant page.

## The streak splash on every snap, a colour a day, and what it says when a day was missed (23 Dec 2026)

- Every counted snap opens the splash now, not only the day's first. Late snaps from the offline queue still go
  straight to the result.
- The background changes every day: seven themes, none of them green (lagoon, plum, sunset, ocean, clay, berry, indigo) in a fixed
  shuffled order, one step a day. Two days running never share a colour, and every phone shows the same one on
  the same day. Each theme passes contrast for white text (tested).
- What the splash says comes from the real streak engine (`recordCheckIn`), through `streakStory`:
  - Start: first snap ever. "Your streak starts today!"
  - Keeps going: "{n} day streak!". Days 7, 14, 30, 50 and 100 get their own line and more confetti. A streak
    bonus shows as a small chip.
  - A freeze saved a missed day: the number still goes up. A frost chip says which day was saved, and the line
    says how many freezes are left (or that it was the last one). That day shows as a frost coin in the week.
  - The streak ended (missed days, no freeze): a kind "A fresh start". The number goes from 0 to 1, the line says
    how long the old streak was and when it ended, and a chip offers the comeback (3 days in a row wins a freeze)
    or the best streak so far. Missed days show as a small cross in the week. No red, no blame.
  - Back from a pause (or a weather pause): "Welcome back!", the streak kept, with a "Paused for N days" chip.
    Paused days show as a plane in the week.
  - Another plant the same day: "{plant} counted too". The number stays and there is less confetti.
- The week under the star shows the last seven days: snapped (gold), saved by a freeze (frost), paused (plane),
  missed (cross) or nothing yet. Screen readers hear each day's state.
- Preview controls can set up each story for the next snap: keeps going, a freeze saves a day, the streak ends,
  back from a pause.

## Ask a grower and Day by day fold away (founder, 23 Dec 2026)

- Both sections are now accordions (`src/ui/Accordion.tsx`): one light card, a header with an icon, the title, a
  one-line summary and a chevron that turns. Tapping the header opens or closes the body.
- Closed, each one still says something useful. Day by day shows "5 days in a row · Day 6 of 12". Ask a grower
  shows "Farhan and 2 more grow coriander too".
- Both start closed, to keep the plant page quiet. Whatever the person leaves open or closed is remembered on the
  phone and holds for every plant page, theirs and other growers'.
- The body mounts on first open and stays mounted, so a picked calendar day is kept. Opening grows the card to the
  measured body and fades the content in. Once open, the height is natural again, so a new line or Large text is
  never clipped.
- Closed content can't be tapped and screen readers don't read it. The header says expanded or collapsed.
- In Lite mode and with Reduce Motion it opens and closes at once, with no animation.
- Inside the accordion the calendar drops its own card and footer, because the header already says the run.

## The plant hero swipes, and the podium is a glowing cloud (founder, 23 Dec 2026)

- The hero is a carousel now. It opens on the plant's illustration, and swiping left goes through the snaps,
  newest first (up to 6).
  - The page leaving zooms out and dims a little, and the page coming in zooms up to full size.
  - All of it follows the scroll position on the native thread.
  - The strip only takes sideways drags, so scrolling the page up and down is never caught by it.
- The thumbnails follow the swipe, with a light tick at the halfway point, and the picked one stays in view. A tap
  on a thumbnail scrolls the hero there. Pages passed on the way are ignored, so nothing jumps back.
- The illustration no longer carries a "Day N" tag, because it isn't a picture of that day and the tag was
  misleading. Each snap carries its own "Day N · date" on a dark scrim, so it stays readable on bright photos.
- The podium is no longer a line. It is soft clouds of light in the brand's greens and white:
  - a wide halo
  - two puffs that breathe slowly
  - a white core that drifts a little
  - five motes of light that rise and fade
  It dims a little while a snap is in front.
- Only the native-driven loops run. They stop when another screen covers the page, and the sway only runs while
  the illustration is the page in front.
- Lite mode and Reduce Motion get plain paging, a still cloud and no sway. Lite and hidden photos keep the
  illustration alone. Data saver loads a snap only once its page is reached.
- A new width (rotation, split screen) keeps the same page.

## Guess and Day compare removed; accordions made solid; instant care ticks (founder, 23 Dec 2026)

- **Guess (S16) and Day compare (S17) are gone from the product**, everywhere:
  - The Guess buttons on Watch posts, Today's Sprouts and other growers' plant pages are removed.
  - The guess sheet, the Compare screen, its route and the "Compare days" row on the plant page are removed.
  - The guesses section of the harvest reveal is removed, and the "Guess the harvest day" note chip on Send.
  - In shared: the predictions and compare rules, the service's `getPredictions` and `predict`, the sample
    predictions, their limits and XP, and their tests are deleted.
  - The watcher score drops prediction accuracy. It is now streak days, growers cheered, rescues and tips.
  - Reveals now go to followers only.
  - Weather stakes stay. They are a separate feed card.
- **Accordions can't get stuck any more.** The first open measured the body and then waited for that
  measurement, but on a phone it could arrive first. The card then stayed at zero height, so a tap did nothing.
  Now each open or close lands on its end state on a timer, and a body not measured within 400 ms opens at its
  natural height.
- Summaries are one line. Ask a grower reads "Karthik + 1 more grow this too" and has no lead line inside.
- Day by day comes first, then Ask a grower, as a pair with a small gap.
- Insight cards keep their subtitle to one line. Pests reads "Mold · 2 nearby", and hot weather reads
  "needs shade".
- **Care ticks are instant.** The tick shows the moment you tap, with a haptic and a small pop on the check
  (an optimistic update). Ticks on one plant go to the server in order, and only the last answer is written
  back, so double taps don't flicker. A failure puts that one step back and shows a message.

## The plant stands in soil and talks; its name moves into the bar; the plant's voice is gone (founder, 23 Dec 2026)

- **Soil, not a black disc.** The black oval under the pot was a bug: its gradient was defined in another SVG, which
  Android draws as solid black. The pot now stands in a low mound of potting soil (`domain/stage.ts` soilBed,
  `src/ui/Soil.tsx`):
  - dark loam shaded from a lit top to a darker rim, on a soft contact shadow
  - a fine texture of about 500 specks
  - about 150 grains of loam, sand, red laterite, pebbles and white perlite. They are small at the back and
    larger at the front, each with its own shadow and a top-left highlight.
  - a few grains spilled past the rim
  - the grains in front of the pot's base drawn over it, so the pot sits in the soil

  Grains are merged into about a dozen paths, so it draws as one cheap static picture. The soil is seeded by the
  grow, so each plant keeps its bed. Every gradient now lives in the SVG that uses it.
- **The plant talks** (`src/ui/PlantTalk.tsx`):
  - Every few seconds a node lights up on one of its leaves and pulses like a voice. A fine line draws up to a
    bubble, and a short line is typed out, each letter sharpening out of a blur while small voice bars move. It
    holds, then folds back.
  - The first line follows the day ("Snap me today!", "Thanks for today!", "Ready for you!"). Then twelve general
    lines ("Hey, sunshine!", "Missed you!", "Growing for you!"…) follow in an order seeded by the grow, in English,
    Tamil and Kannada. Tamil and Kannada type word by word, so letter clusters are never split.
  - The points it speaks from are per illustration (`plantArtAnchors` in photos.ts, fractions of the art's box),
    picked on the outer leaves so the line never crosses the drawing. New art brings its own.
  - The bubble is placed by `talkLayout` and always stays on the stage. The plant settles upright while it
    talks, so the line stays on its leaf.
  - Everything runs on the native thread. Timers clear when a line ends, when you swipe to a snap, when another
    screen covers the page or when the app goes to the background. A bubble not measured in time ends quietly.
  - Lite mode and Reduce Motion show the line still. Screen readers skip it: it is decoration.
- **The name in the bar.** Once the plant's heading scrolls away, "Mustard microgreens" moves into the bar with
  the bar's usual fade-in, at the bar's smaller size, on one line with "…" when it is long. It leaves again at the
  top. The bar store flips only when the heading's edge is crossed, never per frame.
- **The plant's voice (PRD 6.8) is removed everywhere**, as the founder asked:
  - the ⋯ menu item and its sheet
  - the on and off switch and your own line (`setVoice`, `GrowDetail.voice`)
  - the "plant's voice today" box on other growers' plants
  - the line after a counted snap
  - the lines on Watch posts, Today's Sprouts, the glow-up and the Day by day detail

  The talking node takes its place. The sample backend still makes a `caption` per day. Nothing shows it, and the
  real backend can drop it.

## Accordions rebuilt for rapid taps; soil as a rendered 3D bed (founder, 23 Dec 2026)

- **Accordion.** Quick taps could break it, because the measured, animated height could be interrupted half way.
  The height is no longer animated: the body shows or hides at once at its natural size, so the card is always
  exactly as tall as its content. On top of that, the content slides and fades in and the chevron turns, on the
  native thread. Every tap stops what is running and starts from a known value, so a burst of taps lands on the
  last state. The test taps it five times in a row and checks it is closed with its content hidden, then opens it
  again.
- **Soil.** The vector soil read as flat, so it is now pre-rendered art (`scripts/build-soil.py`, like the podium):
  - a height field seen from a little above: a soft, rounded cushion of coco-peat potting mix, with a flat top
    where the saucer rests
  - lit from the top left like the plant art, with a darker rim and soft occlusion around the saucer's foot
  - a mottled moist surface covered in about 12,000 lit grains: crumbs, clumps, sand, red laterite, coir fibres,
    and a few pebbles and perlite bits. Each grain is irregular, with its own highlight and shadow, and the front
    slope gets its share.
  - grains spilled on the ground and a contact shadow on the page
  - a second image of the grains in front of the saucer's foot, drawn over the pot, so it sits in the soil

  It ships as one small image per density: about 8 KB at 1x and 50 KB at 3x for the bed. Nothing is drawn or
  computed on the phone, so it costs the same for one user or a million. The vector generator (`soilBed`) and
  its tokens are gone.

## The plant talks from all round; sand falls when it is shaken; a crumblier rim (founder, 23 Dec 2026)

- **Talk from the sides and lower down.**
  - Points near the art's edges speak sideways at their own height: leaves, seeds and the pot's rim, left and
    right. Points along the top still speak upwards. The order mixes sides and heights.
  - The callout is short and bent: out from the leaf at about 45°, then a short level run into the bubble's near
    edge. Upwards it is a short line, bent once if the bubble had to move aside. No more long strings.
  - Beside the plant, a bubble wraps between words, never inside one, into a soft rounded box. A side too
    narrow (a small phone) speaks from above instead.
  - The line draws piece by piece from the leaf outwards and folds back the other way.
- **Sand falls when the plant is shaken.** A tap shakes the plant and about 16 grains come loose from the soil
  around the saucer. Each one hops off, falls under gravity, bounces once or twice (losing most of its speed),
  slides to a stop and fades, with two faint puffs of dust at the saucer's foot.
  - The paths come from a small physics run in shared (`sandSpill`, tested: never below the ground, settles,
    fades, same seed gives the same fall). One native clock drives every grain.
  - A new tap starts a fresh fall. A fall always clears itself on a timer.
  - Lite mode and Reduce Motion: no fall.
- **Crumblier rim.** The render adds about 3,400 grains along the rim all round, and more grains spilled onto
  the ground, thinning out away from the edge.

## The Garden: plant cards, a dot grid, Care in the header, a lawn to sign off (founder, 23 Dec 2026)

- The Garden / Care toggle is gone. Care opens from a pill in the Garden's header (`BarPill`, `app/care.tsx` showing
  `CarePage`). "Growing near you" is gone from the Garden.
- A faint dot grid with a soft green glow sits behind the top of the Garden (`DotGrid`), fading out as it goes down.
- Growing cards are `GardenCard`: the plant stands up out of the card's top edge, thin curved callouts lead from the
  pot to two stats (day of the cycle, days to harvest), then the name, its badge line and one action pill (Snap,
  Done, Paused, Harvest or Open). The last snap sits as a small round photo in the corner. `GardenAddCard` and
  `GardenCardSkeleton` share its size, so the carousel never jumps.
- The page ends with `GrassFooter`: "Touch grass, / literally.", the wordmark in a muted tone, "Tiny plants. Big
  streaks." and "Grown with ♥ in Bengaluru, India" (the heart sits where each language puts it). Under it a lawn grows
  up from behind the floating tab bar: three pre-rendered layers (`scripts/build-grass.py`, tiling sideways without a
  seam, roots fading out) each leaning from its roots on its own uneven rhythm on the native thread, near grass more
  than far. It runs only while the screen is in front, and stands still in Lite mode and with Reduce Motion. The
  screen takes `grow`, so on a short page the footer still sits at the bottom.

## Smooth (continuous) corners on every card (founder, 23 Dec 2026)

- Every card draws iOS-style continuous corners: plant cards, chart and KPI cards, insight cards, profile cards, stat
  and streak cards, banners, board rows, accordions, the plan picker, sheets' cards and the screens' own cards.
- iOS draws them natively (`borderCurve: 'continuous'`). Android and the web have no such curve, so `SmoothFill`
  paints the shape as one SVG path behind the card (`squirclePath` in `@nel/shared`, Figma-style corner smoothing
  0.6, tested), sized from the card's layout. The card keeps its border width (so nothing moves) and its plain radius
  for the shadow and clip; the smooth shape lies inside it. Until measured it paints the plain shape, so nothing flashes.
- Use one spec per kind of card: `smoothBox(SPEC)` in its style and `<SmoothFill {...SPEC} />` first inside it, or
  `<SmoothView spec={SPEC}>`. Photo cards (snaps, media) keep their photo's clip.

## Garden cards, lawn and plant talk refined (founder, 23 Dec 2026)

- Garden cards lose the curved callout lines. The plant now stands on a soft contact shadow, and the day and the days
  to harvest sit centred under it as two quiet chips. The dot grid behind the top has no colour wash any more (the
  green glow fought the dots). "Growing now" has more room above the cards.
- The footer drops "Touch grass, literally.": the wordmark, "Tiny plants. Big streaks." and the made-in line stay.
- The lawn is rebuilt in the app's clay style: rounded, cylinder-shaded blades with a satin shine, deep occluded roots
  and sunny tips, each blade its own green. It shows only when it can look right: not in Lite mode, not on Android
  before 9, not on a phone that draws under about 20 fps (measured once per session), and only once all three layers
  have loaded within 1.5 s (they fade in together); otherwise the space stays empty.
- The soil bed's cast shadow is gone: it ran past the image's foot and showed as a hard grey band.
- The plant speaks only from its top leaves into the band above the art, so each line reads on one line in a pill;
  a line too long for the width (Large text, a long Tamil line) is set up to 22% smaller, and only past that wraps.

## Locked plants stand behind a wooden gate (founder, 23 Dec 2026)

- A locked plant's sheet (Grow next) and its start page open on `LockedStage`: the plant in its soil bed behind a
  closed wooden garden gate (walnut posts, a brace and teak pickets that rise to the middle), with a brass padlock on
  an iron hasp. The plant shows over and between the pickets. The padlock swings once as it appears and again on a
  tap (light haptic); Lite mode and Reduce Motion keep it still. Pre-rendered (`scripts/build-gate.py`, about 40 KB at
  3x), so it costs no more than a photo.

## The lawn always shows (founder, 23 Dec 2026)

- The Garden's lawn is visible by default. Only Lite mode leaves it out. A slow phone (measured once the screen has
  settled, never while it mounts), Reduce Motion or Android before 9 keep it still instead of hiding it. It fades in
  as its layers load, and shows after 0.6 s at the latest; only a failed load leaves the space empty.
  (Before, a busy first moment in Expo Go could read as a slow phone and hide it for the session.)

## Garden rows, photo cards to start, locked cards behind the gate (founder, 23 Dec 2026)

- My Garden lists growing plants as compact rows (pick "C"): the illustration in a soft tile, name, one line (its
  state when that matters, else day and harvest), a thin cycle line, and one round action (Snap, Harvest, Done,
  Paused, Open). A dashed row starts another plant. The pop-out GardenCard is gone.
- Grow next shows plants you can start as photo cards (pick "G"): the photo fills the card, the name sits on a
  frosted panel with a round start button. The frost is the same photo blurred by the image itself, lined up under
  the panel (no live blur view). Lite mode shows the illustration on a tint.
- Locked plants on Grow next (picks "P3" with "P5"): the photo, dimmed, behind the wooden gate and padlock; the
  panel says what opens it, shows the progress, and offers both ways in: the credits unlock (opens the sheet, which
  still asks first) and Sprout+.

## The lawn fills the bottom of the screen (founder, 23 Dec 2026)

- The Garden's lawn is now a whole field (210 dp): it runs from the very bottom of the screen, behind and under the
  floating tab bar, up to the tips, far rows rooted higher than near ones over a deep green ground, so no page shows
  below the bar. The far grass is lighter and hazier, the near grass brighter. The sway angles are smaller, as the
  field is taller, so the tips move about as far as before.

## Fact of the day: five looks on trial (founder, 23 Dec 2026)

- The Garden shows the plant fact of the day in five looks with an F1 to F5 switcher above it, so the founder can
  compare them on the phone (`FactStyles`): F1 quote card with the plant as its byline, F2 "Did you know?" on lime,
  F3 deep green story card with the plant peeking in, F4 sticky note signed by Nel, F5 editorial line with no card.
  The Watch feed keeps the plain block until one is chosen. Colours are tokens (fact*), checked for contrast.

## Fact card F1, a year of lines, and the Garden promo carousel (founder, 24 Dec 2026)

- F1 (quote card) is the one look, on Garden and in the Watch feed. F2 to F5, the trial switcher and the Draft badge
  are gone. The card's byline names the plant, or for a general line its kind: Did you know, Grow tip, A thought,
  Why it matters.
- The library is our own: 365 lines, one per day of the year, in English, Tamil and Kannada (`domain/facts`, part1 to
  part8), mixed across four kinds so no kind runs more than three days in a row, plus nine marked days in 2027 (World
  Water Day, Earth Day, World Soil Day, National Farmers' Day and others) that win their day. Thoughts are original
  lines, never quotes attributed to real people.
- Why not a feed: there is no free, trustworthy source of short farming facts in Tamil and Kannada with a licence that
  lets us show it in an app. Our own library keeps tone, length (140 characters a language) and accuracy in our hands.
  Every line is `reviewed: false` until the horticulturist signs it off before go-live; the admin can then schedule and
  edit lines without an app release.
- Garden: a paging carousel under the search bar replaces the weekly Sprout+ nudge card. First slide, for free
  growers only and not while a streak is at risk: Sprout+ with the trial length. Then Snap, Ask a farmer and
  Leaderboards. It moves on every 5.2 s, stops for 7 s after a touch, stays still in Lite mode, with Reduce Motion or
  a screen reader on, and only runs while Garden is on screen. Dots follow the scroll on the native thread.

## Garden top, endless banners, clay art, slots badge, real grass (founder, 24 Dec 2026)

- Order under the search bar: today's word on the streak first (weather pause, streak at risk, or the snap nudge),
  then the banners, then Growing now. The nudge's look is being chosen from six calmer variants (S1 to S6); once
  chosen it replaces the nudge everywhere it appears.
- The banners loop without rewinding: a copy of the last banner sits before the first and of the first after the
  last, and landing on a copy jumps unseen to the real one. Copies are hidden from screen readers. Dots are tiny pills
  (round caps and a bar, so the ends stay round as they stretch) in a quiet grey; the lit one pushes the rest along so
  the gaps stay even. All of it on the native thread.
- Daily snap, Ask a farmer and Leaderboards use the founder's 3D clay renders (a camera, two speech bubbles, a 1-2-3
  podium), picked from the eight SVGs supplied for matching the sprout's style (the flat line art, the sketch and the
  laurel emblems were left out). The three are pictures wrapped in SVG, so `scripts/build-banner-art.py` takes the
  picture out, crops it, tunes it to its banner (camera blacks lifted on ink, bubbles warmed on clay, podium colour
  calmed on green) and writes a 480 px WebP (28 to 47 KB each), drawn with no fade. Earlier passes (ray-traced
  WebP, then hand-drawn vectors) are removed.
- The streak nudge is S2 (`StreakNudge`): a white card with a ring of how much of today is left, the flame in the
  middle, a short title and the deadline. Done for today: a full ring with a check, not a button.
- Garden row actions are calm: Snap now is a soft green circle with a green line camera (no solid green fill); done
  is a pale beige circle with a green check.
- Plant slots: the line under the garden is gone. A quiet "2/2" badge sits beside Growing now (its spoken label says
  the full slots line and when the next opens); when every slot is in use, the Start a plant row says when the next
  slot opens.
- The weekly Sprout+ card ("Your best time, harvest pace and what feeds best") is removed with its strings and hooks:
  the Sprout+ banner covers it.
- The lawn is redrawn as real grass: thin folded blades with a midrib, per-blade greens, deep shade at the roots and
  sunlit tips. Each layer now bends from its own roots, in gusts from the left that spring back a little past upright.
- Icon circles on cards (Care's action cards, info pills, Sprout+ on Leaderboards) follow the same calm style: a
  soft green circle with a green line icon instead of a solid green circle with a black icon.

## Sprout+ page, redesigned (S56; founder, 24 Dec 2026)

- Benchmarks: the founder's pricing reference (one calm card per plan, a soft light from its foot, a short checklist
  with a quiet last line, a dark button) and Strava's subscribe page (the price per month large with what is billed
  under it, a "Today / then" trial timeline, a plain Free and paid comparison). Sprout+ has one tier, so it is one
  card with a Monthly / Yearly switch (Yearly carries "Save 32%"), not three plan cards.
- Order: tag (7 days free, first subscription only), headline and one line, four benefits as icons; the switch; the
  plan card (₹49 / month billed monthly, or ₹33 / month with ₹399 billed once a year; four benefits; "Points, XP and
  rank are never sold" as the quiet last line); the timeline (Today: every plant opens, nothing is charged; the
  charge day with what is charged; how to cancel); then the buttons. Price, period, trial, charge date and how to
  cancel all come before any button (PRD 22.8). Maybe later stays the same size as the main button.
- Trust: "Paid via Google Play" and "No card details stored" under the buttons; Restore purchases always there;
  Free and Sprout+ side by side folded away (open on tap), its last row "Same for everyone".
- One source for every number: `plusOffer(plan, sub, today)` in shared (per-month price, billed amount, trial or not,
  charge and renewal days, saving), tested, so the card, the timeline and the button can never disagree. A returning
  grower has no trial: charged today, renews a period later. Monthly stays the default (the lower commitment).
- Load: nothing on this page calls the server except the grower's cached record; plans are in the app. One purchase
  key per attempt and a guard against a second tap in flight, so a busy store or server can never charge twice.
  No images except the small sprout mark; the glow is a gradient; the switch and the intro animate on the native
  thread and stand still in Lite mode or with Reduce Motion.
- No trial reminder is promised: the app does not send one yet. (Worth adding before launch, as Strava does.)
- Second pass (founder, 24 Dec 2026): the four benefit tiles under the headline are gone (the card's checklist says
  it); the checklist is lighter (regular weight, soft green ticks, more space). "How billing works" is folded; its
  closed line already says "Free until {date}, then ₹{price} a month/year" (or "₹{price} today, renews on {date}"),
  so price, trial and charge day are read before the swipe even closed.
- The main step is pinned at the bottom: a swipe to start (`SwipeButton`). Let go past half way and it runs on and
  starts; before half way it springs back. A light tick at the half-way mark, a success tick on start; a tap only
  nudges the thumb. With a screen reader it is an ordinary button. Under it, one line: "Cancel any time in Google
  Play · Restore purchases".
- Restore purchases asks first (a sheet: what it does, that nothing is charged); found, it goes back to where the
  grower came from; not found, a toast.
- "Maybe later" is removed, a change to PRD 22.8 the founder chose: the header's back arrow is always there and is
  the way out, and one main step keeps the pinned bar calm.

## Cheers: one button, hold for the four, double-tap the photo (founder's pick A + B, 24 Dec 2026)

- The row of four round stickers is replaced everywhere (feed posts, the plant page, a received snap, the sprouts
  player) by one Cheer button (`src/ui/Cheer.tsx`), after LinkedIn and Instagram. The stickers are now emoji, the
  phone's own (Noto on Android): 💧 Mist it, 🥬 Crisp, ☀️ Sunshine, 🌱 Sprout power (`CHEER_EMOJI`).
- Tap: Sprout power (`DEFAULT_CHEER`). Press and hold 320 ms: the four rise in a tray above the button (light tick,
  one after another); slide across and the one under the finger grows and shows its name (a tick each change); let
  go on one to send it, back on the button to keep the tray for a tap, anywhere else to cancel. The pick flies into
  the button, which turns soft green with its emoji and name, pops, and bursts a small ring of copies.
- Double-tap a post photo: a big Sprout power pops over it with a burst and is sent through the same button, so both
  show one pick; a single tap still opens the plant page (after the short wait a double-tap needs). The sprouts
  player keeps its taps for pause and play, so there it is the button only.
- Edge cases: the quick checks (own plant, already cheered today, the daily cap) run before anything shows, so a
  refused cheer never flashes in; a pick shows at once and goes back if the service says no; a second cheer, tap or
  double-tap only says "You cheered this plant today"; a received snap's cheer can still change or be taken back;
  one tray open in the app at a time, closed by a pick, a scroll, a tap on a photo, six quiet seconds, or leaving the
  screen; screen readers get "Cheer" / "Cheered: Sunshine" with an action for each of the four; Lite mode and Reduce
  Motion keep every step without the flying, popping and bursting.
- Performance: native-driver animations only; the tray, the flyer and the bursts exist only while they play, and
  the post is memoised, so a long feed carries no extra views or running animations.
- The Wall of cheers (profiles, harvest reveals) shows the same four emoji with their counts.
- The finger's hit test over the tray is done in screen points from the button's place when the hold starts, and
  the tray lets touches through while that finger is down, so the slide works the same on Android, iOS and the web.

## Your profile, redesigned: mascot, green tick, one line of trust (S46; founder, 24 Dec 2026)

- **No photos of people, ever.** You appear as a mascot: frog, bunny or hedgehog, from page-mascot (Kamran Ahmed,
  MIT; the licence and what we changed are in `assets/mascots/SOURCES.md`). Only three, so the choice is quick and
  every one suits a garden. A new account gets one from its id (`defaultMascot`, the same every time); the pencil on
  the hero changes it, saved at once and put back if the server says no.
- **The mascot is alive, but cheap.** Each frame is a cell of a 3 × 3 sprite sheet moved behind a clipped circle, so
  nothing decodes or re-lays-out per frame. It blinks and glances on its own, turns its head towards a finger (hold,
  then drag; a mouse hovers), and a tap boops it (blink, then heart, sparkle or grin, with a squash); four quick
  boops make it dizzy, and after 45 s untouched it dozes until touched. The idle loop runs only while the screen is
  in front and the app is open; Lite mode and Reduce motion keep it still (a boop still answers). Sheets are 864 px
  WebP (about 90 KB each, six in all) and a 144 px face for lists and the drawer.
- **Hero, top to bottom:** soft cover (green to beige with the dot grid), the mascot over it with the pencil, the
  nickname with the tick, "Bengaluru · Growing since December 2026", the role and privacy pills, the verify nudge
  (only until verified), Followers · Following · Day streak (Following and the streak open their pages), and one
  line: "Others see only your nickname and city. Your number and email stay private." It opens Privacy. Every
  other section of the profile is unchanged; "Verification" joins Wallet and Leaderboards.
- **The green tick means both a phone number and an email were confirmed with a code** (`isVerified`, which also
  refuses a flag without its value). The sign-in code already confirms the number, so most people need only the
  email; the nudge names what is missing. On a grower's profile the tick shows after the name and a tap explains it
  in one line; the details themselves are never on any public record (`GrowerProfile.verified` is a boolean, and a
  test checks no contact field leaks).
- **Codes for a number or an email follow the sign-in rules** (6 digits, 5 minutes, a new one after 30 s, 5 tries)
  plus at most 5 codes a day per account, so nobody can flood someone else's phone or inbox. A value already used
  by another account is refused, and so is re-confirming the same one. Only the masked value ever comes back
  ("s•••••s@gmail.com", "+91 98••• ••210"). The shine on the tick is a light band sweeping every few seconds,
  native driver, off in Lite mode and with Reduce motion.
- Shared hooks `useLatest` and `useAppActive` moved to `src/lib/live.ts` (Cheer, PlantTalk and the mascot use them).

## Round of polish (founder, 24 Dec 2026, afternoon)

- **Plant art:** the founder's radish and coriander illustrations are the first per-plant art (`scripts/build-plant-art.py`:
  cropped to the drawing, 900 px and 240 px WebP at quality 90, visually the same as lossless at a quarter of the
  size: 143 KB and 168 KB, thumbs about 21 KB). Each plant now carries its own width / height (`plantArtRatio`), so
  the stage, cards, rows and sheets lay out wider art without waiting for the file. PlantTalk has anchors for both.
- **Mascots: men and women too.** Nine in three groups (Animals, Men, Women; `MASCOT_GROUPS`), picked with a
  segmented control that opens on your own group. Defaults stay animals: the app never guesses anyone's gender.
  Names describe the drawing (Beard, Turban, Cap; Glasses, Headscarf, Curls). Sheets re-encoded at 720 px (all nine
  about 1.2 MB).
- **Garden banners:** the illustrations are smaller, tucked into the corner and cut by the card's foot, at 90%
  opacity, so the words lead. Leaderboards has its own calm dusty teal (`promoDusk`, white 5.8:1), no longer Sprout+'s
  deep green.
- **The lawn moves like grass:** each layer is a spring pushed by gusts of uneven strength (overshoot, wobble,
  settle), the near grass softer and leaning further (up to 7.6°), the far grass a beat later. A sideways brush of
  the finger bends it and a flick swings it back with the finger's speed; vertical moves still scroll. Same art, same
  rules for Lite mode, Reduce Motion and slow phones.
- **Care:** the subtitle moved to a faint line with an icon under a quieter "More help is coming" card
  (`ComingSoonCard` note, `QuietNote`). Grow next's "Easy plants for a balcony…" got the same treatment at the
  page's end. Growing now rows leave room above the leaves.
- **Locked plants:** no gate or padlock any more. The photo (or the art on its stage) is softly blurred with one
  frosted lock disc over it (the art's blur is pre-rendered on a padded canvas, `scripts/build-locked-art.py`, about
  26 KB each, so it fades out instead of stopping at a hard edge, and the phone blurs nothing), which wobbles as it appears and on a tap. The locked sheet is two panels (free path with
  progress; early unlock with credits) and a quiet Sprout+ link; the confirm step shows the two plants it opens and
  "120 → 20 credits", with one short line.
- **Start a plant:** a single intro card (the plant's own art, its name and fact chips) replaces the photo strip;
  the guide is grouped under headings ("How to grow it", feeding, what you need, when you started); Start stays
  pinned at the foot with the reminder time under it, or, with every slot in use, one line that opens My Garden.
  The draft-guide note is a faint last line. Onboarding's guide is unchanged.
- **Cheers change like LinkedIn:** hold to change today's cheer to another of the four, tap a cheered button to take
  it back, tap again to give it. Only a new cheer counts (cap, watcher streak, the plant's count); a change or
  taking it back is quiet. A cheer taken back leaves the plant's count and today's progress but still uses one of
  the day's cheers, and a watcher-streak day already earned stays earned (`cheerChange`, tested). A double-tap on a
  photo never takes a cheer back: once cheered it just celebrates it. Emoji now sit in boxes wider and taller than
  their glyphs, so Android no longer cuts their edges.

## Profile progress, clubbed (founder, 24 Dec 2026)

- Level and XP, both streaks and your impact are one "Your progress" card (`ProgressCard`): the level with its XP
  pill and bar on top; the grower and watcher streaks side by side (each opens its page, as before); plants grown,
  harvests and "you helped" as one row; the community line faint under the card. Same data, one card instead of four.
- Badges are a strip in one card: earned first, then the closest to earning (six); "See all" opens the whole
  sticker book in a sheet, and a badge from there comes back to the book. Fresh stickers still land in the strip.
- "Your mascot" is now "Your character" (sheet title, pencil and labels).

## Start a plant: the journey (founder's pick V4, 24 Dec 2026)

- A slim plant card (its art in a tile, the name, "Herb · harvest in about 25 days"), then the guide as the
  plant's journey (`Journey`): Day 1 setup, every day water and light, what to watch for, the harvest window.
- Three rows under it, each opening a small sheet: Started (today, or days ago / how it looks, with the day it lands
  on), Feeding (the choices, or why none is needed), What you need (a tick list for yourself, shareable). An
  already-growing plant is marked on the journey ("You are here · Day 6") and its row says the day.
- Plants whose guide is still with the expert show one quiet line instead of the journey. Start stays pinned with
  the reminder time, or the full-slots line. Onboarding keeps its own guide layout.

## Profile: Q3 rows with P2's card (founder's pick, 24 Dec 2026)

- Replaces the clubbed progress card above. One card for you: your character (interactive), nickname with the green
  tick, "Bengaluru · Growing since Dec 2026", the role and privacy pills (privacy opens Privacy and says what others
  see), the pencil to change your character.
- Then only cards of rows, nothing written between them: Followers and following, Grower streak, Watcher streak,
  Level (XP pill), Badges (sticker stack and count), Your impact (three tiny counts); Sprout Credits, Leaderboards,
  Verification; ideas, problems, log out, delete; the staging tools with the version inside their card. No row has
  a second line (the longer words stay in screen-reader labels).
- Streaks open their pages; Level, Badges and Impact open sheets (the level's progress, the sticker book and each
  badge's how-to, the three numbers with the community line). The verify nudge is gone: the Verification row says
  "1 of 2 confirmed" until done.

## Streak and freezes: the ice podium (founder's pick, 24 Dec 2026)

- One white card, light theme: the flame on a small frosted ice disc, "4-day streak" with how far the best is
  ("3 more days to beat your best", "Your best streak yet", or "Garden paused until …"), and "Best 6" as a pill.
- Your three longest streaks stand on blocks of clear ice with snow caps (`IcePodium`, art from
  `scripts/build-ice-podium.py`): first in the middle, the current run marked "Now" with a small flame, the longest
  past one "Best", others by the month they ended. Fewer than three runs leave faint dashed outlines. Each number
  sits inside the ice in a deep ice blue (4.5:1).
- Motion, native driver only: snow in two depths, melt drops that slide down in stops and starts and ripple on the
  floor, a band of light now and then, small glints; a tap presses the block, sweeps the light and shakes a drop
  loose. It stops off screen and in the background; Lite mode and Reduce Motion show a still scene.
- The Freeze line is a plain row: "1 of 2 Freezes", "3 more days to a free one" (from the 7-day earn rule) or "All
  ready for a missed day", and a black "+ 30" button ("Full" when the slots are full; short credits say so). The
  line opens how Freezes work, the days they covered and gifts.
- Rows under the card: Pause for travel (Plan, "Till 26 Dec" or Used; its sheet holds the planner and the early
  end), Followers can save it (the switch; the full rule is in the rules), How it works (the rules in a sheet).
- New data: `StreakInfo.runs`, the streaks that ended (newest first, 12 kept), recorded when a streak resets.
  Rules in shared: `podiumRuns`, `daysToFreeFreeze`, `daysToBeatBest`, `keepRun`, with tests.

## Profile: the Level sheet as a soil jar (founder's pick, 24 Dec 2026)

- A clear glass jar on its side, as wide as the sheet, flat on the sheet with no shadow (`SoilTrough`, art from
  `scripts/build-soil-trough.py`), filled with soil over its whole height up to your XP (no plants and no holder,
  founder's notes). Realistic materials, all procedural: soil with humus, coco fibres and perlite, lit with shade in the
  crevices and a sloped face where it ends; the glass in three slices per layer (back tint, front shine, caustic
  and rim) so it fits any width.
- Under the jar, one line each, edges aligned with the jar: this level and the next ("Seedling", "Sprouter · 500"),
  the XP ("240 / 500 XP") and what is left ("260 to go"), then what the next level opens ("Level 2 opens Tulsi and
  wheatgrass", leaving out tiers already open by harvests or credits and slots already given). At the top level:
  "You reached the top level".
- Motion on open: the soil slides in once (native driver). Lite mode and Reduce Motion show it filled. Rule in
  shared: `nextLevelOpens`, with tests.

## Founder's round, 24 Dec 2026 evening

- Bottom sheets (`Sheet`, for every sheet): content taller than 85% of the screen now scrolls inside the sheet, so a
  long sheet ("How it works") always opens fully; the handle and title can be dragged down to close (a short drag
  springs back). Sheets with their own scroller pass `scroll={false}`.
- Pause for travel's sheet: two quiet switches (Today or Tomorrow; 1, 2 or 3 days), the trip as one card ("24 – 25
  Dec · Your streak and plants wait"), one button and a small line on the limit. While paused: the same card and
  "End pause early".
- Disabled or loading primary and accent buttons have no edge any more (the faded fill drew a darker ring).
- The side panel's profile card is pinned at the bottom, above the version, without the city line.
- Watch posts: the Cheer button moved onto the photo as a small round glass button at its corner (just the
  sticker; white with your pick once cheered). Same as before: tap to cheer or take it back, hold to pick or change,
  double-tap the photo; the tray opens to the left from the corner. Screen readers still hear "Cheer".
- The Level sheet's jar has no shadow under it.
- Edit profile (the pencil): your character as before, then your nickname (same rules as sign-up) and your city (one
  of the pilot cities only, the only place anyone sees). Done saves them together; a bad nickname says why.
  Service: `updateProfile`.

## Grower profile, G1 (24 Dec 2026)

- Another grower's page uses the same card as your own profile (founder's pick G1): character, nickname with the
  tick, "{city} area · {band}", Grower and privacy pills, then Follow and Message below a hairline. No pencil.
- No bio line: it is not in the PRD and growers cannot write one, so the field is gone from `GrowerProfile` too.
- Below: the intro story, what they grow now (or one row saying nothing is growing), then one list: Streak (with
  best when it is higher), Followers, Harvests, Cheers received (emoji stack; opens the Wall of cheers with top
  cheerers) and Badges (first badge and +N; opens them all). Followers-only and not approved: Streak, Followers
  and Cheers only, then the gate. Blocked: name, area and Unblock, as before.

## Hall of Fame certificates, C9 (24 Dec 2026)

- The top 3 growers and the top 3 watchers of each closed month get a certificate (founder's pick C9, with the
  logo moved to the bottom right, above the issue date). Valid for life; a number like NEL-HOF-2611-G2-M4XD that
  is theirs alone (server-issued at month close; the sample makes it from the person and the month).
- The page is one HTML document (`certificateHtml` in shared), laid out in thousandths of its width, so the
  preview, the browser print and the A4 landscape PDF are the same. Every text is escaped; no scripts.
- The preview is that page in a locked-down web view (no JavaScript, no links, no files, text zoom fixed so Large
  text cannot break the page). Fonts (Plus Jakarta Sans, Lora, Noto Sans Tamil/Kannada) are embedded in the PDF.
- English or the app language (Tamil, Kannada). Tamil and Kannada wording needs native review before launch.
- Save as PDF: Android asks for a folder once (remembered); iPhone uses the share sheet's Save to Files. Share and
  Print sit beside it. One action at a time; cancelling is quiet; a failure says so and keeps the screen as it was.
- Nudge: the first time a new certificate is seen on Leaderboards or the Hall of Fame, one "You made the top 3!"
  sheet (once per certificate). Until it is saved, shared or printed it is marked New and the Hall of Fame button
  has a dot. Show tips again (Preview controls) resets the nudges.
- Sample: you are 2nd among growers last month and 3rd among watchers the month before.
- New packages (all in Expo Go, MIT): expo-print, expo-sharing, expo-file-system, expo-asset; fonts
  @expo-google-fonts/lora (OFL).

## Grower intro story, I7 (24 Dec 2026)

- The intro story's first answer sits inside the grower's own card, above Follow and Message, in a soft green box
  with its label; "Read {name}'s story" opens all the answers in a sheet (icon, label, text). One answer only: no
  link and nothing to open. The swiped half-cut cards and the loose "Featured this week" pill are gone.
- Featured: a "Featured" pill joins the Grower and privacy pills (it wraps on narrow screens and Large text instead
  of squeezing the name); the sheet says "Featured this week".
- Hidden while the profile is locked (followers-only, not approved) or blocked, and when there is no story.
- Video stories are not shown yet (no player in the app); they stay out of the card until one is added.

## Smooth card outlines on Android (25 Dec 2026)

- The Hall of Fame winner card lost its bottom outline on Android: the smooth shape's SVG was sized to the card's
  exact height, and Android trims an SVG to whole pixels, so the line half a pixel inside the edge was cut off on
  cards whose height falls between pixels. `SmoothFill` now sizes its drawing down to whole device pixels, so every
  outlined card (winner, certificate rows, notes, chips) keeps all four sides.

## City dropdown in Edit profile (25 Dec 2026)

- The city is a dropdown now (founder): a field showing the city with a chevron; a tap opens the cities right under
  it, grouped by state (Karnataka, Tamil Nadu), the current one ticked; picking one closes it. It opens inline, not
  as a second sheet, and scrolls on its own when long. `SelectField` in src/ui/Form.tsx, for any other dropdown.

## Onboarding revamp, pick C with B's step 2 (25 Dec 2026)

- Welcome replaces the language screen: three slides on a living green fog (FogBackground: glows drawn once and
  only moved on the native thread; still in Lite mode and Reduce Motion). The language is a pill on Welcome, so
  Tamil and Kannada people never read English first. Skip goes straight to sign-in.
- Slides: 1 your plant growing (a real plant card and the streak), 2 "your day, planned" (B's step 2: today's snap,
  care and a tip slide up from a phone frame, the characters below), 3 neighbours cheer (an icon fan).
  Parallax as you drag, staggered arrivals per slide, a black pill gliding over the dots, Android Back steps back.
- Next is a tap on slides 1 and 2; the last slide starts with a swipe (sprout thumb), so it is never started by a
  stray tap. A swipe for every step would slow people down, so the setup steps keep tap buttons.
- Setup steps keep their order but wear the same look: the fog behind the top, "Step N of 7" above the title.
  Steps: 1 sign in, 2 about you and permissions, 3 area, 4 plants, 5 Say hello, 6 guide, 7 reminders.
- Profile without a long form: About you adds one row of characters (one tap). Say hello (growers, after plants)
  builds the intro story others see from two taps: who I am (+ the city) and why I grow; what I'm growing comes from
  the plants. A live preview shows it exactly as others will. Skip for now leaves the story empty. The words are
  written in the app language when first launch is sent; the server checks them like any story.

## Welcome slide titles and slide 3 (25 Dec 2026)
- Titles on all three welcome slides come into focus word by word (`src/ui/BlurText.tsx`): each word fades up and sharpens out of a soft glow of its own shape. Opacity and transforms only, on the native thread; Lite mode and Reduce Motion show the title still; screen readers hear it once as a heading. The words under it follow at 520 ms.
- Slide 3 is the founder's pick L7: "Your cheers add up". A Watch post (Krishna, Chidambaram, Day 5) acts out the real cheer gestures (double-tap the photo, hold the cheer button, slide to Sunshine, let go); you join the row of cheerers and a card underneath counts one cheer closer to this month's top 3 watchers (the Hall of Fame). No podium.
- How it runs: one timeline of parallel tracks built per play, native driver only, no state while it plays; changing words and the progress ring cross-fade between two prepared versions, so nothing is measured or redrawn per frame. It repeats every 8.6 s while the slide is in view, stops when the slide leaves or the screen unmounts, and starts from the top on return. Lite mode and Reduce Motion show the finished picture. Art text is fixed size (Large text applies to the slide's own words).
- Film grain on the onboarding green (founder's pick "Film", 25 Dec 2026): `assets/fog/grain@2x.png`, a 256 px tile (128 pt) of white and deep-green specks that repeats seamlessly, laid over the fog under its foot fade. Static, so it costs nothing per frame and stays in Lite mode; cards and words sit above it.
- Title reveal fix (founder, 25 Dec 2026): mid-reveal the words looked bold because the soft glow and the sharp word showed at full strength together. Now the glow comes first and has faded to a third by the time the sharp word starts, so it reads as a blur clearing.
- Stepper S2 (founder's pick, 25 Dec 2026): a ring top right with "n/7" inside replaces the seven segments; this step's slice sweeps in from where the last ended (rotation and fade, native). The line above the title says "Step 2 · Permissions". Screen readers hear "Step 2 of 7" once (progressbar role with its value).
- Sign-in A (founder's pick, 25 Dec 2026): number and code on one screen; the number folds into a card with Edit, six boxes take its place, SMS autofill fills them, and it checks itself on the last digit (no Verify). Edit or Back returns to the number with it kept; the same number within 5 minutes reuses its code instead of sending another SMS. The invite code waits behind "Have an invite code?". Sign-in is no longer a counted step: About you is step 1, Reminders step 7. `/onboarding/otp` redirects to sign-in for old links.

## Onboarding look, round 3 (26 Dec 2026)
- Welcome follows the founder's reference: the app's own beige page (no green fog, no grain), a real-looking phone (continuous corners, titanium rim with light on its edges, Action, volume and side buttons, Dynamic Island with its lens; `src/ui/PhoneFrame.tsx`) showing the real app, hiding exactly 15% of its height behind a white card inset 8 with 36 corners. The card: dots, a centred two-line title (BlurText), one line, Continue; the last page ends in the Glass & Ink swipe (SwipeButton `tone="light"`) and Skip becomes Log in.
- Four pages, each acting out its promise once it settles (one `beat` value per page, all interpolations, native driver): My Garden (the 7-day bar fills to Day 4, streak 3 → 4, "Day 4 done"), the camera (the plant drifts into yesterday's outline, it locks lime, the shutter fires), a neighbour's post (four name tags fly in and their cheers arc into the cheer button, the line counts up), the Hall of Fame (rows arrive, your row lights up, the certificate slides out from behind the phone).
- One scene: the phone stays, its screen cross-fades; dragging moves each layer at its own depth and turns the phone up to 10° toward where you are going; it floats slowly when still; a glint crosses the glass on each page. Entrance: the phone rises in, then the card slides up (the lying-down flip was dropped as odd). Finale: the card sinks, the phone grows until it is the app and its frame melts away, then sign-in fades in (the `phone` route uses a fade).
- Background illustrations were dropped altogether (and the 10% app widgets were tried and left out: unreadable, read as smudges). Instead, watermark W3 (`src/ui/Watermark.tsx`): the page's word, big and repeated, climbing slowly behind everything at 6% ink, one transform loop on the native thread.
- Every onboarding step has its own watermark word (en, ta, kn): Welcome Grow, Snap, Cheer, Fame; sign-in Hello; About you You; Permissions Allow; Area Nearby; Plants Seeds; Story Story; Guide Learn; Reminders Daily; Finish Ready; Too young Soon. FlowScreen's `fog` prop became `watermark`.
- Lite mode and Reduce Motion: no loops, tilt, float, glint or finale zoom; pages cross-fade; every beat shows its finished state.
- Welcome refinements (founder, 26 Dec 2026): the watermark belongs to the four welcome pages only (removed from sign-in and every step after it, with their words); the phone is 74% of the width (room permitting, 15% still behind the card); the screen's own corner sits well inside the frame's cut-out (no sliver at the corners on the dark camera page); page 3 shows three neighbours (two left, one right, staggered); watermark rows run beyond both edges so the word fills both sides; the logo is the wordmark alone, no pill.
- Entrance: Welcome opens inside the app (My Garden filling the screen) and zooms out to the phone while its frame fades in; then the card, top bar and chips arrive. Finale: the reverse; the phone zooms in onto a sign-in screen drawn on its own screen exactly where the real sign-in draws it (mapped through the zoom), and the real sign-in fades in over it.
- My Garden banners: "Snap daily, see it grow" and "Stuck? A farmer answers" fit one line like the others.
- Swipe button (founder, 26 Dec 2026): it resets whenever its screen comes back into focus (thumb home, label back, ready again), in the component itself, so every use gets it (Welcome, Nel Plus). The light track has no trail behind the thumb; the dark track keeps its green trail.
- Welcome phone placement (founder, 26 Dec 2026): 18% of the phone behind the card (was 15%), so it sits lower with more air under the top bar; on short screens it keeps 68pt below the status bar.
- Launch splash "Rise" (founder's pick 06 of 12, 26 Dec 2026, with the tagline and a glint): the native launch image
  is now the empty pill (same 220 pt, same place, same beige), and the in-app moment starts from it: n, e and the l rise
  through an invisible baseline one after another, the leaf opens from its stem with one overshoot, the tagline settles
  under the pill, a single glint runs up the l and ends in a small four-point flare at its tip, then it eases away
  (about 2.2 s; a tap skips it). All transforms and opacity on the native thread, started in one go, so the app mounting
  underneath cannot make it stutter. The glint runs inside a plain green rectangle with the leaf's notch painted back
  in the pill colour on top, so it never shows outside the l and needs no mask library. Lite mode and Reduce Motion: the
  finished logo and tagline for 0.7 s, then a fade. The native image shows from the next app build; Expo Go keeps its own.
- Launch splash refinements (founder, 26 Dec 2026): the logo is 176 pt (was 220), with the native launch image's `imageWidth` to match (a test keeps them equal); the notch patch over the l now sits outside the bar's clip and overhangs its right edge, so no hairline of green shows through the notch at any pixel rounding.
- Bottom sheets grow to full height (founder, 27 Dec 2026), in `Sheet` itself so all 47 get it: a sheet opens at its
  content's height (up to 85% of the screen); when the content is longer, swiping it up lifts the sheet with the finger
  to full height (just under the status bar), and then the content scrolls. On the web and with a screen reader the
  content scrolls at once and the first scroll grows the sheet. Closing: scrim, Back, the handle, or a pull down from the
  content's top; from full height a short pull returns to the start height and a long pull or flick closes. The two
  heights are a translate on the native driver (the panel is laid out at full height and sits lower at the start
  height), never an animated height. Sheets with a pinned button use `SheetScrollView` and `SheetFooter`, which keeps the
  button at the bottom you can see at either height.
- The badge book sheet (Profile) moved to SheetScrollView too, so all 47 sheets grow and close the same way; a test now refuses a vertical ScrollView or list in any file with a Sheet.
- Sheets, measuring without feedback (27 Dec 2026, a shake on opening a long sheet on Android): the sheet's chrome is
  measured only from its plain layout and frozen while it can grow, and the grow decision rests on chrome + content
  alone, with hysteresis; a late size report from the previous layout can no longer start a flip-flop.
- Top bar to page panel: `PANEL_GAP` (8 pt) of shell between them on every screen with the shell (Screen's panel and
  Watch's header), one constant in Shell.tsx.
- Garden streak pill and calendar (founder, 27 Dec 2026; the Cult reference; pick "Glow" for the moment only):
  - Care left the Garden header for the side panel (next to Streak and freezes): it is used now and then, the streak
    every day. The header carries the streak pill instead.
  - The pill at rest is the header's white pill: a living icon, the number, and "day streak" (number alone with Large
    text or under 360 pt). The icon tells today: lit fire (snapped), embers (waiting for today's snap), an ice flame
    (a Freeze covers today), a water drop with a ripple (a pause, weather pause or post-harvest rest), cold ash (no
    streak yet). Natural fire gradients, three layers breathing at their own pace; all native-driver transforms.
  - The moment: the first time the Garden is in view after the streak went up, the pill turns ink with a warm halo, the
    embers light into fire with three sparks, the number rolls up, and after about 3 s it settles back to white. The
    streak shown is kept (`streakSeen`), so it never replays, an existing streak never plays from zero, and a fall is
    recorded quietly. Lite mode and Reduce Motion show the result at once.
  - The pill opens the streak page: the streak big with its live icon, what today needs, this week; the month calendar
    (snap: lit flame in a warm ring; Freeze: ice flame; pause: drop; missed: date on grey; today: black ring; bands join
    streak days); arrows back to the first snap's month (never past this month, never before the server's 400-day log);
    a tap on a day says how it went; totals of snaps, Freezes, pauses and misses. "Snap today" waits at the bottom while
    today needs a snap. Rules in `domain/streakCalendar.ts` (tested); the day log comes with StreakInfo (`log`).
- Streak info follows the account (27 Dec 2026, found by the smoke run): its query refreshes whenever Me does, so the streak page never checks a Freeze against a stale balance (a harvest's credits had not reached it); the buy check reads the account's own balance, and the server checks again.
- Streak, round 2 (founder, 27 Dec 2026): the Garden pill is the campfire and the number only (no "day streak"), the
  fire centred on the number. The fire is a campfire after his reference: real logs (bark and grain, a knot, charring,
  cracks glowing with the coals, sawn ends with growth rings), a swaying body, four tongues that rise, stretch and die
  each on its own clock, a flickering white-hot core, glints flashing on the flame, glitters rising on drifting paths
  and twinkling, a breathing glow, smoke at large sizes. The streak page is his pick "One card": no hero card and no
  week strip; the streak (campfire, number, "day streak", what today needs) heads the calendar card. Calendar days are
  not tappable and show no text; a screen reader still hears each day. Snap today, the Freezes card, Pause for travel,
  how it works and followers saving it stay as they were.
- The rescue switch is renamed (founder, 27 Dec 2026: "Followers can save it" read as unrelated): "Let followers gift you a Freeze", with a line saying when (a streak at risk late in the evening).
- Streak fire sizing (founder, 27 Dec 2026): bigger (36 pt in the pill, 56 pt on the streak page), centred on the number: a waiting fire sits higher in its box and settles as it lights; a hair of optical lift on the digits. The rescue switch reads "Friends can save my streak" / "Followers can gift you a Freeze", one line each.

## 27 Dec 2026: Cheers are five emoji and "+" (founder)
- The tray: 💚 Love (the default: a tap, a double-tap), 😍 Adore, 🤩 Amazing, 👏 Bravo, 😢 Aww, then "+".
- "+" works like WhatsApp's: a sheet with the keyboard up so the phone's emoji key is one tap away, your last 8 picks
  (kept on the phone) and eight garden favourites. The first emoji typed is sent at once; words are refused with a line.
- A custom cheer is stored as `e:<emoji>` and must be exactly one emoji (`isSingleEmoji`, in `@nel/shared`); the service
  checks it again, so nothing else can be sent. It counts like any cheer (one a plant a day, the daily cap).
- Old cheers map over: Sprout power → Love, Mist it → Adore, Sunshine → Amazing, Crisp → Bravo.
- The side panel's profile card is first again (founder, 27 Dec 2026), right under the close button, and scrolls with
  the list; nothing is pinned at the bottom. The version line ends the list.
- Watch keeps its title in the bar at all times, like the other tabs (founder, 27 Dec 2026). The large title and the
  nudge line under it are gone; today's cheer goal is a small chip in the header beside Search (as the Garden carries its
  streak): a flame and one dot per grower to cheer, a pop as a dot fills, the flame lit green once the goal is met. A
  tap says the whole sentence; a screen reader hears it straight away.
- Methi and moong have their own art (founder, 27 Dec 2026), bundled as lossless WebP (every pixel kept; an SVG of a
  raster would only wrap the same pixels, larger), with locked cuts and speech anchors like radish and coriander.
- The streak fire keeps its clay three-flame shape and moves like real fire (founder, 27 Dec 2026: "don't just stretch
  the fire shapes up and down", sparks around it; then "the three flame and its clay effect is looking pleasant").
  `scripts/fire/clay.c` renders it offline: a round body and three tongues (tall middle, one on each shoulder) as
  teardrops melted together, with a two-tongued inner flame and a core, each with a soft clay bevel lit from the top
  left. Nothing stretches as a whole: the base stays planted, each tip sways, leans and reaches on its own beat, ripples
  climb the edges with the rising gas, droplets pinch off the tips and rise, the inner flame follows a beat behind and
  the core flickers. Sparks are particles on the same clock (born at the tips, rising on the draught, twinkling,
  cooling white-yellow to red, a short motion streak). Every clock is a whole number of cycles a loop, so 48 frames
  loop in 2 s with no seam. `scripts/build-fire.py` packs sprite sheets (84 px and 132 px frames; the small one for
  anything up to 120 device px) and still frames without sparks. The app steps the sheet by moving one image inside a
  clipped window on the native thread: no JS per frame, one texture, ~150 KB for the pill. The waiting fire is the same
  clay flame, low (its own 1 s loop). Two or three embers float free on 3.1 to 4.3 s clocks so the fire never visibly
  repeats. Logs, coals, glow and smoke stay as they were. Lite mode, Reduce Motion and calendar cells show one still
  frame. No layer of the fire takes touches.
- Card outlines are drawn inside a 2-device-pixel clear margin, with the stroke snapped to whole device pixels
  (founder, 29 Dec 2026: the Hall of Fame winner's bottom border was thinner than its sides). Android could round the
  outline's canvas a pixel or two short and trim its bottom edge; now only empty margin can be trimmed, on every card.
  The winner leads its month's list, so the gap under it is the gap between rows.
- Garden's search is a round button in the bar beside the streak, like Watch's (founder, 29 Dec 2026); the page has
  no search row. It opens the same Search.

## 29 Dec 2026: No subscriptions for now (founder)
- Sprout+ is removed across the app: the plans page, the drawer item, the Garden banner, the weekly card, the Care
  card, the locked-plant "Unlock with Sprout+", the plant badge and note, the dev state switcher, every subscription
  state, Google Play Billing calls (`startPurchase`, `restorePurchases`) and their copy in three languages.
  Why: the Play Store listing will use a personal developer account for now, so no in-app purchases or subscriptions.
  It may return in about a year; the full implementation is in git history (last commit with it: 567dd6c8).
- What Sprout+ gave is now free or gone: My insights and the board's "How you climb" are free for every grower; plants
  open by XP, harvests or credits (as before) and stay open for good.

## 29 Dec 2026: Freezes are free, one a month; a break can be repaired with 2 rewarded videos (founder)
- One free Freeze arrives each IST month (the 1st) and is used on its own on a missed day. A grower holds at most one;
  they never stack. Freezes are no longer earned by streak days, bought with credits or gifted by followers.
  Days of an earlier month are judged with that month's Freeze before the new month's arrives.
- Repair: a streak that ended on one missed day can be repaired within 48 hours of the break (IST midnight after the
  missed day), once in 7 days, by watching 2 rewarded videos to the end. The repaired day keeps the streak like a
  Freeze (calendar: "Repaired with videos", a play mark).
- Trust: the phone never says a video was watched. Each video is tagged with a server repair session; the ad network
  calls the server (AdMob server-side verification, unique transaction id) and only verified videos count. A replayed
  transaction counts once; a session from another break, a closed one or an expired one earns nothing; finishing
  needs both. Staging (Expo Go has no AdMob) shows a 5-second stand-in video and plays that callback itself.
- Removed with gifts: the save-the-streak rescue (its switch, the 9 pm ask, follower gift asks in the wallet, the
  Rescue Hero badge, its XP and watcher points). Credits now buy only early plant unlocks.
- Rewarded videos are the only ads: no banners or interstitials. They show only when a grower chooses to repair.

## 29 Dec 2026: Grow shop, Amazon affiliate (founder; variant 9, search first)
- In the side drawer as "Grow shop". A search field, two quiet tabs (Products, Kits), "Popular in {city}" (city only;
  "Popular on Nel" without an area), one sideways row of filters (a plant, then the categories: seeds, soil & mix,
  fertiliser, pots & trays, watering, tools), then one card of products: category mark, name, category, an "opens
  outside" mark. A tap opens Amazon India (its app via Android app links, else the browser).
- No prices anywhere (Play policy for goods bought outside the app) and no affiliate line on the shop screen. The
  Amazon Associates statement ("As an Amazon Associate I earn from qualifying purchases") is in Legal → Terms and in
  Help → Grow shop, as the Associates agreement and ASCI ask.
- "Grow it with": up to three picks (the plant's kit, its seeds, something to grow it in) at the end of each plant's
  page and on the start-a-plant screen. Hidden while loading, on an error, offline without a saved shop, or with no fit.
- Safety: the app builds every link itself from an ASIN or search words plus Nel's tag; only https to www.amazon.in,
  amazon.in, m.amazon.in or amzn.to leaves the app (no credentials, port or fragment). A bad row is dropped, never the
  whole shop. Repeat taps within 1.2 s are ignored. Staging links are Amazon searches; the real catalogue names
  product pages chosen from the founder's Associates account (tag set on the server).

## 29 Dec 2026: Plant Medic and Plant SOS descoped to a later phase (founder)
- Gone from the app: the Plant Medic board and its drawer item, the Watch teaser, Ask for help on a plant's page,
  in the Plant Doctor ("Ask growers for tips") and before logging a failed crop, the Plant Medic badge (10 badges
  now), XP and credits for a helpful tip, and watcher board points for tips. The service has no SOS calls.
- The notification switch once called "Requests for help" is now "Streak alerts" (your streak at risk, this
  month's Freeze, repairs); Instant alerts follow it.
- Kept for the phase: the pure rules in `packages/shared/src/domain/sos.ts` and their tests, marked PARKED. Old
  ledger lines for a tip that helped still read correctly in history.
- Grower chat (Ask a grower) and the Plant Doctor stay.

## 29 Dec 2026: Daily snaps live in an on-phone journal; the feed gets snap-day cards and chosen posts (founder)
- Every daily snap is saved on the grower's phone in the app's private documents folder (`journal/photos` 1080 px,
  `journal/thumbs` 400 px, `journal/index.json` swapped in through a temp file). Never the cache folder or the
  camera's temporary file. App updates and "Clear cache" keep it; uninstall or "Clear storage" removes it.
- The server never receives a daily photo. A check-in carries the on-phone checks, the capture session and a 64-bit
  picture fingerprint; the very same image on two days goes to review (exact match only: snaps lined up with the
  Day 1 outline look alike, and a looser match would catch honest growers). Streak, days and XP stay on the server.
- The camera's outline guide is the last journal thumbnail, not a server photo.
- Watch: a snap day is a photo-free "Snapped today · Day N of M" card that followers cheer (cheers, cheer goals and
  the watcher streak keep working). Photos reach the feed only as a post the grower chooses: a streak milestone
  (7, 14, 30, 50, 100 days; offered on the result screen, open 3 days), a harvest or level-up, or one free weekly
  share (IST Monday to Sunday, not saved up). A post is a collage card of 1 to 7 journal photos, first and latest
  with the days between, swappable; each photo is shrunk to 480 px (at most 60 KB, 200 KB a post). Posts leave the
  public feed after 90 days. Send a snap stays: the one other way a daily photo leaves the phone, uploaded small
  when sent and deleted after 30 days.
- Backup: Android Auto Backup to the grower's own Google account (plugins/withJournalBackup.js): the index, the
  thumbnails and the settings database; the full photos are left out because Auto Backup skips an app past 25 MB.
  A restore brings every day back as a thumbnail. My journal warns from 20 MB. Expo Go uses its own backup settings,
  so this applies to the Play build.
- Cost: roughly 95% less media than uploading every snap (50k growers × ~1.5 snaps × ~150 KB ≈ 11 GB a day before).

## 30 Dec 2026: Watch cards: flat posts that swipe, a Today digest for people I follow, no weather questions (founder)
- Shared posts keep the flat refined card (variant 1) and swipe through their photos one at a time (variant 13):
  a "2 / 4" counter, dots, snapping pages; one photo shows neither.
- Snap days of people I follow are one card at the top of Today (variant 11): their faces, a green ring and heart
  once cheered, Cheer all. Followers only: they are the people the watcher chose, so one tap cheering them is a fair
  shortcut and never reaches strangers. Cheer all sends the green heart to each one not yet cheered, quietly, one
  after another, stops at the daily cap, and says once how many it reached. A tap on a face cheers that one, or opens
  the plant once cheered. Up to 7 faces, then "+N". Not following anyone (or nobody has snapped): no card.
- Snap days of others stay photo-free rows; the weather question cards ("Will it survive?") are gone from Watch.

## 30 Dec 2026: Notifications, one calm list

- Founder asked for a minimal Notifications screen with the same data. The page is now one list: Daily digest,
  Care reminder, Evening care and Quiet hours, each row showing its value (and the next digest under it).
- Times open in a short sheet of radio rows. Times inside quiet hours are left out of the sheet, with one line
  saying so, instead of greyed chips. Double XP moves from every chip label to a small line under the time.
- What the digest includes and instant alerts share one group; the battery guide stays last. Rules unchanged.

## 30 Dec 2026: Choices are a "raised pick"

- Founder picked variant 6 of 10. Every radio and checkbox list (`ChoiceRow`) now sits in a soft sunken tray
  (`well`, beige 150) inside `ChoiceGroup`, with a faint 1 px rule (`wellLine`) between rows. The picked row rises
  out of the tray as a white card, and the rules beside it fade away.
- Motion (native driver only): the card springs in from 96%, the mark fills green with a small overshoot, a press
  sinks the row to 98% and warms it. Lite mode and Reduce Motion show the end state at once.
- Applies everywhere `ChoiceRow` is used: onboarding language and terms, Settings language, Privacy, Notifications
  sheets, Grow shop filter, camera plant picker, harvest, failed, move, feeding, Start journey, guide, swap plant,
  report and delete account. A lone `ChoiceRow` draws its own one-row tray. Chips and the Select menu are unchanged.

## 30 Dec 2026: Softer tick, one-card stat rows

- Choice rows: the picked mark is now a soft green circle (`accentTint`, green 100) with a green tick
  (`accentText`) instead of Magic Green with a black tick.
- Rows of numbers are one card (`StatStrip`) with a faint rule between cells that stops short of the edges:
  the plant page's Day / Cheers / Grew it too / … row, the harvested crop's Days / Check-ins / Streak / XP, and the
  streak calendar's totals (soft inset fill inside its white card). The Watch impact strip already worked this way.

## 30 Dec 2026: Toasts, "Title and line" with a stack

- Founder picked variant 6 of 10. A toast is a white card rising from the bottom: a soft tile with the kind's icon
  (done: green tick, problem: amber, note: grey), a title, an optional second line or button, and a close button.
- Lifetime 5 s, or 6 s with a second line, a button or a problem. Timers pause while the toast is held or the
  stack is open, then resume. The same message again refreshes the card instead of stacking a copy. At most 4 kept.
- Several at once stack: newest in front with a "+N" count, up to two plates peeking behind. A new one pushes the
  front back; when the front goes, the next rises out of the stack. Tap the stack to open it as a list (Clear all,
  Show less); a single toast closes on tap; swipe down throws one away.
- Always at the bottom: above the tab bar and pinned main buttons, higher on the camera, above the keyboard.
  Screen readers hear each new toast once. Lite mode and Reduce Motion skip the motion.
- Every call now says its kind; an unmarked call is a note, so nothing wears the wrong colour.

## 30 Dec 2026: Grow Talk (Phase 1)

- An open, text-only community: every plant has ten rooms, one per category, in the same order for every plant
  (seeds, tray and soil, watering, light, what is normal, mould, pests, season, harvest, recipes). Each room has
  one fixed question, one reference picture (normal next to problem), and an expert-checked "What growers agree on".
  First called Thinnai; renamed to plain English so every language reads it the same.
- Founder's picks 1 (thread room), 4 (expert note with a Works / Partly / Myth stamp) and 9 (Paati says cards).
- Built to change without an app update: categories, questions, pictures, symptom chips, myth cards and limits are
  server content read through `parseTalkCatalog`, which skips anything it does not understand and clamps every
  limit to safe bounds. An unknown icon falls back to a plain one; an unknown post kind shows as a note.
- Posts: 2 to 280 characters, up to 4 lines, cleaned of hidden and direction characters, contacts and links masked.
  20 a day, 30 s between two posts in one room, no near-copies of your own recent post, idempotent by key.
  Kinds: Worked for me, Try this, Avoid this, Question, Paati says; replies are one level deep. A question can
  carry up to 4 symptom chips. Who may post: a counted snap or a week on Nel; never while paused (still reads).
- Ranking: solved and expert-noted first, then helpful taps weighted by badge (expert, mentor, grower, new),
  fading by half after 60 days; Newest; My city. 20 posts a page. Helped: never your own, 60 a day, rollback.
- Safety: report (6 reasons, 10 a day) hides the post and its replies for the reporter at once; no DMs from rooms;
  only nickname and city shown; a "read the label" note in pest rooms. Ta/kn questions are drafts until reviewed.
- Encryption: rooms are public by design (anyone may read; moderators and experts must read to keep them safe),
  so end-to-end encryption does not apply to them. They get TLS in transit, encryption at rest and server-side
  checks matching the app's. End-to-end encryption belongs to private 1:1 grower chat and is planned there.

## 30 Dec 2026: Learning Hub, less text (founder's picks E4, F3, G1)

- Hub list (E4): this month's Ask a farmer and Grow Talk are two small links on top. For you / Saved sits with one
  filter button beside it; the filters (the plant it was opened for, my plants, this season, my region, my
  language) are checkbox rows in a sheet, and the button counts how many are on. Rows show the picture, the title
  and the minutes; the language only when it differs from the app's. Kind and expert stay in the spoken label.
  The footer line about contributors moved out of the list.
- Item (F3): the title, one line for the expert (verified tick), minutes and language, then the text as swipeable
  cards, one idea each, with dots. Cards share the tallest height; with a screen reader they stack as a list.
  The kicker, summary line and expert card are gone; the question it answers stays, without who asked.
- Ask a farmer (G1): one header (expert, title, expert name with tick, when; Live pill when live). The how-it-works
  line is gone; "N left" shows only at 1 or 0, upvotes left only at 3 or fewer.

## 30 Dec 2026: Grow Talk moves into the Learning Hub

- The side menu no longer has a Grow Talk item. The Learning Hub has three quiet tabs at the top (words with a
  sliding underline, no pill): Learn, Ask a farmer, Grow Talk. Each keeps its own flow: Learn opens items, Ask a
  farmer is this month's board, Grow Talk opens a plant's rooms and the Paati says cards.
- The For you / Saved toggle is gone: Saved is the first filter in Learn's filter sheet, and the list's header says
  which one you see. Learn's filters stay while you switch tabs.
- `/learn?tab=ask|talk&plant=` opens a tab directly (the plant page's Grow Talk row uses it). `/ask-farmer` and
  `/talk` still work on their own for links and notifications, showing the same panels.

## 30 Dec 2026: Grow Talk posts, Threads layout with room

- Founder's pick: Threads, more spacious and focused on context. Each thread is one white card: the face on a
  rail joined by a thin line to its replies; name, tick (expert) or "Mentor", and "20h ago" on one line; the
  context (city and month, the expert's role, and the kind only for a question or Paati says) under it; then the
  words, symptom chips and the expert's note; then icon actions (helped with its count, reply with its count,
  report on the right). Grower and New carry no badge. More padding and line height; threads 16 apart.
- "1 days ago" now reads "1 day ago" everywhere.

## 30 Dec 2026: Grow Talk room top, answer first; Hub tabs fill the width

- Founder's pick (variant 2, answer first): the line above the question is the plant and "1 of 10"; under the question
  a white card leads with "Short answer", the checked text a step larger (new `lead` type, 17/25), and "Checked by
  name · date" with a tick (the org stays in the spoken label). Normal and Problem become two soft tags under it. The
  sort is quiet underline tabs, like the Hub's. No summary yet: the same card says so.
- A room with no posts shows a small empty card (EmptyState `compact`), not the big pot, so nothing slides under the
  pinned Write button.
- Learning Hub: Learn, Ask a farmer and Grow Talk share the width equally (QuietTabs `fill`); labels shrink a little
  rather than cut off in Large text, Tamil and Kannada.
- Learn tab: no "For you" heading and no filters (founder, 30 Dec 2026). One list: saved items first, then the usual
  order (your plants, season, language). The Save toast says it stays at the top of Learn. `?plant=` now only picks
  Grow Talk's plant. An empty list shows the small empty card.

## 30 Dec 2026: Ask a farmer v1, ask, wait, get an answer

- Founder: the monthly live session (date, pick day, YouTube, upvote and question limits, top 10) confused people
  about what they were seeing and what to do next. v1 is one question at a time, answered by a verified farmer,
  usually within a few days (the server sends N, default 3), with three states: Asked, A farmer is looking,
  Answered. The live-session board and its rules stay in the code, switched off, for v2.
- Screens (founder's picks): E2 at the top when nothing is open (the farmers' faces, "Ask them anything about
  your plants", one button); W1 while waiting (your question, the three dots with "Answered by <day>", Edit and
  Take back until a farmer starts); A2 once answered (your question, the farmer's reply under it like a thread,
  That helped, Ask another). Below, answered questions for everyone as cards (L3) with L2's plant tag, your
  plants first, each with Me too.
- Asking: pick the plant (yours first, or Something else), today's snap goes along if that plant was snapped
  today, the words (10 to 200 characters, contacts masked). A near-copy of an answered question shows that
  answer first, with See the answer and Ask anyway. Only the city is ever shared.
- Rules in `packages/shared/src/domain/ask.ts` (tested): clampAskLimits, parseAskState (unknown reads as asked),
  checkAsk, canChangeAsk, answerByDay (IST), orderAnswered, farmerNames.

## 30 Dec 2026: Grow next cards, locked cards, slot meter, credits ticket

- Cards (founder's pick 12, inset tile): a white card with the plant's own art on an inset tile washed in its pot's
  colour (tokens tileBlue, tileYellow, tileSand, tileClay; plants on the shared sprout art take clay). No photos,
  so Lite mode looks the same.
- Locked cards (pick L2, with the lock in the ring): a quiet neutral tile (tileLocked) with the softened art, a ring
  in the corner that fills with progress on the free way in, the lock inside it, "180 XP to go, or", and one dark
  button "Unlock · 100 credits". The old locked sheet (free path panel plus early unlock panel) is gone.
- Slot banner replaced by a meter (S4): "Plant slots" and "2 of 2", one segment per slot and a grey one for the next
  slot, then one muted line on how it opens. Not tappable and does not go to the garden.
- Credits confirm (pick C6, ticket, no plant pictures): title "Unlock early"; a ticket with the two plant names and
  "Both open for good", a perforation, then Cost and Balance after; one line "Or free at <path>" for anyone who came
  from a link or search; Unlock now and Not now. Short of credits: the ticket shows You have and what is missing, and
  the only button closes.

## 30 Dec 2026: Care in the Profile header; editing your intro

- Care (feeding, Freezes, travel pause, privacy) left the side panel. The info button in the Profile header opens
  it as a sheet: four rows with one line each; a tap closes the sheet and goes there. `/care` stays for old links.
- Your intro (Who I am, Why I grow, What I'm growing) shows under your card on Profile, as others see it, with Edit.
  Empty: one line and "Write your intro". The editor has three text areas, each 4 lines and 140 characters at most.
  A change that brings in a link (any scheme, www., a bare domain, wa.me or t.me, "dot com"), a phone number,
  handle or e-mail, or markup (HTML, Markdown links, template braces), typed or pasted, is not taken: the field
  keeps what it had and says why. An empty answer shows a few suggestions from onboarding's choices (tap to fill).
  Saving all empty clears the intro.
- Security: the same checks run on the server (`checkIntroField`, `cleanIntroText` in packages/shared). SQL
  injection is stopped where it can happen, on the server, by never building queries from text (parameters only);
  words like "select" or "drop" are not blocked, because blocking words breaks normal writing and does not protect
  anything.

## 30 Dec 2026: Intro as an accordion; Followers and following with tabs and search

- Profile: Your intro is an accordion, closed by default (remembered per phone like other accordions). Its summary
  is your first answer, or "Not written yet"; inside, the three answers and one Edit your intro button.
- Followers and following (opened from the Profile row on Followers, from Watch's people button on Following):
  follow requests first, then two equal quiet tabs "Followers · N" and "Following · N", and one search over both
  lists (nickname or city, every word must match, names that start with it first). Search results come from both
  lists, each row tagged Follows you, Following, or Follows each other. Followers you don't follow yet have
  Follow back; watchers have no button and no profile to open. Unfollowing keeps the row until you leave.
- New service call getConnections (followers and following, city only); rule searchPeople in packages/shared.
- The sample service keeps the Profile counts in step with the lists (followers you have, growers you follow), so
  the row and the page always agree; a fresh account starts with none, and approving a request adds that person.

## 30 Dec 2026: Quiet cheers; holding the cheer button holds the story

- A cheer that goes through raises no toast any more (neither "You cheered" nor the watcher-streak line): the button
  pops and bursts, like Instagram and LinkedIn. Refusals (your own plant, the daily cap, already today) still say why.
  Cheer all keeps its one summary line, since it changes many cards at once.
- Today's Sprouts: a finger on the cheer button, or its tray or emoji picker open, holds the 3-second clock and the
  pager (CheerButton `onEngage`); letting go resumes from where it stopped. Before, a hold let the clock run out and
  jumped to the next grower's sprout.

## 31 Dec 2026: My insights is five cards (variants 7 + 8, with 9's score row)
- Founder picked 7 and 8, with only the snap-health widget from 9. The page is now: garden score row (number, word, change, small tick gauge), Needs attention, This week (day strip + care ring), Snap health by day, My plants (chips + rows). The other twelve cards are gone from this page.
- Accuracy: the score is whole-number arithmetic in tenths (no float drift); the gauge's three coloured runs are the parts' points by largest remainder, so they always add up to the score. Day health is the mean of that day's snaps; averages skip days with no snap (an empty day is not a zero). Bars start at zero (no truncated axis).
- The week judges only the days before today (an unfinished today never reads as behind); today's steps count as due from the morning, so the ring shows what is left. On track at 80% done, slipping at 50%: server-sent limits are used only when valid (`clampWeekLimits`). Same step twice counts once; unknown steps are skipped.
- "Ready" is the guide's window as dates (`readyWindow`: cycle min to max), not one promised day.
- The week from the server is parsed without trust (`parseMyWeek`): bad payloads hide the card, never crash the page. Inputs are capped (2,000 care records, 500 check-ins).
- Data export removed from this page; a camera button shares a screenshot of it (react-native-view-shot, MIT, in Expo Go). Web says to use the phone's own screenshot.

## 31 Dec 2026: Share to feed moves to the plant page header
- The "Share to feed" row is gone from More for this plant. A share button sits in the plant page header beside ⋯ (growing plants only), with a dot when a milestone for this plant is waiting to be posted. The journal's and the check-in result's share buttons still open the same screen (`/post/[growId]`).

## 31 Dec 2026: Share to feed is a fan of prints with ready sets (variants 11A + 4 + 2)
- The post's photos show as prints fanned on the page (first and a middle one behind, the latest in front, "+N" past three), with a light shadow and room around it so it is never cut off.
- Under the fan, a switch picks a ready set: First + latest, Highlights (first, latest and one between), Every day (or 7 spread over the grow). Sets that would pick the same photos are not offered twice. "Choose days" (or tapping the fan) opens a bottom sheet with a checkbox a day; at 7 the rest rest, and the last photo cannot be unticked. Photos always show oldest first (the post is a growth story), so there is no dragging.
- The line and Post are pinned at the bottom: a text area of 3 lines growing to 4, then scrolling. The line is now up to 200 characters on 4 lines (was 120), and is checked like other public text: no links, contacts or markup, here as you type and on the server (`checkShareCaption`).

## 31 Dec 2026: Ask a grower chat, "Light bubbles"
- The top bar carries the person: initial, name, and their plant · day · city. The pinned plant card is gone; both Day N counters and the topic sit quietly at the top of the thread.
- My messages are light green with dark text (were black); theirs stay white. "Helped" is a small green tag under the answer. The field has no edge or Android underline; today's snap is a camera button; Send is Magic Green with a black arrow.

## 31 Dec 2026: snapped-today card from four people; mild confetti on a cheer
- Watch › Today folds followed growers' snap days into the "N snapped today" card only when more than three of them snapped (`splitDigest`, `DIGEST_MIN` 4, server may send another valid minimum). Fewer stay as ordinary rows.
- A cheer now tosses mild confetti (`Sprinkle`: ten tiny dots and strips in brand greens and soft gold, about 0.64 s, native thread) in place of the ring of emoji copies: on the Cheer button, a double-tap on a photo, Cheer all and a tapped face. None in Lite mode or with Reduce Motion.

## 31 Dec 2026: Watch cheer goal is a heart in a ring
- The flame and dots in the Watch header are replaced by a round white button the size of its neighbours: a heart in the middle and one arc per grower to cheer around it. Arcs turn green as cheers land (a small pop); at the goal the heart fills and the ring turns Magic Green. A tap still says the whole sentence.

## 31 Dec 2026: the feed post card, shorter and in step with Share to feed (variant 4)
- Photos are 4:3 (were square), each with its Day N at the top left (`FeedItem.photoDays`, oldest first) and "1 / 3" at the top right; the milestone tag stays at the bottom left.
- The grower's line folds to two lines with "Read more" (measured, so it shows only when there is more), which opens the rest with a soft resize; "Show less" folds it.
- Days to harvest is a quiet chip with the date ("Harvest · Sat 2 Jan", or "Harvest day"), beside a "Grow this too" chip, in place of the bar and the separate link. A shared post shows its time without "Live" and the green dot.

## 31 Dec 2026: ranked Watch feeds, empty-feed podium, tab bar that tucks away

- **Feeds are ranked on the server** (`buildFeed` in `domain/feedRank.ts`), the way X, Instagram and LinkedIn do it:
  candidate sources (in-network, out-of-network, your city) → one light score (recency half-life 18 h, log-damped
  cheers, closeness, plus small bonuses for milestones and the Welcome Crew) → author diversity (at most 2 each, never back to back)
  → blend (suggested posts at most half, never two in a row while in-network remains) → the most-cheered post of the
  last 24 h lifted into the top 3 → **capped at 20**. Every limit is server-driven and clamped (`clampFeedLimits`).
- **Refresh brings the new posts**: what was on screen is sent as `seen` (capped at 300, ids checked), and seen posts sink.
- **Snap days (status) on Today come only from people you follow**. Nearby shows your city (posts and snap days, city and
  band only). Discover never shows your own posts or people you follow.
- **Few or no follows**: suggested growers to follow and out-of-network posts fill Today (under 3 followed people
  with anything today); the sprouts strip falls back to others until 3 followed people have one.
- **Empty tab**: the tabs stay (stable navigation), and an empty tab shows the month's top three on the podium for that
  tab's board (rising / city / state) with "See the leaderboard"; with nobody on the board, "Be the first" with Snap and an invite.
- **Watch only: the tab bar hides while the feed scrolls down** and comes back after 0.5 s of scrolling up, at
  the top and at the end of the feed. It moves on the native driver, takes no taps and leaves the screen reader while
  hidden. It never hides while a screen reader runs, and it shows at once on a page change or when you leave the
  screen. Lite and Reduce Motion skip the slide. The rule is `barScroll` (pure, tested).

## 31 Dec 2026: streak page, Now vs Best on the ice

- The three-run ice podium becomes two blocks (founder's pick): **Now** on the left, **Best** on the right, with
  one line under them: "N more days to beat your best". At or past the best, Now takes the tall block ("New best") and the
  best before it stands beside it as "Last best"; a first streak stands alone; with no streak and no past one, an outline
  waits where Best will be. The rule is `nowVsBest` (pure, tested); `longest` from the server keeps Best honest when
  the run it came from is older than the runs kept.

## 31 Dec 2026: Grow next, one plant per early unlock, slots in the header

- **An early unlock with credits opens only the plant you tapped** (founder's pick), at the price on its card. Its tier
  partner stays locked with its own price; the free way in (XP or harvests) still opens the whole tier. The ledger
  key is per plant (`unlock:<plantId>`), so a retry never pays twice.
- The confirm ticket shows that one plant as a small print (white border, tilted -5°, `shadow.polaroid`) beside its
  name and "About N days · category"; "Both open for good" is gone.
- The Start button on open plant cards is light green (`accentSoft`) with a green plus (`accentText`).
- Plant slots moved from the meter on the page to a light pill in the header (`SlotPill`: a bar per slot and "2/2");
  a tap says what opens the next slot, and a screen reader hears all of it.
- 31 Dec 2026, later: the ice card is pick **F**. The line is the ice panel's own heading ("3 days to a new best") with a
  dot per day to the new best (only up to 10 dots); the pair uses new wider, lower ice blocks (`wide-1`, `wide-2` from
  `build-ice-podium.py`) that fill the card edge to edge, a thinner floor, and numbers centred by a row as wide as the
  ice front (no letter spacing).

## 31 Dec 2026: unlock celebration, "Added to your collection" (pick 17)

- After the server confirms an early unlock, a see-through splash (`celebrateVeil`, no blur) opens over the page the
  unlock came from (Grow next or Search; one overlay in the root layout, `useCelebrate`). The new plant's print drops
  in tilted in front of two prints of plants you already have, which fan out; a NEW tag pops; confetti goes up from
  behind the print (two `Sprinkle`s, 32 bits); then the words and the buttons. A tap on the print wiggles it and
  sprinkles again.
- Low-end phones: transform and opacity only, all native driver, one ~0.7 s timeline, nothing running after it settles.
  Lite mode and Reduce Motion show the settled scene with no confetti. One success haptic when the print lands.
- Start goes to the plant's guide; with every slot in use it offers "See my garden" and says why. Back, Later and
  Done close it; a new request id per unlock, so a closed celebration never replays. The sheet slides away first
  (320 ms), so two modals never present at once.
- 31 Dec 2026, later: shorter streak copy (founder). Ice heading "Record in 3 days" / "Record in 1 day" / "New record" /
  "First streak" / "Snap to start"; block labels "Now", "Best", "Old best" (the month only in the spoken label); Freeze
  line "Freeze ready · Covers one missed day", "No Freeze left · Next free one {date}".
- 31 Dec 2026, later: the celebration's prints are centred on the stage's own width (they sat a page-padding to the
  right), and leaving dissolves like a cloud: prints and words drift up 18 px, swell to 1.04 and fade, the side prints
  drift apart, and the veil thins last (460 ms, soft in-out, native driver; no taps while it goes). Navigation to the
  garden waits for the dissolve to finish.

## 31 Dec 2026: plant page, grower card with cheer (pick 11)

- "Grown by {name}" is a white card: avatar, name and place (opens the grower), a round cheer (hold for the other
  reactions; soft beige, green once cheered) and a round open button. The separate Cheer button and "N cheers" line
  are gone; the count stays in the stats row. "Grow this too" is pinned at the bottom of the page (the Screen footer)
  while the days scroll, and is hidden once the crop has ended. `RoundButton` and `CheerButton` gained `muted`.

## 31 Dec 2026: the level ladder (XP, levels, plants, slots, credits)

- One server-driven ladder (`domain/ladder.ts`, explained in `docs/progression.md`): 30 levels in six chapters; Levels
  1–4 close together (0 / 300 / 800 / 1,500 XP), then each step 12% bigger; from Level 5 a gate (harvests, plant
  types, longest streak) that XP alone cannot pass; the level never drops (server keeps the highest reached).
- XP: the morning window stays double (PRD 5.2); extra plants snapped the same day +10 (up to 3); streak days
  3/7/14/30/60/100/200/365; harvests scale with the crop (150 + 25 a cycle day, max 2,000) and +150 for a new type;
  watcher cheers capped at 10 a day.
- Plant tiers and slots sit on level XP floors: Tier 1 at L3 (or 1 harvest, 100 credits), Tier 2 at L5 (or 3
  harvests, 250), Tier 3 at L8 (600), Tier 4 at L11 (or 10 harvests, 1,000); slots 3 / 4 / 5 at L3 (or a first
  harvest) / L6 / L10.
- Credits: a level pays once (10 to L4, then 20 + 5 a level up to 100, +100 at a chapter start; reason `level_up`); a
  harvest pays by crop length (15 / 25 / 40; the first 50).
- `Me.level` is the server's level view; the profile row, the level sheet ("For Level 5: 1 more harvest") and the drawer
  use it, with the XP-only level as the fallback. Pacing is tested by simulating casual, regular and dedicated growers.
- 1 Jan 2027: the ladder is wired end to end for the climbing path to come: `getLadder()` (service, `useLadder`) returns
  your level view and every level with its state; a check-in and a harvest return `levelUps` (each level reached, its
  credits, slot and tiers) so the app can celebrate them. Ten climbing-path designs are with the founder.
- 1 Jan 2027: Your climb (`app/climb.tsx`, opened from the level sheet's "See your climb"). Founder's picks after many
  rounds: the podium's steps (B) in red brick, with a vine (B1) that has climbed to your step, one card under the
  steps (C: what the next level gives and the XP to go, its notch pointing at that step), and you as a map pin (7)
  floating 8 dp above your step. Six steps at a time, your level third from the left (`climbWindow`, tested, built from
  the server's ladder so levels stay server-driven); a step's headline is new plants, else a plant slot, else credits
  (`headlineReward`). Art: `scripts/build-climb.py` (procedural brick in stretcher bond whose courses line up across the
  steps, rounded lit brick edges and a faint glaze, the podium's medallions; 190 KB for all densities). The vine is
  pure geometry (`src/features/climb/vine.ts`, one cached shape per step, about 1 ms to build). Motion is native-driver
  only: steps rise, a soft light crosses the bricks once, the vine grows in, the pin drops, then floats up and down with
  its shadow breathing; the next medallion glows three times. Loops stop when the screen is hidden or the app is in the
  background; Lite mode and Reduce Motion show the final scene.
- 1 Jan 2027: the smoke's Hall of Fame and board-month texts follow the real clock (CI ran past midnight IST on New
  Year and still expected November 2026), and the insights day-pick check taps a snapped day (a missed day has no bar).
- 1 Jan 2027: Your climb is easy to find: a "Your climb" row in the drawer (with your level), and Profile's Level row
  opens it directly (the climb shows everything the old level sheet did, so that sheet is retired). The steps bounce in
  one by one (a spring that overshoots and settles, 85 ms apart), and a short sound plays with them
  (`climb.m4a`, scripts/build-sounds.py): a soft felt-mallet note as each step lands, rising through G major
  pentatonic, then the pin landing (a low soft thump and two plucked tine notes), with one light haptic. Real bar and
  tine overtones, not pure tones; quiet, mixed under other audio; silent with sounds off, in Lite mode or Reduce Motion.
- 1 Jan 2027: the Watch invite row takes the grower suggestion's measures (a 44 circle with the avatar's ring, the same gaps, a Follow-sized button), so it lines up straight under the people above it.
- 1 Jan 2027: every bottom sheet reworked after the Ask sheet juggled when scrolled on Android (a finger on a scroller
  that itself moved read that movement as more scrolling, on the JS thread). Now, like LinkedIn's sheets: the scroller
  never moves on screen; the panel, its title and its footer move around it, driven by the scroll offset on the native
  driver (no per-frame JS). The first part of a scroll grows the sheet to full height (it fills the screen behind the
  status bar, the top corners turn square), the rest scrolls; scrolling back to the top brings it down; it snaps to
  one of its two heights. Pull-down and the handle still close it or take it back; a flick up on the handle grows it.
- 1 Jan 2027: no search button in the Watch header (founder); search lives in the Garden's header.
- 1 Jan 2027: Share to feed shares only days whose photo is on this phone (a restore or new phone can keep a day's record without its photo). None there: a "Snap first to share" state with Snap now, never a stand-in picture or a post that would fail.
- 1 Jan 2027: My journal becomes **My snaps**, a calendar (founder; the wall was considered and set aside: daily snaps
  of one tray look alike, and the calendar mirrors the one-snap-a-day habit). A month card, Monday first, draws each
  snapped day's thumbnail; cells are sized from the measured width in whole device pixels so columns and rows line
  up exactly (the smoke checks equal squares on the grid's columns). Missed days are plain dates, never a warning;
  a day kept without its photo on this phone shows a phone mark. Tap a day: the snap large, swipe through every
  snap oldest first (a window of three pages, full photos only in view), Share to feed (off for a missing photo).
  A green "On this phone" badge in the header opens what the page does and how snaps are kept: the app's private
  folder, out only when shared (small, city only), small copies in the grower's own Google backup, gone with the
  app's storage. Months, grid and reel are tested rules (snapMonths, clampMonth, shiftMonth, snapCalendar, snapReel).

## Plant Doctor: sourced advice per grow type, result screen variant 8 (2027-01-01)
- Advice audited against TNAU Agritech, Vikaspedia, university extension (UMN, USU, LSU, WVU, UMD, Iowa State, Penn State, VT, NC State, Montana State, UF/IFAS, USask) and Wikipedia (CC BY-SA). Facts are paraphrased in our words and cited; no text or images copied. Lines with no public source say "Nel plant guide, awaiting expert review".
- The tree now follows how a plant is grown (`growKind`): tray microgreens, jar sprouts, regrown onion, seed pots, mint cutting. Moong mold is always discard; microgreen tray mold is discard (LSU); pot seedlings get damping off (UMN, USU); onion pests are thrips (TNAU); pudina gets "No roots yet" (2 to 4 weeks, Montana State).
- Sprouting waits per plant (`waitUntilDay`): coriander 15 days (TNAU 8 to 15), palak 12 and keerai 10 (our guide), moong 1, microgreens sproutDay + 1.
- Advice carries `sources` (1 to 2) and `checkAgain`; `adviceFor(problem, plantId)` rewords per plant where needed.
- Result screen: Now / Next time / Why tabs (Segmented). Step numbers are grey with black figures; the main action stays the black primary button; the step ring stays top right. Why shows what the grower saw, their answers and linked sources.
- Flagged, not changed (affects streaks and levels): radish cycle 6 to 8 days vs USU 8 to 12; coriander harvest 21 to 28 days looks short. Sunflower soak changed to 8 to 12 hours (USU).

## Plant Doctor: "how much did it help?" (2027-01-01)
- After This helped, a sheet asks "Did it solve the problem?" with three choices: A little, Somewhat, Fully (the founder picked the three-choice design). Optional: closing the sheet keeps the plain "helped" report.
- Real emoji from Google's Noto Emoji (SIL OFL 1.1, free, listed in Third-party notices): slightly smiling, smiling eyes, star-struck, built by `scripts/build-emoji.py` as 56 dp WebP at 1x/2x/3x (60 KB).
- Motion on the native driver: cards pop in one by one; a pick bounces and wiggles its emoji, dims the others, sends a ripple (Fully adds a ring of sparkles) and then floats gently. Lite mode and Reduce Motion show the states without motion; loops stop when the sheet closes or the app is in the background. Selection haptic on pick, success haptic on Done; Done sends once per opening.
- Shared: `HELP_SCORES`, `parseHelpScore`; `reportProblem` takes an optional `score`, kept only when it helped, on the same report key (a key from another plant is refused). Tested.

## Snap result screen, variant 9 (2027-01-01)
- Order by importance: the photo with a light badge (white, coloured text: green counted, amber checking or waiting, red retake, grey already today); the Send bar on the photo (watchers' nicknames, a full 44 dp Send); one result card (soft round icon top left in the state's colour, heading, one line, then what was earned under the text column); tips and notes in cards; the one-time reminder; the optional stage card; then at most two actions.
- Actions: Snap {plant} next + Done; retake + "Think this is a mistake?"; offline: See the queue + Done; harvest day: Harvest now + Done only (founder). Share your streak milestone moved into the result card as a quiet link.
- FlowScreen's title became optional so a screen can carry its heading inside a card. Parts live in `src/features/checkin/ResultParts.tsx`.

## Market price sheet, variant 3 (2027-01-01)
- Three barely lifted cards (new `soft` card tone, shadow `0 1px 4px` at 4%): the latest price with its change and "Latest report, {date} · {city} mandi" plus the honest wholesale line; four weekly averages as bars (this week Magic Green, the rest soft green, values on top, bars from zero so a small rise looks small, a dashed stub for a week with no report, rising once on the native driver); the source.
- The change is now worked out from the two weekly prices exactly as shown (`shownPerKg`), so ₹40 → ₹44 reads 10%, never an unrounded 12%. Agmarknet names read cleanly (`commodityLabel`: "Coriander (leaves)"). Both tested; the smoke test checks the change against the bars.

## Insight sheets: full height and less text (2027-01-01)
- Every insight (price, weather, pests, feeding) is the same route, now a full-screen modal that slides up: no gap, square corners, the title and Close fixed on top (under the status bar) with a hairline once the content scrolls.
- Less text, same information: weather days show high/low, humidity and rain as icon and number (the full words are read out); the city joins "Updated … · Bengaluru"; the reminder note, the chemical-spray note and the "amounts scaled by us" note became short lines in the source card's small print, which now reads on one line ("Tips come with your daily reminder · Expert review pending · Sample data"). Pests offer Plant Doctor once, after the list, not on every card. Every sheet ends with its source in a soft card.

## Growers to follow, one at a time (2027-01-01)
- Watch, Today: five picks a session in one short card (founder's pick: info, then Skip and Follow side by side), soft layers behind while more wait, "1 of 5" by the title. A Welcome Crew grower comes first, then language and city (`pickSuggestions`). Follow shows Following for a beat, then the next card; Skip (or a swipe left) slides it away. Skipped growers are not suggested again (kept on the phone, capped at 300). When all picks are done the whole block, title included, goes; the invite stays.
- A session is opening the app, signing in, or coming back after 30 minutes away (`isNewSession`); picks stay put within it. A pick who was followed meanwhile, or dropped off the feeds, is passed over.

## Insight sheets use the app's one bottom sheet (2027-01-01, later the same day)
- The insight route is now see-through and shows the shared `Sheet`: it opens at half the screen (`start={0.5}`), scrolling the content grows it to full height with square corners and the status bar filled (the existing cap), and the title row (round icon, title, Close) stays on top. Closing plays the sheet out, then goes back. `Sheet` gained optional `start`, `icon`, `closeButton`, `tone="bg"` (white cards on beige) and `onHidden`; no new sheet component.
- Watch: a clear break (`space.lg`) above Today's Sprouts after the suggestions and the invite.

## Wallet: one main action, earning in its own card (founder, 2 Jan 2027)
- Use credits is the only button under the card. Ways to earn moved to a quiet card under Last 8 weeks (LinkCard: the
  closed-Accordion look with an onward chevron), summed up as "Harvests, streaks, friends and more".
- Last 8 weeks folds into an Accordion, closed by default; its header sums what the 8 weeks earned and spent.
- Watch: the "Picked by your language, plants and city" line under Growers to follow is gone.

## Sheets measure their own area (founder, 2 Jan 2027)
- On Android the window height leaves out the status bar, so a full-height sheet stopped one status bar short of the
  top. The Sheet now measures the modal's area (the whole screen) and uses the window height only until then; a
  keyboard that resizes the window never shrinks it.

## A tap outside a half-open sheet closes it (founder, 2 Jan 2027)
- Every bottom sheet closes on a tap on the dimmed area. On a sheet that can grow, the still scroller reaches up over
  that area at the start height, so its room above the content now answers a tap the same way (a drag still grows
  the sheet). Screen readers keep the dimmed area's own Close button.

## No poll card in My Garden (founder, 2 Jan 2027)
- The occasional marketplace poll card is gone from My Garden; polls live in Play only.

## My Garden's sky (founder, 2 Jan 2027)
- The header behind My Garden's top bar shows the time of day at the grower's city and the weather over it (the
  founder's version 10, then B). No sun or moon objects: only the sky's colour and soft light, faint stars at night.
- Time of day comes from the sun at the city (NOAA sunrise and sunset from the date and the hub's coordinates, city
  level only): morning from 30 minutes before sunrise for 4 hours, afternoon until 90 minutes before sunset, evening
  until 40 minutes after, then night. It is worked out from the instant, so it is right in any phone time zone, and
  the app wakes exactly at the next change (at most an hour away) instead of polling.
- Weather: a new `getSky()` reading per city (clear, cloudy, drizzle, rain, heavy, storm, fog), cached 30 minutes,
  read tolerantly (unknown words mean clear; a broken or 6-hour-old reading shows the plain sky). Sample data now; the
  live feed can map WMO codes (Open-Meteo, CC BY 4.0, credit line needed) with `skyFromWmo`.
- Rain in real terms: drop sizes from Marshall–Palmer, falling speeds from Atlas 1973, slant from the wind (small
  drops slant more), about half the near drops hit the header itself with a crown ring, a wet bead and spray on a
  gravity arc (only drops over 0.8 mm). Lightning: a thin far bolt, three return strokes in a third of a second,
  every 4 to 9 seconds.
- Performance: one native-driver clock drives everything; each drop maps it through its own period, so no JS runs
  per frame. Drops are laid out once per weather. The clock stops when the tab is away or the app is backgrounded.
  Lite mode: a third of the drops, no spray or bolt. Reduce Motion: the still sky. A boundary falls back to the
  plain gradient if anything throws.
- Night and storms turn the title and the status bar light. The dark page at night (B) needs the app's colours to
  switch as a set; that is the next step.

## The night theme (founder, 2 Jan 2027: "dark theme only in night", variant B)
- Night at the grower's city (the same sun rules as the sky) turns the whole app dark; morning, afternoon and evening
  stay light. Night values live in `theme/dark.ts` under the same semantic names; pictures (fire, ice, the wallet
  card, the camera, brand art) keep their colours. Night text is checked at WCAG AA in tests/dark.test.ts.
- How it switches without rewriting every screen: `index.ts` picks the theme first (`src/theme/boot.ts`), before
  any screen builds its styles, from a tiny synchronous hint (the city hub name and a preview override; a file on
  the phone, localStorage on the web). So styles cost nothing per render. My Garden's sky turns to night live; the
  rest follows at the next start, or when the app comes back after 10 minutes or more into a different part of the
  day (a quiet reload, back on My Garden). A preview override (Preview: Theme) wins.
- At night the main button is light with dark text, and the water effect on it stays off (it is tuned for black).
- The smoke run pins the day theme at its start and checks the night theme at its end.
- Two text colours for fills (2 Jan 2027): `textOnPrimary` stays white in both themes (photos, banners, green and
  danger fills); the new `textOnInk` is for the ink fill (main buttons, picked chips, the streak pill's ink) and turns
  dark at night, when the ink is light. The page's dot grid uses the panel edge colour, so it dims at night.
- While the app is in the night theme, My Garden's header keeps the night sky (so the white title always sits on a
  dark sky) until the next start picks the day theme.
- Settings > Display and data > "Dark theme at night" (founder, 2 Jan 2027): on by default. Off keeps the app light at
  night too (My Garden's header still shows the night sky). Kept in the start-up hint so the choice applies before
  anything draws; switching it at night restarts the app into the new theme, by day it simply applies at night.
- Full night review (2 Jan 2027, all ~400 smoke screenshots in the night theme): fixed the launch screen, the streak
  ice podium, the Splash game's sky (its words were unreadable), the Hall of Fame winner row (own `winnerRow` and
  `winnerInk`, so coins and medals keep `goldInk`) and the camera inside Welcome's phone (a camera is black in both
  themes). The certificate stays white: it is a paper document. Badges keep their pale art.
- Lime ("today") fills always take black text (`textOnAccent`), in pills, the camera's lime pill and the task card.
- `SMOKE_THEME=dark` runs the whole smoke in the night theme for a full review; the normal run stays on the day theme.

## 2 Jan 2027: Step by step (UX review idea 1)
- Founder's pick after five rounds of mockups: every section stays open from day one (no locked tabs, no blurred
  screens); only a few actions wait for a little progress, and tapping one early opens one simple sheet (option 2):
  a badge above the title (lock + what opens it), the title, one short line (at most 1.5 lines, about 55 characters
  so Tamil fits), "Snap a plant" and "Not now". No progress bar or chart.
- Rules (`@nel/shared` steps.ts, tested): cheer and follow after the first snap; spend credits after 3 snap days;
  Splash after 5; a place on the grower boards at the first harvest or a 7-day streak. Watchers and existing growers
  (`Me.steps.all`) never see a step; undoing (unfollow, taking a cheer back, changing today's cheer) is never gated.
- The server enforces the same rules and refuses with `forbidden` / `step_locked:<action>`; the app explains them.
  `Me.steps` is optional and read tolerantly: missing or broken means everything open on the client (the server
  still refuses), so an older server keeps today's behaviour.
- Nudges: the Splash card and Your place say what is left ("5 more snaps", "Harvest once or keep a 7-day streak");
  after a snap opens something, one toast says so ("You can cheer and follow growers now").
- A locked grower is left off the grower boards (only they see their score), like a private account.
- One sheet for the app (StepSheetHost in the root layout, onboarded accounts only). From inside another sheet
  (early unlock), that sheet slides away first, so two sheets never present at once.
- Preview chips: Steps: new grower / 1, 3, 5 snaps / all open. The smoke run checks each sheet as a new grower,
  then opens every step for the rest of the run.

## 2 Jan 2027: Care nudges (UX review idea 2)
- Weather (founder: "just a simple subtle banner with a dismiss icon; if it's not needed, don't show it"): one
  warning-tinted line with a × on My Garden, only for heavy rain, a storm, or heat of 36° or more (care.ts). Drizzle,
  rain, cloud and fog say nothing. × hides that kind for the IST day; a storm after closed heavy rain still shows.
  A regional weather pause (PRD 16.5) takes its place when one is declared. The line is not tappable.
- The sky reading gained an optional `tempC` (parsed tolerantly; the sample follows each city's December low/high).
- "Is this normal?" (picks 4 and 12): on Days 2 to 4 of a plant, one quiet line on its card, "White fuzz on roots?
  Usually normal", with a ×. Tapping opens the answer sheet (check tile, "Root hairs. All good.", one line, Back to
  my plant, and "Grey web or musty smell? Check it" into Plant Doctor's fuzz check). Once opened or closed, the line
  never comes back for that plant. The sheet reassures; it never diagnoses.
- Dismissals live in prefs (today's weather keys only; at most 50 plant ids). Preview chips: Care: a plant on Day 3,
  heat 38°, sample heat, show tips again.

## 2 Jan 2027: The "now open" card (founder's pick 12 of the unlock celebrations)
- When a snap opens a step, a small dark card drops in under the status bar (spring), a gold padlock on it tries once
  and clicks open (the long leg stays in, the short leg lifts and swings 9°), a dozen gold, white and green stars
  burst and drift down, and after 3.6 s (8 s with a screen reader) it tucks back up. One light haptic as it opens.
  Tapping goes to what opened: Watch, Sprout Credits, Splash or Ranks. It replaces the earlier toast.
- The padlock is `Padlock` in src/ui/Unlocked.tsx: body and shackle are two SVGs so the shackle moves on the native
  driver; gradients only from lock* tokens (one gold material in both themes; the card lifts to #2A2F39 at night).
- Lite mode and Reduce Motion: the card fades in with the lock already open and no glitter.
