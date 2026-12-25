import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'
import { byId, ITEMS } from '../src/sim/catalog'
import { NIGHT_SPOTS, nightRect, OUTSIDE, stallRect } from '../src/sim/layout'
import { ledgerSum } from '../src/sim/ledger'
import { marketPrice } from '../src/sim/market'
import { nextMarket, NIGHT, nightNews, nightPrice, nightRent, nightRoom, nightSpot, nightTakers, onStall, phase, sought, spare, waitingAt } from '../src/sim/night'
import { colliders } from '../src/sim/paths'
import { deserialize, serialize } from '../src/sim/save'
import { applyShop, newShop, tickShop } from '../src/sim/shop'
import { DAY } from '../src/sim/state'
import { addStock, units } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { inStore, onShelves } from '../src/sim/world'

const at = (s: GameState, tick: number) => { while (s.tick < tick) tickShop(s) }
/** The morning of the first market, with gold, room and goods of both wanted kinds. */
function ready(seed = 5, each = 10): { s: GameState; hot: string[] } {
  const s = newShop(seed)
  s.gold = 5000; s.shop.capacity = 300
  at(s, 6 * DAY + 60)
  const hot = sought(s, 7).map(c => ITEMS.filter(i => i.category === c && i.basePrice >= 10 && i.basePrice < 32)[0].id)
  for (const id of hot) addStock(s, id, each, byId(id).basePrice * 0.6)
  return { s, hot }
}
const send = (s: GameState, c: Parameters<typeof applyShop>[1]) => { const r = applyShop(s, c); expect(r).toEqual({ ok: true }) }

test('it comes every seventh evening and is announced the day before', () => {
  const s = newShop(3)
  expect(nextMarket(s)).toBe(7)
  expect(applyShop(s, { type: 'rentNight' }).ok).toBe(false)
  at(s, 5 * DAY)
  expect(nightNews(s)!.title).toMatch(/Tomorrow/)
  expect(s.log.some(l => /Night market tomorrow/.test(l.text))).toBe(true)
  at(s, 6 * DAY)
  expect([nightNews(s)!.title, phase(s)]).toEqual(['Night market tonight', 'before'])
  at(s, 6 * DAY + NIGHT.opens); expect(phase(s)).toBe('open')
  at(s, 6 * DAY + NIGHT.closes); expect([phase(s), nextMarket(s)]).toEqual(['over', 14])
  expect(applyShop(s, { type: 'rentNight' }).ok).toBe(false)
})

test('goods on the stall stay in stock but nothing else can use them, and come back', () => {
  const { s, hot: [a] } = ready(), before = units(s), shown = onShelves(s, a), had = inStore(s, a), all = spare(s, a)
  expect(applyShop(s, { type: 'stockNight', item: a, qty: 1 }).ok).toBe(false)
  const gold = s.gold
  send(s, { type: 'rentNight' })
  expect(gold - s.gold).toBe(nightRent(s))
  expect(applyShop(s, { type: 'rentNight' }).ok).toBe(false)
  send(s, { type: 'stockNight', item: a, qty: 6 })
  expect([units(s), spare(s, a), onShelves(s, a)]).toEqual([before, all - 6, shown])
  for (const qty of [0, -1, 1.5, 99, 'x' as never]) expect(applyShop(s, { type: 'stockNight', item: a, qty }).ok).toBe(false)
  expect(applyShop(s, { type: 'stockNight', item: 'nonsense', qty: 1 }).ok).toBe(false)
  send(s, { type: 'unstockNight', item: a })
  expect(inStore(s, a)).toBeGreaterThanOrEqual(had)
  expect(s.stock[a].reserved).toBe(0)
  for (const percent of [-1, 151, 2.5]) expect(applyShop(s, { type: 'setNightPrice', percent }).ok).toBe(false)
})

