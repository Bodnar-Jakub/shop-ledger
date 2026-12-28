# Handoff notes

What someone picking up this project needs to know that the code does not say. The repository is public, so keep personal details out of this file, commits and docs.

## The name

The game is called **Shop Ledger**. Never "Shop Ledger 3D". The owner asked for this. The older flat version is "the 2D game".

## What the owner wants

- A desktop shop game played **for the numbers**. They do not care for decorating.
- **Light haggling**: a nice extra, not the heart of the game. Shoppe Keep was an inspiration.
- Side quests: a **champion** you equip, send off and wait for.
- **Mostly automated, but always something to do** for extra profit. No dead time. Time can be stopped whenever they like.
- A **slow start**. Nothing is automated on day one; each process can be handed over later.
- Helpers are **goblins and golems**, not people.
- The odd extra is **mostly luck**: feeding something that lives in the cellar.
- 3D, **third person, dark and moody**. By hand: serving and haggling, stocking and carrying, crafting and repairing.
- Good numbers green, bad numbers red.
- An achievements page.
- Few customers should complain about prices at the very start.

Their PC: Ryzen 5 7500F, RTX 4060, 32 GB memory, Windows, 1440p screen.

## How they like to work

- Build it directly in the session. No subagents for building unless they ask, or say they may be used where that is faster. For 3.0.0 they asked for many; that was for that version.
- For larger changes they like to be given ideas first and then pick by number. When they say to choose everything yourself, as for 3.0.0, do that and do not ask.
- When a version is ready, test it, package it and **send the Windows zip**.
- No pull requests. **Push to `main` only when they say so.** A yes for one version does not cover the next.
- They write short messages, often while work is running. Fold the new request in and carry on.
- They like plain words, real numbers and an honest list of what was not tested.
- Make slow commands finish sooner by splitting or running parts side by side. Never skip a check or overload the machine to do it.

## Where things stand

| Branch | Version | What it is |
| --- | --- | --- |
| `main` | 3.0.0 | The 3D game with the new graphics, put here when the owner said so |
| `claude/cool-faraday-jg5viu` | 2.19.1 | The last version with the old graphics |
| `claude/amazing-hamilton-40aq9z` | 3.0.0 | Where 3.0.0 was built. The same game as `main`; changes to these notes may be here first |
| `claude/gallant-bell-av1444` | 2.18.0 | Stars, late game and economy, all of it in `main` since 2.18.1. Do not build on it |
| `rename` | 2.15.1 | An old copy of `main` |
| `build-game` | 1.0.0 | The original 2D game |

