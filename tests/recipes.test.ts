import { expect, test } from 'vitest'
import { byId, CATEGORIES, isItem } from '../src/sim/catalog'
import { atForge, craftSpot, missing, RECIPES } from '../src/sim/craft'
import { type Helper, short } from '../src/sim/helpers'
import { BENCH_SPOT, FORGE_SPOT } from '../src/sim/layout'
import { WHOLESALE } from '../src/sim/market'
import { applyShop, newShop, sellsToYou, type ShopCommand, tickShop } from '../src/sim/shop'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { inStore } from '../src/sim/world'

const parts = (id: string) => Object.entries(byId(id).recipe ?? {})
const worth = (id: string) => parts(id).reduce((a, [m, n]) => a + byId(m).basePrice * n, 0)
/** What a piece earns when its materials are bought at the usual price. */
const gain = (id: string) => byId(id).basePrice - worth(id) * WHOLESALE
const ok = (s: GameState, c: ShopCommand) => expect(applyShop(s, c), JSON.stringify(c)).toEqual({ ok: true })
function workshop(seed: number, ...jobs: Helper['job'][]): GameState {
  const s = newShop(seed)
  s.gold = 50_000
  for (const id of ['nook', 'beds', 'loft', 'supplier1', 'workshop', 'tools', 'golems']) ok(s, { type: 'upgrade', id })
  s.shop.capacity = 2000
  for (const job of jobs) {
    ok(s, { type: 'hire', id: s.world!.candidates[0].id })
    const h = s.world!.helpers.at(-1)!
    Object.assign(h, { quirk: 'none', error: 0 })
    ok(s, { type: 'setJob', helper: h.id, job })
  }
  return s
}
const run = (s: GameState, n: number) => { for (let i = 0; i < n; i++) tickShop(s) }

