import { expect, test } from 'vitest'
import { FLOOR, FRONT, PLINTHS, type Point, type Rect, STOREROOM, STREET, WORKSHOP, YARD } from '../src/sim/layout'
import { colliders } from '../src/sim/paths'
import { ALL_UPGRADES, newShop } from '../src/sim/shop'
import { CRIER, PLINTH_HIGH, plinthAt, props } from '../src/three/bought'
import { LANE } from '../src/three/lane'
import { RADIUS } from '../src/three/move'

const every = ALL_UPGRADES.map(u => u.id)
/** Upgrades drawn as shapes here. The painted sign, the charter and the street lamps are drawn apart. */
const SHOWN = ['rack', 'vault', 'cases', 'abacus', 'overseer', 'chute', 'loft', 'bunks', 'hall', 'sign2', 'coach', 'crier', 'golems', 'plinth2', 'plinth3']
const points = (owned: string[]) => { const { inside, outside } = props(owned, 5); return [inside, ...(outside ? [outside] : [])].reduce((n, g) => n + g.getAttribute('position').count, 0) }

test('each of them changes what you see, and all are upgrades that can be bought', () => {
  for (const id of SHOWN) {
    expect(every, id).toContain(id)
    // The hall builds on the bunkhouse, which builds on the loft.
    const before = id === 'hall' ? ['loft', 'bunks'] : id === 'bunks' ? ['loft'] : []
    expect(points([...before, id]), id).not.toBe(points(before))
  }
})
test('nothing bought stands where you walk', () => {
  const s = newShop(1), solid = colliders(s), near = (r: Rect, [x, z]: Point) => x > r.x0 - RADIUS && x < r.x1 + RADIUS && z > r.z0 - RADIUS && z < r.z1 + RADIUS
  const walked = (p: Point) => [FLOOR, STOREROOM, STREET, WORKSHOP, YARD].some(r => p[0] > r.x0 && p[0] < r.x1 && p[1] > r.z0 && p[1] < r.z1)
  const bad = new Set<string>(), { inside, outside } = props([...every, 'plinth2', 'plinth3'], 0)
  for (const g of [inside, outside!]) {
    const at = g.getAttribute('position')
    // Above two metres it hangs over everyone's head, and what is lower than a doorstep is walked over.
    for (let i = 0; i < at.count; i++) { const p: Point = [at.getX(i), at.getZ(i)]; if (at.getY(i) < 2 && at.getY(i) >= 0.12 && walked(p) && !solid.some(r => near(r, p))) bad.add(`${p[0].toFixed(1)} ${at.getY(i).toFixed(1)} ${p[1].toFixed(1)}`) }
  }
  expect([...bad]).toEqual([])
})
test('the crier keeps clear of the people on the lane', () => {
  expect(CRIER[1]).toBeGreaterThan(FRONT + 4.65)
  expect(LANE.near - CRIER[1]).toBeGreaterThan(0.45)
})
test('each golem has its own stone, low enough to walk over, and stands on top of it', () => {
  for (const [i, id] of ['golems', 'plinth2', 'plinth3'].entries()) {
    expect(points([id]), id).toBeGreaterThan(points([]))
    expect(plinthAt([id], ...PLINTHS[i])).toBeCloseTo(PLINTH_HIGH, 5)
    expect(plinthAt([], ...PLINTHS[i])).toBe(0)
  }
  expect(PLINTH_HIGH).toBeLessThan(0.1)
  expect(plinthAt(['golems', 'plinth2', 'plinth3'], -9, -6.2)).toBe(0)
})
