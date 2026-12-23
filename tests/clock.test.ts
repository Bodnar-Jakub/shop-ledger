import { expect, test } from 'vitest'
import { ticksDue } from '../src/ui/clock'

test('one second gives 4, 8 and 16 ticks, and none when paused', () => {
  expect(([0, 1, 2, 4] as const).map(speed => ticksDue(1000, speed, 0).ticks)).toEqual([0, 4, 8, 16])
})

test('fractions carry over between frames', () => {
  let carry = 0, ticks = 0
  for (let i = 0; i < 600; i++) { const r = ticksDue(1000 / 60, 1, carry); carry = r.carry; ticks += r.ticks }
  expect(ticks).toBeGreaterThanOrEqual(39)
  expect(ticks).toBeLessThanOrEqual(40)
})

test('time does not leap forward after sleep, and never runs backward', () => {
  expect(ticksDue(8 * 3600_000, 4, 0).ticks).toBe(16)
  expect(ticksDue(-500, 4, 0.5)).toEqual({ ticks: 0, carry: 0.5 })
  expect(ticksDue(NaN, 1, 0)).toEqual({ ticks: 0, carry: 0 })
})
