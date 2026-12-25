import { expect, test } from 'vitest'
import { appetite, effect } from '../src/sim/cellar'
import { ITEMS } from '../src/sim/catalog'
import { forecast, resolveMission } from '../src/sim/champion'
import { CHAINS } from '../src/sim/missions'
import { buzz, mostBuzz, NIGHT, stallRoom } from '../src/sim/night'
import { feeOf, type Opportunity, spawn } from '../src/sim/opportunities'
import { rivalDaily, rivalOpen } from '../src/sim/rival'
import { deserialize, serialize } from '../src/sim/save'
import { applyShop, newShop, type ShopCommand, tickShop } from '../src/sim/shop'
import { CORES, PERKS, tierId } from '../src/sim/stars'
import { FOLK } from '../src/sim/folk'
import { DAY, dayOf } from '../src/sim/state'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'

const w = (s: GameState) => s.world!, did = (s: GameState, id: string) => w(s).trials.done.includes(id)
const ok = (s: GameState, c: ShopCommand) => expect(applyShop(s, c)).toEqual({ ok: true })
function shop(seed: number, ...upgrades: string[]): GameState {
  const s = newShop(seed)
  s.gold = 50_000; s.shop.capacity = 900
  for (const id of upgrades) ok(s, { type: 'upgrade', id })
  return s
}
const level = (s: GameState, id: string, n: number) => { if (n) w(s).stars.perks[id] = n; else delete w(s).stars.perks[id] }
const tier = (s: GameState, id: string, n: number) => { w(s).stars.collected = n ? [tierId(id, n)] : [] }
/** The number at every level, from none to the last and back to none. */
const perks = (s: GameState, id: string, of: () => number) => [0, ...PERKS.find(p => p.id === id)!.by.map((_, i) => i + 1), 0].map(n => { level(s, id, n); return of() })
const tiers = (s: GameState, id: string, of: () => number) => [0, 1, 2, 3, 4, 0].map(n => { tier(s, id, n); return of() })
const near = (got: number[], want: number[]) => got.forEach((x, i) => expect(x, `level ${i}`).toBeCloseTo(want[i], 6))

/** Sends the first champion on the first mission until it is won. */
function win(s: GameState, difficulty: number, gear: string[] = []): void {
  const c = s.champions[0], m = { ...s.missions.find(x => !x.chain)!, id: 'sent', difficulty }
  for (let i = 0; i < 600; i++) {
    Object.assign(c, { gear: [...gear], gearCost: gear.map(() => 1), mission: { ...m }, status: 'away' })
    const won = w(s).trials.won
    s.tick++
    resolveMission(s, c)
    if (w(s).trials.won > won) return
  }
  throw new Error('never won')
}
test.each([
  ['fool', 'odds of 10% or less', 40, ['dagger'], true], ['fool', 'better odds', 14, ['dagger'], false],
  ['hands', 'no gear', 10, [], true], ['hands', 'a potion only', 10, ['healing'], false],
] as const)('%s: %s', (id, _, difficulty, gear, earned) => {
  const s = shop(4, 'champion')
  win(s, difficulty, [...gear])
  expect(did(s, id)).toBe(earned)
})
test('missions won are counted across level ups', () => {
  const s = shop(4, 'champion')
  for (let i = 0; i < 7; i++) win(s, 1)
  expect([w(s).trials.won, s.champions[0].level]).toEqual([7, 3])
})

/** Plays the present story to its end. */
function tell(s: GameState, bold: boolean): string {
  const c = s.champions[0]
  for (let i = 0; i < 400; i++) {
    s.tick += 3 * DAY
    s.missions = s.missions.filter(m => !m.chain)
    const { step } = s.chain, before = s.chain.finished.length + w(s).trials.told.length
    // The next step of the story is offered when missions are looked through again.
    win(s, 1)
    const m = s.missions.find(x => x.chain)
    if (!m) continue
    const risks = m.options!.map(o => o.risk), chosen = risks.indexOf(bold ? Math.max(...risks) : Math.min(...risks))
    while (true) {
      Object.assign(c, { gear: [], gearCost: [], mission: { ...m, id: 'sent', difficulty: -40, chosen }, status: 'away' })
      s.missions = s.missions.filter(x => x !== m)
      const won = w(s).trials.won
      resolveMission(s, c)
      if (w(s).trials.won > won) break
    }
    if (!m.options![chosen].next) return m.chain!
    expect(step).toBe(m.step)
    expect(before).toBe(s.chain.finished.length + w(s).trials.told.length)
  }
  throw new Error('no end')
}
test('the greatest risk at every step is remembered, and stories start over once all are told', () => {
  let s = shop(6, 'champion')
  const first = tell(s, false)
  expect([first, did(s, 'hard')]).toEqual([CHAINS[0].id, false])
  tell(s, true)
  expect(did(s, 'hard')).toBe(true)
  while (s.chain.finished.length < CHAINS.length) tell(s, false)
  const r = deserialize(serialize(s))
  if (!r.ok) throw new Error(r.error)
  s = r.state
  for (const c of [...CHAINS, CHAINS[0]]) {
    expect(tell(s, false)).toBe(c.id)
    const again = deserialize(serialize(s))
    expect(again.ok).toBe(true)
  }
  expect(s.chain.finished.length).toBe(CHAINS.length)
})

