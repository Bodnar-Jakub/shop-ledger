import { expect, test } from 'vitest'
import { ITEMS } from '../src/sim/catalog'
import { applyShop, newShop, sellsToYou, type ShopCommand, tickShop } from '../src/sim/shop'
import { type Helper, JOBS } from '../src/sim/helpers'
import { blocked, route, wallsOf } from '../src/sim/paths'
import type { Point } from '../src/sim/layout'
import { deserialize, serialize } from '../src/sim/save'
import { addStock, units } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { inStore, onShelves } from '../src/sim/world'

const w = (s: GameState) => s.world!
const run = (s: GameState, n: number, each?: () => void) => { for (let i = 0; i < n; i++) { tickShop(s); each?.() } }
const ok = (s: GameState, c: ShopCommand) => expect(applyShop(s, c)).toEqual({ ok: true })
const no = (s: GameState, c: ShopCommand) => { const before = JSON.stringify(s); expect(applyShop(s, c).ok, JSON.stringify(c)).toBe(false); expect(JSON.stringify(s)).toBe(before) }
function shop(seed: number, ...upgrades: string[]): GameState {
  const s = newShop(seed)
  s.gold = 50_000
  for (const id of upgrades) ok(s, { type: 'upgrade', id })
  return s
}
function goblin(s: GameState, job: Helper['job'], quirk = 'none'): Helper {
  ok(s, { type: 'hire', id: w(s).candidates[0].id })
  const h = w(s).helpers.at(-1)!
  h.quirk = quirk
  ok(s, { type: 'setJob', helper: h.id, job })
  return h
}
function golem(s: GameState, job: Helper['job']): Helper {
  ok(s, { type: 'buildGolem', body: 'porter' })
  const h = w(s).helpers.at(-1)!
  ok(s, { type: 'setJob', helper: h.id, job })
  return h
}
const check = (s: GameState) => { for (const i of ITEMS) expect(inStore(s, i.id), i.id).toBeGreaterThanOrEqual(0); for (const h of w(s).helpers) if (h.hands) expect(h.hands.qty).toBeGreaterThan(0) }
const ALL = ['nook', 'training', 'supplier1', 'beds', 'workshop', 'tools', 'golems', 'orderbook', 'overseer', 'loft']

