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