test('crates in the yard can be brought too, and well made pieces keep their worth', () => {
  const s = newShop(8)
  s.gold = 900
  at(s, 6 * DAY + 5)
  s.world!.crates = [{ id: 'b900', item: 'dagger', qty: 5, x: 2.4, z: -9 }]
  addStock(s, 'dagger', 5, 8)
  const inside = inStore(s, 'dagger')
  s.world!.fine.dagger = [0.2, 0.1]
  send(s, { type: 'rentNight' })
  send(s, { type: 'stockNight', item: 'dagger', qty: inside + 3 })
  expect(s.world!.crates[0].qty).toBe(2)
  expect(s.world!.night.stall!.goods[0].fine).toEqual([0.2, 0.1])
  send(s, { type: 'unstockNight', item: 'dagger' })
  expect(s.world!.fine.dagger).toEqual([0.2, 0.1])
})

test('an evening by hand: every number adds up, and the leftovers are yours again', () => {
  const { s, hot } = ready(5, 12), start = units(s)
  send(s, { type: 'rentNight' })
  for (const item of hot) send(s, { type: 'stockNight', item, qty: 10 })
  expect(applyShop(s, { type: 'stockNight', item: hot[0], qty: 1 }).ok).toBe(false)
  at(s, 6 * DAY + NIGHT.opens)
  while (phase(s) === 'open') {
    tickShop(s)
    const t = s.world!.night.stall
    if (!t) break
    for (const b of t.buyers.filter(x => x.state !== 'leaving')) expect(nightSpot(b.place)[1]).toBeLessThan(NIGHT_SPOTS[0][1])
    expect(new Set(t.buyers.filter(b => b.state !== 'leaving').map(b => b.place)).size).toBe(t.buyers.filter(b => b.state !== 'leaving').length)
    expect(nightRoom(s, t)).toBe(0)
    if (waitingAt(t).length) send(s, { type: 'sellNight' })
  }
  const r = s.world!.night.past[0], sold = r.sold.reduce((a, x) => a + x.qty, 0)
  expect(sold).toBeGreaterThan(8)
  expect(r.left + sold).toBe(20)
  expect(r.mine).toBeGreaterThan(r.theirs)
  expect(r.top).toBeGreaterThan(5)
  expect(r.profit).toBe(r.earned - r.cost - r.rent)
  expect(r.earned).toBe(s.ledger.filter(e => e.cause.kind === 'night').reduce((a, e) => a + e.amount, 0))
  expect(s.world!.night).toMatchObject({ stall: null, held: 1, best: { day: 7, profit: r.profit } })
  expect(units(s)).toBeLessThanOrEqual(start)
  for (const id of hot) expect(s.stock[id]?.reserved ?? 0).toBe(s.world!.customers.filter(c => c.item === id && c.place >= 0).reduce((a, c) => a + c.qty, 0))
  at(s, s.tick + 15)
  expect(s.world!.feats['core-street-1']).toBeDefined()
})

test('left alone the goblin sells, for less; a standing order does the rest too', () => {
  const nights = [true, false].map(mine => {
    let earned = 0, sold = 0
    for (const seed of [5, 6, 7, 8, 9]) {
      const { s } = ready(seed, 12)
      send(s, { type: 'setNightAuto', on: true })
      at(s, 6 * DAY + NIGHT.ready)
      expect(onStall(s.world!.night.stall!)).toBeGreaterThan(8)
      while (s.world!.night.stall) { tickShop(s); if (mine && waitingAt(s.world!.night.stall).length) send(s, { type: 'sellNight' }) }
      const r = s.world!.night.past[0]
      if (!mine) expect([r.mine, r.top]).toEqual([0, 0])
      earned += r.earned; sold += r.sold.reduce((a, x) => a + x.qty, 0)
    }
    return { earned, sold }
  })
  expect(nights[1].sold).toBeGreaterThan(40)
  expect(nights[0].earned).toBeGreaterThan(nights[1].earned * 1.05)
})

