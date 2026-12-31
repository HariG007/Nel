# Levels, XP, plants and credits (the ladder)

Founder brief, 31 Dec 2026: levels 1 to 4 should be easy; from level 5 it should get harder, so people stay for years.
The rules also have to be ready for the climbing-path screen, which is still to come.
Code: `packages/shared/src/domain/ladder.ts`.
Tests: `tests/ladder.test.ts` covers the rules and also checks the pacing for three kinds of grower.

## How a level is worked out, in five steps

1. **XP comes from growing.**

   | What you do | XP |
   |---|---|
   | The day's first snap | 50 (100 in the 7 to 10 am morning window) |
   | 2nd, 3rd and 4th plant snapped the same day | +10 each (nothing more after that) |
   | Streak days 3 · 7 · 14 · 30 · 60 · 100 · 200 · 365 | 25 · 75 · 150 · 300 · 500 · 800 · 1,200 · 2,000 |
   | First sprout | 25 |
   | A harvest | 150 + 25 for each day of the crop's shortest cycle (moong 200, mustard 325, coriander 675; at most 2,000) |
   | A plant type you have never harvested before | +150 |
   | Someone grows your plant ("Grow this too", Day 3) | 50 |
   | Cheering as a watcher | 2 each, at most 10 a day |

2. **Each level has an XP floor.**
   - Levels 1 to 4 are close together: 0, 300, 800 and 1,500 XP.
   - From level 5, each step is 12% bigger than the one before. That gives 3,100 for level 5, then 4,900, 6,900, 9,150 and so on up to 242,050 for level 30.

3. **From level 5, a level also has a gate.** XP alone cannot get you past a gate, so the ladder rewards growing rather than grinding. Gates only ever go up.

   | From level | Harvests | Different plant types | Longest streak |
   |---|---|---|---|
   | 5 | 2 | 1 | — |
   | 6 | 3 | 2 | — |
   | 8 | 5 | 3 | 7 |
   | 10 | 8 | 4 | 7 |
   | 12 | 12 | 5 | 10 |
   | 15 | 18 | 6 | 14 |
   | 20 | 30 | 8 | 21 |
   | 25 | 45 | 10 | 30 |
   | 30 | 60 | 12 | 45 |

4. **Your level is the highest one where you have reached both the XP floor and the gate.**
   - It never goes down. The server keeps the highest level you have reached, so a later change to the ladder cannot demote anyone.
   - When you have the XP but not the gate, the level sheet says what is missing, for example "For Level 5: 1 more harvest".

5. **Reaching a level pays credits once.**
   - Levels 2 to 4 pay 10 each.
   - From level 5 a level pays 20, and each later level pays 5 more, up to 100.
   - The first level of a chapter pays an extra 100.

## What each part of the ladder opens

| Level | XP | Chapter | Opens |
|---|---|---|---|
| 3 | 800 | Seed | 3rd plant slot (or your first harvest); Tier 1 plants, Tulsi and Wheatgrass (or 1 harvest; 100 credits early) |
| 5 | 3,100 | **Sprout** | Tier 2 plants, Chilli and cherry tomato (or 3 harvests; 250 credits) |
| 6 | 4,900 | Sprout | 4th plant slot |
| 8 | 9,150 | Sprout | Tier 3 plants, Okra and Brinjal (600 credits; no harvest path) |
| 9 | 11,650 | **Sapling** | Chapter bonus |
| 10 | 14,450 | Sapling | 5th plant slot |
| 11 | 17,600 | Sapling | Tier 4 plants, Curry leaf and Lemongrass (or 10 harvests; 1,000 credits) |
| 13 · 18 · 24 | 25,100 · 53,300 · 116,750 | **Bloom · Grove · Forest** | Chapter bonuses |

Plant tiers and slots open at a level's XP floor, not when you actually reach the level. A gate holds back the level number and its credits, but never a plant or a slot you have earned.

## How fast it is (checked by `tests/ladder.test.ts`)

The test runs the real rules day by day for three kinds of grower and takes the middle of five runs:

- **Casual:** 1 plant, snaps 60% of days, a harvest about every 2 weeks.
- **Regular:** 2 plants, snaps 85% of days, a harvest about every week.
- **Dedicated:** 3 or more plants, snaps 97% of days, a harvest every 4 days, with longer crops over time.

Days until each level is first reached:

| Grower | L2 | L3 | L4 | L5 | L6 | L8 | L10 | L12 | L15 | L20 | L25 | L30 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Casual | 3 | 17 | 29 | 45 | 85 | 141 | 216 | needs new plant types | | | | |
| Regular | 3 | 6 | 10 | 24 | 37 | 70 | 106 | 153 | 244 | 490 | 893 | 4+ years |
| Dedicated | 3 | 3 | 5 | 14 | 21 | 41 | 62 | 81 | 118 | 231 | 434 | 783 |

The test fails if any of these move outside their targets, so a retune can't quietly break the pacing:

- A regular grower reaches level 4 within 14 days, and level 5 in weeks 2 to 5.
- A regular grower reaches level 10 in months 3 to 6, and level 20 takes more than a year.
- A dedicated grower needs at least 600 days for level 30.
- A casual grower can still reach level 10.

## Tuning without an app update

The whole ladder is one config that the server sends: floors, growth, gates, chapters, slots, tiers, XP and credits.

- `clampLadder` checks and clamps every field, sorts and removes duplicates from lists, and makes gates only go up. Anything missing or broken falls back to the defaults, so a bad config can't break the app or hand out unlimited rewards.
- Tables are built once for each config.
- The level you have reached is kept on the server, so changing the curve is always safe.

## What to measure (to tune the config)

1. **Time to level:** median days to each level by sign-up cohort, compared with the pacing table above.
2. **Early funnel:** share of week-1 actives at level 4 by day 14 (target 60% or more), and at level 5 by day 35 (target 35% or more).
3. **Gate waits:** share of actives waiting on a gate, and the median wait for each gate. If a gate's median wait is over 30 days, loosen it.
4. **Churn at a gate:** 14-day churn for people waiting on a gate compared with everyone else. If it is noticeably higher, the gate is too hard.
5. **Where XP comes from:** snaps, harvests, streaks, watching. At least 80% should come from growing, not watching or games.
6. **XP per active day:** the distribution. Anything above the 99.9th percentile is flagged for review (anti-abuse).
7. **Credits:** weekly spend compared with earn (target 0.6 to 0.9), the trend in the median balance (watch for inflation), and the share of each tier opened with credits rather than the free way (target 20 to 40% for Tiers 1 and 2, under 30% for Tiers 3 and 4).
8. **Slots:** share of growers whose slots are all in use, and for how long. If that is high and long, slots are too scarce.
9. **Long tail:** share of people active at day 90 and day 180 who went up a level in the last 30 days (target 50% or more), so everyone still feels progress each month.

## Ready for the climbing path (to build later)

- `levelPath(view, cfg, { behind, ahead })` returns a bounded window of levels for the path screen. Each one has:
  - its state: `done`, `current`, `next` or `locked`;
  - its XP floor;
  - its chapter, and whether it starts one;
  - its gate;
  - its rewards: credits, slot and plant tiers.
- `Me.level` (a `LevelView`) is the server's answer for the current level: level, chapter, progress, XP to next, what the next gate still needs, whether you are waiting on a gate, and whether you are at the top.
- `levelsReached(before, after)` lists the levels just reached, so the server can pay each one once and the app can celebrate each one.
