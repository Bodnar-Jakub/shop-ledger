import { expect, test } from 'vitest'
import { dailyBills } from '../src/sim/costs'
import { briskness, levelOf, LEVELS, loadOf, openTalents, quickness, slipOf, TALENTS, WISHES, wishText } from '../src/sim/goblins'
import { type Helper, JOBS, paceOf, wearOf } from '../src/sim/helpers'
import { deserialize, serialize } from '../src/sim/save'
import { applyShop, newShop, type ShopCommand, tickShop } from '../src/sim/shop'
import { DAY, dayOf } from '../src/sim/state'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { inStore, onShelves } from '../src/sim/world'

const w = (s: GameState) => s.world!
const run = (s: GameState, n: number) => { for (let i = 0; i < n; i++) tickShop(s) }
const ok = (s: GameState, c: ShopCommand) => expect(applyShop(s, c)).toEqual({ ok: true })
const no = (s: GameState, c: ShopCommand) => { const before = JSON.stringify(s); expect(applyShop(s, c).ok, JSON.stringify(c)).toBe(false); expect(JSON.stringify(s)).toBe(before) }
function shop(seed = 4): GameState {
  const s = newShop(seed); s.gold = 50_000; s.shop.capacity = 900
  for (const id of ['nook', 'training', 'supplier1', 'beds', 'workshop', 'tools', 'golems']) ok(s, { type: 'upgrade', id })
  return s
}
function goblin(s: GameState, job: Helper['job'] = 'carry'): Helper {
  ok(s, { type: 'hire', id: w(s).candidates[0].id })
  const h = w(s).helpers.at(-1)!
  Object.assign(h, { quirk: 'none', load: 5, error: 0.03, speed: 1.75 })
  ok(s, { type: 'setJob', helper: h.id, job })
  return h
}
/** Runs to just after the next night. */
const night = (s: GameState) => { const d = dayOf(s.tick); while (dayOf(s.tick) === d) tickShop(s) }