test('recipes use whole numbers of goods that exist, and no two are the same', () => {
  expect(RECIPES).toHaveLength(40)
  for (const i of RECIPES) {
    expect(parts(i.id).length, i.id).toBeGreaterThan(0)
    for (const [m, n] of parts(i.id)) { expect(isItem(m), `${m} in ${i.id}`).toBe(true); expect(Number.isInteger(n) && n > 0, i.id).toBe(true) }
  }
  expect(new Set(RECIPES.map(i => JSON.stringify(parts(i.id).sort()))).size).toBe(RECIPES.length)
})
test('every recipe pays, and none pays absurdly', () => {
  for (const i of RECIPES) {
    const share = worth(i.id) / i.basePrice
    expect(share, i.id).toBeGreaterThanOrEqual(0.55)
    expect(share, i.id).toBeLessThanOrEqual(0.83)
    // The runeblade was the best thing to make before there were more recipes.
    expect(gain(i.id), i.id).toBeLessThanOrEqual(gain('runeblade'))
  }
})
test('no chain of recipes leads back to where it began, or turns a little into a lot', () => {
  const raw = (id: string, above: string[] = []): number => {
    expect(above, [...above, id].join(' > ')).not.toContain(id)
    return parts(id).length ? parts(id).reduce((a, [m, n]) => a + n * raw(m, [...above, id]), 0) : byId(id).basePrice
  }
  for (const i of RECIPES) expect(raw(i.id) / i.basePrice, i.id).toBeGreaterThan(0.45)
})
test('there is something to make early, in the middle and late, of every kind', () => {
  for (const c of CATEGORIES) expect(RECIPES.some(i => i.category === c), c).toBe(true)
  for (const [from, to] of [[0, 30], [30, 100], [100, 200], [200, 1000]]) expect(RECIPES.filter(i => i.basePrice >= from && i.basePrice < to).length, `${from} to ${to}`).toBeGreaterThanOrEqual(4)
  const s = workshop(1), all = (x: GameState) => RECIPES.filter(i => parts(i.id).every(([m]) => sellsToYou(x, m))).length
  expect(all(s)).toBeGreaterThanOrEqual(20)
  ok(s, { type: 'upgrade', id: 'supplier2' })
  expect(all(s)).toBe(RECIPES.length)
})
test('every recipe can be made by hand, at the station for its kind', () => {
  for (const i of RECIPES) {
    const s = workshop(2)
    expect(missing(s, i.id), i.id).not.toBe('')
    for (const [m, n] of parts(i.id)) addStock(s, m, n, 1)
    const had = s.stock[i.id]?.qty ?? 0
    ok(s, { type: 'beginCraft', item: i.id }); ok(s, { type: 'craft', item: i.id, skill: 1 })
    expect(s.stock[i.id].qty, i.id).toBe(had + 1)
    for (const [m] of parts(i.id)) expect(inStore(s, m), `${m} for ${i.id}`).toBe(0)
    expect(atForge(i.id), i.id).toBe(i.category !== 'potions' && i.category !== 'food')
    expect(craftSpot(i.id)).toBe(atForge(i.id) ? FORGE_SPOT : BENCH_SPOT)
  }
})
test('helpers can make every recipe', () => {
  for (const i of RECIPES) {
    const s = workshop(3, 'craft')
    s.world!.crates = []; s.stock = {}
    for (const [m, n] of parts(i.id)) addStock(s, m, n * 2, 1)
    ok(s, { type: 'setCraft', item: i.id, target: 2 })
    run(s, 420)
    expect(s.stock[i.id]?.qty, i.id).toBe(2)
  }
})
test('helpers without targets make nothing, whatever lies in the storeroom', () => {
  const s = workshop(4, 'craft', 'craft')
  for (const i of RECIPES) for (const [m, n] of parts(i.id)) addStock(s, m, n, 1)
  run(s, 700)
  expect(s.crafted).toBe(0)
})
test('with a long list helpers spread their work, and make steel for what needs it', () => {
  const s = workshop(5, 'craft', 'carry')
  s.world!.crates = []; s.stock = {}
  addStock(s, 'iron', 60, 7); addStock(s, 'coal', 60, 4); addStock(s, 'leather', 30, 7); addStock(s, 'herbs', 30, 3)
  for (const [item, target] of [['dagger', 40], ['steel', 5], ['steel_sword', 1], ['salve', 40]] as const) ok(s, { type: 'setCraft', item, target })
  run(s, 1400)
  for (const id of ['dagger', 'salve', 'steel_sword']) expect(s.stock[id]?.qty ?? 0, id).toBeGreaterThan(0)
})
test('crafting helpers leave golems their coal', () => {
  const s = workshop(6, 'craft')
  ok(s, { type: 'buildGolem', body: 'porter' })
  const g = s.world!.helpers.at(-1)!
  ok(s, { type: 'setJob', helper: g.id, job: 'carry' })
  addStock(s, 'iron', 20, 7); addStock(s, 'coal', 2, 4)
  g.fuel = 9999
  ok(s, { type: 'setCraft', item: 'steel', target: 10 })
  expect(short(s, 'steel')).toBe(true)
  // You may still use it yourself.
  expect(missing(s, 'steel')).toBe('')
  run(s, 300)
  expect(s.stock.steel?.qty ?? 0).toBe(0)
  addStock(s, 'coal', 3, 4)
  run(s, 500)
  // One of the two it keeps went on mending itself overnight.
  expect([s.stock.steel?.qty, s.stock.coal.qty]).toEqual([3, 1])
})
test('two helpers do not both count on the last materials', () => {
  const s = workshop(7, 'craft', 'craft')
  addStock(s, 'herbs', 2, 3)
  ok(s, { type: 'setCraft', item: 'salve', target: 50 })
  run(s, 3)
  expect(s.world!.helpers.filter(h => h.task?.do === 'craft')).toHaveLength(1)
})
test('a fine ingot that is used up does not make the next one fine', () => {
  const s = workshop(8)
  addStock(s, 'iron', 1, 7); addStock(s, 'coal', 1, 4); addStock(s, 'leather', 1, 7)
  ok(s, { type: 'craft', item: 'steel', skill: 1 })
  expect(s.world!.fine.steel).toHaveLength(1)
  s.world!.crates = s.world!.crates.filter(c => c.item !== 'steel')
  addStock(s, 'steel', 2, 16)
  ok(s, { type: 'craft', item: 'steel_sword', skill: 0 })
  expect(s.world!.fine.steel).toHaveLength(0)
})
