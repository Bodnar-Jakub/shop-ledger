import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'
import { byId, CATEGORIES, ITEMS } from '../src/sim/catalog'
import { rent } from '../src/sim/costs'
import { deserialize, serialize } from '../src/sim/save'
import { applyShop, newShop, type ShopCommand, tickShop } from '../src/sim/shop'
import { KINDS, newStand, REFIT_COST, SLOTS, SNUG, STANDS, standsFit, takes, WIDE, WIDEN_COST } from '../src/sim/stands'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { inStore, onShelves } from '../src/sim/world'

const w = (s: GameState) => s.world!
const ok = (s: GameState, c: ShopCommand) => expect(applyShop(s, c)).toEqual({ ok: true })
const no = (s: GameState, c: ShopCommand, error?: string) => { const before = JSON.stringify(s), r = applyShop(s, c); expect(r.ok, JSON.stringify(c)).toBe(false); if (error) expect(r).toMatchObject({ error }); expect(JSON.stringify(s)).toBe(before) }
const total = (s: GameState) => ITEMS.reduce((a, i) => a + (s.stock[i.id]?.qty ?? 0), 0)
const whole = (s: GameState) => { expect(standsFit(w(s))).toBe(true); for (const i of ITEMS) expect(inStore(s, i.id), i.id).toBeGreaterThanOrEqual(0) }
function shop(...upgrades: string[]): GameState {
  const s = newShop(2)
  s.gold = 50_000; s.shop.capacity = 600; w(s).crates = []
  for (const id of upgrades) ok(s, { type: 'upgrade', id })
  return s
}
/** Helpers at work, with no customers to take anything. */
function work(s: GameState, ticks: number, each?: () => void) { for (let i = 0; i < ticks; i++) { s.reputation = 0; w(s).fame = -1; for (const h of w(s).helpers) h.error = 0; tickShop(s); each?.() } }
function crew(...upgrades: string[]): GameState { const s = shop('nook', ...upgrades); ok(s, { type: 'hire', id: w(s).candidates[0].id }); ok(s, { type: 'setJob', helper: w(s).helpers[0].id, job: 'carry' }); return s }