test('routes go through doors, never through walls', () => {
  const places: Point[] = [[6.3, 0.6], [-4.3, -1.2], [-3, -2.3], [3.1, -2.3], [-3.4, -7.6], [3.5, -7.9], [-2, 9]]
  for (const open of [false, true]) {
    const s = shop(1, ...(open ? ['supplier1', 'workshop'] : [])), all = open ? [...places, [-9, -6] as Point] : places
    for (const a of all) for (const b of all) {
      const path = [a, ...route(s, a, b)]
      expect(path.at(-1)).toEqual(b)
      for (let i = 1; i < path.length; i++) expect(blocked(path[i - 1], path[i], wallsOf(s)), `${a} to ${b}`).toBe(false)
    }
  }
})
test('a new shop has no helpers, and each step has to be unlocked', () => {
  const s = newShop(1)
  s.gold = 9999
  expect(w(s).helpers).toEqual([])
  no(s, { type: 'hire', id: w(s).candidates[0].id })
  no(s, { type: 'buildGolem', body: 'porter' })
  no(s, { type: 'upgrade', id: 'training' })
  ok(s, { type: 'upgrade', id: 'nook' })
  const h = goblin(s, 'carry')
  no(s, { type: 'hire', id: w(s).candidates[0].id })
  for (const job of ['counter', 'craft', 'repair', 'any', 'dance'] as never[]) no(s, { type: 'setJob', helper: h.id, job })
})
test('a goblin empties the yard onto the shelf and into the storeroom', () => {
  const s = shop(2, 'nook')
  goblin(s, 'carry')
  const before = units(s)
  let most = 0
  run(s, 600, () => { check(s); most = Math.max(most, onShelves(s, 'bread') + onShelves(s, 'salve')) })
  expect(w(s).crates).toEqual([])
  expect(most).toBeGreaterThan(3)
  expect(units(s)).toBeLessThanOrEqual(before)
})
test('helpers never go for the same job', () => {
  const s = shop(3, 'nook', 'beds', 'loft')
  for (let i = 0; i < 4; i++) { if (!w(s).candidates.length) break; goblin(s, 'carry') }
  expect(w(s).helpers.length).toBeGreaterThan(2)
  run(s, 1500, () => {
    if (s.tick % 200 === 0) applyShop(s, { type: 'order', item: 'cheese', qty: 9 })
    const goals = w(s).helpers.map(h => h.task).filter(t => t?.do === 'take').map(t => (t as { crate: string }).crate)
    expect(new Set(goals).size).toBe(goals.length)
  })
})
test('goods kept off the shelves stay in the storeroom', () => {
  const s = shop(2, 'nook')
  ok(s, { type: 'setHidden', item: 'bread', hidden: true })
  goblin(s, 'carry')
  run(s, 700, () => expect(onShelves(s, 'bread')).toBe(0))
  expect(inStore(s, 'bread')).toBeGreaterThan(5)
})
test('goblins are paid each night, golems are not', () => {
  const s = shop(4, 'nook', 'beds', 'supplier1', 'workshop', 'golems')
  const g = goblin(s, 'rest')
  golem(s, 'rest')
  run(s, 721)
  expect(s.ledger.filter(e => e.cause.kind === 'wage').map(e => e.amount)).toEqual([-g.wage])
})
test('a golem needs coal, wears down, and is mended by hand', () => {
  const s = shop(5, 'nook', 'supplier1', 'workshop', 'golems')
  const g = golem(s, 'carry')
  g.fuel = 0
  run(s, 60)
  expect(g.stopped).toBe('coal')
  expect(sellsToYou(s, 'coal')).toBe(true)
  addStock(s, 'coal', 5, 4)
  run(s, 200)
  expect(g.stopped).toBe('')
  expect(g.wear).toBeGreaterThan(0)
  expect(s.stock.coal.qty).toBeLessThan(5)
  g.wear = 100
  run(s, 60)
  expect(g.stopped).toBe('worn')
  no(s, { type: 'mend', helper: g.id, skill: NaN })
  no(s, { type: 'mend', helper: g.id, skill: 2 })
  ok(s, { type: 'mend', helper: g.id, skill: 1 })
  expect(g.wear).toBe(0)
  no(s, { type: 'mend', helper: g.id, skill: 1 })
})
test('a golem that ran out can burn coal straight from the yard', () => {
  const s = shop(5, 'nook', 'supplier1', 'workshop', 'golems')
  const g = golem(s, 'carry')
  g.fuel = 0
  ok(s, { type: 'order', item: 'coal', qty: 3 })
  run(s, 250, () => check(s))
  expect(g.stopped).toBe('')
  expect(g.done).toBeGreaterThan(2)
})
test('coal is ordered before anything else can fill the shop', () => {
  const s = shop(5, 'nook', 'supplier1', 'workshop', 'golems', 'orderbook')
  s.shop.capacity = units(s) + 6
  ok(s, { type: 'setRestock', item: 'bread', target: 90, maxPrice: 20 }); ok(s, { type: 'setRestock', item: 'coal', target: 6, maxPrice: 20 })
  run(s, 60)
  expect(w(s).deliveries[0]).toMatchObject({ item: 'coal', qty: 6 })
})
test('materials for your craft list are kept off the shelves', () => {
  const s = shop(5, 'nook', 'supplier1', 'workshop')
  ok(s, { type: 'setCraft', item: 'antidote', target: 5 })
  addStock(s, 'herbs', 10, 2); addStock(s, 'twine', 10, 2)
  goblin(s, 'carry')
  run(s, 400, () => expect(onShelves(s, 'herbs')).toBe(0))
  expect(onShelves(s, 'twine')).toBeGreaterThan(0)
})
test('golems never make mistakes, goblins do', () => {
  const lost = (kind: 'goblin' | 'golem') => {
    const s = shop(6, 'nook', 'supplier1', 'workshop', 'golems')
    if (kind === 'goblin') goblin(s, 'carry').error = 0.2
    else golem(s, 'carry')
    run(s, 12_000, () => { if (s.tick % 150 === 0) { applyShop(s, { type: 'order', item: 'twine', qty: 8 }); applyShop(s, { type: 'order', item: 'coal', qty: 2 }) } if (s.tick % 900 === 0) for (const h of w(s).helpers) h.wear = 0 })
    return s.ledger.filter(e => e.cause.kind === 'broken').length
  }
  expect(lost('golem')).toBe(0)
  expect(lost('goblin')).toBeGreaterThan(0)
})
test('letting a helper go never loses what they carry', () => {
  const s = shop(7, 'nook')
  const g = goblin(s, 'carry')
  for (let i = 0; i < 500 && !g.hands; i++) tickShop(s)
  const { item, qty } = g.hands!, crates = w(s).crates.reduce((a, c) => a + (c.item === item ? c.qty : 0), 0)
  ok(s, { type: 'dismiss', helper: g.id })
  expect(w(s).helpers).toEqual([])
  expect(w(s).crates.reduce((a, c) => a + (c.item === item ? c.qty : 0), 0)).toBe(crates + qty)
  check(s)
})
test('a helper at the counter sells, and leaves hagglers to you until they are about to go', () => {
  const s = shop(8, 'nook', 'training')
  for (const id of ['bread', 'salve', 'dagger', 'cap']) { addStock(s, id, 10, 3); w(s).shelves[0][w(s).shelves[0].indexOf(null)] = { item: id, qty: 10 } }
  goblin(s, 'counter')
  let haggled = 0
  run(s, 2500, () => { check(s); const c = w(s).customers.find(x => x.haggles && x.place === 0 && x.state === 'queue'); if (c && w(s).helpers[0].task?.do === 'serve') { haggled++; expect(c.until - s.tick).toBeLessThan(60) } })
  expect(s.ledger.filter(e => e.cause.clerk).length).toBeGreaterThan(8)
  expect(haggled).toBeGreaterThan(0)
  expect(s.haggleResults.length).toBe(0)
})
test('the order book reorders by your rules and keeps gold for the bills', () => {
  const s = shop(9, 'nook', 'orderbook')
  ok(s, { type: 'setRestock', item: 'bread', target: 20, maxPrice: 10 })
  run(s, 130)
  expect(w(s).deliveries.reduce((a, d) => a + d.qty, 0) + s.stock.bread.qty).toBeGreaterThanOrEqual(19)
  const poor = shop(9, 'nook', 'orderbook')
  poor.gold = 25
  ok(poor, { type: 'setRestock', item: 'bread', target: 40, maxPrice: 10 })
  run(poor, 130)
  expect(poor.gold).toBeGreaterThanOrEqual(20)
})
test('crafting by hand uses materials, and good timing makes goods customers pay more for', () => {
  const s = shop(10, 'supplier1', 'workshop')
  no(s, { type: 'craft', item: 'dagger', skill: 1 })
  addStock(s, 'iron', 3, 7); addStock(s, 'leather', 3, 7)
  for (const skill of [NaN, -1, 1.1, '1', null] as never[]) no(s, { type: 'craft', item: 'dagger', skill })
  no(s, { type: 'craft', item: 'jade_mask', skill: 1 })
  const had = s.stock.dagger.qty
  ok(s, { type: 'craft', item: 'dagger', skill: 1 }); ok(s, { type: 'craft', item: 'dagger', skill: 0 })
  expect([s.stock.dagger.qty, s.stock.iron.qty, s.stock.leather.qty]).toEqual([had + 2, 1, 1])
  expect(w(s).fine.dagger).toHaveLength(1)
  check(s)
  const plain = newShop(10)
  no(plain, { type: 'craft', item: 'dagger', skill: 1 })
})
test('fine goods sell for more, once each', () => {
  const s = shop(11)
  addStock(s, 'dagger', 7, 5)
  w(s).shelves[0][0] = { item: 'dagger', qty: 10 }
  w(s).fine.dagger = [0.5, 0.5]
  const paid: number[] = []
  run(s, 9000, () => { const c = w(s).customers.find(x => x.place === 0 && x.state === 'queue'); if (c && !c.haggles) { paid.push(c.fine.length); applyShop(s, { type: 'serve' }) } })
  expect(paid.reduce((a, b) => a + b, 0) + (w(s).fine.dagger?.length ?? 0) + w(s).customers.reduce((a, c) => a + c.fine.length, 0)).toBeLessThanOrEqual(2)
  expect(paid.some(n => n > 0)).toBe(true)
})
test('helpers craft up to your target at plain quality, and mend golems', () => {
  const s = shop(12, 'nook', 'beds', 'loft', 'supplier1', 'workshop', 'tools', 'golems')
  addStock(s, 'herbs', 30, 2); addStock(s, 'glass', 10, 2); addStock(s, 'coal', 9, 4)
  ok(s, { type: 'setCraft', item: 'antidote', target: 4 })
  goblin(s, 'craft', 'none'); goblin(s, 'repair', 'none')
  const g = golem(s, 'rest')
  g.wear = 90
  run(s, 700, () => check(s))
  expect(s.stock.antidote?.qty).toBeGreaterThanOrEqual(3)
  expect(s.stock.antidote?.qty).toBeLessThanOrEqual(4)
  expect(w(s).fine.antidote ?? []).toEqual([])
  expect(g.wear).toBeLessThan(40)
})
test('with an overseer, helpers follow your order of importance', () => {
  const make = (first: 'carry' | 'counter') => {
    const s = shop(13, 'nook', 'training', 'supplier1', 'overseer')
    goblin(s, 'any', 'none')
    ok(s, { type: 'setPriorities', order: [first, ...JOBS.filter(j => j !== first)] })
    w(s).shelves[0][0] = null
    addStock(s, 'bread', 10, 3); w(s).shelves[0][0] = { item: 'bread', qty: 10 }
    for (let i = 0; i < 3000 && !w(s).customers.some(c => c.place === 0 && c.state === 'queue' && !c.haggles); i++) { w(s).helpers[0].task = null; w(s).helpers[0].until = s.tick + 5; tickShop(s) }
    w(s).helpers[0].until = 0
    run(s, 2)
    return w(s).helpers[0].task?.do
  }
  expect(make('counter')).toBe('serve')
  expect(make('carry')).not.toBe('serve')
  const s = shop(13, 'nook')
  for (const order of [[], ['carry'], ['carry', 'carry', 'craft', 'repair'], 'x'] as never[]) no(s, { type: 'setPriorities', order })
})
test('a save from part 1 loads and carries on', () => {
  const s = newShop(14)
  run(s, 1500)
  const old = JSON.parse(serialize(s))
  for (const k of ['helpers', 'candidates', 'slots', 'crafts', 'hidden', 'fine', 'priorities', 'leaveHaggles', 'speed']) delete old.world[k]
  for (const c of old.world.customers) delete c.fine
  const r = deserialize(JSON.stringify(old))
  if (!r.ok) throw new Error(r.error)
  r.state.gold = 9000
  ok(r.state, { type: 'upgrade', id: 'nook' })
  goblin(r.state, 'carry')
  run(r.state, 1500, () => check(r.state))
})
test('random play with a full crew keeps goods, books and saves right', () => {
  for (let seed = 0; seed < 8; seed++) {
    let s = shop(seed, ...ALL)
    let r = seed * 13 + 5
    const n = (k: number) => { r = (r * 1103515245 + 12345) & 0x7fffffff; return (r >> 8) % k }
    for (let t = 0; t < 5000; t++) {
      tickShop(s)
      if (t % 25 === 0) check(s)
      if (t % 700 === 0) {
        const copy = deserialize(serialize(s))
        if (!copy.ok) throw new Error(copy.error)
        const twin = copy.state
        run(twin, 40); const a = structuredClone(s); run(a, 40)
        expect(JSON.stringify(twin)).toBe(JSON.stringify(a))
        s = JSON.parse(serialize(s))
      }
      if (n(4)) continue
      const h = w(s).helpers[n(6)]?.id ?? 'x', item = ['bread', 'iron', 'leather', 'herbs', 'glass', 'coal', 'dagger', 'antidote'][n(8)]
      const all: ShopCommand[] = [
        { type: 'order', item, qty: n(12) }, { type: 'order', item, qty: n(12) }, { type: 'takeCrate', crate: w(s).crates[n(5)]?.id ?? 'x' }, { type: 'shelve', shelf: 0 }, { type: 'stow' }, { type: 'takeStore', item }, { type: 'serve' },
        { type: 'hire', id: w(s).candidates[0]?.id ?? 'x' }, { type: 'setJob', helper: h, job: ([...JOBS, 'any', 'rest'] as const)[n(6)] }, { type: 'craft', item: 'dagger', skill: n(11) / 10 }, { type: 'setCraft', item: 'antidote', target: n(8) },
        { type: 'mend', helper: h, skill: 1 }, { type: 'setHidden', item, hidden: !n(3) }, { type: 'setRestock', item, target: n(20), maxPrice: 50 }, { type: 'putDown', x: -9, z: -6 },
        ...(n(12) ? [] : [{ type: 'dismiss', helper: h } as const, { type: 'buildGolem', body: 'porter' } as const]),
      ]
      applyShop(s, all[n(all.length)])
    }
    check(s)
    expect(s.gold).toBe(s.startGold + 50_000 - s.startGold + s.ledger.reduce((a, e) => a + e.amount, 0) + s.totals.reduce((a, e) => a + e.amount, 0))
  }
})

