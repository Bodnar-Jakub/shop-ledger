import { Mesh, Points } from 'three'
import { expect, test } from 'vitest'
import { FRONT, MARKET, type Point, type Rect, STREET, YARD } from '../src/sim/layout'
import { colliders } from '../src/sim/paths'
import { SEASON_IDS } from '../src/sim/seasons'
import { newShop } from '../src/sim/shop'
import { RADIUS } from '../src/three/move'
import { surfaces } from '../src/three/models'
import { dressed, SeasonView, sheltered } from '../src/three/season'

// Drawing on a canvas is all that these need of a page.
const paper = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true })
;(globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => paper }) }

test('each season looks different, and none is heavy', () => {
  const seen = new Set<string>()
  for (const id of SEASON_IDS) {
    const all = Object.values(dressed(id)), n = all.map(g => g.getAttribute('position').count / 3)
    for (const g of all) for (const a of ['position', 'normal', 'color']) expect((g.getAttribute(a).array as Float32Array).every(Number.isFinite), `${id} ${a}`).toBe(true)
    expect(n.reduce((a, b) => a + b), id).toBeLessThan(45_000)
    seen.add(n.join())
  }
  expect(seen.size).toBe(4)
})
test('nothing a season brings stands where you walk', () => {
  const solid = colliders(newShop(1)), near = (r: Rect, [x, z]: Point) => x > r.x0 - RADIUS && x < r.x1 + RADIUS && z > r.z0 - RADIUS && z < r.z1 + RADIUS
  for (const id of SEASON_IDS) {
    const bad = new Set<string>()
    for (const g of Object.values(dressed(id))) {
      const at = g.getAttribute('position')
      for (let i = 0; i < at.count; i++) { const p: Point = [at.getX(i), at.getZ(i)], y = at.getY(i); if (y < 2 && y >= 0.12 && [STREET, YARD, MARKET].some(r => p[0] > r.x0 && p[0] < r.x1 && p[1] > r.z0 && p[1] < r.z1) && !solid.some(r => near(r, p))) bad.add(`${p[0].toFixed(1)} ${y.toFixed(2)} ${p[1].toFixed(1)}`) }
    }
    expect([...bad], id).toEqual([])
  }
})
test('a new season throws away the shapes of the last, and nothing drifts indoors', () => {
  const v = new SeasonView(surfaces(0.2), () => {}), air = v.root.children.find(o => o instanceof Points) as Points
  let gone = 0
  for (const id of SEASON_IDS) {
    v.show(id)
    for (const o of v.root.children) if (o instanceof Mesh) o.geometry.addEventListener('dispose', () => gone++)
    for (const at of [[1, 9.6], [-2, 7.4], [4, -7]] as Point[]) for (let i = 0; i < 20; i++) {
      v.update(0.5, at, { x: at[0], z: at[1] })
      expect(air.visible).toBe(true)
      const p = air.geometry.getAttribute('position')
      expect(Array.from({ length: air.geometry.drawRange.count }, (_, k) => k).filter(k => p.getY(k) > -1 && sheltered(p.getX(k), p.getZ(k)))).toEqual([])
    }
    v.update(0.5, [-8, -6], { x: -8, z: -6 }); v.quality(false); v.update(0.5, [0, 0], { x: 0, z: 0 })
    expect(air.visible, 'indoors on a slow computer').toBe(false)
    v.quality(true)
  }
  expect(gone).toBe(9)
  expect(sheltered(-2, FRONT + 2)).toBe(false)
})