test('dearer sells less, and what the window says matches who buys', () => {
  const { s, hot: [a] } = ready()
  const share = (percent: number) => { send(s, { type: 'setNightPrice', percent }); return nightTakers(s, a) }
  const shares = [0, 20, 40, 60, 90].map(share)
  expect(shares).toEqual([...shares].sort((x, y) => y - x))
  expect(shares[0]).toBeGreaterThan(0.7); expect(shares[4]).toBeLessThan(0.05)
  expect(nightPrice(s, a)).toBe(Math.round(marketPrice(s, a) * 1.9))
  for (const percent of [35, 60]) {
    let asked = 0, took = 0
    for (let seed = 1; seed <= 40; seed++) {
      const { s, hot: [x] } = ready(seed, 1)
      send(s, { type: 'setNightPrice', percent }); send(s, { type: 'rentNight' }); send(s, { type: 'stockNight', item: x, qty: 1 })
      const t = s.world!.night.stall!, want = nightTakers(s, x)
      at(s, 6 * DAY + NIGHT.opens)
      while (s.world!.night.stall === t && !t.buyers.length && !t.sold.length) tickShop(s)
      const n = t.missed.dear + t.missed.poor + (t.buyers.length || t.sold.length ? 1 : 0)
      // The first taker ends the count, so this many tries should give about one.
      asked += n * want; took += t.buyers.length || t.sold.length ? 1 : 0
    }
    expect(took / asked).toBeGreaterThan(0.7); expect(took / asked).toBeLessThan(1.4)
  }
})

test('it has dice of its own: without a stall nothing else in the game changes', () => {
  const run = (rent: boolean) => { const s = newShop(12); s.gold = 900; at(s, 6 * DAY + 10); if (rent) send(s, { type: 'rentNight' }); at(s, 9 * DAY); return { rng: s.rng, visitors: s.lastStats, market: s.market.drift } }
  expect(run(true)).toEqual(run(false))
  expect(sought({ seed: 4 }, 7)).toEqual(sought({ seed: 4 }, 7))
  expect(new Set(Array.from({ length: 60 }, (_, i) => sought({ seed: i }, 7).join())).size).toBeGreaterThan(12)
  for (let i = 0; i < 60; i++) expect(new Set(sought({ seed: i }, 14)).size).toBe(2)
})

test('the stalls stand clear of the others, and only on market days', () => {
  const all = [...NIGHT_SPOTS.map((_, i) => nightRect(i)), ...[0, 1, 2].map(stallRect)].sort((a, b) => a.x0 - b.x0)
  for (let i = 1; i < all.length; i++) expect(all[i].x0 - all[i - 1].x1).toBeGreaterThan(0.6)
  const s = newShop(2), n = colliders(s).length
  s.tick = 6 * DAY
  expect(colliders(s).length).toBe(n + 3)
  expect(OUTSIDE[0]).toBeLessThan(0)
})

test('saves: an evening goes on exactly, older saves open, damaged ones are refused', () => {
  const { s, hot } = ready()
  send(s, { type: 'rentNight' })
  for (const item of hot) send(s, { type: 'stockNight', item, qty: 8 })
  at(s, 6 * DAY + NIGHT.opens + 40)
  expect(s.world!.night.stall!.buyers.length).toBeGreaterThan(0)
  const r = deserialize(serialize(s))
  if (!r.ok) throw new Error(r.error)
  at(s, 7 * DAY + 20); at(r.state, 7 * DAY + 20)
  expect(r.state).toEqual(s)
  const old = JSON.parse(serialize(s)); delete old.world.night
  const o = deserialize(JSON.stringify(old))
  if (!o.ok) throw new Error(o.error)
  expect(o.state.world!.night).toMatchObject({ stall: null, held: 0, best: null })
  at(o.state, 14 * DAY + 1)
  for (const bad of [null, 3, { ...s.world!.night, markup: 'x' }, { ...s.world!.night, past: [{}] }, { ...s.world!.night, stall: { day: 7 } }]) {
    const x = JSON.parse(serialize(s)); x.world.night = bad
    expect(deserialize(JSON.stringify(x)).ok).toBe(false)
  }
})

test('goods are never lost or made while the automated player keeps a stall', () => {
  const { s } = solo(6, 36, { haggles: true, hires: true, slow: 5, nights: 'hand' }, x => {
    if (x.tick % 30) return
    for (const i of ITEMS) { expect(inStore(x, i.id), i.id).toBeGreaterThanOrEqual(0); const q = x.stock[i.id]; if (q) expect(q.reserved).toBeLessThanOrEqual(q.qty) }
  })
  expect(s.world!.night.held).toBeGreaterThanOrEqual(4)
  expect(s.gold).toBe(s.startGold + ledgerSum(s))
})
