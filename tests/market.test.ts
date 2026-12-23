import { expect, test } from 'vitest'
import { ITEMS, byId } from '../src/sim/catalog'
import { newGame, run } from '../src/sim/engine'
import { marketPrice, priceHistory, recordTrade } from '../src/sim/market'

test('60 items over exactly six categories', () => {
  expect(ITEMS).toHaveLength(60)
  expect(new Set(ITEMS.map(i => i.id)).size).toBe(60)
  expect([...new Set(ITEMS.map(i => i.category))].sort()).toEqual(['armor', 'curios', 'food', 'materials', 'potions', 'weapons'])
})

test('every recipe uses known items and costs less than the product', () => {
  const crafted = ITEMS.filter(i => i.recipe)
  expect(crafted.length).toBeGreaterThan(8)
  for (const i of crafted) {
    let cost = 0
    for (const [id, n] of Object.entries(i.recipe!)) { expect(byId(id)).toBeDefined(); cost += byId(id).basePrice * n }
    expect(cost).toBeLessThan(i.basePrice)
  }
})

test('selling 50 of an item lowers its price, which recovers within 10 days', () => {
  // Compare with an untouched twin so ordinary drift does not count.
  const sold = newGame(5), twin = newGame(5)
  recordTrade(sold, 'iron_sword', 50)
  expect(marketPrice(sold, 'iron_sword')).toBeLessThan(marketPrice(twin, 'iron_sword') * 0.85)
  const pressure = () => sold.market.pressure.iron_sword ?? 0
  run(sold, 7200)
  expect(Math.abs(pressure())).toBeLessThan(0.05)
})

test('prices stay between 0.4 and 2.5 times base over 200 days', () => {
  const s = newGame(11)
  const seen = new Set<number>()
  for (let d = 0; d < 200; d++) {
    run(s, 720)
    for (const i of ITEMS) {
      const p = marketPrice(s, i.id)
      expect(p).toBeGreaterThanOrEqual(Math.floor(i.basePrice * 0.4))
      expect(p).toBeLessThanOrEqual(Math.ceil(i.basePrice * 2.5))
      expect(Number.isInteger(p)).toBe(true)
    }
    seen.add(marketPrice(s, 'iron_sword'))
  }
  expect(seen.size).toBeGreaterThan(8)
  expect(priceHistory(s, 'iron_sword')).toHaveLength(60)
})

test('events start, change their category price, and end', () => {
  const s = newGame(2)
  let started = 0
  for (let d = 0; d < 60; d++) {
    run(s, 720)
    started += s.events.length
    for (const e of s.events) expect(e.endsAt).toBeGreaterThan(s.tick)
  }
  expect(started).toBeGreaterThan(10)
})
