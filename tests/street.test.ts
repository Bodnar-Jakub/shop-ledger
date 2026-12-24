import { expect, test } from 'vitest'
import { COOP, crateSpot, DOOR, FIRESIDE, GATE, OUTSIDE, type Point, type Rect } from '../src/sim/layout'
import { STREET_TALK } from '../src/sim/lines'
import { blocked, colliders } from '../src/sim/paths'
import { deserialize, serialize } from '../src/sim/save'
import { newShop } from '../src/sim/shop'
import { Hen } from '../src/three/creatures'
import { advance, along, CART, LANE, LENGTH, passing, RACE, ROUND } from '../src/three/lane'
import { surfaces } from '../src/three/models'
import { move } from '../src/three/move'

test('whoever walks the lane never jumps and turns the corners out of sight', () => {
  for (const east of [true, false]) {
    let was = along(LANE.near, east, 0).at
    for (let g = 0.1; g <= LENGTH; g += 0.1) { const { at } = along(LANE.near, east, g); expect(Math.hypot(at[0] - was[0], at[1] - was[1])).toBeLessThan(0.11); was = at }
    for (const g of [0, LENGTH]) expect(along(LANE.near, east, g).at[1]).toBeGreaterThan(LANE.far + 3)
  }
  // Those on foot leave room for the cart between them.
  expect(LANE.mid - LANE.near).toBeGreaterThan(0.7)
  expect(LANE.far - LANE.mid).toBeGreaterThan(0.7)
})
test('walkers wait behind whoever stops, and nobody is overtaken', () => {
  let gone = [0, 6, 14]
  for (let i = 0; i < 900; i++) {
    gone = advance(gone, [false, i < 600, false], 0.02)
    expect(gone[1] - gone[0]).toBeGreaterThan(1.69)
    if (i === 599) { expect(gone[1]).toBe(6); expect(gone[0]).toBeGreaterThan(4.2) }
  }
  expect(gone[1]).toBeCloseTo(12, 5)
  expect(gone[2]).toBeCloseTo(32, 5)
})
test('the cart and the runners are never on the lane together, and both get to its end', () => {
  let cart = 0, race = 0
  for (let t = 0; t < ROUND * 2; t += 0.1) { const p = passing(t); expect(p.cart !== null && p.race !== null, String(t)).toBe(false); cart = Math.max(cart, p.cart ?? 0); race = Math.max(race, p.race ?? 0) }
  expect(cart).toBeGreaterThan(LENGTH - CART)
  // The last of them starts a few metres behind the first.
  expect(race).toBeGreaterThan(LENGTH + 2 - RACE)
})
test('hens keep to their patch and run from people, however long they are chased', () => {
  const patch: Rect = { x0: 2.3, x1: 5.4, z0: -6.1, z1: -4.5 }, hen = new Hen(1, patch, surfaces(0.2)), at = hen.root.position
  let scares = 0
  for (let i = 0; i < 6000; i++) {
    if (hen.update(1 / 30, i % 300 < 100 ? [[at.x + 0.4, at.z + 0.2]] : [])) scares++
    expect(at.x).toBeGreaterThanOrEqual(patch.x0 - 1e-6); expect(at.x).toBeLessThanOrEqual(patch.x1 + 1e-6)
    expect(at.z).toBeGreaterThanOrEqual(patch.z0 - 1e-6); expect(at.z).toBeLessThanOrEqual(patch.z1 + 1e-6)
  }
  expect(scares).toBeGreaterThan(10)
  // Far fewer cries than frames.
  expect(scares).toBeLessThan(400)
})
test('the fireside and the hen house are solid, and stand in nobody\'s way', () => {
  const s = newShop(3), all = [FIRESIDE, COOP]
  expect(move([3, 9], 0, 3, colliders(s))[1]).toBeLessThan(FIRESIDE.z0)
  const ways: [Point, Point][] = [[OUTSIDE, DOOR], [DOOR, [11.9, 8.8]], [[6.6, -4.7], GATE], [[6.6, -4.7], [1.8, -6.5]], ...Array.from({ length: 18 }, (_, i): [Point, Point] => [[1.8, -6.5], crateSpot(i)])]
  for (const [a, b] of ways) expect(blocked(a, b, all, 0.3), `${a} to ${b}`).toBe(false)
})
test('goods left where something now stands are found beside it', () => {
  const s = newShop(3)
  s.world!.crates = ([[3, 10.9], [1.5, -4.6], [3, 9], [4, -8]] as Point[]).map(([x, z], i) => ({ id: `b${900 + i}`, item: 'bread', qty: 1, x, z }))
  const r = deserialize(serialize(s))
  if (!r.ok) throw new Error(r.error)
  const at = r.state.world!.crates.map(c => [c.x, c.z] as Point)
  for (const [x, z] of at) for (const q of [FIRESIDE, COOP]) expect(x > q.x0 - 0.2 && x < q.x1 + 0.2 && z > q.z0 - 0.2 && z < q.z1 + 0.2).toBe(false)
  expect(at.slice(2)).toEqual([[3, 9], [4, -8]])
})
test('everyone in the street has enough to say, and nothing to fill in', () => {
  for (const [k, lines] of Object.entries(STREET_TALK)) { expect(lines.length, k).toBeGreaterThan(3); for (const l of lines) { expect(l).not.toMatch(/[{}]/); expect(l.length, l).toBeLessThan(70) } }
})
