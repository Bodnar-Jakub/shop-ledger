import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'
import { byId, CATEGORIES, type Category } from '../src/sim/catalog'
import { effect } from '../src/sim/cellar'
import { wantedCategory } from '../src/sim/customers'
import { newGame } from '../src/sim/engine'
import { marketPrice, wholesalePrice } from '../src/sim/market'
import { morning } from '../src/sim/news'
import { deserialize, serialize } from '../src/sim/save'
import { calendar, SEASON_DAYS, SEASON_IDS, seasonFacts, type SeasonId, seasonNews, seasonOf, seasonOn, SEASONS } from '../src/sim/seasons'
import { applyShop, deliveryTime, newShop, tickShop, visitsPerDay } from '../src/sim/shop'
import { DAY, dayOf } from '../src/sim/state'
import { addStock, spoilDaily } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'

/** The same shop on the same clock, but with the season told to do nothing. */
function calm<T>(s: GameState, f: (s: GameState) => T): T {
  const id = seasonOf(s), was = SEASONS[id]
  SEASONS[id] = { name: was.name, text: was.text, ready: was.ready, tip: was.tip }
  try { return f(s) } finally { SEASONS[id] = was }
}
const into = (id: SeasonId, seed = 7) => { const s = newShop(seed); s.tick = (SEASON_IDS.indexOf(id) * SEASON_DAYS + 4) * DAY; return s }
const SAMPLE: Record<Category, string> = { weapons: 'war_axe', armor: 'leather_vest', potions: 'healing', food: 'feast_basket', materials: 'silk', curios: 'silver_ring' }