test('goblins get better at what they do, and only at that', () => {
  const s = shop(), h = goblin(s)
  run(s, DAY)
  expect(h.soul.xp.carry).toBe(h.done)
  expect(h.done).toBeGreaterThan(0)
  expect(h.soul.xp.counter).toBe(0)
  const pace = paceOf(s, h), slip = slipOf(h, 'carry')
  LEVELS.forEach((n, i) => { h.soul.xp.carry = n - 1; expect(levelOf(h, 'carry')).toBe(i + 1); h.soul.xp.carry = n; expect(levelOf(h, 'carry')).toBe(i + 2) })
  expect(paceOf(s, h)).toBeGreaterThan(pace)
  expect(slipOf(h, 'carry')).toBeLessThan(slip)
  expect(slipOf(h, 'craft')).toBe(slip)
  ok(s, { type: 'buildGolem' })
  const g = w(s).helpers.at(-1)!
  run(s, DAY)
  expect(g.soul.xp.carry).toBe(0)
  expect(slipOf(g, 'carry')).toBe(0)
})
test('levels 3 and 5 give one talent of two, for good', () => {
  const s = shop(), h = goblin(s)
  no(s, { type: 'talent', helper: h.id, id: 'pack' })
  h.soul.xp.carry = LEVELS[1]
  no(s, { type: 'talent', helper: h.id, id: 'runner' })
  ok(s, { type: 'talent', helper: h.id, id: 'pack' })
  expect(loadOf(h)).toBe(9)
  no(s, { type: 'talent', helper: h.id, id: 'sure' })
  for (const j of JOBS) h.soul.xp[j] = LEVELS[3]
  expect(openTalents(h)).toHaveLength(7)
  const pace = briskness(s, h), craft = quickness(h, 'craft'), wear = wearOf(s)
  for (const id of ['runner', 'nimble', 'tuner', 'oiler', 'haggler', 'silver', 'master']) ok(s, { type: 'talent', helper: h.id, id })
  expect(openTalents(h)).toEqual([])
  expect(briskness(s, h)).toBeCloseTo(pace * 1.25)
  expect(quickness(h, 'craft')).toBeCloseTo(craft * 0.7)
  expect(wearOf(s)).toBeCloseTo(wear * 0.7)
  expect(new Set(TALENTS.flatMap(t => t.pair.map(p => p.id))).size).toBe(16)
})
test('a night owl fills the shelves, and nothing appears or is lost', () => {
  const s = shop(), h = goblin(s)
  h.soul.xp.carry = LEVELS[3]
  ok(s, { type: 'talent', helper: h.id, id: 'owl' })
  addStock(s, 'dagger', 20, 10)
  while (s.tick % DAY < DAY - 1) tickShop(s)
  w(s).shelves = w(s).shelves.map(x => x.map(() => null)); w(s).helpers.forEach(x => { x.hands = null })
  const all = s.stock.dagger.qty
  night(s)
  expect(onShelves(s, 'dagger')).toBeGreaterThan(0)
  expect(onShelves(s, 'dagger')).toBeLessThanOrEqual(all)
  for (const id of Object.keys(s.stock)) expect(inStore(s, id)).toBeGreaterThanOrEqual(0)
})
test('supper, rest and neglect move the mood; a goblin that is let down leaves', () => {
  const life = (meals: 'none' | 'plain' | 'fine', turns: boolean) => {
    const s = shop(), h = goblin(s); goblin(s)
    ok(s, { type: 'setMeals', meals }); ok(s, { type: 'setTurns', on: turns })
    for (let d = 0; d < 30; d++) { addStock(s, 'bread', 2, 3); addStock(s, 'spiced_wine', 2, 20); s.gold = 50_000; h.soul.asked = s.tick; night(s) }
    return { s, h, here: w(s).helpers.includes(h) }
  }
  const poor = life('none', false), plain = life('plain', false), good = life('fine', true)
  expect(poor.here).toBe(false)
  expect(plain.here).toBe(true)
  expect(plain.h.soul.mood).toBeGreaterThanOrEqual(35)
  expect(good.h.soul.mood).toBeGreaterThan(plain.h.soul.mood)
  no(good.s, { type: 'setMeals', meals: 'cake' as never })
})
test('a day off is a day without work, and a bonus comes once in three days', () => {
  const s = shop(), h = goblin(s)
  h.soul.off = dayOf(s.tick) + 1
  night(s); run(s, 60)
  const done = h.done
  run(s, 300)
  expect(h.done).toBe(done)
  night(s); addStock(s, 'dagger', 9, 9); run(s, 300)
  expect(h.done).toBeGreaterThan(done)
  const mood = h.soul.mood, gold = s.gold
  ok(s, { type: 'bonus', helper: h.id })
  expect([h.soul.mood, s.gold]).toEqual([Math.min(100, mood + 15), gold - 25])
  no(s, { type: 'bonus', helper: h.id })
})
test('every wish can be granted or refused, once, and does what it says', () => {
  for (const id of Object.keys(WISHES)) for (const yes of [true, false]) {
    const s = shop(), h = goblin(s)
    h.soul.ask = { id, until: s.tick + 900, sum: 20, item: id === 'broke' ? 'bread' : '' }
    expect(wishText(h).length).toBeGreaterThan(10)
    const mood = h.soul.mood, gold = s.gold, bills = dailyBills(s), n = w(s).helpers.length, xp = h.soul.xp.carry
    ok(s, { type: 'answer', helper: h.id, yes })
    no(s, { type: 'answer', helper: h.id, yes })
    if (!yes) expect(h.soul.mood).toBeLessThan(mood)
    else if (id !== 'practice') expect(h.soul.mood).toBeGreaterThan(mood)
    expect(s.gold - gold, `${id} ${yes}`).toBe(yes ? (id === 'practice' || id === 'cat' ? -20 : 0) : id === 'broke' || id === 'purse' ? 20 : 0)
    if (id === 'raise') expect(dailyBills(s) - bills).toBe(yes ? 2 : 0)
    if (id === 'cousin') expect(w(s).helpers.length - n).toBe(yes ? 1 : 0)
    if (id === 'practice') expect(h.soul.xp.carry - xp).toBe(yes ? 60 : 0)
    if (id === 'dayoff') expect(h.soul.off).toBe(yes ? dayOf(s.tick) + 1 : 0)
  }
})
test('wishes turn up by themselves, one at a time, and lapse when nobody answers', () => {
  const s = shop(), seen = new Set<string>()
  goblin(s); goblin(s, 'counter')
  let most = 0, lapsed = 0
  for (let d = 0; d < 60; d++) {
    const before = w(s).helpers.filter(h => h.soul.ask).length
    s.gold = 50_000; addStock(s, 'bread', 3, 3); addStock(s, 'dagger', 1, 10); night(s)
    const asking = w(s).helpers.filter(h => h.soul.ask)
    most = Math.max(most, asking.length); asking.forEach(h => seen.add(h.soul.ask!.id))
    if (before && !asking.length) lapsed++
  }
  expect(most).toBe(1)
  expect(seen.size).toBeGreaterThan(3)
  expect(lapsed).toBeGreaterThan(0)
})
test('older saves give goblins the skill their work earned, and damaged ones are refused', () => {
  const s = shop(), h = goblin(s), at = goblin(s, 'counter')
  h.done = 230; at.done = 10
  const old = JSON.parse(serialize(s))
  for (const x of [...old.world.helpers, ...old.world.candidates]) delete x.soul
  delete old.world.meals; delete old.world.turns
  const r = deserialize(JSON.stringify(old))
  if (!r.ok) throw new Error(r.error)
  const [a, b] = r.state.world!.helpers
  expect([levelOf(a, 'carry'), a.soul.xp.carry, b.soul.xp.counter, r.state.world!.meals]).toEqual([3, 230, 25, 'plain'])
  expect(deserialize(serialize(r.state))).toEqual(r)
  for (const spoil of [(x: any) => { x.soul.mood = 'high' }, (x: any) => { x.soul.talents = ['flying'] }, (x: any) => { x.soul.xp = null }, (x: any) => { x.soul.ask = { id: 'broke', until: 1, sum: 1, item: 'nothing' } }]) {
    const bad = JSON.parse(serialize(r.state)); spoil(bad.world.helpers[0])
    expect(deserialize(JSON.stringify(bad)).ok).toBe(false)
  }
})
test('supper comes off the shelves when the storeroom is empty, but never from what is kept back', () => {
  for (const hidden of [false, true]) {
    const s = shop(), h = goblin(s, 'rest')
    s.stock = {}; w(s).crates = []; w(s).shelves = w(s).shelves.map(x => x.map(() => null))
    addStock(s, 'bread', 3, 3); w(s).shelves[0][0] = { item: 'bread', qty: 3 }
    if (hidden) w(s).hidden.bread = true
    w(s).customers = []; s.reputation = 0; s.tick = Math.ceil((s.tick + 1) / DAY) * DAY - 1
    tickShop(s); if (dayOf(s.tick) === dayOf(s.tick - 1)) tickShop(s)
    const ate = s.ledger.some(e => e.cause.note === `${h.name} ate Bread for supper`)
    expect(ate).toBe(!hidden)
    expect(inStore(s, 'bread')).toBeGreaterThanOrEqual(0)
  }
})
