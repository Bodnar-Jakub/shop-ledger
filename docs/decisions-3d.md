# Decisions made while building 3D part 1

- Task 1: Ruling: deliveries reach the yard after ~67 s and patience is ~75-100 s at 1x — spec gave no numbers — feel may need tuning after the player tries it
- Tasks 1-2: Ruling: rent lowered to 16 + 8% of capacity so a careful player buys about 4 upgrades in the first 10 days — first numbers left growth too slow — early game may be too easy
- Task 5: Ruling: 2D screens and their app tests removed on this branch, since the 2D game stays complete on build-game — none
- Task 5: Ruling: ledger and haggling stop time by default, with switches in Settings — player asked for pause when needed — may slow the pace
- Task 5: Ruling: 3D game has its own save folder and app name, 2D saves refused with a message — spec says they do not carry over — none

## Known small issues, not fixed

- Shelves are all rebuilt when any goods move, which may cost a frame late in the game.
- Esc does nothing while typing a price in a haggle.
- Switching graphics quality away from High keeps some graphics memory until restart.
- You can walk through barrels.
- A very slow graphics setup starts without a warning.
- The 2D game (build-game branch): loading from the bankruptcy screen can replace the healthy backup with a failing save. Fixed here only.

## Part 2

Rulings, each with what it costs if wrong:
- The Overseer's bell was built now, not later: it is stage 5 of the approved automation table. No cost.
- Fine quality only raises the sale price of single pieces, tracked beside the stock. It does not affect champion gear yet.
- A helper's "worth" is an estimate giving 40% of the margin to carrying and 40% to selling. The numbers may feel off.
- Early helper upgrades were made cheaper, because a paced automated player showed hiring only broke even. Helpers may feel too strong for slow players.
- From the final review, findings 1 to 10 were fixed, each with a test that failed first (4 to 10 were graded minor by the reviewer).

Deferred minors:
- A goblin mends a golem where it stood when the goblin set out, even if it has walked on.
- Helpers can clip furniture when a crate stands in a tight corner. They never cross walls.
- Reports by seller count spoilage under "You", and shorten the name of a dismissed golem to its first word.
- Materials already on shelves are not brought back when added to the craft list, and still count toward "Keep".
- A resting golem still burns one piece of coal, and can report being out of it.
- Log lines say "a" before every name ("a Iron sword"). "Short of materials" also shows when the craft target is met.
- A few tiny markers are not freed from graphics memory.

## Part 3

- The cellar is a pit under the hatch, not a room you climb down to. You see its eyes in the dark and never get stuck below while customers wait. The hatch can no longer be walked on.
- The creature has its own dice in the save. Its daily craving comes from the seed and the day, and never touches those dice.
- Four feedings a day by hand. The chute does at most two each evening, from the storeroom only, with slightly worse odds.
- Only one blessing or curse is in force at a time; a new one replaces the old.
- After 12 feedings of one kind the ledger shows its true base odds. Before that it shows only what was seen.
- Deals and the champion are bought as upgrades, so the start stays quiet. Up to five deals are open, roughly three new ones a day, and nothing refills at once as it did in 2D.
- Goods bought from deals come by cart an hour later. Loot is in the yard when the champion walks through the back gate.
- The order runner keeps a tenth of the pay and never takes goods out of your hands. Standing orders skip story missions, which need a choice, and keep tonight's bills back.
- Missions pay 35% more than in 2D, because a champion has to be bought here.
- Measured over 25 days with a relaxed player, 20 games each: feeding earns about 7% more, a champion 10%, deals 23%, all together about 41%.
- Standing orders wait a sixth of a day after a champion returns, and never start a story.
- The order runner leaves alone goods kept off the shelves, craft materials, fine pieces and whatever is in your hands.
- Known limits: reloading an older save lets you feed something else to the same roll. A crate left on the hatch in an older save is awkward to pick up.

## Part 4