// Found in review

test('a golem that stops puts its load down, so others can carry on', () => {
  for (const why of ['worn', 'coal'] as const) {
    const s = shop(20, 'nook', 'beds', 'supplier1', 'workshop', 'golems')
    const g = golem(s, 'carry')
    goblin(s, 'carry')
    w(s).shelves[0] = [null, null, null, null, null, null]; w(s).crates = []
    addStock(s, 'bread', 30, 3)
    g.hands = { item: 'bread', qty: 5 }; g.task = null; g.until = 0
    if (why === 'worn') g.wear = 100
    else g.fuel = 0
    run(s, 120, () => check(s))
    expect(g.stopped).toBe(why)
    expect(g.hands).toBeNull()
    expect(onShelves(s, 'bread')).toBeGreaterThan(0)
  }
})
test('hagglers pay helpers for fine work too', () => {
  const paid: number[] = []
  for (let seed = 0; seed < 25; seed++) {
    const s = shop(seed, 'nook', 'training')
    ok(s, { type: 'setLeaveHaggles', on: false })
    addStock(s, 'healing', 10, 5); w(s).shelves[0] = [{ item: 'healing', qty: 10 }, null, null, null, null, null]
    w(s).fine.healing = Array(10).fill(0.5)
    goblin(s, 'counter')
    const seen = new Set<string>()
    let market = 0
    run(s, 1400, () => { for (const c of w(s).customers) if (c.haggles && c.item === 'healing' && c.fine.length) { seen.add(c.name); market = c.unit / 1.5 } })
    for (const e of s.ledger) if (e.cause.clerk && e.cause.item === 'healing' && [...seen].length && market) paid.push(e.amount / e.cause.qty! / market)
  }
  expect(paid.length).toBeGreaterThan(10)
  expect(paid.sort((a, b) => a - b)[Math.floor(paid.length * 0.1)]).toBeGreaterThan(1.2)
})
test('materials are set aside while you craft', () => {
  const s = shop(21, 'nook', 'supplier1', 'workshop', 'tools')
  addStock(s, 'iron', 1, 7); addStock(s, 'leather', 1, 7)
  ok(s, { type: 'setCraft', item: 'dagger', target: 50 })
  goblin(s, 'craft')
  ok(s, { type: 'beginCraft', item: 'dagger' })
  no(s, { type: 'beginCraft', item: 'iron_sword' })
  run(s, 100, () => check(s))
  expect(s.stock.iron.qty).toBe(1)
  ok(s, { type: 'craft', item: 'dagger', skill: 1 })
  expect(s.stock.iron?.qty ?? 0).toBe(0)
  expect(w(s).making).toBeNull()
  addStock(s, 'iron', 1, 7); addStock(s, 'leather', 1, 7)
  ok(s, { type: 'beginCraft', item: 'dagger' }); ok(s, { type: 'giveUp' })
  expect([inStore(s, 'iron'), inStore(s, 'leather'), w(s).making]).toEqual([1, 1, null])
})
test('damaged helper data is refused, not opened', () => {
  const s = shop(22, 'nook', 'supplier1', 'workshop')
  goblin(s, 'carry')
  run(s, 30)
  expect(deserialize(serialize(s)).ok).toBe(true)
  const bad: ((x: any, h: any) => void)[] = [
    x => { x.helpers = null }, x => { x.helpers = 'x' }, x => { x.helpers = [null] }, x => { x.helpers = [{}] }, x => { x.crafts = null }, x => { x.fine = null }, x => { x.hidden = null },
    x => { x.crafts = { nonsense: 3 } }, x => { x.fine = { dagger: 3 } }, x => { x.priorities = ['carry'] }, x => { x.candidates = [{}] }, x => { x.making = 'nonsense' }, x => { x.slots = null },
    (_, h) => { delete h.path }, (_, h) => { h.path = [] }, (_, h) => { h.path = [[null, 1]] }, (_, h) => { h.hands = { item: 'nonsense', qty: 1 } }, (_, h) => { h.quirk = 'nonsense' }, (_, h) => { h.speed = null }, (_, h) => { h.job = 'dance' },
    (_, h) => { h.task = { do: 'shelve', shelf: 9 } }, (_, h) => { h.task = { do: 'craft', item: 'nonsense' } }, (_, h) => { h.task = { do: 'dance' } },
  ]
  for (const f of bad) {
    const d = JSON.parse(serialize(s))
    f(d.world, d.world.helpers[0])
    expect(deserialize(JSON.stringify(d)).ok, String(f)).toBe(false)
  }
})