- **1.0.0**: the 2D game.
- **2.0.0**: the 3D game, built in four parts: the shop by hand; helpers and workshop; cellar, champion and deals; campaign, sound and polish.
- **2.1.0**: new graphics and interface, green and red numbers, 45 achievements, more forgiving customers, rising gold numbers, optional frame counter.
- **2.1.1**: only the name. The zip and program are now named `ShopLedger-...` and `Shop Ledger.exe`.
- **2.2.0**: town news in place of the plain market events, with its own screens, and customers who remember you, speak and haggle in their own words. Asked for by the owner, who was away while it was built, so every detail was our choice and may need tuning.
- **2.3.0**: seven customer classes with their own outfits, shopping habits and favourites, and fifteen high-end goods that sell only to certain classes. The owner asked for the classes; which goods and how many people was our choice.
- **2.4.0**: shelves reworked. The owner chose: different furniture, a small bonus (5 to 10%), upgrading each shelf in its fixed spot, and helpers that follow the player's plan. They did not choose placement by position, so where a shelf stands changes nothing.
- **2.5.0**: a larger shop, 80 townspeople instead of 40, no sound when a customer arrives, and new sounds for opening the ledger and for turning its pages. All four asked for by the owner; how large and which sounds was our choice.
- **2.6.0**: people that look and move better, chosen by the owner from five ideas. They were away while it was built, so every detail was our choice.
- **2.7.0**: less clutter in the ledger, with an "Advanced stats" switch for the rest. The owner asked for a switch or for hiding stats; which figures went behind it was our choice.
- **2.8.0**: a rival shop down the street, and three market stalls. The owner chose it from five ideas: walk there, read their prices, be undercut, lose regulars, and answer with prices, better goods or a buyout. Names, numbers and looks were our choice.
- **2.8.1**: closing the ledger or any other window always starts time again. The owner asked for it: having to unpause felt clunky.
- **2.9.0**: every item remodelled, small pictures of them all over the ledger, and the Goods page rebuilt around ordering. The owner asked for all three; the design was our choice.
- **2.10.0**: the haggle window stands in the middle of the screen, with a price scale. The owner asked to centre and improve it; the design was our choice.
- **2.11.0**: orders of the same goods share a crate in the yard, and the Prices page is rebuilt. The owner asked for both; how the page works was our choice.
- **2.12.0**: life outside the shop: passers-by, a fire with music, a pony cart, animals, flowers and a sign. The owner asked for a livelier area around the shop; everything in it was our choice.
- **2.13.0**: a night market every seventh evening, and 40 recipes instead of 15. The owner chose the market from a list of ideas and asked for more recipes; the numbers and the details were our choice.
- **2.14.0**: weak upgrades do something new, one of two gifts at each debt milestone, and a new Upgrades page. The owner chose these from a list of ideas; the numbers were our choice.
- **2.14.1**: more storage from the two storage upgrades. The owner asked for a bit more late in the game; the numbers were our choice.
- **2.15.0**: goblins learn by working, pick talents, have a mood and ask for things (`src/sim/goblins.ts`). The owner chose these four from six ideas; the numbers were our choice. Left out: friends and rivals among goblins, and errands outside the shop.
- **2.15.1**: what hard testing the goblins turned up: talents that earned nothing or lost money, a wish that never came, cards that ran out of their frame. The owner asked for the hard testing.
- Two sessions worked side by side from 2.15.1, so 2.16.0 to 2.18.0 exist twice. The first three below are the look, on `claude/cool-faraday-jg5viu`; the next five are the rules, on `claude/gallant-bell-av1444`. 2.18.1 joins them. **Look at all branches before starting, not only `main`.** Both lines came together on `main` with 2.19.1.
- **2.16.0**: a new look for the whole interface: planks, timber frames with iron corners, parchment notes, brass buttons, medieval fonts. The owner asked for medieval, castle, tavern, wooden, was shown three samples on the real screens (tavern, castle, merchant's book) and chose the tavern. No feature, figure or rule changed.
- **2.17.0**: the 3D world wears the tavern look too: the new fonts on signs, price boards and rising gold, speech on parchment, patience bars framed in wood and brass. The owner chose this and "upgrades you can see" from a list of ten ideas, and approved the plan.
- **2.18.0**: upgrades you can see. Fifteen of them now change the shop or the street. A new game starts plainer: a bare board over the door and unlit street lamps, which the owner agreed to. No price, effect or rule changed.
- **2.16.0**: 31 tricky achievements, stars, 16 small perks that can be taken back, and one core achievement per group whose buff grows ([the design](superpowers/specs/2026-12-25-achievements-design.md)). The owner chose the shape of it; the numbers were our choice and are to be adjusted together with the late game.
- **2.17.0**: relics, the first answer to the late game (`src/sim/relics.ts`). They open with the third debt payment. **The owner wants to discover them while playing: never describe, list or show them in messages, notes or commit titles.** They asked for 30 to 40, stronger and weaker ones, all equally likely. Everything else about them was our choice.
- **2.17.1**: relics are rarer and can no longer be bought, as the owner asked. 2.17.0 was never sent.
- **2.17.2**: a picture for each relic, in a small gothic shrine whose metal goes from iron to brass to gold with its level. The owner found flat drawings childish, so these are 3D models made in code (`tools/relics/models.ts`) and rendered to `src/ui/relics` by `node tools/relics/render.mjs`. A new relic needs a model; a test checks that its picture is there.
- **2.18.0**: the economy balanced again at every stage, now that perks and relics exist. The owner asked for it and wanted no questions. The numbers and how they were measured are in [balance.md](balance.md). Also fixed: a day that earned 1,000 or more without a single sale crashed the game, since 2.16.0.
- **2.18.1**: both lines of 2.16.0 to 2.18.0 in one game. The owner played 2.18.0 of the look and missed the stars.
- **2.19.0**: seasons (`src/sim/seasons.ts`, `src/three/season.ts`) and golems with three bodies, their own plinths and jobs goblins cannot do. The owner had finished the game without ever building a golem, "the goblins offer better buffs", and asked for both. They had turned seasons down in an earlier list and then asked for them. The numbers were our choice.
- **2.19.1**: a middle ground between the tavern and the look before it. The owner disliked the fonts and "the harsh planks in the background". Headings and text have their earlier fonts again, the wood is calm and has no nails, and the frames, brass and parchment stayed.
- **3.0.0**: every model, surface and light made anew: people, goblins, golems, animals, goods, furniture, the shop, the town and the street. The owner asked for a massive upgrade, "less blocky" and "a bit more realistic", said size and speed do not matter, and left every choice to us. The rules did not change, so saves are as in 2.19.1. How it is made: [tools/gfx/README.md](../tools/gfx/README.md).

### Tested

- 2.1.0: 192 of 192 rule tests, and 20 of 20 tests on the packaged Linux app. The Windows zip held the same game file.
- 2.1.1: the same, 192 of 192 and 20 of 20. Also checked that the renamed game still finds saves in the old folder.
- 2.2.0: 210 of 210 and 22 of 22, in the same way.
- 2.3.0: 217 of 217 and 22 of 22, in the same way. Twelve saves from 2.2.0 opened and played on.
- 2.4.0: 227 of 227 and 23 of 23, in the same way. Twelve saves from 2.3.0 opened and played on.
- 2.5.0: 232 of 232 and 23 of 23, in the same way. Twelve saves from 2.4.0 opened and played on.
- 2.6.0: 240 of 240 and 23 of 23, in the same way. Twelve saves from 2.5.0 opened and played on.
- 2.7.0: 240 of 240 and 23 of 23, in the same way. The rules did not change, so saves are as in 2.6.0.
- 2.8.0: 253 of 253 and 24 of 24, in the same way. Twelve saves from 2.7.0 opened and played on.
- 2.8.1: 253 of 253 and 25 of 25, in the same way. The rules did not change, so saves are as in 2.8.0.
- 2.9.0: 256 of 256, and 24 of 25 in the last full run on the packaged Linux app. "Serve and haggle at the counter" got no answer to a click within five seconds. It then passed 9 of 9 on its own, as fast as on 2.8.1, so a slow moment of the test machine is likely but not proven. The rules did not change, so saves are as in 2.8.1.
- 2.10.0: 256 of 256 and 25 of 25, in the same way, the two tests that each failed once during 2.9.0 included. Haggling rules and saves are as in 2.9.0. One rule test, the pace of achievements, ran past its 30 seconds while pictures were being drawn beside it, and passed alone.
- 2.11.0: 259 of 259 and 25 of 25, in the same way. A new check on the Prices page failed at first because it read a field one frame too early; it now waits, and passed three times running. Twelve saves from 2.10.0 opened and played on.
- 2.12.0: 266 of 266 and 26 of 26, in the same way. The new street test first ran out of its 60 seconds, because walking there takes 35 without a graphics card; with the longer limit of the other walking tests it passed. Twelve saves from 2.10.0 opened and played on. On Low, drawn in software at 640 by 360: indoors as before, by the fire about 68 ms a frame against 47, along the street 126 against 98.
- 2.13.0: 287 of 287 and 27 of 27, in the same way. The new night market test first failed on the packaged app: it held a key for 200 ms by the clock, and with the machine overloaded that seems to have passed between two frames, so the player never moved. It now counts frames, as the other steps do, and passed under a heavier load. Twelve saves from 2.10.0 opened and played on.
- 2.14.0: 297 of 297 and 28 of 28, in the same way, with four tests run a second time. Three of them looked for something on the first tab of the Upgrades page that now stands on another tab; the tests were changed, the game was not. The night market test ran out of 5 seconds at the last click with two apps drawing at once; that click now has 30, and it passed. Twelve saves from 2.10.0 opened and played on.
- 2.14.1: 298 of 298 and 28 of 28, in the same way. Twelve saves from 2.10.0 opened and played on. Automated games paid the debt on day 70 and day 67 on average, as before.
- 2.15.0: 307 of 307 and 29 of 29, in the same way. Twelve saves from 2.10.0 opened and played on.
- 2.15.1: 310 of 310 and 29 of 29, two of them on a second run: the achievements pace test ran out of time on a busy machine, and the night market test missed a 5 second click (every step there now has 30). Also 48 shops of 25 days played at random without a broken rule. Twelve saves from 2.10.0 opened and played on.
- 2.16.0: 310 of 310 and 29 of 29, two of them on a second run alone: the achievements pace test and the rival walk both ran out of time beside other work. Every ledger page and nearly every menu was looked at in the smallest window, 1180 by 700. The rules did not change, so saves are as in 2.15.1.
- 2.17.0: 310 of 310 and 29 of 29. Run two at a time, four app tests waited more than five seconds for a click on a machine about 10% slower than the day before; each passed alone. On Low as fast as 2.16.0 (about 370 ms a frame on a busy day 81, drawn in software).
- 2.16.0: 377 of 377 (the achievements pace test on a second run, alone) and 31 of 31 on the packaged Linux app, two of them after the tests themselves were corrected. Eight shops played at random without a broken rule. Twelve saves made by 2.15.1 opened and played on. The full review of the branch that the plan asked for was not done.
- 2.18.0: 418 of 418 rule tests and 32 of 32 on the packaged Linux app, one on a second run: the relic test still expected the old price of a place. 2.17.0 to 2.17.2 never had a full run on the packaged app. 54 shops played at random, which found the crash after a day without sales. Twelve saves from 2.15.1 and four from 2.16.0 opened and played on. The economy was measured in whole games by automated players (balance.md).
- 2.18.0 of the look: 313 of 313 rule tests; the app tests were stopped after 17 of 29, all passed, when 2.18.1 replaced it.
- 2.18.1: 421 of 421 rule tests. App tests: 20 passed, three ran out of time beside other work and the rest were not run. All of them passed on 2.19.0.
- 2.19.0: 448 of 449 rule tests on the packaged commit; the last one, about goblin wishes, hung on one lucky game and now plays three. 32 of 32 app tests on the packaged Linux app, one at a time with nothing beside them. Six older saves opened and played on for 120 days. 32 shops of 25 days played at random without a broken rule. **Before this the random player never owned a workshop**, so crafting and golems had never been played at random.
- 2.19.1: 449 of 449 and 32 of 32 on the packaged Linux app, one at a time, all on the first run. Every ledger page was measured in the smallest window, with stand-ins for the two Windows fonts.
- 3.0.0: 453 of 453 rule tests. On the packaged Linux app 30 of 32 in one full round; the other two, the rival walk and the crafting one, hung because the test asked where the player stood before the first frame was drawn (`at` in `e2e/walk.ts` now waits). Afterwards crafting passed 6 of 6 and the rival walk 2 of 2 on the same package. The first round found a hammer nobody could see, now fixed. Switching between Low and High in a running game was tried in the real app. On High the app held 2.3 GB, and the drawing process, without a graphics card, another 2.3. Never looked at: Medium in every season, and every upgrade and special shelf on High in a real game.

### Never tested

- The **Windows program** has never been run by us. It is built from the same game file as the Linux one.
- No **real graphics card**. All drawing was done in software, so speed on a real card is unknown.
- No **real speakers**. Tests check that sounds are triggered, not how they sound.

## Easy to break

- **The save folder is still called "Shop Ledger 3D"** (`electron/main.ts`). Do not tidy it up. The owner's saves are there, and the 2D game uses a folder called "Shop Ledger" with the same slot names, so sharing it would mix the two up.
- **The rules know nothing about drawing.** `src/sim` is plain, seeded code: the same seed and actions give the same game. `src/three` draws, `src/ui` is the interface. Anything that rolls the main dice changes every later roll, which can upset tests that rely on a certain seed. The cellar has its own dice.
- **Old saves must keep opening.** New fields go into `NEW_WORLD` in `src/sim/world.ts`, so older saves gain them on loading. `src/sim/save.ts` checks the shape and refuses damaged saves with a message. Add a check for each new field, and a test with a save that lacks it.
- **Town news** (`src/sim/news.ts`) and **what people say** (`src/sim/lines.ts`, `src/sim/folk.ts`) never touch the main dice. News comes from the seed and the day, lines from who speaks and when. Keep it so. A new piece of news also needs gossip in `lines.ts`; a test checks.
- **Classes** (`src/sim/classes.ts`) come from the seed and the name, so nothing is saved for them and old saves have them at once. The shares in `wants` must add up, over all townspeople, to `WANTS` in `customers.ts`; a test checks. Anything added to `ONLY` lowers the average sale, because fewer people can buy the dearest goods, so measure the campaign again.
- **Shelves** (`src/sim/stands.ts`): `world.stands` runs beside `world.shelves`, one entry each, and both must grow together. Always fill through `fillShelf` or `fillPlan`, which know what furniture takes and what the plan keeps free. A shop that never touches any of it plays exactly as 2.3.0 did.
- **People** (`src/three/people.ts`, `rig.ts`, `looks.ts`, `dress.ts`, `wardrobe.ts`, `flesh.ts`): a human is six shapes over one set of bones: skin, eyes, hair, hands, clothes, and a light shape that only casts the shadow. Goblins and golems are put together in `crew.ts`. They face +z, so their left is +x and the right hand, with the hammer, is at -x. Feet and hands are given a place and the joints follow. The length of a step comes from the speed, so a foot on the ground does not slide; change one and `tests/people.test.ts` will tell. Shapes are shared between people who look alike, so never dispose of one with a person.
- **Advanced stats** (`options.advanced`, off at first): a table column with `extra` shows only when it is on. Never put a control, a warning or a figure that only appears there behind it without a reason: everything needed to run the shop must work with it off.
- **Closing up in the queue** takes a tick or two by the rules, and the view follows more slowly. The follow speed must grow with the distance, or people fall behind and then jump.
- **New townspeople** go at the end of `FOLK`, and in `SOFT` if they should have softer faces. Classes are dealt to the first forty and to the newcomers apart, so nobody in an older game changes class or face. A test holds one game's classes as 2.4.0 dealt them.
- **The floor plan** is all in `src/sim/layout.ts`, but the turning points in `src/sim/paths.ts` and the coordinates in `e2e/` must be moved with it. Places in a save belong to the plan in `world.plan`; moving walls or furniture again needs a new number and a step like `spread` in `paths.ts`.
- **The 2D rules still use `src/sim/events.ts`**, and its balance tests depend on it. The 3D shop never does, except to turn an older save's event into news.
- **Relics** pay through `relicSale`, called from `sell`, as a ledger entry of the kind `relic`. A sale's own price never changes, so customers, haggles and achievements do not notice them. They roll their own dice (`world.relics.rng`). Shared by all: marks, embers and luck, which only count while something is on show. A new one is a line in `RELICS` and one `relicGives(s.world, id)` where it counts.
- **Achievements** hold their state in `src/sim/trials.ts` (tries) and `src/sim/stars.ts` (perks and core tiers); both know nothing of the other rules, so anything may import them. `src/sim/attempts.ts` judges days and nights. A new perk is a line in `PERKS` and one `perk(s.world, id)` where its number is used. Nothing here rolls the main dice: a shop without perks plays exactly as 2.15.1. An older save finds its rewards waiting, and a day it was loaded in never counts as a whole day.
- **Items** (`src/three/items.ts`) are the only source of how goods look. The pictures in the ledger are one image, `src/ui/items.png`, taken of those models. After changing a model, run `npx tsx tools/photos.ts any sheet`; a test fails until you do. `npx tsx tools/photos.ts x items` shows them large. Another test checks that each fits its place on a shelf and stays under 16,000 triangles.
- **Rough shapes**: every model has a lighter twin for Low, `<name>@low` in the model file, and `detail` in `gfx.ts` says which to use. Low must stay near 2 million triangles a picture; High draws 6 to 13 million. `npx tsx tools/photos.ts` prints both.
- **Bought things** (`src/three/bought.ts`) follow `s.upgrades` and change nothing else. They are joined into one shape indoors and one outdoors, built again only when the list or the number of goblins changes. `tests/bought.test.ts` fails when anything below two metres stands where people walk. The street lamps stay lights with no strength until bought, because adding or removing a light stalls the picture. `tools/photos.ts` takes `own=all`, `own=none` or `own=rack+vault`.
- **The look** is in two files: `style.css` says where things stand and how large text is, `tavern.css`, loaded after it, what they are made of. Parchment sets its own `--ink`, `--pos`, `--neg` and `--gold`, because the bright green and red cannot be read on it; anything new on parchment needs the same. Almendra is loaded without its digits, whose 1 looks like an I. Wood, parchment and frames come from `python3 tools/skin.py` (numpy and pillow). Words painted in the 3D shop use the same fonts (`src/three/lettering.ts`), which `main.tsx` fetches before the first frame. Headings use Palatino and text Segoe UI from Windows itself, with Selawik, just as wide, where Segoe UI is missing. `size-adjust` makes them fit the sizes in `style.css`. To see the real headings on Linux, install `fonts-urw-base35`. `assetsInlineLimit` in `vite.config.ts` must stay 0, or the page's security rules refuse small images.
- **Styles are global.** A rule for `td small` meant for the Goods page once covered the Buy buttons on the Upgrades page in small windows. Name the table in the rule, and look at every page after changing `style.css`.
- **Crates in the yard** (`arrive` in `src/sim/yard.ts`): whatever arrives first fills crates of the same goods that stand on the yard's own places, up to 10. A crate put down anywhere else is left alone. Orders of the same goods never arrive within two ticks of each other, so they come one by one. A crate that only grows has no new id, so its sound comes from `yard` in `src/ui/heard.ts`.
- **Would pay it** (`takers` in `src/sim/shop.ts`) must use the same numbers as `willing`; a test compares them. It counts the rival's prices only as the player last read them.
- **The haggle window** (`src/ui/HagglePanel.tsx`): the scale must be drawn only from what the player knows, never from `maxPrice`. The talk and the list of items share one box of fixed height, so buttons stay put. It must fit the smallest window, 1180 by 700.
- **Shadows** come from rough shapes: a geometry with `userData.shade` casts the shadow of that shape and not its own. Cards of hair, fur and leaves would cast solid squares, so they cast none.
- **The rival** (`src/sim/rival.ts`) has its own dice, from the seed and the day, like the news. The share of visitors you lose is exactly the people in `rival.won`, who also never come in, so the two must stay together (`loyal` and `visit`). Following prices keeps your own markup in `rival.usual` and gives it back; anything that ends following must go through `unfollow`.
- **Balance of the rival**, automated player, middle of 16 games: 71 days in 2.7.0; 79 when it ignores the rival; 72 with stalls and a buyout; 73.5 with a price war as well. Undercutting them everywhere and for good, without buying them out, was slower than ignoring them.
- **The market** (`src/three/market.ts`, and the end of `buildStage`) is drawn only when you are near the front of the shop or outside. Its light is lent by four lamps from rooms you cannot see from there, so no lamps were added. A new lamp costs every pixel on screen, also indoors.
- **The street** (`src/three/street.ts`, `creatures.ts`, `lane.ts`) is only for show. It rolls no dice, saves nothing and never touches `src/sim`. People walk the lane behind the low wall, where the player and customers never go. Only the fireside and the hen house are solid (`FIRESIDE`, `COOP` in `layout.ts`); goods an older save left there are moved beside them on loading. The firelight is a glow painted on the stones, not a lamp. Indoors nobody is drawn except those who pass the open door, and on Low not even they. `CROWD` sets how many there are. Each person is made in a frame of their own, so stepping outside does not stall. Whoever stands within 2.1 metres of the camera is hidden.
- **A second crate** (`second` in the world): `tidy` brings it to hand once the first is gone, so whatever empties `hands` must call it. Everything that counts goods must count both.
- **Upgrade numbers** (`src/sim/gains.ts`): the page tries each upgrade on a shallow copy of the shop. An upgrade whose `effect` changes something deeper must copy that first, as shelves are, or looking at the page would change the game. A test checks it.
- **Seasons** follow from the day alone and are not saved. They act where town news does, through `townOn` and `townFor`; anything new that listens to news should use those two. Changing the season redraws the outdoor dressing once.
- **Golem bodies**: `bodyOf(h)`, a table in `BODY` (`src/sim/helpers.ts`). `w.slots` counts goblins only; plinths are counted from the upgrades. Effects of a guardian and a porter on the whole shop never add up. To see what each earns: `npx tsx src/bots/golems.ts middle 1 13`.
- **Goblins** (`src/sim/goblins.ts`): skills, talents, mood and wishes live in `soul` on each helper. Golems have one too, which never changes. Wishes, finds, fine pieces and doubles use the hash, never the main dice.
  - Talent ids are in saves, so change what a talent does but never its id. Talents for the whole shop count once however many goblins know them (`someone`, `crewEffect`).
  - After changing a number, run `src/bots/talents.ts` over at least twenty seeds. Being faster or carrying more earns nothing late in the game, and a talent can even lose money: more patient customers once made helpers wait longer with hagglers.
  - A goblin left alone with the cheapest supper must stay between 35 and 70 in mood, where nothing changes, or moods become a chore. Supper comes off the shelves too; without that whole crews went hungry.
  - `src/bots/fuzz.ts` plays shops at random. Run it after changing helpers.
- **The night market** (`src/sim/night.ts`, `src/three/night.ts`): goods on the stall stay in `stock` and are only `reserved`, so they are never counted twice; every way off the stall must release them. It rolls its own dice, so a game without a stall plays exactly as before. The three stalls are solid all day on market days (`NIGHT_SPOTS` in `layout.ts`). The crowd is only for show; only the buyers come from the rules. The passers-by and the cart stay away while it is open, which pays for part of the crowd.
- **Price patience** (`willing` in `src/sim/shop.ts`): customers who do not haggle accept 1.15 times market on average, plus up to 0.1 more, fading over the first ten days. Visitors who found something too expensive: day 1, 23% before and 3% now; day 10, about 13% now; day 20, 28% before and 16% now. A test keeps the campaign between 60 and 90 days. It took about 63 in 2.1.1 and 61 to 62 in 2.2.0 over 16 games, and about 67 from 2.3.0, over 16 games. In 2.15.1 it takes about 66 with the first of each pair of choices and 64 with the second, over 8 games each. The middle of 16 games moves by two days from luck alone, so compare at least 16 of each before tuning.
- **Colours**: green is good, red is bad, and numbers that are neither stay plain. Use `tint` and `sign` from `src/ui/format.ts`.
- **Low must stay light.** The app tests run on it, as do PCs without a graphics card. Such PCs start on Low unless a quality was chosen. New effects belong in Medium or High.
- **The title page shows the live shop**, but turns into a still picture when drawing is slow. It must be redrawn after a resize and after leaving a game (`redraw` in `src/ui/store.ts`).
- **Models and surfaces** (`public/gfx`) are made by the scripts in `tools/gfx` with Blender as a Python package, never by hand, so change the script and run it again. After that run `node tools/gfx/pack.mjs` (smaller files) and `node tools/gfx/index.mjs` (the list the game loads from). Light that bounces off walls is worked out beforehand by `npx tsx tools/gfx/light.ts`; run it after moving a wall or a lamp. GitHub refuses files over 100 MB, and `street.glb` is about 60.
- Everything taken from elsewhere is free for any use and listed in `public/licenses/ASSETS.md`. Add a line there for anything new.
- The game ships no sound files. The pictures in the ledger are `items.png`, taken of its own models, and the five textures in `src/ui/skin`, made by a script. The fonts there are free ones, and their licences in `public/licenses` must ship with them.

The reasons behind everything else are in [decisions-3d.md](decisions-3d.md). The 2D game's are in [decisions.md](decisions.md), and its balance in [balance.md](balance.md).

## Build, test, package

```bash
npm install
```

```bash
npx tsc --noEmit
```

```bash
npm test
```

```bash
npm run build
```

```bash
npx electron-builder --win --linux dir --publish never
```

The zip lands in `release/`. Then test the packaged app, not only the source:

```bash
PACKAGED_APP=$PWD/release/linux-unpacked/shop-ledger xvfb-run -a npx vitest run --config vitest.e2e.ts
```

- Without `PACKAGED_APP` the tests start the app from `dist`, so run `npm run build` first.
- There are eighteen test files in `e2e/`. They can be run one by one by naming the file. At most two at once, with nothing heavy beside them. **If the machine is slow, run one app at a time**: with two open it once fell to about 2 frames a second and walks failed for no real reason.
- `e2e/walk.ts` walks with real keys and counts **game frames, not milliseconds**. Keep it so. Timed key taps get lost or overshoot when frames are slow.
- `e2e/rival.spec.ts` once ended with "Never offered Talk to Silas Crook" while testing 2.9.0 and passed every other time but one, when it ran out of time beside other tests. The cause was not found. It needs about 140 of its 170 seconds, so give it a quiet machine.
- A loaded game starts with time stopped. Press 1 to start it, or close any window.
- Before sending, check that `app.asar` is the same in the zip, `release/win-unpacked/resources` and `release/linux-unpacked/resources` (compare with `sha256sum`), and that `unzip -t` finds no errors.
- Commit trailers are given by the session. Follow those.

### Pictures

Look at the game after any change to drawing:

```bash
npx tsx tools/photos.ts after high counter,street
```

The form is `tools/photos.ts <folder> [low|medium|high|lineup|items|sheet|study|live] [comma list of spots]`, and pictures go to `shots/`. Spots: counter, shop, shelves, store, faces, queue, gobs, hatch, work, yard, street, east, market, rival, prices, stall, night, nightback, nightstreet, nightfar, home, door, till, title. `lineup` shows the characters on a plain background, `items` all goods, `sheet` takes the ledger pictures anew, `study` faces, steps and gestures. `live` plays on from a saved shop, photographs customers from close by and counts anyone who jumps. Take pictures before and after, and check Low and Medium as well as High. Run one High job at a time: two together ran a machine with 15 GB out of memory.

## Open

- **Is it too easy?** The owner paid the last debt by day 53, sooner than every automated player (day 64 to 77). It is not known whether that game had the old debt of 60,500 or the 86,400 of new games. If a new game goes as fast, a harder setting was suggested to them.
- **Waiting on the owner**: whether golems are now worth building. In late shops a smith earned nothing that could be measured when goblins already craft.
- **Waiting on the owner**: whether the new look of 3.0.0 is what they meant, and how fast it runs on their PC, in the shop and on the street (Settings, "Show frames per second"; Medium and Low are lighter than High). They have the zip.
- **Small flaws left in 3.0.0**: rolled sleeves look lumpy, the mage's book can poke through a sleeve, and the camera can end up behind a shelf, as it could before.
- There may be a short hitch when the season changes.
- **The late game**: the owner found that after the third debt payment nearly everything could be bought and nothing was left to optimize. Relics are the first answer. Ideas they turned down: customer groups with standards, prices that react to sales, scarce shelf space, big contracts, a second shop, investments, growing costs, a late rival. They turned seasons down as well at first, and then asked for them (2.19.0).
- **Gold still piles up at the very end.** The best automated player has bought everything about day 93 to 100 and then earns some 10,000 a day with nothing to spend it on. Balancing cannot change that; it needs something new to do.
- A guess at the limit from how far the offer moves hits it 4 times in 10, so Mind reader is easier than its three stars suggest.
- **Waiting on the owner**: whether moods and wishes stay fun over a long game, and whether goblins learn at the right pace.
- **Waiting on the owner**: whether 500 storage is enough late in the game, and whether the campaign now feels too short.
- **Waiting on the owner**: whether one gift of each pair always looks like the obvious pick, and whether the night market is worth the trip early on.
- The four mending talents were rewritten for the golems of 2.19.0 and have not been measured since. Pack mule and Runner were raised once more after the last measurement.
- Ideas offered and not chosen: late upgrades that can be bought again, goblin friends and rivals, goblin errands.
- **Waiting on the owner**: whether the new Prices page is easier, and whether "Would pay it" tells too much.
- **Waiting on the owner**: whether the haggle window in the middle suits them, as it covers the customer.
- **Waiting on the owner**: whether the new Goods page is easier to order from, and whether the first days feel right with the new prices.
- **Waiting on the owner**: whether news and talk come at the right rate, and whether the split of class goods feels right.
- **Waiting on the owner**: whether the shop is now large enough, and whether they like the new ledger sounds. We cannot hear them.
- **Waiting on the owner**: whether the right figures went behind Advanced stats.
- **Waiting on the owner**: whether the new people please them, and whether customers walk at the right pace.
- **Waiting on the owner**: whether the rival bites hard enough, or too hard, and whether the stalls are worth the walk.
- **2D game**: loading a save from the bankruptcy screen can replace the good backup with the failing shop. Fixed in the 3D game only. Until then, load Backup and not Autosave after going bankrupt there. A fixed 2D version was offered and never answered.
- Known limits of the 3D game are listed in [decisions-3d.md](decisions-3d.md): fine quality does not help a champion, helpers can clip furniture in tight corners, and reloading an older save lets you feed the cellar something else for the same roll.
- Mac builds are configured but have never been tried, as far as these notes know (unsure).
