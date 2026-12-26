# Security, scale and reliability bar (PRD 14.9, founder, 26 Dec 2026)

Every new piece of code is written to this bar now; in-depth load and stress testing comes before launch.
No app can promise it can never be broken: the bar is defence in depth. Every check that matters runs on the
server, the app holds nothing worth stealing, breaking in costs more than it is worth, and abuse is caught fast.

## Targets
- 50,000 concurrent sessions; API p95 under 300 ms; error rate under 0.1%; crash-free sessions 99.8% or more.
- 60 fps on a 3 GB Android phone; cold start under 3 s; nothing on the JavaScript thread per animation frame.

## Rules for every change (app and server)
1. Server decides: XP, ranks, rewards, streaks, prices and limits are computed only on the server. The app never
   sends an ID it expects to be trusted; every function re-checks the caller. Row-level security, default deny.
2. Validate twice: the shared pure validators in `packages/shared` run in the app and again in the Edge Function.
   Size and rate limits on every field and upload. User text is never rendered as HTML or code.
3. Writes are idempotent: one key per action (harvest, crop failed and sends have one; check-in, cheer, follow and
   purchase need one). A double tap, a retry or the offline queue can never do it twice.
4. Nothing hangs: every network call has a timeout; at most 3 retries with backoff and jitter, and only for safe or
   idempotent calls; circuit breakers on SMS, weather and push; every screen has loading, empty, error (with Retry),
   offline and paused states; loops are bounded and guarded.
5. Sign-in: OTP checked server-side, hashed, 5-minute expiry, 5 tries; limits per number, device and IP; 15-minute
   access tokens; rotating refresh tokens in secure storage, reuse revokes the family.
6. Privacy: location never leaves the server finer than city and distance band; contact details private to Me.
7. No secrets in the repo or the app bundle (EXPO_TOKEN lives only as a GitHub Actions secret).
8. Bots and AI-driven clients: Play Integrity on sensitive calls, Turnstile on web and admin, per-account and
   per-device quotas, live capture checks on photos, anomaly alerts.
9. Mapped to the OWASP Mobile Top 10 (2024) and OWASP API Security Top 10 (2023); object-level authorisation,
   authentication and unrestricted resource use first.

## To do
- [ ] Shared validation schemas used by both the app and the Edge Functions
- [ ] Rate limits and quotas in Cloudflare and in every function
- [ ] Idempotency keys on check-in, cheer, follow and purchase
- [ ] Refresh-token rotation with reuse detection
- [ ] Row-level security policies and pgTAP tests for every table
- [ ] Network layer: timeouts, bounded retries with backoff, circuit breakers
- [ ] An error boundary with Retry on every route (the app root has one today)
- [ ] Play Integrity on sensitive calls
- [ ] k6 load test at 50,000 concurrent users and a 30-minute soak
- [ ] Semgrep, gitleaks, MobSF and OWASP ZAP in CI; an independent penetration test before public launch
- [ ] Red-team pass with scripted and AI-driven clients
- [ ] Chaos drills: SMS provider down, database read-only, slow network