- The 3D shop has its own debt: 500, 1,600, 6,000, 14,000 and 28,000. An automated player who takes their time finishes in about 70 days. That is about 9 hours if every day runs at 1x, and 6 to 8 with some of the later days at 2x.
- Older saves keep every coin already paid, and any milestone that covers is granted at once.
- Eight late upgrades open at debt milestones. They bring customers, better prices, storage, beds and faster serving.
- A finished shop left to its helpers keeps earning, but less than one you work in.
- Sounds are made in code while playing. Each has a shortest time between two plays, so 4x speed never rattles. There is no music.
- The list on the right names one next thing to save for. It is a suggestion in a sensible order, not a rule.
- Fixed from the earlier lists: barrels are solid, only changed shelves are rebuilt, Esc works while typing a price, golems at rest burn no coal, no mending from afar, goods to keep back are fetched from shelves, losses have their own line in seller reports, crates on the hatch are moved when an older save loads, graphics memory is freed, and slow software drawing is pointed out on the title page.
- Still open: fine quality does not help a champion, helpers can clip furniture in tight corners, and reloading an older save lets you feed something else to the same roll.
- From the final review: a ninth golem had no name and spoiled every later save (fixed, with 12 names for at most 10 places), golems now hold still while being mended, a goblin's night snack no longer sounds like breakage, damaged goods in a save are refused with a message, and an older save that has already paid enough sees the ending.

## Graphics update (2.1.0)

- Saves carry over. The rules changed in two places: how high a price customers accept, and achievements.
- Customers who do not haggle accept 1.15 times the market price on average, up from 1.12, with less spread, and up to 0.1 more in the first ten days. On day 1 about 3% of visitors now find something too expensive (it was 23%), on day 20 about 16% (it was 28%). A full campaign takes about 66 days instead of 71.
- Achievements give no gold, so they never change the balance. They are checked every 15 minutes on the shop clock. An older save is given what it had already done, dated the day it is first opened.
- Good numbers are green and bad ones red. Numbers that are neither stay plain.
- Without a graphics card the game starts on Low, unless another quality was chosen.
- Every surface has its own relief and shine, made in code. There are still no picture or model files.
- People have faces, jointed arms and legs, and look around while they wait. Armour, flasks, food and curios each have their own shape.
- Low has no shadows and flat surfaces. Medium adds shadows and surface detail. High adds contact shadows, reflections, glow and film colour.
- Gold from each sale rises over the counter. Old sales in a loaded game do not.
- The title page shows the shop. If drawing is slow it becomes a still picture.
- Patience bars no longer show through walls. The list on the right still says how many are waiting.
- Settings can show frames per second.


## Town news and customers (2.2.0)

The owner asked for more impact and a new interface for the small events, then for livelier customers with new haggling lines. The choices below were made without them.

- Fifteen pieces of news, up from twelve events: two for each kind of goods, plus a fair, payday at the mines and black rain. Each is heard a day ahead, so there is time to prepare.
- Shortages raise prices by 45 to 60% (was 40 to 50) and bring 1.6 to 3 times as many people looking for those goods. A glut lowers prices by about a third, and suppliers take off another 15%. The broken bridge doubles delivery time, the convoy halves it.
- The first news starts on day 4 at the earliest, gluts on day 6 and rain on day 8, so the first days stay calm. At most two run or wait at once. Goods you cannot get are never in demand.
- News is shown in the corner of the screen, on a crier's sheet at dawn for 14 seconds, on the Market page, and as small arrows beside goods. It never stops time unless that is switched on in Settings.
- When news ends, the game says how much you sold because of it. Special orders and price swings are not counted.
- Forty townspeople, up from twenty names. Each keeps one face and one temper for a whole game. They remember being served, refused, overcharged or kept waiting, and it fades by 15% with every visit.
- A friend pays up to 3% more in a haggle and waits up to 20 ticks longer. A grudge does the reverse. After two talks the haggle window says what someone is like.
- About 220 lines. Each temper has its own words for every step of a haggle, and the window keeps the last five.
- Some customers who find a thing too dear take a cheaper one of the same kind.
- Customers search shelves, gesture while they talk, tap a foot when kept waiting, and shake their head when they leave cross.
- The debt for new games is 600, 1,800, 6,600, 16,000 and 35,500, 60,500 in all (was 50,100). News and regulars bring in more, and without this a campaign would be about five days shorter. Saves keep the debt they have.

