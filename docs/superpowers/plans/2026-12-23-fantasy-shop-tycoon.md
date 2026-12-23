# Shop Ledger Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an offline desktop fantasy shop tycoon that runs itself while always offering the player something profitable to do.

**Architecture:** A pure, seeded simulation (`src/sim`) advances one game minute per `tick` and changes only through `tick` and `apply`. A Preact interface (`src/ui`) renders the state and sends commands. Electron (`electron/`) provides the window and save files. Automated players (`src/bots`) drive the same two functions to check balance.

**Tech Stack:** TypeScript, Preact, uPlot, Vite, Vitest, Electron, electron-builder, Playwright (preinstalled).

**Spec:** `/home/user/docs/superpowers/specs/2026-12-23-fantasy-shop-tycoon-design.md`

## Global Constraints
- Project root: `/home/user/shop-ledger`, a new git repository. All paths below are relative to it.
- `src/sim` imports nothing from the interface, Electron, `Date` or `Math.random`.
- Gold is a whole number everywhere. All state is plain JSON.
- A day is 720 ticks (08:00 to 20:00, then straight to the next day). 1x is 4 ticks per second, so a day lasts 3 minutes. Speeds: 0, 1, 2, 4.
- Every command works while paused.
- No decorating, walkable shop, online features or music.
- Haggling is optional; never haggling must stay viable.
- At least 2 opportunities are open at any moment.
- The champion never dies permanently.
- Every change to gold goes through `post()` with a cause.

## Review Focus
1. Computer sleeps or the window is hidden: time must not leap forward on return (Task 10).
2. Blank, negative, fractional or enormous numbers typed into price and quantity fields: rejected with a message, state unchanged (Task 3).
3. Acting on an opportunity that has just expired: a clear refusal, no charge (Task 5).
4. The same item sold by a clerk while promised to a haggle, order or champion: impossible, because it is reserved (Task 3).
5. A damaged save file: the game still starts, and other slots still load (Task 9).

---

### Task 1: Project and deterministic core
**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `src/sim/{types,rng,state,engine,ledger}.ts`; Test `tests/engine.test.ts`

**Interfaces — Produces:**
- `newGame(seed: number): GameState`
- `tick(s: GameState): void`; `run(s: GameState, ticks: number): void`
- `apply(s: GameState, c: Command): { ok: true } | { ok: false; error: string }`; `Command` is a union on `type`, extended by later tasks
- `rand(s): number`, `randInt(s, min, max): number`, `pick<T>(s, xs: T[]): T`; generator position lives in `s.rng`
- `post(s, amount: number, cause: Cause): void`, where `Cause = { kind: string; item?: string; clerk?: string; ref?: string; note: string }`; appends `{ tick, amount, cause }` to `s.ledger`
- `dayOf(tick): number`, `clockOf(tick): string`

- [ ] Write failing tests: `same seed gives identical JSON after 7200 ticks`; `different seeds differ`; `clockOf(0) === '08:00'`, `dayOf(720) === 2`; `gold equals starting gold plus the ledger sum`
- [ ] Run `npx vitest run tests/engine.test.ts`; expect FAIL
- [ ] Implement. The ledger keeps 30 days of entries and rolls older ones into daily totals by kind and item, so saves stay small
- [ ] Run again; expect PASS. Commit `add deterministic simulation core`

### Task 2: Catalog and market
**Files:** Create `src/sim/{catalog,market,events}.ts`; Test `tests/market.test.ts`

**Interfaces — Produces:**
- `ITEMS: Item[]`, `Item = { id, name, category, basePrice, shelfLife?: number, gear?: { power: number }, recipe?: Record<string, number> }`
- `marketPrice(s, itemId): number`; `priceHistory(s, itemId): number[]` (daily, last 60)
- `recordTrade(s, itemId, qty: number): void` (positive when the player sells)
- `s.events: MarketEvent[]`, `MarketEvent = { id, text, category, multiplier, endsAt }`

- [ ] Write failing tests: 60 items over exactly `weapons, armor, potions, food, materials, curios`; every recipe id exists; selling 50 of an item lowers its price and it recovers to within 5% in 10 days; prices stay between 0.4 and 2.5 times base over 200 days
- [ ] Run; expect FAIL. Implement as mean-reverting drift times season, event and player-volume factors. Run; expect PASS
- [ ] Commit `add catalog and market`

### Task 3: The shop that runs itself
**Files:** Create `src/sim/{stock,rules,customers,clerks,validate}.ts`; Test `tests/shop.test.ts`

