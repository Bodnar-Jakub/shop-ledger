# Balance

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
