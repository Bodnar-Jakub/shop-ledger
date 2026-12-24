# Shop Ledger

A dark little fantasy shop you run on foot, in third person. You inherited the shop and its debt, and nobody to help you: order goods, carry them in, fill the shelf, serve and haggle. Shelves can be planned place by place, made longer, and rebuilt as furniture for one kind of goods. Later, goblins and golems take over the jobs you hand them, and a workshop lets you craft fine goods yourself. Something in the cellar turns whatever you feed it into luck, a champion goes on missions with gear from your stock, and a notice board brings special orders, auctions and odd finds. News from town, heard a day ahead, moves prices and crowds, and the townspeople remember how you treat them. Fighters, rangers, mages, artisans, nobles, rogues and townsfolk each shop for their own things, and the finest goods sell only to those who can use them. Paying off the debt in five steps opens the last upgrades, and after that you can play for as long as you like. Sound effects have a volume setting; there is no music.

The original 2D game is on the `build-game` branch. The two keep separate saves.

## Install

- **Windows:** unzip the file and run `Shop Ledger.exe`. The app is not signed, so Windows may show a SmartScreen warning. Choose "More info", then "Run anyway".
- **Linux:** make the AppImage executable and run it. If it reports a sandbox error, start it with `--no-sandbox`.

It has been tested on Linux with software drawing only. The Windows version is built from the same code but has not been run.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Walk |
| Mouse | Turn the camera |
| Shift | Run |
| E or click | Use what is marked, or strike while crafting |
| Q | Put down what you carry |
| Tab | Open or close the ledger. Closing it, or any window, starts time again |
| 1 to 9, 0, - | Switch pages while the ledger is open |
| Space | Stop or start time |
| 1, 2, 3 | Time at 1x, 2x or 4x while walking |
| F11 | Full screen |
| Esc | Free the mouse, or close a window |

The game saves itself at the end of each day and when you close it. It never connects to the internet.

## Development

```bash
npm install
npm start          # build and run
npm test           # simulation, movement and balance tests
npm run e2e        # tests in the real app
npx tsx src/bots/solo.ts   # how a solo player fares
npx tsx src/bots/crew.ts   # how shops run by helpers fare
```

`src/sim` holds the rules (`shop.ts`, `world.ts` and `layout.ts` are the 3D shop), `src/three` draws the world, `src/ui` is the interface and `electron` the window and save files.
