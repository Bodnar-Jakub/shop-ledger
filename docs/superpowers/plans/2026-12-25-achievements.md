# Achievements Worth Getting: Implementation Plan

> Executed natively with superpowers:executing-plans, as the owner prefers (see HANDOFF).

**Goal:** Stars and small perks for 31 new tricky achievements, and six core achievements whose buffs grow with each tier.

**Architecture:** Two leaf modules hold new state on the world: `trials.ts` (streaks, what was managed, why a try failed) and `stars.ts` (what was collected, perk levels, core buffs). Rules ask `stars.ts` for a number that is 0 without a perk. `attempts.ts` watches days and ticks. `feats.ts` stays the list and the judge.

**Tech Stack:** TypeScript, Preact, Vitest, Playwright with Electron, as before.

**Spec:** `docs/superpowers/specs/2026-12-25-achievements-design.md`

## Global Constraints
- Names, stars, rules, costs and numbers exactly as in the spec's tables.
- Nothing rolls the main dice. Without perks and collected tiers a shop plays exactly as 2.15.1.
- `src/sim` knows nothing of drawing. The 2D rules (`s.world` missing) are unchanged.
- Older saves open; damaged `trials` or `stars` are refused with a message.
- No gold rewards. No push to `main`.

## Review Focus
1. A save made in the middle of a day, a story or a streak: no achievement is given for a day that was only partly seen.
2. Achievement ids from older saves that no longer exist: no blank names in messages, counts or the ending.
3. Taking a perk back while its room is in use, or twice in one day: a clear refusal, nothing changed.
4. Buying out the rival, handing it back and buying it again, also while following his prices.
5. The last story ending while a champion is away, and stories starting over.

## Tasks

### Task 1: State and stars
**Files:** Create `src/sim/trials.ts`, `src/sim/stars.ts`, `tests/stars.test.ts`; modify `world.ts`, `save.ts`, `shop.ts`.
**Produces:**
- `Trials { done: string[]; run: Record<string, number>; why: Record<string, string>; won: number; told: string[]; grudges: string[]; low: string[]; today: Today }`, `newTrials()`, `trialsFit(x)`
- `reach(s, id)`, `step(s, id, goal)`, `broke(s, id, why)`; all do nothing without a world. `broke` writes to the log from 2 steps in.
- `Stars { collected: string[]; perks: Record<string, number>; since: Record<string, number>; showcase: { item: string; day: number } | null }`, `newStars()`, `starsFit(x)`
- `PERKS`, `CORES`, `perk(w, id): number`, `core(w, id): number` (0 when absent), `tierOf(w, core): number`, `applyStars(s, c)` for `collect | collectAll | buyPerk | dropPerk | setShowcase`
- [ ] Tests: totals 110 and 141; a level needs its tier and enough stars; dropping gives all stars back, not on the day it was changed; Spare corner needs free room; round trip; damaged data refused.
- [ ] Implement, run, commit.

### Task 2: The list and the core tiers
**Files:** `feats.ts`, `tests/feats.test.ts`, `ui/store.ts`, `ui/App.tsx`.
**Produces:** `Feat.stars`, `Standing.why`, `coreStandings(s)`, `nameOf(id)`, `tidyFeats(s)` which drops ids that no longer exist.
- [ ] Tests: 68 achievements and 6 cores; mission wins counted across level ups; an older save gets exact wins.
- [ ] Implement, run, commit.

### Task 3: The 31 tries
**Files:** Create `attempts.ts`, `tests/tries.test.ts`; hooks in `champion, haggle/shop, craft, night, rival, goblins, cellar, customers, opportunities`.
- [ ] For each of the 31: a test that earns it, and one that just misses it.
- [ ] Stories start over; the rival can be handed back. Implement, run, commit.

### Task 4: What perks and buffs do
**Files:** `shop, market, costs, cellar, customers, folk, goblins, helpers, champion, opportunities, night, rival, stands, haggle`; `tests/perks.test.ts`.
- [ ] For each perk and core: a test with it off, at each level, and back off.
- [ ] A shop without any plays 40 days exactly as at the commit before this work (compare saves without the new fields).
- [ ] Implement, run, commit.

### Task 5: The tab
**Files:** `Achievements.tsx`, `style.css`, `App.tsx`, `Rival.tsx`, `Cellar.tsx`, `Night.tsx`, `Deals.tsx`, `Shelves.tsx`, `e2e/feats.spec.ts`.
- [ ] Collect, buy, take back, filter, live progress and reasons; figures elsewhere show the player's own numbers. Look at it at 1180 by 700 and 1440p.

### Task 6: Whole game
- [ ] Measure achievements 7, 11 and 14 with automated players; all tests; random play with the new commands; one review of the whole branch; notes and version 2.16.0; Windows zip.
