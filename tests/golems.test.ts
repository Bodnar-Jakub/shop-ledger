import { expect, test } from 'vitest'
import { effect } from '../src/sim/cellar'
import { isStrong, loadOf, SAFE, UNLOADS } from '../src/sim/goblins'
import { bedsUsed, BODIES, BODY, type Body, bodyOf, type Helper, paceOf, plinths, wearOf } from '../src/sim/helpers'
import { gain } from '../src/sim/choices'
import { forecast, resolveMission } from '../src/sim/champion'
import { BESIDE, GUARD_SPOT, onGround, PLINTHS } from '../src/sim/layout'
import { blocked, route, wallsOf } from '../src/sim/paths'
import { deserialize, serialize } from '../src/sim/save'
import { ALL_UPGRADES, applyShop, newShop, type ShopCommand, tickShop } from '../src/sim/shop'
import { DAY } from '../src/sim/state'
import { addStock, units } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { orderPrice } from '../src/sim/market'
import { inStore, onShelves } from '../src/sim/world'

const w = (s: GameState) => s.world!
const run = (s: GameState, n: number) => { for (let i = 0; i < n; i++) tickShop(s) }
const ok = (s: GameState, c: ShopCommand) => expect(applyShop(s, c)).toEqual({ ok: true })
const no = (s: GameState, c: ShopCommand) => { const before = JSON.stringify(s); expect(applyShop(s, c).ok, JSON.stringify(c)).toBe(false); expect(JSON.stringify(s)).toBe(before) }
function shop(...ids: string[]): GameState {
  const s = newShop(5); s.gold = 50_000; s.shop.capacity = 900; s.campaign.milestone = 3
  for (const id of ['nook', 'supplier1', 'workshop', 'golems', ...ids]) ok(s, { type: 'upgrade', id })
  return s
}
const build = (s: GameState, body: Body): Helper => { ok(s, { type: 'buildGolem', body }); return w(s).helpers.at(-1)! }
/** To the last tick before the day turns, with nobody busy, and then over it. */
const eve = (s: GameState) => { while (s.tick % DAY !== DAY - 1) tickShop(s); for (const h of w(s).helpers) Object.assign(h, { task: { do: 'wait' }, until: s.tick + 9 }) }
const reload = (s: any) => { const r = deserialize(typeof s === 'string' ? s : JSON.stringify(s)); if (!r.ok) throw new Error(r.error); return r.state }
const costs = (s: GameState, id: string) => s.ledger.filter(e => e.cause.ref === id && e.cause.kind !== 'upgrade')

