import { expect, test } from 'vitest'
import { CATEGORIES, ITEMS } from '../src/sim/catalog'
import { APPETITE, cellarOpen, EFFECTS, effect, KINDS_ODDS, oddsFor, OUTCOMES } from '../src/sim/cellar'
import { marketPrice, wholesalePrice } from '../src/sim/market'
import { deserialize, serialize } from '../src/sim/save'
import { applyShop, newShop, type ShopCommand, tickShop, visitsPerDay } from '../src/sim/shop'
import { DAY } from '../src/sim/state'
import { addStock, units } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { inStore } from '../src/sim/world'

const w = (s: GameState) => s.world!
const run = (s: GameState, n: number) => { for (let i = 0; i < n; i++) tickShop(s) }
const ok = (s: GameState, c: ShopCommand) => expect(applyShop(s, c)).toEqual({ ok: true })
const no = (s: GameState, c: ShopCommand) => { const before = JSON.stringify(s); expect(applyShop(s, c).ok, JSON.stringify(c)).toBe(false); expect(JSON.stringify(s)).toBe(before) }
/** A shop on its third day with room and gold. */
function shop(seed: number): GameState {
  const s = newShop(seed)
  s.gold = 50_000
  s.shop.capacity = 900
  s.tick = 2 * DAY + 10
  return s
}
const hold = (s: GameState, item: string, qty = 1) => { addStock(s, item, qty, wholesalePrice(s, item)); w(s).hands = { item, qty } }
const feed = (s: GameState, item: string) => { hold(s, item); ok(s, { type: 'feed' }); return w(s).cellar.history.at(-1)! }