## Customer classes (2.3.0)

The owner asked for customers with classes who buy certain goods more often, and for some higher goods to be for one class only.

- Of the forty townspeople, 12 are townsfolk, 7 fighters, 5 rangers, 5 mages, 5 artisans, 3 nobles and 3 rogues. Who is what differs from game to game, and stays the same within one.
- Each class comes in for its own kinds of goods. Over the whole town this adds up to the demand there was before, so no kind of goods became busier or quieter.
- Among goods of one kind, a favourite is picked three times as readily as another at the same price, and something made for them sixteen times.
- Fifteen goods, all worth 110 or more, sell only to certain classes: steel sword, halberd, runeblade, steel helm, chainmail and plate to fighters; longbow to rangers; wardcloak, greater elixir, star chart and dragon scale to mages; jade mask and crown shard to nobles; phoenix draught to mages and nobles; spyglass to rangers and rogues. Every kind of goods keeps at least five that anyone buys.
- Customers accept 8% more for goods made for them. Orders, price swings and your champion are not limited by class.
- If only goods for others are left, they say so, and the log names the class that went without.
- Outfits show the class. Townsfolk look as they did before.
- A campaign takes the automated player about five days longer (67 or 68 against 62 or 63, over 16 games), because fewer people can buy the dearest goods. The debt was left alone.

## Shelves (2.4.0)

The owner answered four questions: different furniture, a small bonus, upgrades for each shelf in its fixed spot, and helpers that follow the player's plan.

- Any shelf can become an arms rack (weapons and armor), a potion cabinet, a food stall, material bins or a curio case, for 160 gold. Going back to a plain shelf is free. Goods and plans that no longer fit leave the shelf, and the goods are back in the storeroom.
- Such furniture takes only its own goods, holds 15 in a place instead of 10, and customers accept 6% more for what stands there, whether they haggle or not.
- Any shelf can be made longer once, from 6 to 9 places, for 140 gold and 3 more rent a night.
- Each place can be planned: which goods, and how many to keep. It stays free for them. What you carry goes to its planned place first, up to what the place holds.
- Helpers refill a planned place once half is gone, and top it up at a quarter gone when idle. They clear away other goods standing there, last of all. Places without a plan work as before.
- A plan comes before "kept off the shelves" and before the craft list, because it is the more exact wish.
- Rebuilding shelves neither slows nor speeds up the automated player's campaign. Longer shelves as well make it three or four days slower (70 against 66 or 67, over 8 games): it fills them with cheaper goods, which customers then pick instead. More of what already sells well is the better use.

## A larger shop, and twice the people (2.5.0)

The owner asked for four things: no sound when a customer appears, a more spacious shop, other sounds for opening the ledger and switching tabs, and twice as many different people.

- The shop floor grew from 12 by 9 metres to 15 by 11, about half as large again. The front wall moved 2 metres out and the wall behind the counter 3 metres. The storeroom, yard and workshop stayed as they were.
- Shelves stand further apart, and the counter and its queue moved 2.4 metres away from them. There are three more windows, and a lantern over the new corner.
- Nobody is heard coming in. Coins, grumbling and everything else sound as before.
- Opening the ledger is a heavy cover falling open. Switching tabs is a single leaf being turned. They used to share one short hiss.
- Eighty townspeople: the forty there were, with the same faces and classes, and forty new ones with hairstyles, hair colours and clothes of their own. Each class is twice as large, so demand did not change.
- With twice the people, each comes half as often. You can now read someone's temper from the second haggle, not the third, which keeps that about where it was. Friendships take longer: in the first 20 days 27% of visitors are friends, against 53% before; after day 40 it is the same.
- In an older save, people stand where they were going, and crates left in the shop or street move with it, out of any furniture.
- The automated player's campaign is as long as before: 69.5 days against 70, over 8 games.

## People that look and move better (2.6.0)

The owner chose this from a list and was away while it was built.

