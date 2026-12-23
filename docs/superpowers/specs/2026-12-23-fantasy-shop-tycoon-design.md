# Fantasy shop tycoon: design

Status: approved 2026-12-23, with haggling reduced to a nice addition. Working title: "Shop Ledger".
"(proposal)" marks a choice the player-owner has not explicitly made.

## Intent
A desktop tycoon for someone who plays for the numbers, enjoyed Shoppe Keep,
and wants haggling plus a champion who goes on missions.

## What was asked for
- Numbers first. No decorating, no emphasis on visuals.
- A haggling system, as a nice addition and not the core of the game.
- Side quests, such as a champion going on missions.
- The shop mostly runs itself, but there is always something the player can do
  for extra profit. No downtime.
- The player can pause or stop time whenever needed.

## Failure looks like
- Waiting with nothing worth doing.
- Automation so good that playing is pointless, or so bad that it is a chore.
- One dominant strategy, or haggling with one always-correct button.
- Results the player cannot trace back to a cause.

## Not in version 1
Decorating, a walkable shop, multiplayer, online features, music, mod support.

## Approaches considered
1. Turn-based days: most thinking time, but stop-start. Not chosen.
2. Full real-time, everything by hand: busy, but calculation suffers. Not chosen.
3. Mostly automated with a pausable clock: **chosen**. Live
   opportunities (below) are the core of play; haggling is one of several.

## Time
- Continuous clock: pause, 1x, 2x, 4x. Space toggles pause.
- Every action and screen works while paused, including haggling.
- One day lasts about 3 minutes at 1x (proposal).
- Optional auto-pause per event type; off by default except for bankruptcy
  warnings and champion returns (proposal).

## The automated layer
Runs from the first minute, by rules the player edits:
- Restocking: target quantity and maximum buy price per item.
- Pricing: markup per category, with per-item overrides.
- Clerks: serve customers and haggle within a minimum-margin rule. Skill sets
  speed and how much of the available margin they capture.
- Workshop: a queue of repairs and crafting.
The baseline shop with sensible rules should earn a small, steady profit.

## Live opportunities: the no-downtime rule
At least two worthwhile actions are open at any moment. Each shows estimated
profit and time left. Ignored ones resolve through clerks or expire, without
punishing the player.
- Take over a haggle from a clerk.
- Bid on a wholesale lot whose contents are only partly known.
- Fill a special order against a deadline.
- React to a price swing, shortage or rumor.
- Appraise an item to find hidden value or a fake.
- Prepare, equip or redirect the champion.
Target: active play earns roughly 1.5 to 2.5 times a well-configured idle shop
(proposal, checked by simulation).

## Haggling
A light, optional bonus. Ignoring it entirely must be a viable way to play.
- Clerks handle it by default and capture most of the available margin.
- Taking over is quick: usually 1 or 2 exchanges.
- Visible: patience, item cost, market range, one clue. Hidden: maximum price.
- Moves: counter with a price, point out quality, bundle an item, refuse.
- A few personalities respond differently, so no move is always right.
- Pushing too far loses that sale and nothing more.
- Afterwards, show how much was left on the table.
- Target: at most about 15% of an active player's extra profit.

## Champion and missions
- One champion at first, up to three later (proposal).
- Equipped from shop stock, so gear is either a sale or better mission odds.
- Before sending: success chance, duration, cost, expected value, known risks.
- Returns: rare goods, materials, trade contacts, new regions, reputation.
- Failure: injury time and possible gear loss. No permanent death (proposal).
- Short mission chains with choices supply the side quests.

## Economy
- About 60 items in 6 categories: weapons, armor, potions, food, materials,
  curios (proposal).
- Prices move with supply, demand, season, events and the player's own volume,
  so flooding the market lowers prices.
- Costs: rent, wages, spoilage, repairs, loan interest.
- Growth: more shelf capacity, clerks, workshop, districts, second shop.
- Campaign: pay off an inherited debt in 5 rising milestones, about 5 hours,
  then endless mode (proposal).
- Bankruptcy follows several days of warnings, with loans as a way out.

## Screens
One dense window; tables and charts, keyboard shortcuts throughout.

    Day 14  13:20  [pause] 1x 2x 4x     Gold 2,480   Today +312
    ---------------------------------------------------------------
    OPPORTUNITIES            est.  left | SHOP LOG
    Haggle: Mira, sword       +28   0:40 | Clerk sold 3 potions  +21
    Lot: ruined chapel    -40..+190 1:30 | Bread spoiled x2       -4
    Order: 10 antidotes       +85   day | Restocked iron        -60
    ---------------------------------------------------------------
    Stock | Prices | Staff | Market | Champion | Reports

Reports: profit by item, category, clerk and hour; margin, turnover, price
history, haggle results, mission returns. Every total opens to its causes.

## Building it
- Offline desktop app for Windows, macOS and Linux: TypeScript in Electron.
  Chosen because the interface is tables and charts.
- The simulation is separate from the interface and seeded, so the same seed
  and inputs give the same result.
- Autosave each day plus 3 manual slots; saves carry a version number.
- Automated players (idle, careful, greedy, never-haggles, mission-focused)
  run thousands of games to check balance.

## Done when
- A new game can be played through the campaign and into endless mode.
- Simulations confirm: a sensibly configured idle shop survives; active play hits
  the target range; no automated strategy dominates; never haggling stays viable; two opportunities stay open.
- Pausing never blocks an action; save and load preserve the exact state.
- The Linux app is tested here. Windows and macOS builds need a check on a real
  machine, and unsigned builds may trigger a security warning.

## Left to the builder
Names, text, exact formulas and numbers, chart styles, shortcuts.