test('the hatch opens on day 3, and it takes only what you carry', () => {
  const s = newShop(1)
  hold(s, 'bread')
  expect(cellarOpen(s)).toBe(false)
  no(s, { type: 'feed' })
  run(s, 2 * DAY)
  expect(cellarOpen(s)).toBe(true)
  w(s).hands = null
  no(s, { type: 'feed' })
})
test('it eats one piece at a time and is full after a few', () => {
  const s = shop(2)
  hold(s, 'twine', 9)
  const had = s.stock.twine.qty
  for (let i = 1; i <= APPETITE; i++) { ok(s, { type: 'feed' }); expect(w(s).hands?.qty).toBe(9 - i) }
  no(s, { type: 'feed' })
  expect(s.stock.twine.qty).toBeLessThanOrEqual(had - APPETITE + 10)
  run(s, DAY)
  if (w(s).hands) ok(s, { type: 'feed' })
})
test('odds always add up to one and are never negative', () => {
  for (const kind of CATEGORIES) {
    expect(Object.values(KINDS_ODDS[kind]).reduce((a, b) => a + b, 0)).toBeCloseTo(1)
    for (const sulk of [0, 3, 50]) for (const craving of [kind, null]) for (const hand of [true, false]) {
      const o = oddsFor({ sulk, craving: craving ?? (kind === 'food' ? 'armor' : 'food') }, kind, hand)
      expect(OUTCOMES.reduce((a, k) => a + o[k], 0)).toBeCloseTo(1)
      for (const k of OUTCOMES) expect(o[k]).toBeGreaterThan(0)
    }
  }
})
test('a run of bad luck improves the odds, and so does giving it what it craves', () => {
  const nothing = (sulk: number, craving: 'food' | 'armor', hand = true) => oddsFor({ sulk, craving }, 'food', hand).nothing
  expect(nothing(4, 'armor')).toBeLessThan(nothing(0, 'armor'))
  expect(nothing(0, 'food')).toBeLessThan(nothing(0, 'armor'))
  expect(nothing(0, 'armor', false)).toBeGreaterThan(nothing(0, 'armor'))
})
test('neither reloading nor waiting can reroll its answer', () => {
  for (let seed = 0; seed < 20; seed++) {
    const s = shop(seed)
    hold(s, 'dagger')
    const twin = deserialize(serialize(s))
    if (!twin.ok) throw new Error(twin.error)
    const late = twin.state
    late.rng = 12345
    ok(s, { type: 'feed' }); ok(late, { type: 'feed' })
    expect(w(late).cellar.history.at(-1)!.outcome).toBe(w(s).cellar.history.at(-1)!.outcome)
  }
})
test('what it gives lands beside the hatch or in your purse, and the books agree', () => {
  const seen = new Set<string>()
  for (let seed = 0; seed < 400; seed++) {
    const s = shop(seed), item = ITEMS[seed % ITEMS.length].id
    w(s).crates = w(s).crates.slice(0, 0)
    for (const id of Object.keys(s.stock)) delete s.stock[id]
    const gold = s.gold
    const r = feed(s, item)
    seen.add(r.outcome)
    expect(s.gold - gold).toBe(r.gold)
    expect(units(s)).toBe(r.item ? r.qty : 0)
    expect(w(s).crates.reduce((a, c) => a + c.qty, 0)).toBe(r.item ? r.qty : 0)
    if (r.item) expect(r.item).not.toBe(item)
    for (const i of ITEMS) expect(inStore(s, i.id)).toBe(0)
    expect(w(s).effects.length).toBe(r.outcome === 'blessing' || r.outcome === 'curse' ? 1 : 0)
  }
  expect([...seen].sort()).toEqual([...OUTCOMES].sort())
})
test('in a full shop its gifts turn into coins instead of overfilling it', () => {
  for (let seed = 0; seed < 150; seed++) {
    const s = shop(seed)
    hold(s, 'iron')
    s.shop.capacity = units(s)
    ok(s, { type: 'feed' })
    expect(units(s)).toBeLessThanOrEqual(s.shop.capacity)
  }
})
test('on average it pays back a little more than it eats, with big swings', () => {
  for (const kind of CATEGORIES) for (const items of [ITEMS.filter(i => i.category === kind)]) {
    let cost = 0, back = 0, worst = 0, best = 0
    const s = shop(77)
    for (let n = 0; n < 24_000; n++) {
      const item = items[n % items.length].id
      const c = w(s).cellar
      c.eaten = 0; c.craving = CATEGORIES[n % 6]; w(s).effects = []; w(s).crates = []; s.stock = {}; s.ledger = []; s.log = []
      const v = wholesalePrice(s, item), r = feed(s, item)
      const got = r.gold + (r.item ? marketPrice(s, r.item) * r.qty : 0)
      cost += v; back += got
      worst = Math.min(worst, got - v); best = Math.max(best, got / v)
    }
    expect(back / cost, kind).toBeGreaterThan(kind === 'potions' ? 0.85 : 1)
    expect(back / cost, kind).toBeLessThan(1.35)
    expect(best, kind).toBeGreaterThan(8)
  }
}, 60_000)
test('blessings and curses do what they say, for one day', () => {
  for (const [id, e] of Object.entries(EFFECTS)) {
    const s = shop(3), visits = visitsPerDay(s)
    w(s).effects = [{ id, until: s.tick + DAY }]
    if (e.visits) expect(visitsPerDay(s)).toBeCloseTo(visits * e.visits)
    expect(effect(s, 'visits')).toBe(e.visits ?? 1)
    expect(effect(s, 'pace')).toBe(e.pace ?? 1)
    expect(effect(s, 'pay')).toBe(e.pay ?? 1)
    run(s, DAY + 1)
    expect(w(s).effects).toEqual([])
  }
})
test('the record counts what was seen, by kind of food', () => {
  const s = shop(9)
  let back = 0
  for (let n = 0; n < 40; n++) { w(s).cellar.eaten = 0; const r = feed(s, 'cheese'); back += r.value }
  const row = w(s).cellar.record.food!
  expect(row.fed).toBe(40)
  expect(Object.values(row.seen).reduce((a, b) => a + b!, 0)).toBe(40)
  expect(row.back).toBe(back)
})
test('never feeding it costs nothing', () => {
  const s = newShop(4)
  run(s, 12 * DAY)
  expect(w(s).effects).toEqual([])
  expect(s.ledger.some(e => e.cause.kind === 'fed')).toBe(false)
})
test('the chute feeds it in the evening, only what you chose and only from the storeroom', () => {
  const s = shop(5)
  no(s, { type: 'setFeeding', item: 'twine' })
  ok(s, { type: 'upgrade', id: 'nook' }); ok(s, { type: 'upgrade', id: 'chute' })
  no(s, { type: 'setFeeding', item: 'nonsense' })
  ok(s, { type: 'setFeeding', item: 'twine' })
  addStock(s, 'twine', 2, 2)
  hold(s, 'twine', 1)
  ok(s, { type: 'feed' })
  addStock(s, 'twine', 1, 2)
  run(s, DAY - 11)
  expect(w(s).cellar.history.filter(r => !r.byHand && r.fed === 'twine').length).toBe(2)
  ok(s, { type: 'setFeeding', item: null })
})
test('saves from part 2 gain a cellar with dice of their own', () => {
  const luck = new Set<number>()
  for (const seed of [1, 2, 3]) {
    const s = newShop(seed)
    run(s, 900)
    const old = JSON.parse(serialize(s))
    for (const k of ['cellar', 'effects', 'autoOrders', 'autoSend']) delete old.world[k]
    const r = deserialize(JSON.stringify(old))
    if (!r.ok) throw new Error(r.error)
    luck.add(r.state.world!.cellar.rng)
    run(r.state, 2 * DAY)
    expect(cellarOpen(r.state)).toBe(true)
  }
  expect(luck.size).toBe(3)
})
test('damaged cellar data is refused', () => {
  const s = shop(6)
  feed(s, 'cheese')
  const bad: ((x: any) => void)[] = [
    x => { x.cellar = null }, x => { x.cellar = {} }, x => { x.cellar.rng = null }, x => { x.cellar.craving = 'soup' }, x => { x.cellar.record = null }, x => { x.cellar.record.food = 3 }, x => { x.cellar.history = [null] },
    x => { x.cellar.auto = 'nonsense' }, x => { x.effects = null }, x => { x.effects = [{ id: 'nonsense', until: 5 }] }, x => { x.autoSend = 'x' }, x => { x.autoOrders = 3 },
  ]
  for (const f of bad) { const d = JSON.parse(serialize(s)); f(d.world); expect(deserialize(JSON.stringify(d)).ok, String(f)).toBe(false) }
})