**Interfaces — Produces:**
- `s.stock: Record<string, { qty, reserved, avgCost, batches }>`; `available(s, id): number`; `reserve(s, id, qty): boolean`; `release(s, id, qty): void`
- `listPrice(s, id): number`
- `s.clerks: Clerk[]`, `Clerk = { id, name, skill: number, wage: number }` with skill 0 to 1
- Commands: `setRestock {item, target, maxPrice}`, `setMarkup {category, percent}`, `setPrice {item, price | null}`, `setMinMargin {percent}`, `buyStock {item, qty}`, `hireClerk {candidateId}`, `fireClerk {clerkId}`
- `wholeNumber(value: unknown, min: number, max: number): number | null`

- [ ] Write failing tests: a new game left alone for 10 days makes sales and does not run out of gold; restocking never exceeds target, maximum price, capacity or gold; no sale falls below the minimum margin; reserved units are never sold; `NaN`, `''`, `-1`, `1.5` and `1e12` are refused for price and quantity with state unchanged
- [ ] Run; expect FAIL. Implement; higher prices reduce the chance to buy smoothly. Run; expect PASS
- [ ] Commit `add automated shop`

### Task 4: Light haggling
**Files:** Create `src/sim/haggle.ts`; Test `tests/haggle.test.ts`

**Interfaces — Produces:**
- `startHaggle(s, item: string): Haggle`; `Haggle = { id, side: 'sell' | 'buy', customer, personality, item, offer, patience, clue, maxPrice, endsAt }`
- `clerkResult(s, h): number` (the price a clerk would reach)
- Commands: `haggleCounter {id, price}`, `haggleQuality {id}`, `haggleBundle {id, item}`, `haggleRefuse {id}`
- `s.haggleResults: { id, price, best, clerkPrice }[]`

- [ ] Write failing tests: a counter at or below `maxPrice` can be accepted, one above never is; every haggle ends within 3 moves; walking away costs only that sale; across 2000 seeded haggles no single repeated move is best for all personalities; an untouched haggle is completed by the clerk
- [ ] Run; expect FAIL. Implement with 4 personalities (`hurried, proud, thrifty, friendly`). Run; expect PASS
- [ ] Commit `add haggling`

### Task 5: Live opportunities
**Files:** Create `src/sim/opportunities.ts`; Test `tests/opportunities.test.ts`

**Interfaces — Consumes:** `startHaggle`, `reserve`, `marketPrice`. **Produces:**
- `s.opportunities: Opportunity[]`, `Opportunity = { id, kind: 'haggle' | 'lot' | 'order' | 'swing' | 'appraise' | 'champion', title, low, high, endsAt, data }`
- Commands: `bidLot {id, amount}`, `fillOrder {id}`, `takeSwing {id, qty}`, `appraise {id}`

- [ ] Write failing tests: at least 2 are open on every tick across 60 days and 20 seeds; at most 7 at once; for each kind, actual profit lands within `low..high` in at least 85% of 1000 samples; expired ids return `ok: false` and leave gold unchanged; ignoring everything costs nothing
- [ ] Run; expect FAIL. Implement by topping up in the same tick that one closes. Run; expect PASS
- [ ] Commit `add live opportunities`

### Task 6: Champion and mission chains
**Files:** Create `src/sim/{champion,missions}.ts`; Test `tests/champion.test.ts`

**Interfaces — Produces:**
- `s.champions: Champion[]`, `Champion = { id, name, level, status: 'ready' | 'away' | 'injured', until, gear: string[] }`
- `forecast(s, championId, missionId): { chance, days, cost, expectedValue, risks: string[] }`
- Commands: `equip {champion, item}`, `unequip {champion, item}`, `sendMission {champion, mission}`, `chooseMission {mission, option}`

- [ ] Write failing tests: over 5000 missions the success rate is within 3 points of `chance`; better gear never lowers it; equipping removes the item from sale; failure injures and may lose gear but the champion always becomes ready again; every option in 6 chains of 3 steps leads to a valid step or ending; at most 3 champions
- [ ] Run; expect FAIL. Implement. Run; expect PASS
- [ ] Commit `add champion and missions`

### Task 7: Costs, growth and campaign
**Files:** Create `src/sim/{costs,workshop,growth,campaign}.ts`; Test `tests/campaign.test.ts`

**Interfaces — Produces:**
- `s.campaign: { milestone: 0..5, debtLeft, mode: 'campaign' | 'endless' | 'bankrupt', warningDays }`
- `s.shop: { capacity, workshop: boolean, districts: string[], shops: number }`
- Commands: `queueCraft {item, qty}`, `buyUpgrade {id}`, `payDebt {amount}`, `takeLoan {amount}`, `repayLoan {amount}`

- [ ] Write failing tests: rent, wages, interest and spoilage each post under their own cause; crafting uses exact recipe quantities; bankruptcy needs 5 consecutive warning days below zero, and recovery resets the count; paying the fifth milestone switches to endless mode; every upgrade changes capacity, customer flow or available actions
- [ ] Run; expect FAIL. Implement. Run; expect PASS
- [ ] Commit `add costs, growth and campaign`

