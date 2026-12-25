# Achievements Worth Getting: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. One session, no subagents for building (the owner's preference, see HANDOFF). Not started: the owner asked for the plan only.

**Goal:** Stars and small perks for 31 new tricky achievements, and six core achievements whose buffs grow with each tier.

**Architecture:** Two small modules at the bottom hold all new state, so any rule can ask them without import trouble. `trials.ts` counts tries; `stars.ts` answers "how much does this perk or core tier give now?", with 0 for none. `feats.ts` stays the list and the judge. The other rules only gain one-line hooks.

**Tech Stack:** TypeScript, Preact, Vitest, Playwright with Electron. Nothing new to install.

**Spec:** `docs/superpowers/specs/2026-12-25-achievements-design.md`. Its tables hold every name, star, rule, cost and number. They are not repeated here.

## What makes this plan quick
1. **State first, in one go.** Everything else depends on two modules, so saves change once.
2. **Each rules file is opened once.** Its tries, perks and buffs go in together (table in Task 3).
3. **Few hooks.** 6 tries are read from the shop as it is and 5 from the day's ledger at midnight. Only the rest need a hook.
4. **Tests as tables.** One row per try or perk, not one test each.
5. **Slow things once.** While building: `tsc`, the touched test files and the fingerprint. The full suite, the app tests and packaging run only in Task 5.
6. **Usable after each task.** Work can stop after any of them.

## Checked before planning
| Doubt | Found | Decision |
| --- | --- | --- |
| Cabinet of wonders (10) | Served at once by hand: sold out in 1 to 2 of 40 evenings at the start, 21 to 28 of 40 late | Keep |
| Daylight robbery (11) | 4 of 40 at the start, 15 to 17 of 40 later | Keep |
| One-trick shop (7) | Food earns 3 to 31 a piece, and a late shop has about 89 visitors a day. Possible late, but not shown | Keep 1,000, measure in Task 3, use 500 if the automated player never comes near |
| Mind reader (14) | Limits are whole numbers, so cheap goods leave few to guess from. Not measured | Keep, measure in Task 3 |
| Fine dining (17) | 7 kinds of goods are worth 200 or more | Keep |

## Global Constraints
- Names, stars, rules, costs and numbers exactly as in the spec.
- Nothing rolls the main dice. Chances (Patient ear) use `hash`.
- Without perks and collected tiers a shop plays exactly as 2.15.1.
- The 2D rules, where `s.world` is missing, do not change.
- Older saves open. Damaged new fields are refused with a message.
- No gold rewards, no work on the late game, no push to `main`.

## Calls made here
- A perk can be changed once a day: what was bought or taken back today waits until tomorrow. Any number of perks may change on the same day.
- The showcase item stays until another is picked, at most once a day.
- "Reason why a try failed" shows for day-long tries only when the day came close: at least half its sales fitted, or only the profit was missing.
- Collect all appears when more than three rewards wait, as in older saves.
- A tier's buff starts when it is collected. Collecting a higher tier first is allowed.

## Review Focus
1. A save opened in the middle of a day: that day must not count as a whole one.
2. Achievement ids that no longer exist: no blank names in messages, counts or the ending.
3. Taking back a perk whose room is in use, or changed today: refused, nothing altered.
4. Buying out the rival, handing it back and buying it again, also while following his prices.
5. The last story ending, and stories starting over, also after saving and loading.

---

### Task 1: State, stars and list
**Files:** Create `src/sim/trials.ts`, `src/sim/stars.ts`, `tests/stars.test.ts`. Modify `world.ts`, `save.ts`, `shop.ts` (commands), `feats.ts`, `ui/store.ts`, `ui/App.tsx`, `tests/feats.test.ts`.

**Produces:**
- `Trials { done: string[]; run: Record<string, number>; why: Record<string, string>; won: number; told: string[]; grudges: string[]; low: string[]; today: Today }`, `Today { day; whole; bare; idle; themed; theme; cursed }`
- `reach(s, id)`, `step(s, id, goal)`, `broke(s, id, why)`. All do nothing without a world.
- `Stars { collected: string[]; perks: Record<string, number>; since: Record<string, number>; showcase: { item: string; day: number } | null }`
- `perk(w, id): number`, `core(w, id): number`, `tierOf(w, id): number`, `PERKS`, `CORES`, `tierId(core, n)`. All take `s.world`, which may be missing.
- `applyStars(s, c)` for `collect | collectAll | buyPerk | dropPerk | setShowcase`; `perkLocked(s, id)` and `perkKept(s, id)` give the reason as text, or `''`
- `coreStandings(s)`, `nameOf(id)`, `freeStars(s)`, `waiting(s)`

