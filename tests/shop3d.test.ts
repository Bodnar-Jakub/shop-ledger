import { expect, test } from 'vitest'
import { ITEMS } from '../src/sim/catalog'
import { deserialize, serialize } from '../src/sim/save'
import { marketPrice } from '../src/sim/market'
import { applyShop, newShop, takers, tickShop, willing } from '../src/sim/shop'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { SLOT_SIZE, SLOTS } from '../src/sim/stands'
import { inStore, type Customer } from '../src/sim/world'

const run = (s: GameState, n: number) => { for (let i = 0; i < n; i++) tickShop(s) }
const w = (s: GameState) => s.world!
/** Every owned unit is in exactly one place, and never fewer than zero are left for the storeroom. */
function check(s: GameState): void {
  for (const i of ITEMS) expect(inStore(s, i.id), i.id).toBeGreaterThanOrEqual(0)
  for (const c of w(s).crates) expect(c.qty).toBeGreaterThan(0)
  for (const shelf of w(s).shelves) for (const slot of shelf) if (slot) { expect(slot.qty).toBeGreaterThan(0); expect(slot.qty).toBeLessThanOrEqual(SLOT_SIZE) }
}
function stocked(seed: number): GameState {
  const s = newShop(seed)
  for (const id of ['bread', 'salve', 'dagger', 'cap', 'twine', 'cheese']) { addStock(s, id, 6, 3); w(s).shelves[0][w(s).shelves[0].indexOf(null)] = { item: id, qty: 6 } }
  return s
}
function untilQueue(s: GameState, ok: (c: Customer) => boolean = () => true): Customer {
  for (let i = 0; i < 5000; i++) { tickShop(s); const c = w(s).customers.find(x => x.state === 'queue' && x.place === 0); if (c && ok(c)) return c }
  throw new Error('nobody came')
}

test('a new shop starts alone, with one shelf and crates in the yard', () => {
  const s = newShop(1)
  expect(s.clerks).toEqual([])
  expect(w(s).shelves).toHaveLength(1)
  expect(w(s).shelves[0]).toEqual(Array(SLOTS).fill(null))
  expect(w(s).crates.length).toBeGreaterThanOrEqual(3)
  check(s)
})

test('same seed and commands give the same game, also through a save', () => {
  const a = stocked(3), b = stocked(3)
  run(a, 2000); run(b, 1000)
  const r = deserialize(serialize(b))
  if (!r.ok) throw new Error(r.error)
  run(r.state, 1000)
  expect(JSON.stringify(r.state)).toBe(JSON.stringify(a))
})

test('an order costs gold at once and arrives later as crates', () => {
  const s = newShop(2)
  const crates = w(s).crates.length, gold = s.gold
  expect(applyShop(s, { type: 'order', item: 'bread', qty: 15 }).ok).toBe(true)
  expect(s.gold).toBeLessThan(gold)
  expect(w(s).crates).toHaveLength(crates)
  run(s, 200)
  expect(w(s).crates.slice(crates).map(c => c.qty)).toEqual([10, 5])
  check(s)
})

test('bad orders are refused and change nothing', () => {
  const s = newShop(2), before = JSON.stringify(s)
  for (const qty of [NaN, 0, -1, 1.5, 1e9, '', null] as never[]) expect(applyShop(s, { type: 'order', item: 'bread', qty }).ok).toBe(false)
  expect(applyShop(s, { type: 'order', item: 'crown_shard', qty: 1 }).ok).toBe(false)
  expect(applyShop(s, { type: 'order', item: 'dagger', qty: 60 }).ok).toBe(false)
  expect(JSON.stringify(s)).toBe(before)
})

