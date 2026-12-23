import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'

const seeds = Array.from({ length: 16 }, (_, i) => i + 50)
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const value = (g: ReturnType<typeof solo>) => g.s.ledger.reduce((a, e) => a + (e.cause.kind === 'upgrade' || e.cause.kind === 'debt' ? -e.amount : 0), g.s.gold)
const runs = (days: number, style?: Parameters<typeof solo>[2]) => seeds.map(i => solo(i, days, style))

test('doing nothing loses money, but leaves days to recover', () => {
  for (const g of runs(4, { haggles: true, idle: true })) { expect(g.s.campaign.mode).toBe('campaign'); expect(g.s.gold).toBeLessThan(g.s.startGold) }
  for (const g of runs(25, { haggles: true, idle: true })) expect(g.s.campaign.mode).toBe('bankrupt')
})
test('working the shop by hand survives and grows at a steady pace', () => {
  for (const g of runs(12)) expect(g.s.campaign.mode).toBe('campaign')
  const early = median(runs(5).map(g => g.s.upgrades.length))
  expect(early).toBeGreaterThanOrEqual(3)
  expect(early).toBeLessThanOrEqual(6)
  expect(median(runs(12).map(g => g.s.upgrades.length))).toBeGreaterThan(early)
})
test('haggling is worth a little, never essential', () => {
  const yes = median(runs(12).map(value)), no = median(runs(12, { haggles: false }).map(value))
  expect(yes).toBeGreaterThan(no)
  for (const g of runs(12, { haggles: false })) expect(g.s.campaign.mode).toBe('campaign')
})
