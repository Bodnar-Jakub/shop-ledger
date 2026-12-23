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
