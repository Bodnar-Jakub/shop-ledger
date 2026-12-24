import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'
import { byId, CATEGORIES, isItem, ITEMS } from '../src/sim/catalog'
import { CLASSES, classOf, keenness, madeFor, ONLY, onlyFor, suits, TRADES } from '../src/sim/classes'
import { wantedCategory } from '../src/sim/customers'
import { FOLK } from '../src/sim/folk'
import { applyHaggle, startHaggle } from '../src/sim/haggle'
import { TRADE_TALK } from '../src/sim/lines'
import { profitBy } from '../src/sim/reports'
import { deserialize, serialize } from '../src/sim/save'
import { newShop, tickShop } from '../src/sim/shop'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'

/** A shop with these goods on its first shelf, stocked again whenever they run low, and nobody at the counter. */
function shelved(seed: number, items: string[], days: number, each: (s: GameState) => void): GameState {
  const s = newShop(seed), w = s.world!
  s.gold = 1e6
  for (let t = 0; t < days * 720; t++) {
    items.forEach((item, i) => { if (!w.shelves[0][i] || w.shelves[0][i]!.qty < 5) { const n = 5 - (w.shelves[0][i]?.qty ?? 0); addStock(s, item, n, 1); w.shelves[0][i] = { item, qty: 5 } } })
    tickShop(s)
    each(s)
  }
  return s
}

test('every game has the same number of each class, dealt to different people', () => {
  expect(CLASSES.reduce((a, c) => a + TRADES[c].people, 0)).toBe(FOLK.length)
  for (const seed of [1, 2, 900]) for (const c of CLASSES) expect(FOLK.filter(n => classOf({ seed }, n) === c).length, c).toBe(TRADES[c].people)
  expect(FOLK.some(n => classOf({ seed: 1 }, n) !== classOf({ seed: 2 }, n))).toBe(true)
  expect(classOf({ seed: 1 }, 'Nobody')).toBe('townsfolk')
})
test('the lists name real goods, and each class can use what it likes', () => {
  for (const c of CLASSES) {
    expect(Object.values(TRADES[c].wants).reduce((a, b) => a + b, 0), c).toBeCloseTo(1)
    expect(TRADE_TALK[c].length).toBeGreaterThan(2)
    for (const i of TRADES[c].likes) { expect(isItem(i), i).toBe(true); expect(suits(c, i), i).toBe(true) }
    for (const i of madeFor(c)) { expect(TRADES[c].wants[byId(i).category], i).toBeGreaterThan(0.03); expect(keenness(c, i)).toBeGreaterThan(keenness(c, 'coal')) }
  }
  for (const i of Object.keys(ONLY)) { expect(isItem(i), i).toBe(true); expect(byId(i).basePrice, i).toBeGreaterThanOrEqual(110) }
  for (const k of CATEGORIES) expect(ITEMS.filter(i => i.category === k && !ONLY[i.id]).length, k).toBeGreaterThan(4)
  expect([onlyFor('plate'), onlyFor('phoenix'), onlyFor('bread')]).toEqual(['Fighter only', 'Mage or Noble only', ''])
})
test('taken together, the town still asks for each kind of goods about as often as before', () => {
  const s = newShop(4), n = { food: 0, materials: 0, potions: 0, weapons: 0, armor: 0, curios: 0 }, old = { food: 0.27, materials: 0.16, potions: 0.2, weapons: 0.14, armor: 0.13, curios: 0.1 }
  for (const c of CLASSES) for (const k of CATEGORIES) n[k] += TRADES[c].wants[k] * TRADES[c].people / FOLK.length
  for (const k of CATEGORIES) expect(Math.abs(n[k] - old[k]), k).toBeLessThan(0.01)
  let blades = 0
  for (let i = 0; i < 3000; i++) if (wantedCategory(s, TRADES.fighter.wants) === 'weapons') blades++
  expect(blades / 3000).toBeCloseTo(0.36, 1)
})
test('nobody picks up goods made for another class, and some leave without', () => {
  const buyers = new Map<string, Set<string>>()
  let unfit = 0, seen = 0
  shelved(7, ['plate', 'steel_sword', 'phoenix', 'jade_mask', 'star_chart', 'dagger'], 12, x => {
    for (const c of x.world!.customers) if (c.item) (buyers.get(c.item) ?? buyers.set(c.item, new Set()).get(c.item)!).add(classOf(x, c.name))
    for (const l of x.log.slice(seen)) if (/found none for a/.test(l.text)) unfit++
    seen = x.log.length
  })
  for (const [item, who] of buyers) for (const c of who) expect(suits(c as never, item), `${c} took ${item}`).toBe(true)
  expect(buyers.get('plate')).toEqual(new Set(['fighter']))
  expect(buyers.get('dagger')!.size).toBeGreaterThan(1)
  expect(unfit).toBeGreaterThan(5)
})
test('people pick their favourites more often', () => {
  const took: Record<string, Record<string, number>> = {}, done = new Set<string>()
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) shelved(seed, ['iron_sword', 'short_bow', 'dagger', 'spear'], 12, s => {
    for (const c of s.world!.customers) if (c.item && !done.has(seed + c.id)) { done.add(seed + c.id); const k = classOf(s, c.name); (took[k] ??= {})[c.item] = (took[k][c.item] ?? 0) + 1 }
  })
  const share = (c: string, i: string) => (took[c][i] ?? 0) / Object.values(took[c]).reduce((a, b) => a + b, 0)
  expect(share('fighter', 'iron_sword')).toBeGreaterThan(share('ranger', 'iron_sword') * 1.5)
  expect(share('ranger', 'short_bow')).toBeGreaterThan(share('fighter', 'short_bow') * 1.5)
})
test('a gift in a haggle must be of use to them', () => {
  const s = newShop(1)
  addStock(s, 'plate', 2, 1); addStock(s, 'steel_helm', 1, 1); addStock(s, 'cap', 1, 1)
  const h = startHaggle(s, 'plate', 'sell', 'friendly')!
  h.buyer = 'mage'
  expect(applyHaggle(s, { type: 'haggleBundle', id: h.id, item: 'steel_helm' })).toMatchObject({ ok: false, error: 'They have no use for that. Fighter only.' })
  expect(applyHaggle(s, { type: 'haggleBundle', id: h.id, item: 'cap' }).ok).toBe(true)
})
test('sales remember who bought, and a save keeps the same people', () => {
  const { s } = solo(5, 10, { haggles: true, hires: true })
  const rows = profitBy(s, 'buyer', 10)
  expect(rows.filter(r => r.key).length).toBeGreaterThan(4)
  for (const e of s.ledger) if (e.cause.kind === 'sale' || e.cause.kind === 'haggle') expect(CLASSES).toContain(e.cause.buyer)
  const back = deserialize(serialize(s))
  expect(back.ok && FOLK.every(n => classOf(back.state, n) === classOf(s, n))).toBe(true)
})