- Everybody was made anew: one smooth body in place of ten stiff parts, a face with eyelids, brows and a mouth that move, hands with fingers, and hair, beards, hoods and hats that fit. Classes, colours and names are as they were, but no face is the same as before.
- Half of the eighty townspeople have softer faces: no beards, longer hair and more often a dress. It follows the name and changes nothing else.
- Feet stay where they are put while the body moves on. Steps grow longer with speed and turn into a run. Those in long dresses take shorter ones.
- Customers reach for something on the shelf, hold it up and look it over before they choose. They carry goods in both hands, lay them on the counter and talk with their hands. Tired of waiting, they fold their arms and tap a foot. People look at you when you come near.
- Customers walk 2.4 metres a second, against 5 before, which was a sprint. Closing up in the queue takes no longer than it did, because that cost sales. The automated player's campaign takes 71 days in the middle of 16 games, against 69.5 over 8 games in 2.5.0, which is within luck.
- A person has about 14,000 triangles, against 8,000, but is drawn in one go instead of ten.
- Gold now rises from the counter again. Since the shop grew it rose from where the counter used to be.
- Known limits: cloth is not simulated, so a long dress can show its inside in a wide step, and hands can touch clothing in some gestures.

## A calmer ledger (2.7.0)

The owner found the ledger tabs cluttered and asked for an advanced stats switch, or for some stats to go. They play for the numbers, so nothing was removed: one switch at the top of the ledger, off at first and remembered on the computer, brings everything back.

- With it off, every control and every warning stays. What goes: the shop log beside each page, which repeats what you see while walking, and figures that explain another figure rather than decide something.
- **Goods**: no type, sales, market price or stock worth. Crates and orders on the way are one figure, "Coming".
- **Prices**: no type, average cost or weekly profit, and yesterday's summary leaves out reasons nobody had.
- **Helpers**: condition and net gold a day. Speed, load, mistakes, jobs, worth and cost are behind the switch, but still shown for goblins looking for work, where they decide.
- **Upgrades**: only what you can still buy, with a count of what you own.
- **Market**: no type, usual price, weekly change, past news or customer classes. **Reports**: revenue and profit only.
- **Cellar**: how often and the net result. **Champion**: three past missions, not eight.
- **Shelves**: the same help text is no longer repeated under every shelf, with or without the switch.
- Deals, Settings and Achievements are as they were. Tables with few columns are narrower, and the row of tabs wraps in a small window, where its end used to be cut off.

## A rival shop and a market street (2.8.0)

The owner chose this from five ideas. What they were told: walk to a competitor's shop and read their prices; they undercut you, run sales and win over regulars; answer with prices, better goods or a buyout; stalls with a daily bargain.

- The Crooked Coin opens on day 8, announced two days ahead. The first week stays gentle. In an older save it opens three days after loading at the earliest.
- It sells plain goods worth up to 110, never anything made for one class. Each morning it writes its price tags, aiming 5% below you, moving two points a day at most and never under 92% of the market price. Now and then one kind of goods is 15% off for one to three days.
- It wins real people, at most three a day. Whoever shops there does not come to you, and you can see some of them standing at its counter. Price, empty shelves, goods for their class, how you treated them and your reputation decide. They come back the same way.
- Customers also accept up to 5% less for what they saw cheaper there.
- It has a purse. With few customers or low prices it runs dry, and then it cannot undercut or hold sales. The buyout costs 2,500 plus the purse plus 60 for each customer it has, so it ranges from about 2,500 to 9,000.
- Bought out, everyone returns, a goblin takes the counter, and it pays 90 a night plus 1.6 for each point of reputation.
- You learn its prices by reading the board, and the Prices page keeps them as you read them. A goblin scout (360) reads them each morning and can keep chosen kinds of goods just below theirs, down to a limit you set. Your own markup returns afterwards.
- Three stalls from day 3, each with one bargain a day at 55 to 75% of the supplier's price. Only by hand: something worth doing while the helpers run the shop. For the automated player they were worth about four days.
- Five new achievements.
- Known limits: the rival's shop cannot be entered, only its counter. Its customers do not walk there; they are simply standing there when you arrive. The awnings can fill much of the picture when you stand right under them.