test('every kind of goods has furniture, and a plain shelf takes all', () => {
  for (const c of CATEGORIES) expect(KINDS.filter(k => STANDS[k].takes?.includes(c)), c).toHaveLength(1)
  expect(ITEMS.every(i => takes(newStand(), i.id))).toBe(true)
})
test('rebuilding a shelf costs gold, sends what no longer fits to the storeroom, and loses nothing', () => {
  const s = shop('shelf2')
  addStock(s, 'cap', 20, 5); addStock(s, 'bread', 10, 3)
  w(s).shelves[0][0] = { item: 'bread', qty: 10 }; w(s).shelves[0][1] = { item: 'cap', qty: 10 }
  ok(s, { type: 'setPlace', shelf: 0, slot: 0, item: 'bread', keep: 8 }); ok(s, { type: 'setPlace', shelf: 0, slot: 1, item: 'cap' })
  const had = total(s), gold = s.gold, bread = inStore(s, 'bread')
  ok(s, { type: 'refit', shelf: 0, kind: 'arms' })
  expect([s.gold, total(s), onShelves(s, 'bread'), inStore(s, 'bread')]).toEqual([gold - REFIT_COST, had, 0, bread + 10])
  expect(w(s).stands[0].plan.slice(0, 2)).toEqual([null, { item: 'cap', keep: 10 }])
  w(s).hands = { item: 'cap', qty: 10 }
  ok(s, { type: 'shelve', shelf: 0 })
  expect(w(s).shelves[0][1]).toEqual({ item: 'cap', qty: SNUG })
  // The planned place is full at 15, and the rest goes beside it.
  expect([w(s).hands, w(s).shelves[0][0]]).toEqual([null, { item: 'cap', qty: 5 }])
  whole(s)
  w(s).hands = { item: 'bread', qty: 5 }
  no(s, { type: 'shelve', shelf: 0 }, 'Arms rack: weapons and armor only.')
  ok(s, { type: 'refit', shelf: 0, kind: 'plain' })
  expect([s.gold, w(s).shelves[0][1]!.qty, total(s)]).toEqual([gold - REFIT_COST, 10, had])
  whole(s)
  s.gold = REFIT_COST - 1
  no(s, { type: 'refit', shelf: 0, kind: 'food' }, 'Not enough gold.')
  for (const c of [{ type: 'refit', shelf: 0, kind: 'plain' }, { type: 'refit', shelf: 9, kind: 'food' }, { type: 'refit', shelf: 0, kind: 'constructor' }, { type: 'widen', shelf: -1 }] as never[]) no(s, c)
})
test('a longer shelf has nine places, once, for a little rent', () => {
  const s = shop(), gold = s.gold, bill = rent(s)
  ok(s, { type: 'widen', shelf: 0 })
  expect([w(s).shelves[0].length, w(s).stands[0].plan.length, s.gold, rent(s)]).toEqual([WIDE, WIDE, gold - WIDEN_COST, bill + 3])
  no(s, { type: 'widen', shelf: 0 })
  whole(s)
})
test('a planned place waits for its goods, and yours go there first', () => {
  const s = shop()
  ok(s, { type: 'setPlace', shelf: 0, slot: 4, item: 'cap', keep: 3 })
  addStock(s, 'cap', 5, 5); addStock(s, 'bread', 80, 3)
  w(s).hands = { item: 'cap', qty: 5 }
  ok(s, { type: 'shelve', shelf: 0 })
  expect(w(s).shelves[0][4]).toEqual({ item: 'cap', qty: 5 })
  w(s).shelves[0][4] = null
  for (let i = 0; i < SLOTS - 1; i++) { w(s).hands = { item: 'bread', qty: 10 }; ok(s, { type: 'shelve', shelf: 0 }) }
  expect(w(s).shelves[0][4]).toBe(null)
  w(s).hands = { item: 'bread', qty: 10 }
  no(s, { type: 'shelve', shelf: 0 }, 'The free places here are planned for other goods.')
  for (const c of [{ slot: 6, item: 'cap' }, { slot: 0.5, item: 'cap' }, { slot: 0, item: 'gold' }, { slot: 0, item: 'cap', keep: 0 }, { slot: 0, item: 'cap', keep: 11 }, { slot: 0, item: 'cap', keep: '2x' }]) no(s, { type: 'setPlace', shelf: 0, ...c } as never)
  ok(s, { type: 'clearPlan', shelf: 0 })
  ok(s, { type: 'planAsIs', shelf: 0 })
  expect(w(s).stands[0].plan.filter(p => p?.item === 'bread')).toHaveLength(SLOTS - 1)
  expect(w(s).stands[0].plan[4]).toBe(null)
})
test('helpers fill each planned place as far as you said, and do not run for a single one', () => {
  const s = crew('shelf2')
  s.stock = {}
  addStock(s, 'cap', 30, 5); addStock(s, 'coal', 10, 4)
  ok(s, { type: 'setPlace', shelf: 0, slot: 3, item: 'cap', keep: 4 }); ok(s, { type: 'setPlace', shelf: 1, slot: 0, item: 'cap', keep: 8 })
  // Coal is kept back unless the plan asks for it.
  ok(s, { type: 'setPlace', shelf: 1, slot: 5, item: 'coal', keep: 5 })
  work(s, 400, () => whole(s))
  expect([w(s).shelves[0][3], w(s).shelves[1][0], w(s).shelves[1][5]]).toEqual([{ item: 'cap', qty: 4 }, { item: 'cap', qty: 8 }, { item: 'coal', qty: 5 }])
  expect(onShelves(s, 'cap')).toBe(12)
  expect(w(s).helpers[0].hands).toBe(null)
  w(s).shelves[1][0]!.qty = 7
  work(s, 200)
  expect(w(s).shelves[1][0]!.qty).toBe(7)
  w(s).shelves[1][0]!.qty = 3
  work(s, 200)
  expect(w(s).shelves[1][0]!.qty).toBe(8)
})
test('helpers clear a place that is meant for something else, then settle down', () => {
  const s = crew()
  s.stock = {}
  addStock(s, 'bread', 10, 3); addStock(s, 'cap', 10, 5)
  w(s).shelves[0][0] = { item: 'bread', qty: 10 }
  ok(s, { type: 'setPlace', shelf: 0, slot: 0, item: 'cap' })
  work(s, 600, () => whole(s))
  expect(w(s).shelves[0][0]).toEqual({ item: 'cap', qty: 10 })
  expect(w(s).shelves[0].slice(1).some(p => p?.item === 'bread')).toBe(true)
  const still = JSON.stringify(w(s).shelves)
  work(s, 200)
  expect(JSON.stringify(w(s).shelves)).toBe(still)
  expect(w(s).helpers[0].task?.do ?? 'wait').toBe('wait')
})
test('helpers never put goods on furniture that does not take them', () => {
  const s = crew('shelf2')
  ok(s, { type: 'refit', shelf: 0, kind: 'potions' }); ok(s, { type: 'refit', shelf: 1, kind: 'arms' })
  for (const id of ['bread', 'healing', 'dagger', 'cap', 'twine']) addStock(s, id, 10, 3)
  work(s, 800, () => whole(s))
  expect(onShelves(s, 'healing')).toBeGreaterThan(0)
  expect(onShelves(s, 'dagger')).toBeGreaterThan(0)
  expect(onShelves(s, 'bread') + onShelves(s, 'twine')).toBe(0)
})
test('fewer people find goods too dear on furniture made for them', () => {
  const dear = (kind: 'plain' | 'food') => {
    let n = 0, seen = 0
    for (const seed of [1, 2, 3, 4]) {
      const s = newShop(seed); s.gold = 1e6
      ok(s, { type: 'refit', shelf: 0, kind: kind === 'food' ? 'food' : 'arms' }); if (kind === 'plain') ok(s, { type: 'refit', shelf: 0, kind: 'plain' })
      applyShop(s, { type: 'setMarkup', category: 'food', value: 1.2 } as never)
      let last = 0
      for (let t = 0; t < 25 * 720; t++) {
        ;['bread', 'cheese', 'apples'].forEach((id, i) => { const have = w(s).shelves[0][i]?.qty ?? 0; if (have < 5) { addStock(s, id, 10 - have, 2); w(s).shelves[0][i] = { item: id, qty: 10 } } })
        if (s.stats.tooDear < last) last = 0
        n += s.stats.tooDear - last; last = s.stats.tooDear
        tickShop(s); applyShop(s, { type: 'serve' })
      }
      seen++
    }
    return n / seen
  }
  expect(dear('food')).toBeLessThan(dear('plain') * 0.9)
})
test('a save from before furniture opens with plain shelves, and damaged ones are refused', () => {
  const { s } = solo(4, 12, { haggles: true, hires: true })
  const old = JSON.parse(serialize(s)); delete old.world.stands
  const r = deserialize(JSON.stringify(old))
  expect(r.ok && r.state.world!.stands).toEqual(s.world!.shelves.map(() => newStand()))
  ok(s, { type: 'setPlace', shelf: 0, slot: 0, item: 'cap', keep: 4 })
  const same = deserialize(serialize(s))
  expect(same.ok && same.state.world!.stands).toEqual(s.world!.stands)
  for (const f of [(x: any) => x.stands.pop(), (x: any) => { x.stands[0] = null }, (x: any) => { x.stands[0].kind = 'throne' }, (x: any) => { x.stands[0].plan = [] }, (x: any) => { x.stands[0].plan[0] = { item: 'cap', keep: 99 } }, (x: any) => { x.stands[0].plan[0] = { item: 'nope', keep: 1 } }, (x: any) => { x.stands = 7 }]) {
    const d = JSON.parse(serialize(s)); f(d.world)
    expect(deserialize(JSON.stringify(d)), String(f)).toMatchObject({ ok: false, error: 'This save is damaged (shelves).' })
  }
})
test('a whole game with furniture keeps count of every unit', () => {
  const { s } = solo(6, 60, { haggles: true, slow: 5, hires: true, far: true, stands: true }, x => { if (x.tick % 60 === 0) whole(x) })
  expect(w(s).stands.map(st => st.kind)).toContain('arms')
  expect(w(s).shelves.some(x => x.length === WIDE)).toBe(true)
  for (const [i, x] of w(s).shelves.entries()) for (const p of x) if (p) expect(STANDS[w(s).stands[i].kind].takes ?? [byId(p.item).category]).toContain(byId(p.item).category)
})