test('the cellar: four dear goods in a day, and five feedings for nothing', () => {
  const s = shop(3)
  s.tick = 4 * DAY + 1
  const feed = (item: string, n: number) => { for (let i = 0; i < n; i++) { addStock(s, item, 1, 5); w(s).hands = { item, qty: 1 }; ok(s, { type: 'feed' }) } }
  feed('crown_shard', 3); feed('bread', 1)
  expect(did(s, 'dining')).toBe(false)
  while (s.tick % DAY) tickShop(s)
  feed('crown_shard', 4)
  expect(did(s, 'dining')).toBe(true)
  let streak = 0, best = 0
  for (let i = 0; i < 400 && best < 5; i++) {
    w(s).cellar.eaten = 0
    feed('twine', 1)
    const { outcome } = w(s).cellar.history.at(-1)!
    streak = outcome === 'nothing' || outcome === 'curse' ? streak + 1 : 0
    best = Math.max(best, streak)
    // Two dear pieces from the first day may have come to nothing as well.
    if (i > 5) expect(did(s, 'unlucky'), `after ${i}`).toBe(best >= 5 || did(s, 'unlucky'))
  }
  expect(did(s, 'unlucky')).toBe(true)
})

/** One night market, everybody served at once by hand. */
function evening(kinds: number, each: number, markup: number, o: { sell?: boolean; dip?: boolean } = {}): GameState {
  const s = shop(21), n = w(s).night
  s.tick = 6 * DAY + NIGHT.ready
  s.campaign.milestone = 5
  const goods = ITEMS.slice().sort((a, b) => a.basePrice - b.basePrice).slice(0, kinds)
  for (const i of goods) addStock(s, i.id, each, 1)
  ok(s, { type: 'rentNight' }); ok(s, { type: 'setNightPrice', percent: markup })
  for (const i of goods) ok(s, { type: 'stockNight', item: i.id, qty: each })
  while (n.stall) {
    tickShop(s)
    const now = s.tick % DAY, t = n.stall
    if (o.dip && now === 600) n.markup = 10
    if (o.dip && now === 601) n.markup = markup
    // Whatever is left goes to one eager buyer, so the evening does not hang on luck.
    if (t && o.sell !== false && now === 688) for (const p of t.goods) while (p.qty) { p.qty--; t.buyers.push({ id: ++t.count, look: 1, who: 'townsfolk' as never, soft: false, item: p.item, qty: 1, unit: 5, fine: [], place: 0, state: 'waiting', path: [[0, 0]], t0: s.tick, t1: s.tick, until: s.tick + 9, mood: 'none' }) }
    if (o.sell === false && n.stall) n.stall.buyers = [], n.markup = 150
  }
  return s
}
test.each([
  ['wonders', '20 kinds sold out', [20, 1, 20, {}], true], ['wonders', '10 kinds sold out', [10, 2, 20, {}], false],
  ['robbery', 'asking 50% all evening', [5, 4, 50, {}], true], ['robbery', 'asking 49%', [5, 4, 49, {}], false],
  ['robbery', 'cheaper for a minute', [5, 4, 50, { dip: true }], false], ['robbery', 'too few goods', [5, 3, 50, {}], false],
  ['freenight', 'a few sold', [5, 4, 20, {}], false],
] as [string, string, [number, number, number, { dip?: boolean }], boolean][])('%s: %s', (id, _, [a, b, c, o], earned) => {
  const s = evening(a, b, c, o)
  expect(w(s).night.past[0].left).toBe(0)
  expect(did(s, id)).toBe(earned)
})
test('freenight: nothing sold, and an empty stall does not count', () => {
  const s = shop(21)
  s.tick = 6 * DAY + 600
  ok(s, { type: 'rentNight' })
  const empty = structuredClone(s)
  addStock(s, 'crown_shard', 1, 1)
  ok(s, { type: 'setNightPrice', percent: 150 }); ok(s, { type: 'stockNight', item: 'crown_shard', qty: 1 })
  for (const x of [s, empty]) while (w(x).night.stall) tickShop(x)
  expect([did(s, 'freenight'), did(empty, 'freenight')]).toEqual([true, false])
})