## Items and ordering (2.9.0)

The owner asked for a more intuitive ordering page, little pictures of the items, and a rework of how items look.

- All 60 items have a model of their own. Before, potions shared four bottles, vests one shape in three colours, and swords were flat boxes. Class-only and costly goods look the part.
- The pictures are taken of those models, so what you order looks like what stands on the shelf. Taking them at each start was tried first and made starting much slower without a graphics card, so they ship as one image.
- The Goods page no longer asks for a quantity first. Each row has buttons for 1, 5 and 10 with the total price on them, greyed out when gold or room is short. One figure for what is in the shop, profit in gold instead of a percentage, and a note when the supplier is cheaper or dearer than usual.
- Buttons above the list show one kind of goods, or what is running low: sold in the last seven days, with less than a day and a half left. What is on its way is shown above the list, with the time left.
- Orders of 3 and 20 at a time are gone. Twenty is two clicks.
- On Low, goods on shelves, stalls and in crates are rougher versions of the same models. Shelf goods cast the shadow of a plain block at every quality. Both keep the new models from costing more than the old ones did.

## The haggle window (2.10.0)

The owner asked to centre the haggle window and improve it. The rest was our choice.

- It stands in the middle of the screen, 620 wide, and a quarter larger on screens 1200 or more high. The shop behind it is dimmed. It covers the customer, which is the price of the middle.
- What you paid, their offer, the price tag and the market price stand side by side, and as coloured marks on one scale. Everything below what you paid is red. Drag along the scale, click a price, use - and +, or type.
- Profit and distance from the market are shown for your price before you ask it. The scale is drawn only from numbers you already know, so it never gives away their limit.
- A counter at or below their offer is no longer possible: it only ever lost gold.
- The first price suggested is now always a little above their offer (5%, at least 1). It used to equal the offer when that was above the market, so Counter did the same as Accept. It also counts an added item.
- Items to add are a list with pictures, worth and cost, in place of a dropdown. It takes the place of the talk, so no button moves.
- The rules of haggling did not change.

## Crates that stack, and setting prices (2.11.0)

The owner asked for two orders of one item to come one by one and stack in one box, and for a better page to set prices.

- Anything arriving in the yard joins a crate of the same goods with room, up to 10. Loot and bought lots do too. Orders of the same goods placed at one moment, as when time is stopped, arrive about a second apart.
- Prices are changed where they stand: type, or press - and +. This fixes the price, and "Fixed, undo" lets it follow the market again. The separate column for fixed prices is gone. A button undoes all of them.
- Each kind of goods has a card with its markup, and one pair of buttons moves all of them. Pressing a card's name shows only that kind in the list.
- "Would pay it" is new: the share of customers who would accept the price without haggling. It is worked out from the same rule they follow, with the furniture and the rival's prices as last read. The share for a whole kind stands on its card. No price is suggested: weighing profit against buyers is the game.
- With the scout, "Stay below rival" is a tick on each card. While it is on, that markup cannot be changed by hand, as it was overwritten every morning anyway.
- What you paid is now always shown, not only with Advanced stats.
- Balance, automated player, middle of 16 games: 75 days, against 73.5 for 2.10.0 on the same games. That is within luck.

## A livelier street (2.12.0)

The owner asked for a livelier area around the shop. Everything in it was our choice.

- Townspeople walk past behind the low wall. Some carry a crate or a lantern. Come near and one may stop, wave and say something, at times about the news in town.
- A fire burns across from the shop windows, with a lute player, two listeners and a dog that wags its tail and barks when you come close.
- Every two minutes a pony cart rolls by. Between carts, two young goblins run past with a dog at their heels.
- A cat has the low wall to itself. Hens scratch about in the yard and run when anyone comes near.
- The shop has a sign over its door, flowers under its windows, a bench and firewood. Across the street hang pennants and washing, chimneys smoke, and lights go on and out.
- New sounds: lute, hooves, barking, clucking and an owl, louder the nearer you are. Settings can turn them off apart from everything else. The switch for speech bubbles covers the street too.
- It is only for show. No prices, customers or odds change, and it stops when time stops.
- Low has fewer people, no runners and no smoke. No lamps were added.

