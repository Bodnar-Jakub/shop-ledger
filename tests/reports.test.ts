import { expect, test } from 'vitest'
import { BOTS } from '../src/bots/bots'
import { apply, newGame, tick } from '../src/sim/engine'
import { netByDay, profitBy, tradingProfit } from '../src/sim/reports'

const s = newGame(21)
for (let t = 0; t < 40 * 720 + 400; t++) { tick(s); if (s.tick % 10 === 0) for (const c of BOTS.careful(s)) apply(s, c) }

test.each(['item', 'category', 'clerk', 'hour'] as const)('profit by %s adds up to trading profit', key => {
  for (const days of [1, 7, 30]) {
    const rows = profitBy(s, key, days)
    expect(rows.length).toBeGreaterThan(1)
    expect(rows.reduce((a, r) => a + r.profit, 0)).toBeCloseTo(tradingProfit(s, days), 4)
    for (const r of rows) {
      expect(r.profit).toBeCloseTo(r.revenue - r.cost, 6)
      expect(r.entries.reduce((a, e) => a + e.amount - (e.cause.cogs ?? 0), 0)).toBeCloseTo(r.profit, 6)
    }
  }
})

test('rows are sorted by profit', () => {
  const p = profitBy(s, 'item', 7).map(r => r.profit)
  expect(p).toEqual([...p].sort((a, b) => b - a))
})

test('daily net covers every day, including rolled-up ones', () => {
  const days = netByDay(s)
  expect(days[0].day).toBe(1)
  expect(days).toHaveLength(41)
  expect(days.every(d => Number.isFinite(d.net))).toBe(true)
})
