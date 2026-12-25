import { expect, test } from 'vitest'
import { type Run, run } from '../src/bots/economy'

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const play = (style: string, days: number, from = 300): Run[] => [0, 1, 2].map(i => run(style, from + i, days))

test('with perks and relics, a good player is not done too early and never runs dry', () => {
  const games = play('full', 100)
  for (const g of games) { expect(g.when.length).toBe(5); expect(g.bankrupt).toBe(false) }
  const day = (n: number) => median(games.map(g => g.when[n]))
  expect(day(0)).toBeLessThanOrEqual(26)
  expect(day(4)).toBeGreaterThanOrEqual(62)
  expect(day(4)).toBeLessThanOrEqual(92)
  // There is still something to buy when the debt is gone.
  for (const g of games) if (g.done !== null) expect(g.done).toBeGreaterThan(g.when[4] + 5)
}, 170_000)
test('someone slow, who takes every first offer, gets on as well', () => {
  for (const g of play('easy', 95)) { expect(g.bankrupt).toBe(false); expect(g.when.length).toBeGreaterThanOrEqual(2) }
}, 170_000)
