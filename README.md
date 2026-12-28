# Shop Ledger

A dark little fantasy shop you run on foot, in third person. You inherit the shop and its debt, with nobody to help you. This is version 3.0.0.

- **Run the shop by hand.** Order goods, carry them in, fill the shelves, serve and haggle. There are 60 kinds of goods.
- **Order from the ledger.** The Goods page shows a picture of everything, what you have, what it costs and what you would earn, with buttons to order 1, 5 or 10. It points out what is running low.
- **Hand jobs over.** Goblins take on the work you give them, and a workshop lets you craft fine goods yourself from 40 recipes.
- **Build golems.** A porter makes orders cheaper and carries 30 goods at once, a smith works through the night, and a guardian draws customers and keeps the queue calm. They stand on plinths and need no bed.
- **Raise your goblins.** They get better at the work they do, learn talents you choose, have moods, and now and then want something from you. Feed them and give them days off, or they leave.
- **Plan the shelves.** Choose what goes in each place, make shelves longer, or rebuild them as furniture for one kind of goods.
- **Know your customers.** Eighty townspeople of seven classes shop for their own things and remember how you treat them. The finest goods sell only to those who can use them.
- **Listen to the town.** News, heard a day ahead, moves prices and crowds.
- **Plan for the seasons.** Each lasts ten days and changes prices, customers and the look of the street. The crier warns you two days before.
- **Earn stars.** Achievements give stars to spend on small perks, which you can take back.
- **Beat the rival.** A shop down the street undercuts you and takes your regulars. Read their prices, answer them, or buy them out. Three market stalls sell a bargain each day.
- **Sell at the night market.** Every seventh evening strangers fill the street. Rent a stall, choose 20 goods to bring and sell fast at higher prices, then try to beat your best night.
- **Choose your way.** Each debt milestone lets you keep one of two gifts, such as bulk contracts or fewer, richer customers. The other is gone for that game.
- **Try your luck.** Something in the cellar turns what you feed it into luck, a champion goes on missions with gear from your stock, and a notice board brings special orders, auctions and odd finds.
- **Pay off the debt.** Five payments open the last upgrades. After that you can play for as long as you like.

Sound effects have a volume setting. The only music is a lute player outside the shop, who can be turned off.

Everything you see is modelled and lit for this game: scanned skin and cloth, weathered timber, wet cobbles, fur, glass and firelight. High needs a real graphics card; without one the game starts on Low. It takes about 750 MB on disk and 2 to 3 GB of memory.

The original 2D game is on the `build-game` branch. The two keep separate saves.

## Install

- **Windows:** unzip the file and run `Shop Ledger.exe`. The app is not signed, so Windows may show a SmartScreen warning. Choose "More info", then "Run anyway".
- **Linux:** make the AppImage executable and run it. If it reports a sandbox error, start it with `--no-sandbox`.

The tests run on Linux, without a graphics card. The Windows version holds the same game file. Earlier versions have been played on Windows, but the tests have never run there, and 3.0.0 has not been tried there yet.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Walk |
| Mouse | Turn the camera |
| Shift | Run |
| E or click | Use what is marked, or strike while crafting |
| Q | Put down what you carry |
| X | Switch between two crates, once you have good boots |
| Tab | Open or close the ledger. Closing it, or any window, starts time again |
| 1 to 9, 0, -, =, [ | Switch pages while the ledger is open |
| Space | Stop or start time |
| 1, 2, 3 | Time at 1x, 2x or 4x while walking |
| F11 | Full screen |
| Esc | Free the mouse, or close a window |

The game saves itself at the end of each day and when you close it. It never connects to the internet.

If the game runs slowly, choose Medium or Low under Settings. Low also draws simpler goods. "Advanced stats", at the top of the ledger, shows more figures.

## Fonts

Almendra and Selawik, both under the SIL Open Font License. The licences are in `public/licenses` and ship with the game.

## Models and surfaces

Where the scans and base meshes come from is in [public/licenses/ASSETS.md](public/licenses/ASSETS.md). All of it is free for any use.

## Development

```bash
npm install
npx tsc --noEmit   # check types
npm start          # build and run
npm test           # simulation, movement and balance tests
npm run e2e        # tests in the real app, after npm run build
npx tsx src/bots/solo.ts   # how a solo player fares
npx tsx src/bots/crew.ts   # how shops run by helpers fare
npx tsx src/bots/fuzz.ts 0 6      # play six shops at random and list broken rules
npx tsx src/bots/talents.ts 920   # what each goblin talent earns in one shop
npx tsx src/bots/golems.ts middle 1 13          # what each golem earns
npx tsx src/bots/economy.ts full,casual 101 6 120   # whole games, start to finish
```

`src/sim` holds the rules (`shop.ts`, `world.ts` and `layout.ts` are the 3D shop), `src/three` draws the world from the models in `public/gfx`, which the scripts in `tools/gfx` make, `src/ui` is the interface (`style.css` places things, `tavern.css` says what they are made of) and `electron` the window and save files. [docs/HANDOFF.md](docs/HANDOFF.md) says how to test and package a version, and what is easy to break.
