# Balance

## The 3D shop (2.18.0)

Measured with automated players in `src/bots/economy.ts`, on shops that were not used for tuning. They never tire and know every number, so a person will usually earn less.

```bash
npx tsx src/bots/economy.ts full,casual 101 6 120
```

Middle values. "Good" uses everything the game offers, "casual" is slower and shows any relics, "slow" loses time between jobs, takes every first offer and does only the shop itself.

| | Good, 2.17.2 | Good | Casual | Slow | Shop only | No helpers |
| --- | --- | --- | --- | --- | --- | --- |
| Debts paid on day | 18, 44, 51, 57, 66 | 15, 34, 46, 59, 73 | 18, 41, 54, 67, 88 | 27, 62, 77, 97, 119 | 21, 50, 64, 78, 97 | 15, 33, 43, 56, 79 |
| Everything bought on day | 83 | 93 | 118 | later than 120 | later than 105 | later than 105 |
| Profit a day around day 60 | 3,300 | 3,500 | 2,000 | 530 | 1,400 | 1,800 |
| Profit a day around day 90 | 7,400 | 8,800 | 4,300 | 1,900 | 5,600 | 3,500 |
| Bankrupt | 0 of 5 | 0 of 6 | 0 of 6 | 0 of 6 | 0 of 5 | 0 of 5 |

The first column was measured on other shops than the rest, 5 of them. Of the 6 slow players one had paid the last debt by day 120.

What changed, and why:

- The debt for new games is 600, 1,800, 7,000, 22,000 and 55,000, 86,400 in all (was 60,500). The last three payments used to come 6 to 9 days apart. A game that has begun keeps its old debt.
- Late upgrades cost more, since they were all bought within days of opening. Coach stop also brings 100% more customers, not 130%.
- Deals and the night market grow with the debt milestones. They were worth almost nothing late.
- Relics: single strong combinations ran away from everything else, so what multiplies was lowered and weak ones were raised. Places in the case cost 12,000, 35,000 and 120,000. Missions find them less often, as good gear had made them the main source.
- Core achievement "A day to remember" asks for 500, 1,500, 3,500 and 8,000.
- Tried and undone: making the first upgrades cheaper. It put the first payment off from day 20 to day 25 and brought the second no closer.

Relics in the end, as a share of sales income: five at random add 16% at level 1 and 29% at level 3 in the middle. The best five out of 15 found add about 41%, out of 30 about 49%. A search through all of them at level 3 found 145 to 203% in three shops. A fourth gave 295%, which is too much: but the measurement was at fault there. It kept something up for six days that lasts one.

### Seasons and golems (2.19.0)

Sixteen pairs of the same game, 80 days each, with and without seasons (golems had not been changed in either).

| Player | Profit without | Profit with | Last debt it paid by day 80, without and with |
| --- | --- | --- | --- |
| Good, 8 games | 206,800 | 185,100 | day 74 and 76 (fifth, in 6 and 5 of the 8 games) |
| Casual, 8 games | 119,700 | 124,300 | day 70 and 69 (fourth) |

Single games differed by up to 40% either way, so neither difference means much. Nobody went bankrupt.

What a golem adds to a day's profit in the same shop. The middle shop has two goblins and a craft list and earns about 350 a day; the late one earns about 2,000.

| | Price | Middle shop | Late shop, 6 games |
| --- | --- | --- | --- |
| Porter | 320 | 35 to 45, or 165 when it frees a goblin to craft | about 50, within chance |
| Smith | 700 | 115 to 140 | nothing measurable |
| Guardian | 400 | about 30 | about 300 |

## The 2D game (1.0.0)

500 simulated games per style on seeds not used for tuning, version 1.0.0. Reproduce with `npm run balance -- --games 500 --seed 200000`.

| Target | Result |
| --- | --- |
| Idle shop survives 60 days in 95% of games | 100% |
| Careful play earns 1.5 to 2.5 times idle by day 60 | 2.46 times (near the upper limit) |
| Haggling is at most 15% of careful's extra profit | About 2% better than leaving haggles to clerks |
| Never haggling still finishes in 90% of games | 100%, median day 90 |
| No style above 1.4 times the median active style | 1.1 times |
| Careful play finishes in 80 to 120 days | Median day 84, about 4.2 hours at normal speed |
| Missions carry risk | 88 to 90% succeed for players who pick by expected value |

The plan asked for 2,000 games per style. The run was cut to 500 after two later balance fixes. "Idle" means sensible stock rules, upgrades and debt payments, but ignoring every opportunity. Automated players act instantly and never tire, so a person will usually earn somewhat less.

```
idle            survived 100.0%  finished 0.0%  finish day p10/p50/p90 //  profit d20/d60/d100 6089/25524/50577  haggle gain 0  missions won 0%
                sale 81%  haggle 19%
careful         survived 100.0%  finished 100.0%  finish day p10/p50/p90 80/84/90  profit d20/d60/d100 14067/62679/147125  haggle gain 1776  missions won 89%
                sale 71%  haggle 13%  swing 12%  order 4%  missionSale 0%
greedy          survived 100.0%  finished 100.0%  finish day p10/p50/p90 85/89/95  profit d20/d60/d100 12574/57484/134676  haggle gain -8185  missions won 90%
                sale 72%  swing 13%  haggle 11%  order 4%  missionSale 0%
neverHaggles    survived 100.0%  finished 100.0%  finish day p10/p50/p90 85/90/95  profit d20/d60/d100 12671/56897/133589  haggle gain 0  missions won 88%
                sale 73%  swing 12%  haggle 11%  order 5%  missionSale 0%
missionFocused  survived 100.0%  finished 100.0%  finish day p10/p50/p90 103/109/118  profit d20/d60/d100 6396/38285/90426  haggle gain 0  missions won 89%
                sale 80%  haggle 20%  missionSale 0%
```