## The night market (2.13.0)

The owner chose this from a list of ideas. What they were told: every seventh evening, stalls and a crowd fill the street for a few hours; you rent a stall, pick a limited stock and sell fast at higher prices; it ends with a results page and your best night to beat.

- Days 7, 14, 21 and so on, from 16:30 to 19:30. The crier announces it the day before, with the two kinds of goods most strangers will come for. That depends only on the game's seed and the day.
- The rent grows with the debt milestones, from 30 to 260. You may bring 20 goods, from the storeroom or from crates. Shelves are left alone.
- One price for the whole stall, as a share over the market price. "Would buy" counts both who would accept the price and who carries that much gold. What strangers carry grows with the milestones. They may buy goods made for one class.
- Each sale of your own in a row adds 1% to the next, up to 25%. If the goblin sells or somebody gives up waiting, the count starts again.
- A goblin comes with the stall. It serves whoever has waited a while, for a tenth of the price, so you never have to be there. One switch has it rent and fill the stall every time.
- The shop stays open meanwhile. Early on, without helpers, being away costs you customers.
- The results show profit after rent, each thing sold, why strangers walked on, and your best night. The Market page keeps the record.
- Four new achievements.
- Known limits: you can sell from any side of the stall. The rest of the crowd is only for show, and does not buy from the other stalls.

## More recipes (2.13.0)

The owner asked for more crafting recipes. 25 were added, for goods that already existed. Every weapon and all armor can be made, all potions, four foods, five curios, and steel from iron and coal.

- Ingredients cost 55 to 82% of what the item is worth, at base price. Food is made at the potion bench, everything else at the forge.
- Helpers make whatever is emptiest compared with its number, leave each working golem two pieces of coal, and do not count on the same materials twice.
- The windows list what can be made now first, then what is short of materials, then what nobody sells the materials for yet.
- Whatever chosen goods are made of still stays off the shelves, unless it has a place in the shelf plan.
- Automated games, eight of each kind: the debt was paid on day 74 on average without a stall or crafting, 72 with a stall by hand, 72 with the goblin, and 74 with a crafting helper.

## Upgrades worth buying (2.14.0)

The owner found the upgrades page lackluster, was given five ideas and chose three: make the weak upgrades do something new, a choice of one of two at every debt milestone, and a new page. The numbers were our choice.

- **Weak upgrades.** Good boots also carry a second crate, which comes to hand when the first is gone (X switches). Goblins with shoes run while anyone waits at the counter. A plated golem no longer slows down when worn. With counting frames about one customer in four takes one more thing from a helper, at your price. The town crier shouts about a kind of goods you choose, and 80% more want it. Street lamps bring 20% more gold to the night market.
- **Choices.** Five pairs, one at each milestone, free and for good: bulk contracts or a collector's name, goblin cousins or everburning coal, a master's mark or a caravan partner, adventurers' friend or keeper of the lanterns, talk of the realm or a royal warrant. They are stored by name in `upgrades`, next to what was bought. An older shop may still make the choices of milestones it has passed.
- **The page.** Four branches as trees read from left to right, then the choices, then debt and loan. Each card counts what it changes in this very shop, now and after. A card that needs another first is counted as if that one were bought.
- **"Pays for itself"** appears only where it can be told: for more customers and for higher prices. It takes the last seven days, and supposes you can stock and serve for all of them.
- Eight automated games each: the debt was paid on day 71 on average with the first of each pair and on day 66 with the second. Without choices it was 74.
- Idea left for later: upgrades you can see in the shop, and upgrades to buy again and again late in the game.

## More storage (2.14.1)

The owner found storage short late in the game. It ended at 270, while four plain shelves hold 288 and four widened ones 432, and what stands on shelves, materials and orders on the way all count. The storeroom rack now adds 90 instead of 60, and the stone storeroom 320 instead of 120, so storage ends at 500. Prices and rent stay as they were. Older saves are given the room when they open.