### Task 8: Automated players and balance
**Files:** Create `src/bots/{bots,simulate}.ts`, `docs/balance.md`; Test `tests/balance.test.ts`; Modify number tables from Tasks 2 to 7

**Interfaces — Produces:** `BOTS: Record<'idle' | 'careful' | 'greedy' | 'neverHaggles' | 'missionFocused', (s: GameState) => Command[]>`; `npm run balance -- --games N` prints survival, median profit by day, campaign length and income share by source. Bots read only what the player can see.

- [ ] Write failing tests on 40 fixed seeds each: idle survives 60 days in at least 95% of games; careful earns 1.5 to 2.5 times idle's profit; haggling is at most 15% of careful's extra profit; neverHaggles finishes the campaign in at least 90% of games; no bot earns more than 1.4 times the median active bot; careful finishes in 80 to 120 days (4 to 6 hours at 1x)
- [ ] Run; record which targets fail. Tune number tables only, never the targets, until all pass
- [ ] Run `npm run balance -- --games 2000` per bot on fresh seeds; record results, including any miss, in `docs/balance.md`
- [ ] Commit `balance the economy`

### Task 9: Saves
**Files:** Create `src/sim/save.ts`, `electron/{main,preload,files}.ts`; Test `tests/save.test.ts`

**Interfaces — Produces:** `serialize(s): string`; `deserialize(text): { ok: true; state } | { ok: false; error }`; `window.saves: { list(), read(slot), write(slot, text) }` with slots `auto, 1, 2, 3`

- [ ] Write failing tests: save, load and run 5000 ticks matches never having saved; truncated, empty and wrong-version files return `ok: false`; one damaged slot leaves the others listed; an interrupted write keeps the previous save
- [ ] Run; expect FAIL. Implement with a `version` field and write-then-rename. Autosave at each day's end and on quit. Run; expect PASS
- [ ] Commit `add saves`

### Task 10: Window, clock and main screen
**Files:** Create `index.html`, `src/ui/{main,App,store,clock,TopBar,Opportunities,Log}.tsx`, `src/ui/style.css`; Test `tests/clock.test.ts`, `e2e/main.spec.ts`

**Interfaces — Produces:** `ticksDue(elapsedMs: number, speed: 0 | 1 | 2 | 4, carry: number): { ticks: number; carry: number }`; `send(c: Command): void`, which shows errors as a message

- [ ] Write failing tests: 1000 ms gives 4, 8 and 16 ticks at 1x, 2x and 4x and 0 when paused; an elapsed time over 1000 ms counts as 1000 ms; in the app, Space toggles pause and an opportunity can be completed while paused
- [ ] Run; expect FAIL. Implement the layout sketched in the spec, with Electron context isolation on and no remote content. Run; expect PASS
- [ ] Commit `add main window`

### Task 11: Management screens and reports
**Files:** Create `src/ui/screens/{Stock,Prices,Staff,Market,Champion,Reports,Settings}.tsx`, `src/ui/{Table,Chart,HagglePanel,Tutorial}.tsx`, `src/sim/reports.ts`; Test `tests/reports.test.ts`, `e2e/screens.spec.ts`

**Interfaces — Produces:** `profitBy(s, key: 'item' | 'category' | 'clerk' | 'hour', days: number): { key, revenue, cost, profit, entries }[]`

- [ ] Write failing tests: each grouping's profit adds up to the ledger's trading profit for the period; clicking a total lists the entries that sum to it; every command from Tasks 3 to 7 can be issued from the interface; tables sort; keys 1 to 7 switch screens; auto-pause defaults to only bankruptcy warnings and champion returns; no overlap or cut-off text at 1280x720 and 1920x1080
- [ ] Run; expect FAIL. Implement, with a skippable first-day guide. Run; expect PASS. Inspect a screenshot of every screen
- [ ] Commit `add management screens`

### Task 12: Full playthrough and packages
**Files:** Create `electron-builder.yml`, `README.md`, `e2e/playthrough.spec.ts`

- [ ] Write the playthrough test: in the real app, start a game, change a price, haggle, send the champion, save, restart, load the same state; then load a prepared late-campaign save, pay the last milestone and reach endless mode
- [ ] Run under `xvfb-run`; fix until it passes. Run every test and the type check; expect no failures
- [ ] Build Linux AppImage, Windows zip and macOS zip. Launch the packaged Linux app and repeat the playthrough
- [ ] In `README.md`, cover controls, install steps, unsigned-app warnings, and that Windows and macOS were not tested
- [ ] Commit `package the game`
