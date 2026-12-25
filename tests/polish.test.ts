import { expect, test } from 'vitest'
import { advice } from '../src/sim/advice'
import { BARRELS, GATE, HATCH, HATCH_SIDE, HERO_SPOTS, onGround, type Point, REST_SPOTS, TILL_SPOTS, FORGE_SPOT, BENCH_SPOT, RACK_SPOT, crateSpot, madeSpot, browseSpot } from '../src/sim/layout'
import { blocked, colliders, route, wallsOf } from '../src/sim/paths'
import { profitBy } from '../src/sim/reports'
import { deserialize, serialize } from '../src/sim/save'
import { ALL_UPGRADES, applyShop, newShop, SHOP_GOALS, type ShopCommand, tickShop } from '../src/sim/shop'
import { DAY } from '../src/sim/state'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { inStore, onShelves } from '../src/sim/world'
import { heard, listen } from '../src/ui/heard'

const w = (s: GameState) => s.world!
const run = (s: GameState, n: number) => { for (let i = 0; i < n; i++) tickShop(s) }
const ok = (s: GameState, c: ShopCommand) => expect(applyShop(s, c)).toEqual({ ok: true })
function shop(...ids: string[]): GameState { const s = newShop(7); s.gold = 50_000; s.shop.capacity = 400; for (const id of ids) ok(s, { type: 'upgrade', id }); return s }
const golem = (s: GameState) => { ok(s, { type: 'buildGolem', body: 'porter' }); return w(s).helpers.at(-1)! }
const goblin = (s: GameState) => { ok(s, { type: 'hire', id: w(s).candidates[0].id }); const h = w(s).helpers.at(-1)!; h.error = 0; return h }