## Goblins with a life of their own (2.15.0)

- Goblins earn points in each job by doing it, 1 for carrying, 2.5 for a customer, 3 for a piece made and 15 for a golem mended, from level 1 to 5 at 60, 220, 600 and 1300 points. Levels 3 and 5 give one talent of two, for good. Golems stay as they were.
- Mood runs from 0 to 100 and moves toward a target each night: supper raises it, going hungry, long stretches without a day off and unpaid wages lower it. Between 35 and 70 it changes nothing, so a goblin that gets the cheapest food every night never needs attention. After four nights below 20 they leave.
- Supper comes from the storeroom or the shelves, never from food that is kept back. The cheapest food is the default, also for older saves.
- One goblin at a time may ask for something, about every third day. Not answering costs 5 mood.
- Wishes, fine pieces and doubles use the hash, never the main dice.
- Older saves turn the jobs a goblin has done into points in its present job.
- The debt is paid on day 69 and day 68 on average in eight automated games each, as in 2.14.1.

### Hard testing (2.15.1)

- `src/bots/fuzz.ts <from> <to>` plays shops at random and reports broken rules; `src/bots/talents.ts <seed>` prints what each talent adds to a day's profit with a crew of one goblin per job. Average many seeds: one shop swings by hundreds of gold.
- Soother lost about 410 gold a day, because helpers wait with hagglers until shortly before they leave. They now count the extra patience.
- One level 5 carrier keeps up with a whole late shop, so being faster or carrying more earns nothing there. Talents that only did that got a second effect that pays. The same talent on two goblins does not add up.
- The cousin needed a free bed, which nobody has. They now share one, once per game.
- The debt is paid on day 66 and day 64 on average in eight automated games each, three days sooner than in 2.14.1.

## The tavern look (2.16.0)

The owner asked for better fonts and borders, and a medieval, castle, tavern, wooden style. They saw three samples made on the real screens and chose the first, the tavern.

- Everything stays where it was, and every figure and control too. Only materials, borders, fonts and text sizes changed.
- Headings are in Almendra, text and all numbers in Alegreya Sans, with digits of equal width. Text sizes went up by one to three pixels, because these letters are smaller at the same size.
- Town news, the talk while haggling, the crier and messages are on parchment, with a darker green and red. All else is on dark wood, to stay dark and moody.
- The list on the right hangs on a board from chains. It is hidden while a window stands over it.
- The textures weigh about 140 KB and the fonts 85 KB. On Low, drawn in software, a frame takes as long as before.
- The Goods list shows about one row less at a time than before, because of the frame.

## Upgrades you can see (2.18.0)

The owner approved a list of what each upgrade shows, and that a new game starts plainer so that the sign and the lamps mean something.

- The storeroom already had stone walls, so the Stone storeroom adds stone piers and arches, an iron grille behind the rack and iron round the yard door.
- The loft hangs on the wall above the beds, because posts would stand where helpers walk. The hall's table stands on the loft and its banners hang on the wall below, for the same reason.
- The crier stands on a box behind the low wall, and the coach behind the west fence, so neither is in anyone's way.
- The lanterns of the hanging sign and the coach glow but light nothing around them, to stay light on slow computers.
- Good boots, suppliers, training and the like show nothing.

### Achievements (2.16.0)

- A perk bought today can be taken back from tomorrow on, and its stars come back whole. The showcase item is picked once a day.
- A core tier counts from the moment it is collected.
- "Last try" shows for a whole day only when it came close.
- Once all stories are told they start over, so "The hard way" can be tried again. A rival you bought can be handed back for nothing; his purse and opening day start afresh.
- One-trick shop stays at 1,000: a finished shop selling only food by hand made 1,600 to 2,200 a day in 12 automated days, with goods bought at the normal order price and stock never running out.

### Relics (2.17.0)

