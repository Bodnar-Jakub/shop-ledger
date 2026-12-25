import { expect, test } from 'vitest'
import { crateSpot, GATE, HATCH, HATCH_SIDE, HERO_SPOTS, INSIDE, RACK_SPOT, REST_SPOTS, SHELVES, START, TILL_SPOTS, type Point, WALLS } from '../src/sim/layout'
import { byId } from '../src/sim/catalog'
import { applyShop, newShop, tickShop } from '../src/sim/shop'
import { cameraRoom, cameraSide, cameraSpot, colliders, move } from '../src/three/move'
import { bestTarget, targets } from '../src/three/targets'
import { suggested } from '../src/sim/shop'
import { blocked, route, wallsOf } from '../src/sim/paths'

const step = (p: Point, dx: number, dz: number, n: number, s = newShop(1)): Point => { const c = colliders(s); for (let i = 0; i < n; i++) p = move(p, dx, dz, c); return p }
const hits = (p: Point, s = newShop(1)) => colliders(s).some(r => p[0] > r.x0 - 0.29 && p[0] < r.x1 + 0.29 && p[1] > r.z0 - 0.29 && p[1] < r.z1 + 0.29)

test('walls stop you and you slide along them', () => {
  const p = step([7.5, 1], 0.1, 0.02, 100)
  expect(p[0]).toBeLessThan(9)
  expect(p[1]).toBeGreaterThan(2)
})
test('a slow frame cannot push you through a wall', () => {
  const p = move([7.5, 3], 40, 0, colliders(newShop(1)))
  expect(p[0]).toBeLessThan(9)
})
test('every place you need can be reached on foot', () => {
  const s = newShop(1), c = colliders(s), key = (x: number, z: number) => `${x},${z}`
  const seen = new Set([key(...START.map(v => Math.round(v * 4)) as Point)]), todo = [START.map(v => Math.round(v * 4) / 4) as Point]
  while (todo.length) {
    const p = todo.pop()!
    for (const [dx, dz] of [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]]) {
      const q: Point = [p[0] + dx, p[1] + dz], k = key(q[0] * 4, q[1] * 4)
      if (seen.has(k) || hits(q, s)) continue
      expect(move(p, dx, dz, c)[0]).toBeCloseTo(q[0])
      seen.add(k); todo.push(q)
    }
  }
  for (const [x, z] of [INSIDE, [-3.5, -7.5], [4, -7], [-2, 9], [-4.25, -1.5]]) expect(seen.has(key(x * 4, z * 4)), `${x},${z}`).toBe(true)
  expect(seen.size).toBeLessThan(8000)
})
test('starting inside something frees you', () => {
  const s = newShop(1)
  for (const p of [[5, 0.9], [SHELVES[0].x, SHELVES[0].z], [9, 0], [-6, 7]] as Point[]) {
    const q = step(p, 0.001, 0.001, 30, s)
    expect(hits(q, s), String(p)).toBe(false)
    expect(Math.hypot(q[0] - p[0], q[1] - p[1])).toBeLessThan(2)
  }
})
test('random walking never leaves the grounds', () => {
  let p: Point = START, r = 5
  const c = colliders(newShop(1)), n = () => { r = (r * 1103515245 + 12345) & 0x7fffffff; return (r / 0x7fffffff) * 2 - 1 }
  for (let i = 0; i < 3000; i++) {
    const a = n(), b = n()
    for (let k = 0; k < 15; k++) p = move(p, a * 0.6, b * 0.6, c)
    // East of the house only the market is open, with its fences set back a little.
    expect(p[0]).toBeGreaterThan(-9)
    expect(p[0]).toBeLessThan(p[1] > 5 ? 29.5 : 9)
    expect(p[1]).toBeGreaterThan(-10)
    expect(p[1]).toBeLessThan(11.5)
  }
})
test('the camera stays on your side of a wall', () => {
  expect(cameraRoom([7, 3], [1, 0], 4)).toBeLessThan(2)
  expect(cameraRoom([0, 1], [0, 1], 3)).toBeCloseTo(3)
})
test('E acts on what you face, and says what it will do', () => {
  const s = newShop(3)
  const crate = s.world!.crates[0]
  const near = bestTarget(targets(s), [crate.x, crate.z + 1], [0, -1])
  expect(near?.act).toEqual({ type: 'takeCrate', crate: crate.id })
  expect(near?.label).toMatch(/^Take .* x\d+/)
  applyShop(s, near!.act as never)
  const shelf = bestTarget(targets(s), [-4.2, SHELVES[0].z], [-1, 0])
  expect(shelf?.act).toEqual({ type: 'shelve', shelf: 0 })
  expect(bestTarget(targets(s), [0, 1], [0, 1])).toBeNull()
})
test('the counter offers service only from behind it, when someone waits', () => {
  const s = newShop(8)
  applyShop(s, { type: 'takeCrate', crate: s.world!.crates[0].id }); applyShop(s, { type: 'shelve', shelf: 0 })
  expect(bestTarget(targets(s), START, [-1, 0])).toBeNull()
  for (let i = 0; i < 5000 && !targets(s).some(t => t.id === 'counter'); i++) tickShop(s)
  expect(bestTarget(targets(s), START, [-1, 0])?.act).toEqual({ type: 'serve' })
  expect(bestTarget(targets(s), [3.6, 0.9], [1, 0])?.id).not.toBe('counter')
})
test('the camera is never in a wall, and no wall stands between it and you', () => {
  const c = colliders(newShop(1)), inWall = (x: number, z: number) => WALLS.some(r => x > r.x0 - 0.05 && x < r.x1 + 0.05 && z > r.z0 - 0.05 && z < r.z1 + 0.05)
  let bad = 0, n = 0
  for (let x = -5.6; x < 8.6; x += 0.35) for (let z = -9.6; z < 11; z += 0.35) {
    if (hits([x, z])) continue
    const p = move([x, z], 0, 0, c)
    for (let a = 0; a < 12; a++) {
      const yaw = (a * Math.PI) / 6, side = cameraSide(p, yaw), q = cameraSpot(p, yaw, side, 3.4)
      n++
      for (let k = 1; k <= 24; k++) if (inWall(p[0] + ((q[0] - p[0]) * k) / 24, p[1] + ((q[1] - p[1]) * k) / 24)) { bad++; break }
    }
  }
  expect(n).toBeGreaterThan(5000)
  expect(bad / n).toBeLessThan(0.008)
})
test('shelves cannot be used through a wall', () => {
  const s = newShop(1)
  s.gold = 9999
  for (const id of ['shelf2', 'shelf3', 'shelf4']) applyShop(s, { type: 'upgrade', id })
  applyShop(s, { type: 'takeCrate', crate: s.world!.crates[0].id })
  for (const p of [[3.1, -4.5], [-3, -4.5]] as Point[]) expect(bestTarget(targets(s), p, [0, 1])?.id ?? '').not.toMatch(/^shelf/)
  for (const p of [[3.1, -2.6], [-3, -2.6]] as Point[]) expect(bestTarget(targets(s), p, [0, -1])?.id).toMatch(/^shelf/)
})