test('a resting golem needs no coal', () => {
  const s = shop('nook', 'supplier1', 'workshop', 'golems'), g = golem(s)
  ok(s, { type: 'setJob', helper: g.id, job: 'rest' })
  addStock(s, 'coal', 5, 7)
  g.fuel = 0
  run(s, 300)
  expect([g.stopped, s.stock.coal.qty]).toEqual(['', 5])
})
test('a golem that walked off is not mended from afar', () => {
  const s = shop('nook', 'supplier1', 'workshop', 'golems', 'tools', 'beds'), g = golem(s), h = goblin(s)
  g.wear = 80
  Object.assign(h, { job: 'repair', task: { do: 'repair', helper: g.id }, until: s.tick, path: [[-9, -6]], t0: s.tick, t1: s.tick })
  Object.assign(g, { job: 'rest', task: null, path: [[4, -6]], until: s.tick + 3 })
  tickShop(s)
  expect(g.wear).toBeGreaterThan(70)
  run(s, 200)
  expect(g.wear).toBeLessThan(40)
})
test('goods you keep off the shelves are brought back from them', () => {
  const s = shop('nook'), h = goblin(s)
  w(s).crates = []
  addStock(s, 'iron', 6, 7)
  w(s).shelves[0][0] = { item: 'iron', qty: 6 }
  ok(s, { type: 'setHidden', item: 'iron', hidden: true })
  let saved = false
  for (let i = 0; i < 200; i++) { tickShop(s); if (h.task?.do === 'clear' && !saved) { saved = true; expect(deserialize(serialize(s)).ok).toBe(true) } }
  expect(saved).toBe(true)
  expect([onShelves(s, 'iron'), inStore(s, 'iron') + (s.stock.iron.reserved ?? 0)]).toEqual([0, 6])
})
test('a crate on the hatch in an older save is moved beside it', () => {
  const s = newShop(3)
  w(s).crates.push({ id: 'z', item: 'cap', qty: 2, x: -0.3, z: -8.1 })
  const r = deserialize(serialize(s))
  if (!r.ok) throw new Error(r.error)
  const c = r.state.world!.crates.find(x => x.id === 'z')!
  expect(HATCH_SIDE.some(([x, z]) => c.x === x && c.z === z)).toBe(true)
  expect(c.x > HATCH.x0 && c.x < HATCH.x1 && c.z > HATCH.z0 && c.z < HATCH.z1).toBe(false)
})
test('barrels are solid, but never stand in the way of anyone or anything', () => {
  const s = shop('supplier1', 'workshop', 'shelf2', 'shelf3', 'shelf4'), all = colliders(s)
  for (const b of BARRELS) expect(all.some(r => b[0] > r.x0 && b[0] < r.x1 && b[1] > r.z0 && b[1] < r.z1)).toBe(true)
  const spots: Point[] = [GATE, ...HERO_SPOTS, ...REST_SPOTS, ...TILL_SPOTS, FORGE_SPOT, BENCH_SPOT, RACK_SPOT, ...HATCH_SIDE, ...[0, 1, 2, 3].map(i => browseSpot(i, 0.6)), ...Array.from({ length: 18 }, (_, i) => crateSpot(i)), ...[0, 1, 2, 3, 4, 5].map(madeSpot)]
  const walls = wallsOf(s)
  for (const p of spots) {
    expect(onGround(p)).toBe(true)
    expect(all.some(r => p[0] > r.x0 && p[0] < r.x1 && p[1] > r.z0 && p[1] < r.z1), String(p)).toBe(false)
    for (const from of [TILL_SPOTS[0], REST_SPOTS[0], GATE]) route(s, from, p).forEach((q, i, path) => expect(blocked(i ? path[i - 1] : from, q, walls), `${from} to ${p}`).toBe(false))
  }
})
test('reports keep losses apart from what you sold, and remember who left', () => {
  const s = newShop(2)
  s.ledger = [
    { tick: 1, amount: 20, cause: { kind: 'sale', item: 'cap', note: 'You sold Cap', cogs: 5 } }, { tick: 1, amount: 0, cause: { kind: 'spoilage', item: 'bread', note: 'Bread spoiled', cogs: 9 } },
    { tick: 1, amount: 30, cause: { kind: 'sale', item: 'cap', clerk: 'gone', note: 'Old Tom sold Cap', cogs: 5 } },
  ]
  const rows = Object.fromEntries(profitBy(s, 'clerk', 1).map(r => [r.key, r.profit]))
  expect(rows).toEqual({ '': 15, other: -9, gone: 25 })
})
test('there is always a next step, and it can be taken', () => {
  const s = newShop(4)
  s.gold = 1e6
  const seen: string[] = []
  for (let i = 0; i < 80; i++) {
    const a = advice(s)
    if (!a) break
    seen.push(a.id)
    if (a.id === 'debt') ok(s, { type: 'payDebt', amount: a.cost })
    else ok(s, { type: 'upgrade', id: a.id })
  }
  expect(advice(s)).toBeNull()
  expect(s.campaign.mode).toBe('endless')
  expect(seen.filter(x => x !== 'debt').sort()).toEqual(ALL_UPGRADES.map(u => u.id).sort())
})
test('what happens in the shop can be heard, and nothing is heard twice', () => {
  const s = newShop(5), all = new Set<string>()
  s.gold = 5000
  let before = listen(s)
  const hear = () => { const now = listen(s), out = heard(before, now); before = now; return out }
  expect(hear()).toEqual([])
  ok(s, { type: 'upgrade', id: 'basket' })
  expect(hear()).toEqual(['build'])
  ok(s, { type: 'order', item: 'cap', qty: 2 })
  ok(s, { type: 'takeCrate', crate: w(s).crates[0].id })
  expect(hear()).toEqual(['lift'])
  ok(s, { type: 'shelve', shelf: 0 })
  expect(hear()).toEqual(['place'])
  ok(s, { type: 'payDebt', amount: SHOP_GOALS[0] })
  expect(hear()).toEqual(['milestone'])
  for (let i = 0; i < 4 * DAY; i++) { tickShop(s); if (!all.has('coins') && i % 3 === 0) applyShop(s, { type: 'serve' }); for (const h of s.haggles) applyShop(s, { type: 'haggleCounter', id: h.id, price: h.offer }); for (const x of hear()) all.add(x); expect(hear()).toEqual([]) }
  for (const x of ['coins', 'crate', 'grumble', 'night']) expect([...all], x).toContain(x)
})
test('goods that join a crate already standing in the yard are heard too', () => {
  const s = newShop(5)
  let heardIt = 0
  w(s).crates = []; w(s).shelves[0] = [null, null, null, null, null, null]
  ok(s, { type: 'order', item: 'cap', qty: 1 }); ok(s, { type: 'order', item: 'cap', qty: 1 })
  for (let i = 0; i < 250; i++) { const was = listen(s); tickShop(s); if (heard(was, listen(s)).includes('crate')) heardIt++ }
  expect(w(s).crates.map(c => c.qty)).toEqual([2])
  expect(heardIt).toBe(2)
})