test('goods travel from crate to hands to shelf to storeroom without loss', () => {
  const s = newShop(4)
  const c = w(s).crates[0], { item, qty } = c, total = s.stock[item].qty
  expect(applyShop(s, { type: 'takeCrate', crate: c.id }).ok).toBe(true)
  expect(w(s).hands).toEqual({ item, qty })
  expect(applyShop(s, { type: 'takeCrate', crate: w(s).crates[0].id }).ok).toBe(false)
  expect(applyShop(s, { type: 'shelve', shelf: 0 }).ok).toBe(true)
  const placed = w(s).shelves[0].reduce((a, x) => a + (x?.qty ?? 0), 0)
  expect(placed + (w(s).hands?.qty ?? 0)).toBe(qty)
  if (w(s).hands) expect(applyShop(s, { type: 'stow' }).ok).toBe(true)
  expect(inStore(s, item)).toBe(qty - placed)
  expect(applyShop(s, { type: 'unshelve', shelf: 0, slot: 0 }).ok).toBe(true)
  expect(applyShop(s, { type: 'putDown', x: 1, z: 2 }).ok).toBe(true)
  expect(w(s).crates.at(-1)).toMatchObject({ x: 1, z: 2, item })
  expect(s.stock[item].qty).toBe(total)
  check(s)
})

test('a full shelf refuses more and keeps the goods in hand', () => {
  const s = newShop(5)
  for (let i = 0; i < SLOTS; i++) { addStock(s, 'glass', SLOT_SIZE, 1); w(s).shelves[0][i] = { item: 'glass', qty: SLOT_SIZE } }
  applyShop(s, { type: 'takeCrate', crate: w(s).crates[0].id })
  const held = { ...w(s).hands! }
  expect(applyShop(s, { type: 'shelve', shelf: 0 }).ok).toBe(false)
  expect(w(s).hands).toEqual(held)
})

test('empty shelves sell nothing, however much is in the storeroom', () => {
  const s = newShop(6)
  addStock(s, 'bread', 30, 2)
  run(s, 1400)
  expect(s.ledger.some(e => e.cause.kind === 'sale')).toBe(false)
  expect(s.lastStats.noStock).toBeGreaterThan(3)
})

test('an ordinary customer pays the price they saw', () => {
  const s = stocked(7)
  const c = untilQueue(s, x => !x.haggles)
  const gold = s.gold
  applyShop(s, { type: 'setPrice', item: c.item!, price: 999 })
  expect(applyShop(s, { type: 'serve' }).ok).toBe(true)
  expect(s.gold).toBe(gold + c.unit * c.qty)
  check(s)
})

test('some customers haggle at the counter, and the deal settles both ways', () => {
  for (const accept of [true, false]) {
    const s = stocked(8)
    const c = untilQueue(s, x => x.haggles)
    const { gold } = s, had = s.stock[c.item!].qty
    expect(applyShop(s, { type: 'serve' }).ok).toBe(true)
    const h = s.haggles[0]
    applyShop(s, accept ? { type: 'haggleCounter', id: h.id, price: h.offer } : { type: 'haggleRefuse', id: h.id })
    expect(s.gold).toBe(accept ? gold + h.offer : gold)
    expect(s.stock[c.item!]?.qty ?? 0).toBe(accept ? had - 1 : had)
    expect(c.state).toBe('leaving')
    run(s, 60)
    expect(w(s).customers).not.toContain(c)
    check(s)
  }
})

test('customers who wait too long put the goods back and leave, even mid-haggle', () => {
  for (const begin of [false, true]) {
    const s = stocked(9)
    const c = untilQueue(s, x => x.haggles)
    if (begin) applyShop(s, { type: 'serve' })
    const reputation = s.reputation
    run(s, 200)
    expect(['leaving', undefined]).toContain(w(s).customers.find(x => x.id === c.id)?.state)
    expect(s.haggles.some(h => h.customer === c.name && h.id === c.haggle)).toBe(false)
    expect(s.reputation).toBeLessThan(reputation)
    check(s)
  }
})

test('about 14 customers come on an early day, and the queue never overlaps', () => {
  let n = 0
  for (let seed = 0; seed < 20; seed++) {
    const s = stocked(seed)
    for (let i = 0; i < 720; i++) {
      tickShop(s)
      const places = w(s).customers.filter(c => c.state === 'queue' || c.state === 'toQueue').map(c => c.place)
      expect(new Set(places).size).toBe(places.length)
    }
    n += s.lastStats.visitors
  }
  expect(n / 20).toBeGreaterThan(10)
  expect(n / 20).toBeLessThan(18)
})