test('four seasons of ten days follow each other, from spring on day 1', () => {
  expect([1, 10, 11, 20, 21, 30, 31, 40, 41, 80, 81].map(seasonOn)).toEqual(['spring', 'spring', 'summer', 'summer', 'autumn', 'autumn', 'winter', 'winter', 'spring', 'winter', 'spring'])
  const s = newShop(1)
  expect(calendar(s)).toEqual({ id: 'spring', next: 'summer', left: 10, fresh: false })
  s.tick = 39 * DAY + 5
  expect(calendar(s)).toEqual({ id: 'winter', next: 'spring', left: 1, fresh: false })
  s.tick = 40 * DAY
  expect(calendar(s)).toEqual({ id: 'spring', next: 'summer', left: 10, fresh: true })
})
test('a season reaches prices and suppliers, for its own goods only', () => {
  for (const id of SEASON_IDS) for (const c of CATEGORIES) {
    const s = into(id), item = SAMPLE[c], price = SEASONS[id].price?.[c] ?? 1, supply = SEASONS[id].supply?.[c] ?? 1
    expect(byId(item).category).toBe(c)
    // Prices are whole numbers, so a cheap thing may be off by one.
    expect(Math.abs(marketPrice(s, item) - calm(s, x => marketPrice(x, item)) * price), `${id} ${c}`).toBeLessThanOrEqual(1.1)
    expect(Math.abs(wholesalePrice(s, item) - calm(s, x => wholesalePrice(x, item)) * price * supply), `${id} ${c}`).toBeLessThanOrEqual(1.7)
  }
})
test('more people come in for what the season asks for', () => {
  const share = (s: GameState, c: Category) => { s.rng = 5; let n = 0; for (let i = 0; i < 6000; i++) if (wantedCategory(s) === c) n++; return n / 6000 }
  for (const id of SEASON_IDS) for (const c of Object.keys(SEASONS[id].want!) as Category[]) {
    const s = into(id)
    expect(share(s, c), `${id} ${c}`).toBeGreaterThan(calm(s, x => share(x, c)) * 1.03)
  }
})
test('visits, delivery and pay follow the season, and multiply with the news', () => {
  for (const id of SEASON_IDS) {
    const s = into(id), { visits = 1, pay = 1, delivery = 1 } = SEASONS[id]
    const check = () => {
      expect(visitsPerDay(s) / calm(s, visitsPerDay)).toBeCloseTo(visits)
      expect(effect(s, 'pay') / calm(s, x => effect(x, 'pay'))).toBeCloseTo(pay)
      expect(deliveryTime(s) / calm(s, deliveryTime)).toBeCloseTo(delivery)
    }
    check()
    s.world!.town.now.push({ id: 'rain', startsAt: s.tick, endsAt: s.tick + DAY, sold: 0, earned: 0 })
    check()
  }
  const s = into('winter')
  s.gold = 500
  expect(applyShop(s, { type: 'order', item: 'twine', qty: 1 }).ok).toBe(true)
  expect(s.world!.deliveries[0].at - s.tick).toBe(140)
})
test('food spoils sooner in summer, and nothing else does', () => {
  // Eleven days old: cheese keeps 14 days, herbs 15.
  const left = (id: SeasonId) => {
    const s = into(id)
    s.stock = {}
    for (const i of ['cheese', 'herbs']) { addStock(s, i, 5, 1); s.stock[i].batches[0].tick -= 11 * DAY }
    spoilDaily(s)
    return Object.keys(s.stock)
  }
  expect(left('summer')).toEqual(['herbs'])
  for (const id of ['spring', 'autumn', 'winter'] as const) expect(left(id)).toEqual(['cheese', 'herbs'])
})
test('the shop is warned two days ahead and told on the first day', () => {
  const s = newShop(3), said: [number, string][] = []
  s.gold = 1e6
  while (s.tick < 42 * DAY) {
    const n = s.log.at(-1)
    tickShop(s)
    if (s.tick % DAY) continue
    const lines = s.log.slice(s.log.lastIndexOf(n!) + 1).map(l => l.text)
    for (const id of SEASON_IDS) for (const x of lines) if (x.startsWith(`${SEASONS[id].name} `)) said.push([dayOf(s.tick), x.split('. ')[0]])
    expect(seasonNews(s)).toBe({ 9: 'soon', 1: 'begun' }[dayOf(s.tick) % 10] ?? null)
  }
  expect(said).toEqual([[9, 'Summer starts in 2 days'], [11, 'Summer is here'], [19, 'Autumn starts in 2 days'], [21, 'Autumn is here'], [29, 'Winter starts in 2 days'], [31, 'Winter is here'], [39, 'Spring starts in 2 days'], [41, 'Spring is here']])
})
test('the town news is the same as it was before there were seasons', () => {
  const s = newShop(9), heard: string[] = []
  s.gold = 1e6
  for (let i = 0; i < 45 * DAY; i++) { tickShop(s); if (s.tick % DAY === 0) heard.push(...morning(s).soon.map(n => `${n.id}${dayOf(n.startsAt)}-${dayOf(n.endsAt)}`)) }
  expect(heard).toEqual(['bridge4-7', 'armory7-9', 'guild10-12', 'bandits13-15', 'fever16-19', 'fair20-22', 'convoy22-25', 'guild23-26', 'payday28-29', 'armory29-31', 'fair32-34', 'bandits34-37', 'smiths38-40', 'rain41-42', 'guild43-45', 'garrison44-46', 'bridge47-50'])
})
test('nothing about seasons is saved, and an old save opens in the right one', () => {
  const s = solo(5, 24, { haggles: true }).s, text = serialize(s)
  expect(text).not.toMatch(/season"/i)
  // Written by a version that knew no seasons, a save has the very same fields.
  const r = deserialize(text)
  if (!r.ok) throw new Error(r.error)
  expect(seasonOf(r.state)).toBe('autumn')
  expect(serialize(r.state)).toBe(text)
  for (let i = 0; i < 2 * DAY; i++) tickShop(r.state)
})
test('the shop without a street has no seasons', () => {
  const s = newGame(4)
  const price = marketPrice(s, 'healing')
  expect(calm(s, x => marketPrice(x, 'healing'))).toBe(price)
})
test('every season is fully written, and says what it changes', () => {
  for (const id of SEASON_IDS) {
    const x = SEASONS[id]
    expect([x.name, x.text, x.ready, x.tip].every(Boolean)).toBe(true)
    const parts = [x.price, x.want, x.supply].reduce((a, g) => a + Object.keys(g ?? {}).length, 0) + [x.visits, x.pay, x.delivery, x.keeps].filter(Boolean).length
    expect(seasonFacts(id)).toHaveLength(parts)
  }
  expect(seasonFacts('winter').map(f => f.text)).toEqual(['Customers −15%', 'Customers pay +6%', '1.35x as many want potions', '1.2x as many want food', 'Orders take 1.4x as long'])
})
