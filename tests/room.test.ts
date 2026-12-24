import { expect, test } from 'vitest'
import { CLASSES, classOf } from '../src/sim/classes'
import { FIRST_FOLK, FOLK, lookOf, NEWCOMER } from '../src/sim/folk'
import { BENCH_SPOT, browseSpot, crateSpot, FLOOR, INSIDE, type Point, QUEUE_PLACES, REST_SPOTS, SHELVES, shelfRect, START, TILL_SPOTS } from '../src/sim/layout'
import { blocked, colliders, route, wallsOf } from '../src/sim/paths'
import { deserialize, serialize } from '../src/sim/save'
import { applyShop, newShop, tickShop, whereIs } from '../src/sim/shop'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { heard, listen, SOUNDS } from '../src/ui/heard'

const full = (seed = 3) => { const s = newShop(seed); s.gold = 1e5; for (const id of ['shelf2', 'shelf3', 'shelf4', 'nook', 'supplier1', 'workshop']) expect(applyShop(s, { type: 'upgrade', id }).ok, id).toBe(true); return s }
const gap = (s: GameState, [x, z]: Point) => Math.min(...colliders(s).map(r => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1))))

test('the shop floor is half as large again, with room around everything', () => {
  expect((FLOOR.x1 - FLOOR.x0) * (FLOOR.z1 - FLOOR.z0)).toBeGreaterThan(12 * 9 * 1.5)
  const s = full()
  for (const p of [START, INSIDE, ...QUEUE_PLACES, ...TILL_SPOTS, ...SHELVES.flatMap((_, i) => [-0.8, 0, 0.8].map(k => browseSpot(i, k)))]) expect(gap(s, p), String(p)).toBeGreaterThan(0.3)
  // Two people pass between any two pieces of furniture.
  const things = SHELVES.map(shelfRect)
  things.forEach((a, i) => things.slice(i + 1).forEach(b => expect(Math.hypot(Math.max(a.x0 - b.x1, 0, b.x0 - a.x1), Math.max(a.z0 - b.z1, 0, b.z0 - a.z1))).toBeGreaterThan(1.1)))
})
test('customers and helpers walk around furniture, not through it', () => {
  const s = full(), all = colliders(s), shelves = SHELVES.map((_, i) => browseSpot(i, 0)), places: Point[] = [...shelves, TILL_SPOTS[0], REST_SPOTS[0], crateSpot(0), BENCH_SPOT]
  for (const a of places) for (const b of places) { const path = [a, ...route(s, a, b)]; for (let i = 1; i < path.length; i++) expect(blocked(path[i - 1], path[i], all), `${a} to ${b}`).toBe(false) }
  // Customers go straight between these.
  for (const a of shelves) for (const b of [INSIDE, ...shelves, ...QUEUE_PLACES]) expect(blocked(a, b, all), `${a} to ${b}`).toBe(false)
})
test('nobody is heard arriving, and the ledger has a sound of its own', () => {
  const s = newShop(5), out = new Set<string>()
  let came = 0
  for (let i = 0; i < 700; i++) { const was = listen(s), n = s.stats.visitors; tickShop(s); if (s.stats.visitors > n) { came++; for (const x of heard(was, listen(s))) out.add(x) } }
  expect(came).toBeGreaterThan(5)
  expect([...out].filter(x => !['coins', 'grumble', 'crate', 'breakage', 'notice'].includes(x))).toEqual([])
  expect(SOUNDS).not.toContain('bell')
  expect(SOUNDS).toContain('ledger')
})
test('there are eighty townspeople, and the first forty stay who they were', () => {
  expect([FOLK.length, FIRST_FOLK]).toEqual([80, 40])
  expect(FOLK[39]).toBe('Thaddeus')
  const s = newShop(5)
  for (const n of FOLK) expect(lookOf(s, n) >= NEWCOMER, n).toBe(FOLK.indexOf(n) >= FIRST_FOLK)
  // As 2.4.0 dealt them in game 5.
  expect(FOLK.slice(0, 40).map(n => CLASSES.indexOf(classOf(s, n))).join('')).toBe('0060350231220105126041134325100014604304')
})
test('a save from the smaller shop fits into the larger one', () => {
  const s = full(8), w = s.world!
  for (const i of [0, 1, 2, 3]) w.shelves[i] = w.shelves[i].map((_, k) => { const item = ['bread', 'cap', 'salve', 'iron', 'dagger', 'lucky_coin'][k]; addStock(s, item, 9, 5); return { item, qty: 9 } })
  for (let i = 0; i < 4000 && !(w.customers.some(c => c.place >= 0) && w.customers.some(c => c.state === 'arriving')); i++) tickShop(s)
  expect(w.customers.length).toBeGreaterThan(1)
  // In the storeroom, by the old counter, where a shelf now stands, in the old doorway, and outside.
  w.crates = ([[-3, -6], [1.5, 1], [3.3, 1], [-5.5, 3], [-2, 5], [-2, 5.4], [5.6, 4.6]] as Point[]).map(([x, z], i) => ({ id: `b${900 + i}`, item: 'bread', qty: 1, x, z }))
  const old = JSON.parse(serialize(s))
  delete old.world.plan
  for (const c of old.world.customers) c.path = [[1.75, 0.4]]
  const r = deserialize(JSON.stringify(old))
  if (!r.ok) throw new Error(r.error)
  const n = r.state.world!, all = colliders(r.state)
  expect([n.crates[0].x, n.crates[0].z]).toEqual([-3, -6])
  for (const c of n.crates) expect(all.some(q => c.x > q.x0 - 0.3 && c.x < q.x1 + 0.3 && c.z > q.z0 - 0.3 && c.z < q.z1 + 0.3), `${c.id} ${c.x},${c.z}`).toBe(false)
  for (const c of n.crates.slice(0, 5)) expect(c.z).toBeLessThan(FLOOR.z1)
  for (const c of n.customers) { const p = whereIs(c, r.state.tick); expect(gap(r.state, [p.x, p.z])).toBeGreaterThan(0.25); if (c.place >= 0) expect([p.x, p.z]).toEqual(QUEUE_PLACES[c.place]) }
  // Only once: what is put down afterwards stays.
  const again = deserialize(serialize(r.state))
  expect(again.ok && again.state.world!.crates).toEqual(n.crates)
  for (let i = 0; i < 1500; i++) tickShop(r.state)
  expect(wallsOf(r.state).length).toBeGreaterThan(5)
})
