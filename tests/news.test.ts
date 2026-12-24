import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'
import { byId, CATEGORIES } from '../src/sim/catalog'
import { marketPrice, wholesalePrice } from '../src/sim/market'
import { coming, morning, NEWS, newsDaily, newsFacts, running } from '../src/sim/news'
import { listPrice } from '../src/sim/rules'
import { deserialize, serialize } from '../src/sim/save'
import { applyShop, newShop, tickShop, visitsPerDay } from '../src/sim/shop'
import { DAY, dayOf } from '../src/sim/state'
import { wantedCategory } from '../src/sim/customers'
import { GOSSIP } from '../src/sim/lines'
import type { GameState } from '../src/sim/types'

const during = (id: string, seed = 7): [GameState, GameState] => {
  const s = newShop(seed), calm = structuredClone(s)
  s.world!.town.now.push({ id, startsAt: 0, endsAt: 3 * DAY, sold: 0, earned: 0 })
  return [s, calm]
}

test('news is heard a day ahead, starts and ends at dawn, and never more than two at once', () => {
  let heard = 0, days = 0
  for (let seed = 0; seed < 8; seed++) {
    const s = newShop(seed)
    s.gold = 1e6
    const known = new Set<string>()
    while (s.tick < 60 * DAY) {
      tickShop(s)
      if (s.tick % DAY) continue
      days++
      const { now } = s.world!.town
      expect(now.length).toBeLessThanOrEqual(2)
      for (const n of now) {
        const key = `${n.id}${n.startsAt}`
        if (!known.has(key)) { known.add(key); heard++; expect(n.startsAt).toBe(s.tick + DAY); expect(dayOf(n.startsAt)).toBeGreaterThanOrEqual(NEWS[n.id].from); expect(morning(s).soon).toContain(n) }
        expect(n.endsAt % DAY).toBe(0)
        expect(n.endsAt).toBeGreaterThan(s.tick)
      }
      if (dayOf(s.tick) < 4) expect(running(s)).toEqual([])
    }
    expect(s.world!.town.past.length).toBeLessThanOrEqual(8)
  }
  // Something new every three days or so.
  expect(days / heard).toBeGreaterThan(2)
  expect(days / heard).toBeLessThan(4.5)
})
test('what happens in town depends on nothing you do', () => {
  const list = (gold: number) => { const s = newShop(9), out: string[] = []; s.gold = gold; for (let i = 0; i < 20 * DAY; i++) { tickShop(s); if (gold > 2e6 && i % 50 === 0) applyShop(s, { type: 'order', item: 'bread', qty: 1 }); if (s.tick % DAY === 0) out.push(...morning(s).soon.map(n => `${n.id}${n.startsAt}`)) } return out }
  expect(list(3e6)).toEqual(list(1e6))
})
test('a shortage raises prices, suppliers and waiting, and more people want the goods', () => {
  const [s, calm] = during('bridge')
  expect(marketPrice(s, 'iron') / marketPrice(calm, 'iron')).toBeGreaterThan(1.4)
  expect(wholesalePrice(s, 'iron') / marketPrice(s, 'iron')).toBeGreaterThan(wholesalePrice(calm, 'iron') / marketPrice(calm, 'iron'))
  expect(marketPrice(s, 'dagger')).toBe(marketPrice(calm, 'dagger'))
  for (const g of [s, calm]) applyShop(g, { type: 'order', item: 'twine', qty: 1 })
  expect(s.world!.deliveries[0].at).toBe(calm.world!.deliveries[0].at * 2)
  const share = (g: GameState) => { let n = 0; for (let i = 0; i < 4000; i++) if (wantedCategory(g) === 'materials') n++; return n / 4000 }
  expect(share(calm)).toBeCloseTo(0.16, 1)
  expect(share(s)).toBeGreaterThan(share(calm) * 1.25)
  s.tick = 3 * DAY
  expect(marketPrice(s, 'dagger')).toBeGreaterThan(0)
  expect(running(s)).toEqual([])
})
test('news about the whole town changes how many come and what they pay', () => {
  const [fair, calm] = during('fair'), [rain] = during('rain')
  expect(visitsPerDay(fair) / visitsPerDay(calm)).toBeCloseTo(1.4)
  expect(visitsPerDay(rain) / visitsPerDay(calm)).toBeCloseTo(0.7)
})
test('being ready for a shortage pays, and buying in a glut pays too', () => {
  for (const id of Object.keys(NEWS).filter(k => NEWS[k].price)) {
    const [s, calm] = during(id), item = { weapons: 'dagger', armor: 'cap', potions: 'salve', food: 'cheese', materials: 'herbs', curios: 'old_map' }[NEWS[id].goods[0]]!
    if (NEWS[id].price! > 1) expect(listPrice(s, item), id).toBeGreaterThan(wholesalePrice(calm, item) * 2)
    else expect(wholesalePrice(s, item), id).toBeLessThan(wholesalePrice(calm, item) * 0.75)
  }
})
test('sales are counted toward the news that touched them', () => {
  let counted = 0
  solo(3, 25, { haggles: true }, s => {
    for (const n of s.world!.town.past) if (morning(s).over.includes(n) && s.tick % DAY === 0) {
      const { goods } = NEWS[n.id]
      const sales = s.ledger.filter(e => ['sale', 'haggle', 'order', 'swing'].includes(e.cause.kind) && e.tick >= n.startsAt && e.tick < n.endsAt && (!goods.length || goods.includes(byId(e.cause.item!).category)))
      expect(n.earned).toBeLessThanOrEqual(sales.reduce((a, e) => a + e.amount, 0))
      expect(n.earned).toBeGreaterThanOrEqual(sales.filter(e => e.cause.kind !== 'order' && e.cause.kind !== 'swing').reduce((a, e) => a + e.amount, 0))
      counted++
    }
  })
  expect(counted).toBeGreaterThan(2)
})
test('nobody announces a rush for goods you cannot get', () => {
  for (let seed = 0; seed < 200; seed++) { const s = newShop(seed); s.tick = 10 * DAY; newsDaily(s, c => c === 'food'); for (const n of coming(s)) expect(NEWS[n.id].goods.every(g => g === 'food')).toBe(true) }
})
test('every piece of news is fully written', () => {
  for (const [id, k] of Object.entries(NEWS)) { expect(newsFacts(id).length, id).toBeGreaterThan(0); expect(GOSSIP[id]?.length, id).toBeGreaterThan(0); expect([k.name, k.rumour, k.text, k.tip].every(Boolean)).toBe(true) }
  for (const c of CATEGORIES) expect(Object.values(NEWS).filter(k => k.goods[0] === c && k.price).length).toBe(2)
})
test('an older save keeps its market event as town news, and damaged news is refused', () => {
  const s = newShop(4) as any
  s.tick = 5 * DAY + 100
  delete s.world.town; delete s.world.folk
  s.events = [{ id: 'e1', text: 'The bridge is out. Materials are scarce.', category: 'materials', multiplier: 1.4, endsAt: 7 * DAY + 300 }]
  const r = deserialize(serialize(s))
  if (!r.ok) throw new Error(r.error)
  expect(r.state.world!.town.now).toEqual([{ id: 'bridge', startsAt: s.tick, endsAt: 8 * DAY, sold: 0, earned: 0 }])
  expect(r.state.world!.folk).toEqual({})
  for (let i = 0; i < 2000; i++) tickShop(r.state)
  for (const bad of [null, [], {}, { now: [{ id: 'dragon', startsAt: 0, endsAt: 1, sold: 0, earned: 0 }], past: [] }, { now: [], past: [{ id: 'fair' }] }]) {
    const d = JSON.parse(serialize(newShop(4))); d.world.town = bad
    expect(deserialize(JSON.stringify(d)).ok, JSON.stringify(bad)).toBe(false)
  }
})
