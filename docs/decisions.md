# Decisions made while building

- Task 1: Ruling: ledger entries carry optional qty and cogs in Cause — profitBy in Task 11 needs cost of goods — low cost, extra fields
- Task 4: Ruling: a seller nobody haggles with moves on instead of the clerk buying — spec says ignored ones must not punish, and auto-buying unwanted goods would — cheap to change
- Task 4: Ruling: maxPrice is the customer's hidden limit; on the buying side it is the lowest price the seller accepts — one field keeps the plan's interface
- Task 5: Ruling: added buyFind {id} beside appraise {id} — appraising reveals the grade for a fee, buying is a separate choice, else there is no decision — one extra command
- Task 5: Ruling: low..high means profit against replacement cost for sales and against market value for purchases, for a sensible player who acts — the plan did not define the baseline — wording only
- Task 6: Ruling: gear slots are 1 weapon, 2 armor and 1 potion; potions are used up — the plan sets no limit and unlimited gear would make every mission certain — number change
- Task 7: Ruling: repairs are a gear fee after each mission, halved by the workshop — spec lists repairs as a cost and workshop job but nothing else in the design gets damaged — small feature gap
- Task 8: Ruling: 'idle' ignores every opportunity but still sets rules, buys upgrades and pays the debt once a day, as every bot does — spec compares active play with a well-configured idle shop, and this isolates the value of acting — a truly untouched shop earns less
- Task 8: Ruling: deals now draw on a pool that refills with time (s.dealPool); finishing deals quickly makes the next ones small, ignored deals are refunded — otherwise a paused player could farm endless full-size deals — players see smaller deals after a burst
- Task 8: Ruling: reaching a milestone also grants a trade contact — otherwise the range of goods depends only on missions and idle or deal-focused play stalls — number balance
- Task 10: Ruling: opportunities sit above the log in a left column with the management screens beside them, not above them — gives tables enough height at 1280x720 — layout only
- Task 11: Ruling: the Staff screen is called Shop and also holds upgrades, debt, loans and the workshop — the plan gave those commands no screen — layout only
- Task 10: Ruling: end-to-end tests run on Vitest with Playwright's Electron driver instead of the Playwright test runner — one test runner less — none
- Task 8: Ruling: reopened after seeing real screens: missions were won 60 of 60 and deals were tiny next to daily profit; difficulty now grows with champion level, deals are larger, and a mission success-rate check was added — targets unchanged
- Tasks 10-12: complete at f99d37d plus the spell-check commit; unit 77/77, e2e 19/19, packaged Linux playthrough 3/3. Task 12 Ruling: publish: [] because electron-builder crashed writing auto-update files, which an offline game does not need — none
- Final: Ruling: corrected haggle comparison revealed haggling by hand lost to clerks (-11055 median); rebalancing haggling, targets unchanged
- Task 8: Ruling: final balance run uses 500 fresh seeds per style, not 2000 — the longer run was stopped twice by later fixes and 500 already pins survival to under 1% and medians to a few percent — a very rare failure could go unseen

## Known small issues, not fixed

- Clicking tiny deals while paused still earns a little gold, under 1 per click.
- A finished craft waits when storage is full, without saying why.
- A fixed price cannot be seen or cleared while that item is out of stock.
- A save edited by hand into valid but nonsensical data may still crash after loading.
- The save list is read again on every redraw of the Settings screen.
- Missions expire without showing a deadline.
- Dismissing a clerk has no confirmation.
- Repaying a loan just before midnight and borrowing again avoids interest.
- Starting the game twice does not restore a minimized window.
- The "debt is gone" message does not pause time.
