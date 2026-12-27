import { expect, test } from 'vitest'
import { ITEMS } from '../src/sim/catalog'
import { readFileSync } from 'node:fs'
import { goods, ITEM_IDS } from '../src/three/items'
import { looks } from '../tools/looks'

test('every item has a model of its own that fits on a shelf', () => {
  expect([...ITEM_IDS].sort()).toEqual(ITEMS.map(i => i.id).sort())
  const seen = new Set<string>()
  for (const { id } of ITEMS) {
    const g = goods(id), at = g.getAttribute('position')
    g.computeBoundingBox()
    const { min, max } = g.boundingBox!
    // Boards are 0.66 apart, and five stand side by side in 1.1.
    expect(max.y, `${id} height`).toBeLessThan(0.56)
    expect(max.x - min.x, `${id} width`).toBeLessThan(0.26)
    expect(max.z - min.z, `${id} depth`).toBeLessThan(0.26)
    expect(Math.abs(min.y), `${id} stands on the board`).toBeLessThan(0.02)
    // Shelves draw many of these at once, each shape in one draw.
    expect(at.count / 3, `${id} triangles`).toBeLessThan(13000)
    for (const name of ['position', 'normal', 'color', 'surf']) expect([...g.getAttribute(name).array].every(Number.isFinite), `${id} ${name}`).toBe(true)
    seen.add(`${at.count} ${max.y.toFixed(4)} ${max.x.toFixed(4)}`)
  }
  expect(seen.size).toBe(ITEMS.length)
})
test('the pictures in the ledger were taken of these very models', () => {
  // If this fails: npx tsx tools/photos.ts any sheet
  expect(readFileSync('src/ui/items.sha', 'utf8').trim()).toBe(looks())
  const png = readFileSync('src/ui/items.png')
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1120, 672])
})
test('low graphics get much lighter models of about the same size', () => {
  let fine = 0, rough = 0
  for (const { id } of ITEMS) {
    const a = goods(id, false), b = goods(id, true)
    fine += a.getAttribute('position').count / 3; rough += b.getAttribute('position').count / 3
    a.computeBoundingBox(); b.computeBoundingBox()
    expect(b.boundingBox!.max.distanceTo(a.boundingBox!.max), id).toBeLessThan(0.02)
    expect(b.boundingBox!.min.distanceTo(a.boundingBox!.min), id).toBeLessThan(0.02)
  }
  expect(rough / fine).toBeLessThan(0.5)
})