test('the rival: an empty purse, and ten people back', () => {
  const s = shop(8)
  s.tick = 14 * DAY
  w(s).rival.opens = 8
  w(s).rival.purse = 700; w(s).rival.won = []
  rivalDaily(s)
  expect(did(s, 'starve')).toBe(false)
  w(s).rival.purse = 10; w(s).rival.won = []
  rivalDaily(s)
  expect(did(s, 'starve')).toBe(true)
  // Loved by everyone, whoever left comes home.
  s.reputation = 100
  s.rules.markup = Object.fromEntries(Object.keys(s.rules.markup).map(k => [k, -50])) as never
  let back = 0
  for (let i = 0; i < 40 && !did(s, 'winback'); i++) {
    if (w(s).rival.won.length < 4) w(s).rival.won = FOLK.slice(0, 9)
    const before = w(s).rival.won.length
    s.tick += DAY
    rivalDaily(s)
    back += Math.max(0, before - w(s).rival.won.length)
    if (back < 10) expect(did(s, 'winback')).toBe(false)
  }
  expect(did(s, 'winback')).toBe(true)
  const t = shop(8)
  t.tick = 14 * DAY; w(t).rival.opens = 8; w(t).rival.won = FOLK.slice(0, 20)
  ok(t, { type: 'buyOut' })
  expect([w(t).trials.run.winback, did(t, 'winback')]).toEqual([undefined, false])
})
test('the rival can be handed back and bought again, and your own prices return', () => {
  const s = shop(8, 'nook', 'scout')
  s.tick = 14 * DAY; w(s).rival.opens = 8
  expect(applyShop(s, { type: 'handBack' }).ok).toBe(false)
  s.rules.markup.food = 33
  for (let i = 0; i < 2; i++) {
    rivalDaily(s)
    ok(s, { type: 'setFollow', category: 'food', on: true })
    ok(s, { type: 'buyOut' })
    expect(s.rules.markup.food).toBe(33)
    ok(s, { type: 'setFollow', category: 'food', on: true })
    ok(s, { type: 'handBack' })
    expect([rivalOpen(s), w(s).rival.opens, w(s).rival.purse, w(s).rival.follow, s.rules.markup.food]).toEqual([false, dayOf(s.tick) + 3, 2000, [], 33])
    expect(deserialize(serialize(s)).ok).toBe(true)
    s.tick += 3 * DAY
    expect(rivalOpen(s)).toBe(true)
  }
})

const find = (s: GameState, real: string, revealed: boolean) => { const o = spawn(s, 'appraise') as Opportunity; Object.assign(o.data, { real, revealed, item: 'silver_ring' }); return o }
test.each([['an unchecked fake', 'lucky_coin', false, true], ['a checked fake', 'lucky_coin', true, false], ['the real thing', 'silver_ring', false, false]] as const)('dud: %s', (_, real, revealed, earned) => {
  const s = shop(2, 'board')
  ok(s, { type: 'buyFind', id: find(s, real, revealed).id })
  expect(did(s, 'dud')).toBe(earned)
})

test('each perk and buff counts at every level, and goes when taken back', () => {
  const s = shop(5, 'champion', 'board')
  near(perks(s, 'cart', () => stallRoom(s)), [20, 21, 22, 24, 20])
  near(perks(s, 'helping', () => appetite(s)), [4, 5, 4])
  near(perks(s, 'eye', () => feeOf(s, { fee: 100 })), [100, 85, 70, 50, 100])
  expect(feeOf(s, { fee: 1 })).toBe(1)
  near(tiers(s, 'street', () => mostBuzz(s)), [0.25, 0.28, 0.32, 0.36, 0.4, 0.25])
  near(tiers(s, 'street', () => buzz(s, { rush: 99 } as never)), [0.25, 0.28, 0.32, 0.36, 0.4, 0.25])
  // One kind of goods on every shelf.
  w(s).shelves.forEach(x => { x.fill(null); x[0] = { item: 'bread', qty: 1 } })
  const plain = effect(s, 'pay')
  near(perks(s, 'theme', () => effect(s, 'pay') / plain), [1, 1.02, 1.04, 1.06, 1])
  w(s).shelves[0][1] = { item: 'dagger', qty: 1 }
  near(perks(s, 'theme', () => effect(s, 'pay') / plain), [1, 1, 1, 1, 1])
  // Champions.
  const c = s.champions[0], m = s.missions.find(x => !x.chain)!
  const seen = () => forecast(s, c.id, m.id)!
  m.difficulty = 11
  const odds = seen().chance
  near(tiers(s, 'cellar', () => seen().chance - odds), [0, ...CORES.find(x => x.id === 'cellar')!.by, 0])
  c.gear = ['dagger']; c.gearCost = [9]
  expect(perks(s, 'straps', () => Number(seen().risks[1].match(/(\d+)%/)![1]))).toEqual([30, 28, 26, 24, 30])
  m.difficulty = 30; m.reward = 10_000
  const pays = perks(s, 'danger', () => seen().expectedValue), { chance } = seen()
  expect(chance).toBeLessThan(0.4)
  pays.forEach((x, i) => expect(Math.abs(x - pays[0] - 10_000 * chance * [0, 0.05, 0.1, 0.15, 0][i])).toBeLessThan(2))
  m.difficulty = 1
  expect(new Set(perks(s, 'danger', () => seen().expectedValue)).size).toBe(1)
  const at = (n: number) => { const x = shop(7); level(x, 'early', n); x.tick = 5 * DAY; rivalDaily(x); return w(x).rival.stalls.map(b => b.left) }
  const usual = at(0)
  for (const n of [1, 2, 3]) expect(at(n)).toEqual(usual.map(x => x + n))
})
