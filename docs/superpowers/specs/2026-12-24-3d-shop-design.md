# Shop Ledger 3D: design

Status: draft, waiting for approval.
"(proposal)" marks a choice the player has not explicitly made.

## Intent
Turn Shop Ledger into a third-person 3D game that starts slow: alone, with one
shelf, doing every job by hand. The player then automates it piece by piece with
goblins and golems until the shop runs itself. Still a game for someone who plays
for the numbers.

## What was asked for
- 3D, third person, dark and moody. Same theme.
- A slower start with no clerks; every process can become automatic later.
- Helpers are golems or creatures such as goblins.
- By hand: serve and haggle, stock and carry, craft and repair.
- A quirky side task, mainly luck: feeding something that lives in the cellar.
- The champion is sent off and returns; the mission itself is not shown.
- Kept from before: numbers first, no decorating, haggling as a nice addition,
  always something to do for extra profit, pause at any time.

## Failure looks like
- Chores that stay chores: a job that is dull and cannot be automated yet.
- Automation that makes walking around pointless.
- Numbers harder to reach than in the 2D version.
- Too dark to see what matters.

## Not in this version
Decorating, thieves, playable or visible combat, multiplayer, online features,
music, controller support, 2D saves carrying over.

## Approaches considered
1. Three.js inside the current desktop app: **chosen** (proposal). Keeps the
   economy, missions, reports, saves and automated balance players. Weaker
   built-in tools for animation and physics, which this game barely needs.
2. Godot: a full engine, but the rules and reports would have to be rewritten.
3. Unity or Unreal: strongest visuals, far heavier, and cannot be tested here.

## Controls
WASD to walk, mouse to turn the camera, Shift to run, E to use, Q to put down,
Tab for the ledger (all tables and reports), Space to pause, 1/2/4x speed.
The camera pulls in rather than passing through walls.

## The shop
One fixed building that opens up: shop floor with counter, storeroom, workshop,
cellar, and a yard where deliveries arrive. Upgrades unlock rooms and add shelves
in set places, so nothing needs arranging.

## Time
- A day lasts 8 minutes at 1x early on, with about 14 customers (proposal).
  Later days bring far more customers, mostly served by helpers.
- Pausing freezes the world. The ledger, prices, orders, helper rules, champion
  and haggling all still work. Walking and carrying need time to run.

## Working by hand
- **Carry:** deliveries arrive as crates in the yard. Take them to the storeroom
  or straight to a shelf. Only goods on shelves sell.
- **Serve:** customers pick from shelves and queue at the counter. Serve them, or
  haggle for one or two exchanges. If ignored too long, they leave.
- **Craft and repair:** pick a recipe, then a short timing task at the forge or
  potion bench. Good timing raises quality and price; poor timing never ruins
  the item. Helpers always make standard quality.

## Automation: every job, one at a time
| Stage | Unlocks | By hand until then |
| --- | --- | --- |
| 1. Alone | One shelf, about 8 kinds of goods | Everything |
| 2. First helper | Carrying and shelving | Carrying |
| 3. Small crew | Serving, automatic reordering | Serving, ordering |
| 4. Workshop | Crafting queue, basic repairs | Crafting |
| 5. Runs itself | Overseer that assigns helpers by the player's rules | Assigning jobs |

- **Goblins:** cheap to hire, fast, carry little, want a daily wage. Each has a
  random quirk, good or bad, and sometimes makes mistakes.
- **Golems:** expensive to build, slow, carry a lot, no wage. They burn coal, wear
  down and need repairs. They never make mistakes.
- Both show speed, load, error rate, daily cost, jobs done and profit per day, and
  improve through upgrades.
- Work by hand always earns more per action than a helper's, so there is never
  a reason to stand still.

## The thing in the cellar
- Heard early, met on about day 3. Only its eyes are ever clearly seen.
- Feed it any item. The result is mainly luck: nothing, coins, a different item,
  a rare item, a blessing or a curse for the day, or a very rare jackpot.
- What it is fed shifts the odds. A feeding record in the ledger fills in the real
  odds as the player discovers them.
- It gets full after a few feedings a day. On average it slightly more than pays
  back what it eats, with big swings (proposal, checked by simulation).
- Never feeding it has no penalty. A run of bad luck slowly improves the odds.
- The result is fixed in the save, so reloading does not reroll it.

## Champion
As now: equip from stock, see the odds, send, wait. They are seen leaving and
returning, limping if hurt, and drop the loot in the yard to be carried in.

## Economy and campaign
- Same market, prices, events, orders, lots and debt in five milestones, adjusted
  to a slower start. Campaign of about 6 to 8 hours, then endless (proposal).
- Clerks are replaced by helpers.

## Look and sound
- Simple, chunky models made in code, lit by candles, lanterns and the forge, with
  soft shadows, fog and dust. Things that can be used get a clear highlight.
- Basic sound effects made in code, with a volume setting (proposal).
- Quality settings: Low, Medium, High. Target: 60 frames per second or more on High
  at 1440p on an RTX 4060, Ryzen 5 7500F and 32 GB of memory.

## Building it
- The simulation stays separate and seeded. It gains places, walking times and a
  job list shared by the player and helpers; the 3D world draws it.
- Automated players get walking times too, so balance covers the slow start.
- The 2D game stays untouched on its own branch.

Order of work, each part playable:
1. Stage 1 alone: walking, carrying, shelving, serving, haggling, ledger, saves.
   **Stop here so the player can judge the feel and the speed on a real PC.**
2. Goblins and golems, then crafting and repairs.
3. The cellar, the champion, orders and lots.
4. Full campaign, balance, sound, polish, Windows package.

## Done when
- The campaign can be played from alone to fully automatic, and into endless mode.
- Every job can be done by hand and automated; no stage is a dead end.
- Simulations confirm: the slow start is survivable, each helper pays for itself
  in a reasonable time, and neither goblins nor golems are always the better choice.
- Any number in the 2D reports is at most two key presses away.
- The player confirms part 1 feels good and runs smoothly.

## Limits
This environment has no graphics card. Correct drawing and controls can be tested
here, but not real speed or how the movement feels.

## Left to the builder
Names, exact numbers, room layout, model shapes, animation, formulas.