- [ ] Save the fingerprint of 2.15.1: `solo` for seeds 11, 12 and 13 over 40 days, hash of the save without `log`, `trials`, `stars` and `feats`.
- [ ] Write failing tests: 68 achievements and 6 cores; 110 stars to earn, 141 to spend; a level needs its tier and its stars; taking back returns all stars, but not on the day it changed; Spare corner needs its room free; an older save gets `level x (level - 1) + wins` missions, loses the 17 old ids, and has everything waiting; a round trip is exact; damaged fields are refused.
- [ ] Implement. Both state fields go into `NEW_WORLD`; `today.whole` is false for a save without them.
- [ ] `npx tsc --noEmit`, `npx vitest run tests/stars.test.ts tests/feats.test.ts tests/save.test.ts`, fingerprint unchanged. Commit.

### Task 2: The tab
Comes before the rules, so that every later try can be seen working.

**Files:** `ui/screens/Achievements.tsx`, `ui/style.css`, `ui/App.tsx` (mark on the tab), `e2e/feats.spec.ts`.

- [ ] Build it as sketched in the spec: stars and filter, ready to collect, then per group the core achievement, its perks and its list. Reasons come from `perkLocked`, `perkKept` and `trials.why`.
- [ ] Write the app test: load a shop with rewards waiting, collect one, buy a perk, see the stars change, find it all again after saving and loading.
- [ ] Look at it at 1180 by 700 and at 2560 by 1440, with nothing earned and with everything earned. Commit.

### Task 3: Rules, one file at a time
**Files:** Create `src/sim/attempts.ts` (`watch(s)` every tick, `dayEnds(s)` at midnight before the bills, `nightEnds(s)` after them), `tests/tries.test.ts`, `tests/perks.test.ts`. Modify the files below, top to bottom.

Numbers are those of the spec's table.

| File | Tries | Perks and buffs |
| --- | --- | --- |
| `attempts.ts`, read from the shop | 8, 12, 19, 20, 25, 27 | |
| `attempts.ts`, from the day's ledger | 5, 6, 7, 16, 18 | |
| `attempts.ts`, night and all day | 4, 21, 24 | |
| `shop.ts` | 14, 22, 26 | Trade core, Showcase, Quick carts |
| `haggle.ts` | | Patient ear, Trade core on the limit |
| `customers.ts` | 29 | Loud crier |
| `craft.ts` | 13 | |
| `champion.ts` | 1, 2, 3, wins, stories again | Cellar core, Sturdy straps, Danger pay |
| `cellar.ts` | 17, 32 | Second helping, Theme shop |
| `night.ts` | 10, 11, 31 | Street core, Bigger cart |
| `rival.ts` | 9, 23, `handBack` | Early bird |
| `goblins.ts`, `helpers.ts` | 28 | Crew core, Good master, Oiled joints |
| `opportunities.ts` | 30 | Sharp eye |
| `market.ts`, `costs.ts`, `folk.ts`, `stands.ts` | | Money core, Thrifty, Friendly face, Shop core |

Number 15 exists already.

- [ ] For each row: add its table rows to the tests (a try that is earned and one that just misses; a perk off, at each level, and off again), see them fail, add the hooks, see them pass.
- [ ] `handBack`: only when bought out; the purse is 2,000, he opens in three days, the nightly takings stop, `haul` is kept, nobody is followed.
- [ ] Stories: `trials.told` decides which comes next; `chain.finished` only ever grows, so "The whole tale" stays as it is.
- [ ] Test the five points under Review Focus.
- [ ] Measure numbers 7 and 14 with the automated player, in a late shop. Change a number only if it is never reached, and tell the owner.
- [ ] Run the touched test files, `tsc` and the fingerprint. Commit after `night.ts` and at the end.

### Task 4: Numbers shown elsewhere
Texts that would now be wrong for a player with perks.

**Files:** `Cellar.tsx`, `Hud.tsx`, `three/view.ts`, `three/targets.ts` (appetite), `Night.tsx` (run of sales), `Deals.tsx` (fee), `Shelves.tsx` (furniture), `Upgrades.tsx` (crier), `champion.ts` (risk text), `Rival.tsx` (hand back, asks first), `Goods.tsx` (showcase mark).

- [ ] Replace each fixed number by the function the rules use. Add "hand it back" to the app test. Commit.

### Task 5: Whole game and package
- [ ] Add the new commands to `src/bots/fuzz.ts` and play 12 shops. No broken rules.
- [ ] `npm test` in two halves side by side, with `feats.test.ts` alone, because it has run out of time on a busy machine.
- [ ] Twelve saves made with 2.15.1 open and play on.
- [ ] One review of the whole branch, and fix what it finds.
- [ ] Version 2.16.0, README, HANDOFF (what is easy to break, tested, open) and `decisions-3d.md`.
- [ ] Build, package, run the app tests on the packaged app, one at a time. Compare `app.asar` and send the Windows zip.
- [ ] Push the working branch. `main` only when the owner says so.

## If it has to be smaller
Tasks 1 and 2 with the rows for `attempts.ts` and `champion.ts` already give 17 of the 31 tries. The perks can follow as a second version.