test('golems stand on plinths and goblins sleep in beds', () => {
  const s = shop()
  expect([plinths(s), w(s).slots]).toEqual([1, 1])
  build(s, 'porter')
  no(s, { type: 'buildGolem', body: 'smith' }); no(s, { type: 'buildGolem', body: 'dragon' as never })
  ok(s, { type: 'hire', id: w(s).candidates[0].id })
  no(s, { type: 'hire', id: w(s).candidates[0].id })
  expect(bedsUsed(s)).toBe(1)
  ok(s, { type: 'upgrade', id: 'plinth2' }); build(s, 'smith')
  ok(s, { type: 'upgrade', id: 'plinth3' }); build(s, 'guardian')
  gain(s, 'embers')
  expect([plinths(s), w(s).slots]).toEqual([4, 1])
  build(s, 'guardian')
  no(s, { type: 'buildGolem', body: 'porter' })
  expect(ALL_UPGRADES.find(u => u.id === 'plinth3')!.milestone).toBeGreaterThan(0)
  for (const h of w(s).helpers) if (h.kind === 'golem') ok(s, { type: 'setJob', helper: h.id, job: 'rest' })
  run(s, 60)
  expect(w(s).helpers.filter(h => h.kind === 'golem').map(h => h.path.at(-1))).toEqual([...PLINTHS, BESIDE])
  expect(reload(serialize(s)).world!.helpers).toHaveLength(5)
})
test('every place a golem stands can be reached', () => {
  const s = shop()
  for (const p of [...PLINTHS, BESIDE, GUARD_SPOT]) {
    expect(onGround(p), String(p)).toBe(true)
    const way = [[0, 0] as [number, number], ...route(s, [0, 0], p)]
    expect(way.at(-1)).toEqual(p)
    for (let i = 1; i < way.length; i++) expect(blocked(way[i - 1], way[i], wallsOf(s)), String(p)).toBe(false)
  }
})
test('each body does its own job or rests, and nothing else', () => {
  const s = shop('plinth2', 'plinth3', 'tools', 'training', 'overseer')
  for (const body of BODIES) {
    const g = build(s, body)
    expect([g.job, bodyOf(g)]).toEqual([BODY[body].job, body])
    for (const job of ['carry', 'counter', 'craft', 'repair', 'guard', 'any'] as const) if (job !== BODY[body].job) no(s, { type: 'setJob', helper: g.id, job })
    ok(s, { type: 'setJob', helper: g.id, job: 'rest' }); ok(s, { type: 'setJob', helper: g.id, job: BODY[body].job })
  }
  ok(s, { type: 'hire', id: w(s).candidates[0].id })
  no(s, { type: 'setJob', helper: w(s).helpers.at(-1)!.id, job: 'guard' })
})
test('a porter fills several shelves with several goods in one trip', () => {
  const s = shop('shelf2', 'shelf3'), g = build(s, 'porter')
  expect(loadOf(s, g)).toBe(30)
  w(s).crates = []; s.stock = {}; w(s).shelves = w(s).shelves.map(x => x.map(() => null)); w(s).customers = []
  for (const [item, shelf] of [['bread', 0], ['dagger', 1], ['cheese', 2]] as const) { addStock(s, item, 40, 3); ok(s, { type: 'setPlace', shelf, slot: 0, item, keep: 10 }) }
  const all = units(s)
  let trips = 0, most = 0, before = true, saved = false
  for (let i = 0; i < 400 && ['bread', 'dagger', 'cheese'].some(id => onShelves(s, id) < 10); i++) {
    w(s).customers = []
    tickShop(s)
    if (g.hands && before) trips++
    before = !g.hands
    most = Math.max(most, [g.hands, ...(g.more ?? [])].reduce((a, p) => a + (p?.qty ?? 0), 0))
    for (const id of ['bread', 'dagger', 'cheese']) expect(inStore(s, id)).toBeGreaterThanOrEqual(0)
    // Saved with its hands full, it goes on where it was.
    if (g.more && !saved) { saved = true; const a = reload(serialize(s)), b = structuredClone(s); run(a, 60); run(b, 60); expect(serialize(a)).toBe(serialize(b)) }
  }
  expect(['bread', 'dagger', 'cheese'].map(id => onShelves(s, id))).toEqual([10, 10, 10])
  expect([trips, most, saved, units(s)]).toEqual([1, 30, true, all])
})
test('a porter that stops puts everything it holds down', () => {
  const s = shop(), g = build(s, 'porter')
  w(s).crates = []; addStock(s, 'bread', 10, 3); addStock(s, 'twine', 10, 3)
  Object.assign(g, { hands: { item: 'bread', qty: 5 }, more: [{ item: 'twine', qty: 4 }], wear: 100, task: null, until: 0 })
  tickShop(s)
  expect([g.stopped, g.hands, g.more]).toEqual(['worn', null, undefined])
  expect(w(s).crates.map(c => [c.item, c.qty])).toEqual([['bread', 5], ['twine', 4]])
})
test('golems mend themselves overnight for one coal and 6 gold, and the books show it', () => {
  const s = shop(), g = build(s, 'porter')
  addStock(s, 'coal', 9, 4)
  eve(s); g.wear = 60
  const coal = s.stock.coal.qty, spent = g.spent, n = costs(s, g.id).length
  tickShop(s)
  expect([g.wear, s.stock.coal.qty]).toEqual([0, coal - 1])
  expect(costs(s, g.id).slice(n).map(e => [e.cause.kind, e.amount, e.cause.cogs])).toEqual([['coal', 0, 4], ['repair', -6, undefined]])
  expect(g.spent - spent).toBe(10)
  expect(isStrong(s, g)).toBe(false)
  // Without coal, or without gold for it and the rent, it wears on.
  for (const lack of ['coal', 'gold'] as const) {
    eve(s); g.wear = 60
    if (lack === 'coal') { delete s.stock.coal; w(s).crates = w(s).crates.filter(c => c.item !== 'coal'); g.fuel = 200 } else { addStock(s, 'coal', 5, 4); s.gold = 20 }
    tickShop(s)
    expect(g.wear, lack).toBeGreaterThanOrEqual(60)
    expect(s.log.some(l => l.text.startsWith(`${g.name} could not mend itself`))).toBe(true)
  }
})
test('mending gives a strong day, until the day turns', () => {
  const s = shop('tools', 'beds'), g = build(s, 'porter'), pace = paceOf(s, g)
  addStock(s, 'coal', 9, 4)
  ok(s, { type: 'mend', helper: g.id, skill: 1 })
  expect(paceOf(s, g) / pace).toBeCloseTo(1.4)
  no(s, { type: 'mend', helper: g.id, skill: 1 })
  expect(isStrong(reload(serialize(s)), g)).toBe(true)
  eve(s); tickShop(s)
  expect(paceOf(s, g)).toBeCloseTo(pace)
  // A goblin on the job sees to it every day.
  ok(s, { type: 'hire', id: w(s).candidates[0].id })
  const h = w(s).helpers.at(-1)!
  ok(s, { type: 'setJob', helper: h.id, job: 'repair' })
  run(s, 200)
  expect([isStrong(s, g), s.ledger.filter(e => e.cause.note === `Parts for ${g.name}`).length]).toEqual([true, 2])
  // Taught well, they make it last another day.
  h.soul.talents = ['oiler']; g.strong = 0
  run(s, 200)
  eve(s); tickShop(s)
  expect(isStrong(s, g)).toBe(true)
})
test('a smith works at night from the craft list, with real materials', () => {
  const s = shop(), g = build(s, 'smith')
  w(s).crates = []; s.stock = {}
  addStock(s, 'iron', 20, 7); addStock(s, 'leather', 20, 7); addStock(s, 'coal', 9, 4)
  ok(s, { type: 'setCraft', item: 'dagger', target: 20 })
  run(s, 300)
  expect(s.stock.dagger.qty, 'by day').toBeGreaterThan(1)
  const night = () => { eve(s); const made = s.crafted, iron = s.stock.iron?.qty ?? 0; tickShop(s); return [s.crafted - made, iron - (s.stock.iron?.qty ?? 0)] }
  const cost = s.stock.dagger.avgCost
  delete w(s).crafts.dagger; eve(s); ok(s, { type: 'setCraft', item: 'dagger', target: 60 })
  s.stock.iron ??= { qty: 0, reserved: 0, avgCost: 7, batches: [] }; addStock(s, 'iron', 10, 7); addStock(s, 'leather', 10, 7)
  expect(night()).toEqual([3, 3])
  expect(cost).toBeGreaterThan(7)
  expect(inStore(s, 'dagger')).toBeGreaterThanOrEqual(0)
  // Only up to the target.
  eve(s); addStock(s, 'iron', 10, 7); addStock(s, 'leather', 10, 7); ok(s, { type: 'setCraft', item: 'dagger', target: s.stock.dagger.qty + 1 })
  expect(night()).toEqual([1, 1])
  // Not without materials, not without room, and not at rest.
  ok(s, { type: 'setCraft', item: 'dagger', target: 99 })
  eve(s); const capacity = s.shop.capacity; s.shop.capacity = 5; expect(night()).toEqual([0, 0]); s.shop.capacity = capacity
  ok(s, { type: 'setJob', helper: g.id, job: 'rest' }); expect(night()).toEqual([0, 0]); ok(s, { type: 'setJob', helper: g.id, job: 'craft' })
  eve(s); delete s.stock.iron; expect(night()).toEqual([0, 0])
})
test('a guardian keeps the queue calm, and a second one adds nothing', () => {
  const wait = (n: number) => {
    const s = shop('plinth2')
    for (let i = 0; i < n; i++) build(s, 'guardian')
    addStock(s, 'coal', 9, 4)
    w(s).shelves[0] = ['bread', 'cheese', 'salve', 'dagger', 'cap', 'twine'].map(item => { addStock(s, item, 10, 3); return { item, qty: 10 } })
    const waits: number[] = []
    for (let i = 0; i < 3000 && waits.length < 6; i++) { const seen = new Set(w(s).customers.filter(c => c.place >= 0).map(c => c.id)); tickShop(s); for (const c of w(s).customers) if (c.place >= 0 && !seen.has(c.id)) { waits.push(c.until - s.tick); if (n) expect((c.until - s.tick) / (c.gone! - s.tick)).toBeCloseTo(1.25, 1); else expect(c.gone).toBeUndefined() } }
    if (n) expect(w(s).helpers[0].path.at(-1)).toEqual(GUARD_SPOT)
    if (n > 1) expect(w(s).helpers[1].path.at(-1)).toEqual(PLINTHS[1])
    expect(waits.length).toBe(6)
  }
  // With two the wait is still a quarter longer, as checked for every customer.
  for (const n of [0, 1, 2]) wait(n)
})
test('a guardian halves what champions lose, and the page says so', () => {
  const s = shop('champion', 'plinth2'), c = s.champions[0]
  const risk = () => { const m = s.missions.find(x => !x.options)!; return forecast(s, c.id, m.id)! }
  c.gear = ['iron_sword']; c.gearCost = [20]
  const before = risk(); expect(before.risks[1]).toContain('30%')
  const g = build(s, 'guardian'); expect(risk().risks[1]).toContain('15%'); expect(risk().expectedValue).toBeGreaterThanOrEqual(before.expectedValue)
  build(s, 'guardian'); expect(risk().risks[1]).toContain('15%')
  const lost = () => { let n = 0, fails = 0; for (let i = 0; i < 1500; i++) { const m = { ...s.missions.find(x => !x.options)!, difficulty: 200, options: undefined }; Object.assign(c, { gear: ['iron_sword'], gearCost: [20], status: 'away', mission: m }); resolveMission(s, c); if (c.status === 'injured') { fails++; if (!c.gear.length) n++ } } return n / fails }
  expect(lost()).toBeCloseTo(0.15, 1); expect(lost()).toBeLessThan(0.2)
  for (const h of w(s).helpers) h.stopped = 'worn'
  expect(risk().risks[1]).toContain('30%'); expect(lost()).toBeGreaterThan(0.25)
  expect(g.worth).toBeGreaterThan(0)
})
test('upgrades and talents still help golems', () => {
  const s = shop('beds'), g = build(s, 'porter'), pace = paceOf(s, g), wear = wearOf(s)
  ok(s, { type: 'hire', id: w(s).candidates[0].id })
  const h = w(s).helpers.at(-1)!
  h.soul.talents = ['winder', 'tuner', 'scrounger']
  expect([loadOf(s, g), paceOf(s, g) / pace, wearOf(s) / wear].map(x => Math.round(x * 100) / 100)).toEqual([40, 1.2, 0.5])
  addStock(s, 'coal', 5, 4); eve(s); g.wear = 40; const n = costs(s, g.id).length; tickShop(s)
  expect(costs(s, g.id).slice(n).map(e => e.cause.kind)).toEqual(['coal'])
  h.soul.talents = []; ok(s, { type: 'upgrade', id: 'plating' }); expect(paceOf(s, g) / pace).toBeCloseTo(1.2)
  gain(s, 'embers'); expect(isStrong(s, g)).toBe(true); expect(paceOf(s, g) / pace).toBeCloseTo(1.68)
})
test('older saves keep every golem, as porters', () => {
  const s = shop('tools', 'training', 'overseer')
  build(s, 'porter')
  const old = JSON.parse(serialize(s)), one = old.world.helpers[0]
  delete one.body
  old.world.slots = 6
  old.world.helpers = (['carry', 'craft', 'counter', 'any', 'rest'] as const).map((job, i) => ({ ...structuredClone(one), id: `old${i}`, name: `Golem ${i}`, speed: 1.05, load: 12, job, task: job === 'craft' ? { do: 'craft', item: 'dagger' } : null }))
  const t = reload(old), crew = t.world!.helpers
  expect(crew.map(h => [bodyOf(h), h.job, h.load, h.speed])).toEqual(['carry', 'carry', 'carry', 'carry', 'rest'].map(j => ['porter', j, 30, 1.5]))
  // The bed the plans once came with stays, and nobody is sent away, but there is no plinth to spare.
  expect([t.world!.slots, plinths(t)]).toEqual([6, 1])
  no(t, { type: 'buildGolem', body: 'smith' })
  ok(t, { type: 'hire', id: t.world!.candidates[0].id })
  addStock(t, 'coal', 20, 4)
  run(t, 2 * DAY)
  expect(crew.filter(h => h.job === 'carry').every(h => h.done > 0 || h.stopped === '')).toBe(true)
  expect(t.world!.helpers).toHaveLength(6)
  const text = serialize(t); expect(serialize(reload(text))).toBe(text)
})
test('a guardian draws customers and a porter saves on orders, once each and only at work', () => {
  const s = shop('plinth2', 'plinth3'), visits = effect(s, 'visits'), price = orderPrice(s, 'iron', 10)
  const g = build(s, 'guardian'); expect(effect(s, 'visits') / visits).toBeCloseTo(SAFE)
  build(s, 'guardian'); expect(effect(s, 'visits') / visits).toBeCloseTo(SAFE)
  const p = build(s, 'porter'); expect(Math.abs(orderPrice(s, 'iron', 10) - price * (1 - UNLOADS))).toBeLessThanOrEqual(1)
  ok(s, { type: 'setJob', helper: p.id, job: 'rest' }); expect(orderPrice(s, 'iron', 10)).toBe(price)
  // Ordering moves the price, so it comes last.
  ok(s, { type: 'setJob', helper: p.id, job: 'carry' })
  const before = p.worth; ok(s, { type: 'order', item: 'iron', qty: 10 }); expect(p.worth - before).toBeGreaterThan(price * UNLOADS * 0.9)
  for (const h of w(s).helpers) h.stopped = 'worn'
  expect(g.stopped).toBe('worn'); expect(effect(s, 'visits')).toBeCloseTo(visits)
})
