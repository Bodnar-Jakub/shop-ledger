import { expect, test } from 'vitest'
import { g, o, typical } from '../src/bots/crew'
import { helperStats } from '../src/sim/helpers'

test('with two helpers and the order book the shop runs itself, and pays', () => {
  const alone = typical('small', []), crew = typical('small', [g('carry'), g('counter')])
  expect(alone.perDay).toBeLessThan(0)
  expect(crew.runs.filter(r => r.perDay > 20).length).toBeGreaterThanOrEqual(9)
})
test('a porter does the work of a goblin, no better than a little, and costs less a day', () => {
  const goblins = typical('big', [g('carry'), g('counter')]), golems = typical('big', [o('porter'), g('counter')])
  expect(golems.perDay / goblins.perDay).toBeGreaterThan(0.9)
  expect(golems.perDay / goblins.perDay).toBeLessThan(1.25)
  const cost = (x: typeof golems) => x.runs[0].s.world!.helpers.reduce((a, h) => a + helperStats(x.runs[0].s, h).cost, 0)
  expect(cost(golems)).toBeLessThan(cost(goblins))
})
test('your own work on top of a full crew earns clearly more', () => {
  const plan = [g('carry'), g('counter'), g('craft'), g('carry')]
  expect(typical('big', plan, 10, true, true).perDay).toBeGreaterThan(typical('big', plan, 10, true).perDay * 1.1)
})