- The case opens with the third debt payment, with two places and one relic. Three more places cost 12,000, 35,000 and 120,000 (10,000, 25,000 and 60,000 before 2.18.0).
- At most one relic a day turns up. After five dawns without one, the next comes by itself. They cannot be bought: the owner had the dealer taken out and finds made rarer in 2.17.1.
- A second of the same makes it stronger, up to level 3.
- A free place can always be filled. What was put in stays until morning.
- Ten late days of two automated shops were replayed with about 1,000 random sets of five. They added 13% to income at level 1 and 22% at level 3 in the middle, and 81 to 84% at best. A search for the best set at level 3 added 214 to 246%, before a person's own choices of what to sell when. That is strong, and the first thing to look at if the late game gets too easy.

### The economy (2.18.0)

- Aims: the first payment around day 15 to 20, no gap over 22 days, good play done with the debt around day 70 to 80, casual play by about 90, and no sensible way of playing goes bankrupt or runs far ahead of the rest.
- Nothing new was added, and none of the ideas the owner had turned down came back.
- Results and reasons are in [balance.md](balance.md).

## Seasons and golems (2.19.0)

- Ten days each, starting with spring on day 1. Milder than town news, because everyone can see them coming. The crier warns two days ahead.
- Spring: potions fetch 10% more and 1.3 times as many want them, materials cost 8% less. Summer: 6% more customers, weapons and food more wanted, food spoils 30% sooner. Autumn: armor and materials 4% dearer and more wanted, food 12% cheaper to order. Winter: 18% fewer customers who pay 5% more, orders take 1.4 times as long, potions and food more wanted.
- Sixteen pairs of automated games of 80 days, with and without seasons: good players earned 10% less and casual ones 4% more, both within chance. Debts were paid within two or three days of before.
- Golems stand on plinths and take no bed. A save that had bought Golem plans keeps the bed it gave. More golems than plinths may stay, but none can be added.
- Porter 320, smith 700, guardian 400. A second plinth costs 900, a third 5,500 after the third payment.
- Measured first without them, a porter and a guardian earned nothing: carrying is seldom what holds a shop up. So a porter also takes 5% off orders and a guardian brings 12% more customers.
- In a shop of about three weeks that earns 350 a day, a porter adds about 40 a day, or 165 when it frees a goblin to craft, a smith 115 to 140 and a guardian 30. In a late shop a guardian adds about 300, a porter about 50 and a smith nothing that could be measured, if goblins already make what sells. Six late games only.
- Golems mend themselves at night from 15% wear for a piece of coal and 6 gold. Mending by hand, or by a goblin, gives a porter or smith a strong day, 40% faster.

## A calmer tavern (2.19.1)

- The owner found the tavern fonts and the planks too much, and asked for a mix with the old look.
- Almendra stays on the name of the game, the day and the painted signs only. Headings are Palatino and all else Segoe UI, as before 2.16.0, at about the sizes they had then.
- The boards are wider, nearly one tone, with soft joints and no nails. Cards, buttons and the top beam lost most of their contrast too.
- Frames, iron corners, brass and parchment did not change.

## Everything made anew (3.0.0)

- **A bit more realistic, not a film.** Bodies have true proportions, cloth hangs in folds and surfaces come from scans, but goblins keep large faces and ears, and signs and goods stay easy to read from across the room. The mood stays dark and warm.
- **Models are files now.** Up to 2.19.1 every shape was put together from boxes and turned profiles while the game started. That is what made it look blocky. Scripts now sculpt them in Blender, and the game loads the result.
- **One material for nearly everything.** All surfaces lie in one stack of pictures and each corner of a model says which one it wears, so a full shop is still drawn in under a thousand steps.
- **Light is worked out beforehand where nothing moves.** The way lamplight bounces off floors and walls is stored in a grid for each lamp, so a lamp that is bought or goes out still changes the room.
- **Three qualities.** Low keeps the lighter twins of all models and must run without a graphics card, because the tests do. Medium and High use the full ones and differ in shadows, reflections and finish.
- **The ledger was left alone**, apart from its pictures of goods. The owner had just approved its look.
- **Size was not a goal.** The owner said so. Models are still stored in 16-bit numbers where nobody can see the difference.