test('upgrades add shelves and carrying capacity', () => {
  const s = newShop(10)
  s.gold = 5000
  expect(applyShop(s, { type: 'upgrade', id: 'shelf2' }).ok).toBe(true)
  expect(w(s).shelves).toHaveLength(2)
  expect(applyShop(s, { type: 'upgrade', id: 'shelf2' }).ok).toBe(false)
  expect(applyShop(s, { type: 'upgrade', id: 'shelf4' }).ok).toBe(false)
  const carry = w(s).carry
  expect(applyShop(s, { type: 'upgrade', id: 'basket' }).ok).toBe(true)
  expect(w(s).carry).toBeGreaterThan(carry)
})

test('random play never loses goods or breaks the books', () => {
  for (let seed = 0; seed < 15; seed++) {
    const s = newShop(seed)
    let r = seed * 7 + 1
    const n = (k: number) => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r % k }
    for (let t = 0; t < 6000; t++) {
      tickShop(s)
      if (n(3)) continue
      const item = ['bread', 'salve', 'dagger', 'herbs', 'cap'][n(5)]
      const h = s.haggles[0]
      const all = [
        { type: 'order', item, qty: n(14) }, { type: 'takeCrate', crate: w(s).crates[0]?.id ?? 'x' }, { type: 'takeStore', item }, { type: 'stow' },
        { type: 'shelve', shelf: n(2) }, { type: 'unshelve', shelf: 0, slot: n(9) }, { type: 'putDown', x: 0, z: 0 }, { type: 'serve' }, { type: 'serve' },
        { type: 'upgrade', id: ['shelf2', 'basket', 'supplier1'][n(3)] }, { type: 'haggleBundle', id: h?.id ?? 'x', item }, { type: 'haggleQuality', id: h?.id ?? 'x' }, { type: 'haggleCounter', id: h?.id ?? 'x', price: 5 + n(90) },
      ] as const
      applyShop(s, all[n(all.length)])
      if (t % 20 === 0) check(s)
    }
    check(s)
    const sum = s.ledger.reduce((a, e) => a + e.amount, 0) + s.totals.reduce((a, e) => a + e.amount, 0)
    expect(s.gold).toBe(s.startGold + sum)
  }
})

test('orders of the same goods come one by one and share a crate until it is full', () => {
  const s = newShop(2), of = (id: string) => w(s).crates.filter(c => c.item === id).map(c => c.qty)
  const seen: number[][] = [], order = (item: string, qty: number) => expect(applyShop(s, { type: 'order', item, qty }).ok).toBe(true)
  order('twine', 1); order('twine', 1); order('twine', 1); order('herbs', 1)
  for (let i = 0; i < 250; i++) { tickShop(s); const now = of('twine'); if (JSON.stringify(now) !== JSON.stringify(seen.at(-1) ?? [])) seen.push(now) }
  expect(seen).toEqual([[1], [2], [3]])
  expect(of('herbs')).toEqual([1])
  order('twine', 9)
  run(s, 200)
  expect(of('twine')).toEqual([10, 2])
  // What you put down somewhere else stays as you left it.
  w(s).crates = w(s).crates.filter(c => c.item !== 'herbs'); w(s).crates.push({ id: 'z', item: 'herbs', qty: 1, x: 1, z: 2 })
  order('herbs', 1)
  run(s, 200)
  expect(of('herbs')).toEqual([1, 1])
  check(s)
})

test('the share who would pay a price is what customers really do', () => {
  for (const day of [1, 20]) {
    const s = newShop(5)
    s.tick = (day - 1) * 720
    const market = marketPrice(s, 'dagger')
    let last = 1
    for (const x of [0.9, 1.05, 1.15, 1.3]) {
      const price = Math.round(market * x), guess = takers(s, 'dagger', price)
      let yes = 0
      for (let i = 0; i < 5000; i++) if (price <= market * willing(s)) yes++
      expect(Math.abs(yes / 5000 - guess)).toBeLessThan(0.025)
      expect(guess).toBeLessThan(last)
      last = guess
    }
  }
})
