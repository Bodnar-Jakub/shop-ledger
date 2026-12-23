import { beforeAll, expect, test } from 'vitest'
import type { BotName } from '../src/bots/bots'
import { median, type Outcome, playAll } from '../src/bots/simulate'

const GAMES = 40
let out: Record<BotName, Outcome[]>
beforeAll(async () => { out = await playAll(['idle', 'careful', 'greedy', 'neverHaggles', 'missionFocused'], 1, GAMES, 130) }, 180_000)

const profit = (b: BotName, day = 60) => median(out[b].map(o => o.profit[day - 1]))
const share = (b: BotName, ok: (o: Outcome) => boolean) => out[b].filter(ok).length / GAMES

test('an idle shop with sensible rules survives', () => {
  expect(share('idle', o => o.profit.length >= 60)).toBeGreaterThanOrEqual(0.95)
  expect(profit('idle')).toBeGreaterThan(0)
})

test('active play earns 1.5 to 2.5 times an idle shop', () => {
  const ratio = profit('careful') / profit('idle')
  expect(ratio).toBeGreaterThanOrEqual(1.5)
  expect(ratio).toBeLessThanOrEqual(2.5)
})

test('haggling helps, but is at most 15% of the extra profit', () => {
  const extra = profit('careful', 130) - profit('idle', 130)
  const gain = median(out.careful.map(o => o.haggleGain))
  expect(gain).toBeGreaterThan(0)
  expect(gain / extra).toBeLessThanOrEqual(0.15)
})

test('never haggling still finishes the campaign', () => {
  expect(share('neverHaggles', o => o.finishedDay !== null)).toBeGreaterThanOrEqual(0.9)
})

test('no way of playing dominates', () => {
  const active = (['careful', 'greedy', 'neverHaggles', 'missionFocused'] as const).map(b => profit(b))
  expect(Math.max(...active) / median(active)).toBeLessThanOrEqual(1.4)
  expect(profit('missionFocused')).toBeGreaterThan(profit('idle'))
})

test('the campaign lasts 80 to 120 days, about 4 to 6 hours', () => {
  const day = median(out.careful.map(o => o.finishedDay ?? Infinity))
  expect(day).toBeGreaterThanOrEqual(80)
  expect(day).toBeLessThanOrEqual(120)
})

test('missions carry real risk', () => {
  for (const bot of ['careful', 'missionFocused'] as const) {
    const [won, sent] = out[bot].reduce(([a, b], o) => [a + o.missions[0], b + o.missions[1]], [0, 0])
    expect(won / sent, bot).toBeGreaterThan(0.6)
    expect(won / sent, bot).toBeLessThan(0.92)
  }
})