// Found in review

test('a worn golem at the till never takes E from a waiting customer', () => {
  const s = newShop(3)
  s.gold = 9999
  for (const id of ['nook', 'supplier1', 'workshop', 'golems']) applyShop(s, { type: 'upgrade', id })
  applyShop(s, { type: 'buildGolem', body: 'porter' })
  for (let i = 0; i < 5000 && !targets(s).some(t => t.id === 'counter'); i++) tickShop(s)
  const g = s.world!.helpers[0]
  Object.assign(g, { wear: 60, path: [[5.9, 0]], t0: s.tick, t1: s.tick })
  expect(targets(s).some(t => t.id === g.id)).toBe(true)
  for (let z = -0.4; z < 2; z += 0.2) expect(bestTarget(targets(s), [6.3, z], [-1, 0])?.id, `z ${z}`).toBe('counter')
  s.world!.customers = []
  expect(bestTarget(targets(s), [6.3, 0], [-1, 0])?.id).toBe(g.id)
})
test('things can be reached through the open workshop doorway', () => {
  const s = newShop(3)
  s.gold = 9999
  s.world!.crates = [{ id: 'b99', item: 'bread', qty: 1, x: -6.9, z: -6.4 }]
  const look = () => bestTarget(targets(s), [-5.8, -6.4], [-1, 0], wallsOf(s))?.id
  expect(look()).not.toBe('b99')
  for (const id of ['supplier1', 'workshop']) applyShop(s, { type: 'upgrade', id })
  expect(look()).toBe('b99')
})
test('the suggested price is always above what they already offer, and counts what was added', () => {
  const s = newShop(3)
  for (const offer of [1, 9, 20, 48, 300]) expect(suggested(s, { item: 'healing', offer }, 0)).toBeGreaterThan(offer)
  expect(suggested(s, { item: 'healing', offer: 48 }, 0.5)).toBeGreaterThan(48)
  expect(suggested(s, { item: 'healing', offer: 20 }, 0)).toBeLessThan(38)
  expect(suggested(s, { item: 'healing', offer: 20, bundle: 'bread' }, 0)).toBeGreaterThan(suggested(s, { item: 'healing', offer: 20 }, 0))
})

test('the hatch, the notice board and a waiting champion can be used', () => {
  const s = newShop(3), w = s.world!, find = (at: Point, dir: Point) => bestTarget(targets(s), at, dir, wallsOf(s))
  w.crates = []
  const hatch = () => find([-0.3, -6.9], [0, -1])
  expect(hatch()).toBeNull()
  s.tick = 3 * 720
  expect(hatch()?.act).toEqual({ type: 'open', what: 'cellar' })
  w.hands = { item: 'cap', qty: 2 }
  expect(hatch()).toMatchObject({ label: `Feed ${byId('cap').name} to whatever is down there`, act: { type: 'feed' } })
  w.cellar.eaten = 9
  expect(hatch()?.act).toEqual({ type: 'open', what: 'cellar' })
  w.hands = null
  expect(find([-4.3, 5.9], [0, 1])).toBeNull()
  s.gold = 9999
  applyShop(s, { type: 'upgrade', id: 'board' }); applyShop(s, { type: 'upgrade', id: 'champion' })
  expect(find([-4.3, 5.9], [0, 1])?.act).toEqual({ type: 'open', what: 'deals' })
  expect(find([-5.3, 5.2], [0, 1])?.act).toEqual({ type: 'open', what: 'champion', champion: s.champions[0].id })
  s.champions[0].status = 'away'
  expect(find([-5.3, 5.2], [0, 1])?.id).not.toBe(s.champions[0].id)
})
test('nobody walks across the hatch, and its gifts can be reached', () => {
  const s = newShop(3), all = colliders(s)
  const hits = (from: Point, path: Point[]) => path.some((p, i) => blocked(i ? path[i - 1] : from, p, [HATCH]))
  for (const spot of [...HATCH_SIDE, RACK_SPOT, GATE, ...HERO_SPOTS, crateSpot(0)]) for (const from of [REST_SPOTS[0], TILL_SPOTS[0], GATE]) expect(hits(from, route(s, from, spot)), `${from} to ${spot}`).toBe(false)
  for (const p of HATCH_SIDE) expect(all.some(r => p[0] > r.x0 && p[0] < r.x1 && p[1] > r.z0 && p[1] < r.z1)).toBe(false)
})
