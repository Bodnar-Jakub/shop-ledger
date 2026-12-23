# Shop Ledger

A numbers-first fantasy shop tycoon. Clerks run the shop by rules you set. You chase the extra profit: lots, orders, price swings, unproven finds, haggles and champion missions. Pay off the inherited debt in five milestones, then keep playing for as long as you like.

## Install

- **Windows:** unzip `ShopLedger-1.0.0-win-x64.zip` and run `Shop Ledger.exe`. The app is not signed, so Windows may show a SmartScreen warning. Choose "More info", then "Run anyway".
- **macOS:** unzip the `arm64` file (Apple silicon) or the `x64` file (Intel) and move the app to Applications. The app is not signed. If macOS blocks it, open System Settings, Privacy & Security, and choose "Open Anyway". If it says the app is damaged, run these in Terminal: `xattr -cr "/Applications/Shop Ledger.app"` and then `codesign --force --deep --sign - "/Applications/Shop Ledger.app"`.
- **Linux:** make the AppImage executable and run it. If it reports a sandbox error, start it with `--no-sandbox`.

Only the Linux version has been run. The Windows and macOS versions were built from the same code but have not been tested.

## Controls

| Key | Action |
| --- | --- |
| Space | Pause or resume |
| `,` and `.` | Slower and faster |
| 1 to 7 | Switch screens |
| O | Open the next opportunity |
| Esc | Close the open opportunity |

Everything works while paused. The game saves itself at the end of each day and when you close it, and there are a backup of your previous autosave plus three save slots in Settings. It never connects to the internet.

## Development

```bash
npm install
npm start          # build and run
npm test           # simulation and balance tests
npm run e2e        # tests in the real app
npm run balance -- --games 200
npm run package    # Linux, Windows and macOS builds
```

`src/sim` holds the game rules, `src/ui` the interface, `electron` the window and save files, and `src/bots` the automated players used to check balance. The numbers to adjust are in `src/sim/tuning.ts`.
